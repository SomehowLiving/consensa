// Finds the specific DreamDEX market a resolved ConsensusVoting window
// refers to. Since a windowId IS the market's own marketId (confirmed
// convention — see packages/shared/src/types.ts `WindowId` and
// services/signal-quant/src/window.ts), this doesn't need to independently
// select "the current window" the way the signal services do; it just needs
// to find the one specific market matching an already-known id.

import { activeMarkets, minLeftSec, type EcContext, type UnifiedMarket } from "@dreamdex-bot-kit/ec-core";

export interface ResolvedMarket {
  market: UnifiedMarket;
  intervalSec: number | null;
  expiryMs: number | null;
}

/// Returns null if the market can't be found among currently-active BTC
/// markets (e.g. it already locked/expired) — callers must treat this as
/// "cannot safely trade," never search further back or guess.
export async function findMarketByWindowId(ctx: EcContext, windowId: `0x${string}`): Promise<ResolvedMarket | null> {
  const candidates = await activeMarkets(ctx, { asset: "BTC" });
  for (const market of candidates) {
    if (market.info.marketType !== "BINARY") continue;
    if (market.info.marketId?.toLowerCase() !== windowId.toLowerCase()) continue;
    const expiry = Number(market.info.expiry);
    const interval = Number(market.info.intervalSec);
    return {
      market,
      intervalSec: Number.isFinite(interval) && interval > 0 ? interval : null,
      expiryMs: Number.isFinite(expiry) && expiry > 0 ? expiry * 1000 : null,
    };
  }
  return null;
}

/// True when there's still enough time before expiry to safely place an
/// order — mirrors the sponsor's own `minLeftSec` headroom convention
/// (dreamdex-bot-kit gotcha: a window minutes from close can lock between
/// snapshot and send).
export function hasHeadroom(m: ResolvedMarket, minHeadroomSec: number): boolean {
  if (m.expiryMs === null) return false;
  const headroomMs = Math.max(minLeftSec(m.intervalSec), minHeadroomSec) * 1000;
  return m.expiryMs - Date.now() > headroomMs;
}
