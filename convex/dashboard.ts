/** Read models for the student-card view and the post-assessment result page. */
import { query } from "./_generated/server.js";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

/** Full drill-down for one student: profile, skill.md, history. (Teacher only.) */
export const studentDetail = query({
  args: { studentId: v.string() },
  handler: async (ctx, { studentId }) => {
    if (!(await getAuthUserId(ctx))) throw new Error("Not authenticated");
    const student = await ctx.db
      .query("students")
      .withIndex("by_studentId", (q) => q.eq("studentId", studentId))
      .unique();
    if (!student) return null;

    const profile = await ctx.db
      .query("studentProfiles")
      .withIndex("by_studentId", (q) => q.eq("studentId", studentId))
      .unique();

    const evaluations = await ctx.db
      .query("evaluations")
      .withIndex("by_student", (q) => q.eq("studentId", studentId))
      .order("desc")
      .collect();

    const instances = await ctx.db
      .query("assessmentInstances")
      .withIndex("by_student", (q) => q.eq("studentId", studentId))
      .order("desc")
      .collect();

    const concepts = await ctx.db.query("concepts").collect();
    const conceptName = Object.fromEntries(concepts.map((c) => [c.conceptId, c.name]));

    return {
      student: {
        studentId: student.studentId, name: student.name,
        rollNo: student.rollNo ?? null, grade: student.grade ?? null,
        classId: student.classId,
      },
      profile: profile && {
        conceptMastery: profile.conceptMastery,
        misconceptions: profile.misconceptions,
        recommendedDifficulty: profile.recommendedDifficulty,
        trend: profile.trend ?? null,
        isBaseline: profile.isBaseline,
        skillMarkdown: profile.skillMarkdown,
        skillVersion: profile.skillVersion,
        lastAssessmentAt: profile.lastAssessmentAt ?? null,
      },
      conceptName,
      history: evaluations.map((e) => ({
        instanceId: e.instanceId,
        earned: e.totalMarksEarned,
        available: e.totalMarksAvailable,
        taxonomy: e.taxonomy,
        at: e.evaluatedAt,
      })),
      instances: instances.map((i) => ({
        instanceId: i._id, kind: i.kind, status: i.status, at: i.createdAt,
      })),
    };
  },
});

/** Graded result for one instance (student result page + teacher review). */
export const resultForInstance = query({
  args: { instanceId: v.id("assessmentInstances") },
  handler: async (ctx, { instanceId }) => {
    const instance = await ctx.db.get(instanceId);
    if (!instance) return null;

    const evaluation = await ctx.db
      .query("evaluations")
      .withIndex("by_instance", (q) => q.eq("instanceId", instanceId))
      .unique();

    const submission = await ctx.db
      .query("submissions")
      .withIndex("by_instance", (q) => q.eq("instanceId", instanceId))
      .unique();
    const responseByQ = new Map(
      (submission?.answers ?? []).map((a) => [a.questionId.toString(), a.response]),
    );

    const questions = await Promise.all(instance.questionIds.map((id) => ctx.db.get(id)));
    const evalByQ = new Map(
      (evaluation?.perQuestion ?? []).map((p: any) => [p.questionId.toString(), p]),
    );

    const profile = await ctx.db
      .query("studentProfiles")
      .withIndex("by_studentId", (q) => q.eq("studentId", instance.studentId))
      .unique();

    return {
      instanceId,
      studentId: instance.studentId,
      status: instance.status,
      graded: !!evaluation,
      totalEarned: evaluation?.totalMarksEarned ?? null,
      totalAvailable: evaluation?.totalMarksAvailable ?? null,
      taxonomy: evaluation?.taxonomy ?? null,
      items: questions.filter(Boolean).map((q) => {
        const e = evalByQ.get(q!._id.toString());
        return {
          questionId: q!._id,
          conceptId: q!.conceptId,
          type: q!.type,
          marks: q!.marks,
          prompt: q!.prompt,
          response: responseByQ.get(q!._id.toString()) ?? "",
          marksEarned: e?.marksEarned ?? null,
          demonstratedLevel: e?.demonstratedLevel ?? null,
          feedback: e?.feedback ?? null,
          needsReview: e?.needsReview ?? false,
        };
      }),
      skillMarkdown: profile?.skillMarkdown ?? null,
    };
  },
});
