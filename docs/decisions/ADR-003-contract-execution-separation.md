# ADR-003: Keep ConsensusVoting separate from DreamDEX execution

## Status

Accepted. `ConsensusVoting.sol` holds no funds and never calls a DreamDEX contract. `services/executor` is the only component that does.

## Context

`ConsensusVoting` could, in principle, call DreamDEX directly once a window resolves — emit the decision and place the order in the same transaction path. That would require the contract to hold or approve funds, which expands its attack surface for no corresponding benefit: the actual DreamDEX call (`placeBinaryOrder`, via `@dreamdex-bot-kit/ec-core`'s `placeLimit`) has to happen from a funded hot key regardless, since DreamDEX's fund/operator split-key scheme is confirmed to apply only to its spot-trading product, not to Event Contracts (see `docs/dreamdex.md`).

## Decision

`ConsensusVoting.sol`'s only output is an event (`Resolved(windowId, outcome, upVotes, downVotes)`). `services/executor` watches for that event (or polls window state), and — off-chain — decides to place the corresponding order via `ec-core`. After acting (or deliberately not acting), `executor` calls back into `recordExecution(windowId, dreamdexOrderId, dreamdexTxHash)` purely to write the outcome to the audit trail. `ConsensusVoting` never touches DreamDEX contracts, collateral, or the executor's key.

## Consequences

- The trust boundary (did three signers agree) and the execution boundary (did a trade actually happen) are enforced by different code, with different risk profiles. A bug in `executor` cannot corrupt a resolved vote; a bug in `ConsensusVoting` cannot move funds.
- `recordExecution` can only be called once per window (`AlreadyExecuted` guard) and only after resolution (`WindowNotResolved` guard) — it cannot be used to claim an execution that didn't happen or overwrite one that did, but a compromised executor key *can* call it with false order/tx data, corrupting the audit trail for that window without altering the vote outcome itself.
- Because the executor signs directly with a single funded key (no on-chain custody separation on the Event Contracts path), that key is a real, uncapped-by-the-protocol financial exposure up to whatever balance it holds. The only mitigation today is keeping that balance small by policy — see `docs/security.md`.
