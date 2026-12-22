// The questions and answers (answer.tsx draws each one). A model is contacted only when a question is sent.
import type { Collection } from "../data";
import { TurnView } from "./answer";
import type { Turn } from "./store";

export function ThreadView({ c, turns, busy, choose }: { c: Collection; turns: Turn[]; busy: boolean; choose: (key: number, n?: number) => void }) {
  if (!turns.length) {
    return (
      <div data-empty="" className="grid justify-items-center gap-1.5 px-4 py-8 text-center">
        <strong className="font-semibold text-[17px] [overflow-wrap:anywhere]">{c.builtin ? "Ask about your prompts" : `Ask about ${c.name}`}</strong>
        <p className="hint">{c.builtin ? "Your Library and Studio prompts are searched." : c.documents ? "Your documents are searched for each question." : "This collection has no documents yet. Add some on the Documents tab."} Answers cite their sources as numbered chips.</p>
      </div>
    );
  }
  return turns.map((t, i) => <TurnView key={t.key} cid={c.id} t={t} live={busy && i === turns.length - 1} choose={choose} />);
}
