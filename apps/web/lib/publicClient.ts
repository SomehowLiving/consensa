import { createPublicClient, http } from "viem";
import { somniaChain } from "./chain";
import { RPC_URL } from "./config";

/** Read-only RPC client. The frontend never sends a transaction with this —
 * writes (commit/reveal/etc.) are all off-chain-service or wallet actions,
 * never something this dashboard initiates. See docs/frontend.md "Security
 * model". */
export const publicClient = createPublicClient({
  chain: somniaChain,
  transport: http(RPC_URL),
});
