# Infrastructure

## Purpose

This document is the current-state reference for how each Consensa service is configured, deployed, and secured: required environment variables and where their values come from, how the contracts and services actually get built and run today, real secrets practice, and what exists for rollback/recovery. It describes what's true now, verified against the actual repo (env files, CI config, package scripts) rather than an intended or aspirational setup. See `docs/roadmap.md` for what's planned but not yet built.

## Per-service configuration

Every one of `services/signal-quant`, `services/signal-ai-a`, `services/signal-ai-b`, and `services/executor` ships a real `.env.example` in that service's own directory. Common variables across all four:

| Variable | Meaning |
|---|---|
| `NETWORK` | `testnet` (Shannon, 50312) or `mainnet` (5031) — selects `ec-core`'s built-in RPC/address defaults |
| `RPC_URL` | Optional override of the network default |
| `CONSENSUS_VOTING_ADDRESS` | The deployed `ConsensusVoting` address each service watches/writes to |
| `VENUE_ID` | Scopes reads/trades to the DreamDEX venue. Moves periodically — each `.env.example` warns to read it off a live market row rather than trusting the file if a service stops finding markets. Current testnet value: `0x679795a0195a1b76cdebb7c51d74e058aee92919b8c3389af86ef24535e8a28c` |
| `PRICE_FEED_URL` | Optional; underlying BTC/ETH price feed. Bundled default on testnet, required on mainnet (no bundled feed there yet) |
| `POLL_INTERVAL_MS` | Loop interval, default `10000` across all four services |
| `STATE_FILE` | Local, per-process JSON file (default under `.consensa/`) tracking what that service has already committed/processed — not shared across services, not the source of truth (the contract is) |

### signal-quant

`services/signal-quant/.env.example`:

| Variable | Required? | Default | Source of secret |
|---|---|---|---|
| `SIGNER_QUANT_KEY` | Yes | — | Team-held signer key; must be a distinct key/process from the other two signers and the executor (`docs/contracts.md`) |
| `QUANT_MOMENTUM_WINDOW_MS`, `QUANT_VOL_WINDOW_MS`, `QUANT_MAX_SPOT_AGE_MS`, `QUANT_SENSITIVITY`, `QUANT_EXPECTED_MOVE`, `QUANT_MIN_VOL` | No | Tuned per the ported `ec-oracle-follow` strike/momentum formula | Not a secret — model tuning parameters |

### signal-ai-a

`services/signal-ai-a/.env.example`:

| Variable | Required? | Default | Source of secret |
|---|---|---|---|
| `SIGNER_AI_A_KEY` | Yes | — | Team-held signer key |
| `AI_A_BASE_URL` | No | `https://api.openai.com/v1` | Not a secret |
| `AI_A_API_KEY` | Yes | — | Obtained from the provider (OpenAI) dashboard |
| `AI_A_MODEL` | No | `gpt-4o-mini` | Not a secret |
| `AI_A_MOMENTUM_WINDOW_MS`, `AI_A_VOL_WINDOW_MS`, `AI_A_MAX_SPOT_AGE_MS` | No | Model-input tuning | Not a secret |

### signal-ai-b

`services/signal-ai-b/.env.example`:

| Variable | Required? | Default | Source of secret |
|---|---|---|---|
| `SIGNER_AI_B_KEY` | Yes | — | Team-held signer key |
| `AI_B_BASE_URL` | No | `https://api.groq.com/openai/v1` (a different provider from `signal-ai-a` on purpose) | Not a secret |
| `AI_B_API_KEY` | Yes | — | Obtained from the provider (Groq) dashboard |
| `AI_B_MODEL` | No | `llama-3.3-70b-versatile` in the example file — this exact model has since been retired from Groq's API and returned a live 404 in practice; confirm the current model name against Groq's model list before relying on the example file's default | Not a secret |
| `AI_B_MOMENTUM_WINDOW_MS`, `AI_B_VOL_WINDOW_MS`, `AI_B_MAX_SPOT_AGE_MS` | No | Model-input tuning | Not a secret |

### executor

