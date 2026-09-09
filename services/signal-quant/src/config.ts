// Env schema for signal-quant. Fail-fast: a missing/malformed required var
// throws at startup, never mid-window.
//
// Deliberately NOT read here: PRIVATE_KEY / DRY_RUN / OWNER_ADDRESS /
// OPERATOR_ID — those are @dreamdex-bot-kit/ec-core's own env vars for
// TRADING on DreamDEX, and this service never trades DreamDEX. It only reads
// DreamDEX market state (via ec-core in read-only mode: no PRIVATE_KEY is
// ever passed to createExchange here) and writes to ConsensusVoting with its
// own, unrelated key (SIGNER_QUANT_KEY). Do not add PRIVATE_KEY to this
// service's .env — if it's set, ec-core's own loadConfig() will pick it up
// implicitly since it reads process.env directly, so keep this service's
// process environment free of it in deployment.

import { z } from "zod";
import { addressSchema, hex32Schema, loadEnv, numWithDefault, privateKeySchema, somniaNetworkSchema } from "@consensa/shared";

const schema = z.object({
  NETWORK: somniaNetworkSchema.default("testnet"),
  RPC_URL: z.string().url().optional(),
  CONSENSUS_VOTING_ADDRESS: addressSchema,
  /// This service's OWN signer key for ConsensusVoting.commit/reveal — never
  /// the DreamDEX operator/fund key, never shared with signal-ai-a/b or the
  /// executor. See docs/ai-agents.md and docs/contracts.md for why this must
  /// be a genuinely distinct key/process.
  SIGNER_QUANT_KEY: privateKeySchema,
  /// DreamDEX venue id (bytes32) — required by ec-core to scope market reads
  /// to the DreamDEX venue rather than guessing. Moves periodically; read the
  /// current value off a live market row if this stops finding markets (see
  /// docs/dreamdex.md and dreamdex-bot-kit/docs/event-contracts.md).
  VENUE_ID: hex32Schema,
  /// ec-core's underlying BTC/ETH price-feed endpoint. Bundled by default on
  /// testnet (see dreamdex-bot-kit/packages/ec-core/src/config.ts); required
  /// override on mainnet (no bundled feed there as of this writing).
  PRICE_FEED_URL: z.string().url().optional(),
  POLL_INTERVAL_MS: numWithDefault(10_000),
  /// How much realized-volatility/momentum history to keep — same knobs
  /// ec-oracle-follow exposes (OF_*), renamed QUANT_* here since this is a
  /// port, not the same running process.
  QUANT_MOMENTUM_WINDOW_MS: numWithDefault(60_000),
  QUANT_VOL_WINDOW_MS: numWithDefault(600_000),
  QUANT_MAX_SPOT_AGE_MS: numWithDefault(15_000),
  QUANT_SENSITIVITY: numWithDefault(20),
  QUANT_EXPECTED_MOVE: numWithDefault(0.0015),
  QUANT_MIN_VOL: numWithDefault(0.0002),
  /// Local, per-process only (see PendingRevealStore) — never shared state.
  STATE_FILE: z.string().default(".consensa/signal-quant-pending.json"),
});

export type SignalQuantConfig = z.infer<typeof schema>;

export function loadSignalQuantConfig(): SignalQuantConfig {
  return loadEnv(schema, process.env);
}
