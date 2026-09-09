/**
 * Local, minimal chain/contract configuration.
 *
 * This is deliberately NOT importing from `packages/shared` yet — that
 * package is being built concurrently by another workstream and did not
 * exist when this app was scaffolded (see docs/frontend.md "Integration
 * points"). Everything here is sourced directly from docs/somnia.md and
 * docs/contracts.md so nothing is guessed.
 *
 * When `packages/shared` exports its own chain/address config, swapping to
 * it should only require changing the exports below, not any call site —
 * every consumer in this app imports from this file, never from `viem`'s
 * chain definitions or `process.env` directly.
 */

/** Somnia Shannon testnet — see docs/somnia.md §1. */
export const SOMNIA_TESTNET_CHAIN_ID = 50312;
/** Somnia mainnet — see docs/somnia.md §1. Not used as the default; listed
 * so the chain id is never a magic number elsewhere in the app. */
export const SOMNIA_MAINNET_CHAIN_ID = 5031;

export const DEFAULT_RPC_URL = "https://dream-rpc.somnia.network";

export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL?.trim() || DEFAULT_RPC_URL;

export const CHAIN_ID = (() => {
  const raw = process.env.NEXT_PUBLIC_CHAIN_ID?.trim();
  const parsed = raw ? Number(raw) : SOMNIA_TESTNET_CHAIN_ID;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : SOMNIA_TESTNET_CHAIN_ID;
})();

/**
 * Deployed ConsensusVoting.sol address on Shannon testnet — verified live
 * (see phases.md's 2026-09-09 update): deployed at
 * `0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969`, with a real, independently
 * confirmed commit → reveal → resolve → execute cycle already run against it
 * (including a genuine, non-staged disagreement in window `0x...18075`,
 * correctly resolved and traded). Defaulting to it here means this dashboard
 * reads real chain state out of the box, with no env setup required — set
 * `NEXT_PUBLIC_CONSENSUS_VOTING_ADDRESS` to override (e.g. after a fresh
 * redeploy) or to point at an empty address to force the "not configured"
 * state for local UI work.
 */
const DEFAULT_CONSENSUS_VOTING_ADDRESS = "0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969";

/**
 * The exact block `ConsensusVoting` was deployed at (confirmed via
 * `cast receipt` on the real deploy tx `0x9a546742...`). Every event scan in
 * this app (`useLatestWindowId`, `useChainAuditLog`) must start here, never
 * from block 0 — Somnia is at block ~483.8M as of this deployment, and
 * `getContractEvents`' 1000-block-per-call cap (see lib/chunkedLogs.ts) means
 * scanning from genesis would walk roughly 484,000 chunks instead of ~35. A
 * real bug found by actually loading this page against the live contract:
 * it hung indefinitely (silently, no console error) doing exactly that
 * before this constant existed. If a redeploy changes the address, update
 * this to that deployment's block too — a stale value only means missing a
 * few of the earliest windows, but 0 means the page never loads real data.
 */
export const CONSENSUS_VOTING_DEPLOY_BLOCK = 483_827_970n;

export const CONSENSUS_VOTING_ADDRESS = (process.env.NEXT_PUBLIC_CONSENSUS_VOTING_ADDRESS?.trim() ||
  DEFAULT_CONSENSUS_VOTING_ADDRESS) as `0x${string}` | "";

export const isContractConfigured = CONSENSUS_VOTING_ADDRESS.length === 42;

/** How often the dashboard polls chain state. Plain polling by design — see
 * docs/somnia.md §3: no Reactivity/Data Streams integration exists anywhere
 * in DreamDEX's own tooling, so a short-interval poll against public RPC
 * reads is the documented correct approach here, not a compromise. */
export const POLL_INTERVAL_MS = 4_000;

/** Matches DreamDEX Event Contracts' shortest confirmed window (see
 * docs/dreamdex.md §1: 15-minute windows on mainnet, 5/10-minute on
 * testnet). Used only to compute the frontend's own window-bucket
 * convention (lib/windowId.ts) for which window to poll — see that file's
 * header comment for why this is a documented placeholder, not a contract
 * fact. */
export const WINDOW_DURATION_SECONDS = 15 * 60;

export type AssetSymbol = "BTC" | "ETH";

export interface AssetConfig {
  symbol: AssetSymbol;
  label: string;
  enabled: boolean;
  note?: string;
}

/** BTC live; ETH visibly present but disabled — see HACKATHON-STRATEGY.md's
 * UI/UX section and phases.md's kill list (ETH is a stretch, never Phase 1). */
export const ASSETS: AssetConfig[] = [
  { symbol: "BTC", label: "BTC-USD", enabled: true },
  { symbol: "ETH", label: "ETH-USD", enabled: false, note: "coming soon" },
];

export const DEFAULT_ASSET: AssetSymbol = "BTC";
