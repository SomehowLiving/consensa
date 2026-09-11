# Submission notes (archived)

This is the original phase-by-phase build record from the Somnia × DreamDEX Event Contracts hackathon (DoraHacks; submissions closed 2026-09-11 18:00 UTC). Kept for project history — not maintained as current documentation. For the system's actual current state, see the top-level `README.md` and `docs/`; for planned work, see `docs/roadmap.md`.

## 2026-09-09 update: the full mechanism verified live on Shannon testnet

`ConsensusVoting` deployed at `0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969`. All four services ran together against it for real, producing three complete windows — including one genuine (not staged) disagreement: window `0x...18075` resolved quant=Up vs. ai-a=Down vs. ai-b=Down → majority Down → a real DreamDEX order (`placeLimit`, tx `0x278467bb...`) → a real `recordExecution` call (tx `0x76dd6d1b...`), all independently confirmed via `cast` against chain state, not just service logs.

Four real bugs were found and fixed only by actually running this, none of which typechecking could have caught:

- `dotenv` was never invoked despite being a listed dependency — no service ever loaded its own `.env`.
- Somnia's `eth_getLogs` rejects ranges over 1000 blocks — broke `executor` and would have broken the frontend's live-mode hooks identically.
- Somnia's real gas cost for deploying `ConsensusVoting` is ~32M gas, roughly 7-20x what Foundry's local gas estimation predicted.
- Groq's model lineup had moved on from this repo's original default (`llama-3.3-70b-versatile` no longer exists on their API).

## Phase 0 — Foundation

**Goal:** a repository a team could divide work across, with no ambiguity about interfaces.

- Monorepo skeleton (`contracts/`, `services/*`, `apps/web`, `packages/shared`, `docs/`)
- `architecture.md`, `phases.md`, `README.md`
- `packages/shared`: TS types for commitment/reveal/window, DreamDEX addresses, env schema
- `contracts/`: `ConsensusVoting.sol` + `IEventContracts.sol` (adapted from the official DreamDEX hackathon template) + Foundry project wired to Somnia Shannon — 14/14 tests passing
- Layer docs for every component, written directly against verified source

**Correction made mid-build:** `docs/dreamdex.md`/`docs/security.md`/`docs/contracts.md`/`docs/infrastructure.md` originally claimed DreamDEX's operator/split-key model covered Event Contracts trading. Direct inspection of `@dreamdex-bot-kit/ec-core` source showed that model is spot-only; all four docs were corrected before Phase 1 code was written against the wrong assumption.

**Status: complete.** Every package additionally typechecked cleanly and `apps/web` produced a clean `next build`, built ahead of the phase boundary since interfaces were already pinned down.

## Phase 1 — Core: one signal, one contract, one trade

**Goal:** the smallest system that proves the trust mechanism end to end on testnet.

- `ConsensusVoting.sol`: commit, reveal, tally, threshold event — deployed to Shannon testnet
- `signal-quant`: reused `ec-oracle-follow`'s strike/momentum formula, committed + revealed against a live window
- `executor`: polled for a `Resolved` event, placed one real order via `ec-core`'s `placeLimit`
- Manual verification: one full window run by hand, confirmed as a real testnet transaction

**Kill list for this phase:** no AI yet, no frontend yet, no claim-sweep loop yet, no ETH.

**Status: done, verified live.** Deployed to Shannon testnet at `0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969` (deploy required `--gas-limit 45000000` — Foundry's local gas estimate undershot Somnia's real requirement by ~7-20x). `signal-quant` discovered a live BTC market, computed a real vote via the ported formula, and committed/revealed on-chain. `executor` placed a real order and called `recordExecution`. All independently verified via `cast`, not just service logs.

## Phase 2 — Full consensus + execution safety

**Goal:** the actual three-signal mechanism, plus the failure-mode handling that separates this from a naive bot.

- `signal-ai-a`, `signal-ai-b`: two independently-sourced AI reads, each its own signer key
- `ConsensusVoting.sol`: threshold logic, `NoConsensus` on disagreement, non-responding signer treated as abstention
- `executor`: claim-sweep loop, void-market handling, stale-price halt, order-placement verification
- `packages/shared`: the ABI/address surface every service imports

**Status: done, verified live — including the exact scenario this phase existed to prove.** `signal-ai-a` (OpenRouter, `openai/gpt-4o-mini`) and `signal-ai-b` (Groq, `openai/gpt-oss-20b` — the original default model no longer existed on Groq's API, corrected after a live 404) both cast real votes from real LLM calls. Window `0x...18075`: quant voted Up, ai-a and ai-b both independently voted Down — a genuine, non-staged disagreement. `ConsensusVoting` correctly tallied 1 Up / 2 Down and resolved Down; `executor` correctly traded the majority outcome. Two further real windows resolved 3-of-3 unanimous Down, also correctly executed. Not yet observed live: a voided-market redemption (no window reached its DreamDEX expiry in the window tested) — still true today, tracked in `docs/roadmap.md`.

## Phase 3 — Dashboard + demo mode

See `docs/archive/hackathon/demo-plan.md` for the demo-specific detail. Summary: `apps/web` shipped a live dashboard reading on-chain state on a fast poll, an audit trail page per decision, and a recorded-replay demo mode so a live demo didn't depend on a natural disagreement occurring in the room.

**Status: done, verified live with a real browser.** The dashboard defaulted to the real deployed contract with no env setup required, and was driven with headless Chromium against it, not just typechecked — including rendering the genuine disagreement window `0x...18075`. Two real bugs were found only by doing this (scanning from block 0 against a chain already at block ~483.8M effectively hung forever; sequential chunk-fetching took 35-75+ seconds even once bounded) — both fixed, see ADR-005.

## Phase 4 — explicitly out of scope for the submission

Listed at submission time so no one started on it early at the expense of Phases 1-3. Current status of each item now lives in `docs/roadmap.md`:

- Genuinely independent operators for signer roles
- Native Somnia Reactivity / Agents integration, if and when confirmed reachable
- ETH as a second asset; additional window sizes
- Public track-record page, signal-feed API productization
- A real database + history API
