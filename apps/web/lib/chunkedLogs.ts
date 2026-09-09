import type { Abi, ContractEventName, GetContractEventsParameters, GetContractEventsReturnType } from "viem";
import { publicClient } from "./publicClient";

/**
 * Somnia's RPC rejects `eth_getLogs` ranges wider than 1000 blocks
 * ("block range exceeds 1000") — confirmed live against Shannon testnet
 * while running services/executor for the first time (see that service's
 * index.ts for the matching backend-side fix), and documented by the
 * sponsor's own `ec-dreamdex-hackathon-template/typescript/src/discover.mjs`,
 * which works around the identical limit by walking backwards in 1000-block
 * windows. A naive single-shot `fromBlock: 0n, toBlock: "latest"` call fails
 * outright once more than 1000 blocks have passed since genesis — on a chain
 * this fast, that's minutes, not days, after a contract is deployed.
 *
 * Two real bugs were found here by actually loading this dashboard against
 * the live deployment, not just typechecking it:
 *
 * 1. `fromBlock: 0n` against a chain already at block ~483.8M meant walking
 *    ~484,000 chunks instead of ~35 — effectively hung forever. Fixed by
 *    starting every scan at `CONSENSUS_VOTING_DEPLOY_BLOCK`
 *    (lib/config.ts) instead of genesis.
 * 2. Even bounded to ~35 chunks, fetching them one at a time (measured
 *    ~1.1s per chunk against Somnia's RPC) meant a 35-70+ second wait
 *    before the page showed anything — confirmed correct once it finally
 *    loaded, but nowhere near acceptable for a live product. Fixed by
 *    fetching chunks concurrently, capped at `MAX_CONCURRENCY` so this
 *    doesn't turn into an unbounded burst against the RPC as the block
 *    range this scans grows over the contract's lifetime.
 *
 * Generic parameters mirror viem's own `getContractEvents` exactly (`abi` +
 * `eventName`) so callers get the same fully-typed, `eventName`-narrowed
 * `args` on the returned logs that a direct `publicClient.getContractEvents`
 * call would give them.
 */
const CHUNK_SIZE = 999n;
const MAX_CONCURRENCY = 12;

export async function getContractEventsChunked<
  const abi extends Abi | readonly unknown[],
  eventName extends ContractEventName<abi> | undefined = undefined,
>(
  args: GetContractEventsParameters<abi, eventName> & { fromBlock: bigint },
): Promise<GetContractEventsReturnType<abi, eventName>> {
  const latest = await publicClient.getBlockNumber();

  const ranges: { from: bigint; to: bigint }[] = [];
  for (let start = args.fromBlock; start <= latest; start += CHUNK_SIZE + 1n) {
    const end = start + CHUNK_SIZE < latest ? start + CHUNK_SIZE : latest;
    ranges.push({ from: start, to: end });
  }

  const all: GetContractEventsReturnType<abi, eventName> = [];
  for (let i = 0; i < ranges.length; i += MAX_CONCURRENCY) {
    const batch = ranges.slice(i, i + MAX_CONCURRENCY);
    const results = await Promise.all(
      batch.map((r) => publicClient.getContractEvents({ ...args, fromBlock: r.from, toBlock: r.to })),
    );
    for (const logs of results) all.push(...logs);
  }
  return all;
}
