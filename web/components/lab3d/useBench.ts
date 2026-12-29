"use client";

import { useRef, useState } from "react";
import type { StepActionResponse } from "@/lib/api";
import type { useGameRunner } from "@/lib/useGameRunner";
import type { LabWorld } from "./world";
import type { LabAction } from "./Console";

/** Joins the game runner to the 3D bench: send the move, play the answer, then go on. */
export function useBench(runner: ReturnType<typeof useGameRunner>) {
  const worldRef = useRef<LabWorld | null>(null);
  const [playing, setPlaying] = useState(false);
  const lock = useRef(false);

  async function play(action: LabAction): Promise<StepActionResponse | null> {
    if (lock.current) return null;
    lock.current = true;
    setPlaying(true);
    try {
      const res = await runner.act(action);
      const world = worldRef.current;
      // Not judged yet, so the bench must not show whether it was right.
      if (res?.outcome === "pending") world?.placed(res.progress);
      else if (res && world) await world.perform(action, res);
      else if (!res && typeof action.item === "string") world?.drag(action.item, null);
      return res;
    } finally {
      lock.current = false;
      setPlaying(false);
      runner.advance();
    }
  }
  const pick = (item: string, zone: string | null) => {
    const kind = runner.current?.kind;
    void play(kind === "place" ? { item, zone: zone ?? "" } : { item });
  };
  return { worldRef, playing, busy: runner.busy || playing, play, pick };
}
