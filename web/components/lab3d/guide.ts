import * as THREE from "three";
import type { Mood } from "@/lib/api";
import { mesh, plain } from "./kit";

/**
 * The guide in three dimensions: a small lab partner who stands beside the bench in AR
 * mode, looks at the student, points at the work and reacts to each move. What it says
 * is still in the panel (and read out by screen readers); this figure only acts it out,
 * so nothing is lost where it cannot be drawn.
 *
 * The figure is drawn here from simple solids. There is no model file to download, and
 * the design belongs to the project.
 */
type Hair = "waves" | "straight" | "tufts" | "swept";
interface Look3D { hair: Hair; hairColor: number; skin: number; shirt: number; trousers: number }
/** One look for each profile avatar (lib/avatars.ts). An unknown key gets the first. */
const LOOKS: Record<string, Look3D> = {
  "avatar-girl1": { hair: "waves",    hairColor: 0x8a4329, skin: 0xf3c199, shirt: 0x9575cd, trousers: 0x3d5a80 },
  "avatar-girl2": { hair: "straight", hairColor: 0x4a2c22, skin: 0xe9b48a, shirt: 0xff8a50, trousers: 0x2d5f5d },
  "avatar-boy1":  { hair: "tufts",    hairColor: 0x3a2620, skin: 0xe3aa7d, shirt: 0x29b6f6, trousers: 0x3b4252 },
  "avatar-boy2":  { hair: "swept",    hairColor: 0x7a4a2b, skin: 0xf0bd92, shirt: 0x4caf82, trousers: 0x5b4a3f },
};

/** Height of the figure on the table, in metres: about as tall as a clamp stand's boss. */
export const GUIDE_HEIGHT = 0.25;

const damp = (a: number, b: number, k: number) => a + (b - a) * k;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

interface Pose { armL: [number, number]; armR: [number, number]; lean: number; tilt: number; brow: number; smile: number }
/** Arms: how far out to the side, and how far forward, in radians. */
const POSES: Record<Mood | "idle", Pose> = {
  idle:    { armL: [0.16, 0.05], armR: [0.16, 0.05], lean: 0,     tilt: 0,     brow: 0,     smile: 0.6 },
  point:   { armL: [1.35, 0.35], armR: [0.16, 0.05], lean: 0.03,  tilt: 0.08,  brow: 0.3,   smile: 0.6 },
  think:   { armL: [0.2, 0.7],   armR: [0.1, 2.3],   lean: 0,     tilt: 0.2,   brow: 0.4,   smile: 0.15 },
  happy:   { armL: [2.5, 0.1],   armR: [2.5, 0.1],   lean: -0.03, tilt: 0,     brow: 0.6,   smile: 1 },
  party:   { armL: [2.8, 0.1],   armR: [2.8, 0.1],   lean: -0.04, tilt: 0,     brow: 0.7,   smile: 1 },
  // "No, no!": a raised finger that wags; both hands up when it would be dangerous.
  oops:    { armL: [0.5, 0.1],   armR: [2.45, 0.35],  lean: 0.05,  tilt: -0.08, brow: -0.45, smile: -0.5 },
  worried: { armL: [2.35, 0.4],  armR: [2.35, 0.4],  lean: 0.08,  tilt: 0,     brow: -0.7,  smile: -0.9 },
};

