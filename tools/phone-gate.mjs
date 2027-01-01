// Phone testing only (IPHONE-TEST.bat). Stands between the public test link and the app:
// the link carries a secret key that changes on every run, and nobody gets past without it.
// Nothing here is used by the deployed app.
//
//   node phone-gate.mjs <port> <app port> <key> <log file> [certificate.pfx]
// With a certificate it serves phones on the same Wi-Fi directly, without Cloudflare.
import http from "node:http";
import https from "node:https";
import { appendFile, appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { timingSafeEqual } from "node:crypto";

const [port, appPort, key, logFile, pfx] = process.argv.slice(2);
if (!key || key.length < 16) { console.error("A key of 16 characters or more is needed."); process.exit(1); }
const COOKIE = "bb_phone_test";
const known = new Set();   // phones that opened the full link during this run
writeFileSync(logFile, "");
// Paths only: a query can hold what somebody typed.
const log = (...parts) => appendFile(logFile, `${new Date().toISOString()} ${parts.join(" ")}\n`, () => {});
const same = a => { const x = Buffer.from(a ?? ""), y = Buffer.from(key); return x.length === y.length && timingSafeEqual(x, y); };

const answer = (req, res) => {
  const url = new URL(req.url, "http://x");
  // Set by Cloudflare itself, so a visitor cannot choose it. On Wi-Fi a visitor could, so
  // there the connection's own address counts.
  const ip = pfx ? req.socket.remoteAddress ?? "" : req.headers["cf-connecting-ip"] ?? "";
  const cookie = (req.headers.cookie ?? "").split(/;\s*/).find(c => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

  if (url.pathname.startsWith("/open/")) {
    const ok = same(url.pathname.slice(6));
    log(ok ? "OPENED" : "WRONG-KEY", req.headers["user-agent"] ?? "");
    if (!ok) { res.writeHead(404).end("Not found"); return; }
    if (ip) known.add(ip);
    res.writeHead(303, { Location: "/login", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "Set-Cookie": `${COOKIE}=${key}; Path=/; Max-Age=43200; HttpOnly; Secure; SameSite=Lax` }).end();
    return;
  }
  const by = same(cookie) ? "cookie" : ip && known.has(ip) ? "ip" : null;
  if (!by) { log("REFUSED", req.method, url.pathname); res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Open the full link from IPHONE-TEST.bat again."); return; }

  const headers = { ...req.headers };
  // The key stops here; the app never sees it.
  const rest = (headers.cookie ?? "").split(/;\s*/).filter(c => c && !c.startsWith(`${COOKIE}=`)).join("; ");
  if (rest) headers.cookie = rest; else delete headers.cookie;
  const up = http.request({ host: "127.0.0.1", port: appPort, method: req.method, path: req.url, headers }, r => {
    log(r.statusCode, req.method, url.pathname, `by-${by}`);
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  up.on("error", e => { log("APP-ERROR", url.pathname, e.code); if (!res.headersSent) res.writeHead(502); res.end("The app is not running."); });
  res.on("close", () => up.destroy());
  req.pipe(up);
};
let server;
try { server = pfx ? https.createServer({ pfx: readFileSync(pfx), passphrase: key }, answer) : http.createServer(answer); }
catch (e) { appendFileSync(logFile, `CERTIFICATE-ERROR ${e.message}\n`); process.exit(1); }
server.on("error", e => { log("GATE-ERROR", e.code); console.error(e.message); process.exit(1); });
server.listen(Number(port), pfx ? "0.0.0.0" : "127.0.0.1", () => log("READY"));
