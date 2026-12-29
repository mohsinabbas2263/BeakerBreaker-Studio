import * as THREE from "three";

/**
 * The glassware workshop. Everything is modelled in metres at true lab scale, so the
 * same objects stand on the virtual bench and on a real desk in AR (FR-05.1).
 * Nothing is downloaded: shapes, labels and light are all made here, which keeps the
 * lab working on a slow school connection.
 */

export const GLASS_ORDER = 20;
const LIQUID_ORDER = 10;

// ── light ─────────────────────────────────────────────────────────────────────

/** A photo studio in a box: soft boxes and a window strip, baked to an environment map. */
export function studioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x5b7482);
  const panel = (w: number, h: number, x: number, y: number, z: number, c: number, power: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(power), side: THREE.DoubleSide }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  panel(5, 2.2, 0, 5, 1, 0xffffff, 9);
  panel(1.1, 4.5, -4.5, 1.6, 1.4, 0xdcecff, 11);
  panel(0.7, 4, 4.6, 1.6, 0.4, 0xffe9cf, 8);
  panel(3.4, 0.5, 0.5, 1.8, -5, 0x9fd4ff, 5);
  panel(2, 1, 1.5, 1.2, 5, 0xffffff, 1.6);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(8, 24), new THREE.MeshBasicMaterial({ color: 0x8ba3af }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.5;
  room.add(floor);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(room, 0.02).texture;
  pmrem.dispose();
  disposeTree(room);
  return tex;
}

// ── materials ─────────────────────────────────────────────────────────────────

/** Glass that is nearly invisible face on and bright at its edges, as real glass is. */
export function glassMaterial(tint = 0xe9f6f8, strength = 1): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color: tint, roughness: 0.03, metalness: 0, transparent: true, opacity: 1,
    envMapIntensity: 1.25, specularIntensity: 1, ior: 1.5, side: THREE.DoubleSide, depthWrite: false,
  });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace(
      "#include <opaque_fragment>",
      `float ndv = abs(dot(normalize(vViewPosition), normal));
       float rim = pow(1.0 - ndv, 2.6);
       float flatness = abs(dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)));
       float shine = (1.0 - 0.92 * smoothstep(0.75, 0.98, flatness)) * clamp(max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)) - 0.62, 0.0, 1.0);
       diffuseColor.a = clamp((0.05 + rim * 0.62 + shine * 0.8) * ${strength.toFixed(2)}, 0.0, 0.95);
       // Against a bright room the edge of glass reads as a cool dark line, not a white one.
       outgoingLight = mix(outgoingLight, vec3(0.16, 0.33, 0.43), clamp(rim * 0.72, 0.0, 0.62));
       #include <opaque_fragment>`,
    );
  };
  m.customProgramCacheKey = () => `glass${strength}`;
  return m;
}

export const steel = () => new THREE.MeshStandardMaterial({ color: 0xd5dbe0, metalness: 0.85, roughness: 0.28 });
export const darkSteel = () => new THREE.MeshStandardMaterial({ color: 0x7b8890, metalness: 0.7, roughness: 0.42 });
export const castIron = () => new THREE.MeshStandardMaterial({ color: 0x3f4b54, metalness: 0.35, roughness: 0.6 });
export const rubber = (c = 0x1e2225) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
export const porcelain = () => new THREE.MeshPhysicalMaterial({ color: 0xf4f1ea, roughness: 0.22, clearcoat: 0.7, clearcoatRoughness: 0.12, side: THREE.DoubleSide });
export const plain = (c: THREE.ColorRepresentation, roughness = 0.7, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color: c, roughness, metalness });

export function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true): THREE.Mesh {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = shadow;
  o.receiveShadow = shadow;
  return o;
}
export const cyl = (r1: number, r2: number, h: number, seg = 32, open = false) => new THREE.CylinderGeometry(r1, r2, h, seg, 1, open);

