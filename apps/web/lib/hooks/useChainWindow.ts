"use client";

import { useQuery } from "@tanstack/react-query";
import {
  CONSENSUS_VOTING_ADDRESS,
  CONSENSUS_VOTING_DEPLOY_BLOCK,
  EVENT_SCAN_LOOKBACK_BLOCKS,
  POLL_INTERVAL_MS,
  isContractConfigured,
  type AssetSymbol,
} from "../config";
import { publicClient } from "../publicClient";
import { CONSENSUS_VOTING_ABI } from "../abi";
import { boundedScanFromBlock, getContractEventsChunked } from "../chunkedLogs";
import { outcomeFromChain, voteFromChain, SIGNAL_ORDER, type SignalCardState, type WindowView } from "../types";

const CONTRACT = {
  address: CONSENSUS_VOTING_ADDRESS as `0x${string}`,
  abi: CONSENSUS_VOTING_ABI,
} as const;

/**
 * Live on-chain read for one window, on a short poll (see docs/somnia.md §3
 * for why polling — not Reactivity/Data Streams — is the documented
 * correct approach here). Returns `null` data when no contract is
 * configured yet, rather than throwing, so the dashboard can render an
 * honest "not configured" state instead of crashing.
 *
 * Per-signal attribution convention: `ConsensusVoting.sol` labels signers
 * only by fixed-array index (`signers[0..2]`), not by methodology — mapping
 * index 0/1/2 to quant/ai-a/ai-b (see lib/types.ts `SIGNAL_ORDER`) is a
 * deployment-time convention this dashboard assumes, not a contract fact.
 * It must match whichever order the deployment script actually assigns
 * (see docs/frontend.md "Data models" and "Integration points").
 */
export function useChainWindow(windowId: `0x${string}` | null, asset: AssetSymbol) {
  return useQuery({
    queryKey: ["chain-window", windowId, CONSENSUS_VOTING_ADDRESS],
    enabled: Boolean(windowId) && isContractConfigured,
    refetchInterval: POLL_INTERVAL_MS,
    queryFn: async (): Promise<WindowView | null> => {
      if (!windowId || !isContractConfigured) return null;

      const revealScanFromBlock = await boundedScanFromBlock(CONSENSUS_VOTING_DEPLOY_BLOCK, EVENT_SCAN_LOOKBACK_BLOCKS);

      const [w, threshold, s0, s1, s2] = await Promise.all([
        publicClient.readContract({ ...CONTRACT, functionName: "getWindow", args: [windowId] }),
        publicClient.readContract({ ...CONTRACT, functionName: "threshold" }),
        publicClient.readContract({ ...CONTRACT, functionName: "signers", args: [0n] }),
        publicClient.readContract({ ...CONTRACT, functionName: "signers", args: [1n] }),
        publicClient.readContract({ ...CONTRACT, functionName: "signers", args: [2n] }),
      ]);
      const signerAddresses = [s0, s1, s2] as const;

      const perSigner = await Promise.all(
        signerAddresses.map(async (addr) => {
          const [commitHash, revealed] = await Promise.all([
            publicClient.readContract({ ...CONTRACT, functionName: "commitments", args: [windowId, addr] }),
            publicClient.readContract({ ...CONTRACT, functionName: "hasRevealed", args: [windowId, addr] }),
          ]);
          const ZERO_BYTES32 = `0x${"0".repeat(64)}` as const;
          const committed = commitHash !== ZERO_BYTES32;

          let vote: SignalCardState["vote"];
          if (revealed) {
            // The vote itself isn't stored per-signer in contract storage
            // (only aggregate upVotes/downVotes) — it's only attributable
            // via the `Revealed` event log. Cheap here: at most 3 signers.
            const logs = await getContractEventsChunked({
              ...CONTRACT,
              eventName: "Revealed",
              args: { windowId, signer: addr },
              fromBlock: revealScanFromBlock,
            });
            const last = logs[logs.length - 1];
            if (last && "vote" in last.args && last.args.vote !== undefined) {
              vote = voteFromChain(Number(last.args.vote));
            }
          }

          return { addr, committed, revealed, vote };
        })
      );

      const signals: SignalCardState[] = SIGNAL_ORDER.map((methodology, i) => {
        const info = perSigner[i];
        return {
          methodology,
          signerAddress: info?.addr ?? null,
          committed: info?.committed ?? false,
          revealed: info?.revealed ?? false,
          vote: info?.vote,
        };
      });

      return {
        windowId,
        asset,
        threshold,
        firstCommitAt: Number(w.firstCommitAt),
        commitDeadline: Number(w.commitDeadline),
        revealDeadline: Number(w.revealDeadline),
        outcome: outcomeFromChain(w.outcome),
        upVotes: w.upVotes,
        downVotes: w.downVotes,
        signals,
        execution: w.executed ? { dreamdexOrderId: w.dreamdexOrderId, dreamdexTxHash: w.dreamdexTxHash } : null,
        settlement: null,
        isDemo: false,
      };
    },
  });
}
