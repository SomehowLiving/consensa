# Infrastructure

Status: living document. Written at a point where `contracts/` is complete and verified (14/14 tests, see `docs/testing.md`), but `services/*`, `packages/shared`, and `apps/web` contain no code yet (checked directly: every `src/` under those paths is empty as of this writing). This document states what's confirmed from the contracts layer and the sibling reference repos' real `.env.example` files now, and marks everything that depends on the other two build agents' output as **pending a follow-up pass** — do not treat the "pending" items as decided.

## 1. Environment variables

### 1.1 Confirmed — contracts layer (`contracts/script/Deploy.s.sol`, `contracts/foundry.toml`)

Read directly from `Deploy.s.sol`'s `vm.envAddress`/`vm.envOr` calls and `foundry.toml`'s `[rpc_endpoints]` block:

| Variable | Required? | Default | Used for |
|---|---|---|---|
| `SIGNER_QUANT_ADDRESS` | Yes | — | Signer 1's address, passed into `ConsensusVoting`'s constructor |
| `SIGNER_AI_A_ADDRESS` | Yes | — | Signer 2's address |
| `SIGNER_AI_B_ADDRESS` | Yes | — | Signer 3's address |
| `EXECUTOR_ADDRESS` | Yes | — | The address authorized to call `recordExecution` |
| `OWNER_ADDRESS` | No | `msg.sender` (the deployer) | `ConsensusVoting`'s admin (`pause`/`setSigner`/`setExecutor`). **Corrected:** an earlier draft of this doc distinguished this from a DreamDEX-side fund-key `OWNER_ADDRESS` — that DreamDEX role doesn't exist on the Event Contracts path `executor` uses (see `docs/dreamdex.md` §4, `docs/security.md` §1), so this is simply the contract's own admin key, full stop |
| `CONSENSUS_THRESHOLD` | No | `2` | Votes required to agree (of 3) |
| `COMMIT_PERIOD_SECONDS` | No | `120` | How long signers have to commit once a window opens |
| `REVEAL_PERIOD_SECONDS` | No | `120` | How long signers then have to reveal |
| `SOMNIA_RPC_URL` | No | `https://dream-rpc.somnia.network` | Overrides the `somnia_testnet` RPC endpoint alias |
| `SOMNIA_MAINNET_RPC_URL` | No | `https://api.infra.mainnet.somnia.network` | Overrides the `somnia_mainnet` RPC endpoint alias |
| `DEPLOYER_KEY` (or any key passed via `--private-key`) | Yes, at deploy time | — | The key that signs the deployment transaction — per `Deploy.s.sol`'s own usage comment, not read via `vm.env*` inside the script itself, but required on the `forge script` command line |

### 1.2 Confirmed — standard patterns from the sibling repos' real `.env.example` files

From `../dreamdex-bot-kit/.env.example` (root) and `../ec-dreamdex-hackathon-template/.env.example`:

| Variable | Source | Meaning |
|---|---|---|
| `PRIVATE_KEY` | Both repos | The key a bot-kit process signs with. For `executor` this is `EXECUTOR_KEY` (see `docs/security.md` §1) — a single hot key with no owner/operator split on the Event Contracts path (corrected; see §1.3 below). |
| `NETWORK` | `dreamdex-bot-kit` | `testnet` (Shannon, 50312) or `mainnet` (5031) — selects built-in RPC/API defaults |
| `RPC_URL` | Both repos | Optional override of the network default; `ec-dreamdex-hackathon-template` pins `https://dream-rpc.somnia.network` |
| `WS_URL` / `WS_RPC_URL` | `dreamdex-bot-kit` (`WS_URL`) / `ec-dreamdex-hackathon-template` (`WS_RPC_URL`, pinned to `wss://api.infra.testnet.somnia.network/ws`) | WebSocket endpoint, where used |
| `REST_API_URL` | `dreamdex-bot-kit` | Optional override for the REST API base |
| `INDEXER_URL` | `ec-dreamdex-hackathon-template` | GraphQL indexer the SDK requires at construction; the template's own comment notes every read/write it actually performs is on-chain, so this value is "never actually called" in that starter — carried over here only because the SDK requires it to be set, not because Consensa is expected to depend on it (`docs/dreamdex.md` §2 already establishes Consensa uses `@dreamdex-bot-kit/ec-core`, the direct-contract path, not this indexer-requiring SDK) |
| `VENUE_ID` | `dreamdex-bot-kit` | Required for any `ec-*` strategy; **differs per network** and has moved before — the `.env.example`'s own comment warns "read the venueId off a live market row rather than trusting this file" if a bot reports no markets. Current values in that file: testnet `0x679795a0195a1b76cdebb7c51d74e058aee92919b8c3389af86ef24535e8a28c`, mainnet `0x458b30c2d72bfd2c6317304a4594ecbafe5f729d3111b65fdc3a33bd48e5432d` |
| `DRY_RUN` | `dreamdex-bot-kit` | Every `ec-*` bot honors this; defaults `true`. `executor` should default to this too once built — see `docs/security.md` §5's "safe rollout" note |
| `AUTO_CLAIM`, `AUTO_CLAIM_INTERVAL_MS`, `CLAIM_SCAN` | `dreamdex-bot-kit` | Governs the claim-sweep loop `executor` needs per `docs/dreamdex.md` §5 |
| `EC_MIN_LEFT_S` | `dreamdex-bot-kit` | Minimum window time left before a bot will act; unset lets it scale to series cadence |

