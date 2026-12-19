// The Studio Assistant: a column beside the editor where you talk to a model about the open prompt. Nothing is sent to a model until you
// press Enter; opening the panel only asks which models there are. The text on screen goes with a message as the server's rule says.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EllipsisIcon, SparklesIcon, SquareIcon } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api, request } from "@/lib/api";
import { useHotkeyLabel } from "@/lib/hotkeys";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/shared/confirm";
import type { SideHands } from "@/shared/editor/editor";
import { saveFile } from "@/shared/editor/export";
import type { Prop } from "../properties";
import { BLOCK, type Chat, type Exchange, extractPrompt, type Include, keep, KEY_INCLUDE, KEY_MODEL, KEY_OPEN, type Model, type Providers, read, shown, tidy } from "./data";
import { type Actions, Answer, Asked, ExchangeView } from "./exchange";
import { send } from "./stream";

/** Open or closed, remembered. `opened`: it has been open on this page, so the panel is there (and its answer goes on while it is closed). */
export function useAssistantOpen() {
  const [open, setOpen] = useState(() => read(KEY_OPEN) === "1"), [opened, setOpened] = useState(open);
  const set = useCallback((on: boolean) => { keep(KEY_OPEN, on ? "1" : "0"); setOpen(on); if (on) setOpened(true); }, []);
  // Once it is on screen, the cursor goes to its box
  const focus = useCallback(() => requestAnimationFrame(() => setTimeout(() => document.querySelector<HTMLTextAreaElement>("textarea[data-assistant-input]")?.focus())), []);
  useEffect(() => {   // ⌘K "Ask the assistant"
    const ask = () => { set(true); focus(); };
    addEventListener("studio-assistant", ask);
    return () => removeEventListener("studio-assistant", ask);
  }, [set, focus]);
  return { open, opened, toggle: () => { set(!open); if (!open) focus(); } };
}

export function AssistantButton({ open, toggle }: { open: boolean; toggle: () => void }) {
  const key = useHotkeyLabel("assistant");
  return (
    <Button variant="outline" size="sm" data-hotkey="assistant" aria-pressed={open} title={`Ask the assistant about this prompt (${key})`} onClick={toggle}>
      <SparklesIcon />Assistant<Kbd aria-hidden="true" className="max-sm:hidden">{key}</Kbd>
    </Button>
  );
}

const MODES: [Include, string][] = [["auto", "Auto"], ["on", "On"], ["off", "Off"]];
const WHY: Record<string, string> = { on: "mode On", off: "mode Off", about_prompt: "you asked about the prompt", follow_up: "a follow-up to the last message", chat: "it read as ordinary chat" };
/** The same rule as backend `property_id`. */
const propertyId = (key: string) => key.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/^when_to_use(_it)?$/, "use_when");
const link = "cursor-pointer text-(--link) underline underline-offset-2";

