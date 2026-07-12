/**
 * Deterministic question validation (core/ — never Hermes).
 *
 * A generated question is not trusted just because it is valid JSON. These are
 * the deterministic gates from doc §4.14; the Hermes-assisted checks (ambiguity,
 * age-appropriateness) are out of MVP scope.
 */

import type { GeneratedQuestion } from "../agents/generation.js";

export type ValidationResult = { ok: boolean; errors: string[] };

export function validateQuestion(
  type: "mcq" | "numeric" | "short-answer" | "reasoning",
  marks: number,
  q: GeneratedQuestion,
): ValidationResult {
  const errors: string[] = [];

  if (!q.prompt || q.prompt.trim().length < 5) errors.push("prompt too short");
  if (!q.answerKey || q.answerKey.trim() === "")
    errors.push("missing answerKey");

  // Rubric marks must equal question marks.
  const rubricSum = (q.rubric ?? []).reduce((s, r) => s + (r.marks ?? 0), 0);
  if (Math.abs(rubricSum - marks) > 1e-6)
    errors.push(`rubric marks ${rubricSum} != question marks ${marks}`);

  if (type === "mcq") {
    if (!q.options || q.options.length < 2)
      errors.push("mcq needs >=2 options");
    else {
      const matches = q.options.filter(
        (o) => o.trim().toLowerCase() === q.answerKey.trim().toLowerCase(),
      );
      if (matches.length !== 1)
        errors.push("mcq answerKey must match exactly one option");
    }
  }

  if (type === "numeric") {
    if (!Number.isFinite(Number(q.answerKey.replace(/^.*=\s*/, "").trim())))
      errors.push("numeric answerKey is not a number");
  }

  return { ok: errors.length === 0, errors };
}
