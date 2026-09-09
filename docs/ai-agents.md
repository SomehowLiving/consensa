# AI Signal Services

Status: living document, describing `services/signal-ai-a` and `services/signal-ai-b` — the two LLM-driven legs of Consensa's 3-signal consensus. Read `docs/backend.md` first for the shared architecture (loop shape, windowId convention, failure handling) both services follow; this document covers what's specific to them: why two AI signals rather than one or three, how determinism is (and isn't) achieved, provider/cost choices, and the exact fix for the flaw the Drill Test found in the original design.

## 1. Why two AI signals, not one — and not three identical ones

`HACKATHON-STRATEGY.md`'s Drill Test section documents the flaw this architecture specifically avoids: the original design ran **the same model, three times, from one backend**, with fixed seed/temperature, and posted all three outputs on-chain as if independent. Two fatal problems with that: (1) nothing stops the one operator running all three "nodes" from fabricating agreement or disagreement — there's no cryptographic or process-level independence, just a claim; (2) identical model + identical input + temperature 0 produces identical output, by construction, every time — genuine disagreement becomes structurally impossible except as a bug, which makes the entire "watch them sometimes disagree" trust story either a lie or a fluke.

The fix implemented here: **three methodologically distinct signals**, not three copies of one. `signal-quant` (`docs/backend.md` §1) is a deterministic formula, reused verbatim from the sponsor's own `ec-oracle-follow` strategy. `signal-ai-a` and `signal-ai-b` are two independent LLM reads, deliberately given **opposing analytical stances** — momentum vs. mean-reversion (§2 below) — so that a genuine, informative disagreement is a real possibility, not staged theater. Each is its own OS process with its own signer key (`SIGNER_AI_A_KEY` / `SIGNER_AI_B_KEY`), submitted through `ConsensusVoting`'s commit-then-reveal scheme (`docs/contracts.md` §2), so neither can see the other's — or the quant leg's — vote before committing its own.

## 2. The two methodologies

| | `signal-ai-a` | `signal-ai-b` |
|---|---|---|
| Stance | Momentum / trend-following — weights recent price momentum heavily, expects it to persist over the window | Mean-reversion — skeptical of momentum persisting, treats a large recent move as evidence *for* reverting toward the reference level |
| Default provider | OpenAI (`api.openai.com/v1`, `gpt-4o-mini`) | Groq (`api.groq.com/openai/v1`, `llama-3.3-70b-versatile`) — a different vendor by default, not just a different prompt |
| System prompt | `services/signal-ai-a/src/model.ts` | `services/signal-ai-b/src/model.ts` |

Both are legitimate, real trading philosophies used on real desks — the split isn't arbitrary or gamed to force disagreement; it's chosen so that when the two do disagree, it reflects an honest difference of view about the same data, which is exactly the property the killer feature (`HACKATHON-STRATEGY.md`'s "live disagreement view") depends on being real.

Using a different default *provider*, not just a different prompt, further reduces the chance of correlated model-specific bias or failure mode between the two — pointing both at the same underlying model with only the prompt differing would still leave open "maybe they just always agree because it's the same model underneath." Operators are free to reconfigure either `AI_A_*`/`AI_B_*` env var set to any OpenAI-compatible endpoint; what matters is that they end up different in deployment, not which two specifically.

## 3. Determinism and its limits

Both services call the LLM at `temperature: 0` (`packages/shared/src/llm.ts`, `callChatCompletion`). This is about **reproducibility of a given node's own output**, not about making the three nodes agree — see `docs/backend.md`/`docs/contracts.md` for that distinction, which the original flawed design conflated. Even at temperature 0, most providers do not guarantee bit-identical output across calls (server-side batching, model updates, and non-deterministic kernels can all introduce drift) — this system does not depend on that guarantee. What it depends on is a much weaker, already-true property: whatever a node actually revealed is exactly what it committed to, checked by hash (`ConsensusVoting.reveal`'s `CommitmentMismatch` guard) — which holds regardless of whether the LLM call itself is perfectly reproducible, because the commitment is made *after* the model call returns, not before.

## 4. Prompt design and output contract

Both services require a strict JSON response — `{"vote": "Up" | "Down", "confidence": number 0-1, "rationale": string}` — and `parseDirectionalCall` (`packages/shared/src/llm.ts`) tolerates a fenced code block (some providers wrap JSON in ```` ```json ```` even when told not to) but otherwise rejects anything that doesn't parse cleanly: missing/invalid `vote`, out-of-range `confidence`, non-string `rationale`. A response that fails this check returns `null` — the calling service treats that exactly like an abstention (no commit that cycle), never as license to guess. See `docs/security.md` §3 for the full untrusted-input-handling requirement this satisfies.

## 5. Provider choice and cost

Defaults (`gpt-4o-mini`, `llama-3.3-70b-versatile`) were chosen for low per-call cost and wide availability on a free/low-tier API key, appropriate for a service polling every `POLL_INTERVAL_MS` (default 10s) during active windows. Neither is claimed to be the most accurate model available — accuracy of the underlying trading call is explicitly not the point of this system (see `HACKATHON-STRATEGY.md`: "not 'sound smart' — produce a decision that is reproducible, cross-checked, and falsifiable"). No cost monitoring or budget cap is implemented yet — a Phase 2+ operational concern, not a hackathon-blocking one given the small number of windows a demo will actually run.

## 6. Failure modes specific to this layer

Covered generally in `docs/backend.md` §7; specific to the LLM call itself:

| Failure | Behavior |
|---|---|
| API key missing/invalid | Fails at config load (`loadSignalAiAConfig`/`loadSignalAiBConfig`, zod schema requires `AI_A_API_KEY`/`AI_B_API_KEY` non-empty) — the service refuses to start rather than running and silently never voting |
| Provider returns 5xx / network error | One retry (`callChatCompletion`), then the cycle logs the failure and casts no vote |
| Provider returns 4xx (bad request/auth) | No retry — treated as a config error, logged, no vote this cycle (retrying a bad API key wastes the whole timeout budget for no benefit) |
| Response isn't valid JSON / missing required fields | `parseDirectionalCall` returns `null`, treated as "sit this cycle out" |

## 7. Testing strategy

Not yet tested (see `docs/backend.md` §8 and `docs/testing.md` for the layer-wide gap). The highest-value test to add first, per `docs/backend.md`: a unit test for `parseDirectionalCall` covering valid JSON, fenced JSON, missing fields, out-of-range confidence, and non-JSON garbage — this is the one piece of this layer with real adversarial-input exposure (§4) and no chain-level backstop of its own (the commit-reveal scheme protects against a bad *actor*, not a malformed *input* producing a bad but honestly-submitted vote).

## 8. Observability, scalability, integration points, future extension points

See `docs/backend.md` §§9–12 — identical for this layer; not restated here to avoid drift between two copies of the same content.
