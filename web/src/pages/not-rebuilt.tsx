import { PAGES, useAddress } from "@/lib/route";
import { PageHead } from "@/shared/page";

/** Stands in for every page until its own stage. */
export function NotRebuilt() {
  const { page } = useAddress();
  return (
    <div className="p-6 max-sm:p-4"><PageHead title={PAGES[page]}>This page is not rebuilt yet. Use the released app for it.</PageHead></div>
  );
}
