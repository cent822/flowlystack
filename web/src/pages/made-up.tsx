// TEMPORARY, all of this file until stage 0 step 9: made-up deeper pages, a filter, an unsaved text, a search field, live numbers and buttons, for
// trying addresses, the breadcrumb, the unsaved question, the shortcuts, live updates and toasts, and for tests/address.mjs, palette.mjs and live.mjs.
// Everything but the made-up pages is on the Settings page.
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { type Crumb, collectionTail, documentTail, projectTail, setTail, useTail } from "@/lib/crumbs";
import { useHotkeyLabel } from "@/lib/hotkeys";
import { go, useLeave } from "@/lib/leave";
import { useConnected } from "@/lib/live";
import { type Address, replaceAddress, useAddress } from "@/lib/route";
import { toast } from "@/lib/toast";

const LONG = "A very long made-up name about a paper boat that sails around the koi pond and comes back before the evening";
const NAMES: Record<string, string> = {
  "pl-1": "Feed the koi", "ps-1": "Garden calendar", "ps-long": LONG, "ps-tag": "A boat with a <b>bold</b> sail", new: "New prompt",
  "col-1": "Pond notes", "doc-1": "Water plants.pdf", "doc-long": LONG + ".pdf", "ls-1": "Paper boat", pulse: "Pulse", keyboard: "Keyboard", about: "About",
};
const SLOW = "ps-slow", SLOW_NAME = "A name that came late";
const LINKS: [string, string][] = [
  ["A Library prompt", "#/prompts/pl-1"], ["A Studio prompt", "#/studio/ps-1?from=list"], ["A new prompt", "#/studio/new"],
  ["A very long name", "#/studio/ps-long"], ["A name with <b> in it", "#/studio/ps-tag"], ["A name that comes 2 seconds late", `#/studio/${SLOW}`],
  ["An id with / ? % and spaces", `#/studio/${encodeURIComponent("a/b?c 100% d")}`], ["A broken %", "#/studio/50%-off?q=50%"],
  ["A collection", "#/collections/col-1"], ["A document", "#/collections/col-1/documents/doc-1"], ["A document with a long name", "#/collections/col-1/documents/doc-long?page=2"],
  ["A project", "#/linkshell/ls-1"], ["Follow", "#/linkshell/ls-1/follow"], ["Outline", "#/linkshell/ls-1/outline"],
  ["A chart", "#/gallery/pulse?source=documents"], ["A Settings section", "#/settings/keyboard"], ["An unknown address", "#/nothing/here?x=1"],
];

function tailFor({ page, parts: [id, second, third] }: Address): Crumb[] {
  if (!id || id === SLOW) return [];
  const it = { id, name: NAMES[id] ?? id };
  if (page === "collections") return third ? documentTail(it, NAMES[third] ?? third) : collectionTail(it);
  return page === "linkshell" ? projectTail(it, second) : [{ label: it.name }];
}

/** On every page: names what is open, and shows what the page got from its address. */
export function MadeUpPage() {
  const address = useAddress(), { path, parts, query } = address;
  useTail(tailFor(address));
  useEffect(() => { if (parts[0] === SLOW) setTimeout(() => setTail(path, [{ label: SLOW_NAME }]), 2000); }, [path]);   // on purpose not stopped when the page is left
  const rows = [...parts.map((p, i) => [`Part ${i + 1}`, p]), ...[...query].map(([k, v]) => [`Query ${k}`, v])];
  if (!rows.length) return null;
  return (
    <section className="panel grid max-w-2xl gap-2 p-4" aria-label="What this page got from its address">
      <h2 className="font-semibold text-[17px] leading-[1.35]">For testing only: what this page got from its address</h2>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
        {rows.map(([k, v], i) => <div key={i} className="contents"><dt className="hint">{k}</dt><dd className="[overflow-wrap:anywhere]">{v}</dd></div>)}
      </dl>
      <a className="hint justify-self-start underline" href="#/settings">Back to the test links</a>
    </section>
  );
}

/** On the Settings page only. */
export function MadeUpTests() {
  const { path, query } = useAddress(), [text, setText] = useState(""), [own, setOwn] = useState(false);
  useLeave({
    dirty: (to) => text !== "" && !to.startsWith("#/gallery"),
    ask: () => (own ? { title: "Leave this block?", message: "A block has text that is not saved. Leave and discard it?" } : {}),
    discard: () => setText(""),
  });
  return (
    <section className="panel grid max-w-2xl gap-4 p-4" aria-label="Addresses and unsaved text">
      <div>
        <h2 className="font-semibold text-[17px] leading-[1.35]">For testing only: addresses and unsaved text</h2>
        <p className="hint">This part goes away at the end of the foundation. Every name is made up.</p>
      </div>
      <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
        {LINKS.map(([name, to]) => <li key={to}><a className="text-(--link) underline" href={to}>{name}</a></li>)}
      </ul>
      <label className="grid gap-1.5">
        <span className="font-medium text-sm">Filter, written into the address</span>
        <Input size="lg" value={query.get("q") ?? ""} onChange={(e) => replaceAddress(path + (e.target.value ? "?" + new URLSearchParams({ q: e.target.value }) : ""))} />
      </label>
      <label className="grid gap-1.5">
        <span className="font-medium text-sm">Unsaved text</span>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Type here, then try to leave" />
      </label>
      <p className="hint">{text ? "Unsaved. Leaving asks first, except for the Gallery, which is let through as a test." : "Nothing unsaved."}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" aria-pressed={own} onClick={() => setOwn(!own)}>Use the page's own words</Button>
        <Button variant="outline" onClick={() => go("#/trash")}>Go to Trash by code</Button>
      </div>
    </section>
  );
}

