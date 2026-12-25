import { PAGES, useAddress } from "@/lib/route";
import { PageHead } from "@/shared/page";

/** Stands in for a page until its own stage. Every page of the app has its own page now, but Linkshell's Follow and Outline, which say so under their own header (pages/linkshell/project.tsx). */
export function NotRebuilt() {
  const { page } = useAddress();
  return (
    <div className="grid justify-items-start gap-4 p-6 max-sm:p-4">
      <PageHead title={PAGES[page]}>This page is not rebuilt yet. Use the released app for it.</PageHead>
    </div>
  );
}
