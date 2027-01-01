/**
 * What each textbook experiment looks like on the 3D bench, step by step.
 *
 * Presentation only. The server still judges every move (FR-02.5): this file says how
 * the bench looks before a step and after the server has said the step is done. A step
 * with no entry falls back to `fallbackScript`, so a new experiment works at once.
 */
import type { Step } from "@/lib/api";

export type SetName =
  | "gear" | "tube" | "beaker" | "flask" | "evap" | "filter" | "distil" | "rack" | "longtube" | "syringe"
  | "chroma" | "drain" | "litmus" | "separating" | "volumetric" | "bod" | "capillary" | "sublime" | "flametest";
export type SolidKind = "powder" | "crystals" | "granules" | "chips" | "cubes" | "metal";

export interface Look {
  level?: number; color?: string; cloud?: number;
  solid?: number; solidColor?: string; solidKind?: SolidKind;
  bubbles?: number; steam?: number;
  /** Numbers that only one set understands: burner, tilt, temp, gas, ring, front… */
  x?: Record<string, number>;
  /** The rack: one look per tube. */
  tubes?: Look[];
}
export type Effect = "pop" | "relight" | "putout" | "milky" | "bleach" | "red" | "blue" | "decolour" | "catch";

export interface StepScript {
  set: SetName;
  /** The bench at the start; left out, it carries on from the step before. */
  from?: Look;
  /** The bench once the step is done. */
  to?: Look;
  /** Colour of what is poured by the measuring tool or run from the burette. */
  pour?: string;
  effect?: Effect;
  /** Names over the tubes of a rack. */
  labels?: string[];
  /** For add_until: the colour when the student goes well past the end. */
  over?: string;
  /** The change plays by itself as the step opens, because the step is about its result. */
  auto?: boolean;
  /** Seconds of reaction to watch after the right move. */
  watch?: number;
}

const CLEAR = "#eef6fa", BLUE = "#1f7fdc", PINK = "#ea3a90", PALE_PINK = "#f6b3d2", PURPLE = "#7b1fa2", PALE_PURPLE = "#d79be6",
  IRON2 = "#d3e8cd", BROMINE = "#d67d22", IODINE = "#8a3a10", WHITE = "#f7f8f7", HYDRATED = "#1a63cf", STRAW = "#f3e07a";

const gear: StepScript = { set: "gear" };
/** Filtering, then evaporating: the same bench in five experiments. */
const filtering = (color: string, residue: string): StepScript =>
  ({ set: "filter", from: { level: 0, color, solidColor: residue, x: { funnel: 0, paper: 0, run: 0 } }, to: { level: 0.55, x: { funnel: 1, paper: 1, run: 1 } }, watch: 3.4 });
const evaporating = (color: string, crystals: string): StepScript =>
  ({ set: "evap", from: { level: 0.85, color, x: { burner: 1 } }, to: { level: 0.28, steam: 0.25, solid: 0.1, solidKind: "crystals", solidColor: crystals } });
/** One fresh portion of a sample, one reagent, one result. */
const portion = (from: string, to: Look, effect?: Effect): StepScript =>
  ({ set: "tube", from: { level: 0.34, color: from, x: { burner: 0 } }, to: { level: 0.52, ...to }, effect, watch: 3 });

