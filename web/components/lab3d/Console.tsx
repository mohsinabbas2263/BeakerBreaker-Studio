"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Step, StepActionResponse } from "@/lib/api";
import type { LabWorld } from "./world";
import { toolFor } from "@/lib/labScripts";
import { item, place } from "@/lib/labItems";
import { sound } from "./sound";

/**
 * The controls beside the 3D bench. They work the way the apparatus does: hold to pour,
 * open the burette tap, light the burner and watch the clock. Each one only sends what
 * the student did; the server judges it (FR-02.5).
 */
export type LabAction = Record<string, string | number>;
interface Props {
  step: Step;
  reveal: Record<string, unknown> | null;
  busy: boolean;
  worldRef: React.MutableRefObject<LabWorld | null>;
  /** Sends the move, plays the result, and answers what the server said. */
  play: (a: LabAction) => Promise<StepActionResponse | null>;
  /** The items are listed beside these controls (live AR) instead of on the bench. */
  listed?: boolean;
}

const cta = "w-full min-h-[46px] py-2 rounded-2xl font-fredoka font-600 text-[16px] text-white bg-green-d hover:bg-[#25694a] shadow-md transition-colors disabled:opacity-40 disabled:shadow-none " +
  "focus:outline-none focus-visible:ring-4 focus-visible:ring-green/40";
const soft = "min-h-[46px] rounded-2xl font-800 text-[14px] text-[#17638a] bg-sky hover:bg-[#d7edfb] transition-colors disabled:opacity-40 " +
  "focus:outline-none focus-visible:ring-4 focus-visible:ring-blue/40";

const decimals = (n: number) => String(n).split(".")[1]?.length ?? 0;

/** A button that works while it is held down, by finger, mouse or the space bar. */
function Hold({ onHold, onEnd, children, className, disabled, label }: {
  onHold: (dt: number, held: number) => void; onEnd?: () => void; children: React.ReactNode; className: string; disabled?: boolean; label?: string;
}) {
  const raf = useRef(0), cb = useRef({ onHold, onEnd }), on = useRef(false);
  cb.current = { onHold, onEnd };
  const stop = useCallback(() => { if (!on.current) return; on.current = false; cancelAnimationFrame(raf.current); cb.current.onEnd?.(); }, []);
  const start = () => {
    if (on.current || disabled) return;
    sound().wake();
    on.current = true;
    const t0 = performance.now();
    let last = t0;
    const loop = (now: number) => { if (!on.current) return; cb.current.onHold(Math.min(0.2, (now - last) / 1000), (now - t0) / 1000); last = now; raf.current = requestAnimationFrame(loop); };
    raf.current = requestAnimationFrame(loop);
  };
  useEffect(() => () => { on.current = false; cancelAnimationFrame(raf.current); }, []);
  useEffect(() => { if (disabled) stop(); }, [disabled, stop]);
  return (
    <button type="button" disabled={disabled} aria-label={label} className={`${className} touch-none select-none`}
            onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); start(); }} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
            onContextMenu={e => e.preventDefault()}
            onKeyDown={e => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); start(); } }}
            onKeyUp={e => { if (e.key === " " || e.key === "Enter") stop(); }} onBlur={stop}>
      {children}
    </button>
  );
}

function Reading({ value, unit, note }: { value: string; unit?: string; note?: string }) {
  return (
    <div className="flex-1 flex items-baseline justify-center gap-1.5 text-ink" aria-live="polite">
      <span className="text-[30px] leading-none font-fredoka font-600 tabular-nums">{value}</span>
      <span className="text-base font-700 text-[#56657a]">{unit}</span>
      {note && <span className="text-xs font-700 text-[#56657a] ml-2">{note}</span>}
    </div>
  );
}
const Hint = ({ children }: { children: React.ReactNode }) => <p className="text-[13px] font-800 text-green-d text-center">{children}</p>;

// ── measuring ─────────────────────────────────────────────────────────────────

