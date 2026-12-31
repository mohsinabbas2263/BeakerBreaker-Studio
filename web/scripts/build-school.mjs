// Builds the web portal for a school's own server (docs/school-server.md). Run by
// deploy/backend.Dockerfile, target "school-web"; nobody needs to run it by hand.
//
//   1. `next build` as a static export into out/, calling the API at "/api": the portal
//      and the API share one address, so the build works for any school's address.
//   2. school-headers.conf: the security headers from security-headers.js (SR-02,
//      SR-03) in nginx's words, included by deploy/nginx.school.conf.

import { spawnSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

process.env.NEXT_PUBLIC_API_URL = "/api";
// Nothing outside the school's network is called, whatever the build machine has set.
process.env.NEXT_PUBLIC_PUSHER_KEY = "";
process.env.NEXT_PUBLIC_ASSET_ORIGIN = "";

const build = spawnSync(process.execPath, [require.resolve("next/dist/bin/next"), "build"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, BB_STATIC_EXPORT: "1" },
});
if (build.status !== 0) process.exit(build.status ?? 1);

for (const page of ["index.html", "login.html", "experiments/_.html", "experiments/_/run.html", "experiments/_/quiz.html"]) {
  if (!existsSync(join(root, "out", page))) {
    console.error(`\n✖  out/${page} is missing; deploy/nginx.school.conf would have nothing to serve.\n`);
    process.exit(1);
  }
}

const { securityHeaders } = require("../security-headers.js");
const lines = securityHeaders({ dev: false }).map(({ key, value }) => `add_header ${key} "${value}" always;`);
writeFileSync(join(root, "school-headers.conf"), lines.join("\n") + "\n");
console.log("\n✔  Static export in out/, school-headers.conf written.");