const S: Record<string, StepScript[]> = {
  "p9-hydrated-copper-sulphate": [
    gear,
    { set: "tube", from: { x: { show: 0, burner: 1 } }, to: { x: { show: 1 } } },
    { set: "tube", from: { x: { show: 1, burner: 1 } }, to: { solid: 0.55, solidKind: "crystals", solidColor: HYDRATED } },
    { set: "tube", from: { solid: 0.55, solidKind: "crystals", solidColor: HYDRATED, x: { show: 1, burner: 1, tilt: 1 } }, to: { solidColor: WHITE, steam: 0.7, x: { dew: 1 } } },
    { set: "tube", to: { steam: 0.15 } },
    { set: "tube", to: { steam: 0, x: { tilt: 0, dew: 0.3 } } },
    { set: "tube", from: { solid: 0.5, solidKind: "powder", solidColor: WHITE, x: { show: 1, burner: 0, tilt: 0 } }, to: { solidColor: HYDRATED, steam: 0.3 }, pour: CLEAR, watch: 3 },
    { set: "tube" },
  ],
  "p9-litmus-household": [
    gear,
    { set: "litmus", from: { x: { dip: 0, focus: 0 } }, to: { x: { dip: 1 } } },
    { set: "litmus", from: { x: { dip: 1, focus: 0 } } },
    { set: "litmus", from: { x: { dip: 1, focus: 1 } } },
    { set: "litmus", from: { x: { dip: 1, focus: 2 } } },
    { set: "litmus", from: { x: { dip: 1, focus: 3 } } },
  ],
  "p9-zinc-acid-hydrogen": [
    gear,
    { set: "tube", from: { x: { burner: 1 } }, to: { solid: 0.3, solidKind: "granules", solidColor: "#a9b2b8" } },
    { set: "tube", from: { solid: 0.3, solidKind: "granules", solidColor: "#a9b2b8", x: { burner: 1 } }, to: { level: 0.36, color: CLEAR, bubbles: 0.35 }, pour: CLEAR, watch: 2.6 },
    { set: "tube", to: { bubbles: 1, steam: 0.1 } },
    { set: "tube", to: { bubbles: 0.8 }, effect: "pop", watch: 2.6 },
    { set: "tube" },
  ],
  "p9-unblock-drain": [
    gear,
    { set: "drain", from: { x: { block: 1 } }, to: { level: 0.35, color: "#e9eef0" }, pour: "#eef1f1" },
    { set: "drain", to: { level: 0.5, x: { foam: 0.35 } } },
    { set: "drain", to: { level: 0.55, x: { foam: 1 } }, pour: "#f2ead0", watch: 3 },
    { set: "drain" },
    { set: "drain", to: { x: { foam: 0.15, cover: 1 } } },
    { set: "drain", from: { level: 0.45, color: "#e3e6e2", x: { block: 0.6, foam: 0.1, cover: 0 } }, to: { level: 0, steam: 0.9, x: { block: 0, foam: 0 } }, watch: 3 },
    { set: "drain", to: { steam: 0.2 } },
  ],
  "p10-diffusion-hcl-nh3": [
    gear,
    { set: "longtube", from: { x: { tube: 0 } }, to: { x: { tube: 1 } } },
    { set: "longtube", to: { x: { left: 1, right: 1, ring: 1 } }, watch: 5 },
    { set: "longtube" },
    { set: "longtube" },
  ],
  "p10-rate-concentration": [
    gear,
    { set: "syringe", from: { x: { flask: 0, syringe: 0 } }, to: { x: { flask: 1, syringe: 1 } } },
    { set: "syringe", from: { x: { flask: 1, syringe: 1 } }, to: { solid: 0.4, solidKind: "chips", solidColor: "#dcd6c8" } },
    { set: "syringe", to: { level: 0.4, color: CLEAR, bubbles: 0.5, x: { gas: 28 } }, pour: CLEAR, watch: 3.6 },
    { set: "syringe" },
    { set: "syringe", from: { level: 0, solid: 0.4, solidKind: "chips", solidColor: "#dcd6c8", x: { flask: 1, syringe: 1, gas: 0 } }, to: { level: 0.4, color: CLEAR, bubbles: 1, x: { gas: 52 } }, pour: CLEAR, watch: 3.6 },
    { set: "syringe" },
    { set: "syringe" },
  ],
  "p10-sodium-sulphate-crystals": [
    gear,
    { set: "flask", to: { level: 0.45, color: CLEAR }, pour: CLEAR },
    { set: "flask", to: { color: PINK } },
    { set: "flask", from: { level: 0.45, color: PINK, x: { burette: 1 } }, to: { level: 0.66, color: CLEAR }, pour: CLEAR },
    { set: "flask", from: { level: 0.3, color: CLEAR }, to: { level: 0.66 } },
    evaporating(CLEAR, WHITE),
    { set: "evap" },
    { set: "evap", from: { level: 0.28, color: CLEAR, solid: 0.1, solidKind: "crystals", solidColor: WHITE }, to: { level: 0, steam: 0, solid: 0.95 } },
  ],
  "p10-zinc-sulphate-crystals": [
    gear,
    { set: "beaker", from: { x: { tripod: 1 } }, to: { level: 0.38, color: CLEAR }, pour: CLEAR },
    { set: "beaker", to: { steam: 0.35 } },
    { set: "beaker", from: { level: 0.38, color: CLEAR, steam: 0.15, x: { tripod: 1, rod: 1 } }, to: { solid: 0.25, solidKind: "granules", solidColor: "#a9b2b8", bubbles: 0.12 } },
    filtering(CLEAR, "#8e979c"),
    evaporating(CLEAR, WHITE),
    { set: "evap", to: { level: 0.08, steam: 0, solid: 0.9 } },
  ],
  "f9-identify-gases": [
    gear,
    { set: "tube", effect: "milky", from: { x: { gas: 1 } }, watch: 3 },
    { set: "tube", effect: "pop", from: { x: { gas: 1 } }, watch: 2.4 },
    { set: "tube", effect: "relight", from: { x: { gas: 1 } }, watch: 3 },
    { set: "tube", effect: "blue", from: { x: { gas: 1 } }, watch: 3 },
    { set: "tube", effect: "bleach", from: { x: { gas: 2 } }, watch: 3.6 },
    { set: "tube", effect: "decolour", from: { x: { gas: 1 } }, watch: 3 },
    { set: "tube", from: { level: 0.4, color: "#f4f6f5", cloud: 0.9 } },
  ],
  "f9-test-for-water": [
    gear,
    { set: "tube", to: { solid: 0.5, solidKind: "powder", solidColor: WHITE } },
    { set: "tube", from: { solid: 0.5, solidKind: "powder", solidColor: WHITE }, to: { solidColor: HYDRATED, steam: 0.2 }, pour: CLEAR, watch: 3 },
    { set: "tube" },
  ],
  "f9-oxidising-reducing-agents": [
    gear,
    { set: "tube", to: { level: 0.36, color: IRON2 }, pour: IRON2 },
    { set: "tube", to: { level: 0.62 } },
    { set: "tube", to: { level: 0.66, color: "#f4efd6" }, effect: "decolour", watch: 3 },
    { set: "tube" },
    { set: "tube", from: { level: 0.36, color: CLEAR }, to: { level: 0.55, color: IODINE }, watch: 3 },
    { set: "tube" },
  ],
  "f10-calcium-chloride": [
    gear,
    { set: "beaker", to: { level: 0.38, color: CLEAR }, pour: CLEAR },
    { set: "beaker", from: { level: 0.38, color: CLEAR, x: { rod: 1 } }, to: { solid: 0.3, solidKind: "powder", solidColor: WHITE, bubbles: 0.08 } },
    filtering(CLEAR, WHITE),
    evaporating(CLEAR, WHITE),
    { set: "evap" },
  ],
  "f10-bromine-water-test": [
    gear,
    { set: "rack", labels: ["A", "B"], from: { tubes: [{}, {}] }, to: { tubes: [{ level: 0.3, color: BROMINE }, { level: 0.3, color: BROMINE }] }, pour: BROMINE },
    { set: "rack", labels: ["A", "B"], from: { tubes: [{ level: 0.3, color: BROMINE }, { level: 0.3, color: BROMINE }] }, to: { tubes: [{ level: 0.42, color: "#f5f3e4", cloud: 0.12 }, { level: 0.36, color: BROMINE, solid: 0.12, solidKind: "chips", solidColor: "#f3dc85" }] }, watch: 3.4 },
    { set: "rack", labels: ["A", "B"] },
  ],
  "f10-acetic-acid-reactions": [
    gear,
    { set: "beaker", to: { solid: 0.06, solidKind: "chips", solidColor: "#c9ced1" } },
    { set: "beaker", from: { solid: 0.06, solidKind: "chips", solidColor: "#c9ced1" }, to: { level: 0.12, color: "#f4efda", bubbles: 1, steam: 0.3 }, pour: "#f2ead0", watch: 3 },
    { set: "beaker" },
    { set: "beaker", from: {}, to: { level: 0.25, color: "#f4efda", solid: 0.08, solidKind: "powder", solidColor: WHITE, bubbles: 1 }, watch: 3 },
    { set: "beaker" },
  ],
  "f9-saturated-sugar-solution": [
    gear,
    { set: "beaker", from: { x: { tripod: 1 } }, to: { level: 0.6, color: CLEAR }, pour: CLEAR },
    { set: "beaker", from: { level: 0.6, color: CLEAR, x: { tripod: 1, rod: 1 } }, to: { level: 0.68, solid: 0.14, solidKind: "powder", solidColor: "#fbfaf4" } },
    { set: "beaker" },
    { set: "beaker", to: { solid: 0, steam: 0.4, color: "#f5f0dd" } },
    { set: "beaker", to: { steam: 0.15 } },
  ],
  "f9-water-melting-point": [
    gear,
    { set: "beaker", from: { x: { tripod: 1 } }, to: { solid: 0.95, solidKind: "cubes", solidColor: "#e6f4fb" } },
    { set: "beaker", to: { x: { thermo: 1, temp: -4 } } },
    { set: "beaker", from: { solid: 0.95, solidKind: "cubes", solidColor: "#e6f4fb", x: { tripod: 1, thermo: 1, temp: -4 } }, to: { solid: 0.62, level: 0.3, color: CLEAR, x: { temp: 0 } } },
    { set: "beaker" },
    { set: "beaker" },
  ],
  "f9-water-boiling-point": [
    gear,
    { set: "beaker", from: { level: 0.6, color: CLEAR, x: { tripod: 1, show: 0, temp: 24 } }, to: { x: { show: 1 } } },
    { set: "beaker", to: { x: { thermo: 1 } } },
    { set: "beaker", to: { x: { rod: 1 } } },
    { set: "beaker", to: { bubbles: 1, steam: 1, x: { temp: 100 } } },
    { set: "beaker" },
  ],
  "f10-dilute-hcl": [
    gear,
    { set: "volumetric" },
    { set: "volumetric", to: { level: 0.35, color: CLEAR } },
    { set: "volumetric" },
    { set: "volumetric", from: { level: 0.3, color: CLEAR }, to: { level: 0.94 }, pour: CLEAR },
  ],
  "f10-standardise-hcl": [
    gear,
    { set: "flask", from: { x: { show: 0, burette: 0, stand: 1 } }, to: { x: { show: 1, burette: 1 } } },
    { set: "flask", to: { level: 0.3, color: CLEAR }, pour: CLEAR },
    { set: "flask", to: { color: PINK } },
    { set: "flask", to: { level: 0.42, color: CLEAR }, pour: CLEAR },
    { set: "flask" },
  ],
  "f10-sodium-chloride-titration": [
    gear,
    { set: "flask", from: { x: { burette: 1 } }, to: { level: 0.4, color: CLEAR }, pour: CLEAR },
    { set: "flask" },
    { set: "flask", to: { level: 0.64, color: PALE_PINK }, over: PINK, pour: CLEAR },
    evaporating(CLEAR, WHITE),
    { set: "evap" },
  ],
  "f10-copper-sulphate-from-cuo": [
    gear,
    { set: "beaker", from: { x: { tripod: 1 } }, to: { level: 0.4, color: CLEAR }, pour: CLEAR },
    { set: "beaker", from: { level: 0.4, color: CLEAR, x: { tripod: 1, rod: 1 } }, to: { color: BLUE, solid: 0.2, solidKind: "powder", solidColor: "#141414" } },
    filtering(BLUE, "#1a1a1a"),
    evaporating(BLUE, HYDRATED),
    { set: "evap", to: { level: 0.1, steam: 0, solid: 0.85 } },
  ],
  "f10-metal-reactivity": [
    gear,
    { set: "rack", labels: ["Mg", "Zn", "Fe", "Cu"], from: { tubes: [{}, {}, {}, {}] } },
    { set: "rack", labels: ["Mg", "Zn", "Fe", "Cu"], from: { tubes: [{}, {}, {}, {}] }, to: { tubes: metals(0) } },
    { set: "rack", labels: ["Mg", "Zn", "Fe", "Cu"], from: { tubes: metals(1) } },
    { set: "rack", labels: ["Mg", "Zn", "Fe", "Cu"], from: { tubes: metals(1) } },
    { set: "rack", labels: ["Mg", "Zn", "Fe", "Cu"], from: { tubes: metals(1) } },
  ],
  "p11-separate-salt-sand": [
    gear,
    { set: "beaker", from: { solid: 0.4, solidKind: "powder", solidColor: "#d9c08c" }, to: { level: 0.55, color: "#eef2ef", solid: 0.28, solidColor: "#b99a61", x: { rod: 1 } }, watch: 3 },
    filtering(CLEAR, "#b99a61"),
    { set: "filter" },
    evaporating(CLEAR, WHITE),
    { set: "evap", to: { level: 0.05, steam: 0, solid: 0.9 } },
  ],
  "p11-simple-distillation": [
    gear,
    { set: "distil", from: { x: { cond: 0, recv: 0 } }, to: { level: 0.7, color: "#dff0ea" }, pour: "#dff0ea" },
    { set: "distil", to: { solid: 0.1, solidKind: "chips", solidColor: "#efece4" } },
    { set: "distil", to: { x: { cond: 1, recv: 1 } } },
    { set: "distil", to: { x: { water: 1 } } },
    { set: "distil", to: { bubbles: 0.9, steam: 0.4, x: { temp: 100, dist: 0.35, drip: 1 } } },
    { set: "distil", to: { x: { dist: 0.5 } } },
    { set: "distil" },
  ],
  "p11-fractional-distillation": [
    gear,
    { set: "distil", from: { x: { column: 0, thermo: 0, cond: 1, recv: 1, water: 1 } }, to: { x: { column: 1, thermo: 1 } } },
    { set: "distil", to: { level: 0.7, color: CLEAR, solid: 0.08, solidKind: "chips", solidColor: "#efece4" } },
    { set: "distil", to: { bubbles: 0.8, steam: 0.4, x: { temp: 78, dist: 0.3, drip: 1 } } },
    { set: "distil", to: { x: { dist: 0.45 } } },
    { set: "distil", to: { x: { dist: 0.05 } } },
    { set: "distil", from: { level: 0.4, color: CLEAR, bubbles: 1, steam: 0.4, solid: 0.08, solidKind: "chips", solidColor: "#efece4", x: { column: 1, thermo: 1, cond: 1, recv: 1, water: 1, temp: 100, dist: 0.2, drip: 1 } } },
  ],
  "p11-paper-chromatography": [
    gear,
    { set: "chroma", from: { x: { dip: 0 } }, to: { x: { line: 1, spots: 1 } } },
    { set: "chroma", to: { x: { dip: 1 } } },
    { set: "chroma", from: { x: { line: 1, spots: 1, dip: 1, run: 0 } }, to: { x: { run: 1 } }, auto: true },
    { set: "chroma", from: { x: { line: 1, spots: 1, dip: 1, run: 1 } } },
    { set: "chroma" },
  ],
  "p11-standardise-naoh-game": [
    gear,
    { set: "flask", from: { x: { burette: 1 } } },
    { set: "flask", to: { level: 0.3, color: CLEAR }, pour: CLEAR },
    { set: "flask", to: { color: PINK } },
    { set: "flask", to: { level: 0.42, color: CLEAR }, pour: CLEAR },
    { set: "flask" },
    { set: "flask" },
  ],
  "p11-acid-radicals": [
    gear,
    portion(CLEAR, { bubbles: 1 }), { set: "tube" },
    portion(CLEAR, { cloud: 0.95, color: "#f6f7f7", solid: 0.25, solidKind: "powder", solidColor: "#f4f4f2" }), { set: "tube" },
    portion(CLEAR, { cloud: 1, color: "#ffffff", solid: 0.35, solidKind: "powder", solidColor: "#ffffff" }), { set: "tube" },
    { set: "tube", from: { level: 0.4, color: CLEAR, x: { burner: 1 } }, to: { solid: 0.12, solidKind: "powder", solidColor: "#aab0b4", bubbles: 0.7, steam: 0.4 }, effect: "blue", watch: 3.2 }, { set: "tube" },
  ],
  "p11-basic-radicals": [
    gear,
    portion("#e8c25c", { cloud: 0.9, color: "#b5541c", solid: 0.3, solidKind: "powder", solidColor: "#9c4212" }), { set: "tube" },
    portion("#5fb2ea", { cloud: 0.85, color: "#8ec9ee", solid: 0.3, solidKind: "powder", solidColor: "#74b6e6" }), { set: "tube" },
    portion("#5c8f86", { cloud: 0.8, color: "#6d9f78", solid: 0.25, solidKind: "powder", solidColor: "#5b8c64" }), { set: "tube" },
    portion(CLEAR, { cloud: 0.8, color: "#f3f5f5", solid: 0.25, solidKind: "powder", solidColor: "#f1f3f3" }), { set: "tube" },
    portion(CLEAR, { steam: 0.3, bubbles: 0.15 }, "blue"), { set: "tube" },
    portion(CLEAR, { cloud: 0.12, color: "#f3f5f5" }), { set: "tube" },
  ],
  "f11-aspirin-synthesis": [
    gear,
    { set: "flask", from: { solid: 0.2, solidKind: "powder", solidColor: WHITE } },
    { set: "flask", to: { level: 0.25, color: CLEAR } },
    { set: "flask", to: { level: 0.28, solid: 0, steam: 0.15 }, pour: CLEAR },
    { set: "flask", from: { level: 0.28, color: CLEAR, x: { ice: 1, rod: 1 } }, to: { solid: 0.55, solidKind: "crystals", solidColor: WHITE } },
    filtering(CLEAR, "#ffffff"),
    { set: "filter" },
  ],
  "f12-oxidising-reducing-agents": [
    gear,
    { set: "tube", to: { level: 0.36, color: IRON2 }, pour: IRON2 },
    { set: "tube", to: { level: 0.6 } },
    { set: "tube", to: { level: 0.68, color: PALE_PURPLE }, over: PURPLE, pour: PURPLE },
    { set: "tube" }, { set: "tube" },
  ],
  "f12-dissolved-oxygen": [
    gear,
    { set: "bod", to: { level: 0.95, color: "#e6f3f6" } },
    { set: "bod", from: { level: 0.9, color: "#e6f3f6" }, to: { color: "#a9712f", cloud: 0.85, solid: 0.3, solidKind: "powder", solidColor: "#7a4a1a" }, watch: 3.4 },
    { set: "bod", to: { color: "#c98a1d", cloud: 0, solid: 0 } },
    { set: "flask", from: { level: 0.55, color: "#c98a1d", x: { burette: 1 } }, to: { level: 0.58, color: STRAW }, pour: CLEAR },
    { set: "flask", from: { level: 0.58, color: "#1b3f9c", x: { burette: 1 } }, to: { level: 0.6, color: CLEAR }, pour: CLEAR },
    { set: "flask" },
  ],
  "f12-partition-coefficient": [
    gear,
    { set: "separating", to: { level: 0.5, color: "#d5ecf7" }, pour: "#d5ecf7" },
    { set: "separating", to: { x: { upper: 1 } }, pour: "#f3dd9a" },
    { set: "separating", to: { x: { shake: 1 } } },
    { set: "flask", from: { level: 0.4, color: "#f3cf2e", x: { burette: 1 } }, to: { level: 0.5, color: "#ef8a2c" }, over: "#e2431e", pour: CLEAR },
    { set: "flask" }, { set: "flask" },
  ],
  "f12-iron-tablet-titration": [
    gear,
    { set: "flask", from: { x: { burette: 1 } }, to: { level: 0.4, color: IRON2 }, pour: IRON2 },
    { set: "flask" },
    { set: "flask", to: { level: 0.52, color: PALE_PURPLE }, over: PURPLE, pour: PURPLE },
  ],
  "f12-forensic-ink": [
    gear,
    { set: "chroma", from: { x: { dip: 0, lanes: 1 } }, to: { x: { line: 1 } } },
    { set: "chroma", from: { x: { dip: 0, lanes: 1, line: 1 } }, to: { x: { spots: 1 } } },
    { set: "chroma", from: { x: { dip: 1, lanes: 1, line: 1, spots: 1, run: 0 } }, to: { x: { run: 1 } } },
    { set: "chroma" },
  ],
  "p12-aldehyde-ketone-tests": [
    gear,
    { set: "rack", labels: ["X", "Y"], from: { tubes: [{ level: 0.3, color: CLEAR }, { level: 0.3, color: CLEAR }] }, to: { tubes: [{ level: 0.45, color: "#ee8a1a", cloud: 0.8 }, { level: 0.45, color: "#f0951f", cloud: 0.8 }] }, watch: 3 },
    { set: "rack", labels: ["X", "Y"], from: { tubes: [{ level: 0.3, color: CLEAR }, { level: 0.3, color: CLEAR }] }, to: { tubes: [{ level: 0.45 }, { level: 0.45 }] } },
    { set: "rack", labels: ["X", "Y"], from: { x: { bath: 1 }, tubes: [{ level: 0.45, color: CLEAR }, { level: 0.45, color: CLEAR }] }, to: { steam: 0.3, tubes: [{ x: { mirror: 1 } }, {}] } },
    { set: "rack", labels: ["X", "Y"], from: { tubes: [{ level: 0.45, color: CLEAR, x: { mirror: 1 } }, { level: 0.45, color: CLEAR }] } },
    { set: "rack", labels: ["X", "Y"], from: { tubes: [{ level: 0.3, color: CLEAR }, { level: 0.3, color: CLEAR }] }, to: { tubes: [{ level: 0.45, color: "#b4391c", cloud: 0.85, solid: 0.25, solidKind: "powder", solidColor: "#9c2c14" }, { level: 0.45, color: "#1e63d8" }] }, watch: 3.4 },
    { set: "rack", labels: ["X", "Y"] },
  ],
  // ── the boards' practical list ──
  "n9-naphthalene-melting-point": [
    gear,
    { set: "capillary", to: { x: { fill: 1 } } },
    { set: "beaker", from: { level: 0.72, color: CLEAR, x: { tripod: 1, thermo: 0, cap: 0, temp: 24 } }, to: { x: { thermo: 1, cap: 1 } } },
    { set: "beaker", to: { steam: 0.2, x: { temp: 80, melt: 1 } } },
    { set: "beaker", to: { steam: 0.1 } },
    { set: "beaker" },
  ],
  "n9-ethanol-boiling-point": [
    gear,
    { set: "tube", from: { x: { burner: 0 } }, to: { level: 0.14, color: "#f6ecc4" }, pour: "#f6ecc4" },
    { set: "beaker", from: { level: 0.72, color: CLEAR, x: { tripod: 1, thermo: 1, temp: 24, fusion: 0, invert: 0 } }, to: { x: { fusion: 1 } } },
    { set: "beaker", to: { x: { invert: 1 } } },
    { set: "beaker", to: { steam: 0.15, x: { temp: 78, stream: 1 } }, watch: 3 },
    { set: "beaker", to: { steam: 0.05, x: { stream: 0, enter: 1 } }, auto: true },
    { set: "beaker" },
  ],
  "n9-naphthalene-sublimation": [
    gear,
    { set: "sublime", from: { solid: 0.55, solidKind: "powder", solidColor: "#e6d9bd" } },
    { set: "sublime", to: { x: { funnel: 1, plug: 1 } } },
    { set: "sublime", to: { solid: 0.42, solidColor: "#c9aa70", x: { crystals: 1, fog: 1 } }, watch: 2.4 },
    { set: "sublime", to: { x: { fog: 0.25 } } },
    { set: "sublime", to: { x: { fog: 0, funnel: 0, plug: 0 } } },
  ],
  "n9-ammonium-chloride-sublimation": [
    gear,
    { set: "tube", from: { x: { burner: 1 } }, to: { solid: 0.3, solidKind: "powder", solidColor: "#ffffff" } },
    { set: "tube", from: { solid: 0.3, solidKind: "powder", solidColor: "#ffffff", x: { burner: 1 } }, to: { x: { plug: 1 } } },
    { set: "tube", to: { solid: 0.08, x: { frost: 1, haze: 1 } }, watch: 2.4 },
    { set: "tube", to: { x: { haze: 0.2 } } },
    { set: "tube", to: { x: { haze: 0 } } },
  ],
  "n9-alcohol-water-distillation": [
    gear,
    { set: "distil", from: { level: 0, x: { column: 1, thermo: 1, cond: 0, recv: 0 } } },
    { set: "distil", to: { level: 0.5, color: CLEAR }, pour: CLEAR },
    { set: "distil", to: { solid: 0.1, solidKind: "chips", solidColor: "#efece4" } },
    { set: "distil", to: { x: { cond: 1, recv: 1, water: 1 } } },
    { set: "distil", to: { bubbles: 0.8, steam: 0, x: { temp: 78, dist: 0.25, drip: 1 } }, watch: 2.4 },
    { set: "distil", to: { level: 0.38, x: { dist: 0.35 } } },
    { set: "distil", to: { bubbles: 0, x: { temp: 92, drip: 0 } }, auto: true },
  ],
  "n9-sodium-carbonate-solution": [
    gear,
    { set: "beaker", from: {} },
    { set: "beaker", from: {}, to: { solid: 0.08, solidKind: "powder", solidColor: WHITE } },
    { set: "beaker", from: { solid: 0.08, solidKind: "powder", solidColor: WHITE, x: { rod: 1 } }, to: { level: 0.28, color: CLEAR, solid: 0, x: { stir: 1 } }, watch: 2.6 },
    { set: "volumetric", labels: ["100 cm³"], from: { level: 0 }, to: { level: 0.4, color: CLEAR } },
    { set: "volumetric", labels: ["100 cm³"], from: { level: 0.4, color: CLEAR }, to: { level: 0.94 }, pour: CLEAR },
    { set: "volumetric", labels: ["100 cm³"] },
  ],
  "n10-flame-test": [
    gear,
    { set: "flametest", from: { color: "#ffffff", x: { wire: 0, tint: 0 } }, to: { x: { wire: 1 } } },
    { set: "flametest", to: { level: 0.35 } },
    { set: "flametest", from: { level: 0.35, color: "#ffb000", x: { wire: 1, tint: 0 } }, to: { x: { tint: 1 } }, auto: true },
    { set: "flametest", from: { level: 0.35, color: "#cfa6ff", x: { wire: 1, tint: 0 } }, to: { x: { tint: 1 } }, auto: true },
    { set: "flametest", from: { level: 0.35, color: "#e2391b", x: { wire: 1, tint: 0 } }, to: { x: { tint: 1 } }, auto: true },
    { set: "flametest", from: { level: 0.35, color: "#b9f07c", x: { wire: 1, tint: 0 } }, to: { x: { tint: 1 } }, auto: true },
    { set: "flametest", from: { level: 0.35, color: "#0cc4c4", x: { wire: 1, tint: 0 } }, to: { x: { tint: 1 } }, auto: true },
    { set: "flametest", from: { level: 0.35, color: "#e2391b", x: { wire: 1, tint: 0 } }, to: { x: { tint: 1 } }, auto: true },
  ],
  "n10-sodium-carbonate-molarity": [
    gear,
    { set: "flask", from: { x: { show: 0, burette: 0, stand: 1 } }, to: { x: { show: 1, burette: 1 } } },
    { set: "flask", to: { level: 0.24, color: CLEAR }, pour: CLEAR },
    { set: "flask", to: { color: "#f3d24b" } },
    { set: "flask", to: { level: 0.44, color: "#ef8a2c" }, over: "#e2431e", pour: CLEAR },
    { set: "flask" },
    { set: "flask" },
  ],
};