function Measure({ step, reveal, busy, worldRef, play }: Props) {
  const c = step.config, min = c.min ?? 0, max = c.max ?? 50, inc = c.step ?? 1, d = decimals(inc);
  const tool = toolFor(step);
  const [value, setValue] = useState(min);
  const raw = useRef(min);
  const set = (n: number, flow = 0) => {
    raw.current = Math.min(max, Math.max(min, n));
    const v = +(min + Math.round((raw.current - min) / inc) * inc).toFixed(6);
    setValue(v);
    const live = worldRef.current?.live;
    if (live) { live.amount = v; live.flow = flow; }
  };
  const still = () => { const l = worldRef.current?.live; if (l) l.flow = 0; raw.current = value; };
  const hint = reveal?.target !== undefined && <Hint>Hint: {String(reveal.target)} {c.unit}</Hint>;

  if (tool === "none") return <Answer step={step} reveal={reveal?.target} busy={busy} onSend={v => play({ value: v })} />;

  if (tool === "dropper") {
    return (
      <div className="space-y-2">
        <Reading value={String(value)} unit={value === 1 ? "drop" : "drops"} />
        <button type="button" disabled={busy || value >= max} className={`${soft} w-full`}
                onClick={() => { sound().wake(); worldRef.current?.addOne(); set(value + 1); }}>Squeeze the dropper</button>
        {hint}
        <div className="flex gap-2">
          <button type="button" disabled={busy || value === 0} onClick={() => set(0)} className={`${soft} px-4`}>Start again</button>
          <button type="button" disabled={busy || value === 0} onClick={() => play({ value })} className={cta}>That is enough</button>
        </div>
      </div>
    );
  }
  const speed = (max - min) / 6.5;
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <button type="button" disabled={busy} aria-label={`${inc} ${c.unit ?? ""} less`} className={`${soft} min-w-[46px] px-2`} onClick={() => set(value - inc)}>−{inc}</button>
        <Reading value={value.toFixed(d)} unit={c.unit} />
        <button type="button" disabled={busy} aria-label={`${inc} ${c.unit ?? ""} more`} className={`${soft} min-w-[46px] px-2`} onClick={() => { sound().wake(); sound().drip(); set(value + inc); }}>+{inc}</button>
      </div>
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <Hold disabled={busy} className={soft} onHold={dt => set(raw.current - speed * 1.4 * dt)} onEnd={still}>Tip back</Hold>
        <Hold disabled={busy} className={soft} onEnd={still}
              onHold={(dt, held) => { const f = Math.min(1, 0.25 + held * 0.8); set(raw.current + speed * f * dt, raw.current >= max ? 0 : f); }}>
          Hold to pour
        </Hold>
      </div>
      {hint}
      <button type="button" disabled={busy || value === min} onClick={() => play({ value })} className={cta}>{step.action_label ?? "Transfer"}</button>
    </div>
  );
}

// ── burette, spatula, dropper: stop at the right moment ───────────────────────

function AddUntil({ step, reveal, busy, worldRef, play }: Props) {
  const c = step.config, incs = c.increments ?? [1], fine = Math.min(...incs), coarse = Math.max(...incs), d = Math.max(...incs.map(decimals));
  const [added, setAdded] = useState(0);
  const raw = useRef(0);
  const scoops = /spoon|spatula|granule|drop/.test(c.unit ?? "");
  const one = ({ spoons: "spoonful", spatulas: "spatula", granules: "granule", drops: "drop" } as Record<string, string>)[c.unit ?? ""] ?? "drop";
  const set = (n: number, flow = 0) => {
    raw.current = n;
    const v = +(Math.floor(n / fine + 1e-6) * fine).toFixed(6);
    setAdded(v);
    const l = worldRef.current?.live; if (l) { l.amount = v; l.flow = flow; }
    return v;
  };
  const shut = () => { const l = worldRef.current?.live; if (l) l.flow = 0; };
  const stop = async () => {
    shut();
    const res = await play({ stop_at: added });
    if (res && !res.step_complete) set(0);   // the run is spoilt, as in a real titration
  };
  return (
    <div className="space-y-2">
      <Reading value={added.toFixed(d)} unit={c.unit} note="added" />
      {scoops ? (
        <button type="button" disabled={busy} className={`${soft} w-full`} onClick={() => { sound().wake(); worldRef.current?.addOne(); set(added + fine); }}>Add one {one}</button>
      ) : (
        <div className="grid grid-cols-[2fr_1fr] gap-2">
          <Hold disabled={busy} className={soft} onEnd={() => { shut(); raw.current = added; }}
                onHold={(dt, held) => { const f = Math.min(1, 0.2 + held * 0.45); set(raw.current + coarse * 3 * f * dt, f); }}>{(c.end ?? 0) >= 100 ? "Hold to pour" : "Hold to open the tap"}</Hold>
          <button type="button" disabled={busy} className={soft} onClick={() => { sound().wake(); worldRef.current?.addOne(); set(added + fine); }}>+{fine}</button>
        </div>
      )}
      {reveal?.end !== undefined && <Hint>Hint: stop at {String(reveal.end)} {c.unit}</Hint>}
      <button type="button" disabled={busy || added === 0} onClick={stop} className={cta}>Stop here</button>
    </div>
  );
}

