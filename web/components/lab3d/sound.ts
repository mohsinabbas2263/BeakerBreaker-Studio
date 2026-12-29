/**
 * Lab sounds, made with Web Audio so there is nothing to download: glass, liquid,
 * the hiss of the burner, fizzing, and the hydrogen "pop". Off is remembered.
 */
type LoopName = "pour" | "flame" | "fizz";
const KEY = "bb_lab_sound";

class LabSound {
  private ctx: AudioContext | null = null;
  private out: AudioNode | null = null;
  private noise: AudioBuffer | null = null;
  private loops = new Map<LoopName, GainNode>();
  on = true;
  constructor() { try { this.on = localStorage.getItem(KEY) !== "off"; } catch {}
    // An iPhone counts the end of a touch as a tap, not its start, and it stops the sound when
    // the camera opens or a call comes in. The next touch anywhere brings it back.
    if (typeof document !== "undefined") for (const e of ["touchend", "click"]) document.addEventListener(e, () => { if (this.ctx) this.wake(); }, { passive: true });
  }

  /** Browsers allow sound only after a tap, so this is called from one. */
  wake() {
    if (!this.on) return;
    try {
      // Without this an iPhone with its side switch on silent plays nothing at all.
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session && session.type !== "playback") session.type = "playback";
      if (!this.ctx) {
        this.ctx = new AudioContext();
        // A phone's small speaker needs more; the compressor keeps the hydrogen pop from hurting.
        const gain = this.ctx.createGain(), soft = this.ctx.createDynamicsCompressor();
        gain.gain.value = window.matchMedia("(pointer: coarse)").matches ? 3.2 : 1;
        gain.connect(soft).connect(this.ctx.destination);
        this.out = gain;
      }
      // "interrupted" is Safari's own state, beside "suspended".
      if (this.ctx.state !== "running") void this.ctx.resume().catch(() => {});
      if (!this.noise) {
        this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
    } catch {}
  }
  toggle() {
    this.on = !this.on;
    try { localStorage.setItem(KEY, this.on ? "on" : "off"); } catch {}
    if (this.on) this.wake(); else this.quiet();
    return this.on;
  }
  loop(name: LoopName, level: number) {
    if (!this.ctx || !this.noise) return;
    let gain = this.loops.get(name);
    if (!gain) {
      if (!this.on || level <= 0) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = name === "fizz" ? "highpass" : "bandpass";
      f.frequency.value = name === "pour" ? 950 : name === "flame" ? 320 : 5200;
      f.Q.value = name === "pour" ? 2.2 : 0.6;
      gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(f).connect(gain).connect(this.out!);
      if (name === "pour") {
        const lfo = this.ctx.createOscillator(), depth = this.ctx.createGain();
        lfo.frequency.value = 7; depth.gain.value = 330;
        lfo.connect(depth).connect(f.frequency); lfo.start();
      }
      src.start();
      this.loops.set(name, gain);
    }
    const peak = { pour: 0.16, flame: 0.12, fizz: 0.035 }[name];
    gain.gain.setTargetAtTime(this.on ? Math.min(1, level) * peak : 0, this.ctx.currentTime, 0.08);
  }
  quiet() { for (const g of this.loops.values()) g.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.05); }
  close() { this.loops.clear(); void this.ctx?.close().catch(() => {}); this.ctx = null; this.out = null; this.noise = null; }

  private tone(freq: number, dur: number, level: number, type: OscillatorType = "sine", to?: number, at = 0) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + at, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  clink() { this.tone(2900, 0.28, 0.05); this.tone(4350, 0.18, 0.03); this.tone(6200, 0.1, 0.015); }
  drip() { this.tone(900, 0.09, 0.09, "sine", 1900); }
  tap() { this.tone(420, 0.05, 0.05, "triangle"); }
  right() { this.tone(660, 0.22, 0.05); this.tone(990, 0.34, 0.05, "sine", undefined, 0.09); }
  wrong() { this.tone(210, 0.24, 0.08, "triangle", 150); }
  pop() {
    this.tone(1500, 0.16, 0.3, "square", 180);
    if (!this.on || !this.ctx || !this.noise) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), t = this.ctx.currentTime;
    s.buffer = this.noise;
    g.gain.setValueAtTime(0.4, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    s.connect(g).connect(this.out!);
    s.start(t);
    s.stop(t + 0.15);
  }
}
let shared: LabSound | null = null;
export const sound = () => (shared ??= new LabSound());
