import * as THREE from "three";
import { canvasTexture, studioEnvironment } from "./kit";

/** Light, bench top and the room behind it. In AR only the light and a shadow stay. */
export function dress(scene: THREE.Scene, renderer: THREE.WebGLRenderer, where: "studio" | "real", parent: THREE.Object3D = scene) {
  scene.environment = studioEnvironment(renderer);
  scene.environmentIntensity = where === "studio" ? 0.6 : 0.9;
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.5);
  sun.position.set(0.35, 0.85, 0.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0006;
  const c = sun.shadow.camera;
  c.left = c.bottom = -0.45; c.right = c.top = 0.45; c.near = 0.1; c.far = 2;
  parent.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0x9fd2ff, 1.1);
  rim.position.set(-0.6, 0.5, -0.7);
  parent.add(rim, new THREE.HemisphereLight(0xdfeaf2, 0x2a2622, where === "studio" ? 0.22 : 0.9));

  const props = new THREE.Group();
  if (where === "real") {
    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.34 }));
    catcher.receiveShadow = true;
    props.add(catcher);
  } else {
    // A pale laminate bench top with a fine speckle, in the app's own sky and mint.
    const speck = canvasTexture(512, 512, g => {
      g.fillStyle = "#a3b1b9"; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 5200; i++) { const v = Math.random(); g.fillStyle = v > 0.6 ? `rgba(255,255,255,${Math.random() * 0.5})` : `rgba(70,110,130,${Math.random() * 0.22})`; g.fillRect(Math.random() * 512, Math.random() * 512, 1.4, 1.4); }
    });
    speck.wrapS = speck.wrapT = THREE.RepeatWrapping; speck.repeat.set(6, 4);
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.03, 1.6), new THREE.MeshPhysicalMaterial({ map: speck, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.22, envMapIntensity: 0.55 }));
    top.position.set(0, -0.015, 0.31); top.receiveShadow = true;
    props.add(top, room());
  }
  parent.add(props);
  return props;
}

/** The laboratory behind the bench, painted out of focus as a camera would see it. */
function room(): THREE.Mesh {
  const W = 1024, H = 512;
  const sharp = document.createElement("canvas"); sharp.width = W; sharp.height = H;
  const g = sharp.getContext("2d")!;
  const wall = g.createLinearGradient(0, 0, 0, H); wall.addColorStop(0, "#8ccbea"); wall.addColorStop(0.5, "#b9e1f3"); wall.addColorStop(1, "#a5d9d3");
  g.fillStyle = wall; g.fillRect(0, 0, W, H);
  const win = (x: number, w: number) => { const l = g.createLinearGradient(x, 0, x + w, 0); l.addColorStop(0, "#ffffff"); l.addColorStop(1, "#dff4ff"); g.fillStyle = l; g.fillRect(x, 40, w, 250); g.fillStyle = "#a9cfe2"; g.fillRect(x + w / 2 - 4, 40, 8, 250); g.fillRect(x, 160, w, 7); };
  win(40, 170); win(815, 165);
  const cols = ["#3aa5dc", "#f2fafd", "#4CAF82", "#dceff8", "#f0925f", "#f7fbfd", "#8f79c4", "#e4f3fa", "#f2c94c", "#2f8f6b", "#cfe6f1"];
  for (const y of [120, 226, 330]) {
    g.fillStyle = "#f3e6d2"; g.fillRect(262, y, 500, 11);
    let x = 276, i = y;
    while (x < 742) { const w = 16 + ((i * 7) % 15), h = 38 + ((i * 13) % 36); g.fillStyle = cols[(i * 5) % cols.length]; g.globalAlpha = 0.85; g.fillRect(x, y - h, w, h); g.fillRect(x + w * 0.3, y - h - 11, w * 0.4, 12); g.globalAlpha = 0.4; g.fillStyle = "#fff"; g.fillRect(x + 3, y - h + 5, 3, h - 12); g.globalAlpha = 1; x += w + 5 + ((i * 5) % 12); i += 3; }
  }
  for (const [x, y, r] of [[320, 26, 60], [512, 22, 70], [704, 26, 60]]) { const l = g.createRadialGradient(x, y, 2, x, y, r); l.addColorStop(0, "rgba(255,240,214,.95)"); l.addColorStop(1, "rgba(255,240,214,0)"); g.fillStyle = l; g.fillRect(x - r, y - r, r * 2, r * 2); }
  // Blur by shrinking and stretching: works in every browser, Safari included.
  const small = document.createElement("canvas"); small.width = 128; small.height = 64;
  const s = small.getContext("2d")!; s.imageSmoothingQuality = "high";
  const mid = document.createElement("canvas"); mid.width = 256; mid.height = 128; mid.getContext("2d")!.drawImage(sharp, 0, 0, 256, 128);
  s.clearRect(0, 0, 128, 64); s.drawImage(mid, 0, 0, 128, 64);
  const t = canvasTexture(W, H, c => {
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
    c.globalAlpha = 1; c.drawImage(small, 0, 0, W, H);
    for (let i = 1; i <= 40; i++) { const a = i * 2.4, r = Math.sqrt(i) * 1.9; c.globalAlpha = 1 / (i + 1); c.drawImage(small, Math.cos(a) * r, Math.sin(a) * r, W, H); }
    c.globalAlpha = 1; const v = c.createRadialGradient(W / 2, H * 0.55, 120, W / 2, H * 0.55, W * 0.62); v.addColorStop(0, "rgba(255,255,255,0)"); v.addColorStop(1, "rgba(96,158,190,.3)"); c.fillStyle = v; c.fillRect(0, 0, W, H);
  });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 1.75, 40, 1, true, Math.PI - 1.1, 2.2), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, toneMapped: false }));
  m.scale.x = 1; m.position.set(0, 0.3, 0.62);
  t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1;
  return m;
}

/** The ring that shows where the bench will land while AR looks for the desk. */
export function buildReticle(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.13, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x29b6f6, transparent: true, opacity: 0.9, toneMapped: false }));
  m.matrixAutoUpdate = false;
  m.visible = false;
  return m;
}

/** Colour and shadow settings shared by the studio view and AR. */
export function tune(r: THREE.WebGLRenderer) {
  r.toneMapping = THREE.NeutralToneMapping;
  r.toneMappingExposure = 1.0;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
}
