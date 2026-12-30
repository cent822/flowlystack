// The pictures in Notes & pictures: one row, moved with ‹ › when it is longer than the dialog, and one picture at a time large, over the
// dialog, where Make cover and Delete are.
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogHeader, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { useConfirm } from "@/shared/confirm";
import { ACCEPT, MAX_IMAGES, fullUrl, imageUrl } from "@/shared/pictures";

export type Picture = { id: string; name: string; source: string };

type Props = {
  id: string; images: Picture[]; cover: string; busy: boolean;
  add: (files: File[]) => void;
  /** false: it did not work (and has said so). */
  makeCover: (image: string) => Promise<boolean>;
  remove: (image: string) => Promise<boolean>;
  /** The large view is over the dialog. */
  viewing: (on: boolean) => void;
};

export function Pictures({ id, images, cover, busy, add, makeCover, remove, viewing }: Props) {
  const chooser = useRef<HTMLInputElement>(null), strip = useRef<HTMLDivElement>(null), aim = useRef<number>(null);
  const [edges, setEdges] = useState({ more: false, left: false, right: false });
  const [at, setAt] = useState(0), [open, setOpen] = useState(false), [working, setWorking] = useState(false);
  const close = useRef<HTMLButtonElement>(null), addButton = useRef<HTMLButtonElement>(null), gone = useRef(false);
  const [ask, question] = useConfirm();
  const n = images.length, i = Math.min(at, n - 1), shown = images[i];

  const measure = () => {
    const s = strip.current;
    if (!s) return;
    const next = { more: s.scrollWidth > s.clientWidth + 4, left: s.scrollLeft > 4, right: s.scrollLeft + s.clientWidth < s.scrollWidth - 4 };
    setEdges((e) => (e.more === next.more && e.left === next.left && e.right === next.right ? e : next));
  };
  useEffect(() => {
    const s = strip.current;
    if (!s) return;
    const watch = new ResizeObserver(measure), ended = () => { aim.current = null; measure(); };
    watch.observe(s);
    s.addEventListener("scrollend", ended);
    return () => { watch.disconnect(); s.removeEventListener("scrollend", ended); };
  }, [n > 0]);   // eslint-disable-line react-hooks/exhaustive-deps -- the row itself comes and goes
  useEffect(measure, [n, edges.more]);
  const step = (dir: number) => {
    const s = strip.current!, one = (s.firstElementChild as HTMLElement).offsetWidth + 8;
    const to = Math.min(s.scrollWidth - s.clientWidth, Math.max(0, (aim.current ?? s.scrollLeft) + dir * one));   // quick clicks count from where it is going
    aim.current = to;
    s.scrollTo({ left: to, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  const see = (k: number) => { setAt(k); gone.current = false; setOpen(true); viewing(true); };
  const leave = () => { setOpen(false); viewing(false); };
  const turn = (by: number) => { if (n > 1) setAt((i + by + n) % n); };
  const cover_ = async () => {
    if (working) return;
    setWorking(true);
    if (await makeCover(shown.id)) close.current?.focus();   // its own button can't be pressed now
    setWorking(false);
  };
  const drop = () => {
    const image = shown.id;
    ask({
      title: "Delete picture", message: "Delete this picture from the prompt? This cannot be undone.", confirm: "Delete",
      run: async () => {
        if (!(await remove(image)) || n > 1) return close.current;
        gone.current = true;   // the last one: the view goes too
        leave();
        return null;
      },
    });
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.stopPropagation(); return; }   // not the dialog's Save
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); turn(e.key === "ArrowRight" ? 1 : -1); }
  };
  const note = shown && (shown.source === "preview" ? "from the link preview" : shown.name);

  return (
    <div role="group" aria-label="Pictures" aria-busy={busy} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="num font-medium text-sm">{`Pictures · ${n} of ${MAX_IMAGES}`}</span>
        <Button
          ref={addButton} type="button" size="sm" variant="outline" disabled={n >= MAX_IMAGES} loading={busy} onClick={() => chooser.current?.click()}
          title="PNG, JPG or WebP, up to 5 MB each. They stay on this computer, in your prompts folder, and are not part of a Studio export."
        >Add pictures…</Button>
        <input ref={chooser} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ""; }} />
      </div>
      {n === 0 ? <p className="hint">No pictures yet. You can also drop or paste them here.</p> : (
        <div className="flex items-center gap-2">
          {edges.more && <Button type="button" size="icon-sm" variant="outline" aria-label="Earlier pictures" title="Earlier pictures" disabled={!edges.left} onClick={() => step(-1)}><ChevronLeftIcon /></Button>}
          <div ref={strip} data-strip="" onScroll={measure} className="flex min-w-0 flex-1 gap-2 overflow-x-auto p-1 [scrollbar-width:none]">
            {images.map((im, k) => (
              <button
                key={im.id} type="button" title={im.name || `Picture ${k + 1}`} aria-label={`Open picture ${k + 1} of ${n}${im.id === cover ? ", the cover" : ""}`} onClick={() => see(k)}
                className="relative aspect-4/3 w-[calc((100%-40px)/6)] min-w-20 flex-none cursor-pointer overflow-hidden rounded-md border focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <img src={imageUrl(id, im.id)} alt="" className="size-full object-cover" />
                {im.id === cover && <span data-cover="" className="absolute bottom-1 left-1 rounded-sm border bg-(--card) px-1 font-medium text-(--text) text-xs leading-4">Cover</span>}
              </button>
            ))}
          </div>
          {edges.more && <Button type="button" size="icon-sm" variant="outline" aria-label="Later pictures" title="Later pictures" disabled={!edges.right} onClick={() => step(1)}><ChevronRightIcon /></Button>}
        </div>
      )}
      <Dialog open={open && !!shown} onOpenChange={(v) => { if (!v) leave(); }}>
        <DialogPopup className="max-w-225" showCloseButton={false} initialFocus={close} finalFocus={() => (gone.current ? addButton.current : true)} onKeyDown={keys}>
          <DialogHeader><DialogTitle className="[overflow-wrap:anywhere]">{shown && `Picture ${i + 1} of ${n}${shown.id === cover ? " · cover" : ""}${note ? " · " + note : ""}`}</DialogTitle></DialogHeader>
          <div className="flex min-h-0 overflow-auto px-6">
            {shown && <img key={shown.id} src={fullUrl(id, shown.id)} alt="" className="m-auto max-h-[calc(100dvh-15rem)] min-h-0 max-w-full rounded-md object-contain" />}
          </div>
          <div className="flex flex-wrap gap-2 p-6 pt-4 pointer-coarse:gap-3.5">
            <Button type="button" variant="outline" disabled={n < 2} onClick={() => turn(-1)}>Previous</Button>
            <Button type="button" variant="outline" disabled={n < 2} onClick={() => turn(1)}>Next</Button>
            <div className="ms-auto flex flex-wrap justify-end gap-2 pointer-coarse:gap-3.5">
            <Button type="button" variant="outline" disabled={!shown || shown.id === cover} onClick={cover_}>Make cover</Button>
            <Button type="button" variant="destructive-outline" onClick={drop}>Delete</Button>
            <Button ref={close} type="button" variant="outline" onClick={leave}>Close</Button>
            </div>
          </div>
          {question}
        </DialogPopup>
      </Dialog>
    </div>
  );
}
