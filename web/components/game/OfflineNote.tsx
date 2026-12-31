import type { useGameRunner } from "@/lib/useGameRunner";

/** In the runner and in AR: what is happening to the student's moves while the server is out of reach. */
export default function OfflineNote({ runner }: { runner: ReturnType<typeof useGameRunner> }) {
  const { offline, kept, awaiting, canSayDone, sayDone } = runner;
  if (!offline && !kept) return null;
  return (
    <div role="status" className="mt-3 rounded-2xl bg-lemon border-2 border-yellow p-3 text-ink">
      <p className="text-[13px] font-800 leading-snug">
        {awaiting ? "All steps done and saved on this device. They will be checked when the internet is back, and then the quiz opens."
          : offline ? "You are offline. Keep going: your moves are saved on this device and checked when the internet is back."
            : "Checking the moves you made offline…"}
      </p>
      {canSayDone && (
        <button type="button" onClick={sayDone} className="mt-2 w-full rounded-xl bg-[#0277bd] py-2.5 text-[14px] font-800 text-white">I have finished this step</button>
      )}
    </div>
  );
}