export class LabGuide {
  readonly root = new THREE.Group();
  readonly key: string;
  private body = new THREE.Group();
  private head = new THREE.Group();
  private arms: Record<"L" | "R", THREE.Group>;
  private fingers: THREE.Object3D[] = [];
  /** 0 to 1: how far a shy guide has stepped in. One who is not shy is always here. */
  here = 1;
  private eyes: THREE.Mesh[] = [];
  private brows: THREE.Mesh[] = [];
  private mouth: THREE.Mesh;
  private open: THREE.Mesh;
  private now: Pose = structuredClone(POSES.idle);
  private mood: Mood | "idle" = "idle";
  private since = 0;
  private talkFor = 0;
  private blink = 2;
  private smile = 99;
  private home = V(0, 0, 0);
  private calm = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(key?: string | null, private shy = false) {
    if (shy) this.here = 0;
    this.key = key && LOOKS[key] ? key : "avatar-girl1";
    const o = LOOKS[this.key];
    const skin = plain(o.skin, 0.62), coat = plain(0xf7fafc, 0.78), hair = plain(o.hairColor, 0.7), dark = plain(0x2b2320, 0.35);
    const ball = (r: number, m: THREE.Material, p: THREE.Vector3, s = V(1, 1, 1), shadow = true) => { const b = mesh(new THREE.SphereGeometry(r, 32, 24), m, p.x, p.y, p.z, shadow); b.scale.copy(s); return b; };

    // Legs and shoes.
    for (const s of [-1, 1]) {
      this.body.add(mesh(new THREE.CapsuleGeometry(0.0115, 0.034, 6, 16), plain(o.trousers, 0.85), s * 0.0155, 0.034, 0));
      this.body.add(ball(0.0135, plain(0x37474f, 0.5), V(s * 0.0165, 0.0095, 0.006), V(1, 0.7, 1.45)));
    }
    // The lab coat, open at the collar over a shirt.
    const cut = [[0.0, 0.052], [0.041, 0.052], [0.0415, 0.057], [0.036, 0.085], [0.0325, 0.108], [0.03, 0.122], [0.019, 0.131], [0.0, 0.133]];
    this.body.add(mesh(new THREE.LatheGeometry(cut.map(([x, y]) => new THREE.Vector2(x, y)), 40).scale(1, 1, 0.8), coat));
    const shirt = mesh(new THREE.ConeGeometry(0.0125, 0.03, 3), plain(o.shirt, 0.7), 0, 0.1165, 0.0205, false); shirt.rotation.set(Math.PI - 0.2, 0, 0); shirt.scale.z = 0.35;
    const seam = mesh(new THREE.CapsuleGeometry(0.0006, 0.044, 3, 8), plain(0xb7c6d1, 0.8), 0, 0.078, 0.0302, false); seam.rotation.x = -0.12;
    this.body.add(shirt, seam);
    for (const y of [0.066, 0.079, 0.092]) this.body.add(ball(0.0017, plain(0x7f93a1, 0.5), V(0.0055, y, 0.0335 - (y - 0.066) * 0.13), V(1, 1, 0.5), false));
    // A pocket with a pen, so that it reads as a lab coat from across a table.
    const pocket = mesh(new THREE.BoxGeometry(0.0125, 0.0125, 0.0016), plain(0xe6eef3, 0.85), -0.0165, 0.094, 0.0245, false); pocket.rotation.set(-0.1, -0.5, 0);
    const pen = mesh(new THREE.CapsuleGeometry(0.0011, 0.009, 4, 10), plain(0x0277bd, 0.4), -0.0175, 0.1015, 0.0248, false);
    this.body.add(pocket, pen);

    // Arms hang from the shoulder, so a pose is two angles.
    const arm = (side: 1 | -1) => {
      const g = new THREE.Group(); g.position.set(side * 0.0285, 0.1165, 0); g.rotation.order = "XZY";
      g.add(mesh(new THREE.CapsuleGeometry(0.0088, 0.034, 6, 16), coat, 0, -0.022, 0), ball(0.0088, skin, V(0, -0.05, 0)));
      const finger = mesh(new THREE.CapsuleGeometry(0.0034, 0.017, 4, 12), skin, 0, -0.065, 0); finger.visible = false;
      g.add(finger); this.fingers.push(finger);
      this.body.add(g);
      return g;
    };
    this.arms = { L: arm(1), R: arm(-1) };
    this.body.add(mesh(new THREE.CylinderGeometry(0.0095, 0.011, 0.014, 20), skin, 0, 0.134, 0));

    // The head: big, so that the face can be read on a phone.
    this.head.position.y = 0.137;
    const R = 0.0435, y0 = 0.04;
    this.head.add(ball(R, skin, V(0, y0, 0), V(1, 0.95, 0.94)));
    for (const s of [-1, 1]) {
      this.head.add(ball(0.009, skin, V(s * 0.0425, y0 - 0.004, 0), V(0.55, 1, 0.8)));
      const eye = ball(0.0047, dark, V(s * 0.0155, y0 - 0.001, 0.0373), V(0.85, 1.35, 0.5), false);
      const glint = ball(0.0013, plain(0xffffff, 0.2), V(s * 0.0155 + 0.0012, y0 + 0.0018, 0.0395), undefined, false);
      this.eyes.push(eye, glint);
      this.head.add(eye, glint, ball(0.0062, new THREE.MeshStandardMaterial({ color: 0xf08a7a, transparent: true, opacity: 0.42, roughness: 0.9 }), V(s * 0.0245, y0 - 0.0125, 0.0312), V(1, 0.62, 0.35), false));
      const brow = mesh(new THREE.CapsuleGeometry(0.0011, 0.0072, 4, 8), hair, s * 0.0155, y0 + 0.0125, 0.0375, false); brow.rotation.z = Math.PI / 2; brow.userData.side = s;
      this.brows.push(brow); this.head.add(brow);
    }
    this.head.add(ball(0.0026, skin, V(0, y0 - 0.0075, 0.0412), undefined, false));
    this.mouth = new THREE.Mesh(new THREE.BufferGeometry(), plain(0x8c3b32, 0.6)); this.mouth.position.set(0, y0 - 0.0175, 0.0375);
    this.open = ball(0.0048, plain(0x7a2a26, 0.6), V(0, y0 - 0.018, 0.0367), V(1, 0.01, 0.45), false);
    this.head.add(this.mouth, this.open);
    this.lips(0.6);
    this.buildHair(o.hair, hair, R, y0, ball);
    this.goggles(y0);
    this.body.add(this.head);
    this.root.add(this.body);
    this.root.scale.setScalar(GUIDE_HEIGHT / 0.225);
  }

