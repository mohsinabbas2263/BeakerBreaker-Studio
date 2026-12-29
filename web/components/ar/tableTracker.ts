/**
 * Holds the bench still on the table on phones that have no WebXR (FR-05.4), iPhones above all.
 *
 * The motion sensor says how the phone turned but not how it moved, so a bench held by the
 * sensor alone slides about whenever the hand moves. This follows small marks on the table
 * (wood grain, a book, a pencil) from one camera frame to the next and works out where the
 * phone must be for all of them to have stayed where they were.
 *
 * World: metres, y up, the table is y = 0. Camera: looks along -z, as in three.js.
 * Matrices are 3x3, row by row, and turn camera directions into world directions.
 * Everything runs on the device; no picture is kept or sent.
 */
export type Mat3 = number[];
export type Vec3 = [number, number, number];
export interface Grey { w: number; h: number; d: Float32Array }
export interface Pose { R: Mat3; C: Vec3 }

interface Keyframe extends Pose { pyr: Grey[] }
interface Mark { x: number; z: number; key: Keyframe; u: number; v: number; good: number; bad: number }
interface Match { m: Mark; u: number; v: number; w: number }

const LEVELS = 4, HALF = 5, SIDE = HALF * 2 + 1, CELL = 22;
const MAX_MARKS = 150, PER_FRAME = 64, WANTED = 42, ENOUGH = 8, MAX_KEYS = 10;
/** The weakest mark worth following, and how many frames a new one is watched before it counts. */
const FAINTEST = 1.2, TRIAL = 5;

export const mul = (a: Mat3, b: Mat3): Mat3 => {
  const o = new Array<number>(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6];
  return o;
};
export const flip = (a: Mat3): Mat3 => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
export const fromQuat = (x: number, y: number, z: number, w: number): Mat3 => [
  1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
  2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
  2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
const turnBy = (x: number, y: number, z: number): Mat3 => {
  const a = Math.hypot(x, y, z), s = a < 1e-9 ? 0.5 : Math.sin(a / 2) / a;
  return fromQuat(x * s, y * s, z * s, Math.cos(a / 2));
};
/** The turn a small rotation matrix stands for. */
const turnOf = (m: Mat3): Vec3 => {
  const c = Math.min(1, Math.max(-1, (m[0] + m[4] + m[8] - 1) / 2)), a = Math.acos(c), k = a < 1e-5 ? 0.5 : a / (2 * Math.sin(a));
  return [(m[7] - m[5]) * k, (m[2] - m[6]) * k, (m[3] - m[1]) * k];
};
/** Rounding errors must not bend the picture after an hour of frames. */
const square = (m: Mat3): Mat3 => {
  let [a, b, c, d, e, f] = m;
  let n = Math.hypot(a, b, c); a /= n; b /= n; c /= n;
  const k = a * d + b * e + c * f; d -= k * a; e -= k * b; f -= k * c;
  n = Math.hypot(d, e, f); d /= n; e /= n; f /= n;
  return [a, b, c, d, e, f, b * f - c * e, c * d - a * f, a * e - b * d];
};

export function toGrey(rgba: Uint8ClampedArray, w: number, h: number): Grey {
  const d = new Float32Array(w * h);
  for (let i = 0, j = 0; i < d.length; i++, j += 4) d[i] = rgba[j] * 0.299 + rgba[j + 1] * 0.587 + rgba[j + 2] * 0.114;
  return { w, h, d };
}
function pyramid(g: Grey): Grey[] {
  const out = [g];
  while (out.length < LEVELS) {
    const p = out[out.length - 1], w = p.w >> 1, h = p.h >> 1, d = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * 2 * p.w + x * 2; d[y * w + x] = (p.d[i] + p.d[i + 1] + p.d[i + p.w] + p.d[i + p.w + 1]) / 4; }
    out.push({ w, h, d });
  }
  return out;
}
/** Brightness between pixels; NaN outside the picture. */
const at = (g: Grey, x: number, y: number) => {
  if (!(x >= 0 && y >= 0 && x < g.w - 1 && y < g.h - 1)) return NaN;
  const X = x | 0, Y = y | 0, a = x - X, b = y - Y, i = Y * g.w + X, d = g.d;
  return (d[i] * (1 - a) + d[i + 1] * a) * (1 - b) + (d[i + g.w] * (1 - a) + d[i + g.w + 1] * a) * b;
};

