// The MCP section, with today's words (../frontend/js/settings.js). Everything here works at once, never through the page's Save.
// A token is a secret: the server sends it once, when it is made. It lives only in the state of McpScope, which is gone when the section
// closes; what goes into the query cache is the list without it. The three lists (info, tokens, activity) load and fail apart.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckIcon } from "lucide-react";
import { createContext, type ReactNode, useContext, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { ago } from "@/lib/time";
import { toast } from "@/lib/toast";
import { refreshTrash } from "@/lib/trash";
import { useConfirm } from "@/shared/confirm";
import { CopyButton } from "@/shared/copy-button";
import { TextField } from "@/shared/fields";
import { FormDialog } from "@/shared/form-dialog";
import { inline } from "@/shared/inline";
import { CodeLine, ItemCard, ItemCards } from "@/shared/item-card";
import { Warning } from "@/shared/warning";
import { pick, why } from "./account";
import { isLoopback } from "./connections";
import type { Data } from "./rows";

export type McpKind = "switch" | "hidden" | "endpoint" | "tokens" | "connect" | "activity";
type Info = { python: string; bridge: string; local: boolean; tools: { read: number; write: number } };
type Token = { id: string; name: string; scope: "read" | "write"; created: number; last_used: number; tail: string };
type Made = Token & { token: string };
type Entry = { id: string; time: number; token: string; what: string; title: string; open: string; undone: number; note: string };

const SETTINGS = ["settings"], INFO = ["mcp", "info"], TOKENS = ["mcp", "tokens"], ACTIVITY = ["mcp", "activity"];
const address = () => `${location.origin}/mcp`;
const title = () => document.getElementById("set-title");
const failed = (message: string) => toast({ kind: "failed", message });

// Asked each time the section opens, and forgotten when it closes, so an old list is never shown for a failed answer
const useInfo = () => useQuery({ queryKey: INFO, queryFn: () => api<Info>("mcp/info"), gcTime: 0 });
const useTokens = () => useQuery({ queryKey: TOKENS, gcTime: 0, queryFn: async () => {
  try { return (await api<{ tokens: Token[] }>("auth/mcp-tokens")).tokens; } catch (e) { throw new Error(await why(e)); }   // also notices that the session has ended
} });
const useActivity = () => useQuery({ queryKey: ACTIVITY, queryFn: async () => (await api<{ items: Entry[] }>("mcp/activity")).items, gcTime: 0 });

// ---- what the rows share: the token that was just made, and the dialog that shows it once
const Scope = createContext<{ fresh?: Made; setFresh: (f: (now?: Made) => Made | undefined) => void; show: (made: Made, title: string) => void }>({ setFresh: () => {}, show: () => {} });

export function McpScope({ children }: { children: ReactNode }) {
  const [fresh, setFresh] = useState<Made>(), [shown, setShown] = useState<{ made: Made; title: string }>(), [open, setOpen] = useState(false);
  const show = (made: Made, title: string) => { setFresh(made); setShown({ made, title }); setOpen(true); };
  return (
    <Scope value={{ fresh, setFresh, show }}>
      {children}
      <FormDialog
        open={open} onCancel={() => {}} cancel={null} onGone={() => setShown(undefined)} title={shown?.title ?? ""} confirm="I saved it"
        intro="This is the only time the token is shown. Copy it into the app that needs it now (or use the setup text that stays on this page until you leave it)."
        submit={() => { setOpen(false); toast({ message: "The setup text below now contains the token." }); }}
        extra={shown && <CopyButton text={shown.made.token} autoFocus />}
      >
        {shown && <><CodeLine>{shown.made.token}</CodeLine><p className="hint [overflow-wrap:anywhere]">{shown.made.name} · {shown.made.scope === "write" ? "read and write" : "read only"}</p></>}
      </FormDialog>
    </Scope>
  );
}

/** While a list is loading, and when it could not be loaded. After a Try again that helped, the button is gone and the title has the focus. */
function Missing({ q, children }: { q: { isError: boolean; refetch: () => Promise<{ isError: boolean }> }; children: string }) {
  const [asking, setAsking] = useState(false), button = useRef<HTMLButtonElement>(null);
  if (!q.isError && !asking) return <p role="status" className="hint">Looking…</p>;
  const again = async () => {
    setAsking(true);
    const { isError } = await q.refetch();
    setAsking(false);
    requestAnimationFrame(() => (isError ? button.current : title())?.focus({ preventScroll: true }));
  };
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3">
      <p className="hint text-(--bad)">{children}</p>
      <Button ref={button} variant="outline" size="sm" loading={asking} onClick={again}>Try again</Button>
    </div>
  );
}

