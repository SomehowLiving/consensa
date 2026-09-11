# Demo plan (archived)

The live-demo plan from the hackathon submission. Kept for project history — the dashboard and demo mode it describes are real and still in the codebase (`apps/web`, `?demo=1` query param), but this file itself is not maintained as current documentation.

## Goal

Show a live decision cycle without the demo depending on a natural signal disagreement happening to occur in the room during the demo window.

## What shipped

- `apps/web`: dashboard (window countdown, 3 signal cards, consensus badge, position ticket, audit log) reading on-chain state on a fast poll — no Data Streams dependency (see `docs/somnia.md` on why that path wasn't used).
- An audit trail page per decision: raw signal outputs, vote tally, tx hash, settlement result.
- Demo mode: a recorded, replayable window (real historical price action, real signal outputs, replayed against the actual deployed contract) via `?demo=1&scenario=<name>`, so a demo doesn't depend on a natural disagreement occurring live, plus scenario selection for a window where the quant and AI signals are known to diverge.

## Open item at submission time

Whether `dreamdex-bot-kit`'s `fakeOracle` address was a real settlement-control path worth wiring into demo mode instead of (or alongside) the recorded-replay approach — this was never confirmed either way; see the open-questions note in `docs/dreamdex.md`.

## Acceptance criteria at submission time

The full demo script ran start to finish, twice in a row, without a human fixing anything mid-run, driven by headless Chromium against the live deployed contract — not just typechecked. See `docs/archive/hackathon/submission-notes.md`'s Phase 3 entry for what that run actually found and fixed.
