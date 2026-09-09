// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ConsensusVoting} from "../src/ConsensusVoting.sol";

contract ConsensusVotingTest is Test {
    ConsensusVoting cv;

    uint256 quantPk = 0xA11CE;
    uint256 aiAPk = 0xB0B;
    uint256 aiBPk = 0xC0FFEE;
    address quant;
    address aiA;
    address aiB;

    address executor = address(0xE7EC);
    address owner = address(0x0111);
    address stranger = address(0xBAD);

    uint64 constant COMMIT_PERIOD = 60;
    uint64 constant REVEAL_PERIOD = 60;

    bytes32 constant WINDOW_1 = keccak256("BTC-15m-window-1");

    function setUp() public {
        quant = vm.addr(quantPk);
        aiA = vm.addr(aiAPk);
        aiB = vm.addr(aiBPk);

        cv = new ConsensusVoting([quant, aiA, aiB], 2, COMMIT_PERIOD, REVEAL_PERIOD, executor, owner);
    }

    function _commit(uint256, address signer, bytes32 windowId, ConsensusVoting.Vote vote, bytes32 salt)
        internal
        returns (bytes32 hash)
    {
        hash = cv.hashVote(windowId, signer, vote, salt);
        vm.prank(signer);
        cv.commit(windowId, hash);
    }

    // ---------------------------------------------------------------------
    // Happy path: 2 of 3 agree -> Up
    // ---------------------------------------------------------------------

    function test_ConsensusReachedOnTwoOfThreeAgreement() public {
        bytes32 saltQ = "salt-q";
        bytes32 saltA = "salt-a";
        bytes32 saltB = "salt-b";

        _commit(quantPk, quant, WINDOW_1, ConsensusVoting.Vote.Up, saltQ);
        _commit(aiAPk, aiA, WINDOW_1, ConsensusVoting.Vote.Up, saltA);
        _commit(aiBPk, aiB, WINDOW_1, ConsensusVoting.Vote.Down, saltB);

        // Reveal opens immediately once all 3 have committed.
        vm.prank(quant);
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Up, saltQ);
        vm.prank(aiA);
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Up, saltA);
        vm.prank(aiB);
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Down, saltB);

        ConsensusVoting.Window memory w = cv.getWindow(WINDOW_1);
        assertEq(uint8(w.outcome), uint8(ConsensusVoting.Outcome.Up));
        assertEq(w.upVotes, 2);
        assertEq(w.downVotes, 1);
    }

    // ---------------------------------------------------------------------
    // Genuine disagreement: no 2 agree -> NoConsensus (fail closed)
    // ---------------------------------------------------------------------

    function test_NoConsensusOnThreeWayOrEvenSplit() public {
        // 1 Up, 2 Down still resolves (2 agree on Down) — construct a true
        // no-majority case is impossible with 3 binary votes and threshold 2,
        // so instead prove the fail-closed path via a non-revealing signer.
        bytes32 saltQ = "s1";
        bytes32 saltA = "s2";

        _commit(quantPk, quant, WINDOW_1, ConsensusVoting.Vote.Up, saltQ);
        _commit(aiAPk, aiA, WINDOW_1, ConsensusVoting.Vote.Down, saltA);
        // aiB never commits.

        vm.warp(block.timestamp + COMMIT_PERIOD + 1);

        vm.prank(quant);
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Up, saltQ);
        vm.prank(aiA);
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Down, saltA);

        // Both revealed (2 of 2 who committed), 1-1 split -> resolves
        // immediately to NoConsensus rather than hanging forever.
        ConsensusVoting.Window memory w = cv.getWindow(WINDOW_1);
        assertEq(uint8(w.outcome), uint8(ConsensusVoting.Outcome.NoConsensus));
    }

    function test_NonRespondingSignerCountsAsAbstentionNotAVote() public {
        bytes32 saltQ = "s1";
        bytes32 saltA = "s2";

        _commit(quantPk, quant, WINDOW_1, ConsensusVoting.Vote.Up, saltQ);
        _commit(aiAPk, aiA, WINDOW_1, ConsensusVoting.Vote.Up, saltA);
        // aiB never commits or reveals — simulates a dead/compromised node.

        vm.warp(block.timestamp + COMMIT_PERIOD + 1);

        vm.prank(quant);
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Up, saltQ);
        vm.prank(aiA);
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Up, saltA);

        // 2 of 2 revealed and agree -> threshold (2) met even without the
        // third signer ever participating. This is intentional: a dead node
        // must not be able to force every future window into limbo.
        ConsensusVoting.Window memory w = cv.getWindow(WINDOW_1);
        assertEq(uint8(w.outcome), uint8(ConsensusVoting.Outcome.Up));
    }

    function test_FinalizeAfterRevealDeadlineWithMissingReveal() public {
        bytes32 saltQ = "s1";
        bytes32 saltA = "s2";
        bytes32 saltB = "s3";

        _commit(quantPk, quant, WINDOW_1, ConsensusVoting.Vote.Up, saltQ);
        _commit(aiAPk, aiA, WINDOW_1, ConsensusVoting.Vote.Down, saltA);
        _commit(aiBPk, aiB, WINDOW_1, ConsensusVoting.Vote.Up, saltB);

        vm.prank(quant);
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Up, saltQ);
        vm.prank(aiA);
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Down, saltA);
        // aiB committed but never reveals (e.g. its process crashed).

        // Reveal window hasn't closed yet -> can't finalize early.
        vm.expectRevert(abi.encodeWithSelector(ConsensusVoting.RevealPhaseNotOpen.selector, WINDOW_1));
        cv.finalize(WINDOW_1);

        // revealDeadline = firstCommitAt + commitPeriod + revealPeriod, not
        // just +revealPeriod from "now" — warp past the actual stored value.
        uint64 revealDeadline = cv.getWindow(WINDOW_1).revealDeadline;
        vm.warp(revealDeadline + 1);

        // Anyone can finalize, not just a signer or the executor.
        vm.prank(stranger);
        cv.finalize(WINDOW_1);

        ConsensusVoting.Window memory w = cv.getWindow(WINDOW_1);
        // 1 Up, 1 Down revealed; aiB's un-revealed commitment counts for
        // nothing — correctly NoConsensus, not a guess in either direction.
        assertEq(uint8(w.outcome), uint8(ConsensusVoting.Outcome.NoConsensus));
    }

    // ---------------------------------------------------------------------
    // Security properties
    // ---------------------------------------------------------------------

    function test_RevertsIfNonSignerCommits() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(ConsensusVoting.NotASigner.selector, stranger));
        cv.commit(WINDOW_1, bytes32(uint256(1)));
    }

    function test_RevertsOnCommitmentMismatch() public {
        bytes32 realSalt = "real-salt";
        _commit(quantPk, quant, WINDOW_1, ConsensusVoting.Vote.Up, realSalt);
        _commit(aiAPk, aiA, WINDOW_1, ConsensusVoting.Vote.Up, "s2");
        _commit(aiBPk, aiB, WINDOW_1, ConsensusVoting.Vote.Down, "s3");

        // quant tries to reveal a DIFFERENT vote than it committed to.
        vm.prank(quant);
        vm.expectRevert(abi.encodeWithSelector(ConsensusVoting.CommitmentMismatch.selector, WINDOW_1, quant));
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Down, realSalt);
    }

    function test_RevertsOnDoubleCommit() public {
        bytes32 h = cv.hashVote(WINDOW_1, quant, ConsensusVoting.Vote.Up, "s");
        vm.startPrank(quant);
        cv.commit(WINDOW_1, h);
        vm.expectRevert(abi.encodeWithSelector(ConsensusVoting.AlreadyCommitted.selector, WINDOW_1, quant));
        cv.commit(WINDOW_1, h);
        vm.stopPrank();
    }

    function test_RevertsIfRevealBeforeAllCommittedAndBeforeDeadline() public {
        bytes32 saltQ = "s1";
        _commit(quantPk, quant, WINDOW_1, ConsensusVoting.Vote.Up, saltQ);
        // Only 1 of 3 committed, deadline not passed.
        vm.prank(quant);
        vm.expectRevert(abi.encodeWithSelector(ConsensusVoting.RevealPhaseNotOpen.selector, WINDOW_1));
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Up, saltQ);
    }

    function test_CannotCommitAfterDeadline() public {
        _commit(quantPk, quant, WINDOW_1, ConsensusVoting.Vote.Up, "s1");
        vm.warp(block.timestamp + COMMIT_PERIOD + 1);
        // Precompute the hash BEFORE arming expectRevert — expectRevert grabs
        // the very next external call frame, and cv.hashVote(...) inlined as
        // an argument would itself be that frame (a view call that succeeds),
        // not the cv.commit(...) call we actually mean to assert on.
        bytes32 h = cv.hashVote(WINDOW_1, aiA, ConsensusVoting.Vote.Up, "s2");
        vm.prank(aiA);
        vm.expectRevert(abi.encodeWithSelector(ConsensusVoting.CommitPhaseClosed.selector, WINDOW_1));
        cv.commit(WINDOW_1, h);
    }

    function test_OnlyExecutorCanRecordExecution() public {
        _resolveToUp();
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(ConsensusVoting.NotExecutor.selector, stranger));
        cv.recordExecution(WINDOW_1, 1, bytes32(uint256(0xabc)));

        vm.prank(executor);
        cv.recordExecution(WINDOW_1, 1, bytes32(uint256(0xabc)));

        ConsensusVoting.Window memory w = cv.getWindow(WINDOW_1);
        assertTrue(w.executed);
        assertEq(w.dreamdexOrderId, 1);
    }

    function test_CannotRecordExecutionBeforeResolution() public {
        _commit(quantPk, quant, WINDOW_1, ConsensusVoting.Vote.Up, "s1");
        vm.prank(executor);
        vm.expectRevert(abi.encodeWithSelector(ConsensusVoting.WindowNotResolved.selector, WINDOW_1));
        cv.recordExecution(WINDOW_1, 1, bytes32(uint256(1)));
    }

    function test_CannotRecordExecutionTwice() public {
        _resolveToUp();
        vm.startPrank(executor);
        cv.recordExecution(WINDOW_1, 1, bytes32(uint256(1)));
        vm.expectRevert(abi.encodeWithSelector(ConsensusVoting.AlreadyExecuted.selector, WINDOW_1));
        cv.recordExecution(WINDOW_1, 2, bytes32(uint256(2)));
        vm.stopPrank();
    }

    function test_PauseBlocksNewCommitsButNotInFlightWindow() public {
        _commit(quantPk, quant, WINDOW_1, ConsensusVoting.Vote.Up, "s1");

        vm.prank(owner);
        cv.pause();

        // A brand new window cannot start while paused.
        bytes32 window2 = keccak256("window-2");
        bytes32 h2 = cv.hashVote(window2, aiA, ConsensusVoting.Vote.Up, "x");
        vm.prank(aiA);
        vm.expectRevert();
        cv.commit(window2, h2);

        // But the already-open WINDOW_1 can still proceed to reveal/finalize —
        // pausing must never strand a signer who already committed in good faith.
        // (Precompute each hash before pranking: like expectRevert, a single
        // vm.prank() is consumed by the very next call frame, and an inlined
        // hashVote() staticcall would eat it before commit() ever runs.)
        bytes32 hA = cv.hashVote(WINDOW_1, aiA, ConsensusVoting.Vote.Up, "s2");
        vm.prank(aiA);
        cv.commit(WINDOW_1, hA);
        bytes32 hB = cv.hashVote(WINDOW_1, aiB, ConsensusVoting.Vote.Down, "s3");
        vm.prank(aiB);
        cv.commit(WINDOW_1, hB);

        vm.prank(quant);
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Up, "s1");
        vm.prank(aiA);
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Up, "s2");
        // All 3 signers who committed must reveal for the window to
        // auto-resolve early (revealCount == commitCount) — otherwise it
        // would correctly wait for the reveal deadline instead, per the
        // fail-closed design. Reveal aiB too, matching what it committed.
        vm.prank(aiB);
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Down, "s3");

        ConsensusVoting.Window memory w = cv.getWindow(WINDOW_1);
        assertEq(uint8(w.outcome), uint8(ConsensusVoting.Outcome.Up));
    }

    function test_OnlyOwnerCanRotateSignerOrExecutor() public {
        vm.prank(stranger);
        vm.expectRevert();
        cv.setExecutor(stranger);

        vm.prank(stranger);
        vm.expectRevert();
        cv.setSigner(0, stranger);

        address newQuant = address(0x999);
        vm.prank(owner);
        cv.setSigner(0, newQuant);
        assertTrue(cv.isSigner(newQuant));
        assertFalse(cv.isSigner(quant));
    }

    // ---------------------------------------------------------------------
    // helpers
    // ---------------------------------------------------------------------

    function _resolveToUp() internal {
        _commit(quantPk, quant, WINDOW_1, ConsensusVoting.Vote.Up, "s1");
        _commit(aiAPk, aiA, WINDOW_1, ConsensusVoting.Vote.Up, "s2");
        _commit(aiBPk, aiB, WINDOW_1, ConsensusVoting.Vote.Down, "s3");
        vm.prank(quant);
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Up, "s1");
        vm.prank(aiA);
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Up, "s2");
        vm.prank(aiB);
        cv.reveal(WINDOW_1, ConsensusVoting.Vote.Down, "s3");
    }
}
