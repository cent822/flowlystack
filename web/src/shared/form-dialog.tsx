// A dialog with fields: the title, a line of explanation, the fields, the reason when something is wrong, and the buttons. Enter in a field
// (or ⌘↵ anywhere in it) presses the main button. The caller keeps what is typed, so a refusal from the server leaves everything in place
// (S6). One dialog can go through several steps (password, then QR code, then backup codes): only its content changes, it stays open.
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

type Props = {
  open: boolean;
  /** Cancel, Esc or a click outside. Not while the main button is working. */
  onCancel: () => void;
  /** After it has faded out: drop what was typed, secrets included. */
  onGone?: () => void;
  title: string;
  intro?: ReactNode;
  confirm: string;
  /** null: no Cancel, and neither Esc nor a click outside closes it (the backup codes, shown once). */
  cancel?: string | null;
  /** The main button. The dialog shows that it is working until this has finished. It must not throw. */
  submit: () => Promise<void> | void;
  /** Why it did not work: shown above the buttons, read out at once. */
  error?: string;
  /** For long content: 720px instead of 480. */
  wide?: boolean;
  /** More buttons, on the left of the row (Copy, Download). */
  extra?: ReactNode;
  /** The keys of the main button, shown on it. */
  confirmKbd?: string;
  /** For the whole dialog, header and buttons included: a drop of files. */
  drop?: Pick<ComponentProps<"div">, "onDragOver" | "onDragLeave" | "onDrop" | "className">;
  children?: ReactNode;
};

export function FormDialog({ open, onCancel, onGone, title, intro, confirm, cancel = "Cancel", submit, error, extra, wide, confirmKbd, drop, children }: Props) {
  const [busy, setBusy] = useState(false), from = useRef<HTMLElement | null>(null), running = useRef(false);
  useEffect(() => { if (open) from.current = document.activeElement as HTMLElement; }, [open]);
  const run = async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try { await submit(); } finally { running.current = false; setBusy(false); }
  };
  const close = () => { if (!running.current && cancel !== null) onCancel(); };
  return (
    <Dialog
      open={open}
      disablePointerDismissal={cancel === null}
      onOpenChange={(v) => { if (!v) close(); }}
      onOpenChangeComplete={(v) => { if (!v) onGone?.(); }}
    >
      <DialogPopup
        {...drop} className={cn(wide ? "max-w-180" : "max-w-120", drop?.className)} showCloseButton={false}
        finalFocus={() => (from.current?.isConnected ? from.current : document.getElementById("set-title") ?? true)}   // the button that was used; the section title when it is gone (S2)
      >
        <form
          noValidate className="flex min-h-0 flex-col"
          onSubmit={(e) => { e.preventDefault(); run(); }}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.requestSubmit(); } }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {intro && <DialogDescription className="hint">{intro}</DialogDescription>}
          </DialogHeader>
          <DialogPanel className="grid gap-4">
            {children}
            <p role="alert" className="font-medium text-(--bad) text-sm empty:hidden">{error}</p>
          </DialogPanel>
          <DialogFooter className="items-center">
            {extra && <div className="flex flex-wrap gap-2 sm:me-auto">{extra}</div>}
            {cancel !== null && <Button type="button" variant="outline" disabled={busy} onClick={close}>{cancel}</Button>}
            <Button type="submit" loading={busy}>{confirm}{confirmKbd && <Kbd aria-hidden="true">{confirmKbd}</Kbd>}</Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
