"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { mutate } from "swr";
import { api, type User, clearToken, saveToken } from "./api";
import { forgetContent } from "./offline";

/** A non-forced refresh is skipped when the last one is younger than this. */
const REFRESH_FRESH_MS = 15_000;
let refreshInFlight: Promise<void> | null = null;
let lastRefreshAt = 0;

/**
 * Reloads the signed-in user from GET /me into the browser copy, and tells every useAuth.
 *
 * bb_user is written at sign in. Points, rank, streak and safety tier change on the
 * server afterwards, so a page that read only the stored copy showed the values from
 * sign in (0 XP, "Pass Safety Tier 1") after the student had earned XP and passed tiers.
 * Every useAuth calls this once on mount, and anything that awards points or passes a
 * tier calls it with force. Calls that overlap share one request.
 */
export function refreshStoredUser(options?: { force?: boolean }): Promise<void> {
  if (typeof window === "undefined" || !localStorage.getItem("bb_token")) return Promise.resolve();
  if (refreshInFlight) return refreshInFlight;
  if (!options?.force && Date.now() - lastRefreshAt < REFRESH_FRESH_MS) return Promise.resolve();

  refreshInFlight = (async () => {
    try {
      const me = await api.get<{ user: User }>("/me");
      if (!localStorage.getItem("bb_token")) return;   // signed out while the request ran
      localStorage.setItem("bb_user", JSON.stringify(me.user));
      lastRefreshAt = Date.now();
      window.dispatchEvent(new Event("bb-user"));
    } catch {
      // Offline or a server error: keep showing the stored copy. A 401 is handled in api.ts.
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

/** Merges changes into the signed-in user kept in the browser, and tells every useAuth. */
export function updateStoredUser(changes: Partial<User>) {
  if (typeof window === "undefined") return;
  try {
    const current = JSON.parse(localStorage.getItem("bb_user") ?? "null");
    if (!current) return;
    localStorage.setItem("bb_user", JSON.stringify({ ...current, ...changes }));
    window.dispatchEvent(new Event("bb-user"));
  } catch {}
}

export function useAuth() {
  const router = useRouter();
  const [user, setUser]       = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const read = () => {
      const stored = typeof window !== "undefined" ? localStorage.getItem("bb_user") : null;
      if (stored) {
        try { setUser(JSON.parse(stored)); } catch {}
      }
    };
    read();
    setLoading(false);
    // Show the stored copy at once, then bring it up to date from the server. Not on
    // the sign-in pages: an expired token there would only bounce back to /login.
    if (!/^\/(login|forgot-password|reset-password|sign-in-code)/.test(window.location.pathname)) {
      refreshStoredUser();
    }
    // updateStoredUser() and refreshStoredUser() fire this, so the sidebar and every
    // page change without a reload.
    window.addEventListener("bb-user", read);
    return () => window.removeEventListener("bb-user", read);
  }, []);

  const logout = useCallback(async () => {
    try { await api.post("/logout"); } catch {}
    forgetContent();   // needs the user, so before the token goes
    clearToken();
    // The next person on this computer must not see a flash of this one's pages.
    void mutate(() => true, undefined, { revalidate: false });
    setUser(null);
    router.replace("/login");
  }, [router]);

  const login = useCallback((token: string, u: User) => {
    saveToken(token, u);
    lastRefreshAt = Date.now();   // the sign-in response is already current
    setUser(u);
  }, []);

  return { user, loading, login, logout };
}