/** On the Settings page only: what the Search, New prompt and Done keys work on until real pages have these parts. */
export function MadeUpShortcuts() {
  const search = useHotkeyLabel("search"), add = useHotkeyLabel("new"), done = useHotkeyLabel("paneldone"), [pressed, setPressed] = useState({ add: 0, done: 0 });
  return (
    <section className="panel grid max-w-2xl gap-4 p-4" aria-label="Shortcuts">
      <div>
        <h2 className="font-semibold text-[17px] leading-[1.35]">For testing only: shortcuts</h2>
        <p className="hint">This part goes away at the end of the foundation. The keys work from anywhere on this page.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input type="search" data-search="" className="max-w-85" aria-label="Test search" title={`Search (${search})`} placeholder="Search" defaultValue="koi pond" />
        <Kbd>{search}</Kbd>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" data-hotkey="new" onClick={() => setPressed((n) => ({ ...n, add: n.add + 1 }))}>New prompt<Kbd>{add}</Kbd></Button>
        <Button variant="outline" data-hotkey="paneldone" onClick={() => setPressed((n) => ({ ...n, done: n.done + 1 }))}>Done<Kbd>{done}</Kbd></Button>
        <p className="hint num" role="status">{`New prompt pressed ${pressed.add} times, Done ${pressed.done} times`}</p>
      </div>
    </section>
  );
}

const head = "font-semibold text-[17px] leading-[1.35]";
/** On the Settings page only: numbers that change by themselves. Hidden, they ask for nothing. */
export function MadeUpLive() {
  const connected = useConnected(), [shown, setShown] = useState(true);
  return (
    <section className="panel grid max-w-2xl gap-4 p-4" aria-label="Live numbers">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={head}>For testing only: live numbers</h2>
          <p className="hint" role="status">{connected ? "Connected to the server" : "Not connected. Trying again every 3 seconds"}</p>
        </div>
        <Button variant="outline" onClick={() => setShown(!shown)}>{shown ? "Hide the numbers" : "Show the numbers"}</Button>
      </div>
      {shown && <Numbers />}
    </section>
  );
}
function Numbers() {
  const usage = useQuery({ queryKey: ["usage", "overview"], queryFn: () => api<{ tokens: { input: number; output: number }; sessions: { total: number } }>("overview") }).data;
  const latest = useQuery({ queryKey: ["usage", "live", "sessions"], queryFn: () => api<{ title: string }[]>("sessions?limit=60") }).data;
  const library = useQuery({ queryKey: ["library", "list"], queryFn: () => api<{ total: number }>("prompts") }).data;
  const drawn = useRef(0);
  drawn.current++;
  const n = (v?: number) => v?.toLocaleString("en-US") ?? "Loading";
  const rows = [["Tokens", n(usage && usage.tokens.input + usage.tokens.output)], ["Sessions", n(usage?.sessions.total)], ["Latest session", latest ? latest[0]?.title ?? "None" : "Loading"], ["Library prompts", n(library?.total)], ["Times drawn", n(drawn.current)]];
  return <dl className="num grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="hint">{k}</dt><dd>{v}</dd></div>)}</dl>;
}

let undone = 0;
/** On the Settings page only. */
export function MadeUpToasts() {
  const b = (name: string, show: () => void) => <Button variant="outline" onClick={show}>{name}</Button>;
  return (
    <section className="panel grid max-w-2xl gap-4 p-4" aria-label="Messages">
      <div>
        <h2 className={head}>For testing only: messages</h2>
        <p className="hint">Nothing is really saved, moved or created.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {b("Worked", () => toast({ message: "Saved" }))}
        {b("Failed", () => toast({ message: "Couldn't save. Check that FlowlyStack is running.", kind: "failed" }))}
        {b("With Undo", () => toast({ message: `Moved “${NAMES["ps-tag"]}” to Trash`, action: "Undo", onAction: () => toast({ message: `Restored. Undo has run ${++undone} times` }) }))}
        {b("With a page to open", () => toast({ message: "Prompt created", action: "Open in Studio", onAction: () => go("#/studio/ps-1") }))}
        {b("A long one", () => toast({ message: `${LONG}. ${LONG}. ${LONG.slice(0, 80)}`, kind: "info", action: "Undo" }))}
        {b("In 3 seconds", () => setTimeout(() => toast({ message: "Couldn't save. This one came 3 seconds later.", kind: "failed" }), 3000))}
      </div>
      <p className="hint">Use the last one to open ⌘K or a question first: the message then lies in front of it.</p>
    </section>
  );
}
