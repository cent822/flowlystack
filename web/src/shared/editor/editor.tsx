// One prompt open for editing: Back, star, title, the line under it, tags, the text, word count, Note, Save, Copy, the saved versions
// (an older one, compare, delete, edit as new) and export. The Prompt Library and Prompt Studio use it; what differs between them
// comes in as props. Nothing is saved until Save, except the star; only a deleted version is gone at once, after a question.
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftIcon, EllipsisIcon, StarIcon, XIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { goHome } from "@/lib/backhome";
import { useTail } from "@/lib/crumbs";
import { takeDraft } from "@/lib/handoff";
import { useHotkeyLabel } from "@/lib/hotkeys";
import { useLeave } from "@/lib/leave";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/shared/confirm";
import { CopyButton } from "@/shared/copy-button";
import { FormDialog } from "@/shared/form-dialog";
import { Failed, Loading } from "@/shared/page";
import { type DiffRow, DiffRows } from "./compare";
import { type Extra, exportBody, fileName, type Format, FORMATS, saveFile } from "./export";
import { type Version, VersionMenu } from "./versions";

export type Doc = { id: string; title: string; text: string; meta: { tags: string[]; note: string; starred: boolean }; revisions: Version[]; ts: number };
/** What a page's own parts can do to the editor. */
export type Hands = {
  /** The prompt as the server has it. */
  saved: Doc;
  /** A field was written by the page itself: only that field is taken, so that unsaved edits stay. */
  wrote: (meta: Partial<Doc["meta"]> & Record<string, unknown>) => void;
  /** Says something in the status line. */
  say: (words: string) => void;
  /** Gives the focus to the text, once a dialog has gone. */
  toText: () => void;
};
/** What a column beside the editor can see and do. */
export type SideHands = {
  /** The text on screen: what is typed, or the older version that is shown. */
  text: string;
  /** The prompt as the server has it. */
  saved: Doc;
  /** Puts a text into the editor as an unsaved draft, with a "what changed" message ready. It never saves. */
  apply: (text: string, message: string, from: string) => void;
  /** Gives the focus to the text, once a dialog has gone. */
  toText: () => void;
};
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

const stamp = (ts: number) => new Date(ts * 1000).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
/** An older version with its text. */
type Old = Version & { text: string };
let splitChosen: boolean | undefined;   // Split or Unified, as last picked; until then by the width of the window

/** The server's compare of one saved version with the current saved text. */
function Compared({ path, version, split }: { path: string; version: Old; split: boolean }) {
  const { data, error, refetch } = useQuery({
    queryKey: ["prompt-diff", path, version.hash], gcTime: 0, staleTime: Infinity, refetchOnReconnect: false,
    queryFn: () => api<{ a: { short: string }; rows: DiffRow[] }>(`${path}/diff?a=${encodeURIComponent(version.hash)}`),
  });
  if (data) return <DiffRows rows={data.rows} split={split} headA={`Selected version ${data.a.short}`} headB="Current" />;
  return error ? <Failed retry={refetch}>Could not be loaded</Failed> : <Loading />;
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
  /** The top of the ⋯ menu, above Export. `dirty`: something on screen is not saved. */
  actions?: { label: string; run: (saved: Doc, dirty: boolean) => void }[];
  /** What an export adds for this kind of prompt. */
  exported: (saved: Doc) => Extra;
  /** Fields of the page's own, not saved until Save: whether they differ from the server's, what Save sends for them, and forgetting them. */
  fields?: { unsaved: (saved: Doc) => boolean; patch: (saved: Doc) => object; discard: () => void };
  /** A reason why a changed text may not be saved; nothing at all is written then. */
  refuse?: (text: string) => string | undefined;
  /** Beside the tags, and below them. `textChanged`: the text in the editor is not the saved one. */
  beside?: (saved: Doc) => ReactNode;
  below?: (saved: Doc, textChanged: boolean) => ReactNode;
  /** Buttons left of Save. They stay mounted over an older version, where they are not seen. */
  buttons?: (hands: Hands) => ReactNode;
  /** No "+ Note": the page has its own place for the note. */
  noNote?: boolean;
  /** Buttons left of Copy, above the text. */
  tools?: ReactNode;
  /** A column right of the editor, and below it in a narrow window. `open`: it takes its place; closed, it stays on the page out of sight. */
  side?: { open: boolean; panel: (hands: SideHands) => ReactNode };
};

