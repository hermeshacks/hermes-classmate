"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { ButtonLink, Card, Chip, Markdown, MasteryBar } from "@/components/ui";
import { Chat } from "@/components/chat";

function StudentCardInner() {
  const studentId = String(useSearchParams().get("id") ?? "");
  const d = useQuery(api.dashboard.studentDetail, studentId ? { studentId } : "skip");

  if (!studentId || d === undefined) return <Center>Loading…</Center>;
  if (d === null) return <Center>Student not found.</Center>;

  const mastery = d.profile?.conceptMastery ?? {};

  return (
    <main className="neo-container py-10">
      <ButtonLink href="/teacher" accent="white" size="sm">← Dashboard</ButtonLink>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="text-4xl">{d.student.name}</h1>
        <Chip accent="lime">Roll {d.student.rollNo ?? "—"} · Grade {d.student.grade ?? "—"}</Chip>
        {d.profile?.isBaseline && <Chip accent="blue">baseline</Chip>}
        {d.profile && <Chip accent="yellow">{d.profile.recommendedDifficulty}</Chip>}
        {d.profile?.trend && <Chip accent="white">{d.profile.trend}</Chip>}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card accent="white" className="p-6">
            <h2 className="text-2xl">Concept mastery</h2>
            {Object.keys(mastery).length === 0 ? (
              <p className="mt-2 font-body opacity-70">No evidence yet — this student hasn't been graded.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {Object.entries(mastery).map(([c, m]) => (
                  <div key={c}>
                    <div className="mb-1 flex justify-between font-body text-sm">
                      <span>{d.conceptName[c] ?? c}</span><span className="font-bold">{Math.round(m)}%</span>
                    </div>
                    <MasteryBar value={m} accent={m < 40 ? "orange" : m < 70 ? "yellow" : "mint"} />
                  </div>
                ))}
              </div>
            )}
            {(d.profile?.misconceptions.length ?? 0) > 0 && (
              <div className="mt-4">
                <h3 className="font-display font-bold">Misconceptions</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {d.profile!.misconceptions.map((m) => <Chip key={m.code} accent="orange">{m.code} ×{m.occurrences}</Chip>)}
                </div>
              </div>
            )}
          </Card>

          {d.profile?.skillMarkdown && (
            <Card accent="purple" className="p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl">Skill card (skill.md)</h2>
                <Chip accent="white">v{d.profile.skillVersion}</Chip>
              </div>
              <div className="mt-2"><Markdown text={d.profile.skillMarkdown} /></div>
            </Card>
          )}

          <Card accent="white" className="p-6">
            <h2 className="text-2xl">Assessment history</h2>
            <div className="mt-3 space-y-2">
              {d.history.length === 0 && <p className="font-body opacity-70">No graded tests yet.</p>}
              {d.history.map((h) => (
                <div key={h.instanceId} className="flex items-center justify-between border-3 border-ink rounded-neo bg-white p-3">
                  <span className="font-body">graded on {h.taxonomy}</span>
                  <div className="flex items-center gap-3">
                    <span className="font-display font-bold">{h.earned}/{h.available}</span>
                    <ButtonLink href={`/student/result?id=${h.instanceId}`} accent="yellow" size="sm">Review</ButtonLink>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div><Chat classId={d.student.classId} studentId={studentId} sender="teacher" /></div>
      </div>
    </main>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <main className="neo-container grid min-h-screen place-items-center"><p className="font-display text-xl">{children}</p></main>;
}

export default function StudentCardPage() {
  return <Suspense fallback={<Center>Loading…</Center>}><StudentCardInner /></Suspense>;
}
