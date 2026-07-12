/**
 * Assessment generation — the two entry points the user asked for.
 *
 *   generateBaseline(classId)     — the FIRST test. Identical for every student,
 *                                    creates an empty profile for each. No profile
 *                                    input; this is the diagnostic that seeds them.
 *   generatePersonalized(classId) — every subsequent test. Consumes each student's
 *                                    profile (incl. their skill.md), history, and
 *                                    the teacher plan / teaching progress, then builds
 *                                    a per-student instance with a shared common anchor.
 *
 * Deterministic services decide structure, marks, eligibility, and difficulty.
 * Hermes only writes question wording (and falls back to a deterministic template
 * when the gateway is unavailable, so the whole pipeline runs offline).
 */

import { action, query, internalMutation, internalQuery } from "./_generated/server.js";
import { internal, api } from "./_generated/api.js";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel.js";
import { generateQuestion, normalizeGenerated, type QuestionSpec, type GeneratedQuestion } from "./agents/generation.js";
import { validateQuestion } from "./core/validation.js";
import { activeTaxonomy, levels, type TaxonomyName } from "./core/taxonomy.js";
import { buildBlueprint, type ConceptContext } from "./core/blueprint.js";
import { hermesModel } from "./lib/hermes.js";

type QType = "mcq" | "numeric" | "short-answer" | "reasoning";
const TYPE_CYCLE: QType[] = ["mcq", "numeric", "short-answer", "reasoning"];

// A low/mid taxonomy level to pitch baseline items at, per taxonomy.
function baselineLevel(tax: TaxonomyName): string {
  return tax === "solo" ? "multistructural" : "understand";
}

// -------------------------------------------------------------------------
// Internal persistence helpers
// -------------------------------------------------------------------------

export const createDefinition = internalMutation({
  args: {
    classId: v.string(),
    kind: v.union(v.literal("baseline"), v.literal("weekly-formative")),
    title: v.string(),
    totalMarks: v.number(),
    durationMinutes: v.number(),
    eligibleConcepts: v.array(v.string()),
    slots: v.array(v.any()),
  },
  handler: async (ctx, args) => {
    return ctx.db.insert("assessmentDefinitions", {
      classId: args.classId,
      kind: args.kind,
      title: args.title,
      totalMarks: args.totalMarks,
      durationMinutes: args.durationMinutes,
      eligibleConcepts: args.eligibleConcepts,
      slots: args.slots,
      createdAt: Date.now(),
    });
  },
});

export const insertQuestion = internalMutation({
  args: {
    definitionId: v.id("assessmentDefinitions"),
    slot: v.number(),
    conceptId: v.string(),
    type: v.string(),
    difficulty: v.string(),
    targetLevel: v.string(),
    marks: v.number(),
    question: v.any(), // GeneratedQuestion
    generatedForStudentId: v.union(v.string(), v.null()),
    validated: v.boolean(),
  },
  handler: async (ctx, args) => {
    const q = args.question as GeneratedQuestion;
    return ctx.db.insert("questions", {
      definitionId: args.definitionId,
      slot: args.slot,
      conceptId: args.conceptId,
      type: args.type as QType,
      difficulty: args.difficulty as any,
      targetLevel: args.targetLevel,
      marks: args.marks,
      prompt: q.prompt,
      options: q.options,
      answerKey: q.answerKey,
      acceptableAnswers: q.acceptableAnswers ?? [],
      tolerance: q.tolerance,
      rubric: q.rubric ?? [{ criterion: "correct", marks: args.marks }],
      expectedReasoning: q.expectedReasoning,
      misconceptionProbe: q.misconceptionProbe,
      generatedForStudentId: args.generatedForStudentId,
      validated: args.validated,
    });
  },
});

export const createInstance = internalMutation({
  args: {
    studentId: v.string(),
    classId: v.string(),
    definitionId: v.id("assessmentDefinitions"),
    kind: v.union(v.literal("baseline"), v.literal("personalized")),
    questionIds: v.array(v.id("questions")),
    profileVersion: v.number(),
  },
  handler: async (ctx, args) => {
    return ctx.db.insert("assessmentInstances", {
      studentId: args.studentId,
      classId: args.classId,
      definitionId: args.definitionId,
      kind: args.kind,
      questionIds: args.questionIds,
      profileVersion: args.profileVersion,
      status: "not-started",
      createdAt: Date.now(),
    });
  },
});

