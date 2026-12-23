// What the charts and the panel share while the page is open: the snapshot in use, the filters that apply to it, the rule that tells whether
// a prompt passes, and the prompts that pass every filter.
import { createContext, useContext } from "react";
import type { Row, Snapshot } from "./data";
import type { Pass } from "./filters";
import type { Filters } from "./store";

export type View = { snap: Snapshot; filters: Filters; pass: Pass; kept: Row[] };
export const ViewContext = createContext<View | null>(null);
export const useView = () => useContext(ViewContext)!;
