/**
 * Evaluation Engine (doc §4.17) — the closing half of the adaptive loop.
 *
 * Routing: objective items (mcq/numeric/short-answer) are graded deterministically
 * by core/scoring.ts; reasoning items go to the Hermes semantic evaluator. Either
 * way the deterministic core recomputes the final total and the mastery update —
 * Hermes never sets a final mark. Every answer is tagged with the taxonomy level
 * it demonstrated (Bloom's/SOLO), which weights the mastery contribution.
 *
 * After the numbers are written, the student's skill.md is re-authored by Hermes
 * (with a deterministic fallback) so the next personalized test reads a fresh card.
 */

import { action, internalMutation } from "./_generated/server.js";
import { internal } from "./_generated/api.js";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel.js";
import { scoreObjective, isObjective } from "./core/scoring.js";
import {
  activeTaxonomy,
  levels,
  type TaxonomyName,
} from "./core/taxonomy.js";
import {
  conceptMasteryFromAnswers,
  blendMastery,
  overallDifficulty,
  trend,
  type ScoredAnswer,
  type DifficultyBand,
} from "./core/mastery.js";
import { evaluateReasoning } from "./agents/evaluation.js";
import { authorSkillMarkdown, fallbackSkillMarkdown } from "./agents/skills.js";
import { hermesModel } from "./lib/hermes.js";

function clampLevel(tax: TaxonomyName, level: string | undefined, fallback: string): string {
  const l = levels(tax);
  if (level && l.includes(level.toLowerCase().trim())) return level.toLowerCase().trim();
  return fallback;
}

// -------------------------------------------------------------------------
// Persistence
// -------------------------------------------------------------------------

export const writeEvaluation = internalMutation({
  args: {
    instanceId: v.id("assessmentInstances"),
    studentId: v.string(),
    taxonomy: v.string(),
    perQuestion: v.array(v.any()),
    totalMarksAvailable: v.number(),
    totalMarksEarned: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("evaluations", {
      instanceId: args.instanceId,
      studentId: args.studentId,
      taxonomy: args.taxonomy,
      perQuestion: args.perQuestion,
      totalMarksAvailable: args.totalMarksAvailable,
      totalMarksEarned: args.totalMarksEarned,
      evaluatedAt: Date.now(),
    });
  },
});

export const setInstanceStatus = internalMutation({
  args: {
    instanceId: v.id("assessmentInstances"),
    status: v.union(
      v.literal("evaluating"),
      v.literal("completed"),
      v.literal("review-required"),
    ),
  },
  handler: async (ctx, { instanceId, status }) => {
    await ctx.db.patch(instanceId, { status });
  },
});

// -------------------------------------------------------------------------
// evaluateInstance — the orchestration action
// -------------------------------------------------------------------------

