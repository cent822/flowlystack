import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { answer, useQuestion } from "@/lib/leave";

/** The question before unsaved edits are lost. Enter discards; Cancel (or the page's own word for it), Esc and a click outside keep the text and the page. */
export function LeaveDialog() {
  const q = useQuestion(), discard = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={q.open} onOpenChange={(open) => { if (!open) answer(false); }}>
      <DialogPopup role="alertdialog" data-leave="" className="max-w-120" showCloseButton={false} initialFocus={discard}>
        <DialogHeader>
          <DialogTitle>{q.title}</DialogTitle>
          <DialogDescription>{q.message}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>{q.cancel ?? "Cancel"}</DialogClose>
          <Button ref={discard} variant="destructive" onClick={() => answer(true)}>{q.confirm}</Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