// Read an instance + its questions for delivery/submission/evaluation.
export const getInstanceBundle = internalQuery({
  args: { instanceId: v.id("assessmentInstances") },
  handler: async (ctx, { instanceId }) => {
    const instance = await ctx.db.get(instanceId);
    if (!instance) return null;
    const questions = await Promise.all(
      instance.questionIds.map((id) => ctx.db.get(id)),
    );
    return { instance, questions: questions.filter(Boolean) };
  },
});

// -------------------------------------------------------------------------
// Public read APIs
// -------------------------------------------------------------------------

// Deliverable view of an instance — no answer keys leak to the client.
export const getInstance = query({
  args: { instanceId: v.id("assessmentInstances") },
  handler: async (ctx, { instanceId }) => {
    const instance = await ctx.db.get(instanceId);
    if (!instance) return null;
    const questions = await Promise.all(
      instance.questionIds.map((id) => ctx.db.get(id)),
    );
    return {
      instanceId: instance._id,
      studentId: instance.studentId,
      kind: instance.kind,
      status: instance.status,
      totalMarks: questions.reduce((s, q) => s + (q?.marks ?? 0), 0),
      questions: questions.filter(Boolean).map((q) => ({
        questionId: q!._id,
        conceptId: q!.conceptId,
        type: q!.type,
        marks: q!.marks,
        prompt: q!.prompt,
        options: q!.options ?? null,
      })),
    };
  },
});

export const listInstancesForStudent = query({
  args: { studentId: v.string() },
  handler: async (ctx, { studentId }) => {
    return ctx.db
      .query("assessmentInstances")
      .withIndex("by_student", (q) => q.eq("studentId", studentId))
      .collect();
  },
});

// -------------------------------------------------------------------------
// Deterministic fallback question (used when Hermes gateway is unavailable)
// -------------------------------------------------------------------------

function fallbackQuestion(spec: QuestionSpec, seed: number): GeneratedQuestion {
  // A valid one-step equation so scoring/evaluation still exercise cleanly.
  const a = (seed % 7) + 1;
  const b = a + ((seed * 3) % 9) + 2; // ensures b > a
  const answer = b - a;
  if (spec.type === "mcq") {
    const distractors = [answer + 1, answer - 1, b + a].map(String);
    return {
      prompt: `Solve for x:  x + ${a} = ${b}`,
      options: [String(answer), ...distractors].slice(0, 4),
      answerKey: String(answer),
      acceptableAnswers: [String(answer), `x = ${answer}`],
      rubric: [{ criterion: "correct value", marks: spec.marks }],
      expectedReasoning: `Subtract ${a} from both sides.`,
    };
  }
  if (spec.type === "reasoning") {
    return {
      prompt: `Rahul says the solution to x + ${a} = ${b} is x = ${b}. Explain his mistake and give the correct value.`,
      answerKey: String(answer),
      acceptableAnswers: [String(answer), `x = ${answer}`],
      rubric: [
        { criterion: "identifies the error (added instead of subtracted)", marks: Math.ceil(spec.marks / 2) },
        { criterion: "correct value with reasoning", marks: Math.floor(spec.marks / 2) },
      ],
      expectedReasoning: `He should subtract ${a}, not use ${b} directly; x = ${answer}.`,
      misconceptionProbe: "verbal-addition-as-coefficient",
    };
  }
  // numeric / short-answer
  return {
    prompt: `Solve for x:  x + ${a} = ${b}`,
    answerKey: String(answer),
    acceptableAnswers: [String(answer), `x = ${answer}`],
    tolerance: 0,
    rubric: [{ criterion: "correct value", marks: spec.marks }],
    expectedReasoning: `Subtract ${a} from both sides.`,
  };
}

// Try Hermes; on failure or validation error, fall back deterministically.
async function generateValidated(
  ctx: any,
  spec: QuestionSpec,
  seed: number,
): Promise<{ q: GeneratedQuestion; validated: boolean; usedFallback: boolean }> {
  const res = await generateQuestion(spec);
  await ctx.runMutation(internal.ops.recordHermesRun, {
    agent: "question-generation",
    model: hermesModel(),
    ok: res.ok,
    latencyMs: res.latencyMs,
    error: res.error,
  });
  if (res.ok && res.data) {
    // Coerce LLM output to correct types (numbers-as-answerKey, etc.) before
    // validation + insert, so a stray type never crashes generation.
    const q = normalizeGenerated(res.data);
    const check = validateQuestion(spec.type, spec.marks, q);
    if (check.ok) return { q, validated: true, usedFallback: false };
  }
  return { q: fallbackQuestion(spec, seed), validated: true, usedFallback: true };
}

// -------------------------------------------------------------------------
// generateBaseline — the identical-for-all diagnostic
// -------------------------------------------------------------------------

