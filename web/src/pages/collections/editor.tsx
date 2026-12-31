// The text of a document while it is edited: a plain box with line numbers and no line wrap. It grows with the text and the page scrolls,
// so the numbers need no scroll syncing. Not the prompt editor (shared/editor/): no versions and no tags here.
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";

const TYPE = "m-0 font-mono text-sm leading-[1.6]";

export function TextEditor({ name, value, change }: { name: string; value: string; change: (text: string) => void }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const lines = value.split("\n").length, numbers = useMemo(() => Array.from({ length: lines }, (_, i) => i + 1).join("\n"), [lines]);
  const fit = () => {
    const t = box.current!;
    t.style.height = "auto";
    t.style.height = `${t.scrollHeight + t.offsetHeight - t.clientHeight}px`;   // with room for a sideways scroll bar
  };
  useLayoutEffect(fit, [value]);
  useEffect(() => { box.current!.focus({ preventScroll: true }); addEventListener("resize", fit); return () => removeEventListener("resize", fit); }, []);
  return (
    <div className="panel grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 border-(--line-strong) p-4 focus-within:outline-2 focus-within:outline-(--focus) focus-within:-outline-offset-1">
      <pre data-numbers="" aria-hidden="true" className={`${TYPE} min-w-[2ch] select-none text-right text-(--soft)`}>{numbers}</pre>
      <textarea
        ref={box} aria-label={`Edit ${name}`} spellCheck={false} wrap="off" autoComplete="off" value={value} onChange={(e) => change(e.target.value)}
        className={`${TYPE} block min-h-48 w-full resize-none overflow-x-auto overflow-y-hidden whitespace-pre border-0 bg-transparent p-0 text-(--text) outline-none [tab-size:2]`}
      />
    </div>
  );
}
