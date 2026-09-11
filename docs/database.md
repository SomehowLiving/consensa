# Storage and indexing

## Current state

No database exists. Chain state is the authoritative record: `apps/web` and `services/*` both read `ConsensusVoting.sol` directly, and nothing else exists to read from. See ADR-004.

## What replaces it

Direct on-chain reads. `apps/web` reads via `viem`/`wagmi`, polling every 4 seconds (`lib/hooks/useChainWindow.ts`, `useChainAuditLog.ts`, `useLatestWindowId.ts`). Every commit, reveal, resolution, and execution record is a chain event and a piece of chain storage; anyone — the frontend, a script, an auditor — can reconstruct the full history of any window by reading `getWindow(windowId)` or replaying `Committed`/`Revealed`/`Resolved`/`ExecutionRecorded` logs. `IBinaryMarket.isResolved()`, `isVoided()`, `payoutNumerators()` on DreamDEX's own contracts are read live the same way, never cached into a local table that could drift from what actually happened on-chain.

These reads are bounded by a rolling lookback window, not scanned from genesis or from a fixed deploy block — see ADR-005 and `docs/frontend.md`'s Limits section for the mechanism and the two chain-specific constraints (Somnia's 1000-block `eth_getLogs` cap, and unbounded scan cost growing with the contract's age) that made a rolling window necessary.

Two local, per-process files provide restart-recovery state only — never a canonical record, and never read by any other service or by the frontend:

- **`packages/shared/src/pendingRevealStore.ts`'s `PendingRevealStore`** — holds the `(vote, salt)` pair a signal service has committed but not yet revealed, keyed by windowId, so a process restart between commit and reveal doesn't strand a window it can no longer open. One JSON file per service. A corrupt or missing file is treated as empty; the worst case is a duplicate on-chain commit attempt, which reverts harmlessly (`AlreadyCommitted`).
- **`services/executor/src/store.ts`'s `ExecutorStore`** — holds the last block scanned for `Resolved` events (so a restart doesn't rescan from genesis) and which windowIds have already been attempted (so a restart doesn't redundantly retry a window whose `recordExecution` already succeeded — the contract's own `AlreadyExecuted` guard is the real backstop; this just avoids a wasted call). A corrupt or missing file is treated as empty.

Both stores are scoped to one service's own process. Neither is ever consulted to decide "did consensus happen" or "did the trade fire" — that question is answered only by `ConsensusVoting.getWindow()`/`isResolved()` and DreamDEX's own market state.

## Current limitation

The bounded lookback means recent history, not complete history. A window older than the rolling window (currently 250,000 blocks, roughly several hours of activity at Somnia's measured block rate) will not appear in the dashboard's history or audit log, even though it's still fully verifiable directly on Shannon's own explorer or via a direct contract read. See ADR-005's Consequences for the full account.

## When an indexer becomes necessary

The trigger: a future feature needs paginated, filterable, or aggregated queries over the full window history — e.g., "win rate over the last 30 days," "all windows where the quant and an AI signal disagreed" — faster than re-scanning chain events on every request, or genuinely complete history is required rather than a bounded recent window. That trigger has not been hit: no page or API in this system currently needs unbounded historical queries. See `docs/roadmap.md` for where this sits relative to other planned work.

## Sketch, if one is built

This is an unbuilt design sketch, not a roadmap commitment — see `docs/roadmap.md` for actual sequencing. If and when the trigger above is hit, the schema should mirror the on-chain entities directly rather than inventing a new shape — the database would become an indexed *cache* of chain truth, not a competing source of it:

```
windows
  window_id        bytes32 (PK)
  first_commit_at  timestamp
  commit_deadline  timestamp
  reveal_deadline  timestamp
  outcome          enum(Pending, Up, Down, NoConsensus)
  up_votes         smallint
  down_votes       smallint
  executed         boolean
  dreamdex_order_id  bigint (nullable)
  dreamdex_tx_hash   bytes32 (nullable)

commitments
  window_id     bytes32 (FK -> windows)
  signer        address
  commit_hash   bytes32
  commit_block  bigint
  PRIMARY KEY (window_id, signer)

reveals
  window_id     bytes32 (FK -> windows)
  signer        address
  vote          enum(Down, Up)
  reveal_block  bigint
  PRIMARY KEY (window_id, signer)

executions
  window_id          bytes32 (PK, FK -> windows)
  dreamdex_order_id  bigint
  dreamdex_tx_hash   bytes32
  outcome            enum   -- e.g. filled, voided-refund
```

A populate strategy (a chain-indexing worker replaying `Committed`/`Revealed`/`Resolved`/`ExecutionRecorded` from a checkpoint block) and a choice of engine (Postgres is the obvious default; nothing here requires a specific one) are both open decisions for whoever picks this up, if it's picked up.
