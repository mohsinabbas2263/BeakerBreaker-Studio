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

export function arCaption(slug: string | undefined): string {
  return (slug && CAPTIONS[slug]) || "Your bench, ready to use.";
}
