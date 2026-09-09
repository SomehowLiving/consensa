# Database Layer

Status: living document. As of this writing, there is no database anywhere in this repository — no service directory (`services/signal-quant`, `services/signal-ai-a`, `services/signal-ai-b`, `services/executor`) contains any code yet (checked directly: each `src/` is empty), so this document describes an intentional architectural position, not a gap waiting on someone else's PR. If that changes, update this doc in the same commit.

## 1. Responsibility

None, by design, for the hackathon-window scope (Phases 0–3). The responsibility this document actually covers is: (a) justifying why no relational database exists in the MVP, (b) defining what each off-chain service may keep locally for its own operation, and (c) specifying the trigger condition and target schema for the one piece of persistent storage that Phase 4 does add — a queryable history/track-record API.

## 2. Architecture: why chain state is sufficient today

Per `architecture.md` §5 and `phases.md`'s Kill List ("A relational database" is explicitly listed as something not to build inside the hackathon window):

- **`ConsensusVoting.sol` is the source of truth for the consensus decision.** Every commit, reveal, resolution, and execution record is a chain event and a piece of chain storage (`docs/contracts.md` §5, §10). Anyone — the frontend, a script, a judge — can reconstruct the full history of any window by reading `getWindow(windowId)` or replaying `Committed`/`Revealed`/`Resolved`/`ExecutionRecorded` logs. There is nothing a database would tell you that the chain doesn't already have, at hackathon scale.
- **DreamDEX's own contracts are the source of truth for market/settlement state.** `IBinaryMarket.isResolved()`, `isVoided()`, `payoutNumerators()` (`docs/dreamdex.md` §3) are read live, not cached into a local table that could drift from what actually happened on-chain.
- **A separately-maintained log is a liability, not an asset, until you need speed a chain read can't give you.** `architecture.md` design principle 5: "the audit trail is a read of chain state, not a separately-maintained log that could drift from what actually happened." Adding a database before it's needed means immediately owning a new class of bug (the DB and the chain disagreeing) for no benefit anyone has asked for yet.
- **Volume is trivially small at this scale.** One asset (BTC), one window size (15 minutes) per `phases.md`'s Phase 1 scope, at most a handful of windows per hour. `docs/contracts.md` §11 notes gas cost per window is small and roughly constant; there is no unbounded array or growing on-chain structure that would make a raw chain read slow even after weeks of windows.

This mirrors `docs/contracts.md` §12's own framing: "Frontend reads `getWindow`/`isResolved` directly — no indexer needed at this scale."

## 3. What each off-chain service is allowed to keep locally

Each of `signal-quant`, `signal-ai-a`, `signal-ai-b`, and `executor` may keep its own local, append-only log (e.g., a flat file or embedded SQLite) for its own operational debugging — "why did I vote what I voted," "did my last commit transaction actually land," a record of raw LLM responses for the AI signal services. This is explicitly **not authoritative**:

- It is scoped to that one service's own process. No other service reads another's local log.
- It may be lost, corrupted, or reset without affecting correctness — the chain has the vote and the reveal regardless.
- It must never be the thing `executor` or the frontend consults to decide "did consensus happen" or "did the trade fire" — that question is answered only by `ConsensusVoting.getWindow()` / `isResolved()` and DreamDEX's own market state.

The exact form of each service's local log (file format, retention) is owned by whichever service builds it — see `docs/backend.md` (pending; owned by the services/shared agent, not this document) for what it actually implements, once written. This document only fixes the constraint: local logs are diagnostic, never authoritative.

## 4. Data models

No schema exists today because no database exists today. The relevant "data model" for the current MVP is entirely the on-chain one, already documented in `architecture.md` §5 and `docs/contracts.md` §5 (the `Window` struct, `commitments`, `hasRevealed` mappings). This document does not restate it — see those two files for the authoritative field-level definitions.

### 4.1 The schema Phase 4 would need, sketched (not built)

`phases.md`'s Phase 4 lists "A real database + history API" with this document named as the place that defines the triggering condition. The trigger, stated plainly: **a public track-record/history page or API that needs to serve paginated, filterable, or aggregated queries (e.g., "win rate over the last 30 days," "all windows where the quant and an AI signal disagreed") faster than re-scanning chain events on every request.** Re-scanning `eth_getLogs` across a growing block range for every page load is the specific failure mode that would force this — it doesn't currently exist because nobody has built the page that would need it.

If and when that trigger is hit, the schema should mirror the on-chain entities directly (`architecture.md` §5's ER diagram) rather than inventing a new shape — the database becomes an indexed *cache* of chain truth, not a competing source of it:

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

This is a sketch for future reference, not a migration to run now — building it today would be over-engineering against a requirement (a paginated public history API) that isn't in the Phase 0–3 scope per `phases.md`'s own Kill List. A populate strategy (a chain-indexing worker replaying `Committed`/`Revealed`/`Resolved`/`ExecutionRecorded` from genesis or a checkpoint block) and a choice of engine (Postgres is the obvious default; nothing here requires a specific one) are both open decisions deferred to whoever picks up Phase 4.

## 5. Security model

N/A today — there is no database, so there is no database-specific attack surface (no SQL injection, no credential to leak, no access-control model to define). If Phase 4's history API is built, its security model would need: read-only public access (the whole point is transparency), no write path exposed externally (only the indexing worker writes, and only by replaying verified chain events), and the indexing worker's own RPC access should follow the same trust model as `docs/security.md` describes for any other read-only chain consumer.

## 6. Failure modes

N/A today for the same reason — a component that doesn't exist has no failure modes of its own. The closest analog is covered in `docs/security.md`'s partial-failure section: if a service's local diagnostic log is lost or corrupted, nothing about consensus correctness is affected, because that log was never authoritative.

## 7. Testing strategy

N/A today. If Phase 4's indexing worker and history API are built, they would need: a test that replays a known sequence of chain events and asserts the resulting rows match, and a test that a query against the API never returns a state the chain itself doesn't also independently confirm (the API is a cache, and caches can be tested against their source of truth).

## 8. Observability

N/A as a separate concern — see `docs/contracts.md` §10: "Every state transition emits an event... No separate logging system is needed for this contract." Each off-chain service's own local diagnostic log (§3 above) is that service's own observability tool, covered by `docs/backend.md` once written, not by this document.

## 9. Scalability

Already covered by §2 and `docs/contracts.md` §11: chain state at this scale (one asset, 15-minute windows, a 48-hour-to-few-months hackathon lifetime) doesn't need indexing. The scalability question this document actually answers is "when would that stop being true," which is §4.1's trigger condition.

## 10. Integration points

- `docs/contracts.md` §5, §12 — the authoritative on-chain data model and who reads it today (frontend, `executor`).
- `architecture.md` §5 — the ER diagram this document's Phase 4 schema sketch mirrors.
- `docs/backend.md` (pending) — will own the actual implementation detail of each service's local diagnostic log, once written by the services agent.
- `docs/frontend.md` (pending) — will confirm whether the dashboard reads chain state directly or through any intermediate layer; per `architecture.md` §6 and `docs/contracts.md` §12, the current design assumes direct RPC reads, no indexer.

## 11. Future extension points

- Phase 4's history API and its indexing worker, per §4.1 above — explicitly out of scope for the hackathon submission (`phases.md`).
- If a compliance-export product (mentioned in `HACKATHON-STRATEGY.md`'s Business Model section) is ever built, it would likely consume the same Phase 4 indexed store rather than re-scanning chain events per export request — worth designing the two together rather than sequentially, if both are ever picked up.
