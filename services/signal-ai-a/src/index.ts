// signal-ai-a — the momentum-analyst leg of Consensa's 3-signal consensus.
// Structurally mirrors services/signal-quant/src/index.ts (same commit/
// reveal loop against ConsensusVoting, same read-only ec-core usage to find
// the current BTC window) — the two services intentionally share NO code
// beyond @consensa/shared's generic infra (contract client, hashing, env
// loading, spot history). The judgment — what vote to cast — is entirely
// this service's own (see ./model.ts). See docs/backend.md for the full data
// flow and docs/ai-agents.md for why this duplication, not a shared "signal
// runner," is the correct design.

// Loads .env into process.env — must be the first import. See
// signal-quant/src/index.ts's header comment for the real bug this fixes
// (dotenv was listed but never invoked anywhere in this repo).
import "dotenv/config";
import { createExchange, loadConfig as loadEcConfig, shutdown as shutdownEc } from "@dreamdex-bot-kit/ec-core";
import { AgentHealth, ConsensusVotingSigner, PendingRevealStore, Vote, WindowAttemptStore, hashVote, randomSalt, somniaChain, SpotHistory, startAgentHealthServer, type WindowId } from "@consensa/shared";
import { loadSignalAiAConfig } from "./config.js";
import { computeAiVote, type ModelContext } from "./model.js";
import { selectCurrentBtcWindow, type BtcWindow } from "./window.js";

const log = (s: string) => console.log(`${new Date().toISOString()} [signal-ai-a] ${s}`);

async function computeVote(cfg: ReturnType<typeof loadSignalAiAConfig>, history: SpotHistory, w: BtcWindow, health: AgentHealth): Promise<Vote | null> {
  const now = Date.now();
  const mom = history.momentum(now);
  if (!mom) {
    log("warming up spot history — no vote this cycle");
    return null;
  }

  const ctx: ModelContext = {
    asset: "BTC",
    spot: mom.spot,
    recentReturnPct: mom.r,
    realizedVolPct: history.volatility(),
    referencePrice: w.reference?.price ?? null,
    referenceKind: w.reference?.kind ?? null,
    timeToExpiryMinutes: w.expiryMs === null ? null : (w.expiryMs - now) / 60_000,
  };

  const call = await computeAiVote(cfg, ctx, health);
  if (!call) {
    log("model produced no usable call this cycle — sitting out (fail closed)");
    return null;
  }

  log(`${w.market.symbol}: ${call.vote} (confidence=${call.confidence.toFixed(2)}) — ${call.rationale}`);
  return call.vote === "Up" ? Vote.Up : Vote.Down;
}

async function tryReveal(cv: ConsensusVotingSigner, store: PendingRevealStore, windowId: WindowId): Promise<void> {
  const pending = store.get(windowId);
  if (!pending) return;
  const w = await cv.getWindow(windowId);
  if (w.outcome !== 0) {
    log(`window ${windowId} already resolved — dropping local pending entry`);
    store.delete(windowId);
    return;
  }
  if (!(await cv.revealPhaseOpen(windowId))) return;
  try {
    const hash = await cv.reveal(windowId, pending.vote, pending.salt);
    await cv.waitForReceipt(hash);
    log(`revealed ${Vote[pending.vote]} for window ${windowId} (tx ${hash})`);
    store.delete(windowId);
  } catch (e) {
    log(`reveal failed for window ${windowId}: ${(e as Error).message}`);
  }
}

async function main() {
  const cfg = loadSignalAiAConfig();

  const ecCtx = createExchange({ withSigner: false });
  const ecConfig = loadEcConfig();
  if (ecConfig.network !== cfg.NETWORK) {
    throw new Error(`NETWORK mismatch: signal-ai-a says "${cfg.NETWORK}" but ec-core resolved "${ecConfig.network}".`);
  }
  if (!ecConfig.priceFeed) {
    throw new Error("No DreamDEX price-feed configured. See docs/dreamdex.md.");
  }

  const chain = somniaChain(cfg.NETWORK, cfg.RPC_URL);
  const rpcUrl = cfg.RPC_URL ?? chain.rpcUrls.default.http[0]!;
  const cv = new ConsensusVotingSigner({ chain, rpcUrl, address: cfg.CONSENSUS_VOTING_ADDRESS, privateKey: cfg.SIGNER_AI_A_KEY });
  const store = new PendingRevealStore(cfg.STATE_FILE);
  const attempts = new WindowAttemptStore(cfg.ATTEMPT_STATE_FILE);
  const health = new AgentHealth("signal-ai-a");
  const healthServer = startAgentHealthServer(cfg.STATUS_PORT, health);
  const history = new SpotHistory(cfg.AI_A_MOMENTUM_WINDOW_MS, cfg.AI_A_MAX_SPOT_AGE_MS, cfg.AI_A_VOL_WINDOW_MS);

  log(`up as ${cv.signerAddress} on ${cfg.NETWORK} · consensusVoting=${cfg.CONSENSUS_VOTING_ADDRESS} · model=${cfg.AI_A_MODEL}`);

  let stop = false;
  process.on("SIGINT", () => (stop = true));
  process.on("SIGTERM", () => (stop = true));

  while (!stop) {
    try {
      for (const pending of store.all()) {
        await tryReveal(cv, store, pending.windowId);
      }

      const px = await ecCtx.exchange.fetchPrice("BTC");
      if (px && px.price > 0) history.record({ price: px.price, at: px.timestamp });

      const w = await selectCurrentBtcWindow(ecCtx, px?.price ?? 0);
      if (!w) {
        log("no actionable BTC window right now");
      } else if (!store.get(w.windowId) && attempts.canAttempt(w.windowId, Date.now(), cfg.AI_A_MAX_ATTEMPTS_PER_WINDOW)) {
        attempts.recordAttempt(w.windowId, Date.now(), cfg.AI_A_RETRY_BACKOFF_MS);
        const vote = await computeVote(cfg, history, w, health);
        if (vote !== null) {
          const salt = randomSalt();
          const commitHash = hashVote(w.windowId, cv.signerAddress, vote, salt);
          try {
            const hash = await cv.commit(w.windowId, commitHash);
            await cv.waitForReceipt(hash);
            store.set({ windowId: w.windowId, vote, salt });
            attempts.clear(w.windowId);
            log(`committed ${Vote[vote]} for window ${w.windowId} (tx ${hash})`);
          } catch (e) {
            const msg = (e as Error).message;
            if (msg.includes("AlreadyCommitted")) log(`window ${w.windowId} already committed on-chain — nothing to do`);
            else log(`commit failed for window ${w.windowId}: ${msg}`);
          }
        }
      }
    } catch (e) {
      log(`cycle error: ${(e as Error).message}`);
    }

    if (stop) break;
    await new Promise((r) => setTimeout(r, cfg.POLL_INTERVAL_MS));
  }

  await shutdownEc(ecCtx);
  healthServer?.close();
  log("stopped");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
