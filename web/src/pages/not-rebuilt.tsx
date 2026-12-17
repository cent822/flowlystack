import { pageOf, PAGES, useHash } from "@/lib/route";
import { Samples } from "./samples";

/** Stands in for every page until its own stage. */
export function NotRebuilt() {
  const page = pageOf(useHash());
  return (
    <div className="grid gap-6 p-6 max-sm:p-4">
      <div className="grid gap-1.5">
        <h1 className="font-semibold text-[28px] leading-[1.2] tracking-[-0.01em]">{PAGES[page]}</h1>
        <p className="font-[450] text-(--soft)">This page is not rebuilt yet. Use the released app for it.</p>
      </div>
      {page === "settings" && <Samples />}
    </div>
  );
}
