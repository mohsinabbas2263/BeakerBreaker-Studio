import * as THREE from "three";
import { disposeTree, mesh, plain } from "./kit";
import type { Use } from "./props";

/**
 * The gloved hand that does the work on the bench: it takes hold of a thing and goes
 * wherever that thing goes, so a bottle that lifts, tilts or shakes is seen to be held.
 *
 * Modelled here, like the rest of the lab, so there is nothing to download. A grip is a
 * set of rounded bones round the held object; one smooth skin is drawn over all of them.
 * Presentation only: it follows moves and never makes or judges one (FR-02.5).
 */
export interface Grip {
  /** wrap: the whole hand round something thick. pinch: thumb and finger. */
  pose: "wrap" | "pinch";
  /** Where, in the held object's own space, and how thick it is there (radius, metres). */
  at: THREE.Vector3; r: number;
  /** Turns the hand on the object. Unturned it comes from the right (pinch) or from the front (wrap). */
  turn?: THREE.Euler;
}

const SIDEWAYS = new THREE.Euler(0, 0.95, 0), FROM_ABOVE = new THREE.Euler(0, 0, 1.15), BY_THE_RIM = new THREE.Euler(-Math.PI / 2, 0, 0);

/** How each thing from the tray is held, in its own space; `scale` is its size on the tray. */
export function gripFor(id: string, use: Use, scale: number): Grip {
  const g = (pose: Grip["pose"], x: number, y: number, z: number, r: number, turn?: THREE.Euler): Grip => ({ pose, at: new THREE.Vector3(x, y, z), r: r * scale, turn });
  switch (id) {
    case "goggles": return g("pinch", 0.047, 0.032, 0, 0.004);
    case "coat": return g("pinch", 0.047, 0.02, 0.01, 0.015, BY_THE_RIM);
    case "gloves": return g("pinch", 0.004, 0.062, 0, 0.007, FROM_ABOVE);
    case "sandals": return g("pinch", 0.026, 0.02, 0.012, 0.003, FROM_ABOVE);
    case "snack": return g("pinch", 0.036, 0.008, 0, 0.001, BY_THE_RIM);
    case "beaker": return g("wrap", 0, 0.05, 0, 0.04);
    case "ice_cubes": return g("wrap", 0, 0.034, 0, 0.027);
    case "test_tube": return g("wrap", 0, 0.1, 0, 0.0136);
    case "conical_flask": case "flask": return g("wrap", 0, 0.098, 0, 0.0155);
    case "volumetric_flask": return g("wrap", 0, 0.115, 0, 0.0085);
    case "separating_funnel": return g("wrap", 0, 0.125, 0, 0.0125);
    case "evaporating_dish": return g("pinch", 0.045, 0.029, 0, 0.002, BY_THE_RIM);
    case "funnel": return g("pinch", 0.034, 0.091, 0, 0.001, BY_THE_RIM);
    case "filter_paper": return g("pinch", 0.029, 0.001, 0, 0, BY_THE_RIM);
    case "burette": case "graduated_pipette": case "pipette": return g("pinch", 0.03, 0.0072, 0, 0.0036, FROM_ABOVE);
    case "glass_tube": return g("pinch", 0.03, 0.011, 0, 0.006, FROM_ABOVE);
    case "gas_syringe": return g("pinch", 0.01, 0.018, 0, 0.0135, FROM_ABOVE);
    case "condenser": return g("pinch", -0.01, 0.016, 0, 0.0078, FROM_ABOVE);
    case "fractionating_column": return g("wrap", 0, 0.075, 0, 0.0075);
    case "thermometer": return g("pinch", 0.02, 0.005, 0, 0.0025, FROM_ABOVE);
    case "glass_rod": case "tweezers": case "pencil": return g("pinch", 0.028, 0.005, 0, 0.0035, FROM_ABOVE);
    case "sandpaper": return g("pinch", 0.029, 0.002, 0, 0.001, BY_THE_RIM);
    case "glowing_splint": case "burning_splint": return g("pinch", 0.05, 0.0165, 0, 0.0022);
    case "platinum_wire": return g("pinch", 0.035, 0.005, 0, 0.0028, FROM_ABOVE);
    case "cotton_plug": case "cotton_nh3": case "cotton_hcl": return g("pinch", 0, 0.015, 0, 0.0095, FROM_ABOVE);
    case "rubber_stopper": return g("pinch", 0, 0.018, 0, 0.0125, FROM_ABOVE);
  }
  if (id.includes("litmus")) return g("pinch", 0.026, 0.002, 0, 0.001, BY_THE_RIM);
  if (use === "pour") return g("wrap", 0, 0.036, 0, 0.0315);
  return use === "tip" ? g("pinch", 0.027, 0.005, 0, 0.001, BY_THE_RIM) : g("pinch", 0, 0.006, 0, 0.0052, FROM_ABOVE);
}

