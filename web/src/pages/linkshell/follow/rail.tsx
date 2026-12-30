// The rail of Follow: the progress line and the Prompt blocks in run order, grouped by the frame they sit in. Each step is a button (Tab to it, Enter shows it; `aria-current` marks the shown one).
// The dots use the canvas's own status colours (roles, so day and night need no redraw).
import { CheckIcon, MinusIcon, PlayIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { STATUS_LABEL } from "../canvas/cards";
import { statuses } from "../canvas/geometry";
import type { Plan, Status } from "../canvas/types";
import { progress, railGroups } from "./follow-edit.ts";

const DOT: Record<Status, string> = {
  done: "border-(--ok) bg-(--ok) text-(--card)", ready: "border-(--inf) bg-(--inf-bg) text-(--inf)",
  todo: "border-(--line-strong) text-(--soft)", skipped: "border-(--line-strong) text-(--soft)",
};
/** The round mark of a status: a tick (Done), a triangle (Ready), a dash (Skipped), empty (To do). */
export function StatusDot({ status, className }: { status: Status; className?: string }) {
  return (
    <span aria-hidden="true" data-dot={status} className={cn("grid size-4.5 shrink-0 place-items-center rounded-full border-[1.5px]", DOT[status], className)}>
      {status === "done" ? <CheckIcon className="size-2.5" strokeWidth={3} /> : status === "ready" ? <PlayIcon className="size-2 fill-current" /> : status === "skipped" ? <MinusIcon className="size-2.5" strokeWidth={3} /> : null}
    </span>
  );
}

export function Rail({ plan, shown, onShow }: { plan: Plan; shown: string; onShow: (id: string) => void }) {
  const { groups, named } = railGroups(plan), { total, done, skipped, pct } = progress(plan), st = statuses(plan);
  return (
    <aside aria-label="Prompts" data-follow-rail="" className="flex w-72 shrink-0 flex-col gap-3 overflow-y-auto border-e bg-(--card) p-3 max-md:max-h-[40%] max-md:w-full max-md:border-e-0 max-md:border-b">
      <div data-follow-progress="" className="grid gap-1.5 px-1">
        <p className="flex items-baseline gap-1.5"><strong className="num font-semibold text-[15px]">{done} / {total}</strong><span className="hint">done{skipped ? ` · ${skipped} skipped` : ""}</span></p>
        <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-(--plain)"><span className="block h-full rounded-full bg-(--ok)" style={{ width: `${pct}%` }} /></span>
      </div>
      {groups.map((g) => (
        <section key={g.key || "none"} aria-label={named ? g.title || "No phase" : undefined} className="grid gap-0.5">
          {named && <h3 className="truncate px-2 pt-1 pb-0.5 font-semibold text-(--soft) text-[13px]">{g.title || "No phase"}</h3>}
          {g.items.map((b) => {
            const status = st.get(b.id) ?? "todo";
            return (
              <button key={b.id} type="button" data-step={b.id} data-status={status} aria-current={b.id === shown ? "step" : undefined} onClick={() => onShow(b.id)}
                className="flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-start text-[15px] hover:bg-(--hover) aria-[current=step]:bg-(--selected) aria-[current=step]:font-semibold focus-visible:outline-2 focus-visible:-outline-offset-1">
                <StatusDot status={status} /><span className="min-w-0 flex-1 truncate">{b.title}</span><span className="sr-only">{STATUS_LABEL[status]}</span>
              </button>
            );
          })}
        </section>
      ))}
      <p className="hint px-1">Only Prompt blocks are followed. Specs, References and notes are not counted.</p>
    </aside>
  );
}