  private buildHair(kind: Hair, m: THREE.Material, R: number, y0: number, ball: (r: number, m: THREE.Material, p: THREE.Vector3, s?: THREE.Vector3) => THREE.Mesh) {
    // A cap tipped back off the forehead, then what each head wears on it.
    const cap = mesh(new THREE.SphereGeometry(R * 1.07, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.56), m, 0, y0 + 0.0012, -0.0025);
    cap.rotation.x = -0.5; (m as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    this.head.add(cap);
    const lock = (x: number, y: number, z: number, r: number, len: number, rx = 0, rz = 0) => { const l = mesh(new THREE.CapsuleGeometry(r, len, 6, 16), m, x, y, z); l.rotation.set(rx, 0, rz); this.head.add(l); };
    if (kind === "waves" || kind === "straight") {
      const wavy = kind === "waves";
      this.head.add(ball(R * 0.98, m, V(0, y0 - 0.016, -0.0125), V(1.02, 1.12, 0.68)));
      for (const s of [-1, 1]) {
        if (wavy) for (let i = 0; i < 4; i++) this.head.add(ball(0.0135 - i * 0.0011, m, V(s * (0.039 + (i % 2) * 0.0045), y0 - 0.004 - i * 0.0155, -0.006 + (i % 2) * 0.006), V(0.85, 1.05, 0.95)));
        else lock(s * 0.041, y0 - 0.023, -0.005, 0.0098, 0.046, 0, s * 0.06);
        // The fringe parts to the sides.
        lock(s * 0.021, y0 + 0.0265, 0.0275, wavy ? 0.0088 : 0.0078, 0.021, -0.55, s * (wavy ? 0.95 : 0.8));
      }
      if (!wavy) lock(0, y0 + 0.0275, 0.0305, 0.0072, 0.012, -0.6, Math.PI / 2);
    } else {
      this.head.add(ball(R * 0.97, m, V(0, y0 + 0.004, -0.0085), V(1.05, 1.02, 0.86)));
      for (const s of [-1, 1]) lock(s * 0.0405, y0 + 0.008, 0.007, 0.0058, 0.011);
      const tufts = kind === "tufts" ? [-0.026, -0.013, 0.001, 0.015, 0.027] : [-0.024, -0.008, 0.009, 0.024];
      tufts.forEach((x, i) => lock(x, y0 + 0.0305 - Math.abs(x) * 0.3, 0.0245 - Math.abs(x) * 0.25, 0.0078, 0.012, -0.75, kind === "tufts" ? (i % 2 ? 0.5 : -0.35) : 1.05));
      if (kind === "tufts") lock(0.004, y0 + 0.0475, -0.002, 0.0052, 0.009, -0.3, -0.5);
    }
  }

  /** Safety goggles pushed up on the hair: the first rule of the lab. */
  private goggles(y0: number) {
    const g = new THREE.Group(), frame = plain(0x0277bd, 0.35);
    for (const s of [-1, 1]) {
      const ring = mesh(new THREE.TorusGeometry(0.0108, 0.0021, 12, 32), frame, s * 0.0128, 0, 0); ring.rotation.y = s * 0.28; ring.scale.y = 0.85;
      const lens = mesh(new THREE.SphereGeometry(0.0104, 24, 12), new THREE.MeshPhysicalMaterial({ color: 0xbfe9fb, transparent: true, opacity: 0.5, roughness: 0.05, clearcoat: 1 }), s * 0.0128, 0, 0, false); lens.scale.set(1, 0.85, 0.3); lens.rotation.y = s * 0.28;
      g.add(ring, lens);
    }
    g.position.set(0, y0 + 0.036, 0.0325); g.rotation.x = -0.75;
    const strap = mesh(new THREE.TorusGeometry(0.0425, 0.0017, 8, 48, Math.PI * 1.3), plain(0x37474f, 0.8), 0, y0 + 0.024, -0.003, false); strap.rotation.set(-Math.PI / 2 + 0.42, 0, -Math.PI * 0.15); strap.scale.set(1.03, 1.03, 1.8);
    this.head.add(strap, g);
  }

  /** Redraws the mouth only when it has changed enough to see. */
  private lips(smile: number) {
    if (Math.abs(smile - this.smile) < 0.04) return;
    this.smile = smile;
    const w = 0.0085, d = 0.0052 * smile;
    this.mouth.geometry.dispose();
    this.mouth.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(-w, d * 0.5, -0.0012), V(0, -d, 0.0018), V(w, d * 0.5, -0.0012)), 14, 0.00095, 8);
  }

  /** Beside the bench and a little behind it, clear of the apparatus and of the tray in front. */
  stand(benchWidth: number) { this.width = Math.max(0.3, benchWidth); }
  /** On a phone held upright there is more room behind the bench than beside it. */
  upright = false;
  private width = 0.3;
  private placed = false;

  /** Acts out how the guide feels about a move, and talks for as long as the line takes to read. */
  react(mood: Mood, line = "") {
    this.mood = mood;
    this.since = 0;
    this.talkFor = Math.min(5, 0.8 + line.length * 0.045);
  }

  /** The result of the wrong move shows now: say no once more. */
  again() { if (this.mood === "oops" || this.mood === "worried") this.since = 0; }

  tick(dt: number, t: number, camera: THREE.Camera) {
    this.since += dt; this.talkFor = Math.max(0, this.talkFor - dt);
    const wrong = this.mood === "oops" || this.mood === "worried", goes = wrong ? (this.shy ? 6.5 : 5) : 3.4;
    // Excited and worried moods pass; pointing and thinking last until the next line.
    if (this.since > goes && (this.mood === "happy" || this.mood === "party" || this.mood === "oops" || this.mood === "worried")) this.mood = "idle";
    const goal = POSES[this.mood === "point" && this.since > 6 ? "idle" : this.mood], p = this.now, k = 1 - Math.exp(-dt * 8);
    for (const f of ["lean", "tilt", "brow", "smile"] as const) p[f] = damp(p[f], goal[f], k);
    for (const a of ["armL", "armR"] as const) for (const i of [0, 1] as const) p[a][i] = damp(p[a][i], goal[a][i], k);

    const still = this.calm ? 0 : 1, cheer = (this.mood === "happy" || this.mood === "party") ? Math.max(0, 1 - this.since / 3) * still : 0;
    if (this.shy) {
      this.here = damp(this.here, wrong && this.since < goes ? 1 : 0, 1 - Math.exp(-dt * 7));
      this.root.visible = this.here > 0.02;
      this.root.scale.setScalar(Math.max(0.01, this.here) * GUIDE_HEIGHT / 0.225);
    }
    // The finger says no: side to side, slowing down.
    const wag = wrong ? Math.sin(this.since * 10) * 0.34 * Math.max(0, 1 - this.since / 4.2) * still : 0;
    this.fingers[1].visible = wrong; this.fingers[0].visible = this.mood === "worried";
    const wave = Math.sin(t * 13) * 0.22 * cheer, breathe = Math.sin(t * 1.9) * still;
    this.arms.L.rotation.set(-p.armL[1], 0, p.armL[0] + wave + (this.mood === "worried" ? wag : 0) + breathe * 0.02);
    this.arms.R.rotation.set(-p.armR[1], 0, -p.armR[0] + wave + (this.mood === "worried" ? -wag : wag) - breathe * 0.02);
    this.body.position.y = Math.abs(Math.sin(this.since * 7.5)) * 0.02 * cheer;
    this.body.scale.set(1, 1 + breathe * 0.006, 1);
    this.body.rotation.set(p.lean, this.mood === "party" ? Math.min(1, this.since / 0.9) * Math.PI * 2 * still : 0, Math.sin(t * 0.9) * 0.012 * still);

    // The body half turns to the bench; the head looks at the student.
    const spot = this.upright ? V(-this.width / 2 + 0.02, 0, -0.16) : V(-this.width / 2 - 0.05, 0, -0.05);
    if (this.placed) this.home.lerp(spot, Math.min(1, dt * 5)); else { this.home.copy(spot); this.placed = true; }
    this.root.position.copy(this.home);
    const parent = this.root.parent;
    const eye = parent ? parent.worldToLocal(camera.getWorldPosition(new THREE.Vector3())) : V(0, 0.3, 1);
    const to = Math.atan2(eye.x - this.home.x, eye.z - this.home.z), side = 0.38;
    const turn = Math.atan2(Math.sin(to - this.root.rotation.y + side * 0.6), Math.cos(to - this.root.rotation.y + side * 0.6));
    this.root.rotation.y += turn * Math.min(1, dt * 4);
    const look = Math.atan2(Math.sin(to - this.root.rotation.y), Math.cos(to - this.root.rotation.y));
    const up = Math.atan2(eye.y - GUIDE_HEIGHT * 0.8, Math.hypot(eye.x - this.home.x, eye.z - this.home.z));
    const no = wrong ? Math.sin(this.since * 8) * 0.34 * Math.max(0, 1 - this.since / 3.4) * still : 0;
    this.head.rotation.set(-THREE.MathUtils.clamp(up, -0.3, 0.42) + (this.talkFor > 0 ? Math.sin(t * 6) * 0.03 * still : 0), THREE.MathUtils.clamp(look, -0.8, 0.8) + no, p.tilt);

    // Face.
    this.blink -= dt; if (this.blink < -0.13) this.blink = 1.8 + Math.random() * 3.4;
    const lid = this.blink < 0 ? 0.1 : 1;
    this.eyes[0].scale.y = this.eyes[2].scale.y = 1.35 * lid; this.eyes[1].visible = this.eyes[3].visible = lid === 1;
    for (const b of this.brows) { b.position.y = 0.0525 + p.brow * 0.003; b.rotation.z = Math.PI / 2 - (b.userData.side as number) * p.brow * (p.brow < 0 ? -0.6 : 0.12); }
    const talk = this.talkFor > 0 ? 0.25 + 0.75 * Math.abs(Math.sin(t * 11) * Math.sin(t * 6.3)) : 0;
    this.open.visible = talk > 0; this.open.scale.y = Math.max(0.01, talk * 0.85); this.mouth.visible = talk === 0;
    this.lips(p.smile);
  }
}
