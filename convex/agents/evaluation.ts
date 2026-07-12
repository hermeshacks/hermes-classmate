/**
 * Semantic Evaluation Agent (Hermes).
 *
 * Only invoked for answers that can't be graded deterministically (reasoning
 * responses, partial-credit short answers). Hermes proposes marks against the
 * rubric, the demonstrated taxonomy level, any misconception, and feedback — but
 * the deterministic core recomputes the final total and never trusts Hermes for
 * the mark of an objective item.
 */

import { hermesJSON, type HermesResult } from "../lib/hermes.js";

export type EvalSpec = {
  taxonomy: "blooms" | "solo";
  taxonomyLevels: string[]; // ordered low->high, so Hermes picks a valid label
  prompt: string;
  marks: number;
  rubric: { criterion: string; marks: number }[];
  expectedReasoning?: string;
  targetLevel: string;
  studentResponse: string;
};

export type SemanticEvaluation = {
  marksEarned: number;
  demonstratedLevel: string; // one of taxonomyLevels
  misconception: string | null; // short code, or null
  confidence: number; // 0..1
  feedback: string; // student-facing, one or two sentences
};

const SYSTEM = `You are Hermes, a fair and consistent CBSE grader.
You grade ONE open response against a rubric.
Rules:
- Award marks per rubric criterion; marksEarned must be between 0 and the max marks.
- Classify the cognitive level the answer actually demonstrated using EXACTLY one
  of the provided taxonomy level labels.
- Identify a misconception as a short kebab-case code if one is clearly present, else null.
- confidence reflects how sure you are (1.0 = certain, lower when the answer is ambiguous).
- Be encouraging but specific in feedback.
- Reply with a single JSON object only, no prose, no markdown fences.`;

export async function evaluateReasoning(
  spec: EvalSpec,
): Promise<HermesResult<SemanticEvaluation>> {
  const user = JSON.stringify({
    task: "grade_open_response",
    taxonomy: spec.taxonomy,
    validTaxonomyLevels: spec.taxonomyLevels,
    targetTaxonomyLevel: spec.targetLevel,
    question: spec.prompt,
    maxMarks: spec.marks,
    rubric: spec.rubric,
    expectedReasoning: spec.expectedReasoning ?? null,
    studentResponse: spec.studentResponse,
    requiredJsonShape: {
      marksEarned: "number",
      demonstratedLevel: "string (one of validTaxonomyLevels)",
      misconception: "string | null",
      confidence: "number 0..1",
      feedback: "string",
    },
  });

  return hermesJSON<SemanticEvaluation>(
    [
      { role: "system", content: SYSTEM },
      { role: "user", content: user },
    ],
    { temperature: 0.2, maxTokens: 700 },
  );
}