type P3 = [number, number, number];
/** A bone from a to b with a radius at each end, in centimetres. */
type Bone = [P3, P3, number, number];
interface Bones { fingers: Bone[][]; palm: Bone[]; wrist: P3; arm: P3 }

/** Metres for one centimetre of hand: a little under life size, so the work stays in view. */
const CM = 0.0074;

/** The held thing stands on the y axis with radius r; the palm is on its right. */
function wrap(r: number): Bones {
  const around = (deg: number, y: number, off: number): P3 => { const a = (deg * Math.PI) / 180; return [Math.cos(a) * (r + off), y, Math.sin(a) * (r + off)]; };
  const wrist: P3 = [r + 2.9, -1.5, 6.2];
  const spec = [[2.9, 1, 0.8], [1, 1.06, 0.82], [-0.9, 1, 0.79], [-2.65, 0.8, 0.68]];   // height, length, thickness: index to little
  const fingers = spec.map(([y, len, f]) => {
    const knuckle: P3 = [r + 1.55, y, -1.5 - Math.min(1, r * 0.25)];
    let deg = (Math.atan2(knuckle[2], knuckle[0]) * 180) / Math.PI, from = knuckle;
    const bones: Bone[] = [];
    [4, 2.7, 2.1].forEach((l, i) => {
      // Each bone is as long as it is; on a thin object the finger simply goes further round.
      const step = Math.min(82, (2 * Math.asin(Math.min(0.95, (l * len) / (2 * (r + f)))) * 180) / Math.PI);
      deg = Math.max(-262, deg - step);
      const to = around(deg, y - (i + 1) * 0.12, f * 0.96);
      bones.push([from, to, f * (1.1 - i * 0.09), f * (1.01 - i * 0.09)]);
      from = to;
    });
    return bones;
  });
  const t1: P3 = [r + 2.3, 0.6, 3.5], t2 = around(48, 2.3, 1.15), t3 = around(48 + Math.min(70, 190 / (r + 1)), 3.1, 0.88);
  fingers.push([[wrist, t1, 1.35, 1.25], [t1, t2, 1.2, 0.98], [t2, t3, 0.96, 0.78]]);
  const palm = spec.map(([y]): Bone => [[wrist[0], wrist[1] + y * 0.38, wrist[2]], [r + 1.6, y, -1.4 - Math.min(1, r * 0.25)], 1.35, 1.12]);
  return { fingers, palm, wrist, arm: [0.42, -0.42, 0.8] };
}

