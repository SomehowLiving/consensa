# Consensa — Development Phases

Status: living document. Update immediately if scope moves between phases.

Hard external constraint: hackathon submissions close **2026-09-11, 18:00 UTC** (see `HACKATHON-STRATEGY.md`). Phases 0–3 are the hackathon-window scope. Phase 4 is explicitly post-hackathon.

## Phase 0 — Foundation (this session)

**Goal:** a repository a team can actually divide work across, with no ambiguity about interfaces.

- [x] Monorepo skeleton (`contracts/`, `services/*`, `apps/web`, `packages/shared`, `docs/`)
- [x] `architecture.md`, `phases.md`
- [x] `README.md`
- [x] `packages/shared`: TS types for a commitment/reveal/window, DreamDEX addresses re-exported from verified config, env schema (plus `llm.ts`/`spotHistory.ts`, added once `signal-ai-a`/`signal-ai-b` needed shared, judgment-free infra)
- [x] `contracts/`: `ConsensusVoting.sol` + `IEventContracts.sol` (adapted from the official hackathon template) + Foundry project wired to Somnia Shannon — **14/14 tests passing**
- [x] Layer docs: `docs/contracts.md`, `docs/dreamdex.md`, `docs/somnia.md` (must-not-hallucinate docs, written directly against verified source)
- [x] Layer docs: `docs/backend.md`, `docs/ai-agents.md`, `docs/frontend.md`, `docs/database.md`, `docs/security.md`, `docs/infrastructure.md`, `docs/testing.md`

**Acceptance criteria:** `forge build` succeeds on the contracts package (✅); every doc in the index in `architecture.md` exists and reflects the actual (not aspirational) state of the code (✅); no doc references an unverified Somnia/DreamDEX API as if confirmed — ✅, with one correction made mid-build: `docs/dreamdex.md`/`docs/security.md`/`docs/contracts.md`/`docs/infrastructure.md` originally claimed DreamDEX's operator/split-key model covered Event Contracts trading; direct inspection of `@dreamdex-bot-kit/ec-core` source showed that model is spot-only, and all four docs were corrected before Phase 1 code was written against the wrong assumption.

**Status: Phase 0 complete.** All packages/services below additionally typecheck cleanly (`pnpm run typecheck`) and `apps/web` produces a clean `next build` — built ahead of the phase boundary in one pass rather than strictly gated, since the interfaces were already pinned down. What remains, tracked honestly: none of this has been run against a live testnet deployment yet (no contract is deployed, no funded keys were available while building) — see Phase 1/2's status notes below.

## Phase 1 — Core: one signal, one contract, one trade

**Goal:** the smallest system that proves the trust mechanism end to end on testnet.

- `ConsensusVoting.sol`: commit, reveal, tally, threshold event — deployed to Shannon testnet
- `signal-quant`: reuses `ec-oracle-follow`'s strike/momentum formula (read, don't reimplement — see `docs/ai-agents.md` for why this one is quant, not AI), commits + reveals against a live window
- `executor`: polls for a `Resolved` event, places one real order via `ec-core`'s `placeLimit`. **Corrected from this bullet's original wording**: there is no operator/split-key model on the Event Contracts path (`docs/dreamdex.md` §4) — `executor` signs directly with its own funded key (`PRIVATE_KEY`), which must be kept small by policy, not by any on-chain limit
- Manual verification only: run one full window by hand, confirm a real testnet transaction

**Acceptance criteria:** one full window, from commit to a confirmed on-chain order, run end to end on Shannon testnet, without a human intervening mid-window. Single signer is enough to prove the mechanism at this stage — Phase 2 adds the other two.

**Kill list for this phase:** no AI yet, no frontend yet, no claim-sweep loop yet, no ETH.

**Status: code complete, not yet deployed or run against live testnet.** `ConsensusVoting.sol` is tested (14/14, local Foundry EVM) but not deployed to Shannon — no address exists yet. `signal-quant` and `executor` typecheck cleanly and are structurally ready, but neither has been run against a live RPC or a funded key. Deploying and running one real end-to-end window is the next concrete action, ahead of anything in Phase 2/3.

## Phase 2 — Full consensus + execution safety

**Goal:** the actual three-signal mechanism, plus the failure-mode handling that separates this from a naive bot.

