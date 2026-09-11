import type { AssetSymbol } from "./config";

/** Mirrors `ConsensusVoting.Outcome` exactly (contracts/src/ConsensusVoting.sol).
 * Do not add values here that aren't in the enum. */
export const OUTCOME = ["Pending", "Up", "Down", "NoConsensus"] as const;
export type OutcomeName = (typeof OUTCOME)[number];
export type NoConsensusReason = "insufficient-votes" | "split-votes";

/** Mirrors `ConsensusVoting.Vote` exactly. */
export const VOTE = ["Down", "Up"] as const;
export type VoteName = (typeof VOTE)[number];

export function outcomeFromChain(value: number): OutcomeName {
  return OUTCOME[value] ?? "Pending";
}

export function voteFromChain(value: number): VoteName {
  return VOTE[value] ?? "Down";
}

/**
 * The on-chain `Window` struct, field-for-field (contracts/src/ConsensusVoting.sol).
 * Nothing here is invented — every field is read directly off `getWindow`.
 */
export interface ChainWindow {
  firstCommitAt: bigint;
  commitDeadline: bigint;
  revealDeadline: bigint;
  commitCount: number;
  revealCount: number;
  upVotes: number;
  downVotes: number;
  outcome: OutcomeName;
  executed: boolean;
  dreamdexOrderId: bigint;
  dreamdexTxHash: `0x${string}`;
}

/** The three fixed signer roles, purely a frontend labeling convention —
 * the contract itself only knows `signers[0..2]` as addresses with no
 * attached methodology label. This mapping is asserted by this app for
 * display purposes only; see docs/frontend.md "Data models". */
export type SignalMethodology = "quant" | "ai-a" | "ai-b";

export interface SignalMeta {
  methodology: SignalMethodology;
  label: string;
  description: string;
}

export const SIGNAL_META: Record<SignalMethodology, SignalMeta> = {
  quant: {
    methodology: "quant",
    label: "Quant",
    description: "Deterministic strike/momentum formula (ec-oracle-follow)",
  },
  "ai-a": {
    methodology: "ai-a",
    label: "AI Read — A",
    description: "Independent LLM read, provider A",
  },
  "ai-b": {
    methodology: "ai-b",
    label: "AI Read — B",
    description: "Independent LLM read, provider B",
  },
};

export const SIGNAL_ORDER: SignalMethodology[] = ["quant", "ai-a", "ai-b"];

/** Per-signer state as far as the dashboard can honestly know it. Before
 * reveal, `vote` must stay undefined — a commit hash is not decodable and
 * the UI must never pretend otherwise (see docs/frontend.md "Security
 * model" / the trust property this preserves). */
export interface SignalCardState {
  methodology: SignalMethodology;
  signerAddress: `0x${string}` | null;
  committed: boolean;
  commitTxHash?: `0x${string}`;
  revealed: boolean;
  vote?: VoteName;
  revealTxHash?: `0x${string}`;
  /** Demo-fixture-only enrichment — never available from live chain reads,
   * because the contract does not store it (only the append-only local log
   * each signal service keeps for itself does, per architecture.md §5).
   * Always undefined in live mode. */
  confidence?: number;
  /** Demo-fixture-only enrichment, same caveat as `confidence`. */
  rationale?: string;
}

export interface ExecutionInfo {
  dreamdexOrderId: bigint;
  dreamdexTxHash: `0x${string}`;
}

/** Settlement is a DreamDEX market-lifecycle fact, distinct from the
 * ConsensusVoting `Outcome` — see docs/dreamdex.md §1. ConsensusVoting has
 * no field for this; it is only ever known in demo fixtures (as
 * illustrative, clearly-labeled data) or in a future integration that reads
 * DreamDEX's own `IBinaryMarket` state directly. */
export type SettlementStatus = "pending" | "resolved-won" | "resolved-lost" | "voided" | "not-applicable";

export interface SettlementInfo {
  status: SettlementStatus;
  payoutNote?: string;
}

export interface WindowView {
  windowId: `0x${string}`;
  asset: AssetSymbol;
  threshold: number;
  firstCommitAt: number; // unix seconds
  commitDeadline: number;
  revealDeadline: number;
  outcome: OutcomeName;
  upVotes: number;
  downVotes: number;
  signals: SignalCardState[];
  execution: ExecutionInfo | null;
  settlement: SettlementInfo | null;
  /** true only for demo-mode fixtures; the UI must render a visible
   * "DEMO DATA" marker whenever this is true, per the task's requirement
   * that fixture data is never presented as if it were real. */
  isDemo: boolean;
  demoLabel?: string;
}

export interface AuditLogEntry {
  windowId: `0x${string}`;
  asset: AssetSymbol;
  closedAt: number; // unix seconds, commitDeadline/revealDeadline-derived
  outcome: OutcomeName;
  /** Derived from the resolved tally. The contract records the outcome, while
   * this explains whether NoConsensus came from abstention or disagreement. */
  noConsensusReason?: NoConsensusReason;
  upVotes: number;
  downVotes: number;
  executed: boolean;
  dreamdexTxHash?: `0x${string}`;
  isDemo: boolean;
}
