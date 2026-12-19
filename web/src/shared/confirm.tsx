import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogPopup, DialogTitle } from "@/components/ui/dialog";

export type Question = {
  title: string;
  message: string;
  confirm: string;
  /** The other button; "Cancel" when not given. */
  cancel?: string;
  /** Nothing is deleted: the normal main button instead of the red one. */
  plain?: boolean;
  /** After Cancel, Esc or a click outside. */
  cancelled?: () => void;
  /** The question stays, and its button shows that it is working, until this has finished. It must not throw.
   *  It may return what gets the focus next; otherwise the focus goes back to where it was. */
  run: () => Promise<HTMLElement | null | void>;
  /** After it has faded out, whatever the answer was: for a dialog that comes next. */
  gone?: () => void;
};

/** The question before something is deleted, or before a long job starts. Enter says yes; Cancel, Esc and a click outside keep everything.
 *  `const [ask, question] = useConfirm()`: put `question` on the page and call `ask({ … })`. */
export function useConfirm() {
  const [q, setQ] = useState<Question>(), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [closed, setClosed] = useState(0);   // the words stay while it fades out
  const yes = useRef<HTMLButtonElement>(null), from = useRef<HTMLElement>(null), next = useRef<HTMLElement>(null), running = useRef(false);
  useEffect(() => { if (closed) requestAnimationFrame(() => setTimeout(() => q?.gone?.())); }, [closed]);   // eslint-disable-line react-hooks/exhaustive-deps -- once the focus has gone back too
  const ask = (question: Question) => {
    from.current = document.activeElement as HTMLElement;
    next.current = null;
    setQ(question);
    setOpen(true);
  };
  const go = async () => {
    if (running.current || !open) return;
    running.current = true;
    setBusy(true);
    next.current = (await q!.run()) ?? null;
    running.current = false;
    setBusy(false);
    setOpen(false);
  };
  const cancel = () => { if (running.current || !open) return; setOpen(false); q?.cancelled?.(); };   // too late once it has started
  return [ask, (
    <Dialog open={open} onOpenChange={(v) => { if (!v) cancel(); }} onOpenChangeComplete={(v) => { if (!v) setClosed((n) => n + 1); }}>
      <DialogPopup role="alertdialog" className="max-w-120" showCloseButton={false} initialFocus={yes} finalFocus={() => next.current ?? from.current ?? true}>
        <DialogHeader>
          <DialogTitle>{q?.title}</DialogTitle>
          <DialogDescription>{q?.message}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={cancel}>{q?.cancel ?? "Cancel"}</Button>
          <Button ref={yes} variant={q?.plain ? "default" : "destructive"} loading={busy} onClick={go}>{q?.confirm}</Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )] as const;
}
