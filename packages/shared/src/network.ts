// Somnia network facts, verified against docs/somnia.md in this repo (which is
// itself verified against dreamdex-bot-kit source + docs.somnia.network — see
// that file's references section). Do not hardcode a different RPC URL or
// chain id anywhere else; import from here.

import { defineChain, type Chain } from "viem";

export type SomniaNetwork = "testnet" | "mainnet";

export interface SomniaNetworkInfo {
  network: SomniaNetwork;
  chainId: number;
  /// Native gas token symbol (SOMI on mainnet, STT on testnet).
  nativeSymbol: string;
  /// Primary RPC. docs/somnia.md also lists a secondary
  /// `https://api.infra.testnet.somnia.network` for testnet — override via
  /// RPC_URL if the primary is unreachable.
  rpcUrl: string;
  explorerUrl: string;
}

export const SOMNIA_NETWORKS: Record<SomniaNetwork, SomniaNetworkInfo> = {
  testnet: {
    network: "testnet",
    chainId: 50312,
    nativeSymbol: "STT",
    rpcUrl: "https://dream-rpc.somnia.network",
    explorerUrl: "https://shannon-explorer.somnia.network",
  },
  mainnet: {
    network: "mainnet",
    chainId: 5031,
    nativeSymbol: "SOMI",
    rpcUrl: "https://api.infra.mainnet.somnia.network",
    explorerUrl: "https://explorer.somnia.network",
  },
};

/// Sentinel address protocols use to mean "native SOMI" where an ERC-20
/// address is otherwise expected (SOMI has no ERC-20 contract). Confirmed in
/// docs/somnia.md and dreamdex-bot-kit's gotchas.md #5.
export const NATIVE_TOKEN_SENTINEL = "0x28f34DeFd2b4CB48d9eE6d89f2Be4Bc601694c00" as const;

/// A viem `Chain` for the given network. Somnia is fully EVM-equivalent
/// (confirmed docs/somnia.md), so standard viem tooling works unmodified.
export function somniaChain(net: SomniaNetwork, rpcUrlOverride?: string): Chain {
  const info = SOMNIA_NETWORKS[net];
  const rpcUrl = rpcUrlOverride ?? info.rpcUrl;
  return defineChain({
    id: info.chainId,
    name: `somnia-${net}`,
    nativeCurrency: { name: info.nativeSymbol, symbol: info.nativeSymbol, decimals: 18 },
    rpcUrls: { default: { http: [rpcUrl] } },
    blockExplorers: { default: { name: "Somnia Explorer", url: info.explorerUrl } },
  });
}
