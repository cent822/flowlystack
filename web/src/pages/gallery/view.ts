// What the charts and the panel share while the page is open: the snapshot in use, the filters that apply to it, the rule that tells whether
// a prompt passes, and the prompts that pass every filter.
import { createContext, useContext } from "react";
import type { DocRow, DocSnapshot, PromptSnapshot, Row, Status } from "./data";
import type { Pass } from "./filters";
import type { Words } from "./mode";
import type { Filters } from "./store";

/** `ids`: the row numbers of `kept`. `status`: how the snapshot was made (`model`: the embedding model that is set, if any). `words`: the noun and the sentences of the mode. */
type Shared = { status: Status; filters: Filters; pass: Pass; ids: Set<number>; words: Words };
export type PromptView = Shared & { source: "prompts"; snap: PromptSnapshot; kept: Row[] };
export type DocView = Shared & { source: "documents"; snap: DocSnapshot; kept: DocRow[] };
export type View = PromptView | DocView;
export const ViewContext = createContext<View | null>(null);
/** For a chart of both modes: the rows are the common ones (`BaseRow`). */
export const useView = () => useContext(ViewContext)!;
/** For a chart that only Documents mode has. */
export function useDocView(): DocView {
  const v = useView();
  if (v.source !== "documents") throw new Error("A Documents chart was drawn in Prompts mode.");
  return v;
}
/** For a chart that only Prompts mode has (it is only in Prompts mode's slides). */
export function usePromptView(): PromptView {
  const v = useView();
  if (v.source !== "prompts") throw new Error("A Prompts chart was drawn in Documents mode.");
  return v;
}
