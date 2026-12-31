// The Note's panel: its text is its title ("Sticky note"), no versions. Leaving the field keeps it (one step of history); an empty note goes back to "Sticky note".
import { useEffect, useId, useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { setFields } from "../panel-edit.ts";
import { type Store, useStore } from "../store";
import type { Block } from "../types";

export function NoteText({ store, b }: { store: Store; b: Block }) {
  const { locked } = useStore(store), [value, setValue] = useState(b.title), id = useId();
  useEffect(() => { setValue(b.title); }, [b.title]);   // a change from the canvas or an Undo
  const keep = () => { const v = value.trim() || "Sticky note"; if (v !== b.title) store.edit((p) => setFields(p, b.id, { title: v }), "Renamed"); else setValue(b.title); };
  return (
    <section className="grid gap-1.5">
      <label htmlFor={id} className="font-medium text-sm">Sticky note</label>
      <Textarea id={id} data-note-text="" rows={6} spellCheck={false} disabled={locked} value={value} onChange={(e) => setValue(e.target.value)} onBlur={keep} className="[&>textarea]:min-h-32 [&>textarea]:text-sm" />
      <p className="hint">A free note on the canvas. It is not part of any prompt and has no versions.</p>
    </section>
  );
}
