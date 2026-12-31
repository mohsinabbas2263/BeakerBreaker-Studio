import { api, ApiError, NetworkError, type ExperimentDetailResponse, type Mood, type StartSessionResponse, type Step, type StepActionResponse } from "./api";

/**
 * Working through a break in the connection (report Section 2.1.6, NFR-05).
 *
 * Experiments the student has opened are kept on the device, and so is every move made
 * while the server is out of reach. The answers are NOT on the device (FR-02.5), so an
 * offline move is never called right or wrong here: it waits, and when the connection is
 * back the moves go to the server in order and the server judges each one as usual. If one
 * was wrong the student goes back to that step; the moves made after it are kept and sent
 * once it is put right.
 *
 * Everything is stored under the student's own id, so the next person on a shared school
 * computer does not see it, and logging out removes it except for moves not sent yet.
 */
export type Progress = StepActionResponse["progress"];
export type Mode = "standard" | "ar";
export interface Move { id: string; stepId: number; order: number; action: Record<string, string | number>; hinted: boolean }
export interface Run {
  sessionId: number | null;
  mode: Mode;
  /** Steps finished as far as the student can see, judged or not. */
  done: number;
  /** Progress inside the step that is open. */
  progress: Progress;
  queue: Move[];
}

const ROOT = "bb_off:";
function uid(): string | null {
  try { return String(JSON.parse(localStorage.getItem("bb_user") ?? "null")?.id ?? "") || null; } catch { return null; }
}
function read<T>(key: string): T | null {
  const u = typeof window === "undefined" ? null : uid();
  if (!u) return null;
  try { return JSON.parse(localStorage.getItem(`${ROOT}${u}:${key}`) ?? "null") as T | null; } catch { return null; }
}
/** False when the device refused (storage full or blocked), so nobody is told it was saved. */
function write(key: string, value: unknown): boolean {
  const u = uid();
  if (!u) return false;
  try { localStorage.setItem(`${ROOT}${u}:${key}`, JSON.stringify(value)); return true; } catch { return false; }
}
function remove(key: string) { const u = uid(); try { if (u) localStorage.removeItem(`${ROOT}${u}:${key}`); } catch {} }

// ── content ───────────────────────────────────────────────────────────────────

const KEPT = /^\/experiments(\/\d+)?$/;
export function keepContent(path: string, data: unknown) {
  if (typeof window !== "undefined" && KEPT.test(path)) write(`get:${path}`, data);
}
export function savedContent<T>(path: string): T | null {
  return KEPT.test(path) ? read<T>(`get:${path}`) : null;
}
export function forgetContent() {
  const u = uid();
  if (!u) return;
  try {
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith(`${ROOT}${u}:get:`)) localStorage.removeItem(k);
      if (k.startsWith(`${ROOT}${u}:run:`) && !(JSON.parse(localStorage.getItem(k) ?? "{}").queue?.length)) localStorage.removeItem(k);
    }
  } catch {}
}

// ── the student's place in an experiment ──────────────────────────────────────

export const loadRun = (exp: string | number) => read<Run>(`run:${exp}`);
export const saveRun = (exp: string | number, run: Run) => write(`run:${exp}`, run);
export const dropRun = (exp: string | number) => remove(`run:${exp}`);

/** Experiments with moves the server has not seen. */
export function unsent(): string[] {
  const u = typeof window === "undefined" ? null : uid();
  if (!u) return [];
  try {
    return Object.keys(localStorage).filter(k => k.startsWith(`${ROOT}${u}:run:`)).map(k => k.split(":").pop()!)
      .filter(id => (loadRun(id)?.queue.length ?? 0) > 0);
  } catch { return []; }
}

