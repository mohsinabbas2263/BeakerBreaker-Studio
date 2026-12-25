// SR-02, SR-03: browser-side protections for the portal. The API sets its own
// headers (backend SecurityHeaders); these cover the portal's pages.
//
// One list, used in two places: next.config.js sends it under `next dev` and
// `next start`, and scripts/build-firebase.mjs writes it into firebase.json, because
// Firebase Hosting serves the static export as plain files and Next.js sends no
// headers there (docs/deploy.md, step 6).

function securityHeaders({ dev }) {
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api";
  // A school server (docs/school-server.md) serves the portal and the API from one
  // address, so the build uses "/api" and 'self' already covers it.
  const apiOrigin = api.startsWith("/") ? "" : ` ${new URL(api).origin}`;

  // FR-09.3: Pusher's websocket (and its fallback) for the teacher's live class view,
  // only when a Pusher key is set.
  const pusherCluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "ap2";
  const pusher = process.env.NEXT_PUBLIC_PUSHER_KEY
    ? ` wss://ws-${pusherCluster}.pusher.com https://sockjs-${pusherCluster}.pusher.com`
    : "";

  // The avatar's voice audio, when it is served from the S3 bucket or the Cloudflare
  // CDN rather than from the API (NEXT_PUBLIC_ASSET_ORIGIN, e.g. https://cdn.example.com).
  const assetOrigin = process.env.NEXT_PUBLIC_ASSET_ORIGIN ? ` ${new URL(process.env.NEXT_PUBLIC_ASSET_ORIGIN).origin}` : "";

  const csp = [
    "default-src 'self'",
    // Next.js writes small inline scripts for hydration; dev mode also needs eval.
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    `img-src 'self' data: blob:${apiOrigin}`,
    `connect-src 'self'${apiOrigin}${pusher}${dev ? " ws:" : ""}`,
    "worker-src 'self' blob:",
    `media-src 'self' blob: data:${apiOrigin}${assetOrigin}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  return [
    { key: "Content-Security-Policy", value: csp },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // AR Mode (FR-05) needs the camera and WebXR on this site only; nothing else.
    { key: "Permissions-Policy", value: "camera=(self), xr-spatial-tracking=(self), microphone=(), geolocation=(), payment=()" },
    ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
  ];
}

module.exports = { securityHeaders };
