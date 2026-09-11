// signal-ai-a's methodology: a momentum/trend-following analytical read.
//
// This is what makes signal-ai-a genuinely distinct from signal-ai-b, not
// just a second copy of the same prompt — see docs/ai-agents.md "Why two AI
// signals, not one" and the Drill Test section of HACKATHON-STRATEGY.md for
// why identical replicas would defeat the entire point of this system
// (identical model + identical input => identical output, which produces
// consensus theater, not a real independent check). signal-ai-a is
// deliberately instructed to weight recent price momentum heavily;
// signal-ai-b (see its own model.ts) is deliberately instructed to reason
// from a mean-reversion stance. Both are legitimate, real trading
// philosophies — the disagreement this can produce is honest, not arbitrary.

import { callChatCompletion, parseDirectionalCall, type AgentHealth, type DirectionalCall } from "@consensa/shared";
import type { SignalAiAConfig } from "./config.js";

export interface ModelContext {
  spot: number;
  recentReturnPct: number; // e.g. 0.0012 = +0.12% over the momentum window
  realizedVolPct: number | null;
  referencePrice: number | null;
  referenceKind: "strike" | "opening" | null;
  timeToExpiryMinutes: number | null;
  asset: "BTC";
}

const SYSTEM_PROMPT = `You are a short-horizon momentum analyst for a binary Up/Down price contract.
Weight recent price momentum and its persistence heavily in your call — this desk's
edge is trend continuation over the contract's short window, not mean reversion.
Respond with ONLY a JSON object, no prose outside it, matching exactly:
{"vote": "Up" | "Down", "confidence": number between 0 and 1, "rationale": short string, one sentence}`;

function buildUserPrompt(ctx: ModelContext): string {
  const ref =
    ctx.referencePrice !== null
      ? `Reference (${ctx.referenceKind}): $${ctx.referencePrice.toFixed(2)}`
      : "Reference: unavailable — use spot momentum alone";
  return [
    `Asset: ${ctx.asset}`,
    `Spot: $${ctx.spot.toFixed(2)}`,
    `Recent return: ${(ctx.recentReturnPct * 100).toFixed(3)}%`,
    `Realized volatility: ${ctx.realizedVolPct !== null ? `${(ctx.realizedVolPct * 100).toFixed(3)}%` : "unavailable"}`,
    ref,
    `Time to expiry: ${ctx.timeToExpiryMinutes !== null ? `${ctx.timeToExpiryMinutes.toFixed(1)} min` : "unavailable"}`,
    "",
    "Will settlement price be Up or Down relative to the reference?",
  ].join("\n");
}

/// Returns null (never a guess) if the call fails or the response can't be
/// strictly parsed — see docs/security.md "untrusted input handling".
export async function computeAiVote(cfg: SignalAiAConfig, ctx: ModelContext, health: AgentHealth): Promise<DirectionalCall | null> {
  try {
    const raw = await callChatCompletion({
      baseUrl: cfg.AI_A_BASE_URL,
      apiKey: cfg.AI_A_API_KEY,
      fallbackApiKey: cfg.AI_A_API_KEY_2,
      model: cfg.AI_A_MODEL,
      systemPrompt: SYSTEM_PROMPT,
      userPrompt: buildUserPrompt(ctx),
      temperature: 0,
      maxTokens: cfg.AI_A_MAX_TOKENS,
    });
    const call = parseDirectionalCall(raw);
    if (call) health.markHealthy();
    else health.markFailure(new Error("no usable model response"));
    return call;
  } catch (e) {
    health.markFailure(e);
    console.error(`[signal-ai-a] model call failed, sitting this cycle out: ${(e as Error).message}`);
    return null;
  }
}
