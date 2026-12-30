// What the panel and the group cards can ask for. Each opens a question first; nothing is saved without a press on its button.
import { createContext, useContext } from "react";
import type { Row } from "../data";

export type Actions = {
  /** The tags dialog of one prompt. */
  tag: (row: Row) => void;
  /** "Save as reusable prompt": a copy in Prompt Studio, after asking. */
  promote: (row: Row) => void;
  /** One template from a group of near-identical prompts (the index in `snap.repeats`). */
  template: (group: number) => void;
};
export const ActionsContext = createContext<Actions | null>(null);
export const useActions = () => useContext(ActionsContext)!;
