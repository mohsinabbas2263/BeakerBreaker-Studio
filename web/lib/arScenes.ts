import { mainSet, type SetName } from "./labScripts";

/**
 * FR-05.1: one line in AR mode saying what is on the bench. The bench itself comes from
 * lib/labScripts.ts, the same as in the standard runner (FR-05.5).
 */
const CAPTIONS: Record<string, string> = {
  "p9-hydrated-copper-sulphate": "Blue copper sulphate crystals in a boiling tube, over a burner.",
  "p10-diffusion-hcl-nh3": "A long glass tube, cotton soaked in HCl at one end and NH₃ at the other.",
  "f10-metal-reactivity": "Four test tubes of dilute HCl with magnesium, zinc, iron and copper.",
  "p11-paper-chromatography": "A chromatography paper standing in solvent, with an ink spot on its base line.",
  "f12-forensic-ink": "Two chromatography papers: ink from the note and ink from a suspect's pen.",
};

/** Every published experiment has AR; one without a line of its own is told by its bench. */
const BENCH: Record<SetName, string> = {
  gear: "Your bench, ready to use.",
  tube: "A test tube in its stand, with everything you add to it.",
  beaker: "A beaker on your bench, with everything you need beside it.",
  flask: "A conical flask on your bench, with everything you add to it.",
  evap: "An evaporating dish over a burner.",
  filter: "A funnel and filter paper over a beaker.",
  distil: "A full distillation set: flask, thermometer, condenser and receiver.",
  rack: "A rack of test tubes, side by side.",
  longtube: "A long glass tube held level, open at both ends.",
  syringe: "A flask joined to a gas syringe.",
  chroma: "A chromatography paper standing in solvent.",
  drain: "A blocked drain, ready to be cleared.",
  litmus: "Red and blue litmus papers with samples from home.",
  separating: "A separating funnel with two liquids.",
  volumetric: "A volumetric flask with its long neck and mark.",
  bod: "A full sample bottle with its glass stopper.",
  capillary: "A thermometer and a capillary tube in a heating bath.",
  sublime: "A dish on the burner under an upturned funnel.",
  flametest: "A burner and a clean wire, ready for each salt.",
};

export function arCaption(slug: string | undefined): string {
  return (slug && CAPTIONS[slug]) || BENCH[(slug && mainSet(slug)) || "gear"];
}
