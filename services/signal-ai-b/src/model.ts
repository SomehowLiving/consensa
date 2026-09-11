// signal-ai-b's methodology: a mean-reversion analytical read — the
// deliberate counterpart to signal-ai-a's momentum stance (see that
// service's model.ts header for why this split exists and why it matters).
// Point AI_B_BASE_URL/AI_B_MODEL at a genuinely different provider/model
// than signal-ai-a's in deployment (see .env.example) — the prompt framing
// alone already ensures methodological independence, but using a different
// underlying model as well removes even shared-model-bias as a source of
// correlated error. Neither service's config references the other's.

import { callChatCompletion, parseDirectionalCall, type AgentHealth, type DirectionalCall } from "@consensa/shared";
import type { SignalAiBConfig } from "./config.js";

export interface ModelContext {
  spot: number;
  recentReturnPct: number;
  realizedVolPct: number | null;
  referencePrice: number | null;
  referenceKind: "strike" | "opening" | null;
  timeToExpiryMinutes: number | null;
  asset: "BTC";
}

const SYSTEM_PROMPT = `You are a short-horizon mean-reversion analyst for a binary Up/Down price contract.
Be skeptical of recent momentum persisting — this desk's edge is fading short-term
overextension within the contract's short window, not trend-following. A large
recent move away from the reference level is, all else equal, evidence FOR reversion
toward it, not against it. Respond with ONLY a JSON object, no prose outside it,
matching exactly:
{"vote": "Up" | "Down", "confidence": number between 0 and 1, "rationale": short string, one sentence}`;

function buildUserPrompt(ctx: ModelContext): string {
  const ref =
    ctx.referencePrice !== null
      ? `Reference (${ctx.referenceKind}): $${ctx.referencePrice.toFixed(2)}`
      : "Reference: unavailable — use spot alone, favor Down/Up split near 50/50 with low confidence";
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

export async function computeAiVote(cfg: SignalAiBConfig, ctx: ModelContext, health: AgentHealth): Promise<DirectionalCall | null> {
  try {
    const raw = await callChatCompletion({
      baseUrl: cfg.AI_B_BASE_URL,
      apiKey: cfg.AI_B_API_KEY,
      fallbackApiKey: cfg.AI_B_API_KEY_2,
      model: cfg.AI_B_MODEL,
      systemPrompt: SYSTEM_PROMPT,
      userPrompt: buildUserPrompt(ctx),
      temperature: 0,
      maxTokens: cfg.AI_B_MAX_TOKENS,
    });
    const call = parseDirectionalCall(raw);
    if (call) health.markHealthy();
    else health.markFailure(new Error("no usable model response"));
    return call;
  } catch (e) {
    health.markFailure(e);
    console.error(`[signal-ai-b] model call failed, sitting this cycle out: ${(e as Error).message}`);
    return null;
  }
}