/** Takes the camera's grain out, so that marks are found on the table and not in the noise. */
function soften(g: Grey): Grey {
  const { w, h, d } = g, t = new Float32Array(d.length), o = new Float32Array(d.length);
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) t[i] = (d[x ? i - 1 : i] + 2 * d[i] + d[x < w - 1 ? i + 1 : i]) / 4;
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) o[i] = (t[y ? i - w : i] + 2 * t[i] + t[y < h - 1 ? i + w : i]) / 4;
  return { w, h, d: o };
}

export class TableTracker {
  R: Mat3; C: Vec3;
  /** Marks that agreed on the last frame. */
  held = 0;
  tracking = false;
  private keys: Keyframe[] = [];
  private marks: Mark[] = [];
  private sensor: Mat3 | null = null;
  private pace: Vec3 = [0, 0, 0];
  private lost = 0;
  private since = 0;
  private rnd = 1;
  private cx: number;
  private cy: number;

  /** @param f focal length in pixels of the small grey picture; w, h its size. */
  constructor(private f: number, private w: number, private h: number, start: Pose) { this.cx = (w - 1) / 2; this.cy = (h - 1) / 2; this.R = start.R; this.C = start.C; }

  /** The phone was turned on its side, or a smaller picture is wanted: same place, new marks. */
  lens(f: number, w: number, h: number) {
    this.f = f; this.w = w; this.h = h; this.cx = (w - 1) / 2; this.cy = (h - 1) / 2;
    this.keys = []; this.marks = []; this.tracking = false;
  }

  private random() { this.rnd = (this.rnd * 48271) % 2147483647; return this.rnd / 2147483647; }

  private project(p: Pose, x: number, z: number): [number, number] | null {
    const X = x - p.C[0], Y = -p.C[1], Z = z - p.C[2], R = p.R;
    const d = -(R[2] * X + R[5] * Y + R[8] * Z);
    if (d < 0.02) return null;
    return [this.cx + this.f * (R[0] * X + R[3] * Y + R[6] * Z) / d, this.cy - this.f * (R[1] * X + R[4] * Y + R[7] * Z) / d];
  }
  /** Where the line of sight through a pixel meets the table. */
  private onTable(p: Pose, u: number, v: number): [number, number] | null {
    const a = (u - this.cx) / this.f, b = (this.cy - v) / this.f, R = p.R;
    const y = R[3] * a + R[4] * b - R[5];
    if (y > -0.04) return null;
    const k = -p.C[1] / y;
    return [p.C[0] + k * (R[0] * a + R[1] * b - R[2]), p.C[2] + k * (R[6] * a + R[7] * b - R[8])];
  }

  /** One camera frame, with the sensor's reading for the moment it was taken. */
  update(grey: Grey, sensor: Mat3) {
    const pyr = pyramid(soften(grey));
    const guess: Pose = {
      R: this.sensor ? square(mul(this.R, mul(flip(this.sensor), sensor))) : this.R,
      C: this.tracking ? [this.C[0] + this.pace[0] * 0.8, this.C[1] + this.pace[1] * 0.8, this.C[2] + this.pace[2] * 0.8] : this.C,
    };
    this.sensor = sensor;
    this.since++;
    const seen = this.find(pyr, guess);
    const now = seen.length >= ENOUGH ? this.solve(seen, guess) : null;
    if (now) {
      this.pace = this.tracking ? [now.C[0] - this.C[0], now.C[1] - this.C[1], now.C[2] - this.C[2]] : [0, 0, 0];
      this.R = now.R; this.C = now.C;
      this.tracking = true; this.lost = 0;
      if (this.held < WANTED && this.since > 6) this.learn(pyr);
    } else {
      // Nothing to hold on to: the sensor keeps the direction and the place stays as it was.
      this.R = guess.R; this.pace = [0, 0, 0]; this.held = 0; this.tracking = false;
      if (++this.lost > 30 || !this.keys.length) { this.keys = []; this.marks = []; this.lost = 0; this.learn(pyr); }
    }
  }

