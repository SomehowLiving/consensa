<div align="center">

# Consensa

**Three independent signals commit blind. Two must agree on-chain before anything trades.**

[![Live contract](https://img.shields.io/badge/Shannon_Testnet-0x70E0…2969-2f2a7a?style=flat-square)](https://shannon-explorer.somnia.network/address/0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969)
[![contract tests](https://img.shields.io/badge/contract_tests-14%2F14_passing-1a7f37?style=flat-square)](contracts/test/ConsensusVoting.t.sol)
[![real trade](https://img.shields.io/badge/real_disagreement_traded-verified-b45c06?style=flat-square)](#proof-not-a-pitch)
[![license](https://img.shields.io/badge/license-MIT-6b6b6b?style=flat-square)](LICENSE)

[Why](#why) · [How it works](#how-it-works) · [Proof](#proof-not-a-pitch) · [Run it](#run-it) · [Architecture](architecture.md)

</div>

---

## Why

DreamDEX Event Contracts reduce trading to one question, asked over and over: *will BTC be up or down in the next 15 minutes?* Most autonomous bots for this market work the same way — ask one AI model, bet on its answer. If you're shown a result, you have no way to check whether the model actually said that, whether it was asked the same question every time, or whether there was a model in the loop at all. It's one voice, and you're asked to trust it.

Consensa asks three independently-computed opinions instead, and only trades when at least two of them agree. Each opinion is sealed on-chain before any of the three can see what the others said, so agreement can't be faked by copying, and a real disagreement — which happens, and is shown, not hidden — correctly stops the trade rather than forcing a guess.

## How it works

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

Each of the three readings is a genuinely different method, not three copies of one model — an identical model asked the same question three times would always agree with itself, which proves nothing. The formula and the two AI readers are told to argue opposite trading philosophies (momentum vs. mean-reversion) precisely so a disagreement, when it happens, is a real difference of view rather than noise.

The sealing step (commit-reveal) is what makes "these three agreed" a checkable fact instead of a claim: each reading is submitted as a hash first — a locked envelope — and only opened once all three are in, so nothing can be copied and no one running all three today can quietly decide the outcome in advance and dress it up as agreement afterward. The tally, the trade trigger, and the audit record all live in one Solidity contract, not a database anyone could edit later.

| Layer | What it is | Can it lie? | What stops it |
|---|---|---|---|
| Quant signal | A pricing formula (`ec-oracle-follow`'s strike/momentum math) | No — deterministic | Reused, tested logic; produces the same answer for the same inputs |
| AI signal A / B | Two independent LLM calls, opposite trading stances | Yes | Neither sees the other's answer before committing; a malformed or refused response is treated as no vote, never guessed |
| `ConsensusVoting.sol` | The tally and the trust boundary | No — plain Solidity, 14/14 tests | Enforces the 2-of-3 threshold and the seal-before-reveal ordering; nothing can be recorded except what was actually revealed |
| Executor | The one account allowed to trade | Its actions are, but not what it's allowed to act on | Can only trade a consensus the contract already finalized; every order is confirmed by log, not assumed from a transaction receipt |

## Proof, not a pitch

Everything above ran for real on Somnia Shannon testnet — not a simulation, not a fixture:

- Contract: [`0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969`](https://shannon-explorer.somnia.network/address/0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969), 14/14 tests passing.
- A real, unstaged disagreement — window [`0x…18075`](https://shannon-explorer.somnia.network/tx/0x278467bb8874835cabd37a937d15aae484a0ac84e6dc5b2a2b256904c5f8fe53): the quant signal read **Up**, both AI readers independently read **Down**. The contract tallied 1-Up / 2-Down, resolved **Down**, and fired a real DreamDEX order — [`0x278467bb…`](https://shannon-explorer.somnia.network/tx/0x278467bb8874835cabd37a937d15aae484a0ac84e6dc5b2a2b256904c5f8fe53) — recorded back on-chain at [`0x76dd6d1b…`](https://shannon-explorer.somnia.network/tx/0x76dd6d1b7fdd849bf8fea61c6748b7bfe5a9451a3f7a9a986d5d28ea9e13fea5).
- A window where only one signer showed up correctly resolved to **no trade** ([`finalize()`](https://shannon-explorer.somnia.network/tx/0x7f57b9cc1cef9b821dd566bc9af3b299880459ef1f947791dd140b0915ce2878)) rather than guessing — the fail-closed path, not a bug.
- Two further windows resolved 3-of-3 unanimous and traded correctly.

Every one of those is independently checkable on [Shannon's own explorer](https://shannon-explorer.somnia.network) — nothing here depends on taking our word for it.

## Run it

```bash
git clone --recurse-submodules <this-repo-url> && cd consensa
pnpm install                 # packages/shared + all four services
cd apps/web && npm install   # the dashboard
```

```bash
cd apps/web && npm run dev
```

Open `http://localhost:3000` — it reads the live contract above by default, no configuration needed. Add `?demo=1&scenario=disagreement` to see the exact scenario above replayed from a fixture, with no chain dependency at all.

To run the trading side yourself, each of `services/signal-quant`, `services/signal-ai-a`, `services/signal-ai-b`, and `services/executor` has its own `.env.example` — copy it to `.env` in that same folder, fill in a distinct signer key per service (never share one across services — see [`docs/contracts.md`](docs/contracts.md)), and `pnpm run dev` inside each. `contracts/` is a standard Foundry project: `forge test` to verify, `forge script script/Deploy.s.sol:Deploy` to redeploy.

## Repository map

```
contracts/     ConsensusVoting.sol — the trust boundary. Foundry project, 14/14 tests.
services/
  signal-quant/    deterministic strike/momentum formula, reused from DreamDEX's own bot kit
  signal-ai-a/     independent LLM reader — momentum stance
  signal-ai-b/     independent LLM reader — mean-reversion stance, different provider
  executor/        the one account that trades a finalized consensus, and sweeps claims
packages/shared/   contract client, hashing, env schemas — the surface every service imports
apps/web/          the dashboard above
docs/              layer-by-layer technical reference (contracts, security, DreamDEX/Somnia
                   integration notes, testing) — architecture.md is the deep dive
```

## Honest limitations

- **The three signers are one team today, not three unrelated parties.** The contract enforces that three *distinct, cryptographically separate* addresses must independently agree — it has no way to enforce who's behind each key. Nothing about the design changes when that becomes three different operators; nothing forces it to happen on any particular timeline either.
- **`executor` holds real funds directly.** DreamDEX doesn't offer the fund/hot-key split its own spot-trading side does for Event Contracts, so the executor's key both signs and custodies — the only mitigation today is keeping its balance small.
- **A voided-market redemption hasn't been observed live yet** — every window traded so far settled inside the test window, before reaching DreamDEX's own expiry.
- **One asset, one team's three signers, no live redundancy** — deliberate scope for now, not a hidden ceiling; see [`phases.md`](phases.md) for what's next and why it's sequenced that way.

## Further reading

[`architecture.md`](architecture.md) — full system design, sequence diagrams, trust boundaries · [`phases.md`](phases.md) — what's built, what's verified live, what's next · [`docs/`](docs/) — one file per layer, each with its own security model, failure modes, and open questions
