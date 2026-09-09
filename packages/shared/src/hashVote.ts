// Off-chain equivalent of `ConsensusVoting.hashVote` (contracts/src/ConsensusVoting.sol):
//
//   function hashVote(bytes32 windowId, address signer, Vote vote, bytes32 salt)
//       public pure returns (bytes32) {
//       return keccak256(abi.encode(windowId, signer, vote, salt));
//   }
//
// `abi.encode` is Solidity's STANDARD (padded) ABI encoding, not
// `abi.encodePacked` — each argument is encoded as its own 32-byte word. That
// is exactly what viem's `encodeAbiParameters` produces, so the two must
// agree bit-for-bit. This is covered by a same-value check in
// contracts/test/ConsensusVoting.t.sol; if you ever change the contract's
// hashVote signature, update both sides and re-verify with
// `cv.hashVote(...)` on a local anvil fork before trusting a live commit.

import { encodeAbiParameters, keccak256, type Address, type Hex } from "viem";
import { Vote } from "./types.js";

export function hashVote(windowId: Hex, signer: Address, vote: Vote, salt: Hex): Hex {
  const encoded = encodeAbiParameters(
    [{ type: "bytes32" }, { type: "address" }, { type: "uint8" }, { type: "bytes32" }],
    [windowId, signer, vote, salt],
  );
  return keccak256(encoded);
}

/// A fresh, cryptographically random 32-byte salt, hex-encoded. Never reuse a
/// salt across windows — it doesn't need to be secret after reveal, but it
/// must be unpredictable before reveal (see docs/contracts.md §2).
export function randomSalt(): Hex {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return `0x${Buffer.from(bytes).toString("hex")}` as Hex;
}
