// Builds the web portal for Firebase Hosting (docs/deploy.md, step 6).
//
//   1. Reads the same .env files Next.js reads for a production build
//      (.env.production.local, .env.local, .env.production, .env).
//   2. Runs `next build` as a static export into out/ (BB_STATIC_EXPORT=1,
//      see next.config.js).
//   3. Writes firebase.json: the security headers from security-headers.js (SR-02,
//      SR-03), caching, and the rewrites that serve the one built experiment page
//      for every experiment id (lib/staticExport.ts).
//
//   npm run build:firebase     build only (then `npx firebase-tools serve` to look)
//   npm run deploy:firebase    build, then `firebase deploy --only hosting`
//
// firebase.json is written on every build, because the Content Security Policy
// names the API address, which differs between machines. Edit this script, not
// firebase.json.

import { spawnSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// 1. The production .env files, so the headers below match what the build bakes in.
const { loadEnvConfig } = require("@next/env");
loadEnvConfig(root, false);

const api = process.env.NEXT_PUBLIC_API_URL;
const local = !api || /\/\/(localhost|127\.0\.0\.1)[:/]/.test(api);
if (local) {
  console.warn(
    `\n⚠  NEXT_PUBLIC_API_URL is ${api ? `"${api}"` : "not set"}.\n` +
      "   The site will build, but sign in will only work once the API is live and\n" +
      "   this is set to it, e.g. NEXT_PUBLIC_API_URL=https://api.<domain>/api in\n" +
      "   web/.env.production.local. Then build and deploy again.\n",
  );
} else if (!api.startsWith("https://")) {
  console.error(`\n✖  NEXT_PUBLIC_API_URL must start with https:// (it is "${api}"). A page served over HTTPS may not call an http:// API.\n`);
  process.exit(1);
}

// 2. The static export.
const nextBin = require.resolve("next/dist/bin/next");
const build = spawnSync(process.execPath, [nextBin, "build"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, BB_STATIC_EXPORT: "1" },
});
if (build.status !== 0) process.exit(build.status ?? 1);

// The placeholder id from lib/staticExport.ts.
const PLACEHOLDER = "_";
for (const page of [`experiments/${PLACEHOLDER}.html`, `experiments/${PLACEHOLDER}/run.html`, `experiments/${PLACEHOLDER}/quiz.html`]) {
  if (!existsSync(join(root, "out", page))) {
    console.error(`\n✖  out/${page} is missing; the experiment rewrites in firebase.json would have nothing to serve.\n`);
    process.exit(1);
  }
}

// 3. firebase.json.
const { securityHeaders } = require("../security-headers.js");

const firebase = {
  hosting: {
    public: "out",
    cleanUrls: true,
    trailingSlash: false,
    ignore: ["firebase.json", "**/.*"],
    // The portal starts at the sign in page (app/page.tsx does the same under next start).
    redirects: [{ source: "/", destination: "/login", type: 302 }],
    // Every /experiments/<id> is served the page built for the placeholder id; the page
    // reads the real id from the address. A built file always wins over a rewrite, so
    // /experiments itself (the list) is not affected.
    //
    // The router's prefetch asks for <address>.txt. For these pages it gets the HTML
    // page instead, so Next.js loads them with a full page load: each experiment page
    // then starts fresh with its own id. (Sending the placeholder's .txt would let the
    // router reuse the page from one experiment for the next, with the old id.)
    rewrites: [
      { source: "/experiments/*/run{,.txt}", destination: `/experiments/${PLACEHOLDER}/run.html` },
      { source: "/experiments/*/quiz{,.txt}", destination: `/experiments/${PLACEHOLDER}/quiz.html` },
      { source: "/experiments/*", destination: `/experiments/${PLACEHOLDER}.html` },
    ],
    headers: [
      {
        source: "**",
        headers: [
          ...securityHeaders({ dev: false }),
          // Pages are checked again on every visit, so a new deploy shows at once.
          { key: "Cache-Control", value: "no-cache" },
        ],
      },
      {
        // Next.js puts a content hash in these names; they never change.
        source: "/_next/static/**",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ],
  },
};

writeFileSync(join(root, "firebase.json"), JSON.stringify(firebase, null, 2) + "\n");
console.log(`\n✔  Static export in out/, firebase.json written (API: ${api ?? "not set"}).`);