/** The held thing is at the origin, between the thumb in front and the first finger behind. */
function pinch(r: number): Bones {
  const wrist: P3 = [9.2, -1.7, 1];
  const chain = (...p: [P3, P3, P3, P3]) => (f: number): Bone[] => [[p[0], p[1], f * 1.1, f], [p[1], p[2], f, f * 0.92], [p[2], p[3], f * 0.92, f * 0.82]];
  const index = chain([5.4, 1.8, -1.7], [3.1, 3.3, -1.9 - r * 0.5], [1.2, 2, -1.5 - r], [0.1, 0.35, -0.66 - r]);
  const middle = chain([5.6, 0, -2], [3, 0.7, -2.8 - r * 0.5], [1.3, -0.4, -2.1 - r], [0.7, -1.3, -1.1 - r]);
  const ring = chain([5.7, -1.8, -1.8], [3.3, -1.5, -3], [2.5, -2.6, -1.9], [3.5, -2.9, -0.7]);
  const little = chain([5.8, -3.4, -1.2], [4, -3.5, -2.3], [3.3, -4.2, -1.3], [4.2, -4.3, -0.3]);
  const fingers = [index(0.8), middle(0.82), ring(0.79), little(0.68)];
  const t1: P3 = [5, -0.9, 2.1], t2: P3 = [2.4, 0.2, 1.75 + r * 0.6];
  fingers.push([[wrist, t1, 1.35, 1.2], [t1, t2, 1.15, 0.95], [t2, [0.15, 0.1, 0.72 + r], 0.94, 0.76]]);
  const palm = ([[5.5, 1.8, -1.6], [5.7, 0, -1.8], [5.8, -1.8, -1.6], [5.9, -3.2, -1.1]] as P3[]).map((k, i): Bone => [[wrist[0], wrist[1] + 0.9 - i * 0.6, wrist[2] - 0.5], k, 1.3, 1.08]);
  return { fingers, palm, wrist, arm: [0.8, -0.35, 0.42] };
}

// ── one skin over the bones ───────────────────────────────────────────────────

const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

/** Distance from a point to the skin; below zero inside. */
function distanceTo(b: Bones) {
  const pack = (list: Bone[]) => list.map(([p, q, r0, r1]) => {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    return [p[0], p[1], p[2], d[0], d[1], d[2], 1 / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]), r0, r1 - r0];
  });
  const fingers = b.fingers.map(pack), palm = pack(b.palm);
  const bone = (o: number[], x: number, y: number, z: number) => {
    const px = x - o[0], py = y - o[1], pz = z - o[2], h = Math.min(1, Math.max(0, (px * o[3] + py * o[4] + pz * o[5]) * o[6]));
    return Math.hypot(px - o[3] * h, py - o[4] * h, pz - o[5] * h) - o[7] - o[8] * h;
  };
  return (x: number, y: number, z: number) => {
    let hand = 1e3, all = 1e3;
    for (const o of palm) hand = smin(hand, bone(o, x, y, z), 1.3);
    for (const f of fingers) {
      let d = 1e3;
      for (const o of f) d = smin(d, bone(o, x, y, z), 0.35);
      // Fingers grow out of the palm but stay apart from each other.
      all = smin(all, smin(d, hand, 0.9), 0.1);
    }
    return all;
  };
}

const CELL = 0.3, BLOCK = 4;

