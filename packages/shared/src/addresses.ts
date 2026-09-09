// `ConsensusVoting` deployment addresses. Deliberately NOT hardcoded here:
// no testnet or mainnet deployment exists yet as of this writing (see
// phases.md — Phase 1 deploys it). Every service reads its address from
// `CONSENSUS_VOTING_ADDRESS` in its own .env once a deployment exists; this
// module only validates the shape and exposes the lookup so every service
// agrees on the env var's name.

import type { Address } from "viem";
import { addressSchema } from "./env.js";

export function consensusVotingAddress(raw: string | undefined): Address {
  if (!raw) {
    throw new Error(
      "CONSENSUS_VOTING_ADDRESS is not set. Deploy contracts/script/Deploy.s.sol first " +
        "(see contracts/README or docs/contracts.md), then set this in .env.",
    );
  }
  const parsed = addressSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`CONSENSUS_VOTING_ADDRESS="${raw}" is not a valid address.`);
  }
  return parsed.data as Address;
}
