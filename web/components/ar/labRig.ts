import * as THREE from "three";
import { LabWorld } from "@/components/lab3d/world";
import { buildReticle, dress, tune } from "@/components/lab3d/scenery";
import { disposeTree } from "@/components/lab3d/kit";

/**
 * Live AR (FR-05.2, FR-05.3, FR-05.6): the same bench as the runner, standing on the
 * student's real table. This file owns the WebXR session; the page owns the controls.
 *
 *   one finger   slides the bench along the table
 *   two fingers  turn it and change its size
 *   a tap        picks up the item under the finger
 */
export type EndReason = "unsupported" | "no_surface" | "exit" | "browser";
export interface LiveOptions {
  session: XRSession;
  /** The part of the screen that belongs to the camera picture, not to the controls. */
  stage: HTMLElement;
  scanMs: number;
  onPlaced: (ms: number) => void;
  onTapItem: (id: string) => void;
  onEnd: (why: EndReason) => void;
}

export class LiveBench {
  readonly world = new LabWorld();
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera();
  private anchor = new THREE.Group();
  private reticle = buildReticle();
  private hits: XRHitTestSource | null = null;
  /** The phone corrects this point as it learns the room, so the bench does not drift off it. */
  private pin: XRAnchor | null = null;
  private pinning: "idle" | "wanted" | "asked" = "idle";
  private facing = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private why: EndReason = "browser";
  private done = false;
  private placedAt = -1;
  private spin = 0;
  private spinGoal = 0;
  private size = 1;
  private unlisten = () => {};

