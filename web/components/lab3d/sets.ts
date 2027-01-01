import * as THREE from "three";
import type { Look, SetName, StepScript } from "@/lib/labScripts";
import {
  burnerBody, canvasTexture, clampArm, clampStand, cyl, darkSteel, GLASS_ORDER, glassMaterial, graduations, mesh, plain, porcelain,
  rodBetween, rubber, steel, tag, thermometer, tripod, Vessel, woodenRack,
} from "./kit";
import { Flame } from "./fx";
import type { Grip } from "./hand";
import { column, condenser, cotton, funnel, testWire } from "./props";

/** A look with every value filled in and eased, ready to be drawn. */
export interface Drawn {
  level: number; color: THREE.Color; cloud: number; solid: number; solidColor: THREE.Color; solidKind: NonNullable<Look["solidKind"]>;
  bubbles: number; steam: number; x: Record<string, number>; tubes: Drawn[];
}
export interface BenchSet {
  root: THREE.Group;
  vessels: Vessel[];
  flame: Flame | null;
  /** Where a dropped item is used, and where placed apparatus goes. */
  zones: Record<string, THREE.Vector3>;
  drop: THREE.Vector3;
  /** Camera target height and how wide the bench is, both in metres. */
  focus: THREE.Vector3; width: number; height: number;
  /** How far to look down into open vessels, in radians. */
  pitch?: number;
  draw(look: Drawn, dt: number, t: number): void;
  /** The burner stays lit through every step (the flame test). */
  burning?: boolean;
  /** Burette tap, 0 shut to 1 open. */
  tap?: (open: number) => void;
  tip?: THREE.Vector3;
  /** Where a hand holds the parts that move on the bench, by movement. */
  hands?: Partial<Record<"tap" | "swirl" | "stir" | "shake", { node: THREE.Object3D; grip: Grip }>>;
  /** What each piece is called: where it is, and which way its tag stands off. `when` names the part it needs, or a|b for either. */
  names?: { text: string; at: THREE.Vector3; to: THREE.Vector3; when?: string }[];
}

const onRod = (y: number): Grip => ({ pose: "pinch", at: V(0, y, 0), r: 0.0027 });
const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
/** Things appear by growing from nothing: 0 hidden, 1 in place. */
function show(o: THREE.Object3D, k: number | undefined, d = 1) {
  const s = k ?? d;
  o.visible = s > 0.02;
  o.scale.setScalar(Math.max(0.001, 0.86 + 0.14 * Math.min(1, s)));
}
function fill(v: Vessel, l: Drawn) { v.setLiquid(l.level, l.color, l.cloud); v.setSolid(l.solid, l.solidColor, l.solidKind); }

/** The burner's mouth, in metres above the bench. */
const MOUTH = 0.071;
/** Heating on a tripod: the flame stops under the wire gauze and spreads out below it. */
function underGauze(root: THREE.Group) {
  // A shorter burner than the open one leaves the flame room to be seen under the gauze.
  const b = burner(root, 0, 0, 0.6);
  b.flame.meets(0.107 - MOUTH * 0.6, [[0.003, -0.011], [0.0075, -0.0065], [0.013, -0.003], [0.021, -0.0012], [0.03, -0.0004], [0.041, 0]]);
  return b;
}

function burner(root: THREE.Group, x = 0, z = 0, tall = 1) {
  const g = new THREE.Group(), body = burnerBody(), flame = new Flame();
  body.scale.y = tall;
  flame.mesh.position.y = MOUTH * tall;
  g.add(body, flame.mesh);
  g.position.set(x, 0, z);
  root.add(g);
  return { g, flame };
}

const N = (text: string, at: THREE.Vector3, to: THREE.Vector3, when?: string) => ({ text, at, to, when });
/** The proper name of each piece on a bench, as the textbooks give it. */
function namesFor(name: SetName, labels?: string[]): BenchSet["names"] {
  const burner = [N("Bunsen burner", V(0.012, 0.045), V(0.075, 0.012), "burner")];
  const heat = (when?: string) => [N("Tripod stand", V(0.05, 0.075), V(0.06, 0.02), when), N("Wire gauze", V(-0.05, 0.11), V(-0.06, 0.02), when), N("Bunsen burner", V(0, 0.03), V(-0.085, -0.004), when)];
  switch (name) {
    case "tube": return [N("Test tube", V(0.012, 0.21), V(0.062, 0.02)), N("Clamp stand", V(-0.1, 0.31, -0.02), V(-0.05, 0.02)), N("Cotton wool plug", V(0, 0.275), V(0.062, 0.02), "plug"), ...burner];
    case "beaker": return [N("Beaker", V(0.036, 0.15), V(0.062, 0.025), "tripod"), ...heat("tripod"), N("Thermometer", V(-0.012, 0.3), V(0.062, 0.02), "thermo"), N("Capillary tube", V(-0.004, 0.2), V(-0.075, 0.03), "cap"), N("Small tube of ethanol", V(0.015, 0.195), V(0.08, 0.03), "fusion")];
    case "capillary": return [N("Capillary tube, sealed at the bottom", V(0.003, 0.1), V(0.07, 0.03)), N("Clamp stand", V(-0.08, 0.2, -0.02), V(-0.03, 0.02))];
    case "sublime": return [N("China dish", V(0.044, 0.137), V(0.068, 0.01)), N("Funnel, upside down", V(0.02, 0.17), V(0.07, 0.03), "funnel"), N("Cotton wool plug", V(0, 0.245), V(0.06, 0.02), "plug"), ...heat()];
    case "flametest": return [N("Bunsen burner", V(0.008, 0.045), V(0.075, -0.01)), N("Platinum wire", V(0.03, 0.105), V(0.055, 0.045), "wire"), N("Acid for cleaning", V(-0.09, 0.03), V(-0.03, 0.06))];
    case "flask": return [N("Conical flask", V(0.03, 0.05), V(0.075, 0.01)), N("Burette", V(0, 0.42), V(0.06, 0.02), "burette"), N("Tap", V(0, 0.205), V(0.052, 0.012), "burette"), N("White tile", V(0.045, 0.004, 0.04), V(0.065, -0.006)), N("Clamp stand", V(-0.125, 0.5, -0.045), V(-0.03, 0.03), "stand|burette")];
    case "syringe": return [N("Conical flask", V(0.02, 0.06), V(-0.085, 0.01)), N("Delivery tube", V(0.018, 0.165), V(-0.03, 0.04)), N("Gas syringe", V(0.15, 0.18), V(0.02, 0.04))];
    case "evap": return [N("Evaporating dish", V(0.044, 0.137), V(0.068, 0.03)), ...heat()];
    case "filter": return [N("Funnel", V(0.028, 0.19), V(0.058, 0.02)), N("Filter paper", V(-0.02, 0.2), V(-0.03, 0.045)), N("Beaker", V(0.037, 0.06), V(0.06, 0.012)), N("Ring stand", V(-0.1, 0.28, -0.03), V(-0.04, 0.02))];
    case "distil": return [N("Distillation flask", V(-0.034, 0.15), V(-0.075, 0.005)), N("Thermometer", V(0, 0.38), V(-0.075, 0.03)), N("Condenser", V(0.14, 0.215), V(0.055, 0.055)), N("Receiving flask", V(0.275, 0.06), V(0.03, 0.09)), N("Bunsen burner", V(0, 0.03), V(-0.085, -0.004))];
    case "rack": return [N("Test tube rack", V((labels?.length ?? 2) * 0.026, 0.09), V(0.06, 0.03))];
    case "longtube": return [N("Glass tube", V(0, 0.142), V(-0.02, 0.05)), N("White ring: ammonium chloride", V(0.04, 0.13), V(0.03, 0.075), "ring"), N("Cotton wool plug", V(-0.206, 0.12), V(0.01, -0.055), "left")];
    case "chroma": return [N("Chromatography paper", V(0.012, 0.115), V(0.08, 0.045)), N("Solvent", V(0.03, 0.02), V(0.07, 0.01))];
    case "separating": return [N("Separating funnel", V(0.028, 0.2), V(0.07, 0.02)), N("Tap", V(0.012, 0.108), V(0.055, -0.01)), N("Organic layer", V(-0.02, 0.18), V(-0.055, 0.045), "upper")];
    case "volumetric": return [N("Volumetric flask", V(0.032, 0.04), V(0.068, 0.012)), N(`${labels?.[0] ?? "250 cm³"} mark`, V(0.008, 0.141), V(0.06, 0.012))];
    case "bod": return [N("BOD bottle", V(0.036, 0.05), V(0.06, 0.012))];
    case "drain": return [N("Sink", V(0.12, 0.08), V(0.03, 0.03)), N("Drain", V(0, 0.004), V(0.03, 0.06))];
    default: return [];
  }
}