export function rodBetween(a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material): THREE.Mesh {
  const o = mesh(cyl(r, r, a.distanceTo(b), 14), m);
  o.position.copy(a).lerp(b, 0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return o;
}

// ── canvas textures ───────────────────────────────────────────────────────────

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  draw(el.getContext("2d")!);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Printed graduations wrapped round a cylinder. `front` is the share of the turn they cover. */
export function graduations(o: {
  radius: number; y0: number; y1: number; min: number; max: number; major: number; minor: number; unit?: string;
  color?: string; topDown?: boolean; segment?: number;
}): THREE.Mesh {
  const H = 1024, W = 256, color = o.color ?? "#23465a";
  const tex = canvasTexture(W, H, c => {
    c.clearRect(0, 0, W, H);
    c.strokeStyle = c.fillStyle = color;
    c.textBaseline = "middle";
    const n = Math.round((o.max - o.min) / o.minor);
    for (let i = 0; i <= n; i++) {
      const v = o.min + i * o.minor;
      const f = i / n;
      const y = 14 + (o.topDown ? f : 1 - f) * (H - 28);
      const isMajor = Math.abs(v / o.major - Math.round(v / o.major)) < 1e-6;
      // Dark print with a pale halo stays readable over any liquid, and over a camera picture.
      for (const [ink, wider] of [["rgba(255,255,255,.75)", 5], [color, 0]] as const) {
        c.strokeStyle = c.fillStyle = ink;
        c.lineWidth = (isMajor ? 5 : 3) + wider;
        c.beginPath();
        c.moveTo(30, y);
        c.lineTo(isMajor ? 120 : 82, y);
        c.stroke();
        if (!isMajor) continue;
        c.font = "700 40px system-ui, sans-serif";
        if (wider) { c.lineWidth = 9; c.lineJoin = "round"; c.strokeText(String(+v.toFixed(2)), 134, y); }
        else c.fillText(String(+v.toFixed(2)), 134, y);
      }
    }
  });
  const seg = o.segment ?? 1.7;
  const g = new THREE.CylinderGeometry(o.radius, o.radius, o.y1 - o.y0, 24, 1, true, -seg / 2, seg);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.85 }));
  m.position.y = (o.y0 + o.y1) / 2;
  m.renderOrder = GLASS_ORDER + 2;
  return m;
}

// ── vessels ───────────────────────────────────────────────────────────────────

type P = [number, number];

/** Rounds a hand-written outline so no glass has a polygon edge. */
function smooth(points: P[], n = 48): THREE.Vector2[] {
  const curve = new THREE.CatmullRomCurve3(points.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, "catmullrom", 0.12);
  return curve.getPoints(n).map(p => new THREE.Vector2(Math.max(0, p.x), p.y));
}

export interface Shape { inner: THREE.Vector2[]; wall: number; lip: number; height: number; fillTop: number }

const shape = (pts: P[], wall: number, lip: number, fillTop: number, straight = false): Shape => {
  const inner = straight ? pts.map(([r, y]) => new THREE.Vector2(r, y)) : smooth(pts);
  return { inner, wall, lip, height: pts[pts.length - 1][1], fillTop };
};

