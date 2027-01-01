// Phone testing only (IPHONE-TEST.bat): waits for the test link, prints it,
// copies it and writes a page with it as a QR code.
//   node phone-qr.mjs <cloudflared log> <key> <html file> <cloudflared output>
//   node phone-qr.mjs wifi <key> <html file>
// Ends with 1 when Cloudflare gave no link, 2 when its link does not work, 3 without Wi-Fi.
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { networkInterfaces } from "node:os";
import * as lib from "./qrcode.mjs";

const qrcode = lib.default ?? lib.qrcode;
const [log, key, file, output] = process.argv.slice(2);
const wait = ms => new Promise(r => setTimeout(r, ms));

// cloudflared writes the address into its log a few seconds after it starts.
let host = null;
const wifi = log === "wifi";
if (wifi) {
  // The laptop's own address on the Wi-Fi, not one of a virtual machine's.
  const all = Object.entries(networkInterfaces()).flatMap(([name, list]) => list.filter(a => a.family === "IPv4" && !a.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(a.address)).map(a => ({ name, ip: a.address })));
  const real = all.filter(a => !/vethernet|virtual|vmware|vbox|wsl|docker|vpn|tailscale|bluetooth/i.test(a.name));
  const best = real.find(a => /wi-?fi|wlan|wireless/i.test(a.name)) ?? real[0];
  if (!best) process.exit(3);
  host = `https://${best.ip}:3443`;
}
for (let i = 0; i < 150 && !host; i++) {
  try { if (readFileSync(output, "utf8").includes("BB-GAVE-UP")) break; } catch { /* not written yet */ }
  try { host = readFileSync(log, "utf8").match(/https:\/\/[a-z0-9]+(?:-[a-z0-9]+)+\.trycloudflare\.com/g)?.at(-1) ?? null; } catch { /* not written yet */ }
  if (!host) await wait(1000);
}
if (!host || !/^[0-9a-f]{16,}$/.test(key ?? "")) process.exit(1);
// Now and then Cloudflare hands out an address that nobody can find. Its public resolver is
// asked, not the laptop's own, which would remember a "no" for a long time.
if (!wifi) {
  let found = null;
  for (let i = 0; i < 20 && !found; i++) {
    try {
      const r = await fetch(`https://1.1.1.1/dns-query?type=A&name=${new URL(host).hostname}`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(5000) });
      if (!r.ok) { found = null; break; }
      found = !!(await r.json()).Answer?.length;
    } catch { found = null; break; }   // the resolver cannot be reached: say nothing about the link
    if (!found) await wait(3000);
  }
  if (found === false) process.exit(2);
}
const link = `${host}/open/${key}`;
const qr = qrcode(0, "M");
qr.addData(link);
qr.make();
writeFileSync(file, `<!doctype html><html lang="en"><meta charset="utf-8"><title>Beaker Breakers - phone test</title>
<style>body{font:18px/1.5 system-ui,sans-serif;background:#eef7fc;color:#17324a;text-align:center;margin:0;padding:32px 16px}
.c{background:#fff;border-radius:20px;padding:28px;max-width:520px;margin:auto}svg{width:340px;height:340px;max-width:100%}
code{display:block;font-size:14px;word-break:break-all;user-select:all;background:#f1f5f9;padding:12px;border-radius:10px}</style>
<div class="c"><h1>iPhone ka Camera kholein</h1><p>Camera QR ke samne rakhein, phir jo peela link aaye us par tap karein.</p>
${qr.createSvgTag({ cellSize: 8, margin: 32, scalable: true })}
${wifi ? "<p><b>iPhone aur laptop ek hi Wi-Fi par hon.</b> Safari kahe ga ke connection private nahi. Yeh aap ka apna laptop hai: <b>Show Details</b>, phir <b>visit this website</b> dabayein.</p>" : ""}
<p>Ya yeh poora link Safari mein likhein:</p><code>${link}</code>
<p>Yeh QR kisi aur ko na dikhayein. IPHONE-TEST wali window khuli rakhein.</p></div></html>`);

console.log(`   ${link}\n`);
try { spawnSync("clip", { input: link }); } catch { /* the link is on the screen too */ }
