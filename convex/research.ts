"use node";

import { action } from "./_generated/server.js";
import { v } from "convex/values";
import { LinkupClient } from "linkup-sdk";

export const search = action({
  args: { query: v.string() },
  handler: async (_ctx, { query }) => {
    const apiKey = process.env.LINKUP_API_KEY;
    if (!apiKey) throw new Error("Linkup is not configured.");
    const normalizedQuery = query.trim();
    if (normalizedQuery.length < 3) throw new Error("Enter a longer research query.");

    const client = new LinkupClient({ apiKey });
    const response = await client.search({
      query: normalizedQuery,
      depth: "standard",
      outputType: "searchResults",
      includeImages: false,
      maxResults: 5,
    });

    return response.results
      .filter((result) => result.type === "text")
      .map((result) => ({
        name: result.name,
        url: result.url,
        content: result.content.slice(0, 500),
      }));
  },
});
