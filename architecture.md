# Consensa — System Architecture

Status: living document. Update this file in the same commit as any change that alters a component, data flow, security boundary, or integration.

## 0. One-paragraph summary

Consensa turns "AI trading agent" — a single opaque model call, unverifiable by anyone but its operator — into a decision three independently-signed, methodologically distinct signals must agree on before it executes. The three signals commit a hash of their vote, reveal only after all three have committed, and a Solidity contract tallies the reveal and fires a DreamDEX Event Contract trade. The trust boundary is enforced on-chain, not by a backend's word. See `HACKATHON-STRATEGY.md` (repo root's parent directory) for the market research and drill-test reasoning behind this design; this document is the system's technical architecture, not its pitch.

## 0.5 What this replaces

The category of thing Consensa is an alternative to — the pattern behind essentially every "AI trading agent" submitted for this same hackathon — is a single opaque model call standing between market data and a real trade, with nothing to check afterward except the operator's word:

```mermaid
flowchart LR
    M1["Market data"] --> B1["One AI model,\nasked once"]
    B1 --> D1["Whatever it says,\ngoes"]
    D1 --> E1["Trade fires"]
    E1 -.->|"no record of what\nthe model actually said,\nor whether it was even called"| Q1["Trust the operator"]

    style Q1 stroke-dasharray: 4 3
```

Consensa's shape is deliberately different at every one of those same stages — not a bigger model, a different trust structure:

```mermaid
flowchart LR
    M2["Market data"] --> S1["Quant formula"] & S2["AI reader A"] & S3["AI reader B"]
    S1 & S2 & S3 --> C2["Sealed commit\n(hash only)"]
    C2 --> R2["Reveal\n(all 3, or deadline)"]
    R2 --> T2{"On-chain tally"}
    T2 -->|"2 of 3 agree"| E2["Trade fires"]
    T2 -->|"no majority"| N2["No trade —\ncorrect, not a failure"]
    E2 & N2 --> L2["Permanent, checkable\naudit record"]
```

The difference isn't "three opinions instead of one" by itself — a backend that runs the same model three times and posts all three answers still asks you to trust whoever's running it, and three identical calls can't ever produce a genuine disagreement to check in the first place. It's that (a) the three opinions are methodologically distinct, so agreement and disagreement both carry real information, and (b) each one is sealed before any of the others can be seen, so the on-chain record of "these three agreed" is something the contract enforces, not something a service claims.

## 1. Design principles, in priority order

1. **The trust boundary lives in the smart contract, not in a service.** Anything that determines "did the three signals actually agree" must be verifiable from chain state alone.
2. **No single service can see another's vote before committing its own.** Commit-then-reveal, not "everyone posts to a shared table."
3. **Build on the sponsor's own primitives, don't reimplement them.** DreamDEX order placement and redemption come from `@dreamdex-bot-kit/ec-core`, not hand-rolled ABI calls, except where `ec-core` doesn't cover something (documented per-case in `docs/dreamdex.md`). Note: an earlier draft of this principle also cited an "operator/split-key model" from `ec-core` — that model is real but confirmed to exist only in DreamDEX's separate spot-trading package, not in `ec-core`; see `docs/dreamdex.md` §4 for the correction and what `executor`'s key model actually is instead.
4. **Fail closed.** Stale data, a non-responding signal, a disagreement beyond threshold, or an ambiguous transaction result all resolve to "do not trade," never to a best-effort guess.
5. **Every decision is a chain event by construction.** The audit trail is a read of chain state, not a separately-maintained log that could drift from what actually happened.
6. **Scope to what's confirmed.** Somnia Reactivity, Data Streams, and native Agents are not integrated anywhere in the sponsor's own tooling as of this writing (verified by reading `dreamdex-bot-kit` and `ec-dreamdex-hackathon-template` source directly — see `docs/somnia.md`). The system does not depend on any of them; each is an explicit, isolated upgrade path if and when confirmed reachable.

## 2. Component map

