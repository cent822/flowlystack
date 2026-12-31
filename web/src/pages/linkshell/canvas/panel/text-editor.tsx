// The text of a Prompt, Spec or Brief in the panel: the field with its count, the versions (a menu, an older version read-only, Compare to current, "Edit as new version", delete one), Expand, Save with
// "Describe what changed", Copy, Save to Studio and From Studio. The text of a block is changed only by Save. What is typed is a draft, kept in the store per block while the panel moves to another block;
// a graph save never carries text, a text save never carries the graph (the block must be on the server first: the saver is flushed before).
import { Maximize2Icon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { go } from "@/lib/leave";
import { toast } from "@/lib/toast";
import { useConfirm } from "@/shared/confirm";
import { copyText } from "@/shared/copy-button";
import { DiffRows, type DiffRow } from "@/shared/editor/compare";
import { type Version, VersionMenu } from "@/shared/editor/versions";
import { FormDialog } from "@/shared/form-dialog";
import type { Actions } from "../actions";
import { type Revision, countLine, toVersion } from "../panel-edit.ts";
import { type Store, useStore } from "../store";
import type { Block } from "../types";

const stamp = (ts: number) => new Date(ts * 1000).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
const why = (e: unknown) => (e instanceof Error ? e.message : "the server did not answer.");
const HOLD = { prompt: "Write the prompt.", spec: "Write the spec: rules, tokens, constraints", start: "What are you building, and for whom?" } as Record<string, string>;
export const LABEL = { prompt: "Prompt", spec: "Spec", reference: "Reference", start: "Brief", note: "Note" } as const;
type Old = { id: string; short: string; text: string; message: string; ts: number };
type Shown = { old: Old; compare: boolean; rows?: DiffRow[] } | null;

export function useTextEditor(store: Store, b: Block, actions: Actions | null) {
  const { textsRev, draftsRev, locked } = useStore(store);
  const id = b.id, versioned = b.type === "prompt" || b.type === "spec", base = `linkshell/${encodeURIComponent(store.id)}/blocks/${encodeURIComponent(id)}`;
  const saved = store.texts[id] ?? "";
  const [value, setValue] = useState(() => store.drafts[id] ?? saved);
  const [versions, setVersions] = useState<Revision[] | null>(null), [shown, setShown] = useState<Shown>(null), [menu, setMenu] = useState(false);
  const [asking, setAsking] = useState(false), [message, setMessage] = useState(""), [wide, setWide] = useState<string | null>(null), [copied, setCopied] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null), saving = useRef(false), popup = useRef<HTMLDivElement>(null), tick = useRef(0);
  const [ask, question] = useConfirm();
  const dirty = value !== saved;
  const say = store.panelSay;

  useEffect(() => { setValue(store.drafts[id] ?? store.texts[id] ?? ""); }, [draftsRev, textsRev, id, store]);   // a text arrived from outside the field: a load from Studio, a save
  useEffect(() => () => clearTimeout(tick.current), []);
  const load = async () => {
    if (!versioned) return;
    await store.saver.flush();   // a block added a moment ago is on the server before its versions are asked for (a 404 would be a console error)
    try { setVersions((await api<{ revisions: Revision[] }>(base + "/revisions")).revisions); } catch { setVersions([]); }
  };
  useEffect(() => { void load(); }, [id, textsRev]);   // eslint-disable-line react-hooks/exhaustive-deps

  const type = (v: string) => { setValue(v); store.setDraft(id, v); say(""); };
  const focus = () => requestAnimationFrame(() => field.current?.focus());

  const pick = async (v: Version, current: boolean) => {
    setMenu(false);
    if (current) { setShown(null); return; }
    try { const old = await api<Old>(`${base}/revisions/${encodeURIComponent(v.hash)}`); setShown({ old: { ...old, short: v.short }, compare: false }); }
    catch (e) { toast({ message: "Could not open that version: " + why(e), kind: "failed", ms: 4000 }); }
  };
  const compare = async () => {
    if (!shown) return;
    const old = shown.old;
    setShown({ old, compare: true });
    try { const r = await api<{ rows: DiffRow[] }>(`${base}/diff?a=${encodeURIComponent(old.id)}`); setShown((s) => (s && s.old.id === old.id ? { ...s, rows: r.rows } : s)); }
    catch { setShown((s) => (s && s.old.id === old.id ? { ...s, rows: [] } : s)); }
  };
  const asNew = () => {
    if (!shown) return;
    const old = shown.old;
    type(old.text); setMessage(`Restore ${old.short}`); setShown(null);
    say("Loaded into the editor. Save to make it a new version.");
    focus();
  };
  const remove = (v: Version) => {
    setMenu(false);
    ask({
      title: "Delete version", message: "Delete this version for good? The current text is not affected.", confirm: "Delete",
      run: async () => {
        try {
          await api(`${base}/revisions/${encodeURIComponent(v.hash)}`, { method: "DELETE" });
          setShown((s) => (s?.old.id === v.hash ? null : s)); await load(); toast({ message: "Version deleted." });
        } catch { toast({ message: "Could not delete this version.", kind: "failed", ms: 4000 }); }
      },
    });
  };

  const write = async (note: string) => {
    if (saving.current) return;
    saving.current = true;
    const text = value;
    say("Saving…");
    try {
      await store.saver.flush();   // a block added a moment ago must exist on the server before its text can be saved
      await api(`${base}/text`, { method: "PUT", body: { text, message: note } });
      store.setText(id, text); setMessage("");
      say((versioned ? "Saved as a new version" : "Saved") + (store.get().locked ? ". The plan changed in another window: reload to keep editing it." : ""));
    } catch (e) { say("Could not save: " + why(e)); } finally { saving.current = false; }
  };
  const save = () => {
    if (saving.current || shown) return;
    if (!dirty) return say("No changes to save");
    if (versioned) setAsking(true); else void write("");
  };
  const copy = async (button: HTMLElement) => {
    const was = dirty;
    await store.saver.flush();   // the Context switches are part of the graph, which autosaves a moment after a change: copy what is on screen
    try {
      const r = await api<{ text: string }>(`${base}/copy`);
      if (!(await copyText(r.text, button))) return void toast({ message: "Could not copy. Select the text and copy it by hand.", kind: "failed", ms: 4000 });
      setCopied(true); clearTimeout(tick.current); tick.current = window.setTimeout(() => setCopied(false), 1500);
      say(was ? "Copied the saved text. Unsaved edits are not included." : "Copied");
    } catch (e) { toast({ message: "Could not build the prompt: " + why(e), kind: "failed", ms: 4000 }); }
  };
  const toStudio = async () => {
    if (dirty) return say("Save the text first, then save it to Studio.");
    if (!saved.trim()) return say("Write some text first.");
    try {
      await store.saver.flush();
      const d = await api<{ id: string }>(`${base}/to-studio`, { method: "POST", body: {} });
      toast({ message: "Saved to Prompt Studio.", action: "Open", onAction: () => { void go("#/studio/" + d.id); }, ms: 6000 });
    } catch (e) { toast({ message: "Could not save to Studio: " + why(e), kind: "failed", ms: 4000 }); }
  };
  const fromStudio = () => {
    const open = () => store.picker({ kind: "block", id });
    if (!dirty) return open();
    let yes = false;
    ask({ title: "Replace your edits?", message: "The editor has unsaved changes. Loading a Studio prompt puts its text in their place (still unsaved, until you press Save).", confirm: "Load", run: async () => { yes = true; }, gone: () => { if (yes) open(); } });
  };
  return { id, versioned, value, dirty, saved, versions, shown, setShown, menu, setMenu, asking, setAsking, message, wide, setWide, copied, field, popup, question, locked, actions, type, pick, compare, asNew, remove, write, save, copy, toStudio, fromStudio, focus };
}
export type Ed = ReturnType<typeof useTextEditor>;

