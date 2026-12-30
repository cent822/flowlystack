// Tag, Promote and Promote as template, for the panel and the group cards. They are the only parts of the Gallery that write, and only after a dialog has asked.
// After a save the server builds the snapshot again (once), the page asks every 1.5 s until it is there, and the new snapshot drops the selection.
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { usePromote } from "@/shared/use-promote";
import { type PromptSnapshot, type Repeat, type Row, rebuildGallery } from "../data";
import { type Actions, ActionsContext } from "./context";
import { TagDialog } from "./tag";
import { type Pick, TemplateDialog } from "./template";

export function ActionsProvider({ snap, children }: { snap: PromptSnapshot; children: ReactNode }) {
  const client = useQueryClient(), copy = usePromote();
  // the prompt or group is kept as it was when the dialog opened: a new snapshot (row numbers change) must not swap it under the user's hands
  const [tagging, setTagging] = useState<Row | null>(null), [tagOpen, setTagOpen] = useState(false);
  const [group, setGroup] = useState<{ group: Repeat; rows: Row[] } | null>(null), [groupOpen, setGroupOpen] = useState(false), chosen = useRef<Pick | null>(null);
  // The tags just saved, until the next snapshot has them: opening the dialog again must show them, not the old snapshot's
  const recent = useRef(new Map<string, string[]>()), [opened, setOpened] = useState(0);
  useEffect(() => { recent.current.clear(); }, [snap]);
  const saved = async () => {
    await rebuildGallery().catch(() => {});   // the next look rebuilds on its own when this fails
    client.invalidateQueries({ queryKey: ["gallery"] });
    client.invalidateQueries({ queryKey: ["library"] });
  };
  const actions = useMemo<Actions>(() => ({
    tag: (row) => { setTagging({ ...row, tags: recent.current.get(row.id) ?? row.tags }); setOpened((n) => n + 1); setTagOpen(true); },
    promote: (row) => {
      copy.run(row.id, { withReason: true, saved, first: { title: "Save as reusable prompt", message: "A copy of this prompt is saved in Prompt Studio, with a link back. The Library prompt does not change.", confirm: "Save copy" } });
    },
    template: (g) => { setGroup({ group: snap.repeats[g], rows: snap.rows }); setGroupOpen(true); },
  }), [snap]);   // eslint-disable-line react-hooks/exhaustive-deps -- copy and saved only call what is current
  return (
    <ActionsContext.Provider value={actions}>
      {children}
      <TagDialog key={opened} row={tagging} open={tagOpen} close={() => setTagOpen(false)} saved={(tags) => { if (tagging) recent.current.set(tagging.id, tags); saved(); }} />
      <TemplateDialog
        group={group?.group ?? null} rows={group?.rows ?? []} open={groupOpen} close={() => setGroupOpen(false)}
        picked={(p) => { chosen.current = p; setGroupOpen(false); }}
        gone={() => {   // the next question comes once this dialog has faded out
          const p = chosen.current;
          chosen.current = null;
          if (p) copy.run(p.id, { withReason: true, saved, extra: { ...(p.title ? { title: p.title } : {}), tags: ["template"] } });
        }}
      />
      {copy.question}
    </ActionsContext.Provider>
  );
}
