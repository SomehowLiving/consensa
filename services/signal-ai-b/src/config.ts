// Env schema for signal-ai-b. See signal-ai-a/src/config.ts for the pattern
// this mirrors. Default provider/model deliberately differs from
// signal-ai-a's (Groq's Llama endpoint vs. OpenAI) so the two services are
// methodologically independent by default, not just by prompt — see
// docs/ai-agents.md.

import { z } from "zod";
import { addressSchema, hex32Schema, loadEnv, numWithDefault, privateKeySchema, somniaNetworkSchema } from "@consensa/shared";

const schema = z.object({
  NETWORK: somniaNetworkSchema.default("testnet"),
  RPC_URL: z.string().url().optional(),
  CONSENSUS_VOTING_ADDRESS: addressSchema,
  SIGNER_AI_B_KEY: privateKeySchema,
  VENUE_ID: hex32Schema,
  PRICE_FEED_URL: z.string().url().optional(),
  POLL_INTERVAL_MS: numWithDefault(10_000),

  /// Groq's OpenAI-compatible endpoint by default — a different vendor from
  /// signal-ai-a's OpenAI/OpenRouter default, deliberately. Override freely;
  /// what matters is that AI_A_* and AI_B_* end up pointed at different
  /// providers/models in deployment, not which specific ones.
  ///
  /// Model default verified live against Shannon testnet, 2026-09-09:
  /// `llama-3.3-70b-versatile` (the original default here) no longer exists
  /// on Groq's API (404 model_not_found) — Groq's lineup has moved on since.
  /// `openai/gpt-oss-120b` and `groq/compound-mini` were also tried and both
  /// refused the prediction task outright ("I can't help with that"),
  /// correctly parsed as a null vote by `parseDirectionalCall` rather than
  /// crashing — a real, working example of the fail-closed path in
  /// docs/security.md §3. `openai/gpt-oss-20b` is the one that actually
  /// engages with the task; confirmed with a real call. Re-verify this
  /// against Groq's `/models` endpoint before trusting it further into the
  /// future — provider lineups drift.
  AI_B_BASE_URL: z.string().url().default("https://api.groq.com/openai/v1"),
  AI_B_API_KEY: z.string().min(1, "AI_B_API_KEY is required"),
  AI_B_MODEL: z.string().default("openai/gpt-oss-20b"),

  AI_B_MOMENTUM_WINDOW_MS: numWithDefault(60_000),
  AI_B_VOL_WINDOW_MS: numWithDefault(600_000),
  AI_B_MAX_SPOT_AGE_MS: numWithDefault(15_000),

  STATE_FILE: z.string().default(".consensa/signal-ai-b-pending.json"),
});

export type SignalAiBConfig = z.infer<typeof schema>;

export function loadSignalAiBConfig(): SignalAiBConfig {
  return loadEnv(schema, process.env);
}
