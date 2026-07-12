"use client";

import { Suspense, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button, Card, Chip, cx } from "@/components/ui";
import { SpeakButton } from "@/components/speak";

function TestInner() {
  const instanceId = String(useSearchParams().get("id") ?? "") as Id<"assessmentInstances">;
  const router = useRouter();
  const instance = useQuery(api.assessments.getInstance, instanceId ? { instanceId } : "skip");
  const submit = useMutation(api.submissions.submit);
  const evaluate = useAction(api.evaluation.evaluateInstance);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [phase, setPhase] = useState<"answering" | "submitting" | "grading">("answering");

  if (!instanceId || instance === undefined) return <Center>Loading test…</Center>;
  if (instance === null) return <Center>Test not found.</Center>;
  if (instance.status === "completed" || instance.status === "review-required") {
    router.replace(`/student/result?id=${instanceId}`);
    return <Center>Already submitted — loading your result…</Center>;
  }

  const answered = instance.questions.filter((q) => (answers[q.questionId] ?? "").trim()).length;

  async function handleSubmit() {
    setPhase("submitting");
    await submit({
      instanceId,
      answers: instance!.questions.map((q) => ({
        questionId: q.questionId as Id<"questions">,
        response: answers[q.questionId] ?? "",
      })),
    });
    setPhase("grading");
    try {
      await evaluate({ instanceId });
    } catch {
      /* still land on result page */
    }
    router.push(`/student/result?id=${instanceId}`);
  }

  return (
    <main className="neo-container max-w-3xl py-10">
      <div className="flex items-center justify-between">
        <Chip accent="pink">{instance.kind} test</Chip>
        <Chip accent="lime">{answered}/{instance.questions.length} answered · {instance.totalMarks} marks</Chip>
      </div>
      <h1 className="mt-3 text-4xl">Answer everything you can.</h1>

      <div className="mt-8 space-y-6">
        {instance.questions.map((q, i) => (
          <Card key={q.questionId} accent="white" className="p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center border-3 border-ink rounded-full bg-brand-yellow font-display font-bold shadow-neo">{i + 1}</span>
              <div className="w-full">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-body text-lg">{q.prompt}</p>
                  <SpeakButton text={q.type === "mcq" && q.options ? `${q.prompt}. Options: ${q.options.join(", ")}` : q.prompt} />
                </div>
                <div className="mt-4">
                  {q.type === "mcq" && q.options ? (
                    <div className="grid gap-2">
                      {q.options.map((opt) => (
                        <label key={opt} className={cx(
                          "flex cursor-pointer items-center gap-3 border-3 border-ink rounded-neo px-4 py-2.5 transition-all",
                          answers[q.questionId] === opt ? "bg-brand-mint shadow-neo -translate-x-0.5 -translate-y-0.5" : "bg-white hover:bg-brand-yellow/40",
                        )}>
                          <input type="radio" name={q.questionId} className="h-4 w-4 accent-black"
                            checked={answers[q.questionId] === opt}
                            onChange={() => setAnswers((a) => ({ ...a, [q.questionId]: opt }))} />
                          <span className="font-body">{opt}</span>
                        </label>
                      ))}
                    </div>
                  ) : q.type === "reasoning" ? (
                    <textarea rows={4}
                      className="w-full border-3 border-ink rounded-neo bg-white px-4 py-2.5 shadow-neo outline-none focus:shadow-neo-md"
                      placeholder="Explain your reasoning…"
                      value={answers[q.questionId] ?? ""}
                      onChange={(e) => setAnswers((a) => ({ ...a, [q.questionId]: e.target.value }))} />
                  ) : (
                    <input
                      className="w-full border-3 border-ink rounded-neo bg-white px-4 py-2.5 shadow-neo outline-none focus:shadow-neo-md"
                      placeholder="Your answer…"
                      value={answers[q.questionId] ?? ""}
                      onChange={(e) => setAnswers((a) => ({ ...a, [q.questionId]: e.target.value }))} />
                  )}
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <div className="sticky bottom-4 mt-8">
        <Card accent="yellow" className="flex items-center justify-between p-4">
          <span className="font-display font-bold">
            {phase === "grading" ? "AI is grading your answers…" : phase === "submitting" ? "Submitting…" : "Ready to submit?"}
          </span>
          <Button accent="white" size="lg" disabled={phase !== "answering"} onClick={handleSubmit}>
            {phase === "answering" ? "Submit test" : "Please wait…"}
          </Button>
        </Card>
      </div>
    </main>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <main className="neo-container grid min-h-screen place-items-center"><p className="font-display text-xl">{children}</p></main>;
}

export default function TestPage() {
  return <Suspense fallback={<Center>Loading…</Center>}><TestInner /></Suspense>;
}
