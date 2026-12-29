"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

const KEY = process.env.NEXT_PUBLIC_PUSHER_KEY;
const CLUSTER = process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "ap2";

/** Whether the live channel is set up for this build (NEXT_PUBLIC_PUSHER_KEY). */
export const liveConfigured = Boolean(KEY);

/**
 * FR-09.3: listens to a class's private channel and calls onChange whenever a
 * student's row changes, so the teacher's view updates within seconds.
 *
 * The server signs the subscription only for a teacher assigned to the class
 * (POST /teacher/live/auth, FR-09.1). The event holds a student id and nothing else;
 * the page fetches the row itself. Returns whether the channel is connected, so the
 * page can fall back to refreshing every 5 seconds when it is not (no Pusher key,
 * a blocked network, or the server not set up).
 */
export function useClassLive(classId: number | null, onChange: () => void): boolean {
  const [connected, setConnected] = useState(false);
  const callback = useRef(onChange);
  callback.current = onChange;

  useEffect(() => {
    if (!KEY || !classId) return;

    let cancelled = false;
    let stop = () => {};
    const channelName = `private-class.${classId}`;

    import("pusher-js").then(({ default: Pusher }) => {
      if (cancelled) return;

      const pusher = new Pusher(KEY, {
        cluster: CLUSTER,
        forceTLS: true,
        channelAuthorization: {
          customHandler: ({ socketId, channelName }, done) => {
            api.post<{ auth: string }>("/teacher/live/auth", { socket_id: socketId, channel_name: channelName })
              .then(data => done(null, data))
              .catch(err => done(err instanceof Error ? err : new Error("Not allowed to listen"), null));
          },
        },
      });

      const channel = pusher.subscribe(channelName);
      channel.bind("pusher:subscription_succeeded", () => setConnected(true));
      channel.bind("pusher:subscription_error", () => setConnected(false));
      channel.bind("student.updated", () => callback.current());
      pusher.connection.bind("state_change", (states: { current: string }) => {
        if (states.current !== "connected") setConnected(false);
      });

      stop = () => {
        pusher.unsubscribe(channelName);
        pusher.disconnect();
      };
    }).catch(() => setConnected(false));

    return () => {
      cancelled = true;
      stop();
      setConnected(false);
    };
  }, [classId]);

  return connected;
}
