import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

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

const appRole = v.union(
  v.literal("school_admin"),
  v.literal("teacher"),
  v.literal("student"),
);

// Bloom's cognitive levels (default taxonomy). SOLO levels are stored as strings
// too so the evaluation engine can switch taxonomy without a schema migration.
const taxonomyLevel = v.string();

export default defineSchema({
  // ---- App authentication + workspace ownership ---------------------------
  users: defineTable({
    externalId: v.string(),
    email: v.optional(v.string()),
    fullName: v.string(),
    role: appRole,
    onboardingCompleted: v.boolean(),
    schoolId: v.optional(v.id("schools")),
    linkedStudentId: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_externalId", ["externalId"]),

  schools: defineTable({
    name: v.string(),
    slug: v.string(),
    onboardingStatus: v.union(
      v.literal("draft"),
      v.literal("billing_pending"),
      v.literal("active"),
    ),
    subscriptionStatus: v.union(
      v.literal("none"),
      v.literal("trial"),
      v.literal("active"),
      v.literal("past_due"),
    ),
    dodoCustomerId: v.optional(v.string()),
    dodoSubscriptionId: v.optional(v.string()),
    planLabel: v.optional(v.string()),
    createdBy: v.optional(v.id("users")),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_slug", ["slug"]),

  processedWebhookEvents: defineTable({
    provider: v.literal("dodo"),
    eventId: v.string(),
    eventType: v.string(),
    processedAt: v.number(),
  }).index("by_provider_event", ["provider", "eventId"]),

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
  }).index("by_studentId", ["studentId"]),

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
  }).index("by_instance", ["instanceId"]),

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
