# Somnia Chain Integration

Status: living document. Same rule as `docs/dreamdex.md`: every claim is either verified against source/official docs or explicitly marked open. This doc exists specifically to stop Reactivity/Data Streams/Agents from creeping back into the architecture as assumed capabilities — that mistake already happened once in this project's research phase and is documented in `HACKATHON-STRATEGY.md`'s Drill Test section.

## 1. Network facts (confirmed)

| | Mainnet | Testnet (Shannon) |
|---|---|---|
| Chain ID | 5031 | 50312 |
| Native gas token | SOMI | STT |
| RPC | `https://api.infra.mainnet.somnia.network` | `https://dream-rpc.somnia.network` (also `https://api.infra.testnet.somnia.network`) |
| Explorer | `explorer.somnia.network` | `shannon-explorer.somnia.network` |

Fully EVM-equivalent — standard viem/ethers/Foundry/Hardhat tooling works unmodified, just point it at the network above. Foundry: `solc = 0.8.24`, `evm_version = cancun` (confirmed from the hackathon template's `foundry.toml` — this is Somnia's EVM baseline, use it rather than a default).

SOMI has no ERC-20 contract; where a protocol needs to reference "native" as a token address it uses a sentinel: `0x28f34DeFd2b4CB48d9eE6d89f2Be4Bc601694c00` (not `address(0)`). Read a native balance with `eth_getBalance`.

## 2. Throughput/finality claims

Somnia's own marketing states "over 1,000,000 TPS with sub-second finality," based on self-reported benchmarks (ERC-20 swaps across 100+ nodes, a single Uniswap-style pool, single-contract NFT mints) — not an independently audited sustained mainnet figure. **Cite this as a benchmark claim in any pitch material, never as a guaranteed spec.** What Consensa's architecture actually depends on is much narrower and verifiable directly: transactions confirm fast enough to comfortably place, verify, and if needed correct an order within a 15-minute window with margin to spare. That's testable on testnet directly rather than taken on faith from the marketing figure.

## 3. Reactivity, Data Streams, Native Agents — confirmed NOT integrated with DreamDEX

This is the most important finding in this document and the reason it exists.

A full-text search of both `dreamdex-bot-kit` and `ec-dreamdex-hackathon-template` (source, not just docs) for `reactiv`, `data stream`/`datastream`, `somnia agent`/`agent-kit`, and the chain-level session-key RPC methods (`somnia_getSessionAddress`, `somnia_sendSessionTransaction`) returns **nothing**. DreamDEX's own bot kit — built and maintained by the team running this hackathon — integrates Event Contracts purely through direct EVM contract calls, REST, and WebSocket via `@somnia-chain/markets-sdk` / `@dreamdex-bot-kit/ec-core`.

Separately, these three Somnia platform features are real and documented at `docs.somnia.network` (verified independently of DreamDEX):

- **Reactivity** — on-chain mode (persistent event subscription → guaranteed contract execution, costs gas) and off-chain mode (WebSocket push + client-side simulation, free). Real, but nothing shows it wired to Event Contracts anywhere.
- **Data Streams** — a TypeScript SDK (`@somnia-chain/streams`) for real-time on-chain data without a custom indexer. Real, but same caveat.
- **Somnia Agents** — sandboxed compute executed redundantly across a validator subcommittee, with deterministic LLM inference support. **Explicitly labeled prototype** in Somnia's own docs; custom user-defined agents are described as a "2026 Phase 2" item. Only curated core agents are confirmed available today.

**Architectural consequence:** Consensa's consensus mechanism does not depend on any of these three. The trust-minimization property (three independently-signed votes, tallied on-chain via commit-reveal) is achieved with a plain Solidity contract and ordinary EVM transactions — see `architecture.md` §1 and `docs/contracts.md`. Reactivity/Agents remain isolated, optional upgrade paths (Phase 4, see `phases.md`), never a dependency of the demoed path.

## 4. Session keys — two different, unrelated mechanisms

Do not conflate these:

1. **Chain-level session-key RPC** (`somnia_getSessionAddress`, `somnia_sendSessionTransaction`) — mentioned in some Somnia marketing content, but not found anywhere in DreamDEX's own tooling. Status for this hackathon: **unused, unverified for this integration.**
2. **DreamDEX's application-level operator/split-key model** (`OperatorPermissionsRegistry`, `placeOrderFor`/`cancelOrderFor`) — a completely separate mechanism, DreamDEX-specific, confirmed live on mainnet for **spot trading** (`@dreamdex-bot-kit/core`). Confirmed **absent** from the Event Contracts package (`@dreamdex-bot-kit/ec-core`) Consensa's `executor` actually uses — see `docs/dreamdex.md` §4 for the corrected key model.

## 5. USDso

Somnia's ecosystem stablecoin, issued on Frax's frxUSD infrastructure, 1:1 collateralized, with a Yield Allocation Framework routing reserve yield to approved protocols (90%) and an insurance fund (10%). **18 decimals** on DreamDEX — a documented gotcha (see `docs/dreamdex.md` §6, item 15 in the bot kit's numbering) because it breaks the usual 6-decimal USDC assumption. Testnet uses a separate tUSDC token (6 decimals) as collateral instead — never assume the two share a decimals convention.

## 6. Open / unverified

1. Whether attempting genuine Reactivity/Agent integration on top of Event Contracts is reachable on testnet at all right now — no example exists anywhere in the sponsor's own kit. Ask in the hackathon Telegram before spending build time on it.
2. Exact Reactivity/Data Streams method signatures beyond the conceptual docs — not needed for the Phase 0–3 scope, but required reading before any Phase 4 attempt.

## 7. References

- `docs.somnia.network` — network-info, reactivity, agents, data-streams pages (independent of DreamDEX)
- `../dreamdex-bot-kit/skills/somnia/SKILL.md` — the bot kit's own network-facts reference (source for §1, §5)
- `../ec-dreamdex-hackathon-template/solidity/foundry.toml` — source for the confirmed `evm_version`/`solc` baseline
