import type { GuidanceResponse } from "@/lib/api";

/**
 * FR-03.7: the answer to "Ask AI", shared by the standard runner and AR mode.
 *
 * NFR-06: when the AI service does not answer, the API sends the step's
 * pre-authored lab notes instead. Those are not an answer to the question, so the
 * card says plainly that the AI helper is offline rather than looking like a reply.
 */
export default function GuidanceAnswer({ answer, className = "" }: { answer: GuidanceResponse; className?: string }) {
  const fromAi = answer.source === "ai";

  return (
    <div className={`bg-sky rounded-2xl p-3 ${className}`} aria-live="polite">
      <span className={`text-[10px] font-900 px-2 py-0.5 rounded-full ${fromAi ? "bg-white text-blue-d" : "bg-lemon text-orange-d"}`}>
        {fromAi ? "AI" : "AI offline · Lab notes"}
      </span>
      {!fromAi && (
        <p className="text-xs text-sub font-700 mt-1.5 leading-relaxed">
          The AI helper can&apos;t answer right now. Here are the lab notes for this step instead. Ask your teacher if you are still unsure.
        </p>
      )}
      <p className="text-sm text-ink font-700 mt-1.5 leading-relaxed">{answer.text}</p>
    </div>
  );
}