// ---- the two switches: at once. A press shows at once too, and goes back when the server refuses; the next one waits for the answer
const SWITCHES = {
  switch: { key: "enabled", on: "MCP is on.", off: "MCP is off. Agents are turned away." },
  hidden: { key: "share_hidden", on: "Agents can now read hidden Lattice runs.", off: "Hidden Lattice runs are kept from agents." },
} as const;

export function McpSwitch({ kind, data, labelledBy, describedBy }: { kind: "switch" | "hidden"; data: Data; labelledBy: string; describedBy: string }) {
  const { key, on, off } = SWITCHES[kind], client = useQueryClient(), id = useId(), running = useRef(false), [wanted, setWanted] = useState<boolean>();
  const now = !!data.sections.mcp[key], tools = useInfo().data?.tools, tokens = useTokens().data;
  const change = async (to: boolean) => {
    if (running.current) return;
    running.current = true;
    setWanted(to);
    try {
      const values = await api<Record<string, unknown>>("settings/mcp", { method: "PUT", body: { [key]: to } });
      await client.cancelQueries({ queryKey: SETTINGS });   // an answer from before the change must not come after it
      client.setQueryData<Data>(SETTINGS, (d) => d && { ...d, sections: { ...d.sections, mcp: values } });
      toast({ message: to ? `${on}${kind === "switch" && tokens && !tokens.length ? " Make a token next." : ""}` : off });
    } catch (e) { failed(`Could not change it: ${await why(e)}`); }
    setWanted(undefined);
    running.current = false;
  };
  let text = now ? "Shared with agents" : "Kept from agents";
  if (kind === "switch") {
    text = now ? "On" : "Off";
    if (now && tools) {
      text += ` · ${tools.read} read tool${tools.read === 1 ? "" : "s"}`;
      if (tools.write) text += ` + ${tools.write} write${tokens && !tokens.some((t) => t.scope === "write") ? " (no token may write yet)" : ""}`;
    }
  }
  return (   // the switch is first where the row is narrow and last where it is wide, so it never moves when the text changes
    <div className="flex items-start gap-3 @2xl:flex-row-reverse @2xl:items-center">
      <Switch aria-labelledby={labelledBy} aria-describedby={`${describedBy} ${id}`} checked={wanted ?? now} onCheckedChange={change} />
      <span id={id} role="status" className="hint num @2xl:max-w-56 @2xl:text-end @5xl:max-w-none">{text}</span>
    </div>
  );
}

export const McpAddress = () => (
  <div className="flex flex-wrap items-center gap-2"><CodeLine>{address()}</CodeLine><CopyButton text={address()} /></div>
);

// ---- tokens. The server answers each change with the whole record, so the list follows without being loaded again
function useTokenList() {
  const client = useQueryClient();
  return (f: (all: Token[]) => Token[]) => {
    client.setQueryData<Token[]>(TOKENS, (all) => all && f(all));
    client.refetchQueries({ queryKey: TOKENS });   // and what was changed elsewhere; when it fails, the list stays
  };
}
const listed = ({ id, name, scope, created, last_used, tail }: Token): Token => ({ id, name, scope, created, last_used, tail });   // never the token itself