// ── the burner ────────────────────────────────────────────────────────────────

/** One second at the bench is this many seconds on the lab clock. */
const CLOCK = 6;

function Heat({ step, reveal, busy, worldRef, play }: Props) {
  const levels = step.config.levels ?? ["low", "high"];
  const [on, setOn] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const now = useRef({ level: null as string | null, s: 0 });
  const seq = reveal?.sequence as string[] | undefined;
  const name = (l: string) => (l === "low" ? "Gentle flame" : l === "high" ? "Strong flame" : l);

  const flame = useCallback((l: string | null) => {
    now.current = { level: l, s: 0 };
    setOn(l); setSeconds(0);
    const live = worldRef.current?.live; if (live) { live.level = l; live.seconds = 0; }
  }, [worldRef]);

  const send = async () => {
    const { level, s } = now.current;
    if (!level) return true;
    now.current.level = null;            // the clock stops while the server looks
    const res = await play({ level, seconds: Math.min(60, Math.round(s)) });
    return !!res && res.outcome !== "mistake" && !res.step_complete;
  };
  const turn = async (l: string | null) => {
    sound().wake();
    if (!now.current.level) { if (l) flame(l); return; }
    const carryOn = await send();
    flame(l && carryOn ? l : null);
  };
  const turnRef = useRef(turn);
  turnRef.current = turn;

  useEffect(() => {
    if (!on) return;
    let raf = 0, last = performance.now();
    const loop = (t: number) => {
      const n = now.current;
      if (n.level) {
        n.s += Math.min(0.25, (t - last) / 1000) * CLOCK;
        setSeconds(Math.floor(n.s));
        const live = worldRef.current?.live; if (live) { live.level = n.level; live.seconds = n.s; }
        if (n.s >= 60) { void turnRef.current(null); return; }
      }
      last = t;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [on, worldRef]);

  return (
    <div className="space-y-2">
      <Reading value={`0:${String(Math.min(59, seconds)).padStart(2, "0")}`} note={on ? `${CLOCK}× faster clock` : "Burner is off"} />
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${levels.length}, 1fr)` }} role="group" aria-label="Flame">
        {levels.map(l => (
          <button key={l} type="button" disabled={busy || on === l} aria-pressed={on === l} onClick={() => turn(l)}
                  className={`${soft} ${on === l ? "!bg-[#c2410c] !text-white !opacity-100" : ""}`}>{name(l)}</button>
        ))}
      </div>
      {seq && <Hint>Hint: {seq.map(name).join(", then ")}, at least {String(reveal?.min_seconds)} s each</Hint>}
      {on && <button type="button" disabled={busy} onClick={() => turn(null)} className={cta}>Turn off the burner</button>}
    </div>
  );
}

// ── reading and calculating ───────────────────────────────────────────────────

/** Looks closely at the scale. The number is not printed: reading it is the task. */
function Scale({ kind, value, unit }: { kind: string; value: number; unit: string }) {
  const max = kind === "thermometer" ? 110 : kind === "syringe" ? 60 : Math.max(10, Math.ceil(value / 10) * 10 + 10);
  const major = kind === "ruler" && max <= 20 ? 1 : 10, minor = major / (kind === "ruler" && max <= 20 ? 10 : 5);
  // A magnifier: show the part of the scale round the reading, off centre so it gives nothing away.
  const span = Math.min(max, major * 5), from = Math.max(0, Math.min(max - span, Math.floor((value - span * 0.38) / major) * major)), L = 300;
  const pos = (v: number) => ((v - from) / span) * L;
  const ticks = Array.from({ length: Math.round(span / minor) + 1 }, (_, i) => +(from + i * minor).toFixed(4));
  const fill = kind === "thermometer" ? "#e23b3b" : kind === "syringe" ? "#8fd0ec" : "#4FC3F7";
  return (
    <svg viewBox="0 0 340 104" className="w-full" role="img" aria-label={`Close view of the ${kind} scale in ${unit}`}>
      <defs>
        <linearGradient id="lab-glass" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".5" /><stop offset=".3" stopColor="#fff" stopOpacity=".07" /><stop offset="1" stopColor="#fff" stopOpacity=".24" /></linearGradient>
        <clipPath id="lab-lens"><rect x="4" y="4" width="332" height="96" rx="16" /></clipPath>
      </defs>
      <g clipPath="url(#lab-lens)">
        <rect x="4" y="4" width="332" height="96" fill="#ffffff" />
        <rect x="0" y="16" width={20 + pos(value)} height="24" fill={fill} opacity={kind === "ruler" ? 0.28 : 0.95} />
        {kind !== "thermometer" && <rect x={18 + pos(value)} y="10" width="4" height="36" rx="2" fill={"#17638a"} />}
        <rect x="0" y="16" width="340" height="24" fill="url(#lab-glass)" stroke="#9cc4d8" strokeWidth="1.5" />
        {ticks.map(t => { const M = Math.abs(t / major - Math.round(t / major)) < 1e-6; return (
          <g key={t} transform={`translate(${20 + pos(t)},0)`}>
            <line y1="44" y2={M ? 66 : 56} stroke="#2D3748" strokeWidth={M ? 2 : 1} opacity={M ? 1 : 0.7} />
            {M && <text y="86" fontSize="15" fontWeight="700" textAnchor="middle" fill="#2D3748">{t}</text>}
          </g>); })}
      </g>
      <rect x="4" y="4" width="332" height="96" rx="16" fill="none" stroke="#29B6F6" strokeOpacity=".55" strokeWidth="2" />
    </svg>
  );
}

function Answer({ step, reveal, busy, onSend }: { step: Step; reveal: unknown; busy: boolean; onSend: (v: number) => void }) {
  const [value, setValue] = useState("");
  const c = step.config as Step["config"] & { instrument?: string; display?: number };
  return (
    <form className="space-y-2" onSubmit={e => { e.preventDefault(); const n = Number(value); if (value.trim() !== "" && Number.isFinite(n)) onSend(n); }}>
      {c.instrument && c.display !== undefined && <Scale kind={c.instrument} value={c.display} unit={c.unit ?? ""} />}
      <label className="flex items-center justify-center gap-2.5">
        <span className="sr-only">Your answer</span>
        <input type="number" inputMode="decimal" step="any" value={value} onChange={e => setValue(e.target.value)} placeholder="0"
               className="w-40 px-3 py-1.5 rounded-xl bg-sky border-2 border-blue/25 focus:border-blue-d outline-none text-2xl font-fredoka font-600 tabular-nums text-ink text-center placeholder:text-muted" />
        {c.unit && <span className="text-lg font-700 text-[#56657a]">{c.unit}</span>}
      </label>
      {reveal !== undefined && <Hint>Hint: {String(reveal)} {c.unit}</Hint>}
      <button type="submit" disabled={busy || value.trim() === ""} className={cta}>Check my answer</button>
    </form>
  );
}

function Observe({ step, reveal, busy, play }: Props) {
  return (
    <div className="space-y-2">
      {Object.entries(step.config.options ?? {}).map(([key, text], i) => (
        <button key={key} type="button" disabled={busy} onClick={() => { sound().wake(); void play({ option: key }); }}
                className={`${soft} !text-ink w-full text-left px-3.5 py-2.5 flex items-center gap-3 leading-snug ${reveal?.correct === key ? "!bg-mint ring-2 ring-green" : ""}`}>
          <span className="text-[#0277bd]">{String.fromCharCode(65 + i)}</span><span>{text}</span>
        </button>
      ))}
    </div>
  );
}

function Confirm({ step, busy, worldRef, play }: Props) {
  const [k, setK] = useState(0);
  const sent = useRef(false);
  const to = (v: number) => { setK(v); const l = worldRef.current?.live; if (l) l.hold = v; };
  return (
    <Hold disabled={busy} className={`${soft} relative overflow-hidden w-full`}
          onHold={dt => { if (sent.current) return; const v = Math.min(1, k + dt / 2.4); to(v); if (v >= 1) { sent.current = true; void play({}).then(r => { if (!r) { sent.current = false; to(0); } }); } }}>
      <span className="absolute inset-y-0 left-0 bg-green/35" style={{ width: `${k * 100}%` }} aria-hidden />
      <span className="relative">{k >= 1 ? "Done" : `Hold: ${step.action_label || "do this step"}`}</span>
    </Hold>
  );
}

/** Items as buttons, for live AR where a finger cannot reach into the camera picture. */
export function ItemList({ step, progress, reveal, busy, onPick }: {
  step: Step; progress: StepActionResponse["progress"]; reveal: Record<string, unknown> | null; busy: boolean; onPick: (item: string, zone: string | null) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  if (step.kind !== "gear" && step.kind !== "choose" && step.kind !== "place") return null;
  const placed = progress.placed ?? {}, used = [...(progress.worn ?? []), ...Object.values(placed)];
  const open = (step.config.zones ?? []).filter(z => !placed[z]);
  const hints = [...((reveal?.required as string[] | undefined) ?? []), reveal?.correct, ...Object.values((reveal?.answer as Record<string, string> | undefined) ?? {})];
  const tap = (id: string) => { sound().wake(); if (step.kind !== "place") onPick(id, null); else if (open.length === 1) onPick(id, open[0]); else setPicked(p => (p === id ? null : id)); };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {(step.config.items ?? []).filter(id => !used.includes(id)).map(id => (
          <button key={id} type="button" disabled={busy} aria-pressed={picked === id} onClick={() => tap(id)}
                  className={`${soft} px-3.5 ${picked === id ? "!bg-[#0277bd] !text-white" : hints.includes(id) ? "!bg-mint ring-2 ring-green" : ""}`}>{item(id).label}</button>
        ))}
      </div>
      {picked && (
        <div className="flex flex-wrap gap-2">
          {open.map(z => <button key={z} type="button" disabled={busy} onClick={() => { onPick(picked, z); setPicked(null); }} className={`${soft} px-3.5 py-2.5 !bg-white ring-2 ring-blue-d`}>{place(z)}</button>)}
        </div>
      )}
    </div>
  );
}

export default function Console(props: Props) {
  if (props.listed && /^(gear|choose|place)$/.test(props.step.kind)) return null;
  switch (props.step.kind) {
    case "gear": return <p className="text-[13px] font-700 text-[#56657a]">Drag what you need up towards you, or tap its name.</p>;
    case "choose": return <p className="text-[13px] font-700 text-[#56657a]">Drag it to the ring, or tap its name.</p>;
    case "place": return <p className="text-[13px] font-700 text-[#56657a]">{(props.step.config.zones?.length ?? 1) > 1 ? "Drag each one to its ring. Or tap it, then tap its place." : "Drag it to the ring, or tap its name."}</p>;
    case "measure": return <Measure {...props} />;
    case "add_until": return <AddUntil {...props} />;
    case "heat": return <Heat {...props} />;
    case "read": return <Answer step={props.step} reveal={props.reveal?.value} busy={props.busy} onSend={v => props.play({ value: v })} />;
    case "observe": return <Observe {...props} />;
    default: return <Confirm {...props} />;
  }
}
