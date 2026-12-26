// The legend, top right: an order line, a Done badge, a Ready badge.
import { CheckIcon, PlayIcon } from "lucide-react";

export function Legend() {
  return (
    <div data-ctl="" data-legend="" aria-hidden="true" className="absolute top-3 right-3 z-10 group-data-panel-open/canvas:right-98 flex items-center gap-3 rounded-lg border bg-(--card) px-2.5 py-1.5 font-medium text-(--soft) text-[13px] shadow-(--sh-sm) max-sm:top-2 max-sm:right-2 max-sm:gap-2.5 max-sm:px-2">
      <span className="inline-flex items-center gap-1.5"><svg width="22" height="6" aria-hidden="true"><path d="M1 3H21" stroke="var(--soft)" strokeWidth="1.5" strokeLinecap="round" /></svg>order</span>
      <span className="inline-flex items-center gap-1.5"><span className="grid size-4 place-items-center rounded-full border-[1.5px] border-(--ok) bg-(--ok) text-(--card)"><CheckIcon className="size-2.5" strokeWidth={3} /></span>done</span>
      <span className="inline-flex items-center gap-1.5"><span className="grid size-4 place-items-center rounded-full border-[1.5px] border-(--inf) bg-(--inf-bg) text-(--inf)"><PlayIcon className="size-2 fill-current" /></span>ready</span>
    </div>
  );
}