export function McpNew() {
  const { show } = useContext(Scope), change = useTokenList(), running = useRef(false);
  const make = async () => {
    if (running.current) return;
    running.current = true;
    try {
      const made = await api<Made>("auth/mcp-tokens", { method: "POST", body: {} });
      change((all) => [...all.filter((t) => t.id !== made.id), listed(made)]);
      show(made, "Your new token");
    } catch (e) { failed(`Could not make a token: ${await why(e)}`); }
    running.current = false;
  };
  return <Button variant="outline" size="sm" onClick={make}>New token</Button>;
}

export function McpTokens() {
  const q = useTokens(), { show, setFresh } = useContext(Scope), change = useTokenList(), [question, dialog] = useConfirm();
  const [rename, setRename] = useState<{ open: boolean; of?: Token; round: number }>({ open: false, round: 0 }), running = useRef(false), next = useRef<() => void>(undefined);
  const put = (t: Token) => change((all) => all.map((x) => (x.id === t.id ? listed(t) : x)));
  /** After a refusal the list is loaded again: the token may have been changed or revoked elsewhere. */
  const refused = async (what: string, e: unknown) => { failed(`${what}: ${await why(e)}`); change((all) => all); };

  const setScope = async (t: Token, scope: Token["scope"]) => {
    if (running.current) return;
    running.current = true;
    try {
      put(await api<Token>(`auth/mcp-tokens/${t.id}`, { method: "PATCH", body: { scope } }));
      toast({ message: scope === "write" ? "This token can now save things." : "This token is read-only again." });
    } catch (e) { await refused("Could not change it", e); }
    running.current = false;
  };
  const allow = (t: Token) => question({
    title: `Allow ${t.name} to write?`, confirm: "Allow writing", plain: true, run: () => setScope(t, "write"),
    message: "An agent that uses this token will be able to save new prompts, new versions of your Studio prompts, new Linkshell projects, and entities and links in your Lattice (each link must quote the item it comes from). It can never delete anything, and everything it makes is listed under Recent agent activity with an Undo.",
  });
  const regen = (t: Token) => question({
    title: `Regenerate ${t.name}?`, confirm: "Regenerate", plain: true, message: "The current token stops working at once. You get a new one to put into the app that uses it. The name stays.",
    run: async () => {
      try {
        const made = await api<Made>(`auth/mcp-tokens/${t.id}/regen`, { method: "POST" });
        put(made);
        next.current = () => show(made, `${made.name}: new token`);
      } catch (e) { await refused("Could not regenerate", e); }
    },
    gone: () => { next.current?.(); next.current = undefined; },   // one dialog after the other, so the focus comes back to Regen at the end
  });
  const revoke = (t: Token) => question({
    title: `Revoke ${t.name}?`, confirm: "Revoke", message: "The app using this token stops working at once. You can make a new token any time.",
    run: async () => {
      try { await api(`auth/mcp-tokens/${t.id}`, { method: "DELETE" }); } catch (e) { await refused("Could not revoke", e); return; }
      setFresh((f) => (f?.id === t.id ? undefined : f));
      change((all) => all.filter((x) => x.id !== t.id));
      toast({ message: "Token revoked." });
      return title();   // the card is gone (S2)
    },
  });
  const renamed = (t: Token) => {
    put(t);
    setFresh((f) => (f?.id === t.id ? { ...f, name: t.name } : f));
    setRename((r) => ({ ...r, open: false }));
  };

  return (
    <>
      {!q.data ? <Missing q={q}>Could not load the tokens.</Missing>
        : !q.data.length ? <p className="hint">No tokens yet. Press New token. Make one for each app you connect, so you can cut one off without touching the others.</p>
        : (
          <ItemCards aria-label="Tokens">
            {q.data.map((t) => {
              const name = `tok-${t.id}`, of = { variant: "outline", size: "sm", "aria-describedby": name } as const;
              return (
                <ItemCard
                  key={t.id} data-token={t.id} nameId={name} name={t.name} chips={[t.scope === "write" ? "Read and write" : "Read only"]}
                  buttons={
                    <>
                      <Button {...of} onClick={() => (t.scope === "write" ? setScope(t, "read") : allow(t))}>{t.scope === "write" ? "Make read-only" : "Allow writing"}</Button>
                      <Button {...of} onClick={() => setRename((r) => ({ open: true, of: t, round: r.round + 1 }))}>Rename</Button>
                      <Button {...of} onClick={() => regen(t)}>Regen</Button>
                      <Button {...of} variant="destructive-outline" onClick={() => revoke(t)}>Revoke</Button>
                    </>
                  }
                >
                  <CodeLine>fls_…{t.tail}</CodeLine>
                  <p className="hint num">Made {ago(t.created)} · {t.last_used ? `last used ${ago(t.last_used)}` : "never used"}</p>
                </ItemCard>
              );
            })}
          </ItemCards>
        )}
      {rename.of && <RenameDialog key={rename.round} of={rename.of} open={rename.open} close={() => setRename((r) => ({ ...r, open: false }))} renamed={renamed} />}
      {dialog}
    </>
  );
}

