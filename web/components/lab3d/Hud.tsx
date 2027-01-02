"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import GuidanceAnswer from "@/components/game/GuidanceAnswer";
import OfflineNote from "@/components/game/OfflineNote";
import VoiceButton from "@/components/game/VoiceButton";
import { avatarSrc } from "@/lib/avatars";
import { KEEP_GOING_LINE, type useGameRunner } from "@/lib/useGameRunner";

/**
 * What lies over the bench, in the lab and in AR mode alike: a few round buttons, one
 * menu for the rest, and the step with its controls. The bench keeps the screen.
 *
 *   sheet   phone held upright: controls along the bottom
 *   dock    phone held sideways: every button in one column on the right, and the bench or
 *           the camera picture has the whole left side to itself
 *   float   laptop, or a tablet: controls in a card at the bottom right
 */
export type Layout = "sheet" | "dock" | "float";

/** The width of the column in `dock`, as CSS. */
export const DOCK = "clamp(264px, 38vw, 340px)";
const SIDEWAYS = "(orientation: landscape) and (max-height: 540px)", WIDE = "(min-width: 900px)";

export function useLayout(): Layout {
  const [layout, setLayout] = useState<Layout>("sheet");
  useEffect(() => {
    const side = window.matchMedia(SIDEWAYS), wide = window.matchMedia(WIDE);
    const read = () => setLayout(side.matches ? "dock" : wide.matches ? "float" : "sheet");
    read();
    // Safari 13 and older have only addListener.
    const all = [side, wide];
    all.forEach(m => (m.addEventListener ? m.addEventListener("change", read) : m.addListener(read)));
    return () => all.forEach(m => (m.removeEventListener ? m.removeEventListener("change", read) : m.removeListener(read)));
  }, []);
  return layout;
}

const ring = "focus:outline-none focus-visible:ring-4 focus-visible:ring-blue/60";

export const ICON = {
  exit: "M6 6l12 12M18 6 6 18",
  tools: "M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M8 14.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5",
  help: "M9 9.2a3 3 0 1 1 4.6 2.5c-1 .7-1.6 1.2-1.6 2.3M12 17.5h.01",
  down: "M6 9.5l6 6 6-6", up: "M6 14.5l6-6 6 6", left: "M14.5 6l-6 6 6 6", right: "M9.5 6l6 6-6 6",
  soundOn: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11",
  soundOff: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5",
  names: "M4 5h9l7 7-7 7H4zM8 12h.01",
  turn: "M20 12a8 8 0 1 1-2.6-5.9M20 3v4.5h-4.5",
  plus: "M12 5v14M5 12h14", minus: "M5 12h14",
  centre: "M12 3v4M12 17v4M3 12h4M17 12h4M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  camera: "M3 7h11v10H3zM14 10.5 21 7v10l-7-3.5",
  photo: "M4 8h3l2-2.5h6L17 8h3v11H4zM12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  simple: "M5 6h14M5 12h14M5 18h9",
  bench: "M9 4h6M10 4v6l-5 8.5A1 1 0 0 0 6 20h12a1 1 0 0 0 1-1.5L14 10V4",
} as const;

export function Icon({ d, size = 20 }: { d: string; size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
}

/** A round button with a picture only. Its name is read out, and shown when the mouse rests on it. */
export function RoundButton({ label, d, onClick, on, expanded, quiet }: {
  label: string; d: string; onClick: () => void; on?: boolean; expanded?: boolean;
  /** On the white controls rather than over the bench. */
  quiet?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} aria-expanded={expanded}
            className={`w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${ring}
              ${on ? "bg-[#0277bd] text-white" : quiet ? "text-[#17638a] hover:bg-sky" : "bg-white/90 text-[#17638a] shadow-md hover:bg-white"}`}>
      <Icon d={d} />
    </button>
  );
}

export interface ToolItem {
  label: string; d: string; onClick: () => void;
  /** For a tool that is switched on and off. */
  on?: boolean;
  /** Closes the menu after a tap. Turn, Bigger and Smaller are tapped several times, so they do not. */
  closes?: boolean;
}

