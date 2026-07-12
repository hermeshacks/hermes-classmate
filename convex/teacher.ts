/** Teacher-facing reads/writes: teaching progress + classroom dashboard. */
import { mutation, query } from "./_generated/server.js";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

/** Throw unless a school account is signed in (Convex Auth). */
async function requireTeacher(ctx: { auth: any }) {
  const userId = await getAuthUserId(ctx as any);
  if (!userId) throw new Error("Not authenticated");
  return userId;
}

const STATUS = v.union(
  v.literal("completed"),
  v.literal("in-progress"),
  v.literal("planned"),
  v.literal("postponed"),
  v.literal("skipped"),
);

/** Mark how far the syllabus has been taught (gates personalized generation). */
export const setTeachingProgress = mutation({
  args: { classId: v.string(), conceptId: v.string(), status: STATUS },
  handler: async (ctx, { classId, conceptId, status }) => {
    await requireTeacher(ctx);
    const existing = await ctx.db
      .query("teachingProgress")
      .withIndex("by_class_concept", (q) => q.eq("classId", classId).eq("conceptId", conceptId))
      .unique();
    if (existing) await ctx.db.patch(existing._id, { status, updatedAt: Date.now() });
    else await ctx.db.insert("teachingProgress", { classId, conceptId, status, updatedAt: Date.now() });
    return { ok: true };
  },
});

const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

/** Everything the teacher dashboard needs for one class, in a single query. */
export const classOverview = query({
  args: { classId: v.string() },
  handler: async (ctx, { classId }) => {
    await requireTeacher(ctx);
    const students = await ctx.db
      .query("students")
      .withIndex("by_class", (q) => q.eq("classId", classId))
      .collect();

    const concepts = (await ctx.db.query("concepts").collect())
      .sort((a, b) => a.teachingOrder - b.teachingOrder);

    const progress = await ctx.db
      .query("teachingProgress")
      .withIndex("by_class_concept", (q) => q.eq("classId", classId))
      .collect();
    const statusByConcept = new Map(progress.map((p) => [p.conceptId, p.status]));

    const roster = [];
    const perConceptMastery: Record<string, number[]> = {};
    for (const s of students) {
      const profile = await ctx.db
        .query("studentProfiles")
        .withIndex("by_studentId", (q) => q.eq("studentId", s.studentId))
        .unique();
      const mastery = profile?.conceptMastery ?? {};
      for (const [c, m] of Object.entries(mastery)) (perConceptMastery[c] ??= []).push(m);
      roster.push({
        studentId: s.studentId,
        name: s.name,
        rollNo: s.rollNo ?? null,
        grade: s.grade ?? null,
        avgMastery: Math.round(avg(Object.values(mastery))),
        conceptMastery: mastery,
        misconceptionCount: profile?.misconceptions.length ?? 0,
        recommendedDifficulty: profile?.recommendedDifficulty ?? "medium",
        trend: profile?.trend ?? null,
        isBaseline: profile?.isBaseline ?? true,
        lastAssessmentAt: profile?.lastAssessmentAt ?? null,
      });
    }

    const conceptStats = concepts.map((c) => ({
      conceptId: c.conceptId,
      name: c.name,
      teachingOrder: c.teachingOrder,
      status: statusByConcept.get(c.conceptId) ?? "planned",
      classAvgMastery: Math.round(avg(perConceptMastery[c.conceptId] ?? [])),
      studentsWithEvidence: (perConceptMastery[c.conceptId] ?? []).length,
    }));

    return {
      classId,
      studentCount: students.length,
      classAvgMastery: Math.round(avg(roster.map((r) => r.avgMastery).filter((x) => x > 0))),
      roster: roster.sort((a, b) => a.avgMastery - b.avgMastery), // weakest first
      concepts: conceptStats,
      // Weakest taught concepts, for the "needs attention" panel.
      weakConcepts: conceptStats
        .filter((c) => c.status === "completed" || c.status === "in-progress")
        .filter((c) => c.studentsWithEvidence > 0)
        .sort((a, b) => a.classAvgMastery - b.classAvgMastery)
        .slice(0, 3),
    };
  },
});
