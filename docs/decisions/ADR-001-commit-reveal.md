# ADR-001: Use commit-reveal voting to prevent vote copying

## Status

Accepted. Implemented in `contracts/src/ConsensusVoting.sol`.

## Context

Consensa requires three independent signals to agree before a trade fires. "Independent" is only a real property if it's enforced, not assumed. An earlier design had one backend run a single model three times and post all three outputs on-chain as if they were separate votes. That has two fatal problems:

1. Nothing stops the one party controlling all three postings from fabricating agreement or disagreement — there's no cryptographic or process-level separation, just a claim.
2. If votes are posted in the open as they're decided, a signal computed later can simply read an earlier one and copy it. Agreement produced that way proves nothing about independent judgment.

## Decision

Each signer submits a hash of its vote first (`commit`), before any vote content is visible on-chain. Only once every signer has committed — or the commit deadline passes — can votes be revealed (`reveal`), and reveal validates the disclosed `(vote, salt)` against the stored hash. No signer can see another's vote before its own commitment is locked in.

## Consequences

- Agreement or disagreement observed after reveal is a fact about independent computation, not a fact about copying.
- The contract must run two phases per window (commit, then reveal) instead of one, with two deadlines (`commitDeadline`, `revealDeadline`) tracked per window.
- A signer that commits but never reveals must be handled explicitly — see ADR-002 for how a non-responding signer is treated as an abstention rather than a blocker.
- This says nothing about who operates the three signer keys — see `docs/security.md` for that separate assumption.
