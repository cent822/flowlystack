// One answer: its text with the source numbers as buttons, the Proposed edit card when the model wrote a <<<PROMPT block, and what sits under
// it. Everything from a model or a document is text. Nothing here saves a prompt: a text goes to an editor as an unsaved draft.
import { useQuery } from "@tanstack/react-query";
import { ArrowRightToLineIcon } from "lucide-react";
import { Fragment, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api";
import { sendDraft } from "@/lib/handoff";
import { go } from "@/lib/leave";
import { BLOCK, extractPrompt, shown, tidy } from "@/pages/studio/assistant/data";
import { Answer as TEXT } from "@/pages/studio/assistant/exchange";
import { CopyButton } from "@/shared/copy-button";
import { type DiffRow, DiffRows } from "@/shared/editor/compare";
import { plural } from "../data";
import * as store from "./store";

const CITE = /\[(\d{1,2})\]/;
const chip = "mx-px inline-grid h-5 min-w-5 cursor-pointer place-items-center rounded-full border bg-[color-mix(in_srgb,var(--mark)_14%,transparent)] px-1 align-baseline font-medium text-(--link) text-[11px] leading-none pointer-coarse:h-7 pointer-coarse:min-w-7 hover:border-(--line-strong) focus-visible:outline-2";

/** The words of an answer. While it is being written, as they come (the block of a proposal only as "Writing a proposed edit…"); once it is
 *  written, a number the search sent is a button that shows that passage, and any other stays as it was written. */
export function Words({ t, live, cite }: { t: store.Turn; live: boolean; cite: (n: number) => void }) {
  if (live) {
    const writing = BLOCK.exec(t.response);
    return <>{writing ? tidy(t.response.slice(0, writing.index)) : t.response}{writing && <span className="hint mt-2 block animate-pulse">Writing a proposed edit…</span>}</>;
  }
  const known = new Set((t.sources?.passages ?? []).filter((p) => p.cite).map((p) => p.cite));
  return (
    <>{shown(t).split(new RegExp(CITE, "g")).map((x, i) => (i % 2 === 0 ? x
      : known.has(+x) ? <button key={i} type="button" data-cite={x} aria-label={`Show source ${x}`} title={`Show source ${x}`} className={chip} onClick={() => cite(+x)}>{x}</button>
      : <Fragment key={i}>[{x}]</Fragment>))}</>
  );
}

const first = (t: store.Turn) => { const f = t.prompt.split("\n")[0].trim(); return f.length > 60 ? f.slice(0, 57) + "…" : f; };
/** The first of your own prompts that the answer cited: what the proposal is compared with, and what "Open … with this text" opens. */
const targetOf = (t: store.Turn) => (t.sources?.passages ?? []).find((p) => p.cite && (p.source === "library" || p.source === "studio")) ?? null;
const pathOf = (p: store.Passage) => `${p.source === "studio" ? "studio" : "prompts"}/${encodeURIComponent(p.ref)}`;
const hrefOf = (p: store.Passage) => `#/${pathOf(p)}`;

/** The proposal against the current text of the prompt it came from. */
function Compared({ target, text }: { target: store.Passage; text: string }) {
  const { data, isError } = useQuery({
    queryKey: ["collection-compare", target.source, target.ref, text], gcTime: 0, staleTime: Infinity, retry: false,
    queryFn: async ({ signal }) => {
      const now = await api<{ text: string }>(pathOf(target), { signal });
      return (await api<{ rows: DiffRow[] }>("assistant/diff", { method: "POST", body: { a: now.text, b: text }, signal })).rows;
    },
  });
  if (isError) return <pre className="whitespace-pre-wrap p-3 font-sans text-sm [overflow-wrap:anywhere]">{text}</pre>;
  if (!data) return <p className="hint p-3">Comparing…</p>;
  if (!data.some((r) => r.t !== "eq" && r.t !== "gap")) return <p className="hint p-3">The same as the current text of this prompt.</p>;
  return <div className="[&>[data-diff]]:text-sm"><DiffRows rows={data} split={false} headA="" headB="" /></div>;
}

const WORD = { applied: "Used", dismissed: "Dismissed" } as const;

function Card({ cid, t }: { cid: string; t: store.Turn }) {
  const p = t.proposal!, status = p.status || "open", target = targetOf(t), [note, setNote] = useState("");
  if (status !== "open") {
    return (
      <details data-proposal={status} className="rounded-lg border">
        <summary className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm"><Badge data-tone="plain">{WORD[status]}</Badge>Proposed edit</summary>
        <pre className="max-h-50 overflow-auto whitespace-pre-wrap border-t p-3 font-sans text-sm [overflow-wrap:anywhere]">{p.text}</pre>
      </details>
    );
  }
  const hand = (to: string, where: string, draft: { title?: string; message?: string }) => {
    if (!sendDraft(to, { text: p.text, ...draft })) { setNote("Could not hand the text over: this browser keeps nothing for the next page."); return; }
    store.choose(cid, t.key, "applied");   // as soon as the text is handed over, even if the draft is discarded (Q3)
    go(where);
  };
  const open = async () => {   // S6-R23: a prompt that is gone says so here, and the card stays as it is
    setNote("");
    try { await api(pathOf(target!)); }
    catch (e) { setNote(e instanceof ApiError && e.status === 404 ? `“${target!.name}” no longer exists. You can still use the text as a new prompt.` : `Could not open “${target!.name}”. Try again.`); return; }
    hand(target!.ref, hrefOf(target!), { message: "Collections: " + (first(t) || "proposed edit") });
  };
  const name = target && (target.name.length > 28 ? target.name.slice(0, 27) + "…" : target.name);
  return (
    <section aria-label="Proposed edit" data-proposal="open" className="overflow-hidden rounded-lg border border-(--line-strong)">
      <header className="flex items-center justify-between gap-2 border-b py-1 ps-3 pe-1">
        <strong className="min-w-0 truncate font-semibold text-sm">Proposed edit{target ? ` · ${target.name}` : ""}</strong>
        <CopyButton text={p.text} name="Copy the proposed prompt" />
      </header>
      <div tabIndex={0} role="region" aria-label="Differences" className="max-h-70 overflow-auto">
        {target ? <Compared target={target} text={p.text} /> : <pre className="whitespace-pre-wrap p-3 font-sans text-sm [overflow-wrap:anywhere]">{p.text}</pre>}
      </div>
      {note && <p role="status" data-note="" className="hint border-t px-3 py-2">{note}</p>}
      <div className="flex flex-wrap gap-2 border-t p-2 pointer-coarse:gap-4">
        {target && <Button size="sm" variant="outline" onClick={open}>Open “{name}” with this text</Button>}
        <Button size="sm" variant="outline" onClick={() => hand("new", "#/studio/new", { title: first(t) })}>Use as new prompt</Button>
        <Button size="sm" variant="outline" onClick={() => store.choose(cid, t.key, "dismissed")}>Dismiss</Button>
      </div>
    </section>
  );
}

const asked = (box: HTMLElement | null) => {
  const s = getSelection();
  return s && !s.isCollapsed && box && box.contains(s.anchorNode) && box.contains(s.focusNode) ? s.toString().trim() : "";
};

/** One question and its answer. `choose`: this answer's sources are wanted (a number, or "n sources"); `n` is the number to light. */
export function TurnView({ cid, t, live, choose }: { cid: string; t: store.Turn; live: boolean; choose: (key: number, n?: number) => void }) {
  const text = useRef<HTMLDivElement>(null), picked = useRef("");
  const n = t.sources?.passages.length ?? 0, words = shown(t);
  const use = () => {   // the selected part, else the prompt inside the answer; Back returns here
    const part = picked.current || asked(text.current);
    picked.current = "";
    const body = part || extractPrompt(words);
    if (body && sendDraft("new", { text: body })) go("#/studio/new");
  };
  return (
    <article data-turn="" className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <p data-asked="" className="max-w-[92%] justify-self-end whitespace-pre-wrap rounded-lg bg-(--plain) px-3 py-2 text-base leading-[1.5] [overflow-wrap:anywhere]">{t.prompt}</p>
      {t.error ? <p data-answer="" className={`${TEXT} text-(--bad)`}>{t.error}</p>
        : t.response ? <div ref={text} data-answer="" className={TEXT}><Words t={t} live={live} cite={(x) => choose(t.key, x)} /></div>
        : live && <p className="hint italic">Thinking…</p>}
      {!live && !!t.response && t.proposal?.text && <Card cid={cid} t={t} />}
      {!live && !!t.response && (
        <div className="flex flex-wrap items-center gap-2">
          <CopyButton text={t.response} name="Copy answer" />
          {!!words.trim() && !t.proposal?.text && (
            <Button size="icon-sm" variant="outline" aria-label="Use as prompt" title="Use as prompt: open the answer (or the part you selected) as a new Studio draft. Nothing is saved until you press Save."
              onPointerDown={() => { picked.current = asked(text.current); }} onClick={use}>
              <ArrowRightToLineIcon />
            </Button>
          )}
          {!!n && <Button size="sm" variant="outline" data-show-sources="" onClick={() => choose(t.key)}>{plural(n, "source")}</Button>}
          {t.partial && <Badge data-tone="plain">stopped</Badge>}
        </div>
      )}
    </article>
  );
}
