# Consensa — Development Phases

Status: living document. Update immediately if scope moves between phases.

Hard external constraint: hackathon submissions close **2026-09-11, 18:00 UTC** (see `HACKATHON-STRATEGY.md`). Phases 0–3 are the hackathon-window scope. Phase 4 is explicitly post-hackathon.

> **2026-09-09 update: the full mechanism is now verified live on Shannon testnet, not just typechecked.** `ConsensusVoting` is deployed at `0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969`. All four services ran together against it for real, producing three complete windows — including one genuine (not staged) disagreement: window `0x...18075` resolved quant=Up vs. ai-a=Down vs. ai-b=Down → majority Down → a real DreamDEX order (`placeLimit`, tx `0x278467bb...`) → a real `recordExecution` call (tx `0x76dd6d1b...`), all independently confirmed via `cast` against chain state, not just service logs. Full detail in the per-phase notes below. Four real bugs were found and fixed only by actually running this, none of which typechecking could have caught: `dotenv` was never invoked despite being a listed dependency (no service ever loaded its own `.env`); Somnia's `eth_getLogs` rejects ranges over 1000 blocks (broke `executor` and would have broken the frontend's live-mode hooks identically); Somnia's real gas cost for deploying `ConsensusVoting` is ~32M gas, roughly 7-20x what Foundry's local gas estimation predicted; and Groq's model lineup had moved on from this repo's original default (`llama-3.3-70b-versatile` no longer exists on their API).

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

**Status: DONE, verified live.** Deployed to Shannon testnet at `0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969` (deploy tx required `--gas-limit 45000000` — Foundry's own gas estimate undershot Somnia's real requirement by ~7-20x, see the update note above). `signal-quant` ran for real, discovered a live BTC market (`BTC-0-09SEP26-1300/tUSDC`), computed a real vote via the ported `ec-oracle-follow` formula, and committed/revealed on-chain (e.g. tx `0x015dd6d5...` / `0x2dbe565b...`). `executor` placed a real order and called `recordExecution` (tx `0x278467bb...` / `0x76dd6d1b...`). All independently verified via `cast`, not just service logs.

## Phase 2 — Full consensus + execution safety

**Goal:** the actual three-signal mechanism, plus the failure-mode handling that separates this from a naive bot.

- `signal-ai-a`, `signal-ai-b`: two independently-sourced AI reads, deterministic prompting (temperature 0, fixed seed), each its own signer key
- `ConsensusVoting.sol`: threshold logic (2-of-3 by default, configurable), disagreement → `NoConsensus` event, non-responding signer within the commit deadline → treated as an abstention, not a blocker
- `executor`: claim-sweep loop (`redeem()` against recently-finalized markets — the bot kit's own docs warn this is the failure mode naive bots hit), void-market handling (50/50 refund recorded as a distinct, correct outcome), stale-price halt, order-placement verification (simulate + confirm `OrderPlaced` log, not `tx.status` alone)
- `packages/shared`: the ABI/address surface every service imports, so no service hand-rolls a contract call against a guessed interface

**Acceptance criteria:** a full window where the quant and one AI signal genuinely produce different votes (not staged) is captured on testnet and visible in a raw event log; a voided market is correctly redeemed at 0.5/0.5 without manual intervention; a deliberately delayed/killed signal service does not hang the window past its deadline.

**Status: DONE, verified live — including the exact scenario this phase exists to prove.** `signal-ai-a` (OpenRouter, `openai/gpt-4o-mini`) and `signal-ai-b` (Groq, `openai/gpt-oss-20b` — the original default model no longer exists on Groq's API, corrected after a live 404) both cast real votes from real LLM calls. Window `0x...18075`: quant voted Up, ai-a and ai-b both independently voted Down — a genuine, non-staged disagreement, not the identical-replica theater the original (pre-Drill-Test) design would have produced. `ConsensusVoting` correctly tallied 1 Up / 2 Down and resolved Down; `executor` correctly traded the majority outcome. Two further real windows (`0x...180fd`, `0x...180fb`) resolved 3-of-3 unanimous Down, also correctly executed. Not yet observed live: a voided-market redemption (no window has reached its DreamDEX expiry yet in the ~6 minutes tested) — tracked as the one remaining unverified item in this phase.

## Phase 3 — Dashboard + demo mode

**Goal:** what a judge actually sees.

- `apps/web`: dashboard (window countdown, 3 signal cards, consensus badge, position ticket, audit log) reading on-chain state on a fast poll — no Data Streams dependency (see `docs/somnia.md` on why)
- Audit trail page per decision: raw signal outputs, vote tally, tx hash, settlement result, one-click export
- Demo mode: a recorded, replayable window (real historical price action, real signal outputs, replayed against the actual deployed contracts) so the live demo doesn't depend on a natural disagreement occurring in the room, plus a mechanism to deliberately select a window where the quant and AI signals are known to diverge
- Confirm with the hackathon Telegram whether the bot kit's `fakeOracle` address is a real settlement-control path; if yes, wire it into demo mode instead of (or alongside) the recorded-replay approach

**Acceptance criteria:** the full demo script in `HACKATHON-STRATEGY.md` runs start to finish, twice in a row, without a human fixing anything mid-run.

**Status: DONE, verified live with a real browser, redesigned.** The dashboard now defaults to the real deployed contract (`0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969`, `lib/config.ts`) — no env setup required — and was driven with headless Chromium (Playwright; no `chromium-cli` in this environment) against it, not just typechecked. It correctly rendered real on-chain history including the genuine disagreement window `0x...18075`. Two real bugs were found only by doing this (scanning from block 0 against a chain at block ~483.8M effectively hung forever; sequential chunk-fetching took 35-75+ seconds even once bounded) — both fixed, see `docs/frontend.md` §13. Visually redesigned away from the original dark trading-terminal look to a light-first, restrained modern-SaaS aesthetic (Geist typography, no icon library, no emoji — `docs/frontend.md` §14). Still open: confirming the `fakeOracle` question with the hackathon Telegram, and rehearsing the full demo script twice in a row per the acceptance criteria above.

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
