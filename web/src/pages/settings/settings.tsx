// Settings: #/settings/<section>. The list of sections on the left (a choice list in a narrow window), the rows of the open section on the
// right, and an explicit Save for the sections that need one. Values live on the server (/api/settings, ../backend/settings.py); nothing is
// saved before Save is pressed, except the theme, which applies at once. Unsaved values are kept here and never overwritten by a late answer.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeftIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ApiError, api } from "@/lib/api";
import { settingsFrom } from "@/lib/backhome";
import { useTail } from "@/lib/crumbs";
import { loadHotkeys } from "@/lib/hotkeys";
import { go, useLeave } from "@/lib/leave";
import { useAddress } from "@/lib/route";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { Failed, Loading, PageHead } from "@/shared/page";
import { useConfirm } from "@/shared/confirm";
import { meaning, wrongNumber } from "./inputs";
import { PROVIDERS, SETUP } from "./models";
import { type Data, type Edits, Rows, at } from "./rows";
import { GROUPS, SECTIONS, type Section, sectionOf } from "./sections";

export const SETTINGS = ["settings"];
const icon = (d: string, className?: string) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cn("size-4.5 shrink-0", className)} dangerouslySetInnerHTML={{ __html: d }} />;

/** "updates.check" in the section "updates" is sent as { check: … }. */
function nest(edits: Edits) {
  const out: Record<string, unknown> = {};
  for (const [path, v] of Object.entries(edits)) {
    const keys = path.split(".").slice(1), last = keys.pop()!;
    let d = out;
    for (const k of keys) d = (d[k] ??= {}) as Record<string, unknown>;
    d[last] = v;
  }
  return out;
}

