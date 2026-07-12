/**
 * Curriculum knowledge base access.
 *
 * The seeded `concepts` table is the ONLY set of concepts assessments may use.
 * Eligibility for an assessment is further gated by teaching progress: a concept
 * must actually have been taught (status "completed", plus "in-progress" for
 * formative-only checks) before it can appear on a quiz.
 */

import { query, internalQuery } from "./_generated/server.js";
import { v } from "convex/values";

export const listConcepts = query({
  args: {},
  handler: async (ctx) => ctx.db.query("concepts").collect(),
});

/** All seeded concepts with generation context — used by the baseline diagnostic. */
export const allConceptsInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("concepts").collect();
    return all
      .sort((a, b) => a.teachingOrder - b.teachingOrder)
      .map((c) => ({
        conceptId: c.conceptId,
        name: c.name,
        chapter: c.chapter,
        subject: c.subject,
        grade: c.grade,
        learningObjective: c.learningObjective,
        competency: c.competency,
        teachingOrder: c.teachingOrder,
        prerequisiteOfCount: 0,
      }));
  },
});

/**
 * Concepts eligible for a class right now, with the extra context the blueprint
 * engine needs (teaching order + how many taught concepts depend on each).
 */
export const eligibleConcepts = internalQuery({
  args: {
    classId: v.string(),
    includeInProgress: v.boolean(),
  },
  handler: async (ctx, { classId, includeInProgress }) => {
    const progress = await ctx.db
      .query("teachingProgress")
      .withIndex("by_class_concept", (q) => q.eq("classId", classId))
      .collect();

    const eligibleStatuses = new Set(
      includeInProgress ? ["completed", "in-progress"] : ["completed"],
    );
    const eligibleIds = new Set(
      progress
        .filter((p) => eligibleStatuses.has(p.status))
        .map((p) => p.conceptId),
    );

    const allConcepts = await ctx.db.query("concepts").collect();
    const taught = allConcepts.filter((c) => eligibleIds.has(c.conceptId));

    // prerequisiteOfCount: among taught concepts, how many list this as a prereq.
    const prereqCount: Record<string, number> = {};
    for (const c of taught) {
      for (const p of c.prerequisites) {
        prereqCount[p] = (prereqCount[p] ?? 0) + 1;
      }
    }

    const latestTeachingOrder = taught.reduce(
      (m, c) => Math.max(m, c.teachingOrder),
      0,
    );

    return {
      latestTeachingOrder,
      concepts: taught.map((c) => ({
        conceptId: c.conceptId,
        name: c.name,
        chapter: c.chapter,
        subject: c.subject,
        grade: c.grade,
        learningObjective: c.learningObjective,
        competency: c.competency,
        teachingOrder: c.teachingOrder,
        prerequisiteOfCount: prereqCount[c.conceptId] ?? 0,
      })),
    };
  },
});
