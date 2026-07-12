"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ButtonLink, Card, Chip, Markdown, cx } from "@/components/ui";
import { SpeakButton } from "@/components/speak";
import { CheckCircle2, Clock } from "lucide-react";

function ResultInner() {
  const instanceId = String(useSearchParams().get("id") ?? "") as Id<"assessmentInstances">;
  const result = useQuery(api.dashboard.resultForInstance, instanceId ? { instanceId } : "skip");

  if (!instanceId || result === undefined) return <Center>Loading result…</Center>;
  if (result === null) return <Center>Result not found.</Center>;

  const pct = result.totalAvailable ? Math.round((result.totalEarned! / result.totalAvailable) * 100) : 0;

  return (
    <main className="neo-container max-w-3xl py-10">
      <ButtonLink href="/student" accent="white" size="sm">← My tests</ButtonLink>

      <Card accent="mint" className="mt-4 flex flex-wrap items-center justify-between gap-4 p-7">
        <div>
          <Chip accent="white">Result</Chip>
          <h1 className="mt-2 text-5xl">
            {result.graded ? <>{result.totalEarned}<span className="opacity-50">/{result.totalAvailable}</span></> : "Pending"}
          </h1>
        </div>
        <div className="text-right">
          <div className="text-6xl font-display font-bold">{result.graded ? `${pct}%` : "—"}</div>
          <div className="font-body">{result.taxonomy ? `graded on ${result.taxonomy}` : "awaiting grading"}</div>
        </div>
      </Card>

      <h2 className="mt-8 text-2xl">Question feedback</h2>
      <div className="mt-3 space-y-4">
        {result.items.map((it, i) => {
          const full = it.marksEarned !== null && it.marksEarned >= it.marks;
          return (
            <Card key={it.questionId} accent="white" className="p-5">
              <div className="flex items-center justify-between">
                <span className="font-display font-bold">Q{i + 1} · {it.conceptId}</span>
                <Chip accent={it.needsReview ? "orange" : full ? "mint" : "yellow"}>
                  {it.marksEarned === null ? "—" : `${it.marksEarned}/${it.marks}`}
                </Chip>
              </div>
              <div className="mt-2 flex items-start justify-between gap-2">
                <p className="font-body">{it.prompt}</p>
                {it.feedback && <SpeakButton text={it.feedback} />}
              </div>
              <p className="mt-2 font-body text-sm opacity-70">Your answer: {it.response || <em>blank</em>}</p>
              {it.feedback && (
                <div className={cx("mt-3 flex items-start gap-2 border-3 border-ink rounded-neo p-3", it.needsReview ? "bg-brand-orange/40" : "bg-brand-blue/30")}>
                  {it.needsReview ? <Clock className="mt-0.5 h-5 w-5 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />}
                  <span className="font-body text-sm">{it.feedback}{it.demonstratedLevel ? ` (level: ${it.demonstratedLevel})` : ""}</span>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {result.skillMarkdown && (
        <Card accent="purple" className="mt-8 p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-2xl">Your learning card</h2>
            <SpeakButton label="Read aloud" text={result.skillMarkdown.replace(/[#*`>_-]/g, " ")} />
          </div>
          <div className="mt-2"><Markdown text={result.skillMarkdown} /></div>
        </Card>
      )}
    </main>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <main className="neo-container grid min-h-screen place-items-center"><p className="font-display text-xl">{children}</p></main>;
}

export default function ResultPage() {
  return <Suspense fallback={<Center>Loading…</Center>}><ResultInner /></Suspense>;
}
