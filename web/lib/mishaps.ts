/**
 * What really happens when a student makes a wrong move (FR-03.4, FR-03.7).
 *
 * Presentation only. The server has already judged the move (FR-02.5); this file says how
 * the bench looks afterwards and puts it into one sentence. The reason why the move was
 * wrong is the server's own line, stored with the step, so all of this works with the AI
 * service down (NFR-06).
 *
 * Two rules for a new entry:
 *  1. Only what these substances really do. Most wrong reagents do nothing you can see, and
 *     then the bench shows exactly that. No smoke or bang is added to make a point.
 *  2. A move that would hurt someone, or that a hand cannot undo, is stopped before it
 *     happens: it has no entry, the hand turns back, and the line explains the danger.
 */
import type { Step } from "@/lib/api";
import type { Look } from "./labScripts";

/** putout: a flame goes out. flare: it burns brighter. burn: the thing itself catches fire. bleach: damp litmus turns white. */
export type MishapEffect = "putout" | "flare" | "burn" | "bleach" | "milky";

export interface Mishap {
  /** One sentence: what can be seen. */
  seen: string;
  /** How the bench looks once it has happened, on top of how it looked before. */
  look?: Look;
  /** What it settles to, when it changes in two stages (a solid that then dissolves). */
  then?: Look;
  effect?: MishapEffect;
  /** Held in place instead of tipped in. */
  touch?: boolean;
  /** Heating: colour of the drops or grains that fly out of the glass. */
  spit?: string;
  /** Seconds the change itself takes. How long it stays on the bench is set in world.ts. */
  watch?: number;
}

const CLEAR = "#eef6fa", WHITE = "#f7f8f7", SAND = "#b99a61", GREEN = "#6d9f78", DARK_GREEN = "#5b8c64", ACID_RED = "#e2431e", ALKALI_YELLOW = "#f3c83a", PINK = "#ea3a90";

const solid = (solidColor: string, seen: string, n = 0.4, solidKind: Look["solidKind"] = "powder"): Mishap => ({ seen, look: { solid: n, solidKind, solidColor } });
/** Poured in, and nothing to see but a little more liquid. */
const nothing = (seen: string, level = 0.5): Mishap => ({ seen, look: { level } });
const dissolves = (seen: string, level?: number): Mishap => ({ seen, look: { solid: 0.12, solidKind: "powder", solidColor: WHITE, level }, then: { solid: 0 }, watch: 3.2 });
const both = (look: Look): Look => ({ tubes: [look, look] });

const METHYL_IN_ALKALI: Mishap = { seen: "The liquid turns yellow, not pink.", look: { color: ALKALI_YELLOW } };
const WATER_ONLY: Mishap = { seen: "The liquid stays colourless." };
const IRON_II_HYDROXIDE: Mishap = { seen: "A muddy green solid forms at once: iron(II) hydroxide.", look: { level: 0.6, cloud: 0.85, color: GREEN, solid: 0.28, solidKind: "powder", solidColor: DARK_GREEN }, watch: 3 };
const SPLINT_QUIET = "The splint does not relight, and there is no pop.";