`executor`'s `.env.example` sets a bare `PRIVATE_KEY` — not `SIGNER_QUANT_KEY`-style naming, and not the `OWNER_ADDRESS`/`OPERATOR_ADDRESS`/`OP_SYMBOL`/`OP_DEPOSIT_USDSO`/`OP_DEPOSIT_BASE` variables that DreamDEX's spot-trading operator/split-key model (`dreamdex-bot-kit/docs/session-keys.md`) would suggest. That's deliberate: direct inspection of `@dreamdex-bot-kit/ec-core` shows that split-key doc describes DreamDEX's **spot** package (`@dreamdex-bot-kit/core`) only — none of `placeOrderFor`, `grantOperator`, or `OperatorPermissionsRegistry` exist in `ec-core`. None of those five variables apply to `executor` and none should be set for it. `executor` needs exactly one signing credential for DreamDEX: `PRIVATE_KEY`, which `ec-core`'s `createExchange({ withSigner: true })` reads automatically via its own `loadConfig()`. `docs/security.md` refers to that value conceptually as "the executor's key" to distinguish it from the other three services' `SIGNER_*_KEY` vars, but the actual `.env` key is `PRIVATE_KEY`, holding its own trading collateral directly, with no owner/operator indirection.

| Variable | Required? | Default | Source of secret |
|---|---|---|---|
| `NETWORK`, `RPC_URL` (optional) | See common table above | — | — |
| `PRIVATE_KEY` | Yes | — | Team-held hot key that directly holds trading collateral (see `docs/security.md`) |
| `VENUE_ID`, `PRICE_FEED_URL` (optional), `CONSENSUS_VOTING_ADDRESS` | See common table above | — | — |
| `EXECUTOR_ADDRESS` | Yes | — | Must match the address derived from `PRIVATE_KEY` — checked at startup; `executor` refuses to start on a mismatch, since `recordExecution` would revert `NotExecutor` for any other address |
| `POLL_INTERVAL_MS` | No | `10000` | Not a secret |
| `MIN_HEADROOM_SEC` | No | `20` | Not a secret |
| `TRADE_SIZE` | No | `1` | Not a secret |
| `AUTO_CLAIM` | No | `true` | Not a secret |
| `AUTO_CLAIM_INTERVAL_MS` | No | `600000` | Not a secret |
| `CLAIM_SCAN` | No | `25` | Not a secret |
| `STATE_FILE` | No | `.consensa/executor-processed.json` | Not a secret |
| `DRY_RUN` | No — **and currently not set** | `true` (set by `@dreamdex-bot-kit/ec-core`, not by this repo) | Not a secret, but see below |

**`DRY_RUN` is not currently set.** Every `ec-*` bot in `@dreamdex-bot-kit`, including the claim-sweep helper `executor` calls every cycle, defaults `DRY_RUN` to `true` unless the environment explicitly sets `DRY_RUN=false`. `services/executor/.env` does not set it, so the claim/redeem sweep step is currently simulation-only — it logs what it would redeem rather than sending a transaction. Trade placement itself (`placeLimit`) is not gated by `dryRun` anywhere in `ec-core` and executes for real regardless of this setting. See `docs/security.md`'s Verification section for the full operational implication.

### apps/web

No `.env.example` — `apps/web`'s dashboard hard-defaults to the live deployed contract address in `lib/config.ts`, requiring no environment setup to run in read-only mode against Shannon testnet. It holds no signing key and needs no secret to operate.

`packages/shared` has no `.env.example` either — it's a library, not a runtime service, and needs no environment of its own.

## Deployment

### Contracts

Read directly from `Deploy.s.sol`'s `vm.envAddress`/`vm.envOr` calls and `foundry.toml`'s `[rpc_endpoints]` block, these must be set before deploying:

