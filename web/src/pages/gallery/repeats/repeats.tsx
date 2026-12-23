// The Repeats card: the lanes, and the cards of the groups below them. Nothing to draw says so in one sentence.
import { useView } from "../view";
import { Groups } from "./groups";
import { Lanes } from "./lanes";

export function Repeats() {
  const { snap, source } = useView();
  if (!snap.repeats.length) return <p className="hint py-6 text-center">{source === "documents" ? "No two documents say nearly the same thing yet." : "No prompt has been written three or more times in nearly the same words yet."}</p>;
  return (
    <div className="grid gap-4">
      <Lanes />
      <Groups />
    </div>
  );
}
