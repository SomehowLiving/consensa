// Types mirroring contracts/src/ConsensusVoting.sol exactly. Keep these in sync
// by hand when the contract changes — there is no codegen step for this file,
// only for the ABI (see scripts/sync-abi.mjs).

import type { Hex, Address } from "viem";

/// Mirrors `ConsensusVoting.Vote`. Numeric values matter: they're encoded into
/// the commit hash and sent as calldata, so they must match the enum's on-chain
/// ordering exactly (Down = 0, Up = 1).
export enum Vote {
  Down = 0,
  Up = 1,
}

/// Mirrors `ConsensusVoting.Outcome`.
export enum Outcome {
  Pending = 0,
  Up = 1,
  Down = 2,
  NoConsensus = 3,
}

/// Mirrors the `ConsensusVoting.Window` struct returned by `getWindow`.
export interface Window {
  firstCommitAt: bigint;
  commitDeadline: bigint;
  revealDeadline: bigint;
  commitCount: number;
  revealCount: number;
  upVotes: number;
  downVotes: number;
  outcome: Outcome;
  executed: boolean;
  dreamdexOrderId: bigint;
  dreamdexTxHash: Hex;
}

/// A windowId in this system is always the DreamDEX binary market's own
/// `marketId` (already a bytes32, minted at `MarketCreated`). See
/// `docs/contracts.md` in this repo for why: it's public, deterministic, and
/// every signal service can derive the SAME windowId independently from chain
/// state alone, with no coordination needed between the three signer
/// processes. Do not invent a different windowId convention without updating
/// that doc.
export type WindowId = Hex;

/// What a signal service commits to disk (NOT on-chain) so a process restart
/// between commit and reveal doesn't lose the vote it already promised. This
/// is local, per-process state — never shared between the three signal
/// services, and never a substitute for the on-chain commitment.
export interface PendingReveal {
  windowId: WindowId;
  vote: Vote;
  /// 32 random bytes, hex-encoded (0x-prefixed, 66 chars).
  salt: Hex;
  committedAtBlock?: bigint;
}

export interface SignerRole {
  name: "quant" | "ai-a" | "ai-b";
  address: Address;
}
