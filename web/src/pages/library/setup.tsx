// The Capture setup card: where prompts are saved, Live sync and Import for each agent, and the hook to copy. Nothing is imported or synced
// until a button or switch is pressed. The hook text is only shown: the server never reads an agent's own settings.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDownIcon } from "lucide-react";
import { type ReactNode, type Ref, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { CopyButton } from "@/shared/copy-button";
import { Failed } from "@/shared/page";

type Hook = { snippet: unknown; settings_file: string };
type Setup = Hook & { dir: string; saved: number; in_docker: boolean; codex?: Hook };
type Agent = { label: string; available: boolean; enabled: boolean; imported: number; error: string | null };
type Imported = { imported: number; already: number };
type Past = { imported: number; skipped: number; files: number };

const Path = ({ children }: { children: ReactNode }) => <code className="rounded-md bg-(--sunken) px-1.5 py-0.5 font-mono text-sm [overflow-wrap:anywhere]">{children}</code>;
const Snippet = ({ text, name }: { text: string; name: string }) => <pre tabIndex={0} aria-label={name} className="max-h-28 overflow-auto rounded-lg border bg-(--sunken) px-3 py-2.5 font-mono text-sm">{text}</pre>;
const json = (hook: Hook) => JSON.stringify(hook.snippet, null, 2);
const Said = ({ children }: { children?: ReactNode }) => <p role="status" className="hint empty:hidden">{children}</p>;

export function CaptureSetup({ open, setOpen, card }: { open: boolean; setOpen: (open: boolean) => void; card: Ref<HTMLElement> }) {
  const client = useQueryClient();
  const setup = useQuery({ queryKey: ["library", "setup"], queryFn: () => api<Setup>("prompts/setup") });
  const sync = useQuery({ queryKey: ["library", "sync"], queryFn: () => api<Record<string, Agent>>("prompts/sync") });
  const [said, setSaid] = useState<Record<string, string>>({}), [busy, setBusy] = useState<Record<string, boolean>>({});
  const nothing = setup.data?.saved === 0;
  useEffect(() => { if (nothing) setOpen(true); }, [nothing, setOpen]);

  const reload = () => client.invalidateQueries({ queryKey: ["library"] });
  const say = (key: string, words: string) => setSaid((s) => ({ ...s, [key]: words }));
  /** One press at a time for each button or switch; the card and the list are loaded again afterwards. */
  const act = async (key: string, run: () => Promise<string>, failed: string) => {
    if (busy[key]) return;
    setBusy((b) => ({ ...b, [key]: true }));
    say(key, "");
    try { say(key, await run()); } catch { say(key, failed); }
    await reload();
    setBusy((b) => ({ ...b, [key]: false }));
  };
  const live = (id: string, on: boolean, failed: string) => act("live-" + id, async () => {
    await api("prompts/sync/" + encodeURIComponent(id), { method: "PUT", body: { enabled: on } });
    return "";
  }, failed);

  if (!setup.data && setup.errorUpdateCount) return <Failed retry={() => setup.refetch()}>Capture setup could not be loaded.</Failed>;
  const s = setup.data, claude = sync.data?.claude, others = Object.entries(sync.data ?? {}).filter(([id, a]) => a.available && id !== "claude");
  return (
    <section ref={card} className="panel" aria-label="Capture setup">
      <h2>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl p-4 text-left focus-visible:outline-2 focus-visible:-outline-offset-2">
          <span className="flex items-center gap-2 font-semibold text-[17px] leading-[1.35]"><ChevronDownIcon aria-hidden="true" className={cn("size-4 text-(--soft)", !open && "-rotate-90")} />Capture setup</span>
          {s && <span className="hint num">{s.saved} saved</span>}
        </button>
      </h2>
      {open && s && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 border-t p-4">
          <p>Prompts are saved to <Path>{s.dir}</Path>. To capture new Claude Code prompts with no setup, turn on Live sync: it reads your transcripts.</p>
          {!sync.data && sync.errorUpdateCount > 0 && <Failed retry={() => sync.refetch()}>Live sync and Import could not be loaded.</Failed>}
          {claude && (
            <AgentRow name="Claude Code" agent={claude} busy={busy["live-claude"]} set={(on) => live("claude", on, "Could not change live sync")}>
              <Said>{said["live-claude"]}</Said>
            </AgentRow>
          )}
          <p>Or, to capture each prompt the moment you send it, add this hook to <Path>{s.settings_file}</Path> (you can use both):</p>
          <Snippet name="Claude Code hook" text={json(s)} />
          <div className="flex flex-wrap items-center gap-2 pointer-coarse:gap-4">
            <CopyButton text={json(s)} label="Copy hook JSON" />
            <Button
              variant="outline" size="sm" loading={busy.past}
              onClick={() => act("past", async () => {
                say("past", "Importing…");
                const r = await api<Past>("prompts/import", { method: "POST" });
                if (r.files) return `Imported ${r.imported}, skipped ${r.skipped} already saved`;
                return "No Claude Code history found. " + (s.in_docker
                  ? "In Docker, set CLAUDE_PROJECTS_DIR in your .env file (see Connect Claude Code and Codex in the docs), then run docker compose up -d."
                  : "Claude Code writes it to ~/.claude/projects once you have used it.");
              }, "Import failed")}
            >Import past prompts from transcripts</Button>
            <Said>{said.past}</Said>
          </div>
          {others.length > 0 && <h3 className="hint mt-1">Other agents</h3>}
          {others.map(([id, a]) => (
            <div key={id} data-agent={id} className="grid grid-cols-[minmax(0,1fr)] gap-3">
              <AgentRow name={a.label} agent={a} busy={busy["live-" + id]} set={(on) => live(id, on, `Could not change live sync for ${a.label}`)}
                button={
                  <Button
                    variant="outline" size="sm" loading={busy["import-" + id]} aria-label={`Import ${a.label} prompts`}
                    onClick={() => act("import-" + id, async () => {
                      const r = await api<Imported>(`prompts/sync/${encodeURIComponent(id)}/import`, { method: "POST" });
                      return `Imported ${r.imported} · ${r.already} already saved`;
                    }, "Could not import")}
                  >Import</Button>
                }
              >
                <Said>{said["import-" + id]}</Said>
                <Said>{said["live-" + id] || (a.enabled ? `Live sync on for ${a.label}: new prompts arrive within seconds` : `Live sync off for ${a.label}`)}</Said>
              </AgentRow>
              {id === "codex" && s.codex && (
                <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
                  <p>To capture Codex prompts the moment you send them, add this hook to <Path>{s.codex.settings_file}</Path> (merge it with any hooks already there), then run <Path>/hooks</Path> in the Codex CLI and trust it: Codex only runs hooks you have reviewed. Live sync also works for the Codex app and VS Code, because it reads Codex's session files.</p>
                  <Snippet name="Codex hook" text={json(s.codex)} />
                  <div><CopyButton text={json(s.codex)} label="Copy hook JSON" /></div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Name, how many were imported, Import when there is one, and the Live sync switch at the right edge. */
function AgentRow({ name, agent, busy, set, button, children }: { name: string; agent: Agent; busy?: boolean; set: (on: boolean) => void; button?: ReactNode; children?: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <strong className="min-w-32 font-medium">{name}</strong>
        <span className="hint num">{agent.imported} imported{agent.error ? ` · ${agent.error}` : ""}</span>
        {button}
        <label className="ms-auto flex cursor-pointer items-center gap-2 font-medium text-sm">
          <Switch aria-label={`Live sync for ${name}`} checked={agent.enabled} disabled={busy} onCheckedChange={set} />Live sync
        </label>
      </div>
      {children}
    </div>
  );
}
