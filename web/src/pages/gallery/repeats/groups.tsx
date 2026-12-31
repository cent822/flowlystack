// Repeats 2: one card for each group below the lanes: how many, from when to when, a sample, Select (Unselect while chosen) and Promote as template.
// Text only: a sample with markup stays text. The buttons are real buttons, so they are the keyboard path to the groups.
import { Button } from "@/components/ui/button";
import { month } from "../text";
import { useView } from "../view";
import { useActions } from "../actions/context";
import { chosenGroup, toggleGroup } from "./group";

/** Promote as template saves a copy in Prompt Studio: Prompts mode only (it is the only one that writes). */
function Template({ group }: { group: number }) {
  const actions = useActions();
  return <Button size="xs" variant="outline" data-template={group} title="Save one of these prompts as a template in Prompt Studio" onClick={() => actions.template(group)}>Promote as template</Button>;
}

export function Groups() {
  const { snap, filters, source, words } = useView(), chosen = chosenGroup(filters);
  return (
    <ul data-groups="" aria-label={`Groups of similar ${words.noun}s`} className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
      {snap.repeats.map((g, gi) => (
        <li key={gi} data-group={gi} data-on={chosen === gi ? "" : undefined} className="grid content-start gap-2 rounded-lg border p-3 data-[on]:border-(--ink) data-[on]:bg-(--selected)">
          <p><b className="num text-[17px]">{g.n}×</b> <span className="small">{month(new Date(g.first * 1000))} → {month(new Date(g.last * 1000))}</span></p>
          <p className="small [overflow-wrap:anywhere]">{g.sample}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="xs" variant="outline" data-select={gi} aria-pressed={chosen === gi} title={chosen === gi ? "Take this group out of the selection" : `Select the ${words.noun}s of this group`} onClick={() => toggleGroup(snap, filters, gi, words)}>{chosen === gi ? "Unselect" : "Select"}</Button>
            {source === "prompts" && <Template group={gi} />}
          </div>
        </li>
      ))}
    </ul>
  );
}