  // ── Finding the known marks in the new frame ─────────────────────────────────
  private find(pyr: Grey[], guess: Pose): Match[] {
    const near: { m: Mark; u: number; v: number; rank: number }[] = [];
    for (const m of this.marks) {
      const p = this.project(guess, m.x, m.z);
      if (p && p[0] > 6 && p[1] > 6 && p[0] < this.w - 7 && p[1] < this.h - 7) near.push({ m, u: p[0], v: p[1], rank: Math.min(m.good, 30) - m.bad * 6 + this.random() * 12 });
    }
    near.sort((a, b) => b.rank - a.rank);
    const out: Match[] = [];
    for (const n of near.slice(0, PER_FRAME)) {
      const q = this.align(pyr, guess, n.m, n.u, n.v);
      if (q) out.push({ m: n.m, u: q[0], v: q[1], w: 1 }); else n.m.bad++;
    }
    return out;
  }

  private tpl = new Float32Array((SIDE + 2) * (SIDE + 2));
  /** Slides the mark's own picture, seen from the new angle, until it fits (Lucas and Kanade). */
  private align(pyr: Grey[], guess: Pose, m: Mark, u0: number, v0: number): [number, number] | null {
    // How the table's surface is stretched between the two views, around this mark.
    const corner = (du: number, dv: number) => { const t = this.onTable(guess, u0 + du, v0 + dv); return t && this.project(m.key, t[0], t[1]); };
    const ax = corner(4, 0), bx = corner(-4, 0), ay = corner(0, 4), by = corner(0, -4);
    if (!ax || !bx || !ay || !by) return null;
    const a = (ax[0] - bx[0]) / 8, c = (ax[1] - bx[1]) / 8, b = (ay[0] - by[0]) / 8, d = (ay[1] - by[1]) / 8;
    const zoom = Math.sqrt(Math.abs(a * d - b * c));
    if (!(zoom > 0.3 && zoom < 3.5)) return null;
    const T = this.tpl, S = SIDE + 2;
    let u = u0, v = v0, fit = 0;
    for (let L = LEVELS - 1; L >= 0; L--) {
      const s = 1 << L, KL = Math.min(LEVELS - 1, Math.max(0, L + Math.round(Math.log2(zoom)))), key = m.key.pyr[KL], ks = 1 << KL, img = pyr[L];
      let mean = 0, ok = true;
      for (let j = 0; j < S && ok; j++) for (let i = 0; i < S; i++) {
        const x = (i - HALF - 1) * s, y = (j - HALF - 1) * s;
        const g = at(key, (m.u + a * x + b * y + 0.5) / ks - 0.5, (m.v + c * x + d * y + 0.5) / ks - 0.5);
        if (g !== g) { ok = false; break; }
        T[j * S + i] = g;
      }
      if (!ok) { if (L === 0) return null; continue; }
      let hxx = 0, hxy = 0, hyy = 0, tt = 0;
      for (let j = 1; j <= SIDE; j++) for (let i = 1; i <= SIDE; i++) mean += T[j * S + i];
      mean /= SIDE * SIDE;
      for (let j = 1; j <= SIDE; j++) for (let i = 1; i <= SIDE; i++) {
        const k = j * S + i, gx = (T[k + 1] - T[k - 1]) / 2, gy = (T[k + S] - T[k - S]) / 2, t = T[k] - mean;
        hxx += gx * gx; hxy += gx * gy; hyy += gy * gy; tt += t * t;
      }
      const det = hxx * hyy - hxy * hxy;
      if (det < 1 || Math.min(hxx, hyy) < 20) { if (L === 0) return null; continue; }
      let x = (u + 0.5) / s - 0.5, y = (v + 0.5) / s - 0.5;
      const x0 = x, y0 = y;
      for (let n = 0; n < 9; n++) {
        let mi = 0, ii = 0, it = 0, ex = 0, ey = 0, sx = 0, sy = 0;
        for (let j = 1; j <= SIDE; j++) for (let i = 1; i <= SIDE; i++) {
          const g = at(img, x + i - HALF - 1, y + j - HALF - 1);
          if (g !== g) return null;
          const k = j * S + i, gx = (T[k + 1] - T[k - 1]) / 2, gy = (T[k + S] - T[k - S]) / 2, t = T[k] - mean;
          mi += g; ii += g * g; it += g * t; ex += gx * g; ey += gy * g; sx += gx; sy += gy;
          // The template's own share, so one pass over the pixels is enough.
          ex -= gx * t; ey -= gy * t;
        }
        mi /= SIDE * SIDE;
        ex -= sx * mi; ey -= sy * mi;
        const vi = ii - SIDE * SIDE * mi * mi;
        fit = it / Math.sqrt(Math.max(1e-6, vi * tt));
        const dx = (hyy * ex - hxy * ey) / det, dy = (hxx * ey - hxy * ex) / det;
        x -= dx; y -= dy;
        if (Math.abs(x - x0) > 5 || Math.abs(y - y0) > 5) { if (L === 0) return null; x = x0; y = y0; break; }
        if (dx * dx + dy * dy < 0.0004) break;
      }
      u = (x + 0.5) * s - 0.5; v = (y + 0.5) * s - 0.5;
    }
    return fit > 0.78 ? [u, v] : null;
  }

