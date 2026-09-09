# Consensa

Consensa turns "AI trading agent" — a single opaque model call, unverifiable by anyone but its operator — into a decision three independently-signed, methodologically distinct signals must agree on before it executes. The three signals commit a hash of their vote, reveal only after all three have committed, and a Solidity contract tallies the reveal and fires a DreamDEX Event Contract trade. The trust boundary is enforced on-chain, not by a backend's word.

Built for the Somnia × DreamDEX Event Contracts hackathon (submissions close 2026-09-11, 18:00 UTC). See `HACKATHON-STRATEGY.md` (one directory up) for the market research and drill-test reasoning behind the design; `architecture.md` for the full technical architecture; `phases.md` for the build order and current status.

## Status

As of this writing: **every layer is code-complete and independently verified, nothing has been run against a live testnet deployment yet.**

- `contracts/`: `ConsensusVoting.sol`, 14/14 tests passing (`forge test`), clean `forge build`.
- `packages/shared`, `services/signal-quant`, `services/signal-ai-a`, `services/signal-ai-b`, `services/executor`: all typecheck cleanly (`pnpm run typecheck` in each).
- `apps/web`: typechecks cleanly and produces a clean `next build`; demo mode (`?demo=1&scenario=live|consensus|disagreement`) is fully working today with zero contract deployment required.
- **Not yet done**: deploying `ConsensusVoting` to Shannon testnet, funding the four off-chain keys, and running one real end-to-end window. See `phases.md`'s per-phase status notes for exactly what's verified vs. still open.

One correction worth knowing before you read the docs: an earlier draft assumed DreamDEX's operator/split-key model (fund key + hot operator key) covered Event Contracts trading. Direct inspection of `@dreamdex-bot-kit/ec-core` source showed that's spot-trading-only — `executor` actually signs and holds trading funds with a single key and no on-chain custody separation. See `docs/dreamdex.md` §4 and `docs/security.md` §1 for the full correction; it's flagged, not hidden.

## Repository layout

```
consensa/
  architecture.md        system design, component map, trust boundaries
  phases.md              build phases, milestones, acceptance criteria
  docs/                  layer-specific documentation (index below)
  contracts/             Foundry project: ConsensusVoting.sol + interfaces + tests
  services/
    signal-quant/         deterministic quant signal (reuses ec-oracle-follow's model)
    signal-ai-a/           AI signal, provider A
    signal-ai-b/           AI signal, provider B
    executor/              polls ConsensusVoting, executes on DreamDEX, sweeps claims
  packages/
    shared/                shared TS types, contract ABIs/addresses, config loader
  apps/
    web/                   Next.js dashboard
```

## Documentation index

| Doc | Covers |
|---|---|
| `docs/contracts.md` | `ConsensusVoting.sol` design, DreamDEX interfaces consumed, testing |
| `docs/backend.md` | Signal services + executor: responsibilities, interfaces, failure modes |
| `docs/frontend.md` | Dashboard architecture, state, wallet flow |
| `docs/ai-agents.md` | The two AI signal services: prompting, determinism, provider choice, cost |
| `docs/dreamdex.md` | Verified DreamDEX integration surface — what's confirmed vs. still open |
| `docs/somnia.md` | Verified Somnia chain facts — what's confirmed vs. still open |
| `docs/database.md` | Why there's no DB in the MVP, and the schema for when one's added |
| `docs/security.md` | Full security model, key management, trust boundaries, circuit breakers |
| `docs/infrastructure.md` | Env vars, deployment, secrets, CI |
| `docs/testing.md` | Test strategy per layer, what's covered vs. deferred |

## Setup

Prerequisites: [Foundry](https://book.getfoundry.sh/getting-started/installation) (for `contracts/`), Node.js (for `services/*`, `packages/shared`, `apps/web` once they have code), and a Somnia Shannon testnet key with STT for gas (see the hackathon Telegram faucet, referenced in `HACKATHON-STRATEGY.md`).

```bash
git clone --recurse-submodules <this-repo-url>
cd consensa
cp .env.example .env   # then fill in real values — see docs/infrastructure.md for what each var means
```

`--recurse-submodules` is required: `contracts/lib/forge-std` and `contracts/lib/openzeppelin-contracts` are git submodules. If you already cloned without it, run `git submodule update --init --recursive`.

This is a `pnpm` workspace (`pnpm-workspace.yaml` covers `packages/*` and `services/*`; `apps/web` has its own separate `npm install` since it's not part of that workspace). From the repo root:

```bash
pnpm install                 # packages/shared + all four services
cd apps/web && npm install   # the dashboard, separately
```

Each of `services/signal-quant`, `services/signal-ai-a`, `services/signal-ai-b`, `services/executor`, and `apps/web` has its own `.env.example` — copy it to `.env` in that same directory and fill in real values (see `docs/infrastructure.md` for what every variable means; do not reuse one key across services — see `docs/contracts.md` §2 and `docs/security.md` §1 for why that matters).

### Contracts

```bash
cd contracts
forge build
forge test          # 14/14 should pass — see docs/testing.md
```

## Running each piece for local development

- **Contracts**: `cd contracts && forge test` to verify, `forge script script/Deploy.s.sol:Deploy --rpc-url somnia_testnet --broadcast --private-key $DEPLOYER_KEY` to deploy to Shannon testnet (see `docs/infrastructure.md` §2 for the full required env vars: `SIGNER_QUANT_ADDRESS`, `SIGNER_AI_A_ADDRESS`, `SIGNER_AI_B_ADDRESS`, `EXECUTOR_ADDRESS`, plus optional `OWNER_ADDRESS`/`CONSENSUS_THRESHOLD`/`COMMIT_PERIOD_SECONDS`/`REVEAL_PERIOD_SECONDS`).
- **`services/signal-quant`**: `cd services/signal-quant && pnpm run dev` (or `pnpm run typecheck` to verify without running).
- **`services/signal-ai-a`** / **`services/signal-ai-b`**: same pattern; each needs its own LLM provider API key in `.env` (see `docs/ai-agents.md`).
- **`services/executor`**: same pattern; this is the one service that needs a funded key (`PRIVATE_KEY`) and real trading collateral — see `docs/security.md` §1/§7 before funding it with anything beyond what a demo needs.
- **`apps/web`**: `cd apps/web && npm run dev`, then open `http://localhost:3000/?demo=1&scenario=consensus` to see the dashboard fully populated without any contract deployed yet. Drop `?demo=1` once `NEXT_PUBLIC_CONSENSUS_VOTING_ADDRESS` is set to a real deployment.

## Further reading

- `architecture.md` — full system design, component map, sequence diagrams, trust boundaries
- `phases.md` — phase-by-phase build plan, acceptance criteria, and the authoritative kill list of what not to build
- `docs/security.md` — start here for anything key-management or trust-boundary related
- `../HACKATHON-STRATEGY.md` — the research and reasoning this whole project is built on, including the honest "Drill Test" framing of what's centralized today and why
