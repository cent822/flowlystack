// Takes the place of src/pages/not-rebuilt.tsx in the test build only (see vite.config.ts here): the real page, with the one test part (the live connection line) under it.
import { useAddress } from "@/lib/route";
import { NotRebuilt as Page } from "@/pages/not-rebuilt";
import { MadeUpLive } from "./made-up";

export function NotRebuilt() {
  const { page } = useAddress();
  return (
    <>
      <Page />
      {page === "linkshell" && <div className="grid gap-6 px-6 pb-6 max-sm:px-4 max-sm:pb-4"><MadeUpLive /></div>}
    </>
  );
}
