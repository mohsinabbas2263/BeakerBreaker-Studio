// Screenshots of the Flutter app on the Android emulator, for the documentation.
// Run through MOBILE-SCREENSHOTS.bat, after START-BeakerBreakers.bat.
// It signs in with the demo student of DemoSchoolSeeder, on the local backend only.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, mkdtempSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "Documentation", "Mobile Screenshots");
const LOG = join(OUT, "log.txt");
const APP = "pk.edu.uoc.beakerbreakers.beaker_breakers";
const EMAIL = "rabail@beakerbreakers.test";
mkdirSync(OUT, { recursive: true });
writeFileSync(LOG, `${new Date().toString()}\n`);
const say = s => { console.log(` ${s}`); appendFileSync(LOG, s + "\n"); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = s => { say(`[X] ${s}`); process.exit(1); };

// ---- tools ----
const home = process.env.USERPROFILE ?? "";
const SDK = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, join(process.env.LOCALAPPDATA ?? "", "Android", "Sdk")]
  .find(p => p && existsSync(join(p, "platform-tools", "adb.exe")));
if (!SDK) fail("Android SDK nahi mila (Android Studio > SDK Manager).");
const ADB = join(SDK, "platform-tools", "adb.exe");
const EMU = join(SDK, "emulator", "emulator.exe");
const where = (spawnSync("where", ["flutter.bat"], { encoding: "utf8" }).stdout ?? "").split(/\r?\n/).filter(Boolean);
const FLUTTER = [join(home, "flutter", "bin", "flutter.bat"), ...where, "C:\\flutter\\bin\\flutter.bat", "C:\\src\\flutter\\bin\\flutter.bat"].find(existsSync);
if (!FLUTTER) fail("Flutter nahi mila.");
say(`SDK: ${SDK}\n Flutter: ${FLUTTER}`);

try { if (!(await fetch("http://127.0.0.1:8000/up")).ok) throw 0; }
catch { fail("Backend band hai. Pehle START-BeakerBreakers.bat chalayein."); }

// ---- emulator ----
let serial = "";
const adb = (...a) => execFileSync(ADB, [...(serial ? ["-s", serial] : []), ...a], { encoding: "utf8", maxBuffer: 1 << 26 });
const sh = (...a) => adb("shell", ...a);
const findEmu = () => (adb("devices").match(/^(emulator-\d+)\s+device/m) ?? [])[1] ?? "";
serial = findEmu();
if (!serial) {
  const avds = execFileSync(EMU, ["-list-avds"], { encoding: "utf8" }).split(/\r?\n/).filter(l => /^[\w.-]+$/.test(l));
  say(`Emulators: ${avds.join(", ") || "koi nahi"}`);
  if (!avds.length) fail("Koi emulator bana hua nahi. Android Studio > Device Manager mein ek banayein (Pixel 5).");
  const avd = avds.find(a => /pixel/i.test(a)) ?? avds[0];
  say(`Emulator khul raha hai: ${avd}`);
  spawn(EMU, ["-avd", avd, "-no-snapshot-save"], { detached: true, stdio: "ignore" }).unref();
  for (let i = 0; i < 100 && !serial; i++) { await sleep(3000); serial = findEmu(); }
  if (!serial) fail("Emulator 5 minute mein nahi khula.");
}
for (let i = 0; i < 100; i++) {
  try { if (sh("getprop", "sys.boot_completed").trim() === "1") break; } catch {}
  await sleep(3000);
}
say(`Emulator tayyar: ${serial}, Android ${sh("getprop", "ro.build.version.release").trim()}, ${sh("getprop", "ro.product.model").trim()}`);