/** The text on screen, a moment after it stops changing: an open proposal is compared with it. */
function useSettled(value: string, ms = 400) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const t = setTimeout(() => setSettled(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return settled;
}

type Props = { id: string; path: string; open: boolean; hands: SideHands; list: Prop[] };

export function AssistantPanel({ id, path, open, hands, list }: Props) {
  const client = useQueryClient(), chatKey = ["assistant-chat", id];
  const [live, setLive] = useState<{ message: string; text: string }>();   // the message on its way, and what has arrived
  const chat = useQuery({ queryKey: chatKey, queryFn: () => api<Chat>(path + "/chat"), gcTime: 0, staleTime: Infinity, refetchOnReconnect: false });
  const settings = useQuery({ queryKey: ["assistant-settings"], gcTime: 0, staleTime: Infinity, queryFn: () => api<{ sections: { assistant: { context_turns: number; default: { provider: string; model: string } } } }>("settings") });
  // Only asks which models there are: again every few seconds while the panel is open and the tab is seen, and on coming back to it
  const asked = useQuery({
    queryKey: ["assistant-providers"], queryFn: () => api<Providers>("assistant/providers"), gcTime: 0, staleTime: 0, enabled: open,
    refetchInterval: live ? false : 5000, refetchOnWindowFocus: true,
  });
  const loaded = !!asked.data || asked.isError;
  const fallback = asked.data?.default ?? settings.data?.sections.assistant.default ?? null;
  const turns = settings.data?.sections.assistant.context_turns ?? 6;
  const saving = chat.data?.saving ?? true;

  // The models of every server that answers; the last choice, else the one in Settings, else the first
  const options = (asked.data?.providers ?? []).filter((p) => p.reachable).flatMap((p) => p.models.map((name) => ({ value: `${p.id}::${name}`, label: `${name} · ${p.label}`, provider: p })));
  const [choice, setChoice] = useState(() => read(KEY_MODEL) ?? "");
  const def = fallback?.model ? `${fallback.provider}::${fallback.model}` : "";
  const value = options.length ? [choice, def].find((v) => options.some((o) => o.value === v)) ?? options[0].value : def;
  const model: Model | null = value ? { provider: value.split("::")[0], name: value.slice(value.indexOf("::") + 2) } : null;
  const items = options.length ? options : [{ value, label: fallback?.model || "No model" }];
  const provider = asked.data?.providers.find((p) => p.id === model?.provider);
  const off = loaded && !options.length;

  const [include, setInclude] = useState<Include>(() => (MODES.find(([m]) => m === read(KEY_INCLUDE))?.[0] ?? "auto"));
  const [local, setLocal] = useState<Exchange[]>([]), [draft, setDraft] = useState("");
  const [note, setNote] = useState(""), [error, setError] = useState("");
  const [last, setLast] = useState<{ message: string; sent: boolean; why: string }>();
  const stop = useRef<AbortController>(null), busy = useRef(false);
  useEffect(() => () => stop.current?.abort(), []);   // leaving the prompt stops the model; the server keeps what arrived
  const [ask, question] = useConfirm();
  const onScreen = useSettled(hands.text);
  const all = [...(chat.data?.exchanges ?? []), ...local];

  const change = (f: (list: Exchange[]) => Exchange[]) => client.setQueryData<Chat>(chatKey, (c) => c && { ...c, exchanges: f(c.exchanges) });

  /** A stopped answer: the server saves it a moment after the connection closes. Otherwise it is kept here. */
  const settle = async (message: string, text: string, to: Model | null) => {
    if (saving) {
      for (let i = 0; i < 6; i++) {
        await new Promise((r) => setTimeout(r, 350));
        const fresh = await api<Chat>(path + "/chat").catch(() => null);
        if (fresh && fresh.exchanges.length > (client.getQueryData<Chat>(chatKey)?.exchanges.length ?? 0)) { client.setQueryData(chatKey, fresh); return; }
      }
    }
    setLocal((l) => [...l, { id: "local-" + Date.now(), ts: Date.now() / 1000, prompt: message, response: text, partial: true, unsaved: true, model: to ?? {} }]);
  };

  /** `again`: that message once more, with the prompt text whatever the switch says. */
  const sendMessage = async (again?: string) => {
    const message = again ?? draft.trim();
    if (!message || busy.current) return;
    busy.current = true;
    setError(""); setNote("");
    setLive({ message, text: "" });
    const field = (key: string) => list.find((p) => propertyId(p.key) === key)?.value ?? "";
    const control = (stop.current = new AbortController());
    const r = await send(path + "/assistant", {
      message, text: hands.text, ...(model ? { model } : {}), meta: { purpose: field("purpose"), use_when: field("use_when"), target: field("target") },
      include: again ? "on" : include, after_included: last?.sent === true,
    }, control.signal, (text) => setLive({ message, text }));
    if (r.failed) setError(r.failed);   // a failure leaves no exchange: the message stays in the box
    else {
      if (r.done) {
        const d = r.done;
        setLast({ message, sent: d.included, why: d.why });
        if (!d.saved) setLocal((l) => [...l, { ...d.exchange, unsaved: true }]);
        else if (chat.data) change((l) => [...l, d.exchange]);
        else await chat.refetch();
        setNote(d.trimmed ? `${d.trimmed} older exchange${d.trimmed === 1 ? " was" : "s were"} left out to fit the context size.` : "");
      } else if (r.stopped && r.text.trim()) await settle(message, r.text, model);
      if (!again) setDraft("");
    }
    setLive(undefined);
    busy.current = false;
  };

  // The list stays at its end, unless it was scrolled up while an answer arrives
  const box = useRef<HTMLDivElement>(null), follow = useRef(true);
  const toEnd = () => { const b = box.current; if (b) b.scrollTop = b.scrollHeight; };
  useLayoutEffect(() => { follow.current = true; toEnd(); }, [all.length, !!live, open]);
  useEffect(() => {   // also when an answer grows, or a comparison arrives a moment after its card
    const grown = new MutationObserver(() => { if (follow.current) toEnd(); });
    grown.observe(box.current!, { childList: true, subtree: true, characterData: true });
    return () => grown.disconnect();
  }, []);

  const firstLine = (e: Exchange, or: string) => { const first = (e.prompt || "").split("\n")[0].trim(); return "Assistant: " + (first.length > 60 ? first.slice(0, 57) + "…" : first || or); };
  /** Unsaved words in the editor are asked about before a text replaces them. */
  const replacing = (title: string, message: string, confirm: string, go: () => void) => {
    const done = () => { go(); toast({ message: "Loaded into the editor. Review it, then Save." }); };
    if (hands.text === hands.saved.text) { done(); return; }
    let yes = false;
    ask({ title, message, confirm, plain: true, run: async () => { yes = true; done(); return null; }, gone: () => { if (yes) hands.toText(); } });
  };
  const mark = async (e: Exchange, status: "applied" | "dismissed") => {
    const set = (x: Exchange) => (x.id === e.id ? { ...x, proposal: { ...x.proposal!, status } } : x);
    if (e.unsaved) { setLocal((l) => l.map(set)); return; }
    change((l) => l.map(set));
    try { await api(`${path}/chat/${encodeURIComponent(e.id)}`, { method: "PATCH", body: { proposal_status: status } }); }
    catch { toast({ kind: "failed", message: "Could not save that choice." }); }
  };
  const on: Actions = {
    use: (e, selected) => {
      const words = selected || extractPrompt(shown(e));
      if (words) replacing("Replace your edits?", "The text on screen has changes you have not saved. Loading this replaces all of it.", "Replace", () => hands.apply(words, firstLine(e, "answer"), "the Assistant"));
    },
    apply: (e) => replacing("Replace your edits?", "The text on screen has changes you have not saved. Applying the proposal replaces all of it. You can still undo this by reloading the saved version.", "Apply", () => {
      hands.apply(e.proposal!.text, firstLine(e, "proposed edit"), "the Assistant");
      mark(e, "applied");
    }),
    dismiss: (e) => { mark(e, "dismissed"); },
    remove: (e) => ask({
      title: "Delete exchange", message: "Delete this question and answer?", confirm: "Delete",
      run: async () => {
        if (e.unsaved) setLocal((l) => l.filter((x) => x.id !== e.id));
        else {
          try { await api(`${path}/chat/${encodeURIComponent(e.id)}`, { method: "DELETE" }); change((l) => l.filter((x) => x.id !== e.id)); }
          catch { toast({ kind: "failed", message: "Could not delete it." }); }   // S5-R8: it stays
        }
        return document.querySelector<HTMLTextAreaElement>("textarea[data-assistant-input]");
      },
    }),
  };
  const clear = () => ask({
    title: "Clear conversation", message: "Delete every saved exchange of this prompt's conversation? This can't be undone.", confirm: "Clear",
    run: async () => {
      try {
        await api(path + "/chat", { method: "DELETE" });
        change(() => []);
        setLocal([]);
        toast({ message: "Conversation cleared." });
      } catch {
        toast({ kind: "failed", message: "Could not clear the conversation." });   // S5-R9
      }
      return document.querySelector<HTMLTextAreaElement>("textarea[data-assistant-input]");
    },
  });
  const exportAs = async (format: "md" | "json") => {
    try {
      const r = await request(`${path}/chat/export?format=${format}`);
      const name = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") || "")?.[1] || "conversation." + format;
      toast({ message: await saveFile(name, await r.text(), format) });
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast({ kind: "failed", message: "Could not export the conversation." });
    }
  };

  const where = !provider ? "the model" : provider.kind === "local" ? `${model?.name || "the model"} on this computer` : `${model?.name} at ${provider.host}`;
  const what = include === "on" ? "the prompt text, its notes and" : include === "off" ? "only your message and" : "your message, plus the prompt text and its notes when you ask about the prompt, and";
  const sends = `Sends ${what} up to ${turns} earlier exchanges to ${where}.${last ? ` Last message: prompt text ${last.sent ? "sent" : "not sent"}${WHY[last.why] ? ` (${WHY[last.why]})` : ""}.` : ""}`;
  const writing = live && BLOCK.exec(live.text);
  const count = chat.data?.exchanges.length ?? 0;

  return (
    <aside aria-label="Assistant" data-assistant="" className="panel flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-2.5 border-b py-2 ps-4 pe-2">
        <h2 className="font-semibold text-[17px]">Assistant</h2>
        {(off || provider) && (
          <span data-light={off ? "off" : provider!.kind} className={cn("hint flex min-w-0 items-center gap-1.5", off && "text-(--bad)")}
            title={off ? "The model server can't be reached. Check Settings > Connections." : provider!.kind === "local" ? "The model runs on this computer." : "The model runs on another computer: your text is sent over the network."}>
            <span aria-hidden="true" className={cn("size-2 shrink-0 animate-pulse rounded-full", off ? "bg-(--bad)" : provider!.kind === "local" ? "bg-(--ok)" : "bg-(--warn)")} />
            <span className="truncate">{off ? "Disconnected" : provider!.kind === "local" ? "Local" : `Remote · ${provider!.host}`}</span>
          </span>
        )}
        <Menu modal={false}>
          <MenuTrigger aria-label="Assistant menu" title="More" render={<Button size="icon-sm" variant="ghost" className="ms-auto" />}><EllipsisIcon /></MenuTrigger>
          <MenuPopup align="end" className="min-w-55">
            <MenuItem className="cursor-pointer px-2.5" disabled={!count} onClick={clear}>Clear conversation</MenuItem>
            <MenuSeparator />
            <MenuGroup>
              <MenuGroupLabel>Export conversation</MenuGroupLabel>
              <MenuItem className="cursor-pointer px-2.5" disabled={!count} onClick={() => exportAs("md")}>Markdown (.md)</MenuItem>
              <MenuItem className="cursor-pointer px-2.5" disabled={!count} onClick={() => exportAs("json")}>JSON (.json)</MenuItem>
            </MenuGroup>
          </MenuPopup>
        </Menu>
      </header>
      <div className="grid gap-2 px-4 pt-3">
        <Select items={items} value={value} disabled={!!live || !model} onValueChange={(v) => { if (typeof v === "string") { setChoice(v); keep(KEY_MODEL, v); } }}>
          <SelectTrigger aria-label="Model" className="min-h-8 w-full min-w-0"><SelectValue /></SelectTrigger>
          <SelectPopup alignItemWithTrigger={false}>{items.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectPopup>
        </Select>
        <div className="flex items-center justify-between gap-3">
          <span className="hint">Prompt text</span>
          <SegmentedControl size="sm" role="group" aria-label="Prompt text to send">
            {MODES.map(([v, name]) => <SegmentedControlItem key={v} className="sm:text-[13px]" aria-pressed={include === v} data-pressed={include === v ? "" : undefined} onClick={() => { keep(KEY_INCLUDE, v); setInclude(v); }}>{name}</SegmentedControlItem>)}
          </SegmentedControl>
        </div>
      </div>
      {(off || (loaded && !saving) || note || error) && (
        <div role="status" data-notes="" className="small mx-4 mt-2 grid gap-1 rounded-lg border bg-(--sunken) px-3 py-2">
          {off && <p>The model server can't be reached. Check <a className={link} href="#/settings/connections">Settings › Connections</a>, then <button type="button" className={link} onClick={() => asked.refetch()}>try again</button>.</p>}
          {loaded && !saving && <p>This conversation is not being saved (switched off in Settings). It only lasts until you leave.</p>}
          {note && <p>{note}</p>}
          {error && <p className="text-(--bad) [overflow-wrap:anywhere]">{error}</p>}
        </div>
      )}
      <div ref={box} data-list="" aria-live="polite" tabIndex={0} role="region" aria-label="Conversation" className="mt-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 focus-visible:outline-2"
        onScroll={(e) => { const b = e.currentTarget; follow.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; }}>
        {chat.isError && !chat.data && (   // S5-R10
          <div role="alert" className="grid justify-items-center gap-2 text-center">
            <p className="hint">Could not load the conversation.</p>
            <Button size="sm" variant="outline" onClick={() => chat.refetch()}>Try again</Button>
          </div>
        )}
        {!all.length && !live && !chat.isError && (
          <p data-empty="" className="hint m-auto max-w-72 text-center">{chat.data ? "Ask for a clearer, shorter or stricter version, or what is missing. The assistant sees the text on screen, its notes and the variables." : "Loading…"}</p>
        )}
        {all.map((e) => <ExchangeView key={e.id} e={e} onScreen={onScreen} on={on} />)}
        {live && (
          <article data-live="" className="grid grid-cols-[minmax(0,1fr)] gap-2">
            <Asked words={live.message} />
            {!live.text ? <div className="hint italic">Thinking…</div> : (
              <div data-answer="" className={Answer}>{writing ? tidy(live.text.slice(0, writing.index)) : live.text}{writing && <span className="hint mt-2 block animate-pulse">Writing a proposed edit…</span>}</div>
            )}
          </article>
        )}
      </div>
      <div className="grid gap-2 border-t p-3">
        <Textarea
          data-assistant-input="" aria-label="Message to the assistant" placeholder="Ask about this prompt…" rows={3} readOnly={!!live} value={draft} onChange={(e) => setDraft(e.target.value)}
          className="text-base sm:text-base [&>textarea]:field-sizing-fixed [&>textarea]:min-h-18 [&>textarea]:resize-none"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); sendMessage(); } }}
        />
        <div className="flex items-end justify-between gap-3">
          <p data-sends="" className="small min-w-0 [overflow-wrap:anywhere]">
            {sends}
            {last && !last.sent && !live && <> <button type="button" className={link} title="Ask the last message again with the prompt text attached" onClick={() => sendMessage(last.message)}>Ask again with prompt text</button></>}
          </p>
          {live && <Button size="icon" variant="outline" className="shrink-0 rounded-full" aria-label="Stop" title="Stop" onClick={() => stop.current?.abort()}><SquareIcon className="fill-current" /></Button>}
        </div>
      </div>
      {question}
    </aside>
  );
}
