/**
 * On Firebase Hosting the portal is a static export (docs/deploy.md, step 6). Pages
 * under /experiments/<id> are built once, for this placeholder id, and Firebase
 * serves that one built page for every experiment (firebase.json rewrites). The page
 * then reads the real id from the address (lib/useExperimentId.ts).
 *
 * A plain module, not "use client", so the server-side layout can import it too.
 */
export const EXPERIMENT_PLACEHOLDER_ID = "_";
