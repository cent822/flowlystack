// One short message at the bottom of the page, with one action if it needs one (Undo, Open in Studio). A new message replaces the one before.
// It stays while the user goes to another page. shell/shell.tsx draws it, with CossUI's toast.
import type { MouseEvent, ReactNode } from "react";
import { toastManager } from "@/components/ui/toast";

type Message = {
  message: string;
  /** "ok" has a tick, "failed" a warning sign, "info" the sign for a plain note. */
  kind?: "ok" | "failed" | "info";
  action?: string;
  /** Runs once, after the message has closed. To go to a page use go() (leave.ts), so unsaved text is asked about. */
  onAction?: () => void;
  /** Under the message, in CossUI's description (a paragraph: only phrasing content, so spans, code and buttons, no div). */
  body?: ReactNode;
  ms?: number;
};
const TYPE = { ok: "success", failed: "error", info: "info" };

let last = "";
export function toast({ message, kind = "ok", action, onAction, body, ms = 7000 }: Message) {
  if (last) toastManager.close(last);
  let done = false;   // it can still be pressed while it fades out
  const id = toastManager.add({
    title: message, description: body, type: TYPE[kind], timeout: ms,
    actionProps: action ? { children: action, onClick: () => { if (done) return; done = true; toastManager.close(id); onAction?.(); } } : undefined,
    // CossUI calls a toast a dialog, which would stop the shortcuts and hold the sidebar open: here it is a named group in a region that is
    // read aloud. The slot name is the one that theme02.css styles; CossUI gives it only to its other kind of toast.
    // A mouse press on it leaves the cursor where it is, in a text or in ⌘K.
    data: { rootProps: { role: "group", "aria-modal": undefined, "data-slot": "toast-popup", onMouseDown: (e: MouseEvent) => e.preventDefault() } },
  });
  last = id;
}
