// Takes the place of the collection page in the test build only (see vite.config.ts here): made-up collections ("col-1") keep the test page,
// for tests/address.mjs, palette.mjs and session.mjs, which try document names in the breadcrumb. A real ID gets the real page.
// It goes when the document page is rebuilt and those checks can move to it.
import { useAddress } from "@/lib/route";
import Real from "@/pages/collections/collection";
import { NotRebuilt } from "./not-rebuilt";

export default function CollectionPage() {
  const { parts } = useAddress();
  return /^(col-[0-9a-f]{12}|prompts)$/.test(parts[0]) ? <Real /> : <NotRebuilt />;
}
