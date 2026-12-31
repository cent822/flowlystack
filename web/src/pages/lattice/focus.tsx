// The Focus bar (step 3): above the picture while Focus is on: "Focused on <name>", how far to look (1 step, 2 steps) and Back to everything. When the focused item's own type is
// unticked it says so (Q6): the item is drawn anyway, because it is the point of the view.
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Snapshot } from "./data";
import { setFocus, useFocus } from "./store";
import { type Subset, nodeIndex } from "./subset";

export function FocusBar({ snap, sub }: { snap: Snapshot; sub: Subset }) {
  const focus = useFocus(), at = focus ? nodeIndex(snap).get(focus.id) : undefined;
  if (!focus || at === undefined) return null;
  return (
    <div data-focus-bar="" className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b px-4 py-2 font-medium text-[13px]">
      <span className="min-w-0 max-w-full truncate" title={snap.nodes[at].n}>Focused on <b className="font-semibold">{snap.nodes[at].n}</b></span>
      <ToggleGroup variant="outline" size="sm" aria-label="How far to look" value={[String(focus.depth)]} onValueChange={(v) => { if (v[0]) setFocus({ id: focus.id, depth: v[0] === "2" ? 2 : 1 }); }}>
        <ToggleGroupItem value="1" data-depth="1">1 step</ToggleGroupItem>
        <ToggleGroupItem value="2" data-depth="2">2 steps</ToggleGroupItem>
      </ToggleGroup>
      <Button variant="outline" size="sm" data-focus-back="" onClick={() => setFocus(null)}>Back to everything</Button>
      {sub.focusNote && <span className="small" data-focus-note="">The type of this item is unticked; it is still shown.</span>}
    </div>
  );
}
