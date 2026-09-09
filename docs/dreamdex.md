# DreamDEX Integration

Status: living document. Every claim below is either (a) verified directly against `dreamdex-bot-kit` and `ec-dreamdex-hackathon-template` source (both cloned as sibling directories to this repo, at `../dreamdex-bot-kit` and `../ec-dreamdex-hackathon-template`), or (b) explicitly marked open/unverified. Do not add a claim here that hasn't been checked against one of those two repos, `docs.dreamdex.io`, or on-chain state directly — this file exists specifically to prevent hallucinated API surface from leaking into the implementation.

## 1. What Event Contracts are

Binary Up/Down markets on BTC and ETH price. Fully collateralized, fixed payout, not leveraged. Confirmed live windows: 15-minute and 1-hour on mainnet; testnet has run 5-minute and 10-minute windows. Settlement and trading collateral is **USDso on mainnet (18 decimals)** / **tUSDC on testnet (6 decimals)** — never hard-code a decimals assumption; read it from the contract or SDK.

Market lifecycle (confirmed from `IBinaryMarket` / the hackathon template's `redeem.mjs`):

```
0 Listed -> 1 Trading -> 2 Locked -> 3 Settling -> 4 Resolved -> 5 Voided
```

The order book freezes at expiry (Locked) — that's when the close price is captured. `settlementWindow()` (300s on live markets — read it, don't assume) is how long an oracle has to answer before the market is stuck. If it never answers, anyone can permissionlessly call `BinaryMarket.voidExpired()`, which refunds both sides at an even 0.5 (`payoutNumerators()` returns equal halves for a voided market). **This is the actual dispute/failure fallback** — there is no arbitration or challenge-window mechanism beyond this.

Settlement price source: a confirmed `oracleHub` contract address exists in the official bot-kit config (`packages/ec-core/src/addresses.ts`: `oracleHub: "0xe40db387cC98601Dd11bd634fF2f3AD5686dE32b"` on Shannon testnet). A separate `fakeOracle` address sits next to it in the same config. **Open / unverified:** whether `fakeOracle` is a testnet-only mechanism for controlling settlement deterministically, which would materially help demo reliability (Phase 3). Confirm in the hackathon Telegram before relying on it.

Market creation looks platform-curated, not permissionless — only two assets and a small set of windows are live, and there's no documented user-facing market-creation flow. **Open / unverified:** whether any permissionless creation path exists at all.

## 2. Two official integration paths — and which one Consensa uses

| Path | Package | Used by | Notes |
|---|---|---|---|
| High-level SDK | `@somnia-chain/markets-sdk` | `ec-dreamdex-hackathon-template` | `SomniaMarkets` class, `ex.trader.*` (placeOrder, mintSet, redeem, cancelOrder), `ex.client.*` (getMarketOnchain, getOutcomeBalance). Simpler; no built-in operator/split-key support observed in the template's usage. |
| Low-level core | `@dreamdex-bot-kit/ec-core` | `dreamdex-bot-kit` strategies (`ec-starter`, `ec-maker`, `ec-oracle-follow`, `ec-settlement`, etc.) | Wraps the raw ABI (`placeBinaryOrder`, `redeem` via the markets module), includes the operator/split-key model, the claim-sweep pattern (`maybeClaim`), and guards for the 22 documented gotchas. |

**Decision: Consensa's `executor` service uses `@dreamdex-bot-kit/ec-core`.** Reasoning: the operator/split-key model (fund key never touches the running service; hot key can trade but never withdraw) is core to Consensa's security story, and it's only documented/available on this path. The high-level SDK's `mintSet` primitive (1 collateral → 1 Up + 1 Down token) and `probabilityToPrice()` helper are useful references for understanding mechanics and are noted here for any future service that needs them, but are not the primary integration surface.

## 3. Confirmed contract interface (adapted from `ec-dreamdex-hackathon-template/solidity/src/IEventContracts.sol`)

