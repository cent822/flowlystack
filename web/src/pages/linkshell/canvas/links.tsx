// The order links: smooth solid curves under the cards in an SVG with the same transform as the cards. A wide invisible path above each line is what a click finds.
import { memo } from "react";
import { cn } from "@/lib/utils";

const One = memo(function One({ id, d, on }: { id: string; d: string; on: boolean }) {
  return (
    <>
      <path d={d} fill="none" data-link={id} data-selected={on || undefined} className={cn("pointer-events-none", on ? "stroke-(--ink)" : "stroke-(--soft)")} strokeWidth={on ? 3 : 1.5} strokeLinecap="round" />
      <path d={d} fill="none" data-hit="" data-id={id} stroke="transparent" strokeWidth={14} style={{ pointerEvents: "stroke" }} />
    </>
  );
});

export const Links = memo(function Links({ paths, selected }: { paths: { id: string; d: string }[]; selected: string }) {
  return <svg width="1" height="1" aria-hidden="true" className="pointer-events-none absolute top-0 left-0 overflow-visible">{paths.map((p) => <One key={p.id} id={p.id} d={p.d} on={p.id === selected} />)}</svg>;
});