function metals(acid: number): Look[] {
  const c = ["#d9dde0", "#9aa7b0", "#5d6266", "#b8663a"], fizz = [1, 0.5, 0.16, 0];
  return c.map((solidColor, i) => ({ solid: 0.8, solidKind: "metal" as const, solidColor, level: acid * 0.45, color: i === 2 && acid ? "#eaf3e4" : CLEAR, bubbles: acid * fizz[i] }));
}

/** A sensible bench for a step nobody has staged yet. */
function fallbackScript(step: Step): StepScript {
  const target = String(step.config.target ?? "");
  const words = `${target} ${step.title} ${step.instruction_text}`.toLowerCase();
  if (step.kind === "gear") return gear;
  const set: SetName = step.kind === "add_until" || /flask|titrat|burette/.test(words) ? "flask"
    : /tube/.test(words) ? "tube" : /evaporat/.test(words) ? "evap" : /filter|funnel/.test(words) ? "filter" : "beaker";
  const heat = step.kind === "heat";
  return {
    set, from: { level: 0.4, color: CLEAR, x: { tripod: heat ? 1 : 0, burner: heat ? 1 : 0, burette: step.kind === "add_until" ? 1 : 0, funnel: 1, paper: 1 } },
    to: heat ? { bubbles: 0.6, steam: 0.6 } : { level: 0.55 }, pour: CLEAR,
  };
}

