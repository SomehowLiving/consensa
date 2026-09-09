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
 * Deployed ConsensusVoting.sol address. Deliberately allowed to be empty —
 * as of this build there is no deployed contract yet (Phase 1/2 territory).
 * Every hook that reads chain state checks `isContractConfigured` first and
 * degrades to an explicit "not configured" UI state rather than throwing or
 * silently reading garbage from the zero address.
 */
export const CONSENSUS_VOTING_ADDRESS = (process.env.NEXT_PUBLIC_CONSENSUS_VOTING_ADDRESS?.trim() ||
  "") as `0x${string}` | "";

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
