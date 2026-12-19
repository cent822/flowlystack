// One message to a model: the answer comes as one JSON line per event.
import { request } from "@/lib/api";
import type { Exchange } from "./data";

export type Done = { exchange: Exchange; saved: boolean; trimmed: number; included: boolean; why: string };
type Event = ({ t: "delta"; text: string }) | ({ t: "done" } & Done) | { t: "error"; message: string };
export type Result = { text: string; done?: Done; failed?: string; stopped?: boolean };

export async function send(path: string, body: object, signal: AbortSignal, piece: (text: string) => void): Promise<Result> {
  const out: Result = { text: "" };
  try {
    const reader = (await request(path, { method: "POST", body, signal })).body!.getReader(), decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      for (let i; (i = buffer.indexOf("\n")) >= 0;) {
        const line = buffer.slice(0, i).trim();
        buffer = buffer.slice(i + 1);
        if (!line) continue;
        const event = JSON.parse(line) as Event;
        if (event.t === "delta") piece((out.text += event.text));
        else if (event.t === "done") out.done = event;
        else out.failed = event.message;
      }
    }
  } catch (e) {
    if ((e as Error).name === "AbortError") out.stopped = true;
    else out.failed ||= (e as Error).message || "Something went wrong.";
  }
  return out;
}
