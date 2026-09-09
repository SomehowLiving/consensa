// signal-quant — the deterministic, quant-methodology leg of Consensa's
// 3-signal consensus. Reuses dreamdex-bot-kit's ec-oracle-follow strike/
// momentum model (ported in ./model.ts) to produce a directional Up/Down
// call for BTC, then commits and reveals that vote against ConsensusVoting
// using its OWN signer key (SIGNER_QUANT_KEY) — never shared with
// signal-ai-a, signal-ai-b, or the executor.
//
// This process never sends a DreamDEX transaction: it uses
// @dreamdex-bot-kit/ec-core strictly in read-only mode (no PRIVATE_KEY) to
// read the live BTC spot feed and the current window's strike/book. See
// docs/backend.md for the full data flow and failure modes.

// Loads .env into process.env — must be the first thing imported, before any
// other import reads process.env (config.ts, ec-core's own loadConfig()).
// Real bug found running this service for the first time against live
// testnet: `dotenv` was a listed dependency in every service's package.json
// but never actually invoked anywhere — .env files were silently never
// loaded. Typechecking cannot catch this; only actually running it does.
import "dotenv/config";
import {
  createExchange,
  loadConfig as loadEcConfig,
  shutdown as shutdownEc,
  outcomeSymbols,
  type EcContext,
} from "@dreamdex-bot-kit/ec-core";
import {
  ConsensusVotingSigner,
  PendingRevealStore,
  Vote,
  hashVote,
  randomSalt,
  somniaChain,
  type WindowId,
} from "@consensa/shared";
import { loadSignalQuantConfig } from "./config.js";
import { SpotHistory, estimateUp, marketBoundUp, marketImpliedUp } from "./model.js";
import { selectCurrentBtcWindow, type BtcWindow } from "./window.js";

const log = (s: string) => console.log(`${new Date().toISOString()} [signal-quant] ${s}`);

async function computeVote(
  ctx: EcContext,
  cfg: ReturnType<typeof loadSignalQuantConfig>,
  history: SpotHistory,
  w: BtcWindow,
): Promise<Vote | null> {
  const now = Date.now();
  const mom = history.momentum(now);
  if (!mom) {
    log("warming up spot history — no vote this cycle");
    return null;
  }

  const { yes } = outcomeSymbols(w.market);
  const yesBook = await ctx.exchange.fetchOrderBook(yes, 3);
  const anchorUp = marketImpliedUp(yesBook) ?? marketBoundUp(yesBook);
  if (anchorUp === null) {
    log(`${w.market.symbol}: empty book, cannot anchor a view — skipping`);
    return null;
  }

  const measuredVol = history.volatility();
  const expectedMove = Math.max(measuredVol ?? cfg.QUANT_EXPECTED_MOVE, cfg.QUANT_MIN_VOL);
  const timeToExpiryMs = w.expiryMs === null ? null : w.expiryMs - now;

  const { pUp, tilt } = estimateUp({
    spot: mom.spot,
    r: mom.r,
    strike: w.reference?.price ?? null,
    timeToExpiryMs,
    windowMs: cfg.QUANT_MOMENTUM_WINDOW_MS,
    expectedMove,
    sensitivity: cfg.QUANT_SENSITIVITY,
    model: w.reference !== null ? "strike" : "momentum",
    anchorUp,
  });

  log(
    `${w.market.symbol}: ref=${w.reference ? `${w.reference.kind} ${w.reference.price.toFixed(2)}` : "none"} ` +
      `spot=${mom.spot.toFixed(2)} r=${mom.r.toFixed(4)} vol=${(expectedMove * 100).toFixed(3)}% ` +
      `pUp=${pUp.toFixed(3)} tilt=${tilt.toFixed(3)} -> ${pUp >= 0.5 ? "Up" : "Down"}`,
  );

  return pUp >= 0.5 ? Vote.Up : Vote.Down;
}

