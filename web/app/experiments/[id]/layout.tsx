import { EXPERIMENT_PLACEHOLDER_ID } from "@/lib/staticExport";

// The static export for Firebase Hosting (docs/deploy.md, step 6) builds the
// experiment pages (detail, run, quiz) once, for a placeholder id, and Firebase serves
// them for every experiment. The pages read the real id from the address
// (lib/useExperimentId.ts). Under `next dev` and `next start` any id still works.
export function generateStaticParams() {
  return [{ id: EXPERIMENT_PLACEHOLDER_ID }];
}

export default function ExperimentLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