```solidity
/// @dev kind: 0=BUY_YES 1=SELL_YES 2=BUY_NO 3=SELL_NO ("YES" = Up, "NO" = Down)
/// @dev price: probability in 1e6 units (900000 = 0.90)
/// @dev orderType: 0=GTC 1=FILL_OR_KILL 2=IOC 3=POST_ONLY
interface IBinaryPool {
    function placeBinaryOrder(uint8 kind, uint256 price, uint256 quantity, uint64 expireTimestampNs,
        uint8 orderType, uint8 selfMatchingOption, address builder, uint96 builderFeeBpsTimes1k, uint64 userData)
        external returns (bool success, uint128 orderId);
    function cancelOrder(uint128 orderId) external;
    function getBookLevels(bool isBid, uint64 numLevels) external view returns (OrderBookLevel[] memory);
    function getBinaryPoolParams() external view returns (BinaryPoolParams memory);
    function marketExpiryNs() external view returns (uint64);
    function finalized() external view returns (bool);
}

interface IBinaryMarket {
    function isResolved() external view returns (bool);
    function isVoided() external view returns (bool);
    /// index 0 = Up. One-hot when resolved, equal halves when voided.
    function payoutNumerators() external view returns (uint256[] memory);
}

/// Trading is at the pool; claiming is HERE. marketId comes from the
/// MarketCreated log only — capture it at discovery time.
interface IBinaryMarketsModule {
    /// outcomeIdx: 0 = Up, 1 = Down
    function redeem(uint32 operatorId, bytes32 venueId, bytes32 marketId, uint8 outcomeIdx, uint256 amount) external;
}
```

