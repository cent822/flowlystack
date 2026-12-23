// "Save as reusable prompt": a copy of a Library prompt goes into Prompt Studio, with a link back; the Library prompt itself is never changed. The Library page
// and the Gallery share this one piece of code. Each question comes one at a time, after the one before has faded out.
import { useRef } from "react";
import { ApiError, api } from "@/lib/api";
import { go } from "@/lib/leave";
import { toast } from "@/lib/toast";
import { type Question, useConfirm } from "@/shared/confirm";

type Ask = Omit<Question, "run" | "gone" | "plain">;
type Options = {
  /** The prompt on screen has unsaved edits (the Library's editor): only the saved text is copied, and the user is told so. */
  dirty?: boolean;
  /** A question before anything is saved (the Gallery: its buttons say "Promote", not what happens). Not asked when the user has already said yes in a dialog of its own. */
  first?: Ask;
  /** The title and tags of the copy. */
  extra?: { title?: string; tags?: string[] };
  /** The Gallery says why a save failed ("The server said: …"); the Library says only that it did. */
  withReason?: boolean;
  /** After the copy has been saved. */
  saved?: () => void;
};

export function usePromote() {
  const [ask, question] = useConfirm(), running = useRef(false);
  /** True for yes. It answers once the question has gone, so that the next one can come. */
  const yes = (q: Ask) => new Promise<boolean>((done) => {
    let agreed = false;
    ask({ ...q, plain: true, run: async () => { agreed = true; return null; }, gone: () => done(agreed) });
  });
  const run = async (id: string, { dirty, first, extra, withReason, saved }: Options = {}) => {
    if (running.current) return;
    running.current = true;
    try {
      if (dirty && !await yes({ title: "Unsaved changes", message: "Only the saved text is copied to Prompt Studio. Your unsaved edits stay here.", confirm: "Copy saved text" })) return;
      if (first && !await yes(first)) return;
      const have = await api<{ matched: number; items: { title: string }[] }>("studio?page_size=1&derived_from=" + encodeURIComponent(id));
      if (have.matched && !await yes({ title: "Already in Prompt Studio", message: `This prompt was already saved there as “${have.items[0].title}”. Save another copy?`, confirm: "Save another copy" })) return;
      const made = await api<{ id: string }>("studio", { method: "POST", body: { from_library: id, ...extra } });
      toast({ message: "Saved to Prompt Studio.", action: "Open in Studio", ms: 10000, onAction: () => go("#/studio/" + encodeURIComponent(made.id)) });
      saved?.();
    } catch (e) {
      toast({ kind: "failed", message: withReason && e instanceof ApiError ? `Could not save to Prompt Studio. The server said: ${e.message}` : "Could not save to Prompt Studio." });
    } finally {
      running.current = false;
    }
  };
  return { run, question };
}
