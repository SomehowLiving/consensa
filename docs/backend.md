# Backend Layer — Signal Services & Executor

Status: living document, describing code that exists and has been verified to typecheck (`pnpm run typecheck` passes in every package listed below) as of this writing. Runtime behavior against a live testnet deployment has NOT been verified — no contract is deployed yet (see `phases.md` Phase 1) and no funded testnet keys were available while writing this. Treat "typechecks cleanly" and "verified to work end-to-end on testnet" as two different claims; only the first is made here.

## 1. Responsibility

Four independent Node/TypeScript processes, each with exactly one job:

- **`services/signal-quant`** — computes a deterministic Up/Down vote for BTC using `dreamdex-bot-kit`'s own `ec-oracle-follow` strike/momentum formula (ported, not reinvented — see §4), commits and reveals it against `ConsensusVoting`.
- **`services/signal-ai-a`** / **`services/signal-ai-b`** — compute an Up/Down vote via an independent LLM call each, with deliberately different analytical framings (momentum vs. mean-reversion — see `docs/ai-agents.md`), commit and reveal against `ConsensusVoting`.
- **`services/executor`** — the only service that trades. Watches `ConsensusVoting` for resolved windows, places the corresponding DreamDEX order on a real Up/Down consensus, records the result back on-chain, and runs the claim-sweep loop every cycle.

No process shares a private key, a running instance, or an in-memory state with another — see `docs/contracts.md` §2 for why that separation is the entire point of the commit-reveal design.

## 2. Architecture

```mermaid
flowchart LR
    subgraph SQ["signal-quant"]
        SQW[window.ts: find active BTC market]
        SQM[model.ts: ported ec-oracle-follow formula]
    end
    subgraph SAA["signal-ai-a"]
        SAAW[window.ts: same discovery, separate copy]
        SAAM[model.ts: momentum-framed LLM prompt]
    end
    subgraph SAB["signal-ai-b"]
        SABW[window.ts: same discovery, separate copy]
        SABM[model.ts: mean-reversion-framed LLM prompt]
    end
    subgraph EX["executor"]
        EXM[market.ts: find market by windowId]
        EXS[store.ts: local block/processed tracker]
    end
    SQW --> SQM --> CV[(ConsensusVoting)]
    SAAW --> SAAM --> CV
    SABW --> SABM --> CV
    CV -- Resolved event --> EXM --> DreamDEX[(DreamDEX Event Contract)]
    EX -- maybeClaim --> DreamDEX
    EX -- recordExecution --> CV
```

Each signal service's `index.ts` runs the same shape of loop (see `signal-quant/src/index.ts` as the reference; `signal-ai-a`/`signal-ai-b` mirror it exactly, per their own file headers):

