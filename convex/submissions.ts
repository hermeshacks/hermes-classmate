/** Attempt lifecycle: record answers and lock the submission for evaluation. */
import { mutation, internalQuery } from "./_generated/server.js";
import { v } from "convex/values";

export const submit = mutation({
  args: {
    instanceId: v.id("assessmentInstances"),
    answers: v.array(
      v.object({
        questionId: v.id("questions"),
        response: v.string(),
        confidence: v.optional(v.number()),
      }),
    ),
  },
  handler: async (ctx, { instanceId, answers }) => {
    const instance = await ctx.db.get(instanceId);
    if (!instance) throw new Error("Unknown instance");
    if (instance.status === "completed")
      throw new Error("Instance already evaluated (immutable)");

    // Immutability: only answers for questions on this instance are accepted.
    const allowed = new Set(instance.questionIds.map((id) => id.toString()));
    for (const a of answers) {
      if (!allowed.has(a.questionId.toString()))
        throw new Error(`Question ${a.questionId} not part of this instance`);
    }

    const existing = await ctx.db
      .query("submissions")
      .withIndex("by_instance", (q) => q.eq("instanceId", instanceId))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, { answers, submittedAt: Date.now() });
    } else {
      await ctx.db.insert("submissions", {
        instanceId,
        studentId: instance.studentId,
        answers,
        submittedAt: Date.now(),
      });
    }
    await ctx.db.patch(instanceId, { status: "submitted" });
    return { ok: true };
  },
});

export const getSubmission = internalQuery({
  args: { instanceId: v.id("assessmentInstances") },
  handler: async (ctx, { instanceId }) => {
    return ctx.db
      .query("submissions")
      .withIndex("by_instance", (q) => q.eq("instanceId", instanceId))
      .unique();
  },
});
