"use client";

import Image from "next/image";
import { useState } from "react";
import { api } from "@/lib/api";
import { updateStoredUser } from "@/lib/auth";
import { AVATARS } from "@/lib/avatars";

/**
 * Shown once, in place of the page, to a student with no avatar yet. School accounts are
 * made from a list, so nobody has asked the student before. Shell shows it, so it comes
 * whichever page they open first; saving it lets that page through.
 */
export default function ChooseAvatar({ name }: { name: string }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!picked || saving) return;
    setSaving(true);
    setError(null);
    try {
      await api.patch("/profile", { avatar_key: picked });
      updateStoredUser({ avatar_key: picked });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your avatar could not be saved. Try again.");
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-sky">
      <form onSubmit={save} className="w-full max-w-md bg-white rounded-card shadow-card p-6 text-center">
        <h1 className="font-fredoka font-600 text-2xl text-ink">Choose your avatar</h1>
        <p className="mt-1.5 text-[15px] font-700 text-[#56657a]">Welcome, {name}. This is how your class sees you, and who guides you in the lab.</p>
        <div role="radiogroup" aria-label="Avatars" className="mt-6 grid grid-cols-2 gap-3">
          {AVATARS.map(a => {
            const on = a.key === picked;
            return (
              <button key={a.key} type="button" role="radio" aria-checked={on} aria-label={a.label} disabled={saving} onClick={() => setPicked(a.key)}
                      className={`rounded-[22px] p-3 flex justify-center border-4 transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-blue/60
                                  ${on ? "border-[#0277bd] bg-sky" : "border-transparent bg-[#F5F7FA] hover:bg-sky"}`}>
                <Image src={a.src} alt="" width={112} height={112} className="w-28 h-28 rounded-full object-cover" />
              </button>
            );
          })}
        </div>
        {error && <p role="alert" className="mt-4 rounded-2xl bg-coral px-4 py-2.5 text-sm font-700 text-ink">{error}</p>}
        <button type="submit" disabled={!picked || saving}
                className="mt-6 w-full min-h-[50px] rounded-2xl font-fredoka font-600 text-lg text-white bg-[#0277bd] hover:bg-[#01669f] disabled:opacity-40 transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-blue/50">
          {saving ? "Saving…" : "Go to my lab"}
        </button>
        <p className="mt-3 text-[13px] font-700 text-[#56657a]">You can change it later on your profile.</p>
      </form>
    </main>
  );
}
