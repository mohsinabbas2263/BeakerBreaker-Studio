/** @type {import('next').NextConfig} */

const { securityHeaders } = require("./security-headers");

const dev = process.env.NODE_ENV !== "production";

// Firebase Hosting serves the portal as plain files (docs/deploy.md, step 6), so the
// build for it is a static export into out/. `npm run build:firebase` sets this;
// `next dev`, `next build` and `next start` work as before.
const staticExport = process.env.BB_STATIC_EXPORT === "1";

const nextConfig = {
  ...(staticExport ? { output: "export" } : {}),
  images: {
    unoptimized: true,
  },
  poweredByHeader: false,
  // A static export sends no headers of its own; Firebase sends the same list from
  // firebase.json, which scripts/build-firebase.mjs writes.
  ...(staticExport
    ? {}
    : {
        // Testing on a phone (IPHONE-TEST.bat): only a build made for a local API passes these on.
        async rewrites() {
          const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api";
          if (api.startsWith("/")) return [];
          const { hostname, port } = new URL(api);
          if (hostname !== "localhost" && hostname !== "127.0.0.1") return [];
          return [{ source: "/api/:path*", destination: `http://127.0.0.1:${port || 80}/api/:path*` }];
        },
        async headers() {
          return [{ source: "/:path*", headers: securityHeaders({ dev }) }];
        },
      }),
};

module.exports = nextConfig;
