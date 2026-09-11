# Testing

Summarizes what's actually verified today, and by what means. Verified directly by running the suites/checking the directories named below, not by trusting prior claims — see each section for exactly how it was checked.

## Automated tests

**Contracts — real, passing coverage.** `contracts/test/ConsensusVoting.t.sol`: **14/14 tests passing**, confirmed by running `cd contracts && forge test --summary`:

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

Coverage, per `docs/contracts.md`: the happy 2-of-3 path, genuine no-consensus via an absent third signer, non-responding-signer-as-abstention, `finalize()` after the reveal deadline, every access-control boundary (non-signer commit, non-executor record, non-owner admin calls), commitment-mismatch rejection, double-commit rejection, post-deadline commit rejection, and the pause/in-flight-window interaction — which caught a real bug during development (an unconditional `whenNotPaused` gate that would have stranded an already-committed signer).

Run it yourself: `cd contracts && forge test` (`-vvvv` for full call traces on a failure). CI: `.github/workflows/contracts-ci.yml` runs this on every push/PR touching `contracts/**` — see `docs/infrastructure.md`.

**Services (`signal-quant`, `signal-ai-a`, `signal-ai-b`, `executor`) — no automated tests.** All four have real, working implementations under `services/*/src/` (verified directly: `find services -name "*.ts" -path "*/src/*"` returns `index.ts`, `model.ts`, `window.ts`/`market.ts`/`store.ts`, and `config.ts` for each). No `*.test.ts` or `*.spec.ts` file exists anywhere under `services/`. This is a current, real gap, not a hypothetical one.

**Frontend (`apps/web`) — no automated tests.** `apps/web` is a real Next.js application (verified directly: `app/`, `components/`, `lib/` all contain real source, including `app/console`, `app/proof`, `app/window`, `app/how-it-works`, `app/documentation`, and `lib/hooks`, `lib/demo`, `lib/export`). No automated test files exist under `apps/web` (`*.test.ts`/`*.spec.ts`/`*.test.tsx` — none found). Typechecking and a clean `next build` are the only automated checks that currently run against it.

**`packages/shared` — no automated tests.** `packages/shared/src/` holds the code every service imports: contract types and client (`contract.ts`, `types.ts`, `abi/ConsensusVoting.ts`), the commit-hash helper (`hashVote.ts`), the LLM client (`llm.ts`), env loading (`env.ts`), spot-history tracking (`spotHistory.ts`), address config (`addresses.ts`, `network.ts`), and the pending-reveal store (`pendingRevealStore.ts`). No automated tests exist for this package.

Summary table:

| Layer | Automated tests | Real code | Live-verified on Shannon testnet |
|---|---|---|---|
| `contracts/` | 14/14 passing | Yes | Yes — deployed at `0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969` |
| `services/signal-quant` | 0 | Yes | Yes |
| `services/signal-ai-a` | 0 | Yes | Yes |
| `services/signal-ai-b` | 0 | Yes | Yes |
| `services/executor` | 0 | Yes | Yes (voided-market redemption not yet observed live) |
| `packages/shared` | 0 | Yes | Yes (imported by every live service above) |
| `apps/web` | 0 | Yes | Yes — reads the live deployed contract by default |

## Testnet verification (not the same as automated tests)

The contract's commit/reveal/tally/`finalize()` mechanics, and the four services built on top of them, have also run live on Shannon testnet at the deployed contract, `0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969`, producing real on-chain activity — not a simulation. This is manual, one-time verification: a person ran the system and observed its behavior, not a repeatable check that runs on every change the way `forge test` does.

What was confirmed this way:

- **A genuine, non-staged disagreement.** Window `0x…18075` resolved with `signal-quant` voting Up and both `signal-ai-a` and `signal-ai-b` independently voting Down, correctly tallied 1-Up/2-Down, resolved Down, and traded via a real DreamDEX order.
- **A genuine below-threshold, no-trade window.** Only one signer committed within the window, and the contract correctly resolved to no trade via `finalize()` rather than guessing — the fail-closed path working as designed, not a bug.
- **Unanimous windows.** Further windows resolved 3-of-3 unanimous and executed correctly.
- `apps/web` was separately verified against the live contract using headless Chromium (Playwright) — it correctly rendered real on-chain history, including the genuine disagreement window `0x…18075`, and was also checked against a recorded demo-mode fixture (`?demo=1&scenario=disagreement`).

See the repository root `README.md` ("What's actually deployed") for the transaction links backing each of these. Re-running this verification requires manually operating the live services against testnet again; nothing here runs automatically or on a schedule.

## Known untested paths

- **No automated tests exist for the service layer** (`signal-quant`, `signal-ai-a`, `signal-ai-b`, `executor`), `apps/web`, or `packages/shared`. Only the contracts layer has a real automated suite.
- **A voided-market redemption has not been observed, live or automated.** Every window run so far settled inside the test window, before reaching DreamDEX's own expiry, so `executor`'s handling of a voided/expired market's claim path is unverified in either form.
- **Fuzz/invariant tests on the contract's vote-tally arithmetic** do not exist. The tally logic is exercised only by the 14 fixed-scenario tests above, not by property-based testing.
- **A fork test against live Shannon testnet state**, and gas-limit stress testing under realistic Somnia gas pricing, do not exist for the contract layer.
- **`hashVote`'s off-chain/on-chain equivalence** (`packages/shared/src/hashVote.ts`'s off-chain `encodeAbiParameters` call vs. the on-chain `ConsensusVoting.hashVote`) has not been checked by any automated test — a silent mismatch here would break every service's commit/reveal flow without any test catching it.
- **`packages/shared`'s exported ABI/address constants** have not been checked against `contracts/out/ConsensusVoting.sol/ConsensusVoting.json`'s compiled ABI by any automated test — nothing currently prevents a service from silently drifting from the deployed contract's real interface.

See `docs/roadmap.md`'s "Planned / candidate work" for the specific tests that would close these gaps.

## References

- `docs/contracts.md` — the authoritative source for contract test coverage and the one real bug this suite already caught
- `contracts/test/ConsensusVoting.t.sol` — the actual test file, read directly for this document
- `docs/security.md` — the untrusted-input, circuit-breaker, and partial-failure requirements the services layer's future tests should verify
- `README.md` ("What's actually deployed") — the live transaction record backing every live-verification claim in this document
- `docs/roadmap.md` — what's built, what's a known gap, and what's explicitly future work
- `docs/backend.md`, `docs/ai-agents.md`, `docs/frontend.md` — the layer docs this document summarizes coverage for
