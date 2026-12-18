// One prompt open for editing: Back, star, title, the line under it, tags, the text, word count, Note, Save and Copy. The Prompt Library
// uses it and Prompt Studio will; what differs between them comes in as props. Nothing is saved until Save, except the star.
import { ArrowLeftIcon, StarIcon } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { goHome } from "@/lib/backhome";
import { useTail } from "@/lib/crumbs";
import { useHotkeyLabel } from "@/lib/hotkeys";
import { useLeave } from "@/lib/leave";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { CopyButton } from "@/shared/copy-button";
import { FormDialog } from "@/shared/form-dialog";

export type Doc = { id: string; title: string; text: string; meta: { tags: string[]; note: string; starred: boolean }; revisions: { short: string }[] };
type Draft = { title: string; tags: string; text: string; note: string };

const parseTags = (s: string) => [...new Set(s.split(",").map((t) => t.trim()).filter(Boolean))];
const draftOf = (d: Doc): Draft => ({ title: d.title, tags: d.meta.tags.join(", "), text: d.text, note: d.meta.note });
const wordCount = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);
/** What Save would write: the text apart from the other fields, because a new text is a new version. */
function changes(draft: Draft, saved: Doc) {
  const patch: { title?: string; tags?: string[]; note?: string } = {}, tags = parseTags(draft.tags);
  if (draft.title.trim() !== saved.title) patch.title = draft.title.trim();
  if (JSON.stringify(tags) !== JSON.stringify(saved.meta.tags)) patch.tags = tags;
  if (draft.note !== saved.meta.note) patch.note = draft.note;
  return { text: draft.text !== saved.text, patch };
}

/** The Back button, also shown while the prompt is loading or when it can't be. */
export function Back() {
  const key = useHotkeyLabel("back");
  return <Button variant="outline" className="justify-self-start" onClick={goHome}><ArrowLeftIcon />Back<Kbd aria-hidden="true">{key}</Kbd></Button>;
}

type Props = {
  /** Where this prompt is in the API: "prompts/<id>". */
  path: string;
  doc: Doc;
  /** The line under the title. */
  sub: ReactNode;
  /** Something was written: lists and counts are out of date. */
  changed: () => void;
};

