// A new Studio prompt (#/studio/new). Nothing is written until the first Save, which creates the prompt and opens it in this same place in
// the history, so that Back does not return to the empty form.
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { useTail } from "@/lib/crumbs";
import { takeDraft } from "@/lib/handoff";
import { useHotkeyLabel } from "@/lib/hotkeys";
import { useLeave } from "@/lib/leave";
import { replaceAddress, useAddress } from "@/lib/route";
import { toast } from "@/lib/toast";
import { Back } from "@/shared/editor/editor";
import { promptHref } from "./data";

const EMPTY = { title: "", tags: "", text: "" };

export default function NewPage() {
  const { page, parts: [id] } = useAddress();
  return page === "studio" && id === "new" ? <New /> : null;
}

function New() {
  const client = useQueryClient();
  const [draft, setDraft] = useState(EMPTY), now = useRef(draft), made = useRef(false), saving = useRef(false), text = useRef<HTMLTextAreaElement>(null);
  const edit = (patch: Partial<typeof EMPTY>) => { now.current = { ...now.current, ...patch }; setDraft(now.current); };
  const [status, setStatus] = useState("");
  const saveKey = useHotkeyLabel("save"), tagsKey = useHotkeyLabel("tags");
  // A text handed over from Collections: taken once, as an unsaved draft
  useEffect(() => {
    const d = takeDraft("new");
    if (!d) return;
    edit({ title: d.title, text: d.text });
    setStatus(`Loaded from ${d.from}. Review it, then press Save.`);
    requestAnimationFrame(() => text.current?.focus());
  }, []);
  useTail([{ label: "New prompt" }]);
  useLeave({ dirty: () => !made.current && Object.values(now.current).some((v) => v.trim()), discard: () => edit(EMPTY) });

  const save = async () => {
    if (saving.current) return;
    const { title, tags } = now.current, words = now.current.text;
    if (!words.trim()) { setStatus("Write some text first"); text.current?.focus(); return; }
    saving.current = true;
    setStatus("Saving…");
    try {
      const d = await api<{ id: string }>("studio", { method: "POST", body: { text: words, title: title.trim(), tags: [...new Set(tags.split(",").map((t) => t.trim()).filter(Boolean))] } });
      made.current = true;
      client.invalidateQueries({ queryKey: ["studio"] });
      toast({ message: "Prompt created." });
      if (location.hash.startsWith("#/studio/new")) replaceAddress(promptHref(d.id));   // unless another page was chosen meanwhile
    } catch (e) {
      setStatus(`Could not save: ${(e as Error).message}`);
    } finally {
      saving.current = false;
    }
  };

  const count = draft.text.trim() ? draft.text.trim().split(/\s+/).length : 0;
  return (
    <div className="grid min-h-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_minmax(16rem,1fr)] gap-3 px-6 py-4 max-sm:px-4">
      <h1 className="sr-only">New prompt</h1>
      <Back />
      <header className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-1">
          <input
            aria-label="Title" placeholder="Title (optional)" autoFocus value={draft.title} onChange={(e) => edit({ title: e.target.value })}
            className="min-w-0 rounded-lg border border-transparent bg-transparent px-2 py-0.5 font-semibold text-[28px] leading-[1.2] tracking-[-0.01em] hover:border-(--line-strong) focus-visible:border-(--line-strong) focus-visible:outline-2 focus-visible:-outline-offset-1"
          />
          <div data-sub="" className="hint flex flex-wrap gap-x-4 gap-y-1"><span>New prompt</span><span>Not saved yet</span></div>
        </div>
        <label className="grid max-w-160 gap-1.5">
          <span className="font-medium text-sm">Tags (comma separated)</span>
          <InputGroup>
            <InputGroupInput data-tags="" placeholder="Add tags, separated by commas" value={draft.tags} onChange={(e) => edit({ tags: e.target.value })} />
            <InputGroupAddon align="inline-end"><Kbd aria-hidden="true">{tagsKey}</Kbd></InputGroupAddon>
          </InputGroup>
        </label>
      </header>
      <section aria-label="Prompt" className="panel flex min-w-0 flex-col gap-3 p-4">
        <div className="relative min-h-36 flex-1">
          <Textarea
            ref={text} aria-label="Prompt text" placeholder="Write the prompt. Use {{name}} for a part that changes each time." spellCheck={false} value={draft.text} onChange={(e) => edit({ text: e.target.value })}
            className="absolute inset-0 grid text-base sm:text-base [&>textarea]:field-sizing-fixed [&>textarea]:h-full [&>textarea]:min-h-0 [&>textarea]:resize-none [&>textarea]:leading-[1.55]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p data-count-line="" className="hint num">{`${count} words · ${draft.text.length} characters`}</p>
          <p role="status" className="hint min-w-0 [overflow-wrap:anywhere] empty:hidden">{status}</p>
          <Button className="ms-auto" data-hotkey="save" title={`Save (${saveKey})`} onClick={save}>Save<Kbd aria-hidden="true">{saveKey}</Kbd></Button>
        </div>
      </section>
    </div>
  );
}
