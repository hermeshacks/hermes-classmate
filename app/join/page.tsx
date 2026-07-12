"use client";

import { Suspense, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Button, Card, Chip, Field } from "@/components/ui";
import { saveSession } from "@/lib/session";

function JoinInner() {
  const token = String(useSearchParams().get("code") ?? "").toUpperCase();
  const router = useRouter();
  const broadcast = useQuery(api.broadcasts.getByToken, token ? { token } : "skip");
  const join = useMutation(api.broadcasts.join);

  const [name, setName] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [grade, setGrade] = useState("7");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const res = await join({ token, name, rollNo, grade: Number(grade) });
      saveSession({ studentId: res.studentId, name, rollNo, grade: Number(grade) });
      router.push(`/student/test?id=${res.instanceId}`);
    } catch (e: any) {
      setErr(e?.message ?? "Could not join");
      setBusy(false);
    }
  }

  return (
    <main className="neo-container flex min-h-screen flex-col items-center justify-center py-16">
      <Card accent="mint" className="w-full max-w-md p-7">
        <Chip accent="white">Join code · {token || "—"}</Chip>
        <h1 className="mt-3 text-3xl">
          {!token ? "No code" : broadcast === undefined ? "Checking code…" : broadcast === null ? "Invalid code" : broadcast.title}
        </h1>

        {token && broadcast === null ? (
          <p className="mt-2 font-body">That code doesn't exist. Ask your teacher for a fresh one.</p>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-4">
            <Field label="Your name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. Aarav" />
            <Field label="Roll number" value={rollNo} onChange={(e) => setRollNo(e.target.value)} required placeholder="e.g. 17" />
            <Field label="Grade" type="number" value={grade} onChange={(e) => setGrade(e.target.value)} required min={1} max={12} />
            {err && <p className="font-body font-bold text-red-700">{err}</p>}
            <Button type="submit" accent="yellow" size="lg" className="w-full" disabled={busy || !broadcast}>
              {busy ? "Joining…" : "Start test"}
            </Button>
            <p className="text-center text-sm font-body opacity-70">We remember your roll number for next time.</p>
          </form>
        )}
      </Card>
    </main>
  );
}

export default function JoinPage() {
  return (
    <Suspense fallback={<main className="neo-container grid min-h-screen place-items-center"><p className="font-display text-xl">Loading…</p></main>}>
      <JoinInner />
    </Suspense>
  );
}