/** Surface nets: one point in every small cell the skin passes through, joined up. */
function skin(b: Bones): THREE.BufferGeometry {
  const f = distanceTo(b), lo = [1e3, 1e3, 1e3], hi = [-1e3, -1e3, -1e3];
  for (const [p, q, r0, r1] of [...b.palm, ...b.fingers.flat()]) for (let a = 0; a < 3; a++) {
    lo[a] = Math.min(lo[a], p[a] - r0 - 0.7, q[a] - r1 - 0.7); hi[a] = Math.max(hi[a], p[a] + r0 + 0.7, q[a] + r1 + 0.7);
  }
  const n = [0, 1, 2].map(a => Math.ceil((hi[a] - lo[a]) / CELL / BLOCK) * BLOCK + 1), [nx, ny, nz] = n;
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k), field = new Float32Array(nx * ny * nz).fill(9);
  // Whole blocks far from the skin are skipped, which is most of them.
  const far = CELL * BLOCK * 0.87 + 0.35;
  for (let k = 0; k < nz; k += BLOCK) for (let j = 0; j < ny; j += BLOCK) for (let i = 0; i < nx; i += BLOCK) {
    const c = f(lo[0] + (i + BLOCK / 2) * CELL, lo[1] + (j + BLOCK / 2) * CELL, lo[2] + (k + BLOCK / 2) * CELL), skip = Math.abs(c) > far;
    for (let z = k; z < Math.min(nz, k + BLOCK); z++) for (let y = j; y < Math.min(ny, j + BLOCK); y++) for (let x = i; x < Math.min(nx, i + BLOCK); x++)
      field[at(x, y, z)] = skip ? c : f(lo[0] + x * CELL, lo[1] + y * CELL, lo[2] + z * CELL);
  }
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], id = new Int32Array(field.length).fill(-1);
  const N = new THREE.Vector3(), e = 0.05;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0, cx = 0, cy = 0, cz = 0, cuts = 0;
    const v = (a: number) => field[at(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))];
    for (let a = 0; a < 8; a++) if (v(a) < 0) inside++;
    if (!inside || inside === 8) continue;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      if (a & bit) continue;
      const p = v(a), q = v(a | bit);
      if (p < 0 === q < 0) continue;
      const s = p / (p - q);
      cx += (a & 1) + (bit === 1 ? s : 0); cy += ((a >> 1) & 1) + (bit === 2 ? s : 0); cz += (a >> 2) + (bit === 4 ? s : 0); cuts++;
    }
    const x = lo[0] + (i + cx / cuts) * CELL, y = lo[1] + (j + cy / cuts) * CELL, z = lo[2] + (k + cz / cuts) * CELL;
    id[at(i, j, k)] = pos.length / 3;
    pos.push(x * CM, y * CM, z * CM);
    N.set(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
    nor.push(N.x, N.y, N.z);
  }
  const S = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = at(i, j, k), inside = field[o] < 0;
    for (let a = 0; a < 3; a++) {
      if (inside === field[o + S[a]] < 0) continue;
      const u = S[(a + 1) % 3], w = S[(a + 2) % 3], q = [id[o], id[o - u], id[o - u - w], id[o - w]];
      if (q.some(x => x < 0)) continue;
      if (inside) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

interface Shape { skin: THREE.BufferGeometry; wrist: THREE.Vector3; arm: THREE.Quaternion }
/** A few grips serve every object: the thickness is rounded, and each is made once. */
const made = new Map<string, Shape>();
const keyOf = (g: Grip) => {
  const cm = g.r / CM;
  return `${g.pose} ${g.pose === "wrap" ? Math.min(6, Math.max(1.3, Math.round(cm * 2) / 2)) : Math.min(2, Math.round(cm * 2) / 2)}`;
};
export function shapeOf(g: Grip): Shape {
  const key = keyOf(g);
  let s = made.get(key);
  if (!s) {
    const r = Number(key.split(" ")[1]), b = g.pose === "wrap" ? wrap(r) : pinch(r);
    s = { skin: skin(b), wrist: new THREE.Vector3(...b.wrist).multiplyScalar(CM), arm: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...b.arm).normalize()) };
    made.set(key, s);
  }
  return s;
}

/** The rolled cuff of the glove and the end of a lab coat sleeve, along +y from the wrist. */
function sleeve(glove: THREE.Material): THREE.Group {
  const lathe = (pts: number[][], m: THREE.Material) => mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x * CM, y * CM)), 36), m);
  const g = new THREE.Group();
  g.add(lathe([[1.7, -0.6], [2.05, 0.6], [2.2, 1.8], [2.45, 3], [2.62, 3.15], [2.6, 3.4], [2.35, 3.45]], glove));
  g.add(lathe([[1.42, -0.9], [1.5, 0], [1.62, 1.6], [1.8, 3.4]], glove));
  g.add(lathe([[2.2, 2.6], [2.75, 2.75], [2.95, 3], [3.05, 4.6], [3.15, 6.2], [2.9, 6.6], [0, 6.75]], plain(0xf4f7f9, 0.9)));
  return g;
}

const ease = (k: number) => k * k * (3 - 2 * k);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), T = new THREE.Vector3(), S = new THREE.Vector3(), AWAY = new THREE.Vector3(0.05, 0.012, 0.045);

