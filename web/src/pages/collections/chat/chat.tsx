// The chat of a collection: the conversations on the left, the thread in the middle, the question box under it and, when asked for, Sources
// on the right. The numbers are the lines of the agreed list for stage 6, steps 4 and 5. A model is contacted only when a question is sent.
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDownIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { dialogOpen, matches } from "@/lib/hotkeys";
import { toast } from "@/lib/toast";
import type { Collection } from "../data";
import type { useContents } from "../documents";
import { Composer, useModels, useRetrieval } from "./composer";
import { ChatList, ChatMenu, chatPath, useChatActions, useChats } from "./list";
import { Sources, useWide } from "./sources";
import * as store from "./store";
import { ThreadView } from "./thread";

export function Chat({ c, contents }: { c: Collection; contents: ReturnType<typeof useContents> }) {
  const cid = c.id, client = useQueryClient(), thread = store.useThread(cid), chats = useChats(cid), side = store.useSide(cid), big = useWide();
  // The passage just asked for (a number in an answer) is lit for a moment
  const [flash, setFlash] = useState<number | null>(null), lit = useRef(0);
  const choose = (key: number, n?: number) => {
    store.pick(cid, key);
    clearTimeout(lit.current);
    setFlash(n ?? null);
    if (n) lit.current = window.setTimeout(() => setFlash(null), 1800);
  };
  useEffect(() => () => clearTimeout(lit.current), []);
  const box = useRef<HTMLTextAreaElement>(null), [draft, setDraft] = useState("");
  const [retrieval, setRetrieval] = useRetrieval(), models = useModels(thread.busy);
  const { parts, ...on } = useChatActions(cid, () => box.current);
  useEffect(() => () => store.leave(cid), [cid]);   // leaving the chat stops the answer (Q3)

  // The page follows the answer; scrolling up stops that and shows Latest
  const root = useRef<HTMLDivElement>(null), follow = useRef(true), [following, setFollowing] = useState(true);
  const keep = (yes: boolean) => { follow.current = yes; setFollowing(yes); };
  const toEnd = () => { const m = root.current?.closest("main"); if (m) m.scrollTop = m.scrollHeight; };
  useEffect(() => {
    const m = root.current!.closest("main")!;
    const moved = () => keep(m.scrollHeight - m.scrollTop - m.clientHeight < 80);
    m.addEventListener("scroll", moved, { passive: true });
    return () => m.removeEventListener("scroll", moved);
  }, []);
  useLayoutEffect(() => { if (follow.current && thread.turns.length) toEnd(); }, [thread.turns, thread.status]);

  const reload = () => client.invalidateQueries({ queryKey: ["chats", cid] });
  const send = async () => {
    const message = draft.trim();
    if (!message) return;
    if (!models.model) { toast({ kind: "info", message: "Pick a chat model first (is Ollama running?)." }); return; }
    setDraft("");
    keep(true);
    const r = await store.send(cid, message, models.model, retrieval);
    if (r.again) setDraft((typed) => typed || r.again!);   // S6-R17: not over words typed meanwhile
    setTimeout(reload, r.stopped ? 500 : 0);   // a stopped answer is saved a moment after the connection closes
    if (!dialogOpen()) box.current?.focus({ preventScroll: true });
  };
  const fresh = () => {
    const busy = store.threadOf(cid).busy;
    store.newChat(cid);
    if (busy) setTimeout(reload, 500);
    keep(true);
    box.current?.focus();
  };
  const open = async (id: string) => {
    if (store.threadOf(cid).busy) return;
    keep(true);
    try { await store.open(cid, () => api<store.Saved>(chatPath(cid, id))); }
    catch (e) {   // S6-R19
      toast(e instanceof ApiError && e.status === 404 ? { kind: "info", message: "That conversation no longer exists." } : { kind: "failed", message: "Could not open the conversation: " + (e as Error).message });
      reload();
    }
  };

  const press = useRef({ send, fresh });
  press.current = { send, fresh };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || dialogOpen()) return;
      if (matches(e, "cofocus")) box.current?.focus();
      else if (matches(e, "cosend")) { if (store.threadOf(cid).busy) store.stop(cid); else press.current.send(); }
      else if (matches(e, "conewchat")) press.current.fresh();
      else if (matches(e, "cosources")) store.showSide(cid, !store.isSide(cid));
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, [cid]);

  const chat = thread.chat;
  return (
    <div ref={root} className={`grid grid-cols-[minmax(0,1fr)] gap-6 min-[800px]:grid-cols-[200px_minmax(0,1fr)] ${side ? "min-[1280px]:grid-cols-[200px_minmax(0,1fr)_240px]" : "min-[1280px]:grid-cols-[minmax(200px,1fr)_minmax(0,900px)_minmax(200px,1fr)]"}`}>
      <aside aria-label="Conversations" className="grid max-h-55 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] gap-2 self-start min-[800px]:sticky min-[800px]:top-[calc(var(--under)+12px)] min-[800px]:max-h-[calc(100dvh-52px-var(--under)-24px)]">
        <ChatList cid={cid} current={chat?.id} open={open} fresh={fresh} on={on} />
      </aside>
      <section aria-label="Conversation" className={`mx-auto flex w-full min-w-0 ${side && big ? "" : "max-w-225"} flex-col gap-4 min-[800px]:min-h-[calc(100dvh-52px-var(--under)-48px)]`}>
        {chat && !!thread.turns.length && (
          <div className="flex items-center gap-2">
            <h2 className="min-w-0 flex-1 truncate font-semibold text-[17px]">{chat.title || "Conversation"}</h2>
            <ChatMenu cid={cid} row={chats.data?.items.find((x) => x.id === chat.id) ?? { ...chat, pinned: false }} on={on} />
          </div>
        )}
        <div data-thread="" aria-live="polite" className="grid grid-cols-[minmax(0,1fr)] content-start gap-4">
          <ThreadView c={c} turns={thread.turns} busy={thread.busy} choose={choose} />
        </div>
        <div className="sticky bottom-0 z-4 mt-auto bg-(--page) pt-1 pb-1">
          {thread.busy && !following && (
            <Button size="sm" variant="outline" className="absolute -top-9 left-1/2 -translate-x-1/2 bg-(--card) shadow-(--sh-md)" onClick={() => { keep(true); toEnd(); }}><ArrowDownIcon />Latest</Button>
          )}
          <Composer
            c={c} box={box} draft={draft} setDraft={setDraft} busy={thread.busy} status={thread.status} send={send} stop={() => store.stop(cid)}
            retrieval={retrieval} setRetrieval={setRetrieval} scope={thread.scope} setScope={(ids) => store.setScope(cid, ids)} models={models}
          />
        </div>
      </section>
      <Sources c={c} contents={contents} flash={flash} />
      {parts}
    </div>
  );
}
