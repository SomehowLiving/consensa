# Frontend (apps/web)

## Purpose

`apps/web` is a Next.js 15 (App Router) application. It owns the one surface a user actually sees: a live view of the current consensus window forming, an audit trail of past windows, and long-form pages explaining the mechanism and its verification.

It owns:

- All rendering and all chain reads for the dashboard, audit log, and explanatory pages.
- CSV/PDF export of a single window's detail, generated client-side.

It does not own:

- Any on-chain write. It reads `ConsensusVoting` state; it never calls a state-changing function, and the only wallet interaction implemented is "connect and show the address" (`components/WalletConnectButton.tsx`), not a transaction-signing flow.
- Any backend service. `services/*` (`docs/backend.md`) independently reads/writes the same contract; the frontend never calls a backend service directly.
- Any persistent store. There is no database (`docs/database.md`); every load re-derives state from the chain or, in demo mode, from local fixtures.

## Runtime behavior

At startup: every page is a client component (`"use client"`) — this app performs no server-side chain reads. Every read happens in the browser via a public, read-only `viem` client (`lib/publicClient.ts`), configured with a hard-coded default RPC URL, chain id, and deployed contract address (`lib/config.ts`), so the app renders real chain state with zero environment setup.

One normal poll cycle on `/console` (also `/window/[windowId]`) when not in demo mode:

1. `useLatestWindowId` scans `Committed` events, bounded to a rolling lookback window (see Limits), and takes the windowId from the highest block — this reflects what the signal services are actually voting on rather than a client-side guess.
2. `useChainWindow` reads `getWindow`, `signers(0..2)`, `commitments`, and `hasRevealed` for that windowId.
3. `useChainAuditLog` scans `Resolved`/`ExecutionRecorded` events (same bounded window) to build the history list.
4. `@tanstack/react-query` re-runs this cycle on a fixed poll interval (`POLL_INTERVAL_MS`, 4 seconds) and caches results between polls.

`?demo=1` (optionally `&scenario=live|consensus|disagreement`) switches the entire data path to local JSON fixtures (`lib/demo/fixtures/*.json`, loaded by `lib/demo/loader.ts`) with zero network calls. The live and demo paths are never mixed within one page render.

## Interfaces

Six routes:

| Route | What it shows | Data source |
|---|---|---|
| `/` (`app/page.tsx`) | Fixed single-viewport marketing homepage; reads only total windows resolved / trades executed, via `useChainAuditLog` | Live |
| `/console` (`app/console/page.tsx`) | The live dashboard: countdown timers, consensus badge, three signal cards (quant, ai-a, ai-b), outcome-history chart, audit log | Live or demo (`?demo=1`) |
| `/how-it-works` (`app/how-it-works/page.tsx`) | Long-form explanatory page | Static |
| `/proof` (`app/proof/page.tsx`) | Long-form verification page | Static |
| `/documentation` (`app/documentation/page.tsx`) | Technical reference with custom-rendered sequence diagrams (`components/diagrams/SequenceDiagram.tsx`) covering commit-reveal and end-to-end architecture | Static |
| `/window/[windowId]` (`app/window/[windowId]/page.tsx`) | Single-window detail view with CSV/PDF export | Live or demo (`?demo=1`) |

Live reads (all via `lib/publicClient.ts` + the ABI in `lib/abi.ts`, copied verbatim from the compiled contract artifact): `getWindow`, `signers(0..2)`, `commitments`, `hasRevealed`, and the `Committed`/`Revealed`/`Resolved`/`ExecutionRecorded` event logs. No write call is ever made from this app.

Demo fixtures: `lib/demo/fixtures/*.json`, typed by `lib/demo/types.ts`'s `DemoWindowFixture`, loaded by `lib/demo/loader.ts`. Fixture timestamps are stored as offsets-from-load-time, not fixed epoch values, so a fixture still looks live whenever it's opened.

Export: `lib/export/csv.ts` (`windowToCsv`/`downloadCsv`) and `lib/export/pdf.ts` (`downloadWindowPdf`) — both client-side, no backend export endpoint.

A windowId **is** the DreamDEX binary market's own on-chain `marketId` — the contract has no separate windowId scheme. `lib/windowId.ts` contains an earlier, superseded placeholder scheme kept only for its comment explaining why it was replaced; nothing imports from it.

## Configuration

