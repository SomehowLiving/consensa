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
 * this fast, that's minutes, not days, after a contract is deployed. Both
 * `useLatestWindowId` and `useChainAuditLog` had exactly this bug before it
 * was caught by actually running the system end to end, not just
 * typechecking it.
 *
 * Generic parameters mirror viem's own `getContractEvents` exactly (`abi` +
 * `eventName`) so callers get the same fully-typed, `eventName`-narrowed
 * `args` on the returned logs that a direct `publicClient.getContractEvents`
 * call would give them — an earlier, simpler version of this helper erased
 * that narrowing and broke every call site's `log.args.*` access.
 */
export async function getContractEventsChunked<
  const abi extends Abi | readonly unknown[],
  eventName extends ContractEventName<abi> | undefined = undefined,
>(
  args: GetContractEventsParameters<abi, eventName> & { fromBlock: bigint },
): Promise<GetContractEventsReturnType<abi, eventName>> {
  const CHUNK = 999n;
  const latest = await publicClient.getBlockNumber();

  const all: GetContractEventsReturnType<abi, eventName> = [];
  let start = args.fromBlock;
  while (start <= latest) {
    const end = start + CHUNK < latest ? start + CHUNK : latest;
    const logs = await publicClient.getContractEvents({ ...args, fromBlock: start, toBlock: end });
    all.push(...logs);
    start = end + 1n;
  }
  return all;
}
