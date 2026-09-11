# Backend Layer — Signal Services & Executor

Four independent Node/TypeScript processes make up Consensa's backend. All four are implemented, typecheck cleanly, and have run live together against Shannon testnet: `ConsensusVoting` is deployed at `0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969`, and the full pipeline has produced real commits, reveals, resolutions, and DreamDEX trades — including a genuine (non-staged) 1-Up/2-Down disagreement in window `0x…18075` that traded correctly on the majority outcome, and a separate window where only one signer showed up and correctly resolved to no trade via `finalize()`. See the repository root `README.md` ("What's actually deployed") for transaction links.

## Purpose

- **`services/signal-quant`** owns computing a deterministic Up/Down vote for BTC using a strike/momentum formula ported from `dreamdex-bot-kit`'s own `ec-oracle-follow` strategy, and committing/revealing it against `ConsensusVoting`.
- **`services/signal-ai-a`** / **`services/signal-ai-b`** each own computing an Up/Down vote via an independent LLM call, with deliberately different analytical framings (momentum vs. mean-reversion — see `docs/ai-agents.md`), and committing/revealing it against `ConsensusVoting`.
- **`services/executor`** is the only service that trades. It watches `ConsensusVoting` for resolved windows, places the corresponding DreamDEX order on a real Up/Down consensus, records the result back on-chain, and runs the claim-sweep loop every cycle.

None of the four owns the consensus decision itself — that's `ConsensusVoting.sol`'s job (`docs/contracts.md`). None of the three signal services owns trading — only `executor` does. No process shares a private key, a running instance, or in-memory state with another — see `docs/contracts.md` for why that separation is the entire point of the commit-reveal design.

## Runtime behavior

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

### Startup, all four services

Each service's `index.ts` first imports `dotenv/config` (must be the first import, before any code reads `process.env`), loads and validates its env schema (fails fast on a missing/malformed required var), and constructs its `ConsensusVotingSigner`. The three signal services additionally call `@dreamdex-bot-kit/ec-core`'s `createExchange` read-only (`withSigner: false` — no `PRIVATE_KEY` ever passed). `executor` calls it with `withSigner: true`, then asserts its configured `EXECUTOR_ADDRESS` matches the address `PRIVATE_KEY` actually derives, failing fast rather than discovering a mismatch mid-window when `recordExecution` would revert `NotExecutor`. Each service registers `SIGINT`/`SIGTERM` handlers and exits cleanly at the next loop boundary.

### One normal cycle — signal-quant, signal-ai-a, signal-ai-b

All three share the same loop shape (`signal-quant/src/index.ts` is the reference; `signal-ai-a`/`signal-ai-b` mirror it exactly):

