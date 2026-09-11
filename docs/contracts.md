# Contracts Layer

`contracts/` is a Foundry project (`forge build` / `forge test` from that directory): 14/14 tests passing, clean build with no warnings. `ConsensusVoting` is deployed live on Somnia Shannon testnet at [`0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969`](https://shannon-explorer.somnia.network/address/0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969).

## Purpose

Two contracts, cleanly separated by responsibility:

- **`ConsensusVoting.sol`** (ours) is the trust boundary. It decides, from on-chain commit-reveal state alone, whether 3 independent signers agreed on a direction for a given trading window. It holds no funds, calls no other contract, and knows nothing about DreamDEX.
- **`IEventContracts.sol`** (DreamDEX's, copied verbatim from `ec-dreamdex-hackathon-template/solidity/src/IEventContracts.sol` and re-verified — never hand-retyped from memory) is the interface Consensa's `executor` service calls against, off-chain, to place and redeem Event Contract orders. `ConsensusVoting.sol` does not import or call into this interface; the separation is deliberate (see [Security boundaries](#security-boundaries) below).

**What `ConsensusVoting.sol` explicitly does not own:** it does not call DreamDEX. Two contracts calling each other on-chain would need `ConsensusVoting` to hold or approve funds, expanding its attack surface for no real benefit — the actual DreamDEX call (`placeBinaryOrder`, via `ec-core`'s `placeLimit`) has to happen from `executor`'s own hot key regardless (see `docs/dreamdex.md#interfaces` for that key model). So the flow is off-chain-mediated: `ConsensusVoting` emits `Resolved`; `executor`, watching the event or polling, reacts by calling DreamDEX directly via `@dreamdex-bot-kit/ec-core`; `executor` then calls back into `ConsensusVoting.recordExecution` purely to log what happened for the audit trail. `ConsensusVoting` never touches DreamDEX contracts, collateral, or `executor`'s key.

**Why commit-reveal and 3 fixed signers.** See `../architecture.md` §1 for the system-level version of this reasoning; summary here for this layer specifically. The alternative design would be a single backend running one model multiple times and posting all outputs on-chain as if independent. That gives an on-chain *record* but no on-chain *guarantee* — nothing stops the one party controlling all the "votes" from fabricating agreement or disagreement, and an identical model/seed/input produces identical output by construction, so "disagreement" in that design could only be a bug, never a real signal. `ConsensusVoting.sol` fixes this by making the guarantee structural, and by requiring the three votes to come from methodologically distinct signal sources (`docs/ai-agents.md`, `services/signal-quant`) that can genuinely diverge.

## Runtime behavior

**At deployment:** the constructor fixes 3 signer addresses, the reveal threshold, commit/reveal window lengths, the executor address, and the owner. Signers are rotatable one at a time by the owner afterward (an explicit, documented centralization point — see [Security boundaries](#security-boundaries) — not a silent one).

**One normal window cycle:**

1. A window opens the first time any of the 3 signers calls `commit(windowId, commitHash)` for a new `windowId`. A signer's vote is invisible on-chain (only its hash) until every signer has committed or the commit deadline passes — this is what makes "3 independent signers" a real property: nobody can wait to see another signer's vote before submitting their own.
2. Once the commit phase ends, signers call `reveal(windowId, vote, salt)`. Reveal validates the pair against the stored hash, binding `(windowId, signer, vote, salt)` together — a commitment cannot be replayed against a different window or claimed by a different address.
3. The window auto-resolves as soon as every committed signer has revealed. Otherwise, anyone can call `finalize(windowId)` once the reveal deadline has passed, regardless of who did or didn't reveal — the fail-closed path for a dead or non-responding signer.
4. The tally (default 2-of-3 threshold) is computed entirely from revealed votes. A signer who never reveals counts as an abstention, not as an implicit vote.
5. On resolution, `ConsensusVoting` emits `Resolved`. `executor` reacts off-chain and, once it has acted, calls `recordExecution` exactly once for that window.

## Interfaces

### `ConsensusVoting.sol` — external surface

| Function | Caller | Effect |
|---|---|---|
| `commit(bytes32 windowId, bytes32 commitHash)` | one of 3 signers | Opens the window if new; records a commitment. Reverts if the commit phase is closed, already committed, or (for a *new* window only) the contract is paused. |
| `reveal(bytes32 windowId, Vote vote, bytes32 salt)` | one of 3 signers | Validates and records a vote; auto-resolves the window if every committed signer has now revealed. |
| `finalize(bytes32 windowId)` | anyone | Resolves a window whose reveal deadline has passed, regardless of who did or didn't reveal. |
| `recordExecution(bytes32 windowId, uint128 dreamdexOrderId, bytes32 dreamdexTxHash)` | `executor` only | One-time audit-trail write, only after resolution. |
| `pause()` / `unpause()` | `owner` only | Blocks new windows from opening; never blocks an in-progress window's reveal/finalize/recordExecution. |
| `setExecutor(address)` / `setSigner(uint8, address)` | `owner` only | Key-rotation paths. |
| `hashVote(...)` | anyone (pure) | The exact hash a signer must commit; also useful off-chain for constructing a commitment. |
| `getWindow(bytes32) / isResolved(bytes32)` | anyone (view) | Full window state / resolution status — what the frontend and `executor` poll. |

### `IEventContracts.sol` — consumed, not implemented, by `executor`

See `docs/dreamdex.md#interfaces` for the full listing and field semantics (`placeBinaryOrder`, `redeem`, `getBinaryPoolParams`, etc.) and for the SDK gotchas that `@dreamdex-bot-kit/ec-core`'s wrappers avoid. `executor` calls these through that wrapper, not directly against the raw ABI.

### Data model

On-chain state per window (`ConsensusVoting.Window` struct): commit/reveal deadlines, per-outcome vote counts, resolution outcome, and (once recorded) the DreamDEX order id and tx hash. Per-signer state: `commitments[windowId][signer]` (the stored hash) and `hasRevealed[windowId][signer]`. See `../architecture.md` §5 for the ER diagram.

### Events

Every state transition emits an event: `Committed`, `Revealed`, `Resolved`, `ExecutionRecorded`, plus admin events (`setSigner`, `setExecutor`, `pause`/`unpause`). No separate logging system exists for this contract — `docs/backend.md` covers how `executor` and the frontend consume these events and poll this state.

### Consumers

- `executor` (off-chain) is the only consumer of `Resolved`/`recordExecution`. See `docs/backend.md`.
- The frontend reads `getWindow`/`isResolved` directly — no indexer needed at this scale (`docs/frontend.md`, `docs/database.md`).

## Configuration

`ConsensusVoting.sol` itself has no runtime environment variables — it's a deployed contract, not a service. Deployment-time parameters are read from the environment by `contracts/script/Deploy.s.sol`:

| Variable | Required | Default | Meaning |
|---|---|---|---|
| `SIGNER_QUANT_ADDRESS`, `SIGNER_AI_A_ADDRESS`, `SIGNER_AI_B_ADDRESS` | Yes | — | The 3 fixed signer addresses. |
| `EXECUTOR_ADDRESS` | Yes | — | The address allowed to call `recordExecution`. |
| `OWNER_ADDRESS` | No | `msg.sender` (the deployer) | Contract admin. |
| `CONSENSUS_THRESHOLD` | No | `2` | Reveals required to resolve `Up`/`Down`. |
| `COMMIT_PERIOD_SECONDS` | No | `120` | Commit phase length. |
| `REVEAL_PERIOD_SECONDS` | No | `120` | Reveal phase length. |
| `DEPLOYER_KEY` | Yes (as a `forge script` flag, not read via `vm.envAddress`) | — | Signs the deployment transaction; never stored on-chain. |

Build config (`contracts/foundry.toml`): `solc = 0.8.24`, `evm_version = cancun` (Somnia's EVM baseline — see `docs/somnia.md#configuration`), optimizer on at 200 runs.

Somnia's real deployment gas cost for this contract measured roughly 7-20x Foundry's local estimate — deploying required `--gas-limit 45000000` against the actual network. Check any future gas-sensitive change against a live or forked Shannon node, not local estimation alone.

## Failure behavior

| Scenario | Behavior |
|---|---|
| A signer never commits | Window resolves on the other 2 (if they agree) or `NoConsensus` — never blocks. |
| A signer commits but never reveals | Counted as abstention at `finalize()` after the reveal deadline; never counted as an implicit vote. |
| 1-1 split among 2 revealers, third absent | `NoConsensus` — the system does not guess. |
| Owner pauses mid-window | The in-progress window still resolves normally; only new windows are blocked. |
| Executor tries to record twice | Reverts `AlreadyExecuted`. |
| Attempted double-commit | Reverts `AlreadyCommitted`. |
| Reveal doesn't match commitment | Reverts `CommitmentMismatch`. |

`NoConsensus` is a fail-closed outcome, not an error state: fewer than the threshold agreeing on the same vote means no trade fires. No off-chain service needs to remember to check this — `executor` simply never receives a signal to act.

## Security boundaries

- **Signer compromise:** the owner can rotate a single compromised signer (`setSigner`) without affecting the other two's history. A compromised signer alone cannot force an outcome — it's 1 of 3 against a 2-of-3 threshold.
- **Executor key compromise:** the hot key `executor` signs Event Contract orders directly, with no DreamDEX-enforced custody separation (`docs/dreamdex.md#interfaces` — the fund/operator split-key model doesn't cover Event Contracts). A compromised executor key has real, uncapped-by-the-protocol financial exposure up to whatever balance it holds; the only mitigation is keeping that balance small by policy (`docs/security.md`). Within *this* contract specifically, a compromised executor can additionally call `recordExecution` with false data, corrupting the audit trail for that window — but it cannot alter the vote outcome itself (already immutably resolved) or execute a second time (`AlreadyExecuted` guard).
- **Owner compromise:** can rotate signers/executor and pause new windows. Cannot alter a window already resolved, cannot touch DreamDEX funds directly, cannot un-pause reveal on an in-progress window (reveal/finalize are never gated by `paused()`). Documented as a real centralization point in `docs/security.md`. **Known limitation:** the owner key is a single EOA, not a multisig or timelock; that's the natural hardening step if this moves beyond a reference deployment, and it is not yet built (see `docs/roadmap.md`).
- **Replay:** the hash binds `windowId` and `signer`, so a commitment/reveal pair from one window or signer cannot be reused for another.
- **Front-running the reveal:** not a real concern here — reveal correctness depends on matching a previously-committed hash, not on transaction ordering. Seeing someone else's reveal transaction in the mempool grants no useful information you couldn't already act on after it's mined; the vote is already committed and unchangeable by then.

## Operations

- **Build/test:** `cd contracts && forge test` (add `-vvvv` for full call traces on a failure).
- **Deploy:** `forge script script/Deploy.s.sol:Deploy --rpc-url somnia_testnet --broadcast --private-key $DEPLOYER_KEY` (same script runs unmodified against mainnet by pointing `--rpc-url` at `somnia_mainnet`).
- **Monitor:** watch emitted events (`Committed`, `Revealed`, `Resolved`, `ExecutionRecorded`) or poll `getWindow`/`isResolved`. No separate logging system is needed — see `docs/backend.md` for how `executor` and the frontend do this.
- **Restart/recover:** there is no "restart" for a deployed contract. The owner's recovery levers are `pause()` (blocks new windows only), `setSigner()`, and `setExecutor()`. A structural change (e.g. more than 3 signers) requires a new deployment, not a restart.
- **Diagnose a stuck window:** anyone can call `finalize(windowId)` once its reveal deadline has passed — no dependency on the executor or a specific signer being alive.

## Verification

`contracts/test/ConsensusVoting.t.sol` — 14 tests, all passing, covering: the happy 2-of-3 path, genuine no-consensus (1-1 split with an absent third signer), non-responding-signer-as-abstention, `finalize()` after the reveal deadline, every access-control boundary (non-signer commit, non-executor record, non-owner admin calls), commitment-mismatch rejection, double-commit rejection, post-deadline commit rejection, and the pause/in-flight-window interaction.

That pause/in-flight-window test caught a real bug during development: `commit()` was originally gated with `whenNotPaused` unconditionally. `test_PauseBlocksNewCommitsButNotInFlightWindow` — written specifically to check the documented behavior ("pausing must never strand a signer who already committed") — failed with `EnforcedPause()` on a second signer trying to join an already-open window while paused. The fix scoped the pause check to only the new-window branch. Lesson for anyone extending this contract: write the test for the behavior you documented, not just the behavior you implemented — the two had quietly diverged here, and only the test caught it.

Separately, three early test failures in this same file turned out to be test-authoring bugs, not contract bugs: `vm.expectRevert()` and `vm.prank()` are both single-shot cheatcodes that apply to the *next call frame* — writing `cv.commit(id, cv.hashVote(...))` inline makes the `hashVote()` view call that next frame, silently consuming the prank/expectRevert before the real `commit()` call runs. Precompute any such argument as its own statement before the cheatcode.

**Known gaps, not yet implemented:**

- Fuzz/invariant tests on the vote-tally arithmetic.
- A fork test against live Shannon testnet state.
- Gas-limit stress testing with realistic Somnia gas pricing (see [Configuration](#configuration) for the measured local-vs-live gas gap).

**Testnet evidence:** `ConsensusVoting` is deployed and has resolved live windows on Somnia Shannon testnet (address above).

## Limits

- Fixed at 3 signers and a small `Window` struct per window; gas cost per window is small and roughly constant regardless of how many windows have occurred (no unbounded arrays are iterated). The only growth concern is storage accumulation across many historical windows; this isn't a problem at the current, small window count. See `docs/database.md` for the off-chain indexing approach that would apply if that changes.
- If the signer set ever needs to grow beyond 3, that's a new contract version, not a parameter change — the struct and threshold logic are intentionally fixed-size for gas efficiency and simplicity.
- If Somnia Reactivity proves reachable and worth adopting, it would subscribe to `Resolved` on-chain and trigger `executor`'s logic as a guaranteed effect instead of a polling loop — a pure infrastructure swap that requires no change to `ConsensusVoting.sol` itself. Not currently implemented; see `docs/roadmap.md`.
