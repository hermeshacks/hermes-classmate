import { query } from "./_generated/server.js";
import { v } from "convex/values";

export const getClassDashboard = query({
  args: { classId: v.string() },
  handler: async (ctx, { classId }) => {
    const [students, profiles, concepts, progress, plans, instances, evaluations] =
      await Promise.all([
        ctx.db.query("students").collect(),
        ctx.db.query("studentProfiles").collect(),
        ctx.db.query("concepts").collect(),
        ctx.db.query("teachingProgress").collect(),
        ctx.db.query("teacherPlans").collect(),
        ctx.db.query("assessmentInstances").collect(),
        ctx.db.query("evaluations").collect(),
      ]);

    const classStudents = students.filter((student) => student.classId === classId);
    const studentIds = new Set(classStudents.map((student) => student.studentId));
    const classProfiles = profiles.filter((profile) => studentIds.has(profile.studentId));
    const classInstances = instances
      .filter((instance) => instance.classId === classId)
      .sort((left, right) => right.createdAt - left.createdAt);
    const classProgress = progress
      .filter((item) => item.classId === classId)
      .sort((left, right) => left.updatedAt - right.updatedAt);
    const classPlans = plans.filter((plan) => plan.classId === classId);
    const evaluationByInstance = new Map(
      evaluations.map((evaluation) => [evaluation.instanceId, evaluation]),
    );
    const profileByStudent = new Map(
      classProfiles.map((profile) => [profile.studentId, profile]),
    );

    return {
      classId,
      concepts: concepts.sort((left, right) => left.teachingOrder - right.teachingOrder),
      teachingProgress: classProgress,
      teacherPlans: classPlans,
      students: classStudents.map((student) => {
        const profile = profileByStudent.get(student.studentId) ?? null;
        const latestInstance =
          classInstances.find((instance) => instance.studentId === student.studentId) ?? null;
        const latestEvaluation = latestInstance
          ? evaluationByInstance.get(latestInstance._id) ?? null
          : null;

        return {
          ...student,
          profile,
          latestInstance,
          latestEvaluation,
        };
      }),
      recentInstances: classInstances.slice(0, 12).map((instance) => ({
        ...instance,
        evaluation: evaluationByInstance.get(instance._id) ?? null,
      })),
    };
  },
});

export const getStudentWorkspace = query({
  args: { studentId: v.string() },
  handler: async (ctx, { studentId }) => {
    const student = await ctx.db
      .query("students")
      .withIndex("by_studentId", (q) => q.eq("studentId", studentId))
      .unique();
    if (!student) return null;

    const [profile, instances, evaluations] = await Promise.all([
      ctx.db
        .query("studentProfiles")
        .withIndex("by_studentId", (q) => q.eq("studentId", studentId))
        .unique(),
      ctx.db
        .query("assessmentInstances")
        .withIndex("by_student", (q) => q.eq("studentId", studentId))
        .collect(),
      ctx.db.query("evaluations").collect(),
    ]);

    const evaluationByInstance = new Map(
      evaluations.map((evaluation) => [evaluation.instanceId, evaluation]),
    );

    return {
      student,
      profile,
      instances: instances
        .sort((left, right) => right.createdAt - left.createdAt)
        .map((instance) => ({
          ...instance,
          evaluation: evaluationByInstance.get(instance._id) ?? null,
        })),
    };
  },
});
