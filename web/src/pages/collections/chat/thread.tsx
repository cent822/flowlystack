// The questions and answers. An answer is shown as the model wrote it, as text: the source numbers and the card for a proposed edit come
// with the next step.
import { Badge } from "@/components/ui/badge";
import { Answer, Asked } from "@/pages/studio/assistant/exchange";
import { CopyButton } from "@/shared/copy-button";
import type { Collection } from "../data";
import type { Turn } from "./store";

export function ThreadView({ c, turns, busy }: { c: Collection; turns: Turn[]; busy: boolean }) {
  if (!turns.length) {
    return (
      <div data-empty="" className="grid justify-items-center gap-1.5 px-4 py-8 text-center">
        <strong className="font-semibold text-[17px] [overflow-wrap:anywhere]">{c.builtin ? "Ask about your prompts" : `Ask about ${c.name}`}</strong>
        <p className="hint">{c.builtin ? "Your Library and Studio prompts are searched." : c.documents ? "Your documents are searched for each question." : "This collection has no documents yet. Add some on the Documents tab."} Answers cite their sources as numbered chips.</p>
      </div>
    );
  }
  return turns.map((t, i) => {
    const live = busy && i === turns.length - 1;
    return (
      <article key={t.key} data-turn="" className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <Asked words={t.prompt} />
        {t.error ? <p data-answer="" className={`${Answer} text-(--bad)`}>{t.error}</p>
          : t.response ? <div data-answer="" className={Answer}>{t.response}</div>
          : live && <p className="hint italic">Thinking…</p>}
        {!live && !!t.response && (
          <div className="flex items-center gap-2">
            <CopyButton text={t.response} name="Copy answer" />
            {t.partial && <Badge data-tone="plain">stopped</Badge>}
          </div>
        )}
      </article>
    );
  });
}
