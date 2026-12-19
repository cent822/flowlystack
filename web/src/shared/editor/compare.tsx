// The rows of a compare, as the server's diff call gives them (backend/promptdiff.py): split in two columns with a head each, or unified
// with signs. It only draws, so the Assistant can show a proposed edit with it later. Everything in a row is text.
import { Fragment } from "react";
import { cn } from "@/lib/utils";

/** A line on one side: its number and its pieces, each marked when it changed. */
type Side = { n: number; segs: [string, 0 | 1][] };
export type DiffRow = { t: "eq" | "chg" | "del" | "add"; a: Side | null; b: Side | null } | { t: "gap"; n: number };

const DEL = "bg-[color-mix(in_srgb,var(--bad)_14%,transparent)]", ADD = "bg-[color-mix(in_srgb,var(--ok)_14%,transparent)]";
const NUMBER = "num select-none px-2 text-end text-(--soft) text-[13px] leading-[1.75]", TEXT = "min-w-0 whitespace-pre-wrap px-3 [overflow-wrap:anywhere]";

const pieces = (side: Side | null, mark: string) => side && (side.segs.some(([t]) => t)
  ? side.segs.map(([t, changed], i) => (changed ? <mark key={i} className={cn("rounded-[3px] text-inherit", mark)}>{t}</mark> : <Fragment key={i}>{t}</Fragment>))
  : "\u200b");   // an empty line keeps its height
const DEL_MARK = "bg-[color-mix(in_srgb,var(--bad)_32%,transparent)]", ADD_MARK = "bg-[color-mix(in_srgb,var(--ok)_32%,transparent)]";

const Gap = ({ n }: { n: number }) => <div data-gap="" className="num col-span-full bg-(--sunken) py-0.5 text-center text-(--soft) text-[13px]">⋯ {n} unchanged line{n === 1 ? "" : "s"}</div>;

export function DiffRows({ rows, split, headA, headB }: { rows: DiffRow[]; split: boolean; headA: string; headB: string }) {
  if (split) {
    return (
      <div data-diff="split" className="grid grid-cols-[3rem_minmax(0,1fr)_3rem_minmax(0,1fr)] content-start text-base leading-[1.55]">
        <div data-head="" className="col-span-2 border-b px-3 py-1.5 font-medium text-(--soft) text-[13px]">{headA}</div>
        <div data-head="" className="col-span-2 border-b px-3 py-1.5 font-medium text-(--soft) text-[13px]">{headB}</div>
        {rows.map((r, i) => {
          if (r.t === "gap") return <Gap key={i} n={r.n} />;
          const del = r.t === "del" || r.t === "chg" ? DEL : "", add = r.t === "add" || r.t === "chg" ? ADD : "";
          return (
            <Fragment key={i}>
              <div className={cn(NUMBER, del)}>{r.a?.n}</div><div data-side="a" className={cn(TEXT, del)}>{pieces(r.a, DEL_MARK)}</div>
              <div className={cn(NUMBER, add)}>{r.b?.n}</div><div data-side="b" className={cn(TEXT, add)}>{pieces(r.b, ADD_MARK)}</div>
            </Fragment>
          );
        })}
      </div>
    );
  }
  const line = (key: string, tint: string, mark: string, a: number | "", b: number | "", sign: string, side: Side) => (
    <Fragment key={key}>
      <div className={cn(NUMBER, tint)}>{a}</div><div className={cn(NUMBER, tint)}>{b}</div><div data-sign="" className={cn(NUMBER, "px-0 text-center", tint)}>{sign}</div>
      <div data-side="" className={cn(TEXT, tint)}>{pieces(side, mark)}</div>
    </Fragment>
  );
  return (
    <div data-diff="unified" className="grid grid-cols-[2.5rem_2.5rem_1rem_minmax(0,1fr)] content-start text-base leading-[1.55]">
      {rows.map((r, i) => {
        if (r.t === "gap") return <Gap key={i} n={r.n} />;
        if (r.t === "eq") return line(`${i}`, "", "", r.a!.n, r.b!.n, "", r.a!);
        return (
          <Fragment key={i}>
            {r.a && line("a", DEL, DEL_MARK, r.a.n, "", "−", r.a)}
            {r.b && line("b", ADD, ADD_MARK, "", r.b.n, "+", r.b)}
          </Fragment>
        );
      })}
    </div>
  );
}
