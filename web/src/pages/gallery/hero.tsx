// The heading: the lead sentence and the four numbers, computed in the browser from the snapshot (today's words, ../frontend/js/gallery/home.js), the Prompts | Documents switch
// above the numbers, on the right.
import { timeMonth } from "d3";
import type { ReactNode } from "react";
import { PageHead } from "@/shared/page";
import { type Counts, type Snapshot, type Source, isDocs } from "./data";
import { minCard, minStructure } from "./mode";
import { ModeSwitch } from "./switch";
import { plural } from "./text";

/** The most frequent value of a list; the first one wins a tie. */
function most<T>(values: T[]) {
  const by = new Map<T, number>();
  for (const v of values) by.set(v, (by.get(v) ?? 0) + 1);
  return [...by].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export function leadOf(snap: Snapshot): { lead: ReactNode; numbers: [string, string][] } {
  const docs = isDocs(snap);
  if (!snap.n) return { lead: docs ? <>No documents yet. Import documents in <a href="#/collections" className="underline">Collections</a>; then they show up here as patterns.</>
    : "No prompts yet. Prompts you send to Claude, Codex or Open WebUI are captured in the Library once the hook is set up; then they show up here as patterns.", numbers: [] };
  if (snap.n < minStructure(snap)) return { lead: docs
    ? `${plural(snap.n, "document")} so far. The Gallery draws its charts from about ${snap.min_structure} documents, and some of them need ${snap.min_card} to say anything; your newest are listed here meanwhile.`
    : `${plural(snap.n, "prompt")} so far. The Gallery draws its charts from about ${minStructure(snap)} prompts, and some of them need ${minCard(snap, true)} to say anything; your newest are listed here meanwhile.`, numbers: [] };
  const t = snap.rows.map((r) => r.t), months = timeMonth.count(new Date(Math.min(...t)), new Date(Math.max(...t))) + 1;
  const agent = most(snap.rows.map((r) => r.a)), repeated = snap.repeats.reduce((a, g) => a + g.n, 0), words = snap.clusters.length ? snap.clusters[0].terms.slice(0, 3).join(", ") : "";
  const groups = snap.clusters.length ? String(snap.repeats.length) : "–", top = snap.terms[0]?.w || "–";
  if (isDocs(snap)) return {
    lead: <><strong>{plural(snap.n, "document")}</strong> in {plural(snap.collections.length, "collection")}, added over {plural(months, "month")}. {words ? <>Mostly about <strong>{words}</strong>, mostly</> : "Mostly"} <strong>{agent}</strong> files.</>,
    numbers: [[snap.n.toLocaleString("en-US"), "documents"], [snap.collections.length.toLocaleString("en-US"), "collections"], [groups, snap.repeats.length ? `repeated documents (${repeated})` : "repeated documents"], [top, "most used word"]],
  };
  const peak = most(snap.rows.map((r) => Math.floor(r.h)));
  return {
    lead: <><strong>{plural(snap.n, "prompt")}</strong> over {plural(months, "month")}. {words ? <>You write most about <strong>{words}</strong>, </> : null}mostly around <strong>{peak}:00</strong>, mostly with <strong>{agent}</strong>.</>,
    numbers: [
      [snap.n.toLocaleString("en-US"), "prompts"],
      [new Set(snap.rows.map((r) => r.d)).size.toLocaleString("en-US"), "days with prompts"],
      [groups, snap.repeats.length ? `repeated ideas (${repeated} prompts)` : "repeated ideas"],
      [top, "most used word"],
    ],
  };
}

export function Hero({ source, snap, counts }: { source: Source; snap?: Snapshot; counts?: Counts }) {
  const { lead, numbers } = snap ? leadOf(snap) : { lead: source === "documents" ? "Your own documents, drawn as patterns." : "Your own prompts, drawn as patterns.", numbers: [] };
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
      <div className="min-w-0 flex-1 basis-96"><PageHead title="Gallery">{lead}</PageHead></div>
      <div className="ml-auto grid max-w-full min-w-0 flex-none justify-items-end gap-3 max-sm:ml-0 max-sm:justify-items-start">
        <ModeSwitch source={source} counts={counts} shown={snap?.n} />
        {numbers.length > 0 && (
          <dl data-numbers="" className="flex flex-wrap gap-x-6 gap-y-2">
            {numbers.map(([value, label]) => (
              <div key={label} className="grid min-w-0">
                <dd className="num order-1 max-w-48 truncate font-semibold text-[22px] leading-tight">{value}</dd>
                <dt className="small order-2">{label}</dt>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}
