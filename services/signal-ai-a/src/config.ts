// Env schema for signal-ai-a. Same fail-fast pattern as signal-quant's
// config.ts — see that file's header for why PRIVATE_KEY/DRY_RUN/etc. are
// deliberately NOT read here (this service also never trades DreamDEX
// directly, only reads market state read-only via ec-core).

import { z } from "zod";
import { addressSchema, hex32Schema, loadEnv, numWithDefault, privateKeySchema, somniaNetworkSchema } from "@consensa/shared";

const schema = z.object({
  NETWORK: somniaNetworkSchema.default("testnet"),
  RPC_URL: z.string().url().optional(),
  CONSENSUS_VOTING_ADDRESS: addressSchema,
  /// This service's OWN signer key — never shared with signal-quant,
  /// signal-ai-b, or the executor. See docs/contracts.md §2.
  SIGNER_AI_A_KEY: privateKeySchema,
  VENUE_ID: hex32Schema,
  PRICE_FEED_URL: z.string().url().optional(),
  POLL_INTERVAL_MS: numWithDefault(10_000),

  /// OpenAI-compatible chat-completions endpoint. Default is OpenAI itself;
  /// override to point this service at a different vendor entirely (Groq,
  /// Together, Fireworks, etc. all support the same request shape).
  AI_A_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  AI_A_API_KEY: z.string().min(1, "AI_A_API_KEY is required"),
  /// A second key for the same provider, tried once if the primary key
  /// fails with an auth/quota/rate-limit status. Optional — omit to keep
  /// single-key behavior. See packages/shared/src/llm.ts.
  AI_A_API_KEY_2: z.string().optional(),
  AI_A_MODEL: z.string().default("gpt-4o-mini"),
  AI_A_MAX_TOKENS: numWithDefault(128),
  AI_A_RETRY_BACKOFF_MS: numWithDefault(30_000),
  AI_A_MAX_ATTEMPTS_PER_WINDOW: numWithDefault(2),
  STATUS_PORT: numWithDefault(4301),

  /// Momentum window this service reads spot history over — intentionally
  /// the same shape as signal-quant's QUANT_* knobs, renamed AI_A_* since
  /// this is a separate process with its own tuning.
  AI_A_MOMENTUM_WINDOW_MS: numWithDefault(60_000),
  AI_A_VOL_WINDOW_MS: numWithDefault(600_000),
  AI_A_MAX_SPOT_AGE_MS: numWithDefault(15_000),

  STATE_FILE: z.string().default(".consensa/signal-ai-a-pending.json"),
  ATTEMPT_STATE_FILE: z.string().default(".consensa/signal-ai-a-attempts.json"),
});

export type SignalAiAConfig = z.infer<typeof schema>;

export function loadSignalAiAConfig(): SignalAiAConfig {
  return loadEnv(schema, process.env);
}
