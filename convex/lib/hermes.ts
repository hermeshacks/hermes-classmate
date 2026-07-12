/**
 * Thin client for the internal Hermes LLM gateway.
 *
 * Hermes is OpenAI-compatible: POST {HERMES_BASE_URL}/v1/chat/completions with a
 * Bearer token. This module is the ONLY place that talks to the gateway — every
 * agent under convex/agents/* goes through `hermesJSON`, which forces a JSON
 * response and parses it. Callers own their own schema validation.
 *
 * Only usable from Convex *actions* (they can reach the network); queries and
 * mutations must never import this.
 */

export type HermesMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type HermesResult<T> = {
  ok: boolean;
  data?: T;
  raw?: string;
  latencyMs: number;
  model: string;
  error?: string;
};

function env(name: string, fallback?: string): string {
  const val = process.env[name] ?? fallback;
  if (val === undefined) {
    throw new Error(`Missing required env var ${name}`);
  }
  return val;
}

export function hermesModel(): string {
  return env("HERMES_MODEL", "claude-opus-4-8");
}

/**
 * Call Hermes and parse the reply as JSON. `now` is passed in by the caller
 * because Convex actions can use Date.now(), but we keep timing explicit so the
 * audit record is accurate even if the request throws.
 */
export async function hermesJSON<T = unknown>(
  messages: HermesMessage[],
  opts: { temperature?: number; maxTokens?: number } = {},
): Promise<HermesResult<T>> {
  const model = hermesModel();
  const start = Date.now();
  try {
    const res = await fetch(`${env("HERMES_BASE_URL")}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env("HERMES_API_KEY")}`,
      },
      body: JSON.stringify({
        model,
        temperature: opts.temperature ?? 0.4,
        max_tokens: opts.maxTokens ?? 2000,
        // Ask the gateway for a JSON object. Harmless if unsupported; the system
        // prompt also instructs JSON-only output.
        response_format: { type: "json_object" },
        messages,
      }),
    });

    const latencyMs = Date.now() - start;
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return {
        ok: false,
        latencyMs,
        model,
        error: `Hermes ${res.status}: ${body.slice(0, 500)}`,
      };
    }

    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = json.choices?.[0]?.message?.content ?? "";
    const parsed = extractJSON<T>(content);
    if (parsed === undefined) {
      return {
        ok: false,
        latencyMs,
        model,
        raw: content,
        error: "Hermes returned non-JSON content",
      };
    }
    return { ok: true, data: parsed, raw: content, latencyMs, model };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      model,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Call Hermes and return the raw text (used for skill.md authoring, which is
 * markdown, not JSON).
 */
export async function hermesText(
  messages: HermesMessage[],
  opts: { temperature?: number; maxTokens?: number } = {},
): Promise<HermesResult<string>> {
  const model = hermesModel();
  const start = Date.now();
  try {
    const res = await fetch(`${env("HERMES_BASE_URL")}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env("HERMES_API_KEY")}`,
      },
      body: JSON.stringify({
        model,
        temperature: opts.temperature ?? 0.5,
        max_tokens: opts.maxTokens ?? 1500,
        messages,
      }),
    });
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return {
        ok: false,
        latencyMs,
        model,
        error: `Hermes ${res.status}: ${body.slice(0, 500)}`,
      };
    }
    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = json.choices?.[0]?.message?.content ?? "";
    return { ok: true, data: content, raw: content, latencyMs, model };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      model,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Tolerantly pull a JSON value out of a model reply (handles ```json fences). */
function extractJSON<T>(text: string): T | undefined {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    // Last resort: grab the first {...} or [...] span.
    const span = candidate.match(/[{[][\s\S]*[}\]]/);
    if (!span) return undefined;
    try {
      return JSON.parse(span[0]) as T;
    } catch {
      return undefined;
    }
  }
}
