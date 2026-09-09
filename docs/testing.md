# Testing Strategy

Status: living document. Summarizes test coverage per layer. Verified directly by running the suites/checking the directories named below, not by trusting prior claims — see each section for exactly how it was checked and when.

## 1. Contracts — verified, real coverage

`contracts/test/ConsensusVoting.t.sol`: **14/14 tests passing**, confirmed directly by running `cd contracts && forge test --summary` as part of writing this document:

```
Ran 14 tests for test/ConsensusVoting.t.sol:ConsensusVotingTest
[PASS] test_CannotCommitAfterDeadline()
[PASS] test_CannotRecordExecutionBeforeResolution()
[PASS] test_CannotRecordExecutionTwice()
[PASS] test_ConsensusReachedOnTwoOfThreeAgreement()
[PASS] test_FinalizeAfterRevealDeadlineWithMissingReveal()
[PASS] test_NoConsensusOnThreeWayOrEvenSplit()
[PASS] test_NonRespondingSignerCountsAsAbstentionNotAVote()
[PASS] test_OnlyExecutorCanRecordExecution()
[PASS] test_OnlyOwnerCanRotateSignerOrExecutor()
[PASS] test_PauseBlocksNewCommitsButNotInFlightWindow()
[PASS] test_RevertsIfNonSignerCommits()
[PASS] test_RevertsIfRevealBeforeAllCommittedAndBeforeDeadline()
[PASS] test_RevertsOnCommitmentMismatch()
[PASS] test_RevertsOnDoubleCommit()
Suite result: ok. 14 passed; 0 failed; 0 skipped
```

Coverage, per `docs/contracts.md` §8: the happy 2-of-3 path, genuine no-consensus via an absent third signer, non-responding-signer-as-abstention, `finalize()` after the reveal deadline, every access-control boundary (non-signer commit, non-executor record, non-owner admin calls), commitment-mismatch rejection, double-commit rejection, post-deadline commit rejection, and the pause/in-flight-window interaction — which, per `docs/contracts.md` §9, caught a real bug during development (an unconditional `whenNotPaused` gate that would have stranded an already-committed signer).

**Not yet covered, tracked for Phase 2** (per `docs/contracts.md` §8, `phases.md`): fuzz/invariant tests on the vote-tally arithmetic, a fork test against live Shannon testnet state, gas-limit stress testing with realistic Somnia gas pricing.

Run it yourself: `cd contracts && forge test` (`-vvvv` for full call traces on a failure). CI: `.github/workflows/contracts-ci.yml` runs this on every push/PR touching `contracts/**` — see `docs/infrastructure.md` §4.

## 2. Services (`signal-quant`, `signal-ai-a`, `signal-ai-b`, `executor`) — no tests exist yet

Checked directly: `find services -type f` returns nothing under any of the four service directories' `src/` — there is no code, and therefore no tests, in any of `services/signal-quant`, `services/signal-ai-a`, `services/signal-ai-b`, or `services/executor` as of this writing. This is a plain **Phase 1/2 gap**, not a claim of hidden or aspirational coverage.

What Phase 1/2 (`phases.md`) will need, once code exists — stated as a requirement here, not as completed work:

