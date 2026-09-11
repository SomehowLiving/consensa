# Roadmap and known limitations

What's planned, and what's currently limited about the running system. This is a living list, not a schedule — nothing here has a committed date.

## Known limitations (true right now)

- **The three signers are one team today, not three unrelated parties.** `ConsensusVoting.sol` enforces that three distinct, cryptographically separate addresses must independently commit and reveal — it has no way to enforce who's behind each key. See `docs/security.md`.
- **`executor` holds a funded hot key directly**, with no on-chain custody separation on the Event Contracts path (DreamDEX's fund/operator split-key scheme covers only its spot-trading product). The only current mitigation is keeping that key's balance small by policy. See ADR-003 and `docs/security.md`.
- **The claim/redeem sweep runs in dry-run mode by default.** `@dreamdex-bot-kit/ec-core` defaults `DRY_RUN` to `true` unless explicitly set to `false`; `services/executor/.env` does not currently set it, so `maybeClaim` logs what it would redeem without submitting the transaction. Trade placement (`placeLimit`) is unaffected — it has no dry-run gate and executes for real. See `docs/security.md`.
- **A voided-market redemption hasn't been observed live yet** — every window run so far settled inside the test window, before reaching DreamDEX's own expiry.
- **The dashboard shows recent history, not complete history.** Event scans are bounded to a rolling lookback window (currently 250,000 blocks), not the contract's full lifetime — see ADR-005. Older windows remain verifiable directly on-chain, just not surfaced in the UI.
- **No automated tests exist for the service layer** (`services/*`, `apps/web`, `packages/shared`). Contract-layer behavior is tested (14/14, `contracts/test/ConsensusVoting.t.sol`); service-layer behavior has been verified by running the full pipeline live against Shannon testnet, not by an automated suite. See `docs/testing.md`.
- **The owner key is a single EOA, not a multisig or timelock.** It can rotate signers/executor and pause new windows; it cannot alter a resolved window or touch DreamDEX funds directly.
- **One asset (BTC), one team's three signers, no live redundancy.** Deliberate current scope, not a hidden ceiling.
- **No rollback or recovery tooling exists.** `ConsensusVoting` isn't upgradeable, so fixing a contract bug means deploying a new instance and repointing every service at it, with no in-flight state migration. Each service's local `STATE_FILE` isn't backed up. There's no deploy pipeline for `services/*` or `apps/web`, so recovering from a bad deploy is manual (stop, fix, restart). See `docs/infrastructure.md`.

## Planned / candidate work

Roughly in order of what would matter most next, not a committed sequence:

- **Genuinely independent signer operators.** The contract already enforces address-level separation; moving from one team running reference implementations of all three to unrelated parties running their own is an operational change, not a contract change.
- **An indexer**, once the bounded-lookback limitation (ADR-005) or query patterns beyond "recent history" actually require one. See `docs/database.md` for the triggering condition and a sketch of what it would look like.
- **Enable `DRY_RUN=false` for the executor's claim sweep** once its behavior has been reviewed and deliberately opted into, rather than left at the toolkit's conservative default.
- **A multisig/timelock for the contract owner role**, replacing the single EOA.
- **Service-layer automated tests** — unit tests for the quant model's math (`estimateUp`/`scaleStrike`, `signal-quant/src/model.ts`) and malformed-LLM-response handling (`parseDirectionalCall`), a test verifying `hashVote`'s off-chain `encodeAbiParameters` call produces bit-identical output to the on-chain `ConsensusVoting.hashVote` (a mismatch here would silently break every service's commit/reveal flow), a check that `packages/shared`'s exported ABI/address constants match `contracts/out/ConsensusVoting.sol/ConsensusVoting.json`'s compiled ABI, executor tests for order-placement verification (confirm a real fill/tx hash before calling `recordExecution`), the claim-sweep loop (`maybeClaim`), and voided-market handling, and an integration test against a local anvil fork exercising a full commit → reveal → resolve → execute cycle with all four services' real logic (not mocks).
- **ETH as a second asset**, additional window sizes.
- **Native Somnia Reactivity / Agents integration**, if and when confirmed reachable in the sponsor's own tooling (currently unconfirmed — see `docs/somnia.md`). Would replace the executor's polling loop with a subscribed effect; no change to `ConsensusVoting.sol` itself.
- **A public track-record page / signal-feed API**, once there's a real history worth productizing.

## Explicitly out of scope for now

Not because these are bad ideas — because building them now would trade a small, verifiable core for a wider, shallower surface:

- A general strategy marketplace or multi-strategy allocator.
- A mobile app or native wallet.
- A custom oracle or price feed — use what DreamDEX/Somnia already provide.
- Options or structured-product legs on top of Event Contracts.
- A relational database (see `docs/database.md` for the reasoning and the triggering condition to revisit this).

## Project history

The phase-by-phase build record — what was built when, the real bugs found only by running the system live, and the original hackathon submission context — is archived at [`docs/archive/hackathon/`](archive/hackathon/), not maintained as current documentation.
