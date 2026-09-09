# Frontend Layer

Status: living document, describing `apps/web` — a Next.js 15 (App Router) dashboard. Verified as of this writing: `pnpm run typecheck` passes with zero errors, and `npm run build` produces a clean production build (`/`, `/_not-found`, `/window/[windowId]` — the last correctly dynamic, not statically prerendered). Not yet verified: real behavior against a live testnet deployment, since none exists yet (`isContractConfigured` is false until `NEXT_PUBLIC_CONSENSUS_VOTING_ADDRESS` is set) — demo mode (§5) is fully working today and is how this app should be evaluated before a contract is deployed.

## 1. Responsibility

The one surface a judge or user actually sees: a live view of the current consensus window forming, an audit trail of past windows, and a demo mode that makes both reliably screenshot/demo-able before or independent of a live testnet deployment. It reads chain state; it never writes any (`§6`).

## 2. Architecture

```mermaid
flowchart TB
    subgraph Pages
        P["/  (app/page.tsx)"]
        D["/window/[windowId] (app/window/[windowId]/page.tsx)"]
    end
    subgraph "Data sources — mutually exclusive per request"
        Live["Live: useLatestWindowId + useChainWindow + useChainAuditLog\n(polling public RPC reads)"]
        Demo["Demo: lib/demo/loader.ts\n(local JSON fixtures, zero RPC calls)"]
    end
    P --> Live
    P --> Demo
    D --> Live
    D --> Demo
    Live --> Chain[(ConsensusVoting on Somnia)]
```

Both pages are client components (`"use client"`) — this app performs no server-side chain reads; every read happens in the browser via a public, read-only `viem` client (`lib/publicClient.ts`). `?demo=1` (optionally `&scenario=live|consensus|disagreement`) switches the entire data path to fixtures with zero network calls; no `?demo` uses live polling. The two paths are never mixed within one page render.

## 3. Interfaces

- **Reads** (live mode, all via `lib/publicClient.ts` + the ABI in `lib/abi.ts`, copied verbatim from the compiled contract artifact): `getWindow`, `signers(0..2)`, `commitments`, `hasRevealed`, and the `Committed`/`Revealed`/`Resolved`/`ExecutionRecorded` event logs. No write call is ever made from this app — see §6.
- **Demo fixtures**: `lib/demo/fixtures/*.json`, typed by `lib/demo/types.ts`'s `DemoWindowFixture`, loaded by `lib/demo/loader.ts`.
- **Export**: `lib/export/csv.ts` (`windowToCsv`/`downloadCsv`) and `lib/export/pdf.ts` (`downloadWindowPdf`) — both client-side generation, no backend export endpoint (explicitly out of scope, `phases.md` Phase 4).

## 4. Dependencies

Next.js 15, React 19, `wagmi`/`viem` (wallet + reads), `@tanstack/react-query` (polling/caching), `jspdf` (PDF export), Tailwind (styling). No dependency on `packages/shared` yet — see §11 for why and the swap-over path.

## 5. Data models

`lib/types.ts` defines every shape this app uses, each explicitly annotated with which contract field it mirrors or, if fixture-only, why: `ChainWindow` mirrors `ConsensusVoting.Window` field-for-field; `WindowView`/`SignalCardState`/`AuditLogEntry` are the app's own presentation-layer shapes, which include two fields (`confidence`, `rationale`) that are **only ever populated by demo fixtures** — the contract has no on-chain storage for either (only each signal service's own local log would have them, per `docs/backend.md` §5), and the UI must never fabricate them for a live read. `lib/demo/types.ts`'s `DemoWindowFixture` is the fixture file schema, documented as a first-class data model per the task brief: timestamps are stored as offsets-from-load-time, not fixed epoch values, so a demo fixture recorded today still looks live whenever the dashboard is opened, without hand-editing dates before every run.

### The windowId reconciliation

