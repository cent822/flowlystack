// The heading: the lead sentence and the four numbers, computed in the browser from the snapshot (today's words, ../frontend/js/gallery/home.js).
import { timeMonth } from "d3";
import type { ReactNode } from "react";
import { PageHead } from "@/shared/page";
import type { Snapshot } from "./data";
import { plural } from "./text";

export const MIN_PROMPTS = 10;   // under this the page explains itself and shows no charts

/** The most frequent value of a list; the first one wins a tie. */
function most<T>(values: T[]) {
  const by = new Map<T, number>();
  for (const v of values) by.set(v, (by.get(v) ?? 0) + 1);
  return [...by].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export function leadOf(snap: Snapshot): { lead: ReactNode; numbers: [string, string][] } {
  if (!snap.n) return { lead: "No prompts yet. Prompts you send to Claude, Codex or Open WebUI are captured in the Library once the hook is set up; then they show up here as patterns.", numbers: [] };
  if (snap.n < MIN_PROMPTS) return { lead: `${plural(snap.n, "prompt")} so far. The Gallery draws its charts from about ${MIN_PROMPTS} prompts, and some of them need 50 to say anything; your newest are listed here meanwhile.`, numbers: [] };
  const t = snap.rows.map((r) => r.t), months = timeMonth.count(new Date(Math.min(...t)), new Date(Math.max(...t))) + 1;
  const peak = most(snap.rows.map((r) => Math.floor(r.h))), agent = most(snap.rows.map((r) => r.a)), repeated = snap.repeats.reduce((a, g) => a + g.n, 0);
  const about = snap.clusters.length ? <>You write most about <strong>{snap.clusters[0].terms.slice(0, 3).join(", ")}</strong>, </> : null;
  return {
    lead: <><strong>{plural(snap.n, "prompt")}</strong> over {plural(months, "month")}. {about}mostly around <strong>{peak}:00</strong>, mostly with <strong>{agent}</strong>.</>,
    numbers: [
      [snap.n.toLocaleString("en-US"), "prompts"],
      [new Set(snap.rows.map((r) => r.d)).size.toLocaleString("en-US"), "days with prompts"],
      [snap.clusters.length ? String(snap.repeats.length) : "–", snap.repeats.length ? `repeated ideas (${repeated} prompts)` : "repeated ideas"],
      [snap.terms[0]?.w || "–", "most used word"],
    ],
  };
}

export function Hero({ snap }: { snap?: Snapshot }) {
  const { lead, numbers } = snap ? leadOf(snap) : { lead: "Your own prompts, drawn as patterns.", numbers: [] };
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
      <PageHead title="Gallery">{lead}</PageHead>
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
  );
}