export function moveId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();   // not on plain http
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = Array.from(b, x => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * What a move changes on the student's own screen. A step with a single move is over once
 * the move is made, and "place" once every place is filled. For "gear" and "heat" only the
 * server knows how much is enough, so the student says when they are done.
 */
export function applyLocally(step: Step, action: Move["action"], p: Progress): { progress: Progress; over: boolean } {
  switch (step.kind) {
    case "gear": return { progress: { ...p, worn: Array.from(new Set([...(p.worn ?? []), String(action.item)])) }, over: false };
    case "place": {
      const placed = { ...p.placed, [String(action.zone)]: String(action.item) };
      return { progress: { ...p, placed }, over: (step.config.zones ?? []).every(z => placed[z]) };
    }
    case "heat": return { progress: { ...p, stage: (p.stage ?? 0) + 1 }, over: false };
    default: return { progress: {}, over: true };
  }
}
export const studentDecides = (step?: Step) => step?.kind === "gear" || step?.kind === "heat";

// ── sending what was kept ─────────────────────────────────────────────────────

export interface Checked {
  sessionId: number;
  done: number;
  finished: boolean;
  progress: Progress;
  /** Steps the server accepted in this round. */
  accepted: number;
  /** Where the student has to put something right. */
  stuck: { order: number; line: string; mood: Mood; reveal: Record<string, unknown> | null; code: string | null } | null;
  /** Mistakes the server found in steps that were still finished. */
  notes: string[];
  badges: NonNullable<StepActionResponse["badges_awarded"]>;
}
const sending = new Map<string, Promise<Checked | null>>();

/** Sends the kept moves of one experiment, in order. Null: nothing to send, or still offline. */
export function sendKept(exp: string): Promise<Checked | null> {
  const running = sending.get(exp);
  if (running) return running;
  const job = send(exp).finally(() => sending.delete(exp));
  sending.set(exp, job);
  return job;
}

async function send(exp: string): Promise<Checked | null> {
  let run = loadRun(exp);
  if (!run?.queue.length) return null;
  const claimed = run.done;   // steps the student has moved on from
  const keep = (change: Partial<Run>) => { run = { ...run!, ...change }; saveRun(exp, run); };
  try {
    let done: number;
    if (!run.sessionId) {
      const s = await api.post<StartSessionResponse>(`/experiments/${exp}/start`, { presentation_mode: run.mode });
      done = s.session.completed_step_ids?.length ?? 0;
      keep({ sessionId: s.session.id });
    } else done = run.queue[0].order - 1;

    const out: Checked = { sessionId: run.sessionId!, done, finished: false, progress: {}, accepted: 0, stuck: null, notes: [], badges: [] };
    let order = 0, last: StepActionResponse | null = null, told: string | null = null;

    while (run.queue.length) {
      const m: Move = run.queue[0];
      // Every move of a step has been sent and the step is still open: back to the student.
      if (last && !last.step_complete && m.order !== order) break;
      if (m.order > out.done + 1) break;   // a gap that only the student can fill
      if (m.order !== order) { order = m.order; last = null; told = null; }

      let res: StepActionResponse;
      try {
        res = await api.post<StepActionResponse>(`/sessions/${run.sessionId}/steps/${m.stepId}/actions`, { action: m.action, hinted: m.hinted, move_id: m.id });
      } catch (err) {
        if (!(err instanceof ApiError) || err.status === 429 || err.status >= 500) throw err;
        // The server is somewhere else (another device, or a finished session): follow it.
        const d = await api.get<ExperimentDetailResponse>(`/experiments/${exp}`);
        const same = d.resume?.session_id === run.sessionId;
        if (err.code === "session_finished" || !same) { dropRun(exp); return { ...out, done: d.steps.length, finished: err.code === "session_finished" }; }
        out.done = d.resume!.steps_completed;
        keep({ queue: run.queue.filter(q => q.order > out.done) });
        if (err.code !== "out_of_order") keep({ queue: [] });   // a move the server cannot read
        last = null;
        if (!run.queue.length || run.queue[0].order > out.done + 1) break;
        continue;
      }

      last = res;
      out.badges.push(...(res.badges_awarded ?? []));
      if (res.outcome === "mistake") told ??= res.message;
      // A second try at the wrong heat would only count a second mistake.
      const over = res.step_complete || (res.outcome === "mistake" && !["gear", "place"].includes(kindOf(exp, m.stepId)));
      keep({ queue: run.queue.slice(1).filter(q => !over || q.order !== m.order) });
      if (res.step_complete) {
        out.accepted++; out.done = res.steps_completed; out.progress = {};
        if (told) out.notes.push(told);
        if (res.quiz_unlocked) { out.finished = true; break; }
      } else out.progress = res.progress ?? {};
    }

    if (last && !last.step_complete && (told || claimed >= order)) {
      out.stuck = {
        order, line: told ?? "Something is still missing in this step. Have another look.",
        mood: last.outcome === "mistake" ? last.mood : "think", reveal: last.reveal, code: last.mistake_code,
      };
    }
    if (out.finished) dropRun(exp); else keep({ done: out.done, progress: out.progress });
    return out;
  } catch (err) {
    if (err instanceof NetworkError || err instanceof ApiError) return null;   // tried again later; nothing is lost
    throw err;
  }
}
function kindOf(exp: string, stepId: number) {
  return savedContent<ExperimentDetailResponse>(`/experiments/${exp}`)?.steps.find(s => s.id === stepId)?.kind ?? "choose";
}

// ── the pages themselves ──────────────────────────────────────────────────────

const canServe = () => typeof window !== "undefined" && "serviceWorker" in navigator && process.env.NODE_ENV === "production";
export function startServiceWorker() { if (canServe()) navigator.serviceWorker.register("/sw.js").catch(() => {}); }
/** Asks the service worker to keep these pages, and everything this page has loaded so far. */
export function keepPages(pages: string[] = []) {
  if (!canServe()) return;
  const files = performance.getEntriesByType("resource").map(e => e.name).filter(n => n.startsWith(location.origin) && !n.includes("/api/") && !n.includes("_rsc="));
  navigator.serviceWorker.ready.then(r => r.active?.postMessage({ type: "keep", pages, files })).catch(() => {});
}
