// Use 3 (Documents mode): the Library prompts closest in meaning to one document (today's chart, ../frontend/js/gallery/charts/nearest.js). Needs stored embeddings (an embedding model
// in Settings > Knowledge, with the documents and the prompts indexed); the match is the cosine of the stored vectors, shown as 0 to 100. Select one document (a dot on the map, or a row
// in the list) to see it. Nothing is sent anywhere. Open goes to the prompt in the Library.
import { buttonVariants } from "@/components/ui/button";
import { useDocView as useView } from "../view";

export function Nearest() {
  const { snap, kept } = useView(), near = snap.nearest;
  if (!near || !Object.keys(near).length) return <p className="hint py-6 text-center">This needs stored embeddings: choose an embedding model in Settings &gt; Knowledge and let your documents and prompts finish indexing. Groups made from words cannot be compared with prompts.</p>;
  if (kept.length !== 1) return <p className="hint py-6 text-center">Select one document (click a dot on the map, or a row in the list) to see the Library prompts closest to it.</p>;
  const r = kept[0], list = near[String(r.i)] ?? [];
  return (
    <div className="grid gap-2">
      <p className="small min-w-0 [overflow-wrap:anywhere]">Closest to <b className="font-semibold">{r.title}</b>:</p>
      <ul aria-label="Closest Library prompts" className="grid gap-1">
        {list.map((p) => (
          <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
            <span className="truncate" title={p.t}>{p.t}</span>
            <span className="small num">match {Math.round(Math.max(0, p.s) * 100)}</span>
            <a href={`#/prompts/${encodeURIComponent(p.id)}`} title="Open this prompt in the Library" className={buttonVariants({ variant: "outline", size: "xs" })} aria-label={`Open ${p.t.slice(0, 60)}`}>Open</a>
          </li>
        ))}
      </ul>
      {!list.length && <p className="hint">No Library prompts to compare with.</p>}
    </div>
  );
}
