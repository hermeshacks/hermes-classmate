/** Audit logging for Hermes calls (doc §5 "agentRuns"). */
import { internalMutation } from "./_generated/server.js";
import { v } from "convex/values";

export const recordHermesRun = internalMutation({
  args: {
    agent: v.string(),
    studentId: v.optional(v.string()),
    model: v.string(),
    ok: v.boolean(),
    latencyMs: v.number(),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("hermesRuns", { ...args, createdAt: Date.now() });
  },
});
