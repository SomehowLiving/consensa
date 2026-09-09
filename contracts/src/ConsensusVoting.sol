// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

/// @title ConsensusVoting
/// @notice The trust boundary of Consensa. Three authorized, independent signers
///         each commit a hash of their vote for a trading window, then reveal it
///         once every signer has committed (or the commit deadline passes). The
///         contract — not any off-chain service's word — tallies the reveals and
///         decides whether a threshold of agreement was reached.
///
/// @dev Design notes (see ../../architecture.md and ../../docs/contracts.md for
///      the full rationale, including the drill-test finding this fixes):
///
///      - Commit-then-reveal, not "everyone posts a vote to a shared table."
///        A signer cannot see another signer's vote before committing its own,
///        because only a hash is visible until the reveal phase. This is what
///        makes "3 independent signers" mean something: nobody can just copy the
///        others' answers, and nobody running all 3 signer keys themselves gains
///        anything by doing so that a single-vote system wouldn't already give
///        them — the contract enforces 3 *distinct addresses* must independently
///        commit and reveal, not that a single actor's opinion of "3 votes" be
///        trusted.
///      - Fails closed. A window that doesn't reach threshold agreement, or
///        where a signer never reveals, resolves to NoConsensus, never to a
///        best-effort guess.
///      - Deliberately holds no funds and touches no DreamDEX contract itself.
///        It only decides "did the signers agree," and emits that decision as
///        an event. The `executor` service (see ../../docs/backend.md) is the
///        only thing authorized to record what it did in response, via
///        `recordExecution`, and only after a window has resolved.
contract ConsensusVoting is Ownable, Pausable {
    // ---------------------------------------------------------------------
    // Types
    // ---------------------------------------------------------------------

    enum Vote {
        Down, // 0
        Up // 1

    }

    enum Outcome {
        Pending, // 0 — not yet resolved
        Up, // 1 — consensus reached on Up
        Down, // 2 — consensus reached on Down
        NoConsensus // 3 — resolved, but threshold was not met

    }

    struct Window {
        uint64 firstCommitAt;
        uint64 commitDeadline;
        uint64 revealDeadline;
        uint8 commitCount;
        uint8 revealCount;
        uint8 upVotes;
        uint8 downVotes;
        Outcome outcome;
        // Execution record, populated once by the executor after resolution.
        bool executed;
        uint128 dreamdexOrderId;
        bytes32 dreamdexTxHash;
    }

    // ---------------------------------------------------------------------
    // Storage
    // ---------------------------------------------------------------------

    /// @notice The 3 authorized signer addresses. Fixed size by design — this
    ///         contract implements a 3-signer scheme, not an arbitrary-N one.
    ///         See docs/contracts.md for why 3 (not more) is the right number
    ///         for the hackathon scope.
    address[3] public signers;
    mapping(address => bool) public isSigner;

    /// @notice Votes required to agree before a trade fires. Default 2 (of 3).
    uint8 public immutable threshold;

    /// @notice How long signers have to commit once the first commit for a
    ///         window lands, and how long they then have to reveal.
    uint64 public immutable commitPeriod;
    uint64 public immutable revealPeriod;

    /// @notice The only address permitted to call `recordExecution` — the
    ///         `executor` service's operator key. Owner-settable because the
    ///         executor's key may need to rotate; see docs/security.md for why
    ///         this is a documented centralization point, not an oversight.
    address public executor;

    mapping(bytes32 windowId => Window) public windows;
    mapping(bytes32 windowId => mapping(address signer => bytes32)) public commitments;
    mapping(bytes32 windowId => mapping(address signer => bool)) public hasRevealed;

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------

    event Committed(bytes32 indexed windowId, address indexed signer, uint64 commitDeadline, uint64 revealDeadline);
    event Revealed(bytes32 indexed windowId, address indexed signer, Vote vote);
    event Resolved(bytes32 indexed windowId, Outcome outcome, uint8 upVotes, uint8 downVotes);
    event ExecutionRecorded(bytes32 indexed windowId, uint128 dreamdexOrderId, bytes32 dreamdexTxHash);
    event ExecutorUpdated(address indexed previousExecutor, address indexed newExecutor);
    event SignerUpdated(uint8 indexed index, address indexed previousSigner, address indexed newSigner);

    // ---------------------------------------------------------------------
    // Errors
    // ---------------------------------------------------------------------

    error NotASigner(address caller);
    error NotExecutor(address caller);
    error InvalidThreshold();
    error DuplicateSigner();
    error CommitPhaseClosed(bytes32 windowId);
    error AlreadyCommitted(bytes32 windowId, address signer);
    error RevealPhaseNotOpen(bytes32 windowId);
    error RevealPhaseClosed(bytes32 windowId);
    error NoCommitment(bytes32 windowId, address signer);
    error AlreadyRevealed(bytes32 windowId, address signer);
    error CommitmentMismatch(bytes32 windowId, address signer);
    error WindowNotResolved(bytes32 windowId);
    error AlreadyResolved(bytes32 windowId);
    error AlreadyExecuted(bytes32 windowId);
    error WindowNotStarted(bytes32 windowId);

    // ---------------------------------------------------------------------
    // Constructor
    // ---------------------------------------------------------------------

    constructor(
        address[3] memory _signers,
        uint8 _threshold,
        uint64 _commitPeriod,
        uint64 _revealPeriod,
        address _executor,
        address _owner
    ) Ownable(_owner) {
        if (_threshold == 0 || _threshold > 3) revert InvalidThreshold();
        for (uint256 i = 0; i < 3; i++) {
            if (isSigner[_signers[i]] || _signers[i] == address(0)) revert DuplicateSigner();
            isSigner[_signers[i]] = true;
        }
        signers = _signers;
        threshold = _threshold;
        commitPeriod = _commitPeriod;
        revealPeriod = _revealPeriod;
        executor = _executor;
    }

    // ---------------------------------------------------------------------
    // Modifiers
    // ---------------------------------------------------------------------

    modifier onlySigner() {
        if (!isSigner[msg.sender]) revert NotASigner(msg.sender);
        _;
    }

    modifier onlyExecutor() {
        if (msg.sender != executor) revert NotExecutor(msg.sender);
        _;
    }

    // ---------------------------------------------------------------------
    // Commit phase
    // ---------------------------------------------------------------------

    /// @notice Commit a hash of your vote for `windowId`. The first commit for
    ///         a given windowId opens it and starts the commit/reveal clock.
    /// @param commitHash keccak256(abi.encode(windowId, msg.sender, vote, salt))
    ///        — see `hashVote`. Binding windowId and the signer's own address
    ///        into the hash stops a commitment from being replayed against a
    ///        different window or "claimed" by a different signer.
    function commit(bytes32 windowId, bytes32 commitHash) external onlySigner {
        Window storage w = windows[windowId];

        if (w.firstCommitAt == 0) {
            // Pausing only blocks OPENING a brand-new window — it must never
            // strand a signer who already committed to one that's in
            // progress, so this check is scoped to the new-window branch only,
            // not the whole function (see the pause()/unpause() docs below).
            if (paused()) revert EnforcedPause();
            // Opens the window. Anyone-of-the-3 can be first; there is no
            // separate permissioned "open" step, which keeps the state
            // machine small and avoids an extra bottleneck transaction.
            w.firstCommitAt = uint64(block.timestamp);
            w.commitDeadline = uint64(block.timestamp) + commitPeriod;
            w.revealDeadline = w.commitDeadline + revealPeriod;
        } else if (block.timestamp > w.commitDeadline) {
            revert CommitPhaseClosed(windowId);
        }

        if (commitments[windowId][msg.sender] != bytes32(0)) {
            revert AlreadyCommitted(windowId, msg.sender);
        }

        commitments[windowId][msg.sender] = commitHash;
        w.commitCount += 1;

        emit Committed(windowId, msg.sender, w.commitDeadline, w.revealDeadline);
    }

    // ---------------------------------------------------------------------
    // Reveal phase
    // ---------------------------------------------------------------------

    /// @notice Reveal the vote behind a prior commitment. Reveal opens the
    ///         moment the window's commit deadline passes, OR the moment every
    ///         signer who is going to commit has already committed — whichever
    ///         is first. Opening reveal early once all 3 commitments are in is
    ///         safe: no vote content is visible until it's individually
    ///         revealed, so there is no advantage to seeing "all commits are
    ///         in" before choosing what to reveal.
    function reveal(bytes32 windowId, Vote vote, bytes32 salt) external onlySigner {
        Window storage w = windows[windowId];
        if (w.firstCommitAt == 0) revert WindowNotStarted(windowId);

        bool commitPhaseOver = block.timestamp > w.commitDeadline;
        bool allCommitted = w.commitCount == 3;
        if (!commitPhaseOver && !allCommitted) revert RevealPhaseNotOpen(windowId);
        if (block.timestamp > w.revealDeadline) revert RevealPhaseClosed(windowId);

        bytes32 storedCommitment = commitments[windowId][msg.sender];
        if (storedCommitment == bytes32(0)) revert NoCommitment(windowId, msg.sender);
        if (hasRevealed[windowId][msg.sender]) revert AlreadyRevealed(windowId, msg.sender);

        if (hashVote(windowId, msg.sender, vote, salt) != storedCommitment) {
            revert CommitmentMismatch(windowId, msg.sender);
        }

        hasRevealed[windowId][msg.sender] = true;
        w.revealCount += 1;
        if (vote == Vote.Up) {
            w.upVotes += 1;
        } else {
            w.downVotes += 1;
        }

        emit Revealed(windowId, msg.sender, vote);

        // Resolve early once everyone who committed has now revealed — no
        // reason to make the executor wait out the full reveal window if the
        // outcome is already final.
        if (w.outcome == Outcome.Pending && w.revealCount == w.commitCount) {
            _resolve(windowId, w);
        }
    }

    /// @notice Finalize a window whose reveal deadline has passed, whether or
    ///         not every signer revealed. This is the fail-closed path for a
    ///         non-responding signer: a missing reveal counts as an abstention,
    ///         never as an assumed vote either way. Callable by anyone (a
    ///         non-signer keeper, or the executor) so a silent signer can never
    ///         hang a window indefinitely.
    function finalize(bytes32 windowId) external {
        Window storage w = windows[windowId];
        if (w.firstCommitAt == 0) revert WindowNotStarted(windowId);
        if (w.outcome != Outcome.Pending) revert AlreadyResolved(windowId);
        if (block.timestamp <= w.revealDeadline) revert RevealPhaseNotOpen(windowId);
        _resolve(windowId, w);
    }

    function _resolve(bytes32 windowId, Window storage w) internal {
        if (w.upVotes >= threshold) {
            w.outcome = Outcome.Up;
        } else if (w.downVotes >= threshold) {
            w.outcome = Outcome.Down;
        } else {
            w.outcome = Outcome.NoConsensus;
        }
        emit Resolved(windowId, w.outcome, w.upVotes, w.downVotes);
    }

    // ---------------------------------------------------------------------
    // Execution record (audit trail)
    // ---------------------------------------------------------------------

    /// @notice Called once by the executor after it acts (or deliberately does
    ///         not act) on a resolved window, so the full decision-to-outcome
    ///         chain is a chain event, not a separately-maintained log that
    ///         could drift from what actually happened. Reverts if the window
    ///         hasn't resolved yet, or has already been recorded.
    function recordExecution(bytes32 windowId, uint128 dreamdexOrderId, bytes32 dreamdexTxHash)
        external
        onlyExecutor
    {
        Window storage w = windows[windowId];
        if (w.outcome == Outcome.Pending) revert WindowNotResolved(windowId);
        if (w.executed) revert AlreadyExecuted(windowId);

        w.executed = true;
        w.dreamdexOrderId = dreamdexOrderId;
        w.dreamdexTxHash = dreamdexTxHash;

        emit ExecutionRecorded(windowId, dreamdexOrderId, dreamdexTxHash);
    }

    // ---------------------------------------------------------------------
    // Admin (documented centralization points — see docs/security.md)
    // ---------------------------------------------------------------------

    /// @notice Pausing stops NEW windows/commitments only. A window already in
    ///         progress can still be revealed, finalized, and recorded even
    ///         while paused — pausing must never be able to strand an
    ///         in-progress window's already-committed signers.
    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function setExecutor(address newExecutor) external onlyOwner {
        emit ExecutorUpdated(executor, newExecutor);
        executor = newExecutor;
    }

    /// @notice Rotate a single signer key. Deliberately per-index rather than
    ///         all-3-at-once, so an incident response can replace exactly the
    ///         compromised key without touching the other two's history.
    function setSigner(uint8 index, address newSigner) external onlyOwner {
        require(index < 3, "index out of range");
        if (isSigner[newSigner] || newSigner == address(0)) revert DuplicateSigner();
        address previous = signers[index];
        isSigner[previous] = false;
        isSigner[newSigner] = true;
        signers[index] = newSigner;
        emit SignerUpdated(index, previous, newSigner);
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    function hashVote(bytes32 windowId, address signer, Vote vote, bytes32 salt) public pure returns (bytes32) {
        return keccak256(abi.encode(windowId, signer, vote, salt));
    }

    function getWindow(bytes32 windowId) external view returns (Window memory) {
        return windows[windowId];
    }

    function isResolved(bytes32 windowId) external view returns (bool) {
        return windows[windowId].outcome != Outcome.Pending;
    }
}