/** Wrong items, by experiment, step number and item. */
const ITEMS: Record<string, Record<number, Record<string, Mishap>>> = {
  "p9-hydrated-copper-sulphate": { 3: {
    anhydrous_cuso4: solid(WHITE, "A white powder lies in the tube. It has no water left to lose.", 0.5),
    sodium_chloride: solid(WHITE, "White grains lie in the tube. Salt holds no water, so heat would not change it.", 0.5),
  } },
  "p9-litmus-household": { 2: { red_litmus: { seen: "The red strip stays red in acid, so it shows nothing.", touch: true } } },
  "p9-zinc-acid-hydrogen": {
    2: { copper: solid("#b8663a", "Copper lies in the tube. In dilute acid it would not give one bubble.", 0.3, "granules") },
    5: { glowing_splint: { seen: SPLINT_QUIET } },
  },
  "p9-unblock-drain": {
    3: {
      caustic_cleaner: { seen: "No fizz. The cleaner makes the liquid warm, and it burns skin and eyes.", look: { level: 0.45, steam: 0.2 } },
      boiling_water: { seen: "It steams and washes the bicarbonate away. The block is still there.", look: { level: 0.55, color: "#eef3f5", steam: 0.9 } },
    },
    7: {
      caustic_cleaner: { seen: "The cleaner and the vinegar neutralise each other, and the liquid gets warm. The block stays.", look: { level: 0.55, steam: 0.25 } },
      sand: { seen: "Sand sinks into the pipe and the water stands still again.", look: { level: 0.5, x: { block: 1 } } },
    },
  },
  "p10-rate-concentration": { 3: {
    zinc: solid("#a9b2b8", "Grey zinc lies in the flask. With acid it would fizz, but with hydrogen.", 0.3, "granules"),
    sodium_chloride: solid(WHITE, "White salt lies in the flask. With acid it would not fizz at all.", 0.3),
  } },
  "p10-sodium-sulphate-crystals": { 3: { methyl_orange: METHYL_IN_ALKALI, water: WATER_ONLY } },
  "f9-identify-gases": {
    2: { burning_splint: { seen: "The flame goes out at once.", effect: "putout" }, damp_red_litmus: { seen: "The red paper stays red." } },
    3: { glowing_splint: { seen: SPLINT_QUIET }, lime_water: nothing("The lime water stays clear.", 0.35) },
    4: { burning_splint: { seen: "The flame burns brighter, but it was already alight, so that is easy to miss.", effect: "flare" }, damp_blue_litmus: { seen: "The blue paper stays blue." } },
    5: { damp_blue_litmus: { seen: "The blue paper stays blue." }, lime_water: nothing("The lime water stays clear.", 0.35) },
    6: { damp_red_litmus: { seen: "The red paper turns white. You see the bleaching, but not that the gas is acidic.", effect: "bleach" }, glowing_splint: { seen: "The splint does not relight." } },
    7: { lime_water: { seen: "The lime water turns milky, just as it does with carbon dioxide.", effect: "milky" }, burning_splint: { seen: "The flame goes out. There is no pop.", effect: "putout" } },
  },
  "f9-test-for-water": { 2: {
    hydrated_cuso4: solid("#1a63cf", "These crystals are blue already, so more water would change nothing.", 0.5, "crystals"),
    sodium_chloride: solid(WHITE, "White salt lies in the tube. Water would leave it colourless.", 0.5),
  } },
  "f9-oxidising-reducing-agents": {
    3: { naoh: IRON_II_HYDROXIDE, water: nothing("The pale green only gets paler.", 0.62) },
    4: { phenolphthalein: { seen: "The colour does not change: phenolphthalein is colourless in acid.", look: { level: 0.66 } } },
    6: { water: nothing("The liquid stays colourless. No iodine forms.", 0.55) },
  },
  "f10-acetic-acid-reactions": { 5: { sodium_chloride: { seen: "The salt just dissolves. There is not one bubble.", look: { level: 0.25, color: "#f4efda", solid: 0.1, solidKind: "powder", solidColor: WHITE }, then: { solid: 0 }, watch: 3.2 } } },
  "f9-water-melting-point": { 2: {
    sugar: solid(WHITE, "Dry sugar lies in the beaker. There is no ice to melt at 0 °C.", 0.35),
    sand: solid(SAND, "Dry sand lies in the beaker. There is no ice to melt at 0 °C.", 0.35),
  } },
  "f10-dilute-hcl": { 3: { conc_hcl: { seen: "White fumes rise. Water added to this acid now would heat it, and it could spit.", look: { level: 0.2, color: "#f5f4e2", steam: 0.7 }, watch: 3 } } },
  "f10-standardise-hcl": { 4: { methyl_orange: METHYL_IN_ALKALI, water: WATER_ONLY } },
  "f10-sodium-chloride-titration": { 3: { methyl_orange: { seen: "The acid turns red. It would end yellow, never the pale pink we wait for.", look: { color: ACID_RED } } } },
  "n9-naphthalene-melting-point": { 2: { sodium_chloride: { seen: "White grains fill the tube. At 80 °C they would still be solid.", look: { x: { fill: 1 } } } } },
  "n9-ammonium-chloride-sublimation": { 2: {
    sodium_chloride: solid(WHITE, "White grains lie in the tube. Heated, they would stay where they are.", 0.3),
    sand: solid(SAND, "Sand lies in the tube. Heated, it would stay where it is.", 0.3),
  } },
  "n9-alcohol-water-distillation": { 4: { sugar: dissolves("The sugar dissolves, and no rough solid is left to help the boiling."), sodium_chloride: dissolves("The salt dissolves, and no rough solid is left to help the boiling.") } },
  "n9-sodium-carbonate-solution": { 4: {
    dilute_hcl: { seen: "It fizzes hard. The sodium carbonate is being used up, and carbon dioxide escapes.", look: { level: 0.28, color: CLEAR, bubbles: 1, solid: 0 }, watch: 3.4 },
    sea_water: { seen: "The solution turns slightly cloudy: salts in sea water react with the carbonate.", look: { level: 0.28, color: "#f1f4f3", cloud: 0.35, solid: 0.02 }, watch: 3 },
  } },
  "n10-flame-test": {
    2: {
      pencil: { seen: "The wood catches fire, and its yellow flame hides any colour.", effect: "burn", touch: true },
      copper: { seen: "The flame turns green before any salt is tested.", look: { color: "#25c98a", x: { tint: 1 } }, touch: true },
    },
    3: { water: nothing("The water is ready, but old salt on the wire would still colour the flame.", 0.35), vegetable_oil: nothing("A film of oil would coat the wire, and then burn in the flame.", 0.35) },
  },
  "n10-sodium-carbonate-molarity": { 4: {
    phenolphthalein: { seen: "The solution turns pink. That pink is gone halfway through the reaction.", look: { color: PINK } },
    starch: { seen: "The liquid stays colourless. Starch does not react to acids or alkalis." },
  } },
  "p11-separate-salt-sand": { 2: { ethanol_water: { seen: "Only some of the salt dissolves. The rest stays with the sand.", look: { level: 0.55, color: "#eef2ef", solid: 0.36 }, watch: 3 } } },
  "p11-simple-distillation": { 3: {
    sand: solid(SAND, "The sand sinks and makes the flask dirty.", 0.1),
    sodium_chloride: dissolves("The salt dissolves, and there is more salt to remove than before."),
  } },
  "p11-fractional-distillation": { 3: { sand: solid(SAND, "Dry sand lies in the flask. There is nothing to distil.", 0.16) } },
  "p11-standardise-naoh-game": { 4: { methyl_orange: METHYL_IN_ALKALI } },
  // The sample solutions of the next two are taken as sodium salts and as nitrates, so the
  // ion that is asked for is the only one that reacts.
  "p11-acid-radicals": {
    2: { silver_nitrate: { seen: "A pale yellow solid forms: silver carbonate. There is no fizz.", look: { level: 0.52, cloud: 0.85, color: "#f2ecd0", solid: 0.25, solidKind: "powder", solidColor: "#eee5bd" }, watch: 3 } },
    4: { barium_nitrate: nothing("The solution stays clear. Barium chloride dissolves in water.") },
    6: { silver_nitrate: { seen: "It turns slightly cloudy at most, so the test proves nothing.", look: { level: 0.52, cloud: 0.15 } } },
    8: { silver_nitrate: nothing("The solution stays clear. All nitrates dissolve in water.") },
  },
  "p11-basic-radicals": {
    2: { silver_nitrate: nothing("The yellow-brown colour stays. No solid forms, so the metal is still unknown.") },
    4: { barium_nitrate: nothing("The blue colour stays. No solid forms, so the metal is still unknown.") },
    6: { dilute_hcl: nothing("The green colour stays. No solid forms, so the metal is still unknown.") },
    8: { naoh: { seen: "A white solid forms, then dissolves in more NaOH. Zinc would do exactly the same.", look: { level: 0.48, cloud: 0.8, color: "#f3f5f5", solid: 0.2, solidKind: "powder", solidColor: "#f1f3f3" }, then: { level: 0.56, cloud: 0, color: CLEAR, solid: 0 }, watch: 4.4 } },
    10: { silver_nitrate: nothing("The solution stays clear, and there is no smell of ammonia.") },
    12: { naoh: { seen: "A white solid forms and stays, as before. Nothing new is learnt.", look: { level: 0.52, cloud: 0.8, color: "#f3f5f5", solid: 0.25, solidKind: "powder", solidColor: "#f1f3f3" } } },
  },
  "f11-aspirin-synthesis": { 3: {
    ethanol_water: { seen: "Some of the powder dissolves, but no aspirin can form.", look: { level: 0.25, color: CLEAR, solid: 0.1 } },
    naoh: { seen: "The powder reacts with the alkali and dissolves as a salt. It cannot become aspirin now.", look: { level: 0.25, color: CLEAR, solid: 0 }, watch: 3 },
  } },
  "f12-oxidising-reducing-agents": { 3: { naoh: IRON_II_HYDROXIDE } },
  "p12-aldehyde-ketone-tests": {
    2: {
      fehling_solution: { seen: "Both tubes are blue. Cold, they look the same.", look: both({ level: 0.45, color: "#1e63d8" }) },
      tollens_reagent: { seen: "Both tubes stay colourless. Cold, they look the same.", look: both({ level: 0.45 }) },
    },
    3: { dnph: { seen: "Both tubes turn orange again, so X and Y still look the same.", look: both({ level: 0.45, color: "#ee8a1a", cloud: 0.8 }) } },
    6: { kmno4: { seen: "X loses the purple and turns brown. Y stays purple for now, but other substances would turn it brown too.", look: { tubes: [{ level: 0.45, color: "#7a4a22", cloud: 0.6 }, { level: 0.45, color: "#7b1fa2" }] }, watch: 3 } },
  },
};

