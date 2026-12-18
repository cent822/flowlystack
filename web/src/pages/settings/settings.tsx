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
  const title = useRef<HTMLHeadingElement>(null), failed = useRef(false);
  if (data.data || data.isError) failed.current = !data.data;
  useTail([{ label: section.label }]);

  // Every section loads the settings again when it is opened. What was typed and not saved is dropped by then (the question came first).
  useEffect(() => {
    setEdits({}); setStatus("");
    client.refetchQueries({ queryKey: SETTINGS }, { cancelRefetch: false });
  }, [section.id, client]);

  const saved = (path: string) => (data.data ? at(data.data.sections, path) : undefined);
  const changed = Object.fromEntries(Object.entries(edits).filter(([p, v]) => v !== saved(p)));
  const count = section.save ? Object.keys(changed).length : 0;
  useLeave({ dirty: () => count > 0, discard: () => setEdits({}) });

  const edit = (path: string, value: unknown) => { setEdits((e) => ({ ...e, [path]: value })); setStatus(""); };
  const save = async () => {
    if (!count || saving) return;
    const name = section.backend ?? section.id;
    setSaving(true); setStatus("Saving…");
    try {
      const values = await api<Record<string, unknown>>(`settings/${name}`, { method: "PUT", body: nest(changed) });
      client.setQueryData<Data>(SETTINGS, (d) => d && { ...d, sections: { ...d.sections, [name]: values } });
      setEdits({}); setStatus("");
      toast({ message: "Settings saved." });
      if (name === "hotkeys") loadHotkeys();
      client.refetchQueries({ queryKey: SETTINGS });   // where each value comes from may have changed (a config file value is now overruled)
      requestAnimationFrame(() => title.current?.focus({ preventScroll: true }));   // Save is greyed out again; the section's title takes the focus
    } catch (e) {
      setStatus(`Could not save: ${e instanceof ApiError && e.status ? e.message : "check that FlowlyStack is running."}`);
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
            : <Rows section={section} data={data.data} edits={edits} edit={edit} />}
          {section.save && section.rows && data.data && (
            <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-x-3 gap-y-1 rounded-b-xl border-t bg-(--card) px-6 py-3 max-sm:px-4">
              <span role="status" className={cn("hint num", status.startsWith("Could not") && "text-(--bad)")}>{status || (count ? `${count} unsaved change${count === 1 ? "" : "s"}` : "")}</span>
              <Button disabled={!count} loading={saving} onClick={save}>Save</Button>
            </div>
          )}
        </section>
      </div>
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
