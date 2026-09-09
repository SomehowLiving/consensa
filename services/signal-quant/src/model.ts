// Ported from dreamdex-bot-kit/strategies/ec-oracle-follow/src/signal.ts
// (DreamDEX S.A., MIT-style license — see that file's header). This is a
// PORT, not a re-export: ec-oracle-follow's signal.ts lives inside a
// strategy folder, not the published @dreamdex-bot-kit/ec-core package, so
// there's no importable module to depend on. Per architecture.md principle 3
// ("build on the sponsor's own primitives, don't reimplement them") and this
// repo's explicit instruction to reuse — not reinvent — the sponsor's
// strike/momentum methodology, the model math below is copied verbatim from
// that file and only trimmed to what signal-quant needs (no book-crossing /
// order-sizing logic, since this service only produces a directional
// Up/Down vote, never a trade). Comments marked [ported] are copied
// near-verbatim; anything else is Consensa-specific.
//
// If ec-oracle-follow's model changes upstream, re-diff this file against
// dreamdex-bot-kit/strategies/ec-oracle-follow/src/signal.ts and update both
// this file and docs/ai-agents.md's description of the methodology.

const clamp = (p: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, p));

/** [ported] sqrt(2/π) — the tanh coefficient whose slope at zero matches the Gaussian's. */
const NORMAL_CDF_K = Math.sqrt(2 / Math.PI);

export interface Spot {
  price: number;
  at: number;
}

/**
 * [ported] Per-asset ring of recent spot observations, used to measure both
 * momentum (return over one lookback window) and realized volatility
 * (accumulated over a longer window). See the original file for the full
 * reasoning behind dividing by elapsed time rather than sample count.
 */
export class SpotHistory {
  private readonly samples: Spot[] = [];
  private readonly retainMs: number;

  constructor(
    private readonly windowMs: number,
    private readonly maxAgeMs: number,
    retainMs = windowMs * 2,
  ) {
    this.retainMs = Math.max(retainMs, windowMs * 2);
  }

  record(s: Spot): void {
    const arr = this.samples;
    if (arr.length > 0 && arr[arr.length - 1]!.at === s.at) return;
    arr.push(s);
    const cutoff = s.at - this.retainMs;
    while (arr.length > 0 && arr[0]!.at < cutoff) arr.shift();
  }

  volatility(minSamples = 12): number | null {
    const arr = this.samples;
    if (arr.length < minSamples + 1) return null;

    let sumSq = 0;
    let elapsed = 0;
    let n = 0;
    for (let i = 1; i < arr.length; i++) {
      const a = arr[i - 1]!;
      const b = arr[i]!;
      const dt = b.at - a.at;
      if (dt <= 0 || !(a.price > 0) || !(b.price > 0)) continue;
      const r = Math.log(b.price / a.price);
      sumSq += r * r;
      elapsed += dt;
      n++;
    }
    if (n < minSamples || elapsed <= 0) return null;

    const sigma = Math.sqrt((sumSq / elapsed) * this.windowMs);
    return sigma > 0 ? sigma : null;
  }

  momentum(now: number): { spot: number; r: number } | null {
    const arr = this.samples;
    if (arr.length < 2) return null;

    const latest = arr[arr.length - 1]!;
    if (now - latest.at > this.maxAgeMs) return null;

    const target = latest.at - this.windowMs;
    if (arr[0]!.at > target) return null;

    let lag = arr[0]!;
    for (const s of arr) {
      if (s.at <= target) lag = s;
      else break;
    }
    if (!(lag.price > 0)) return null;
    return { spot: latest.price, r: (latest.price - lag.price) / lag.price };
  }
}

export interface ModelInput {
  spot: number;
  r: number;
  strike: number | null;
  timeToExpiryMs: number | null;
  windowMs: number;
  expectedMove: number;
  sensitivity: number;
  model: "strike" | "momentum";
  anchorUp: number;
}

export interface Estimate {
  pUp: number;
  tilt: number;
  anchored: boolean;
}

/**
 * [ported] The model's P(up). See the original file for the full derivation:
 * `strike` mode prices moneyness (spot vs. this market's own strike) scaled
 * by sqrt(time-to-expiry) against measured volatility, with momentum as a
 * drift term; `momentum` mode (fallback, or when no strike/opening
 * reference resolves) is market-mid plus a momentum tilt.
 */
export function estimateUp(i: ModelInput): Estimate {
  const PMIN = 0.05;
  const PMAX = 0.95;

  const strikeAware = i.model === "strike" && i.strike !== null && i.timeToExpiryMs !== null;
  if (!strikeAware) {
    const anchor = clamp(i.anchorUp, PMIN, PMAX);
    const raw = i.sensitivity * i.r;
    const room = raw > 0 ? PMAX - anchor : anchor - PMIN;
    const tilt = Math.sign(raw) * Math.min(Math.abs(raw), Math.max(room, 0));
    return { pUp: anchor + tilt, tilt, anchored: true };
  }

  const horizons = Math.max(i.timeToExpiryMs! / i.windowMs, 0.05);
  const moneyness = (i.spot - i.strike!) / i.strike!;
  const drift = i.r * Math.sqrt(horizons);
  const scale = i.expectedMove * Math.sqrt(horizons);
  if (!(scale > 0)) return { pUp: i.anchorUp, tilt: 0, anchored: false };

  const z = (moneyness + drift) / scale;
  const pUp = clamp(0.5 + 0.5 * Math.tanh(NORMAL_CDF_K * z), PMIN, PMAX);
  return { pUp, tilt: pUp - i.anchorUp, anchored: false };
}

/** [ported] Stand-in market P(up) when the book is one-sided. */
export function marketBoundUp(book: { bids: [number, number][]; asks: [number, number][] }): number | null {
  const p = book.asks[0]?.[0] ?? book.bids[0]?.[0];
  return p !== undefined && p > 0 && p < 1 ? p : null;
}

/** [ported] The market's own P(up) — the YES mid. Null on a one-sided book. */
export function marketImpliedUp(book: { bids: [number, number][]; asks: [number, number][] }): number | null {
  const bid = book.bids[0]?.[0];
  const ask = book.asks[0]?.[0];
  if (bid === undefined || ask === undefined) return null;
  const mid = (bid + ask) / 2;
  return mid > 0 && mid < 1 ? mid : null;
}

/**
 * [ported] Rescale a market row's raw strike string into spot's units by
 * picking the power of ten that lands nearest to spot. See the original for
 * why this is safe for short-dated, near-the-money windows.
 */
export function scaleStrike(rawStrike: string | undefined, spot: number): number | null {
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
