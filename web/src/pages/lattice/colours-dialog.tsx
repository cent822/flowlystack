// Edit colours (step 5b): "Node colours", one row for each item type and each collection with a light and a dark chip, a Default button ("Follow type" for a collection), a soft note "Hard to see in
// light mode" when a colour reads under 1.6:1 on the surface of its chip (Theme 02 `card`, L8-R22), and Reset all (asked first). The first change to a row stores both modes, so the other one keeps what
// it showed. Every change is saved at once; the board and every dot follow while a colour is picked. The colours are read again every time the dialog opens (L8-R26). Today's words: colours-dialog.js.
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/lib/toast";
import { useConfirm } from "@/shared/confirm";
import { ColourChip } from "./colour-picker";
import { isFaint } from "./colour-maths";
import { colourCalls, useColourData, useColourReload } from "./colours-data";
import { EDITABLE, type EditableType, PAIRS, type Overrides, TYPE_LABEL, TYPE_SHAPE, overridesNow, previewColour, setOverrides, useOverrides } from "./colours";
import type { Snapshot } from "./data";
import { EditButton } from "./edit-button";

type Kind = "type" | "collection";
type Mode = "light" | "dark";
/** The colour a chip shows: the row's own, else (a collection) the Collections type's, else the table's pair. */
export function chipColour(o: Overrides, kind: Kind, key: string, mode: Mode): string {
  const own = (kind === "collection" ? o.collections : o.types)[key]?.[mode];
  if (own) return own;
  return kind === "collection" ? chipColour(o, "type", "collection", mode) : PAIRS[key as EditableType][mode === "dark" ? 1 : 0];
}

function Row({ kind, id, name, shape, count, o, save }: { kind: Kind; id: string; name: string; shape: (typeof TYPE_SHAPE)[EditableType]; count?: number; o: Overrides; save: (run: () => Promise<Overrides>) => Promise<void> }) {
  const has = !!(kind === "collection" ? o.collections : o.types)[id];
  const warn = (["light", "dark"] as const).filter((m) => isFaint(chipColour(o, kind, id, m), m));
  const chip = (mode: Mode) => (
    <ColourChip
      value={chipColour(o, kind, id, mode)} mode={mode} shape={shape} label={`${mode === "light" ? "Light" : "Dark"} mode colour of ${name}`}
      onInput={(hex) => previewColour(kind, id, mode, hex)}
      onChange={(hex) => {
        // the first change to a row stores both modes, so the other one keeps the colour it showed (a collection would otherwise switch to following the type for that mode)
        const other = mode === "light" ? "dark" : "light", own = (kind === "collection" ? overridesNow().collections : overridesNow().types)[id];
        void save(() => colourCalls.set(kind, id, { [mode]: hex, ...(own?.[other] ? {} : { [other]: chipColour(overridesNow(), kind, id, other) }) }));
      }}
    />
  );
  return (
    <div className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 py-1" data-colour-row={`${kind}:${id}`}>
      {chip("light")}{chip("dark")}
      <span className="grid min-w-0 gap-0.5 font-medium text-[14px] leading-[1.35]">
        <span className="flex min-w-0 items-baseline gap-2"><span className="min-w-0 truncate" title={name}>{name}</span>{count !== undefined && <span className="small num">{count.toLocaleString("en-US")}</span>}</span>
        {warn.length > 0 && <span className="small" data-faint="">Hard to see in {warn.join(" and ")} mode</span>}
      </span>
      <Button variant="outline" size="xs" disabled={!has} data-default="" aria-label={`Back to the default colour of ${name}`} onClick={() => void save(() => colourCalls.clear(kind, id))}>{kind === "collection" ? "Follow type" : "Default"}</Button>
    </div>
  );
}

function Body({ snap, onClose }: { snap: Snapshot; onClose: () => void }) {
  useColourData();   // read again every time the dialog opens (L8-R26)
  const o = useOverrides(), reload = useColourReload(), qc = useQueryClient(), [ask, question] = useConfirm();
  const cols = snap.nodes.filter((n) => n.t === "collection");
  const save = async (run: () => Promise<Overrides>) => {
    try { const d = await run(); setOverrides(d); qc.setQueryData(["kgraph", "colours"], d); }
    catch (e) { toast({ message: e instanceof Error ? e.message : String(e), kind: "failed", ms: 5000 }); await reload(); }   // the local copy may hold an unsaved preview: take the saved one back
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>Node colours</DialogTitle>
        <DialogDescription className="hint">Pick the colour of each kind of item on the Lattice board, separately for light and dark mode. A collection can have its own colour; otherwise it follows the Collections colour. Entity colours are in Edit kinds.</DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <div className="grid gap-1" data-colours="">
          <div className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto] gap-x-2 small" aria-hidden="true"><span className="w-7 text-center">Light</span><span className="w-7 text-center">Dark</span><span>Item type</span><span /></div>
          {EDITABLE.map((t) => <Row key={t} kind="type" id={t} name={TYPE_LABEL[t] + "s"} shape={TYPE_SHAPE[t]} count={snap.counts[t] || 0} o={o} save={save} />)}
          {cols.length > 0 && (
            <>
              <h3 className="mt-3 font-semibold text-[15px] leading-[1.35]">Collections</h3>
              {cols.map((c) => <Row key={c.id} kind="collection" id={c.id} name={c.n} shape="square" o={o} save={save} />)}
            </>
          )}
          <div className="mt-3"><Button variant="outline" size="sm" data-reset="" onClick={() => ask({
            title: "Reset all node colours?", message: "Every item type and every collection goes back to its built-in colour. Entity kinds are not touched.", confirm: "Reset",
            run: async () => { await save(colourCalls.reset); },
          })}>Reset all to defaults</Button></div>
        </div>
      </DialogPanel>
      <DialogFooter variant="bare"><Button data-done="" onClick={onClose}>Done</Button></DialogFooter>
      {question}
    </>
  );
}

/** The button in the Show heading and the dialog it opens. */
export function EditColours({ snap }: { snap: Snapshot }) {
  return (
    <EditButton label="Edit colours" name="colours">
      {({ open, onClose, onGone, finalFocus }) => (
        <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }} onOpenChangeComplete={(v) => { if (!v) onGone(); }}>
          <DialogPopup showCloseButton={false} finalFocus={finalFocus} className="max-w-180" aria-label="Node colours" data-colours-dialog=""><Body snap={snap} onClose={onClose} /></DialogPopup>
        </Dialog>
      )}
    </EditButton>
  );
}
