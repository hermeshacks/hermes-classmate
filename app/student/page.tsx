"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Button, ButtonLink, Card, Chip, Field, MasteryBar, cx } from "@/components/ui";
import { Chat } from "@/components/chat";
import { loadSession, clearSession, type StudentSession } from "@/lib/session";

export default function StudentHome() {
  const router = useRouter();
  const [session, setSession] = useState<StudentSession | null | undefined>(undefined);
  const [code, setCode] = useState("");

  useEffect(() => setSession(loadSession()), []);

  const detail = useQuery(api.dashboard.studentDetail, session ? { studentId: session.studentId } : "skip");

  if (session === undefined) return <Center>Loading…</Center>;

  // Not enrolled yet → enter a join code.
  if (!session) {
    return (
      <main className="neo-container grid min-h-screen place-items-center py-16">
        <Card accent="pink" className="w-full max-w-md p-7">
          <Chip accent="white">Student</Chip>
          <h1 className="mt-3 text-3xl">Enter your join code</h1>
          <form
            onSubmit={(e) => { e.preventDefault(); if (code.trim()) router.push(`/join?code=${code.trim().toUpperCase()}`); }}
            className="mt-5 space-y-4"
          >
            <Field label="Join code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. K7M2QP" />
            <Button type="submit" accent="yellow" size="lg" className="w-full">Continue</Button>
          </form>
        </Card>
      </main>
    );
  }

  const classId = detail?.student.classId ?? session.classId ?? "";

  return (
    <main className="neo-container py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Chip accent="lime">Roll {session.rollNo} · Grade {session.grade}</Chip>
          <h1 className="mt-2 text-4xl">Hi, {session.name} 👋</h1>
        </div>
        <Button accent="white" size="sm" onClick={() => { clearSession(); setSession(null); }}>Switch student</Button>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card accent="blue" className="p-6">
            <h2 className="text-2xl">My tests</h2>
            <div className="mt-3 space-y-3">
              {(detail?.instances.length ?? 0) === 0 && <p className="font-body opacity-70">No tests yet.</p>}
              {detail?.instances.map((it) => (
                <div key={it.instanceId} className="flex items-center justify-between border-3 border-ink rounded-neo bg-white p-3">
                  <div>
                    <span className="font-display font-bold capitalize">{it.kind}</span>
                    <span className="ml-2 text-sm font-body opacity-70">{it.status}</span>
                  </div>
                  <ButtonLink
                    href={it.status === "completed" || it.status === "review-required" ? `/student/result?id=${it.instanceId}` : `/student/test?id=${it.instanceId}`}
                    accent="yellow" size="sm"
                  >
                    {it.status === "completed" || it.status === "review-required" ? "View result" : "Continue"}
                  </ButtonLink>
                </div>
              ))}
            </div>
          </Card>

          {detail?.profile && Object.keys(detail.profile.conceptMastery).length > 0 && (
            <Card accent="white" className="p-6">
              <h2 className="text-2xl">My mastery</h2>
              <div className="mt-4 space-y-3">
                {Object.entries(detail.profile.conceptMastery).map(([c, m]) => (
                  <div key={c}>
                    <div className="mb-1 flex justify-between font-body text-sm">
                      <span>{detail.conceptName[c] ?? c}</span><span className="font-bold">{Math.round(m)}%</span>
                    </div>
                    <MasteryBar value={m} accent={m < 40 ? "orange" : m < 70 ? "yellow" : "mint"} />
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        <div>{classId && <Chat classId={classId} studentId={session.studentId} sender="student" />}</div>
      </div>
    </main>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <main className="neo-container grid min-h-screen place-items-center"><p className="font-display text-xl">{children}</p></main>;
}