export const SHAPES = {
  tube: () => {
    const r = 0.0125, pts: P[] = [];
    for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI / 2; pts.push([Math.sin(a) * r, r - Math.cos(a) * r]); }
    pts.push([r, 0.08], [r, 0.15]);
    return shape(pts, 0.0011, 0.0016, 0.125, true);
  },
  beaker: () => shape([[0, 0], [0.03, 0], [0.0355, 0.0012], [0.0375, 0.006], [0.0375, 0.05], [0.0375, 0.092]], 0.0014, 0.0022, 0.078, true),
  smallBeaker: () => shape([[0, 0], [0.02, 0], [0.0245, 0.001], [0.026, 0.005], [0.026, 0.06]], 0.0012, 0.0018, 0.05, true),
  flask: () => shape([[0, 0], [0.036, 0], [0.0405, 0.002], [0.0415, 0.008], [0.036, 0.03], [0.0225, 0.068], [0.0145, 0.088], [0.0138, 0.1], [0.0138, 0.122]], 0.0013, 0.0024, 0.07),
  round: () => {
    const pts: P[] = [], R = 0.038;
    for (let i = 0; i <= 14; i++) { const a = (i / 14) * 2.72; pts.push([Math.sin(a) * R, R - Math.cos(a) * R]); }
    pts.push([0.0125, 0.082], [0.0125, 0.125]);
    return shape(pts, 0.0013, 0.002, 0.055);
  },
  volumetric: () => {
    const pts: P[] = [[0, 0], [0.02, 0]], R = 0.034;
    for (let i = 3; i <= 13; i++) { const a = (i / 14) * 2.85; pts.push([Math.sin(a) * R, R - Math.cos(a) * R]); }
    pts.push([0.0075, 0.078], [0.0072, 0.1], [0.0072, 0.17]);
    return shape(pts, 0.0012, 0.002, 0.15);
  },
  cylinder: () => shape([[0, 0.004], [0.0115, 0.004], [0.0125, 0.0055], [0.0125, 0.08], [0.0125, 0.15]], 0.0012, 0.0024, 0.138, true),
  separating: () => shape([[0.0022, 0], [0.0026, 0.012], [0.01, 0.03], [0.026, 0.062], [0.031, 0.085], [0.026, 0.106], [0.012, 0.122], [0.0095, 0.13], [0.0095, 0.142]], 0.0013, 0.0022, 0.104),
  bottle: () => shape([[0, 0], [0.027, 0], [0.03, 0.003], [0.03, 0.062], [0.026, 0.074], [0.013, 0.082], [0.0115, 0.088], [0.0115, 0.1]], 0.0015, 0.003, 0.07),
  dish: () => shape([[0, 0], [0.018, 0.001], [0.034, 0.008], [0.043, 0.021], [0.046, 0.03]], 0.0022, 0.0026, 0.024),
  watch: () => shape([[0, 0], [0.012, 0.0006], [0.022, 0.0028], [0.028, 0.0058]], 0.0009, 0.001, 0.005),
  burette: () => shape([[0, 0], [0.0052, 0.002], [0.0052, 0.1], [0.0052, 0.3]], 0.001, 0.0014, 0.292, true),
  tank: () => shape([[0, 0], [0.04, 0], [0.043, 0.003], [0.043, 0.09], [0.043, 0.165]], 0.0016, 0.0024, 0.15, true),
};
export type ShapeName = keyof typeof SHAPES;

function shell(s: Shape): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  const pts = s.inner;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const n = new THREE.Vector2(b.y - a.y, -(b.x - a.x)).normalize();
    out.push(new THREE.Vector2(Math.max(0, pts[i].x + n.x * s.wall), pts[i].y + n.y * s.wall));
  }
  out[0].x = pts[0].x === 0 ? 0 : out[0].x;
  const end = pts[pts.length - 1];
  const lip: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI * 0.35 + (i / 10) * Math.PI * 1.35;
    lip.push(new THREE.Vector2(end.x + s.lip + Math.cos(a) * s.lip, end.y + s.lip * 0.8 + Math.sin(a) * s.lip));
  }
  return [...out, ...lip, ...[...pts].reverse()];
}

export type SolidKind = "powder" | "crystals" | "granules" | "chips" | "cubes" | "metal";

const SEG = 40;
const WATER = new THREE.Color(0x5fb6e2);
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3();
const rand = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** Glassware with a liquid and a solid inside it that follow the shape of the glass. */
export class Vessel {
  readonly group = new THREE.Group();
  readonly glass: THREE.Mesh;
  readonly shape: Shape;
  /** The surface tilts by this much (radians) when the glass moves or is held at an angle. */
  slosh = new THREE.Vector2();
  private vel = new THREE.Vector2();
  hold = new THREE.Vector2();
  /** Height the liquid starts from: a layer that floats on another one. */
  floor = 0;
  private liquid: THREE.Mesh;
  private liquidMat: THREE.MeshPhysicalMaterial;
  private powder: THREE.Mesh;
  private bits: THREE.InstancedMesh | null = null;
  private bitsKind: SolidKind | null = null;
  private level = -1;
  private solid = -1;
  private rest: Float32Array | null = null;
  private ring = 0;

