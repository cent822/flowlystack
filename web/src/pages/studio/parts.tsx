// What a card and a row both have: the status chip, the star, the matches in a note or a link title, and Move to Trash.
import { StarIcon, Trash2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Marked } from "@/shared/marked";
import { type Prompt, STATUS, type Status } from "./data";

export const StatusChip = ({ status }: { status: Status }) => <Badge data-tone={status === "final" ? "ok" : status === "refined" ? "info" : "plain"}>{STATUS[status] ?? status}</Badge>;

/** What the whole card or row does is its title link; this sits above that link. */
const ON_TOP = "relative z-1 size-6.5 shrink-0 sm:size-6.5";

export function Star({ on, toggle, className }: { on: boolean; toggle: () => void; className?: string }) {
  const name = on ? "Remove the star" : "Star this prompt";
  return (
    <Button data-star="" size="icon-xs" variant="ghost" aria-pressed={on} aria-label={name} title={name} className={cn(ON_TOP, on ? "text-(--star)" : "text-(--soft)", className)} onClick={toggle}>
      <StarIcon className={cn(on && "fill-current")} />
    </Button>
  );
}
export const TrashButton = ({ trash }: { trash: () => void }) => (
  <Button size="icon-xs" variant="ghost" className={cn(ON_TOP, "text-(--soft) hover:text-(--bad)")} aria-label="Move to trash" title="Move to trash" onClick={trash}><Trash2Icon /></Button>
);

export const Found = ({ o }: { o: Prompt }) => (
  <>
    {o.hl?.note && <p data-note className="hint truncate"><strong className="font-semibold">Note </strong><Marked text={o.hl.note} /></p>}
    {o.hl?.link && <p data-link className="hint truncate"><strong className="font-semibold">Link </strong><Marked text={o.hl.link} /></p>}
  </>
);

export type Acts = { star: (o: Prompt) => void; trash: (o: Prompt) => void; opened: () => void };
/** True for a plain click: ⌘, Ctrl or Shift open the prompt elsewhere and the list stays. */
export const here = (e: { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean }) => !e.metaKey && !e.ctrlKey && !e.shiftKey;