export class LabHand {
  readonly root = new THREE.Group();
  private glove = new THREE.MeshPhysicalMaterial({ color: 0x2b7fd4, roughness: 0.46, clearcoat: 0.25, clearcoatRoughness: 0.5, transparent: true });
  private skin = new THREE.Mesh(new THREE.BufferGeometry(), this.glove);
  private arm = sleeve(this.glove);
  private cuff = this.arm.children[0];
  private cloth: THREE.Material[] = [];
  private held: { node: THREE.Object3D; grip: Grip } | null = null;
  private at = new THREE.Vector3();
  private facing = new THREE.Quaternion();
  private k = 0;
  /** Seconds until it lets go by itself; for taps on a button, which have no end of their own. */
  private left = Infinity;

  /** `side` -1 makes a left hand. `space` is the bench the hand belongs to. */
  constructor(private space: THREE.Object3D, private side: 1 | -1 = 1) {
    this.skin.castShadow = this.skin.receiveShadow = true;
    this.root.add(this.skin, this.arm);
    this.root.visible = false;
    this.root.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !this.cloth.includes(m)) { m.transparent = true; this.cloth.push(m); } });
  }
  /** Reaching in or drawing back. */
  get moving() { return this.held ? this.k < 1 : this.k > 0; }
  /** The gloves go on in the first step; until then the hand is bare. */
  set gloved(on: boolean) { this.glove.color.set(on ? 0x2b7fd4 : 0xdca67c); this.glove.roughness = on ? 0.46 : 0.62; this.glove.clearcoat = on ? 0.25 : 0; this.cuff.visible = on; }
  holds(node: THREE.Object3D) { return this.held?.node === node; }
  /** Has it, or is just drawing back with it. */
  carries(node: THREE.Object3D) { return this.last === node && this.root.visible; }
  /** How far the hand is from the place it reaches for. */
  readonly offset = new THREE.Vector3();
  private last: THREE.Object3D | null = null;

  /** Takes hold; `seconds` lets go again after that long. */
  grab(node: THREE.Object3D, grip: Grip, seconds = Infinity) {
    this.left = seconds;
    if (this.held?.node === node) return;
    // Straight from one thing to another: come in afresh, not in a jump.
    if (this.held || this.k > 0) this.k = Math.min(this.k, 0.35);
    this.held = { node, grip }; this.last = node;
    const s = shapeOf(grip);
    this.skin.geometry = s.skin;
    this.arm.position.copy(s.wrist); this.arm.quaternion.copy(s.arm);
  }
  release(node?: THREE.Object3D) { if (!node || this.held?.node === node) this.held = null; }
  hide() { this.held = null; this.k = 0; this.root.visible = false; }

  tick(dt: number) {
    if (this.held && (this.left -= dt) <= 0) this.held = null;
    this.k = Math.min(1, Math.max(0, this.k + (this.held ? dt / 0.24 : -dt / 0.3)));
    if (this.held) {
      const { node, grip } = this.held;
      node.updateWorldMatrix(true, false); this.space.updateWorldMatrix(true, false);
      M.copy(this.space.matrixWorld).invert().multiply(node.matrixWorld);
      this.at.copy(grip.at).applyMatrix4(M);
      M.decompose(T, this.facing, S);
      // The arm comes in from the side, so that the sleeve does not cover the glass.
      const turn = grip.turn ?? (grip.pose === "wrap" ? SIDEWAYS : null);
      if (turn) this.facing.multiply(Q.setFromEuler(turn));
    }
    this.root.visible = this.k > 0.01;
    if (!this.root.visible) return;
    const away = 1 - ease(this.k);
    this.offset.copy(AWAY).multiplyScalar(away); this.offset.x *= this.side;
    this.root.position.copy(this.at).add(this.offset);
    this.root.quaternion.copy(this.facing);
    this.root.scale.set(this.side, 1, 1);
    for (const m of this.cloth) { m.opacity = Math.min(1, this.k * 1.6); m.depthWrite = true; }
  }
  dispose() { made.forEach(s => s.skin.dispose()); this.skin.geometry = new THREE.BufferGeometry(); disposeTree(this.root); }
}
