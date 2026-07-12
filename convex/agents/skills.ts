/**
 * Skill Authoring Agent (Hermes) — the student's personalization `skill.md`.
 *
 * The user's key idea: each student profile carries a natural-language skill card
 * (markdown). The deterministic core owns the *numbers* (mastery, misconceptions);
 * Hermes turns those numbers + history into a compact, instruction-shaped skill.md
 * that the Question Generation Agent then reads as personalization context.
 *
 * skill.md is regenerated after every evaluation, so it always reflects the
 * latest profile. It is Hermes-authored prose — never a source of truth for marks.
 */

import { hermesText, type HermesResult } from "../lib/hermes.js";

export type SkillInput = {
  studentName: string;
  grade: number;
  subject: string;
  chapter: string;
  taxonomy: "blooms" | "solo";
  conceptMastery: Record<string, number>;
  misconceptions: { code: string; occurrences: number }[];
  recommendedDifficulty: string;
  trend?: string;
  isBaseline: boolean; // true when no evaluation has landed yet
  recentFeedback?: string[]; // latest per-question feedback lines, for flavor
};

const SYSTEM = `You are Hermes, authoring a personalization "skill card" for one student.
This is a markdown file (skill.md) that another AI agent will read before writing
that student's next quiz. Keep it tight, factual, and actionable.

Structure it with these sections exactly:
# Student Skill Card
## Snapshot        (1-2 sentences on where the student is)
## Strengths       (bullet list of strong concepts)
## Focus Areas     (bullet list: weak concepts + why, most important first)
## Misconceptions  (bullet list of recurring errors to probe, or "None recorded")
## Personalization Directives  (imperative bullets telling the question author how
                                to pitch difficulty, cognitive level, scaffolding,
                                and which misconceptions to target)

Rules:
- Ground every claim in the supplied numbers; do not invent history.
- If this is a baseline (no evaluations yet), say so and keep directives generic.
- Output ONLY the markdown. No code fences, no preamble.`;

export async function authorSkillMarkdown(
  input: SkillInput,
): Promise<HermesResult<string>> {
  const user = JSON.stringify({
    student: input.studentName,
    grade: input.grade,
    subject: input.subject,
    chapter: input.chapter,
    taxonomy: input.taxonomy,
    isBaseline: input.isBaseline,
    conceptMastery: input.conceptMastery,
    misconceptions: input.misconceptions,
    recommendedDifficulty: input.recommendedDifficulty,
    trend: input.trend ?? null,
    recentFeedback: input.recentFeedback ?? [],
  });

  return hermesText(
    [
      { role: "system", content: SYSTEM },
      { role: "user", content: user },
    ],
    { temperature: 0.5, maxTokens: 1200 },
  );
}

/**
 * Deterministic fallback skill.md, used when Hermes is unreachable so the
 * pipeline never blocks. Plain, honest, and clearly marked as a fallback.
 */
export function fallbackSkillMarkdown(input: SkillInput): string {
  const sorted = Object.entries(input.conceptMastery).sort((a, b) => a[1] - b[1]);
  const weak = sorted.filter(([, m]) => m < 70);
  const strong = sorted.filter(([, m]) => m >= 70);
  const line = (e: [string, number]) => `- ${e[0]} — ${Math.round(e[1])}%`;
  return `# Student Skill Card
## Snapshot
${input.studentName}${input.isBaseline ? " (baseline — no evaluations yet)" : ""}. Recommended difficulty: ${input.recommendedDifficulty}.

## Strengths
${strong.length ? strong.map(line).join("\n") : "- None recorded yet"}

## Focus Areas
${weak.length ? weak.map(line).join("\n") : "- None recorded yet"}

## Misconceptions
${
  input.misconceptions.length
    ? input.misconceptions.map((m) => `- ${m.code} (×${m.occurrences})`).join("\n")
    : "- None recorded"
}

## Personalization Directives
- Target the lowest-mastery concepts first.
- Pitch difficulty at "${input.recommendedDifficulty}".
- Scaffold concepts below 40% mastery.
${input.misconceptions.map((m) => `- Probe the "${m.code}" misconception.`).join("\n")}

<!-- fallback: generated deterministically because Hermes was unavailable -->
`;
}
