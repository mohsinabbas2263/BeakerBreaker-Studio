import * as THREE from "three";
import { item } from "@/lib/labItems";
import {
  bottle, canvasTexture, castIron, cyl, darkSteel, glassMaterial, graduations, mesh, plain, porcelain, rubber, steel,
  thermometer, Vessel, type SolidKind,
} from "./kit";

/** How an item is used on the bench; decides the hand movement and the sound. */
export type Use = "pour" | "tip" | "touch" | "fit" | "wear";
export interface Prop { group: THREE.Group; use: Use; height: number; color: string; spout: number; tip?: THREE.Object3D }

type Liquid = [formula: string, colour?: string, hazard?: string, amber?: boolean];
const LIQUIDS: Record<string, Liquid> = {
  water: ["H₂O"], distilled_water: ["H₂O"], lime_water: ["Ca(OH)₂", "#f1f7f7"], naoh: ["NaOH", undefined, "Corrosive"],
  dilute_hcl: ["HCl (dil.)", undefined, "Irritant"], conc_hcl: ["HCl (conc.)", "#f3f3df", "Corrosive", true],
  dilute_h2so4: ["H₂SO₄ (dil.)", undefined, "Irritant"], h2o2: ["H₂O₂", undefined, "Oxidising", true],
  acidified_kmno4: ["KMnO₄ / H⁺", "#6d1b8f", "Oxidising"], kmno4: ["KMnO₄", "#6d1b8f", "Oxidising"],
  vegetable_oil: ["Oil", "#dcb62c"], ethanol_water: ["C₂H₅OH + H₂O", undefined, "Flammable"],
  silver_nitrate: ["AgNO₃", undefined, "Corrosive", true], barium_nitrate: ["Ba(NO₃)₂", undefined, "Harmful"],
  aqueous_ammonia: ["NH₃ (aq)", undefined, "Irritant"], acetic_anhydride: ["(CH₃CO)₂O", undefined, "Corrosive"],
  mnso4: ["MnSO₄", "#f6dbe0"], alkaline_iodide_azide: ["KI / NaN₃ / NaOH", undefined, "Toxic"], dnph: ["2,4-DNPH", "#e2761b", "Harmful"],
  fehling_solution: ["Fehling's", "#1c55c8", "Irritant"], tollens_reagent: ["[Ag(NH₃)₂]⁺", undefined, "Corrosive", true],
  methyl_orange: ["Methyl orange", "#ef6c1a"], phenolphthalein: ["Phenolphthalein", "#f3f8fa", "Flammable"], starch: ["Starch", "#eef0ea"],
  vinegar: ["CH₃COOH", "#efe3bd"], baking_soda_solution: ["NaHCO₃"], caustic_cleaner: ["NaOH drain cleaner", "#eceec9", "Corrosive"],
  boiling_water: ["H₂O at 100 °C", undefined, "Hot"], sea_water: ["Sea water", "#d3ebe4"],
};
const SOLIDS: Record<string, [string, SolidKind]> = {
  anhydrous_cuso4: ["#f3f4f2", "powder"], hydrated_cuso4: ["#1a63cf", "crystals"], sodium_chloride: ["#ffffff", "powder"],
  sodium_carbonate: ["#f7f7f4", "powder"], copper: ["#b8663a", "granules"], zinc: ["#a4aeb5", "granules"], limestone: ["#d9d3c4", "chips"],
  sand: ["#cfb27a", "powder"], butter: ["#f1d777", "chips"], aluminium_powder: ["#b8bdc1", "powder"], sugar: ["#fdfcf7", "powder"],
  copper_oxide: ["#151515", "powder"], boiling_chips: ["#efece4", "chips"], ice_cubes: ["#e3f3fb", "cubes"],
  naphthalene: ["#fbfbfd", "crystals"], ammonium_chloride: ["#fdfdfb", "powder"],
  magnesium: ["#dfe3e6", "metal"], iron: ["#5d6266", "metal"],
};
const INKS: Record<string, string> = { ink_sample: "#1b2a6b", ink_crime_scene: "#20264f", ink_suspect_a: "#1c2f7d", ink_suspect_b: "#4a1d6e" };

