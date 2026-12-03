"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import Shell from "@/components/layout/Shell";
import GameStep from "@/components/game/GameStep";
import GuidanceAnswer from "@/components/game/GuidanceAnswer";
import VoiceButton from "@/components/game/VoiceButton";
import Confetti from "@/components/ui/Confetti";
import { useAuth } from "@/lib/auth";
import { avatarSrc } from "@/lib/avatars";
import { KEEP_GOING_LINE, useGameRunner } from "@/lib/useGameRunner";
import { useExperimentId } from "@/lib/useExperimentId";

/**
 * wf_S04, the game runner (docs/experiment-engine.md). The state and the moves are
 * in useGameRunner, shared with AR mode (FR-05.5).
 *
 * FR-02.5  the page sends what the student did; the server judges every move.
 * FR-03.4  steps come in order; the server refuses a step out of order.
 * FR-03.5  each move is saved as it happens, so a refresh resumes mid-step (NFR-05).
 * FR-03.7  Ask AI answers about the current step; with the AI service down the API
 *          answers with the pre-authored line (NFR-06), as does every avatar line.
 */
export default function ExperimentRunnerPage() {
  // null for a moment on Firebase Hosting, until the id is read from the address;
  // useGameRunner waits for it.
  const id = useExperimentId();
  const router = useRouter();
  const { user } = useAuth();
  const {
    detail, sessionId, total, current, done, pct, error, busy, finished,
    line, mood, moodKey, progress, reveal, lastMistake,
    answer, question, setQuestion, asking, act, ask,
  } = useGameRunner(id, "standard");

  // A telling-off is said in the guide's bubble at the top. When the student has
  // scrolled down to the items, the bubble is off screen, so the same line is
  // repeated next to the items. Only while the bubble cannot be seen, so it is
  // never shown twice on a tall screen.
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [bubbleVisible, setBubbleVisible] = useState(true);
  const hasBubble = Boolean(detail && current && !finished);
  useEffect(() => {
    const el = bubbleRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setBubbleVisible(entry.isIntersecting));
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasBubble]);

  if (error) {
    return (
      <Shell>
        <div className="p-6 max-w-lg mx-auto text-center">
          <p className="text-4xl mb-3">⚠️</p>
          <p className="font-fredoka font-600 text-lg text-ink">{error}</p>
          <Link href={`/experiments/${id}`} className="text-blue-d font-800 text-sm mt-3 inline-block">← Back</Link>
        </div>
      </Shell>
    );
  }

  if (!detail || !current) {
    return <Shell><div className="flex items-center justify-center min-h-[60vh] text-4xl animate-spin">⚗️</div></Shell>;
  }

  const exp = detail.experiment;

  if (finished) {
    return (
      <Shell>
        <Confetti fire />
        <div className="p-4 md:p-6 max-w-lg mx-auto text-center space-y-5">
          <Image src={avatarSrc(user?.avatar_key)} alt="" width={96} height={96}
                 className="rounded-full mx-auto mt-6 border-4 border-white shadow-card mood-party" />
          <h1 className="font-fredoka font-600 text-2xl text-ink">Experiment complete!</h1>
          <p className="text-sub font-700 text-sm">
            You finished all {total} steps of {exp.title}. Pass the quiz at 80% to earn {exp.base_points} XP.
          </p>
          <button onClick={() => router.push(`/experiments/${id}/quiz?session=${sessionId}`)}
                  className="w-full py-4 rounded-card font-fredoka font-600 text-white text-lg"
                  style={{ background: "linear-gradient(135deg,#9575CD,#7E57C2)", boxShadow: "0 8px 24px rgba(149,117,205,.4)" }}>
            📝 Take the Quiz
          </button>
          <Link href="/experiments" className="block text-sub font-800 text-sm">Back to experiments</Link>
        </div>
      </Shell>
    );
  }

  const worried = mood === "worried";

  return (
    <Shell>
      <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-4">
        <div className="flex items-center gap-3">
          <Link href={`/experiments/${id}`} className="text-blue-d font-800 text-sm">‹ Exit</Link>
          <h1 className="font-fredoka font-600 text-lg text-ink truncate">{exp.emoji} {exp.title}</h1>
        </div>

        {/* Progress */}
        <div className="bg-white rounded-card shadow-card p-4">
          <div className="flex justify-between text-xs font-800 text-sub mb-1.5">
            <span>Step {Math.min(done + 1, total)} of {total}</span><span>{pct}%</span>
          </div>
          <div className="h-2.5 bg-sky rounded-full overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: "linear-gradient(90deg,#4FC3F7,#4CAF82)" }} />
          </div>
        </div>

        {/* The guide: the student's own avatar, with what it says now. */}
        <div className="flex items-start gap-3">
          <Image key={moodKey} src={avatarSrc(user?.avatar_key)} alt="Your guide" width={64} height={64}
                 className={`rounded-full border-4 border-white shadow-card object-cover w-16 h-16 flex-shrink-0 mood-${mood}`} />
          <div ref={bubbleRef}
               className={`relative flex-1 rounded-2xl rounded-tl-sm p-4 shadow-card ${worried ? "bg-coral" : mood === "oops" ? "bg-lemon" : "bg-white"}`}
               aria-live="polite">
            <div className="flex items-start gap-2">
              <p className="flex-1 font-nunito font-800 text-[15px] text-ink leading-relaxed">{line}</p>
              {detail.features?.voice && line && line !== KEEP_GOING_LINE && (
                <VoiceButton stepId={current.id} text={line} />
              )}
            </div>
          </div>
        </div>

        {/* The step */}
        <div className="bg-white rounded-card shadow-card p-5 space-y-4">
          <div className="flex gap-3">
            <span className="w-9 h-9 rounded-full bg-blue text-white font-900 flex items-center justify-center flex-shrink-0">{current.step_order}</span>
            <div>
              <p className="font-fredoka font-600 text-base text-ink">{current.title}</p>
              <p className="text-sm text-sub font-700 mt-0.5 leading-relaxed">{current.instruction_text}</p>
            </div>
          </div>
          <GameStep key={current.id} step={current} progress={progress} reveal={reveal}
                    lastMistake={lastMistake} busy={busy} onAct={act} />
          {/* The bubble above already announces this line to screen readers. */}
          {(mood === "oops" || worried) && line && !bubbleVisible && (
            <div className={`rounded-2xl px-4 py-3 flex items-start gap-2 ${worried ? "bg-coral" : "bg-lemon"}`}>
              <span aria-hidden>{worried ? "⚠️" : "💡"}</span>
              <p className="font-nunito font-800 text-sm text-ink leading-relaxed">{line}</p>
            </div>
          )}
        </div>

        {/* Ask AI (FR-03.7) */}
        <details className="bg-white rounded-card shadow-card p-4 group">
          <summary className="cursor-pointer font-fredoka font-600 text-ink list-none flex items-center gap-2">
            <span aria-hidden>💬</span> Ask AI about this step
            <span className="ml-auto text-sub text-xs group-open:rotate-180 transition-transform" aria-hidden>▾</span>
          </summary>
          <form onSubmit={ask} className="flex gap-2 mt-3">
            <label htmlFor="ask" className="sr-only">Your question</label>
            <input id="ask" value={question} onChange={e => setQuestion(e.target.value)} maxLength={300}
                   placeholder="e.g. Why do we swirl the flask?"
                   className="flex-1 min-w-0 px-3 py-2 rounded-xl border-2 border-blue/20 bg-sky text-sm font-700 focus:outline-none focus:border-blue" />
            <button type="submit" disabled={asking || !question.trim()}
                    className="px-3 py-2 rounded-xl bg-blue-d text-white text-sm font-800 disabled:opacity-50">{asking ? "…" : "Ask"}</button>
          </form>
          {answer && <GuidanceAnswer answer={answer} className="mt-3" />}
        </details>

        {exp.chemical_equation && (
          <div className="bg-lemon rounded-card p-4">
            <p className="font-fredoka font-600 text-xs text-orange-d uppercase tracking-wide">🔬 The science</p>
            <p className="font-fredoka text-ink mt-1">{exp.chemical_equation}</p>
          </div>
        )}
        <p className="text-[11px] text-muted font-700 text-center">Every move saves as you go.</p>
      </div>
    </Shell>
  );
}
