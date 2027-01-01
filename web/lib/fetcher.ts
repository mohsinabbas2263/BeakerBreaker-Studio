import { api, NetworkError } from "./api";
import { keepContent, savedContent } from "./offline";

/** Reads for pages. Experiments already opened are shown from this device when the server is out of reach. */
export async function fetcher<T>(path: string): Promise<T> {
  try {
    const data = await api.get<T>(path);
    keepContent(path, data);
    return data;
  } catch (err) {
    const saved = err instanceof NetworkError ? savedContent<T>(path) : null;
    if (saved) return saved;
    throw err;
  }
}