  constructor(name: ShapeName | Shape, material?: THREE.Material) {
    this.shape = typeof name === "string" ? SHAPES[name]() : name;
    this.glass = new THREE.Mesh(new THREE.LatheGeometry(shell(this.shape), 56), material ?? glassMaterial());
    this.glass.renderOrder = GLASS_ORDER;
    this.glass.castShadow = !!material;
    this.glass.receiveShadow = !!material;
    this.group.add(this.glass);

    this.liquidMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.04, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false,
      envMapIntensity: 0.55, specularIntensity: 0.6, ior: 1.33,
    });
    // The surface and the edges take a deeper shade of the liquid's own colour, so its level is easy to read.
    this.liquidMat.onBeforeCompile = s => {
      s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>",
        `vec3 face = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
         float edge = pow(1.0 - abs(dot(normalize(vViewPosition), face)), 1.6);
         outgoingLight = mix(outgoingLight, diffuse * diffuse * 0.8, edge * 0.7);
         diffuseColor.a = min(0.97, diffuseColor.a + edge * 0.35);
         #include <opaque_fragment>`);
    };
    this.liquidMat.customProgramCacheKey = () => "liquid";
    this.liquid = new THREE.Mesh(new THREE.BufferGeometry(), this.liquidMat);
    this.liquid.renderOrder = LIQUID_ORDER;
    this.liquid.visible = false;
    this.powder = mesh(new THREE.BufferGeometry(), plain(0xffffff, 0.95));
    this.powder.visible = false;
    this.group.add(this.liquid, this.powder);
  }

  radiusAt(y: number): number {
    const p = this.shape.inner;
    for (let i = 1; i < p.length; i++) {
      if (p[i].y >= y && p[i].y > p[i - 1].y) {
        const f = (y - p[i - 1].y) / (p[i].y - p[i - 1].y);
        return p[i - 1].x + (p[i].x - p[i - 1].x) * Math.min(1, Math.max(0, f));
      }
    }
    return p[p.length - 1].x;
  }
  get surfaceY() { return this.shape.inner[0].y + Math.max(0, this.level) * (this.shape.fillTop - this.shape.inner[0].y); }
  get solidY() { return this.shape.inner[0].y + Math.max(0, this.solid) * 0.3 * this.shape.fillTop; }
  get mouthY() { return this.shape.height; }
  /** What is on top inside the glass, where a falling drop lands. */
  get landY() { return Math.max(this.level > 0.01 ? this.surfaceY : 0, this.solid > 0.01 ? this.solidY : 0); }

  private filled(h: number, squeeze: number): THREE.Vector2[] {
    const base = this.shape.inner[0].y;
    const from = Math.max(base, this.floor);
    const pts = [new THREE.Vector2(0, from + 0.0009)];
    if (this.floor > base) pts.push(new THREE.Vector2(this.radiusAt(from) * squeeze, from + 0.0009));
    for (const p of this.shape.inner) if (p.y < h && p.y >= from && p.x > 0) pts.push(new THREE.Vector2(p.x * squeeze, p.y + 0.0009));
    return pts;
  }

  /** `cloud` 0 is clear, 1 is milky: a precipitate or a suspension. */
  setLiquid(level: number, color: THREE.Color, cloud = 0) {
    const strength = Math.min(1, (1 - Math.min(color.r, color.g, color.b)) * 1.15);
    // Pure water needs some blue to be seen against a pale bench, as it has in a deep glass.
    this.liquidMat.color.copy(color).lerp(WATER, Math.max(0, 1 - Math.max(0, strength - 0.2) * 5 - cloud * 1.4) * 0.6);
    this.liquidMat.opacity = Math.min(0.96, 0.46 + strength * 0.42 + cloud * 0.6);
    this.liquidMat.roughness = 0.04 + cloud * 0.5;
    this.liquid.visible = level > 0.004;
    if (Math.abs(level - this.level) < 0.0008 || !this.liquid.visible) { if (!this.liquid.visible) this.level = level; return; }
    this.level = level;
    const h = this.surfaceY;
    const pts = this.filled(h, 0.985);
    const r = this.radiusAt(h) * 0.985;
    const m = Math.min(0.0012, r * 0.14);
    this.ring = pts.length;
    pts.push(new THREE.Vector2(r, h + m), new THREE.Vector2(r * 0.93, h + m * 0.25), new THREE.Vector2(r * 0.7, h), new THREE.Vector2(0, h));
    this.liquid.geometry.dispose();
    this.liquid.geometry = new THREE.LatheGeometry(pts, SEG);
    this.rest = (this.liquid.geometry.attributes.position.array as Float32Array).slice();
  }

  setSolid(amount: number, color: THREE.Color, kind: SolidKind) {
    const loose = kind !== "powder";
    this.powder.visible = !loose && amount > 0.01;
    (this.powder.material as THREE.MeshStandardMaterial).color.copy(color);
    if (this.bits) this.bits.visible = loose && amount > 0.01;
    if (!loose) {
      if (Math.abs(amount - this.solid) > 0.004 || this.bitsKind !== kind) {
        this.solid = amount;
        this.bitsKind = kind;
        const h = this.solidY, r = this.radiusAt(h) * 0.97;
        const pts = [...this.filled(h, 0.97), new THREE.Vector2(r, h)];
        for (const f of [0.8, 0.55, 0.3, 0]) pts.push(new THREE.Vector2(r * f, h + (1 - f * f) * r * 0.16));
        const g = new THREE.LatheGeometry(pts, 36);
        const a = g.attributes.position;
        for (let i = 0; i < a.count; i++) if (a.getY(i) >= h * 0.98) a.setY(i, a.getY(i) + (rand(i % 700) - 0.5) * r * 0.05);
        g.computeVertexNormals();
        this.powder.geometry.dispose();
        this.powder.geometry = g;
      }
      return;
    }
    if (!this.bits || this.bitsKind !== kind) {
      if (this.bits) { this.bits.removeFromParent(); this.bits.geometry.dispose(); (this.bits.material as THREE.Material).dispose(); }
      this.bits = bits(kind);
      this.group.add(this.bits);
      this.bitsKind = kind;
      this.solid = -1;
    }
    (this.bits.material as THREE.MeshPhysicalMaterial).color.copy(color);
    if (Math.abs(amount - this.solid) < 0.004) return;
    this.solid = amount;
    this.bits.visible = amount > 0.01;
    const size = BIT_SIZE[kind] * Math.min(1, this.radiusAt(0.02) / 0.03 + 0.45);
    const n = Math.max(1, Math.round(this.bits.instanceMatrix.count * Math.min(1, amount)));
    this.bits.count = n;
    let i = 0, layer = 0;
    while (i < n) {
      const y = this.shape.inner[0].y + size * ((kind === "metal" ? 1.02 : 0.55) + layer * 1.05);
      const R = Math.max(0, this.radiusAt(y) - size * 0.55);
      const room = Math.max(3, Math.floor((R / (size * 0.5)) ** 2 * 0.5));
      for (let k = 0; k < room && i < n; k++, i++) {
        const a = k * 2.39996 + layer, q = R * Math.sqrt((k + 0.3) / room);
        if (kind === "metal") tmpE.set(0, 0.5, 0.2); else tmpE.set(rand(i) * 6, rand(i + 50) * 6, rand(i + 90) * 6);
        const s = size * (0.75 + rand(i + 7) * 0.5);
        tmpM.compose(tmpV.set(Math.cos(a) * q, y + (rand(i + 3) - 0.5) * size * 0.4, Math.sin(a) * q), tmpQ.setFromEuler(tmpE), tmpS.set(s, s, s));
        this.bits.setMatrixAt(i, tmpM);
      }
      layer++;
    }
    this.bits.instanceMatrix.needsUpdate = true;
  }

  bump(x: number, z = 0) { this.vel.x += x; this.vel.y += z; }

  tick(dt: number) {
    if (!this.liquid.visible || !this.rest) return;
    for (const k of ["x", "y"] as const) {
      this.vel[k] += ((this.hold[k] - this.slosh[k]) * 130 - this.vel[k] * 5) * dt;
      this.slosh[k] = THREE.MathUtils.clamp(this.slosh[k] + this.vel[k] * dt, -0.6, 0.6);
    }
    const a = this.liquid.geometry.attributes.position;
    const per = a.count / (SEG + 1);
    const arr = a.array as Float32Array;
    for (let s = 0; s <= SEG; s++) {
      for (let j = this.ring; j < per; j++) {
        const i = (s * per + j) * 3;
        arr[i + 1] = this.rest[i + 1] + this.rest[i] * this.slosh.x + this.rest[i + 2] * this.slosh.y;
      }
    }
    a.needsUpdate = true;
  }
}

