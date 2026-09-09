/**
 * ConsensusVoting.sol ABI, copied verbatim from the compiled artifact at
 * `contracts/out/ConsensusVoting.sol/ConsensusVoting.json` (never hand-typed
 * — see architecture.md's rule against inventing contract surface).
 *
 * `packages/shared` is expected to eventually own and re-export this ABI
 * (see architecture.md §7). Until it exists, this is the single source of
 * truth inside apps/web; every on-chain read in this app imports from here,
 * so swapping to `packages/shared`'s export later is a one-line change in
 * this file, not a rewrite of call sites.
 *
 * Regenerate with:
 *   cd contracts && forge build && \
 *   node -e "console.log(JSON.stringify(require('./out/ConsensusVoting.sol/ConsensusVoting.json').abi))"
 */
export const CONSENSUS_VOTING_ABI = [
  {
    type: "constructor",
    inputs: [
      { name: "_signers", type: "address[3]", internalType: "address[3]" },
      { name: "_threshold", type: "uint8", internalType: "uint8" },
      { name: "_commitPeriod", type: "uint64", internalType: "uint64" },
      { name: "_revealPeriod", type: "uint64", internalType: "uint64" },
      { name: "_executor", type: "address", internalType: "address" },
      { name: "_owner", type: "address", internalType: "address" },
    ],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "commit",
    inputs: [
      { name: "windowId", type: "bytes32", internalType: "bytes32" },
      { name: "commitHash", type: "bytes32", internalType: "bytes32" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "commitPeriod",
    inputs: [],
    outputs: [{ name: "", type: "uint64", internalType: "uint64" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "commitments",
    inputs: [
      { name: "windowId", type: "bytes32", internalType: "bytes32" },
      { name: "signer", type: "address", internalType: "address" },
    ],
    outputs: [{ name: "", type: "bytes32", internalType: "bytes32" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "executor",
    inputs: [],
    outputs: [{ name: "", type: "address", internalType: "address" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "finalize",
    inputs: [{ name: "windowId", type: "bytes32", internalType: "bytes32" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "getWindow",
    inputs: [{ name: "windowId", type: "bytes32", internalType: "bytes32" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        internalType: "struct ConsensusVoting.Window",
        components: [
          { name: "firstCommitAt", type: "uint64", internalType: "uint64" },
          { name: "commitDeadline", type: "uint64", internalType: "uint64" },
          { name: "revealDeadline", type: "uint64", internalType: "uint64" },
          { name: "commitCount", type: "uint8", internalType: "uint8" },
          { name: "revealCount", type: "uint8", internalType: "uint8" },
          { name: "upVotes", type: "uint8", internalType: "uint8" },
          { name: "downVotes", type: "uint8", internalType: "uint8" },
          { name: "outcome", type: "uint8", internalType: "enum ConsensusVoting.Outcome" },
          { name: "executed", type: "bool", internalType: "bool" },
          { name: "dreamdexOrderId", type: "uint128", internalType: "uint128" },
          { name: "dreamdexTxHash", type: "bytes32", internalType: "bytes32" },
        ],
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "hasRevealed",
    inputs: [
      { name: "windowId", type: "bytes32", internalType: "bytes32" },
      { name: "signer", type: "address", internalType: "address" },
    ],
    outputs: [{ name: "", type: "bool", internalType: "bool" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "hashVote",
    inputs: [
      { name: "windowId", type: "bytes32", internalType: "bytes32" },
      { name: "signer", type: "address", internalType: "address" },
      { name: "vote", type: "uint8", internalType: "enum ConsensusVoting.Vote" },
      { name: "salt", type: "bytes32", internalType: "bytes32" },
    ],
    outputs: [{ name: "", type: "bytes32", internalType: "bytes32" }],
    stateMutability: "pure",
  },
  {
    type: "function",
    name: "isResolved",
    inputs: [{ name: "windowId", type: "bytes32", internalType: "bytes32" }],
    outputs: [{ name: "", type: "bool", internalType: "bool" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "isSigner",
    inputs: [{ name: "", type: "address", internalType: "address" }],
    outputs: [{ name: "", type: "bool", internalType: "bool" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "owner",
    inputs: [],
    outputs: [{ name: "", type: "address", internalType: "address" }],
    stateMutability: "view",
  },
  { type: "function", name: "pause", inputs: [], outputs: [], stateMutability: "nonpayable" },
  {
    type: "function",
    name: "paused",
    inputs: [],
    outputs: [{ name: "", type: "bool", internalType: "bool" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "recordExecution",
    inputs: [
      { name: "windowId", type: "bytes32", internalType: "bytes32" },
      { name: "dreamdexOrderId", type: "uint128", internalType: "uint128" },
      { name: "dreamdexTxHash", type: "bytes32", internalType: "bytes32" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  { type: "function", name: "renounceOwnership", inputs: [], outputs: [], stateMutability: "nonpayable" },
  {
    type: "function",
    name: "reveal",
    inputs: [
      { name: "windowId", type: "bytes32", internalType: "bytes32" },
      { name: "vote", type: "uint8", internalType: "enum ConsensusVoting.Vote" },
      { name: "salt", type: "bytes32", internalType: "bytes32" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "revealPeriod",
    inputs: [],
    outputs: [{ name: "", type: "uint64", internalType: "uint64" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "setExecutor",
    inputs: [{ name: "newExecutor", type: "address", internalType: "address" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "setSigner",
    inputs: [
      { name: "index", type: "uint8", internalType: "uint8" },
      { name: "newSigner", type: "address", internalType: "address" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "signers",
    inputs: [{ name: "", type: "uint256", internalType: "uint256" }],
    outputs: [{ name: "", type: "address", internalType: "address" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "threshold",
    inputs: [],
    outputs: [{ name: "", type: "uint8", internalType: "uint8" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "transferOwnership",
    inputs: [{ name: "newOwner", type: "address", internalType: "address" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  { type: "function", name: "unpause", inputs: [], outputs: [], stateMutability: "nonpayable" },
  {
    type: "function",
    name: "windows",
    inputs: [{ name: "windowId", type: "bytes32", internalType: "bytes32" }],
    outputs: [
      { name: "firstCommitAt", type: "uint64", internalType: "uint64" },
      { name: "commitDeadline", type: "uint64", internalType: "uint64" },
      { name: "revealDeadline", type: "uint64", internalType: "uint64" },
      { name: "commitCount", type: "uint8", internalType: "uint8" },
      { name: "revealCount", type: "uint8", internalType: "uint8" },
      { name: "upVotes", type: "uint8", internalType: "uint8" },
      { name: "downVotes", type: "uint8", internalType: "uint8" },
      { name: "outcome", type: "uint8", internalType: "enum ConsensusVoting.Outcome" },
      { name: "executed", type: "bool", internalType: "bool" },
      { name: "dreamdexOrderId", type: "uint128", internalType: "uint128" },
      { name: "dreamdexTxHash", type: "bytes32", internalType: "bytes32" },
    ],
    stateMutability: "view",
  },
  {
    type: "event",
    name: "Committed",
    inputs: [
      { name: "windowId", type: "bytes32", indexed: true, internalType: "bytes32" },
      { name: "signer", type: "address", indexed: true, internalType: "address" },
      { name: "commitDeadline", type: "uint64", indexed: false, internalType: "uint64" },
      { name: "revealDeadline", type: "uint64", indexed: false, internalType: "uint64" },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "ExecutionRecorded",
    inputs: [
      { name: "windowId", type: "bytes32", indexed: true, internalType: "bytes32" },
      { name: "dreamdexOrderId", type: "uint128", indexed: false, internalType: "uint128" },
      { name: "dreamdexTxHash", type: "bytes32", indexed: false, internalType: "bytes32" },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "ExecutorUpdated",
    inputs: [
      { name: "previousExecutor", type: "address", indexed: true, internalType: "address" },
      { name: "newExecutor", type: "address", indexed: true, internalType: "address" },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "OwnershipTransferred",
    inputs: [
      { name: "previousOwner", type: "address", indexed: true, internalType: "address" },
      { name: "newOwner", type: "address", indexed: true, internalType: "address" },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "Paused",
    inputs: [{ name: "account", type: "address", indexed: false, internalType: "address" }],
    anonymous: false,
  },
  {
    type: "event",
    name: "Resolved",
    inputs: [
      { name: "windowId", type: "bytes32", indexed: true, internalType: "bytes32" },
      { name: "outcome", type: "uint8", indexed: false, internalType: "enum ConsensusVoting.Outcome" },
      { name: "upVotes", type: "uint8", indexed: false, internalType: "uint8" },
      { name: "downVotes", type: "uint8", indexed: false, internalType: "uint8" },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "Revealed",
    inputs: [
      { name: "windowId", type: "bytes32", indexed: true, internalType: "bytes32" },
      { name: "signer", type: "address", indexed: true, internalType: "address" },
      { name: "vote", type: "uint8", indexed: false, internalType: "enum ConsensusVoting.Vote" },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "SignerUpdated",
    inputs: [
      { name: "index", type: "uint8", indexed: true, internalType: "uint8" },
      { name: "previousSigner", type: "address", indexed: true, internalType: "address" },
      { name: "newSigner", type: "address", indexed: true, internalType: "address" },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "Unpaused",
    inputs: [{ name: "account", type: "address", indexed: false, internalType: "address" }],
    anonymous: false,
  },
  {
    type: "error",
    name: "AlreadyCommitted",
    inputs: [
      { name: "windowId", type: "bytes32", internalType: "bytes32" },
      { name: "signer", type: "address", internalType: "address" },
    ],
  },
  { type: "error", name: "AlreadyExecuted", inputs: [{ name: "windowId", type: "bytes32", internalType: "bytes32" }] },
  { type: "error", name: "AlreadyResolved", inputs: [{ name: "windowId", type: "bytes32", internalType: "bytes32" }] },
  {
    type: "error",
    name: "AlreadyRevealed",
    inputs: [
      { name: "windowId", type: "bytes32", internalType: "bytes32" },
      { name: "signer", type: "address", internalType: "address" },
    ],
  },
  { type: "error", name: "CommitPhaseClosed", inputs: [{ name: "windowId", type: "bytes32", internalType: "bytes32" }] },
  {
    type: "error",
    name: "CommitmentMismatch",
    inputs: [
      { name: "windowId", type: "bytes32", internalType: "bytes32" },
      { name: "signer", type: "address", internalType: "address" },
    ],
  },
  { type: "error", name: "DuplicateSigner", inputs: [] },
  { type: "error", name: "EnforcedPause", inputs: [] },
  { type: "error", name: "ExpectedPause", inputs: [] },
  { type: "error", name: "InvalidThreshold", inputs: [] },
  {
    type: "error",
    name: "NoCommitment",
    inputs: [
      { name: "windowId", type: "bytes32", internalType: "bytes32" },
      { name: "signer", type: "address", internalType: "address" },
    ],
  },
  { type: "error", name: "NotASigner", inputs: [{ name: "caller", type: "address", internalType: "address" }] },
  { type: "error", name: "NotExecutor", inputs: [{ name: "caller", type: "address", internalType: "address" }] },
  { type: "error", name: "OwnableInvalidOwner", inputs: [{ name: "owner", type: "address", internalType: "address" }] },
  {
    type: "error",
    name: "OwnableUnauthorizedAccount",
    inputs: [{ name: "account", type: "address", internalType: "address" }],
  },
  { type: "error", name: "RevealPhaseClosed", inputs: [{ name: "windowId", type: "bytes32", internalType: "bytes32" }] },
  { type: "error", name: "RevealPhaseNotOpen", inputs: [{ name: "windowId", type: "bytes32", internalType: "bytes32" }] },
  { type: "error", name: "WindowNotResolved", inputs: [{ name: "windowId", type: "bytes32", internalType: "bytes32" }] },
  { type: "error", name: "WindowNotStarted", inputs: [{ name: "windowId", type: "bytes32", internalType: "bytes32" }] },
] as const;
