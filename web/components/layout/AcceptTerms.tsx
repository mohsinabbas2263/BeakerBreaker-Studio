"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { updateStoredUser, useAuth } from "@/lib/auth";

const link = "font-800 text-[#0b6aa3] underline underline-offset-4 rounded focus:outline-none focus-visible:ring-4 focus-visible:ring-blue/50";

/**
 * Shown in place of the page until the user agrees to the Terms and Privacy Policy. There
 * is no sign-up page to ask on (FR-01.6), so it comes at the first sign-in, and again when
 * the terms change. The server keeps the answer and refuses an unticked box.
 */
export default function AcceptTerms({ name }: { name: string }) {
  const { logout } = useAuth();
  const [ticked, setTicked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!ticked || saving) return;
    setSaving(true);
    setError(null);
    try {
      await api.post("/terms/accept", { accepted: ticked });
      updateStoredUser({ terms_accepted: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your answer could not be saved. Try again.");
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-sky">
      <form onSubmit={save} className="w-full max-w-md bg-white rounded-card shadow-card p-6">
        <h1 className="font-fredoka font-600 text-2xl text-ink text-center">Before you start</h1>
        <p className="mt-1.5 text-[15px] font-700 text-[#56657a] text-center">Welcome, {name}. Please read our terms first.</p>
        <ul className="mt-5 space-y-2 list-disc pl-5 text-[15px] font-700 text-[#465468]">
          <li>The camera is used only in lab activities, and only if you allow it. Nothing from it is sent to us.</li>
          <li>We keep your account details and your lab progress. We do not sell them.</li>
          <li>Do not try the experiments in a real lab without a teacher.</li>
        </ul>
        <label className="mt-5 flex items-start gap-3 rounded-2xl bg-sky p-4 cursor-pointer text-[15px] font-700 text-ink">
          <input type="checkbox" checked={ticked} disabled={saving} onChange={e => setTicked(e.target.checked)}
                 className="mt-0.5 w-6 h-6 flex-shrink-0 accent-[#0277bd] focus:outline-none focus-visible:ring-4 focus-visible:ring-blue/50" />
          <span>I agree to the <a href="/terms" target="_blank" rel="noopener" className={link}>Terms of Use</a> and <a href="/terms#privacy" target="_blank" rel="noopener" className={link}>Privacy Policy</a>.</span>
        </label>
        {error && <p role="alert" className="mt-4 rounded-2xl bg-coral px-4 py-2.5 text-sm font-700 text-ink">{error}</p>}
        <button type="submit" disabled={!ticked || saving}
                className="mt-5 w-full min-h-[50px] rounded-2xl font-fredoka font-600 text-lg text-white bg-[#0277bd] hover:bg-[#01669f] disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-blue/50">
          {saving ? "Saving…" : "Continue"}
        </button>
        <button type="button" onClick={logout} className="mt-2 w-full min-h-[44px] text-sm font-800 text-[#56657a] hover:underline">Sign out</button>
      </form>
    </main>
  );
}
