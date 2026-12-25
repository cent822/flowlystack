// The frames (the phases): a quiet box with its title on the top edge, a chevron, the count of done steps, and a resize corner. The chevron and the corner are drawn,
// not active in this step; a collapsed frame is its header row and hides its blocks. A frame lets clicks through: the canvas finds the frame under the pointer itself.
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { memo } from "react";
import { cn } from "@/lib/utils";
import { type Derived, frameHeight } from "./geometry";
import { Ports } from "./cards";
import type { Frame, Plan, Side } from "./types";

const OneFrame = memo(function OneFrame({ f, count, used, selected }: { f: Frame; count: string; used?: Set<Side>; selected: boolean }) {
  const Chevron = f.collapsed ? ChevronRightIcon : ChevronDownIcon;
  return (
    <div
      data-frame={f.id} data-collapsed={f.collapsed || undefined} data-selected={selected || undefined} role="group" aria-label={`Frame: ${f.title}, ${count} done${f.collapsed ? ", collapsed" : ""}`}
      className="pointer-events-none absolute rounded-xl border border-(--line) bg-(--sunken) data-selected:outline-2 data-selected:outline-offset-1 data-selected:outline-(--koi)"
      style={{ left: f.x, top: f.y, width: f.w, height: frameHeight(f) }}
    >
      <div className="flex h-8.5 items-center gap-1.5 px-3 text-(--soft)">
        <Chevron aria-hidden="true" className="size-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate font-semibold text-[13px]">{f.title}</span>
        <span className="num shrink-0 font-medium text-[13px]">{count}</span>
      </div>
      {!f.collapsed && (
        <svg aria-hidden="true" viewBox="0 0 10 10" className={cn("absolute right-1 bottom-1 size-2.5 text-(--line-strong)")}><path d="M9 3L3 9M9 6.5L6.5 9" stroke="currentColor" strokeWidth="1.2" fill="none" /></svg>
      )}
      <Ports used={used} hover={false} />
    </div>
  );
});

export const Frames = memo(function Frames({ plan, d, selected }: { plan: Plan; d: Derived; selected: string }) {
  return <div>{plan.frames.map((f) => <OneFrame key={f.id} f={f} count={d.counts.get(f.id) ?? "0/0"} used={d.used.get(f.id)} selected={f.id === selected} />)}</div>;
});
