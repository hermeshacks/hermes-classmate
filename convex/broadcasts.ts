/**
 * Broadcasts: a teacher shares a test as a short code/link. A student opens the
 * link, self-enrolls (name + roll no + grade), and is assigned their instance —
 * all in one mutation so the join flow is a single round-trip.
 *
 * Baseline broadcasts assign the shared question set. Personalized tests are
 * generated per already-enrolled student by the teacher (generatePersonalized).
 */
import { action, mutation, query, internalMutation } from "./_generated/server.js";
import { internal, api } from "./_generated/api.js";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel.js";
import { ensureProfileDoc, studentIdFor } from "./lib/ensure.js";
import { getAuthUserId } from "@convex-dev/auth/server";

function makeToken(): string {
  // 6 chars, unambiguous set (no 0/O/1/I). Math.random is allowed in actions.
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
  return s;
}

export const insertBroadcast = internalMutation({
  args: {
    token: v.string(),
    classId: v.string(),
    definitionId: v.id("assessmentDefinitions"),
    kind: v.union(v.literal("baseline"), v.literal("personalized")),
    title: v.string(),
  },
  handler: async (ctx, args) => {
    return ctx.db.insert("broadcasts", { ...args, active: true, createdAt: Date.now() });
  },
});

/** Teacher: generate a baseline test and broadcast it. Returns the join code. */
export const createBaseline = action({
  args: { classId: v.string() },
  handler: async (ctx, { classId }) => {
    if (!(await getAuthUserId(ctx))) throw new Error("Not authenticated");
    const res: any = await ctx.runAction(api.assessments.generateBaseline, { classId });
    const token = makeToken();
    await ctx.runMutation(internal.broadcasts.insertBroadcast, {
      token, classId, definitionId: res.definitionId, kind: "baseline",
      title: "Baseline Diagnostic — Simple Equations",
    });
    return { token, definitionId: res.definitionId, questionCount: res.questionCount };
  },
});

/** Teacher: generate personalized tests for enrolled students and broadcast. */
export const createPersonalized = action({
  args: { classId: v.string() },
  handler: async (ctx, { classId }) => {
    if (!(await getAuthUserId(ctx))) throw new Error("Not authenticated");
    const res: any = await ctx.runAction(api.assessments.generatePersonalized, { classId });
    const token = makeToken();
    await ctx.runMutation(internal.broadcasts.insertBroadcast, {
      token, classId, definitionId: res.definitionId, kind: "personalized",
      title: "Weekly Formative — Simple Equations",
    });
    return { token, definitionId: res.definitionId, students: res.perStudent?.length ?? 0 };
  },
});

export const getByToken = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const bc = await ctx.db
      .query("broadcasts")
      .withIndex("by_token", (q) => q.eq("token", token.toUpperCase().trim()))
      .unique();
    if (!bc) return null;
    return { token: bc.token, classId: bc.classId, kind: bc.kind, title: bc.title, active: bc.active };
  },
});

export const listForClass = query({
  args: { classId: v.string() },
  handler: async (ctx, { classId }) => {
    return ctx.db
      .query("broadcasts")
      .withIndex("by_class", (q) => q.eq("classId", classId))
      .order("desc")
      .collect();
  },
});

/**
 * Student self-enrolls into a broadcast and gets their assessment instance.
 * Idempotent per (roll no, definition): re-joining returns the same instance.
 */
export const join = mutation({
  args: {
    token: v.string(),
    name: v.string(),
    rollNo: v.string(),
    grade: v.number(),
  },
  handler: async (ctx, { token, name, rollNo, grade }) => {
    const bc = await ctx.db
      .query("broadcasts")
      .withIndex("by_token", (q) => q.eq("token", token.toUpperCase().trim()))
      .unique();
    if (!bc || !bc.active) throw new Error("Invalid or closed join code");

    const studentId = studentIdFor(bc.classId, rollNo);

    // Upsert the student record.
    const existing = await ctx.db
      .query("students")
      .withIndex("by_studentId", (q) => q.eq("studentId", studentId))
      .unique();
    if (!existing) {
      await ctx.db.insert("students", {
        studentId, classId: bc.classId, name: name.trim(),
        rollNo: rollNo.trim(), grade, enrolledAt: Date.now(),
      });
    } else {
      await ctx.db.patch(existing._id, { name: name.trim(), grade });
    }
    await ensureProfileDoc(ctx.db, studentId, bc.classId);

    // Reuse an existing instance for this definition if the student already has one.
    const instances = await ctx.db
      .query("assessmentInstances")
      .withIndex("by_student", (q) => q.eq("studentId", studentId))
      .collect();
    const already = instances.find((i) => i.definitionId === bc.definitionId);
    if (already) return { studentId, instanceId: already._id, kind: bc.kind };

    // Baseline: assign the shared question set. (Personalized instances are
    // pre-created for enrolled students by generatePersonalized.)
    const qs = await ctx.db
      .query("questions")
      .withIndex("by_definition", (q) => q.eq("definitionId", bc.definitionId))
      .collect();
    const shared = qs
      .filter((q) => q.generatedForStudentId === null)
      .sort((a, b) => a.slot - b.slot)
      .map((q) => q._id as Id<"questions">);
    if (shared.length === 0)
      throw new Error("No shared questions for this broadcast yet");

    const instanceId = await ctx.db.insert("assessmentInstances", {
      studentId, classId: bc.classId, definitionId: bc.definitionId, kind: "baseline",
      questionIds: shared, profileVersion: 0, status: "not-started", createdAt: Date.now(),
    });
    return { studentId, instanceId, kind: bc.kind };
  },
});
