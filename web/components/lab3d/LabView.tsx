"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { Mood, Step, StepActionResponse } from "@/lib/api";
import { LabWorld, type Anchor } from "./world";
import { dress, tune } from "./scenery";
import { disposeTree } from "./kit";
import { sound } from "./sound";
import { CameraHold } from "@/components/ar/cameraHold";
import { GUIDE_HEIGHT } from "./guide";

/**
 * The 3D bench on screen. Everything the mouse can do a tap on a label can do too, and
 * the labels are real buttons, so keyboard and screen reader users can play as well.
 */
interface Props {
  slug: string; steps: Step[]; index: number;
  progress: StepActionResponse["progress"];
  reveal: Record<string, unknown> | null;
  busy: boolean;
  worldRef: React.MutableRefObject<LabWorld | null>;
  onPick: (item: string, zone: string | null) => void;
  /** Screen space covered by the controls, in pixels. */
  inset: { right: number; bottom: number; top: number };
  /** "camera": the bench stands in the live camera picture instead of the lab room. */
  backdrop?: "studio" | "camera";
  quarterTurns?: number;
  size?: number;
  onFail: () => void;
  /** The bench is on screen for the first time. */
  onReady?: () => void;
  /** Shows a still bench that turns slowly, for the AR menu. */
  showcase?: boolean;
  /** AR mode: the guide stands beside the bench in 3D and acts out the line in the panel. */
  /** In the standard lab it is `shy`: it steps in at a mistake and leaves again. */
  guide?: { avatar?: string | null; mood: Mood; line: string; key: string | number; shy?: boolean };
  names?: boolean;
  /** Changes when the student asks for the bench in front of them again. */
  recentre?: number;
  /** The rear camera's picture. With it the bench is held to the table (components/ar/cameraHold.ts). */
  video?: React.RefObject<HTMLVideoElement | null>;
  /** Told when the table is too plain to hold on to, and when that is over. */
  onPlain?: (plain: boolean) => void;
  /** Filled with a function that takes a picture of the bench. */
  photoRef?: React.MutableRefObject<((video: HTMLVideoElement | null, mirror: boolean) => HTMLCanvasElement) | null>;
}

/** Which way up the screen is held, in degrees. */
const screenAngle = () => window.screen?.orientation?.angle ?? 0;

/** Labels of neighbouring places step away from each other so none covers another. */
const ZONE_AT = ["-190%", "85%", "-310%", "205%"];

