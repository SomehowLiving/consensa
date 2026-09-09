# Frontend Layer

Status: living document, describing `apps/web` — a Next.js 15 (App Router) dashboard. **Verified live against the real deployed contract** (`0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969` on Shannon testnet, hard-defaulted in `lib/config.ts` so this works with zero env setup): typechecks cleanly, produces a clean `next build`, and — driven with a real headless-Chromium session, not just curl — correctly renders actual on-chain history, including the genuine disagreement window `0x...18075` (quant Up, both AI legs Down, correctly tallied and displayed). See §13 for the two real bugs this live verification pass found and fixed, and the visual redesign in §14.

## 0. Visual design

Redesigned 2026-09-09 away from an earlier dark "trading-terminal" aesthetic toward a restrained, light-first, modern-product look — no icon library (a handful of hand-drawn inline SVGs in `components/icons.tsx` instead), no emoji, Geist Sans/Mono (`geist` npm package, via `next/font`) for typography, and a small deliberate palette (one indigo brand accent, one amber "live" accent, desaturated green/red for Up/Down) defined as CSS custom properties in `app/globals.css` so light/dark mode is one variable flip (`prefers-color-scheme`) rather than a `dark:` class on every element. See §14 for the full token list.

## 1. Responsibility

The one surface a judge or user actually sees: a live view of the current consensus window forming, an audit trail of past windows, and a demo mode that makes both reliably screenshot/demo-able before or independent of a live testnet deployment. It reads chain state; it never writes any (`§6`).

## 2. Architecture

Three routes, not two — `/` was originally the live dashboard itself; it's now a marketing landing page (real proof, no live-mode dependency beyond three read-only stat queries), and the dashboard moved to `/console` so the product has an actual front door distinct from its control panel.

```mermaid
flowchart TB
    subgraph Pages
        L["/  (app/page.tsx) — landing page"]
        P["/console  (app/console/page.tsx) — the dashboard"]
        D["/window/[windowId] (app/window/[windowId]/page.tsx)"]
    end
    subgraph "Data sources — mutually exclusive per request"
        Live["Live: useLatestWindowId + useChainWindow + useChainAuditLog\n(polling public RPC reads)"]
        Demo["Demo: lib/demo/loader.ts\n(local JSON fixtures, zero RPC calls)"]
    end
    L -->|"read-only proof stats"| Live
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

Event-log scans (`useLatestWindowId`, `useChainAuditLog`, `useChainWindow`) start at `CONSENSUS_VOTING_DEPLOY_BLOCK` (`lib/config.ts`), not genesis — **a real bug, not a hypothetical**: this app originally scanned from `fromBlock: 0n`, which against Somnia's actual block height (~483.8M at this contract's deployment) meant walking ~484,000 1000-block chunks instead of ~35, and the page never finished loading. `lib/chunkedLogs.ts` fetches chunks with bounded concurrency (12 at a time) rather than one at a time — sequential fetching, even bounded to ~35 chunks, measured 35-75+ seconds of real wall-clock time against Somnia's RPC (≈1.1s/chunk); parallelized, the same scan completes in ~12-13 seconds. That's still not instant — a growing block range will keep making this slower over the contract's lifetime — so a real indexer or a narrower incremental-scan strategy (persist the last-seen block client-side, like `services/executor`'s `ExecutorStore` does server-side) is the next step once this matters more than it does at hackathon scale (see `docs/database.md` for the analogous backend-side trigger condition).

## 13. What live verification actually found (2026-09-09)

Typechecking and a clean `next build` did not catch either of these — both required actually loading the page against the live deployment with a real browser (Playwright, headless Chromium; no `chromium-cli` available in this environment, see the `run` skill's fallback pattern):

1. **`fromBlock: 0n` against a live chain effectively hangs the page forever** (§10) — the single most important frontend bug found this session. Fixed by introducing `CONSENSUS_VOTING_DEPLOY_BLOCK` and using it as the scan floor everywhere.
2. **Sequential chunk fetching is too slow for a live product even once bounded correctly** — 35-75+ seconds observed before parallelizing, ~12-13 seconds after. Fixed in `lib/chunkedLogs.ts` with a concurrency-capped `Promise.all` batch loop. A loading skeleton (§14) was added specifically because that remaining ~12s wait, with no visual feedback, previously showed a false "no window has been committed to yet" message — correct text for a genuinely empty state, misleading during a load in progress.

Separately (not a bug, but a real operational hazard hit while iterating): running multiple `npm run dev` instances without confirming the previous one actually died left 3-4 stray `next-server` processes fighting over the same `.next` build directory, producing confusing, non-deterministic 404s and 500s that looked like application bugs but weren't. Always verify with `pgrep -af "next dev|next-server"` / `ss -ltnp | grep <port>` before concluding a dev-server-adjacent symptom is a code issue.

## 14. Design tokens

Defined in `app/globals.css` as RGB-triplet CSS custom properties (so Tailwind's `rgb(var(--x) / <alpha-value>)` pattern in `tailwind.config.ts` keeps opacity modifiers like `bg-accent/10` working), light by default, overridden under `prefers-color-scheme: dark`:

| Token | Role |
|---|---|
| `canvas` | Page background (off-white light / near-black dark) |
| `surface`, `surface2` | Card background / recessed areas (table headers, skeletons) |
| `line`, `line2` | Default border / stronger border (dashed empty-states, dividers) |
| `ink`, `ink-muted`, `ink-faint` | Primary / secondary / tertiary text |
| `accent` | The one brand color — links, primary actions, focus, "revealed" status — a deep indigo, deliberately not a gradient |
| `live` | Reserved strictly for in-progress/attention states (countdown near expiry, demo-mode banner) — never used as a second brand color |
| `up`, `down` | Semantic vote/outcome colors — desaturated green/red, not neon |

Typography: Geist Sans for UI text, Geist Mono for addresses/hashes/countdowns/tabular data (both via the `geist` npm package's `next/font` integration in `app/layout.tsx`). Icons: `components/icons.tsx` — three small hand-drawn inline SVGs (external-link arrow, wallet, download), no icon library dependency.

## 11. Integration points

- `ConsensusVoting.sol` (`docs/contracts.md`) via the ABI in `lib/abi.ts` — this app's one on-chain dependency.
- `packages/shared`: not yet wired in. `lib/config.ts`, `lib/abi.ts`, and `lib/windowId.ts`'s superseding logic were all written to be swappable — every consumer imports from these local files, never `viem`'s raw chain defs or `process.env` directly, so pointing them at `packages/shared`'s equivalent exports later is a one-line change per file, not a rewrite of call sites.
- `services/*` (`docs/backend.md`): no direct coupling — both sides independently read/write the same contract; the frontend never calls a backend service directly.

## 12. Future extension points

- Wallet-initiated actions (setting a USDso allocation / max-exposure limit, per `HACKATHON-STRATEGY.md`'s core user journey) — Phase 2+, deliberately not built now.
- A live Somnia Data Streams subscription in place of polling, if confirmed reachable (`docs/somnia.md` §6) — would replace `useChainWindow`/`useChainAuditLog`'s polling internals without changing their public shape, since every consumer already treats them as ordinary async data sources.
- Multi-asset (ETH) support — `lib/config.ts`'s `ASSETS` array already has a disabled placeholder entry; enabling it is a config + minor UI change once ETH windows are actually live.
