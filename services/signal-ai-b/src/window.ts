// Deterministic DreamDEX BTC window selection.
//
// Every one of the three signal services (this one, signal-ai-a, signal-ai-b)
// needs to land on the SAME windowId independently, with no coordination
// between the processes (that would defeat the point of commit-reveal — see
// docs/contracts.md §2). The selection rule below is a pure function of
// public chain/indexer state: "the active BTC binary market on the
// configured venue, with the soonest expiry that still clears the venue's
// own near-expiry headroom." Any process running this same rule against the
// same chain state lands on the same market, hence the same windowId
// (windowId := the market's on-chain marketId, see @consensa/shared's
// WindowId doc comment).
//
// This file is intentionally small and duplicated (not shared) across the
// three signal services — see docs/ai-agents.md for why genuine process
// independence, not code-sharing, is the point.

import {
  activeMarkets,
  marketOnchain,
  minLeftSec,
  type EcContext,
  type MarketOnchain,
  type UnifiedMarket,
} from "@dreamdex-bot-kit/ec-core";
/**
 * [ported, same as services/signal-quant/src/model.ts's copy] Rescale a
 * market row's raw strike string into spot's units by picking the power of
 * ten that lands nearest to spot. Kept as its own small local copy here
 * rather than imported from ./model.ts, since this service's model.ts holds
 * only its AI-methodology logic (see that file's header) — this function is
 * neutral market-data plumbing, not methodology, so duplicating ~15 lines
 * beats creating an import path between "window selection" and "the vote
 * itself" that doesn't need to exist.
 */
function scaleStrike(rawStrike: string | undefined, spot: number): number | null {
  if (!rawStrike || !(spot > 0)) return null;
  const raw = Number(rawStrike);
  if (!Number.isFinite(raw) || raw <= 0) return null;
  let best: number | null = null;
  let bestErr = Infinity;
  for (let exp = 0; exp <= 18; exp++) {
    const candidate = raw / 10 ** exp;
    const err = Math.abs(Math.log(candidate / spot));
    if (err < bestErr) {
      bestErr = err;
      best = candidate;
    }
  }
  return bestErr <= Math.log(2) ? best : null;
}

export interface BtcWindow {
  market: UnifiedMarket;
  onchain: MarketOnchain;
  windowId: `0x${string}`;
  /// Reference level (strike or opening price) in spot's own units, or null
  /// if it can't be resolved yet (fails closed — caller must not vote).
  reference: { price: number; kind: "strike" | "opening" } | null;
  expiryMs: number | null;
  intervalSec: number | null;
}

/** The market row's `strike`/`intervalSec`/`expiry` fields, or null for a non-binary row. */
function marketInfo(m: UnifiedMarket): { strike?: string; marketId?: string; expiryMs: number | null; intervalSec: number | null } | null {
  if (m.info.marketType !== "BINARY") return null;
  const expiry = Number(m.info.expiry); // unix seconds, as a string on the row
  const interval = Number(m.info.intervalSec);
  return {
    strike: m.info.strike,
    marketId: m.info.marketId,
    expiryMs: Number.isFinite(expiry) && expiry > 0 ? expiry * 1000 : null,
    intervalSec: Number.isFinite(interval) && interval > 0 ? interval : null,
  };
}

/**
 * What a market settles against: its own fixed strike, or — for an up/down
 * market (`strike` reads 0) — its opening price, one indexer call away. See
 * ec-oracle-follow/src/signal.ts's `referenceReader` for the original
 * reasoning; this is a stripped, uncached version (one-shot per call is fine
 * at signal-quant's poll cadence).
 */
async function resolveReference(
  ctx: EcContext,
  info: { strike?: string; marketId?: string },
  spot: number,
): Promise<{ price: number; kind: "strike" | "opening" } | null> {
  const fixed = scaleStrike(info.strike, spot);
  if (fixed !== null) return { price: fixed, kind: "strike" };
  if (!info.marketId) return null;
  const answers = await ctx.exchange.client.getOpeningPrices([info.marketId]);
  const raw = answers[info.marketId.toLowerCase()] ?? answers[info.marketId] ?? null;
  if (raw === null) return null;
  const opening = scaleStrike(raw, spot);
  return opening === null ? null : { price: opening, kind: "opening" };
}

/**
 * The current window to vote on, or null if none is currently tradable with
 * enough headroom left. Callers must treat null as "sit this cycle out" —
 * never fabricate a vote for a window that isn't safely actionable.
 */
export async function selectCurrentBtcWindow(ctx: EcContext, spot: number): Promise<BtcWindow | null> {
  const candidates = await activeMarkets(ctx, { asset: "BTC" });
  const now = Date.now();

  const withInfo = candidates
    .map((market) => ({ market, info: marketInfo(market) }))
    .filter((c): c is { market: UnifiedMarket; info: NonNullable<ReturnType<typeof marketInfo>> } => c.info !== null)
    .filter((c) => {
      if (c.info.expiryMs === null) return false;
      const headroomMs = minLeftSec(c.info.intervalSec) * 1000;
      return c.info.expiryMs - now > headroomMs;
    })
    .sort((a, b) => (a.info.expiryMs ?? Infinity) - (b.info.expiryMs ?? Infinity));

  const chosen = withInfo[0];
  if (!chosen) return null;

  const onchain = await marketOnchain(ctx, chosen.market);
  if (!onchain || onchain.status !== 1 /* Trading */) return null;

  const reference = await resolveReference(ctx, chosen.info, spot);

  return {
    market: chosen.market,
    onchain,
    windowId: chosen.info.marketId as `0x${string}`,
    reference,
    expiryMs: chosen.info.expiryMs,
    intervalSec: chosen.info.intervalSec,
  };
}
