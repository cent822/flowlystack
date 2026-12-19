// Copy: a tick replaces the copy icon for a moment, only when the copy really worked. Where the browser gives no clipboard (http on another
// address), the old way is tried, inside the open dialog, because nothing outside a dialog can take the focus.
import { CheckIcon, CopyIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/toast";

export async function copyText(text: string, from: HTMLElement) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* no clipboard, no permission or no focus: the old way */ }
  const t = document.createElement("textarea");
  t.value = text;
  t.setAttribute("readonly", "");
  t.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
  (from.closest("[role=dialog],[role=alertdialog]") ?? document.body).append(t);
  t.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { /* stays false */ }
  t.remove();
  from.focus();
  return ok;
}

/** `name`: an icon alone, called this. */
export function CopyButton({ text, label = "Copy", name, autoFocus, className }: { text: string; label?: string; name?: string; autoFocus?: boolean; className?: string }) {
  const [done, setDone] = useState(false), timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async (e: React.MouseEvent<HTMLButtonElement>) => {
    const ok = await copyText(text, e.currentTarget);
    clearTimeout(timer.current);
    if (!ok) { setDone(false); toast({ message: "Could not copy. Select the text and copy it by hand." }); return; }
    setDone(true);
    timer.current = window.setTimeout(() => setDone(false), 1500);
  };
  return (
    <Button type="button" variant="outline" size={name ? "icon-sm" : "sm"} className={className} aria-label={name} title={name ? "Copy" : undefined} autoFocus={autoFocus} onClick={copy}>
      {done ? <CheckIcon className="text-(--ok)" /> : <CopyIcon />}{!name && <span>{label}</span>}
      <span role="status" className="sr-only">{done ? "Copied" : ""}</span>
    </Button>
  );
}
