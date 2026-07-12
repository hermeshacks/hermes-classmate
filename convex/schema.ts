import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { authTables } from "@convex-dev/auth/server";

/**
 * MVP data model for the Personalized CBSE Assessment Intelligence Platform.
 *
 * Design rule (from the architecture doc): deterministic state lives in plain
 * fields the `core/` engines own; everything Hermes (the LLM gateway) produces is
 * clearly marked (question wording, semantic evaluation, the per-student skill.md).
 * Nothing an agent writes becomes a final mark without the deterministic core.
 *
 * Scope kept intentionally narrow: CBSE · Grade 7 · Mathematics · Simple Equations.
 */

// A question difficulty band.
const difficulty = v.union(
  v.literal("easy"),
  v.literal("easy-medium"),
  v.literal("medium"),
  v.literal("medium-hard"),
  v.literal("hard"),
);

// Question response types supported in the MVP.
const questionType = v.union(
  v.literal("mcq"),
  v.literal("numeric"),
  v.literal("short-answer"),
  v.literal("reasoning"),
);

// Bloom's cognitive levels (default taxonomy). SOLO levels are stored as strings
// too so the evaluation engine can switch taxonomy without a schema migration.
const taxonomyLevel = v.string();

export default defineSchema({
  // Convex Auth tables (users, authSessions, authAccounts, …) for school login.
  ...authTables,

  // ---- Curriculum knowledge base (seeded, never invented by Hermes) --------
  concepts: defineTable({
    conceptId: v.string(), // e.g. "one-step-equations"
    board: v.string(),
    grade: v.number(),
    subject: v.string(),
    chapter: v.string(),
    name: v.string(),
    learningObjective: v.string(),
    competency: v.string(),
    prerequisites: v.array(v.string()),
    teachingOrder: v.number(),
  }).index("by_conceptId", ["conceptId"]),

  // ---- Teacher planning + teaching progress --------------------------------
  teacherPlans: defineTable({
    teacherId: v.string(),
    classId: v.string(),
    month: v.string(), // "2026-07"
    weeks: v.array(
      v.object({
        weekNumber: v.number(),
        conceptIds: v.array(v.string()),
      }),
    ),
    active: v.boolean(),
  }).index("by_class", ["classId"]),

  // What has actually been taught — gates which concepts an assessment may use.
  teachingProgress: defineTable({
    classId: v.string(),
    conceptId: v.string(),
    status: v.union(
      v.literal("completed"),
      v.literal("in-progress"),
      v.literal("planned"),
      v.literal("postponed"),
      v.literal("skipped"),
    ),
    updatedAt: v.number(),
  }).index("by_class_concept", ["classId", "conceptId"]),

  // ---- Students + learning profiles ----------------------------------------
  students: defineTable({
    studentId: v.string(),
    classId: v.string(),
    name: v.string(),
    // Captured at self-enrollment (student opens a broadcast link). Optional so
    // the seeded demo students remain valid.
    rollNo: v.optional(v.string()),
    grade: v.optional(v.number()),
    enrolledAt: v.optional(v.number()),
  })
    .index("by_studentId", ["studentId"])
    .index("by_class", ["classId"]),

  studentProfiles: defineTable({
    studentId: v.string(),
    classId: v.string(),
    // Deterministic mastery, owned by core/mastery.ts. 0-100 per concept.
    conceptMastery: v.record(v.string(), v.number()),
    // How much evidence backs each concept's mastery (relevant question count).
    evidenceCount: v.record(v.string(), v.number()),
    misconceptions: v.array(
      v.object({ code: v.string(), occurrences: v.number() }),
    ),
    recommendedDifficulty: difficulty,
    lastAssessmentAt: v.optional(v.number()),
    trend: v.optional(v.string()), // "improving" | "flat" | "declining"
    // Hermes-authored personalization card for this student, stored as markdown.
    skillMarkdown: v.string(),
    skillVersion: v.number(),
    // Bumped on every mastery write; stamped onto assessment instances for audit.
    profileVersion: v.number(),
    isBaseline: v.boolean(), // true until the first evaluation lands
  }).index("by_studentId", ["studentId"]),

  // ---- Assessment definition (the shared educational contract) -------------
  assessmentDefinitions: defineTable({
    classId: v.string(),
    kind: v.union(v.literal("baseline"), v.literal("weekly-formative")),
    title: v.string(),
    totalMarks: v.number(),
    durationMinutes: v.number(),
    eligibleConcepts: v.array(v.string()),
    // The class-wide slot structure. Personalized slots have concept === null.
    slots: v.array(
      v.object({
        slot: v.number(),
        kind: v.union(
          v.literal("common"),
          v.literal("personalized"),
          v.literal("revision"),
        ),
        concept: v.union(v.string(), v.null()),
        difficulty,
        questionType,
        targetLevel: taxonomyLevel, // e.g. "apply" (Bloom) or "relational" (SOLO)
        marks: v.number(),
      }),
    ),
    createdAt: v.number(),
  }).index("by_class", ["classId"]),

  // ---- Question bank (Hermes wording, deterministic answer key) ------------
  questions: defineTable({
    definitionId: v.id("assessmentDefinitions"),
    slot: v.number(),
    conceptId: v.string(),
    type: questionType,
    difficulty,
    targetLevel: taxonomyLevel,
    marks: v.number(),
    prompt: v.string(),
    options: v.optional(v.array(v.string())), // MCQ only
    answerKey: v.string(),
    acceptableAnswers: v.array(v.string()),
    tolerance: v.optional(v.number()), // numeric answers
    rubric: v.array(v.object({ criterion: v.string(), marks: v.number() })),
    expectedReasoning: v.optional(v.string()),
    misconceptionProbe: v.optional(v.string()),
    // Provenance: which student a personalized variant was generated for (null = shared).
    generatedForStudentId: v.union(v.string(), v.null()),
    validated: v.boolean(),
  })
    .index("by_definition", ["definitionId"])
    .index("by_definition_slot", ["definitionId", "slot"]),

  // ---- Per-student assessment instance (immutable once started) ------------
  assessmentInstances: defineTable({
    studentId: v.string(),
    classId: v.string(),
    definitionId: v.id("assessmentDefinitions"),
    kind: v.union(v.literal("baseline"), v.literal("personalized")),
    questionIds: v.array(v.id("questions")),
    profileVersion: v.number(),
    status: v.union(
      v.literal("not-started"),
      v.literal("in-progress"),
      v.literal("submitted"),
      v.literal("evaluating"),
      v.literal("completed"),
      v.literal("review-required"),
    ),
    createdAt: v.number(),
  })
    .index("by_student", ["studentId"])
    .index("by_definition", ["definitionId"]),

  // ---- Submissions + evaluations -------------------------------------------
  submissions: defineTable({
    instanceId: v.id("assessmentInstances"),
    studentId: v.string(),
    answers: v.array(
      v.object({
        questionId: v.id("questions"),
        response: v.string(),
        confidence: v.optional(v.number()), // 0-1 self-reported
      }),
    ),
    submittedAt: v.number(),
  }).index("by_instance", ["instanceId"]),

  evaluations: defineTable({
    instanceId: v.id("assessmentInstances"),
    studentId: v.string(),
    taxonomy: v.string(), // "blooms" | "solo"
    perQuestion: v.array(
      v.object({
        questionId: v.id("questions"),
        conceptId: v.string(),
        marksAvailable: v.number(),
        marksEarned: v.number(),
        method: v.union(v.literal("deterministic"), v.literal("hermes")),
        demonstratedLevel: taxonomyLevel, // taxonomy level the answer reached
        targetLevel: taxonomyLevel,
        misconception: v.union(v.string(), v.null()),
        confidence: v.number(), // evaluator confidence 0-1
        feedback: v.string(),
        needsReview: v.boolean(),
      }),
    ),
    totalMarksAvailable: v.number(),
    totalMarksEarned: v.number(),
    evaluatedAt: v.number(),
  })
    .index("by_instance", ["instanceId"])
    .index("by_student", ["studentId"]),

  // ---- Broadcasts (teacher shares a test via a link/code) ------------------
  broadcasts: defineTable({
    token: v.string(), // short shareable code, e.g. "MATH-7A-3F9K"
    classId: v.string(),
    definitionId: v.id("assessmentDefinitions"),
    kind: v.union(v.literal("baseline"), v.literal("personalized")),
    title: v.string(),
    active: v.boolean(),
    createdAt: v.number(),
  }).index("by_token", ["token"]).index("by_class", ["classId"]),

  // ---- Teacher <-> student chat --------------------------------------------
  messages: defineTable({
    classId: v.string(),
    studentId: v.string(),
    sender: v.union(v.literal("teacher"), v.literal("student")),
    text: v.string(),
    createdAt: v.number(),
    readByTeacher: v.boolean(),
    readByStudent: v.boolean(),
  }).index("by_student", ["studentId"]),

  // ---- Payments (Dodo Payments) --------------------------------------------
  payments: defineTable({
    // Our reference passed to Dodo as metadata, so the webhook can map back.
    classId: v.string(),
    sessionId: v.optional(v.string()), // Dodo checkout session id
    paymentId: v.optional(v.string()), // Dodo payment id (from webhook)
    status: v.string(), // "pending" | "succeeded" | "failed"
    amount: v.optional(v.number()),
    currency: v.optional(v.string()),
    productId: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_class", ["classId"])
    .index("by_session", ["sessionId"]),

  // ---- Ops / audit ----------------------------------------------------------
  hermesRuns: defineTable({
    agent: v.string(), // "question-generation" | "semantic-evaluation" | "skill-authoring"
    studentId: v.optional(v.string()),
    model: v.string(),
    ok: v.boolean(),
    latencyMs: v.number(),
    error: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_agent", ["agent"]),
});