/** The old name is selected, so typing replaces it. What was typed stays when the server refuses it (S6). */
function RenameDialog({ of, open, close, renamed }: { of: Token; open: boolean; close: () => void; renamed: (t: Token) => void }) {
  const [name, setName] = useState(of.name), [error, setError] = useState(""), field = useRef<HTMLInputElement>(null);
  const submit = async () => {
    if (!name.trim()) { setError("Give the token a name."); pick(field.current); return; }
    try { renamed(await api<Token>(`auth/mcp-tokens/${of.id}`, { method: "PATCH", body: { name: name.trim() } })); } catch (e) { setError(await why(e)); pick(field.current); }
  };
  return (
    <FormDialog open={open} onCancel={close} title="Rename token" confirm="Save" submit={submit} error={error}>
      <TextField
        inputRef={field} label="Name" maxLength={60} placeholder="For example Claude Desktop" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.currentTarget.select()}
        hint="The app or computer it is for, so you can tell tokens apart. The token itself does not change."
      />
    </FormDialog>
  );
}

// ---- the setup of a client: an explanation, what is in the way, and a text to copy, exactly as the client needs it
const CLIENTS = { code: "Claude Code", desktop: "Claude Desktop", other: "Other apps" };
type Client = keyof typeof CLIENTS;
const NOTES: Record<Client, string> = {
  code: "For **Claude Code** in a terminal **and the Code tab of the Claude desktop app** (they share one setup). Run this in a terminal, then start a **new** session and type `/context` to see the flowlystack tools (in a terminal `/mcp` works too). `--scope user` makes it available in every project. After Regen, or if it says the server already exists, run `claude mcp remove flowlystack -s user` first, then this command again.",
  desktop: "Adds a **flowlystack** switch to the **Connectors** list of the Claude desktop app (**+ > Connectors**), so you can turn FlowlyStack on or off there. The Code tab already works without it through Claude Code above; use this one when you want the switch. The app cannot take an address, so it starts a small bridge program instead. **Quit the app completely (Cmd+Q) before you edit its config file**: the app rewrites that file when it closes and would delete your entry. Add the `flowlystack` entry inside `\"mcpServers\"` (keep any servers already there, with a comma between them), save, then open the app again. The file is `~/Library/Application Support/Claude/claude_desktop_config.json` on a Mac (put the path in quotes in a terminal: it has a space) and `%APPDATA%\\Claude\\claude_desktop_config.json` on Windows. Not `Connectors → Add custom connector`: that one only takes a public https address. Confirmed on a Mac; the app changes often.",
  other: "For apps that take an address (Cursor, Windsurf, Cline and others). They all need the address and an `Authorization: Bearer` header; the field names differ a little. VS Code keeps the same entry under `\"servers\"` instead of `\"mcpServers\"`, and Windsurf calls the address `serverUrl`.",
};
/** Undefined while the paths on the server's computer are not known: a made-up path would look right and not work (Q3). */
function setupText(client: Client, token: string, info?: Info) {
  const url = address(), json = (entry: object) => JSON.stringify({ mcpServers: { flowlystack: entry } }, null, 2);
  if (client === "code") return `claude mcp add --scope user --transport http flowlystack ${url} --header "Authorization: Bearer ${token}"`;
  if (client === "other") return json({ type: "http", url, headers: { Authorization: `Bearer ${token}` } });
  return info && json({ command: info.python, args: [info.bridge], env: { FLOWLYSTACK_MCP_URL: url, FLOWLYSTACK_MCP_TOKEN: token } });
}