  /** Throws when this device cannot draw; the caller then falls back (FR-05.4). */
  constructor(private o: LiveOptions) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.xr.enabled = true;
    this.renderer.xr.setReferenceSpaceType("local");
    tune(this.renderer);
    this.anchor.visible = false;
    this.scene.add(this.anchor, this.reticle);
    // The light and the shadow on the table travel with the bench.
    dress(this.scene, this.renderer, "real", this.anchor);
    this.anchor.add(this.world.root);
    this.world.nameSize = 1.7;
    this.world.setPixels(window.innerHeight * this.renderer.getPixelRatio());
    o.session.addEventListener("end", () => this.release());
    this.gestures();
  }

  async start() {
    const { session } = this.o;
    try {
      await this.renderer.xr.setSession(session);
      const viewer = await session.requestReferenceSpace("viewer");
      this.hits = (await session.requestHitTestSource?.({ space: viewer })) ?? null;
      if (!this.hits) throw new Error("no hit-test");
    } catch {
      return this.end("unsupported");
    }
    // FR-05.3: find the table in time, or fall back (FR-05.4).
    const begun = performance.now();
    this.timer = setTimeout(() => { if (this.placedAt < 0) void this.end("no_surface"); }, this.o.scanMs);
    let last = 0;
    this.renderer.setAnimationLoop((time, frame) => {
      const space = this.renderer.xr.getReferenceSpace(), t = time / 1000, dt = Math.min(0.05, Math.max(0, t - last));
      last = t;
      const pose = frame && this.hits && space ? frame.getHitTestResults(this.hits)[0]?.getPose(space) : null;
      this.reticle.visible = !!pose && this.placedAt < 0;
      if (pose) {
        this.reticle.matrix.fromArray(pose.transform.matrix);
        if (this.placedAt < 0) {
          if (this.timer) clearTimeout(this.timer);
          this.place();
          this.o.onPlaced(Math.round(performance.now() - begun));
        }
      }
      if (frame && space) this.hold(frame, space);
      this.spin += (this.spinGoal - this.spin) * Math.min(1, dt * 9);
      this.world.root.rotation.y = this.spin;
      // It settles on to the table rather than popping into the picture.
      const k = this.placedAt < 0 ? 0 : Math.min(1, (performance.now() - this.placedAt) / 650), e = 1 - (1 - k) ** 3;
      this.world.root.scale.setScalar(this.size * (0.55 + 0.45 * e));
      this.world.root.position.y = (1 - e) * 0.07;
      if (this.world.guide) this.world.guide.upright = window.innerHeight > window.innerWidth * 1.15;
      this.world.tick(dt, t, this.renderer.xr.getCamera());
      this.renderer.render(this.scene, this.camera);
    });
  }

  /** Puts the bench where the middle of the picture meets the table, facing the student. */
  place() {
    const m = this.reticle.matrix;
    this.anchor.position.setFromMatrixPosition(m);
    const eye = this.renderer.xr.getCamera().getWorldPosition(new THREE.Vector3());
    this.anchor.rotation.y = this.facing = Math.atan2(eye.x - this.anchor.position.x, eye.z - this.anchor.position.z);
    this.unpin();
    this.pinning = "wanted";
    this.anchor.visible = true;
    this.placedAt = performance.now();
  }
  /** Pins the bench to the real table (WebXR anchors) and follows the pin. Without anchors it simply stays put. */
  private hold(frame: XRFrame, space: XRReferenceSpace) {
    if (this.pinning === "wanted" && frame.createAnchor) {
      this.pinning = "asked";
      const at = this.anchor.position.clone(), half = this.facing / 2;
      frame.createAnchor(new XRRigidTransform({ x: at.x, y: at.y, z: at.z }, { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }), space)
        ?.then(a => {
          // The student moved the bench, or left, while the phone was thinking.
          if (this.done || this.pinning !== "asked" || at.distanceToSquared(this.anchor.position) > 1e-8) { a.delete(); return; }
          this.pin = a; this.pinning = "idle";
        })
        .catch(() => { if (this.pinning === "asked") this.pinning = "idle"; });
    }
    const p = this.pin && frame.trackedAnchors?.has(this.pin) !== false ? frame.getPose(this.pin.anchorSpace, space)?.transform : null;
    if (!p) return;
    this.anchor.position.set(p.position.x, p.position.y, p.position.z);
    const o = p.orientation;
    this.anchor.rotation.y = this.facing = Math.atan2(2 * (o.w * o.y + o.x * o.z), 1 - 2 * (o.x * o.x + o.y * o.y));
  }
  private unpin() { try { this.pin?.delete(); } catch {} this.pin = null; this.pinning = "idle"; }
  turn() { this.spinGoal += Math.PI / 2; }
  resize(by: number) { this.size = THREE.MathUtils.clamp(this.size * by, 0.4, 3); }

  private ray(x: number, y: number) {
    const cam = this.renderer.xr.getCamera(), r = new THREE.Ray();
    r.origin.setFromMatrixPosition(cam.matrixWorld);
    r.direction.set((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2, 0.5).applyMatrix4(cam.projectionMatrixInverse).applyMatrix4(cam.matrixWorld).sub(r.origin).normalize();
    return r;
  }
  private onTable(x: number, y: number) {
    return this.ray(x, y).intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.anchor.position.y), new THREE.Vector3());
  }

  private gestures() {
    const el = this.o.stage;
    let from: { x: number; y: number; moved: boolean; grip: THREE.Vector3 | null } | null = null;
    let slid = false;
    let two: { gap: number; angle: number } | null = null;
    const pair = (t: TouchList) => { const dx = t[1].clientX - t[0].clientX, dy = t[1].clientY - t[0].clientY; return { gap: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) }; };
    const start = (e: TouchEvent) => {
      if (this.placedAt < 0) return;
      if (e.touches.length === 2) { two = pair(e.touches); from = null; return; }
      const t = e.touches[0], hit = this.onTable(t.clientX, t.clientY);
      from = { x: t.clientX, y: t.clientY, moved: false, grip: hit ? hit.sub(this.anchor.position) : null };
    };
    const move = (e: TouchEvent) => {
      if (two && e.touches.length === 2) {
        const now = pair(e.touches);
        this.resize(now.gap / Math.max(1, two.gap));
        let d = now.angle - two.angle;
        if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
        this.spinGoal -= d; this.spin = this.spinGoal;
        two = now;
        return;
      }
      if (!from) return;
      const t = e.touches[0];
      if (!from.moved && Math.hypot(t.clientX - from.x, t.clientY - from.y) < 12) return;
      from.moved = true;
      const hit = from.grip && this.onTable(t.clientX, t.clientY);
      if (!hit) return;
      hit.sub(from.grip!);
      // A slip of the finger towards the horizon must not throw the bench across the room.
      const eye = this.renderer.xr.getCamera().getWorldPosition(new THREE.Vector3());
      if (Math.hypot(hit.x - eye.x, hit.z - eye.z) < 4) { this.unpin(); slid = true; this.anchor.position.set(hit.x, this.anchor.position.y, hit.z); }
    };
    const stop = (e: TouchEvent) => {
      if (from && !from.moved && e.touches.length === 0 && !this.world.playing) {
        const r = this.ray(from.x, from.y);
        let best: string | null = null, near = 0.055 * this.size;
        for (const a of this.world.anchors()) { if (a.kind !== "item") continue; const d = Math.sqrt(r.distanceSqToPoint(a.pos)); if (d < near) { near = d; best = a.id; } }
        if (best) this.o.onTapItem(best);
      }
      if (slid && e.touches.length === 0) { slid = false; this.pinning = "wanted"; }
      if (e.touches.length < 2) two = null;
      if (e.touches.length === 0) from = null;
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: true });
    el.addEventListener("touchend", stop); el.addEventListener("touchcancel", stop);
    this.unlisten = () => { el.removeEventListener("touchstart", start); el.removeEventListener("touchmove", move); el.removeEventListener("touchend", stop); el.removeEventListener("touchcancel", stop); };
  }

  /** Ends the session; the session's own "end" event then releases everything. */
  async end(why: EndReason) {
    if (this.done) return;
    this.why = why;
    await this.o.session.end().catch(() => this.release());
  }
  /** FR-05.6: give back the camera, the sensors and the GPU. */
  private release() {
    if (this.done) return;
    this.done = true;
    if (this.timer) clearTimeout(this.timer);
    this.unlisten();
    this.renderer.setAnimationLoop(null);
    try { this.hits?.cancel(); } catch {}
    this.unpin();
    this.world.dispose();
    this.scene.environment?.dispose();
    disposeTree(this.scene);
    this.renderer.dispose();
    this.o.onEnd(this.why);
  }
}
