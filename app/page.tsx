import { ButtonLink, Card, Chip } from "@/components/ui";
import { GraduationCap, School } from "lucide-react";

export default function Home() {
  return (
    <main className="neo-container flex min-h-screen flex-col items-center justify-center gap-10 py-16">
      <div className="text-center">
        <Chip accent="lime">CBSE · Grade 7 · Simple Equations</Chip>
        <h1 className="mt-4 text-5xl sm:text-6xl leading-[0.95]">
          Classroom<br />Intelligence
        </h1>
        <p className="mx-auto mt-4 max-w-md font-body text-lg">
          Broadcast a test, understand the learning — not just the marks.
        </p>
      </div>

      <div className="grid w-full max-w-3xl gap-6 sm:grid-cols-2">
        <Card accent="blue" hover className="flex flex-col gap-4 p-7">
          <School className="h-10 w-10" strokeWidth={2.5} />
          <div>
            <h2 className="text-2xl">I'm a teacher</h2>
            <p className="mt-1 font-body">Upload plans, broadcast tests, read the class.</p>
          </div>
          <ButtonLink href="/teacher" accent="yellow" size="lg">Open dashboard</ButtonLink>
        </Card>

        <Card accent="pink" hover className="flex flex-col gap-4 p-7">
          <GraduationCap className="h-10 w-10" strokeWidth={2.5} />
          <div>
            <h2 className="text-2xl">I'm a student</h2>
            <p className="mt-1 font-body">Have a join code from your teacher?</p>
          </div>
          <ButtonLink href="/student" accent="white" size="lg">Enter</ButtonLink>
        </Card>
      </div>
    </main>
  );
}