/** Builds the real object behind an item id. Unknown ids become a labelled reagent bottle. */
export function makeProp(id: string): Prop {
  const g = new THREE.Group();
  const done = (use: Use, height: number, color = "#eef6fa", spout = 0.0115, tip?: THREE.Object3D): Prop => ({ group: g, use, height, color, spout, tip });

  const solid = SOLIDS[id];
  if (solid) {
    const v = new Vessel(id === "ice_cubes" ? "smallBeaker" : "watch");
    if (id === "ice_cubes") v.setSolid(0.8, new THREE.Color(solid[0]), "cubes");
    else g.add(...heap(solid[0], solid[1]));
    g.add(v.group);
    g.add(card(item(id).label, 0.034));
    return done("tip", id === "ice_cubes" ? 0.06 : 0.016, solid[0], 0.026);
  }

  const vessel = (name: ConstructorParameters<typeof Vessel>[0], h: number) => { g.add(new Vessel(name).group); return done("fit", h); };
  switch (id) {
    case "goggles": return goggles(g), done("wear", 0.05);
    case "coat": return coat(g), done("wear", 0.05);
    case "gloves": return gloves(g), done("wear", 0.05);
    case "sandals": return sandals(g), done("wear", 0.03);
    case "snack": return snack(g), done("wear", 0.03);
    case "beaker": return vessel("beaker", 0.095);
    case "test_tube": case "conical_flask": case "flask": case "volumetric_flask":
      return vessel(id === "test_tube" ? "tube" : id === "volumetric_flask" ? "volumetric" : "flask", 0.12);
    case "evaporating_dish": g.add(new Vessel("dish", porcelain()).group); return done("fit", 0.03);
    case "burette": case "graduated_pipette": case "pipette": case "glass_tube": {
      const r = id === "glass_tube" ? 0.009 : 0.0052, L = 0.2;
      const t = mesh(cyl(r, r, L, 28, true), glassMaterial(), 0, L / 2, 0, false);
      g.add(t);
      if (id !== "glass_tube") {
        g.add(graduations({ radius: r + 0.0003, y0: 0.03, y1: 0.18, min: 0, max: id === "burette" ? 50 : 10, major: id === "burette" ? 10 : 1, minor: id === "burette" ? 2 : 0.2, topDown: true, segment: 2.4 }));
        g.add(mesh(cyl(0.0014, 0.0024, 0.03, 16), glassMaterial(0xe9f6f8, 1.6), 0, -0.012, 0, false));
      }
      const lay = new THREE.Group();
      lay.add(...g.children);
      lay.rotation.z = Math.PI / 2;
      lay.position.set(0.1, r + 0.002, 0);
      g.add(lay);
      g.scale.setScalar(0.62);
      return done("fit", 0.03);
    }
    case "gas_syringe": {
      const s = new THREE.Group();
      s.add(mesh(cyl(0.014, 0.014, 0.1, 32, true), glassMaterial(), 0, 0, 0, false), mesh(cyl(0.0128, 0.0128, 0.09, 32), glassMaterial(0xcfdde2, 2.2), 0, 0.05, 0));
      s.add(mesh(cyl(0.019, 0.019, 0.003, 32), glassMaterial(0xcfdde2, 2.4), 0, 0.096, 0));
      s.rotation.z = -Math.PI / 2;
      s.position.set(-0.03, 0.016, 0);
      g.add(s);
      return done("fit", 0.04);
    }
    case "funnel": g.add(funnel()); g.children[0].position.y = 0.052; return done("fit", 0.095);
    case "separating_funnel": return vessel("separating", 0.14);
    case "filter_paper": {
      const p = mesh(cyl(0.032, 0.032, 0.0006, 48), plain(0xf6f5f0, 1), 0, 0.001, 0);
      const fold = mesh(new THREE.CircleGeometry(0.032, 24, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: THREE.DoubleSide }), 0, 0.002, 0);
      fold.rotation.set(-Math.PI / 2 + 0.5, 0, 0.4);
      g.add(p, fold);
      return done("fit", 0.02);
    }
    case "condenser": { const c = condenser(); c.scale.setScalar(0.62); c.rotation.z = Math.PI / 2; c.position.set(0.062, 0.016, 0); g.add(c); return done("fit", 0.04); }
    case "fractionating_column": { const c = column(); c.scale.setScalar(0.75); g.add(c); return done("fit", 0.13); }
    case "thermometer": { const t = thermometer(); t.set(24); t.group.rotation.z = Math.PI / 2; t.group.position.set(0.07, 0.005, 0); t.group.scale.setScalar(0.62); g.add(t.group); return done("fit", 0.02); }
    case "glass_rod": { const r = mesh(new THREE.CapsuleGeometry(0.0027, 0.14, 6, 14), glassMaterial(0xdff1f5, 2.4), 0, 0.004, 0); r.rotation.z = Math.PI / 2; g.add(r); return done("touch", 0.02); }
    case "tweezers": {
      for (const s of [-1, 1]) { const b = mesh(new THREE.BoxGeometry(0.11, 0.0012, 0.006), steel(), 0, 0.004, s * 0.0045); b.rotation.y = s * 0.075; g.add(b); }
      return done("touch", 0.02);
    }
    case "pencil": {
      const p = new THREE.Group();
      p.add(mesh(cyl(0.0036, 0.0036, 0.12, 6), plain(0x1d5c4a, 0.45), 0, 0.075, 0), mesh(cyl(0.0036, 0.0004, 0.014, 6), plain(0xd9b27c), 0, 0.008, 0), mesh(cyl(0.0012, 0.0002, 0.004, 8), plain(0x222222), 0, 0.0025, 0));
      p.rotation.z = Math.PI / 2; p.position.set(0.065, 0.004, 0);
      g.add(p);
      return done("touch", 0.02);
    }
    case "sandpaper": {
      const t = canvasTexture(128, 128, c => { c.fillStyle = "#8a5a38"; c.fillRect(0, 0, 128, 128); for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${Math.random() > 0.5 ? "255,220,180" : "30,14,4"},.28)`; c.fillRect(Math.random() * 128, Math.random() * 128, 1.4, 1.4); } });
      g.add(mesh(new THREE.BoxGeometry(0.062, 0.002, 0.045), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }), 0, 0.002, 0));
      return done("touch", 0.02);
    }
    case "glowing_splint": case "burning_splint": {
      const s = new THREE.Group();
      s.add(mesh(new THREE.BoxGeometry(0.11, 0.002, 0.0045), plain(0xd8b683, 0.9), 0.055, 0, 0), mesh(new THREE.BoxGeometry(0.016, 0.0021, 0.0046), plain(0x1a1512, 1), 0.004, 0, 0));
      const ember = mesh(new THREE.SphereGeometry(0.0026, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.75, 0.12) }), -0.003, 0, 0, false);
      ember.name = "ember";
      s.add(ember);
      s.rotation.z = -0.32; s.position.set(-0.045, 0.048, 0);
      const holder = mesh(new THREE.BoxGeometry(0.02, 0.022, 0.018), castIron(), 0.035, 0.011, 0);
      holder.name = "holder";
      g.add(s, holder);
      return done("touch", 0.06, "#eef6fa", 0, ember);
    }
    case "cotton_plug": g.add(cotton(0.012)); g.children[0].position.y = 0.012; g.add(card("Cotton wool", 0.03)); return done("fit", 0.03);
    case "rubber_stopper": g.add(mesh(cyl(0.013, 0.0105, 0.022, 32), rubber(0x7a2e22), 0, 0.011, 0), card("Tight stopper", 0.03)); return done("fit", 0.03);
    case "platinum_wire": g.add(testWire()); g.children[0].position.set(-0.05, 0.005, 0); g.add(card("Platinum wire", 0.024)); return done("touch", 0.02);
    case "cotton_nh3": case "cotton_hcl": g.add(cotton(0.011)); g.children[0].position.y = 0.012; g.add(card(id === "cotton_nh3" ? "NH₃" : "HCl", 0.03)); return done("fit", 0.03);
  }
  if (id.includes("litmus")) {
    const c = id.includes("red") ? 0xd9556a : 0x4a63c0;
    for (let i = 0; i < 3; i++) { const s = mesh(new THREE.BoxGeometry(0.052, 0.0006, 0.009), plain(c, 0.95), i * 0.003, 0.001 + i * 0.0008, (i - 1) * 0.012); s.rotation.y = (i - 1) * 0.12; s.name = "strip"; g.add(s); }
    g.add(card(item(id).label, 0.03));
    return done("touch", 0.02);
  }
  if (INKS[id]) {
    if (id === "ink_sample") { g.add(bottle("Ink", "Ink", { liquid: INKS[id], level: 0.6 })); return done("pour", 0.12, INKS[id]); }
    const pen = new THREE.Group();
    pen.add(mesh(cyl(0.0052, 0.0052, 0.1, 24), plain(INKS[id], 0.3), 0, 0.06, 0), mesh(cyl(0.0056, 0.0056, 0.036, 24), plain(0x14171a, 0.3), 0, 0.106, 0), mesh(cyl(0.0052, 0.0012, 0.012, 20), steel(), 0, 0.006, 0));
    pen.rotation.z = Math.PI / 2; pen.position.set(0.06, 0.006, 0);
    g.add(pen, card(item(id).label, 0.028));
    return done("touch", 0.02, INKS[id]);
  }
  const l = LIQUIDS[id];
  g.add(bottle(item(id).label, l?.[0] ?? item(id).label, { liquid: l?.[1], hazard: l?.[2], amber: l?.[3] }));
  return done("pour", 0.12, l?.[1] ?? "#eef6fa");
}

/** A small folded name card in front of a sample, as on a real bench. */
function card(text: string, z: number): THREE.Mesh {
  const t = canvasTexture(320, 96, c => {
    c.fillStyle = "#fbfaf5"; c.fillRect(0, 0, 320, 96); c.fillStyle = "#1b2730"; c.textAlign = "center"; c.textBaseline = "middle";
    let s = 42; do { c.font = `600 ${s}px system-ui, sans-serif`; s -= 2; } while (c.measureText(text).width > 298 && s > 14);
    c.fillText(text, 160, 50);
  });
  const m = mesh(new THREE.PlaneGeometry(0.05, 0.015), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide }), 0, 0.0075, z);
  m.rotation.x = -0.35;
  return m;
}

function heap(color: string, kind: SolidKind): THREE.Object3D[] {
  if (kind === "powder") {
    const pts = [[0.021, 0.002], [0.018, 0.0055], [0.012, 0.0095], [0.005, 0.0125], [0, 0.013]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.LatheGeometry(pts, 40), a = g.attributes.position;
    for (let i = 0; i < a.count; i++) a.setY(i, a.getY(i) + Math.sin(a.getX(i) * 900) * Math.cos(a.getZ(i) * 760) * 0.0005);
    g.computeVertexNormals();
    return [mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide }))];
  }
  const metal = kind === "granules" || kind === "metal";
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: kind === "crystals" ? 0.12 : metal ? 0.35 : 0.85, metalness: metal ? 0.9 : 0, clearcoat: kind === "crystals" ? 1 : 0, flatShading: true });
  if (kind === "metal") {
    return [0, 1].map(i => { const s = mesh(new THREE.BoxGeometry(0.036, 0.0012, 0.007), m, 0, 0.006 + i * 0.002, i * 0.006 - 0.003); s.rotation.set(0.05, 0.3 - i * 0.7, 0.03); return s; });
  }
  const geo = kind === "crystals" ? new THREE.OctahedronGeometry(1).scale(0.8, 1.2, 0.6) : new THREE.IcosahedronGeometry(1, 0).scale(1, 0.75, 0.9);
  const size = kind === "chips" ? 0.0062 : 0.0036, n = kind === "chips" ? 9 : 26;
  return Array.from({ length: n }, (_, i) => {
    const a = i * 2.4, r = 0.017 * Math.sqrt(i / n), o = mesh(geo, m, Math.cos(a) * r, 0.005 + (1 - r / 0.018) * 0.007, Math.sin(a) * r);
    o.scale.setScalar(size * (0.7 + ((i * 37) % 10) / 16)); o.rotation.set(i, i * 2.1, i * 0.7);
    return o;
  });
}

export function cotton(r: number): THREE.Mesh {
  const g = new THREE.IcosahedronGeometry(r, 4), a = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i);
    const n = Math.sin(v.x * 900 + 2) * Math.sin(v.y * 820) * Math.sin(v.z * 870 + 1);
    v.multiplyScalar(1 + n * 0.13);
    a.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return mesh(g, plain(0xfbfbf8, 1));
}

/** A thin wire with a small loop, set in a glass handle; the loop is at the origin. */
export function testWire(): THREE.Group {
  const g = new THREE.Group(), pt = new THREE.MeshStandardMaterial({ color: 0xd9dde0, metalness: 1, roughness: 0.25 });
  const wire = mesh(cyl(0.0007, 0.0007, 0.045, 10), pt, 0.0255, 0, 0); wire.rotation.z = Math.PI / 2;
  const handle = mesh(new THREE.CapsuleGeometry(0.0028, 0.055, 6, 14), glassMaterial(0xdff1f5, 2.4), 0.075, 0, 0, false); handle.rotation.z = Math.PI / 2;
  g.add(mesh(new THREE.TorusGeometry(0.0028, 0.0007, 8, 20), pt), wire, handle);
  return g;
}

export function funnel(): THREE.Group {
  const g = new THREE.Group();
  const pts = [[0.0032, -0.05], [0.0036, 0], [0.034, 0.036], [0.0345, 0.04], [0.0352, 0.0405], [0.0352, 0.036], [0.005, 0], [0.0045, -0.05]].map(([x, y]) => new THREE.Vector2(x, y));
  const m = mesh(new THREE.LatheGeometry(pts, 48), glassMaterial(), 0, 0, 0, false);
  m.renderOrder = 20;
  g.add(m);
  return g;
}

/** A Liebig condenser along +y, water jacket and all. */
export function condenser(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(cyl(0.0042, 0.0042, 0.24, 24, true), glassMaterial(), 0, 0.12, 0, false));
  const jacket = [[0.0046, 0.03], [0.0125, 0.042], [0.0125, 0.198], [0.0046, 0.21]].map(([x, y]) => new THREE.Vector2(x, y));
  const j = mesh(new THREE.LatheGeometry(jacket, 36), glassMaterial(), 0, 0, 0, false);
  j.renderOrder = 21;
  g.add(j);
  const water = mesh(cyl(0.0118, 0.0118, 0.154, 32), new THREE.MeshPhysicalMaterial({ color: 0x9fd8ee, transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false }), 0, 0.12, 0, false);
  water.name = "water";
  water.renderOrder = 12;
  g.add(water);
  for (const y of [0.055, 0.185]) { const n = mesh(cyl(0.003, 0.003, 0.02, 16, true), glassMaterial(0xe9f6f8, 1.4), 0.021, y, 0, false); n.rotation.z = Math.PI / 2; g.add(n); }
  return g;
}

export function column(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(cyl(0.0095, 0.0095, 0.15, 32, true), glassMaterial(), 0, 0.075, 0, false));
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0026, 12, 10), glassMaterial(0xe9f6f8, 2.2), 170);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 170; i++) { const a = i * 2.4, r = 0.0066 * Math.sqrt(((i * 53) % 100) / 100); beads.setMatrixAt(i, m.makeTranslation(Math.cos(a) * r, 0.012 + (i / 170) * 0.125, Math.sin(a) * r)); }
  beads.renderOrder = 19;
  g.add(beads);
  return g;
}

// ── what the student wears, or should not ─────────────────────────────────────

function goggles(g: THREE.Group) {
  const frame = new THREE.Shape();
  frame.moveTo(-0.045, -0.012); frame.bezierCurveTo(-0.045, -0.026, -0.012, -0.03, -0.007, -0.012); frame.bezierCurveTo(-0.004, -0.004, 0.004, -0.004, 0.007, -0.012);
  frame.bezierCurveTo(0.012, -0.03, 0.045, -0.026, 0.045, -0.012); frame.bezierCurveTo(0.05, 0.02, 0.04, 0.024, 0, 0.024); frame.bezierCurveTo(-0.04, 0.024, -0.05, 0.02, -0.045, -0.012);
  const lens = new THREE.Mesh(new THREE.ExtrudeGeometry(frame, { depth: 0.001, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, curveSegments: 24 }), glassMaterial(0xcfefff, 3.4));
  const pts = frame.getSpacedPoints(80).map(p => new THREE.Vector3(p.x, p.y, 0));
  pts.pop();
  const rim = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, 0.0034, 10, true), rubber(0x2a3a44));
  const skirt = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p.x * 0.98, p.y * 0.98, -0.011)), true), 160, 0.0056, 10, true), rubber(0x38505d));
  const strap = new THREE.CatmullRomCurve3([[-0.046, 0.004, -0.008], [-0.06, 0, -0.04], [-0.02, -0.012, -0.066], [0.03, -0.014, -0.064], [0.06, 0, -0.04], [0.046, 0.004, -0.008]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const band = mesh(new THREE.TubeGeometry(strap, 60, 0.0045, 8), rubber(0x15191c));
  band.scale.y = 1.5;
  const all = new THREE.Group();
  all.add(lens, rim, skirt, band);
  all.rotation.x = -0.22; all.position.y = 0.032;
  g.add(all);
}

function coat(g: THREE.Group) {
  const cloth = new THREE.MeshStandardMaterial({ color: 0xf5f6f7, roughness: 0.95 });
  for (let i = 0; i < 4; i++) {
    const b = new THREE.BoxGeometry(0.105 - i * 0.003, 0.0085, 0.078 - i * 0.002, 24, 2, 18), a = b.attributes.position;
    for (let k = 0; k < a.count; k++) { const x = a.getX(k), z = a.getZ(k); a.setY(k, a.getY(k) + Math.sin(x * 60 + i) * 0.0011 + Math.cos(z * 85 + i * 2) * 0.0009 - (Math.abs(x) > 0.045 ? 0.0016 : 0)); }
    b.computeVertexNormals();
    g.add(mesh(b, cloth, 0, 0.005 + i * 0.0084, i * 0.001));
  }
  for (const s of [-1, 1]) {
    const lap = new THREE.Shape();
    lap.moveTo(0, 0.03); lap.lineTo(s * 0.02, 0.034); lap.lineTo(s * 0.024, 0.006); lap.lineTo(s * 0.001, -0.022);
    const l = mesh(new THREE.ExtrudeGeometry(lap, { depth: 0.0014, bevelEnabled: true, bevelSize: 0.0008, bevelThickness: 0.0006 }), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide }), 0, 0.0355, 0);
    l.rotation.x = -Math.PI / 2;
    g.add(l);
  }
  for (let i = 0; i < 2; i++) g.add(mesh(cyl(0.0022, 0.0022, 0.0012, 16), plain(0x9aa6ae, 0.4), 0, 0.0365, 0.028 + i * 0.007));
}

function gloves(g: THREE.Group) {
  const t = canvasTexture(320, 160, c => { c.fillStyle = "#eef3f7"; c.fillRect(0, 0, 320, 160); c.fillStyle = "#2a63b8"; c.fillRect(0, 104, 320, 56); c.fillStyle = "#16324f"; c.font = "700 46px system-ui"; c.textAlign = "center"; c.fillText("NITRILE", 160, 60); c.fillStyle = "#fff"; c.font = "600 28px system-ui"; c.fillText("GLOVES · 100", 160, 142); });
  const side = plain(0xe8eef3, 0.8), front = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.042, 0.05), [side, side, side, side, front, side]));
  g.children[0].position.y = 0.021; g.children[0].castShadow = true;
  const blue = plain(0x3b7bd6, 0.55);
  for (let i = 0; i < 4; i++) { const f = mesh(new THREE.CapsuleGeometry(0.0042, 0.018, 6, 12), blue, -0.012 + i * 0.008, 0.052 + (i % 2) * 0.003, (i % 3) * 0.003); f.rotation.z = (i - 1.5) * -0.22; g.add(f); }
  g.add(mesh(new THREE.SphereGeometry(0.013, 20, 12).scale(1.4, 0.6, 0.8), blue, 0, 0.042, 0));
}

function sandals(g: THREE.Group) {
  for (const s of [-1, 1]) {
    const sole = new THREE.Shape();
    sole.moveTo(-0.012, -0.045); sole.bezierCurveTo(-0.02, -0.015, -0.024, 0.02, -0.014, 0.044); sole.bezierCurveTo(-0.004, 0.056, 0.014, 0.05, 0.018, 0.034); sole.bezierCurveTo(0.02, 0.005, 0.012, -0.02, 0.013, -0.045); sole.bezierCurveTo(0.008, -0.056, -0.008, -0.056, -0.012, -0.045);
    const m = mesh(new THREE.ExtrudeGeometry(sole, { depth: 0.007, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, curveSegments: 20 }), plain(0x6b4327, 0.85), s * 0.026, 0.002, 0);
    m.rotation.x = -Math.PI / 2; m.scale.x = s; m.scale.multiplyScalar(0.8);
    (m.material as THREE.Material).side = THREE.DoubleSide;
    g.add(m);
    for (const z of [-0.012, 0.016]) g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.026 - 0.014, 0.008, z), new THREE.Vector3(s * 0.026, 0.021, z - 0.004), new THREE.Vector3(s * 0.026 + 0.014, 0.008, z)]), 16, 0.0028, 8), plain(0x2d1c10, 0.7)));
  }
}

function snack(g: THREE.Group) {
  g.add(mesh(new THREE.LatheGeometry([[0, 0.001], [0.022, 0.001], [0.036, 0.007], [0.037, 0.0085], [0.022, 0.003], [0, 0.003]].map(([x, y]) => new THREE.Vector2(x, y)), 40), porcelain()));
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Group();
    b.add(mesh(new THREE.CapsuleGeometry(0.0135, 0.001, 8, 28).scale(1, 0.26, 1), plain(0xc58a4a, 0.95)));
    for (let k = 0; k < 7; k++) b.add(mesh(new THREE.SphereGeometry(0.0018, 8, 6), plain(0x3a1d0e, 0.6), Math.cos(k * 2.4) * 0.0095 * Math.sqrt(k / 7), 0.0034, Math.sin(k * 2.4) * 0.0095 * Math.sqrt(k / 7)));
    b.position.set([-0.012, 0.012, 0][i], 0.007 + (i === 2 ? 0.006 : 0), [0.004, 0.006, -0.006][i]);
    b.rotation.set(0.1, i, 0.08 * (i - 1));
    g.add(b);
  }
}
