// Repeats 2: one card for each group below the lanes: how many, from when to when, a sample, Select (Unselect while chosen) and Promote as template.
// Text only: a sample with markup stays text. The buttons are real buttons, so they are the keyboard path to the groups.
import { Button } from "@/components/ui/button";
import { month } from "../text";
import { useView } from "../view";
import { useActions } from "../actions/context";
import { chosenGroup, toggleGroup } from "./group";

export function Groups() {
  const { snap, filters } = useView(), actions = useActions(), chosen = chosenGroup(filters);
  return (
    <ul data-groups="" aria-label="Groups of similar prompts" className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
      {snap.repeats.map((g, gi) => (
        <li key={gi} data-group={gi} data-on={chosen === gi ? "" : undefined} className="grid content-start gap-2 rounded-lg border p-3 data-[on]:border-(--ink) data-[on]:bg-(--selected)">
          <p><b className="num text-[17px]">{g.n}×</b> <span className="small">{month(new Date(g.first * 1000))} → {month(new Date(g.last * 1000))}</span></p>
          <p className="small [overflow-wrap:anywhere]">{g.sample}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="xs" variant="outline" data-select={gi} aria-pressed={chosen === gi} title={chosen === gi ? "Take this group out of the selection" : "Select the prompts of this group"} onClick={() => toggleGroup(snap, filters, gi)}>{chosen === gi ? "Unselect" : "Select"}</Button>
            <Button size="xs" variant="outline" data-template={gi} title="Save one of these prompts as a template in Prompt Studio" onClick={() => actions.template(gi)}>Promote as template</Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