const BIT_SIZE: Record<SolidKind, number> = { powder: 0, crystals: 0.0062, granules: 0.0056, chips: 0.009, cubes: 0.017, metal: 0.0155 };
function bits(kind: SolidKind): THREE.InstancedMesh {
  const n = { powder: 0, crystals: 90, granules: 40, chips: 34, cubes: 12, metal: 1 }[kind];
  const g = kind === "crystals" ? new THREE.OctahedronGeometry(0.55).scale(0.8, 1.25, 0.6)
    : kind === "cubes" ? new THREE.BoxGeometry(0.9, 0.9, 0.9)
    : kind === "metal" ? new THREE.BoxGeometry(0.55, 1.9, 0.12)
    : kind === "chips" ? new THREE.IcosahedronGeometry(0.55, 0).scale(1, 0.7, 0.85)
    : new THREE.IcosahedronGeometry(0.5, 1).scale(1, 0.75, 1);
  const m = kind === "cubes"
    ? new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.5, roughness: 0.12, clearcoat: 1, depthWrite: false })
    : kind === "crystals"
      ? new THREE.MeshPhysicalMaterial({ roughness: 0.14, flatShading: true, clearcoat: 1, clearcoatRoughness: 0.1 })
      : kind === "granules" || kind === "metal"
        ? new THREE.MeshPhysicalMaterial({ roughness: 0.3, metalness: kind === "metal" ? 0.45 : 0.7, envMapIntensity: 1.5, flatShading: kind === "granules" })
        : new THREE.MeshPhysicalMaterial({ roughness: 0.9, flatShading: true });
  const o = new THREE.InstancedMesh(g, m, n);
  o.castShadow = true;
  o.frustumCulled = false;
  return o;
}

