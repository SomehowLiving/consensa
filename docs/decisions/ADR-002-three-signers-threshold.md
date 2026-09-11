# ADR-002: Use exactly three configured signers and a 2-of-3 threshold

## Status

Accepted. Implemented in `contracts/src/ConsensusVoting.sol` (`address[3] public signers`, `uint8 public immutable threshold`).

## Context

A consensus mechanism needs a concrete number of participants and a concrete rule for what counts as agreement. Two designs were considered and rejected:

- **A single model, asked once.** Cannot disagree with itself; a wrong answer has no independent check.
- **The same model run N times with the same input.** With fixed seed/temperature, identical inputs produce identical outputs by construction — genuine disagreement is structurally impossible except as a bug, which makes "watch them sometimes disagree" either a lie or a fluke.

## Decision

Three signers, fixed at contract construction (`address[3] public signers`), each required to be a genuinely different computation method:

- `signal-quant` — a deterministic strike/momentum formula. Same inputs always produce the same answer; it cannot hallucinate, but it also cannot be persuaded — it's one fixed viewpoint.
- `signal-ai-a` / `signal-ai-b` — two independent LLM calls, different providers, instructed to argue opposite trading theses (momentum vs. mean-reversion), so a disagreement between them is a real difference in read, not noise from asking the same question twice.

Agreement requires a threshold of 2 of the 3 (`uint8 public immutable threshold`, default 2, configurable at deploy time up to 3). Unanimity is not required — a majority is enough, and a signer that never reveals is counted as an abstention rather than an implicit vote either way (see `ConsensusVoting._resolve`).

## Consequences

- Three is a fixed array size (`address[3]`), not an arbitrary N — growing the signer set is a new contract version, not a parameter change. This keeps gas cost small and constant regardless of window count, but means signer-set size is a deployment-time decision, not a runtime one.
- A single compromised or wrong signer cannot force an outcome — it's 1 of 3 against a 2-of-3 requirement.
- Two of three agreeing but the third dissenting is a valid, tradeable outcome, not treated as reduced confidence.
- This says nothing about whether the three signers are operated by unrelated parties — today they are not (see `docs/security.md`). The threshold enforces address-level independence (three distinct keys must each commit and reveal), not organizational independence.
