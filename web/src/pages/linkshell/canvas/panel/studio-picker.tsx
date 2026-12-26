// "From Studio…": pick one of the Studio prompts (search as you type, up to 40, Enter takes the first). One dialog for both places: the "Add after…" menu (a new Prompt block) and the panel (the
// text of the open block, as an unsaved draft). It only reads Studio.
import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { FormDialog } from "@/shared/form-dialog";
import type { Actions } from "../actions";
import { type Store, useStore } from "../store";

type Item = { id: string; title: string; status?: string; tags?: string[] };
type List = { items: Item[] };

export function StudioPicker({ store, actions }: { store: Store; actions: Actions | null }) {
  const { picker } = useStore(store), [q, setQ] = useState(""), [items, setItems] = useState<Item[] | null>(null), [failed, setFailed] = useState(false), n = useRef(0), field = useRef<HTMLInputElement>(null);
  const open = !!picker;
  useEffect(() => {
    if (!open) return;
    const me = ++n.current;
    const t = setTimeout(async () => {
      try { const r = await api<List>("studio?page_size=40&sort=updated&q=" + encodeURIComponent(q)); if (me === n.current) { setItems(r.items); setFailed(false); } }
      catch { if (me === n.current) setFailed(true); }
    }, q ? 150 : 0);
    return () => clearTimeout(t);
  }, [open, q]);
  const close = () => store.picker(null);
  const choose = async (id: string) => {
    const at = picker;
    if (!at) return;
    try {
      const d = await api<{ id: string; title: string; text: string }>("studio/" + encodeURIComponent(id));
      close();
      if (at.kind === "add") await actions?.addFromStudio(at, d);
      else actions?.loadFromStudio(at.id, d);
    } catch { toast({ message: "Could not load that prompt.", kind: "failed", ms: 4000 }); }
  };
  return (
    <FormDialog open={open} wide title="From Studio" confirm="Close" cancel={null} submit={close} onCancel={close} onGone={() => { setQ(""); setItems(null); }}>
      <Input ref={field} autoFocus aria-label="Search Studio prompts" placeholder="Search your Studio prompts" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) { e.preventDefault(); e.stopPropagation(); if (items?.[0]) void choose(items[0].id); } }} />
      <div role="listbox" aria-label="Studio prompts" data-studio-list="" className="grid max-h-80 min-h-24 content-start gap-1 overflow-y-auto">
        {failed ? <p className="hint">Could not load Studio prompts.</p>
          : items === null ? <p className="hint">Loading…</p>
          : !items.length ? <p className="hint">{q ? "No Studio prompt matches." : "Your Studio is empty."}</p>
          : items.map((i) => (
            <button key={i.id} type="button" role="option" aria-selected="false" data-studio-item={i.id} onClick={() => void choose(i.id)}
              className="grid cursor-pointer gap-0.5 rounded-md px-2.5 py-1.5 text-left hover:bg-(--hover) focus-visible:outline-2 focus-visible:-outline-offset-2">
              <strong className="truncate font-semibold text-sm">{i.title}</strong>
              <span className="hint truncate">{[i.status, i.tags?.length ? i.tags.join(", ") : ""].filter(Boolean).join(" · ")}</span>
            </button>
          ))}
      </div>
    </FormDialog>
  );
}
