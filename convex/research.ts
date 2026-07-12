/**
 * Linkup web-search enrichment — pulls real-world context/examples for a concept
 * (e.g. "where are simple equations used in real life?") that a teacher can drop
 * into a lesson.
 *
 * Uses Linkup's REST API directly via fetch. (The `linkup-sdk` package pulls an
 * optional `@x402/core` dependency that breaks Convex's bundler, so we skip it.)
 *
 * Env: LINKUP_API_KEY
 */
import { action } from "./_generated/server.js";
import { v } from "convex/values";

export const search = action({
  args: { query: v.string() },
  handler: async (_ctx, { query }): Promise<{ results: { name: string; url: string; snippet: string }[] }> => {
    const key = process.env.LINKUP_API_KEY;
    if (!key) throw new Error("Missing env var LINKUP_API_KEY");
    const res = await fetch("https://api.linkup.so/v1/search", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ q: query, depth: "standard", outputType: "searchResults", includeImages: false }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Linkup search failed (${res.status}): ${body.slice(0, 200)}`);
    }
    const json = (await res.json()) as { results?: { name?: string; url?: string; content?: string }[] };
    const results = (json.results ?? []).slice(0, 6).map((r) => ({
      name: r.name ?? "",
      url: r.url ?? "",
      snippet: (r.content ?? "").slice(0, 280),
    }));
    return { results };
  },
});
