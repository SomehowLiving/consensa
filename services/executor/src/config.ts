// Env schema for executor. Unlike the three signal services, this process
// DOES need @dreamdex-bot-kit/ec-core in write mode — so, per the convention
// established in services/signal-quant/src/config.ts, this is the ONE
// service whose process environment sets the bare `PRIVATE_KEY` var (which
// `createExchange({ withSigner: true })` reads automatically). Docs refer to
// this value conceptually as "the executor's key" — see docs/dreamdex.md §4
// and docs/security.md §1 for why there is no separate owner/operator key
// here (corrected: DreamDEX's split-key model doesn't cover Event
// Contracts), and why this single key directly holding trading funds is the
// system's largest concentration of financial risk.

import { z } from "zod";
import { addressSchema, loadEnv, numWithDefault, somniaNetworkSchema } from "@consensa/shared";

const schema = z.object({
  NETWORK: somniaNetworkSchema.default("testnet"),
  RPC_URL: z.string().url().optional(),
  CONSENSUS_VOTING_ADDRESS: addressSchema,
  /// This is the address @dreamdex-bot-kit/ec-core derives from PRIVATE_KEY
  /// (read directly by ec-core itself, NOT re-validated by this schema — see
  /// this file's header). Required here only so the executor can assert at
  /// startup that it matches the address the contract expects to see calling
  /// `recordExecution` (the contract's own `onlyExecutor` check would revert
  /// on a mismatch anyway, but failing fast at startup with a clear message
  /// beats discovering it mid-window on the first execution attempt).
  EXECUTOR_ADDRESS: addressSchema,
  POLL_INTERVAL_MS: numWithDefault(10_000),
  /// How much of a DreamDEX window's remaining time must be left before
  /// attempting to place an order — mirrors ec-core's own `minLeftSec`
  /// concept (see services/signal-quant/src/window.ts). If a resolved
  /// consensus arrives with less headroom than this, the executor logs it as
  /// a known, honestly-reported timing failure (docs/backend.md) rather than
  /// attempting a trade that DreamDEX would likely reject as too close to
  /// expiry, and rather than fabricating an execution record.
  MIN_HEADROOM_SEC: numWithDefault(20),
  /// How much collateral (in the market's own units) to risk per resolved
  /// window. Deliberately a single flat size for the hackathon — no dynamic
  /// position sizing. Kept small on purpose; see docs/security.md §7 on why
  /// this key's held balance should stay small by policy.
  TRADE_SIZE: numWithDefault(1),
  /// Local, per-process only — tracks which windowIds this process has
  /// already attempted, so a restart doesn't double-execute (the contract's
  /// own AlreadyExecuted guard is the real backstop; this is a fast local
  /// check to avoid a redundant on-chain call that would just revert).
  STATE_FILE: z.string().default(".consensa/executor-processed.json"),
});

export type ExecutorConfig = z.infer<typeof schema>;

export function loadExecutorConfig(): ExecutorConfig {
  return loadEnv(schema, process.env);
}
