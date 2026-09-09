import { defineChain } from "viem";
import { CHAIN_ID, RPC_URL, SOMNIA_TESTNET_CHAIN_ID } from "./config";

/**
 * Somnia Shannon testnet, defined directly (fully EVM-equivalent per
 * docs/somnia.md §1 — standard viem tooling, just pointed at the right
 * network facts). Mirrors whichever chain id/RPC is configured via env so a
 * later mainnet deploy is an env change, not a code change.
 */
export const somniaChain = defineChain({
  id: CHAIN_ID,
  name: CHAIN_ID === SOMNIA_TESTNET_CHAIN_ID ? "Somnia Shannon Testnet" : "Somnia",
  nativeCurrency: {
    name: CHAIN_ID === SOMNIA_TESTNET_CHAIN_ID ? "Somnia Test Token" : "Somnia",
    symbol: CHAIN_ID === SOMNIA_TESTNET_CHAIN_ID ? "STT" : "SOMI",
    decimals: 18,
  },
  rpcUrls: {
    default: { http: [RPC_URL] },
  },
  blockExplorers:
    CHAIN_ID === SOMNIA_TESTNET_CHAIN_ID
      ? { default: { name: "Shannon Explorer", url: "https://shannon-explorer.somnia.network" } }
      : { default: { name: "Somnia Explorer", url: "https://explorer.somnia.network" } },
  testnet: CHAIN_ID === SOMNIA_TESTNET_CHAIN_ID,
});
