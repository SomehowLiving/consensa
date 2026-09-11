<div align="center">

# Consensa

**Three independent signals commit blind. Two must agree on-chain before anything trades.**

[![Live contract](https://img.shields.io/badge/Shannon_Testnet-0x70E0…2969-2f2a7a?style=flat-square)](https://shannon-explorer.somnia.network/address/0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969)
[![contract tests](https://img.shields.io/badge/contract_tests-14%2F14_passing-1a7f37?style=flat-square)](contracts/test/ConsensusVoting.t.sol)
[![real trade](https://img.shields.io/badge/real_disagreement_traded-verified-b45c06?style=flat-square)](#whats-actually-deployed)
[![license](https://img.shields.io/badge/license-MIT-6b6b6b?style=flat-square)](LICENSE)

[Why](#why-consensa-exists) · [How it works](#how-one-decision-works) · [Proof](#whats-actually-deployed) · [Run it](#run-it) · [Architecture](architecture.md)

</div>

---

## Why Consensa exists

Most trading bots make one opaque decision and immediately trade with user capital. When that decision is wrong, there's no useful answer to "why did it trade?" A dashboard can show a rationale after the fact, but it can't prove the rationale existed before the trade, or that a backend didn't just override it.

We wanted to test a narrower idea: what if an automated trade needed agreement from multiple independent decision processes before it could proceed?

Consensa is that experiment. For every BTC DreamDEX Event Contract window, a quant model and two independently configured AI readers each choose Up or Down. They commit their votes before seeing each other's choices, reveal them afterward, and an on-chain contract decides whether the threshold was met. No agreement, no trade.

## The design decision

We didn't try to build a better price-prediction model. The hard problem is controlling an agent that's allowed to act on capital. A single model can hallucinate, fail, or be changed by its operator without anyone noticing. Multiple opinions don't solve that by themselves — if votes are public, later signals can just copy earlier ones.

That's why Consensa uses commit-reveal. Each signal locks a hash of its vote first. Only after every signal has committed can votes be revealed and tallied. The contract, not a backend, decides whether a trade is authorized.

The quant formula and the two AI readers are also told to argue different market theses — momentum vs. mean-reversion — so agreement, when it happens, is a real convergence of view, and disagreement is a real difference, not noise from asking the same model the same question three times.

## How one decision works

1. A BTC DreamDEX window opens.
2. Three signal services independently choose Up or Down.
3. Each commits a hash of its vote.
4. Each reveals its vote once every signer has committed (or the commit window closes).
5. The contract resolves 2-of-3 consensus — or, below that, resolves to no trade.
6. On a resolved Up or Down, the executor places the matching DreamDEX order.
7. The console reads the same chain events as its audit trail — nothing it shows is a separate, editable log.

```mermaid
flowchart LR
    subgraph "Three independent readings"
        Q["Quant formula<br/><span style='font-size:11px'>strike/momentum math</span>"]
        A["AI reader A<br/><span style='font-size:11px'>momentum framing</span>"]
        B["AI reader B<br/><span style='font-size:11px'>mean-reversion framing</span>"]
    end
    Q & A & B -->|hash, sealed| C["Commit"]
    C -->|all 3 in, or deadline| R["Reveal"]
    R --> T{"Tally on-chain"}
    T -->|"2 or 3 agree"| X["Trade fires on DreamDEX"]
    T -->|"no majority"| N["No trade — recorded as correct, not failed"]
    X --> L["Audit record, permanent"]
    N --> L
```

## What this proves, and what it does not

Consensa proves that three cryptographically distinct signer addresses committed and revealed votes, and that the contract reached the recorded threshold before anything traded. It does not yet prove the three signals are operated by unrelated parties — today they're run by one team, and the contract enforces address-level separation, not organizational separation. The executor also currently holds a funded hot key directly, so a resolved consensus records the authorized workflow but doesn't yet cryptographically prevent a trade outside it.

## What's actually deployed

Everything below ran for real on Somnia Shannon testnet — not a simulation, not a fixture:

- Contract: [`0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969`](https://shannon-explorer.somnia.network/address/0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969), 14/14 tests passing.
- A real, unstaged disagreement — window [`0x…18075`](https://shannon-explorer.somnia.network/tx/0x278467bb8874835cabd37a937d15aae484a0ac84e6dc5b2a2b256904c5f8fe53): the quant signal read **Up**, both AI readers independently read **Down**. The contract tallied 1-Up / 2-Down, resolved **Down**, and fired a real DreamDEX order — [`0x278467bb…`](https://shannon-explorer.somnia.network/tx/0x278467bb8874835cabd37a937d15aae484a0ac84e6dc5b2a2b256904c5f8fe53) — recorded back on-chain at [`0x76dd6d1b…`](https://shannon-explorer.somnia.network/tx/0x76dd6d1b7fdd849bf8fea61c6748b7bfe5a9451a3f7a9a986d5d28ea9e13fea5).
- A window where only one signer showed up resolved to **no trade** ([`finalize()`](https://shannon-explorer.somnia.network/tx/0x7f57b9cc1cef9b821dd566bc9af3b299880459ef1f947791dd140b0915ce2878)) rather than guessing — the fail-closed path, not a bug.
- Further windows have resolved 3-of-3 unanimous and traded correctly, and the system has kept running live since — run the console locally (see [Run it](#run-it)) or query the contract directly for the current count.

Every one of those is independently checkable on [Shannon's own explorer](https://shannon-explorer.somnia.network) — nothing here depends on taking our word for it.

## Repository map

```
contracts/     ConsensusVoting.sol — the trust boundary. Foundry project, 14/14 tests.
services/
  signal-quant/    deterministic strike/momentum formula, reused from DreamDEX's own bot kit
  signal-ai-a/     independent LLM reader — momentum stance
  signal-ai-b/     independent LLM reader — mean-reversion stance, different provider
  executor/        the one account that trades a finalized consensus, and sweeps claims
packages/shared/   contract client, hashing, env schemas — the surface every service imports
apps/web/          the console, landing page, and documentation site
docs/              layer-by-layer technical reference (contracts, security, DreamDEX/Somnia
                   integration notes, testing) — architecture.md is the deep dive
```

## Run it

```bash
git clone --recurse-submodules https://github.com/SomehowLiving/consensa.git && cd consensa
pnpm install                 # packages/shared + all four services
cd apps/web && npm install   # the dashboard
```

```bash
cd apps/web && npm run dev
```

Open `http://localhost:3000` — it reads the live contract above by default, no configuration needed. Add `?demo=1&scenario=disagreement` to see the exact scenario above replayed from a fixture, with no chain dependency at all.

To run the trading side yourself, each of `services/signal-quant`, `services/signal-ai-a`, `services/signal-ai-b`, and `services/executor` has its own `.env.example` — copy it to `.env` in that same folder, fill in a distinct signer key per service (never share one across services — see [`docs/contracts.md`](docs/contracts.md)), and `pnpm run dev` inside each. `contracts/` is a standard Foundry project: `forge test` to verify, `forge script script/Deploy.s.sol:Deploy` to redeploy.

## Honest limitations and next steps

- **The three signers are one team today, not three unrelated parties.** The contract enforces that three distinct, cryptographically separate addresses must independently agree — it has no way to enforce who's behind each key.
- **`executor` holds real funds directly.** DreamDEX doesn't offer the fund/hot-key split its own spot-trading side does for Event Contracts, so the executor's key both signs and custodies — the only mitigation today is keeping its balance small.
- **A voided-market redemption hasn't been observed live yet** — every window traded so far settled inside the test window, before reaching DreamDEX's own expiry.
- **One asset, one team's three signers, no live redundancy** — deliberate scope for now, not a hidden ceiling.

See [`phases.md`](phases.md) for what's next and why it's sequenced that way, and [`docs/`](docs/) for the full trust model, one file per layer.