export default function LabView(p: Props) {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef(new Map<string, HTMLButtonElement>());
  const props = useRef(p);
  props.current = p;
  const [anchors, setAnchors] = useState<Anchor[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const pickedRef = useRef<string | null>(null);
  pickedRef.current = picked;
  const step = p.steps[p.index];

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: props.current.backdrop === "camera", powerPreference: "high-performance" });
    } catch {
      props.current.onFail();
      return;
    }
    const real = props.current.backdrop === "camera";
    tune(renderer);
    let ratio = Math.min(window.devicePixelRatio, 1.75);
    renderer.setPixelRatio(ratio);
    renderer.domElement.className = "absolute inset-0 w-full h-full touch-none";
    renderer.domElement.setAttribute("aria-hidden", "true");
    el.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    dress(scene, renderer, real ? "real" : "studio");
    const camera = new THREE.PerspectiveCamera(32, 1, 0.02, 8);
    const world = new LabWorld();
    scene.add(world.root);
    props.current.worldRef.current = world;

    // ── camera: turn, tilt and zoom by hand; eases back into frame at each step ──
    const view = { yaw: 0, pitch: 0.3, zoom: 1 }, eye = { yaw: 0.35, pitch: 0.42, dist: 1.3, focus: new THREE.Vector3(0, 0.1, 0) };
    const aim = new THREE.Vector3(), shift = new THREE.Vector3();
    let w = 1, h = 1;
    const fit = () => { w = el.clientWidth || 1; h = el.clientHeight || 1; renderer.setSize(w, h, false); world.setPixels(h * ratio, ratio); };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();

    const ray = new THREE.Raycaster(), plane = new THREE.Plane(), v = new THREE.Vector3(), ndc = new THREE.Vector2();
    const screen = (q: THREE.Vector3) => { v.copy(q).project(camera); return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h }; };
    const local = (e: PointerEvent) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const nearest = (pt: { x: number; y: number }, kind: Anchor["kind"], reach: number) => {
      let best: Anchor | null = null, d = reach;
      for (const a of world.anchors()) { if (a.kind !== kind) continue; const q = a.pos.clone(); if (kind === "item") q.y += 0.028; const s = screen(q), k = Math.hypot(s.x - pt.x, s.y - pt.y); if (k < d) { d = k; best = a; } }
      return best;
    };
    let grab: { id: string; x: number; y: number; moved: boolean } | null = null, turn: { x: number; y: number } | null = null;
    const touches = new Map<number, { x: number; y: number }>();
    let pinch = 0;

    const down = (e: PointerEvent) => {
      touched = performance.now();
      if (props.current.showcase) { turn = local(e); return; }
      sound().wake();
      const pt = local(e);
      touches.set(e.pointerId, pt);
      try { renderer.domElement.setPointerCapture(e.pointerId); } catch {}
      if (touches.size === 2) { grab && world.drag(grab.id, null); grab = turn = null; const [a, b] = [...touches.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); return; }
      const a = props.current.busy || world.playing ? null : nearest(pt, "item", Math.min(80, w * 0.12));
      if (a) { grab = { id: a.id, ...pt, moved: false }; world.hover(a.id); }
      else {
        const z = pickedRef.current && !props.current.busy ? nearest(pt, "zone", 70) : null;
        if (z) { props.current.onPick(pickedRef.current!, z.id); setPicked(null); } else turn = pt;
      }
    };
    const move = (e: PointerEvent) => {
      touched = performance.now();
      const pt = local(e);
      if (touches.has(e.pointerId)) touches.set(e.pointerId, pt);
      if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y); view.zoom = THREE.MathUtils.clamp(view.zoom * (pinch / d), 0.55, 1.5); pinch = d; return; }
      if (grab) {
        if (!grab.moved && Math.hypot(pt.x - grab.x, pt.y - grab.y) < 7) return;
        grab.moved = true;
        const item = world.held(grab.id); if (!item) return;
        const depth = world.root.localToWorld(item.node.position.clone());
        plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()).negate(), depth);
        ndc.set((pt.x / w) * 2 - 1, 1 - (pt.y / h) * 2);
        ray.setFromCamera(ndc, camera);
        if (ray.ray.intersectPlane(plane, v)) { v.y = Math.max(0, v.y - 0.03); world.drag(grab.id, v); }
        renderer.domElement.style.cursor = "grabbing";
      } else if (turn) {
        view.yaw = THREE.MathUtils.clamp(view.yaw - (pt.x - turn.x) * 0.006, real ? -9 : -0.95, real ? 9 : 0.95);
        view.pitch = THREE.MathUtils.clamp(view.pitch + (pt.y - turn.y) * 0.004, -0.25, 1);
        turn = pt;
      } else if (e.pointerType === "mouse") {
        const a = nearest(pt, "item", 60);
        world.hover(a && !world.playing ? a.id : null);
        renderer.domElement.style.cursor = a ? "grab" : "default";
      }
    };
    const up = (e: PointerEvent) => {
      const pt = local(e);
      touches.delete(e.pointerId);
      if (grab) {
        const g = grab, kind = props.current.steps[props.current.index]?.kind;
        grab = null;
        world.hover(null);
        if (!g.moved) tapItem(g.id);
        else {
          const z = nearest(pt, "zone", Math.max(95, w * 0.12));
          if (kind === "gear" && g.y - pt.y > 40) props.current.onPick(g.id, null);
          else if (z) props.current.onPick(g.id, z.id);
          else world.drag(g.id, null);
        }
      }
      turn = null;
    };
    const wheel = (e: WheelEvent) => { if (props.current.showcase) return; e.preventDefault(); touched = performance.now(); view.zoom = THREE.MathUtils.clamp(view.zoom * (1 + e.deltaY * 0.0009), 0.55, 1.5); };
    const c = renderer.domElement;
    c.addEventListener("pointerdown", down); c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    c.addEventListener("wheel", wheel, { passive: false });
    const lost = (e: Event) => { e.preventDefault(); props.current.onFail(); };
    c.addEventListener("webglcontextlost", lost);

    // On a phone the camera picture and the bench turn together as the phone tilts.
    // The bench is fixed to one place in the room: turn away and it leaves the picture,
    // turn back and it is still there.
    const phone = new THREE.Quaternion(), euler = new THREE.Euler();
    const flat = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), roll = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1);
    const hold = real && props.current.video ? new CameraHold(scene, camera) : null;
    let centred = props.current.recentre ?? 0;
    const began = performance.now();
    const orient = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      const d = Math.PI / 180, turn = ((screenAngle() || 0) * Math.PI) / 180;
      phone.setFromEuler(euler.set(e.beta * d, e.alpha * d, -e.gamma * d, "YXZ")).multiply(flat).multiply(roll.setFromAxisAngle(zAxis, -turn));
      hold?.sense(phone, performance.now());
    };
    if (hold) window.addEventListener("deviceorientation", orient);

    let plain = false, last = performance.now(), slow = 0, frames = 0, shown = "", drawn = 0, odd = false, touched = 0;
    renderer.shadowMap.autoUpdate = false;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setAnimationLoop(now => {
      // A still bench needs half the frames and no new shadows: it looks the same, and a
      // laptop on battery or a school phone stays cool.
      const busyNow = world.active || !!grab || !!turn || touches.size > 0 || now - touched < 1500;
      odd = !odd;
      if (!busyNow && odd && !real) return;
      renderer.shadowMap.needsUpdate = busyNow || drawn < 40 || drawn % 15 === 0;
      const raw = (now - last) / 1000, dt = Math.min(0.05, raw), t = now / 1000;
      last = now;
      if (!world.set) return;
      world.tick(dt, t, camera);

      const q = props.current, set = world.set, freeW = Math.max(120, w - q.inset.right), freeH = Math.max(120, h - q.inset.bottom - q.inset.top);
      const kind = q.steps[q.index]?.kind, tray = kind === "choose" || kind === "place";
      const here = world.guide?.here ?? 0;
      // Empty places waiting for apparatus must be in the picture too, and so must the hand.
      const top = kind === "place" ? Math.max(0, ...(q.steps[q.index].config.zones ?? []).map(z => set.zones[z]?.y ?? 0)) + 0.05 : q.showcase ? 0 : world.reachY;
      const needW = Math.max(set.width, tray ? (q.steps[q.index].config.items?.length ?? 0) * 0.1 + 0.04 : 0, kind === "measure" ? 0.4 : 0), needH = Math.max(set.height, set.focus.y * 1.9, top * 1.06, q.guide && (q.showcase || q.guide.shy) ? GUIDE_HEIGHT * 1.24 * here : 0) + (tray ? 0.09 : 0);
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const upright = h > w * 1.15;
      if (world.guide) world.guide.upright = upright;
      const beside = !q.guide || (upright && hold) ? 0 : (upright ? (q.guide.shy ? 0.06 : 0.045) : 0.09) * here;   // room for the guide on the left
      const byH = needH * 0.62 / tan * (h / freeH), byW = (needW + beside * 1.9) * 0.56 / (tan * (freeW / h));
      const near = kind === "observe" || kind === "read" ? 0.9 : 1;
      // Lean in to a liquid that fizzes or boils, unless the student still needs the whole bench.
      const free = world.playing || kind === "observe" || kind === "read" || kind === "confirm" ? 1 : kind === "heat" ? 0.45 : 0;
      // After a wrong move the guide says "no" beside the bench, so both stay in the picture.
      const scolds = q.guide?.mood === "oops" || q.guide?.mood === "worried";
      const close = real || q.showcase ? 0 : free * world.fizz * (scolds ? 0 : q.guide?.shy ? 1 - here : 1) * (set.width > 0.42 || set.vessels.length > 2 ? 0.3 : 1);
      const fits = Math.max(byH, byW, 0.42), dist = fits * view.zoom * near * (1 - close * 0.42) / (q.size ?? 1);
      const k = 1 - Math.exp(-dt * (calm ? 30 : 3.4));
      eye.dist += (dist - eye.dist) * k; eye.focus.lerp(aim.copy(set.focus).setY(Math.max(set.focus.y, top * 0.52, q.showcase && q.guide ? GUIDE_HEIGHT * 0.52 : 0)).add(shift.set(hold ? 0 : -beside * 0.8, tray ? -0.022 : 0, tray ? 0.045 : 0)).lerp(world.fizzAt, close * 0.8), k);
      const drift = calm || real ? 0 : q.showcase ? Math.sin(t * 0.4) * 0.5 : Math.sin(t * 0.23) * 0.035;
      eye.yaw += (view.yaw + drift + (q.quarterTurns ?? 0) * Math.PI / 2 - eye.yaw) * Math.min(1, dt * 7);
      eye.pitch += (view.pitch - 0.3 + (set.pitch ?? (tray ? 0.4 : 0.3)) - eye.pitch) * Math.min(1, dt * 7);
      camera.position.set(Math.sin(eye.yaw) * Math.cos(eye.pitch), Math.sin(eye.pitch), Math.cos(eye.yaw) * Math.cos(eye.pitch)).multiplyScalar(eye.dist).add(eye.focus);
      camera.lookAt(eye.focus);
      camera.aspect = w / h;
      if (centred !== (q.recentre ?? 0)) { centred = q.recentre ?? 0; view.zoom = 1; view.yaw = 0; hold?.release(); }
      // `fits` is the distance at which the 32 degree view of the lab room frames the bench.
      const steady = hold?.frame(q.video!.current, now, { w, h, inset: q.inset, focus: aim, fits: fits * tan }) ?? null;
      if (steady) {
        // The camera is the student's own now, so hands turn and resize the bench itself, and
        // a new step never moves it: it stays on its spot on the table.
        world.root.rotation.y = steady.facing - eye.yaw;
        world.root.scale.setScalar(world.root.scale.x + (steady.scale * (q.size ?? 1) / view.zoom - world.root.scale.x) * k);
        if (plain !== steady.plain) { plain = steady.plain; q.onPlain?.(plain); }
      } else camera.setViewOffset(w, h, q.inset.right / 2, (q.inset.bottom - q.inset.top) / 2, w, h);
      world.root.visible = !hold || !!steady || now - began > 1500;
      renderer.render(scene, camera);
      if (++drawn === 3) q.onReady?.();

      const list = world.playing ? [] : world.anchors();
      const key = list.map(a => a.kind + a.id).join();
      if (key !== shown) { shown = key; setAnchors(list); }
      let zone = 0;
      const row = list.filter(a => a.kind === "item").map(a => screen(a.pos).x), gap = row.length > 1 ? Math.abs(row[1] - row[0]) - 5 : 220;
      for (const a of list) {
        const place = a.kind === "zone" ? zone++ : 0;
        const b = labels.current.get(a.kind + a.id); if (!b) continue;
        const s = screen(a.pos);
        // Behind the student, or not placed yet: no label.
        b.style.visibility = v.z > 1 || !world.root.visible ? "hidden" : "";
        b.style.maxWidth = a.kind === "item" ? `${Math.max(56, gap).toFixed(0)}px` : "";
        b.style.transform = `translate(-50%, ${a.kind === "zone" ? ZONE_AT[place % 4] : "8px"}) translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
      }

      // NFR-11: on a weak device give up sharpness before smoothness.
      frames++;
      if (busyNow && raw > 0.036 && raw < 0.5) slow++;
      if (frames === 90) { if (slow > 45 && ratio > 0.8) { if (ratio <= 1) scene.traverse(o => { if ((o as THREE.DirectionalLight).isDirectionalLight) o.castShadow = false; }); ratio = Math.max(0.75, ratio * 0.72); renderer.setPixelRatio(ratio); fit(); } frames = slow = 0; }
    });

    if (props.current.photoRef) props.current.photoRef.current = (video, mirror) => {
      renderer.render(scene, camera);
      const c2 = document.createElement("canvas"), W = (c2.width = renderer.domElement.width), H = (c2.height = renderer.domElement.height), g = c2.getContext("2d")!;
      if (video?.videoWidth) {
        const k = Math.max(W / video.videoWidth, H / video.videoHeight), vw = video.videoWidth * k, vh = video.videoHeight * k;
        g.save(); if (mirror) { g.translate(W, 0); g.scale(-1, 1); }
        g.drawImage(video, (W - vw) / 2, (H - vh) / 2, vw, vh); g.restore();
      }
      g.drawImage(renderer.domElement, 0, 0);
      return c2;
    };

    return () => {
      ro.disconnect();
      window.removeEventListener("deviceorientation", orient);
      hold?.dispose();
      renderer.setAnimationLoop(null);
      c.removeEventListener("webglcontextlost", lost);
      world.dispose();
      props.current.worldRef.current = null;
      scene.environment?.dispose();
      disposeTree(scene);
      renderer.dispose();
      c.remove();
    };
  }, [p.backdrop]);

  // A new step: set the bench for it.
  useEffect(() => {
    const w = p.worldRef.current;
    if (!w || !step) return;
    if (p.showcase) w.pose(p.slug, p.steps); else w.show(p.slug, p.steps, p.index, props.current.progress);
    setPicked(null);
    // Progress inside the step is played by the bench itself, so it is read only here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.slug, step?.id, p.backdrop]);

  // The guide: a new figure when the avatar changes, a reaction for every new line.
  const avatar = p.guide?.avatar, wanted = !!p.guide, shy = !!p.guide?.shy;
  useEffect(() => { p.worldRef.current?.setGuide(avatar, wanted, shy); }, [avatar, wanted, shy, p.worldRef, p.backdrop]);
  useEffect(() => {
    const g = props.current.guide;
    if (g) p.worldRef.current?.guide?.react(g.mood, g.line);
  }, [p.guide?.key, p.guide?.line, avatar, p.worldRef, p.backdrop]);

  useEffect(() => { p.worldRef.current?.showNames(!!p.names); }, [p.names, p.worldRef, p.backdrop]);

  function tapItem(id: string) {
    const q = props.current, s = q.steps[q.index];
    sound().wake();
    sound().tap();
    if (s.kind === "place") {
      const open = q.worldRef.current?.anchors().filter(a => a.kind === "zone") ?? [];
      if (open.length === 1) q.onPick(id, open[0].id); else setPicked(x => (x === id ? null : id));
    } else q.onPick(id, s.kind === "choose" ? String(s.config.target ?? "beaker") : null);
  }

  const hints = new Set<string>([
    ...((p.reveal?.required as string[] | undefined) ?? []), ...(p.reveal?.correct ? [String(p.reveal.correct)] : []),
    ...Object.values((p.reveal?.answer as Record<string, string> | undefined) ?? {}),
  ]);

  return (
    <div ref={host} className="absolute inset-0 overflow-hidden select-none">
      {anchors.map(a => a.label && (
        <button key={a.kind + a.id} type="button" disabled={p.busy || (a.kind === "zone" && !picked)}
                ref={b => { if (b) labels.current.set(a.kind + a.id, b); else labels.current.delete(a.kind + a.id); }}
                onClick={() => { if (a.kind === "item") tapItem(a.id); else if (picked) { p.onPick(picked, a.id); setPicked(null); } }}
                aria-pressed={a.kind === "item" ? picked === a.id : undefined}
                className={`absolute left-0 top-0 w-max text-center leading-tight rounded-xl px-1.5 py-1 text-[12px] font-800 shadow-md transition-colors
                  focus:outline-none focus-visible:ring-4 focus-visible:ring-blue/50
                  ${a.kind === "zone" ? `${picked ? "bg-[#0277bd] text-white" : "bg-white/90 text-[#0277bd]"} border-2 border-blue-d`
                    : picked === a.id ? "bg-[#0277bd] text-white" : hints.has(a.id) ? "bg-green-d text-white bench-active" : "bg-white/95 text-ink hover:bg-white"}`}>
          {a.label}
        </button>
      ))}
    </div>
  );
}
