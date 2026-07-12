/**
 * Deterministic personalization blueprint (core/ — never Hermes).
 *
 * Given a student's profile + which concepts have actually been taught, decide
 * WHAT each personalized slot should target (concept, difficulty, taxonomy
 * level). Hermes later only writes the *wording* for these decisions.
 *
 * Priority score (doc §4.11):
 *   0.50 * mastery gap
 * + 0.25 * misconception recurrence
 * + 0.15 * curriculum recency
 * + 0.10 * prerequisite importance
 */

import {
  activeTaxonomy,
  levels,
  type TaxonomyName,
} from "./taxonomy.js";
import { recommendedDifficulty, type DifficultyBand } from "./mastery.js";

export type ConceptContext = {
  conceptId: string;
  teachingOrder: number;
  prerequisiteOfCount: number; // how many taught concepts depend on this one
};

export type BlueprintInput = {
  eligibleConcepts: ConceptContext[]; // only concepts actually taught
  conceptMastery: Record<string, number>;
  misconceptions: { code: string; occurrences: number; conceptId?: string }[];
  latestTeachingOrder: number; // highest teachingOrder among taught concepts
};

export type SlotBlueprint = {
  conceptId: string;
  difficulty: DifficultyBand;
  targetLevel: string;
  priority: number;
};

export function priorityScore(
  concept: ConceptContext,
  ctx: BlueprintInput,
): number {
  const mastery = ctx.conceptMastery[concept.conceptId] ?? 0;
  const masteryGap = (100 - mastery) / 100; // 0..1

  const misc = ctx.misconceptions
    .filter((m) => m.conceptId === concept.conceptId)
    .reduce((s, m) => s + m.occurrences, 0);
  const misconceptionRecurrence = Math.min(1, misc / 3); // saturate at 3

  const recency =
    ctx.latestTeachingOrder > 0
      ? concept.teachingOrder / ctx.latestTeachingOrder
      : 0;

  const prereqImportance = Math.min(1, concept.prerequisiteOfCount / 3);

  return (
    0.5 * masteryGap +
    0.25 * misconceptionRecurrence +
    0.15 * recency +
    0.1 * prereqImportance
  );
}

/**
 * Difficulty band -> the taxonomy level a personalized item should target.
 * Weaker students are pushed toward foundational levels; strong students toward
 * higher-order thinking. Works for either taxonomy by index.
 */
export function targetLevelForDifficulty(
  difficulty: DifficultyBand,
  taxonomy: TaxonomyName = activeTaxonomy(),
): string {
  const l = levels(taxonomy);
  // 5-band difficulty mapped across the taxonomy ladder.
  const idxByBand: Record<DifficultyBand, number> = {
    easy: 0,
    "easy-medium": 1,
    medium: 2,
    "medium-hard": 3,
    hard: 4,
  };
  const idx = Math.min(l.length - 1, idxByBand[difficulty]);
  return l[idx];
}

/** Rank eligible concepts and fill `slotCount` personalized slots. */
export function buildBlueprint(
  input: BlueprintInput,
  slotCount: number,
): SlotBlueprint[] {
  const ranked = input.eligibleConcepts
    .map((c) => ({ c, priority: priorityScore(c, input) }))
    .sort((a, b) => b.priority - a.priority);

  const slots: SlotBlueprint[] = [];
  for (let i = 0; i < slotCount && ranked.length > 0; i++) {
    // Round-robin through ranked concepts if there are fewer concepts than slots.
    const { c, priority } = ranked[i % ranked.length];
    const mastery = input.conceptMastery[c.conceptId] ?? 0;
    const difficulty = recommendedDifficulty(mastery);
    slots.push({
      conceptId: c.conceptId,
      difficulty,
      targetLevel: targetLevelForDifficulty(difficulty),
      priority: Number(priority.toFixed(3)),
    });
  }
  return slots;
}