```mermaid
flowchart TB
    subgraph Client["apps/web (Next.js)"]
        UI[Dashboard UI]
        Wallet[Wallet connect — wagmi/viem]
    end

    subgraph Signals["services/signal-* (independent processes, independent keys)"]
        SQ["signal-quant\nec-oracle-follow strike/momentum formula\nsigner: SIGNER_QUANT_KEY"]
        SA["signal-ai-a\nLLM read, provider A\nsigner: SIGNER_AI_A_KEY"]
        SB["signal-ai-b\nLLM read, provider B\nsigner: SIGNER_AI_B_KEY"]
    end

    subgraph Chain["Somnia Shannon testnet (5031 mainnet / 50312 testnet)"]
        CV[ConsensusVoting.sol\ncommit-reveal + threshold tally]
        EC[DreamDEX Event Contracts\nIBinaryPool / IBinaryMarketsModule]
        OPR[OperatorPermissionsRegistry]
    end

    subgraph Executor["services/executor"]
        EX["Executor loop\npolls CV for a resolved vote\nplaces/redeems via @dreamdex-bot-kit/ec-core\nsigns with OPERATOR_KEY"]
    end

    SQ -- "commit(hash) then reveal(vote,salt)" --> CV
    SA -- "commit(hash) then reveal(vote,salt)" --> CV
    SB -- "commit(hash) then reveal(vote,salt)" --> CV
    CV -- "threshold met -> Consensus event" --> EX
    EX -- "placeBinaryOrder (via ec-core, operator key)" --> EC
    OPR -. "authorizes operator key: place/cancel only, never withdraw" .-> EC
    EX -- "redeem() sweep on a loop" --> EC
    UI -- "poll on-chain state" --> CV
    UI -- "poll on-chain state" --> EC
    Wallet -- "fund key: deposit, grant operator" --> OPR
```

## 3. Trust and security boundaries

| Boundary | Enforced by | What crosses it | What must never cross it |
|---|---|---|---|
| Signal service ↔ chain | `ConsensusVoting.sol` commit-reveal | A hash commitment, then a `(vote, salt)` reveal | The raw vote before all three commits land (prevents copying) |
| Executor ↔ DreamDEX | DreamDEX `OperatorPermissionsRegistry` | `placeBinaryOrder` / `cancelOrder` calls signed by the operator key | Any withdrawal — the operator key is not authorized for it, enforced on-chain, not by convention |
| Fund key ↔ operator key | Human-operated, one-time setup (`operator-setup` pattern) | A funding deposit and a permission grant, done once by the fund (cold) key | The fund key itself is never loaded into a running service |
| Frontend ↔ chain | Read-only RPC/poll | Public chain state | No private key ever reaches the browser |

Full detail: `docs/security.md`.

## 4. Sequence: one consensus decision, end to end