| Variable | Required? | Default | Used for |
|---|---|---|---|
| `SIGNER_QUANT_ADDRESS` | Yes | — | Signer 1's address, passed into `ConsensusVoting`'s constructor |
| `SIGNER_AI_A_ADDRESS` | Yes | — | Signer 2's address |
| `SIGNER_AI_B_ADDRESS` | Yes | — | Signer 3's address |
| `EXECUTOR_ADDRESS` | Yes | — | The address authorized to call `recordExecution` |
| `OWNER_ADDRESS` | No | `msg.sender` (the deployer) | `ConsensusVoting`'s admin (`pause`/`setSigner`/`setExecutor`). This is the contract's own admin key — DreamDEX has no equivalent role on the Event Contracts path `executor` uses (`docs/dreamdex.md`, `docs/security.md`) |
| `CONSENSUS_THRESHOLD` | No | `2` | Votes required to agree (of 3) |
| `COMMIT_PERIOD_SECONDS` | No | `120` | How long signers have to commit once a window opens |
| `REVEAL_PERIOD_SECONDS` | No | `120` | How long signers then have to reveal |
| `SOMNIA_RPC_URL` | No | `https://dream-rpc.somnia.network` | Overrides the `somnia_testnet` RPC endpoint alias |
| `SOMNIA_MAINNET_RPC_URL` | No | `https://api.infra.mainnet.somnia.network` | Overrides the `somnia_mainnet` RPC endpoint alias |
| `DEPLOYER_KEY` (or any key passed via `--private-key`) | Yes, at deploy time | — | The key that signs the deployment transaction — per `Deploy.s.sol`'s own usage comment, not read via `vm.env*` inside the script itself, but required on the `forge script` command line |

