"use client";

import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { speakStepLine, stopSpeaking } from "@/lib/voice";
import { useToast } from "@/components/ui/Toast";

/**
 * Plays the avatar's line aloud (VoiceService). The words stay on screen either
 * way, so a student with no sound, or a school with the voice switched off, loses
 * nothing. Never plays by itself: a classroom of laptops talking at once would be
 * noise, and browsers block sound nobody asked for.
 */
export default function VoiceButton({ stepId, text, className = "" }: { stepId: number; text: string; className?: string }) {
  const [state, setState] = useState<"idle" | "loading" | "playing">("idle");
  const toast = useToast();

  // A new line, or leaving the page, stops the old one.
  useEffect(() => {
    setState("idle");
    return () => stopSpeaking();
  }, [stepId, text]);

  async function onClick() {
    if (state === "playing") {
      stopSpeaking();
      setState("idle");
      return;
    }

    setState("loading");
    try {
      await speakStepLine(stepId, text, () => setState("idle"));
      setState("playing");
    } catch (err) {
      setState("idle");
      toast(
        err instanceof ApiError && err.code === "voice_unavailable"
          ? "Beaky's voice isn't available right now. The words are on screen."
          : "Could not play the voice. Check your sound and try again.",
        "info",
      );
    }
  }

  const label = state === "playing" ? "Stop Beaky's voice" : "Hear Beaky say this";

  return (
    <button type="button" onClick={onClick} disabled={state === "loading"} aria-label={label} title={label}
            className={`w-8 h-8 flex-shrink-0 rounded-full bg-white/80 hover:bg-white shadow-sm flex items-center
                        justify-center text-sm disabled:opacity-60 transition-colors ${className}`}>
      <span aria-hidden>{state === "loading" ? "…" : state === "playing" ? "⏹" : "🔊"}</span>
    </button>
  );
}
