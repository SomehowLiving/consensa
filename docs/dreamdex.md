# DreamDEX integration reference

## Purpose

This document establishes what's actually true about DreamDEX Event Contracts, as verified directly against source, and separates that from what's assumed or still open. It exists so that Consensa's services are built against confirmed contract/SDK behavior, not against marketing copy or a hand-retyped guess at an interface.

Claims below are verified against `dreamdex-bot-kit` and `ec-dreamdex-hackathon-template` source (cloned as sibling directories to this repo, at `../dreamdex-bot-kit` and `../ec-dreamdex-hackathon-template`), against `docs.dreamdex.io`, or against on-chain state directly. Anything not verified against one of those is listed in [Known gaps](#known-gaps).

## Verified / Assumed / Unknown

| Claim | Status | Source |
|---|---|---|
| Event Contracts are fully collateralized, fixed-payout binary Up/Down markets on BTC/ETH; not leveraged | Verified | `IBinaryMarket`, hackathon template's `redeem.mjs` |
| Market lifecycle: `Listed -> Trading -> Locked -> Settling -> Resolved -> Voided` | Verified | `IBinaryMarket` / `redeem.mjs` |
| Confirmed live windows: 15-minute and 1-hour on mainnet; 5-minute and 10-minute observed on testnet | Verified | direct observation of live/testnet windows |
| Collateral is USDso on mainnet (18 decimals), tUSDC on testnet (6 decimals) | Verified | on-chain reads; never hard-code a decimals assumption |
| `settlementWindow()` is 300s on live markets | Verified, but read live — don't hard-code | on-chain read |
| An unanswered oracle after `settlementWindow()` lets anyone call `voidExpired()`, refunding both sides at 0.5 | Verified | `payoutNumerators()` behavior on a voided market |
| `oracleHub` address on Shannon testnet: `0xe40db387cC98601Dd11bd634fF2f3AD5686dE32b` | Verified | `packages/ec-core/src/addresses.ts` |
| `fakeOracle`'s exact purpose (suspected testnet-only deterministic settlement control) | Unknown | not confirmed anywhere in source; Consensa doesn't depend on it |
| Whether any permissionless market-creation path exists | Unknown | no documented flow found; market set looks platform-curated (two assets, few windows) |
| `IEventContracts.sol` interface (`placeBinaryOrder`, `redeem`, `getBinaryPoolParams`, etc.) | Verified | copied verbatim from `ec-dreamdex-hackathon-template/solidity/src/IEventContracts.sol`, re-verified against source, never retyped from memory |
| DreamDEX's operator/split-key model (`OperatorPermissionsRegistry`, `placeOrderFor`) exists only for spot trading (`@dreamdex-bot-kit/core`) and is absent from `@dreamdex-bot-kit/ec-core` | Verified | direct grep of `ec-core` for those symbols returns nothing |
| `ec-core`'s `placeLimit()` signs and sends Event Contract orders directly with `PRIVATE_KEY`, no owner/operator indirection | Verified | `packages/ec-core/src/orders.ts` |
| `operatorId` in `redeem()`/`operatorOf()` is an unrelated concept from the signing-authority split (naming collision only) | Verified | source read |
| Settled positions sit as ERC-6909 balances until pulled via `redeem()` against the markets module, not the pool | Verified | `dreamdex-bot-kit/docs/gotchas.md`, `ec-core` source |
| `loadMarkets()` does not surface finalized binaries | Verified | `dreamdex-bot-kit/docs/gotchas.md` #11 |
| 22 documented integration gotchas exist, most guarded by `packages/ec-core` | Verified | `dreamdex-bot-kit/docs/gotchas.md` |
| Whether `BinaryPoolParams`' maker/taker/settlement fees are currently zero in practice | Unknown | field exists structurally; must be read live via `getBinaryPoolParams()`, not assumed from marketing copy |
| The precise upstream price feed `oracleHub` itself sources from | Unknown | lifecycle/void mechanics around `oracleHub` are confirmed; its own upstream source is not |

## Interfaces

### Two official integration paths — and which one Consensa uses

| Path | Package | Used by | Notes |
|---|---|---|---|
| High-level SDK | `@somnia-chain/markets-sdk` | `ec-dreamdex-hackathon-template` | `SomniaMarkets` class, `ex.trader.*` (placeOrder, mintSet, redeem, cancelOrder), `ex.client.*` (getMarketOnchain, getOutcomeBalance). Simpler; no built-in operator/split-key support observed in the template's usage. |
| Low-level core | `@dreamdex-bot-kit/ec-core` | `dreamdex-bot-kit` strategies (`ec-starter`, `ec-maker`, `ec-oracle-follow`, `ec-settlement`, etc.) | Wraps the raw ABI (`placeBinaryOrder`, `redeem` via the markets module), includes the operator/split-key model, the claim-sweep pattern (`maybeClaim`), and guards for the documented gotchas. |

Consensa's `executor` service uses `@dreamdex-bot-kit/ec-core`. The operator/split-key model — fund key never touches the running service; hot key can trade but never withdraw — is core to Consensa's security story, and it's only documented/available on this path. The high-level SDK's `mintSet` primitive (1 collateral → 1 Up + 1 Down token) and `probabilityToPrice()` helper are useful references for understanding mechanics but are not the primary integration surface.

### Confirmed contract interface

Adapted from `ec-dreamdex-hackathon-template/solidity/src/IEventContracts.sol`:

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

### Key model for execution

DreamDEX has a real operator/split-key model (fund key + hot operator key, `OperatorPermissionsRegistry`, `placeOrderFor`/`cancelOrderFor`), but it lives only in `@dreamdex-bot-kit/core` — the **spot** trading package. Event Contract orders instead go through `ec-core`'s `placeLimit()`, which signs and sends directly with whatever `PRIVATE_KEY` is loaded via `createExchange({ withSigner: true })`. There is no owner/operator indirection and no on-chain custody separation on this specific path.

For Consensa, this means `executor` runs with a single hot key (`EXECUTOR_KEY`/`PRIVATE_KEY`) that both signs Event Contract orders directly and holds the collateral it trades with. There is no DreamDEX-enforced on-chain guarantee limiting what that key can do if compromised. See `docs/security.md` for the operational mitigation and `docs/contracts.md#security-boundaries` for how this bounds `executor`'s trust relationship with `ConsensusVoting`.

### Redemption — pull, not push

Winnings are claimed, not received. A settled position sits as an ERC-6909 outcome-token balance until someone calls `redeem(operatorId, venueId, marketId, outcomeIdx, amount)` against the markets module (not the pool). `loadMarkets()` does not surface finalized binaries — query `listBinaryMarkets({ status: "Finalized" })` directly (`ec-core`'s `settledMarkets()` wraps this). A service that never sweeps has its balance stuck across dozens of resolved markets while its wallet reads near zero. Consensa's `executor` runs a claim-sweep loop every cycle for exactly this reason (see `docs/backend.md`).

Voided markets refund both sides at 0.5 — `executor` must redeem both the Up and Down balances in that case, since there isn't a "winning" side.

### Gotchas with direct Consensa impact

From `dreamdex-bot-kit/docs/gotchas.md` (22 total, most guarded by `packages/ec-core`); these are the ones with direct Consensa impact:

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

## Configuration

- Collateral: **USDso** on mainnet (18 decimals), **tUSDC** on testnet (6 decimals). Never hard-code a decimals assumption — read it from the contract or SDK.
- `oracleHub` on Shannon testnet: `0xe40db387cC98601Dd11bd634fF2f3AD5686dE32b` (`packages/ec-core/src/addresses.ts`).
- Packages: `@dreamdex-bot-kit/ec-core` (used by `executor`), `@somnia-chain/markets-sdk` (reference only, not the primary integration surface).
- Interface source of truth in this repo: `contracts/src/IEventContracts.sol`.

## Known gaps

1. `fakeOracle`'s exact purpose — confirm directly with DreamDEX before relying on it for anything settlement-critical. Consensa doesn't currently depend on it; `apps/web`'s demo mode (`lib/demo/loader.ts`) replays recorded real windows instead of forcing settlement.
2. The precise upstream price feed `oracleHub` itself sources from.
3. Whether any permissionless market-creation path exists.
4. The exact fee schedule in practice — read live via `getBinaryPoolParams()`, not assumed from "zero fees" marketing copy.

## References

- `../dreamdex-bot-kit/docs/event-contracts.md`, `gotchas.md`, `session-keys.md`, `architecture.md` — primary sources for this document.
- `../ec-dreamdex-hackathon-template/solidity/src/IEventContracts.sol`, `typescript/src/{client,discover,lifecycle,redeem}.mjs` — primary sources for the interface listing and lifecycle example above.
- `docs.dreamdex.io/developers/event-contracts` — official docs (referenced by both repos; verify against current content before relying on anything not already confirmed above).