Plus `ec-oracle-follow`-specific variables (`dreamdex-bot-kit/.env.example`), relevant because `signal-quant` reuses that strategy's formula per `architecture.md` §2/§7 and `phases.md` Phase 1: `PRICE_FEED_URL`, `OF_EDGE`, `OF_MAX_SHARES`, `OF_MAX_EXPOSURE`, `OF_INTERVAL_MS`, `OF_COOLDOWN_MS`, `OF_MODEL`, `OF_SPOT_SOURCE`, `OF_MAX_SPOT_AGE_MS`, `OF_SENSITIVITY`, `OF_EXPECTED_MOVE`, `OF_MOMENTUM_THRESHOLD`, `OF_MOMENTUM_WINDOW_MS`, `OF_MIN_VOL`, `OF_VOL_WINDOW_MS`, `OF_MAX_DISAGREEMENT`, `OF_MAX_HORIZONS`, `OF_NEAR_EXPIRY_STOP_MS`, `OF_HEARTBEAT_MS`. Whether `signal-quant` exposes these under the same names or re-derives its own is an open question for whoever builds it — flagged here, not decided.

### 1.3 Corrected — the operator/split-key pattern does NOT apply to `executor`

An earlier draft of this document listed `OWNER_ADDRESS` (DreamDEX-side), `OPERATOR_ADDRESS`, `OP_SYMBOL`, `OP_DEPOSIT_USDSO`, `OP_DEPOSIT_BASE` as variables `executor` would need, based on `dreamdex-bot-kit/docs/session-keys.md`. Direct inspection of `@dreamdex-bot-kit/ec-core` shows that doc describes DreamDEX's **spot** package (`@dreamdex-bot-kit/core`) only — none of `placeOrderFor`, `grantOperator`, or `OperatorPermissionsRegistry` exist in `ec-core`. **None of those five variables apply to `executor` and none should be set for it.** `executor` needs exactly one signing credential for DreamDEX, and per the convention every other service in this repo already follows (see `services/signal-quant/src/config.ts`'s own comment on this), it's the bare env var `PRIVATE_KEY` — the literal name `ec-core`'s `createExchange({ withSigner: true })` reads automatically via its own `loadConfig()`. This doc and `docs/security.md` refer to that value conceptually as "the executor's key" (or, loosely, `EXECUTOR_KEY`) to distinguish it from the other three services' `SIGNER_*_KEY` vars, but the actual `.env` key `executor` needs to set is `PRIVATE_KEY`, holding its own trading collateral directly, with no owner/operator indirection. See `docs/dreamdex.md` §4 and `docs/security.md` §1 for the full correction and its security implications.

### 1.4 Pending — services and frontend

`services/signal-quant`, `services/signal-ai-a`, `services/signal-ai-b`, `services/executor`, `packages/shared`, and `apps/web` contain no `.env.example` and no source as of this writing. This section will need a follow-up pass once those exist. Expected (not yet confirmed) additions, based on architecture that's already fixed regardless of implementation detail:

- Each signal service will need its own signer private key (name unconfirmed — `SIGNER_QUANT_KEY`/`SIGNER_AI_A_KEY`/`SIGNER_AI_B_KEY` are used descriptively in `architecture.md`'s component diagram and `docs/security.md`'s key inventory, but no `.env.example` has fixed the literal env var name yet).
- `signal-ai-a`/`signal-ai-b` will need LLM provider API keys (provider unconfirmed — see `docs/ai-agents.md`, pending, owned by the other build agent).
- `apps/web` will need at minimum the deployed `ConsensusVoting` address and an RPC URL for read-only polling (`architecture.md` §6) — likely as `NEXT_PUBLIC_*`-prefixed vars if it's Next.js as `phases.md`/`architecture.md` §7 state, but this is inferred from the stack choice already fixed in those docs, not confirmed against actual frontend code yet.

**Action item for a follow-up pass on this document:** once `services/*/.env.example` and `apps/web/.env.example` exist, reconcile them into this document and the root `.env.example`, replacing this section.

## 2. Contract deployment

Confirmed directly from `Deploy.s.sol`'s own usage comment and `foundry.toml`:

```bash
cd contracts
forge script script/Deploy.s.sol:Deploy \
  --rpc-url somnia_testnet --broadcast --private-key $DEPLOYER_KEY
```

