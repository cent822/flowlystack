// The two menus of the canvas, one at a time: "Add after <title>" (Prompt, Spec, Reference; from a link dropped on empty canvas, or a plain click on a card) and the ⋯ menu of a card
// (Duplicate, Delete). Both are CossUI's Menu, open while the store says so. The one opened by a click leaves when the pointer has been away from the card and the menu for a moment,
// or 60px away from the menu if it was never entered; Esc and a click elsewhere close it too. "From Studio…" (a Prompt from one of the Studio prompts) and "Edit text and settings" open the picker and the panel.
import { CopyIcon, DownloadIcon, FileTextIcon, ImageIcon, PencilLineIcon, TerminalIcon, Trash2Icon } from "lucide-react";
import { useEffect } from "react";
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup } from "@/components/ui/menu";
import type { Actions } from "./actions";
import type { AddType } from "./edit.ts";
import { type Store, useStore } from "./store";

const ADD: [AddType, string, React.ReactNode][] = [["prompt", "Prompt", <TerminalIcon key="p" />], ["spec", "Spec", <FileTextIcon key="s" />], ["reference", "Reference", <ImageIcon key="r" />]];
/** The card whose menu was closed a moment ago: a click on it at once closes the menu rather than opening it again. */
export const closed = { id: "", at: 0 };
/** Opened by the pointer, the "Add after…" menu leaves the focus on the canvas, so Delete and the arrows still work while it is there; the ⋯ menu takes it (it is a menu to walk with the keys).
 *  Base UI's MenuPopup has the `initialFocus` prop but its types do not list it. */
const INITIAL = (kind: "add" | "card") => ({ initialFocus: kind === "card" }) as object;
/** The first item of a card's ⋯ menu: it opens the panel. */
const EDIT = { prompt: "Edit text and settings", spec: "Edit text and settings", start: "Edit text and settings", note: "Edit note", reference: "Edit file or link" };
const short = (t: string) => (t.length > 22 ? t.slice(0, 22) + "…" : t);

export function Popups({ store, actions }: { store: Store; actions: Actions | null }) {
  const { popup, plan } = useStore(store);
  const source = popup ? (popup.kind === "add" ? popup.from : popup.id) : "", kind = popup?.kind;
  useEffect(() => {   // the menu goes away when the pointer leaves both the card and the menu (a menu dropped from a link has not been entered yet: it goes once the pointer is well away)
    if (!source) return;
    let armed = false, timer = 0;
    const move = (e: MouseEvent) => {
      const t = e.target as Element, menu = document.querySelector<HTMLElement>("[data-popup-menu]");
      if (!menu) return;
      const near = !!t.closest?.("[data-popup-menu]") || t.closest?.("[data-block]")?.getAttribute("data-block") === source;
      if (near) { armed = true; clearTimeout(timer); timer = 0; return; }
      const r = menu.getBoundingClientRect(), far = Math.hypot(Math.max(r.left - e.clientX, e.clientX - r.right, 0), Math.max(r.top - e.clientY, e.clientY - r.bottom, 0)) > 60;
      if ((armed || far) && !timer) timer = window.setTimeout(() => store.popup(null), 220);
    };
    document.addEventListener("mousemove", move);
    return () => { document.removeEventListener("mousemove", move); clearTimeout(timer); };
  }, [source, kind, store]);
  if (!popup) return null;
  const close = () => { closed.id = source; closed.at = Date.now(); store.popup(null); };
  const title = popup.kind === "add" ? (plan.blocks.find((b) => b.id === popup.from) ?? plan.frames.find((f) => f.id === popup.from))?.title ?? "" : plan.blocks.find((b) => b.id === popup.id)?.title ?? "";
  const anchor = popup.kind === "add" ? { getBoundingClientRect: () => new DOMRect(popup.cx, popup.cy, 0, 0) } : popup.anchor;
  return (
    <Menu open modal={false} onOpenChange={(open) => { if (!open) close(); }}>
      <MenuPopup anchor={anchor} align="start" sideOffset={popup.kind === "add" ? 0 : 4} data-popup-menu={popup.kind} {...INITIAL(popup.kind)} finalFocus={() => document.querySelector<HTMLElement>("[data-stage]")} className="w-52">
        <MenuGroup>
          <MenuGroupLabel>{popup.kind === "add" ? `Add after ${short(title)}` : short(title)}</MenuGroupLabel>
          {popup.kind === "add"
            ? (
              <>
                {ADD.map(([type, name, icon]) => <MenuItem key={type} data-add-item={type} className="cursor-pointer gap-2.5 px-2.5" onClick={() => actions?.addAfter(type, popup)}>{icon}{name}</MenuItem>)}
                <MenuItem data-add-item="studio" className="cursor-pointer gap-2.5 px-2.5" onClick={() => store.picker({ kind: "add", from: popup.from, fs: popup.fs, wx: popup.wx, wy: popup.wy })}><DownloadIcon />From Studio…</MenuItem>
              </>
            ) : (
              <>
                <MenuItem data-card-item="edit" className="cursor-pointer gap-2.5 px-2.5" onClick={() => actions?.openPanel(popup.id)}><PencilLineIcon />{EDIT[plan.blocks.find((b) => b.id === popup.id)?.type ?? "prompt"]}</MenuItem>
                {plan.blocks.find((b) => b.id === popup.id)?.type !== "start" && (
                  <>
                    <MenuItem data-card-item="duplicate" className="cursor-pointer gap-2.5 px-2.5" onClick={() => void actions?.duplicate(popup.id)}><CopyIcon />Duplicate</MenuItem>
                    <MenuItem data-card-item="delete" className="cursor-pointer gap-2.5 px-2.5" onClick={() => { actions?.choose([popup.id]); actions?.remove(); }}><Trash2Icon />Delete</MenuItem>
                  </>
                )}
              </>
            )}
        </MenuGroup>
      </MenuPopup>
    </Menu>
  );
}
