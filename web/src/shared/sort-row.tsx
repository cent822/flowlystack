// The sort buttons over a list. The Library and Studio: Title, Relevance while searching, Updated at. Another list names its own columns.
// A second press turns the order.
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export type Sort = "title" | "updated" | "relevance";
export type Order<S = Sort> = { sort: S; dir: "asc" | "desc" };
/** `first` is the direction of the first press. `end`: at the right edge of the row. */
export type Column<S> = { sort: S; label: string; first: Order["dir"]; end?: boolean };

const prompts = (searching: boolean): Column<Sort>[] => [
  { sort: "title", label: "Title", first: "asc" },
  ...(searching ? [{ sort: "relevance", label: "Relevance", first: "desc" } as const] : []),
  { sort: "updated", label: "Updated at", first: "desc", end: true },
];

type Props<S> = { sorted: S | null; dir: Order["dir"]; searching?: boolean; columns?: Column<S>[]; choose: (order: Order<S>) => void };

/** `sorted` is the column marked now; null marks none. */
export function SortRow<S extends string = Sort>({ sorted, dir, searching = false, columns, choose }: Props<S>) {
  const column = ({ sort, label, first, end }: Column<S>) => {
    const on = sorted === sort, Arrow = dir === "asc" ? ArrowUpIcon : ArrowDownIcon;
    const next = sort === "relevance" ? dir : on ? (dir === "asc" ? "desc" : "asc") : first;
    const button = (
      <Button key={sort} variant="ghost" size="sm" aria-pressed={on} onClick={() => choose({ sort, dir: next })}>
        {label}{on && sort !== "relevance" && <><Arrow /><span className="sr-only">{dir === "asc" ? "ascending" : "descending"}</span></>}
      </Button>
    );
    return end ? <span key={sort} className="ms-auto">{button}</span> : button;
  };
  return (
    <div role="group" aria-label="Sort by" className="flex flex-wrap items-center gap-1 pointer-coarse:gap-4">
      {(columns ?? (prompts(searching) as unknown as Column<S>[])).map(column)}
    </div>
  );
}
