// The bar above the Outline: the keys as a hint (or, while rows are chosen, how many with Delete and Clear selection) and the buttons that add a Prompt, Spec, Note or Phase, and Clear plan.
import { PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Bar({ picked, locked, empty }: { picked: number; locked: boolean; empty: boolean }) {
  return (
    <div data-outline-bar="" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b bg-(--card) px-4 py-2 max-sm:px-3">
      {picked ? (
        <span className="flex items-center gap-2"><strong data-picked-count="" className="text-[14px] font-semibold">{picked} selected</strong>
          <Button type="button" size="sm" variant="destructive-outline" data-act="delpicked" disabled={locked}><Trash2Icon /><span>Delete</span></Button>
          <Button type="button" size="sm" variant="outline" data-act="unpick">Clear selection</Button></span>
      ) : (
        <p data-outline-hint="" className="hint min-w-0 flex-1 basis-72">Enter finishes a title · Ctrl+Enter adds a prompt below · Tab moves it into the phase above · Shift+Tab takes it out · Esc leaves the field · ↑ ↓ move between rows · Cmd/Ctrl+click or Shift+click selects rows</p>
      )}
      <span className="flex flex-wrap items-center gap-2">
        {([["prompt", "Prompt"], ["spec", "Spec"], ["note", "Note"], ["phase", "Phase"]] as const).map(([k, label]) => (
          <Button key={k} type="button" size="sm" variant="outline" data-add={k} disabled={locked}><PlusIcon /><span>{label}</span></Button>
        ))}
        <Button type="button" size="sm" variant="destructive-outline" data-act="clear" disabled={locked || empty} title="Remove every block and phase except the Brief"><Trash2Icon /><span>Clear plan</span></Button>
      </span>
    </div>
  );
}