- `signal-ai-a`, `signal-ai-b`: two independently-sourced AI reads, deterministic prompting (temperature 0, fixed seed), each its own signer key
- `ConsensusVoting.sol`: threshold logic (2-of-3 by default, configurable), disagreement → `NoConsensus` event, non-responding signer within the commit deadline → treated as an abstention, not a blocker
- `executor`: claim-sweep loop (`redeem()` against recently-finalized markets — the bot kit's own docs warn this is the failure mode naive bots hit), void-market handling (50/50 refund recorded as a distinct, correct outcome), stale-price halt, order-placement verification (simulate + confirm `OrderPlaced` log, not `tx.status` alone)
- `packages/shared`: the ABI/address surface every service imports, so no service hand-rolls a contract call against a guessed interface

**Acceptance criteria:** a full window where the quant and one AI signal genuinely produce different votes (not staged) is captured on testnet and visible in a raw event log; a voided market is correctly redeemed at 0.5/0.5 without manual intervention; a deliberately delayed/killed signal service does not hang the window past its deadline.

**Status: code complete, not yet exercised on live testnet.** `signal-ai-a`/`signal-ai-b` (momentum vs. mean-reversion framing, deliberately different default providers — see `docs/ai-agents.md`), the threshold/`NoConsensus`/abstention logic (tested at the contract level, 14/14), and `executor`'s claim-sweep/void-handling/order-verification are all written and typecheck cleanly. Not yet verified: an actual LLM API call succeeding end-to-end, a real voided-market redemption, or a genuine (not manually forced) disagreement between the quant and an AI leg — all require a live deployment and funded keys to observe for real.

## Phase 3 — Dashboard + demo mode

**Goal:** what a judge actually sees.

- `apps/web`: dashboard (window countdown, 3 signal cards, consensus badge, position ticket, audit log) reading on-chain state on a fast poll — no Data Streams dependency (see `docs/somnia.md` on why)
- Audit trail page per decision: raw signal outputs, vote tally, tx hash, settlement result, one-click export
- Demo mode: a recorded, replayable window (real historical price action, real signal outputs, replayed against the actual deployed contracts) so the live demo doesn't depend on a natural disagreement occurring in the room, plus a mechanism to deliberately select a window where the quant and AI signals are known to diverge
- Confirm with the hackathon Telegram whether the bot kit's `fakeOracle` address is a real settlement-control path; if yes, wire it into demo mode instead of (or alongside) the recorded-replay approach

**Acceptance criteria:** the full demo script in `HACKATHON-STRATEGY.md` runs start to finish, twice in a row, without a human fixing anything mid-run.

**Status: mostly built, not yet run against a deployment or rehearsed.** The dashboard, all components, both pages, and demo-mode fixtures/loader exist and produce a clean `next build`; three demo scenarios (`live`/`consensus`/`disagreement`) are already populated with fixture data reachable via `?demo=1&scenario=...` today, with no contract deployment required. Not yet done: pointing the live-mode path at a real deployed contract and confirming it actually renders correctly against real chain state (only typechecked/build-verified so far, per `docs/frontend.md` §0); confirming the `fakeOracle` question with the hackathon Telegram; and rehearsing the actual demo script twice in a row per the acceptance criteria above.

## Phase 4 — Post-hackathon (explicitly out of scope for the submission)

Not built during the hackathon window. Listed here so nobody accidentally starts on it early at the expense of Phases 1–3.

- Genuinely independent operators for signer roles (today, one team runs reference implementations of all three — see the Drill Test section of `HACKATHON-STRATEGY.md`)
- Native Somnia Reactivity / Agents integration, if and when confirmed reachable (currently unconfirmed — see `docs/somnia.md`)
- ETH as a second asset; additional window sizes
- Public track-record page, B2B compliance-export product, signal-feed API productization
- Volatility/structured-product layer (the field's #3 finalist idea — deliberately not merged into Consensa's MVP scope)
- A real database + history API (see `docs/database.md` for the triggering condition)

## Kill list (authoritative — supersedes any looser mention elsewhere)

Do not build, at any phase inside the hackathon window:

- Multi-asset support beyond BTC (ETH only as a Phase-2-if-time-remains stretch, never Phase 1)
- A general strategy marketplace or multi-strategy allocator
- A mobile app or native wallet
- A custom oracle or price feed — use what DreamDEX/Somnia already provide
- Options/structured-product legs
- Any wallet-connect flow requiring more than one step before the demo's first payoff
- A relational database (see `docs/database.md`)
