import * as THREE from "three";
import { TableTracker, fromQuat, toGrey, type Mat3 } from "./tableTracker";

/**
 * Stands the bench in the rear camera's picture and keeps it on its spot on the table.
 *
 * Three things have to be right for that, and all three live here:
 *   the lens     the drawn camera sees as wide as the phone's; with a narrower one the bench
 *                runs ahead of the table at every turn of the hand
 *   the place    the motion sensor gives the direction, the table's own marks the position
 *   the moment   the camera picture is drawn together with the bench, and the bench is drawn
 *                for exactly that picture, so neither is ever ahead of the other
 */
/** What a phone's main camera sees along the long side of its video. */
const LONG_SIDE = 66;
/** The sensor answers sooner than the camera; this is about how much sooner, in ms. */
const CAMERA_LATE = 45;
/** A wide lens makes the front row larger and lower, so the bench stands a little further off. */
const ROOM = 1.3;

interface Scene { w: number; h: number; inset: { right: number; bottom: number; top: number }; focus: THREE.Vector3; fits: number }
export interface Steady { facing: number; scale: number; plain: boolean }

export class CameraHold {
  private turns: { t: number; q: THREE.Quaternion }[] = [];
  private tracker: TableTracker | null = null;
  private at: { reach: number; facing: number; scale: number; inset: Scene["inset"] } | null = null;
  private canvas = document.createElement("canvas");
  private pen = this.canvas.getContext("2d", { willReadFrequently: true })!;
  private picture: THREE.Texture | null = null;
  private source: HTMLVideoElement | null = null;
  private fresh = false;
  private lens = "";
  private pixels = 90000;
  private cost = 0;
  private counted = 0;
  private grip = 40;
  private plain = false;
  private gone = false;
  private everyFrame = false;

  constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {}

  sense(q: THREE.Quaternion, t: number) {
    this.turns.push({ t, q: q.clone() });
    if (this.turns.length > 24) this.turns.shift();
  }
  /** Which way the phone faced at that moment. */
  private facedAt(t: number) {
    const s = this.turns;
    for (let i = s.length - 1; i > 0; i--) if (s[i - 1].t <= t) {
      const a = s[i - 1], b = s[i];
      return a.q.clone().slerp(b.q, THREE.MathUtils.clamp((t - a.t) / Math.max(1, b.t - a.t), 0, 1));
    }
    return s[0].q.clone();
  }

  /** Puts the bench in front of the student again at the next frame. */
  release() { this.at = null; this.tracker = null; this.lens = ""; }

  /** Sets the camera for this frame. Null until the sensor and the camera are both running. */
  frame(video: HTMLVideoElement | null, now: number, s: Scene): Steady | null {
    if (!video || !this.turns.length || video.readyState < 2 || !video.videoWidth) return this.steady();
    if (this.source !== video) this.follow(video);
    if (!this.fresh && !this.everyFrame && this.at) return this.steady();
    this.fresh = false;

    const { w, h } = s, vw = video.videoWidth, vh = video.videoHeight, k = Math.max(w / vw, h / vh);
    const f = k * Math.max(vw, vh) / 2 / Math.tan(THREE.MathUtils.degToRad(LONG_SIDE / 2));
    const sees = Math.atan(h / 2 / f), q = this.facedAt(now - CAMERA_LATE), R = fromQuat(q.x, q.y, q.z, q.w);
    this.camera.clearViewOffset();
    this.camera.fov = THREE.MathUtils.radToDeg(sees * 2);

    // The same framing as in the lab room, whatever the lens.
    if (!this.at) this.place(q, f, s, Math.max(0.3, ROOM * s.fits / Math.tan(sees)));
    const at = this.at!;
    // A wider bench in a later step may shrink a little to fit; it never moves or grows back.
    at.scale = Math.min(at.scale, Math.max(0.7, at.reach / (Math.max(0.3, ROOM * s.fits / Math.tan(sees)))));

    const small = Math.min(1, Math.sqrt(this.pixels / (w * h))), gw = Math.round(w * small), gh = Math.round(h * small), lens = `${w} ${h} ${vw} ${vh} ${this.pixels}`;
    if (!this.tracker) this.tracker = new TableTracker(f * small, gw, gh, { R, C: this.camera.position.toArray() as [number, number, number] });
    else if (this.lens !== lens) this.tracker.lens(f * small, gw, gh);
    if (this.lens !== lens) { this.lens = lens; this.canvas.width = gw; this.canvas.height = gh; this.pen.imageSmoothingQuality = "medium"; this.crop(w / k / vw, h / k / vh); }

    const begun = performance.now();
    this.pen.drawImage(video, (vw - w / k) / 2, (vh - h / k) / 2, w / k, h / k, 0, 0, gw, gh);
    this.picture!.needsUpdate = true;
    this.tracker.update(toGrey(this.pen.getImageData(0, 0, gw, gh).data, gw, gh), R);
    this.spare(performance.now() - begun);

    this.grip += (this.tracker.held - this.grip) * 0.03;
    this.plain = this.plain ? this.grip < 20 : this.grip < 12;
    return this.steady();
  }
  /** The same place until the next camera picture comes: LabView moves the camera at every screen frame. */
  private steady(): Steady | null {
    if (!this.at || !this.tracker) return null;
    this.camera.position.fromArray(this.tracker.C);
    this.camera.quaternion.setFromRotationMatrix(matrix(this.tracker.R));
    return { facing: this.at.facing, scale: this.at.scale, plain: this.plain };
  }

  /** Stands the bench where the middle of the free part of the picture looks. */
  private place(q: THREE.Quaternion, f: number, s: Scene, reach: number) {
    const d = new THREE.Vector3(-s.inset.right / 2 / f, (s.inset.bottom - s.inset.top) / 2 / f, -1).normalize().applyQuaternion(q);
    // Nobody works on the ceiling: a phone held level still gets a bench it can look down on.
    d.setY(THREE.MathUtils.clamp(d.y, -0.8, -0.3)).normalize();
    this.camera.position.copy(s.focus).addScaledVector(d, -reach);
    this.at = { reach, facing: Math.atan2(-d.x, -d.z), scale: 1, inset: s.inset };
    this.grip = 40; this.plain = false;
  }

  private follow(video: HTMLVideoElement) {
    this.source = video;
    this.picture?.dispose();
    const t = new THREE.Texture(video as unknown as HTMLImageElement) as THREE.Texture & { isVideoTexture: boolean; update: () => void };
    // A video texture that changes only when told to: with the frame the bench was fitted to.
    t.isVideoTexture = true; t.update = () => {};
    t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter;
    this.picture = t; this.scene.background = t; this.lens = ""; this.fresh = true;
    if ("requestVideoFrameCallback" in video) {
      const tick = () => { if (this.gone || this.source !== video) return; this.fresh = true; video.requestVideoFrameCallback(tick); };
      video.requestVideoFrameCallback(tick);
    } else this.everyFrame = true;
  }
  private crop(x: number, y: number) { this.picture!.repeat.set(x, y); this.picture!.offset.set((1 - x) / 2, (1 - y) / 2); }

  /** NFR-11: a slow phone follows the table in a smaller picture. */
  private spare(ms: number) {
    this.cost += ms;
    if (++this.counted < 45) return;
    if (this.cost / this.counted > 16 && this.pixels > 40000) this.pixels *= 0.6;
    this.cost = this.counted = 0;
  }

  dispose() { this.gone = true; this.source = null; this.scene.background = null; this.picture?.dispose(); }
}

const matrix = (R: Mat3) => new THREE.Matrix4().set(R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, 0, 0, 0, 1);
