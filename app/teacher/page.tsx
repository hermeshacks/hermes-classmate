"use client";

import { useState } from "react";
import { useQuery, useAction, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Button, ButtonLink, Card, Chip, MasteryBar, Stat, cx, type Accent } from "@/components/ui";
import { Radio, Copy, TrendingUp, TrendingDown, Minus, Sparkles, CreditCard, Search, ExternalLink } from "lucide-react";
import { SignOutButton } from "@/components/teacher-auth";

const CLASS_ID = "class-7a";

export default function TeacherDashboard() {
  const overview = useQuery(api.teacher.classOverview, { classId: CLASS_ID });
  const broadcasts = useQuery(api.broadcasts.listForClass, { classId: CLASS_ID });
  const createBaseline = useAction(api.broadcasts.createBaseline);
  const createPersonalized = useAction(api.broadcasts.createPersonalized);
  const setProgress = useMutation(api.teacher.setTeachingProgress);
  const isPro = useQuery(api.payments.isPro, { classId: CLASS_ID });
  const createCheckout = useAction(api.payments.createCheckout);
  const research = useAction(api.research.search);

  const [busy, setBusy] = useState<string | null>(null);
  const [lastCode, setLastCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [payBusy, setPayBusy] = useState(false);
  const [rq, setRq] = useState("Where are simple linear equations used in real life?");
  const [rBusy, setRBusy] = useState(false);
  const [rResults, setRResults] = useState<{ name: string; url: string; snippet: string }[] | null>(null);

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  async function upgrade() {
    setPayBusy(true);
    try {
      const { checkoutUrl } = await createCheckout({ classId: CLASS_ID, returnUrl: `${origin}/teacher` });
      window.location.href = checkoutUrl;
    } catch (e: any) {
      alert(e?.message ?? "Checkout failed");
      setPayBusy(false);
    }
  }
  async function doResearch() {
    setRBusy(true);
    try {
      const r = await research({ query: rq });
      setRResults(r.results);
    } catch (e: any) {
      alert(e?.message ?? "Search failed");
    } finally {
      setRBusy(false);
    }
  }

  async function broadcast(kind: "baseline" | "personalized") {
    setBusy(kind);
    try {
      const res = kind === "baseline"
        ? await createBaseline({ classId: CLASS_ID })
        : await createPersonalized({ classId: CLASS_ID });
      setLastCode(res.token);
    } catch (e: any) {
      alert(e?.message ?? "Failed");
    } finally {
      setBusy(null);
    }
  }

  if (overview === undefined) return <Center>Loading dashboard…</Center>;

  return (
    <main className="neo-container py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Chip accent="lime">Class {CLASS_ID} · CBSE Grade 7 · Simple Equations</Chip>
          <h1 className="mt-2 text-4xl">Teacher dashboard</h1>
        </div>
        <div className="flex gap-2">
          <ButtonLink href="/" accent="white" size="sm">Home</ButtonLink>
          <SignOutButton />
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Students" value={overview.studentCount} accent="blue" />
        <Stat label="Class mastery" value={`${overview.classAvgMastery}%`} accent="mint" />
        <Stat label="Broadcasts" value={broadcasts?.length ?? 0} accent="purple" />
        <Stat label="Weak concepts" value={overview.weakConcepts.length} accent="orange" />
      </div>

      {/* Broadcast */}
      <Card accent="yellow" className="mt-8 p-6">
        <div className="flex items-center gap-2"><Radio className="h-6 w-6" /><h2 className="text-2xl">Broadcast a test</h2></div>
        <p className="mt-1 font-body">Generate a test and share the join code. Students open it, enter name + roll no, and start.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button accent="white" onClick={() => broadcast("baseline")} disabled={!!busy}>
            {busy === "baseline" ? "Generating…" : "Broadcast baseline"}
          </Button>
          <Button accent="pink" onClick={() => broadcast("personalized")} disabled={!!busy}>
            {busy === "personalized" ? "Generating…" : "Broadcast personalized"}
          </Button>
        </div>
        {lastCode && (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-3 border-ink rounded-neo bg-white p-4">
            <div>
              <div className="text-sm font-body opacity-70">Join code</div>
              <div className="text-3xl font-display font-bold tracking-widest">{lastCode}</div>
            </div>
            <code className="rounded bg-brand-yellow/50 px-2 py-1 font-body text-sm">{origin}/join?code={lastCode}</code>
            <Button accent="mint" size="sm" onClick={() => { navigator.clipboard?.writeText(`${origin}/join?code=${lastCode}`); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
              <Copy className="h-4 w-4" />{copied ? "Copied!" : "Copy link"}
            </Button>
          </div>
        )}
        {broadcasts && broadcasts.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {broadcasts.map((b) => <Chip key={b._id} accent="white">{b.token} · {b.kind}</Chip>)}
          </div>
        )}
      </Card>

      {/* Pro upgrade (Dodo Payments) + real-world research (Linkup) */}
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Card accent={isPro ? "mint" : "purple"} className="p-6">
          <div className="flex items-center gap-2">
            <CreditCard className="h-6 w-6" />
            <h2 className="text-2xl">Classroom Pro</h2>
            {isPro && <Chip accent="white">active</Chip>}
          </div>
          <p className="mt-1 font-body">Unlimited personalized assessments & analytics.</p>
          {isPro ? (
            <p className="mt-4 font-display font-bold">You're on Pro 🎉</p>
          ) : (
            <Button accent="yellow" className="mt-4" onClick={upgrade} disabled={payBusy}>
              {payBusy ? "Opening checkout…" : "Upgrade to Pro"}
            </Button>
          )}
        </Card>

        <Card accent="blue" className="p-6">
          <div className="flex items-center gap-2"><Sparkles className="h-6 w-6" /><h2 className="text-2xl">Real-world context</h2></div>
          <div className="mt-3 flex gap-2">
            <input value={rq} onChange={(e) => setRq(e.target.value)}
              className="w-full border-3 border-ink rounded-neo bg-white px-3 py-2 shadow-neo outline-none focus:shadow-neo-md"
              placeholder="Search the web…" />
            <Button accent="white" onClick={doResearch} disabled={rBusy}><Search className="h-4 w-4" />{rBusy ? "…" : "Go"}</Button>
          </div>
          {rResults && (
            <div className="mt-3 space-y-2">
              {rResults.length === 0 && <p className="font-body text-sm opacity-60">No results.</p>}
              {rResults.map((r, i) => (
                <a key={i} href={r.url} target="_blank" rel="noreferrer" className="block border-3 border-ink rounded-neo bg-white p-2 hover:bg-brand-yellow/30">
                  <div className="flex items-center gap-1 font-display text-sm font-bold"><ExternalLink className="h-3 w-3" />{r.name || r.url}</div>
                  <div className="font-body text-xs opacity-70">{r.snippet}</div>
                </a>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        {/* Roster */}
        <div className="lg:col-span-2">
          <h2 className="text-2xl">Class roster <span className="font-body text-base opacity-60">(weakest first)</span></h2>
          <div className="mt-3 space-y-3">
            {overview.roster.length === 0 && <Card className="p-5"><p className="font-body">No students enrolled yet. Broadcast a test and share the code.</p></Card>}
            {overview.roster.map((s) => (
              <Card key={s.studentId} accent="white" hover className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-[9rem]">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-lg font-bold">{s.name}</span>
                      {s.isBaseline && <Chip accent="blue">baseline</Chip>}
                      <TrendIcon trend={s.trend} />
                    </div>
                    <div className="text-sm font-body opacity-70">Roll {s.rollNo ?? "—"} · {s.recommendedDifficulty}{s.misconceptionCount ? ` · ${s.misconceptionCount} misconception(s)` : ""}</div>
                  </div>
                  <div className="w-40">
                    <div className="mb-1 flex justify-between text-sm font-body"><span>mastery</span><span className="font-bold">{s.avgMastery}%</span></div>
                    <MasteryBar value={s.avgMastery} accent={s.avgMastery < 40 ? "orange" : s.avgMastery < 70 ? "yellow" : "mint"} />
                  </div>
                  <ButtonLink href={`/teacher/student?id=${s.studentId}`} accent="yellow" size="sm">Open card</ButtonLink>
                </div>
              </Card>
            ))}
          </div>
        </div>

        {/* Syllabus + weak concepts */}
        <div className="space-y-6">
          <Card accent="white" className="p-5">
            <h2 className="text-2xl">Teaching progress</h2>
            <p className="mt-1 font-body text-sm opacity-70">Only taught concepts appear on personalized tests.</p>
            <div className="mt-3 space-y-2">
              {overview.concepts.map((c) => (
                <div key={c.conceptId} className="border-3 border-ink rounded-neo bg-white p-2">
                  <div className="text-sm font-display font-bold">{c.name}</div>
                  <div className="mt-1 flex gap-1">
                    {(["completed", "in-progress", "planned"] as const).map((st) => (
                      <button
                        key={st}
                        onClick={() => setProgress({ classId: CLASS_ID, conceptId: c.conceptId, status: st })}
                        className={cx(
                          "border-2 border-ink rounded-full px-2 py-0.5 text-xs font-bold transition-all",
                          c.status === st ? statusColor(st) : "bg-white opacity-60 hover:opacity-100",
                        )}
                      >
                        {st === "in-progress" ? "teaching" : st === "completed" ? "done" : "planned"}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card accent="orange" className="p-5">
            <h2 className="text-2xl">Needs attention</h2>
            <div className="mt-3 space-y-2">
              {overview.weakConcepts.length === 0 && <p className="font-body text-sm">No data yet — grade a test first.</p>}
              {overview.weakConcepts.map((c) => (
                <div key={c.conceptId} className="flex items-center justify-between border-3 border-ink rounded-neo bg-white p-2">
                  <span className="font-body text-sm">{c.name}</span>
                  <span className="font-display font-bold">{c.classAvgMastery}%</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </main>
  );
}

function statusColor(st: string): string {
  return st === "completed" ? "bg-brand-mint" : st === "in-progress" ? "bg-brand-yellow" : "bg-brand-blue";
}
function TrendIcon({ trend }: { trend: string | null }) {
  if (trend === "improving") return <TrendingUp className="h-4 w-4 text-green-700" />;
  if (trend === "declining") return <TrendingDown className="h-4 w-4 text-red-700" />;
  if (trend) return <Minus className="h-4 w-4 opacity-50" />;
  return null;
}
function Center({ children }: { children: React.ReactNode }) {
  return <main className="neo-container grid min-h-screen place-items-center"><p className="font-display text-xl">{children}</p></main>;
}