| Variable | Default | Notes |
|---|---|---|
| `NEXT_PUBLIC_RPC_URL` | `https://dream-rpc.somnia.network` | Somnia Shannon testnet public RPC |
| `NEXT_PUBLIC_CHAIN_ID` | `50312` | Shannon testnet; `5031` is mainnet |
| `NEXT_PUBLIC_CONSENSUS_VOTING_ADDRESS` | `0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969` | Hard-coded deployed contract address; override after a redeploy, or set to an empty value to force the "not configured" state for local UI work |

None of these are required to run the app — all have working defaults, and demo mode (`?demo=1`) needs none of them.

## Failure behavior

Fails loud with an explicit message in every case below, never silently and never with stale data:

| Failure | Behavior |
|---|---|
| No contract deployed / `NEXT_PUBLIC_CONSENSUS_VOTING_ADDRESS` unset or invalid | `isContractConfigured` is false; the dashboard shows an explicit notice with a direct link into demo mode, rather than crashing or silently reading the zero address |
| No window committed yet on a configured contract | Explicit "waiting for a signal service to open one" state, not a blank screen |
| RPC unreachable | React Query's `retry: 1` plus loading/error states surface this; no silent stale display |
| `windowId` in the URL doesn't match any known window (live or demo) | Explicit "no state / no fixture found" message, not a crash |
| Page still loading (event scan/poll in flight) | A loading skeleton is shown; this state is distinct from "no window found" so a slow load can't be mistaken for an empty result (see Verification) |

## Security boundaries

No private key ever reaches this app or the browser, beyond what a user's own connected wallet independently holds. `publicClient` is read-only. The only wallet interaction implemented is "connect and show the address" — there is no transaction-signing flow anywhere in this app. A compromised frontend build could display false information but cannot move funds or submit a transaction on anyone's behalf, since it holds no signing authority of its own.

## Operations

- **Run locally**: `npm run dev` (Next.js dev server). No environment variables are required; the app reads the live deployed contract by default, or append `?demo=1` for fixture data with zero RPC calls.
- **Build**: `npm run build` (`next build`); `npm run start` serves the production build. `npm run typecheck` (`tsc --noEmit`) and `npm run lint` are the only automated checks (see Limits).
- **Diagnose a problem**: check the browser console and React Query's dev-tools-visible cache state first — there is no server-side log for this app. If a dev-server-adjacent symptom (unexplained 404s/500s) shows up, check for stray `next-server` processes from a previous `npm run dev` that didn't fully exit (`pgrep -af "next dev|next-server"`, `ss -ltnp | grep <port>`) before assuming it's an application bug.

## Verification

Run live against the deployed contract with a real browser (headless Chromium via Playwright), not just typechecked. It correctly rendered real on-chain history, including a genuine (not staged) disagreement window (`0x...18075`: quant Up, both AI legs Down, correctly tallied as majority Down) and a genuine no-consensus window.

Two bugs were found only by this live browser run, not by typechecking or `next build`:

- **`fromBlock: 0n` against a live chain effectively hung the page forever.** Fixed by introducing `CONSENSUS_VOTING_DEPLOY_BLOCK` (`lib/config.ts`) as the scan floor everywhere.
- **Sequential event-chunk fetching was too slow for a live product** (35–75+ seconds observed). Fixed with concurrency-capped batch fetching in `lib/chunkedLogs.ts` (~12–13 seconds after). A loading skeleton was added because the remaining wait, with no visual feedback, previously showed a false "no window has been committed to yet" message during a load in progress.

## Limits

- **Bounded event-scan lookback window.** Event-log scans (`useLatestWindowId`, `useChainAuditLog`, `useChainWindow`) never scan from genesis and never scan the contract's full history. Two chain constraints force this: Somnia's RPC caps `eth_getLogs` at 1000 blocks per call (`lib/chunkedLogs.ts` chunks into ≤999-block calls), and a fixed deploy-block floor still grows without bound over the contract's lifetime. Every scan instead starts at `max(deployBlock, latestBlock - EVENT_SCAN_LOOKBACK_BLOCKS)`, a rolling 250,000-block lookback (`lib/config.ts`) — see ADR-005. The dashboard shows recent history, not complete history: a window older than the lookback bound is still fully verifiable directly on-chain (`getWindow(windowId)`) but will not appear in the dashboard's history or audit log.
- **No automated tests exist for this layer.** Typechecking and a clean `next build` are what's verified (`docs/testing.md`). Not yet implemented: a snapshot/render test per demo scenario, and a test asserting `useLatestWindowId` picks the highest-block `Committed` event rather than the last array entry.