1. Attempt reveal for anything already locally pending (`PendingRevealStore` — survives a process restart between commit and reveal).
2. Sample the underlying spot price, feed it into a local `SpotHistory`.
3. Find the current actionable BTC window (`selectCurrentBtcWindow` / `window.ts` — see §4 for why windowId = DreamDEX's own `marketId`).
4. If not already committed, compute a vote (methodology-specific — quant formula or LLM call) and commit its hash.
5. Sleep `POLL_INTERVAL_MS`, repeat. Exits cleanly on `SIGINT`/`SIGTERM`.

`executor`'s loop (`services/executor/src/index.ts`) instead:

1. Scans `ConsensusVoting`'s `Resolved` events since the last-processed block (`ExecutorStore`).
2. For each new resolved, unprocessed window: if `NoConsensus`, log and move on (nothing to execute, nothing to record — `executed` staying `false` is itself the correct, honest state). If `Up`/`Down`, find the matching DreamDEX market by `windowId` (§4), check it still has enough headroom before expiry, place the order via `ec-core`'s `placeLimit`, and call `recordExecution`.
3. Runs `maybeClaim` every cycle regardless (the claim-sweep, independent of whether a new window resolved this cycle).

## 3. Interfaces / APIs

- **On-chain**: every service imports `ConsensusVotingReader`/`ConsensusVotingSigner` from `@consensa/shared` (`packages/shared/src/contract.ts`) — nobody hand-rolls a `viem` contract call against the ABI directly.
- **DreamDEX**: every service imports from `@dreamdex-bot-kit/ec-core` (a `file:` workspace dependency onto the sibling `../dreamdex-bot-kit/packages/ec-core` repo) — `createExchange`, `activeMarkets`, `marketOnchain`, `minLeftSec` (read-only, signal services) and additionally `placeLimit`, `maybeClaim` (write, executor only). See `docs/dreamdex.md` §2 for why this package, not the higher-level `@somnia-chain/markets-sdk` directly, and §4 for the corrected key model executor actually uses.
- **LLM (ai-a/ai-b only)**: `@consensa/shared`'s `callChatCompletion`/`parseDirectionalCall` (`packages/shared/src/llm.ts`) — a provider-agnostic OpenAI-compatible chat-completions client. See `docs/ai-agents.md`.

## 4. Dependencies and a key design decision: windowId = DreamDEX marketId

Every service's `window.ts` independently derives "the current window" from public chain/indexer state alone — no coordination between processes (coordinating would defeat the point of commit-reveal). The rule: the active BTC binary market on the configured venue with the soonest expiry that still clears the venue's own near-expiry headroom. Any process running this same rule against the same chain state lands on the same market, hence the same `windowId` — because **`windowId` is defined as the DreamDEX market's own on-chain `marketId`** (`packages/shared/src/types.ts`), not a synthetic time bucket.

This resolved a real cross-workstream inconsistency: the frontend was independently scaffolded with a placeholder `keccak256(asset, windowStart)` windowId scheme before this convention existed anywhere in the repo (see `apps/web/lib/windowId.ts`'s own "RESOLVED" header and `apps/web/lib/hooks/useLatestWindowId.ts`, which fixed it by reading the latest windowId directly off `ConsensusVoting`'s own `Committed` events instead of re-deriving DreamDEX's market-selection logic in the browser).

`window.ts` is intentionally duplicated (not shared as a package) across all three signal services — see `docs/ai-agents.md` for why genuine process independence, not code reuse, is the design goal there. The one truly generic piece (`scaleStrike`, rescaling a raw strike string into spot's units) is likewise duplicated per-service rather than imported across a methodology boundary, on the same principle, even though it costs ~15 duplicated lines three times.

## 5. Data models

- **`PendingReveal`** (`packages/shared/src/types.ts`) — a signal service's own local, disk-persisted `(windowId, vote, salt)` it has committed but not yet revealed. Never shared across services; not the source of truth (the on-chain commitment is).
- **`ExecutorStore`**'s shape (`services/executor/src/store.ts`) — `lastBlock` (resume point for event scanning) and `processedWindows` (avoid redundant on-chain calls after a restart; the contract's own `AlreadyExecuted` guard is the real backstop).
- Neither is a database — see `docs/database.md` for why chain state remains the single source of truth for anything that matters.

## 6. Security model

Covered in full in `docs/security.md`; summary specific to this layer:

- Signal services hold no funds and can only affect their own `commit`/`reveal` calls — see `docs/security.md` §1's key inventory.
- `executor` is the one process with real financial exposure, since (corrected finding, `docs/dreamdex.md` §4) DreamDEX's operator/split-key model doesn't cover Event Contracts — `executor`'s key both signs and holds trading funds directly. Keep its balance small by policy; there is no on-chain limit.
- LLM responses (`signal-ai-a`/`signal-ai-b`) are untrusted input — `parseDirectionalCall` (`packages/shared/src/llm.ts`) fails closed (returns `null`, never a guessed vote) on anything that doesn't strictly parse.

## 7. Failure modes

| Failure | Behavior |
|---|---|
| A signal service's LLM call fails or returns unparseable output | Logged, no vote cast this cycle — the service simply doesn't commit for that window (equivalent to an abstention; `ConsensusVoting` already handles this, `docs/contracts.md` §7) |
| No actionable BTC window found (e.g. between windows, or too close to expiry) | Logged, cycle skipped — never fabricates a window to vote on |
| `executor` finds a resolved Up/Down window but the DreamDEX market is no longer tradable (locked/expired) | Logged as an honest, unexecuted timing failure — no fabricated `recordExecution` call. See `docs/security.md` §6 |
| `executor`'s `placeLimit` call fails transiently (RPC hiccup, gas spike) | Window is NOT marked locally processed — retried next cycle. A genuinely non-tradable market (handled above) is distinguished from a transient error by returning early rather than throwing |
| Process crash between commit and reveal | `PendingRevealStore` (signal services) / `ExecutorStore` (executor) persist enough state on disk to resume correctly on restart, without re-committing (`AlreadyCommitted` would revert harmlessly anyway) or double-executing |

## 8. Testing strategy

**No automated tests exist yet for this layer** (contracts has 14/14 — see `docs/testing.md`; this layer has typechecking only as of this writing). This is a real, tracked gap, not an oversight to hide: Phase 2 (`phases.md`) should add at minimum: a unit test for `parseDirectionalCall`'s malformed-input handling (`packages/shared`), a unit test for `scaleStrike`/`estimateUp` (the ported quant math, `signal-quant/src/model.ts`), and an integration test against a local anvil fork exercising one full commit→reveal→resolve→execute cycle with all four services' actual logic (not mocks) before trusting this on real testnet funds.

## 9. Observability

Every service logs to stdout with a consistent `[service-name]` prefix and ISO timestamp (see each `index.ts`'s `log` helper). No structured logging or metrics pipeline exists yet — a Phase 4 item, not built for the hackathon window. The real audit trail is on-chain (`ConsensusVoting`'s events), not these logs — the logs are for operator visibility during the demo, not the source of truth.

## 10. Scalability considerations

Each service is a single long-running Node process with an in-process poll loop — no queue, no horizontal scaling, appropriate for the hackathon's single-asset, single-window-at-a-time scope. `POLL_INTERVAL_MS` (default 10s across all four) is the main tuning knob; DreamDEX's shortest confirmed window (5 minutes on testnet) sets a hard floor on how coarse this can get before missing a window entirely.

## 11. Integration points

- `ConsensusVoting.sol` (`docs/contracts.md`) — every service's core dependency.
- `@dreamdex-bot-kit/ec-core` (`docs/dreamdex.md`) — the DreamDEX integration surface.
- `apps/web` (`docs/frontend.md`) — reads the same on-chain state these services write, independently, via polling; no direct coupling between backend and frontend beyond the shared contract.

## 12. Future extension points

- Swapping `signal-quant`'s polling loop for a genuine Somnia Reactivity subscription, if confirmed reachable (`docs/somnia.md` §6) — an isolated change to `index.ts`'s trigger mechanism, not to `model.ts`'s logic.
- A fourth+ signal service (more signers) would require a `ConsensusVoting` redesign, not a config change — see `docs/contracts.md` §12.
- Recruiting genuinely independent operators for the three signer roles (`phases.md` Phase 4) requires no code change at all — only that different parties run copies of `signal-quant`/`signal-ai-a`/`signal-ai-b` with their own keys, which the architecture already supports.
