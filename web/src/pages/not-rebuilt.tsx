import { Button } from "@/components/ui/button";
import { homeOf } from "@/lib/backhome";
import { PAGES, useAddress } from "@/lib/route";
import { PageHead } from "@/shared/page";

/** Stands in for every page until its own stage. A Linkshell project's own page (its list is built) has a way back to the list. */
export function NotRebuilt() {
  const { page, parts } = useAddress();
  return (
    <div className="grid justify-items-start gap-4 p-6 max-sm:p-4">
      <PageHead title={PAGES[page]}>This page is not rebuilt yet. Use the released app for it.</PageHead>
      {page === "linkshell" && parts.length > 0 && <Button variant="outline" render={<a href={homeOf("#/linkshell") ?? "#/linkshell"} />}>Back to the projects</Button>}
    </div>
  );
}
