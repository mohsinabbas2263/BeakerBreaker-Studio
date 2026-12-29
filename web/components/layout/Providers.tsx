"use client";

import { SWRConfig } from "swr";

/**
 * One cache for the whole app: going back to a page shows it at once and refreshes it
 * quietly, and two parts of a page that need the same data ask the server only once.
 */
export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SWRConfig value={{ dedupingInterval: 5_000, focusThrottleInterval: 60_000 }}>
      {children}
    </SWRConfig>
  );
}