`somnia_testnet` and `somnia_mainnet` are the `[rpc_endpoints]` aliases defined in `contracts/foundry.toml`, resolving to `SOMNIA_RPC_URL`/`SOMNIA_MAINNET_RPC_URL` (with the confirmed defaults in §1.1) if those env vars aren't set. All of `SIGNER_QUANT_ADDRESS`, `SIGNER_AI_A_ADDRESS`, `SIGNER_AI_B_ADDRESS`, and `EXECUTOR_ADDRESS` must be set in the environment before running this — `Deploy.s.sol` reads them with `vm.envAddress`, which reverts if unset (no default).

Contract verification against Shannon's explorer is explicitly unconfirmed — `foundry.toml`'s `[etherscan]` section carries a comment noting Somnia's block-explorer verification endpoint "is not yet confirmed against this project — verify manually against shannon-explorer.somnia.network before relying on `forge verify-contract`." Treat automated `forge verify-contract` as untested until someone confirms it against Shannon directly.

## 3. Where each piece runs (honest, for the hackathon)

Per `architecture.md` §6: "For the hackathon window, the four off-chain processes will most likely run under one team's infrastructure (documented plainly as a bootstrapping stage...). The architecture does not assume this: nothing about `ConsensusVoting.sol` changes if signer 3 is later operated by an unrelated party."

Concretely, for this build:

- **`ConsensusVoting.sol`** and the DreamDEX contracts it interacts with off-chain: deployed on Somnia Shannon testnet (chain 50312), per `docs/somnia.md` §1. This is the only piece with a genuinely fixed, shared "location" — everyone reads the same chain.
- **`signal-quant`, `signal-ai-a`, `signal-ai-b`, `executor`**: four independent processes, but for the hackathon window, most likely all run on the same team's infrastructure or laptops — there is no dedicated hosting decision made or needed yet, and none should be invented here. A simple always-on free-tier host (the kind `dreamdex-bot-kit/docs/railway.md` documents for its own bots) is a plausible, low-effort choice consistent with the bot kit's own operational guidance, but this repository does not yet commit to Railway or any other specific host — that decision belongs to whoever stands the services up, and this document should be updated once it's made rather than guessing now.
- **`apps/web`**: per `architecture.md` §6, "static/edge-hosted" — consistent with `phases.md`'s Next.js choice, but no actual hosting target (Vercel, or otherwise) has been confirmed in this repo as of this writing.
- **No Kubernetes cluster, no container orchestration, no multi-region deployment** — none of that is being built for a 48-hour hackathon submission with four small processes and a dashboard, and this document will not describe one that doesn't exist.

## 4. CI

`.github/workflows/contracts-ci.yml` (in this repo) runs on every push/PR that touches `contracts/**`:

```yaml
name: contracts-ci
on:
  push:
    paths: ["contracts/**", ".github/workflows/contracts-ci.yml"]
  pull_request:
    paths: ["contracts/**", ".github/workflows/contracts-ci.yml"]
jobs:
  test:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: contracts
    steps:
      - uses: actions/checkout@v4
        with:
          submodules: recursive
      - uses: foundry-rs/foundry-toolchain@v1
      - run: forge --version
      - run: forge build --sizes
      - run: forge test -vvv
```

(Full file: `.github/workflows/contracts-ci.yml`.) Scoped deliberately to `contracts/` only, since `services/*`, `packages/shared`, and `apps/web` have no code, no test runner, and no lint config yet — adding CI jobs for them now would either be a no-op or would need to be invented from nothing, neither of which belongs in an infrastructure doc grounded in what's actually built. `submodules: recursive` is required because `contracts/lib/forge-std` and `contracts/lib/openzeppelin-contracts` are git submodules (`.gitmodules`, confirmed) — a checkout without it would fail the build with missing library sources. `forge fmt --check` was deliberately **not** included: running it against the current `contracts/src/*.sol` fails (verified directly — `forge fmt --check` exits 1 against the existing, already-tested, already-merged source), and this document does not add a CI gate that would immediately red the build against code nobody has asked to be reformatted; if formatting is enforced later, reformat the source in its own change first.

**Action item for a follow-up pass:** once `services/*` or `apps/web` have a package manager and test runner set up, add sibling jobs to this workflow (or new workflow files) — this document should be updated in the same change.

## 5. Secrets

Covered in full in `docs/security.md` §4 — summary: env vars only for the hackathon, no KMS/secrets manager, explicitly a Phase 4 item (`phases.md`), not claimed to exist today.

## 6. Integration points / future extension points

- `docs/security.md` §1 — the key inventory these env vars ultimately supply.
- `docs/testing.md` — what `contracts-ci.yml` is actually verifying.
- `docs/backend.md`, `docs/frontend.md` (pending) — will supply the missing `services/*` and `apps/web` env var names once written; this document's §1.4 and §3 should be reconciled against them.
- Root `.env.example` and `README.md` — consolidate the confirmed variables from this document; see those files directly.
- `phases.md` Phase 4 — real secrets manager, and (implicitly) a real hosting decision beyond "one team's infra," are both post-hackathon items.