Full interface, including `OutcomeToken6909` (ERC-6909 singleton holding every market's Up/Down as token ids) and the collateral ERC-20 surface: `contracts/src/IEventContracts.sol` in this repo (copied and re-verified from the hackathon template, not re-typed from memory).

## 4. Key model for execution — corrected after reading `ec-core` source directly

**This section originally claimed DreamDEX's operator/split-key model (fund key + hot operator key, `OperatorPermissionsRegistry`, `placeOrderFor`/`cancelOrderFor`) as Consensa's execution security primitive. That was wrong, and the error had already propagated into `docs/contracts.md`, `docs/security.md`, and `docs/infrastructure.md` before it was caught — corrected here and in all three of those files.**

The split-key model is real, but it lives ONLY in `@dreamdex-bot-kit/core` (the **spot** trading package — `docs/session-keys.md`'s own example imports from `@dreamdex-bot-kit/core`, and `placeOrderFor`/`grantOperator`/`OperatorPermissionsRegistry` are defined in `packages/core/src/{contract,operator,pool}.ts`). A direct grep of `@dreamdex-bot-kit/ec-core` — the **Event Contracts** package Consensa's `executor` actually uses — for any of those symbols returns **nothing**. Event Contract orders go through `ec-core`'s `placeLimit()` (`packages/ec-core/src/orders.ts`), which signs and sends directly with whatever `PRIVATE_KEY` is loaded via `createExchange({ withSigner: true })` — there is no owner/operator indirection, no on-chain custody separation, for this specific path.

**What this actually means for Consensa:** `executor` runs with a single hot key (`EXECUTOR_KEY`) that both signs Event Contract orders directly AND holds/receives the collateral it trades with. There is no DreamDEX-enforced on-chain guarantee limiting what that key can do if compromised — the mitigation has to be operational, not architectural: keep the deposited/held balance small and capped (a team policy, not a contract-enforced limit), monitor it, and rotate the key immediately on any sign of compromise. This is documented plainly as a real, load-bearing security gap in `docs/security.md` §7, not papered over.

`(operatorId: number)` appearing in `IBinaryMarketsModule.redeem(...)` (§3 above) and in `ec-core`'s `operatorOf(market)` helper is an **unrelated, confusingly-similarly-named concept** — it identifies which market-operator entity a given binary market row belongs to (for fee/attribution purposes), not a signing-authority split. Do not conflate the two.

## 5. Redemption — pull, not push

"Winnings are claimed, not received." A settled position sits as an ERC-6909 outcome-token balance until someone calls `redeem(operatorId, venueId, marketId, outcomeIdx, amount)` against the markets module (not the pool). `loadMarkets()` does **not** surface finalized binaries — query `listBinaryMarkets({ status: "Finalized" })` directly (`ec-core`'s `settledMarkets()` wraps this). A service that never sweeps has its balance stuck across dozens of resolved markets while its wallet reads near zero. Consensa's `executor` runs a claim-sweep loop every cycle for exactly this reason (see `docs/backend.md`).

Voided markets refund both sides at 0.5 — `executor` must redeem both the Up and Down balances in that case, not just the "winning" side (there isn't one).

## 6. Documented gotchas relevant to Consensa (from `dreamdex-bot-kit/docs/gotchas.md` — 22 total, most guarded by `packages/ec-core`; these are the ones with direct Consensa impact)

| # | Gotcha | Consensa's mitigation |
|---|---|---|
| 1 | `placeTakerOrderWithoutVault` was removed (June 2026 upgrade); only `placeOrder`/`placeBinaryOrder` work now | Use `ec-core`, which already targets the modern entry point — never copy an old example verbatim |
| 8 | A mined tx can still be a silent rejection (`success=false` doesn't revert) | `executor` simulates first (`eth_call`) and confirms an `OrderPlaced` log post-mining, per `ec-core`'s pattern |
| 11 | `loadMarkets()` skips finalized binaries | Claim-sweep loop uses `listBinaryMarkets({status:"Finalized"})` / `settledMarkets()` |
| 17 | Binary order prices scale to the **collateral's** decimals, not a fixed literal | Derive `priceOne` from `decimals()`, never hard-code; use `ec-core`'s quantize helpers |
| 18 | `placeOrder` (spot) is exported on a binary pool and will revert with no reason data | Always call `placeBinaryOrder`, never the spot `placeOrder`, on an Event Contract pool |
| 19 | Redemption pulls through the markets module, not the pool; needs an ERC-6909 operator grant | Use `ec-core`'s `redeem()` wrapper, which handles the grant unless `autoApprove:false` |
| 21 | The book freezes from expiry until the market is terminal; cancels revert `CloseNotCaptured` in that window | `executor` does not attempt to cancel/modify orders on a market past its expiry |
| 22 | Pools are beacon proxies — the live implementation can change under a pinned address | Resolve `implementation()` off the beacon before trusting a decoded revert/ABI against an old pin |

Full list: `../dreamdex-bot-kit/docs/gotchas.md` — read it in full before writing any code that touches `IBinaryPool` or `IBinaryMarketsModule` directly.

## 7. Open / unverified — do not assume

1. `fakeOracle`'s exact purpose (see §1) — ask before building demo mode around it.
2. The precise upstream price feed `oracleHub` itself sources from (as opposed to the well-confirmed lifecycle/void mechanics around it).
3. Whether any permissionless market-creation path exists.
4. The exact fee schedule in practice — `BinaryPoolParams` structurally carries maker/taker/settlement fee fields; whether they're currently zero on testnet/mainnet should be read live via `getBinaryPoolParams()`, not assumed from "zero fees" marketing copy.

## 8. References

- `../dreamdex-bot-kit/docs/event-contracts.md`, `gotchas.md`, `session-keys.md`, `architecture.md` — primary sources for this document
- `../ec-dreamdex-hackathon-template/solidity/src/IEventContracts.sol`, `typescript/src/{client,discover,lifecycle,redeem}.mjs` — primary sources for the interface listing and lifecycle example in §3
- `docs.dreamdex.io/developers/event-contracts` — official docs (referenced by both repos; verify against current content before relying on anything not already confirmed above)