const dish = (spit = CLEAR): Mishap => ({ seen: "It boils hard and hot drops jump out of the dish.", look: { bubbles: 1, steam: 1 }, spit });
const bath = (seen: string): Mishap => ({ seen, look: { bubbles: 1, steam: 1 } });
/** A strong flame too early, by experiment and step number. */
const HEAT: Record<string, Record<number, Mishap>> = {
  "p9-hydrated-copper-sulphate": { 4: { seen: "Steam bursts out of the crystals, and grains jump in the tube.", look: { solidColor: "#9fb9dd", steam: 1, x: { dew: 1 } }, spit: "#1a63cf" } },
  "p9-zinc-acid-hydrogen": { 4: { seen: "The acid boils up and hot drops of it jump out.", look: { bubbles: 1, steam: 0.9 }, spit: CLEAR } },
  "p10-sodium-sulphate-crystals": { 6: dish() },
  "p10-zinc-sulphate-crystals": { 3: { seen: "The acid boils, and steam carries drops of it into the air.", look: { bubbles: 1, steam: 1 }, spit: CLEAR }, 6: dish() },
  "f10-calcium-chloride": { 5: dish() },
  "f9-saturated-sugar-solution": { 5: { seen: "The syrup froths up and hot, sticky drops jump out.", look: { bubbles: 1, steam: 0.8, level: 0.85, color: "#f0e2b4" }, spit: "#f0e2b4" } },
  "f9-water-melting-point": { 4: { seen: "The ice is gone in a moment and the temperature runs up.", look: { solid: 0.12, level: 0.55, color: CLEAR, x: { temp: 18 } } } },
  "f9-water-boiling-point": { 5: { seen: "The water bumps: big bubbles throw drops out of the beaker.", look: { bubbles: 1, steam: 0.8, x: { temp: 72 } }, spit: CLEAR } },
  "f10-sodium-chloride-titration": { 5: dish() },
  "f10-copper-sulphate-from-cuo": { 5: dish("#1f7fdc") },
  "n9-naphthalene-melting-point": { 4: bath("The bath boils up, and the temperature runs past 80 °C too fast to read.") },
  "n9-ethanol-boiling-point": { 5: bath("The bath boils up. The ethanol boils away as vapour, and that vapour can catch fire.") },
  "n9-naphthalene-sublimation": { 4: { seen: "Thick vapour fills the funnel, faster than it can turn back into crystals.", look: { x: { fog: 1 } } } },
  "n9-ammonium-chloride-sublimation": { 4: { seen: "White fumes fill the whole tube and push out past the cotton wool.", look: { steam: 0.9, x: { haze: 1, frost: 0.2 } } } },
  "n9-alcohol-water-distillation": { 6: { seen: "The mixture boils hard, and water goes over together with the ethanol.", look: { bubbles: 1, steam: 0.3, x: { temp: 97, drip: 1, dist: 0.1 } } } },
  "p11-separate-salt-sand": { 5: dish() },
  "p11-simple-distillation": { 6: { seen: "The liquid bumps, and salty drops are thrown towards the condenser.", look: { bubbles: 1, steam: 0.6, x: { temp: 100, drip: 1, dist: 0.1 } } } },
  "p11-fractional-distillation": { 4: { seen: "The mixture boils hard, and water goes over together with the ethanol.", look: { bubbles: 1, steam: 0.5, x: { temp: 97, drip: 1, dist: 0.1 } } } },
  "p12-aldehyde-ketone-tests": { 4: { seen: "The water bath boils and shakes the tubes.", look: { steam: 1, tubes: [{ bubbles: 0.7 }, { bubbles: 0.7 }] } } },
};

/** What a wrong move does, or null when it is stopped first or there is nothing to show. */
export function mishapFor(slug: string, step: Step, action: Record<string, string | number>, code: string | null): Mishap | null {
  if (step.kind === "choose") return ITEMS[slug]?.[step.step_order]?.[String(action.item)] ?? null;
  return step.kind === "heat" && code === "too_hot_first" ? HEAT[slug]?.[step.step_order] ?? null : null;
}
