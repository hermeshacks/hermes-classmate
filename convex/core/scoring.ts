/**
 * Deterministic answer scoring for objective question types (core/ — never Hermes).
 *
 * Handles MCQ, numeric (with tolerance), and exact short answers. Reasoning
 * responses are NOT scored here — they route to the Hermes semantic evaluator,
 * and even then the deterministic core recomputes the final total from the
 * rubric marks Hermes assigns (doc §4.17: "Final totals are recalculated by the
 * deterministic core, never taken directly from Hermes.").
 */

export type ObjectiveQuestion = {
  type: "mcq" | "numeric" | "short-answer";
  marks: number;
  answerKey: string;
  acceptableAnswers: string[];
  tolerance?: number;
};

export type ObjectiveResult = {
  marksEarned: number;
  correct: boolean;
  confidence: number; // deterministic checks are always fully confident
};

export function scoreObjective(
  q: ObjectiveQuestion,
  response: string,
): ObjectiveResult {
  const given = response.trim();
  const accepted = [q.answerKey, ...q.acceptableAnswers].map(norm);

  let correct = false;
  if (q.type === "numeric") {
    const val = parseNumber(given);
    correct =
      val !== null &&
      accepted.some((a) => {
        const target = parseNumber(a);
        if (target === null) return false;
        return Math.abs(val - target) <= (q.tolerance ?? 0);
      });
  } else {
    correct = accepted.includes(norm(given));
  }

  return {
    marksEarned: correct ? q.marks : 0,
    correct,
    confidence: 1,
  };
}

/** Whether a question type is graded deterministically vs. by Hermes. */
export function isObjective(type: string): boolean {
  return type === "mcq" || type === "numeric" || type === "short-answer";
}

function norm(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

function parseNumber(s: string): number | null {
  // Accept "x = 5", "5", "5.0", fractions like "3/2".
  const cleaned = s.replace(/^.*=\s*/, "").trim();
  const frac = cleaned.match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)$/);
  if (frac) {
    const d = Number(frac[2]);
    return d === 0 ? null : Number(frac[1]) / d;
  }
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}