// ---- build and install ----
const tmp = mkdtempSync(join(process.env.SystemDrive ?? "C:", "\\Users", "Public", "bb-"));
process.on("exit", () => { try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
const env = { ...process.env, TEMP: tmp, TMP: tmp, JAVA_TOOL_OPTIONS: `-Djdk.net.unixdomain.tmpdir=${tmp}` };
const flutter = args => {
  say(`flutter ${args}`);
  const r = spawnSync(`"${FLUTTER}" ${args}`, { cwd: join(ROOT, "mobile"), env, shell: true, encoding: "utf8", maxBuffer: 1 << 28 });
  appendFileSync(LOG, `${r.stdout}\n${r.stderr}\n`);
  return r.status === 0;
};
flutter("--version");
if (!flutter("pub get --enforce-lockfile") && !flutter("pub get")) fail("flutter pub get fail hua. Wajah log.txt mein hai.");
say("App ban rahi hai. Pehli dafa 5 se 15 minute lag sakte hain...");
if (!flutter("build apk --debug")) fail("App nahi bani. Wajah log.txt mein hai.");
adb("install", "-r", join(ROOT, "mobile", "build", "app", "outputs", "flutter-apk", "app-debug.apk"));
sh("pm", "clear", APP);
say("App install ho gayi.");

// ---- screen helpers ----
const attr = (n, k) => (n.match(new RegExp(` ${k}="([^"]*)"`)) ?? [])[1] ?? "";
const plain = s => s.replace(/&#10;/g, "\n").replace(/&amp;/g, "&").replace(/&#(\d+);/g, (_, c) => String.fromCodePoint(+c));
function nodes() {
  try {
    sh("uiautomator", "dump", "/sdcard/bb.xml");
    return [...adb("exec-out", "cat", "/sdcard/bb.xml").matchAll(/<node [^>]*>/g)].map(([n]) => {
      const b = attr(n, "bounds").match(/\d+/g)?.map(Number) ?? [0, 0, 0, 0];
      return { text: plain(`${attr(n, "text")} ${attr(n, "content-desc")}`), cls: attr(n, "class"), b, x: (b[0] + b[2]) >> 1, y: (b[1] + b[3]) >> 1, click: attr(n, "clickable") === "true" };
    });
  } catch { return []; }
}
async function until(test, name, secs = 60) {
  for (const end = Date.now() + secs * 1000; Date.now() < end; await sleep(1200)) {
    const found = test(nodes());
    if (found) return found;
  }
  shot(`error-${name}`);
  appendFileSync(LOG, nodes().map(n => `${n.cls} ${n.b} ${JSON.stringify(n.text)}`).join("\n") + "\n");
  fail(`Screen nahi mili: ${name}`);
}
const has = re => ns => ns.find(n => re.test(n.text));
const tap = n => sh("input", "tap", String(n.x), String(n.y));
const [W, H] = sh("wm", "size").match(/(\d+)x(\d+)\s*$/).slice(1).map(Number);
const scroll = (part = .4) => sh("input", "swipe", `${W >> 1}`, `${Math.round(H * .75)}`, `${W >> 1}`, `${Math.round(H * (.75 - part))}`, "600");
function shot(name) {
  writeFileSync(join(OUT, `${name}.png`), execFileSync(ADB, ["-s", serial, "exec-out", "screencap", "-p"], { maxBuffer: 1 << 26 }));
  say(`[OK] ${name}.png`);
}
async function scrollTo(re, name) {
  for (let i = 0; i < 8; i++) { const n = has(re)(nodes()); if (n && n.y < H * .9) return n; scroll(); await sleep(1200); }
  shot(`error-${name}`); fail(`Button nahi mila: ${name}`);
}

// ---- 1 sign-in ----
sh("monkey", "-p", APP, "-c", "android.intent.category.LAUNCHER", "1");
await until(has(/Sign In to Your Lab/), "sign-in", 120);
await sleep(4000); // fonts
shot("1-sign-in");

const seed = readFileSync(join(ROOT, "backend", "database", "seeders", "DemoSchoolSeeder.php"), "utf8");
const demo = seed.match(/Hash::make\('([\w-]+)'\)/)[1];
const fields = await until(ns => { const f = ns.filter(n => /EditText/.test(n.cls)); return f.length >= 2 && f; }, "fields");
tap(fields[0]); await sleep(1200); sh("input", "text", EMAIL);
sh("input", "keyevent", "61"); await sleep(600);
const again = nodes().filter(n => /EditText/.test(n.cls));
tap(again[1] ?? fields[1]); await sleep(1200); sh("input", "text", demo); sh("input", "keyevent", "66");

// ---- 2 home ----
await until(has(/Today's Missions|Today&apos;s Missions/), "home");
await sleep(3000);
shot("2-home-missions");

// ---- 3 a game step ----
tap(await until(has(/^\s*(🔬\s*)?Labs/), "labs-tab"));
const card = await until(ns => ns.find(n => n.click && /min/.test(n.text) && /XP/.test(n.text) && !/🔒/.test(n.text)), "experiment");
say(`Experiment: ${card.text.replace(/\s+/g, " ").trim()}`);
tap(card); await sleep(2500);
tap(await scrollTo(/Start Experiment|Resume at step/, "start"));
await until(has(/Step \d+ of \d+/), "game-step");
await sleep(3000);
shot("3a-game-step");
scroll(.3); await sleep(1500);
shot("3b-game-step-items");
sh("input", "keyevent", "4"); await sleep(2500);

// ---- 4 AR Mode, falling back to the simulation ----
tap(await scrollTo(/Play in AR Mode/, "ar-button"));
await sleep(9000); // the moving bench never becomes idle, so wait by the clock
shot("4a-ar-simulation");
tap({ x: Math.round(W * .88), y: Math.round(H * .9) }); // Exit
say("SAB HO GAYA");
process.exit(0);
