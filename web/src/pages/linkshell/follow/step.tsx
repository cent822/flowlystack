// The step shown in Follow: its head (place, title, agent, state, what it waits for), the prompt exactly as Copy will paste it (the server's text, never built here), what goes with it, the
// unsaved-edits line (L9-R13), the prompt note, Next up, and the footer (Show on canvas, Skip, Copy prompt, Mark done / Reopen). Colours are roles; nothing here sends text anywhere but the clipboard.
import { CheckIcon, CopyIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { useHotkeyLabel } from "@/lib/hotkeys";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { copyText } from "@/shared/copy-button";
import { STATUS_LABEL } from "../canvas/cards";
import { statuses } from "../canvas/geometry";
import { MAX_NOTE } from "../canvas/panel-edit.ts";
import { type Store, useStore } from "../canvas/store";
import type { Block } from "../canvas/types";
import { contextKey, finished, goesWith, nextUp, waitsFor } from "./follow-edit.ts";
import { StatusDot } from "./rail";

const chip = "inline-flex h-5 max-w-full shrink-0 items-center gap-1 rounded-md bg-(--plain) px-1.5 font-medium text-(--soft) text-[12px] leading-none";
const label = "font-semibold text-(--soft) text-[13px]";

/** The server's text for a step (`GET .../blocks/<id>/copy`), asked for after the graph is flushed, and again when what it is made of changes (never on a note or a status). */
function usePrompt(store: Store, id: string, key: string, textsRev: number) {
  const [got, setGot] = useState<{ id: string; text: string; failed: boolean } | null>(null);
  useEffect(() => {
    let off = false;
    void (async () => {
      await store.saver.flush();
      try { const r = await api<{ text: string }>(`linkshell/${encodeURIComponent(store.id)}/blocks/${encodeURIComponent(id)}/copy`); if (!off) setGot({ id, text: r.text, failed: false }); }
      catch { if (!off) setGot({ id, text: "", failed: true }); }
    })();
    return () => { off = true; };
  }, [store, id, key, textsRev]);
  return got && got.id === id ? got : null;
}

/** The prompt note: saved about 400 ms after typing and when the box is left, as a change that is not a step of history (`touch`). The box is never rebuilt under the cursor. */
function NoteBox({ store, b, disabled }: { store: Store; b: Block; disabled: boolean }) {
  const [value, setValue] = useState(b.note ?? ""), box = useRef<HTMLTextAreaElement>(null), timer = useRef(0), pending = useRef<string | null>(null);
  const send = () => {
    clearTimeout(timer.current); timer.current = 0;
    if (pending.current === null) return;
    const v = pending.current; pending.current = null;
    store.touch(b.id, { note: v });
  };
  useEffect(() => { if (pending.current === null && document.activeElement !== box.current) setValue(b.note ?? ""); }, [b.note]);   // a change from outside (another view of the plan)
  useEffect(() => {
    const hide = () => { if (document.visibilityState === "hidden") send(); };
    addEventListener("pagehide", send); document.addEventListener("visibilitychange", hide);
    return () => { removeEventListener("pagehide", send); document.removeEventListener("visibilitychange", hide); send(); };   // the step changes or Follow closes: what is typed goes in
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Textarea
      ref={box} data-follow-note="" id="follow-note" rows={3} spellCheck={false} disabled={disabled} maxLength={MAX_NOTE} value={value} placeholder="What happened, what to change next time" className="[&>textarea]:min-h-20 [&>textarea]:text-[15px]"
      onChange={(e) => { setValue(e.target.value); pending.current = e.target.value; clearTimeout(timer.current); timer.current = window.setTimeout(send, 400); }} onBlur={send}
    />
  );
}

export type Do = { done: (b: Block) => void; skip: (b: Block) => void; reopen: (b: Block) => void; brief: () => void; show: (b: Block) => void; pick: (id: string) => void; said: (s: string) => void };

export function Step({ store, b, n, total, frame, act }: { store: Store; b: Block; n: number; total: number; frame: string; act: Do }) {
  const { plan, locked, textsRev } = useStore(store), copyKey = useHotkeyLabel("lscopy"), doneKey = useHotkeyLabel("lsdone");
  const st = statuses(plan), status = st.get(b.id) ?? "todo", wait = status === "todo" ? waitsFor(plan, b) : [], along = goesWith(plan, b), up = nextUp(plan, b.id), unsaved = store.dirty(b.id);
  const prompt = usePrompt(store, b.id, contextKey(plan, b.id), textsRev), [copied, setCopied] = useState(false), tick = useRef(0);
  useEffect(() => () => clearTimeout(tick.current), []);
  const copy = async (button: HTMLElement) => {
    await store.saver.flush();   // the Context switches are part of the graph, which autosaves a moment after a change: copy what is on screen
    try {
      const r = await api<{ text: string }>(`linkshell/${encodeURIComponent(store.id)}/blocks/${encodeURIComponent(b.id)}/copy`);
      if (!(await copyText(r.text, button))) return void toast({ message: "Could not copy. Select the text and copy it by hand.", kind: "failed", ms: 4000 });
      setCopied(true); clearTimeout(tick.current); tick.current = window.setTimeout(() => setCopied(false), 1500);
      act.said("Copied");
    } catch (e) { toast({ message: "Could not build the prompt: " + (e instanceof Error ? e.message : "the server did not answer."), kind: "failed", ms: 4000 }); }
  };
  const shownText = prompt ? (prompt.failed ? "Could not load the prompt." : prompt.text || "(This prompt has no text yet.)") : "Loading…";
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto" data-follow-scroll="">
        <div className="mx-auto grid max-w-3xl gap-5 p-5 max-sm:p-4">
          {locked && <p role="status" data-follow-locked="" className="rounded-md border bg-(--warn-bg) px-3 py-2 font-medium text-(--warn) text-sm">This project changed in another tab or window. Reload this page to keep working. Copy still works.</p>}
          <header className="grid gap-1.5">
            <p className="hint num">Prompt {n} of {total}{frame ? ` · ${frame}` : ""}</p>
            <h2 data-follow-title="" className="font-semibold text-[22px] leading-[1.25] [overflow-wrap:anywhere]">{b.title}</h2>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <span className={chip}>{b.agent || "claude"}</span>
              <span data-follow-state={status} className="inline-flex items-center gap-1.5 font-medium text-[14px]"><StatusDot status={status} />{STATUS_LABEL[status]}</span>
              {wait.length > 0 && <span className="hint">waits for {wait.map((x) => x.title).join(", ")}</span>}
              {wait.some((x) => x.type === "start") && <Button size="xs" variant="outline" data-follow-brief="" disabled={locked} title="The Brief is not a prompt: mark it done to start the plan" onClick={act.brief}>Mark Brief done</Button>}
            </div>
          </header>
          <section aria-labelledby="follow-prompt" className="grid gap-1.5">
            <h3 id="follow-prompt" className={label}>{along.length ? "What Copy puts on the clipboard" : "Prompt"}</h3>
            <pre data-follow-text="" tabIndex={0} aria-labelledby="follow-prompt" className={cn("max-h-[50vh] overflow-auto whitespace-pre-wrap rounded-lg border bg-(--sunken) p-3 font-sans text-[15px] leading-[1.55] [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:-outline-offset-1", !prompt || prompt.failed || !prompt.text ? "text-(--soft)" : "")}>{shownText}</pre>
            {along.length > 0 && <p data-follow-along="" className="flex flex-wrap items-center gap-1.5"><span className="hint">Goes with it:</span>{along.map((s) => <span key={s.id} className={chip}>{s.title}</span>)}</p>}
            {unsaved && <p data-follow-unsaved="" className="hint">This prompt has unsaved edits in the panel. Copy uses the saved text.</p>}
          </section>
          <section className="grid gap-1.5">
            <label htmlFor="follow-note" className={label}>Prompt note</label>
            <NoteBox key={b.id} store={store} b={b} disabled={locked} />
          </section>
          {up.length > 0 && (
            <section aria-labelledby="follow-next" className="grid gap-1.5">
              <h3 id="follow-next" className={label}>Next up</h3>
              <div className="flex flex-wrap gap-2">
                {up.map((x) => { const s = st.get(x.id) ?? "todo"; return (
                  <button key={x.id} type="button" data-next={x.id} onClick={() => act.pick(x.id)} className="inline-flex max-w-full cursor-pointer items-center gap-2 rounded-lg border bg-(--card) px-2.5 py-1.5 text-[14px] hover:bg-(--hover) focus-visible:outline-2">
                    <StatusDot status={s} /><span className="truncate">{x.title}</span><span className="sr-only">{STATUS_LABEL[s]}</span>
                  </button>
                ); })}
              </div>
            </section>
          )}
        </div>
      </div>
      <footer data-follow-foot="" className="flex flex-wrap items-center justify-between gap-2 border-t bg-(--card) px-4 py-2.5 max-sm:px-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" data-follow-show="" title="Select this block on the canvas" onClick={() => act.show(b)}>Show on canvas</Button>
          {!finished(b.status) && <Button size="sm" variant="outline" data-follow-skip="" disabled={locked} title="Skip this prompt and move on" onClick={() => act.skip(b)}>Skip</Button>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" data-follow-copy="" data-hotkey="lscopy" title={`Copy the prompt with its context (${copyKey})`} onClick={(e) => void copy(e.currentTarget)}>
            {copied ? <CheckIcon className="text-(--ok)" /> : <CopyIcon />}<span>{copied ? "Copied" : "Copy prompt"}</span><Kbd aria-hidden="true">{copyKey}</Kbd>
          </Button>
          {finished(b.status)
            ? <Button size="sm" data-follow-reopen="" data-hotkey="lsdone" disabled={locked} title={`Reopen this prompt (${doneKey})`} onClick={() => act.reopen(b)}>Reopen<Kbd aria-hidden="true">{doneKey}</Kbd></Button>
            : <Button size="sm" data-follow-done="" data-hotkey="lsdone" disabled={locked} title={`Mark this prompt done (${doneKey})`} onClick={() => act.done(b)}><CheckIcon /><span>Mark done</span><Kbd aria-hidden="true">{doneKey}</Kbd></Button>}
        </div>
      </footer>
    </>
  );
}
