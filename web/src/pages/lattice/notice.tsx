// The states that are not a picture: loading, a build that failed, and too few items. Today's words (../frontend/js/lattice/home.js).
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { MIN_ITEMS, type Snapshot } from "./data";
import { ITEM_TYPES } from "./subset";
import { TYPE_LABEL, isType } from "./colours";
import { TypeMark } from "./legend";

export const Reading = () => <p role="status" className="hint">Reading your prompts and documents…</p>;

/** The build failed, or the server could not be asked. It is tried again by the server; Refresh asks for a new build now. */
export function BuildError({ reason, retry }: { reason?: string; retry: () => unknown }) {
  const [busy, setBusy] = useState(false);
  return (
    <div role="alert" className="panel grid justify-items-start gap-3 p-4">
      <p className="font-[450]">{`The graph could not be built${reason ? ` (${reason})` : ""}. It is tried again in a moment, or press Refresh.`}</p>
      <Button variant="outline" loading={busy} onClick={async () => { setBusy(true); await retry(); setBusy(false); }}>Refresh</Button>
    </div>
  );
}

/** Under 10 items: what it needs, and the items there are. */
export function Tiny({ snap }: { snap: Snapshot }) {
  return (
    <section data-tiny="" className="panel grid gap-3 p-4">
      <p className="font-[450] text-(--soft)">{`Lattice needs a few more items to draw a useful picture: it has ${snap.n_items} and needs at least ${MIN_ITEMS}. Items appear here as you capture prompts, write in Studio or add documents.`}</p>
      <ul className="grid gap-1.5">
        {snap.nodes.filter((n) => ITEM_TYPES.includes(n.t)).map((n) => (
          <li key={n.id} className="flex min-w-0 items-center gap-2 text-[15px]">
            {isType(n.t) && <TypeMark type={n.t} id={n.id} />}<span className="min-w-0 truncate">{n.n}</span><span className="small">{isType(n.t) ? TYPE_LABEL[n.t] : n.t}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
