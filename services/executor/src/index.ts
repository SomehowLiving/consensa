// executor — watches ConsensusVoting for resolved windows and, on a real
// Up/Down consensus, places the corresponding DreamDEX Event Contract order
// via @dreamdex-bot-kit/ec-core, then records the result back on
// ConsensusVoting for the audit trail. Also runs the claim-sweep loop
// (`maybeClaim`) every cycle, since DreamDEX positions are claimed, not
// received — a bot that never sweeps has its balance stuck across dozens of
// resolved markets while its wallet reads near zero (docs/dreamdex.md §5).
//
// Unlike the three signal services, this process DOES sign DreamDEX
// transactions — see ./config.ts's header and docs/security.md §1 for why
// this is a single hot key with no owner/operator split on the Event
// Contracts path (corrected from an earlier, wrong assumption that
// DreamDEX's spot-only split-key model applied here).

// Loads .env into process.env — must be the first import. See
// signal-quant/src/index.ts's header comment for the real bug this fixes
// (dotenv was listed but never invoked anywhere in this repo).
import "dotenv/config";
import {
  createExchange,
  loadConfig as loadEcConfig,
  shutdown as shutdownEc,
  marketOnchain,
  maybeClaim,
  placeLimit,
  type EcContext,
} from "@dreamdex-bot-kit/ec-core";
import type { GetContractEventsReturnType } from "viem";
import { ConsensusVotingSigner, Outcome, consensusVotingAbi, somniaChain } from "@consensa/shared";
import { loadExecutorConfig, type ExecutorConfig } from "./config.js";
import { findMarketByWindowId, hasHeadroom } from "./market.js";
import { ExecutorStore } from "./store.js";

const log = (s: string) => console.log(`${new Date().toISOString()} [executor] ${s}`);

/// Somnia's RPC rejects `eth_getLogs` ranges wider than 1000 blocks
/// ("block range exceeds 1000") — confirmed live, and the same limit
/// `ec-dreamdex-hackathon-template`'s own `discover.mjs` works around by
/// walking backwards in 1000-block windows. Real bug found running this
/// service for the first time against live testnet: a naive single-shot
/// `fromBlock: 0n, toBlock: "latest"` call fails outright the moment more
/// than 1000 blocks have passed since genesis — which, on a chain this fast,
/// is a matter of minutes, not days. Chunks are fetched with bounded
/// concurrency, not one at a time — a second real bug found while verifying
/// the frontend's identical helper (apps/web/lib/chunkedLogs.ts) live:
/// sequential chunk fetches measured ~1.1s each against Somnia's RPC, so a
/// restart after any real downtime (more than ~1000 blocks, i.e. a few
/// minutes on this chain) would fall further behind every cycle it spent
/// catching up serially.
const CHUNK_SIZE = 999n;
const MAX_CONCURRENCY = 12;
type ResolvedLogs = GetContractEventsReturnType<typeof consensusVotingAbi, "Resolved">;

async function getResolvedLogsChunked(cv: ConsensusVotingSigner, fromBlock: bigint): Promise<ResolvedLogs> {
  const latest = await cv.client.getBlockNumber();

  const ranges: { from: bigint; to: bigint }[] = [];
  for (let start = fromBlock; start <= latest; start += CHUNK_SIZE + 1n) {
    const end = start + CHUNK_SIZE < latest ? start + CHUNK_SIZE : latest;
    ranges.push({ from: start, to: end });
  }

  const all: ResolvedLogs = [];
  for (let i = 0; i < ranges.length; i += MAX_CONCURRENCY) {
    const batch = ranges.slice(i, i + MAX_CONCURRENCY);
    const results = await Promise.all(
      batch.map((r) =>
        cv.client.getContractEvents({
          address: cv.address,
          abi: consensusVotingAbi,
          eventName: "Resolved",
          fromBlock: r.from,
          toBlock: r.to,
        }),
      ),
    );
    for (const logs of results) all.push(...logs);
  }
  return all;
}

