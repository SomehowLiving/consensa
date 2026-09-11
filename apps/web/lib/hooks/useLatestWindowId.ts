"use client";

import { useQuery } from "@tanstack/react-query";
import {
  CONSENSUS_VOTING_ADDRESS,
  CONSENSUS_VOTING_DEPLOY_BLOCK,
  EVENT_SCAN_LOOKBACK_BLOCKS,
  POLL_INTERVAL_MS,
  isContractConfigured,
} from "../config";
import { CONSENSUS_VOTING_ABI } from "../abi";
import { boundedScanFromBlock, getContractEventsChunked } from "../chunkedLogs";

const CONTRACT = {
  address: CONSENSUS_VOTING_ADDRESS as `0x${string}`,
  abi: CONSENSUS_VOTING_ABI,
} as const;

/**
 * Finds "the current window" the way the dashboard actually should: by
 * asking ConsensusVoting itself which windowId was most recently committed
 * to, rather than independently re-deriving DreamDEX's market-selection
 * logic in the browser.
 *
 * Reconciliation note (see docs/frontend.md "Integration points" and
 * packages/shared/src/types.ts `WindowId`): this app was originally
 * scaffolded with a placeholder windowId convention
 * (`keccak256(asset, windowStart)`, see lib/windowId.ts) before the backend
 * workstream's convention was documented. It's now confirmed: a windowId IS
 * the DreamDEX binary market's own on-chain `marketId`, chosen independently
 * by each signal service from public chain/indexer state (see
 * services/signal-quant/src/window.ts). The frontend has no equivalent
 * reason to replicate that market-selection algorithm — `ConsensusVoting`'s
 * own `Committed` events already tell us exactly which window the signal
 * services are voting on, which is both simpler and more honest (it reflects
 * what's actually happening on-chain, not a client-side guess).
 */
export function useLatestWindowId() {
  return useQuery({
    queryKey: ["latest-window-id", CONSENSUS_VOTING_ADDRESS],
    enabled: isContractConfigured,
    refetchInterval: POLL_INTERVAL_MS,
    queryFn: async (): Promise<`0x${string}` | null> => {
      const fromBlock = await boundedScanFromBlock(CONSENSUS_VOTING_DEPLOY_BLOCK, EVENT_SCAN_LOOKBACK_BLOCKS);
      const logs = await getContractEventsChunked({
        ...CONTRACT,
        eventName: "Committed",
        fromBlock,
      });
      if (logs.length === 0) return null;
      // Committed is emitted on every commit, including the 2nd/3rd signer
      // joining an already-open window — take the highest block, not just
      // the last log entry, in case of same-block ordering edge cases.
      const latest = logs.reduce((a, b) => ((b.blockNumber ?? 0n) > (a.blockNumber ?? 0n) ? b : a));
      return (latest.args.windowId as `0x${string}` | undefined) ?? null;
    },
  });
}
