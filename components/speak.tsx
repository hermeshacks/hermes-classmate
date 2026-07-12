"use client";

import { useRef, useState } from "react";
import { Volume2, Loader2, VolumeX } from "lucide-react";
import { cx } from "@/components/ui";

/** Convex HTTP-action domain (.convex.site), where the /tts proxy lives. */
function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_CONVEX_SITE_URL;
  if (explicit) return explicit;
  const cloud = process.env.NEXT_PUBLIC_CONVEX_URL ?? "";
  return cloud.replace(".convex.cloud", ".convex.site");
}

/**
 * "Read aloud" button — plays ElevenLabs TTS of `text` via the Convex proxy.
 * Degrades silently to a muted icon if voice is unavailable (e.g. quota).
 */
export function SpeakButton({ text, label, className }: { text: string; label?: string; className?: string }) {
  const [state, setState] = useState<"idle" | "loading" | "playing" | "error">("idle");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  function stop() {
    audioRef.current?.pause();
    audioRef.current = null;
    setState("idle");
  }

  async function play() {
    if (state === "playing" || state === "loading") return stop();
    const base = siteUrl();
    if (!base) return setState("error");
    setState("loading");
    const audio = new Audio(`${base}/tts?text=${encodeURIComponent(text)}`);
    audioRef.current = audio;
    audio.onplaying = () => setState("playing");
    audio.onended = () => setState("idle");
    audio.onerror = () => setState("error");
    try {
      await audio.play();
    } catch {
      setState("error");
    }
  }

  const Icon = state === "loading" ? Loader2 : state === "error" ? VolumeX : Volume2;
  return (
    <button
      type="button"
      onClick={play}
      aria-label={label ?? "Read aloud"}
      title={state === "error" ? "Voice unavailable" : "Read aloud"}
      className={cx(
        "inline-flex items-center gap-1 border-3 border-ink rounded-full px-2.5 py-1 text-xs font-bold shadow-neo transition-all hover:-translate-y-0.5 hover:shadow-neo-md",
        state === "playing" ? "bg-brand-mint" : state === "error" ? "bg-white opacity-60" : "bg-brand-yellow",
        className,
      )}
    >
      <Icon className={cx("h-4 w-4", state === "loading" && "animate-spin")} />
      {label && <span>{state === "playing" ? "Stop" : label}</span>}
    </button>
  );
}
