"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { EXPERIMENT_PLACEHOLDER_ID } from "@/lib/staticExport";

/**
 * The experiment id of the current page, from /experiments/<id>/...
 *
 * Under `next dev` and `next start` it is the route's own parameter. In the static
 * export served by Firebase Hosting every experiment gets the same built page, whose
 * parameter is the placeholder (lib/staticExport.ts), so the id is read from the
 * address bar once the page has loaded.
 *
 * null until the id is known. Callers wait for it: useSWR with a null key fetches
 * nothing, and useGameRunner does nothing without an id.
 */
export function useExperimentId(): string | null {
  const params = useParams<{ id: string }>();
  const routeId = params?.id && params.id !== EXPERIMENT_PLACEHOLDER_ID ? params.id : null;
  const [addressId, setAddressId] = useState<string | null>(null);

  useEffect(() => {
    if (routeId) return;
    const match = window.location.pathname.match(/^\/experiments\/([^/]+)/);
    const found = match ? decodeURIComponent(match[1]) : null;
    setAddressId(found && found !== EXPERIMENT_PLACEHOLDER_ID ? found : null);
  }, [routeId]);

  return routeId ?? addressId;
}
