// Provider-agnostic chat-completion helper, shared by signal-ai-a and
// signal-ai-b for the HTTP plumbing only (auth header, retry-once,
// strict-JSON parsing). This is NOT where the two services' independence
// comes from — see docs/ai-agents.md: what makes them genuinely distinct
// methodologies is each service's own model.ts (its prompt, its choice of
// provider/model, how it interprets the response), which is intentionally
// NOT shared. Sharing this file only avoids duplicating fetch/retry
// boilerplate that carries no methodology-specific judgment.
//
// Deliberately supports any OpenAI-compatible `/chat/completions` endpoint
// (OpenAI itself, and most alternative providers — Groq, Together, Fireworks,
// DeepSeek, etc. — expose the same request/response shape), so the two AI
// signal services can be pointed at genuinely different vendors via env vars
// alone, with no per-vendor SDK dependency.

export interface ChatCompletionRequest {
  baseUrl: string;
  apiKey: string;
  /// A second key for the same provider, tried once if `apiKey` fails with
  /// an auth/quota/rate-limit status (401/402/403/429) — those are the
  /// status codes that mean "this key specifically can't be used right now,"
  /// not "the request was malformed." Never retried for other 4xx statuses,
  /// since those indicate a real request/config error a different key can't
  /// fix. Optional — omit to keep the previous single-key, fail-closed
  /// behavior exactly as it was.
  fallbackApiKey?: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  /// 0 for maximum determinism where the provider honors it. Not every
  /// provider guarantees bit-identical output at temperature 0 — see
  /// docs/ai-agents.md's "Determinism and its limits" for why this service
  /// treats determinism as "best-effort reproducibility for audit," not as
  /// a cryptographic guarantee, unlike the on-chain commit-reveal mechanism
  /// itself (which needs no such assumption from the model at all).
  temperature?: number;
  seed?: number;
  timeoutMs?: number;
  /** The directional JSON contract is tiny; avoid model-default large outputs. */
  maxTokens?: number;
}

export class LlmCallError extends Error {}

/// Calls the endpoint once, retries once on a transient (5xx/network) failure,
/// and returns the raw assistant message content. Never retries on a 4xx
/// (bad request/auth) — that's a config error, not a transient fault, and
/// retrying it would just waste the timeout budget before failing closed.
/// Status codes that mean "this specific key can't be used right now"
/// (bad/expired key, out of credits, rate/quota limit) as opposed to "the
/// request itself was malformed" — only these are worth retrying with a
/// different key. A 400 (bad request) or 404 (unknown model), for example,
/// would fail identically on any key, so those are never retried here.
const KEY_SPECIFIC_STATUSES = new Set([401, 402, 403, 429]);

export async function callChatCompletion(req: ChatCompletionRequest): Promise<string> {
  const attempt = async (apiKey: string): Promise<string> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), req.timeoutMs ?? 15_000);
    try {
      const res = await fetch(`${req.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: req.model,
          max_tokens: req.maxTokens ?? 128,
          temperature: req.temperature ?? 0,
          seed: req.seed,
          messages: [
            { role: "system", content: req.systemPrompt },
            { role: "user", content: req.userPrompt },
          ],
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        const err = new LlmCallError(`LLM call failed: ${res.status} ${res.statusText} — ${body.slice(0, 300)}`);
        (err as LlmCallError & { status?: number }).status = res.status;
        throw err;
      }

      const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const content = json.choices?.[0]?.message?.content;
      if (!content) throw new LlmCallError("LLM response had no message content");
      return content;
    } finally {
      clearTimeout(timeout);
    }
  };

  // One retry for a transient network/5xx failure on a given key, then fail
  // closed on that key — unchanged from the original single-key behavior.
  const withOneRetry = async (apiKey: string): Promise<string> => {
    try {
      return await attempt(apiKey);
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status !== undefined && status < 500) throw e; // config error — don't retry
      return attempt(apiKey);
    }
  };

  try {
    return await withOneRetry(req.apiKey);
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status !== undefined && KEY_SPECIFIC_STATUSES.has(status) && req.fallbackApiKey && req.fallbackApiKey !== req.apiKey) {
      console.warn(`[llm] primary API key failed with ${status}; retrying once with fallback key`);
      return withOneRetry(req.fallbackApiKey);
    }
    throw e;
  }
}

export interface DirectionalCall {
  vote: "Up" | "Down";
  confidence: number; // 0-1
  rationale: string;
}

/// Strict parse of the model's response. Returns null (never throws, never
/// guesses) on anything malformed — a signal service must fail closed on an
/// unparseable response, not fabricate a vote. See docs/security.md
/// "untrusted input handling": an LLM response is untrusted input like any
/// other external API response.
export function parseDirectionalCall(raw: string): DirectionalCall | null {
  let jsonText = raw.trim();
  // Tolerate a fenced code block, since some providers wrap JSON in ```json
  // even when explicitly asked not to.
  const fenced = jsonText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) jsonText = fenced[1]!.trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const obj = parsed as Record<string, unknown>;

  const voteRaw = typeof obj.vote === "string" ? obj.vote.trim().toLowerCase() : null;
  const vote = voteRaw === "up" ? "Up" : voteRaw === "down" ? "Down" : null;
  if (!vote) return null;

  const confidence = typeof obj.confidence === "number" && obj.confidence >= 0 && obj.confidence <= 1 ? obj.confidence : 0.5;
  const rationale = typeof obj.rationale === "string" ? obj.rationale.slice(0, 500) : "";

  return { vote, confidence, rationale };
}
