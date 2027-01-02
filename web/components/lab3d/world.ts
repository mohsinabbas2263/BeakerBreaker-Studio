import * as THREE from "three";
import type { Step, StepActionResponse } from "@/lib/api";
import { mergeLook, stageFor, toolFor, type Look, type Stage, type Tool } from "@/lib/labScripts";
import { item, place } from "@/lib/labItems";
import { mishapFor, type Mishap, type MishapEffect } from "@/lib/mishaps";
import { cyl, disposeTree, tag, glassMaterial, GLASS_ORDER, mesh, plain, steel, canvasTexture, Vessel, graduations } from "./kit";
import { Flame, Particles, Stream } from "./fx";
import { makeProp, type Prop } from "./props";
import { buildSet, titrant, type BenchSet, type Drawn } from "./sets";
import { sound } from "./sound";
import { LabGuide } from "./guide";
import { gripFor, LabHand, type Grip } from "./hand";

/**
 * The living bench: it shows a step, follows the student's hands while they work, and
 * plays what happens once the server has judged the move. The runner and AR mode both
 * use it (FR-05.5). It never decides right or wrong (FR-02.5).
 */
export interface Live {
  /** measure and add_until: how much so far, and how fast it is flowing (0 to 1). */
  amount: number; flow: number;
  /** heat */
  level: string | null; seconds: number;
  /** confirm: how far through the action, 0 to 1. */
  hold: number;
}
export interface Anchor { id: string; kind: "item" | "zone"; label: string; pos: THREE.Vector3 }
interface Held { id: string; prop: Prop; home: THREE.Vector3; node: THREE.Group; gone: boolean; lift: number }
type Tween = { t: number; dur: number; fn: (k: number) => void; done: () => void };

const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
// How the bench's own tools are held.
const BULB: Grip = { pose: "pinch", at: new THREE.Vector3(0, 0.092, 0), r: 0.0062 };
const SCOOP: Grip = { pose: "pinch", at: new THREE.Vector3(0.092, 0.0148, 0), r: 0.002 };
const STRIP: Grip = { pose: "pinch", at: new THREE.Vector3(0.002, 0.018, 0), r: 0.0006 };
const CYLINDER: Grip = { pose: "wrap", at: new THREE.Vector3(0, 0.062, 0), r: 0.0145 };
const JUG: Grip = { pose: "wrap", at: new THREE.Vector3(0, 0.022, 0), r: 0.0195 };
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Color();

function toDrawn(l: Look): Drawn {
  return {
    level: l.level ?? 0, color: new THREE.Color(l.color ?? "#eef6fa"), cloud: l.cloud ?? 0, solid: l.solid ?? 0,
    solidColor: new THREE.Color(l.solidColor ?? "#ffffff"), solidKind: l.solidKind ?? "powder", bubbles: l.bubbles ?? 0, steam: l.steam ?? 0,
    x: { ...l.x }, tubes: (l.tubes ?? []).map(toDrawn),
  };
}
function towards(a: Drawn, b: Drawn, k: number) {
  for (const f of ["level", "cloud", "solid", "bubbles", "steam"] as const) a[f] += (b[f] - a[f]) * k;
  if (a.level < 0.02 && b.level > 0) a.color.copy(b.color); else a.color.lerp(b.color, k);
  if (a.solid < 0.02) a.solidColor.copy(b.solidColor); else a.solidColor.lerp(b.solidColor, k);
  if (b.solid > 0.01) a.solidKind = b.solidKind;
  for (const key of new Set([...Object.keys(a.x), ...Object.keys(b.x)])) {
    const goal = b.x[key] ?? (key === "show" || key === "flask" || key === "syringe" || key === "tube" || key === "funnel" || key === "paper" || key === "cond" || key === "recv" || key === "thermo" ? a.x[key] ?? 1 : 0);
    if (key === "focus" || key === "lanes") a.x[key] = goal; else a.x[key] = (a.x[key] ?? goal) + (goal - (a.x[key] ?? goal)) * k;
  }
  b.tubes.forEach((t, i) => (a.tubes[i] ? towards(a.tubes[i], t, k) : (a.tubes[i] = toDrawn({}))));
}

/** Seconds that a wrong move stays on the bench before the step starts again (Rabail, 2 Jan 2027). */
const SHOWN = 3.5;

export class LabWorld {
  readonly root = new THREE.Group();
  set!: BenchSet;
  live: Live = { amount: 0, flow: 0, level: null, seconds: 0, hold: 0 };
  /** True while something is moving that the student should watch. */
  playing = false;
  private slug = "";
  private stage: Stage | null = null;
  private step: Step | null = null;
  private look = toDrawn({});
  private goal: Look = {};
  private drawnGoal: { of: Look; is: Drawn } | null = null;
  private pace = 4;
  private props: Held[] = [];
  private tray = new THREE.Group();
  private bench = new THREE.Group();
  private kit = new THREE.Group();     // the measuring tool
  private tool: Tool = "none";
  private toolVessel: Vessel | null = null;
  private readout: { ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture; last: string } | null = null;
  private marks: THREE.Mesh[] = [];
  private fx = new Particles();
  private stream = new Stream();
  private tweens: Tween[] = [];
  private spill = 0;
  private bubbleDebt = 0;
  private steamDebt = 0;
  private time = 0;
  private stageDone = 0;
  private gone = false;
  private drops = 0;
  private match: { flame: Flame; until: number } | null = null;
  private setKey = "";
  /** The student's hands: the right one does the work, the left one minds the burette tap. */
  private hand = new LabHand(this.root);
  private left = new LabHand(this.root, -1);
  /** The bottle a measured liquid is poured from. */
  private jug: THREE.Group | null = null;

