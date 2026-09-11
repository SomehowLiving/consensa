# ADR-005: Use bounded RPC event scans until an indexer exists

## Status

Accepted, with a known limitation. Implemented in `apps/web/lib/chunkedLogs.ts`, `apps/web/lib/config.ts`, and `services/executor/src/index.ts`.

## Context

Reading chain history via `eth_getLogs` on Somnia has two real constraints, both found by running the system live rather than by reading documentation:

1. Somnia rejects any `eth_getLogs` range wider than 1000 blocks per call. Scanning from the contract's deploy block (or from genesis) in one call fails outright once the chain has advanced past that range — which, at Somnia's measured rate of roughly 10 blocks/second, is a matter of minutes.
2. Even chunked into 1000-block windows, the number of chunks grows without bound as the contract stays deployed and the chain advances — scanning from a fixed deploy block, unbounded, meant a page load 44 hours after deployment had to walk over 1,600 chunks sequentially, taking a minute or more.

## Decision

Every scan starts at `max(deployBlock, latestBlock − lookbackBlocks)`, not at the fixed deploy block — a rolling window (`EVENT_SCAN_LOOKBACK_BLOCKS = 250_000` in `apps/web/lib/config.ts`, roughly several hours of activity at the measured block rate) rather than the contract's entire lifetime. Chunks within that window are fetched concurrently, bounded to a fixed concurrency limit, rather than one at a time.

## Consequences

- Page-load and executor catch-up time is bounded regardless of how long the contract has been deployed — worst case is a fixed number of chunks, not a number that grows with the contract's age.
- **This is a real, current limitation, not just a historical note**: a window older than the lookback bound will not appear in the dashboard's history or audit log, even though it's still fully verifiable directly on Shannon's own explorer or via a direct contract read (`getWindow(windowId)`). The dashboard shows recent history, not complete history.
- The correct fix for "show complete history forever" is a proper indexer that back-fills once and only watches new blocks going forward — see `docs/database.md` and `docs/roadmap.md`. This bound is what makes the system usable today without one; it is not a substitute for one at any real scale.
