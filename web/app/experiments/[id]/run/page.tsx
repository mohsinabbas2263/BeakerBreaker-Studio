"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Shell from "@/components/layout/Shell";
import GameStep from "@/components/game/GameStep";
import Console from "@/components/lab3d/Console";
import { DOCK, ICON, RoundButton, StepPanel, ToolsMenu, useLayout, type ToolItem } from "@/components/lab3d/Hud";
import { sound } from "@/components/lab3d/sound";
import { useBench } from "@/components/lab3d/useBench";
import Confetti from "@/components/ui/Confetti";
import { LabSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/lib/auth";
import { avatarSrc } from "@/lib/avatars";
import { useExperimentId } from "@/lib/useExperimentId";
import { useGameRunner } from "@/lib/useGameRunner";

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
  const [open, setOpen] = useState(true);
  const layout = useLayout();
  const plain = simple || no3d;
  const runner = useGameRunner(id, "standard", true, !plain);
  const { detail, sessionId, steps, total, current, done, error, busy, finished, progress, reveal, lastMistake, act } = runner;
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
    // Sideways (`dock`) the bench has its own side of the screen, so nothing covers it.
    const measure = () => setInset({ right: layout === "float" ? el.offsetWidth + 24 : 0, bottom: layout === "sheet" ? el.offsetHeight : 0, top: layout === "dock" ? 0 : 56 });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    measure();
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [detail, finished, plain, layout, open]);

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

  const docked = layout === "dock" && !plain, side = docked && open;
  const tools: ToolItem[] = [
    ...(plain ? [] : [{ label: soundOn ? "Sound on" : "Sound off", d: soundOn ? ICON.soundOn : ICON.soundOff, onClick: () => setSoundOn(sound().toggle()) }]),
    ...(no3d ? [] : [{ label: simple ? "3D lab" : "Simple", d: simple ? ICON.bench : ICON.simple, closes: true, onClick: () => view(!simple) }]),
  ];
  const step = (
    <StepPanel runner={runner} layout={plain ? "page" : layout} avatar={user?.avatar_key} open={plain || open} onOpen={setOpen} example="Why do we swirl the flask?" panelRef={panel}>
      {runner.awaiting ? null : plain
        ? <GameStep key={current.id} step={current} progress={progress} reveal={reveal} lastMistake={lastMistake} busy={busy} onAct={a => void act(a)} />
        : <Console key={current.id} step={current} reveal={reveal} busy={bench.busy} worldRef={bench.worldRef} play={bench.play} />}
    </StepPanel>
  );

  return (
    <div className="fixed inset-0 z-[1200] bg-[#dff1fa] text-ink font-nunito overflow-hidden">
      <div className="absolute inset-y-0 left-0" style={{ right: side ? DOCK : 0 }}>
        {!plain && (
          <LabView slug={exp.slug} steps={steps} index={Math.min(done, total - 1)} progress={progress} reveal={reveal} busy={bench.busy}
                   worldRef={bench.worldRef} onPick={bench.pick} inset={inset} onFail={fail}
                   guide={{ avatar: user?.avatar_key, mood: runner.mood, line: runner.line ?? "", key: runner.moodKey, shy: true }} onReady={() => setReady(true)} />
        )}
        {!plain && <div className={`transition-all duration-500 pointer-events-none ${ready ? "opacity-0 invisible" : "opacity-100"}`}><LabSkeleton panel={false} /></div>}
      </div>
      {/* The rim of the goggles, for a moment, when the student puts them on. */}
      <div aria-hidden className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${worn && !plain ? "opacity-100" : "opacity-0"}`}
           style={{ boxShadow: "inset 0 0 0 26px #0b1216, inset 0 0 90px 50px rgba(8,14,18,.85)", borderRadius: "46% / 40%", outline: "60vmax solid #0b1216" }} />

      {/* Held sideways the buttons stand above the controls, so the left side is only the bench. */}
      <header className={`absolute top-0 right-0 z-20 flex items-center gap-2 pl-3 pr-[max(env(safe-area-inset-right),12px)] pt-[max(env(safe-area-inset-top),8px)] pointer-events-none [&>*]:pointer-events-auto ${docked ? "" : "left-0"}`}
              style={side ? { width: DOCK } : undefined}>
        <RoundButton label="Exit" d={ICON.exit} onClick={() => router.push(`/experiments/${id}`)} />
        <h1 className={docked ? "flex-1 min-w-0 truncate font-fredoka font-600 text-[13px] text-[#56657a]" : "flex-1 min-w-0 truncate font-fredoka font-600 text-[16px] text-ink"}>{side || !docked ? exp.title : <span className="sr-only">{exp.title}</span>}</h1>
        {tools.length > 0 && <ToolsMenu items={tools} />}
      </header>

      {step}
    </div>
  );
}
