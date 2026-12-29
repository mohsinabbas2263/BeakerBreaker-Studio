import { api } from "@/lib/api";

/**
 * The avatar's voice. The server speaks only the current step's own lines
 * (POST /steps/{id}/voice) and answers with the address of a stored MP3, made once
 * for every student. Addresses are remembered for this visit, so a line heard twice
 * is fetched once.
 */
const addresses = new Map<string, string>();
let playing: HTMLAudioElement | null = null;

export async function speakStepLine(stepId: number, text: string, onEnd?: () => void): Promise<void> {
  const key = `${stepId}\n${text}`;
  let url = addresses.get(key);

  if (!url) {
    url = (await api.post<{ url: string }>(`/steps/${stepId}/voice`, { text })).url;
    addresses.set(key, url);
  }

  stopSpeaking();
  const audio = new Audio(url);
  audio.onended = () => {
    if (playing === audio) playing = null;
    onEnd?.();
  };
  playing = audio;
  await audio.play();
}

export function stopSpeaking(): void {
  if (playing) {
    playing.pause();
    playing = null;
  }
}
