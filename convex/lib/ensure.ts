/**
 * Plain DB helpers shared between Convex functions (not themselves functions).
 * Mutations can't call other mutations, so profile creation lives here and is
 * imported by both students.ensureProfile and broadcasts.join.
 */
import type { MutationCtx } from "../_generated/server.js";

const EMPTY_SKILL =
  "# Student Skill Card\n\n_No evaluations yet — this student is on the baseline assessment._\n";

/** Create an empty baseline profile for a student if none exists; returns the id. */
export async function ensureProfileDoc(
  db: MutationCtx["db"],
  studentId: string,
  classId: string,
) {
  const existing = await db
    .query("studentProfiles")
    .withIndex("by_studentId", (q) => q.eq("studentId", studentId))
    .unique();
  if (existing) return existing._id;
  return db.insert("studentProfiles", {
    studentId,
    classId,
    conceptMastery: {},
    evidenceCount: {},
    misconceptions: [],
    recommendedDifficulty: "medium",
    trend: undefined,
    lastAssessmentAt: undefined,
    skillMarkdown: EMPTY_SKILL,
    skillVersion: 0,
    profileVersion: 0,
    isBaseline: true,
  });
}

/** Deterministic studentId from class + roll number, so return visits map back. */
export function studentIdFor(classId: string, rollNo: string): string {
  const slug = rollNo.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return `s-${classId}-${slug}`;
}
