import { mutate } from "swr";
import { fetcher } from "@/lib/fetcher";

const asked = new Map<string, number>();

/**
 * Fetches a page's data as soon as the student points at its link, so it is usually there
 * by the time the page opens. The page still refreshes it, so nothing old stays on screen.
 */
export function warm(key: string) {
  const now = Date.now();
  if (now - (asked.get(key) ?? 0) < 15_000) return;
  asked.set(key, now);
  void mutate(key, fetcher(key), { revalidate: false }).catch(() => {});
}
