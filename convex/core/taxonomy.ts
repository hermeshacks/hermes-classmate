/**
 * Cognitive taxonomy support — Bloom's and SOLO.
 *
 * The evaluation engine tags every answer with the level of thinking it
 * demonstrated. Mastery is then weighted by how far the demonstrated level fell
 * short of (or exceeded) the level the question targeted, so a student who only
 * "remembers" on an "apply" question earns partial mastery credit even at full
 * marks — and vice versa. This keeps the numeric profile honest about *depth*,
 * not just correctness.
 *
 * Deterministic: no LLM decides these weights.
 */

export type TaxonomyName = "blooms" | "solo";

// Ordered low -> high. Index doubles as the ordinal used for weighting.
export const BLOOMS: string[] = [
  "remember",
  "understand",
  "apply",
  "analyze",
  "evaluate",
  "create",
];

export const SOLO: string[] = [
  "prestructural",
  "unistructural",
  "multistructural",
  "relational",
  "extended-abstract",
];

export function levels(taxonomy: TaxonomyName): string[] {
  return taxonomy === "solo" ? SOLO : BLOOMS;
}

export function activeTaxonomy(): TaxonomyName {
  return (process.env.TAXONOMY as TaxonomyName) === "solo" ? "solo" : "blooms";
}

export function ordinal(taxonomy: TaxonomyName, level: string): number {
  const idx = levels(taxonomy).indexOf(level.toLowerCase().trim());
  return idx < 0 ? 0 : idx;
}

/**
 * Depth multiplier applied to a concept's raw score for one answer.
 *
 * If the answer reaches at least the targeted level -> full credit (1.0).
 * If it falls short -> scaled down by how many levels below target it landed,
 * floored at 0.5 so a correct-but-shallow answer is never worth nothing.
 */
export function depthMultiplier(
  taxonomy: TaxonomyName,
  targetLevel: string,
  demonstratedLevel: string,
): number {
  const span = levels(taxonomy).length - 1;
  const target = ordinal(taxonomy, targetLevel);
  const shown = ordinal(taxonomy, demonstratedLevel);
  if (shown >= target) return 1;
  const shortfall = (target - shown) / span; // 0..1
  return Math.max(0.5, 1 - shortfall);
}
