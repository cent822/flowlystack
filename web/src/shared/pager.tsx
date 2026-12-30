// Previous, the page numbers with "…" where some are left out, Next.
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Pager({ page, pages, go }: { page: number; pages: number; go: (page: number) => void }) {
  if (pages <= 1) return null;
  const shown = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-center gap-1.5 pointer-coarse:gap-3.5">
      <Button variant="outline" size="icon" aria-label="Previous page" disabled={page === 1} onClick={() => go(page - 1)}><ChevronLeftIcon /></Button>
      {shown.map((n, i) => (
        <span key={n} className="contents">
          {i > 0 && n - shown[i - 1] > 1 && <span className="hint px-1">…</span>}
          <Button variant="outline" className="num min-w-8 px-2" aria-current={n === page ? "page" : undefined} aria-pressed={n === page} onClick={() => go(n)}>{n}</Button>
        </span>
      ))}
      <Button variant="outline" size="icon" aria-label="Next page" disabled={page === pages} onClick={() => go(page + 1)}><ChevronRightIcon /></Button>
    </nav>
  );
}