/** The bench an experiment spends most of its steps at. */
export function mainSet(slug: string): SetName | null {
  const count = new Map<SetName, number>();
  for (const s of S[slug] ?? []) if (s.set !== "gear") count.set(s.set, (count.get(s.set) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export interface Stage { set: SetName; start: Look; end: Look; script: StepScript }

/** The bench at the start and end of step `index`, carrying on from earlier steps. */
export function stageFor(slug: string, steps: Step[], index: number): Stage {
  let before: Look = {};
  let set: SetName | null = null;
  let stage: Stage | null = null;
  for (let i = 0; i <= index && i < steps.length; i++) {
    const script = S[slug]?.[steps[i].step_order - 1] ?? fallbackScript(steps[i]);
    const start = script.from ? script.from : set === script.set ? before : {};
    const end = mergeLook(start, script.to ?? {});
    stage = { set: script.set, start, end, script };
    before = end;
    set = script.set;
  }
  return stage!;
}

export function mergeLook(a: Look, b: Look): Look {
  return {
    ...a, ...b, x: { ...a.x, ...b.x },
    tubes: b.tubes ? b.tubes.map((t, i) => mergeLook(a.tubes?.[i] ?? {}, t)) : a.tubes,
  };
}

/** What a measured amount is measured with; "none" when the answer is a calculation. */
export type Tool = "cylinder" | "dropper" | "balance" | "none";

export function toolFor(step: Step): Tool {
  if (step.kind !== "measure") return "none";
  const u = step.config.unit ?? "";
  const calculated = /use m₁|find |calculate|how much do you need|÷/i.test(step.instruction_text);
  return calculated ? "none" : u === "drops" ? "dropper" : u === "g" ? "balance" : /cm|mL/.test(u) && !/\//.test(u) ? "cylinder" : "none";
}