export function McpConnect({ data }: { data: Data }) {
  const [client, setClient] = useState<Client>("code"), { fresh } = useContext(Scope), info = useInfo();
  const text = setupText(client, fresh?.token ?? "YOUR_TOKEN", info.data);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <SegmentedControl size="sm" role="group" aria-label="Client">
        {(Object.keys(CLIENTS) as Client[]).map((c) => <SegmentedControlItem key={c} className="max-sm:px-1 max-sm:text-xs sm:text-xs" aria-pressed={client === c} data-pressed={client === c ? "" : undefined} onClick={() => setClient(c)}>{CLIENTS[c]}</SegmentedControlItem>)}
      </SegmentedControl>
      <p data-note="" className="hint max-w-[96ch] leading-[1.6] [overflow-wrap:anywhere]">{inline(NOTES[client])}</p>
      {client === "desktop" && info.data && !info.data.local && <Warning>{inline("You opened FlowlyStack from another computer. The paths below are on the computer that runs FlowlyStack, and Claude Desktop runs the bridge on its own computer. Copy `backend/mcp_stdio.py` there and change the two paths, or use Claude Code or another app that takes an address.")}</Warning>}
      {location.protocol === "http:" && !isLoopback(location.href) && <Warning>This address is not encrypted. Before a token crosses a network, open FlowlyStack through your HTTPS proxy and copy the setup from there.</Warning>}
      {!data.sections.mcp.enabled && <Warning>MCP is switched off above, so a client cannot connect yet.</Warning>}
      {fresh && <p data-fresh="" className="hint flex items-start gap-2"><CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-(--ok)" /><span className="min-w-0 [overflow-wrap:anywhere]">This text contains the token “{fresh.name}” you just made. It is forgotten when you leave this page.</span></p>}
      {text === undefined ? <Missing q={info}>Could not load the setup text.</Missing> : (
        <div className="flex items-start gap-3 rounded-lg border bg-(--page) p-3 max-sm:flex-col">
          <pre role="group" aria-label="Setup text" tabIndex={0} className="min-w-0 max-w-full flex-1 self-center overflow-x-auto rounded-sm px-1 py-0.5 font-mono text-sm focus-visible:outline-2 max-sm:w-full"><code>{text}</code></pre>
          <CopyButton text={text} />
        </div>
      )}
    </div>
  );
}