export function buildSet(name: SetName, script: StepScript): BenchSet {
  const set = makeSet(name, script);
  // Some benches stand off centre; their names move with them.
  set.names = namesFor(name, script.labels)?.map(n => ({ ...n, at: n.at.clone().add(set.root.position) }));
  return set;
}

function makeSet(name: SetName, script: StepScript): BenchSet {
  const root = new THREE.Group();
  const base = { root, vessels: [] as Vessel[], flame: null as Flame | null, zones: {} as Record<string, THREE.Vector3>, width: 0.4, height: 0.3 };

  switch (name) {
    case "gear": return { ...base, drop: V(0, 0.16, 0.3), focus: V(0, 0.05, 0.02), width: 0.46, height: 0.2, draw() {} };

    case "tube": {
      const v = new Vessel("tube"), hold = new THREE.Group(), y = 0.125;
      const stand = clampStand(0.36);
      stand.position.set(-0.1, 0, -0.02);
      const arm = clampArm(0.1, 0.0136);
      arm.position.set(-0.1, y + 0.105, 0);
      root.add(stand, arm);
      v.group.position.y = -0.105;
      hold.add(v.group);
      hold.position.set(0, y + 0.105, 0);
      root.add(hold);
      const b = burner(root);
      // The flame wraps the round end of the tube and licks up its sides.
      const R = 0.0139, round: [number, number][] = [0.12, 0.4, 0.75, 1.15, 1.5].map(a => [Math.sin(a) * R, -Math.cos(a) * R]);
      const wrap: [number, number][] = [...round, [R, 0.008], [R + 0.0006, 0.018], [R + 0.0012, 0.03]];
      const dew = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0011, 8, 6), glassMaterial(0xffffff, 2.6), 46);
      const m = new THREE.Matrix4();
      for (let i = 0; i < 46; i++) { const a = i * 2.4, s = 0.6 + ((i * 7) % 10) / 9; dew.setMatrixAt(i, m.makeScale(s, s, s).setPosition(Math.cos(a) * 0.0119, 0.095 + ((i * 29) % 46) / 46 * 0.05, Math.sin(a) * 0.0119)); }
      dew.renderOrder = GLASS_ORDER - 1;
      v.group.add(dew);
      // Ammonium chloride: a white ring where the glass is cool, haze below it, cotton in the mouth.
      const ringMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
      const rings = [0, 1, 2].map(i => { const r = mesh(cyl(0.0119, 0.0119, 0.02 + i * 0.014, 36, true), i ? ringMat.clone() : ringMat, 0, 0.082, 0, false); r.renderOrder = 14; v.group.add(r); return r; });
      const bits = 260, grains = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.0013), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, emissive: 0x9aa2a8, emissiveIntensity: 0.45, flatShading: true }), bits);
      for (let i = 0; i < bits; i++) { const a = i * 2.39996, u = ((i * 97) % bits) / bits - 0.5, s = 0.55 + ((i * 37) % 10) / 11; grains.setMatrixAt(i, m.makeScale(s, s, s).setPosition(Math.cos(a) * 0.0115, 0.082 + u * Math.abs(u) * 0.075, Math.sin(a) * 0.0115)); }
      grains.renderOrder = GLASS_ORDER - 2; v.group.add(grains);
      const haze = mesh(cyl(0.0105, 0.009, 0.075, 28, true), ringMat.clone(), 0, 0.055, 0, false); haze.renderOrder = 13; v.group.add(haze);
      const plug = cotton(0.0125); plug.position.y = 0.147; v.group.add(plug);
      return {
        ...base, vessels: [v], flame: b.flame, drop: V(0, y + 0.155), focus: V(0, 0.165), height: 0.32,
        zones: { holder: V(0, y + 0.09), test_tube: V(0, y + 0.155), gas_tube: V(0, y + 0.155) },
        draw(l) {
          fill(v, l);
          show(hold, l.x.show);
          show(b.g, l.x.burner, 0);
          hold.rotation.z = (l.x.tilt ?? 0) * 0.3;
          v.hold.x = -Math.tan(hold.rotation.z);
          // The burner stands under the round end, wherever the tube leans to.
          const lean = hold.rotation.z, middle = y + 0.105 - Math.cos(lean) * 0.0925;
          b.g.position.x = Math.sin(lean) * 0.0925;
          b.flame.meets(middle - R - MOUTH, wrap, middle - MOUTH); b.flame.lean(lean);
          dew.visible = (l.x.dew ?? 0) > 0.03;
          dew.count = Math.round(46 * Math.min(1, l.x.dew ?? 0));
          dew.position.y = -(l.x.dew ?? 0) * 0.004;
          const f = l.x.frost ?? 0, h = l.x.haze ?? 0;
          rings.forEach((r, i) => { (r.material as THREE.Material).opacity = f * (i ? 0.4 / i : 0.95); r.visible = f > 0.02; });
          grains.count = Math.round(bits * Math.min(1, f)); grains.visible = grains.count > 0;
          (haze.material as THREE.Material).opacity = h * 0.3; haze.visible = h > 0.02;
          show(plug, l.x.plug, 0);
        },
      };
    }

    case "beaker": {
      const v = new Vessel("beaker"), stand = tripod(), b = underGauze(root), top = new THREE.Group(), T = 0.111;
      v.group.add(graduations({ radius: 0.0392, y0: 0.012, y1: 0.078, min: 0, max: 250, major: 50, minor: 25, segment: 0.8 }));
      top.add(v.group);
      const th = thermometer(), arm = clampArm(0.115, 0.004), post = clampStand(0.4);
      th.group.position.set(-0.012, 0.016, 0);
      post.position.set(-0.13, 0, -0.04);
      const clip = new THREE.Group();
      arm.position.set(-0.127, T + 0.19, -0.04); arm.rotation.y = -0.34;
      clip.add(post, arm);
      const rod = mesh(new THREE.CapsuleGeometry(0.0027, 0.15, 6, 14), glassMaterial(0xdff1f5, 2.2), 0, 0, 0, false);
      rod.geometry.translate(0, 0.075, 0);
      rod.renderOrder = GLASS_ORDER - 2;
      top.add(th.group, rod);
      // Melting point: a sealed capillary with a little powder, tied beside the bulb.
      const cap = new THREE.Group(), powder = mesh(cyl(0.0025, 0.0025, 0.012, 18), plain(0xffffff, 0.9), 0, 0.009, 0), melted = mesh(cyl(0.0025, 0.0025, 0.009, 18), glassMaterial(0xcfe6ee, 2), 0, 0.0075, 0, false);
      cap.add(mesh(cyl(0.0033, 0.0033, 0.085, 20, true), glassMaterial(0xe9f6f8, 1.6), 0, 0.0445, 0, false), powder, melted);
      for (const y of [0.05, 0.062]) cap.add(mesh(new THREE.TorusGeometry(0.0078, 0.0007, 8, 28).rotateX(Math.PI / 2), rubber(0x7a2e22), -0.005, y, 0));
      cap.position.set(-0.004, 0.014, 0.0045); top.add(cap);
      // Boiling point: ethanol in a small tube, with a capillary upside down in it.
      const fusion = new THREE.Group(), eth = mesh(cyl(0.0062, 0.0062, 0.034, 28), new THREE.MeshPhysicalMaterial({ color: 0xf2e2a0, transparent: true, opacity: 0.6, roughness: 0.05, depthWrite: false }), 0, 0.021, 0, false);
      eth.renderOrder = 12;
      const inner = mesh(cyl(0.0012, 0.0012, 0.03, 12), new THREE.MeshPhysicalMaterial({ color: 0xe0b93c, transparent: true, opacity: 0.85, roughness: 0.1 }), 0, 0.021, 0.001, false); inner.geometry.translate(0, 0, 0);
      const invert = new THREE.Group(); invert.add(mesh(cyl(0.0019, 0.0019, 0.055, 14, true), glassMaterial(0xe9f6f8, 1.8), 0, 0.034, 0.001, false), inner);
      const pearls = Array.from({ length: 9 }, () => mesh(new THREE.SphereGeometry(0.0015, 12, 10), glassMaterial(0xffffff, 3), 0, 0, 0, false));
      fusion.add(mesh(cyl(0.0072, 0.0072, 0.1, 32, true), glassMaterial(0xe9f6f8, 1.5), 0, 0.053, 0, false), mesh(new THREE.SphereGeometry(0.0072, 24, 12, 0, 7, Math.PI / 2, Math.PI / 2), glassMaterial(0xe9f6f8, 1.5), 0, 0.003, 0, false), eth, invert, ...pearls);
      fusion.position.set(0.0065, 0.013, 0.004); top.add(fusion);
      root.add(stand, top, clip);
      const drop = V(0, T + 0.1);
      let a = 0;
      return {
        ...base, vessels: [v], flame: b.flame, drop, focus: V(0, 0.12), height: 0.3, hands: { stir: { node: rod, grip: onRod(0.138) } },
        zones: { beaker: drop, capillary_tube: drop, tripod: V(0, T + 0.04), sodium_metal: V(0, 0.09) },
        draw(l, dt, t) {
          fill(v, l);
          const on = l.x.tripod ?? 0;
          show(stand, on, 0); show(b.g, on, 0);
          top.position.y = on * T;
          this.drop.y = top.position.y + 0.1;
          this.focus.y = 0.055 + on * 0.065 + Math.max(0, l.x.thermo ?? 0) * 0.05; this.height = 0.2 + on * 0.1 + (l.x.thermo ?? 0) * 0.1;
          show(v.group, l.x.show);
          show(th.group, l.x.thermo, 0); show(clip, l.x.thermo, 0);
          th.set(l.x.temp ?? 24);
          show(rod, l.x.rod, 0);
          show(cap, l.x.cap, 0); show(fusion, l.x.fusion, 0); show(invert, l.x.invert, 0);
          const melt = THREE.MathUtils.smoothstep(l.x.melt ?? 0, 0.72, 1);
          powder.scale.y = Math.max(0.01, 1 - melt); powder.visible = melt < 0.98; powder.position.y = 0.003 + 0.006 * (1 - melt); melted.visible = melt > 0.05; melted.scale.y = Math.max(0.05, melt); melted.position.y = 0.003 + 0.0045 * melt;
          const pearl = THREE.MathUtils.smoothstep(l.x.stream ?? 0, 0.45, 1), enter = l.x.enter ?? 0;
          pearls.forEach((p, i) => { const k = (t * 0.9 + i / 9) % 1; p.visible = pearl * 9 > i; p.position.set(Math.sin(i * 2.4 + k * 5) * 0.0032, 0.007 + k * 0.03, 0.0035 + Math.cos(i * 2.4) * 0.0015); });
          inner.visible = enter > 0.02; inner.scale.y = Math.max(0.02, enter); inner.position.y = 0.0065 + 0.015 * enter;
          a += dt * 3.2 * (l.x.stir ?? 0);   // a rod nobody holds stands still
          rod.position.set(Math.cos(a) * 0.008 + 0.003, 0.006, Math.sin(a) * 0.013);
          rod.rotation.set(Math.sin(a) * 0.1, 0, -0.24 - Math.cos(a) * 0.08);
          if ((l.x.stir ?? 0) > 0.4) v.bump(Math.cos(a) * 0.05, Math.sin(a) * 0.05);
        },
      };
    }

    case "flask": case "syringe": {
      const v = new Vessel("flask"), flask = new THREE.Group();
      flask.add(v.group);
      root.add(flask);
      if (name === "syringe") {
        const s = new THREE.Group(), clip = clampStand(0.3), arm = clampArm(0.05, 0.016);
        const barrel = mesh(cyl(0.0155, 0.0155, 0.13, 40, true), glassMaterial(), 0, 0, 0, false);
        const plunger = new THREE.Group();
        plunger.add(mesh(cyl(0.0146, 0.0146, 0.12, 36), glassMaterial(0xbfd2da, 3), 0, 0.06, 0, false), mesh(cyl(0.0146, 0.0146, 0.002, 36), plain(0x2c3a42, 0.5), 0, 0, 0), mesh(cyl(0.022, 0.022, 0.0035, 36), glassMaterial(0xcfdde2, 3), 0, 0.122, 0, false));
        barrel.renderOrder = GLASS_ORDER + 1;
        const scale = graduations({ radius: 0.0158, y0: -0.05, y1: 0.055, min: 0, max: 60, major: 10, minor: 2, topDown: false, segment: 2.6 });
        s.add(barrel, plunger, scale);
        s.rotation.z = -Math.PI / 2;
        s.position.set(0.15, 0.165, 0);
        clip.position.set(0.15, 0, -0.05); arm.position.set(0.15, 0.165, -0.05); arm.rotation.y = -Math.PI / 2;
        const tubeLine = new THREE.CatmullRomCurve3([V(0, 0.122), V(0, 0.15), V(0.018, 0.165), V(0.05, 0.165), V(0.088, 0.165)]);
        const rig = new THREE.Group();
        rig.add(s, clip, arm, mesh(new THREE.TubeGeometry(tubeLine, 50, 0.0032, 14), glassMaterial(0xe9f6f8, 1.7), 0, 0, 0, false), mesh(cyl(0.0145, 0.0125, 0.018, 28), rubber(0x7a2e22), 0, 0.118, 0));
        root.add(rig);
        root.position.x = -0.07;
        return {
          ...base, vessels: [v], drop: V(-0.07, 0.15), focus: V(0.02, 0.11), width: 0.44, height: 0.24,
          zones: { bench: V(-0.07, 0.06), delivery: V(0.08, 0.17), conical_flask: V(-0.07, 0.15) },
          draw(l) { fill(v, l); show(flask, l.x.flask); show(rig, l.x.syringe); plunger.position.y = -0.05 + ((l.x.gas ?? 0) / 60) * 0.105; },
        };
      }
      const tile = mesh(new THREE.BoxGeometry(0.11, 0.004, 0.11), new THREE.MeshPhysicalMaterial({ color: 0xf6f6f3, roughness: 0.25, clearcoat: 0.6 }), 0, 0.002, 0);
      root.add(tile);
      flask.position.y = 0.0045;
      const rig = new THREE.Group(), stand = clampStand(0.56), X = -0.125;
      stand.position.set(X, 0, -0.045);
      const bur = new Vessel("burette"), Y = 0.215;
      bur.group.position.set(0, Y, 0);
      bur.group.add(graduations({ radius: 0.0065, y0: 0.012, y1: 0.292, min: 0, max: 50, major: 5, minor: 1, topDown: true, segment: 2.6 }));
      const a1 = clampArm(0.133, 0.0066), a2 = a1.clone();
      a1.position.set(X, Y + 0.05, -0.045); a2.position.set(X, Y + 0.21, -0.045);
      a1.rotation.y = a2.rotation.y = -0.345;
      const valve = new THREE.Group();
      valve.add(mesh(cyl(0.0048, 0.0048, 0.016, 20), glassMaterial(0xe9f6f8, 1.8), 0, 0, 0, false));
      const key = new THREE.Group(), blue = plain(0x1f6fc4, 0.4);
      const plug = mesh(cyl(0.0036, 0.0036, 0.022, 18), blue); plug.rotation.x = Math.PI / 2;
      key.add(plug, mesh(new THREE.BoxGeometry(0.026, 0.0052, 0.004), blue, 0, 0, 0.012));
      valve.add(key);
      valve.position.set(0, Y - 0.01, 0);
      const jet = mesh(cyl(0.0036, 0.0013, 0.042, 20, true), glassMaterial(0xe9f6f8, 1.6), 0, Y - 0.038, 0, false);
      // The stand with its empty clamps is there before the burette goes in it.
      const post = new THREE.Group(); post.add(stand, a1, a2);
      rig.add(bur.group, valve, jet);
      root.add(post, rig);
      const ice = new Vessel({ inner: [[0, 0], [0.07, 0], [0.074, 0.004], [0.076, 0.045]].map(([x, y]) => new THREE.Vector2(x, y)), wall: 0.0016, lip: 0.002, height: 0.045, fillTop: 0.04 });
      ice.setLiquid(0.8, new THREE.Color("#d3ecf6")); ice.setSolid(0.9, new THREE.Color("#e8f6fc"), "cubes");
      root.add(ice.group);
      const rod = mesh(new THREE.CapsuleGeometry(0.0025, 0.16, 6, 12), glassMaterial(0xdff1f5, 2.2), 0, 0.09, 0, false);
      flask.add(rod);
      const drop = V(0, 0.15);
      let stirred = 0;
      return {
        hands: {
          tap: { node: valve, grip: { pose: "pinch", at: V(-0.004, 0, 0.012), r: 0.003 } },
          swirl: { node: flask, grip: { pose: "wrap", at: V(0, 0.098, 0), r: 0.0155 } },
          stir: { node: rod, grip: onRod(0.066) },
        },
        ...base, vessels: [v, bur], drop, focus: V(0, 0.15), width: 0.36, height: 0.32,
        zones: { stand: V(0, 0.34), under: V(0, 0.07), conical_flask: drop, flask: drop },
        tip: V(0, Y - 0.06),
        tap(open) { key.rotation.z = Math.PI / 2 - open * Math.PI / 2; },
        draw(l, dt, t) {
          fill(v, l);
          show(flask, l.x.show);
          show(rig, l.x.burette, 0);
          show(post, Math.max(l.x.stand ?? 0, l.x.burette ?? 0), 0);
          const on = Math.max(l.x.stand ?? 0, l.x.burette ?? 0) > 0.5;
          this.focus.y = on ? 0.245 : 0.075; this.height = on ? 0.5 : 0.2;
          // Nothing is poured in under a burette: the flask stands to one side first.
          const aside = l.x.aside ?? 0, fx = aside * 0.085, fz = aside * 0.045;
          drop.x = fx; drop.z = fz; tile.position.set(fx, 0.002, fz);
          if (aside > 0.5) this.width = 0.42; else this.width = 0.36;
          show(ice.group, l.x.ice, 0); show(rod, l.x.rod, 0);
          stirred += dt * 5 * (l.x.stir ?? 0);
          rod.rotation.z = Math.sin(stirred) * 0.06; rod.rotation.x = Math.cos(stirred) * 0.06;
          const s = (l.x.rod ?? 0) > 0.5 ? 0 : l.x.swirl ?? 0;
          flask.position.set(fx + Math.cos(t * 9) * 0.004 * s, 0.0045, fz + Math.sin(t * 9) * 0.004 * s);
          if (s > 0.1) v.bump(Math.cos(t * 9) * 0.16 * s, Math.sin(t * 9) * 0.16 * s);
          if (rig.visible) bur.setLiquid(l.x.titre ?? 0.96, titrant);
        },
      };
    }

    case "evap": {
      const v = new Vessel("dish", porcelain()), stand = tripod(), b = underGauze(root);
      v.group.position.y = 0.112;
      root.add(stand, v.group);
      return { ...base, vessels: [v], flame: b.flame, drop: V(0, 0.16), focus: V(0, 0.1), height: 0.24, width: 0.34, pitch: 0.56, draw(l) { fill(v, l); } };
    }

    case "capillary": {
      // The sealed tube on its own, close up, while the powder goes in.
      const post = clampStand(0.24), arm = clampArm(0.08, 0.0042), Y = 0.045, H = 0.1;
      post.position.set(-0.08, 0, -0.02); arm.position.set(-0.08, Y + 0.06, -0.02); arm.rotation.y = -0.245;
      const powder = mesh(cyl(0.0029, 0.0029, 0.02, 20), plain(0xffffff, 0.95), 0, Y + 0.012, 0);
      root.add(post, arm, mesh(cyl(0.004, 0.004, H, 28, true), glassMaterial(), 0, Y + H / 2, 0, false), mesh(new THREE.SphereGeometry(0.004, 24, 12, 0, 7, Math.PI / 2, Math.PI / 2), glassMaterial(), 0, Y, 0, false), powder);
      return { ...base, drop: V(0, Y + H + 0.01), focus: V(0, 0.1), width: 0.3, height: 0.2, zones: { capillary_tube: V(0, Y + H + 0.01) },
        draw(l) { const k = l.x.fill ?? 0; powder.visible = k > 0.03; powder.scale.y = Math.max(0.01, k); powder.position.y = Y + 0.001 + 0.0105 * k; } };
    }

    case "sublime": {
      const v = new Vessel("dish", porcelain()), stand = tripod(), b = underGauze(root), f = new THREE.Group(), glass = funnel(), Y = 0.112;
      v.group.position.y = Y;
      glass.rotation.x = Math.PI; f.add(glass); f.scale.setScalar(1.12); f.position.y = Y + 0.066;
      const plug = cotton(0.0075); plug.position.y = Y + 0.066 + 0.055;
      // Crystals on the cool inner wall of the cone, from the middle up.
      const n = 220, crystals = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.0017).scale(1.3, 0.4, 1), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.25, clearcoat: 1, emissive: 0x8c949a, emissiveIntensity: 0.35, flatShading: true }), n);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996, k = 0.1 + 0.72 * (((i * 61) % n) / n), r = 0.0036 + (0.034 - 0.0036) * k - 0.0012, s = 0.6 + ((i * 37) % 10) / 9;
        crystals.setMatrixAt(i, m.compose(V(Math.cos(a) * r, -0.036 * k, Math.sin(a) * r), q.setFromEuler(e.set(i, a, 0.8)), V(s, s, s)));
      }
      crystals.renderOrder = GLASS_ORDER - 2; f.add(crystals);
      const fog = mesh(new THREE.ConeGeometry(0.031, 0.034, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0, roughness: 1, side: THREE.DoubleSide, depthWrite: false }), 0, -0.019, 0, false);
      fog.renderOrder = 13; f.add(fog);
      root.add(stand, v.group, f, plug);
      return {
        ...base, vessels: [v], flame: b.flame, drop: V(0, Y + 0.08), focus: V(0, 0.135), height: 0.29, width: 0.36, pitch: 0.5,
        zones: { over_dish: V(0, Y + 0.04), funnel_stem: V(0, Y + 0.15) },
        draw(l, _dt, t) {
          fill(v, l);
          show(f, l.x.funnel, 0); f.scale.multiplyScalar(1.12); show(plug, l.x.plug, 0);
          crystals.count = Math.round(n * Math.min(1, l.x.crystals ?? 0)); crystals.visible = crystals.count > 0;
          const k = l.x.fog ?? 0; fog.visible = k > 0.02; (fog.material as THREE.Material).opacity = k * (0.2 + Math.sin(t * 3) * 0.04);
        },
      };
    }

    case "flametest": {
      const b = burner(root), wire = testWire(), acid = new Vessel("smallBeaker"), lit = b.flame;
      lit.mesh.scale.setScalar(1.7);
      wire.position.set(0.004, 0.112, 0.004); wire.rotation.z = -0.12;
      const bead = mesh(new THREE.SphereGeometry(0.0022, 16, 12), plain(0xffffff, 0.8)); wire.add(bead);
      acid.group.position.set(-0.095, 0, 0.02);
      root.add(wire, acid.group);
      return {
        ...base, vessels: [acid], flame: lit, burning: true, drop: V(0, 0.11), focus: V(0, 0.1), width: 0.36, height: 0.25,
        zones: { burner_flame: V(0.004, 0.112, 0.01), acid_beaker: V(-0.095, 0.085, 0.02) },
        draw(l) {
          acid.setLiquid(l.level, clear);
          show(wire, l.x.wire, 0);
          bead.visible = (l.x.tint ?? 0) > 0.3;
          lit.tint(l.color, l.x.tint ?? 0);
        },
      };
    }

    case "filter": {
      const post = clampStand(0.32), ring = new THREE.Group(), f = funnel(), v = new Vessel("beaker"), Y = 0.165;
      post.position.set(-0.1, 0, -0.03);
      const hoop = mesh(new THREE.TorusGeometry(0.029, 0.0026, 10, 40), darkSteel()); hoop.rotation.x = Math.PI / 2;
      ring.add(hoop, rodBetween(V(-0.1, 0, -0.03), V(-0.028, 0, -0.008), 0.003, steel()), mesh(new THREE.BoxGeometry(0.02, 0.018, 0.02), darkSteel(), -0.1, 0, -0.03));
      ring.position.y = Y + 0.03;
      f.position.y = Y;
      const paper = mesh(new THREE.ConeGeometry(0.0325, 0.036, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0xfaf9f4, roughness: 1, side: THREE.DoubleSide }), 0, Y + 0.021, 0);
      paper.rotation.x = Math.PI;
      const residue = mesh(new THREE.ConeGeometry(0.018, 0.02, 32), plain(0xffffff, 1), 0, Y + 0.0145, 0);
      residue.rotation.x = Math.PI;
      root.add(post, ring, f, paper, residue, v.group);
      return {
        ...base, vessels: [v], drop: V(0, Y + 0.06), focus: V(0, 0.115), height: 0.28, pitch: 0.42,
        zones: { stand: V(0, Y + 0.05), in_funnel: V(0.0, Y + 0.02) },
        draw(l) {
          v.setLiquid(l.level, l.color, l.cloud);
          show(f, l.x.funnel); show(paper, l.x.paper);
          residue.visible = (l.x.run ?? 0) > 0.1;
          residue.scale.setScalar(Math.max(0.01, Math.min(1, l.x.run ?? 0)));
          (residue.material as THREE.MeshStandardMaterial).color.copy(l.solidColor);
        },
        tip: V(0, Y - 0.052),
      };
    }

    case "distil": {
      const v = new Vessel("round"), stand = tripod(), b = underGauze(root), Y = 0.113;
      v.group.position.y = Y; root.add(stand, v.group);
      const post = clampStand(0.42); post.position.set(-0.1, 0, -0.035);
      const hold = clampArm(0.106, 0.014); hold.position.set(-0.1, Y + 0.1, -0.035); hold.rotation.y = -0.34;
      root.add(post, hold);
      const col = column(), H = 0.15; col.position.y = Y + 0.122; root.add(col);
      const head = new THREE.Group();   // side arm, condenser and thermometer ride up on the column
      const sideAngle = 1.12;
      head.add(mesh(cyl(0.0095, 0.0095, 0.05, 28, true), glassMaterial(), 0, 0.025, 0, false));
      const dir = V(Math.sin(sideAngle), -Math.cos(sideAngle)), p0 = V(0.008, 0.03);
      const side = rodBetween(p0, p0.clone().addScaledVector(dir, 0.05), 0.0042, glassMaterial(0xe9f6f8, 1.4)); side.castShadow = false; head.add(side);
      const con = condenser(), p1 = p0.clone().addScaledVector(dir, 0.04);
      con.quaternion.setFromUnitVectors(V(0, 1), dir); con.position.copy(p1); head.add(con);
      const end = p1.clone().addScaledVector(dir, 0.24);
      const th = thermometer(); th.group.scale.setScalar(0.8); th.group.position.y = 0.022;
      const bung = mesh(cyl(0.0112, 0.009, 0.014, 24), rubber(0x7a2e22), 0, 0.052, 0);
      head.add(th.group, bung); root.add(head);
      const recv = new Vessel("flask"); root.add(recv.group);
      const post2 = clampStand(0.4), grip = clampArm(0.081, 0.0142); grip.rotation.y = -0.67; post2.add(grip); root.add(post2);
      const water = con.getObjectByName("water") as THREE.Mesh;
      root.position.x = -0.13;
      const spec: BenchSet = {
        ...base, vessels: [v, recv], flame: b.flame, drop: V(-0.13, Y + 0.15), focus: V(0, 0.19), width: 0.56, height: 0.42,
        zones: { flask: V(-0.13, Y + 0.15), side_arm: V(0, 0.25), condenser_end: V(0.12, 0.1), on_flask: V(-0.13, Y + 0.18), column_top: V(-0.13, Y + 0.33) },
        tip: V(0, 0),
        draw(l, _dt, t) {
          fill(v, l);
          const c = l.x.column ?? 0;
          show(col, l.x.column, 0);
          head.position.y = Y + 0.122 + c * H;
          show(con, l.x.cond, 1); show(th.group, l.x.thermo); th.set(l.x.temp ?? 24);
          const e = V(end.x, head.position.y + end.y);
          recv.group.position.set(e.x + 0.004, Math.max(0, e.y - 0.124), 0);
          post2.position.set(e.x - 0.06, 0, -0.05); grip.position.y = recv.group.position.y + 0.104;
          spec.focus.y = 0.19 + c * 0.075; spec.height = 0.42 + c * 0.16;
          show(recv.group, l.x.recv); show(post2, l.x.cond);
          recv.setLiquid(l.x.dist ?? 0, clear);
          (water.material as THREE.MeshPhysicalMaterial).opacity = 0.06 + (l.x.water ?? 0) * (0.2 + Math.sin(t * 5) * 0.02);
          spec.tip!.set(e.x, e.y - 0.002, 0);
        },
      };
      return spec;
    }

    case "rack": {
      const names = script.labels ?? ["A", "B"], n = names.length, gap = 0.052;
      const rack = woodenRack(n, gap); root.add(rack);
      const bath = new Vessel({ inner: [[0, 0], [0.082, 0], [0.086, 0.004], [0.088, 0.075]].map(([x, y]) => new THREE.Vector2(x, y)), wall: 0.002, lip: 0.0025, height: 0.075, fillTop: 0.07 });
      bath.setLiquid(0.9, new THREE.Color("#d8edf5")); root.add(bath.group);
      const mirrors: THREE.Mesh[] = [];
      const vs = names.map((label, i) => {
        const v = new Vessel("tube");
        v.group.position.set((i - (n - 1) / 2) * gap, 0.012, 0);
        const m = mesh(cyl(0.01246, 0.01246, 0.058, 40, true), new THREE.MeshStandardMaterial({ color: 0xe9eef1, metalness: 0.8, roughness: 0.14, envMapIntensity: 2.4, emissive: 0x4c555b, side: THREE.DoubleSide, transparent: true, opacity: 0 }), 0, 0.041, 0, false);
        v.group.add(m); mirrors.push(m);
        const s = tag(label, 0.013); s.position.set(0, 0.17, 0); v.group.add(s);
        root.add(v.group);
        return v;
      });
      const zones: Record<string, THREE.Vector3> = { test_tube: V(0, 0.18), tray: V(0, 0.12) };
      const keys = n === 4 ? ["tube_mg", "tube_zn", "tube_fe", "tube_cu"] : ["tube_a", "tube_b"];
      keys.forEach((k, i) => (zones[k] = V((i - (n - 1) / 2) * gap, 0.175)));
      const b = burner(root, 0, 0.24);
      b.g.visible = false;
      return {
        ...base, vessels: vs, flame: null, drop: V(0, 0.18), zones, focus: V(0, 0.095), width: 0.34, height: 0.22,
        draw(l) {
          vs.forEach((v, i) => { const d = l.tubes[i]; if (d) { fill(v, d); (mirrors[i].material as THREE.MeshStandardMaterial).opacity = d.x.mirror ?? 0; mirrors[i].visible = (d.x.mirror ?? 0) > 0.02; } });
          const h = l.x.bath ?? 0;
          show(bath.group, h, 0); rack.visible = h < 0.5;
        },
      };
    }

    case "longtube": {
      const L = 0.42, Y = 0.13, tube = new THREE.Group();
      const g = mesh(cyl(0.0125, 0.0125, L, 36, true), glassMaterial(), 0, 0, 0, false); g.rotation.z = Math.PI / 2; tube.add(g);
      const scale = canvasTexture(2048, 96, c => {
        c.fillStyle = "#e9dcb6"; c.fillRect(0, 0, 2048, 96); c.fillStyle = c.strokeStyle = "#2b2414"; c.font = "600 30px system-ui"; c.textAlign = "center";
        for (let i = 0; i <= 100; i++) { const x = 14 + (i / 100) * 2020; c.lineWidth = 2; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, i % 10 === 0 ? 44 : i % 5 === 0 ? 32 : 20); c.stroke(); if (i % 10 === 0) c.fillText(String(i), Math.min(2020, Math.max(24, x)), 80); }
      });
      const rule = mesh(new THREE.BoxGeometry(L, 0.02, 0.003), [plain(0xd8c99c), plain(0xd8c99c), plain(0xd8c99c), plain(0xd8c99c), new THREE.MeshStandardMaterial({ map: scale, roughness: 0.6 }), plain(0xd8c99c)] as unknown as THREE.Material, 0, -0.03, 0.006);
      tube.add(rule);
      tube.position.y = Y;
      const plugs = [-1, 1].map(s => { const c = cotton(0.0122); c.position.x = s * (L / 2 - 0.004); tube.add(c); return c; });
      const ringMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0, roughness: 1, side: THREE.DoubleSide, depthWrite: false });
      const smoke = [0, 1, 2].map(i => { const r = mesh(cyl(0.0118, 0.0118, 0.012 + i * 0.012, 32, true), i ? ringMat.clone() : ringMat, -L / 2 + 0.595 * L, 0, 0, false); r.rotation.z = Math.PI / 2; r.renderOrder = 14; tube.add(r); return r; });
      const names = [tag("NH₃", 0.013), tag("HCl", 0.013)]; names.forEach((n, i) => { n.position.set((i ? 1 : -1) * L / 2, 0.034, 0); tube.add(n); });
      for (const s of [-1, 1]) { const st = clampStand(0.2), a = clampArm(0.045, 0.0135); st.position.set(s * 0.13, 0, -0.045); a.position.set(s * 0.13, Y, -0.045); a.rotation.y = -Math.PI / 2; root.add(st, a); }
      root.add(tube);
      return {
        ...base, drop: V(0, Y), focus: V(0, 0.105), width: 0.5, height: 0.2,
        zones: { clamp: V(0, Y + 0.02), left_end: V(-L / 2, Y), right_end: V(L / 2, Y) },
        draw(l) {
          show(tube, l.x.tube);
          plugs[0].visible = names[0].visible = (l.x.left ?? 0) > 0.05; plugs[1].visible = names[1].visible = (l.x.right ?? 0) > 0.05;
          const k = Math.max(0, (l.x.ring ?? 0) - 0.55) / 0.45;
          smoke.forEach((r, i) => { (r.material as THREE.MeshStandardMaterial).opacity = Math.max(0, k * (i ? 0.26 / i : 0.92)); r.visible = k > 0.01; });
        },
      };
    }

    case "chroma": {
      const lanes = script.from?.x?.lanes ? 3 : 1;
      const many = lanes === 3;
      const W = many ? 0.062 : 0.036, H = 0.13;
      const tank = new Vessel("tank"); tank.setLiquid(0.13, new THREE.Color("#dff0f4")); root.add(tank.group);
      tank.group.position.x = 0.0;
      const el = document.createElement("canvas"); el.width = many ? 496 : 288; el.height = 1040;
      const ctx = el.getContext("2d")!, tex = new THREE.CanvasTexture(el); tex.colorSpace = THREE.SRGBColorSpace;
      const paper = new THREE.Group();
      paper.add(mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: tex, roughness: 1, side: THREE.DoubleSide }), 0, H / 2, 0));
      const bar = mesh(cyl(0.0022, 0.0022, 0.1, 12), glassMaterial(0xdff1f5, 2.4), 0, H, 0, false); bar.rotation.z = Math.PI / 2; paper.add(bar);
      root.add(paper);
      let last = "";
      return {
        ...base, vessels: [tank], drop: V(0, 0.2), focus: V(0, 0.115), width: 0.3, height: 0.26,
        zones: { chromatography_paper: V(0, 0.16), lane_1: V(-0.02, 0.146, 0.032), lane_2: V(0, 0.146, 0.032), lane_3: V(0.02, 0.146, 0.032) },
        draw(l) {
          const dip = l.x.dip ?? 0, run = l.x.run ?? 0, key = [l.x.line, l.x.spots, run].map(v => (v ?? 0).toFixed(2)).join();
          paper.position.set(0, 0.008 + (1 - dip) * 0.12, (1 - dip) * 0.03);
          if (key === last) return;
          last = key;
          // 1040 px is 10.4 cm: the pencil line at 1.6 cm, the front 8 cm above it.
          const base = 1040 - 160, px = 100, front = base - run * 800;
          ctx.fillStyle = "#fbfaf4"; ctx.fillRect(0, 0, el.width, 1040);
          if (run > 0.01) { ctx.fillStyle = "rgba(170,200,212,.33)"; ctx.fillRect(0, front, el.width, 1040 - front); ctx.strokeStyle = "rgba(90,130,150,.7)"; ctx.setLineDash([14, 9]); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, front); ctx.lineTo(el.width, front); ctx.stroke(); ctx.setLineDash([]); }
          if ((l.x.line ?? 0) > 0.05) { ctx.strokeStyle = "#5c6166"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(14, base); ctx.lineTo(14 + (el.width - 28) * Math.min(1, l.x.line), base); ctx.stroke(); }
          const spot = (x: number, rf: number, c: string, r = 17) => { const y = base - rf * 8 * px * run, s = 1 + run * 0.5; const g = ctx.createRadialGradient(x, y, 1, x, y, r * s); g.addColorStop(0, c); g.addColorStop(0.65, c); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r * s * 0.85, r * s * 1.1, 0, 0, 7); ctx.fill(); };
          if ((l.x.spots ?? 0) > 0.3) {
            if (many) { const inks: [number, string][][] = [[[0.3, "#2a3f9e"], [0.72, "#a8357f"]], [[0.3, "#2a3f9e"], [0.72, "#a8357f"]], [[0.45, "#1b7f86"], [0.88, "#7a3bb0"]]]; inks.forEach((ink, i) => { const x = el.width * (0.2 + i * 0.3); if (run < 0.05) spot(x, 0, "#232a55"); else ink.forEach(([rf, c]) => spot(x, rf, c)); }); }
            else { const x = el.width / 2; if (run < 0.05) spot(x, 0, "#1b2a6b"); else ([[0.75, "#1f5fd0"], [0.5, "#c42f72"], [0.28, "#e1b01e"]] as [number, string][]).forEach(([rf, c]) => spot(x, rf, c)); }
          }
          if (many) { ctx.fillStyle = "#5c6166"; ctx.font = "600 34px system-ui"; ctx.textAlign = "center"; ["Note", "A", "B"].forEach((s, i) => ctx.fillText(s, el.width * (0.2 + i * 0.3), 1010)); }
          tex.needsUpdate = true;
        },
      };
    }

    case "drain": {
      const steelMat = new THREE.MeshStandardMaterial({ color: 0xc3c9ce, metalness: 0.7, roughness: 0.32, side: THREE.DoubleSide });
      const bowl = new Vessel({ inner: [[0.012, 0], [0.06, 0.004], [0.105, 0.016], [0.122, 0.04], [0.126, 0.085]].map(([x, y]) => new THREE.Vector2(x, y)), wall: 0.002, lip: 0.004, height: 0.085, fillTop: 0.075 }, steelMat);
      root.add(bowl.group, mesh(cyl(0.0125, 0.0125, 0.004, 28), plain(0x0b0d0e, 0.8), 0, 0.001, 0), mesh(new THREE.TorusGeometry(0.0135, 0.002, 10, 32).rotateX(Math.PI / 2), steel(), 0, 0.003, 0));
      const gunk = mesh(new THREE.IcosahedronGeometry(0.017, 2).scale(1, 0.28, 1), plain(0x3d3223, 1), 0, 0.003, 0); root.add(gunk);
      const foam = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), glassMaterial(0xffffff, 1.5), 420); foam.renderOrder = 18; root.add(foam);
      const froth = mesh(new THREE.CylinderGeometry(1, 1, 1, 48), new THREE.MeshStandardMaterial({ color: 0xf6f8f7, roughness: 1, transparent: true, opacity: 0.8, depthWrite: false }), 0, 0, 0, false); froth.renderOrder = 17; root.add(froth);
      const lid = mesh(new THREE.LatheGeometry([[0, 0.012], [0.03, 0.01], [0.05, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 40), rubber(0x2b3136)); root.add(lid);
      const m = new THREE.Matrix4();
      return {
        ...base, vessels: [bowl], drop: V(0, 0.13), focus: V(0, 0.045), width: 0.34, height: 0.2, pitch: 0.72,
        zones: { drain: V(0, 0.11) },
        draw(l, _dt, t) {
          bowl.setLiquid(l.level, l.color, 0.15);
          show(gunk, l.x.block, 0); gunk.scale.setScalar(Math.max(0.01, l.x.block ?? 0));
          const f = l.x.foam ?? 0, y = l.level > 0.01 ? bowl.surfaceY : 0.01, R = bowl.radiusAt(y) * 0.95;
          foam.count = Math.round(420 * Math.min(1, f));
          froth.visible = f > 0.03; (froth.material as THREE.Material).opacity = Math.min(0.8, f * 1.3); froth.scale.set(R * 0.985, 0.0004 + f * 0.009, R * 0.985); froth.position.y = y + f * 0.0045;
          for (let i = 0; i < foam.count; i++) { const a = i * 2.39996, q = R * Math.sqrt(i / 420), s = (0.0024 + (((i * 37) % 17) / 17) ** 2 * 0.0075) * (0.82 + Math.sin(t * 2.4 + i) * 0.18); m.makeScale(s, s, s).setPosition(Math.cos(a) * q, y + f * 0.011 * (1 + 0.35 * (1 - i / 420)) + Math.sin(t * 1.7 + i * 3) * 0.0015, Math.sin(a) * q); foam.setMatrixAt(i, m); }
          foam.instanceMatrix.needsUpdate = true;
          show(lid, l.x.cover, 0); lid.position.y = y + 0.012;
        },
      };
    }

    case "litmus": {
      // What each household sample does to blue and to red litmus.
      const samples: [string, string, number, number][] = [["Battery water", "#eef3f3", 0xd9556a, 0xd9556a], ["Soap solution", "#dfe9ee", 0x4a63c0, 0x4a63c0], ["Rain water", "#eaf5fa", 0xa8587f, 0xd9556a], ["Bleach", "#f3f2cf", 0xd6d9e8, 0xe9ecf4]];
      const gap = 0.092, red = new THREE.Color(0xd9556a), blue = new THREE.Color(0x4a63c0);
      const all = samples.map(([label, c, b1, r1], i) => {
        const g = new THREE.Group(), v = new Vessel("smallBeaker"); v.setLiquid(0.55, new THREE.Color(c), i === 1 ? 0.25 : 0.05); g.add(v.group);
        const strips = [b1, r1].map((after, k) => {
          const s = new THREE.Group(), wet = plain(0xffffff, 0.8);
          s.add(mesh(new THREE.BoxGeometry(0.008, 0.034, 0.0008), plain(k ? red : blue, 0.95), 0, 0.045, 0), mesh(new THREE.BoxGeometry(0.008, 0.028, 0.0009), wet, 0, 0.014, 0));
          s.position.set(k ? 0.011 : -0.011, 0, 0.002); s.rotation.z = k ? -0.16 : 0.16; g.add(s);
          return { s, wet, before: k ? red : blue, after: new THREE.Color(after) };
        });
        const n = tag(label, 0.015); n.position.set(0, 0.106, 0); g.add(n);
        g.position.x = (i - 1.5) * gap; root.add(g);
        return { g, v, strips };
      });
      let time = 0;
      return {
        ...base, vessels: all.map(a => a.v), drop: V(0, 0.12), focus: V(0, 0.045), width: 0.44, height: 0.18, zones: { tray: V(0, 0.12) },
        draw(l, dt) {
          const dip = l.x.dip ?? 0, focus = l.x.focus ?? 0;
          time += dip > 0.8 ? dt : 0;
          all.forEach((a, i) => {
            const near = dip > 0.8 ? Math.max(0, 1 - Math.abs(i - focus)) : 0;
            a.g.position.z = near * 0.05; a.g.scale.setScalar(1 + near * 0.28);
            const seen = i < Math.round(focus) ? 1 : near > 0.6 ? Math.min(1, time / 2.4) : 0;
            for (const s of a.strips) { s.s.position.y = 0.05 - Math.min(1, dip) * 0.036; s.wet.color.copy(s.before).lerp(s.after, seen); }
          });
        },
      };
    }

    case "separating": {
      const v = new Vessel("separating"), post = clampStand(0.36), Y = 0.1;
      post.position.set(-0.1, 0, -0.03);
      const hoop = mesh(new THREE.TorusGeometry(0.028, 0.0026, 10, 40).rotateX(Math.PI / 2), darkSteel(), 0, Y + 0.063, 0);
      root.add(post, hoop, rodBetween(V(-0.1, Y + 0.063, -0.03), V(-0.026, Y + 0.063, -0.008), 0.003, steel()));
      const hold = new THREE.Group(); hold.add(v.group); hold.position.y = Y; root.add(hold);
      const upper = new Vessel("separating", new THREE.MeshBasicMaterial({ visible: false })); v.group.add(upper.group);
      const stop = mesh(cyl(0.012, 0.0095, 0.018, 28), glassMaterial(0xe9f6f8, 2.6), 0, 0.146, 0, false); v.group.add(stop);
      const tapKey = mesh(new THREE.BoxGeometry(0.026, 0.005, 0.005), plain(0x1f6fc4, 0.4), 0, 0.008, 0.006); v.group.add(tapKey);
      const amber = new THREE.Color("#f0cf7a"), mix = new THREE.Color();
      return {
        ...base, vessels: [v], hands: { shake: { node: hold, grip: { pose: "wrap", at: V(0, 0.127, 0), r: 0.0125 } } }, drop: V(0, Y + 0.17), focus: V(0, 0.17), height: 0.34, zones: { separating_funnel: V(0, Y + 0.17) },
        draw(l, _dt, t) {
          const up = l.x.upper ?? 0, shake = l.x.shaking ?? 0;
          v.setLiquid(l.level, mix.copy(l.color), shake * 0.6);
          upper.floor = v.surfaceY;
          upper.setLiquid(up > 0.03 ? l.level + up * 0.38 : 0, amber, shake * 0.6);
          stop.visible = up > 0.6;
          hold.rotation.z = Math.sin(t * 13) * 0.2 * shake; hold.position.x = Math.sin(t * 13) * 0.012 * shake;
          if (shake > 0.2) { v.bump(Math.cos(t * 13) * 0.4); upper.bump(Math.cos(t * 13) * 0.4); }
          upper.tick(1 / 60);
        },
      };
    }

    case "volumetric": {
      const v = new Vessel("volumetric");
      const line = mesh(new THREE.TorusGeometry(0.0086, 0.0004, 6, 36).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, 0.1412, 0, false); line.renderOrder = GLASS_ORDER + 2;
      const t = canvasTexture(256, 128, c => { c.fillStyle = "rgba(245,250,252,.95)"; c.font = "600 52px system-ui"; c.textAlign = "center"; c.fillText(script.labels?.[0] ?? "250 cm³", 128, 58); c.font = "500 30px system-ui"; c.fillText("20 °C", 128, 102); });
      const print = new THREE.Mesh(new THREE.PlaneGeometry(0.034, 0.017), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); print.position.set(0, 0.034, 0.0355); print.renderOrder = GLASS_ORDER + 2;
      v.group.add(line, print); root.add(v.group);
      return { ...base, vessels: [v], drop: V(0, 0.2), focus: V(0, 0.095), height: 0.24, width: 0.3, zones: { volumetric_flask: V(0, 0.2), conc_hcl: V(0, 0.2) }, draw(l) { fill(v, l); } };
    }

    case "bod": {
      const v = new Vessel("bottle"); v.group.scale.setScalar(1.25); root.add(v.group);
      const stop = mesh(cyl(0.012, 0.009, 0.02, 28), glassMaterial(0xe9f6f8, 2.6), 0, 0.108, 0, false); v.group.add(stop);
      return { ...base, vessels: [v], drop: V(0, 0.16), focus: V(0, 0.075), height: 0.2, width: 0.32, zones: { first: V(-0.05, 0.17), second: V(0.05, 0.17) }, draw(l) { fill(v, l); stop.visible = l.level > 0.9 && l.cloud < 0.02; } };
    }
  }
}

export const titrant = new THREE.Color("#eef6fa");
const clear = new THREE.Color("#eef6fa");