export function Editor({ path, doc, sub, changed, actions, exported, fields, refuse, beside, below, buttons, noNote, tools, side }: Props) {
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

  // What is on screen: the editor, an older version, or that version compared with the current text
  const [view, setView] = useState<{ old: Old; compare: boolean }>(), [versionsOpen, setVersionsOpen] = useState(false);
  const [split, setSplit] = useState(() => splitChosen ?? !matchMedia("(max-width: 639px)").matches);
  const wanted = useRef(0), asking = useRef(false), popup = useRef<HTMLDivElement>(null);   // wanted: a slow answer must not replace a later pick
  const [ask, question] = useConfirm();

  // A text handed over from Collections for this prompt: taken once, when the prompt is on screen, as an unsaved draft
  useEffect(() => {
    const d = takeDraft(doc.id);
    if (!d) return;
    edit({ text: d.text });
    setMessage(d.message);
    setStatus(`Loaded from ${d.from}. Review it, then press Save.`);
    toText();
  }, []);

  const unsaved = () => { const c = changes(now.current, stored.current); return c.text || Object.keys(c.patch).length > 0 || !!fields?.unsaved(stored.current); };
  useTail([{ label: saved.title }]);
  useLeave({ dirty: unsaved, discard: () => { edit(draftOf(stored.current)); fields?.discard(); } });

  const toEditor = () => { wanted.current++; setView(undefined); };
  const pick = async (v: Version, current: boolean) => {
    const mine = ++wanted.current;
    setVersionsOpen(false);
    if (current) { setView(undefined); return; }
    try {
      const old = await api<Old>(`${path}/revisions/${encodeURIComponent(v.hash)}`);
      if (mine === wanted.current) setView({ old, compare: false });
    } catch {
      if (mine === wanted.current) toast({ kind: "failed", message: "Couldn't load this version" });   // R4
    }
  };
  const remove = (v: Version) => {
    asking.current = true;   // the version menu stays open under the question
    ask({
      title: "Delete version", message: "Delete this version for good? The current text is not affected.", confirm: "Delete",
      run: async () => {
        try {
          const { revisions } = await api<Doc>(`${path}/revisions/${encodeURIComponent(v.hash)}`, { method: "DELETE" });
          keep({ ...stored.current, revisions });   // only the list: title, tags and text on screen may hold unsaved edits
          wanted.current++;
          setView((shown) => (shown?.old.hash === v.hash ? undefined : shown));
          changed();
          toast({ message: "Version deleted." });
        } catch {
          toast({ kind: "failed", message: "Could not delete this version." });
        }
        return popup.current;
      },
      gone: () => { asking.current = false; },
    });
  };
  const restore = (old: Old) => {
    const load = () => {
      edit({ text: old.text });
      setMessage(`Restore ${old.short}`);
      setStatus("Loaded into the editor. Save to make it a new version.");
      toEditor();
    };
    if (now.current.text === stored.current.text) { load(); toText(); return; }   // R6: unsaved words are asked about first
    let yes = false;
    ask({
      title: "Unsaved changes", message: "Your unsaved changes to the text will be replaced by this version.", confirm: "Replace",
      run: async () => { yes = true; load(); return null; },
      gone: () => { if (yes) toText(); },
    });
  };

  const onScreen = view?.old.text ?? draft.text;
  const download = async (format: Format) => {
    const d = stored.current, typed = now.current;
    const content = { id: d.id, title: typed.title.trim() || d.title, text: onScreen, tags: parseTags(typed.tags), note: typed.note, starred, version: view?.old.short ?? d.revisions[0]?.short ?? "original" };
    try {
      toast({ message: await saveFile(fileName(d.title, format), exportBody(format, content, exported(d)), format) });
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast({ kind: "failed", message: "Could not export this prompt." });   // closing the Save dialog is not an error
    }
  };

  const write = async (note: string) => {
    if (saving.current) return;
    saving.current = true;
    setStatus("Saving…");
    try {
      const sent = now.current, c = changes(sent, stored.current), versioned = c.text, patch = { ...c.patch, ...fields?.patch(stored.current) };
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
    const no = refuse?.(now.current.text);
    if (no) { setStatus(no); text.current?.focus(); return; }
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
  // Always on the page, out of sight over an older version: a dialog of theirs can then be opened from ⌘K there too. Their keys press
  // only a button that can be seen.
  const own = buttons?.({
    saved, say: setStatus, toText,
    wrote: (meta) => {
      keep({ ...stored.current, meta: { ...stored.current.meta, ...meta } });
      if (meta.note !== undefined) edit({ note: meta.note });
    },
  });
  const apply = (words: string, note: string, from: string) => {
    edit({ text: words });
    setMessage(note);
    setStatus(`Loaded from ${from}. Review it, then press Save.`);
    toEditor();
    toText();
  };
  return (
    // Always the same two boxes, so that opening the column never builds the editor anew. Without it they take no part in the layout.
    <div className={cn("contents", side?.open && "min-[1101px]:grid min-[1101px]:min-h-full min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(340px,440px)]")}>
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
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <label className="grid min-w-0 flex-[1_1_20rem] gap-1.5 sm:max-w-160">
            <span className="font-medium text-sm">Tags (comma separated)</span>
            <InputGroup>
              <InputGroupInput data-tags="" placeholder="Add tags, separated by commas" value={draft.tags} onChange={(e) => edit({ tags: e.target.value })} />
              <InputGroupAddon align="inline-end"><Kbd aria-hidden="true">{tagsKey}</Kbd></InputGroupAddon>
            </InputGroup>
          </label>
          {beside?.(saved)}
        </div>
        {below?.(saved, !view && versioned)}
      </header>
      <section aria-label="Prompt" className="panel flex min-w-0 flex-col gap-3 p-4">
        {view?.compare ? (
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="me-auto font-semibold">Compare to current</h2>
            <SegmentedControl size="sm" role="group" aria-label="Layout" className="max-sm:order-last">   {/* narrow: the close button stays beside the title */}
              {([["Split", true], ["Unified", false]] as const).map(([name, value]) => (
                <SegmentedControlItem key={name} className="sm:text-[13px]" aria-pressed={split === value} data-pressed={split === value ? "" : undefined} onClick={() => { splitChosen = value; setSplit(value); }}>
                  {name}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
            {tools}
            <Button size="icon" variant="ghost" aria-label="Close compare" title="Close" onClick={toEditor}><XIcon /></Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <VersionMenu
              versions={saved.revisions} captured={saved.ts} shown={view?.old.short} popup={popup}
              open={versionsOpen} onOpenChange={(open) => { if (open || !asking.current) setVersionsOpen(open); }}
              pick={pick} remove={remove}
            />
            <div className="ms-auto flex gap-2 pointer-coarse:gap-4">
              {tools}
              <CopyButton text={onScreen} name="Copy prompt" />
              <Menu modal={false}>
                <MenuTrigger aria-label="More actions" title="More" render={<Button size="icon-sm" variant="outline" />}><EllipsisIcon /></MenuTrigger>
                <MenuPopup align="end" className="min-w-55">
                  {!!actions?.length && (
                    <MenuGroup>
                      <MenuGroupLabel>Actions</MenuGroupLabel>
                      {actions.map((a) => <MenuItem key={a.label} className="cursor-pointer px-2.5" onClick={() => a.run(stored.current, unsaved())}>{a.label}</MenuItem>)}
                    </MenuGroup>
                  )}
                  <MenuGroup>
                    <MenuGroupLabel>Export</MenuGroupLabel>
                    {(Object.keys(FORMATS) as Format[]).map((f) => <MenuItem key={f} className="cursor-pointer px-2.5" onClick={() => download(f)}>{FORMATS[f].label} ({FORMATS[f].ext})</MenuItem>)}
                  </MenuGroup>
                </MenuPopup>
              </Menu>
            </div>
          </div>
        )}
        {view && !view.compare && <p className="hint">Viewing an older version. Nothing changes until you edit it as a new version.</p>}
        <div className={cn("relative flex-1", view && !view.compare ? "min-h-28" : "min-h-36")}>   {/* the line above an older version takes its room from the text */}
          {!view ? (
            <Textarea
              ref={text} aria-label="Prompt text" placeholder="Prompt text" spellCheck={false} value={draft.text} onChange={(e) => edit({ text: e.target.value })}
              className="absolute inset-0 grid text-base sm:text-base [&>textarea]:field-sizing-fixed [&>textarea]:h-full [&>textarea]:min-h-0 [&>textarea]:resize-none [&>textarea]:leading-[1.55]"
            />
          ) : view.compare ? (
            <div tabIndex={0} role="region" aria-label="Differences" className="absolute inset-0 overflow-auto rounded-lg border focus-visible:outline-2">
              <Compared path={path} version={view.old} split={split} />
            </div>
          ) : (
            <div tabIndex={0} role="region" aria-label="Older version" data-old="" className="absolute inset-0 overflow-auto whitespace-pre-wrap rounded-lg border bg-(--sunken) px-3 py-2.5 text-base leading-[1.55] [overflow-wrap:anywhere] focus-visible:outline-2">{view.old.text}</div>
          )}
        </div>
        {view && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p data-old-line="" className="hint num min-w-0 [overflow-wrap:anywhere]">{`${view.old.short} · ${stamp(view.old.ts)} · ${view.old.message}`}</p>
            <div className="ms-auto flex flex-wrap justify-end gap-2 pointer-coarse:gap-4">
              {!view.compare && <Button variant="outline" onClick={() => { wanted.current++; setView({ ...view, compare: true }); }}>Compare to current</Button>}
              <Button onClick={() => restore(view.old)}>Edit as new version</Button>
            </div>
          </div>
        )}
        <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2", view && "hidden")}>
          {!view && <>
            <p data-count-line="" className="hint num">{`${wordCount(draft.text)} words · ${draft.text.length} characters${versioned ? " · unsaved changes" : ""}`}</p>
            <p role="status" className="hint min-w-0 [overflow-wrap:anywhere] empty:hidden">{status}</p>
          </>}
          <div className="ms-auto flex flex-wrap justify-end gap-2 pointer-coarse:gap-4">
            {own}
            {!view && <>
              {!noNote && <Button variant="outline" data-hotkey="note" title={`Add or edit the note (${noteKey})`} onClick={() => { setNoteText(now.current.note); setNoteOpen(true); }}>
                + Note{draft.note.trim() && <><span aria-hidden="true" data-dot="" className="size-1.5 rounded-full bg-(--text)" /><span className="sr-only">, has a note</span></>}
                <Kbd aria-hidden="true">{noteKey}</Kbd>
              </Button>}
              <Button data-hotkey="save" title={`Save (${saveKey})`} onClick={save}>Save<Kbd aria-hidden="true">{saveKey}</Kbd></Button>
            </>}
          </div>
        </div>
      </section>
      {question}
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
    {side && (
      <div data-side-column="" className={cn("h-[72dvh] min-h-105 px-6 pb-4 max-sm:px-4 min-[1101px]:sticky min-[1101px]:top-0 min-[1101px]:h-[calc(100dvh-52px)] min-[1101px]:self-start min-[1101px]:py-4 min-[1101px]:pr-6 min-[1101px]:pl-0", !side.open && "hidden")}>
        {side.panel({ text: onScreen, saved, apply, toText })}
      </div>
    )}
    </div>
  );
}
