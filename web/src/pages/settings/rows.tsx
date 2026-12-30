// The rows of one section: name, explanation, and the control at the right edge (under the text when there is no room).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MoonIcon, SunIcon, SunMoonIcon } from "lucide-react";
import { Fragment, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "@/lib/api";
import { comboOf, isMac, label as keyLabel, mayShare } from "@/lib/hotkeys";
import { askAddSamples, askRemoveSamples, hasSamples, samplesLine, useSamples } from "@/lib/samples";
import { type Mode, setMode, useMode } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { AccountRow } from "./account";
import { CheckRow, type Runtime, RuntimesRow } from "./connections";
import { AreaField, Info, LineField } from "./inputs";
import { McpActivity, McpAddress, McpConnect, McpNew, McpScope, McpSwitch, McpTokens } from "./mcp";
import { EmbedRow, ModelRow } from "./models";
import type { Row, Section } from "./sections";

export type Data = {
  sections: Record<string, Record<string, unknown>>;
  sources: Record<string, "env" | "settings" | "config" | "default">;
  defaults: Record<string, Record<string, unknown>>;
  readonly: { "assistant.default_instructions"?: string; "hotkeys.reserved": string[]; "hotkeys.labels": Record<string, string> };
  runtimes: Runtime[];
};
export type Edits = Record<string, unknown>;
export const at = (o: unknown, path: string) => path.split(".").reduce<unknown>((d, k) => (d && typeof d === "object" ? (d as Record<string, unknown>)[k] : undefined), o);

/** Asking the connections again: "ollama", the id of a connection, or "" while nobody asked. `shown`: the answer is shown beside Check connection. */
export type Asking = { who: string; shown: boolean; ask: (who: string) => Promise<void> };
/** `errors`: why a field can't be saved, by its path. `refuse` sets one; a change of the field takes it away. */
type Props = { section: Section; data: Data; edits: Edits; edit: (path: string, value: unknown) => void; errors: Record<string, string>; refuse: (path: string, why: string) => void; asking: Asking };

export function Rows({ section, data, edits, edit, errors, refuse, asking }: Props) {
  const value = (path: string) => (path in edits ? edits[path] : at(data.sections, path));
  const rec = useRecorder(section, data, value, edit);
  const rows = section.rows, Around = section.id === "mcp" ? McpScope : Fragment;   // the token that was just made is forgotten with it
  return (
    <Around>
      <div className="px-6 pb-2 max-sm:px-4">
        {rows.map((r, i) => (
          <Fragment key={"path" in r ? r.path : r.id}>
            {r.kind === "hotkey" && r.group !== (rows[i - 1] as { group?: string } | undefined)?.group && <h3 className="border-b pt-6 pb-2 font-semibold text-base">{r.group}</h3>}
            <RowView row={r} data={data} value={value} edit={edit} errors={errors} refuse={refuse} asking={asking} rec={rec} />
          </Fragment>
        ))}
      </div>
    </Around>
  );
}

const SOURCE = { env: ["Environment", "Set by an environment variable; change it there."], config: ["Config file", "Set in flowlystack.config.json."] } as const;

function RowView({ row: r, data, value, edit, errors, refuse, asking, rec }: Omit<Props, "section" | "edits"> & { row: Row; value: (path: string) => unknown; rec: Recorder }) {
  const id = useId(), source = "path" in r ? data.sources[r.path] : undefined, from = source === "env" || source === "config" ? SOURCE[source] : null;
  const locked = source === "env", described = `${id}-desc${from ? ` ${id}-from` : ""}`;
  let control: ReactNode = null, under: ReactNode = null, below: ReactNode = null;   // at the right edge, under the row's text, over the whole width
  const field = "path" in r ? { id, describedBy: described, value: value(r.path), locked, error: errors[r.path], edit: (v: string) => edit(r.path, v) } : undefined;
  if (r.kind === "theme") control = <ThemeChoice labelledBy={`${id}-name`} />;
  else if (r.kind === "samples") [control, under] = SamplesRow();
  else if (r.kind === "version") control = <Version />;
  else if (r.kind === "account") [control, under] = AccountRow({ kind: r.id });
  else if (r.kind === "bool") control = <Switch aria-labelledby={`${id}-name`} aria-describedby={described} checked={!!value(r.path)} disabled={locked} onCheckedChange={(on) => edit(r.path, on)} />;
  else if (r.kind === "hotkey") { const [c, u] = rec.control(r, `${id}-desc`); control = c; under = u; }
  else if (r.kind === "text" || r.kind === "number") control = <LineField row={r} {...field!} refuse={(why) => refuse(r.path, why)} />;
  else if (r.kind === "textarea") below = <AreaField {...field!} builtIn={r.builtIn && data.readonly[r.builtIn]} />;
  else if (r.kind === "check") control = <CheckRow asking={asking} describedBy={described} />;
  else if (r.kind === "runtimes") [control, below] = RuntimesRow({ data, asking });
  else if (r.kind === "model") control = <ModelRow id={id} describedBy={described} provider={String(value(r.paths[0]) ?? "")} model={String(value(r.paths[1]) ?? "")} pick={(provider, model) => { edit(r.paths[0], provider); edit(r.paths[1], model); }} />;
  else if (r.kind === "embed") control = <EmbedRow id={id} describedBy={described} model={String(value(r.path) ?? "")} pick={(m) => edit(r.path, m)} />;
  else if (r.kind === "mcp") {
    if (r.id === "switch" || r.id === "hidden") control = <McpSwitch kind={r.id} data={data} labelledBy={`${id}-name`} describedBy={described} />;
    else if (r.id === "endpoint") below = <McpAddress />;
    else if (r.id === "tokens") { control = <McpNew />; below = <McpTokens />; }
    else if (r.id === "connect") below = <McpConnect data={data} />;
    else below = <McpActivity />;
  }
  return (
    <div data-row={"path" in r ? r.path : r.id} className={cn("grid items-center gap-x-8 gap-y-3 border-b py-4 last:border-b-0", control && "@2xl:grid-cols-[minmax(0,1fr)_auto]")}>
      <div className="grid min-w-0 gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span id={`${id}-name`} className="font-medium text-[15px]">{r.label}</span>
          {r.kind === "number" && r.tip && <Info about={r.label}>{r.tip}</Info>}
          {from && (
            <Tooltip>
              <TooltipTrigger render={<span tabIndex={0} className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-2" />}><Badge data-tone="plain">{from[0]}</Badge></TooltipTrigger>
              <TooltipPopup>{from[1]}</TooltipPopup>
            </Tooltip>
          )}
          {from && <span id={`${id}-from`} className="sr-only">{from[1]}</span>}
        </div>
        <p id={`${id}-desc`} className="hint max-w-[64ch]">{r.desc}</p>
        {under}
      </div>
      {control && <div className="flex min-w-0 flex-col items-start gap-1 @2xl:items-end">{control}</div>}
      {below && <div className={cn("min-w-0", control && "@2xl:col-span-2")}>{below}</div>}
    </div>
  );
}

const MODES: { id: Mode; label: string; icon: typeof SunIcon }[] = [{ id: "system", label: "System", icon: SunMoonIcon }, { id: "light", label: "Day", icon: SunIcon }, { id: "dark", label: "Night", icon: MoonIcon }];
/** Applies at once, no Save. It follows a change made in the top bar or the account menu. */
function ThemeChoice({ labelledBy }: { labelledBy: string }) {
  const current = useMode();
  return (
    <SegmentedControl size="sm" role="group" aria-labelledby={labelledBy}>
      {MODES.map(({ id, label, icon: Icon }) => (
        <SegmentedControlItem key={id} className="sm:text-xs" aria-pressed={current === id} data-pressed={current === id ? "" : undefined} onClick={() => setMode(id)}>
          <Icon />{label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

/** The button, and what is there now under the row text, so the button stays at the right edge. */
function SamplesRow(): [ReactNode, ReactNode] {
  const s = useSamples(), client = useQueryClient(), [asking, setAsking] = useState(false);
  if (!s.data) {
    if (!s.isError) return [null, null];
    const again = async () => { setAsking(true); await s.refetch(); setAsking(false); };
    return [<Button key="b" variant="outline" size="sm" loading={asking} onClick={again}>Try again</Button>, <p key="u" role="alert" className="hint text-(--bad)">Could not read the sample content status.</p>];
  }
  const here = hasSamples(s.data);
  return [
    here
      ? <Button key="b" data-samples-button="" variant="destructive-outline" size="sm" onClick={() => askRemoveSamples(client)}>Remove sample content</Button>
      : <Button key="b" data-samples-button="" variant="outline" size="sm" onClick={() => askAddSamples(client)}>Add sample content</Button>,
    here ? <p key="u" role="status" className="hint max-w-[64ch]">{samplesLine(s.data)}</p> : null,
  ];
}

function Version() {
  const about = useQuery({ queryKey: ["about"], queryFn: () => api<{ name: string; version: string }>("about"), staleTime: Infinity });
  const v = about.data?.version, known = v && v !== "unknown";
  return (
    <div className="flex flex-wrap items-center gap-3">
      <b className="num font-semibold">{known ? `v${v}` : about.isPending ? "" : "unknown"}</b>
      <Button variant="outline" size="sm" render={<a href="#/whatsnew" />}>What's new</Button>
    </div>
  );
}

// ---- shortcuts: press the button, then the keys. Esc, a click elsewhere or a second click cancels. While it waits, it gets every key first:
// no other shortcut works, ⌘K neither.
type Recorder = { control: (r: Extract<Row, { kind: "hotkey" }>, describedBy: string) => [ReactNode, ReactNode] };

function useRecorder(section: Section, data: Data, value: (path: string) => unknown, edit: Props["edit"]): Recorder {
  const [waiting, setWaiting] = useState(""), [notes, setNotes] = useState<Record<string, string>>({});
  const now = useRef({ waiting, value, data });
  now.current = { waiting, value, data };
  const say = (path: string, text: string) => setNotes((n) => ({ ...n, [path]: text }));
  const name = (path: string) => path.split(".")[1];

  /** Why these keys can't be used for this action, or "". */
  const problem = (combo: string | null, path: string) => {
    if (!combo) return `Press ${isMac ? "Cmd" : "Ctrl"} (and optionally Shift or Option/Alt) together with a letter, digit or Enter.`;
    const { data, value } = now.current;
    if (data.readonly["hotkeys.reserved"].includes(combo)) return "The browser or text editing already uses that. Try another.";
    const other = section.rows.find((r) => r.kind === "hotkey" && r.path !== path && value(r.path) === combo && !mayShare(name(r.path), name(path)));
    return other && "path" in other ? `Already used by ${data.readonly["hotkeys.labels"][name(other.path)] ?? other.label}.` : "";
  };

  useEffect(() => {
    if (!waiting) return;
    const key = (e: KeyboardEvent) => {
      if (["Meta", "Control", "Shift", "Alt"].includes(e.key)) return;   // wait for the letter or digit
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.key === "Escape") { setWaiting(""); return; }
      const combo = comboOf(e), bad = problem(combo, waiting);
      say(waiting, bad);
      if (bad) return;   // it goes on waiting
      edit(waiting, combo);
      setWaiting("");
    };
    const press = (e: PointerEvent) => { if (!(e.target as Element).closest?.(`[data-recording]`)) setWaiting(""); };
    addEventListener("keydown", key, true);   // on the window, before everything else
    addEventListener("pointerdown", press, true);
    return () => { removeEventListener("keydown", key, true); removeEventListener("pointerdown", press, true); };
  }, [waiting]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => setWaiting(""), [section.id]);

  return {
    control: (r, describedBy) => {
      const on = waiting === r.path, v = String(value(r.path) ?? "");
      const reset = () => {
        setWaiting("");
        const def = String(at(data.defaults, r.path)), bad = problem(def, r.path);
        say(r.path, bad);
        if (!bad) edit(r.path, def);
      };
      return [
        <div key="c" className="flex items-center gap-2">
          <Button
            variant="outline" size="sm" data-recording={on ? "" : undefined} aria-pressed={on} aria-describedby={describedBy}
            aria-label={`${r.label} shortcut, press to change`} className="min-w-24 num"
            onClick={() => { say(r.path, ""); setWaiting(on ? "" : r.path); }}
          >{on ? "Press the keys…" : keyLabel(v)}</Button>
          <Button variant="outline" size="sm" onClick={reset}>Reset</Button>
        </div>,
        notes[r.path] ? <p key="u" role="status" className="hint text-(--bad)">{notes[r.path]}</p> : <p key="u" role="status" className="sr-only" />,
      ];
    },
  };
}
