// Use 2 (Documents mode): which documents earn their place (today's chart, ../frontend/js/gallery/charts/unused.js). "Never cited" lists the documents no saved chat has used (newest
// first), "Most cited" those used most; both follow the filters. Counted from saved conversations only: with none saved there is nothing to count and the card says so.
// A row is a button that selects that document (again to clear). S7-R22: a long file name is cut with "…" and the date stays at the card's right edge.
import { agentColour } from "../chart-parts";
import { setSel } from "../store";
import { day } from "../text";
import { useDocView as useView } from "../view";

const MORE = 12, TOP = 8;

export function Unused() {
  const { snap, kept, filters } = useView(), { history, chats, exchanges } = snap.use;
  if (!history) return <p className="hint py-6 text-center">Conversations are not saved (Settings &gt; Knowledge &gt; Save conversations), or none has been asked yet, so there is nothing to count.</p>;
  const never = kept.filter((r) => r.cited === 0).sort((a, b) => b.t - a.t), top = kept.filter((r) => (r.cited ?? 0) > 0).sort((a, b) => b.cited! - a.cited! || b.t - a.t).slice(0, TOP);
  const sel = filters.sel, only = sel?.src === "dot" && sel.ids.length === 1 ? sel.ids[0] : -1;
  const row = (r: (typeof kept)[number], right: string) => (
    <li key={r.id}>
      <button type="button" data-doc={r.i} aria-pressed={only === r.i} title={r.title} onClick={() => setSel(only === r.i ? null : { label: r.title, ids: [r.i], src: "dot" })}
        className="grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-1 py-1 text-left hover:bg-(--hover) aria-pressed:bg-(--selected) focus-visible:outline-2">
        <span aria-hidden="true" className="size-2 rounded-full" style={{ background: agentColour(r.a) }} />
        <span className="truncate">{r.title}</span>
        <span className="small num">{right}</span>
      </button>
    </li>
  );
  return (
    <div className="grid gap-2">
      <p className="small">{`Counted over ${exchanges.toLocaleString("en-US")} ${exchanges === 1 ? "answer" : "answers"} in ${chats.toLocaleString("en-US")} saved ${chats === 1 ? "chat" : "chats"}. A document counts when a passage of it was sent to the model and cited.`}</p>
      <h4 className="font-semibold text-[13px]">Never cited · {never.length.toLocaleString("en-US")}</h4>
      <ul aria-label="Never cited" className="grid">{never.slice(0, MORE).map((r) => row(r, day(new Date(r.t))))}</ul>
      {!never.length && <p className="hint">Every document here has been cited.</p>}
      {never.length > MORE && <p className="small">{`and ${(never.length - MORE).toLocaleString("en-US")} more. Select them from the first chart (click “Never cited”).`}</p>}
      <h4 className="font-semibold text-[13px]">Most cited</h4>
      <ul aria-label="Most cited" className="grid">{top.map((r) => row(r, `${r.cited}×`))}</ul>
      {!top.length && <p className="hint">No document here has been cited yet.</p>}
    </div>
  );
}