export const generateBaseline = action({
  args: { classId: v.string() },
  handler: async (ctx, { classId }) => {
    const tax = activeTaxonomy();
    const concepts: any[] = await ctx.runQuery(internal.curriculum.allConceptsInternal, {});
    if (concepts.length === 0) throw new Error("No seeded concepts — run seed first.");

    const marksPer = 2;
    const slots = concepts.map((c, i) => ({
      slot: i + 1,
      kind: "common" as const,
      concept: c.conceptId,
      difficulty: "easy-medium" as const,
      questionType: TYPE_CYCLE[i % TYPE_CYCLE.length],
      targetLevel: baselineLevel(tax),
      marks: marksPer,
    }));

    const definitionId: Id<"assessmentDefinitions"> = await ctx.runMutation(
      internal.assessments.createDefinition,
      {
        classId,
        kind: "baseline",
        title: "Baseline Diagnostic — Simple Equations",
        totalMarks: slots.length * marksPer,
        durationMinutes: 30,
        eligibleConcepts: concepts.map((c) => c.conceptId),
        slots,
      },
    );

    // Generate the shared question set ONCE — every student gets these same IDs.
    const questionIds: Id<"questions">[] = [];
    for (const s of slots) {
      const c = concepts.find((x) => x.conceptId === s.concept)!;
      const spec: QuestionSpec = {
        grade: c.grade, subject: c.subject, chapter: c.chapter,
        conceptId: c.conceptId, conceptName: c.name,
        learningObjective: c.learningObjective, competency: c.competency,
        type: s.questionType, difficulty: s.difficulty, targetLevel: s.targetLevel,
        marks: s.marks, taxonomy: tax,
      };
      const { q, validated } = await generateValidated(ctx, spec, s.slot);
      const qid: Id<"questions"> = await ctx.runMutation(internal.assessments.insertQuestion, {
        definitionId, slot: s.slot, conceptId: c.conceptId, type: s.questionType,
        difficulty: s.difficulty, targetLevel: s.targetLevel, marks: s.marks,
        question: q, generatedForStudentId: null, validated,
      });
      questionIds.push(qid);
    }

    // Empty profile + baseline instance per student.
    const students: any[] = await ctx.runQuery(api.students.listStudents, { classId });
    for (const st of students) {
      await ctx.runMutation(internal.students.ensureProfile, {
        studentId: st.studentId, classId,
      });
      await ctx.runMutation(internal.assessments.createInstance, {
        studentId: st.studentId, classId, definitionId, kind: "baseline",
        questionIds, profileVersion: 0,
      });
    }

    return { definitionId, questionCount: questionIds.length, studentCount: students.length };
  },
});

// -------------------------------------------------------------------------
// generatePersonalized — per-student, driven by profile + plan
// -------------------------------------------------------------------------

