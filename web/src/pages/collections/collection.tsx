// One collection (#/collections/<id>/documents): the top bar with Back, the name, the settings gear, the tabs and a short line of counts,
// then the tab's panel: the chat (chat/), the documents, or one of them (viewer.tsx).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftIcon, SettingsIcon } from "lucide-react";
import { type CSSProperties, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { api, ApiError } from "@/lib/api";
import { goHome } from "@/lib/backhome";
import { collectionTail, documentTail, useTail } from "@/lib/crumbs";
import { dialogOpen, matches, useHotkeyLabel } from "@/lib/hotkeys";
import { replaceAddress, useAddress } from "@/lib/route";
import { toast } from "@/lib/toast";
import { Failed, Loading } from "@/shared/page";
import { Chat } from "./chat/chat";
import { SourcesButton } from "./chat/sources";
import { type Collection, documentsHref, hrefOf, plural } from "./data";
import { Documents, useContents } from "./documents";
import { Settings } from "./settings";
import { Viewer } from "./viewer";

export default function CollectionPage() {
  const { parts } = useAddress();
  return <One key={parts[0]} id={parts[0]} tab={parts[1]} document={parts[2]} />;
}

const WORDS: Record<string, string> = { ready: "ready", preparing: "preparing", waiting_model: "waiting for a model", keyword: "keyword search", empty: "no documents yet", failed: "failed" };
const meta = (c: Collection) => (c.builtin
  ? `Library + Studio · ${plural(c.prompts ?? 0, "prompt")}`
  : `${plural(c.documents, "document")} · ${plural(c.passages, "passage")}`) + ` · ${WORDS[c.status] ?? c.status}`;

function One({ id, tab: asked, document: open }: { id: string; tab?: string; document?: string }) {
  const client = useQueryClient();
  const contents = useContents(id);
  const head = useQuery({ queryKey: ["collections", "one", id], queryFn: ({ signal }) => api<Collection>("collections/" + encodeURIComponent(id), { signal }), refetchInterval: contents.every });
  const c = head.data;
  // Without a tab in the address: a new, empty collection opens on Documents, one with documents, and My prompts, on Chat. Decided from a
  // fresh answer, not from one that was kept
  const tab = asked === "chat" || asked === "documents" ? asked : c && head.isFetchedAfterMount ? (c.builtin || c.documents > 0 ? "chat" : "documents") : undefined;
  useEffect(() => { if (tab && asked !== tab) replaceAddress(`${hrefOf(id)}/${tab}`); }, [asked, id, tab]);
  // Only a missing collection sends the user away (S6-R9)
  const missing = head.error instanceof ApiError && head.error.status === 404;
  useEffect(() => {
    if (!missing) return;
    toast({ kind: "info", message: "That collection no longer exists." });
    client.removeQueries({ queryKey: ["collections", "one", id] });
    location.replace("#/collections");
  }, [missing, client, id]);
  const [named, setNamed] = useState<{ id: string; name: string }>();   // the open document, once it is loaded
  useTail(!c ? [] : open && tab === "documents" && named?.id === open ? documentTail(c, named.name) : collectionTail(c));
  // The viewer's own columns stick just under this header, whose height depends on the width
  const [header, setHeader] = useState<HTMLElement | null>(null), [height, setHeight] = useState(0);
  useEffect(() => {
    if (!header) return;
    const watch = new ResizeObserver(() => setHeight(header.offsetHeight));
    watch.observe(header);
    return () => watch.disconnect();
  }, [header]);

  const key = useHotkeyLabel("back"), [settings, setSettings] = useState(false);
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.defaultPrevented || dialogOpen() || !matches(e, "codocs")) return;
      e.preventDefault();
      if (!location.hash.includes("/documents")) location.hash = documentsHref(id);
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, [id]);

  if (!c || !tab || missing) {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-4 p-6 max-sm:p-4">
        <Button variant="outline" onClick={goHome}><ArrowLeftIcon />Back<Kbd aria-hidden="true">{key}</Kbd></Button>
        <div className="w-full">
          {head.isError && !missing ? <Failed retry={() => head.refetch()}>Could not load the collection.</Failed> : <Loading />}
        </div>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)]" style={{ "--under": `${height}px` } as CSSProperties}>
      <header ref={setHeader} data-top="" className="sticky top-0 z-10 grid grid-cols-[minmax(0,1fr)] gap-2 border-b bg-(--page) px-6 pt-4 max-sm:px-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button variant="outline" aria-label="Back to collections" onClick={goHome}><ArrowLeftIcon />Back<Kbd aria-hidden="true">{key}</Kbd></Button>
          <h1 title={c.name} className="min-w-0 flex-1 basis-20 truncate font-semibold text-[20px] leading-[1.3]">{c.name}</h1>
          {tab === "chat" && <SourcesButton cid={c.id} />}
          {!c.builtin && <Button variant="outline" size="icon" aria-label="Collection settings" title="Collection settings" onClick={() => setSettings(true)}><SettingsIcon /></Button>}
        </div>
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <nav aria-label="Collection" className="flex gap-5">
            {(["chat", "documents"] as const).map((t) => (
              <a key={t} href={`${hrefOf(id)}/${t}`} aria-current={t === tab ? "page" : undefined} className={`inline-flex h-9 items-center border-b-2 font-medium text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 pointer-coarse:h-11 ${t === tab ? "border-(--mark) text-(--text)" : "border-transparent text-(--soft) hover:text-(--text)"}`}>
                {t === "chat" ? "Chat" : "Documents"}
              </a>
            ))}
          </nav>
          <p data-counts="" className="hint num min-w-0 pb-2 [overflow-wrap:anywhere]">{meta(c)}</p>
        </div>
      </header>
      <section aria-label={tab === "chat" ? "Chat" : "Documents"} className="grid grid-cols-[minmax(0,1fr)] gap-3 p-6 max-sm:p-4">
        {tab === "chat" ? <Chat c={c} contents={contents} />
          : open ? <Viewer c={c} contents={contents} id={open} named={setNamed} />
          : <Documents c={c} contents={contents} />}
      </section>
      {!c.builtin && <Settings of={c} open={settings} close={() => setSettings(false)} />}
    </div>
  );
}
