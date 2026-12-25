// A name being changed in place: a small field over the text. Enter and leaving the field keep what was typed (an empty or unchanged name changes nothing); Esc puts the old name back (L9-R8).
// The released app kept the typed text on Esc: the app's own Esc lets go of the field first, and leaving the field committed. Here the Esc is taken before the app sees it.
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/** `onDone(text)` with what was typed, or `onDone(null)` for Esc. Called once. */
export function RenameField({ value, className, label, onDone }: { value: string; className?: string; label: string; onDone: (text: string | null) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null), done = useRef(false), end = useRef(onDone);
  end.current = onDone;
  const finish = (text: string | null) => { if (done.current) return; done.current = true; end.current(text); };
  useEffect(() => {
    const el = ref.current!;
    el.focus(); el.select();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(null); } };
    window.addEventListener("keydown", esc, true);   // first in line: before the app's Esc, which would let go of the field (and so keep the text)
    return () => window.removeEventListener("keydown", esc, true);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <textarea
      ref={ref} data-rename="" defaultValue={value} rows={1} spellCheck={false} aria-label={label}
      className={cn("pointer-events-auto block w-full min-w-0 resize-none rounded-sm border-0 bg-(--card) p-0 outline-2 outline-(--focus) field-sizing-content", className)}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); finish(e.currentTarget.value); } }}
      onBlur={(e) => finish(e.currentTarget.value)}
      onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
    />
  );
}