// ---- what agents saved
export function McpActivity() {
  const q = useActivity(), client = useQueryClient(), [question, dialog] = useConfirm(), running = useRef(false), list = useRef<HTMLUListElement>(null);
  const load = () => client.refetchQueries({ queryKey: ACTIVITY });   // nothing happens when the section has been left
  const change = (f: (all: Entry[]) => Entry[]) => client.setQueryData<Entry[]>(ACTIVITY, (all) => all && f(all));
  const once = async (f: () => Promise<void>) => { if (running.current) return; running.current = true; await f(); running.current = false; };
  const refresh = () => once(async () => {
    const r = await q.refetch();
    if (r.isError) failed(`Could not load the activity: ${await why(r.error)}`);
  });
  /** Only lines of this list are gone; the prompts and projects stay. The message's Undo puts them back, also after the section was left. */
  const removed = (entries: unknown[], message: string) => {
    toast({ message, action: "Undo", onAction: async () => {
      try { await api("mcp/activity/restore", { method: "POST", body: { removed: entries } }); } catch (e) { failed(`Could not restore: ${await why(e)}`); }
      load();
    } });
    load();
  };
  const remove = (a: Entry) => once(async () => {
    try {
      const r = await api<{ removed: unknown[] }>(`mcp/activity/${a.id}`, { method: "DELETE" });
      change((all) => all.filter((x) => x.id !== a.id));
      removed(r.removed, "Removed from the list. The prompt or project stays.");
      title()?.focus({ preventScroll: true });   // the card is gone (S2)
    } catch (e) { failed(await why(e)); await load(); kept(a.id); }
  });
  const clear = () => question({
    title: "Delete all agent activity?", confirm: "Delete all",
    message: "This clears the whole list, also older entries that are not shown here, and their Undo buttons. The prompts and projects agents made are not touched (find them in Studio, Linkshell or the Trash). You can undo this right after.",
    run: async () => {
      try {
        const r = await api<{ removed: unknown[] }>("mcp/activity", { method: "DELETE" }), n = r.removed.length;   // the page may show fewer (S9)
        change(() => []);
        removed(r.removed, `Cleared ${n} ${n === 1 ? "entry" : "entries"}. The prompts and projects stay.`);
        return title();
      } catch (e) { failed(await why(e)); load(); }
    },
  });
  /** When the button that was pressed is gone: the card's Delete, or the section title when the card is gone too (S2). */
  const kept = (id: string) => requestAnimationFrame(() => {
    const now = document.activeElement;
    if (now && now !== document.body) return;
    (list.current?.querySelector<HTMLElement>(`[data-act="${id}"] [data-delete]`) ?? title())?.focus({ preventScroll: true });
  });
  const undo = (a: Entry) => once(async () => {
    try {
      const { note } = await api<{ note: string }>(`mcp/activity/${a.id}/undo`, { method: "POST" });
      change((all) => all.map((x) => (x.id === a.id ? { ...x, undone: 1, note } : x)));
      toast({ message: note });
      refreshTrash(client);   // it may have moved a prompt or a project there
    } catch (e) { failed(await why(e)); }
    await load();
    kept(a.id);
  });

  return (
    <div className="grid gap-3">
      {!q.data ? <Missing q={q}>Could not load the agent activity.</Missing> : (
        <>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={refresh}>Refresh</Button>
            {q.data.length > 0 && <Button variant="destructive-outline" size="sm" onClick={clear}>Delete all</Button>}
          </div>
          {!q.data.length ? <p className="hint">Nothing yet. When an agent with a write token saves something, it appears here with an Undo.</p> : (
            <ItemCards ref={list} aria-label="Recent agent activity">
              {q.data.map((a) => {
                const name = `act-${a.id}`, of = { variant: "outline", size: "sm", "aria-describedby": name } as const;
                return (
                  <ItemCard
                    key={a.id} data-act={a.id} nameId={name} name={`${a.what} “${a.title || "Untitled"}”`} chips={a.undone ? ["Undone"] : []}
                    buttons={
                      <>
                        {!a.undone && <Button {...of} render={<a href={a.open} />}>Open</Button>}
                        {!a.undone && <Button {...of} onClick={() => undo(a)}>Undo</Button>}
                        <Button {...of} data-delete="" variant="destructive-outline" onClick={() => remove(a)}>Delete</Button>
                      </>
                    }
                  >
                    <p className="hint num [overflow-wrap:anywhere]">{ago(a.time)} · token {a.token}{a.note && ` · ${a.note}`}</p>
                  </ItemCard>
                );
              })}
            </ItemCards>
          )}
        </>
      )}
      {dialog}
    </div>
  );
}