Real function and event names, matching `contracts/src/ConsensusVoting.sol` and `services/executor/src/index.ts` exactly — not an idealized version. The branching mirrors what was actually observed running live on Shannon testnet (`phases.md`'s 2026-09-09 update): a genuine 1-Up/2-Down disagreement in window `0x…18075` that correctly traded on the majority, and a separate window where only one signer showed up and correctly resolved to no trade.

```mermaid
sequenceDiagram
    participant SQ as signal-quant
    participant SA as signal-ai-a
    participant SB as signal-ai-b
    participant CV as ConsensusVoting.sol
    participant EX as executor
    participant DX as DreamDEX (via ec-core)

    Note over SQ,SB: A new DreamDEX BTC window opens — windowId is that market's own marketId
    par each signal computes independently, no coordination
        SQ->>CV: commit(windowId, hash(vote, salt)) — own key
    and
        SA->>CV: commit(windowId, hash(vote, salt)) — own key
    and
        SB->>CV: commit(windowId, hash(vote, salt)) — own key
    end
    Note over CV: reveal opens once all 3 have committed, or the commit deadline passes
    par
        SQ->>CV: reveal(windowId, vote, salt)
    and
        SA->>CV: reveal(windowId, vote, salt)
    and
        SB->>CV: reveal(windowId, vote, salt)
    end
    CV->>CV: check hash(vote,salt) == stored commitment for each; tally revealed votes
    alt 2 or 3 agree — real example: quant Up, both AI Down → 1 Up / 2 Down
        CV-->>EX: emit Resolved(windowId, outcome=Down, upVotes=1, downVotes=2)
        EX->>DX: placeLimit(market, onchain, outcome, side: buy, price: 0.99, type: ioc)
        DX-->>EX: fill + tx hash (verified via receipt, never assumed from tx.status alone)
        EX->>CV: recordExecution(windowId, dreamdexOrderId, dreamdexTxHash)
        Note over CV: tx 0x76dd6d1b… — permanently linked to the vote that caused it
    else fewer than 2 agree, or a signer never revealed
        Note over CV: anyone may call finalize(windowId) once the reveal deadline passes
        CV-->>EX: outcome = NoConsensus
        Note over EX: no trade — this is the fail-closed path working, not an error
    end
    loop every executor cycle, independent of any single window
        EX->>DX: maybeClaim() — sweep any newly-settled market
        DX-->>EX: payout, or an even 50/50 if DreamDEX voided the market
    end
```

## 5. Data model overview

No relational database in the MVP — chain state plus each signal service's own append-only local log (for its own debugging, not the source of truth) is sufficient. See `docs/database.md` for the full reasoning and the schema Phase 2 would need if a queryable history API is added.

Primary on-chain entities (see `docs/contracts.md` for full field-level detail):

```mermaid
erDiagram
    WINDOW ||--o{ COMMITMENT : has
    WINDOW ||--o{ REVEAL : has
    WINDOW ||--o| EXECUTION : "resolves to at most one"
    COMMITMENT {
        bytes32 windowId
        address signer
        bytes32 commitHash
        uint256 commitBlock
    }
    REVEAL {
        bytes32 windowId
        address signer
        uint8 vote
        bytes32 salt
        uint256 revealBlock
    }
    EXECUTION {
        bytes32 windowId
        uint128 dreamdexOrderId
        bytes32 txHash
        uint8 outcome
    }
```

## 6. Deployment topology

```mermaid
flowchart LR
    subgraph "Somnia Shannon testnet (50312)"
        C1[ConsensusVoting.sol]
        C2["DreamDEX contracts\n(BinaryPool, BinaryMarketsModule,\nOperatorPermissionsRegistry, OracleHub)"]
    end
    subgraph "Off-chain — 3 independent processes/hosts"
        P1[signal-quant]
        P2[signal-ai-a]
        P3[signal-ai-b]
        P4[executor]
    end
    subgraph "apps/web"
        FE[Next.js, static/edge-hosted]
    end
    P1 & P2 & P3 -->|RPC| C1
    P4 -->|RPC| C1
    P4 -->|RPC, ec-core| C2
    FE -->|RPC, read-only| C1
    FE -->|RPC, read-only| C2
```

For the hackathon window, the four off-chain processes will most likely run under one team's infrastructure (documented plainly as a bootstrapping stage — see `HACKATHON-STRATEGY.md`'s Drill Test section). The architecture does not assume this: nothing about `ConsensusVoting.sol` changes if signer 3 is later operated by an unrelated party.

## 7. Repository layout

```
consensa/
  architecture.md        this file
  phases.md              build phases, milestones, acceptance criteria
  README.md              setup + run instructions
  docs/                  layer-specific documentation (see index below)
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

## 8. Documentation index

| Doc | Covers |
|---|---|
| `docs/contracts.md` | `ConsensusVoting.sol` design, DreamDEX interfaces consumed, testing |
| `docs/backend.md` | Signal services + executor: responsibilities, interfaces, failure modes |
| `docs/frontend.md` | Dashboard architecture, state, wallet flow |
| `docs/ai-agents.md` | The two AI signal services: prompting, determinism, provider choice, cost |
| `docs/dreamdex.md` | Verified DreamDEX integration surface — what's confirmed vs. still open |
| `docs/somnia.md` | Verified Somnia chain facts — what's confirmed vs. still open (incl. the Reactivity/Agents finding) |
| `docs/database.md` | Why there's no DB in the MVP, and the schema for when one's added |
| `docs/security.md` | Full security model, key management, circuit breakers |
| `docs/infrastructure.md` | Env vars, deployment, secrets, CI |
| `docs/testing.md` | Test strategy per layer, what's covered in the hackathon window vs. deferred |

## 9. Explicit non-goals for the hackathon build

See `phases.md`'s Kill List for the authoritative, maintained version. Summary: no multi-asset support beyond BTC (ETH stretch), no mobile app, no custom oracle, no options/structured products, no strategy marketplace. Building any of these now would trade a working, defensible Core for a wider but shallower surface — see `HACKATHON-STRATEGY.md` for why that trade is wrong for this specific hackathon's judging weights and timeline.