// ── apparatus ─────────────────────────────────────────────────────────────────

export function clampStand(height = 0.42): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.15, 0.01, 0.095), castIron(), 0, 0.005, 0.02));
  g.add(mesh(cyl(0.0045, 0.0045, height, 20), steel(), 0, height / 2, 0));
  g.add(mesh(new THREE.SphereGeometry(0.0046, 16, 12), steel(), 0, height, 0));
  return g;
}

/** A boss head and a two-finger clamp reaching along +x to a neck of the given radius. */
export function clampArm(reach: number, r: number): THREE.Group {
  const g = new THREE.Group();
  const m = darkSteel();
  g.add(mesh(new THREE.BoxGeometry(0.02, 0.018, 0.02), m));
  const screw = mesh(cyl(0.0025, 0.0025, 0.022, 12), steel(), -0.012, 0, 0);
  screw.rotation.z = Math.PI / 2;
  g.add(screw);
  const arm = mesh(cyl(0.0032, 0.0032, reach - r - 0.014, 14), steel(), (reach - r - 0.014) / 2 + 0.006, 0, 0);
  arm.rotation.z = Math.PI / 2;
  g.add(arm);
  for (const s of [-1, 1]) {
    const f = new THREE.CatmullRomCurve3([
      new THREE.Vector3(reach - r - 0.012, 0, s * 0.002),
      new THREE.Vector3(reach - r * 0.9, 0, s * (r + 0.004)),
      new THREE.Vector3(reach + r * 0.55, 0, s * (r + 0.0025)),
    ]);
    g.add(mesh(new THREE.TubeGeometry(f, 14, 0.0026, 8), m));
    g.add(mesh(cyl(0.0032, 0.0032, 0.012, 10), rubber(0x7a2e22), reach, 0, s * (r + 0.0024)));
  }
  return g;
}

export function tripod(h = 0.105): THREE.Group {
  const g = new THREE.Group(), m = castIron(), R = 0.056;
  const ring = mesh(new THREE.TorusGeometry(R, 0.0032, 10, 40), m, 0, h, 0);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    g.add(rodBetween(new THREE.Vector3(Math.cos(a) * R, h, Math.sin(a) * R), new THREE.Vector3(Math.cos(a) * R * 1.35, 0.002, Math.sin(a) * R * 1.35), 0.003, m));
  }
  const tex = canvasTexture(256, 256, c => {
    c.strokeStyle = "rgba(190,196,202,.95)";
    c.lineWidth = 2.4;
    for (let i = 4; i < 256; i += 9) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 256); c.moveTo(0, i); c.lineTo(256, i); c.stroke(); }
    const r = c.createRadialGradient(128, 128, 20, 128, 128, 84);
    r.addColorStop(0, "rgba(232,230,224,1)"); r.addColorStop(0.86, "rgba(214,212,206,1)"); r.addColorStop(1, "rgba(214,212,206,0)");
    c.fillStyle = r; c.beginPath(); c.arc(128, 128, 84, 0, 7); c.fill();
  });
  const gauze = mesh(new THREE.PlaneGeometry(0.115, 0.115), new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.35, transparent: false, side: THREE.DoubleSide, metalness: 0.4, roughness: 0.6 }), 0, h + 0.004, 0);
  gauze.rotation.x = -Math.PI / 2;
  g.add(gauze);
  return g;
}

