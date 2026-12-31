// Sources: the passages behind an answer. From 1280px a third column that narrows the thread; narrower, a drawer from the right (CossUI's Sheet,
// but not a dialog that blocks the page: a number in the thread can still be pressed while it is open). Before a question it says what is
// searched. Everything here is text, never HTML.
import { PanelRightIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetPopup } from "@/components/ui/sheet";
import { useHotkeyLabel } from "@/lib/hotkeys";
import { Failed } from "@/shared/page";
import { type Collection, type Doc, plural } from "../data";
import type { useContents } from "../documents";
import * as store from "./store";

const wide = matchMedia("(min-width: 1280px)");
/** The window is wide enough for the column. */
export const useWide = () => useSyncExternalStore((f) => { wide.addEventListener("change", f); return () => wide.removeEventListener("change", f); }, () => wide.matches);

/** The top-bar button (Chat tab only): whether Sources is open, and how many sources the chosen answer has. */
export function SourcesButton({ cid }: { cid: string }) {
  const open = store.useSide(cid), turn = store.selectedOf(store.useThread(cid)), key = useHotkeyLabel("cosources"), n = turn?.sources?.passages.length ?? 0;
  return (
    <Button variant="outline" size="icon" className="w-auto min-w-9 gap-1.5 px-2.5" aria-label="Sources" aria-pressed={open} title={`Sources: the passages behind an answer (${key})`} data-sources-button="" onClick={() => store.showSide(cid, !open)}>
      <PanelRightIcon />{!!n && <span data-count="" className="num text-(--link) text-xs">{n}</span>}
    </Button>
  );
}

const where = (p: store.Passage, cid: string) => (p.source === "library" ? `#/prompts/${encodeURIComponent(p.ref)}` : p.source === "studio" ? `#/studio/${encodeURIComponent(p.ref)}` : `#/collections/${encodeURIComponent(p.collections?.[0] || cid)}/documents`);
const chip = "inline-grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--mark)_22%,transparent)] px-1 font-medium text-(--text) text-[11px] leading-none";

function Card({ p, cid, flash }: { p: store.Passage; cid: string; flash: boolean }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { if (flash) ref.current?.scrollIntoView({ block: "nearest" }); }, [flash]);
  const meta = [p.source === "document" ? "document" : p.source, p.locator].filter(Boolean).join(" · ") + (p.cite ? "" : p.below ? " · below your relevance cutoff" : " · not sent (no room)");
  return (
    <article ref={ref} data-source="" data-cite={p.cite || ""} data-flash={flash ? "" : undefined} data-unused={p.cite ? undefined : ""}
      className={`grid scroll-m-2 gap-1 rounded-lg border p-2.5 data-flash:border-(--mark) data-flash:shadow-[0_0_12px_color-mix(in_srgb,var(--mark)_28%,transparent)] data-unused:opacity-60`}>
      <header className="flex min-w-0 items-center gap-2">
        <span className={`${chip} ${p.cite ? "" : "bg-(--sunken) text-(--soft)"}`}>{p.cite || "–"}</span>
        <strong title={p.name} className="min-w-0 flex-1 truncate font-medium text-sm">{p.name}</strong>
        <span title="Match score, 0 to 100" className="num text-(--soft) text-xs">{Math.round(p.score * 100)}</span>
      </header>
      <p className="small [overflow-wrap:anywhere]">{meta}</p>
      <p className="text-(--soft) text-sm leading-normal [overflow-wrap:anywhere]">{p.text.length > 260 ? p.text.slice(0, 260).trimEnd() + "…" : p.text}</p>
      <a href={where(p, cid)} className="justify-self-start text-(--link) text-sm underline underline-offset-2">Open</a>
    </article>
  );
}

/** What is searched, before a question. */
function Searched({ c, contents }: { c: Collection; contents: ReturnType<typeof useContents> }) {
  const shown = "The passages behind each answer show up here.", { query } = contents;
  if (c.builtin) return <p className="hint">Your Library and Studio prompts are searched. {shown}</p>;
  if (query.isError && !query.data) return <Failed retry={() => query.refetch()}>Could not load the documents.</Failed>;   // S6-R24
  if (!query.data) return <p className="hint">{shown}</p>;
  const docs: Doc[] = query.data.docs;
  return (
    <>
      <p className="hint">{docs.length ? `${plural(docs.reduce((n, d) => n + (d.passages || 0), 0), "passage")} in ${plural(docs.length, "document")} are searched for each question.` : "No documents yet."} {shown}</p>
      {docs.map((d) => (
        <div key={d.id} data-searched="" className="flex items-baseline justify-between gap-2 border-t py-1 text-sm">
          <span title={d.name} className="min-w-0 truncate">{d.name}</span>
          <span className="num shrink-0 text-(--soft) text-xs">{d.status === "ready" ? plural(d.passages || 0, "passage") : d.status}</span>
        </div>
      ))}
    </>
  );
}

function Body({ c, contents, turn, flash, close }: { c: Collection; contents: ReturnType<typeof useContents>; turn?: store.Turn; flash: number | null; close: () => void }) {
  const s = turn?.sources;
  return (
    <div className="grid content-start gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold text-sm tracking-wide">Sources</h2>
        <Button size="icon-sm" variant="ghost" aria-label="Close sources" title="Close" data-close-sources="" onClick={close}><XIcon /></Button>
      </div>
      {!turn ? <Searched c={c} contents={contents} /> : (
        <>
          <p data-how="" className="hint">{!s ? "Waiting for the search…" : !s.searched ? "Not searched for this message." : s.mode === "hybrid" ? "Meaning and keyword search combined." : "Keyword search only."}{s?.note ? ` ${s.note}` : ""}</p>
          {s?.passages.map((p) => <Card key={p.id + ":" + (p.cite ?? "")} p={p} cid={c.id} flash={!!p.cite && p.cite === flash} />)}
        </>
      )}
    </div>
  );
}

/** The panel for the chat of `c`, in the place the window allows. `flash`: the number of the passage that was just asked for. */
export function Sources({ c, contents, flash }: { c: Collection; contents: ReturnType<typeof useContents>; flash: number | null }) {
  const open = store.useSide(c.id), big = useWide(), turn = store.selectedOf(store.useThread(c.id)), close = () => store.showSide(c.id, false);
  const body = <Body c={c} contents={contents} turn={turn} flash={flash} close={close} />;
  if (big) return open ? <aside aria-label="Sources" data-sources="" className="sticky top-[calc(var(--under)+12px)] max-h-[calc(100dvh-52px-var(--under)-24px)] self-start overflow-auto rounded-lg border bg-(--card) p-3">{body}</aside> : null;
  return (
    <Sheet open={open} modal={false} disablePointerDismissal onOpenChange={(o) => store.showSide(c.id, o)}>
      <SheetPopup side="right" showCloseButton={false} aria-label="Sources" data-sources="" data-side-sheet="" className="max-w-[min(320px,92vw)] overflow-auto p-3">{body}</SheetPopup>
    </Sheet>
  );
}
