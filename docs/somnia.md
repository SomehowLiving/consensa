# Somnia chain reference

## Purpose

This document establishes what's actually verified about the Somnia chain and about DreamDEX's use of Somnia's platform features, as opposed to what's assumed from marketing material. It exists specifically to keep Reactivity, Data Streams, and Native Agents out of Consensa's architecture as assumed capabilities: early design research briefly assumed one of these platform features could back the consensus mechanism, before direct source inspection showed none of them are actually wired into DreamDEX's tooling ([Verified / Assumed / Unknown](#verified--assumed--unknown) below). The architecture built and deployed does not depend on any of them.

## Verified / Assumed / Unknown

| Claim | Status | Source |
|---|---|---|
| Chain IDs: mainnet 5031, testnet (Shannon) 50312 | Verified | network config, live deployment |
| Native gas token: SOMI (mainnet) / STT (testnet) | Verified | network config |
| RPC endpoints: `api.infra.mainnet.somnia.network` (mainnet); `dream-rpc.somnia.network`, `api.infra.testnet.somnia.network` (testnet) | Verified | live use |
| Explorers: `explorer.somnia.network` (mainnet), `shannon-explorer.somnia.network` (testnet) | Verified | live use |
| Fully EVM-equivalent; standard viem/ethers/Foundry/Hardhat tooling works unmodified | Verified | live deployment via Foundry |
| Foundry baseline `solc = 0.8.24`, `evm_version = cancun` | Verified | `ec-dreamdex-hackathon-template/solidity/foundry.toml` |
| SOMI has no ERC-20 contract; native-token sentinel address `0x28f34DeFd2b4CB48d9eE6d89f2Be4Bc601694c00` (not `address(0)`) | Verified | network config |
| "Over 1,000,000 TPS with sub-second finality" | Assumed | Somnia's own marketing, based on self-reported benchmarks (ERC-20 swaps across 100+ nodes, one Uniswap-style pool, single-contract NFT mints) — not an independently audited sustained mainnet figure |
| Transactions confirm fast enough to place, verify, and correct an order within a 15-minute window with margin to spare | Verified | live Shannon testnet deployment |
| Reactivity, Data Streams, and Native Agents are not integrated anywhere in DreamDEX's own tooling (`dreamdex-bot-kit`, `ec-dreamdex-hackathon-template`) | Verified | full-text source search for `reactiv`, `data stream`/`datastream`, `somnia agent`/`agent-kit`, `somnia_getSessionAddress`, `somnia_sendSessionTransaction` — only incidental, unwired matches found |
| Reactivity, Data Streams, and Somnia Agents are real, documented Somnia platform features (independent of DreamDEX) | Verified | `docs.somnia.network` |
| Somnia Agents is explicitly labeled a prototype; custom user-defined agents are a future roadmap item | Verified | `docs.somnia.network` |
| Chain-level session-key RPC (`somnia_getSessionAddress`, `somnia_sendSessionTransaction`) is unused anywhere in DreamDEX's tooling or by Consensa | Verified | source search |
| Chain-level session-key RPC methods work as marketing describes | Unknown | mentioned in Somnia marketing content; not exercised by any code Consensa has read |
| USDso: issued on Frax's frxUSD infrastructure, 1:1 collateralized, Yield Allocation Framework (90% to approved protocols, 10% insurance fund) | Verified | `docs.somnia.network`, bot kit's network-facts reference |
| USDso is 18 decimals on DreamDEX; testnet uses a separate 6-decimal tUSDC | Verified | documented gotcha, on-chain reads |
| Whether genuine Reactivity/Agent integration on top of Event Contracts is reachable on testnet today | Unknown | no example exists anywhere in DreamDEX's own kit |
| Exact Reactivity/Data Streams method signatures beyond the conceptual docs | Unknown | not needed by anything currently built |

## Interfaces

Consensa does not call Reactivity, Data Streams, or Native Agents anywhere — see the table above. The actual chain-level surface Consensa's services use is plain EVM: standard RPC calls (`eth_getBalance` for native balance, using the sentinel address above where a protocol needs to reference "native" as a token address) via ordinary viem/ethers/Foundry tooling pointed at the RPC endpoints in [Configuration](#configuration).

Two unrelated mechanisms are both loosely called "session keys" and should not be conflated:

1. **Chain-level session-key RPC** (`somnia_getSessionAddress`, `somnia_sendSessionTransaction`) — mentioned in some Somnia marketing content, not found anywhere in DreamDEX's own tooling, and not used anywhere in Consensa.
2. **DreamDEX's application-level operator/split-key model** (`OperatorPermissionsRegistry`, `placeOrderFor`/`cancelOrderFor`) — a completely separate, DreamDEX-specific mechanism, confirmed live on mainnet for spot trading (`@dreamdex-bot-kit/core`), and confirmed absent from the Event Contracts package (`@dreamdex-bot-kit/ec-core`) that Consensa's `executor` actually uses. See `docs/dreamdex.md#interfaces` for the key model `executor` runs under.

Consensa's consensus mechanism does not depend on Reactivity, Data Streams, or Agents. The trust-minimization property — three independently-signed votes, tallied on-chain via commit-reveal — is achieved with a plain Solidity contract and ordinary EVM transactions (see `architecture.md` §1 and `docs/contracts.md`). `executor` and the three signal services instead poll for on-chain state on a fixed interval (see `docs/backend.md`).

## Configuration

| | Mainnet | Testnet (Shannon) |
|---|---|---|
| Chain ID | 5031 | 50312 |
| Native gas token | SOMI | STT |
| RPC | `https://api.infra.mainnet.somnia.network` | `https://dream-rpc.somnia.network` (also `https://api.infra.testnet.somnia.network`) |
| Explorer | `explorer.somnia.network` | `shannon-explorer.somnia.network` |

- Native-token sentinel address: `0x28f34DeFd2b4CB48d9eE6d89f2Be4Bc601694c00`.
- Foundry baseline: `solc = 0.8.24`, `evm_version = cancun`.
- USDso: 18 decimals (mainnet). Testnet collateral: tUSDC, 6 decimals. The two do not share a decimals convention — never assume one from the other.

## Known gaps

1. Whether attempting genuine Reactivity/Agent integration on top of Event Contracts is reachable on testnet at all right now. No example exists anywhere in DreamDEX's own kit. Confirm directly with DreamDEX/Somnia before committing build time to it — see `docs/roadmap.md` for where this sits as candidate future work.
2. Exact Reactivity/Data Streams method signatures beyond the conceptual docs — not needed by anything currently built, but required reading before any future attempt (see `docs/roadmap.md`).
3. Whether the chain-level session-key RPC methods work as described in marketing content — unverified, and unused by Consensa regardless.
4. Somnia's throughput/finality marketing figures are self-reported, not independently audited; Consensa's own verified dependency is narrower (see the table above) and doesn't require the marketing figure to hold.

## References

- `docs.somnia.network` — network-info, reactivity, agents, data-streams pages (independent of DreamDEX).
- `../dreamdex-bot-kit/skills/somnia/SKILL.md` — the bot kit's own network-facts reference.
- `../ec-dreamdex-hackathon-template/solidity/foundry.toml` — source for the confirmed `evm_version`/`solc` baseline.
