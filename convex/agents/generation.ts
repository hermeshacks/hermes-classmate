/**
 * Question Generation Agent (Hermes).
 *
 * The deterministic engine decides WHAT is needed (concept, difficulty, type,
 * taxonomy level, marks); Hermes only produces age-appropriate wording, the
 * answer key, and a rubric. It never decides eligibility, marks, or allocation.
 *
 * Pure module: takes a spec, returns a validated-shape draft question (or an
 * error). Convex actions persist it and run deterministic validation.
 */

import { hermesJSON, type HermesResult } from "../lib/hermes.js";

export type QuestionSpec = {
  grade: number;
  subject: string;
  chapter: string;
  conceptId: string;
  conceptName: string;
  learningObjective: string;
  competency: string;
  type: "mcq" | "numeric" | "short-answer" | "reasoning";
  difficulty: string;
  targetLevel: string; // taxonomy level to pitch the question at
  marks: number;
  taxonomy: "blooms" | "solo";
  misconceptionTarget?: string; // probe a known misconception
  excludePrompts?: string[]; // recently-seen questions to avoid duplicating
  skillCard?: string; // the student's skill.md, as personalization context
};

export type GeneratedQuestion = {
  prompt: string;
  options?: string[]; // MCQ only, exactly one correct
  answerKey: string;
  acceptableAnswers: string[];
  tolerance?: number;
  rubric: { criterion: string; marks: number }[];
  expectedReasoning?: string;
  misconceptionProbe?: string;
};

const SYSTEM = `You are Hermes, an expert CBSE question author.
You write ONE assessment question that exactly matches a given specification.
Rules:
- Stay strictly within the given concept and chapter. Do not invent new topics.
- Pitch the cognitive demand at the requested taxonomy level.
- The rubric marks MUST sum to exactly the requested total marks.
- For MCQ: provide exactly 4 options with exactly one correct; answerKey is the correct option text.
- For numeric: answerKey is the number; include a tolerance if rounding is reasonable.
- Reply with a single JSON object only, no prose, no markdown fences.`;

export async function generateQuestion(
  spec: QuestionSpec,
): Promise<HermesResult<GeneratedQuestion>> {
  const user = JSON.stringify(
    {
      task: "generate_question",
      taxonomy: spec.taxonomy,
      grade: spec.grade,
      subject: spec.subject,
      chapter: spec.chapter,
      concept: spec.conceptName,
      conceptId: spec.conceptId,
      learningObjective: spec.learningObjective,
      competency: spec.competency,
      questionType: spec.type,
      difficulty: spec.difficulty,
      targetTaxonomyLevel: spec.targetLevel,
      marks: spec.marks,
      probeMisconception: spec.misconceptionTarget ?? null,
      avoidTheseRecentQuestions: spec.excludePrompts ?? [],
      // Personalization context: the student's skill.md. Use it to tune scenario,
      // scaffolding, and cognitive pitch — but stay within the spec above.
      studentSkillCard: spec.skillCard ?? null,
      requiredJsonShape: {
        prompt: "string",
        options: "string[] (MCQ only)",
        answerKey: "string",
        acceptableAnswers: "string[]",
        tolerance: "number (numeric only, optional)",
        rubric: "[{criterion: string, marks: number}]",
        expectedReasoning: "string (reasoning/short-answer)",
        misconceptionProbe: "string (optional)",
      },
    },
    null,
    0,
  );

  return hermesJSON<GeneratedQuestion>(
    [
      { role: "system", content: SYSTEM },
      { role: "user", content: user },
    ],
    { temperature: 0.6, maxTokens: 1200 },
  );
}

/**
 * Coerce a raw Hermes reply into a well-typed GeneratedQuestion. LLMs frequently
 * emit numbers where strings are expected (answerKey: 4, options: [1,2,3]), which
 * both crashes deterministic validation and violates the Convex string schema on
 * insert. Normalizing here keeps every downstream stage on solid ground.
 */
export function normalizeGenerated(raw: any): GeneratedQuestion {
  const s = (x: any) => (x === undefined || x === null ? "" : String(x));
  const q = raw ?? {};
  const tol = Number(q.tolerance);
  return {
    prompt: s(q.prompt),
    options: Array.isArray(q.options) ? q.options.map(s) : undefined,
    answerKey: s(q.answerKey),
    acceptableAnswers: Array.isArray(q.acceptableAnswers)
      ? q.acceptableAnswers.map(s)
      : [],
    tolerance: Number.isFinite(tol) ? tol : undefined,
    rubric: Array.isArray(q.rubric)
      ? q.rubric.map((r: any) => ({ criterion: s(r?.criterion), marks: Number(r?.marks) || 0 }))
      : [],
    expectedReasoning: q.expectedReasoning == null ? undefined : s(q.expectedReasoning),
    misconceptionProbe: q.misconceptionProbe == null ? undefined : s(q.misconceptionProbe),
  };
}
