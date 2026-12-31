// One question and its answer, with the Proposed edit card when the answer holds one. Everything from a model is text.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRightToLineIcon, Trash2Icon } from "lucide-react";
import { useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { ago } from "@/lib/time";
import { CopyButton } from "@/shared/copy-button";
import { type DiffRow, DiffRows } from "@/shared/editor/compare";
import { type Exchange, isOpenProposal, shown } from "./data";

export const Asked = ({ words }: { words: string }) => <p data-asked="" className="max-w-[92%] justify-self-end whitespace-pre-wrap rounded-lg bg-(--plain) px-3 py-2 text-base leading-[1.5] [overflow-wrap:anywhere]">{words}</p>;
export const Answer = "whitespace-pre-wrap text-base leading-[1.6] [overflow-wrap:anywhere]";

/** The proposal against the text on screen, asked of the server. */
function Compared({ a, b }: { a: string; b: string }) {
  const { data, error } = useQuery({
    queryKey: ["assistant-diff", a, b], gcTime: 0, staleTime: Infinity, placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api<{ rows: DiffRow[] }>("assistant/diff", { method: "POST", body: { a, b }, signal }),
  });
  if (!data) return <p className="hint p-3">{error ? "Could not compare." : "Comparing…"}</p>;
  if (!data.rows.some((r) => r.t !== "eq" && r.t !== "gap")) return <p className="hint p-3">The same as the text on screen.</p>;
  return <div className="[&>[data-diff]]:text-sm"><DiffRows rows={data.rows} split={false} headA="" headB="" /></div>;
}

export type Actions = {
  use: (e: Exchange, selected: string) => void;
  apply: (e: Exchange) => void;
  dismiss: (e: Exchange) => void;
  remove: (e: Exchange) => void;
};

export function ExchangeView({ e, onScreen, on }: { e: Exchange; onScreen: string; on: Actions }) {
  const answer = shown(e), text = useRef<HTMLDivElement>(null), picked = useRef("");
  const open = isOpenProposal(e), status = e.proposal?.status;
  // Pressing a button may clear the selection, so it is read at the press
  const selected = () => {
    const s = getSelection(), box = text.current;
    return s && !s.isCollapsed && box && box.contains(s.anchorNode) && box.contains(s.focusNode) ? s.toString().trim() : "";
  };
  return (
    <article data-exchange={e.id} className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <Asked words={e.prompt} />
      <div ref={text} data-answer="" className={Answer}>{answer}</div>
      {e.proposal?.text && (open ? (
        <section aria-label="Proposed edit" data-proposal="open" className="overflow-hidden rounded-lg border border-(--line-strong)">
          <header className="flex items-center justify-between gap-2 border-b py-1 ps-3 pe-1">
            <strong className="font-semibold text-sm">Proposed edit</strong>
            <CopyButton text={e.proposal.text} name="Copy the proposed prompt" />
          </header>
          <div tabIndex={0} role="region" aria-label="Differences" className="max-h-70 overflow-auto"><Compared a={onScreen} b={e.proposal.text} /></div>
          <div className="flex flex-wrap gap-2 border-t p-2 pointer-coarse:gap-4">
            <Button size="sm" variant="outline" onClick={() => on.apply(e)}>Apply to editor</Button>
            <Button size="sm" variant="outline" onClick={() => on.dismiss(e)}>Dismiss</Button>
          </div>
        </section>
      ) : (
        <details data-proposal={status} className="rounded-lg border">
          <summary className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm"><Badge data-tone="plain">{status === "applied" ? "Applied" : "Dismissed"}</Badge>Proposed edit</summary>
          <pre className="max-h-50 overflow-auto whitespace-pre-wrap border-t p-3 font-sans text-sm [overflow-wrap:anywhere]">{e.proposal.text}</pre>
        </details>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <span className="small num">{`${e.model?.name || ""} · ${ago(e.ts)}`}</span>
        {e.partial && <Badge data-tone="plain">stopped</Badge>}
        {e.unsaved && <Badge data-tone="plain" title="Kept only until you leave this page.">not saved</Badge>}
        <span className="ms-auto flex gap-1 pointer-coarse:gap-3.5">
          {!open && !!answer && (
            <Button size="icon-sm" variant="ghost" aria-label="Use as prompt" title="Use as prompt: load the prompt from this answer into the editor (the quoted or code-block part, without the chat around it). Select text first to load exactly that."
              onPointerDown={() => { picked.current = selected(); }}
              onClick={() => { const words = picked.current || selected(); picked.current = ""; on.use(e, words); }}>
              <ArrowRightToLineIcon />
            </Button>
          )}
          <CopyButton text={answer} name="Copy answer" className="border-transparent bg-transparent" />
          <Button size="icon-sm" variant="ghost" aria-label="Delete this exchange" title="Delete this exchange" onClick={() => on.remove(e)}><Trash2Icon /></Button>
        </span>
      </div>
    </article>
  );
}