This app was originally scaffolded with a placeholder windowId scheme (`keccak256(asset, windowStart)`, `lib/windowId.ts`) before the backend workstream's actual convention existed anywhere in the repo. It's now confirmed (`packages/shared/src/types.ts`, `docs/backend.md` §4): a windowId **is** the DreamDEX market's own `marketId`. Rather than replicate DreamDEX's market-selection algorithm in the browser to compute that independently, `lib/hooks/useLatestWindowId.ts` asks `ConsensusVoting` directly — it scans `Committed` events and takes the windowId from the highest block — which is both simpler and more honest (it reflects what the signal services are actually voting on, not a client-side guess). `lib/windowId.ts` is kept only for its historical-reasoning comment; nothing imports from it anymore.

## 6. Security model

No private key ever reaches this app or the browser beyond what a user's own connected wallet independently holds — `publicClient` is read-only, and the only wallet interaction currently built is "connect and show the address" (`components/WalletConnectButton.tsx`), not a transaction-signing flow (that's explicit Phase 2+/stretch scope, per `HACKATHON-STRATEGY.md`'s own design choice that the dashboard's core function needs no wallet at all). A compromised frontend build could display false information but cannot move funds or submit a transaction on anyone's behalf, since it holds no signing authority of its own.

## 7. Failure modes

| Failure | Behavior |
|---|---|
| No contract deployed / `NEXT_PUBLIC_CONSENSUS_VOTING_ADDRESS` unset | `isContractConfigured` is false; the dashboard shows an explicit notice with a direct link into demo mode, rather than crashing or silently reading the zero address |
| No window committed yet on a configured contract | Explicit "waiting for a signal service to open one" state, not a blank screen |
| RPC unreachable | React Query's `retry: 1` + the existing loading/error states surface this; no silent stale display |
| `windowId` in the URL doesn't match any known window (live or demo) | Explicit "no state / no fixture found" message on the detail page, not a crash |

## 8. Testing strategy

No automated tests exist yet for this layer (typechecking + a successful production build are what's verified — see §0/`docs/testing.md`). The highest-value tests to add first: a snapshot/render test per demo scenario (`live`/`consensus`/`disagreement`) to catch a regression in the fixture-to-`WindowView` materialization (`lib/demo/loader.ts`'s `materialize`), and a test asserting `useLatestWindowId` correctly picks the highest-block `Committed` event rather than the last array entry (the two differ if events arrive out of order).

## 9. Observability

None beyond React Query's own dev-tools-visible cache state and standard browser console errors. No analytics/error-reporting service integrated — appropriate for a hackathon demo, a Phase 4 item otherwise.

## 10. Scalability considerations

A single contract, a single active window at a time, and event-log scans with `fromBlock: 0n` (`useLatestWindowId`, `useChainAuditLog`) — fine at hackathon scale (one contract, days of history at most) but will need a real indexer or a narrower block-range strategy the moment window history grows large enough that scanning from genesis every poll becomes slow (see `docs/database.md` for the analogous backend-side trigger condition).

## 11. Integration points

- `ConsensusVoting.sol` (`docs/contracts.md`) via the ABI in `lib/abi.ts` — this app's one on-chain dependency.
- `packages/shared`: not yet wired in. `lib/config.ts`, `lib/abi.ts`, and `lib/windowId.ts`'s superseding logic were all written to be swappable — every consumer imports from these local files, never `viem`'s raw chain defs or `process.env` directly, so pointing them at `packages/shared`'s equivalent exports later is a one-line change per file, not a rewrite of call sites.
- `services/*` (`docs/backend.md`): no direct coupling — both sides independently read/write the same contract; the frontend never calls a backend service directly.

## 12. Future extension points

- Wallet-initiated actions (setting a USDso allocation / max-exposure limit, per `HACKATHON-STRATEGY.md`'s core user journey) — Phase 2+, deliberately not built now.
- A live Somnia Data Streams subscription in place of polling, if confirmed reachable (`docs/somnia.md` §6) — would replace `useChainWindow`/`useChainAuditLog`'s polling internals without changing their public shape, since every consumer already treats them as ordinary async data sources.
- Multi-asset (ETH) support — `lib/config.ts`'s `ASSETS` array already has a disabled placeholder entry; enabling it is a config + minor UI change once ETH windows are actually live.
