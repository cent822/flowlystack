// The question box: the words on top, one quiet row under it (search options, what is searched, the model, Stop), and the line that says
// what went with the last message. Enter sends, so there is no Send button.
import { useQuery } from "@tanstack/react-query";
import { CheckIcon, PlusIcon, SquareIcon } from "lucide-react";
import { type Ref, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { keep, type Model, type Providers, read } from "@/pages/studio/assistant/data";
import { type Collection, type List } from "../data";
import type { Retrieval } from "./store";

const KEY_RETRIEVAL = "co-chat-retrieval", KEY_MODEL = "co-chat-model";   // the released app's names
const MODES: [Retrieval, name: string, title: string][] = [["auto", "Auto", "Search your files for every question except small talk"], ["on", "On", "Always search your files"], ["off", "Off", "Never search; just chat"]];

export function useRetrieval() {
  const [mode, set] = useState<Retrieval>(() => MODES.find(([m]) => m === read(KEY_RETRIEVAL))?.[0] ?? "auto");
  return [mode, (m: Retrieval) => { keep(KEY_RETRIEVAL, m); set(m); }] as const;
}

/** The models of every server that answers; the last choice, else the one in Settings, else the first. Asking only lists them. */
export function useModels(busy: boolean) {
  const asked = useQuery({
    queryKey: ["chat-providers"], queryFn: ({ signal }) => api<Providers>("assistant/providers", { signal }), gcTime: 0, staleTime: 0,
    refetchInterval: busy ? false : 5000, refetchOnWindowFocus: true,
  });
  const options = (asked.data?.providers ?? []).filter((p) => p.reachable).flatMap((p) => p.models.map((name) => ({ value: `${p.id}::${name}`, label: `${name} · ${p.kind === "remote" ? "Remote" : "Local"}` })));
  const [choice, setChoice] = useState(() => read(KEY_MODEL) ?? "");
  const def = asked.data?.default, preferred = def?.model ? `${def.provider}::${def.model}` : "";
  const value = options.length ? [choice, preferred].find((v) => options.some((o) => o.value === v)) ?? options[0].value : "";
  const model: Model | null = value ? { provider: value.split("::")[0], name: value.slice(value.indexOf("::") + 2) } : null;
  return {
    model, value,
    items: options.length ? options : [{ value: "", label: asked.isPending ? "" : def?.model || "No model found" }],
    /** No server answers (S6-R22). */
    off: (!!asked.data || asked.isError) && !asked.data?.providers.some((p) => p.reachable),
    again: () => asked.refetch(),
    choose: (v: string) => { setChoice(v); keep(KEY_MODEL, v); },
  };
}

const link = "cursor-pointer text-(--link) underline underline-offset-2";

type Props = {
  c: Collection; draft: string; setDraft: (text: string) => void; busy: boolean; status: string; send: () => void; stop: () => void;
  retrieval: Retrieval; setRetrieval: (m: Retrieval) => void; scope: string[]; setScope: (ids: string[]) => void;
  models: ReturnType<typeof useModels>; box: Ref<HTMLTextAreaElement>;
};

export function Composer({ c, draft, setDraft, busy, status, send, stop, retrieval, setRetrieval, scope, setScope, models, box }: Props) {
  const field = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(box, () => field.current!);
  const collections = useQuery({ queryKey: ["collections", "choices"], queryFn: ({ signal }) => api<List>("collections?page_size=200", { signal }) }).data?.items ?? [];
  useLayoutEffect(() => {   // the box grows with what is typed, up to 240px
    const t = field.current!;
    t.style.height = "auto";
    t.style.height = Math.min(t.scrollHeight, 240) + "px";
  }, [draft]);

  const note = [
    retrieval === "on" ? "Always search" : retrieval === "off" ? "No search" : "",
    scope.length > 1 ? `${scope.length} collections` : scope[0] && scope[0] !== c.id ? collections.find((x) => x.id === scope[0])?.name ?? "other collection" : "",
  ].filter(Boolean).join(" · ");
  const toggle = (id: string) => {
    const next = scope.includes(id) ? scope.filter((x) => x !== id) : [...scope, id];
    if (next.length) setScope(next);
    else toast({ kind: "info", message: "Keep at least one to search." });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
      {models.off && (
        <p role="status" data-off="" className="small rounded-lg border bg-(--sunken) px-3 py-2">
          The model server can't be reached. Check <a className={link} href="#/settings/connections">Settings › Connections</a>, then <button type="button" className={link} onClick={models.again}>try again</button>.
        </p>
      )}
      <div data-box="" className="grid grid-cols-[minmax(0,1fr)] rounded-xl border border-(--line-strong) bg-(--card) shadow-(--sh-sm) focus-within:outline-2 focus-within:outline-(--focus) focus-within:-outline-offset-1">
        <textarea
          ref={field} rows={1} aria-label="Your question" placeholder={`Ask about ${c.builtin ? "your prompts" : c.name}…`} value={draft} onChange={(e) => setDraft(e.target.value)}
          className="block min-h-14 w-full resize-none border-0 bg-transparent px-3 pt-3 pb-1 text-base leading-[1.5] text-(--text) outline-none placeholder:text-(--placeholder) max-sm:min-h-15"
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
            e.preventDefault();
            if (!busy) send();   // while an answer is written, Enter does nothing and the words stay (S6-R16)
          }}
        />
        <div className="flex min-w-0 items-center gap-2 px-2 pb-2 pointer-coarse:gap-3">
          <Popover>
            <PopoverTrigger aria-label="Search options" title="Search options" render={<Button size="icon-sm" variant="ghost" className="shrink-0" />}><PlusIcon /></PopoverTrigger>
            <PopoverPopup side="top" align="start" aria-label="Search options" className="w-70 max-w-[calc(100vw-32px)]">
              <div className="grid w-full gap-2">
                <p className="small">Search before answering</p>
                <SegmentedControl size="sm" role="group" aria-label="Search before answering" className="justify-self-start">
                  {MODES.map(([m, name, title]) => <SegmentedControlItem key={m} title={title} className="sm:text-[13px]" aria-pressed={retrieval === m} data-pressed={retrieval === m ? "" : undefined} onClick={() => setRetrieval(m)}>{name}</SegmentedControlItem>)}
                </SegmentedControl>
                <p className="small pt-1">Search in</p>
                <div role="group" aria-label="Search in" className="-m-0.5 grid max-h-60 grid-cols-[minmax(0,1fr)] overflow-y-auto p-0.5">
                  {collections.map((x) => (
                    <button key={x.id} type="button" role="checkbox" aria-checked={scope.includes(x.id)} onClick={() => toggle(x.id)} className="flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-2.5 text-left font-medium text-sm hover:bg-(--hover) focus-visible:outline-2 focus-visible:-outline-offset-2 pointer-coarse:min-h-11">
                      <span className="min-w-0 flex-1 truncate">{x.name}</span>
                      {scope.includes(x.id) && <CheckIcon aria-hidden="true" className="size-4 shrink-0" />}
                    </button>
                  ))}
                </div>
              </div>
            </PopoverPopup>
          </Popover>
          <span data-note="" className="small min-w-0 truncate max-sm:sr-only">{note}</span>
          <div className="ms-auto flex min-w-0 items-center gap-2">
            <Select items={models.items} value={models.value} disabled={!models.model} onValueChange={(v) => { if (typeof v === "string") models.choose(v); }}>
              <SelectTrigger aria-label="Chat model" className="min-h-8 w-auto min-w-0 max-w-55 border-transparent bg-transparent shadow-none max-sm:max-w-40"><SelectValue /></SelectTrigger>
              <SelectPopup alignItemWithTrigger={false} side="top">{models.items.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectPopup>
            </Select>
            {busy && <Button size="icon" variant="outline" className="shrink-0 rounded-full" aria-label="Stop" title="Stop" onClick={stop}><SquareIcon className="fill-current" /></Button>}
          </div>
        </div>
      </div>
      <p role="status" data-status="" className="small num min-h-5 [overflow-wrap:anywhere]">{status}</p>
    </div>
  );
}
