/**
 * Seed the one vertical slice: CBSE · Grade 7 · Mathematics · Simple Equations.
 * Run with:  npx convex run seed:run
 *
 * Seeds curriculum, one class, the 5 demo students (doc §10), a July teacher plan,
 * and teaching progress with "Week 1 complete". Idempotent: wipes the seeded
 * tables first so re-running gives a clean demo. Student PROFILES are intentionally
 * NOT seeded — generateBaseline creates them empty.
 */

import { mutation } from "./_generated/server.js";

const CLASS_ID = "class-7a";
const TEACHER_ID = "teacher-1";
const BOARD = "CBSE";
const GRADE = 7;
const SUBJECT = "Mathematics";
const CHAPTER = "Simple Equations";

const CONCEPTS = [
  { conceptId: "variable-identification", name: "Variable identification",
    learningObjective: "Identify the unknown/variable in a situation or expression.",
    competency: "Symbol sense", prerequisites: [], teachingOrder: 1 },
  { conceptId: "algebraic-expressions", name: "Algebraic expressions",
    learningObjective: "Read and build simple algebraic expressions.",
    competency: "Representation", prerequisites: ["variable-identification"], teachingOrder: 2 },
  { conceptId: "one-step-equations", name: "One-step equations",
    learningObjective: "Solve equations solvable in a single inverse operation.",
    competency: "Procedural fluency", prerequisites: ["variable-identification"], teachingOrder: 3 },
  { conceptId: "two-step-equations", name: "Two-step equations",
    learningObjective: "Solve equations requiring two inverse operations.",
    competency: "Procedural fluency", prerequisites: ["one-step-equations"], teachingOrder: 4 },
  { conceptId: "word-problem-translation", name: "Word-problem translation",
    learningObjective: "Translate a worded situation into an equation and solve.",
    competency: "Modelling", prerequisites: ["algebraic-expressions", "one-step-equations"], teachingOrder: 5 },
];

const STUDENTS = [
  { studentId: "student-A", name: "Aarav" },
  { studentId: "student-B", name: "Bhavya" },
  { studentId: "student-C", name: "Chetan" },
  { studentId: "student-D", name: "Diya" },
  { studentId: "student-E", name: "Esha" },
];

// "Week 1 complete" state.
const PROGRESS: { conceptId: string; status: "completed" | "in-progress" | "planned" }[] = [
  { conceptId: "variable-identification", status: "completed" },
  { conceptId: "algebraic-expressions", status: "completed" },
  { conceptId: "one-step-equations", status: "completed" },
  { conceptId: "two-step-equations", status: "in-progress" },
  { conceptId: "word-problem-translation", status: "planned" },
];

export const run = mutation({
  args: {},
  handler: async (ctx) => {
    // Wipe seeded tables for a clean, idempotent demo.
    for (const table of ["concepts", "students", "teacherPlans", "teachingProgress"] as const) {
      for (const row of await ctx.db.query(table).collect()) await ctx.db.delete(row._id);
    }

    for (const c of CONCEPTS) {
      await ctx.db.insert("concepts", {
        conceptId: c.conceptId, board: BOARD, grade: GRADE, subject: SUBJECT,
        chapter: CHAPTER, name: c.name, learningObjective: c.learningObjective,
        competency: c.competency, prerequisites: c.prerequisites, teachingOrder: c.teachingOrder,
      });
    }

    for (const s of STUDENTS) {
      await ctx.db.insert("students", { studentId: s.studentId, classId: CLASS_ID, name: s.name });
    }

    await ctx.db.insert("teacherPlans", {
      teacherId: TEACHER_ID, classId: CLASS_ID, month: "2026-07", active: true,
      weeks: [
        { weekNumber: 1, conceptIds: ["variable-identification", "algebraic-expressions", "one-step-equations"] },
        { weekNumber: 2, conceptIds: ["two-step-equations", "word-problem-translation"] },
      ],
    });

    for (const p of PROGRESS) {
      await ctx.db.insert("teachingProgress", {
        classId: CLASS_ID, conceptId: p.conceptId, status: p.status, updatedAt: Date.now(),
      });
    }

    return {
      classId: CLASS_ID,
      concepts: CONCEPTS.length,
      students: STUDENTS.length,
      taught: PROGRESS.filter((p) => p.status === "completed").map((p) => p.conceptId),
    };
  },
});
