// Takes the place of src/pages/not-rebuilt.tsx in the test build only (see vite.config.ts here): the real page, with the test parts under it.
// When a real page gets a part that is tried here, its checks move to that page and the part goes.
import { useAddress } from "@/lib/route";
import { NotRebuilt as Page } from "@/pages/not-rebuilt";
import { MadeUpLive, MadeUpPage, MadeUpShortcuts, MadeUpTests, MadeUpToasts } from "./made-up";
import { Samples } from "./samples";

export function NotRebuilt() {
  const { page, parts } = useAddress();
  return (
    <>
      <Page />
      <div className="grid gap-6 px-6 pb-6 max-sm:px-4 max-sm:pb-4">
        <MadeUpPage />
        {page === "linkshell" && !parts.length && <MadeUpLive />}
        {page === "linkshell" && <MadeUpToasts />}
        {page === "linkshell" && <MadeUpTests />}
        {page === "linkshell" && <MadeUpShortcuts />}
        {page === "linkshell" && <Samples />}
      </div>
    </>
  );
}
