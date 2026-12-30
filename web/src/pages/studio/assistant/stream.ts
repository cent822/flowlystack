// One message to the Assistant, and what came of it.
import { stream } from "@/shared/stream";
import type { Exchange } from "./data";

export type Done = { exchange: Exchange; saved: boolean; trimmed: number; included: boolean; why: string };
type Event = ({ t: "delta"; text: string }) | ({ t: "done" } & Done) | { t: "error"; message: string };
export type Result = { text: string; done?: Done; failed?: string; stopped?: boolean };

export async function send(path: string, body: object, signal: AbortSignal, piece: (text: string) => void): Promise<Result> {
  const out: Result = { text: "" };
  const end = await stream<Event>(path, body, signal, (event) => {
    if (event.t === "delta") piece((out.text += event.text));
    else if (event.t === "done") out.done = event;
    else out.failed = event.message;
  });
  if (end.stopped) out.stopped = true;
  if (end.thrown) out.failed ||= end.thrown;
  return out;
}
