// The Prompts | Documents switch, right-aligned above the numbers. It carries the count of each mode; Documents is disabled, with its reason, when there are none (a disabled
// button gets no hover, so the reason is a title on a wrapper). A switch clears the filters (store.ts), remembers the choice and goes to the mode's first slide. The address
// is replaced, not added to: no extra Back step.
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { replaceAddress } from "@/lib/route";
import type { Counts, Source } from "./data";
import { WORDS, remember, slideHref, slideIds } from "./mode";
import { setSource } from "./store";

const SOURCES: Source[] = ["prompts", "documents"];

export function switchTo(source: Source) {
  remember(source);
  setSource(source);
  replaceAddress(slideHref(source, slideIds(source)[0]));
}

/** `shown`: how many of the mode on screen (its snapshot is the freshest count there is); the other counts come from the server. */
export function ModeSwitch({ source, counts, shown }: { source: Source; counts?: Counts; shown?: number }) {
  const number = (s: Source) => (s === source && shown != null ? shown : s === "documents" ? counts?.documents : counts?.prompts);
  return (
    <SegmentedControl size="sm" role="group" aria-label="The Gallery shows" data-mode-switch="">
      {SOURCES.map((s) => {
        const n = number(s), none = s === "documents" && s !== source && counts?.documents === 0;
        const item = (
          <SegmentedControlItem key={s} className="sm:text-[13px]" data-mode={s} disabled={none} aria-pressed={source === s} data-pressed={source === s ? "" : undefined} onClick={() => { if (s !== source) switchTo(s); }}>
            {WORDS[s].label}{n != null && <>{" "}<span className="num ms-1 opacity-70">{n.toLocaleString("en-US")}</span></>}
          </SegmentedControlItem>
        );
        return none ? <span key={s} data-mode-reason="" title="Import documents in Collections first" className="inline-flex">{item}</span> : item;
      })}
    </SegmentedControl>
  );
}