/** The editor itself: the bar (versions, Expand), the field, an older version or a compare, the count. */
export function TextEditor({ b, ed }: { b: Block; ed: Ed }) {
  const { shown, versions, versioned } = ed, versionList = (versions ?? []).map(toVersion);
  const bar = shown?.compare
    ? <><strong className="me-auto font-semibold text-[14px]">Compare to current</strong><Button size="icon-sm" variant="ghost" aria-label="Close compare" title="Close" onClick={() => ed.setShown({ old: shown.old, compare: false })}><XIcon /></Button></>
    : <>
      {versioned && versionList.length
        ? <VersionMenu versions={versionList} captured={0} shown={shown?.old.short} open={ed.menu} onOpenChange={ed.setMenu} pick={ed.pick} remove={ed.remove} popup={ed.popup} />
        : <span className="hint">{versioned ? "Not saved yet" : "Current text"}</span>}
      {!shown && <Button size="icon-sm" variant="ghost" className="ms-auto" aria-label="Write in a bigger window" title="Write in a bigger window" onClick={() => ed.setWide(ed.value)}><Maximize2Icon /></Button>}
    </>;
  return (
    <section className="flex min-h-60 shrink-0 flex-1 flex-col gap-2" data-editor="" aria-label={`${LABEL[b.type]} text`}>
      <div className="flex min-h-8 items-center gap-2">{bar}</div>
      {shown?.compare ? (
        <div data-compare="" className="max-h-96 min-h-24 flex-1 overflow-auto rounded-lg border bg-(--sunken) py-1">
          {shown.rows ? <DiffRows rows={shown.rows} split={false} headA="" headB="" /> : <p className="hint px-3 py-2">Loading…</p>}
        </div>
      ) : shown ? (
        <>
          <p className="hint" data-old-banner="">Viewing an older version. Nothing changes until you edit it as a new version.</p>
          <pre data-old-text="" className="max-h-96 min-h-24 flex-1 overflow-auto whitespace-pre-wrap rounded-lg border bg-(--sunken) px-3 py-2 text-sm [overflow-wrap:anywhere]">{shown.old.text}</pre>
          <div className="flex flex-wrap items-center gap-2"><span className="hint num me-auto">{shown.old.short} · {stamp(shown.old.ts)}</span>
            <Button size="sm" variant="outline" onClick={() => void ed.compare()}>Compare to current</Button><Button size="sm" variant="outline" data-as-new="" onClick={ed.asNew}>Edit as new version</Button></div>
        </>
      ) : (
        <>
          <Textarea ref={ed.field} data-text="" aria-label={`${LABEL[b.type]} text`} spellCheck={false} placeholder={HOLD[b.type]} value={ed.value} onChange={(e) => ed.type(e.target.value)} className="min-h-40 flex-1 [&>textarea]:min-h-40 [&>textarea]:text-sm [&>textarea]:leading-[1.55]" />
          <p data-count="" className="hint num">{countLine(ed.value, ed.dirty)}</p>
        </>
      )}
      {b.derived_from?.store === "studio" && !shown && <p className="hint">Loaded from <a className="underline" href={`#/studio/${encodeURIComponent(b.derived_from.id)}`}>a Studio prompt</a>.</p>}
    </section>
  );
}

