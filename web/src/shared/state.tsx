// The state of something that is indexed: a word and a dot, and while it is being worked on how far it is, with a bar.
import { Badge } from "@/components/ui/badge";

export type Tone = "ok" | "info" | "plain" | "bad";
/** `label`: what the bar measures, read aloud. Without it the bar is only a picture of the number beside the word. */
export function State({ word, tone, percent = null, label }: { word: string; tone: Tone; percent?: number | null; label?: string }) {
  const bar = label ? { role: "progressbar", "aria-label": label, "aria-valuenow": percent ?? 0, "aria-valuemin": 0, "aria-valuemax": 100 } : { "aria-hidden": true };
  return (
    <div data-state className="grid justify-items-end gap-1.5 max-sm:justify-items-start">
      <Badge data-tone={tone}><span aria-hidden="true" className="size-2 rounded-full bg-current" />{word}{percent !== null && <span className="num">{percent}%</span>}</Badge>
      {percent !== null && <span {...bar} className="block h-2 w-28 overflow-hidden rounded-sm bg-(--plain)"><span className="block h-full bg-(--ink)" style={{ width: `${percent}%` }} /></span>}
    </div>
  );
}