Deployed contract on Shannon testnet: `ConsensusVoting` at `0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969` ([shannon-explorer.somnia.network](https://shannon-explorer.somnia.network/address/0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969)). `ConsensusVoting` is a plain, non-upgradeable contract — no proxy pattern is used, so there is no in-place upgrade path (see Rollback / recovery).

Deploy command, confirmed directly from `Deploy.s.sol`'s own usage comment and `foundry.toml`:

```bash
cd contracts
forge script script/Deploy.s.sol:Deploy \
  --rpc-url somnia_testnet --broadcast --private-key $DEPLOYER_KEY --gas-limit 45000000
```

`somnia_testnet` and `somnia_mainnet` are the `[rpc_endpoints]` aliases defined in `contracts/foundry.toml`, resolving to `SOMNIA_RPC_URL`/`SOMNIA_MAINNET_RPC_URL` (with the defaults above) if those env vars aren't set. All of `SIGNER_QUANT_ADDRESS`, `SIGNER_AI_A_ADDRESS`, `SIGNER_AI_B_ADDRESS`, and `EXECUTOR_ADDRESS` must be set in the environment before running this — `Deploy.s.sol` reads them with `vm.envAddress`, which reverts if unset (no default).

`--gas-limit 45000000` is not optional in practice: Foundry's local gas estimate for deploying `ConsensusVoting` undershot Somnia's real gas requirement by roughly 7-20x (observed deploying to Shannon testnet — real cost was closer to 32M gas). Deploying without an explicit override risks the transaction failing on-chain despite a clean local simulation.

Contract verification against Shannon's explorer is unconfirmed — `foundry.toml`'s `[etherscan]` section carries a comment noting Somnia's block-explorer verification endpoint "is not yet confirmed against this project — verify manually against shannon-explorer.somnia.network before relying on `forge verify-contract`." Treat automated `forge verify-contract` as untested until someone confirms it against Shannon directly.

### Services and frontend

There are no Dockerfiles, no `docker-compose` file, and no platform config (`vercel.json`, `railway.json`, `netlify.toml`, a `Procfile`) anywhere in this repo — confirmed by searching the tree directly. Nothing here should be read as describing a build/deploy pipeline that doesn't exist.

- **`signal-quant`, `signal-ai-a`, `signal-ai-b`, `executor`**: each is a plain Node/TypeScript process, run directly via `tsx src/index.ts` (its `start` script; `dev` runs the same entry point under `tsx watch`). There is no separate compiled-build step for these services today. Today they run on the team's own infrastructure/laptops — there is no dedicated hosting decision made yet, and none should be invented here. This document does not commit to Railway or any other specific host; that decision belongs to whoever stands the services up long-term, and this section should be updated once it's made.
- **`apps/web`**: a Next.js 15 (App Router) dashboard with standard `next dev`/`next build`/`next start` scripts. It hard-defaults to the live deployed contract address, so it requires no environment configuration to run read-only against Shannon testnet. No production hosting target (Vercel or otherwise) is committed in this repo as of now.
- **`ConsensusVoting.sol`** and the DreamDEX contracts `executor` calls off-chain: deployed on Somnia Shannon testnet (chain 50312, `docs/somnia.md`). This is the only piece with a genuinely fixed, shared location — everyone reads the same chain.
- **No Kubernetes cluster, no container orchestration, no multi-region deployment** — none of that exists, and this document does not describe one that doesn't.

### CI

`.github/workflows/contracts-ci.yml` is the only CI workflow in this repo, and it runs on every push/PR that touches `contracts/**`:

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

Scoped to `contracts/` only — `services/*`, `packages/shared`, and `apps/web` have no CI job wired up, since none of them currently has a test suite to run in CI (`docs/testing.md`). `submodules: recursive` is required because `contracts/lib/forge-std` and `contracts/lib/openzeppelin-contracts` are git submodules (`.gitmodules`, confirmed) — a checkout without it would fail the build with missing library sources. `forge fmt --check` is deliberately **not** included: running it against the current `contracts/src/*.sol` fails (`forge fmt --check` currently exits 1 against the existing, already-tested source), and this document does not add a CI gate that would immediately red the build against code nobody has asked to be reformatted; if formatting is enforced later, reformat the source in its own change first.

**Open item:** once `services/*` or `apps/web` have a test runner worth gating on, add sibling jobs to this workflow (or new workflow files). See `docs/roadmap.md`.

## Secrets handling

Real current practice, in full detail in `docs/security.md`'s Assets and keys section — summary:

- Every key and API credential is supplied via environment variables, sourced from each service's own `.env` (never committed; `.env.example` files are the templates).
- No KMS, HSM, or managed secrets manager (AWS Secrets Manager, Vault, etc.) is in use. This is not currently scheduled to change.
- The executor's `PRIVATE_KEY` is the highest-value secret in the system, since it directly holds trading collateral with no protocol-level spending limit — see `docs/security.md` for the operational handling this warrants.
- LLM provider API keys (`AI_A_API_KEY`, `AI_B_API_KEY`) are ordinary provider credentials, not funds-bearing, but should still not be logged or committed.

## Rollback / recovery

There is no rollback or recovery tooling in this repo today. This is a real, current gap, not an oversight to paper over — tracked in `docs/roadmap.md`'s known limitations. What actually exists:

- **Contract:** `ConsensusVoting` is not upgradeable (no proxy pattern). Recovering from a discovered contract bug means: the owner calls `pause()` to stop new windows (this cannot fix or roll back a window already in progress), then a new, fixed contract is deployed at a new address, and every off-chain service is repointed at it via `CONSENSUS_VOTING_ADDRESS`. There is no migration of in-flight state between the old and new deployments — anything mid-window on the old contract has to resolve there.
- **Services:** each of `signal-quant`, `signal-ai-a`, `signal-ai-b`, and `executor` keeps a local `STATE_FILE` (a JSON file under `.consensa/` by default) recording what it has already committed or executed, so a restarted process resumes rather than blindly replaying past actions. This file lives only on that process's own host, is not backed up, and is not shared across services — losing it doesn't corrupt anything on-chain (the contract remains the source of truth, and a stale-state process would simply get a revert like `AlreadyRevealed` on a redundant action), but it does mean that process loses its own memory of what it already tried.
- **No deploy pipeline exists for `services/*` or `apps/web`** (see Deployment), so there is no rollback-a-bad-deploy mechanism to speak of yet — recovery today is manual: stop the process, fix the code or config, restart it.
- **No automated backups** of any per-service local file exist.

## References

- `docs/security.md` — the key inventory these env vars ultimately supply, and the full secrets-handling rationale.
- `docs/testing.md` — what `contracts-ci.yml` is actually verifying.
- `docs/backend.md`, `docs/frontend.md` — the `services/*` and `apps/web` layer docs, including their own env var treatment.
- `docs/roadmap.md` — where the gaps noted in this document (no service-layer CI, no rollback/recovery tooling, no hosting decision) are tracked as known limitations and planned work.
- Root `.env.example` and `README.md` — consolidate the confirmed variables from this document; see those files directly.