/** The dialogs of the editor: "Describe what changed", Expand, the questions. */
export function EditorDialogs({ b, ed }: { b: Block; ed: Ed }) {
  const [typed, setTyped] = useState(ed.message), [wide, setWide] = useState(""), box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (ed.asking) setTyped(ed.message); }, [ed.asking]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ed.wide !== null) setWide(ed.wide); }, [ed.wide]);
  return (
    <>
      {ed.question}
      <FormDialog
        open={ed.asking} title="Save new version" confirm="Save" onCancel={() => { ed.setAsking(false); ed.focus(); }}
        submit={() => { ed.setAsking(false); void ed.write(typed.trim()); }}
      >
        <label className="grid gap-1.5"><span className="font-medium text-sm">Describe what changed (optional)</span>
          <Input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="What did you change and why?" autoComplete="off" /></label>
      </FormDialog>
      <FormDialog
        open={ed.wide !== null} wide title={`${LABEL[b.type]} · ${b.title || "Untitled"}`} confirm="Done" confirmKbd="⌘↵" cancel="Cancel"
        onCancel={() => { ed.setWide(null); ed.focus(); }}
        submit={() => { ed.type(wide); ed.setWide(null); ed.focus(); }}
      >
        <div className="grid gap-2">
          <Textarea ref={box} autoFocus data-wide-text="" aria-label={`${LABEL[b.type]} text`} spellCheck={false} value={wide} onChange={(e) => setWide(e.target.value)} className="[&>textarea]:h-[55dvh] [&>textarea]:min-h-48 [&>textarea]:text-sm [&>textarea]:leading-[1.55]" />
          <p className="hint num flex flex-wrap justify-between gap-2"><span>{countLine(wide, false).replace("chars", "characters")}</span><span>Done puts the text back in the panel. Press Save there to keep it as a new version.</span></p>
        </div>
      </FormDialog>
    </>
  );
}
