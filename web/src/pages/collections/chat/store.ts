// The open conversation of each collection, kept outside the page: it survives a visit to Documents and back, not a reload. An answer is
// written here, to the turn that asked for it, so one that arrives after New chat or another conversation cannot land in it.
import { useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import type { Model } from "@/pages/studio/assistant/data";
import { stream } from "@/shared/stream";
import { plural } from "../data";

export type Retrieval = "auto" | "on" | "off";
export type ChatName = { id: string; title: string };
/** A passage the search found. `cite`: its number in the answer, none when it was not sent (`below` the cutoff, else no room). */
export type Passage = { id: string; cite?: number | null; source: "library" | "studio" | "document"; ref: string; name: string; score: number; locator?: string; text: string; below?: boolean; collections?: string[] };
/** How one question was searched, and what it found. */
export type Sources = { searched: boolean; mode: string; note: string; passages: Passage[] };
export type Proposal = { text: string; status?: "open" | "applied" | "dismissed" };
export type Turn = {
  key: number; prompt: string; response: string; partial: boolean; error: string;
  /** None until the search has answered. */
  sources: Sources | null; proposal: Proposal | null;
  /** The server's ID of this exchange; none when history is off. */
  exid: string;
};
export type Thread = {
  turns: Turn[]; chat: ChatName | null; scope: string[]; busy: boolean; /** The line under the question box. */ status: string;
  /** The answer whose sources are shown, when one was chosen; else the newest. */
  picked: number | null;
};
export type Saved = ChatName & {
  scope?: string[];
  exchanges: { id: string; prompt: string; response: string; partial?: boolean; searched?: boolean; mode?: string; note?: string; retrieved?: Passage[]; proposal?: Proposal | null }[];
};

type Done = {
  t: "done"; searched: boolean; why: string; best: number | null; cutoff: number; below: number; included: string[];
  dropped: number; cut: number; trimmed: number; model: Model; params: { num_ctx: number }; chat: ChatName | null;
  proposal?: Proposal | null; exchange?: string;
};
type Found = { t: "sources"; searched: boolean; mode: string; note: string; passages: Passage[]; chat: ChatName | null };
type Event = Found | { t: "delta"; text: string } | Done | { t: "error"; message: string };
/** The answer being written. `left`: the user walked away from the chat, so there is nothing to say about it. */
type Run = { stop: AbortController; left: boolean };

const threads = new Map<string, Thread>(), runs = new Map<string, Run>(), changes = new Map<string, number>();
const listeners = new Set<() => void>();
let keys = 0;

export function threadOf(cid: string) {
  let t = threads.get(cid);
  if (!t) threads.set(cid, (t = { turns: [], chat: null, scope: [cid], busy: false, status: "", picked: null }));
  return t;
}
function put(cid: string, patch: Partial<Thread>) {
  threads.set(cid, { ...threadOf(cid), ...patch });
  listeners.forEach((f) => f());
}
export const useThread = (cid: string) => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => threadOf(cid));

// Sources is closed on every visit: leaving the chat closes it, and nothing is kept. New chat leaves it as it is.
const sides = new Set<string>();
export const useSide = (cid: string) => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => sides.has(cid));
export const isSide = (cid: string) => sides.has(cid);
export function showSide(cid: string, on: boolean) {
  if (sides.has(cid) === on) return;
  if (on) sides.add(cid); else sides.delete(cid);
  listeners.forEach((f) => f());
}
/** The answer whose sources are shown. */
export const selectedOf = (t: Thread) => t.turns.find((x) => x.key === t.picked) ?? t.turns.at(-1);
/** Chooses an answer and opens Sources. */
export function pick(cid: string, key: number) { put(cid, { picked: key }); showSide(cid, true); }

export const setScope = (cid: string, scope: string[]) => put(cid, { scope });
export const retitle = (cid: string, id: string, title: string) => { if (threadOf(cid).chat?.id === id) put(cid, { chat: { id, title } }); };
/** Stop: what arrived is kept. */
export const stop = (cid: string) => runs.get(cid)?.stop.abort();
/** The chat leaves the screen: the answer stops, and what arrived is kept. */
export function leave(cid: string) {
  showSide(cid, false);
  const run = runs.get(cid);
  if (run) { run.left = true; run.stop.abort(); }
  put(cid, { status: "" });
}
/** Drops the answer being written and remembers that the thread is another one now. */
function turnOver(cid: string) {
  const run = runs.get(cid);
  runs.delete(cid);
  run?.stop.abort();
  const n = (changes.get(cid) ?? 0) + 1;
  changes.set(cid, n);
  return n;
}
export function newChat(cid: string) {
  turnOver(cid);
  put(cid, { turns: [], chat: null, busy: false, status: "", picked: null });
}
/** A saved conversation. `ask` is awaited, and its answer is dropped if the thread has changed since. */
export async function open(cid: string, ask: () => Promise<Saved>) {
  const n = (changes.get(cid) ?? 0) + 1;
  changes.set(cid, n);
  const c = await ask();
  if (changes.get(cid) !== n || threadOf(cid).busy) return;
  put(cid, {
    turns: c.exchanges.map((e) => ({
      key: ++keys, prompt: e.prompt, response: e.response, partial: !!e.partial, error: "", exid: e.id, proposal: e.proposal || null,
      sources: { searched: !!e.searched, mode: e.mode || "", note: e.note || "", passages: e.retrieved || [] },
    })),
    chat: { id: c.id, title: c.title }, status: "", picked: null, ...(c.scope?.length ? { scope: c.scope } : {}),
  });
}

