// Edit kinds (step 5b): "Entity kinds". Each kind has a light and a dark colour, a name (24 characters at most) and a hint for agents (100); the user can add their own (30 kinds at most), delete (soft: its
// entities show as Other) and restore, or reset to the defaults (asked first: custom kinds go for good). EVERY change is saved at once through kgraph/kinds, and the server's answer is the whole list, which
// goes into the query the page draws from. A refusal (an empty name, a name another kind has) is a toast and the field goes back to the saved name. Enter in a field saves it and does not close the dialog.
// The list is read again every time the dialog opens (L8-R26). Inside the dialog the delete toast has no Undo, because a modal dialog covers it: Restore is in the Deleted list (L8-R25). Today's words: kinds-dialog.js.
import { useQueryClient } from "@tanstack/react-query";
import { LockIcon, PlusIcon, Trash2Icon, Undo2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { useConfirm } from "@/shared/confirm";
import { ColourChip } from "./colour-picker";
import { darkFrom } from "./colour-maths";
import { EditButton } from "./edit-button";
import { type Kind, type KindsAnswer, KINDS_KEY, useKinds } from "./entities";

type Answer = KindsAnswer & { kind?: Kind };
const call = (method: string, path: string, body?: unknown) => api<Answer>("kgraph/kinds" + path, { method, body });
const NEW_LIGHT = "#4A6FB5";   // the new kind starts as the Theme 02 blue (chart-3); its dark colour follows the light one until it is touched

const grid = "grid grid-cols-[auto_auto_minmax(0,1fr)_minmax(0,1.6fr)_auto] items-center gap-2 max-[639px]:grid-cols-[auto_auto_minmax(0,1fr)_auto] [&>[data-hint]]:max-[639px]:order-last [&>[data-hint]]:max-[639px]:col-span-4";
const icon = "size-7 shrink-0";

function Body({ onClose }: { onClose: () => void }) {
  const q = useKinds(), qc = useQueryClient(), [ask, question] = useConfirm(), [rev, setRev] = useState(0);   // rev: a refused field is made again from the saved value
  const list = q.data?.kinds ?? [], lim = q.data?.limits ?? { total: 30, label: 24, hint: 100 };
  const act = list.filter((k) => !k.deleted), gone = list.filter((k) => k.deleted), full = act.length >= lim.total;
  const [name, setName] = useState(""), [hint, setHint] = useState(""), [light, setLight] = useState(NEW_LIGHT), [dark, setDark] = useState(darkFrom(NEW_LIGHT)), [touched, setTouched] = useState(false);
  const put = (d: Answer) => qc.setQueryData(KINDS_KEY, { kinds: d.kinds, limits: d.limits });
  const save = async (run: () => Promise<Answer>) => {
    try { put(await run()); return true; }
    catch (e) { toast({ message: e instanceof Error ? e.message : String(e), kind: "failed", ms: 5000 }); await q.refetch(); setRev((n) => n + 1); return false; }   // the local copy may hold an unsaved preview: take the saved one back
  };
  const preview = (slug: string, mode: "light" | "dark", hex: string) => qc.setQueryData<KindsAnswer>(KINDS_KEY, (d) => d && { ...d, kinds: d.kinds.map((k) => (k.slug === slug ? { ...k, [mode]: hex } : k)) });
  const field = (k: Kind, f: "label" | "hint", max: number, aria: string, extra?: Record<string, string>) => (
    <Input
      key={`${k.slug}:${f}:${k[f]}:${rev}`} defaultValue={k[f]} maxLength={max} size="sm" nativeInput aria-label={aria} data-field={f} {...extra}
      onBlur={(e) => { if (e.target.value !== k[f]) void save(() => call("PATCH", "/" + k.slug, { [f]: e.target.value })); }}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }}
    />
  );
  const add = async () => {
    if (!name.trim()) { document.getElementById("kind-new-name")?.focus(); return; }
    if (await save(() => call("POST", "", { label: name, hint, light, dark }))) { setName(""); setHint(""); setLight(NEW_LIGHT); setDark(darkFrom(NEW_LIGHT)); setTouched(false); }
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>Entity kinds</DialogTitle>
        <DialogDescription className="hint">Each kind has its own colour in light and in dark mode. Agents choose a kind by its name, and the hint tells them what belongs there. {act.length} of {lim.total} kinds.</DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <div className="grid gap-2" data-kinds="">
          <div className={`${grid} small max-[639px]:hidden`} aria-hidden="true"><span className="w-7 text-center">Light</span><span className="w-7 text-center">Dark</span><span>Name</span><span>Hint for agents</span><span className={icon} /></div>
          {act.map((k) => (
            <div key={k.slug} className={grid} data-kind-row={k.slug}>
              <ColourChip value={k.light} mode="light" shape="triangle" label={`Light mode colour of ${k.label}`} onInput={(h) => preview(k.slug, "light", h)} onChange={(h) => void save(() => call("PATCH", "/" + k.slug, { light: h }))} />
              <ColourChip value={k.dark} mode="dark" shape="triangle" label={`Dark mode colour of ${k.label}`} onInput={(h) => preview(k.slug, "dark", h)} onChange={(h) => void save(() => call("PATCH", "/" + k.slug, { dark: h }))} />
              {field(k, "label", lim.label, `Name of ${k.label}`)}
              <div data-hint="" className="min-w-0">{field(k, "hint", lim.hint, `Hint for ${k.label}`, { placeholder: "What belongs here" })}</div>
              {k.slug === "other"
                ? <span className={`${icon} grid place-items-center text-(--soft)`} role="img" aria-label="Kept: entities of a deleted kind are shown here" title="Kept: entities of a deleted kind are shown here"><LockIcon className="size-4" /></span>
                : <Button variant="outline" size="icon-xs" className={icon} aria-label={`Delete ${k.label}`} title={`Delete ${k.label}`} data-del={k.slug}
                    onClick={async () => { if (await save(() => call("DELETE", "/" + k.slug))) toast({ message: `Deleted “${k.label}”. Its entities show as Other. Restore it from the Deleted list.`, ms: 6000 }); }}><Trash2Icon /></Button>}
            </div>
          ))}
          <h3 className="mt-3 font-semibold text-[15px] leading-[1.35]">Add a kind</h3>
          <div className={grid} data-kind-add="">
            <ColourChip value={light} mode="light" shape="triangle" label="Light mode colour of the new kind" onInput={(h) => { setLight(h); if (!touched) setDark(darkFrom(h)); }} />
            <ColourChip value={dark} mode="dark" shape="triangle" label="Dark mode colour of the new kind" onInput={(h) => { setDark(h); setTouched(true); }} />
            <Input id="kind-new-name" nativeInput size="sm" maxLength={lim.label} placeholder="Name" aria-label="Name of the new kind" disabled={full} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void add(); } }} />
            <div data-hint="" className="min-w-0"><Input nativeInput size="sm" maxLength={lim.hint} placeholder="What belongs here (optional)" aria-label="Hint for the new kind" disabled={full} value={hint} onChange={(e) => setHint(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void add(); } }} /></div>
            <Button variant="outline" size="icon-xs" className={icon} aria-label="Add this kind" title="Add this kind" disabled={full} data-add="" onClick={() => void add()}><PlusIcon /></Button>
          </div>
          {full && <p className="small" data-limit="">That is the limit of {lim.total} kinds. Delete one to add another.</p>}
          {gone.length > 0 && (
            <>
              <h3 className="mt-3 font-semibold text-[15px] leading-[1.35]">Deleted</h3>
              <ul className="grid gap-1" data-deleted="">
                {gone.map((k) => (
                  <li key={k.slug} className="flex items-center gap-2 font-medium text-[14px]">
                    <span className="min-w-0 flex-1 truncate">{k.label}</span>
                    <Button variant="outline" size="icon-xs" className={icon} aria-label={`Restore ${k.label}`} title={`Restore ${k.label}`} data-restore={k.slug} onClick={() => void save(() => call("POST", `/${k.slug}/restore`))}><Undo2Icon /></Button>
                  </li>
                ))}
              </ul>
              <p className="small">Entities of a deleted kind show as Other until it is restored. Nothing is lost.</p>
            </>
          )}
          <div className="mt-3"><Button variant="outline" size="sm" data-reset="" onClick={() => ask({
            title: "Reset kinds to the defaults?", message: "The ten built-in kinds come back with their own names and colours. Kinds you added are removed for good: their entities show as Other. This cannot be undone.", confirm: "Reset",
            run: async () => { await save(() => call("POST", "/reset")); },
          })}>Reset to defaults</Button></div>
        </div>
      </DialogPanel>
      <DialogFooter variant="bare"><Button data-done="" onClick={onClose}>Done</Button></DialogFooter>
      {question}
    </>
  );
}

/** The button in the Entity kinds heading and the dialog it opens. */
export function EditKinds() {
  return (
    <EditButton label="Edit kinds" name="kinds">
      {({ open, onClose, onGone, finalFocus }) => (
        <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }} onOpenChangeComplete={(v) => { if (!v) onGone(); }}>
          <DialogPopup showCloseButton={false} finalFocus={finalFocus} className="max-w-180" aria-label="Entity kinds" data-kinds-dialog=""><Body onClose={onClose} /></DialogPopup>
        </Dialog>
      )}
    </EditButton>
  );
}
