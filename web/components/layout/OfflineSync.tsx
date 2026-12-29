"use client";

import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { api, NetworkError } from "@/lib/api";
import { announceBadges } from "@/lib/celebrate";
import { keepPages, sendKept, startServiceWorker, unsent } from "@/lib/offline";

/**
 * On every student page: keeps the app on this device, says when the connection is gone,
 * and sends moves that were kept offline as soon as it is back (lib/offline.ts).
 */
export default function OfflineSync() {
  const toast = useToast();
  const [away, setAway] = useState(false);
  const say = useRef(toast); say.current = toast;

  useEffect(() => {
    startServiceWorker();
    const files = setTimeout(() => keepPages(["/home", "/experiments"]), 3500);
    let off = false;
    const check = async () => {
      const waiting = unsent();
      if (!navigator.onLine) return setAway(true);
      for (const id of waiting) {
        const r = await sendKept(id);
        if (off || !r) continue;
        announceBadges(r.badges, say.current);
        say.current(r.finished ? "Your offline experiment was checked and it is complete. The quiz is open."
          : r.stuck ? "Your offline work was checked. One step needs another look." : "Your offline work was checked and saved.", r.stuck ? "info" : "success");
      }
    };
    const gone = () => setAway(true);
    const back = () => { setAway(false); void check(); };
    window.addEventListener("offline", gone);
    window.addEventListener("online", back);
    void check();
    const again = setInterval(() => { if (unsent().length) void check(); }, 20_000);
    return () => { off = true; clearTimeout(files); clearInterval(again); window.removeEventListener("offline", gone); window.removeEventListener("online", back); };
  }, []);

  // The Wi-Fi can be up while the server is not: ask again until it answers.
  useEffect(() => {
    if (!away) return;
    const t = setInterval(() => { api.get("/experiments").then(() => setAway(false)).catch(e => { if (!(e instanceof NetworkError)) setAway(false); }); }, 15_000);
    return () => clearInterval(t);
  }, [away]);

  if (!away) return null;
  return (
    <p role="status" className="mx-4 mt-3 rounded-2xl bg-lemon border-2 border-yellow px-4 py-2.5 text-sm font-800 text-ink">
      You are offline. Experiments you have already opened still work, and your moves are saved on this device.
    </p>
  );
}
