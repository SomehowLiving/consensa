# AI Signal Services

This document covers `services/signal-ai-a` and `services/signal-ai-b` — the two LLM-driven legs of Consensa's 3-signal consensus. Read `docs/backend.md` first for the shared architecture (loop shape, windowId convention, failure handling) both services follow; this document covers what's specific to them: why two AI signals rather than one or three, the LLM input/output contract, how determinism is (and isn't) achieved, and provider/cost choices.

## Purpose

Each service owns computing one independent Up/Down vote for the current BTC window via its own LLM call, and committing/revealing that vote against `ConsensusVoting` with its own signer key (`SIGNER_AI_A_KEY` / `SIGNER_AI_B_KEY`). Neither owns window discovery logic beyond its own copy of `window.ts` (duplicated by design, not shared — see below), neither owns trading (that's `executor`'s job, `docs/backend.md`), and neither can see the other's vote — or `signal-quant`'s — before committing its own, by construction of the commit-reveal scheme (`docs/contracts.md`).

An earlier design considered running **the same model, three times, from one backend**, with fixed seed/temperature, and posting all three outputs on-chain as if independent. Two problems ruled that out: (1) nothing stops the one operator running all three "nodes" from fabricating agreement or disagreement — there's no cryptographic or process-level independence, just a claim; (2) identical model + identical input + temperature 0 produces identical output, by construction, every time — genuine disagreement becomes structurally impossible except as a bug.

The design used instead: **three methodologically distinct signals**, not three copies of one. `signal-quant` (`docs/backend.md`) is a deterministic formula, reused verbatim from the sponsor's own `ec-oracle-follow` strategy. `signal-ai-a` and `signal-ai-b` are two independent LLM reads, deliberately given **opposing analytical stances** — momentum vs. mean-reversion (below) — so that a genuine, informative disagreement is a real possibility, not staged theater.

This is not a hypothetical property: window `0x…18075` on Shannon testnet resolved with `signal-quant` voting Up and both `signal-ai-a` and `signal-ai-b` independently voting Down — a real 1-Up/2-Down split, correctly tallied and traded on the majority. See the repository root `README.md` for the transaction record.

## Runtime behavior

Both services follow the shared signal-service loop described in `docs/backend.md` (attempt pending reveals, sample spot, find the current window, compute a vote, commit). The methodology-specific step is "compute a vote": each service builds a `ModelContext` from the current window and spot history, calls its LLM, and passes the raw response through `parseDirectionalCall`.

The two methodologies:

| | `signal-ai-a` | `signal-ai-b` |
|---|---|---|
| Stance | Momentum / trend-following — weights recent price momentum heavily, expects it to persist over the window | Mean-reversion — skeptical of momentum persisting, treats a large recent move as evidence *for* reverting toward the reference level |
| Code default (`config.ts` schema default / `.env.example`) | OpenAI's own endpoint (`https://api.openai.com/v1`), model `gpt-4o-mini` | Groq (`https://api.groq.com/openai/v1`), model `openai/gpt-oss-20b` |
| Configuration used in the live Shannon-testnet deployment | OpenRouter (`https://openrouter.ai/api/v1`), model `openai/gpt-4o-mini` | Groq (`https://api.groq.com/openai/v1`), model `openai/gpt-oss-20b` |
| System prompt | `services/signal-ai-a/src/model.ts` | `services/signal-ai-b/src/model.ts` |

Both are legitimate, real trading philosophies used on real desks — the split isn't arbitrary or gamed to force disagreement; it's chosen so that when the two do disagree, it reflects an honest difference of view about the same data, which is exactly the property the system's live-disagreement behavior depends on being real.

Using a different default *provider*, not just a different prompt, further reduces the chance of correlated model-specific bias or failure mode between the two — pointing both at the same underlying model with only the prompt differing would still leave open "maybe they just always agree because it's the same model underneath." Operators are free to reconfigure either `AI_A_*`/`AI_B_*` env var set to any OpenAI-compatible endpoint; what matters is that they end up different in deployment, not which two specifically.

`signal-ai-b`'s model default has changed once already for a concrete, live-verified reason (`services/signal-ai-b/src/config.ts`): the original default, `llama-3.3-70b-versatile`, no longer exists on Groq's API (confirmed by a live `404 model_not_found`). Two replacements were tried and rejected before landing on the current default — `openai/gpt-oss-120b` and `groq/compound-mini` both refused the prediction task outright ("I can't help with that"), which `parseDirectionalCall` correctly parsed as a null vote rather than crashing (a real, working instance of the fail-closed path in "Failure behavior" below). `openai/gpt-oss-20b` is the one that actually engages with the task, confirmed with a real call, and is the current default. Provider model lineups drift; re-verify against Groq's `/models` endpoint before trusting this indefinitely.

## Interfaces

### Input: `ModelContext`

Both services build the same shape (`services/signal-ai-a/src/model.ts`, `services/signal-ai-b/src/model.ts`) from the current window and local spot history:

```ts
interface ModelContext {
  spot: number;
  recentReturnPct: number;       // e.g. 0.0012 = +0.12% over the momentum window
  realizedVolPct: number | null;
  referencePrice: number | null;
  referenceKind: "strike" | "opening" | null;
  timeToExpiryMinutes: number | null;
  asset: "BTC";
}
```

This is serialized into a plain-text user prompt (spot, recent return, realized volatility, reference level and kind, time to expiry) alongside a system prompt fixing the analytical stance (momentum for ai-a, mean-reversion for ai-b) and the required response shape. Both prompts end with the same question: "Will settlement price be Up or Down relative to the reference?"

### LLM call

`callChatCompletion` (`packages/shared/src/llm.ts`) posts to `{baseUrl}/chat/completions` in the standard OpenAI chat-completions shape (`model`, `temperature`, `seed`, a `system` and a `user` message), with a 15s timeout by default. It retries once on a 5xx/network failure; a 4xx is treated as a config error and never retried.

### Output contract: raw response to Up/Down/no-vote

Both services require a strict JSON response from the model:

```json
{"vote": "Up" | "Down", "confidence": number 0-1, "rationale": string}
```

`parseDirectionalCall` (`packages/shared/src/llm.ts`) tolerates a fenced code block (some providers wrap JSON in ```` ```json ```` even when told not to), lowercases and validates `vote` against `"up"`/`"down"`, clamps `confidence` to `0–1` (defaulting to `0.5` if missing/invalid), and truncates `rationale` to 500 characters (defaulting to `""` if missing). Any response that doesn't strictly parse — invalid JSON, missing/invalid `vote`, non-string `rationale` — returns `null`. The calling service treats a `null` result exactly like an abstention: no commit that cycle, never a guessed vote.

## Configuration

`signal-ai-a`: `AI_A_BASE_URL` (default `https://api.openai.com/v1`), `AI_A_API_KEY` (required, non-empty), `AI_A_MODEL` (default `gpt-4o-mini`), plus its own spot-history knobs `AI_A_MOMENTUM_WINDOW_MS` (default `60000`), `AI_A_VOL_WINDOW_MS` (default `600000`), `AI_A_MAX_SPOT_AGE_MS` (default `15000`).

`signal-ai-b`: `AI_B_BASE_URL` (default `https://api.groq.com/openai/v1`), `AI_B_API_KEY` (required, non-empty), `AI_B_MODEL` (default `openai/gpt-oss-20b`), plus `AI_B_MOMENTUM_WINDOW_MS` (default `60000`), `AI_B_VOL_WINDOW_MS` (default `600000`), `AI_B_MAX_SPOT_AGE_MS` (default `15000`).

Both also take the shared signal-service env vars documented in `docs/backend.md` (`NETWORK`, `RPC_URL`, `CONSENSUS_VOTING_ADDRESS`, `VENUE_ID`, `PRICE_FEED_URL`, `POLL_INTERVAL_MS`, `STATE_FILE`, and their own `SIGNER_AI_A_KEY`/`SIGNER_AI_B_KEY`). Neither reads `PRIVATE_KEY`, `DRY_RUN`, `OWNER_ADDRESS`, or `OPERATOR_ID` — those are `ec-core`'s own DreamDEX-trading env vars, irrelevant here since neither service trades.

Config loading is fail-fast: a missing `AI_A_API_KEY`/`AI_B_API_KEY` or malformed var throws at startup via the zod schema (`loadSignalAiAConfig`/`loadSignalAiBConfig`), before the service ever enters its poll loop.

## Failure behavior

A malformed or refused LLM response is never guessed at — it is always treated as no vote for that cycle:

| Failure | Behavior |
|---|---|
| API key missing/invalid | Fails at config load (zod schema requires `AI_A_API_KEY`/`AI_B_API_KEY` non-empty) — the service refuses to start rather than running and silently never voting |
| Provider returns 5xx / network error | One retry (`callChatCompletion`), then the cycle logs the failure and casts no vote |
| Provider returns 4xx (bad request/auth) | No retry — treated as a config error, logged, no vote this cycle (retrying a bad API key wastes the whole timeout budget for no benefit) |
| Response isn't valid JSON / missing required fields | `parseDirectionalCall` returns `null`, treated as "sit this cycle out" |
| Model refuses the task outright (e.g. "I can't help with that") | Same as above — `parseDirectionalCall` returns `null` on the unparseable response; observed live with two candidate Groq models before settling on the current default |

None of these require manual intervention on their own — a no-vote cycle is a normal, handled outcome (`ConsensusVoting` treats a non-revealing signer as an abstention, `docs/contracts.md`). Manual intervention is needed only if a service fails to start at all (bad API key) or if a provider's model lineup drifts enough that the configured model consistently refuses the task, as happened once already with `signal-ai-b`'s original Groq default.

## Security boundaries

LLM responses are untrusted input, no different in kind from any other external API response — see `docs/security.md`. `parseDirectionalCall` is the sole trust boundary between "what a third-party API returned" and "what gets committed on-chain"; it fails closed by construction (returns `null`, never a best-guess vote) on anything that doesn't strictly match the expected shape.

Each service's API key grants no on-chain authority by itself — it only authorizes LLM calls to that provider. On-chain authority comes solely from `SIGNER_AI_A_KEY`/`SIGNER_AI_B_KEY`, which are unrelated to the LLM API keys and never derived from or transmitted alongside them. A compromised LLM API key lets an attacker run up billing or see prompt contents; it does not by itself let them cast a vote, since the commit/reveal calls are signed separately.

## Operations

Run each service directly (see `services/signal-ai-a/package.json` / `services/signal-ai-b/package.json`) with its own `.env` populated with a working API key. Logs go to stdout with a `[signal-ai-a]`/`[signal-ai-b]` prefix and ISO timestamp — see `docs/backend.md` for the shared observability model (no metrics pipeline, on-chain events are the audit trail).

To diagnose a service that's stopped voting: check its stdout for the failure logged that cycle (config error, LLM error, or a `null` from `parseDirectionalCall`), and separately check the configured provider's own status/model-availability page if the failure looks provider-side rather than input-side (as happened with Groq's lineup change, above).

## Verification

No automated tests exist yet for this layer (see `docs/backend.md` and `docs/testing.md` for the layer-wide gap). Behavior has been verified by running both services live against Shannon testnet, including the genuine disagreement in window `0x…18075` (above).

Both services call the LLM at `temperature: 0` (`packages/shared/src/llm.ts`, `callChatCompletion`), and a `seed` can optionally be set. This is about **reproducibility of a given node's own output**, not about making the three nodes agree — those are different properties, and conflating them was the flaw in the single-model design ruled out in "Purpose" above. Be precise about what temperature/seed do and don't guarantee here: even at temperature 0 with a seed set, most providers do not guarantee bit-identical output across calls — server-side batching, model updates, and non-deterministic kernels can all introduce drift. This is fundamentally different from `signal-quant`'s determinism, which is exact by construction (`docs/backend.md`): the same math on the same inputs always produces the same output, with no server-side variability possible. An AI signal's determinism is best-effort reproducibility for audit purposes, not a guarantee — and the system does not depend on it being one. What it depends on is a much weaker, already-true property: whatever a node actually revealed is exactly what it committed to, checked by hash (`ConsensusVoting.reveal`'s `CommitmentMismatch` guard) — which holds regardless of whether the LLM call itself is perfectly reproducible, because the commitment is made *after* the model call returns, not before.

## Limits

Neither service's accuracy is claimed to be optimal — the point of running two independent LLM reads is a decision that is reproducible-enough-for-audit, cross-checked, and falsifiable via the commit-reveal mechanism, not one that is individually the most accurate model available. Defaults (`gpt-4o-mini`, `openai/gpt-oss-20b`) were chosen for low per-call cost and wide availability on a free/low-tier API key, appropriate for a service polling every `POLL_INTERVAL_MS` (default 10s) during active windows. No cost monitoring or per-service budget cap exists yet. See `docs/roadmap.md` for candidate future work, including a unit test for `parseDirectionalCall`'s malformed-input handling — the highest-value test to add first for this layer, since it's the one piece with real adversarial-input exposure and no chain-level backstop of its own (the commit-reveal scheme protects against a bad *actor*, not a malformed *input* producing a bad but honestly-submitted vote).
