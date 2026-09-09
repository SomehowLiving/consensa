# Contracts Layer

Status: living document. `contracts/` is a Foundry project (`forge build` / `forge test` from that directory). Verified working as of this writing: 14/14 tests passing, clean build with no warnings.

## 1. Responsibility

Two contracts, cleanly separated by responsibility:

- **`ConsensusVoting.sol`** (ours) — the trust boundary. Decides, from on-chain commit-reveal state alone, whether 3 independent signers agreed on a direction for a given trading window. Holds no funds, calls no other contract, knows nothing about DreamDEX.
- **`IEventContracts.sol`** (DreamDEX's, copied verbatim from `ec-dreamdex-hackathon-template/solidity/src/IEventContracts.sol` and re-verified — never hand-retyped from memory) — the interface Consensa's `executor` service calls against, off-chain, to actually place and redeem Event Contract orders. `ConsensusVoting.sol` does not import or call into this interface; the separation is deliberate (see §3).

## 2. Architecture: why commit-reveal, why 3 fixed signers

See `../architecture.md` §1 and `../HACKATHON-STRATEGY.md`'s Drill Test section for the full reasoning; summary here for this layer specifically.

The original design flaw this replaced: a single backend running one model multiple times and posting all outputs on-chain as if independent. That gives an on-chain *record* but no on-chain *guarantee* — nothing stops the one party controlling all the "votes" from fabricating agreement or disagreement. `ConsensusVoting.sol` fixes this by making the guarantee structural:

- **3 fixed signer addresses**, set at construction, rotatable one at a time by the owner (an explicit, documented centralization point — see `security.md` — not a silent one).
- **Commit before reveal.** A signer's vote is invisible (only its hash is on-chain) until every signer has committed or the commit deadline passes. This is what makes "3 independent signers" a real property rather than a claim: nobody can wait to see the others' votes before submitting their own.
- **Reveal validates against the stored hash**, binding `(windowId, signer, vote, salt)` together — a commitment cannot be replayed against a different window or claimed by a different address.
- **Threshold tally (default 2-of-3)**, computed entirely from revealed votes. A signer who never reveals counts as an abstention, not as an implicit vote — the system fails closed.

## 3. Why `ConsensusVoting` doesn't call DreamDEX directly

Two contracts calling each other on-chain would need `ConsensusVoting` to hold or approve funds, expanding its attack surface for no real benefit — the actual DreamDEX call (`placeBinaryOrder`, via `ec-core`'s `placeLimit`) has to happen from `executor`'s own hot key regardless (see `docs/dreamdex.md` §4 for the corrected key model — DreamDEX's fund/operator split-key scheme is confirmed only for spot trading, not Event Contracts, so `executor` signs directly with no on-chain custody separation on this path). So the flow is: `ConsensusVoting` emits `Resolved`, `executor` (off-chain, watching the event or polling) reacts by calling DreamDEX directly via `@dreamdex-bot-kit/ec-core`, then calls back into `ConsensusVoting.recordExecution` purely to log what happened for the audit trail. `ConsensusVoting` never touches DreamDEX contracts, collateral, or `executor`'s key.

## 4. Interface

### `ConsensusVoting.sol` — external surface

| Function | Caller | Effect |
|---|---|---|
| `commit(bytes32 windowId, bytes32 commitHash)` | one of 3 signers | Opens the window if new; records a commitment. Reverts if the commit phase is closed, already committed, or (for a *new* window only) the contract is paused. |
| `reveal(bytes32 windowId, Vote vote, bytes32 salt)` | one of 3 signers | Validates and records a vote; auto-resolves the window if every committed signer has now revealed. |
| `finalize(bytes32 windowId)` | anyone | Resolves a window whose reveal deadline has passed, regardless of who did or didn't reveal. The fail-closed path for a dead/non-responding signer. |
| `recordExecution(bytes32 windowId, uint128 dreamdexOrderId, bytes32 dreamdexTxHash)` | `executor` only | One-time audit-trail write, only after resolution. |
| `pause()` / `unpause()` | `owner` only | Blocks new windows from opening; never blocks an in-progress window's reveal/finalize/recordExecution. |
| `setExecutor(address)` / `setSigner(uint8, address)` | `owner` only | Key-rotation paths. |
| `hashVote(...)` | anyone (pure) | The exact hash a signer must commit; also useful off-chain for constructing a commitment. |
| `getWindow(bytes32) / isResolved(bytes32)` | anyone (view) | Full window state / resolution status — what the frontend and `executor` poll. |

### `IEventContracts.sol` — consumed, not implemented, by `executor`

See `docs/dreamdex.md` §3 for the full listing and field semantics (`placeBinaryOrder`, `redeem`, `getBinaryPoolParams`, etc.). `executor` calls these through `@dreamdex-bot-kit/ec-core`'s wrappers, not directly against the raw ABI — see `docs/dreamdex.md` §6 for the specific gotchas that wrapper avoids.

## 5. Data model

See `../architecture.md` §5 for the ER diagram. On-chain state per window (`ConsensusVoting.Window` struct): commit/reveal deadlines, per-outcome vote counts, resolution outcome, and (once recorded) the DreamDEX order id and tx hash. Per-signer state: `commitments[windowId][signer]` (the stored hash) and `hasRevealed[windowId][signer]`.

## 6. Security model

- **Signer compromise:** the owner can rotate a single compromised signer (`setSigner`) without affecting the other two's history. A compromised signer alone cannot force an outcome — it's 1 of 3 against a 2-of-3 threshold.
- **Executor key compromise:** unlike the original design assumed, the hot key `executor` refers to trades Event Contracts directly with no DreamDEX-enforced custody separation (`docs/dreamdex.md` §4 — the fund/operator split-key model doesn't cover Event Contracts) — a compromised executor key has real, uncapped-by-the-protocol financial exposure up to whatever balance it holds; the only mitigation is keeping that balance small by policy (`docs/security.md` §7). Within *this* contract specifically, a compromised executor can additionally call `recordExecution` with false data, corrupting the audit trail for that window — but it cannot alter the vote outcome itself (already immutably resolved) or execute a second time (`AlreadyExecuted` guard).
- **Owner compromise:** can rotate signers/executor and pause new windows — cannot alter a window already resolved, cannot touch DreamDEX funds directly, cannot un-pause reveal on an in-progress window (reveal/finalize are never gated by `paused()`). Documented as a real centralization point in `docs/security.md`, with a stated path to a multisig/timelock post-hackathon.
- **Replay:** the hash binds `windowId` and `signer`, so a commitment/reveal pair from one window or signer cannot be reused for another.
- **Front-running the reveal:** irrelevant here — reveal correctness depends on matching a previously-committed hash, not on transaction ordering; seeing someone else's reveal transaction in the mempool grants no useful information you couldn't already act on after it's mined (the vote is already committed and unchangeable by then).

## 7. Failure modes (tested — see §9)

| Scenario | Behavior |
|---|---|
| A signer never commits | Window resolves on the other 2 (if they agree) or `NoConsensus` — never blocks |
| A signer commits but never reveals | Counted as abstention at `finalize()` after the reveal deadline; never counted as an implicit vote |
| 1-1 split among 2 revealers, third absent | `NoConsensus` — the system does not guess |
| Owner pauses mid-window | The in-progress window still resolves normally; only new windows are blocked |
| Executor tries to record twice | Reverts `AlreadyExecuted` |
| Attempted double-commit | Reverts `AlreadyCommitted` |
| Reveal doesn't match commitment | Reverts `CommitmentMismatch` |

## 8. Testing strategy

`contracts/test/ConsensusVoting.t.sol` — 14 tests, all passing, covering: the happy 2-of-3 path, genuine no-consensus (1-1 split with an absent third signer), non-responding-signer-as-abstention, `finalize()` after the reveal deadline, every access-control boundary (non-signer commit, non-executor record, non-owner admin calls), commitment-mismatch rejection, double-commit rejection, post-deadline commit rejection, and — deliberately — the pause/in-flight-window interaction, which caught a real bug during development (see §9).

Run: `cd contracts && forge test` (add `-vvvv` for full call traces on a failure).

**Not yet covered, tracked for Phase 2:** fuzz/invariant tests on the vote-tally arithmetic; a fork test against live Shannon testnet state; gas-limit stress testing with realistic Somnia gas pricing.

## 9. A real bug this test suite caught, and what it teaches about testing this contract

During development, `commit()` was originally gated with `whenNotPaused` unconditionally. `test_PauseBlocksNewCommitsButNotInFlightWindow` — written specifically to check the *documented* behavior ("pausing must never strand a signer who already committed") — failed with `EnforcedPause()` on a second signer trying to join an already-open window while paused. The fix scoped the pause check to only the new-window branch. **Lesson for whoever extends this contract:** write the test for the behavior you documented, not just the behavior you implemented — the two had quietly diverged here, and only the test caught it.

Separately, three early test failures in this same file turned out to be test-authoring bugs, not contract bugs: `vm.expectRevert()` and `vm.prank()` are both single-shot cheatcodes that apply to the *next call frame* — writing `cv.commit(id, cv.hashVote(...))` inline makes the `hashVote()` view call that next frame, silently consuming the prank/expectRevert before the real `commit()` call runs. Precompute any such argument as its own statement before the cheatcode. Worth remembering before adding new tests here.

## 10. Observability

Every state transition emits an event (`Committed`, `Revealed`, `Resolved`, `ExecutionRecorded`, plus admin events). No separate logging system is needed for this contract — `docs/backend.md` covers how `executor` and the frontend consume these events/poll this state.

## 11. Scalability considerations

Fixed at 3 signers and a small `Window` struct per window; gas cost per window is small and roughly constant regardless of how many windows have occurred (no unbounded arrays are iterated). The only growth concern is storage rent-style cost accumulation across many historical windows, which Somnia's low gas costs make a non-issue at hackathon scale; revisit if this becomes a real product with years of window history (see `docs/database.md` for the eventual off-chain indexing answer to that).

## 12. Integration points / future extension points

- `executor` (off-chain) is the only consumer of `Resolved`/`recordExecution`. See `docs/backend.md`.
- Frontend reads `getWindow`/`isResolved` directly — no indexer needed at this scale (`docs/frontend.md`, `docs/database.md`).
- Phase 4 (`../phases.md`): if Somnia Reactivity proves reachable and worth adopting, it would subscribe to `Resolved` on-chain and trigger `executor`'s logic as a guaranteed effect instead of a polling loop — a pure infrastructure swap that requires no change to `ConsensusVoting.sol` itself.
- If the signer set ever needs to grow beyond 3, that's a new contract version, not a parameter change — the struct and threshold logic are intentionally fixed-size for gas efficiency and simplicity; document this explicitly if it's ever revisited.
