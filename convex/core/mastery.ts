/**
 * Deterministic mastery calculation (core/ — never Hermes).
 *
 * Rules from the doc:
 *   current mastery for a concept = marksEarned / marksAvailable * 100
 *   profile update = 0.7 * previous + 0.3 * current   (or current if no history)
 *   evidence confidence tiers: 0-1 insufficient, 2-3 low, 4+ normal
 *   Guardrail: never label mastered/failed off a single answer.
 *
 * Taxonomy depth (core/taxonomy.ts) scales each answer's score so a shallow but
 * correct answer contributes less mastery than a deep one.
 */

import {
  activeTaxonomy,
  depthMultiplier,
  type TaxonomyName,
} from "./taxonomy.js";

export type ScoredAnswer = {
  conceptId: string;
  marksAvailable: number;
  marksEarned: number;
  targetLevel: string;
  demonstratedLevel: string;
};

export type DifficultyBand =
  | "easy"
  | "easy-medium"
  | "medium"
  | "medium-hard"
  | "hard";

const EWMA_PREV = 0.7;
const EWMA_CURR = 0.3;

/** Roll a set of scored answers up to per-concept current-assessment mastery. */
export function conceptMasteryFromAnswers(
  answers: ScoredAnswer[],
  taxonomy: TaxonomyName = activeTaxonomy(),
): Record<string, { mastery: number; relevantQuestions: number }> {
  const acc: Record<string, { earned: number; available: number; n: number }> =
    {};
  for (const a of answers) {
    const depth = depthMultiplier(taxonomy, a.targetLevel, a.demonstratedLevel);
    const bucket = (acc[a.conceptId] ??= { earned: 0, available: 0, n: 0 });
    bucket.earned += a.marksEarned * depth;
    bucket.available += a.marksAvailable;
    bucket.n += 1;
  }
  const out: Record<string, { mastery: number; relevantQuestions: number }> = {};
  for (const [concept, b] of Object.entries(acc)) {
    out[concept] = {
      mastery: b.available > 0 ? clamp((b.earned / b.available) * 100) : 0,
      relevantQuestions: b.n,
    };
  }
  return out;
}

/** Blend current-assessment mastery into the stored profile mastery. */
export function blendMastery(
  previous: number | undefined,
  current: number,
): number {
  if (previous === undefined) return clamp(current);
  return clamp(EWMA_PREV * previous + EWMA_CURR * current);
}

export type EvidenceConfidence = "insufficient" | "low" | "normal";

export function evidenceConfidence(relevantQuestions: number): EvidenceConfidence {
  if (relevantQuestions <= 1) return "insufficient";
  if (relevantQuestions <= 3) return "low";
  return "normal";
}

/**
 * Recommended difficulty band from a mastery score (doc §4.11 table).
 * Below 40 -> easy-medium, 40-69 -> medium, 70-84 -> medium-hard, 85+ -> hard.
 */
export function recommendedDifficulty(mastery: number): DifficultyBand {
  if (mastery < 40) return "easy-medium";
  if (mastery < 70) return "medium";
  if (mastery < 85) return "medium-hard";
  return "hard";
}

/** Average mastery across concepts -> a single class-of-student difficulty. */
export function overallDifficulty(
  conceptMastery: Record<string, number>,
): DifficultyBand {
  const vals = Object.values(conceptMastery);
  if (vals.length === 0) return "medium";
  const avg = vals.reduce((s, v) => s + v, 0) / vals.length;
  return recommendedDifficulty(avg);
}

export function trend(previousAvg: number, currentAvg: number): string {
  const delta = currentAvg - previousAvg;
  if (delta > 5) return "improving";
  if (delta < -5) return "declining";
  return "flat";
}

function clamp(n: number): number {
  return Math.max(0, Math.min(100, n));
}
