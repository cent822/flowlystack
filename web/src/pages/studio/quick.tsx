// Quick add, above the cards: write or paste a prompt and press Save. Pictures picked, dropped or pasted wait here until then, and are
// added to the new prompt (the first one is its cover). What is written stays while you look at another page.
import { ImagePlusIcon, XIcon } from "lucide-react";
import { type DragEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { dialogOpen, matches, useHotkeyLabel } from "@/lib/hotkeys";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { ACCEPT, MAX_IMAGES, addImages, check, imageFiles } from "@/shared/pictures";

const kept: { text: string; files: File[] } = { text: "", files: [] };

/** `added`: a prompt was saved, so the list is loaded again. */
export function QuickAdd({ added }: { added: () => void }) {
  const [text, setText] = useState(kept.text), [files, setFiles] = useState(kept.files), [said, say] = useState("");
  const [busy, setBusy] = useState(false), [over, setOver] = useState(false), saving = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null), chooser = useRef<HTMLInputElement>(null), key = useHotkeyLabel("studioquick");
  const write = (t: string) => { kept.text = t; setText(t); };
  const keep = (list: File[]) => { kept.files = list; setFiles(list); };

  const attach = async (given: FileList | File[]) => {
    const pictures = imageFiles(given);
    if (!pictures.length) { toast({ kind: "failed", message: "Those files are not pictures (PNG, JPG or WebP)." }); return; }
    for (const file of pictures) {
      if (kept.files.length >= MAX_IMAGES) { toast({ kind: "failed", message: `A prompt can have at most ${MAX_IMAGES} pictures.` }); break; }
      const why = await check(file);
      if (why) toast({ kind: "failed", message: `Not added: ${file.name || "picture"}: ${why}.` }); else keep([...kept.files, file]);
    }
  };
  const save = async () => {
    if (saving.current) return;
    const words = kept.text;
    if (!words.trim()) { say(kept.files.length ? "A prompt always has text: write it first, and the pictures will be added to it." : "Write some text first."); box.current?.focus(); return; }
    saving.current = true;
    setBusy(true);
    try {
      const made = await api<{ id: string }>("studio", { method: "POST", body: { text: words } });
      const n = kept.files.length ? await addImages(made.id, kept.files) : 0;
      write("");
      keep([]);
      say("Prompt created. It is at the top of the list." + (n ? ` ${n} picture${n === 1 ? "" : "s"} added.` : ""));
      toast({ message: "Prompt created." });
      added();
    } catch (e) {
      say(`Could not save: ${(e as Error).message}`);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  // A picture pasted while the list is on screen comes here; pasted text is left alone
  const paste = useRef(attach);
  paste.current = attach;
  useEffect(() => {
    const on = (e: ClipboardEvent) => {
      if (dialogOpen()) return;
      const pictures = imageFiles(e.clipboardData?.files);
      if (!pictures.length) return;
      e.preventDefault();
      paste.current(pictures);
    };
    document.addEventListener("paste", on);
    return () => document.removeEventListener("paste", on);
  }, []);

  const drag = (e: DragEvent) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } };
  const open = !!(text || files.length || said);
  return (
    <section
      aria-label="Quick add" data-drop={over || undefined}
      className={cn("panel group grid gap-2 p-3", over && "border-(--focus)! outline-2 outline-(--focus)")}
      onDragOver={drag}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); attach(e.dataTransfer.files); }}
    >
      <div className="flex flex-wrap items-start gap-2 pointer-coarse:gap-3.5">
        <Textarea
          ref={box} aria-label="Write a prompt" placeholder="Write or paste a prompt, then press Save." spellCheck={false} value={text}
          className={cn("min-w-60 flex-1 [&_textarea]:max-h-60 [&_textarea]:min-h-8 [&_textarea]:py-1", open && "[&_textarea]:min-h-24")}
          onChange={(e) => { write(e.target.value); say(""); }}
          onKeyDown={(e) => { if (matches(e.nativeEvent, "studioquick")) { e.preventDefault(); save(); } }}
        />
        <div className="ms-auto flex gap-2 pointer-coarse:gap-3.5">
          <Button variant="outline" title="Add pictures (or drop or paste them here)" onClick={() => chooser.current?.click()}><ImagePlusIcon />Add pictures</Button>
          <Button variant="outline" title={`Save as a new prompt (${key})`} loading={busy} onClick={save}>Save<Kbd aria-hidden="true">{key}</Kbd></Button>
        </div>
        <input ref={chooser} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { attach([...(e.target.files ?? [])]); e.target.value = ""; }} />
      </div>
      {files.length > 0 && (
        <ul aria-label="Pictures to add" className="flex flex-wrap gap-2 pointer-coarse:gap-5.5">
          {files.map((f, k) => (
            <li key={k} className="flex max-w-full items-center gap-1 rounded-md border py-0.5 ps-2 pe-0.5">
              <span className="small truncate">{f.name || "picture"}</span>
              <Button size="icon-xs" variant="ghost" aria-label={`Remove ${f.name || "picture"}`} title="Remove" onClick={() => keep(files.filter((_, n) => n !== k))}><XIcon /></Button>
            </li>
          ))}
        </ul>
      )}
      <p role="status" className={cn("hint", !said && (open ? "" : "sr-only group-focus-within:not-sr-only"))}>
        {said || "The first line becomes the title. Drop or paste pictures here to add them to the new prompt. Open the prompt afterwards to add tags, notes and more."}
      </p>
    </section>
  );
}
