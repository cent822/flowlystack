// The panel's fields that belong to the graph: Status and Agent of a Prompt, and the Context switches of the Spec and Reference blocks linked to it (in either direction). Each change is one step of
// history through the store's `edit`, saved with the graph; the card, the chip and the Ready line follow at once.
import { useId } from "react";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { TYPE_LABEL } from "../cards";
import { attachedOf } from "../geometry";
import { AGENTS, setContext, setFields } from "../panel-edit.ts";
import { type Store, useStore } from "../store";
import type { Block } from "../types";

const STATUS = [["todo", "To do"], ["done", "Done"], ["skipped", "Skipped"]] as const;

export function StatusAgent({ store, b }: { store: Store; b: Block }) {
  const { d, locked } = useStore(store), id = useId(), agent = b.agent || "claude";
  const agents = [...new Set([agent, ...AGENTS])];
  return (
    <section className="grid gap-2" aria-label="Status and agent">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-end gap-x-3 gap-y-1 max-sm:grid-cols-1">
        <div className="grid gap-1.5"><span id={`${id}-st`} className="font-medium text-sm">Status</span>
          <SegmentedControl size="sm" role="group" aria-labelledby={`${id}-st`} data-status-seg="">
            {STATUS.map(([s, name]) => (
              <SegmentedControlItem key={s} data-st={s} disabled={locked} aria-pressed={(b.status || "todo") === s} data-pressed={(b.status || "todo") === s ? "" : undefined} onClick={() => store.edit((p) => setFields(p, b.id, { status: s }), "Status changed")}>{name}</SegmentedControlItem>
            ))}
          </SegmentedControl>
        </div>
        <div className="grid min-w-0 gap-1.5"><span id={`${id}-ag`} className="font-medium text-sm">Agent</span>
          <Select value={agent} disabled={locked} onValueChange={(v) => { if (v) store.edit((p) => setFields(p, b.id, { agent: v }), "Agent changed"); }} items={agents.map((a) => ({ value: a, label: a }))}>
            <SelectTrigger data-agent="" aria-labelledby={`${id}-ag`} className="min-w-0"><SelectValue /></SelectTrigger>
            <SelectPopup>{agents.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectPopup>
          </Select>
        </div>
      </div>
      <p data-ready="" className="hint min-h-5 empty:hidden">{d.status.get(b.id) === "ready" ? "Ready: everything before it is done." : ""}</p>
    </section>
  );
}

export function Context({ store, b }: { store: Store; b: Block }) {
  const { plan, locked } = useStore(store), list = attachedOf(plan, b.id);
  if (!list.length) return null;   // nothing linked in: no section
  return (
    <section className="grid gap-1" aria-label="Context" data-context="">
      <span className="font-medium text-sm">Context</span>
      {list.map((s) => {
        const on = !(b.context_off || []).includes(s.id);
        return (
          <label key={s.id} data-ctx-row={s.id} className="flex min-h-8 items-center gap-2.5 rounded-md px-1">
            <span className="min-w-0 flex-1 truncate text-sm" title={s.title}><span className="hint me-2">{TYPE_LABEL[s.type]}</span>{s.title}</span>
            <Switch checked={on} disabled={locked} aria-label={`Attach ${s.title}`} onCheckedChange={(v) => store.edit((p) => setContext(p, b.id, s.id, v), "Context changed")} />
          </label>
        );
      })}
      <p className="hint">Switched-on context is attached when you copy.</p>
    </section>
  );
}