  constructor() {
    this.root.add(this.names, this.bench, this.tray, this.kit, this.fx.points, this.stream.mesh, this.hand.root, this.left.root);
  }
  /** Something is moving or changing, so every frame matters. */
  get active() {
    return this.playing || this.tweens.length > 0 || this.live.flow > 0 || !!this.live.level || (this.live.hold > 0 && this.live.hold < 1) || this.fx.count > 0 || this.hand.moving || this.left.moving || this.time - this.shownAt < 1.6;
  }
  private shownAt = 0;
  private names = new THREE.Group();
  private wantNames = false;
  /** Live AR is watched from further away on a smaller screen. */
  nameSize = 1;
  /** Name tags on the apparatus, for a class looking at the bench together. */
  showNames(on: boolean) { this.wantNames = on; this.names.visible = on; if (on && !this.names.children.length) this.layNames(); }
  private layNames() {
    disposeTree(this.names); this.names.clear();
    this.names.visible = this.wantNames;
    if (!this.wantNames || !this.set) return;
    for (const n of this.set.names ?? []) {
      const g = new THREE.Group(), at = n.at, to = n.at.clone().add(n.to);
      const t = tag(n.text, 0.0135); t.position.copy(to);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([at, to]), new THREE.LineBasicMaterial({ color: 0x0277bd, depthTest: false, transparent: true }));
      line.renderOrder = 58;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 12, 8), new THREE.MeshBasicMaterial({ color: 0x0277bd, depthTest: false, transparent: true })); dot.position.copy(at); dot.renderOrder = 59;
      g.add(line, dot, t);
      g.userData.when = n.when;
      this.names.add(g);
    }
  }

  /** A still for the AR menu: the bench at its most telling moment, with nothing to pick up. */
  pose(slug: string, steps: Step[]) {
    const order = ["heat", "add_until", "observe", "read", "measure"];
    let best = -1;
    for (const kind of order) { best = steps.findIndex(s => s.kind === kind); if (best >= 0) break; }
    this.show(slug, steps, Math.max(0, best), {});
    this.tray.clear(); this.kit.clear(); this.toolVessel = null; this.jug = null;
    this.hand.hide(); this.left.hide();
    this.marks.splice(0).forEach(m => m.removeFromParent());
    this.props = [];
    const kind = steps[Math.max(0, best)]?.kind;
    if (kind === "heat") { this.step = { ...steps[best], kind: "heat" }; this.live.level = "low"; this.live.seconds = 14; }
    else this.goal = this.stage!.end;
  }

  /** The guide in 3D beside the bench. In the standard lab it is shy: it comes only to a mistake. */
  guide: LabGuide | null = null;
  setGuide(avatar: string | null | undefined, on = true, shy = false) {
    if (this.guide) { this.root.remove(this.guide.root); disposeTree(this.guide.root); this.guide = null; }
    if (!on) return;
    this.guide = new LabGuide(avatar, shy);
    if (this.set) this.guide.stand(this.set.width);
    this.root.add(this.guide.root);
  }

  /** How high the hand works in this step, so that the camera leaves room for it. */
  get reachY(): number {
    const kind = this.step?.kind, y = this.set.drop.y;
    if (kind === "choose") return y + 0.1;
    if (kind === "measure") return this.tool === "dropper" ? y + 0.15 : this.tool === "cylinder" ? 0.285 : this.tool === "balance" ? 0.26 : 0;
    return kind === "add_until" && !this.set.hands?.tap ? y + 0.13 : 0;
  }

  setPixels(h: number, ratio = 1) { this.fx.setPixels(h, ratio); }

  /** 0 to 1: how strongly something fizzes or boils, eased so the camera can lean in to it. */
  fizz = 0;
  /** The middle of the liquid that fizzes, for the camera. */
  readonly fizzAt = new THREE.Vector3();

  // ── setting the bench ───────────────────────────────────────────────────────

  /** Shows a step. `progress` puts back what was already done inside it (NFR-05). */
  show(slug: string, steps: Step[], index: number, progress: StepActionResponse["progress"]) {
    const step = steps[index];
    const stage = stageFor(slug, steps, index);
    if (stage.set === "flask" && stage.start.x?.burette && (step.kind === "measure" || step.kind === "choose")) {
      stage.start = mergeLook(stage.start, { x: { aside: 1 } });
      stage.end = mergeLook(stage.end, { x: { aside: 1 } });
    }
    const first = !this.stage;
    this.slug = slug;
    this.step = step;
    this.stage = stage;
    this.shownAt = this.time;
    this.stageDone = progress.stage ?? 0;
    this.live = { amount: 0, flow: 0, level: null, seconds: 0, hold: 0 };
    this.drops = 0;
    this.goal = stage.script.auto ? stage.end : stage.start;
    this.pace = stage.script.auto ? 0.9 : 3;
    const key = stage.set + (stage.script.labels?.join() ?? "") + (stage.script.from?.x?.lanes ?? stage.start.x?.lanes ?? "");
    if (key !== this.setKey) {
      if (this.set) { this.bench.remove(this.set.root); disposeTree(this.set.root); }
      this.set = buildSet(stage.set, { ...stage.script, from: { ...stage.start } });
      this.bench.add(this.set.root);
      this.setKey = key;
      this.layNames();
      this.look = toDrawn(stage.start);
      this.fx.clear();
      if (!first) this.arrive(this.bench);
    } else if (stage.script.from) {
      this.look = toDrawn(stage.start);   // a fresh portion: clean glass, no slow change
      this.fx.clear();
    }
    this.set.draw(toDrawn(stage.start), 0, 0);
    titrant.set(stage.script.pour ?? "#eef6fa");
    this.guide?.stand(this.set.width);
    this.layTray(step);
    this.layTool(step);
    this.placed(progress);
  }

  private arrive(o: THREE.Object3D) {
    void this.tween(0.55, k => { o.position.y = (1 - ease(k)) * 0.05; });
  }

  private layTray(step: Step) {
    this.hand.release(); this.left.release();
    this.hand.gloved = this.left.gloved = step.kind !== "gear";
    this.tray.clear();
    this.props.forEach(p => disposeTree(p.node));
    this.props = [];
    const ids = step.kind === "gear" || step.kind === "choose" || step.kind === "place" ? step.config.items ?? [] : [];
    const gear = step.kind === "gear", gap = gear ? Math.min(0.13, 0.5 / ids.length) : ids.length > 3 ? 0.085 : 0.108;
    ids.forEach((id, i) => {
      const prop = makeProp(id), node = new THREE.Group();
      node.add(prop.group);
      const s = gear ? 0.98 : prop.use === "pour" ? 0.66 : 0.86;
      node.scale.setScalar(s);
      node.position.set((i - (ids.length - 1) / 2) * gap, 0, gear ? 0.03 : 0.155);
      this.tray.add(node);
      this.props.push({ id, prop, home: node.position.clone(), node, gone: false, lift: 0 });
    });
    this.marks.forEach(m => { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); });
    this.marks = this.zoneIds().map(z => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.016, 0.0185, 40), new THREE.MeshBasicMaterial({ color: 0x0288d1, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide, toneMapped: false }));
      m.position.copy(this.zonePos(z)); m.renderOrder = 50; m.name = z;
      this.root.add(m);
      return m;
    });
  }

  private layTool(step: Step) {
    disposeTree(this.kit); this.kit.clear();
    if (this.jug) { disposeTree(this.jug); this.jug.removeFromParent(); this.jug = null; }
    this.toolVessel = null; this.readout = null;
    this.tool = toolFor(step);
    const max = step.config.max ?? 50;
    this.kit.position.set(0.12, 0, 0.09);
    if (this.stage?.start.x?.aside) this.kit.position.set(0.19, 0, 0.07);
    else if (this.set.width > 0.42) this.kit.position.set(0.05, 0, 0.13);
    if (this.tool === "cylinder") {
      const v = new Vessel("cylinder"), foot = mesh(cyl(0.024, 0.026, 0.004, 40), glassMaterial(0xe9f6f8, 2.4), 0, 0.002, 0);
      foot.renderOrder = GLASS_ORDER;
      const major = max <= 10 ? 1 : max <= 25 ? 5 : max <= 50 ? 10 : max <= 100 ? 20 : 50;
      v.group.add(foot, graduations({ radius: 0.0142, y0: 0.0045, y1: 0.138, min: 0, max, major, minor: major / 5, segment: 2.4 }));
      this.kit.add(v.group); this.toolVessel = v;
    } else if (this.tool === "balance") {
      const body = mesh(new THREE.BoxGeometry(0.11, 0.022, 0.12), plain(0xdfe4e8, 0.45), 0, 0.011, 0.01);
      const pan = mesh(cyl(0.043, 0.043, 0.003, 48), steel(), 0, 0.027, 0);
      const tex = canvasTexture(256, 80, () => {}), ctx = (tex.image as HTMLCanvasElement).getContext("2d")!;
      const lcd = mesh(new THREE.PlaneGeometry(0.062, 0.0165), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, 0.012, 0.0705, false);
      const v = new Vessel("beaker"); v.group.position.y = 0.029; v.group.scale.setScalar(0.9);
      this.kit.add(body, pan, lcd, v.group); this.toolVessel = v; this.readout = { ctx, tex, last: "" };
    } else if (this.tool === "dropper") {
      const d = dropper(this.stage?.script.pour ?? "#eef6fa");
      const at = this.dropPoint(A); d.position.set(at.x, at.y + 0.028, at.z);
      this.kit.position.set(0, 0, 0); this.kit.add(d); this.hand.grab(d, BULB);
    }
    if (step.kind === "add_until") {
      const u = step.config.unit ?? "";
      const at = this.dropPoint(A);
      if (u === "drops" && !this.stage?.start.x?.burette) { const d = dropper(this.stage?.script.pour ?? "#eef6fa"); d.position.set(at.x, at.y + 0.028, at.z); this.kit.position.set(0, 0, 0); this.kit.add(d); this.hand.grab(d, BULB); }
      else if (/spoon|spatula|granule/.test(u)) {
        const s = new THREE.Group(); s.name = "scoop";
        const blade = mesh(new THREE.SphereGeometry(0.012, 24, 12, 0, 7, Math.PI / 2, Math.PI / 2).scale(1.25, 0.45, 0.85), new THREE.MeshStandardMaterial({ color: 0xc4cacf, metalness: 0.95, roughness: 0.25, side: THREE.DoubleSide }), 0, 0.005, 0);
        const handle = mesh(new THREE.BoxGeometry(0.1, 0.0016, 0.006), steel(), 0.06, 0.006, 0); handle.rotation.z = 0.12; handle.position.y = 0.011;
        const load = mesh(new THREE.SphereGeometry(0.009, 20, 10, 0, 7, 0, Math.PI / 2).scale(1.2, 0.5, 0.8), plain(this.stage?.end.solidColor ?? "#fff", 0.95), 0, 0.004, 0); load.name = "load";
        s.add(blade, handle, load); s.position.set(0.09, at.y + 0.03, 0.03);
        this.kit.position.set(0, 0, 0); this.kit.add(s); this.hand.grab(s, SCOOP);
      }
    }
  }

  private zoneIds(): string[] {
    if (!this.step) return [];
    if (this.step.kind === "place") return this.step.config.zones ?? [];
    return this.step.kind === "choose" ? [String(this.step.config.target ?? "beaker")] : [];
  }
  private zonePos(id: string): THREE.Vector3 { return this.set.zones[id] ?? this.set.drop; }
  private dropPoint(out: THREE.Vector3) { return out.copy(this.set.drop); }

  /** Which part of the bench a zone brings in, once the right thing is in it. */
  private zonePart(z: string): string | null {
    const set = this.stage!.set;
    return ({ holder: "show", tripod: "show", clamp: "tube", left_end: "left", right_end: "right", bench: "flask", delivery: "syringe",
      stand: set === "flask" ? "burette" : "funnel", under: "show", in_funnel: "paper", side_arm: "cond", condenser_end: "recv", on_flask: "column", column_top: "thermo", over_dish: "funnel", funnel_stem: "plug" } as Record<string, string>)[z] ?? null;
  }
  /** Shows the parts already placed and hides what the student is wearing. */
  placed(progress: StepActionResponse["progress"]) {
    if (!this.stage || !this.step) return;
    if (progress.worn?.includes("gloves")) this.hand.gloved = true;
    for (const id of progress.worn ?? []) { const p = this.props.find(q => q.id === id); if (p) { p.gone = true; p.node.visible = false; } }
    if (this.step.kind !== "place") return;
    const x: Record<string, number> = {}, tubes = [...(this.stage.start.tubes ?? [])];
    for (const [z, id] of Object.entries(progress.placed ?? {})) {
      const part = this.zonePart(z);
      if (part) x[part] = this.stage.end.x?.[part] ?? 1;
      const n = ["tube_mg", "tube_zn", "tube_fe", "tube_cu"].indexOf(z), m = ["tube_a", "tube_b"].indexOf(z), k = Math.max(n, m);
      if (k >= 0 && this.stage.end.tubes?.[k]) tubes[k] = this.stage.end.tubes[k];
      const p = this.props.find(q => q.id === id);
      if (p) { p.gone = true; p.node.visible = false; }
      const mark = this.marks.find(q => q.name === z); if (mark) mark.visible = false;
    }
    this.goal = { ...this.stage.start, x: { ...this.stage.start.x, ...x }, tubes: tubes.length ? tubes : undefined };
    this.pace = 5;
  }

  /** Points the interface puts its labels on. */
  anchors(): Anchor[] {
    const out: Anchor[] = [];
    for (const p of this.props) if (!p.gone) out.push({ id: p.id, kind: "item", label: item(p.id).label, pos: p.node.getWorldPosition(new THREE.Vector3()) });
    for (const m of this.marks) if (m.visible) out.push({ id: m.name, kind: "zone", label: this.step?.kind === "choose" ? "" : place(m.name), pos: m.getWorldPosition(new THREE.Vector3()) });
    return out;
  }
  held(id: string) { return this.props.find(p => p.id === id && !p.gone) ?? null; }
  /** Follows the student's finger; `null` lets go and the item goes home. */
  drag(id: string, world: THREE.Vector3 | null) {
    const p = this.held(id);
    if (!p) return;
    if (world) { this.take(p); p.node.position.copy(this.root.worldToLocal(world.clone())); }
    else { const from = p.node.position.clone(); void this.tween(0.35, k => p.node.position.lerpVectors(from, p.home, ease(k))).then(() => this.hand.release(p.prop.group)); }
  }
  private take(p: Held) { this.hand.grab(p.prop.group, gripFor(p.id, p.prop.use, p.node.scale.x)); }
  hover(id: string | null) { for (const p of this.props) p.lift = p.id === id ? 1 : 0; }

  // ── after the server's answer ───────────────────────────────────────────────

  /** Plays the result of a move; resolves when the student has seen it. */
  async perform(action: Record<string, string | number>, res: StepActionResponse): Promise<void> {
    const step = this.step, stage = this.stage;
    if (!step || !stage) return;
    const right = res.outcome !== "mistake";
    this.playing = true;
    this.live.flow = 0;
    try {
      if (!right) {
        sound().wrong();
        if (step.kind === "add_until") {
          // Leave the spoiled glass to be seen before a fresh one takes its place.
          this.set.tap?.(0);
          if (res.mistake_code === "overshoot") await this.wait(SHOWN);
          this.live.amount = 0; this.drops = 0;
        }
        const mishap = mishapFor(this.slug, step, action, res.mistake_code);
        if (mishap) { await this.goWrong(mishap, stage, typeof action.item === "string" ? this.held(action.item) : null); return; }
        const p = typeof action.item === "string" ? this.held(action.item) : null;
        if (p) { this.take(p); await this.refuse(p, step.kind === "gear" ? null : this.zonePos(String(action.zone ?? this.zoneIds()[0]))); this.hand.release(p.prop.group); }
        return;
      }
      switch (step.kind) {
        case "gear": { const p = this.held(String(action.item)); if (p) { this.take(p); await this.wear(p); this.hand.release(); if (p.id === "gloves") this.hand.gloved = true; } break; }
        case "choose": { const p = this.held(String(action.item)); if (p) { this.take(p); await this.use(p, stage); this.hand.release(p.prop.group); } this.finish(stage); await this.wait(stage.script.watch ?? 1.4); break; }
        case "place": {
          const p = this.held(String(action.item));
          const z = String(action.zone);
          if (p) { this.take(p); p.gone = true; await this.fly(p, this.zonePos(z), 0.6); sound().clink(); p.node.visible = false; this.hand.release(); }
          if (res.step_complete) { this.finish(stage); if (stage.end.level && stage.set === "filter") this.spill = 3; await this.wait(stage.script.watch ?? 1.1); }
          else this.placed(res.progress);
          break;
        }
        case "measure": await this.transfer(stage); this.finish(stage); await this.wait(stage.script.watch ?? 0.8); break;
        case "heat": if (res.step_complete) { this.finish(stage); this.live.level = null; await this.wait(1.4); } else this.stageDone = res.progress.stage ?? this.stageDone; break;
        case "add_until": this.set.tap?.(0); await this.wait(0.8); break;
        default: this.finish(stage); await this.wait(0.7);
      }
      if (res.step_complete) sound().right();
    } finally {
      this.playing = false;
    }
  }

  /** A wrong move, played out as it really goes; then a fresh glass for the next try. */
  private async goWrong(m: Mishap, stage: Stage, p: Held | null) {
    const end = mergeLook(stage.start, m.look ?? {}), watch = m.watch ?? 2.2;
    const shown: Stage = { ...stage, end, script: { ...stage.script, effect: undefined, watch } };
    if (p) { this.take(p); await this.use(p, shown, m); this.hand.release(p.prop.group); }
    this.guide?.again();
    this.finish(shown);
    const from = this.time;
    if (this.step?.kind === "heat") {
      this.pace = 3;
      let debt = 0, was = 0;
      await this.tween(SHOWN, k => {
        debt += (k - was) * SHOWN * (m.spit ? 16 : 0); was = k;
        while (debt > 1 && k > 0.2) { debt -= 1; this.jump(m.spit!); }
      });
      this.live.level = null;
    }
    if (m.then) { await this.wait(SHOWN * 0.45); this.goal = mergeLook(end, m.then); }
    // A flame that went out or flared has been seen for 2 seconds already.
    const before = m.effect && m.effect !== "milky" && m.effect !== "bleach" ? 2 : 0;
    await this.wait(Math.max(0, SHOWN - before - (this.time - from)));
    if (p) {
      p.gone = false; p.node.visible = true;
      const lit = p.node.userData.lit as Flame | undefined; if (lit) lit.power = 0.5;   // a fresh splint
    }
    this.marks.forEach(q => (q.visible = true));
    this.goal = stage.start; this.look = toDrawn(stage.start);
    this.fx.clear();
    this.arrive(this.bench);
  }
  /** A hot drop or a grain thrown out of the glass. */
  private jump(color: string) {
    const d = this.set.drop, a = Math.random() * 7, v = 0.08 + Math.random() * 0.14;
    this.fx.emit({ pos: B.set(d.x + Math.cos(a) * 0.008, d.y - 0.02, d.z + Math.sin(a) * 0.008), vel: new THREE.Vector3(Math.cos(a) * v, 0.45 + Math.random() * 0.4, Math.sin(a) * v), gravity: -2.6, life: 1.1, size: 0.0052, alpha: 0.95, color, kind: "drop", limitY: 0.002 });
  }

  private finish(stage: Stage) { this.goal = stage.end; this.pace = 3.2 / Math.max(0.9, (stage.script.watch ?? 1.6) * 0.62); }

  /** Pouring into vessel `i` of `n`: a rack's later tubes stay as they are until it is their turn. */
  private reach(stage: Stage, i: number, n: number) {
    this.finish(stage);
    const { start, end } = stage;
    if (i < n - 1 && end.tubes) this.goal = { ...start, tubes: end.tubes.map((t, j) => (j <= i ? t : start.tubes?.[j] ?? {})) };
  }

  private tween(dur: number, fn: (k: number) => void): Promise<void> {
    return new Promise(done => { if (this.gone) return done(); this.tweens.push({ t: 0, dur, fn, done }); });
  }
  private wait(s: number) { return this.tween(s, () => {}); }

  private async fly(p: Held, to: THREE.Vector3, dur: number, tilt = 0) {
    const from = p.node.position.clone(), r = p.node.rotation.z, high = Math.max(from.y, to.y) + 0.03;
    await this.tween(dur, k => {
      const e = ease(k);
      p.node.position.lerpVectors(from, to, e);
      p.node.position.y = from.y + (to.y - from.y) * e + Math.sin(e * Math.PI) * (high - Math.max(from.y, to.y));
      p.node.rotation.z = r + (tilt - r) * e;
    });
  }
  private async refuse(p: Held, zone: THREE.Vector3 | null) {
    if (zone) await this.fly(p, A.copy(p.home).lerp(zone, 0.72).clone(), 0.3);
    const at = p.node.position.clone();
    await this.tween(0.4, k => { p.node.position.x = at.x + Math.sin(k * 22) * 0.006 * (1 - k); });
    await this.fly(p, p.home, 0.35);
  }
  private async wear(p: Held) {
    p.gone = true;
    const from = p.node.position.clone(), to = new THREE.Vector3(0, 0.2, 0.42);
    sound().tap();
    await this.tween(0.75, k => { const e = ease(k); p.node.position.lerpVectors(from, to, e); p.node.scale.setScalar(0.98 + e * 0.9); p.node.rotation.x = e * 0.5; });
    p.node.visible = false;
  }

  /** The hand movement for a reagent, a solid, a splint or a tool. */
  private async use(p: Held, stage: Stage, m?: Mishap) {
    const at = (this.zonePos(String(this.step!.config.target ?? ""))).clone(), s = p.node.scale.x, fx = stage.script.effect ?? m?.effect, how = m?.touch ? "touch" : p.prop.use;
    p.gone = true;
    this.marks.forEach(m => (m.visible = false));
    if (how === "pour") {
      const targets = stage.set === "rack" ? this.set.vessels.map(v => v.group.position.clone().setY(at.y - 0.012)) : [at];
      const stop = p.prop.group.getObjectByName("stopper"); if (stop) stop.visible = false;
      const tilt = 1.92, lip = new THREE.Vector3(-p.prop.spout * s, 0.1 * s, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), tilt);
      for (const to of targets) {
        const mouth = to.clone().add(A.set(0.008, 0.022, 0)), pose = mouth.clone().sub(lip);
        await this.fly(p, pose.clone().add(A.set(0.012, 0.03, 0)), 0.55, 0.5);
        await this.fly(p, pose, 0.35, tilt);
        this.reach(stage, targets.indexOf(to), targets.length);
        await this.pourFor(1.05, () => mouth, () => this.landing(to), p.prop.color, 0.0021);
      }
      await this.fly(p, p.home, 0.6);
      if (stop) stop.visible = true;
      if (fx === "milky") this.goal = { level: 0.35, color: "#f7f9f8", cloud: 0.95, bubbles: 0.3 };
      if (fx === "blue") await this.testPaper(0xd9556a, 0x4a63c0);
      return;
    }
    if (how === "tip") {
      const to = at.clone().add(A.set(0.02, 0.02, 0));
      await this.fly(p, to, 0.6, 0.1);
      this.finish(stage);
      const from = p.node.rotation.z;
      await this.tween(1.1, k => {
        p.node.rotation.z = from + Math.min(1, k * 2) * 0.95;
        if (Math.random() < 0.8) this.grain(at.clone().add(A.set(0.004, 0.012, 0)), p.prop.color);
      });
      if (stage.set !== "tube") this.set.vessels[0]?.bump(0.6);
      sound().clink();
      await this.fly(p, p.home, 0.5);
      if (fx === "blue") await this.testPaper(0xd9556a, 0x4a63c0);
      return;
    }
    // Splints, test papers, pencils and other hand tools.
    const holder = p.prop.group.getObjectByName("holder"); if (holder) holder.visible = false;
    const touch = at.clone().add(p.id.includes("splint") ? A.set(0.028, -0.022, 0) : A.set(0, 0.002, 0));
    if (p.id.includes("splint")) touch.y = at.y - 0.046 * s;
    await this.fly(p, touch, 0.7, 0);
    if (p.id === "burning_splint" && !this.match) this.lightSplint(p);
    if (fx === "pop") {
      await this.wait(0.35);
      sound().pop();
      for (let i = 0; i < 26; i++) this.fx.emit({ pos: at, vel: new THREE.Vector3((Math.random() - 0.5) * 0.5, Math.random() * 0.55, (Math.random() - 0.5) * 0.5), life: 0.32, size: 0.016, grow: 2.5, alpha: 0.9, color: i % 3 ? "#8fd0ff" : "#ffd9a0", kind: "spark" });
      this.fx.emit({ pos: at, vel: new THREE.Vector3(), life: 0.22, size: 0.16, grow: 1, alpha: 1, color: "#cfeaff", kind: "spark" });
    } else if (fx === "relight") {
      await this.wait(0.5);
      this.lightSplint(p);
      for (let i = 0; i < 20; i++) this.fx.emit({ pos: at, vel: new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.12 + Math.random() * 0.2, (Math.random() - 0.5) * 0.2), life: 0.6, size: 0.007, alpha: 1, color: "#ffc46b", kind: "spark" });
      await this.wait(1.2);
    } else if (fx === "putout" || fx === "flare" || fx === "burn") {
      await this.fire(p, fx, at);
    } else if (fx === "bleach" || fx === "blue") {
      const strips = p.prop.group.children.filter(o => o.name === "strip") as THREE.Mesh[];
      const to = fx === "blue" ? [0x4a63c0] : [0xc05a78, 0xf3f1f0];
      for (const c of to) { const from = strips.map(q => (q.material as THREE.MeshStandardMaterial).color.clone()); await this.tween(1.1, k => strips.forEach((q, i) => (q.material as THREE.MeshStandardMaterial).color.copy(from[i]).lerp(C.set(c), k))); }
    } else {
      sound().tap();
      const y = p.node.position.y, x = p.node.position.x;
      this.finish(stage);
      await this.tween(1.1, k => { p.node.position.x = x + Math.sin(k * Math.PI * 5) * 0.016; p.node.position.y = y + Math.abs(Math.sin(k * Math.PI * 5)) * 0.003; });
    }
    this.match?.flame.mesh.removeFromParent(); this.match = null;
    if (p.id === "cotton_plug") { p.node.visible = false; return; }   // it stays in the tube
    await this.fly(p, p.home, 0.5);
  }
  /** A flame meets a gas that puts it out or feeds it, or wood meets a flame. */
  private async fire(p: Held, fx: MishapEffect, at: THREE.Vector3) {
    await this.wait(0.45);
    const lit = [this.match?.flame, p.node.userData.lit as Flame | undefined].filter((f): f is Flame => !!f);
    const tip = (p.prop.tip ? this.local(p.prop.tip, new THREE.Vector3()) : at.clone());
    let own: Flame | null = null;
    if (fx === "burn") { own = new Flame(); own.power = 0.5; own.mesh.position.copy(at).add(B.set(0.004, 0.002, 0.012)); own.mesh.scale.setScalar(0.85); own.tint(new THREE.Color("#ffb347"), 0.92); this.root.add(own.mesh); }
    const size = lit.map(f => f.mesh.scale.x);
    for (const f of lit) {
      f.power = fx === "putout" ? 0 : 0.5;
      if (fx === "flare") { f.mesh.scale.multiplyScalar(1.7); f.tint(new THREE.Color("#fff0b0"), 0.95); }
    }
    let was = 0;
    await this.tween(2, k => {
      own?.tick((k - was) * 2, this.time); was = k;
      // Wood smoke: from a splint that has just gone out, or from the burning pencil.
      if (fx !== "flare" && Math.random() < 0.3) this.fx.emit({ pos: own ? at.clone().add(B.set(0, 0.06, 0)) : tip, vel: new THREE.Vector3((Math.random() - 0.5) * 0.012, 0.06 + Math.random() * 0.03, 0), sway: 0.02, life: 1.5, size: 0.009, grow: 2.6, alpha: 0.13, color: "#b4bbc0", kind: "soft" });
    });
    if (own) { own.mesh.removeFromParent(); disposeTree(own.mesh); }
    lit.forEach((f, i) => { f.mesh.scale.setScalar(size[i]); f.tint(new THREE.Color(), 0); });
  }
  private lightSplint(p: Held) {
    const f = new Flame(); f.power = 0.5; f.mesh.scale.setScalar(0.5); (p.prop.tip?.parent ?? p.node).add(f.mesh);
    f.mesh.position.set(-0.003, 0.001, 0); f.mesh.rotation.z = 0.32;
    this.match = { flame: f, until: Infinity };
  }
  /** A damp litmus strip held in the gas that comes off. */
  private async testPaper(before: number, after: number) {
    const s = mesh(new THREE.BoxGeometry(0.009, 0.046, 0.0008), plain(before, 0.95)), at = this.set.drop;
    this.root.add(s);
    this.hand.grab(s, STRIP);
    await this.tween(0.5, k => s.position.set(at.x + 0.05 * (1 - ease(k)), at.y + 0.05 - ease(k) * 0.018, at.z + 0.004));
    const m = s.material as THREE.MeshStandardMaterial, from = m.color.clone();
    await this.tween(1.5, k => m.color.copy(from).lerp(C.set(after), k));
    await this.wait(0.5);
    this.hand.release(s);
    s.removeFromParent(); disposeTree(s);
  }

  /** The filled cylinder, beaker or dropper goes into the vessel. */
  private async transfer(stage: Stage) {
    const v = this.toolVessel;
    if (!v || this.tool === "balance") { if (this.tool === "balance") sound().clink(); return; }
    const targets = stage.set === "rack" ? this.set.vessels.map(o => o.group.position.clone().setY(this.set.drop.y - 0.012)) : [this.set.drop.clone()];
    const node = this.kit, home = node.position.clone(), color = stage.script.pour ?? "#eef6fa", held = this.fillOf();
    const tilt = 1.86, lip = new THREE.Vector3(-0.0135, 0.15, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), tilt);
    let i = 0;
    this.hand.grab(node, CYLINDER);
    for (const to of targets) {
      const mouth = to.clone().add(A.set(0.006, 0.02, 0)), pose = mouth.clone().sub(lip), from = node.position.clone(), r = node.rotation.z;
      await this.tween(0.8, k => { const e = ease(k); node.position.lerpVectors(from, pose, e); node.position.y += Math.sin(e * Math.PI) * 0.04; node.rotation.z = r + (tilt - r) * Math.max(0, e * 1.4 - 0.4); v.hold.x = 0; });
      this.reach(stage, i, targets.length);
      const start = 1 - i / targets.length, end = 1 - (i + 1) / targets.length;
      await this.pourFor(1.2, () => mouth, () => this.landing(to), color, 0.0019, k => { this.toolLevel = held * (start + (end - start) * k); });
      i++;
    }
    const from = node.position.clone();
    await this.tween(0.6, k => { const e = ease(k); node.position.lerpVectors(from, home, e); node.rotation.z = tilt * (1 - e); });
    this.hand.release(node);
    this.live.amount = 0; this.toolLevel = null;
  }
  private toolLevel: number | null = null;
  private fillOf() { const c = this.step?.config; return c ? THREE.MathUtils.clamp((this.live.amount - (c.min ?? 0)) / ((c.max ?? 50) - (c.min ?? 0)), 0, 1) : 0; }

  /** The vessel under a point: in a rack, the tube being filled. */
  private vesselAt(to: THREE.Vector3): Vessel | undefined {
    return this.set.vessels.find(o => Math.abs(this.local(o.group, B).x - to.x) < 0.02) ?? this.set.vessels[0];
  }
  private landing(to: THREE.Vector3): THREE.Vector3 {
    const v = this.vesselAt(to);
    if (!v) return to.clone().setY(0.01);
    const at = this.local(v.group, new THREE.Vector3());
    return new THREE.Vector3(at.x, at.y + v.landY * v.group.scale.y + 0.001, at.z);
  }
  private local(o: THREE.Object3D, out: THREE.Vector3) { return this.root.worldToLocal(o.getWorldPosition(out)); }

  private async pourFor(sec: number, from: () => THREE.Vector3, to: () => THREE.Vector3, color: string, r: number, also?: (k: number) => void) {
    await this.tween(sec, k => {
      const land = to();
      this.stream.show(from(), land, r * Math.min(1, k * 8, (1 - k) * 8 + 0.05), color, this.time);
      sound().loop("pour", 1);
      this.vesselAt(land)?.bump((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5);
      if (Math.random() < 0.6) this.fx.emit({ pos: land, vel: new THREE.Vector3((Math.random() - 0.5) * 0.03, -0.02, (Math.random() - 0.5) * 0.03), life: 0.9, size: 0.012, grow: 1.4, alpha: 0.22, color, kind: "soft" });
      also?.(k);
    });
    this.stream.hide();
    sound().loop("pour", 0);
  }
  private grain(at: THREE.Vector3, color: string) {
    this.fx.emit({ pos: at.add(B.set((Math.random() - 0.5) * 0.008, 0, (Math.random() - 0.5) * 0.008)), vel: new THREE.Vector3((Math.random() - 0.5) * 0.02, -0.06, 0), gravity: -2.2, life: 0.5, size: 0.0024, alpha: 1, color, kind: "drop", limitY: this.landing(this.set.drop).y });
  }

  // ── the student's hands ─────────────────────────────────────────────────────

  /** One drop, scoop or granule has just been added. */
  addOne() {
    const u = this.step?.config.unit ?? "", at = this.set.tip && !/drop/.test(u) ? this.local(this.set.root, new THREE.Vector3()).add(this.set.tip) : this.set.drop.clone().add(A.set(0, 0.024, 0));
    if (/spoon|spatula|granule/.test(u)) {
      const scoop = this.kit.getObjectByName("scoop"), load = scoop?.getObjectByName("load");
      if (scoop) {
        const home = new THREE.Vector3(0.09, this.set.drop.y + 0.03, 0.03), to = this.set.drop.clone().add(A.set(0.004, 0.026, 0));
        void this.tween(0.62, k => {
          const go = Math.sin(Math.min(1, k * 1.15) * Math.PI);
          scoop.position.lerpVectors(home, to, ease(Math.min(1, go * 1.1)));
          scoop.rotation.x = go > 0.75 ? (go - 0.75) * 4.2 : 0;
          if (load) load.visible = k < 0.45 || k > 0.9;
          if (k > 0.4 && k < 0.7) this.grain(this.set.drop.clone().add(A.set(0, 0.02, 0)), this.stage?.end.solidColor ?? "#fff");
        });
      }
      sound().clink();
      this.set.vessels[0]?.bump(0.25);
      return;
    }
    this.fx.emit({ pos: at, vel: new THREE.Vector3(0, -0.05, 0), gravity: -3.4, life: 0.6, size: 0.0052, alpha: 0.95, color: this.stage?.script.pour ?? "#eef6fa", kind: "drop", limitY: this.landing(this.set.drop).y });
    sound().drip();
    this.set.vessels[0]?.bump(0.12);
    const bulb = this.kit.getObjectByName("bulb"), tap = this.set.hands?.tap;
    if (bulb) void this.tween(0.24, k => bulb.scale.set(1, 1, 1 - Math.sin(k * Math.PI) * 0.35));
    else if (tap && this.look.x.burette) this.left.grab(tap.node, tap.grip, 0.9);
    this.flash();
  }
  /** Where the drop lands the colour changes for a moment, before swirling spreads it. */
  private flash() {
    const end = this.stage?.end.color;
    if (this.step?.kind !== "add_until" || !end) return;
    const at = this.landing(this.set.drop); at.y -= 0.004;
    for (let i = 0; i < 3; i++) this.fx.emit({ pos: at, vel: new THREE.Vector3((Math.random() - 0.5) * 0.03, -0.018, (Math.random() - 0.5) * 0.03), life: 0.9, size: 0.012, grow: 2, alpha: 0.5, color: this.stage!.script.over ?? end, kind: "soft" });
  }

  /** The bench for the student's position inside the step, before the server has spoken. */
  private liveGoal() {
    const { step, stage, live } = this;
    if (!step || !stage || this.playing) return;
    const c = step.config;
    if (step.kind === "add_until") {
      const end = c.end ?? 1, k = live.amount / end, from = c.visual?.fade_from;
      const mix = from === undefined ? Math.min(1, k) : THREE.MathUtils.clamp((live.amount - from) / Math.max(1e-4, end - from), 0, 1);
      const a = new THREE.Color(stage.start.color ?? "#eef6fa"), b = new THREE.Color(stage.end.color ?? "#eef6fa");
      const over = stage.script.over && live.amount > end ? THREE.MathUtils.clamp((live.amount - end) / (end * 0.12), 0, 1) : 0;
      a.lerp(b, mix * mix * (3 - 2 * mix)); if (over) a.lerp(C.set(stage.script.over!), over);
      const scoops = /spoon|spatula|granule/.test(c.unit ?? "");
      const solid = scoops ? THREE.MathUtils.clamp((live.amount - end + 1) / 3, 0, 1) * (stage.end.solid ?? 0.2) : stage.start.solid ?? 0;
      const fizzy = !!stage.end.bubbles;
      this.goal = mergeLook(stage.start, {
        level: (stage.start.level ?? 0) + ((stage.end.level ?? 0) - (stage.start.level ?? 0)) * Math.min(1.25, k), color: `#${a.getHexString()}`,
        solid, solidColor: stage.end.solidColor, solidKind: stage.end.solidKind,
        bubbles: fizzy && live.amount > 0 ? (live.amount < end ? 0.9 : 0.08) : stage.start.bubbles ?? 0,
        x: { titre: 0.96 - (live.amount / 50) * 0.96, swirl: live.flow > 0 ? 1 : 0.35 * Math.min(1, live.amount), stir: scoops ? 1 : 0 },
      });
      this.pace = 6;
    } else if (step.kind === "heat") {
      const on = !!live.level, k = Math.min(1, this.stageDone * 0.5 + (on ? live.seconds : 0) / 42);
      this.goal = on || this.stageDone ? blend(stage.start, stage.end, k) : stage.start;
      if (on) this.goal = mergeLook(this.goal, { x: { stir: 0.5 } });
      this.pace = 4;
    } else if (step.kind === "confirm") {
      this.goal = blend(stage.start, stage.end, live.hold);
      if (live.hold > 0 && live.hold < 1) this.goal = mergeLook(this.goal, { x: { swirl: 1, stir: 1, shaking: stage.end.x?.shake ? 1 : 0 } });
      this.pace = 6;
    }
  }

  /** Whatever moves on the bench by itself in this frame is moved by a hand. */
  private handle() {
    const { step, live, set, goal } = this, h = set.hands ?? {}, x = goal.x ?? {};
    const adding = step?.kind === "add_until" && !this.playing;
    if (h.tap && adding && live.flow > 0) this.left.grab(h.tap.node, h.tap.grip, 0.35);
    const stirring = (this.look.x.rod ?? 0) > 0.5 && (x.stir ?? 0) >= 0.4;
    const now = h.shake && (x.shaking ?? 0) > 0.2 ? h.shake : h.stir && stirring ? h.stir : h.swirl && !(this.look.x.rod ?? 0) && (x.swirl ?? 0) > 0.02 ? h.swirl : null;
    if (now) (this.kit.getObjectByName("scoop") ? this.left : this.hand).grab(now.node, now.grip, 0.35);   // the right hand has the spoon
    this.pourIn();
  }
  /** While something is being measured out, the bottle it comes from is held over the glass. */
  private pourIn() {
    const { live, step, toolVessel: v } = this;
    const pouring = live.flow > 0 && !this.playing && (!!v || (step?.kind === "add_until" && !this.set.tap));
    if (pouring && !this.jug) {
      const b = new Vessel("bottle"); b.setLiquid(0.5, C.set(this.stage?.script.pour ?? "#eef6fa"));
      this.jug = new THREE.Group(); this.jug.add(b.group); b.group.scale.setScalar(0.62);
      this.root.add(this.jug);
    }
    const j = this.jug;
    if (!j) return;
    // It comes and leaves with the hand.
    const held = pouring || this.hand.holds(j);
    if (held || this.hand.carries(j)) {
      const tilt = 1.75, from = v ? this.local(v.group, new THREE.Vector3()).add(A.set(0.012, (v.mouthY + 0.055) * v.group.scale.y, 0)) : this.set.drop.clone().add(A.set(0.02, 0.07, 0));
      j.rotation.z = tilt;
      j.position.copy(from).sub(A.set(-0.0072, 0.063, 0).applyAxisAngle(B.set(0, 0, 1), tilt));
      if (pouring) this.hand.grab(j, JUG, 0.35);
      if (!held) j.position.add(this.hand.offset);
    }
    j.visible = held || this.hand.carries(j);
  }

  // ── every frame ─────────────────────────────────────────────────────────────

  tick(dt: number, t: number, camera: THREE.Camera) {
    if (!this.set) return;
    this.time = t;
    this.tweens = this.tweens.filter(w => { w.t += dt; const k = Math.min(1, w.t / w.dur); w.fn(k); if (k >= 1) { w.done(); return false; } return true; });
    this.liveGoal();
    if (this.drawnGoal?.of !== this.goal) this.drawnGoal = { of: this.goal, is: toDrawn(this.goal) };
    towards(this.look, this.drawnGoal.is, 1 - Math.exp(-this.pace * dt));
    if (this.set.flame) {
      const hot = this.step?.kind === "heat" && this.live.level;
      this.set.flame.power = hot ? (this.live.level === "low" ? 0.5 : 1) : this.set.burning ? 1 : 0;
      this.set.flame.tick(dt, t);
      sound().loop("flame", this.set.flame.heat);
    }
    this.set.draw(this.look, dt, t);
    for (const v of this.set.vessels) v.tick(dt);
    this.set.tap?.(this.step?.kind === "add_until" ? this.live.flow : 0);
    this.match?.flame.tick(dt, t);
    this.handle();
    this.hand.tick(dt); this.left.tick(dt);

    // The measuring tool.
    const v = this.toolVessel;
    if (v) {
      v.setLiquid(this.toolLevel ?? this.fillOf(), C.set(this.stage?.script.pour ?? "#eef6fa"));
      v.tick(dt);
      if (this.live.flow > 0 && !this.playing) {
        const top = this.local(v.group, new THREE.Vector3()), up = (v.mouthY + 0.055) * v.group.scale.y;
        this.stream.show(top.clone().add(A.set(0.012, up, 0)), top.clone().add(A.set(0, v.landY * v.group.scale.y + 0.002, 0)), 0.0016 * this.live.flow, this.stage?.script.pour ?? "#eef6fa", t);
        v.bump((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3);
        sound().loop("pour", this.live.flow);
      } else if (!this.playing) { this.stream.hide(); sound().loop("pour", 0); }
    }
    if (this.readout) {
      const s = `${this.live.amount.toFixed((this.step?.config.step ?? 1) < 0.1 ? 2 : 1)} g`;
      if (s !== this.readout.last) { const c = this.readout.ctx; c.fillStyle = "#b9d3b0"; c.fillRect(0, 0, 256, 80); c.fillStyle = "#17251a"; c.font = "700 52px ui-monospace, monospace"; c.textAlign = "right"; c.textBaseline = "middle"; c.fillText(s, 240, 42); this.readout.tex.needsUpdate = true; this.readout.last = s; }
    }
    // Titrant falling from the jet while the tap is open.
    if (this.step?.kind === "add_until" && this.live.flow > 0 && this.set.tip && this.set.tap) {
      this.drops += dt * (3 + this.live.flow * 14);
      while (this.drops > 1) { this.drops -= 1; this.fx.emit({ pos: this.set.tip, vel: new THREE.Vector3(0, -0.12, 0), gravity: -3.4, life: 0.5, size: 0.0046, alpha: 0.9, color: this.stage?.script.pour ?? "#eef6fa", kind: "drop", limitY: this.landing(this.set.drop).y }); if (Math.random() < 0.5) this.flash(); if (Math.random() < 0.3) sound().drip(); }
    }
    if (this.step?.kind === "add_until" && !this.set.tap && !this.playing && !v) {
      if (this.live.flow > 0) { this.stream.show(this.set.drop.clone().add(A.set(0.02, 0.07, 0)), this.landing(this.set.drop), 0.0013 * this.live.flow, this.stage?.script.pour ?? "#eef6fa", t); sound().loop("pour", this.live.flow); }
      else { this.stream.hide(); sound().loop("pour", 0); }
    }
    // Filtrate and distillate drip on their own.
    if (this.spill > 0 || (this.look.x.drip ?? 0) > 0.5) {
      this.spill -= dt;
      if (Math.random() < dt * 5 && this.set.tip) this.fx.emit({ pos: this.local(this.set.root, new THREE.Vector3()).add(this.set.tip), vel: new THREE.Vector3(0, -0.02, 0), gravity: -2.4, life: 0.7, size: 0.005, alpha: 0.9, color: `#${this.look.color.getHexString()}`, kind: "drop", limitY: 0.02 });
    }
    this.gas(dt);
    this.fx.tick(dt);
    this.guide?.tick(dt, t, camera);
    if (this.wantNames) for (const g of this.names.children) {
      // Readable from across a table and on a small phone alike.
      const s = g.children[2], [sx, sy] = s.userData.size as number[], k = this.nameSize * THREE.MathUtils.clamp(camera.getWorldPosition(A).distanceTo(s.getWorldPosition(B)) / this.root.getWorldScale(new THREE.Vector3()).x / 0.85, 0.7, 2.6);
      s.scale.set(sx * k, sy * k, 1);
      const w = g.userData.when as string | undefined; g.visible = !w || w.split("|").some(p => (this.look.x[p] ?? 0) > 0.5);
    }

    for (const p of this.props) {
      const y = p.lift * 0.012;
      p.prop.group.position.y += (y - p.prop.group.position.y) * Math.min(1, dt * 10);
      if (p.lift) p.prop.group.rotation.y = Math.sin(t * 2.4) * 0.12; else p.prop.group.rotation.y *= 0.9;
      if (p.id === "burning_splint" && !p.gone && !p.node.userData.lit) { const f = new Flame(); f.power = 0.5; f.mesh.scale.setScalar(0.45); f.light.distance = 0.09; f.mesh.rotation.z = 0.32; p.prop.tip!.parent!.add(f.mesh); f.mesh.position.set(-0.003, 0.001, 0); p.node.userData.lit = f; }
      (p.node.userData.lit as Flame | undefined)?.tick(dt, t);
    }
    for (const m of this.marks) {
      m.quaternion.copy(camera.getWorldQuaternion(new THREE.Quaternion())).premultiply(this.root.getWorldQuaternion(new THREE.Quaternion()).invert());
      m.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.65 + Math.sin(t * 4) * 0.25;
    }
  }

  /** Bubbles in every liquid that is reacting or boiling, and steam above it. */
  private gas(dt: number) {
    const looks = this.look.tubes.length ? this.look.tubes : [this.look];
    let fizz = 0;
    looks.forEach((l, i) => {
      const v = this.set.vessels[i];
      if (!v || l.bubbles < 0.02 || l.level < 0.02) return;
      fizz += l.bubbles;
      this.bubbleDebt += dt * l.bubbles * (this.look.tubes.length ? 46 : 85);
      const at = this.local(v.group, new THREE.Vector3()), s = v.group.scale.x;
      while (this.bubbleDebt > 1) {
        this.bubbleDebt -= 1;
        const y0 = l.solid > 0.02 ? v.solidY * Math.random() : 0.002, r = v.radiusAt(Math.max(0.004, y0)) * 0.85 * Math.sqrt(Math.random()), a = Math.random() * 7;
        this.fx.emit({ pos: B.set(at.x + Math.cos(a) * r * s, at.y + (y0 + 0.001) * s, at.z + Math.sin(a) * r * s), vel: new THREE.Vector3(0, 0.03 + Math.random() * 0.032, 0), sway: 0.006, life: 3, size: Math.min(0.0062, 0.0016 + v.radiusAt(v.surfaceY * 0.6) * 0.07) * (0.6 + Math.random() * 0.8), grow: 0.5, alpha: 1, kind: "bubble", limitY: at.y + v.surfaceY * s + Math.random() * 0.0015, froth: 0.25 + Math.random() * 0.6 * l.bubbles });
      }
    });
    sound().loop("fizz", Math.min(1, fizz));
    this.fizz += (Math.min(1, fizz * 2.5) - this.fizz) * (1 - Math.exp(-dt * 2));
    if (fizz) {
      this.fizzAt.set(0, 0, 0);
      const all = looks.flatMap((l, i) => (l.bubbles > 0.02 && this.set.vessels[i] ? [this.set.vessels[i]] : []));
      for (const v of all) { this.local(v.group, A); this.fizzAt.x += A.x / all.length; this.fizzAt.z += A.z / all.length; this.fizzAt.y += (A.y + v.surfaceY * 0.6 * v.group.scale.y) / all.length; }
    }
    if (this.look.steam > 0.03) {
      this.steamDebt += dt * this.look.steam * 15;
      while (this.steamDebt > 1) {
        this.steamDebt -= 1;
        const p = this.set.drop;
        this.fx.emit({ pos: B.set(p.x + (Math.random() - 0.5) * 0.02, p.y - 0.012, p.z + (Math.random() - 0.5) * 0.02), vel: new THREE.Vector3((Math.random() - 0.5) * 0.012, 0.045 + Math.random() * 0.03, 0), sway: 0.012, life: 2.4, size: 0.022, grow: 2.4, alpha: 0.2, color: "#b7cbd6", kind: "soft" });
      }
    }
    // Chlorine is the one gas in the books with a colour of its own.
    // (On the syringe bench "gas" is a volume in cm³ of colourless carbon dioxide.)
    if (this.stage?.set === "tube" && (this.look.x.gas ?? 0) > 1.5 && Math.random() < dt * 14) {
      const v = this.set.vessels[0], at = this.local(v.group, new THREE.Vector3());
      this.fx.emit({ pos: B.set(at.x, at.y + 0.02 + Math.random() * 0.1, at.z), vel: new THREE.Vector3(0, 0.004, 0), life: 2.6, size: 0.022, alpha: 0.3, color: "#c6d94a", kind: "soft" });
    }
  }

  dispose() {
    this.gone = true;
    this.tweens.splice(0).forEach(w => w.done());
    sound().quiet();
    this.hand.dispose(); this.left.dispose();
    disposeTree(this.root);
    this.root.removeFromParent();
  }
}

function blend(a: Look, b: Look, k: number): Look {
  const mix = (x: number | undefined, y: number | undefined) => (x ?? 0) + ((y ?? 0) - (x ?? 0)) * k;
  const x: Record<string, number> = {};
  for (const key of new Set([...Object.keys(a.x ?? {}), ...Object.keys(b.x ?? {})])) x[key] = mix(a.x?.[key], b.x?.[key]);
  const hue = (p?: string, q?: string) => (p && q ? `#${new THREE.Color(p).lerp(new THREE.Color(q), k).getHexString()}` : q ?? p);
  return {
    level: mix(a.level, b.level), cloud: mix(a.cloud, b.cloud), solid: mix(a.solid, b.solid), bubbles: mix(a.bubbles, b.bubbles), steam: mix(a.steam, b.steam),
    color: hue(a.color, b.color), solidColor: a.solid ? hue(a.solidColor, b.solidColor) : b.solidColor, solidKind: b.solidKind ?? a.solidKind, x,
    tubes: b.tubes?.map((t, i) => blend(a.tubes?.[i] ?? {}, t, k)),
  };
}

function dropper(color: string): THREE.Group {
  const g = new THREE.Group();
  const glass = mesh(new THREE.LatheGeometry([[0.0008, 0], [0.0012, 0.02], [0.0036, 0.03], [0.0036, 0.075]].map(([x, y]) => new THREE.Vector2(x, y)), 24), glassMaterial(0xe9f6f8, 1.5), 0, 0, 0, false);
  const inside = mesh(cyl(0.003, 0.003, 0.03, 20), new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity: 0.55, roughness: 0.05, depthWrite: false }), 0, 0.046, 0, false);
  const bulb = mesh(new THREE.CapsuleGeometry(0.0062, 0.016, 8, 20), plain(0x8f2f24, 0.6), 0, 0.09, 0); bulb.name = "bulb";
  g.add(glass, inside, bulb);
  return g;
}
