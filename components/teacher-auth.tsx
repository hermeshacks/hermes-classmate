"use client";

import { useState } from "react";
import { useConvexAuth } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { Button, Card, Chip, Field } from "@/components/ui";
import { LogOut, School } from "lucide-react";

/** Gates the teacher area behind a school email + password (Convex Auth). */
export function TeacherAuthGate({ children }: { children: React.ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const { signIn } = useAuthActions();

  const [flow, setFlow] = useState<"signIn" | "signUp">("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (isLoading) {
    return <main className="neo-container grid min-h-screen place-items-center"><p className="font-display text-xl">Loading…</p></main>;
  }

  if (isAuthenticated) return <>{children}</>;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await signIn("password", { email, password, flow });
    } catch (e: any) {
      setErr(
        flow === "signIn"
          ? "Wrong email or password (or no account yet — try Create account)."
          : "Could not create account. Password must be 8+ characters.",
      );
      setBusy(false);
    }
  }

  return (
    <main className="neo-container flex min-h-screen flex-col items-center justify-center py-16">
      <Card accent="blue" className="w-full max-w-md p-7">
        <div className="flex items-center gap-2"><School className="h-6 w-6" /><Chip accent="white">School sign-in</Chip></div>
        <h1 className="mt-3 text-3xl">{flow === "signIn" ? "Teacher sign-in" : "Create school account"}</h1>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <Field label="School email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="teacher@school.edu" />
          <Field label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} placeholder="8+ characters" />
          {err && <p className="font-body font-bold text-red-700">{err}</p>}
          <Button type="submit" accent="yellow" size="lg" className="w-full" disabled={busy}>
            {busy ? "…" : flow === "signIn" ? "Sign in" : "Create account"}
          </Button>
        </form>
        <button
          onClick={() => { setFlow(flow === "signIn" ? "signUp" : "signIn"); setErr(null); }}
          className="mt-4 w-full text-center font-body text-sm underline"
        >
          {flow === "signIn" ? "New school? Create an account" : "Already have an account? Sign in"}
        </button>
      </Card>
    </main>
  );
}

/** Small sign-out button for the teacher header. */
export function SignOutButton() {
  const { signOut } = useAuthActions();
  return (
    <Button accent="white" size="sm" onClick={() => signOut()}>
      <LogOut className="h-4 w-4" />Sign out
    </Button>
  );
}
