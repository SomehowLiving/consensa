// Generic spot-price ring buffer shared by signal-ai-a and signal-ai-b for
// building the (price, return, volatility) context they feed into their
// respective LLM prompts. Deliberately generic, judgment-free infrastructure
// (no directional model logic lives here) — the equivalent structure in
// signal-quant is NOT this file; it's a verbatim port of
// dreamdex-bot-kit/strategies/ec-oracle-follow's own SpotHistory (see
// services/signal-quant/src/model.ts's header), kept separate on purpose
// since that port's exact behavior is tied to the sponsor's own strategy and
// shouldn't silently drift if this shared version ever changes.

export interface Spot {
  price: number;
  at: number;
}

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

  /// Realized volatility (stddev of log returns, scaled to `windowMs`), or
  /// null with too few samples to trust.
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

  /// Latest price + fractional return over the last `windowMs`, or null if
  /// there's not enough / too-stale history yet — callers must treat null as
  /// "sit this cycle out," never substitute a default.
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