1. Attempt reveal for anything already locally pending (`PendingRevealStore` — survives a process restart between commit and reveal).
2. Sample the underlying spot price, feed it into a local `SpotHistory`.
3. Find the current actionable BTC window (`selectCurrentBtcWindow` / `window.ts` — see "Interfaces" for why windowId = DreamDEX's own `marketId`).
4. If not already committed, compute a vote (methodology-specific — quant formula or LLM call) and commit its hash.
5. Sleep `POLL_INTERVAL_MS`, repeat.

### One normal cycle — executor

`executor`'s loop (`services/executor/src/index.ts`) instead:

1. Scans `ConsensusVoting`'s `Resolved` events since the last-processed block, via `getResolvedLogsChunked` (`ExecutorStore` tracks the resume point). Chunked because Somnia's RPC rejects `eth_getLogs` ranges wider than 1000 blocks — a real failure hit running this live, fixed by walking backward in 999-block windows with bounded concurrency (`MAX_CONCURRENCY = 12`; sequential fetches measured ~1.1s each against Somnia's RPC, which would fall further behind every cycle after any real downtime).
2. For each new resolved, unprocessed window: if `NoConsensus`, log and move on (nothing to execute, nothing to record — `executed` staying `false` is itself the correct, honest state). If `Up`/`Down`, find the matching DreamDEX market by `windowId`, check it still has enough headroom before expiry, place the order via `ec-core`'s `placeLimit`, and call `recordExecution`.
3. Runs `maybeClaim` every cycle regardless (the claim-sweep, independent of whether a new window resolved this cycle).

## Interfaces

- **On-chain**: every service imports `ConsensusVotingReader`/`ConsensusVotingSigner` from `@consensa/shared` (`packages/shared/src/contract.ts`) — nobody hand-rolls a `viem` contract call against the ABI directly. Signal services call `commit(windowId, commitHash)` then `reveal(windowId, vote, salt)`. `executor` reads `Resolved` events and calls `recordExecution(windowId, orderId, txHash)`.
- **DreamDEX**: every service imports from `@dreamdex-bot-kit/ec-core` (a `file:` workspace dependency onto the sibling `../dreamdex-bot-kit/packages/ec-core` repo) — `createExchange`, `activeMarkets`, `marketOnchain`, `minLeftSec` (read-only, signal services) and additionally `placeLimit`, `maybeClaim` (write, executor only). See `docs/dreamdex.md` for why this package, not the higher-level `@somnia-chain/markets-sdk` directly, and for the corrected key model executor actually uses.
- **LLM (ai-a/ai-b only)**: `@consensa/shared`'s `callChatCompletion`/`parseDirectionalCall` (`packages/shared/src/llm.ts`) — a provider-agnostic OpenAI-compatible chat-completions client. Full input/output contract in `docs/ai-agents.md`.
- **windowId = DreamDEX marketId**: every service's `window.ts` independently derives "the current window" from public chain/indexer state alone — no coordination between processes (coordinating would defeat the point of commit-reveal). The rule: the active BTC binary market on the configured venue with the soonest expiry that still clears the venue's own near-expiry headroom. Any process running this same rule against the same chain state lands on the same market, hence the same `windowId` — because **`windowId` is defined as the DreamDEX market's own on-chain `marketId`** (`packages/shared/src/types.ts`), not a synthetic time bucket. `apps/web` reads the latest windowId directly off `ConsensusVoting`'s own `Committed` events (`apps/web/lib/hooks/useLatestWindowId.ts`) rather than re-deriving DreamDEX's market-selection logic in the browser.
- `window.ts` is intentionally duplicated (not shared as a package) across all three signal services — see `docs/ai-agents.md` for why genuine process independence, not code reuse, is the design goal there. `scaleStrike` (rescaling a raw strike string into spot's units) is likewise duplicated per-service rather than imported across a methodology boundary, on the same principle, even though it costs ~15 duplicated lines three times.
- **Data models**:
  - `PendingReveal` (`packages/shared/src/types.ts`) — a signal service's own local, disk-persisted `(windowId, vote, salt)` it has committed but not yet revealed. Never shared across services; not the source of truth (the on-chain commitment is).
  - `ExecutorStore`'s shape (`services/executor/src/store.ts`) — `lastBlock` (resume point for event scanning) and `processedWindows` (avoid redundant on-chain calls after a restart; the contract's own `AlreadyExecuted` guard is the real backstop).
  - Neither is a database — see `docs/database.md` for why chain state remains the single source of truth for anything that matters.

## Configuration

All four services share: `NETWORK` (default `testnet`), `RPC_URL` (optional override), `CONSENSUS_VOTING_ADDRESS` (required), `POLL_INTERVAL_MS` (default `10000`), `VENUE_ID` (required, DreamDEX venue bytes32 — signal services and executor's `market.ts` both need it to scope market reads), `PRICE_FEED_URL` (optional; testnet has a bundled default, required override on mainnet), and a `STATE_FILE` path (per-service default under `.consensa/`).

Per-service signer keys, each required and never shared: `SIGNER_QUANT_KEY` (signal-quant), `SIGNER_AI_A_KEY` (signal-ai-a), `SIGNER_AI_B_KEY` (signal-ai-b). `executor` instead relies on the bare `PRIVATE_KEY` env var, which `@dreamdex-bot-kit/ec-core`'s `createExchange({ withSigner: true })` reads directly — plus `EXECUTOR_ADDRESS` (required), asserted at startup to match the address `PRIVATE_KEY` derives.

`signal-quant`-specific: `QUANT_MOMENTUM_WINDOW_MS` (default `60000`), `QUANT_VOL_WINDOW_MS` (default `600000`), `QUANT_MAX_SPOT_AGE_MS` (default `15000`), `QUANT_SENSITIVITY` (default `20`), `QUANT_EXPECTED_MOVE` (default `0.0015`), `QUANT_MIN_VOL` (default `0.0002`).

`executor`-specific: `MIN_HEADROOM_SEC` (default `20` — minimum remaining window time before attempting an order), `TRADE_SIZE` (default `1`, flat position size — no dynamic sizing).

`signal-ai-a`/`signal-ai-b`-specific provider/model env vars are covered in `docs/ai-agents.md`.

Deliberately NOT read by any signal service's own config schema: `PRIVATE_KEY`, `DRY_RUN`, `OWNER_ADDRESS`, `OPERATOR_ID` — those belong to `@dreamdex-bot-kit/ec-core`'s own env surface for trading on DreamDEX, and no signal service ever trades. If `PRIVATE_KEY` is present in a signal service's process environment, `ec-core`'s own `loadConfig()` picks it up implicitly (it reads `process.env` directly) — deployments must keep signal-service environments free of it.

## Failure behavior

| Failure | Behavior |
|---|---|
| A signal service's LLM call fails or returns unparseable output | Logged, no vote cast this cycle — the service simply doesn't commit for that window (equivalent to an abstention; `ConsensusVoting` already handles this, `docs/contracts.md`) |
| No actionable BTC window found (e.g. between windows, or too close to expiry) | Logged, cycle skipped — never fabricates a window to vote on |
| `executor` finds a resolved Up/Down window but the DreamDEX market is no longer tradable (locked/expired) | Logged as an honest, unexecuted timing failure — no fabricated `recordExecution` call. See `docs/security.md` |
| `executor`'s `placeLimit` call fails transiently (RPC hiccup, gas spike) | Window is NOT marked locally processed — retried next cycle. A genuinely non-tradable market (handled above) is distinguished from a transient error by returning early rather than throwing |
| Process crash between commit and reveal | `PendingRevealStore` (signal services) / `ExecutorStore` (executor) persist enough state on disk to resume correctly on restart, without re-committing (`AlreadyCommitted` would revert harmlessly anyway) or double-executing |
| `.env` silently not loaded | Real bug hit running these services for the first time against live testnet: `dotenv` was a listed dependency in every service's `package.json` but never actually invoked anywhere. Every `index.ts` now imports `"dotenv/config"` as its first line — typechecking could not have caught this; only actually running it did |

None of this requires manual intervention on a per-cycle basis — every failure path above either retries next cycle or cleanly abstains. Manual intervention is needed if a service's process itself dies (no supervisor/restart policy exists yet, see "Operations") or if `executor`'s hot key runs low on trading funds (no automated top-up or balance alert exists).

## Security boundaries

Covered in full in `docs/security.md`; summary specific to this layer:

- Signal services hold no funds and can only affect their own `commit`/`reveal` calls — see `docs/security.md`'s key inventory.
- `executor` is the one process with real financial exposure, since DreamDEX's operator/split-key model doesn't cover Event Contracts (`docs/dreamdex.md`) — `executor`'s key both signs and holds trading funds directly. Keep its balance small by policy; there is no on-chain limit.
- LLM responses (`signal-ai-a`/`signal-ai-b`) are untrusted input — `parseDirectionalCall` (`packages/shared/src/llm.ts`) fails closed (returns `null`, never a guessed vote) on anything that doesn't strictly parse.

## Operations

Run each service directly with Node/`tsx` from its own directory (see each service's `package.json` scripts) with its own `.env`. There is no process supervisor, container orchestration, or restart policy configured yet — a crashed process stays down until manually restarted; `PendingRevealStore`/`ExecutorStore` make a restart safe, not automatic.

Every service logs to stdout with a consistent `[service-name]` prefix and ISO timestamp (see each `index.ts`'s `log` helper). No structured logging or metrics pipeline exists. The real audit trail is on-chain (`ConsensusVoting`'s events), not these logs — the logs are for operator visibility, not the source of truth.

To diagnose a stuck service: check its stdout for the last logged cycle, then cross-check `ConsensusVoting`'s on-chain state (`getWindow`) for the same windowId directly — the contract's state is authoritative if the two disagree.

## Verification

`contracts/test/ConsensusVoting.t.sol` has 14/14 tests passing (`docs/testing.md`). **No automated tests exist for this layer** (`signal-quant`, `signal-ai-a`, `signal-ai-b`, `executor`) — this is a current, real gap, not a hidden or aspirational claim. Behavior has instead been verified by running the full pipeline live against Shannon testnet: a genuine, non-staged disagreement window (`0x…18075`, quant Up vs. both AI readers Down, correctly resolved and traded), a genuine below-threshold window (only one signer committed, correctly resolved to no trade via `finalize()` rather than guessing), and further windows that resolved 3-of-3 unanimous and executed correctly. Full detail in `docs/testing.md`.

Known gap: a voided-market redemption has not been observed live yet — every window run so far settled inside the test window, before reaching DreamDEX's own expiry. See `docs/roadmap.md`.

## Limits

Each service is a single long-running Node process with an in-process poll loop — no queue, no horizontal scaling. This matches the system's current scope: one asset (BTC), one window at a time. `POLL_INTERVAL_MS` (default 10s across all four) is the main tuning knob; DreamDEX's shortest confirmed window (5 minutes on testnet) sets a hard floor on how coarse this can get before missing a window entirely.

Not goals for this layer today: horizontal scaling, a queue or message bus, structured logging/metrics, cost monitoring for the LLM calls, and dynamic executor position sizing. A fourth or later signal service (more signers) would require a `ConsensusVoting` redesign, not a config change, since the contract's tally logic is bounded to three signers by design (`docs/contracts.md`). See `docs/roadmap.md` for candidate future work, including swapping `signal-quant`'s polling loop for a genuine Somnia Reactivity subscription (`docs/somnia.md`) and recruiting genuinely independent operators for the three signer roles (a config/deployment change, not a code change).
