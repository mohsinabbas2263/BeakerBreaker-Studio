"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Shell from "@/components/layout/Shell";
import GameStep from "@/components/game/GameStep";
import OfflineNote from "@/components/game/OfflineNote";
import Console from "@/components/lab3d/Console";
import { sound } from "@/components/lab3d/sound";
import { useBench } from "@/components/lab3d/useBench";
import GuidanceAnswer from "@/components/game/GuidanceAnswer";
import VoiceButton from "@/components/game/VoiceButton";
import Confetti from "@/components/ui/Confetti";
import { LabSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/lib/auth";
import { avatarSrc } from "@/lib/avatars";
import { KEEP_GOING_LINE, useGameRunner } from "@/lib/useGameRunner";
import { useExperimentId } from "@/lib/useExperimentId";

// three.js is large, so only this page and AR mode load it.
const LabView = dynamic(() => import("@/components/lab3d/LabView"), { ssr: false });
const VIEW_KEY = "bb_lab_view";

/**
 * wf_S04, the game runner (docs/experiment-engine.md), on a realistic 3D bench. The
 * state and the moves are in useGameRunner, shared with AR mode (FR-05.5).
 *
 * FR-02.5  the page sends what the student did; the server judges every move.
 * FR-03.4  steps come in order; the server refuses a step out of order.
 * FR-03.5  each move is saved as it happens, so a refresh resumes mid-step (NFR-05).
 * FR-03.7  Ask AI answers about the current step; with the AI service down the API
 *          answers with the pre-authored line (NFR-06), as does every avatar line.
 * NFR-11   "Simple view" keeps the plain controls for a device that cannot draw 3D.
 */
export default function ExperimentRunnerPage() {
  // null for a moment on Firebase Hosting, until the id is read from the address;
  // useGameRunner waits for it.
  const id = useExperimentId();
  const router = useRouter();
  const { user, loading } = useAuth();
  const [simple, setSimple] = useState(false);
  const [no3d, setNo3d] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [askOpen, setAskOpen] = useState(false);
  const plain = simple || no3d;
  const runner = useGameRunner(id, "standard", true, !plain);
  const { detail, sessionId, steps, total, current, done, pct, error, busy, finished, line, mood, moodKey, progress, reveal, lastMistake, act } = runner;
  const bench = useBench(runner);
  const panel = useRef<HTMLDivElement>(null);
  const [inset, setInset] = useState({ right: 0, bottom: 0, top: 56 });
  const [ready, setReady] = useState(false);
  const [worn, setWorn] = useState(false);

  useEffect(() => {
    try { setSimple(localStorage.getItem(VIEW_KEY) === "simple"); } catch {}
    setSoundOn(sound().on);
    return () => sound().close();
  }, []);
  useEffect(() => { if (!loading && !user) router.replace("/login"); }, [loading, user, router]);

  // The bench is framed in whatever part of the screen the controls leave free.
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const measure = () => { const wide = window.innerWidth >= 900; setInset({ right: wide ? el.offsetWidth + 24 : 0, bottom: wide ? 0 : el.offsetHeight, top: 56 }); };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    measure();
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [detail, finished, plain]);

  const { advance } = runner;
  const fail = useCallback(() => { setNo3d(true); advance(); }, [advance]);
  const view = (s: boolean) => { advance(); setReady(false); setSimple(s); try { localStorage.setItem(VIEW_KEY, s ? "simple" : "3d"); } catch {} };

  const goggled = current?.kind === "gear" && !!progress.worn?.includes("goggles");
  useEffect(() => { if (goggled) { setWorn(true); const t = setTimeout(() => setWorn(false), 2600); return () => clearTimeout(t); } }, [goggled]);

  if (error) {
    return (
      <Shell>
        <div className="p-6 max-w-lg mx-auto text-center">
          <p className="font-fredoka font-600 text-lg text-ink">{error}</p>
          <Link href={`/experiments/${id}`} className="text-blue-d font-800 text-sm mt-3 inline-block">← Back</Link>
        </div>
      </Shell>
    );
  }
  if (!detail || !current) {
    return <div className="fixed inset-0 z-[1200]"><LabSkeleton /></div>;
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
            Take the quiz
          </button>
          <Link href="/experiments" className="block text-sub font-800 text-sm">Back to experiments</Link>
        </div>
      </Shell>
    );
  }

  const tone = mood === "worried" ? "border-orange bg-coral" : mood === "oops" ? "border-yellow bg-lemon"
    : mood === "happy" || mood === "party" ? "border-green bg-mint" : "border-blue/25 bg-sky";
  const chip = "h-9 px-3 rounded-full bg-white/95 shadow-md text-[#17638a] text-[13px] font-800 hover:bg-white flex items-center flex-shrink-0";

  return (
    <div className="fixed inset-0 z-[1200] bg-[#dff1fa] text-ink font-nunito overflow-hidden">
      {!plain && (
        <LabView slug={exp.slug} steps={steps} index={Math.min(done, total - 1)} progress={progress} reveal={reveal} busy={bench.busy}
                 worldRef={bench.worldRef} onPick={bench.pick} inset={inset} onFail={fail} onReady={() => setReady(true)} />
      )}
      {!plain && <div className={`transition-all duration-500 pointer-events-none ${ready ? "opacity-0 invisible" : "opacity-100"}`}><LabSkeleton panel={false} /></div>}
      {/* The rim of the goggles, for a moment, when the student puts them on. */}
      <div aria-hidden className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${worn && !plain ? "opacity-100" : "opacity-0"}`}
           style={{ boxShadow: "inset 0 0 0 26px #0b1216, inset 0 0 90px 50px rgba(8,14,18,.85)", borderRadius: "46% / 40%", outline: "60vmax solid #0b1216" }} />

      <header className="absolute top-0 inset-x-0 z-10 flex items-center gap-2 px-3 pt-[max(env(safe-area-inset-top),10px)]">
        <Link href={`/experiments/${id}`} className={chip}>Exit</Link>
        <h1 className="flex-1 min-w-0 truncate font-fredoka font-600 text-[17px] text-ink px-1">{exp.title}</h1>
        {!plain && <button type="button" onClick={() => setSoundOn(sound().toggle())} aria-pressed={soundOn} className={chip}>Sound<span className="hidden sm:inline">&nbsp;{soundOn ? "on" : "off"}</span>{!soundOn && <span className="sm:hidden">&nbsp;off</span>}</button>}
        {!no3d && <button type="button" onClick={() => view(!simple)} className={chip}>{simple ? "3D lab" : <>Simple<span className="hidden sm:inline">&nbsp;view</span></>}</button>}
      </header>

      <div ref={panel} className={plain
        ? "absolute inset-x-0 top-14 bottom-0 overflow-y-auto px-4 pb-6 max-w-2xl mx-auto"
        : "absolute z-10 inset-x-0 bottom-0 max-h-[54vh] overflow-y-auto rounded-t-[22px] bg-white shadow-card p-4 pb-[max(env(safe-area-inset-bottom),14px)] min-[900px]:inset-x-auto min-[900px]:right-3 min-[900px]:bottom-3 min-[900px]:w-[360px] min-[900px]:max-h-[calc(100vh-76px)] min-[900px]:rounded-card"}>
        <div className="flex items-center gap-1" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Step ${Math.min(done + 1, total)} of ${total}`}>
          {steps.map((s, i) => <span key={s.id} className={`h-1.5 flex-1 rounded-full ${i < done ? "bg-green" : i === done ? "bg-blue-d" : "bg-[#dbe8f0]"}`} />)}
        </div>

        <h2 className="mt-3 font-fredoka font-600 text-[20px] leading-tight">{current.title}</h2>
        <p className="mt-1 text-[14px] leading-relaxed text-[#56657a] font-700">{current.instruction_text}</p>

        <div className={`mt-3 flex items-start gap-2.5 rounded-2xl border-2 p-2.5 transition-colors ${tone}`} aria-live="polite">
          <Image key={moodKey} src={avatarSrc(user?.avatar_key)} alt="Your guide" width={36} height={36} className="rounded-full object-cover w-9 h-9 flex-shrink-0" />
          <p className="flex-1 text-[14px] leading-snug font-700 pt-1">{line}</p>
          {detail.features?.voice && line && line !== KEEP_GOING_LINE && <VoiceButton stepId={current.id} text={line} />}
        </div>

        <OfflineNote runner={runner} />

        {!runner.awaiting && <div className="mt-3.5">
          {plain
            ? <div className="bg-white rounded-card shadow-card p-5"><GameStep key={current.id} step={current} progress={progress} reveal={reveal} lastMistake={lastMistake} busy={busy} onAct={a => void act(a)} /></div>
            : <Console key={current.id} step={current} reveal={reveal} busy={bench.busy} worldRef={bench.worldRef} play={bench.play} />}
        </div>}

        {/* Ask AI (FR-03.7) */}
        <button type="button" onClick={() => setAskOpen(o => !o)} aria-expanded={askOpen} className="mt-3.5 text-[13px] font-800 text-[#0277bd] hover:underline">
          {askOpen ? "Close" : "Ask about this step"}
        </button>
        {askOpen && (
          <div className="mt-2">
            <form onSubmit={runner.ask} className="flex gap-2">
              <label htmlFor="ask" className="sr-only">Your question</label>
              <input id="ask" value={runner.question} onChange={e => runner.setQuestion(e.target.value)} maxLength={300} placeholder="Why do we swirl the flask?"
                     className="flex-1 min-w-0 px-3 py-2 rounded-xl border-2 border-blue/25 bg-sky text-sm font-700 text-ink placeholder:text-sub focus:outline-none focus:border-blue-d" />
              <button type="submit" disabled={runner.asking || !runner.question.trim()} className="px-4 rounded-xl bg-[#0277bd] text-white text-sm font-800 disabled:opacity-40">{runner.asking ? "…" : "Ask"}</button>
            </form>
            {runner.answer && <GuidanceAnswer answer={runner.answer} className="mt-2" />}
          </div>
        )}
      </div>
    </div>
  );
}
