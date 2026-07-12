"use client";

import Link from "next/link";
import { ComponentProps, ReactNode } from "react";

/** Neo-brutalism primitives shared by the teacher + student app. */

const ACCENTS = {
  yellow: "bg-brand-yellow",
  pink: "bg-brand-pink",
  blue: "bg-brand-blue",
  mint: "bg-brand-mint",
  orange: "bg-brand-orange",
  purple: "bg-brand-purple",
  lime: "bg-brand-lime",
  white: "bg-white",
} as const;
export type Accent = keyof typeof ACCENTS;

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Card({
  accent = "white",
  className,
  children,
  hover,
}: {
  accent?: Accent;
  className?: string;
  children: ReactNode;
  hover?: boolean;
}) {
  return (
    <div
      className={cx(
        "border-3 border-ink rounded-neo shadow-neo-lg",
        ACCENTS[accent],
        hover && "transition-all hover:-translate-x-1 hover:-translate-y-1 hover:shadow-neo-xl",
        className,
      )}
    >
      {children}
    </div>
  );
}

const BTN_BASE =
  "inline-flex items-center justify-center gap-2 border-3 border-ink rounded-neo font-display font-bold " +
  "shadow-neo transition-all active:translate-x-1 active:translate-y-1 active:shadow-none " +
  "hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-neo-md disabled:opacity-50 disabled:pointer-events-none";
const SIZES = { sm: "px-3 py-1.5 text-sm", md: "px-5 py-2.5", lg: "px-7 py-3.5 text-lg" };

export function Button({
  accent = "yellow",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { accent?: Accent; size?: keyof typeof SIZES }) {
  return <button className={cx(BTN_BASE, ACCENTS[accent], SIZES[size], className)} {...props} />;
}

export function ButtonLink({
  accent = "yellow",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { accent?: Accent; size?: keyof typeof SIZES }) {
  return <Link className={cx(BTN_BASE, ACCENTS[accent], SIZES[size], className)} {...props} />;
}

export function Chip({ accent = "white", children }: { accent?: Accent; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1 border-3 border-ink rounded-full px-3 py-1 text-sm font-bold shadow-neo", ACCENTS[accent])}>
      {children}
    </span>
  );
}

export function Field({
  label, className, ...props
}: ComponentProps<"input"> & { label: string }) {
  return (
    <label className="block">
      <span className="mb-1 block font-display font-bold">{label}</span>
      <input
        className={cx("w-full border-3 border-ink rounded-neo bg-white px-4 py-2.5 shadow-neo outline-none focus:shadow-neo-md focus:-translate-x-0.5 focus:-translate-y-0.5 transition-all", className)}
        {...props}
      />
    </label>
  );
}

/** Deterministic mastery meter (0-100) with a hard-edged fill. */
export function MasteryBar({ value, accent = "mint" }: { value: number; accent?: Accent }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="h-5 w-full border-3 border-ink rounded-full bg-white overflow-hidden">
      <div className={cx("h-full", ACCENTS[accent])} style={{ width: `${v}%` }} />
    </div>
  );
}

export function Stat({ label, value, accent = "blue" }: { label: string; value: ReactNode; accent?: Accent }) {
  return (
    <Card accent={accent} className="p-4">
      <div className="text-3xl font-display font-bold">{value}</div>
      <div className="text-sm font-bold opacity-80">{label}</div>
    </Card>
  );
}

/** Tiny, dependency-free markdown renderer for skill.md (headings, bullets, bold). */
export function Markdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const out: ReactNode[] = [];
  let list: string[] = [];
  const flush = (k: number) => {
    if (list.length) {
      out.push(
        <ul key={`ul-${k}`} className="my-2 ml-5 list-disc space-y-1">
          {list.map((li, i) => <li key={i} dangerouslySetInnerHTML={{ __html: inline(li) }} />)}
        </ul>,
      );
      list = [];
    }
  };
  lines.forEach((raw, i) => {
    const l = raw.trimEnd();
    if (/^#{1,6}\s/.test(l)) {
      flush(i);
      const level = l.match(/^#+/)![0].length;
      const txt = l.replace(/^#+\s/, "");
      const cls = level <= 1 ? "text-2xl mt-4" : level === 2 ? "text-xl mt-4" : "text-lg mt-3";
      out.push(<h3 key={i} className={cx("font-display font-bold", cls)}>{txt}</h3>);
    } else if (/^[-*]\s/.test(l)) {
      list.push(l.replace(/^[-*]\s/, ""));
    } else if (l.trim() === "") {
      flush(i);
    } else if (!l.startsWith("<!--")) {
      flush(i);
      out.push(<p key={i} className="my-2" dangerouslySetInnerHTML={{ __html: inline(l) }} />);
    }
  });
  flush(lines.length);
  return <div className="font-body leading-relaxed">{out}</div>;
}

function inline(s: string): string {
  return s
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`(.+?)`/g, '<code class="bg-brand-yellow/60 px-1 rounded">$1</code>');
}
