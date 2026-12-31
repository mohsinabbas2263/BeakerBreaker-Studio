"use client";

/**
 * M6, UC-04: AR mode, FR-05.1 to FR-05.6.
 *
 *   selector   → the student picks an experiment, sees its bench in 3D, and reads why the
 *                page needs the camera
 *   starting   → WebXR support check, then the browser asks for the camera (FR-05.2)
 *   scanning   → hit-test looks for the desk for up to 3 s (FR-05.3)
 *   live       → the bench stands on the desk (components/ar/labRig.ts)
 *   simulation → the clearly labelled fallback (FR-05.4) for all three reasons:
 *                unsupported device, camera refused, no surface found. It can stand in the
 *                student's own camera picture (iPhones and laptops have no WebXR), held on
 *                the table by the motion sensor and by marks followed in that picture
 *                (components/ar/tableTracker.ts); the picture never leaves the device.
 *
 * FR-05.5: live and simulation show the same bench and the same controls, and both
 *          play the experiment through the game engine (useGameRunner), so every
 *          move is judged on the server (FR-02.5) and AR is never the only way to
 *          finish (the standard runner plays the same session).
 * FR-05.6: leaving AR ends the XR session, which releases the camera and the motion
 *          sensors, cancels the hit-test source and frees the GPU.
 */

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import useSWR from "swr";
import type { LiveBench } from "@/components/ar/labRig";
import type { LabWorld } from "@/components/lab3d/world";
import Shell from "@/components/layout/Shell";
import GameStep from "@/components/game/GameStep";
import OfflineNote from "@/components/game/OfflineNote";
import Console, { ItemList } from "@/components/lab3d/Console";
import { sound } from "@/components/lab3d/sound";
import { useBench } from "@/components/lab3d/useBench";
import GuidanceAnswer from "@/components/game/GuidanceAnswer";
import VoiceButton from "@/components/game/VoiceButton";
import Confetti from "@/components/ui/Confetti";
import { Bone, LabSkeleton, Loading } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import type { ExperimentDetailResponse, ExperimentsListResponse } from "@/lib/api";
import { arCaption } from "@/lib/arScenes";
import { useAuth } from "@/lib/auth";
import { avatarSrc } from "@/lib/avatars";
import { fetcher } from "@/lib/fetcher";
import { KEEP_GOING_LINE, useGameRunner } from "@/lib/useGameRunner";

type Phase = "selector" | "starting" | "scanning" | "live" | "simulation";
type FallbackReason = "unsupported" | "permission_denied" | "no_surface";
type Picture = { stream: MediaStream; mirror: boolean };

const SCAN_MS = 3000;   // FR-05.3, NFR-12

// three.js and the bench are large; only AR and the runner load them.
const LabView = dynamic(() => import("@/components/lab3d/LabView"), { ssr: false });
const loadLive = () => import("@/components/ar/labRig");

export default function ArPage() {
  return (
    <Suspense fallback={null}>
      <ArPageInner />
    </Suspense>
  );
}