function statusText(d: Done, mode: string) {
  const bits: string[] = [], best = d.best != null ? `best match ${d.best.toFixed(2)}` : "";
  bits.push(!d.searched ? `not searched${d.why === "small_talk" ? " (chit-chat)" : d.why === "off" ? " (search is Off)" : ""}` : `${plural(d.included.length, "passage")} sent`);
  if (d.searched && d.below) bits.push(`${plural(d.below, "passage")} below your relevance cutoff ${d.cutoff}${best ? ` (${best})` : ""}`);
  else if (d.searched && d.cutoff && best) bits.push(best);
  if (d.searched && mode) bits.push(mode === "hybrid" ? "meaning + keyword search" : "keyword search only");
  if (d.dropped) bits.push(`${plural(d.dropped, "passage")} left out to fit the context size`);
  if (d.cut) bits.push("one passage shortened to fit");
  if (d.trimmed) bits.push(`${plural(d.trimmed, "earlier exchange")} left out`);
  return `Last message: ${bits.join(" · ")}. ${d.model.name}, ${d.params.num_ctx.toLocaleString()} tokens of context.`;
}

/** Sends one question. `stopped`: the server saves what arrived a moment later. `again`: nothing arrived, so the question is handed back. */
export async function send(cid: string, message: string, model: Model, retrieval: Retrieval): Promise<{ stopped: boolean; again?: string }> {
  turnOver(cid);
  const before = threadOf(cid), key = ++keys, run: Run = { stop: new AbortController(), left: false };
  const history = before.turns.filter((t) => t.response && !t.error && !t.partial).map((t) => ({ prompt: t.prompt, response: t.response }));
  runs.set(cid, run);
  put(cid, { turns: [...before.turns, { key, prompt: message, response: "", partial: false, error: "", sources: null, proposal: null, exid: "" }], busy: true, status: "", picked: null });

  const mine = () => runs.get(cid) === run;
  const change = (f: (t: Turn) => Partial<Turn>) => put(cid, { turns: threadOf(cid).turns.map((t) => (t.key === key ? { ...t, ...f(t) } : t)) });
  let done: Done | undefined, mode = "";
  const end = await stream<Event>(`collections/${encodeURIComponent(cid)}/chat`, { message, scope: before.scope, retrieval, model, history, chat: before.chat?.id || "" }, run.stop.signal, (e) => {
    if (!mine()) return;
    if (e.t === "delta") change((t) => ({ response: t.response + e.text }));
    else if (e.t === "error") change(() => ({ error: e.message }));
    else {
      if (e.t === "sources") { mode = e.mode; change(() => ({ sources: { searched: !!e.searched, mode: e.mode || "", note: e.note || "", passages: e.passages || [] } })); }
      else { done = e; change(() => ({ proposal: e.proposal || null, exid: e.exchange || "" })); }
      if (e.chat) put(cid, { chat: e.chat });
    }
  });
  if (!mine()) return { stopped: true };   // New chat or another conversation meanwhile
  runs.delete(cid);
  const turn = threadOf(cid).turns.find((t) => t.key === key)!;
  let error = turn.error || (end.thrown ? `Could not get an answer: ${end.thrown}` : ""), partial = !!end.stopped;
  if (error && turn.response) { partial = true; error = ""; }   // some of it is there: it counts as stopped
  change(() => ({ error, partial }));
  // A new conversation in which nothing arrived is dropped by the server, sometimes only after the next question has come: forget it
  const nothing = !before.chat && !turn.response;
  put(cid, { ...(nothing ? { chat: null } : {}), busy: false, status: run.left ? "" : partial ? "Stopped. What arrived is kept." : done ? statusText(done, mode) : "" });
  return { stopped: partial, ...(error ? { again: message } : {}) };
}

/** Used or Dismissed. The card shows the choice at once; saving it can fail, and then it says so and keeps showing it. */
export async function choose(cid: string, key: number, status: "applied" | "dismissed") {
  const t = threadOf(cid).turns.find((x) => x.key === key);
  if (!t?.proposal) return;
  put(cid, { turns: threadOf(cid).turns.map((x) => (x.key === key ? { ...x, proposal: { ...x.proposal!, status } } : x)) });
  const chat = threadOf(cid).chat;
  if (!t.exid || !chat) return;   // history is off: kept only on screen
  try { await api(`collections/${encodeURIComponent(cid)}/chats/${encodeURIComponent(chat.id)}/exchanges/${encodeURIComponent(t.exid)}`, { method: "PATCH", body: { proposal_status: status } }); }
  catch { toast({ kind: "failed", message: "Could not save that choice." }); }
}
