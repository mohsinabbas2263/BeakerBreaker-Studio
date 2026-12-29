"use client";

import { useState } from "react";
import Link from "next/link";
import AuthCard, { buttonClass, buttonStyle, inputClass, labelClass } from "@/components/layout/AuthCard";
import { api, ApiError } from "@/lib/api";

/**
 * FR-01.3, UC-18: choosing a password with a code from the school administrator,
 * for schools whose server sends no email (docs/school-server.md). The code opens
 * an account the administrator already made (FR-01.6); it never makes one.
 */
export default function SignInCodePage() {
  const [email, setEmail]       = useState("");
  const [code, setCode]         = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm]   = useState("");
  const [done, setDone]         = useState(false);
  const [error, setError]       = useState<string | null>(null);
  const [loading, setLoading]   = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    // SR-07 is enforced by the server; these checks only save a round trip.
    if (password.length < 8) return setError("Use at least 8 characters for the password.");
    if (password !== confirm) return setError("The two passwords do not match.");

    setLoading(true);
    try {
      await api.post("/sign-in-code", {
        email, code, password, password_confirmation: confirm,
      }, { skipAuth: true });
      setDone(true);
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      setError(
        status === 422 ? "That email address and code do not match, or the code is too old. Check both, or ask your school administrator for a new code."
          : status === 429 ? "Too many attempts. Please wait 15 minutes and try again."
          : "Could not reach the server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <AuthCard title="Password saved ✅">
        <p className="text-sm text-sub font-700 text-center" role="status">
          Sign in with your email address and your new password. The code has now been used and will not work again.
        </p>
        <Link href="/login" className={`${buttonClass} block text-center mt-5`} style={buttonStyle}>
          Sign in
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Use your sign-in code">
      <p className="text-sm text-sub font-700 text-center mb-5">
        Type the code your school gave you, then choose your own password.
      </p>

      {error && (
        <div className="bg-coral border-2 border-red/30 rounded-2xl px-4 py-3 mb-4 text-sm font-700 text-red" role="alert">
          ⚠️ {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label htmlFor="email" className={labelClass}>Email address</label>
          <input id="email" type="email" required autoComplete="username" value={email}
                 onChange={e => setEmail(e.target.value)} placeholder="student@school.edu.pk"
                 className={inputClass} />
        </div>
        <div>
          <label htmlFor="code" className={labelClass}>Sign-in code</label>
          <input id="code" type="text" required maxLength={20} autoComplete="one-time-code"
                 autoCapitalize="characters" spellCheck={false} value={code}
                 onChange={e => setCode(e.target.value.toUpperCase())} placeholder="XXXXX-XXXXX"
                 className={`${inputClass} tracking-widest`} />
        </div>
        <div>
          <label htmlFor="password" className={labelClass}>New password</label>
          <input id="password" type="password" required minLength={8} autoComplete="new-password"
                 value={password} onChange={e => setPassword(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="confirm" className={labelClass}>Type it again</label>
          <input id="confirm" type="password" required minLength={8} autoComplete="new-password"
                 value={confirm} onChange={e => setConfirm(e.target.value)} className={inputClass} />
        </div>
        <button type="submit" disabled={loading} className={buttonClass} style={buttonStyle}>
          {loading ? "Saving…" : "Save password"}
        </button>
      </form>
    </AuthCard>
  );
}