async function tryReveal(cv: ConsensusVotingSigner, store: PendingRevealStore, windowId: WindowId): Promise<void> {
  const pending = store.get(windowId);
  if (!pending) return;

  const w = await cv.getWindow(windowId);
  if (w.outcome !== 0 /* Pending */) {
    log(`window ${windowId} already resolved (outcome=${w.outcome}) — dropping local pending entry`);
    store.delete(windowId);
    return;
  }

  const open = await cv.revealPhaseOpen(windowId);
  if (!open) return;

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
  const cfg = loadSignalQuantConfig();

  // Read-only DreamDEX context: withSigner defaults to false, so no
  // PRIVATE_KEY is ever required or used here.
  const ecCtx = createExchange({ withSigner: false });
  const ecConfig = loadEcConfig();
  if (ecConfig.network !== cfg.NETWORK) {
    throw new Error(
      `NETWORK mismatch: signal-quant's own config says "${cfg.NETWORK}" but ec-core resolved ` +
        `"${ecConfig.network}" from the same process environment. Fix NETWORK in .env.`,
    );
  }
  if (!ecConfig.priceFeed) {
    throw new Error(
      "No DreamDEX price-feed configured. This service needs the UNDERLYING BTC price " +
        "(testnet has a bundled default; set PRICE_FEED_URL on mainnet). See docs/dreamdex.md.",
    );
  }

  const chain = somniaChain(cfg.NETWORK, cfg.RPC_URL);
  const rpcUrl = cfg.RPC_URL ?? chain.rpcUrls.default.http[0]!;
  const cv = new ConsensusVotingSigner({
    chain,
    rpcUrl,
    address: cfg.CONSENSUS_VOTING_ADDRESS,
    privateKey: cfg.SIGNER_QUANT_KEY,
  });
  const store = new PendingRevealStore(cfg.STATE_FILE);
  const history = new SpotHistory(cfg.QUANT_MOMENTUM_WINDOW_MS, cfg.QUANT_MAX_SPOT_AGE_MS, cfg.QUANT_VOL_WINDOW_MS);

  log(`up as ${cv.signerAddress} on ${cfg.NETWORK} · consensusVoting=${cfg.CONSENSUS_VOTING_ADDRESS}`);

  let stop = false;
  process.on("SIGINT", () => (stop = true));
  process.on("SIGTERM", () => (stop = true));

  while (!stop) {
    try {
      // 1) Attempt reveals for anything already committed and pending.
      for (const pending of store.all()) {
        await tryReveal(cv, store, pending.windowId);
      }

      // 2) Sample spot and look for the current window to commit against.
      const px = await ecCtx.exchange.fetchPrice("BTC");
      if (px && px.price > 0) history.record({ price: px.price, at: px.timestamp });

      const w = await selectCurrentBtcWindow(ecCtx, px?.price ?? 0);
      if (!w) {
        log("no actionable BTC window right now");
      } else if (!store.get(w.windowId)) {
        // Not already committed locally — check on-chain too, in case a
        // prior process instance committed and crashed before persisting.
        const onChainWindow = await cv.getWindow(w.windowId);
        const alreadyCommitted = onChainWindow.firstCommitAt !== 0n && onChainWindow.commitCount > 0;
        // We can't directly ask "did *I* commit" without an extra read; the
        // commit() call itself reverts AlreadyCommitted if so, which we
        // treat as a benign no-op below.
        void alreadyCommitted;

        const vote = await computeVote(ecCtx, cfg, history, w);
        if (vote !== null) {
          const salt = randomSalt();
          const commitHash = hashVote(w.windowId, cv.signerAddress, vote, salt);
          try {
            const hash = await cv.commit(w.windowId, commitHash);
            await cv.waitForReceipt(hash);
            store.set({ windowId: w.windowId, vote, salt });
            log(`committed ${Vote[vote]} for window ${w.windowId} (tx ${hash})`);
          } catch (e) {
            const msg = (e as Error).message;
            if (msg.includes("AlreadyCommitted")) {
              log(`window ${w.windowId} already committed on-chain — nothing to do`);
            } else {
              log(`commit failed for window ${w.windowId}: ${msg}`);
            }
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
  log("stopped");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
