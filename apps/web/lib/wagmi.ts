import { createConfig, http } from "wagmi";
import { injected } from "wagmi/connectors";
import { somniaChain } from "./chain";
import { RPC_URL } from "./config";

/**
 * Wallet connect is intentionally minimal for this phase — a working
 * connect button that surfaces the connected address. Per
 * HACKATHON-STRATEGY.md's UI/UX section, the dashboard's core function
 * (watching consensus form and resolve) requires no wallet at all; wallet
 * connect exists here only as groundwork for a later "set your allocation"
 * flow (Phase 2+/stretch — see phases.md). No WalletConnect project id is
 * configured, deliberately, to avoid a second required env var for a
 * feature this phase barely uses — `injected()` covers MetaMask/browser
 * wallets, which is enough to demo "connect + read address".
 */
export const wagmiConfig = createConfig({
  chains: [somniaChain],
  connectors: [injected()],
  transports: {
    [somniaChain.id]: http(RPC_URL),
  },
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
