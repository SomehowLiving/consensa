# Competition research (archived)

The detailed market/competitor research document from the hackathon's planning phase (`HACKATHON-STRATEGY.md`) no longer exists in this repository and was never committed to git history — it isn't recoverable, and this file does not attempt to reconstruct it from memory. What follows is the residual, verifiable evidence of that research: the scope decisions it produced, which are real and did shape the build.

## Scope explicitly considered and rejected

Recorded at submission time as the authoritative kill list — do not build these, they were deliberate cuts, not omissions:

- Multi-asset support beyond BTC (ETH only as a stretch goal, never core scope).
- A general strategy marketplace or multi-strategy allocator.
- A mobile app or native wallet.
- A custom oracle or price feed — use what DreamDEX/Somnia already provide.
- Options or structured-product legs on top of Event Contracts.
- Any wallet-connect flow requiring more than one step before the dashboard's first useful view.
- A relational database (see `docs/database.md` and ADR-004 for the reasoning, which stands independent of this list).

## Open note

One item recorded in the original build log described a rejected direction as "the field's #3 finalist idea" (a volatility/structured-product layer) without further detail on what that comparison was based on. That detail did not survive into any file that still exists, and is not restated here as a verified claim — it's mentioned only so the gap is visible rather than silently dropped.
