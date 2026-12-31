// A small picture of a project's canvas: each frame an outline, each block a bar coloured by its state. All colours are variables, so a theme
// change redraws nothing. The Notes are not in the list's data.
import { cn } from "@/lib/utils";
import type { Thumb } from "./data";

const FILL = { done: "fill-(--ok)", ready: "fill-(--inf)", skipped: "fill-(--line-strong)", todo: "fill-(--line-strong)" };

export function Thumbnail({ thumb, className }: { thumb: Thumb; className?: string }) {
  const all = [...thumb.frames, ...thumb.blocks];
  const x0 = Math.min(...all.map((o) => o.x)), y0 = Math.min(...all.map((o) => o.y));
  const w = Math.max(...all.map((o) => o.x + o.w)) - x0, h = Math.max(...all.map((o) => o.y + o.h)) - y0;
  const s = Math.min(80 / w, 50 / h), ox = (92 - w * s) / 2 - x0 * s, oy = (62 - h * s) / 2 - y0 * s;
  const at = (o: { x: number; y: number; w: number; h: number }, height = o.h) => ({
    x: +(o.x * s + ox).toFixed(1), y: +(o.y * s + oy).toFixed(1), width: +Math.max(3, o.w * s).toFixed(1), height: +Math.max(2.5, height * s).toFixed(1),
  });
  return (
    <svg viewBox="0 0 92 62" aria-hidden="true" className={cn("h-15.5 w-23 shrink-0 rounded-md border bg-(--page)", className)}>
      {thumb.frames.map((f, i) => <rect key={i} {...at(f)} rx={3} className="fill-none stroke-(--line-strong)" strokeWidth={1} />)}
      {thumb.blocks.map((b, i) => <rect key={i} {...at(b, Math.min(b.h, 30))} rx={1.5} className={FILL[b.status] ?? FILL.todo} />)}
    </svg>
  );
}