export function burnerBody(): THREE.Group {
  const g = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9a35a, metalness: 0.95, roughness: 0.3 });
  g.add(mesh(new THREE.LatheGeometry([[0, 0], [0.033, 0], [0.034, 0.004], [0.027, 0.009], [0.012, 0.014], [0.0095, 0.02], [0, 0.02]].map(([x, y]) => new THREE.Vector2(x, y)), 40), castIron()));
  g.add(mesh(cyl(0.0066, 0.0066, 0.056, 24), steel(), 0, 0.044, 0));
  g.add(mesh(cyl(0.0084, 0.0084, 0.013, 24), brass, 0, 0.03, 0));
  const hole = mesh(cyl(0.0022, 0.0022, 0.018, 12), plain(0x050505, 1), 0, 0.03, 0, false);
  hole.rotation.x = Math.PI / 2;
  g.add(hole);
  const hose = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.01, 0.014, 0), new THREE.Vector3(-0.05, 0.012, -0.01), new THREE.Vector3(-0.1, 0.006, -0.06), new THREE.Vector3(-0.17, 0.006, -0.14)]);
  g.add(mesh(new THREE.TubeGeometry(hose, 40, 0.0045, 10), rubber(0x7d3226)));
  return g;
}

export function bottle(name: string, formula: string, o: { liquid?: string; hazard?: string; amber?: boolean; level?: number } = {}): THREE.Group {
  const v = new Vessel("bottle", o.amber ? glassMaterial(0x9a4c12, 1.9) : undefined);
  v.setLiquid(o.level ?? 0.78, new THREE.Color(o.liquid ?? "#eef7fb"));
  const tex = canvasTexture(512, 320, c => {
    c.fillStyle = "#fbfaf6"; c.fillRect(0, 0, 512, 320);
    c.fillStyle = "#1f4e79"; c.fillRect(0, 0, 512, 34);
    c.fillStyle = "#1a232b"; c.textAlign = "center"; c.textBaseline = "middle";
    fit(c, formula, 256, 122, o.hazard ? 330 : 470, 92, "700");
    fit(c, name, 256, 206, 470, 40, "600");
    c.fillStyle = "#6b747c"; fit(c, o.hazard ? o.hazard.toUpperCase() : "LABORATORY REAGENT", 256, 274, 450, 24, "600");
    if (o.hazard) {
      for (const x of [58, 454]) {
        c.save(); c.translate(x, 112); c.rotate(Math.PI / 4); c.strokeStyle = "#d32020"; c.lineWidth = 7; c.fillStyle = "#fff";
        c.fillRect(-28, -28, 56, 56); c.strokeRect(-28, -28, 56, 56); c.restore();
        c.fillStyle = "#111"; c.font = "800 44px system-ui"; c.fillText("!", x, 114);
      }
    }
  });
  const arc = 2.3;
  const label = mesh(new THREE.CylinderGeometry(0.0319, 0.0319, 0.041, 32, 1, true, -arc / 2, arc), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }), 0, 0.034, 0);
  label.castShadow = false;
  label.renderOrder = GLASS_ORDER + 1;
  v.group.add(label, mesh(new THREE.LatheGeometry([[0, 0.092], [0.0098, 0.092], [0.0112, 0.103], [0.015, 0.106], [0.0155, 0.114], [0.012, 0.119], [0, 0.12]].map(([x, y]) => new THREE.Vector2(x, y)), 28), o.amber ? plain(0x141414, 0.4) : glassMaterial(0xe9f6f8, 1.5)));
  v.group.children[v.group.children.length - 1].name = "stopper";
  v.group.userData.vessel = v;
  return v.group;
}

