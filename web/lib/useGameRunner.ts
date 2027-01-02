"use client";

import { mishapFor } from "@/lib/mishaps";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { beakySay } from "@/components/ui/Beaky";
import { useToast } from "@/components/ui/Toast";
import { announceBadges } from "@/lib/celebrate";
import {
  api,
  ApiError,
  NetworkError,
  type ExperimentDetailResponse,
  type GuidanceResponse,
  type Mood,
  type StartSessionResponse,
  type StepActionResponse,
} from "@/lib/api";
import {
  applyLocally, dropRun, keepContent, keepPages, loadRun, moveId, savedContent, saveRun, sendKept, studentDecides,
  type Checked, type Run,
} from "@/lib/offline";

/**
 * The game runner's state and moves (docs/experiment-engine.md), shared by the
 * standard runner (wf_S04) and AR mode, so both offer exactly the same controls
 * (FR-05.5) and every move goes to the same server judge (FR-02.5).
 *
 * FR-03.4  steps come in order; the server refuses a step out of order.
 * FR-03.5  each move is saved as it happens, so a refresh resumes mid-step (NFR-05).
 * `staged`: the 3D bench plays the result of a move first, then calls advance() to open
 * the next step. Without it the next step opens by itself after a moment.
 *
 * NFR-05   when the server cannot be reached the moves are kept on this device and the
 *          student goes on; they are judged by the server when it is back (lib/offline.ts).
 *
 * FR-03.7  ask() answers about the current step; with the AI service down the API
 *          answers with the pre-authored line (NFR-06), as does every avatar line.
 */
export type Progress = StepActionResponse["progress"];
const KEPT_LINE = "Saved on this device. It will be checked when you are back online.";
const RETRY_MS = 8_000;
export type PresentationMode = "standard" | "ar";

/** Said by the page itself, not by the step, so it has no recorded voice. */
export const KEEP_GOING_LINE = "Good! Keep going. 👍";

/**
 * One GET /experiments/{id} at a time. In development React runs every effect twice
 * (StrictMode), and both runs fetched the experiment; the second now waits for the
 * first. Each opening of the runner still loads fresh data, because the resume point
 * (NFR-05) must never come from an old copy.
 */
const loadingDetail = new Map<string, Promise<ExperimentDetailResponse>>();

function loadDetail(id: string): Promise<ExperimentDetailResponse> {
  let pending = loadingDetail.get(id);
  if (!pending) {
    pending = api.get<ExperimentDetailResponse>(`/experiments/${id}`)
      .finally(() => loadingDetail.delete(id));
    loadingDetail.set(id, pending);
  }
  return pending;
}

