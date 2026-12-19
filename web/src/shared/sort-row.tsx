// The sort buttons over a list: Title, Relevance while searching, Updated at. A second press turns the order.
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export type Sort = "title" | "updated" | "relevance";
export type Order = { sort: Sort; dir: "asc" | "desc" };

/** `sorted` is the order shown now. */
export function SortRow({ sorted, dir, searching, choose }: { sorted: Sort; dir: Order["dir"]; searching: boolean; choose: (order: Order) => void }) {
  const column = (sort: Sort, label: string) => {
    const on = sorted === sort, Arrow = dir === "asc" ? ArrowUpIcon : ArrowDownIcon;
    const next = sort === "relevance" ? dir : on ? (dir === "asc" ? "desc" : "asc") : sort === "title" ? "asc" : "desc";
    return (
      <Button variant="ghost" size="sm" aria-pressed={on} onClick={() => choose({ sort, dir: next })}>
        {label}{on && sort !== "relevance" && <><Arrow /><span className="sr-only">{dir === "asc" ? "ascending" : "descending"}</span></>}
      </Button>
    );
  };
  return (
    <div role="group" aria-label="Sort by" className="flex flex-wrap items-center gap-1 pointer-coarse:gap-4">
      {column("title", "Title")}
      {searching && column("relevance", "Relevance")}
      <span className="ms-auto">{column("updated", "Updated at")}</span>
    </div>
  );
}
