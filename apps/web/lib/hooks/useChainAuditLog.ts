"use client";

import { useQuery } from "@tanstack/react-query";
import {
  CONSENSUS_VOTING_ADDRESS,
  CONSENSUS_VOTING_DEPLOY_BLOCK,
  EVENT_SCAN_LOOKBACK_BLOCKS,
  POLL_INTERVAL_MS,
  isContractConfigured,
} from "../config";
import { publicClient } from "../publicClient";
import { CONSENSUS_VOTING_ABI } from "../abi";
import { boundedScanFromBlock, getContractEventsChunked } from "../chunkedLogs";
import { outcomeFromChain, type AuditLogEntry } from "../types";

const CONTRACT = {
  address: CONSENSUS_VOTING_ADDRESS as `0x${string}`,
  abi: CONSENSUS_VOTING_ABI,
} as const;

/**
 * Builds the audit log purely from chain events — no indexer, matching
 * architecture.md §5 ("the audit trail is a read of chain state, not a
 * separately-maintained log"). `Resolved` gives the outcome/tally per
 * window; a joined `ExecutionRecorded` (if any) gives the DreamDEX tx hash.
 *
 * Asset labeling caveat: `windowId` is an opaque bytes32 on-chain (see
 * lib/windowId.ts) — the contract has no asset field. Since BTC is the
 * only asset live for this hackathon build (ETH is explicitly disabled,
 * see lib/config.ts), every live-derived row is labeled "BTC". This is a
 * documented simplification, not a decoded fact — revisit the moment ETH
 * support is real (see docs/frontend.md "Future extension points").
 */
export function useChainAuditLog(limit = 30) {
  return useQuery({
    queryKey: ["chain-audit-log", CONSENSUS_VOTING_ADDRESS],
    enabled: isContractConfigured,
    refetchInterval: POLL_INTERVAL_MS * 2,
    queryFn: async (): Promise<AuditLogEntry[]> => {
      const fromBlock = await boundedScanFromBlock(CONSENSUS_VOTING_DEPLOY_BLOCK, EVENT_SCAN_LOOKBACK_BLOCKS);
      const [resolvedLogs, executedLogs] = await Promise.all([
        getContractEventsChunked({ ...CONTRACT, eventName: "Resolved", fromBlock }),
        getContractEventsChunked({ ...CONTRACT, eventName: "ExecutionRecorded", fromBlock }),
      ]);

      const executionByWindow = new Map<string, { dreamdexTxHash: `0x${string}` }>();
      for (const log of executedLogs) {
        if (log.args.windowId && log.args.dreamdexTxHash) {
          executionByWindow.set(log.args.windowId, { dreamdexTxHash: log.args.dreamdexTxHash });
        }
      }

      const blockTimestamps = new Map<bigint, number>();
      await Promise.all(
        [...new Set(resolvedLogs.map((l) => l.blockNumber).filter((b): b is bigint => b !== null))].map(
          async (blockNumber) => {
            const block = await publicClient.getBlock({ blockNumber });
            blockTimestamps.set(blockNumber, Number(block.timestamp));
          }
        )
      );

      const entries: AuditLogEntry[] = resolvedLogs
        .filter((log) => log.args.windowId !== undefined)
        .map((log): AuditLogEntry => {
          const windowId = log.args.windowId as `0x${string}`;
          const execution = executionByWindow.get(windowId);
          const outcome = outcomeFromChain(Number(log.args.outcome ?? 0));
          const upVotes = Number(log.args.upVotes ?? 0);
          const downVotes = Number(log.args.downVotes ?? 0);
          return {
            windowId,
            asset: "BTC",
            closedAt: log.blockNumber ? blockTimestamps.get(log.blockNumber) ?? 0 : 0,
            outcome,
            noConsensusReason:
              outcome === "NoConsensus" ? (upVotes + downVotes < 2 ? "insufficient-votes" : "split-votes") : undefined,
            upVotes,
            downVotes,
            executed: Boolean(execution),
            dreamdexTxHash: execution?.dreamdexTxHash,
            isDemo: false,
          };
        })
        .sort((a, b) => b.closedAt - a.closedAt)
        .slice(0, limit);

      return entries;
    },
  });
}
