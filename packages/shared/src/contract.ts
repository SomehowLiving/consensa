// A thin, typed wrapper around ConsensusVoting's ABI (viem), shared by every
// signal service and the executor so nobody hand-rolls a contract call
// against a guessed interface (see phases.md Phase 2 acceptance criteria).
//
// Two clients:
//   - `ConsensusVotingReader` — read-only (getWindow/isResolved/hashVote),
//     needs only a public RPC client. Every service uses this.
//   - `ConsensusVotingSigner` — extends the reader with commit/reveal/
//     recordExecution, needs a wallet client backed by that service's own
//     private key. Signal services and the executor each build their own,
//     never sharing a key/client instance (see docs/contracts.md §2).

import {
  createPublicClient,
  createWalletClient,
  http,
  type Address,
  type Chain,
  type Hash,
  type Hex,
  type PublicClient,
  type WalletClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { consensusVotingAbi } from "./abi/ConsensusVoting.js";
import { Outcome, Vote, type Window, type WindowId } from "./types.js";

function toWindow(raw: {
  firstCommitAt: bigint;
  commitDeadline: bigint;
  revealDeadline: bigint;
  commitCount: number;
  revealCount: number;
  upVotes: number;
  downVotes: number;
  outcome: number;
  executed: boolean;
  dreamdexOrderId: bigint;
  dreamdexTxHash: Hex;
}): Window {
  return { ...raw, outcome: raw.outcome as Outcome };
}

export class ConsensusVotingReader {
  protected readonly publicClient: PublicClient;
  readonly address: Address;

  constructor(opts: { chain: Chain; rpcUrl: string; address: Address }) {
    this.publicClient = createPublicClient({ chain: opts.chain, transport: http(opts.rpcUrl) });
    this.address = opts.address;
  }

  async getWindow(windowId: WindowId): Promise<Window> {
    const raw = await this.publicClient.readContract({
      address: this.address,
      abi: consensusVotingAbi,
      functionName: "getWindow",
      args: [windowId],
    });
    return toWindow(raw as Parameters<typeof toWindow>[0]);
  }

  async isResolved(windowId: WindowId): Promise<boolean> {
    return this.publicClient.readContract({
      address: this.address,
      abi: consensusVotingAbi,
      functionName: "isResolved",
      args: [windowId],
    }) as Promise<boolean>;
  }

  async hashVoteOnChain(windowId: WindowId, signer: Address, vote: Vote, salt: Hex): Promise<Hex> {
    return this.publicClient.readContract({
      address: this.address,
      abi: consensusVotingAbi,
      functionName: "hashVote",
      args: [windowId, signer, vote, salt],
    }) as Promise<Hex>;
  }

  /// True once `w.commitCount === 3` or `now > commitDeadline` — the exact
  /// condition `reveal()` checks on-chain (see ConsensusVoting.sol). Signal
  /// services poll this before attempting a reveal, rather than guessing a
  /// fixed delay, so they reveal as soon as the contract will actually accept it.
  async revealPhaseOpen(windowId: WindowId): Promise<boolean> {
    const w = await this.getWindow(windowId);
    if (w.firstCommitAt === 0n) return false;
    const nowSec = BigInt(Math.floor(Date.now() / 1000));
    return w.commitCount === 3 || nowSec > w.commitDeadline;
  }

  async waitForBlock(): Promise<bigint> {
    return this.publicClient.getBlockNumber();
  }

  get client(): PublicClient {
    return this.publicClient;
  }
}

export class ConsensusVotingSigner extends ConsensusVotingReader {
  private readonly walletClient: WalletClient;
  readonly signerAddress: Address;

  constructor(opts: { chain: Chain; rpcUrl: string; address: Address; privateKey: Hex }) {
    super(opts);
    const account = privateKeyToAccount(opts.privateKey);
    this.signerAddress = account.address;
    this.walletClient = createWalletClient({ account, chain: opts.chain, transport: http(opts.rpcUrl) });
  }

  async commit(windowId: WindowId, commitHash: Hex): Promise<Hash> {
    const { request } = await this.publicClient.simulateContract({
      address: this.address,
      abi: consensusVotingAbi,
      functionName: "commit",
      args: [windowId, commitHash],
      account: this.walletClient.account!,
    });
    return this.walletClient.writeContract(request);
  }

  async reveal(windowId: WindowId, vote: Vote, salt: Hex): Promise<Hash> {
    const { request } = await this.publicClient.simulateContract({
      address: this.address,
      abi: consensusVotingAbi,
      functionName: "reveal",
      args: [windowId, vote, salt],
      account: this.walletClient.account!,
    });
    return this.walletClient.writeContract(request);
  }

  async finalize(windowId: WindowId): Promise<Hash> {
    const { request } = await this.publicClient.simulateContract({
      address: this.address,
      abi: consensusVotingAbi,
      functionName: "finalize",
      args: [windowId],
      account: this.walletClient.account!,
    });
    return this.walletClient.writeContract(request);
  }

  /// `executor`-only on-chain (reverts `NotExecutor` from any other caller).
  async recordExecution(windowId: WindowId, dreamdexOrderId: bigint, dreamdexTxHash: Hex): Promise<Hash> {
    const { request } = await this.publicClient.simulateContract({
      address: this.address,
      abi: consensusVotingAbi,
      functionName: "recordExecution",
      args: [windowId, dreamdexOrderId, dreamdexTxHash],
      account: this.walletClient.account!,
    });
    return this.walletClient.writeContract(request);
  }

  async waitForReceipt(hash: Hash) {
    return this.publicClient.waitForTransactionReceipt({ hash });
  }
}