export default function Settings() {
  const { parts } = useAddress(), section = sectionOf(parts[0]), client = useQueryClient();
  const data = useQuery({ queryKey: SETTINGS, queryFn: () => api<Data>("settings") });
  const [edits, setEdits] = useState<Edits>({}), [status, setStatus] = useState(""), [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({}), [who, setWho] = useState(""), [shown, setShown] = useState(false);
  const [question, dialog] = useConfirm();
  const title = useRef<HTMLHeadingElement>(null), failed = useRef(false);
  if (data.data || data.isError) failed.current = !data.data;
  useTail([{ label: section.label }]);

  // Every section loads the settings again when it is opened. What was typed and not saved is dropped by then (the question came first).
  useEffect(() => {
    setEdits({}); setStatus(""); setErrors({}); setShown(false);
    client.refetchQueries({ queryKey: SETTINGS }, { cancelRefetch: false });
  }, [section.id, client]);

  const saved = (path: string) => (data.data ? at(data.data.sections, path) : undefined);
  const rowOf = (path: string) => section.rows?.find((r) => ("path" in r ? r.path === path : r.kind === "model" && r.paths.includes(path)));
  const changed: Edits = {};   // only what belongs to this section: just after a change of section the edits of the last one are still here
  for (const [p, v] of Object.entries(edits)) { const r = rowOf(p), now = r && meaning(r, v); if (r && now !== saved(p)) changed[p] = now; }
  const count = section.save ? Object.keys(changed).length : 0;
  useLeave({ dirty: () => count > 0, discard: () => setEdits({}) });

  const edit = (path: string, value: unknown) => { setEdits((e) => ({ ...e, [path]: value })); setStatus(""); setErrors(({ [path]: _, ...rest }) => rest); };
  const refuse = (path: string, why: string) => setErrors((e) => ({ ...e, [path]: why }));
  const toField = (path: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row="${path}"] [data-field]`)?.focus());

  // Asks Ollama and every connection for their models, with their keys (never with text): only here, and when Connections or Assistant opens.
  const ask = async (name: string) => {
    setWho(name);
    if (name === "ollama") setShown(true);
    await client.refetchQueries({ queryKey: PROVIDERS });
    setWho((now) => (now === name ? "" : now));
  };
  // Another embedding model never rewrites the index by itself (the server says needs_rebuild): ask before everything is indexed again.
  const offerRebuild = async () => {
    const index = await api<{ needs_rebuild: boolean; model: string }>("collections/index").catch(() => null);   // the Collections page shows the state
    if (!index?.needs_rebuild) return;
    question({
      title: "Index everything again?", confirm: "Index again", plain: true,
      message: `Your documents and prompts were indexed with another model. Index them again with ${index.model}? Going back to the old model later re-embeds nothing.`,
      cancelled: () => toast({ kind: "info", message: "Search stays keyword-only until you index again." }),
      run: async () => {
        try {
          await api("collections/index/rebuild", { method: "POST" });
          toast({ message: "Indexing again with the new model." });
        } catch (e) { toast({ kind: "failed", message: `Could not index again: ${e instanceof ApiError ? e.message : "check that FlowlyStack is running."}` }); }
      },
    });
  };

  const save = async () => {
    if (!count || saving) return;
    const wrong = Object.keys(changed).flatMap((p) => { const r = rowOf(p), why = r?.kind === "number" ? wrongNumber(r, edits[p]) : ""; return why ? [[p, why]] : []; });
    if (wrong.length) {   // nothing is saved; the first wrong field on the page gets the focus
      setErrors((e) => ({ ...e, ...Object.fromEntries(wrong) }));
      const first = section.rows!.find((r) => "path" in r && wrong.some(([p]) => p === r.path)) as { path: string };
      toField(first.path);
      return;
    }
    const name = section.backend ?? section.id, sent = edits;
    const body = Object.fromEntries(Object.entries(changed).map(([p, v]) => [p, v === "" && rowOf(p)!.kind === "textarea" ? null : v]));   // null: the built-in text
    for (const r of section.rows!) if (r.kind === "model" && r.paths.some((p) => p in body)) for (const p of r.paths) body[p] ??= saved(p);   // a model is always sent with its connection
    setSaving(true); setStatus("Saving…");
    try {
      const values = await api<Record<string, unknown>>(`settings/${name}`, { method: "PUT", body: nest(body) });
      client.setQueryData<Data>(SETTINGS, (d) => d && { ...d, sections: { ...d.sections, [name]: values } });
      setEdits((e) => Object.fromEntries(Object.entries(e).filter(([p, v]) => v !== sent[p])));   // what was typed while it was saving stays
      setStatus(""); setErrors({});
      toast({ message: "Settings saved." });
      title.current?.focus({ preventScroll: true });   // Save is greyed out again; the section's title takes the focus
      if (name === "hotkeys") loadHotkeys();
      client.refetchQueries({ queryKey: SETTINGS });   // where each value comes from may have changed (a config file value is now overruled)
      if (name === "connections") ask("ollama");
      else if (name === "assistant") ask("");
      else if (name === "knowledge") {
        client.refetchQueries({ queryKey: SETUP });
        if ("knowledge.embedding_model" in body) offerRebuild();
      }
    } catch (e) {
      const why = e instanceof ApiError && e.status ? e.message : "check that FlowlyStack is running.";
      const [, path = "", reason = ""] = /^([\w.]+): (.+)$/s.exec(why) ?? [], row = rowOf(path);   // "connections.ollama.url: must be a web address like …"
      if (row && ["text", "number", "textarea"].includes(row.kind)) { refuse(path, `${row.label}: ${reason}`); setStatus("Could not save."); toField(path); }
      else if (row) setStatus(`Could not save: ${row.label}: ${reason}`);   // a row without a place for it
      else setStatus(`Could not save: ${why}`);
    }
    setSaving(false);
  };
  const again = async () => {
    await client.refetchQueries({ queryKey: SETTINGS });
    if (client.getQueryData(SETTINGS)) title.current?.focus();
  };
  const back = () => go(settingsFrom() || "#/dashboard");

  return (
    <div className="grid gap-6 p-6 max-sm:p-4">
      <PageHead title="Settings" />
      <div className="grid items-start gap-6 min-[861px]:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="sticky top-6 grid gap-4 max-[860px]:hidden">
          <Button variant="outline" className="justify-self-start" onClick={back}><ChevronLeftIcon />Back</Button>
          {GROUPS.map((g) => (
            <div key={g} role="group" aria-labelledby={`set-group-${g}`} className="grid gap-0.5">
              <span id={`set-group-${g}`} className="small px-2.5 pb-1">{g}</span>
              {SECTIONS.filter((s) => s.group === g).map((s) => <NavLink key={s.id} s={s} on={s.id === section.id} />)}
            </div>
          ))}
        </nav>
        <div className="flex flex-wrap items-end gap-3 min-[861px]:hidden">
          <Button variant="outline" onClick={back}><ChevronLeftIcon />Back</Button>
          <Narrow section={section} />
        </div>
        <section aria-labelledby="set-title" className="panel @container min-w-0">
          <h2 id="set-title" ref={title} tabIndex={-1} className="justify-self-start px-6 pt-5 pb-1 font-semibold text-[20px] leading-[1.3] outline-offset-2 max-sm:px-4">{section.label}</h2>
          {!section.rows ? <p className="px-6 pt-1 pb-6 font-[450] text-(--soft) max-sm:px-4">This section is not rebuilt yet. Use the released app for it.</p>
            : !data.data ? <div className="px-6 pb-6 max-sm:px-4">{failed.current ? <Failed retry={again}>Could not load the settings.</Failed> : <Loading />}</div>
            : <Rows section={section} data={data.data} edits={edits} edit={edit} errors={errors} refuse={refuse} asking={{ who, shown, ask }} />}
          {section.save && section.rows && data.data && (
            <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-x-3 gap-y-1 rounded-b-xl border-t bg-(--card) px-6 py-3 max-sm:px-4">
              <span role="status" className={cn("hint num", status.startsWith("Could not") && "text-(--bad)")}>{status || (count ? `${count} unsaved change${count === 1 ? "" : "s"}` : "")}</span>
              <Button disabled={!count} loading={saving} onClick={save}>Save</Button>
            </div>
          )}
        </section>
      </div>
      {dialog}
    </div>
  );
}

function NavLink({ s, on }: { s: Section; on: boolean }) {
  return (
    <a
      href={`#/settings/${s.id}`} aria-current={on ? "page" : undefined}
      className={cn("flex h-8.5 items-center gap-2.5 rounded-lg px-2.5 text-[15px] transition-colors duration-120 ease-(--ease) focus-visible:outline-2 focus-visible:outline-offset-2", on ? "bg-(--selected) font-medium" : "font-[450] hover:bg-(--hover)")}
    >
      {icon(s.icon, on ? "text-(--koi)" : "text-(--soft)")}{s.label}
    </a>
  );
}

/** In a narrow window: one choice list instead of the list on the left (C2). */
function Narrow({ section }: { section: Section }) {
  return (
    <label className="grid min-w-0 flex-1 gap-1.5">
      <span className="font-medium text-sm">Section</span>
      <Select value={section.id} onValueChange={(v) => { if (v && v !== section.id) go(`#/settings/${v}`); }} items={SECTIONS.map((s) => ({ value: s.id, label: s.label }))}>
        <SelectTrigger aria-label="Section" className="max-w-90"><SelectValue /></SelectTrigger>
        <SelectPopup>
          {SECTIONS.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
        </SelectPopup>
      </Select>
    </label>
  );
}