export const generatePersonalized = action({
  args: { classId: v.string() },
  handler: async (ctx, { classId }) => {
    const tax = activeTaxonomy();
    const elig: { latestTeachingOrder: number; concepts: any[] } = await ctx.runQuery(
      internal.curriculum.eligibleConcepts,
      { classId, includeInProgress: true },
    );
    if (elig.concepts.length === 0)
      throw new Error("No taught concepts yet — mark teaching progress first.");

    // Common anchors: the two most-recently-taught concepts (class-wide comparison).
    const byRecent = [...elig.concepts].sort((a, b) => b.teachingOrder - a.teachingOrder);
    const anchors = byRecent.slice(0, Math.min(2, byRecent.length));

    const COMMON_MARKS = 4, PERS_MARKS = 4, REV_MARKS = 4;
    // Slot plan: 2 common (40%) + 2 personalized (40%) + 1 revision (20%).
    const slots = [
      ...anchors.map((c, i) => ({
        slot: i + 1, kind: "common" as const, concept: c.conceptId,
        difficulty: "medium" as const, questionType: (i === 0 ? "mcq" : "numeric") as QType,
        targetLevel: tax === "solo" ? "relational" : "apply", marks: COMMON_MARKS,
      })),
      { slot: anchors.length + 1, kind: "personalized" as const, concept: null,
        difficulty: "medium" as const, questionType: "numeric" as QType,
        targetLevel: tax === "solo" ? "relational" : "apply", marks: PERS_MARKS },
      { slot: anchors.length + 2, kind: "personalized" as const, concept: null,
        difficulty: "medium" as const, questionType: "reasoning" as QType,
        targetLevel: tax === "solo" ? "relational" : "analyze", marks: PERS_MARKS },
      { slot: anchors.length + 3, kind: "revision" as const, concept: null,
        difficulty: "easy-medium" as const, questionType: "short-answer" as QType,
        targetLevel: tax === "solo" ? "unistructural" : "understand", marks: REV_MARKS },
    ];
    const totalMarks = anchors.length * COMMON_MARKS + 2 * PERS_MARKS + REV_MARKS;

    const definitionId: Id<"assessmentDefinitions"> = await ctx.runMutation(
      internal.assessments.createDefinition,
      {
        classId, kind: "weekly-formative", title: "Weekly Formative — Simple Equations",
        totalMarks, durationMinutes: 30,
        eligibleConcepts: elig.concepts.map((c) => c.conceptId), slots,
      },
    );

    // Shared common questions (generated once).
    const commonIds: Id<"questions">[] = [];
    for (const s of slots.filter((x) => x.kind === "common")) {
      const c = elig.concepts.find((x) => x.conceptId === s.concept)!;
      const spec: QuestionSpec = {
        grade: c.grade, subject: c.subject, chapter: c.chapter, conceptId: c.conceptId,
        conceptName: c.name, learningObjective: c.learningObjective, competency: c.competency,
        type: s.questionType, difficulty: s.difficulty, targetLevel: s.targetLevel,
        marks: s.marks, taxonomy: tax,
      };
      const { q, validated } = await generateValidated(ctx, spec, s.slot * 10);
      commonIds.push(
        await ctx.runMutation(internal.assessments.insertQuestion, {
          definitionId, slot: s.slot, conceptId: c.conceptId, type: s.questionType,
          difficulty: s.difficulty, targetLevel: s.targetLevel, marks: s.marks,
          question: q, generatedForStudentId: null, validated,
        }),
      );
    }

    const persSlots = slots.filter((x) => x.kind !== "common");
    const conceptCtx: ConceptContext[] = elig.concepts.map((c) => ({
      conceptId: c.conceptId, teachingOrder: c.teachingOrder,
      prerequisiteOfCount: c.prerequisiteOfCount,
    }));

    const students: any[] = await ctx.runQuery(api.students.listStudents, { classId });
    const perStudent: { studentId: string; instanceId: Id<"assessmentInstances"> }[] = [];

    for (const st of students) {
      const profile: any = await ctx.runQuery(internal.students.getProfileInternal, {
        studentId: st.studentId,
      });
      if (!profile) continue; // baseline must have run first

      const blueprint = buildBlueprint(
        {
          eligibleConcepts: conceptCtx,
          conceptMastery: profile.conceptMastery,
          misconceptions: profile.misconceptions.map((m: any) => ({
            code: m.code, occurrences: m.occurrences,
          })),
          latestTeachingOrder: elig.latestTeachingOrder,
        },
        persSlots.length,
      );

      const studentQ: Id<"questions">[] = [];
      for (let i = 0; i < persSlots.length; i++) {
        const s = persSlots[i];
        const bp = blueprint[i] ?? blueprint[blueprint.length - 1];
        const c = elig.concepts.find((x) => x.conceptId === bp.conceptId)!;
        const misc = profile.misconceptions[0]?.code as string | undefined;
        const spec: QuestionSpec = {
          grade: c.grade, subject: c.subject, chapter: c.chapter, conceptId: c.conceptId,
          conceptName: c.name, learningObjective: c.learningObjective, competency: c.competency,
          type: s.questionType,
          difficulty: s.kind === "revision" ? "easy-medium" : (bp.difficulty as any),
          targetLevel: s.kind === "revision" ? s.targetLevel : bp.targetLevel,
          marks: s.marks, taxonomy: tax,
          misconceptionTarget: s.questionType === "reasoning" ? misc : undefined,
          skillCard: profile.skillMarkdown, // <-- the student's skill.md drives personalization
        };
        const { q, validated } = await generateValidated(ctx, spec, s.slot * 100 + i);
        studentQ.push(
          await ctx.runMutation(internal.assessments.insertQuestion, {
            definitionId, slot: s.slot, conceptId: c.conceptId, type: s.questionType,
            difficulty: spec.difficulty, targetLevel: spec.targetLevel, marks: s.marks,
            question: q, generatedForStudentId: st.studentId, validated,
          }),
        );
      }

      const instanceId: Id<"assessmentInstances"> = await ctx.runMutation(
        internal.assessments.createInstance,
        {
          studentId: st.studentId, classId, definitionId, kind: "personalized",
          questionIds: [...commonIds, ...studentQ], profileVersion: profile.profileVersion,
        },
      );
      perStudent.push({ studentId: st.studentId, instanceId });
    }

    return { definitionId, totalMarks, commonQuestions: commonIds.length, perStudent };
  },
});
