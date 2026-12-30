// The Layout row of the controls card (step 4): the heading and ONE button showing the current layout, which opens the picker; under it a small line only when there is something to say
// (the Tree's root, or why nothing changes while Focus is on). The layout lives in the store (kept for the visit, forgotten by a reload). Today's words (../frontend/js/lattice/home.js).
import { ChevronDownIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Snapshot } from "./data";
import { LAYOUTS } from "./engine/layouts";
import { LayoutDialog } from "./layout-dialog";
import { setLayout, useFocus, useLayout, useRoot } from "./store";
import { nodeIndex } from "./subset";

/** The one small line under the row, or "". L8-R17: a name that ends with a full stop does not get a second one. */
export function layoutNote(snap: Snapshot, layout: keyof typeof LAYOUTS, focused: boolean, root: string | null) {
  const bits: string[] = [];
  const at = root ? nodeIndex(snap).get(root) : undefined;
  if (layout === "tree" && !focused && at !== undefined) { const name = snap.nodes[at].n; bits.push(`Root: ${name}${/[.!?…]$/.test(name) ? "" : "."} Pick another item to re-root.`); }
  if (focused && layout !== "organic") bits.push("The focus view always uses Organic.");
  return bits.join(" ");
}

export function LayoutRow({ snap }: { snap: Snapshot }) {
  const layout = useLayout(), focus = useFocus(), root = useRoot(), [open, setOpen] = useState(false), btn = useRef<HTMLButtonElement>(null), mouse = useRef(false);
  const note = layoutNote(snap, layout, !!focus, root);
  return (
    <div className="grid gap-1.5" data-layout-row="">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-[15px] leading-[1.35]">Layout</h3>
        <Button ref={btn} variant="outline" size="sm" aria-haspopup="dialog" title="Choose a layout" data-layout-button="" onClick={(e) => { mouse.current = e.detail > 0; setOpen(true); }}>
          <span>{LAYOUTS[layout].label}</span><ChevronDownIcon aria-hidden="true" />
        </Button>
      </div>
      {note && <p className="small" data-layout-note="">{note}</p>}
      <LayoutDialog
        open={open} current={layout} onClose={() => setOpen(false)} onPick={(name) => { setOpen(false); if (name !== layout) setLayout(name); }}
        onGone={() => { if (mouse.current) btn.current?.blur(); mouse.current = false; }}   // as today: no ring is left on the button after a mouse click (L8-R16)
      />
    </div>
  );
}