/** One button for everything the student needs only now and then. */
export function ToolsMenu({ items }: { items: ToolItem[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); box.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div ref={box} className="relative flex-shrink-0">
      <RoundButton label="Tools" d={ICON.tools} on={open} expanded={open} onClick={() => setOpen(o => !o)} />
      {open && (
        <div role="group" aria-label="Tools" className="absolute right-0 top-[50px] z-30 w-[244px] grid grid-cols-3 gap-1 rounded-[20px] bg-white shadow-card p-1.5">
          {items.map(t => (
            <button key={t.label} type="button" aria-pressed={t.on} onClick={() => { t.onClick(); if (t.closes) setOpen(false); }}
                    className={`h-[58px] rounded-2xl flex flex-col items-center justify-center gap-1 text-[12px] font-800 whitespace-nowrap transition-colors ${ring}
                      ${t.on ? "bg-[#0277bd] text-white" : "text-[#17638a] hover:bg-sky"}`}>
              <Icon d={t.d} />{t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The step and its controls. `children` are the controls themselves. */
export function StepPanel({ runner, layout, avatar, open, onOpen, example, panelRef, children }: {
  runner: ReturnType<typeof useGameRunner>;
  /** "page": Simple view, where the step fills the page and there is no bench. */
  layout: Layout | "page"; avatar?: string | null;
  open: boolean; onOpen: (open: boolean) => void; example: string;
  panelRef: React.RefObject<HTMLDivElement | null>; children: React.ReactNode;
}) {
  const { current, steps, done, total, pct, mood, moodKey, line, seen } = runner;
  const [help, setHelp] = useState(false);
  useEffect(() => setHelp(false), [current?.id]);
  if (!current) return null;

  // On a phone the opening line waits behind "?", so the bench keeps the room. What the
  // guide says about a move is always shown.
  const reacts = mood !== "point", intro = !reacts && !!line && line !== current.instruction_text;
  const page = layout === "page", says = reacts || ((layout === "float" || page) && intro);
  const tone = mood === "worried" ? "bg-coral" : mood === "oops" ? "bg-lemon" : mood === "happy" || mood === "party" ? "bg-mint" : "bg-sky";
  const dock = layout === "dock", wrong = !!runner.lastMistake;
  const frame = {
    sheet: "inset-x-0 bottom-0 max-h-[48vh] rounded-t-[22px]",
    dock: "right-0 inset-y-0 pt-[52px] pr-[env(safe-area-inset-right)]",
    float: "right-3 bottom-3 w-[340px] rounded-card max-h-[calc(100vh-84px)]",
    page: "inset-x-0 mx-auto top-[60px] bottom-0 max-w-2xl rounded-t-[22px]",
  }[layout];

  // Held sideways the hidden controls leave one small button, and the bench has the whole screen.
  if (dock && !open) {
    return (
      <div ref={panelRef as React.Ref<HTMLDivElement>} className="absolute z-10 bottom-3 right-3 mr-[env(safe-area-inset-right)] flex items-center rounded-full bg-white/90 shadow-md pl-4">
        <h2 className="max-w-[200px] truncate font-fredoka font-600 text-[14px]">{current.title}</h2>
        <RoundButton quiet label="Show the controls" d={ICON.left} expanded={false} onClick={() => onOpen(true)} />
      </div>
    );
  }

  return (
    <div ref={panelRef as React.Ref<HTMLDivElement>} className={`absolute z-10 flex flex-col bg-white shadow-card ${frame}`} style={dock ? { width: DOCK } : undefined}>
      <div className="flex items-center gap-1 pl-4 pr-1.5 pt-1 flex-shrink-0">
        <div className="flex-1 flex gap-1" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Step ${Math.min(done + 1, total)} of ${total}`}>
          {steps.map((s, i) => <span key={s.id} className={`h-1 flex-1 rounded-full ${i < done ? "bg-green" : i === done ? "bg-blue-d" : "bg-[#dbe8f0]"}`} />)}
        </div>
        {open && <RoundButton quiet label="Help with this step" d={ICON.help} on={help} expanded={help} onClick={() => setHelp(h => !h)} />}
        {!page && <RoundButton quiet label={open ? "Hide the controls" : "Show the controls"} d={dock ? ICON.right : open ? ICON.down : ICON.up} expanded={open} onClick={() => onOpen(!open)} />}
      </div>
      {!open && <h2 className="px-4 pb-3 -mt-1 font-fredoka font-600 text-[15px] truncate">{current.title}</h2>}
      {open && (
        <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-[max(env(safe-area-inset-bottom),14px)] space-y-2.5">
          <div>
            <h2 className="font-fredoka font-600 text-[17px] leading-tight">{current.title}</h2>
            <p className="mt-0.5 text-[14px] leading-snug text-[#56657a] font-700">{current.instruction_text}</p>
          </div>
          <div aria-live="polite">
            {says && (
              <div className={`flex items-center gap-2 rounded-2xl px-2.5 py-2 transition-colors ${tone}`}>
                <Image key={moodKey} src={avatarSrc(avatar)} alt="Your guide" width={wrong ? 40 : 26} height={wrong ? 40 : 26} className={`rounded-full object-cover flex-shrink-0 ${wrong ? "w-10 h-10 mood-no" : "w-[26px] h-[26px]"}`} />
                <div className="flex-1 text-[13.5px] leading-snug font-700">
                  {/* On the bench the liquid has to reach the glass first; then the sentence says what it did. */}
                  {seen && <p key={moodKey} className={`font-800 ${current.kind === "choose" && layout !== "page" ? "seen-late" : ""}`}>{seen}</p>}
                  <p className={seen ? "mt-0.5" : ""}>{line}</p>
                </div>
                <Voice runner={runner} />
              </div>
            )}
            {wrong && !runner.offline && !help && (runner.answer ? <div className="mt-2 rounded-2xl bg-sky p-2.5"><GuidanceAnswer answer={runner.answer} /></div>
              : <button type="button" disabled={runner.asking} onClick={() => void runner.ask(undefined, `I made a mistake in this step. ${seen ?? ""} ${line ?? ""} Explain why, in simple words.`)}
                        className={`mt-1.5 min-h-[44px] px-3 rounded-xl text-[13.5px] font-800 text-[#0b6aa3] hover:bg-sky disabled:opacity-50 ${ring}`}>{runner.asking ? "Asking…" : "Tell me more"}</button>)}
          </div>
          {help && <StepHelp runner={runner} intro={intro && !says ? line : null} example={example} />}
          <OfflineNote runner={runner} />
          {children}
        </div>
      )}
    </div>
  );
}

/** The guide's opening line and Ask AI (FR-03.7). */
export function StepHelp({ runner, intro, example }: { runner: ReturnType<typeof useGameRunner>; intro?: string | null; example: string }) {
  const { answer } = runner;
  return (
    <div className="rounded-2xl bg-sky p-2.5 space-y-2">
      {intro && <div className="flex items-center gap-2"><p className="flex-1 text-[13.5px] leading-snug font-700">{intro}</p><Voice runner={runner} /></div>}
      <form onSubmit={runner.ask} className="flex gap-2">
        <label htmlFor="ask" className="sr-only">Ask about this step</label>
        <input id="ask" value={runner.question} onChange={e => runner.setQuestion(e.target.value)} maxLength={300} placeholder={example}
               className="flex-1 min-w-0 h-11 px-3 rounded-xl border-2 border-blue/25 bg-white text-[16px] font-700 text-ink placeholder:text-sub placeholder:text-[14px] focus:outline-none focus:border-blue-d" />
        <button type="submit" disabled={runner.asking || !runner.question.trim()} className={`px-4 rounded-xl bg-[#0277bd] text-white text-sm font-800 disabled:opacity-40 ${ring}`}>{runner.asking ? "…" : "Ask"}</button>
      </form>
      {answer && <GuidanceAnswer answer={answer} />}
    </div>
  );
}

/** Reads the guide's line aloud, where the server has a voice for it. */
function Voice({ runner }: { runner: ReturnType<typeof useGameRunner> }) {
  const { detail, line, current } = runner;
  return detail?.features?.voice && line && current && line !== KEEP_GOING_LINE ? <VoiceButton stepId={current.id} text={line} /> : null;
}