async function tryExecuteWindow(
  ecCtx: EcContext,
  cv: ConsensusVotingSigner,
  cfg: ExecutorConfig,
  windowId: `0x${string}`,
): Promise<void> {
  const w = await cv.getWindow(windowId);

  if (w.outcome === Outcome.NoConsensus) {
    log(`window ${windowId}: NoConsensus — no trade, nothing to record on-chain`);
    return;
  }
  if (w.outcome === Outcome.Pending) return; // not actually resolved yet

  const resolvedMarket = await findMarketByWindowId(ecCtx, windowId);
  if (!resolvedMarket) {
    log(`window ${windowId}: resolved ${Outcome[w.outcome]} but its DreamDEX market can no longer be found ` +
      `(likely expired/locked before execution) — logging as an unexecuted, honestly-reported timing failure, not fabricating a record`);
    return;
  }
  if (!hasHeadroom(resolvedMarket, cfg.MIN_HEADROOM_SEC)) {
    log(`window ${windowId}: resolved ${Outcome[w.outcome]} but too little time remains before expiry ` +
      `(< ${cfg.MIN_HEADROOM_SEC}s headroom) — skipping rather than risking a rejected/late order`);
    return;
  }

  const onchain = await marketOnchain(ecCtx, resolvedMarket.market);
  if (!onchain || onchain.status !== 1 /* Trading */) {
    log(`window ${windowId}: market is not in Trading status on-chain — skipping`);
    return;
  }

  const outcomeLeg = w.outcome === Outcome.Up ? "YES" : "NO";
  const result = await placeLimit(ecCtx, {
    market: resolvedMarket.market,
    onchain,
    outcome: outcomeLeg,
    side: "buy",
    price: 0.99, // aggressive IOC price so it crosses — see dreamdex-bot-kit's lifecycle.mjs example
    size: cfg.TRADE_SIZE,
    type: "ioc",
  });

  if (!result.hash) {
    log(`window ${windowId}: placeLimit returned no transaction hash (size snapped to 0 or order expired before send) — not recording an execution`);
    return;
  }

  log(`window ${windowId}: placed ${outcomeLeg} buy, filled ${result.filled}/${result.size} @ ${result.price} (tx ${result.hash})`);

  const recordHash = await cv.recordExecution(windowId, result.orderId ?? 0n, result.hash as `0x${string}`);
  await cv.waitForReceipt(recordHash);
  log(`window ${windowId}: recorded execution on ConsensusVoting (tx ${recordHash})`);
}

async function main() {
  const cfg = loadExecutorConfig();

  const ecCtx = createExchange({ withSigner: true });
  const ecConfig = loadEcConfig();
  if (ecConfig.network !== cfg.NETWORK) {
    throw new Error(`NETWORK mismatch: executor says "${cfg.NETWORK}" but ec-core resolved "${ecConfig.network}".`);
  }
  if (!ecCtx.canTrade) {
    throw new Error("PRIVATE_KEY is not set — executor cannot trade without it (see ./config.ts header).");
  }

  const chain = somniaChain(cfg.NETWORK, cfg.RPC_URL);
  const rpcUrl = cfg.RPC_URL ?? chain.rpcUrls.default.http[0]!;
  const cv = new ConsensusVotingSigner({
    chain,
    rpcUrl,
    address: cfg.CONSENSUS_VOTING_ADDRESS,
    // NOTE: ConsensusVotingSigner needs its OWN private key to sign
    // recordExecution — it must be the SAME underlying key as ec-core's
    // PRIVATE_KEY (the `EXECUTOR_ADDRESS` env var above exists precisely so
    // this can be asserted at startup, immediately below), since the
    // contract's `onlyExecutor` modifier checks against one specific address.
    privateKey: process.env.PRIVATE_KEY as `0x${string}`,
  });

  if (cv.signerAddress.toLowerCase() !== cfg.EXECUTOR_ADDRESS.toLowerCase()) {
    throw new Error(
      `EXECUTOR_ADDRESS (${cfg.EXECUTOR_ADDRESS}) does not match the address derived from PRIVATE_KEY ` +
        `(${cv.signerAddress}). ConsensusVoting.recordExecution will revert NotExecutor for this key — fix .env.`,
    );
  }

  const store = new ExecutorStore(cfg.STATE_FILE);
  // Never scan from block 0 (genesis) — this service only cares about
  // windows resolved from the moment it starts onward, and on a chain this
  // fast, genesis-to-now can already exceed the 1000-block getLogs cap
  // within minutes of a contract's own deployment (see the chunking helper
  // above, added after hitting exactly this in the first live run).
  if (store.getLastBlock() === 0n) {
    const startBlock = await cv.client.getBlockNumber();
    store.setLastBlock(startBlock);
    log(`first run — starting event scan from current block ${startBlock}, not genesis`);
  }
  log(`up as ${cv.signerAddress} on ${cfg.NETWORK} · consensusVoting=${cfg.CONSENSUS_VOTING_ADDRESS}`);

  let stop = false;
  process.on("SIGINT", () => (stop = true));
  process.on("SIGTERM", () => (stop = true));

  while (!stop) {
    try {
      const resolvedLogs = await getResolvedLogsChunked(cv, store.getLastBlock());

      let highestSeen = store.getLastBlock();
      for (const l of resolvedLogs) {
        const windowId = l.args.windowId as `0x${string}` | undefined;
        if (l.blockNumber && l.blockNumber >= highestSeen) highestSeen = l.blockNumber + 1n;
        if (!windowId || store.isProcessed(windowId)) continue;

        try {
          await tryExecuteWindow(ecCtx, cv, cfg, windowId);
          store.markProcessed(windowId);
        } catch (e) {
          // Deliberately NOT marked processed — retry next cycle. A window
          // whose market simply isn't tradable anymore (handled above,
          // return not throw) is different from a transient error here
          // (RPC hiccup, gas spike) worth retrying.
          log(`window ${windowId}: execution attempt failed, will retry next cycle: ${(e as Error).message}`);
        }
      }
      store.setLastBlock(highestSeen);

      await maybeClaim(ecCtx, { verbose: false });
    } catch (e) {
      log(`cycle error: ${(e as Error).message}`);
    }

    if (stop) break;
    await new Promise((r) => setTimeout(r, cfg.POLL_INTERVAL_MS));
  }

  await shutdownEc(ecCtx);
  log("stopped");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
