// The Layout picker (step 4): "How the board arranges your items. Pick one and the nodes move into place." Five options, each with a small picture, its name and one line on what it is for,
// a tick on the current one. A hand-made radio group (the options are buttons with role="radio", a roving tab stop): the current option has the focus first; ↑ ↓ ← → move and wrap; Enter,
// Space or a click pick and close; the keys 1 to 5 pick (they belong to this dialog, not to Settings > Keyboard); Esc, Close or a click outside change nothing. Today's words and keys.
import { CheckIcon } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { type LayoutName, LAYOUTS } from "./engine/layouts";
import { Thumb } from "./layout-thumbs";

const NAMES = Object.keys(LAYOUTS) as LayoutName[];

export function LayoutDialog({ open, current, onPick, onClose, onGone }: { open: boolean; current: LayoutName; onPick: (name: LayoutName) => void; onClose: () => void; onGone?: () => void }) {
  const opts = useRef<(HTMLButtonElement | null)[]>([]);
  const focusAt = (i: number) => { const el = opts.current[(i + NAMES.length) % NAMES.length]; opts.current.forEach((b) => { if (b) b.tabIndex = b === el ? 0 : -1; }); el?.focus(); };
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }} onOpenChangeComplete={(v) => { if (!v) onGone?.(); }}>
      <DialogPopup
        showCloseButton={false} className="max-w-120" aria-label="Layout" data-layout-dialog=""
        initialFocus={() => opts.current[NAMES.indexOf(current)] ?? true}
        onKeyDown={(e) => {
          if (e.metaKey || e.ctrlKey || e.altKey) return;
          const at = opts.current.findIndex((b) => b === document.activeElement);
          if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); focusAt(at + 1); }
          else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); focusAt(at < 0 ? 0 : at - 1); }
          else if (/^[1-9]$/.test(e.key) && +e.key <= NAMES.length) { e.preventDefault(); onPick(NAMES[+e.key - 1]); }
        }}
      >
        <DialogHeader>
          <DialogTitle>Layout</DialogTitle>
          <DialogDescription className="hint">How the board arranges your items. Pick one and the nodes move into place.</DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <div role="radiogroup" aria-label="Layout" className="grid gap-2 [--pic:clamp(46px,9dvh,80px)]">
            {NAMES.map((name, i) => (
              <button
                key={name} ref={(el) => { opts.current[i] = el; }} type="button" role="radio" aria-checked={name === current} tabIndex={name === current ? 0 : -1} data-layout-option={name}
                onClick={() => onPick(name)}
                className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_20px] items-center gap-3 rounded-lg border p-2 text-start outline-none hover:bg-(--hover) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus) aria-checked:bg-(--selected)"
              >
                <span className="block overflow-hidden rounded-md border bg-(--card)" style={{ width: "calc(var(--pic) * 1.5)", height: "var(--pic)" }}><Thumb kind={name} /></span>
                <span className="grid min-w-0 gap-0.5"><b className="font-semibold text-[15px] leading-[1.35]">{LAYOUTS[name].label}</b><span className="small">{LAYOUTS[name].note}</span></span>
                <span className="grid place-items-center">{name === current && <CheckIcon aria-hidden="true" className="size-4" />}</span>
              </button>
            ))}
          </div>
        </DialogPanel>
        <DialogFooter variant="bare"><Button variant="outline" data-layout-close="" onClick={onClose}>Close</Button></DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
