/**
 * Students + learning profiles + skill.md.
 *
 * A profile is created EMPTY the first time (baseline): no mastery, no skill card
 * content beyond a placeholder. The evaluation engine is what fills it in. This
 * file owns the storage; core/mastery.ts owns the math and agents/skills.ts owns
 * the skill.md prose.
 */

import { query, mutation, internalQuery, internalMutation } from "./_generated/server.js";
import { v } from "convex/values";

const DIFFICULTY = v.union(
  v.literal("easy"),
  v.literal("easy-medium"),
  v.literal("medium"),
  v.literal("medium-hard"),
  v.literal("hard"),
);

export const listStudents = query({
  args: { classId: v.optional(v.string()) },
  handler: async (ctx, { classId }) => {
    const all = await ctx.db.query("students").collect();
    return classId ? all.filter((s) => s.classId === classId) : all;
  },
});

export const getProfile = query({
  args: { studentId: v.string() },
  handler: async (ctx, { studentId }) => {
    return ctx.db
      .query("studentProfiles")
      .withIndex("by_studentId", (q) => q.eq("studentId", studentId))
      .unique();
  },
});

/** Return just the skill.md markdown (served as a file by the HTTP layer). */
export const getSkill = query({
  args: { studentId: v.string() },
  handler: async (ctx, { studentId }) => {
    const p = await ctx.db
      .query("studentProfiles")
      .withIndex("by_studentId", (q) => q.eq("studentId", studentId))
      .unique();
    if (!p) return null;
    return { skillMarkdown: p.skillMarkdown, skillVersion: p.skillVersion };
  },
});

export const getProfileInternal = internalQuery({
  args: { studentId: v.string() },
  handler: async (ctx, { studentId }) => {
    return ctx.db
      .query("studentProfiles")
      .withIndex("by_studentId", (q) => q.eq("studentId", studentId))
      .unique();
  },
});

/** Create the empty baseline profile for a student if one doesn't exist yet. */
export const ensureProfile = internalMutation({
  args: { studentId: v.string(), classId: v.string() },
  handler: async (ctx, { studentId, classId }) => {
    const existing = await ctx.db
      .query("studentProfiles")
      .withIndex("by_studentId", (q) => q.eq("studentId", studentId))
      .unique();
    if (existing) return existing._id;

    return ctx.db.insert("studentProfiles", {
      studentId,
      classId,
      conceptMastery: {},
      evidenceCount: {},
      misconceptions: [],
      recommendedDifficulty: "medium",
      trend: undefined,
      lastAssessmentAt: undefined,
      skillMarkdown:
        "# Student Skill Card\n\n_No evaluations yet — this student is on the baseline assessment._\n",
      skillVersion: 0,
      profileVersion: 0,
      isBaseline: true,
    });
  },
});

/** Overwrite the deterministic mastery fields of a profile (evaluation engine). */
export const writeProfile = internalMutation({
  args: {
    studentId: v.string(),
    conceptMastery: v.record(v.string(), v.number()),
    evidenceCount: v.record(v.string(), v.number()),
    misconceptions: v.array(
      v.object({ code: v.string(), occurrences: v.number() }),
    ),
    recommendedDifficulty: DIFFICULTY,
    trend: v.optional(v.string()),
    lastAssessmentAt: v.number(),
  },
  handler: async (ctx, args) => {
    const p = await ctx.db
      .query("studentProfiles")
      .withIndex("by_studentId", (q) => q.eq("studentId", args.studentId))
      .unique();
    if (!p) throw new Error(`No profile for ${args.studentId}`);
    await ctx.db.patch(p._id, {
      conceptMastery: args.conceptMastery,
      evidenceCount: args.evidenceCount,
      misconceptions: args.misconceptions,
      recommendedDifficulty: args.recommendedDifficulty,
      trend: args.trend,
      lastAssessmentAt: args.lastAssessmentAt,
      profileVersion: p.profileVersion + 1,
      isBaseline: false,
    });
    return p.profileVersion + 1;
  },
});

/** Persist a freshly authored skill.md and bump its version. */
export const writeSkill = internalMutation({
  args: { studentId: v.string(), skillMarkdown: v.string() },
  handler: async (ctx, { studentId, skillMarkdown }) => {
    const p = await ctx.db
      .query("studentProfiles")
      .withIndex("by_studentId", (q) => q.eq("studentId", studentId))
      .unique();
    if (!p) throw new Error(`No profile for ${studentId}`);
    await ctx.db.patch(p._id, {
      skillMarkdown,
      skillVersion: p.skillVersion + 1,
    });
    return p.skillVersion + 1;
  },
});
