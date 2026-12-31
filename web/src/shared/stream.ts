// An answer that arrives bit by bit: one JSON line per event (the Studio Assistant and the chat of a collection).
import { request } from "@/lib/api";

/** `thrown`: the server refused the request, or the connection broke. `stopped`: `signal` ended it. */
export type Ended = { thrown?: string; stopped?: boolean };

export async function stream<E>(path: string, body: object, signal: AbortSignal, on: (event: E) => void): Promise<Ended> {
  try {
    const reader = (await request(path, { method: "POST", body, signal })).body!.getReader(), decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return {};
      buffer += decoder.decode(value, { stream: true });
      for (let i; (i = buffer.indexOf("\n")) >= 0;) {
        const line = buffer.slice(0, i).trim();
        buffer = buffer.slice(i + 1);
        if (line) on(JSON.parse(line) as E);
      }
    }
  } catch (e) {
    return (e as Error).name === "AbortError" ? { stopped: true } : { thrown: (e as Error).message || "Something went wrong." };
  }
}
