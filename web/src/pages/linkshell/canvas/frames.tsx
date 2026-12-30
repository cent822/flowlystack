// The frames (the phases): a quiet box with its title on the top edge, a chevron (collapse and open), the count of done steps, a resize corner and four ports. A collapsed frame is its header
// row and hides its blocks. A frame lets clicks through: the canvas finds the frame under the pointer itself; only its chevron, title, corner and ports take the pointer.
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { memo } from "react";
import { type Derived, frameHeight } from "./geometry";
import { Ports } from "./cards";
import { RenameField } from "./rename";
import type { Frame, Plan, Side } from "./types";

const OneFrame = memo(function OneFrame({ f, count, used, selected, renaming, onRenamed }: { f: Frame; count: string; used?: Set<Side>; selected: boolean; renaming: boolean; onRenamed: (text: string | null) => void }) {
  const Chevron = f.collapsed ? ChevronRightIcon : ChevronDownIcon;
  return (
    <div
      data-frame={f.id} data-collapsed={f.collapsed || undefined} data-selected={selected || undefined} role="group" aria-label={`Frame: ${f.title}, ${count} done${f.collapsed ? ", collapsed" : ""}`}
      className="group/frame pointer-events-none absolute rounded-xl border border-(--line) bg-(--sunken) data-selected:outline-2 data-selected:outline-offset-1 data-selected:outline-(--mark)"
      style={{ left: f.x, top: f.y, width: f.w, height: frameHeight(f) }}
    >
      <div className="flex h-8.5 items-center gap-1.5 px-3 text-(--soft)">
        <button type="button" tabIndex={-1} data-tog="" title={f.collapsed ? "Expand" : "Collapse"} aria-label={f.collapsed ? "Expand the frame" : "Collapse the frame"} className="pointer-events-auto -ms-1 grid size-6 shrink-0 cursor-pointer place-items-center rounded-md p-0 hover:bg-(--plain) hover:text-(--text)"><Chevron aria-hidden="true" className="size-3.5" /></button>
        {renaming ? <div className="min-w-0 flex-1"><RenameField value={f.title} label="Frame title" className="font-semibold text-[13px]" onDone={onRenamed} /></div>
          : <span data-frame-title="" className="pointer-events-auto min-w-0 flex-1 truncate font-semibold text-[13px]">{f.title}</span>}
        <span className="num shrink-0 font-medium text-[13px]">{count}</span>
      </div>
      {!f.collapsed && (
        <span data-resize="" title="Resize" className="pointer-events-auto absolute right-0 bottom-0 grid size-5 cursor-nwse-resize place-items-center">
          <svg aria-hidden="true" viewBox="0 0 10 10" className="size-2.5 text-(--line-strong)"><path d="M9 3L3 9M9 6.5L6.5 9" stroke="currentColor" strokeWidth="1.2" fill="none" /></svg>
        </span>
      )}
      <Ports used={used} frame />
    </div>
  );
});

export const Frames = memo(function Frames({ plan, d, selected, renaming, onRenamed }: { plan: Plan; d: Derived; selected: string; renaming: string; onRenamed: (text: string | null) => void }) {
  return <div>{plan.frames.map((f) => <OneFrame key={f.id} f={f} count={d.counts.get(f.id) ?? "0/0"} used={d.used.get(f.id)} selected={f.id === selected} renaming={f.id === renaming} onRenamed={onRenamed} />)}</div>;
});