export function Editor({ path, doc, sub, changed }: Props) {
  // The fields and what the server has. Each is also kept in a ref, so that the question before leaving reads them as they are this moment.
  const [saved, setSaved] = useState(doc), [draft, setDraft] = useState(() => draftOf(doc)), stored = useRef(saved), now = useRef(draft);
  const keep = (d: Doc) => { stored.current = d; setSaved(d); };
  const edit = (patch: Partial<Draft>) => { now.current = { ...now.current, ...patch }; setDraft(now.current); };
  const [status, setStatus] = useState(""), [starred, setStarred] = useState(doc.meta.starred);
  const text = useRef<HTMLTextAreaElement>(null), saving = useRef(false), starring = useRef(false);
  const [versionOpen, setVersionOpen] = useState(false), [message, setMessage] = useState(""), [typed, setTyped] = useState(""), cancelled = useRef(false);
  const [noteOpen, setNoteOpen] = useState(false), [noteText, setNoteText] = useState("");
  // Once a dialog has gone and given the focus back to where it was, it goes to the text instead
  const toText = () => requestAnimationFrame(() => setTimeout(() => text.current?.focus()));
  const saveKey = useHotkeyLabel("save"), noteKey = useHotkeyLabel("note"), tagsKey = useHotkeyLabel("tags");

  useTail([{ label: saved.title }]);
  useLeave({
    dirty: () => { const c = changes(now.current, stored.current); return c.text || Object.keys(c.patch).length > 0; },
    discard: () => edit(draftOf(stored.current)),
  });

  const write = async (note: string) => {
    if (saving.current) return;
    saving.current = true;
    setStatus("Saving…");
    try {
      const sent = now.current, { text: versioned, patch } = changes(sent, stored.current);
      if (!versioned && !Object.keys(patch).length) { setStatus("No changes to save"); return; }
      if (versioned) await api(path + "/text", { method: "PUT", body: { text: sent.text, message: note } });
      if (Object.keys(patch).length) await api(path, { method: "PATCH", body: patch });
      const fresh = await api<Doc>(path);
      keep(fresh);
      if (now.current.title === sent.title) edit({ title: fresh.title });   // trimmed, or made from the text when left empty
      if (versioned) setMessage("");
      setStatus(versioned ? `Saved · version ${fresh.revisions[0]?.short ?? ""}` : "Saved");
      changed();
    } catch (e) {
      setStatus(`Could not save: ${(e as Error).message}`);
    } finally {
      saving.current = false;
    }
  };
  /** A new text asks what changed first; other fields are saved at once. */
  const save = () => {
    if (saving.current || versionOpen) return;
    if (now.current.text === stored.current.text) { write(""); return; }
    cancelled.current = false;
    setTyped(message);
    setVersionOpen(true);
  };
  const star = async () => {
    if (starring.current) return;
    starring.current = true;
    const on = !starred;
    setStarred(on);
    try { await api(path, { method: "PATCH", body: { starred: on } }); changed(); }
    catch { setStarred(!on); toast({ kind: "failed", message: "Couldn't save the star" }); }
    starring.current = false;
  };

  const versioned = draft.text !== saved.text;
  return (
    <div className="grid min-h-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_minmax(16rem,1fr)] gap-3 px-6 py-4 max-sm:px-4">
      <h1 className="sr-only">{saved.title}</h1>
      <Back />
      <header className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-1">
          <div className="flex items-center gap-2">
            <Button size="icon" variant="ghost" className="shrink-0" aria-label="Star" title="Star" aria-pressed={starred} data-star="" onClick={star}>
              <StarIcon className={cn("size-5!", starred ? "fill-(--star) text-(--star) opacity-100" : "text-(--soft)")} />
            </Button>
            <input
              aria-label="Title" placeholder="Title" value={draft.title} onChange={(e) => edit({ title: e.target.value })}
              className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-0.5 font-semibold text-[28px] leading-[1.2] tracking-[-0.01em] hover:border-(--line-strong) focus-visible:border-(--line-strong) focus-visible:outline-2 focus-visible:-outline-offset-1"
            />
          </div>
          <div data-sub="" className="hint num flex flex-wrap gap-x-4 gap-y-1 [overflow-wrap:anywhere]">{sub}</div>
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
        <div className="flex justify-end"><CopyButton text={draft.text} name="Copy prompt" /></div>
        <div className="relative min-h-36 flex-1">
          <Textarea
            ref={text} aria-label="Prompt text" placeholder="Prompt text" spellCheck={false} value={draft.text} onChange={(e) => edit({ text: e.target.value })}
            className="absolute inset-0 grid text-base sm:text-base [&>textarea]:field-sizing-fixed [&>textarea]:h-full [&>textarea]:min-h-0 [&>textarea]:resize-none [&>textarea]:leading-[1.55]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p data-count-line="" className="hint num">{`${wordCount(draft.text)} words · ${draft.text.length} characters${versioned ? " · unsaved changes" : ""}`}</p>
          <p role="status" className="hint min-w-0 [overflow-wrap:anywhere] empty:hidden">{status}</p>
          <div className="ms-auto flex gap-2 pointer-coarse:gap-4">
            <Button variant="outline" data-hotkey="note" title={`Add or edit the note (${noteKey})`} onClick={() => { setNoteText(now.current.note); setNoteOpen(true); }}>
              + Note{draft.note.trim() && <><span aria-hidden="true" data-dot="" className="size-1.5 rounded-full bg-(--text)" /><span className="sr-only">, has a note</span></>}
              <Kbd aria-hidden="true">{noteKey}</Kbd>
            </Button>
            <Button data-hotkey="save" title={`Save (${saveKey})`} onClick={save}>Save<Kbd aria-hidden="true">{saveKey}</Kbd></Button>
          </div>
        </div>
      </section>
      <FormDialog
        open={versionOpen} title="Save new version" confirm="Save"
        onCancel={() => { cancelled.current = true; setVersionOpen(false); }}
        onGone={() => { if (cancelled.current) toText(); }}
        submit={() => { const note = typed.trim(); setMessage(note); setVersionOpen(false); write(note); }}
      >
        <label className="grid gap-1.5">
          <span className="font-medium text-sm">Describe what changed (optional)</span>
          <Input size="lg" autoFocus placeholder="What did you change and why?" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
        </label>
      </FormDialog>
      <FormDialog
        open={noteOpen} title="Note" confirm="Done" wide
        onCancel={() => setNoteOpen(false)}
        onGone={toText}
        submit={() => {
          if (noteText !== now.current.note) { edit({ note: noteText }); setStatus("Note changed. Press Save to keep it."); }
          setNoteOpen(false);
        }}
      >
        <label className="grid gap-1.5">
          <span className="font-medium text-sm">Why it worked, what to change next time</span>
          <Textarea autoFocus rows={8} placeholder="Note" className="[&>textarea]:min-h-40" value={noteText} onChange={(e) => setNoteText(e.target.value)} />
        </label>
      </FormDialog>
    </div>
  );
}