- `signal-quant`: since it reuses `ec-oracle-follow`'s existing, sponsor-provided strike/momentum formula rather than reimplementing it (`architecture.md` §2, `phases.md` Phase 1), the highest-value test is likely an integration/contract-shape test confirming Consensa's wrapper calls that formula correctly and produces a valid `commit`/`reveal` pair — not a re-test of `ec-oracle-follow`'s own math, which is the sponsor's tested code, not this repo's.
- `signal-ai-a` / `signal-ai-b`: per `docs/security.md` §3, these must handle malformed/adversarial LLM responses without crashing or silently producing a bad vote — a real test suite here should include adversarial-input tests (truncated JSON, out-of-range confidence, an empty response) exercising that fail-closed path, plus a determinism check (fixed seed/temperature 0 producing the same vote on the same input, per `phases.md` Phase 2).
- `executor`: per `docs/dreamdex.md` §6 and `docs/security.md` §5, the highest-risk logic to test is order-placement verification (simulate via `eth_call`, confirm an `OrderPlaced` log, never trust `tx.status` alone), the claim-sweep loop, and void-market 50/50 handling — all identified as real, previously-hit failure modes in DreamDEX's own gotchas list, not hypothetical edge cases.
- `phases.md` Phase 2's acceptance criteria are explicit about what "tested" means for this layer: "a full window where the quant and one AI signal genuinely produce different votes (not staged) is captured on testnet and visible in a raw event log; a voided market is correctly redeemed at 0.5/0.5 without manual intervention; a deliberately delayed/killed signal service does not hang the window past its deadline" — these read as manual/testnet verification criteria (matching Phase 1's own "manual verification only" scope), not automated unit tests, and should be tracked as such rather than conflated with a coverage percentage.

**This document makes no coverage claim for the services layer beyond "zero automated tests exist right now."** Update this section once `services/*` has actual test files — cross-reference `docs/backend.md`/`docs/ai-agents.md` (pending, owned by the other build agent) for what's actually implemented and tested there.

## 3. Frontend (`apps/web`) — no tests exist yet

Checked directly: `find apps/web -type f` returns nothing — no source, no test files, no `package.json`. This is also a plain gap, not an aspirational claim.

What's implied as needed once the frontend exists, per `phases.md` Phase 3's acceptance criteria ("the full demo script in `HACKATHON-STRATEGY.md` runs start to finish, twice in a row, without a human fixing anything mid-run"): this reads primarily as a manual/rehearsed-demo verification bar, not a unit-test coverage target — consistent with a hackathon-scope dashboard whose correctness is "does it read on-chain state and render it," a comparatively low-risk surface relative to the contract and executor layers. No claim is made here about what test tooling (if any) `apps/web` will use — that's `docs/frontend.md`'s call once written.

## 4. `packages/shared` — no tests exist yet

Checked directly: `find packages/shared -type f` returns nothing. Per `phases.md` Phase 0/2, this package is meant to hold shared TS types (commitment/reveal/window), re-exported DreamDEX addresses from verified config, and an env schema — none of which exists yet. Once it does, the highest-value test is a type-level or runtime check that its exported ABI/address constants actually match `contracts/out/ConsensusVoting.sol/ConsensusVoting.json`'s compiled ABI, so that no service can silently drift from the deployed contract's real interface.

## 5. Summary table

| Layer | Automated tests | Status |
|---|---|---|
| `contracts/` | 14/14 passing | Verified, real, current (confirmed by running `forge test` directly while writing this doc) |
| `services/signal-quant` | 0 | No code exists yet — Phase 1 gap |
| `services/signal-ai-a` | 0 | No code exists yet — Phase 2 gap |
| `services/signal-ai-b` | 0 | No code exists yet — Phase 2 gap |
| `services/executor` | 0 | No code exists yet — Phase 1/2 gap |
| `packages/shared` | 0 | No code exists yet — Phase 0/2 gap |
| `apps/web` | 0 | No code exists yet — Phase 3 gap |

## 6. References

- `docs/contracts.md` §8, §9 — the authoritative source for contract test coverage and the one real bug this suite already caught
- `contracts/test/ConsensusVoting.t.sol` — the actual test file, read directly for this document
- `docs/security.md` §3, §5, §6 — the untrusted-input, circuit-breaker, and partial-failure requirements the services layer's future tests should verify
- `phases.md` — acceptance criteria per phase, several of which are manual/testnet verification steps rather than automated test coverage; this document does not conflate the two
- `docs/backend.md`, `docs/ai-agents.md`, `docs/frontend.md` — pending; this document's §2–4 should be updated with real coverage numbers once those exist, rather than left as a standing gap notice