  // ── Where the phone is ───────────────────────────────────────────────────────
  private miss(p: Pose, q: Match) { const s = this.project(p, q.m.x, q.m.z); return s ? Math.hypot(s[0] - q.u, s[1] - q.v) : 1e3; }

  private solve(all: Match[], guess: Pose): Pose | null {
    // A new mark may sit on a hand or on top of a book. It only watches until it has agreed
    // with the known ones for a few frames.
    const known = all.filter(q => q.m.good >= TRIAL), seen = known.length >= ENOUGH + 2 ? known : all;
    // A place that two marks agree on, tried with many pairs: hands, shadows and things
    // that stand above the table are outvoted.
    let best: Pose = guess, votes = -1;
    const count = (p: Pose) => { let n = 0; for (const q of seen) { const e = this.miss(p, q); if (e < 3.5) n += 1 - (e / 3.5) ** 2 * 0.5; } return n; };
    votes = count(guess);
    for (let i = 0; i < 50; i++) {
      const a = seen[(this.random() * seen.length) | 0], b = seen[(this.random() * seen.length) | 0];
      if (Math.hypot(a.u - b.u, a.v - b.v) < 25) continue;
      const C = this.place(guess.R, [a, b]);
      if (!C) continue;
      const n = count({ R: guess.R, C });
      if (n > votes) { votes = n; best = { R: guess.R, C }; }
    }
    let p: Pose = { R: best.R, C: [...best.C] as Vec3 };
    const reach = Math.max(0.05, Math.abs(guess.C[1]));
    for (let n = 0; n < 10; n++) {
      const cut = n < 3 ? 6 : n < 5 ? 3 : 1.6;
      const H = new Float64Array(36), g = new Float64Array(6), R = p.R;
      for (const q of seen) {
        const X = q.m.x - p.C[0], Y = -p.C[1], Z = q.m.z - p.C[2];
        const x = R[0] * X + R[3] * Y + R[6] * Z, y = R[1] * X + R[4] * Y + R[7] * Z, z = R[2] * X + R[5] * Y + R[8] * Z;
        if (z > -0.02) continue;
        const iz = -1 / z, eu = this.cx + this.f * x * iz - q.u, ev = this.cy - this.f * y * iz - q.v, e2 = (eu * eu + ev * ev) / (cut * cut);
        if (e2 >= 1) { q.w = 0; continue; }
        const w = (q.w = (1 - e2) ** 2), F = this.f * iz;
        // d(pixel)/d(point in the camera), then d(point)/d(turn, move).
        const du = [F, 0, F * x * iz], dv = [0, -F, -F * y * iz];
        for (const [d, e] of [[du, eu], [dv, ev]] as [number[], number][]) {
          const J = [d[1] * z - d[2] * y, d[2] * x - d[0] * z, d[0] * y - d[1] * x,
            -(R[0] * d[0] + R[1] * d[1] + R[2] * d[2]), -(R[3] * d[0] + R[4] * d[1] + R[5] * d[2]), -(R[6] * d[0] + R[7] * d[1] + R[8] * d[2])];
          for (let i = 0; i < 6; i++) { g[i] += w * J[i] * e; for (let j = i; j < 6; j++) H[i * 6 + j] += w * J[i] * J[j]; }
        }
      }
      // The sensor is trusted for direction, but not to the last tenth of a degree.
      const off = turnOf(mul(flip(guess.R), p.R)), kr = 1 / 0.006 ** 2 * 0.09, kt = 0.09 / (0.12 * reach) ** 2;
      for (let i = 0; i < 3; i++) { H[i * 7] += kr; g[i] += kr * off[i]; H[(i + 3) * 7] += kt; g[i + 3] += kt * (p.C[i] - guess.C[i]); }
      const s = solve6(H, g);
      if (!s) return null;
      p = { R: square(mul(p.R, turnBy(-s[0], -s[1], -s[2]))), C: [p.C[0] - s[3], p.C[1] - s[4], p.C[2] - s[5]] };
    }
    let held = 0;
    for (const q of seen) if (this.miss(p, q) < 1.6) held++;
    if (held < ENOUGH || held < seen.length * 0.35 || p.C[1] < 0.03 || Math.hypot(p.C[0] - guess.C[0], p.C[1] - guess.C[1], p.C[2] - guess.C[2]) > reach * 0.7) return null;
    // Only when the place is certain may a mark be blamed for not fitting it.
    for (const q of all) { const e = this.miss(p, q); if (e < 1.6) { q.m.good++; q.m.bad = Math.max(0, q.m.bad - 1); } else if (e > 2.5) q.m.bad += q.m.good < TRIAL ? 4 : 2; }
    this.marks = this.marks.filter(m => m.bad < 8);
    this.held = held;
    return p;
  }