export const evaluateInstance = action({
  args: { instanceId: v.id("assessmentInstances") },
  handler: async (ctx, { instanceId }) => {
    const tax = activeTaxonomy();
    const bundle: any = await ctx.runQuery(internal.assessments.getInstanceBundle, { instanceId });
    if (!bundle?.instance) throw new Error("Unknown instance");
    const submission: any = await ctx.runQuery(internal.submissions.getSubmission, { instanceId });
    if (!submission) throw new Error("No submission to evaluate");

    await ctx.runMutation(internal.evaluation.setInstanceStatus, { instanceId, status: "evaluating" });

    const { instance, questions } = bundle;
    const answerByQ = new Map<string, { response: string; confidence?: number }>(
      submission.answers.map((a: any) => [a.questionId.toString(), a]),
    );

    const perQuestion: any[] = [];
    const scored: ScoredAnswer[] = [];
    let anyReview = false;

    for (const q of questions) {
      const ans = answerByQ.get(q._id.toString());
      const response = ans?.response ?? "";
      let marksEarned = 0;
      let method: "deterministic" | "hermes" = "deterministic";
      let demonstratedLevel = levels(tax)[0];
      let misconception: string | null = null;
      let confidence = 1;
      let feedback = "";
      let needsReview = false;

      if (isObjective(q.type)) {
        const r = scoreObjective(
          { type: q.type, marks: q.marks, answerKey: q.answerKey, acceptableAnswers: q.acceptableAnswers, tolerance: q.tolerance },
          response,
        );
        marksEarned = r.marksEarned;
        // Correct objective answers demonstrate the targeted level; wrong ones the floor.
        demonstratedLevel = r.correct ? q.targetLevel : levels(tax)[0];
        feedback = r.correct ? "Correct." : `Expected: ${q.answerKey}.`;
      } else {
        // Reasoning → Hermes semantic evaluation.
        method = "hermes";
        const res = await evaluateReasoning({
          taxonomy: tax, taxonomyLevels: levels(tax), prompt: q.prompt, marks: q.marks,
          rubric: q.rubric, expectedReasoning: q.expectedReasoning, targetLevel: q.targetLevel,
          studentResponse: response,
        });
        await ctx.runMutation(internal.ops.recordHermesRun, {
          agent: "semantic-evaluation", studentId: instance.studentId, model: hermesModel(),
          ok: res.ok, latencyMs: res.latencyMs, error: res.error,
        });
        if (res.ok && res.data) {
          marksEarned = Math.max(0, Math.min(q.marks, res.data.marksEarned));
          demonstratedLevel = clampLevel(tax, res.data.demonstratedLevel, levels(tax)[0]);
          misconception = res.data.misconception ?? null;
          confidence = res.data.confidence ?? 0.5;
          feedback = res.data.feedback ?? "";
          needsReview = confidence < 0.6; // 0.60-0.79 accepted+flagged; <0.60 review
        } else {
          // Gateway unavailable: don't guess a mark — flag for teacher review.
          marksEarned = 0; confidence = 0; needsReview = true;
          feedback = "Awaiting teacher review (semantic evaluation unavailable).";
        }
      }

      if (needsReview) anyReview = true;
      perQuestion.push({
        questionId: q._id, conceptId: q.conceptId, marksAvailable: q.marks, marksEarned,
        method, demonstratedLevel, targetLevel: q.targetLevel, misconception,
        confidence, feedback, needsReview,
      });
      scored.push({
        conceptId: q.conceptId, marksAvailable: q.marks, marksEarned,
        targetLevel: q.targetLevel, demonstratedLevel,
      });
    }

    // Deterministic totals — never taken from Hermes.
    const totalMarksAvailable = scored.reduce((s, a) => s + a.marksAvailable, 0);
    const totalMarksEarned = scored.reduce((s, a) => s + a.marksEarned, 0);

    await ctx.runMutation(internal.evaluation.writeEvaluation, {
      instanceId, studentId: instance.studentId, taxonomy: tax, perQuestion,
      totalMarksAvailable, totalMarksEarned,
    });

    // ---- Update the learning profile (deterministic core) -----------------
    const profile: any = await ctx.runQuery(internal.students.getProfileInternal, {
      studentId: instance.studentId,
    });
    const prevMastery: Record<string, number> = profile?.conceptMastery ?? {};
    const prevEvidence: Record<string, number> = profile?.evidenceCount ?? {};

    const current = conceptMasteryFromAnswers(scored, tax);
    const newMastery: Record<string, number> = { ...prevMastery };
    const newEvidence: Record<string, number> = { ...prevEvidence };
    for (const [concept, r] of Object.entries(current)) {
      newMastery[concept] = blendMastery(prevMastery[concept], r.mastery);
      newEvidence[concept] = (prevEvidence[concept] ?? 0) + r.relevantQuestions;
    }

    // Aggregate misconceptions.
    const miscMap = new Map<string, number>(
      (profile?.misconceptions ?? []).map((m: any) => [m.code, m.occurrences]),
    );
    for (const pq of perQuestion) {
      if (pq.misconception) miscMap.set(pq.misconception, (miscMap.get(pq.misconception) ?? 0) + 1);
    }
    const misconceptions = [...miscMap.entries()].map(([code, occurrences]) => ({ code, occurrences }));

    const avg = (m: Record<string, number>) => {
      const v = Object.values(m);
      return v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0;
    };
    const newDifficulty: DifficultyBand = overallDifficulty(newMastery);

    await ctx.runMutation(internal.students.writeProfile, {
      studentId: instance.studentId,
      conceptMastery: newMastery, evidenceCount: newEvidence, misconceptions,
      recommendedDifficulty: newDifficulty,
      trend: trend(avg(prevMastery), avg(newMastery)),
      lastAssessmentAt: Date.now(),
    });

    // ---- Re-author the student's skill.md (Hermes, with fallback) ---------
    const skillInput = {
      studentName: instance.studentId, grade: 7, subject: "Mathematics",
      chapter: "Simple Equations", taxonomy: tax, conceptMastery: newMastery,
      misconceptions, recommendedDifficulty: newDifficulty,
      trend: trend(avg(prevMastery), avg(newMastery)), isBaseline: false,
      recentFeedback: perQuestion.map((p) => p.feedback).filter(Boolean).slice(0, 4),
    };
    const skillRes = await authorSkillMarkdown(skillInput);
    await ctx.runMutation(internal.ops.recordHermesRun, {
      agent: "skill-authoring", studentId: instance.studentId, model: hermesModel(),
      ok: skillRes.ok, latencyMs: skillRes.latencyMs, error: skillRes.error,
    });
    const skillMarkdown =
      skillRes.ok && skillRes.data && skillRes.data.trim().length > 0
        ? skillRes.data
        : fallbackSkillMarkdown(skillInput);
    await ctx.runMutation(internal.students.writeSkill, {
      studentId: instance.studentId, skillMarkdown,
    });

    const status = anyReview ? "review-required" : "completed";
    await ctx.runMutation(internal.evaluation.setInstanceStatus, { instanceId, status });

    return {
      instanceId, studentId: instance.studentId,
      totalMarksEarned, totalMarksAvailable, status,
      conceptMastery: newMastery, misconceptions,
    };
  },
});
