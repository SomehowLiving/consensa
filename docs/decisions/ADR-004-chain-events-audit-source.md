# ADR-004: Treat chain events as the audit source of truth

## Status

Accepted. No database exists anywhere in this repository.

## Context

The dashboard (`apps/web`) and `executor` both need to answer "what happened, and when" — which windows resolved, what the tally was, whether a trade fired. That history could be maintained as a separately-written log (a database row inserted whenever a decision is made), or read directly from the chain events `ConsensusVoting.sol` already emits (`Committed`, `Revealed`, `Resolved`, `ExecutionRecorded`).

A separately-maintained log can drift from what actually happened — a missed write, a bug in the writer, or an edit after the fact all produce a record that no longer matches chain state, with no way to detect the divergence short of comparing back against the chain anyway.

## Decision

There is no application database. Every event that matters is already emitted on-chain by `ConsensusVoting.sol`; the dashboard and `executor` both read directly from chain state (via `viem`/`wagmi` polling reads and `eth_getLogs`) rather than from any intermediate store. What each service keeps locally (`packages/shared/src/pendingRevealStore.ts`'s `PendingRevealStore`, `services/executor/src/store.ts`'s `ExecutorStore`) is restart-recovery state for that one process — which windows it has already committed to, which resolved windows it has already tried to execute — never a canonical record, and never read by any other service or by the frontend.

## Consequences

- The audit trail cannot drift from reality, because it isn't a separate thing from reality — it's the same chain state everything else reads.
- Every read is bounded by RPC constraints (Somnia rejects `eth_getLogs` ranges over 1000 blocks) and grows more expensive as the contract's history grows — see ADR-005 for the current mitigation and `docs/database.md` for when an indexer becomes the right answer instead of a bigger bound.
- Nothing here prevents adding an indexer later; it would sit *alongside* chain state as a faster read path, never replace chain state as the authority.