  /** The place from which these marks appear where they do, if the direction is right. */
  private place(R: Mat3, two: Match[]): Vec3 | null {
    let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, x = 0, y = 0, z = 0;
    for (const q of two) {
      const i = (q.u - this.cx) / this.f, j = (this.cy - q.v) / this.f, n = Math.hypot(i, j, 1);
      const r = [(R[0] * i + R[1] * j - R[2]) / n, (R[3] * i + R[4] * j - R[5]) / n, (R[6] * i + R[7] * j - R[8]) / n];
      const m00 = 1 - r[0] * r[0], m01 = -r[0] * r[1], m02 = -r[0] * r[2], m11 = 1 - r[1] * r[1], m12 = -r[1] * r[2], m22 = 1 - r[2] * r[2];
      a += m00; b += m01; c += m02; d += m11; e += m12; f += m22;
      x += m00 * q.m.x + m02 * q.m.z; y += m01 * q.m.x + m12 * q.m.z; z += m02 * q.m.x + m22 * q.m.z;
    }
    const A = d * f - e * e, B = c * e - b * f, D = b * e - c * d, det = a * A + b * B + c * D;
    if (Math.abs(det) < 1e-7) return null;
    return [(A * x + B * y + D * z) / det, (B * x + (a * f - c * c) * y + (b * c - a * e) * z) / det, (D * x + (b * c - a * e) * y + (a * d - b * b) * z) / det];
  }

