// Takes the place of src/pages/linkshell/project.tsx in the test build only (see vite.config.ts here): the real project page for a real project id
// (`ls-` and 12 hex), the made-up page with its test parts for every other id (the made-up addresses of the older checks). The real build holds none of it.
import Real from "@/pages/linkshell/project";
import { useAddress } from "@/lib/route";
import { NotRebuilt } from "./not-rebuilt";

const REAL = /^ls-[0-9a-f]{12}$/;

export default function Project() {
  const { parts } = useAddress();
  return REAL.test(parts[0] ?? "") ? <Real /> : <NotRebuilt />;
}
