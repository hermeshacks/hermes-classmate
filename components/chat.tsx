"use client";

import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Button, Card, cx } from "@/components/ui";

/** One chat thread between the teacher and a student. Reactive via Convex. */
export function Chat({
  classId, studentId, sender,
}: { classId: string; studentId: string; sender: "teacher" | "student" }) {
  const messages = useQuery(api.messages.listForStudent, { studentId }) ?? [];
  const send = useMutation(api.messages.send);
  const [text, setText] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    const t = text;
    setText("");
    await send({ classId, studentId, sender, text: t });
  }

  return (
    <Card accent="white" className="flex h-[26rem] flex-col p-4">
      <h3 className="text-xl">{sender === "teacher" ? "Message student" : "Ask your teacher"}</h3>
      <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
        {messages.length === 0 && <p className="font-body text-sm opacity-60">No messages yet.</p>}
        {messages.map((m) => {
          const mine = m.sender === sender;
          return (
            <div key={m._id} className={cx("flex", mine ? "justify-end" : "justify-start")}>
              <div className={cx(
                "max-w-[80%] border-3 border-ink rounded-neo px-3 py-2 font-body text-sm shadow-neo",
                mine ? "bg-brand-yellow" : "bg-brand-blue/50",
              )}>
                {m.text}
              </div>
            </div>
          );
        })}
      </div>
      <form onSubmit={submit} className="mt-3 flex gap-2">
        <input
          value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message…"
          className="w-full border-3 border-ink rounded-neo bg-white px-3 py-2 shadow-neo outline-none focus:shadow-neo-md"
        />
        <Button accent="pink" type="submit">Send</Button>
      </form>
    </Card>
  );
}