function fit(c: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, size: number, weight: string) {
  do { c.font = `${weight} ${size}px system-ui, "Segoe UI", sans-serif`; size -= 2; } while (c.measureText(text).width > width && size > 12);
  c.fillText(text, x, y);
}

export function thermometer(): { group: THREE.Group; set(t: number): void } {
  const g = new THREE.Group(), L = 0.23;
  g.add(mesh(new THREE.CapsuleGeometry(0.0036, L, 6, 20), glassMaterial(0xf2f8f8, 1.3), 0, L / 2 + 0.004, 0, false));
  g.children[0].renderOrder = GLASS_ORDER;
  const red = new THREE.MeshStandardMaterial({ color: 0xd01818, roughness: 0.3, emissive: 0x500000 });
  g.add(mesh(new THREE.CapsuleGeometry(0.0026, 0.008, 6, 14), red, 0, 0.008, 0, false));
  const col = mesh(cyl(0.0011, 0.0011, 1, 10), red, 0, 0, 0, false);
  g.add(col);
  g.add(graduations({ radius: 0.0038, y0: 0.045, y1: 0.22, min: 0, max: 110, major: 10, minor: 2, segment: 2.4 }));
  return {
    group: g,
    set(t) { const h = 0.03 + THREE.MathUtils.clamp(t, -8, 110) / 110 * 0.173 + 0.0024; col.scale.y = h; col.position.y = 0.012 + h / 2; },
  };
}

export function woodenRack(n: number, gap: number): THREE.Group {
  const g = new THREE.Group();
  const tex = canvasTexture(256, 64, c => {
    c.fillStyle = "#a9784a"; c.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 46; i++) { c.strokeStyle = `rgba(70,36,12,${0.05 + rand(i) * 0.16})`; c.lineWidth = 1 + rand(i + 4) * 2; const y = rand(i + 9) * 64; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(80, y + rand(i) * 9 - 4, 170, y - 4, 256, y + 2); c.stroke(); }
  });
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62 });
  const w = n * gap + 0.016;
  g.add(mesh(new THREE.BoxGeometry(w, 0.011, 0.055), m, 0, 0.0055, 0));
  const bar = new THREE.Shape();
  bar.moveTo(-w / 2, -0.0275); bar.lineTo(w / 2, -0.0275); bar.lineTo(w / 2, 0.0275); bar.lineTo(-w / 2, 0.0275);
  for (let i = 0; i < n; i++) { const p = new THREE.Path(); p.absarc((i - (n - 1) / 2) * gap, 0, 0.0155, 0, Math.PI * 2); bar.holes.push(p); }
  const top = mesh(new THREE.ExtrudeGeometry(bar, { depth: 0.009, bevelEnabled: false, curveSegments: 20 }), plain(0xa9784a, 0.62), 0, 0.085, 0);
  top.rotation.x = -Math.PI / 2;
  g.add(top);
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.008, 0.085, 0.055), m, s * (w / 2 - 0.004), 0.048, 0));
  return g;
}

/** A small printed tag that always faces the camera. */
export function tag(text: string, size = 0.011): THREE.Sprite {
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = '600 40px system-ui, "Segoe UI", sans-serif';
  const w = Math.max(120, Math.ceil(probe.measureText(text).width) + 48);
  const t = canvasTexture(w, 72, c => {
    c.fillStyle = "rgba(255,255,255,.95)"; c.beginPath(); c.roundRect(4, 4, w - 8, 64, 20); c.fill();
    c.strokeStyle = "rgba(41,182,246,.55)"; c.lineWidth = 3; c.stroke();
    c.fillStyle = "#2D3748"; c.textAlign = "center"; c.textBaseline = "middle"; fit(c, text, w / 2, 38, w - 30, 40, "600");
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, toneMapped: false }));
  s.scale.set(size * w / 72, size, 1);
  s.userData.size = [size * w / 72, size];
  s.renderOrder = 60;
  return s;
}

/** FR-05.6 and NFR-11: give every buffer and texture back to the GPU. */
export function disposeTree(object: THREE.Object3D) {
  object.traverse(o => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) {
      (x as THREE.MeshBasicMaterial).map?.dispose();
      x.dispose();
    }
  });
}