export function useGameRunner(id: string | null, mode: PresentationMode, enabled = true, staged = false) {
  const router = useRouter();
  const toast = useToast();

  const [detail, setDetail] = useState<ExperimentDetailResponse | null>(null);
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [done, setDone] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);

  // The avatar: what it says, how it feels, and what the server has shown so far.
  const [line, setLine] = useState<string | null>(null);
  const [mood, setMood] = useState<Mood>("point");
  const [moodKey, setMoodKey] = useState(0);
  const [progress, setProgress] = useState<Progress>({});
  const [reveal, setReveal] = useState<Record<string, unknown> | null>(null);
  const [lastMistake, setLastMistake] = useState<string | null>(null);
  /** After a wrong move: what it did on the bench, in one sentence (lib/mishaps.ts). */
  const [seen, setSeen] = useState<string | null>(null);
  const [hinted, setHinted] = useState(false);

  // Ask AI (FR-03.7)
  const [answer, setAnswer] = useState<GuidanceResponse | null>(null);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);

  // Working offline: is the server out of reach, and how many moves wait for it.
  const [offline, setOffline] = useState(false);
  const [kept, setKept] = useState(0);
  const run = useRef<Run>({ sessionId: null, mode, done: 0, progress: {}, queue: [] });
  /** What to say about the step the student lands on, in place of its opening line. */
  const notice = useRef<NonNullable<Checked["stuck"]> | null>(null);
  const store = useCallback((change: Partial<Run>) => {
    run.current = { ...run.current, ...change };
    setKept(run.current.queue.length);
    return id ? saveRun(id, run.current) : false;
  }, [id]);

  // Load the experiment, then open or resume a session (FR-03.5).
  useEffect(() => {
    if (!id || !enabled) return;
    let cancelled = false;
    (async () => {
      const path = `/experiments/${id}`;
      try {
        // Moves left over from an earlier visit go first, so the server knows about them.
        if (loadRun(id)?.queue.length) await sendKept(id);
        const waiting = loadRun(id);
        const d = await loadDetail(id);
        if (cancelled) return;
        if (!d.access.allowed) {
          router.replace(`/experiments/${id}`);
          return;
        }
        keepContent(path, d);
        const s = await api.post<StartSessionResponse>(`/experiments/${id}/start`, { presentation_mode: mode });
        if (cancelled) return;
        const at = s.session.completed_step_ids?.length ?? 0;
        // NFR-05: pick up inside the step where the student left off.
        const inside = d.resume?.step_state && d.resume.session_id === s.session.id ? d.resume.step_state.progress ?? {} : {};
        store({ sessionId: s.session.id, mode, done: at, progress: inside, queue: waiting?.sessionId === s.session.id ? waiting.queue.filter(m => m.order > at) : [] });
        setDetail(d);
        setSessionId(s.session.id);
        setDone(at);
        setProgress(inside);
        setOffline(false);
        setTimeout(() => keepPages([path, `${path}/run`]), 2500);
      } catch (err) {
        // Out of reach, but opened before on this device: go on from the kept copy.
        const d = err instanceof NetworkError ? savedContent<ExperimentDetailResponse>(path) : null;
        if (!cancelled && d?.access.allowed && d.steps.length) {
          const r = loadRun(id) ?? { sessionId: d.resume?.session_id ?? null, mode, done: d.resume?.steps_completed ?? 0, progress: d.resume?.step_state?.progress ?? {}, queue: [] };
          store(r);
          setDetail(d);
          setSessionId(r.sessionId);
          setDone(r.done);
          setProgress(r.progress);
          setOffline(true);
          return;
        }
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not open this experiment.");
      }
    })();
    return () => { cancelled = true; };
  }, [id, mode, enabled, router, store]);

  const steps = useMemo(() => detail?.steps ?? [], [detail]);
  const total = steps.length;
  const current = steps[Math.min(done, Math.max(total - 1, 0))];
  const pct = total ? Math.round((done / total) * 100) : 0;

  // Each new step: the avatar says its opening line, and the bench is cleared.
  useEffect(() => {
    if (!current) return;
    const n = notice.current?.order === current.step_order ? notice.current : null;
    notice.current = null;
    setLine(n?.line ?? current.intro ?? current.instruction_text);
    setMood(n?.mood ?? "point");
    if (n) setMoodKey(k => k + 1);
    setReveal(n?.reveal ?? null);
    setLastMistake(n?.code ?? null);
    setSeen(null);
    setHinted(false);
    setAnswer(null);
  }, [current]);

  // Steps the server has accepted but the bench has not finished playing.
  const waiting = useRef<{ done: number; finished: boolean } | null>(null);
  const stagedRef = useRef(staged);
  stagedRef.current = staged;

  function advance() {
    const next = waiting.current;
    waiting.current = null;
    if (!next) return;
    if (next.finished) {
      setFinished(true);
      beakySay("Brilliant work, scientist! Time for the quiz! 🎉");
    } else setDone(next.done);
  }

  const awaiting = total > 0 && done >= total && !finished;

  /** Shows what the server said about moves made offline. */
  const settle = useCallback((r: Checked) => {
    setOffline(false);
    setSessionId(r.sessionId);
    announceBadges(r.badges, toast);
    if (r.finished) {
      run.current = { ...run.current, queue: [] };
      setKept(0);
      setFinished(true);
      toast("Back online. Your steps were checked and the experiment is complete.", "success");
      return;
    }
    run.current = loadRun(id!) ?? run.current;
    setKept(run.current.queue.length);
    notice.current = r.stuck;
    // A new array for the same step, so its line is said again even if the number did not change.
    setDetail(d => d && { ...d, steps: d.steps.map(s => (s.step_order === r.done + 1 ? { ...s } : s)) });
    setDone(r.done);
    setProgress(r.progress);
    toast(r.stuck ? `Back online. Step ${r.stuck.order} needs another look.` : "Back online. Your moves were checked and saved.", r.stuck ? "info" : "success");
    if (r.notes.length) toast(r.notes[0], "info");
  }, [id, toast]);

  // While the server is out of reach, or moves wait for it, try again every few seconds.
  const pausedRef = useRef(false);
  pausedRef.current = busy || !!waiting.current;
  const retry = useCallback(async () => {
    if (!id || pausedRef.current) return;
    if (run.current.queue.length) {
      const r = await sendKept(id);
      if (r) settle(r);
      else setOffline(true);
      return;
    }
    // Nothing to send: is the server there again?
    try {
      const s = await api.post<StartSessionResponse>(`/experiments/${id}/start`, { presentation_mode: mode });
      store({ sessionId: s.session.id });
      setSessionId(s.session.id);
      setOffline(false);
    } catch (err) { if (!(err instanceof NetworkError)) setOffline(false); }
  }, [id, mode, settle, store]);
  const first = run.current.queue[0]?.order;
  const mustSend = kept > 0 && first !== undefined && first <= done + (awaiting ? 0 : 1);
  useEffect(() => {
    if (!enabled || !detail || finished || (!offline && !mustSend)) return;
    const go = () => void retry();
    if (!offline) go();
    window.addEventListener("online", go);
    const t = setInterval(go, RETRY_MS);
    return () => { clearInterval(t); window.removeEventListener("online", go); };
  }, [enabled, detail, finished, offline, mustSend, retry]);

  /** Keeps a move for later and lets the student go on (lib/offline.ts). */
  function keepMove(action: Record<string, string | number>, moved: string): StepActionResponse | null {
    if (!current) return null;
    const { progress: next, over } = applyLocally(current, action, progress);
    const saved = store({
      queue: [...run.current.queue, { id: moved, stepId: current.id, order: current.step_order, action, hinted }],
      progress: over ? {} : next, done: over ? done + 1 : done,
    });
    if (!saved) {
      store({ queue: run.current.queue.slice(0, -1), progress, done });
      toast("You are offline and this device has no room to save your moves. Wait for the internet.", "error");
      return null;
    }
    setOffline(true);
    setLine(KEPT_LINE);
    setMood("think");
    setMoodKey(k => k + 1);
    setReveal(null);
    setLastMistake(null);
    setSeen(null);
    if (over) {
      setProgress({});
      waiting.current = { done: done + 1, finished: false };
      if (!stagedRef.current) setTimeout(advance, 900);
    } else setProgress(next);
    return {
      outcome: "pending", category: null, mistake_code: null, message: KEPT_LINE, mood: "think", step_complete: over, mistakes: 0,
      progress: over ? {} : next, reveal: null, steps_completed: over ? done + 1 : done, step_count: total, quiz_unlocked: false,
    };
  }

  // Offline, a gear or heating step ends when the student says so.
  const canSayDone = !awaiting && studentDecides(current) && run.current.queue.some(m => m.stepId === current?.id);
  function sayDone() {
    if (!canSayDone || busy || waiting.current) return;
    store({ done: done + 1, progress: {} });
    setProgress({});
    setDone(done + 1);
  }

  async function act(action: Record<string, string | number>): Promise<StepActionResponse | null> {
    if (!current || busy || waiting.current || awaiting || !id) return null;
    const moved = moveId();
    // Behind other kept moves, or with no session yet, a move has to wait its turn.
    if (!sessionId || run.current.queue.some(m => m.order <= current.step_order)) return keepMove(action, moved);
    setBusy(true);
    try {
      const res = await api.post<StepActionResponse>(`/sessions/${sessionId}/steps/${current.id}/actions`, { action, hinted, move_id: moved });
      setOffline(false);
      if (res.quiz_unlocked) dropRun(id);
      else store({ sessionId, done: res.steps_completed, progress: res.step_complete ? {} : res.progress ?? {} });
      // A right move part-way through a step has no line of its own; never leave an
      // earlier telling-off on screen after the student has put it right.
      setLine(res.message ?? (res.outcome === "partial" ? KEEP_GOING_LINE : line));
      setMood(res.mood);
      setMoodKey(k => k + 1);
      setReveal(res.reveal);
      setLastMistake(res.mistake_code);
      setSeen(res.outcome === "mistake" && detail ? mishapFor(detail.experiment.slug, current, action, res.mistake_code)?.seen ?? null : null);
      setAnswer(null);
      announceBadges(res.badges_awarded, toast);

      if (res.step_complete) {
        setProgress({});
        waiting.current = { done: res.steps_completed, finished: res.quiz_unlocked };
        // Let the student enjoy the success line before the next step opens.
        if (!stagedRef.current) setTimeout(advance, res.quiz_unlocked ? 0 : 1100);
      } else {
        setProgress(res.progress ?? {});
      }
      return res;
    } catch (err) {
      if (err instanceof NetworkError) return keepMove(action, moved);
      if (err instanceof ApiError && err.code === "out_of_order") {
        toast("Your progress was updated in another window. Reloading…", "info");
        const s = await api.post<StartSessionResponse>(`/experiments/${id}/start`, { presentation_mode: mode });
        setDone(s.session.completed_step_ids?.length ?? 0);
      } else {
        toast(err instanceof Error ? err.message : "Could not save that move. Check your connection.", "error");
      }
      return null;
    } finally {
      setBusy(false);
    }
  }

  /** Asks the AI guide. `words` is for the "Tell me more" button after a mistake. */
  async function ask(e?: React.FormEvent, words = question) {
    e?.preventDefault();
    if (!current || !words.trim() || asking) return;
    setAsking(true);
    setHinted(true);   // recorded with the next move, for the readiness report
    try {
      setAnswer(await api.post<GuidanceResponse>(`/steps/${current.id}/guidance`, { question: words.trim().slice(0, 300) }));
      setQuestion("");
      setMood("think");
    } catch {
      toast(offline ? "Your guide needs the internet. Everything else in this experiment still works." : "Could not reach your guide just now. Try again.", "error");
    } finally {
      setAsking(false);
    }
  }

  return {
    detail, sessionId, steps, total, current, done, pct, error, busy, finished,
    line, mood, moodKey, progress, reveal, lastMistake, seen,
    answer, question, setQuestion, asking, act, advance, ask,
    offline, kept, awaiting, canSayDone, sayDone,
  };
}
