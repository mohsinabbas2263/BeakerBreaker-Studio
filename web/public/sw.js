/*
 * Keeps the web app itself on the device, so a page the student has opened still opens when
 * the connection drops (report Section 2.1.6, NFR-05). Written by hand; nothing generates it.
 *
 * - Pages: the network first, the kept copy when it does not answer.
 * - Built files (/_next/static): their names change with their content, so the kept copy is used.
 * - Pictures and icons: the kept copy at once, refreshed behind it.
 * - Only the student's own pages are kept. On a one-address server (docs/aws.md) the admin
 *   panel is on this address too, and its pages hold people's data: they are never touched.
 * - The API is never touched here. Experiments and moves are kept by lib/offline.ts, under
 *   the student's own id, so this cache holds nothing personal.
 */
const PAGES = "bb-pages-v1", FILES = "bb-files-v1", WAIT = 6000, MOST = 400;
const MATCH = { ignoreVary: true };

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== PAGES && k !== FILES) await caches.delete(k);
  await self.clients.claim();
})()));

const good = r => r && r.ok && r.type === "basic" && !r.redirected;
const pageKey = url => { const u = new URL(url); return u.origin + u.pathname; };
const isPage = u => /^\/($|(home|experiments|ar|safety|leaderboard|profile|notifications|login)(\/|$))/.test(u.pathname);
const isFile = u => u.pathname.startsWith("/_next/static/");
const isPicture = u => /^\/(avatars|brand|icons|assets)\//.test(u.pathname) || u.pathname === "/manifest.json";

async function keepFile(url) {
  const c = await caches.open(FILES);
  if (await c.match(url, MATCH)) return;
  const r = await fetch(url);
  if (good(r)) await c.put(url, r);
}
async function keepPage(url) {
  const r = await fetch(url, { headers: { Accept: "text/html" } });
  if (!good(r) || !(r.headers.get("content-type") || "").includes("text/html")) return;
  const html = await r.clone().text();
  await (await caches.open(PAGES)).put(pageKey(url), r);
  const files = new Set((html.match(/\/_next\/static\/[^"'\\\s)<>]+/g) || []).map(f => new URL(f, self.location.origin).href));
  await Promise.allSettled([...files].map(keepFile));
}
/** Old builds leave files behind; the oldest go first. */
async function trim() {
  const c = await caches.open(FILES), keys = await c.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MOST)).map(k => c.delete(k)));
}

self.addEventListener("message", e => {
  if (e.data?.type !== "keep") return;
  const mine = x => { try { return new URL(x, self.location.origin).origin === self.location.origin; } catch { return false; } };
  const files = (e.data.files || []).filter(mine).filter(f => { const u = new URL(f); return isFile(u) || isPicture(u); });
  e.waitUntil(Promise.allSettled([...(e.data.pages || []).filter(mine).map(p => new URL(p, self.location.origin)).filter(isPage).map(u => keepPage(u.href)), ...files.map(keepFile)]).then(trim));
});

self.addEventListener("fetch", e => {
  const { request } = e, u = new URL(request.url);
  if (request.method !== "GET" || u.origin !== self.location.origin || u.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    if (!isPage(u)) return;
    e.respondWith((async () => {
      const c = await caches.open(PAGES), key = pageKey(request.url), kept = await c.match(key, MATCH);
      const net = fetch(request).then(r => { if (good(r)) e.waitUntil(c.put(key, r.clone())); return r; });
      if (!kept) return net.catch(() => away());
      return Promise.race([net.catch(() => kept), new Promise(done => setTimeout(() => done(kept), WAIT))]);
    })());
    return;
  }
  if (isFile(u)) {
    e.respondWith((async () => {
      const c = await caches.open(FILES), kept = await c.match(request, MATCH);
      if (kept) return kept;
      const r = await fetch(request);
      if (good(r)) e.waitUntil(c.put(request, r.clone()));
      return r;
    })());
    return;
  }
  if (isPicture(u)) {
    e.respondWith((async () => {
      const c = await caches.open(FILES), kept = await c.match(request, MATCH);
      const net = fetch(request).then(r => { if (good(r)) e.waitUntil(c.put(request, r.clone())); return r; });
      if (kept) { e.waitUntil(net.catch(() => {})); return kept; }
      return net;
    })());
  }
});

function away() {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>You are offline</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#e8f4fd;color:#2d3748;font-family:system-ui,sans-serif;text-align:center">
<main style="padding:24px;max-width:420px"><h1 style="font-size:24px">You are offline</h1><p>This page has not been opened on this device before, so it needs the internet. Experiments you have already opened still work.</p>
<p><a href="/experiments" style="display:inline-block;margin-top:8px;padding:12px 22px;border-radius:999px;background:#0277bd;color:#fff;font-weight:700;text-decoration:none">Go to my experiments</a></p></main>`,
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

// FR-09.6: background notifications, when the server has VAPID keys. Same as worker/index.ts.
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data?.json() ?? {}; } catch {}
  e.waitUntil(self.registration.showNotification(d.subject ?? "Beaker Breakers", {
    body: d.body ?? "You have a new notification.", icon: "/icons/icon-192.png", badge: "/icons/badge-72.png",
    tag: "bb-notification", data: { url: "/notifications" },
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async list => {
    const open = list.find(c => "focus" in c);
    if (!open) return self.clients.openWindow("/notifications");
    await open.navigate("/notifications").catch(() => {});
    return open.focus();
  }));
});