function ArPageInner() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const { user } = useAuth();

  const { data: all, error: listError } = useSWR<ExperimentsListResponse>("/experiments", fetcher);
  const list = all ? all.experiments.filter(e => e.ar_available) : listError ? [] : null;
  const [chosen, setChosen] = useState<number | null>(null);
  const wanted = Number(params?.get("exp"));
  const selected = list?.find(e => e.id === (chosen ?? wanted)) ?? list?.find(e => !e.locked) ?? null;
  const selectedId = selected?.id ?? null;
  // The bench in the menu; the runner loads its own copy when the session starts.
  const { data: preview } = useSWR<ExperimentDetailResponse>(selected && !selected.locked ? `/experiments/${selected.id}` : null, fetcher);

  const [phase, setPhase] = useState<Phase>("selector");
  const [fallback, setFallback] = useState<FallbackReason | null>(null);
  const [canLive, setCanLive] = useState<boolean | null>(null);
  const [surfaceMs, setSurfaceMs] = useState<number | null>(null);
  const [turns, setTurns] = useState(0);
  const [size, setSize] = useState(1);
  const [recentre, setRecentre] = useState(0);
  const [names, setNames] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [askOpen, setAskOpen] = useState(false);
  const [no3d, setNo3d] = useState(false);
  const [ready, setReady] = useState(false);
  const [bannerOpen, setBannerOpen] = useState(true);
  const [picture, setPicture] = useState<Picture | null>(null);
  const [cover, setCover] = useState({ right: 0, bottom: 0, top: 60 });
  const [live, setLive] = useState<LiveBench | null>(null);
  const [plain, setPlain] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  useEffect(() => { setSoundOn(sound().on); }, []);

  const overlayRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const showRef = useRef<LabWorld | null>(null);
  const liveRef = useRef<LiveBench | null>(null);
  const photoRef = useRef<((video: HTMLVideoElement | null, mirror: boolean) => HTMLCanvasElement) | null>(null);

  const running = phase !== "selector";
  const runner = useGameRunner(running && selectedId ? String(selectedId) : null, "ar", running, !no3d);
  const { current, total, done, pct, finished, advance } = runner;
  const bench = useBench(runner);
  const pickRef = useRef(bench.pick);
  pickRef.current = bench.pick;
  const index = Math.min(done, Math.max(total - 1, 0));

  // ── What this device can do, so the menu promises only that ─────────────────
  useEffect(() => {
    let off = false;
    const xr = window.isSecureContext ? navigator.xr : undefined;
    (xr ? xr.isSessionSupported("immersive-ar").catch(() => false) : Promise.resolve(false)).then(ok => {
      if (off) return;
      setCanLive(ok);
      if (ok) void loadLive().catch(() => {});
    });
    return () => { off = true; };
  }, []);

  // Leaving the page by any route still ends the session and frees the camera (FR-05.6).
  const pictureRef = useRef(picture);
  pictureRef.current = picture;
  useEffect(() => () => {
    void liveRef.current?.end("exit");
    pictureRef.current?.stream.getTracks().forEach(t => t.stop());
    sound().close();
  }, []);

  // ── The student's own camera behind the simulation ──────────────────────────
  const stopPicture = useCallback(() => setPicture(p => { p?.stream.getTracks().forEach(t => t.stop()); return null; }), []);
  const startPicture = useCallback(async () => {
    try {
      // iPhones ask for the motion sensor separately, and only right after a tap.
      const motion = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
      const moves = await motion?.requestPermission?.().catch(() => "denied");
      if (moves === "denied") toast("Motion access is off, so the bench cannot stay on your table. Close this tab, open the page again and tap Allow.", "error");
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      const facing = stream.getVideoTracks()[0]?.getSettings().facingMode;
      setReady(false);
      setPicture({ stream, mirror: facing !== "environment" });
      return true;
    } catch {
      toast("The camera could not be opened. You can allow it in your browser settings.", "error");
      return false;
    }
  }, [toast]);

  const simulate = useCallback((reason: FallbackReason) => {
    setFallback(reason);
    setBannerOpen(true);
    setReady(false);
    setPhase("simulation");
  }, []);

  // ── Launch (UC-04 steps 1 to 4) ─────────────────────────────────────────────
  async function launch(withPicture = false) {
    if (!selected) return;
    sound().wake();
    setSurfaceMs(null);
    if (!canLive) {
      if (withPicture) await startPicture();
      return simulate("unsupported");
    }
    setPhase("starting");

    // A camera already blocked for this site will not be asked again: say so now.
    try {
      const state = await navigator.permissions?.query({ name: "camera" as PermissionName });
      if (state?.state === "denied") return simulate("permission_denied");
    } catch {}

    // FR-05.2: requesting the session is what shows the browser's camera prompt.
    // dom-overlay is required: without it the controls could not be shown over the
    // camera, and FR-05.5 needs the same controls in both presentations.
    let session: XRSession;
    try {
      session = await navigator.xr!.requestSession("immersive-ar", { requiredFeatures: ["hit-test", "dom-overlay"], optionalFeatures: ["anchors"], domOverlay: { root: overlayRef.current! } });
    } catch (e) {
      return simulate(e instanceof DOMException && e.name === "NotAllowedError" ? "permission_denied" : "unsupported");
    }
    let rig: LiveBench;
    try {
      const { LiveBench } = await loadLive();
      rig = new LiveBench({
        session, stage: stageRef.current!, scanMs: SCAN_MS,
        onPlaced: ms => { setSurfaceMs(ms); setPhase("live"); sound().clink(); },
        onTapItem: item => pickRef.current(item, null),
        onEnd: why => {
          if (bench.worldRef.current === liveRef.current?.world) bench.worldRef.current = null;
          liveRef.current = null;
          setLive(null);
          if (why === "unsupported" || why === "no_surface") simulate(why);
          else if (why === "browser") {
            // The browser or the student's back gesture closed AR. Nothing is lost.
            setPhase("selector");
            toast("AR closed. Your progress is saved.", "info");
          }
        },
      });
    } catch {
      await session.end().catch(() => {});
      return simulate("unsupported");
    }
    liveRef.current = rig;
    bench.worldRef.current = rig.world;
    setLive(rig);
    setPhase("scanning");
    void rig.start();
  }

  // Live AR: each step sets the bench on the desk, as LabView does in the simulation.
  useEffect(() => {
    if (live && current && selected) live.world.show(selected.slug, runner.steps, index, runner.progress);
    // Progress inside the step is played by the bench itself, so it is read only here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, current?.id]);
  useEffect(() => { live?.world.showNames(names); }, [live, names]);
  // The guide in 3D stands beside the bench in live AR too, and acts out each line.
  useEffect(() => { live?.world.setGuide(user?.avatar_key); }, [live, user?.avatar_key]);
  useEffect(() => { live?.world.guide?.react(runner.mood, runner.line ?? ""); }, [live, user?.avatar_key, runner.moodKey, runner.mood, runner.line]);

  // Taps on the controls must not also reach the bench (WebXR DOM overlay).
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    const els = [panelRef.current, toolsRef.current].filter((x): x is HTMLDivElement => !!x);
    els.forEach(el => el.addEventListener("beforexrselect", stop));
    return () => els.forEach(el => el.removeEventListener("beforexrselect", stop));
  }, [phase, current]);

  // The reason goes after a while; the "Simulation" label stays (FR-05.4).
  useEffect(() => {
    if (phase !== "simulation" || !bannerOpen) return;
    const t = setTimeout(() => setBannerOpen(false), 9000);
    return () => clearTimeout(t);
  }, [phase, bannerOpen]);

  // The simulation keeps clear of the controls.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const measure = () => { const wide = window.innerWidth >= 900; setCover({ right: wide ? panel.offsetWidth + 24 : 0, bottom: wide ? 0 : panel.offsetHeight, top: wide ? 60 : 118 }); };
    const ro = new ResizeObserver(measure);
    ro.observe(panel);
    window.addEventListener("resize", measure);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [phase, current, finished]);

  // The quiz opens: the camera is not needed any more (FR-05.6).
  useEffect(() => { if (finished) { void liveRef.current?.end("exit"); stopPicture(); } }, [finished, stopPicture]);

  const fail = useCallback(() => { setNo3d(true); setReady(true); advance(); }, [advance]);

  async function exit() {
    await liveRef.current?.end("exit");
    stopPicture();
    router.push(selectedId ? `/experiments/${selectedId}` : "/experiments");
  }

  /** A picture of the bench for the student's lab book. It is made and saved on this device only. */
  function takePhoto() {
    const shot = photoRef.current?.(videoRef.current, !!picture?.mirror);
    if (!shot || !selected) return;
    const g = shot.getContext("2d")!, h = Math.max(34, Math.round(shot.height * 0.05));
    g.fillStyle = "rgba(255,255,255,.93)"; g.fillRect(0, shot.height - h, shot.width, h);
    g.fillStyle = "#2D3748"; g.textBaseline = "middle"; g.font = `600 ${Math.round(h * 0.46)}px Fredoka, system-ui, sans-serif`;
    const mark = "Beaker Breakers Studio", room = shot.width - h - g.measureText(mark).width - h * 0.6;
    let title = selected.title;
    while (title.length > 4 && g.measureText(title).width > room) title = `${title.replace(/…$/, "").slice(0, -2).trimEnd()}…`;
    g.fillText(title, h * 0.5, shot.height - h / 2);
    g.fillStyle = "#0277bd"; g.textAlign = "right"; g.fillText(mark, shot.width - h * 0.5, shot.height - h / 2);
    shot.toBlob(blob => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `beaker-breakers-${selected.slug}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast("Picture saved on this device.", "success");
    }, "image/png");
  }

  // ── Selector (UC-04 step 1) ──────────────────────────────────────────────────
  const main = "w-full py-3.5 rounded-2xl font-fredoka font-600 text-white text-lg bg-[#0277bd] hover:bg-[#01669f] shadow-md disabled:opacity-50 transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-blue/50";
  const selector = (
    <Shell>
      <div className="p-4 md:p-6 max-w-5xl mx-auto">
        <h1 className="font-fredoka font-600 text-2xl text-ink">AR Lab</h1>
        <p className="text-sub font-700 text-sm mt-1 max-w-[60ch]">
          {canLive === null ? "Put a full-size laboratory bench on your own table."
            : canLive ? "This device can stand a full-size laboratory bench on your own table."
              : "This device has no live AR, so the bench stands in your camera picture instead. Same experiment, same controls."}
        </p>

        <div className="mt-5 grid gap-5 lg:grid-cols-[1.45fr_1fr] items-start">
          <section className="bg-white rounded-card shadow-card overflow-hidden" aria-label="Your bench">
            <div className="relative h-[300px] sm:h-[400px] bg-[#c4e7f5]">
              {selected && preview && !no3d
                ? <LabView key={selected.id} slug={selected.slug} steps={preview.steps} index={0} progress={{}} reveal={null} busy worldRef={showRef} onPick={() => {}}
                           inset={{ right: 0, bottom: 0, top: 0 }} showcase guide={{ avatar: user?.avatar_key, mood: "point", line: "", key: 0 }} onFail={() => setNo3d(true)} onReady={() => setReady(true)} />
                : null}
              {!no3d && (list === null || (selected && !selected.locked && (!ready || !preview))) && <LabSkeleton panel={false} />}
              {(no3d || selected?.locked) && <div className="absolute inset-0 flex items-center justify-center text-7xl" aria-hidden>{selected?.emoji ?? "⚗️"}</div>}
            </div>
            <div className="p-5 space-y-3">
              {selected ? (
                <div>
                  <h2 className="font-fredoka font-600 text-lg text-ink">{selected.title}</h2>
                  <p className="text-sm text-sub font-700 mt-0.5">{arCaption(selected.slug)} {selected.step_count} steps, about {selected.estimated_minutes} minutes.</p>
                </div>
              ) : <div className="space-y-2"><Bone className="h-5 w-1/2" /><Bone className="h-4 w-4/5" /></div>}
              {canLive
                ? <button onClick={() => launch()} disabled={!selected || selected.locked} className={main}>Place it on my table</button>
                : <div className="grid sm:grid-cols-2 gap-2.5">
                    <button onClick={() => launch(true)} disabled={!selected || selected.locked || canLive === null} className={main}>Open with my camera</button>
                    <button onClick={() => launch()} disabled={!selected || selected.locked || canLive === null}
                            className="w-full py-3.5 rounded-2xl font-fredoka font-600 text-lg text-[#17638a] bg-sky border-2 border-blue/30 hover:border-blue disabled:opacity-50 transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-blue/50">Open in the lab room</button>
                  </div>}
              <p className="text-xs font-700 text-sub">Your browser asks for the camera first. The picture stays on this device: nothing is recorded or uploaded.</p>
            </div>
          </section>

          <section aria-label="Choose an experiment">
            <h2 className="font-fredoka font-600 text-base text-ink mb-2.5">Choose an experiment</h2>
            {list === null ? (
              <Loading label="Loading experiments" className="space-y-2.5">{[0, 1, 2, 3].map(i => <Bone key={i} className="h-[72px] !rounded-2xl" />)}</Loading>
            ) : list.length === 0 ? (
              <p className="bg-white rounded-card shadow-card p-5 text-sub text-sm font-700">None of your experiments has AR yet. You can do every experiment in the 3D lab from the Experiments page.</p>
            ) : (
              <div className="space-y-2.5" role="radiogroup" aria-label="AR experiments">
                {list.map(e => {
                  const on = e.id === selectedId;
                  return (
                    <button key={e.id} type="button" role="radio" aria-checked={on} disabled={e.locked} onClick={() => { setReady(false); setChosen(e.id); }}
                            className={`w-full flex items-center gap-3 text-left p-3.5 rounded-2xl border-2 transition-colors disabled:opacity-60 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue/50
                                        ${on ? "border-blue-d bg-sky" : "border-transparent bg-white shadow-sm hover:border-blue/40"}`}>
                      <span className="text-3xl" aria-hidden>{e.emoji}</span>
                      <span className="min-w-0">
                        <span className="block font-fredoka font-600 text-sm text-ink leading-snug">{e.title}</span>
                        <span className="block text-xs font-700 text-sub mt-0.5">{e.locked ? e.lock_reason ?? "Locked" : e.topic}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="mt-5 bg-mint/60 rounded-card p-4 text-sm font-700 text-ink">
              <p className="font-fredoka font-600">For the best result</p>
              <p className="mt-1 text-[#3f5566]">{canLive
                ? "Use a well-lit table with some pattern on it, and move the phone slowly from side to side. Then slide the bench with one finger, and turn or resize it with two."
                : "Stand the bench on an empty part of your table in the picture. Drag to turn it and pinch or scroll to resize it. On a phone it stays on its spot while you move around it. A table with some pattern on it, or an open book beside the bench, holds it best."}</p>
            </div>
          </section>
        </div>
      </div>
    </Shell>
  );

  const stageOn = phase === "live" || phase === "simulation";
  const showPanel = stageOn && !!current && !finished;
  const tone = runner.mood === "worried" ? "border-orange bg-coral" : runner.mood === "oops" ? "border-yellow bg-lemon" : runner.mood === "happy" || runner.mood === "party" ? "border-green bg-mint" : "border-blue/25 bg-sky";

  return (
    <>
      {phase === "selector" && selector}

      {/* The AR view. Always mounted: in live AR it is the WebXR DOM overlay root,
          drawn over the camera, so it must exist before the session is requested. */}
      <div ref={overlayRef} aria-hidden={phase === "selector"}
           className={`fixed inset-0 z-[1200] text-ink font-nunito overflow-hidden ${phase === "selector" ? "hidden" : ""}`}
           style={{ background: live ? "transparent" : "#c4e7f5" }}>

        {phase === "simulation" && picture && (
          <video autoPlay playsInline muted aria-hidden
                 ref={v => { videoRef.current = v; if (v && v.srcObject !== picture.stream) v.srcObject = picture.stream; }}
                 className="absolute inset-0 w-full h-full object-cover" style={{ transform: picture.mirror ? "scaleX(-1)" : undefined }} />
        )}
        {phase === "simulation" && !no3d && selected && current && !finished && (
          <LabView key={picture ? "camera" : "studio"} slug={selected.slug} steps={runner.steps} index={index} progress={runner.progress} reveal={runner.reveal}
                   guide={{ avatar: user?.avatar_key, mood: runner.mood, line: runner.line ?? "", key: runner.moodKey }}
                   busy={bench.busy} worldRef={bench.worldRef} onPick={bench.pick} inset={cover} names={names} recentre={recentre} photoRef={photoRef}
                   backdrop={picture ? "camera" : "studio"} video={picture && !picture.mirror ? videoRef : undefined} onPlain={setPlain} quarterTurns={turns} size={size} onFail={fail} onReady={() => setReady(true)} />
        )}
        {phase === "simulation" && !picture && !no3d && !runner.error && <div className={`transition-all duration-500 pointer-events-none ${ready ? "opacity-0 invisible" : "opacity-100"}`}><LabSkeleton panel={!current} /></div>}
        <div ref={stageRef} className={`absolute inset-0 touch-none ${live ? "" : "pointer-events-none"}`} />

        {/* Top bar: exit, title, which presentation this is (FR-05.4: clearly labelled) */}
        <header className="absolute top-0 inset-x-0 z-20 flex items-center gap-2 px-3 pt-[max(env(safe-area-inset-top),10px)] pointer-events-none [&>*]:pointer-events-auto">
          <button onClick={exit} className="h-9 px-3.5 rounded-full bg-white/95 shadow-md text-[#17638a] text-[13px] font-800 flex-shrink-0">Exit</button>
          <p className="min-w-0 truncate rounded-full bg-white/95 shadow-md px-3.5 h-9 leading-9 font-fredoka font-600 text-[14px]">{selected?.title ?? "AR Lab"}</p>
          <button type="button" onClick={() => setSoundOn(sound().toggle())} aria-pressed={soundOn} aria-label="Sound"
                  className={`ml-auto w-9 h-9 rounded-full shadow-md flex items-center justify-center flex-shrink-0 ${soundOn ? "bg-[#0277bd] text-white" : "bg-white/95 text-[#17638a]"}`}>
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={soundOn ? "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" : "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"} /></svg>
          </button>
          <span className={`flex-shrink-0 text-xs font-800 px-3 py-1.5 rounded-full shadow-md ${phase === "simulation" ? "bg-lemon text-[#7a4a00]" : "bg-mint text-green-d"}`}>
            {phase === "simulation" ? "Simulation" : phase === "live" ? "Live AR" : "AR"}
          </span>
        </header>

        {phase === "simulation" && fallback && bannerOpen && (
          <div className="absolute z-30 top-[118px] min-[900px]:top-14 left-3 right-3 min-[900px]:right-[396px]">
            <FallbackBanner reason={fallback} picture={!!picture} onClose={() => setBannerOpen(false)} onRetry={fallback === "unsupported" ? undefined : () => void launch()} />
          </div>
        )}

        {phase === "simulation" && picture && plain && !bannerOpen && !finished && (
          <p role="status" className="absolute z-10 top-[118px] min-[900px]:top-14 inset-x-0 mx-auto w-fit max-w-[90%] rounded-2xl bg-white/95 shadow-md px-4 py-2 text-[13px] font-700 text-center pointer-events-none">
            This table is very plain. Lay an open book or a printed page on it, so the bench can hold its place.
          </p>
        )}

        {(phase === "starting" || phase === "scanning") && <FindTable starting={phase === "starting"} />}
        {phase === "live" && surfaceMs !== null && <LiveTip key={surfaceMs} seconds={surfaceMs / 1000} />}

        {/* The bench's own controls */}
        {showPanel && !no3d && (
          <div ref={toolsRef} className="absolute z-20 left-1/2 -translate-x-1/2 top-[max(calc(env(safe-area-inset-top)+44px),54px)] flex gap-0.5 rounded-[20px] bg-white/95 shadow-card p-1 min-[900px]:left-3 min-[900px]:translate-x-0 min-[900px]:top-1/2 min-[900px]:-translate-y-1/2 min-[900px]:flex-col min-[900px]:gap-1 min-[900px]:p-1.5">
            <Tool label="Names" on={names} onClick={() => setNames(n => !n)} d="M4 5h9l7 7-7 7H4zM8 12h.01" />
            <Tool label="Turn" onClick={() => { if (live) live.turn(); else setTurns(t => t + 1); }} d="M20 12a8 8 0 1 1-2.6-5.9M20 3v4.5h-4.5" />
            <Tool label="Bigger" onClick={() => { if (live) live.resize(1.2); else setSize(v => Math.min(2.5, v * 1.2)); }} d="M12 5v14M5 12h14" />
            <Tool label="Smaller" onClick={() => { if (live) live.resize(1 / 1.2); else setSize(v => Math.max(0.6, v / 1.2)); }} d="M5 12h14" />
            {(live || picture) && <Tool label="Centre" onClick={() => { if (live) live.place(); else { setRecentre(r => r + 1); setTurns(0); setSize(1); } }} d="M12 3v4M12 17v4M3 12h4M17 12h4M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6" />}
            {phase === "simulation" && <Tool label={picture ? "Lab" : "Camera"} on={!!picture} onClick={() => { if (picture) { setReady(false); stopPicture(); } else void startPicture(); }} d="M3 7h11v10H3zM14 10.5 21 7v10l-7-3.5" />}
            {phase === "simulation" && <Tool label="Picture" onClick={takePhoto} d="M4 8h3l2-2.5h6L17 8h3v11H4zM12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6" />}
          </div>
        )}

        {/* The controls: the same in live and simulation (FR-05.5) */}
        {showPanel && current && (
          <div ref={panelRef} className="absolute z-10 inset-x-0 bottom-0 max-h-[50vh] flex flex-col bg-white shadow-card rounded-t-[22px] min-[900px]:inset-x-auto min-[900px]:right-3 min-[900px]:bottom-3 min-[900px]:w-[360px] min-[900px]:rounded-card min-[900px]:max-h-[calc(100vh-76px)]">
            <div className="flex items-center gap-3 px-4 pt-3">
              <div className="flex-1 flex gap-1" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Step ${Math.min(done + 1, total)} of ${total}`}>
                {runner.steps.map((x, i) => <span key={x.id} className={`h-1.5 flex-1 rounded-full ${i < done ? "bg-green" : i === done ? "bg-blue-d" : "bg-[#dbe8f0]"}`} />)}
              </div>
              <button onClick={() => setPanelOpen(o => !o)} aria-expanded={panelOpen} className="text-[13px] font-800 text-[#0277bd] py-1">{panelOpen ? "Hide" : "Show"}</button>
            </div>
            {!panelOpen && <p className="px-4 pb-4 pt-1 font-fredoka font-600 truncate">{current.title}</p>}

            {panelOpen && (
              <div className="min-h-0 overflow-y-auto px-4 pt-2 pb-[max(env(safe-area-inset-bottom),16px)] space-y-3">
                <div>
                  <p className="font-fredoka font-600 text-[19px] leading-tight">{current.title}</p>
                  <p className="text-[14px] text-[#56657a] font-700 leading-relaxed mt-0.5">{current.instruction_text}</p>
                </div>
                <div className={`flex items-start gap-2.5 rounded-2xl border-2 p-2.5 transition-colors ${tone}`} aria-live="polite">
                  <Image key={runner.moodKey} src={avatarSrc(user?.avatar_key)} alt="Your guide" width={34} height={34} className="rounded-full object-cover w-[34px] h-[34px] flex-shrink-0" />
                  <p className="flex-1 font-700 text-[14px] leading-snug pt-1">{runner.line}</p>
                  {runner.detail?.features?.voice && runner.line && runner.line !== KEEP_GOING_LINE && <VoiceButton stepId={current.id} text={runner.line} />}
                </div>

                <OfflineNote runner={runner} />
                {runner.awaiting ? null : no3d
                  ? <GameStep key={current.id} step={current} progress={runner.progress} reveal={runner.reveal} lastMistake={runner.lastMistake} busy={runner.busy} onAct={a => void runner.act(a)} />
                  : <>
                      {live && <ItemList key={`items-${current.id}`} step={current} progress={runner.progress} reveal={runner.reveal} busy={bench.busy} onPick={bench.pick} />}
                      <Console key={current.id} step={current} reveal={runner.reveal} busy={bench.busy} worldRef={bench.worldRef} play={bench.play} listed={!!live} />
                    </>}

                <button type="button" onClick={() => setAskOpen(o => !o)} aria-expanded={askOpen} className="text-[13px] font-800 text-[#0277bd] hover:underline">{askOpen ? "Close" : "Ask about this step"}</button>
                {askOpen && (
                  <div>
                    <form onSubmit={runner.ask} className="flex gap-2">
                      <label htmlFor="ar-ask" className="sr-only">Your question</label>
                      <input id="ar-ask" value={runner.question} onChange={e => runner.setQuestion(e.target.value)} maxLength={300} placeholder="Why do we heat it slowly?"
                             className="flex-1 min-w-0 px-3 py-2 rounded-xl border-2 border-blue/25 bg-sky text-sm font-700 text-ink placeholder:text-sub focus:outline-none focus:border-blue-d" />
                      <button type="submit" disabled={runner.asking || !runner.question.trim()} className="px-4 rounded-xl bg-[#0277bd] text-white text-sm font-800 disabled:opacity-40">{runner.asking ? "…" : "Ask"}</button>
                    </form>
                    {runner.answer && <GuidanceAnswer answer={runner.answer} className="mt-2" />}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {runner.error && (
          <div className="absolute inset-x-0 bottom-0 z-20 bg-white rounded-t-[22px] p-5 text-center"><p className="font-fredoka font-600 text-ink">{runner.error}</p></div>
        )}

        {finished && (
          <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-[#c4e7f5]">
            <Confetti fire />
            <div className="bg-white rounded-card shadow-card p-6 text-center space-y-3 w-full max-w-md">
              <p className="font-fredoka font-600 text-2xl text-ink">Experiment complete!</p>
              <p className="text-sub font-700 text-sm">Pass the quiz at 80% to earn {runner.detail?.experiment.base_points} XP.</p>
              <button onClick={() => router.push(`/experiments/${selectedId}/quiz?session=${runner.sessionId}`)} className={main}>Take the quiz</button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Tool({ label, d, on, onClick }: { label: string; d: string; on?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
            className={`w-[50px] min-[900px]:w-[60px] py-1.5 rounded-2xl flex flex-col items-center gap-0.5 text-[10.5px] min-[900px]:text-[11px] font-800 whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-blue/50
                        ${on ? "bg-[#0277bd] text-white" : "text-[#17638a] hover:bg-sky"}`}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
      {label}
    </button>
  );
}

/** Shows the movement that lets the phone find the table. */
function FindTable({ starting }: { starting: boolean }) {
  return (
    <div className="absolute inset-0 z-10 flex items-end sm:items-center justify-center p-4 pointer-events-none">
      <div role="status" className="bg-white/95 rounded-card shadow-card px-6 py-5 text-center max-w-xs">
        <svg viewBox="0 0 160 96" className="w-40 h-24 mx-auto" fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M24 78h112l-18-24H42z" stroke="#4CAF82" fill="#C8F7E4" />
          <ellipse cx="80" cy="66" rx="20" ry="6" stroke="#29B6F6" className="animate-pulse" />
          <g className="ar-sweep"><rect x="68" y="6" width="24" height="42" rx="5" stroke="#2D3748" fill="#fff" /><path d="M77 42h6" stroke="#2D3748" /></g>
        </svg>
        <p className="font-fredoka font-600 text-ink mt-2">{starting ? "Opening the camera…" : "Point at your table"}</p>
        <p className="text-sm font-700 text-sub mt-0.5">{starting ? "Allow the camera if your browser asks." : "Move the phone slowly from side to side."}</p>
      </div>
    </div>
  );
}

function LiveTip({ seconds }: { seconds: number }) {
  const [on, setOn] = useState(true);
  useEffect(() => { const t = setTimeout(() => setOn(false), 7000); return () => clearTimeout(t); }, []);
  return on ? (
    <p role="status" className="absolute z-10 top-[118px] min-[900px]:top-14 inset-x-0 mx-auto w-fit max-w-[90%] rounded-2xl bg-white/95 shadow-md px-4 py-2 text-[13px] font-700 text-center pointer-events-none">
      Table found in {seconds.toFixed(1)} s. Slide the bench with one finger; turn or resize it with two.
    </p>
  ) : null;
}

/** FR-05.4: say plainly why this is a simulation. */
function FallbackBanner({ reason, picture, onRetry, onClose }: { reason: FallbackReason; picture: boolean; onRetry?: () => void; onClose: () => void }) {
  const messages: Record<FallbackReason, string> = {
    unsupported: `This device or browser cannot run live AR, so this is a simulation${picture ? " in your camera picture" : ""}. Same experiment, same controls.`,
    permission_denied: "The camera was not allowed, so this is the simulation. You can allow it in your browser settings and try again.",
    no_surface: "No flat table was found in 3 seconds, so this is the simulation. Try again in better light.",
  };
  return (
    <div role="status" data-testid="fallback-banner" className="bg-lemon rounded-2xl shadow-md px-4 py-2.5 flex items-center gap-3 max-w-2xl mx-auto">
      <p className="flex-1 text-[13px] font-700 text-ink leading-snug">{messages[reason]}</p>
      {onRetry && <button onClick={onRetry} className="text-[13px] font-800 text-[#0277bd] bg-white rounded-full px-3 py-1.5 flex-shrink-0">Try AR again</button>}
      <button onClick={onClose} className="text-[13px] font-800 text-[#7a4a00] flex-shrink-0">Close</button>
    </div>
  );
}