  // ── Learning new marks ───────────────────────────────────────────────────────
  private learn(pyr: Grey[]) {
    this.since = 0;
    const g = pyr[0], { w, h, d } = g, key: Keyframe = { pyr, R: this.R, C: this.C }, cols = Math.floor((w - 16) / CELL), rows = Math.floor((h - 16) / CELL);
    const taken = new Uint8Array(cols * rows);
    for (const m of this.marks) { const p = m.bad < 3 && this.project(key, m.x, m.z); if (p) { const i = Math.floor((p[0] - 8) / CELL), j = Math.floor((p[1] - 8) / CELL); if (i >= 0 && j >= 0 && i < cols && j < rows) taken[j * cols + i] = 1; } }
    const found: { u: number; v: number; s: number; x: number; z: number }[] = [], reach = this.C[1] * 4;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      if (taken[j * cols + i]) continue;
      let bu = 0, bv = 0, bs = FAINTEST;
      for (let v = 8 + j * CELL; v < 8 + (j + 1) * CELL; v += 2) for (let u = 8 + i * CELL; u < 8 + (i + 1) * CELL; u += 2) {
        let xx = 0, xy = 0, yy = 0;
        for (let y = v - 3; y <= v + 3; y += 2) for (let x = u - 3; x <= u + 3; x += 2) { const k = y * w + x, gx = (d[k + 1] - d[k - 1]) / 2, gy = (d[k + w] - d[k - w]) / 2; xx += gx * gx; xy += gx * gy; yy += gy * gy; }
        const s = (xx + yy) / 2 - Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy);
        if (s / 16 > bs) { bs = s / 16; bu = u; bv = v; }
      }
      if (!bu) continue;
      const t = this.onTable(key, bu, bv);
      if (t && Math.hypot(t[0] - this.C[0], t[1] - this.C[2]) < reach) found.push({ u: bu, v: bv, s: bs, x: t[0], z: t[1] });
    }
    if (!found.length) return;
    found.sort((a, b) => b.s - a.s);
    const room = MAX_MARKS - this.marks.length;
    if (room < 20) { this.marks.sort((a, b) => b.good - b.bad * 5 - a.good + a.bad * 5); this.marks.length = MAX_MARKS - 40; }
    for (const q of found.slice(0, MAX_MARKS - this.marks.length)) this.marks.push({ x: q.x, z: q.z, key, u: q.u, v: q.v, good: 0, bad: 0 });
    this.keys.push(key);
    // The first picture is kept longest: marks from it cannot have drifted.
    if (this.keys.length > MAX_KEYS) { const old = this.keys.splice(1, 1)[0]; this.marks = this.marks.filter(m => m.key !== old); }
  }
}

function solve6(H: Float64Array, g: Float64Array): number[] | null {
  const L = new Float64Array(36), x = new Array<number>(6);
  for (let i = 0; i < 6; i++) for (let j = 0; j <= i; j++) {
    let s = H[j * 6 + i];
    for (let k = 0; k < j; k++) s -= L[i * 6 + k] * L[j * 6 + k];
    if (i === j) { if (s <= 0) return null; L[i * 7] = Math.sqrt(s); } else L[i * 6 + j] = s / L[j * 7];
  }
  for (let i = 0; i < 6; i++) { let s = g[i]; for (let k = 0; k < i; k++) s -= L[i * 6 + k] * x[k]; x[i] = s / L[i * 7]; }
  for (let i = 5; i >= 0; i--) { let s = x[i]; for (let k = i + 1; k < 6; k++) s -= L[k * 6 + i] * x[k]; x[i] = s / L[i * 7]; }
  return x;
}
