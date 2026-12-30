// The status of a Studio prompt, chosen on screen and written by Save, and the hint when the words of a Final prompt are being changed.
import { Button } from "@/components/ui/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { STATUS, type Status } from "./data";

export const StatusControl = ({ status, choose }: { status: Status; choose: (s: Status) => void }) => (
  <div className="flex items-center gap-3">
    <span aria-hidden="true" className="font-medium text-sm">Status</span>
    <SegmentedControl size="sm" role="group" aria-label="Status">
      {(Object.keys(STATUS) as Status[]).map((s) => (
        <SegmentedControlItem key={s} className="sm:text-[13px]" aria-pressed={status === s} data-pressed={status === s ? "" : undefined} onClick={() => choose(s)}>{STATUS[s]}</SegmentedControlItem>
      ))}
    </SegmentedControl>
  </div>
);

export const FinalHint = ({ shown, refine }: { shown: boolean; refine: () => void }) => (
  <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 empty:hidden">
    {shown && <><span className="hint">You are changing a Final prompt.</span><Button size="sm" variant="outline" onClick={refine}>Mark as Refined</Button></>}
  </div>
);
