// The Follow view: walks the plan one Prompt block at a time. The rail on the left (the steps by phase), the step on the right. It owns no data: every status change goes through the store's `edit`
// (one step of history, the autosave of the canvas), the note through `touch`, and the prompt text is the server's own (one assembler). The step shown is kept in the store while the project is open.
import { CheckIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { go } from "@/lib/leave";
import { toast } from "@/lib/toast";
import { runOrder } from "../canvas/geometry";
import { type Store, useStore } from "../canvas/store";
import type { Block } from "../canvas/types";
import { hrefOf, plural } from "../data";
import { briefDone, nextAfter, pickStep, progress, setStatus } from "./follow-edit.ts";
import { Rail } from "./rail";
import { type Do, Step } from "./step";

function Message({ store, title, children }: { store: Store; title: string; children: string }) {
  return (
    <div className="grid min-h-0 flex-1 place-content-center justify-items-center gap-3 p-8 text-center">
      {title === "Plan complete" && <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-(--ok-bg) text-(--ok)"><CheckIcon className="size-6" /></span>}
      <h2 className="font-semibold text-[22px]">{title}</h2>
      <p className="hint max-w-md">{children}</p>
      <Button size="sm" variant="outline" data-follow-canvas="" render={<a href={hrefOf(store.id)} />}>Back to canvas</Button>
    </div>
  );
}

export function Follow({ store }: { store: Store }) {
  const { plan } = useStore(store), [cur, setCurState] = useState(store.follow.cur), [said, setSaid] = useState("");
  const setCur = (id: string) => { store.follow.cur = id; setCurState(id); };
  const shown = pickStep(plan, cur), steps = runOrder(plan);
  /** Mark done or Skip: the step is finished, the next Ready one is shown (or Plan complete), and the toast can undo it. */
  function finish(b: Block, word: "done" | "skipped") {
    const next = setStatus(store.get().plan, b.id, word), to = nextAfter(next, b.id), what = word === "done" ? "done" : "skipped";
    if (!store.edit(() => next, `Marked ${what}`)) return;
    setCur(to); setSaid(`${b.title} marked ${what}`);
    toast({ message: `${b.title} marked ${what}.`, action: "Undo", onAction: () => { store.undo(); setCur(b.id); }, ms: 4000 });
  }
  const act: Do = {
    said: setSaid,
    pick: (id) => setCur(id),
    done: (b) => finish(b, "done"), skip: (b) => finish(b, "skipped"),
    reopen: (b) => { if (store.edit((p) => setStatus(p, b.id, "todo"), "Reopened")) { setCur(b.id); setSaid(`${b.title} reopened`); } },
    brief: () => { if (store.edit(briefDone, "Brief marked done")) { setSaid("Brief marked done"); toast({ message: "Brief marked done.", action: "Undo", onAction: () => { store.undo(); }, ms: 4000 }); } },
    show: (b) => { store.select({ blocks: new Set([b.id]), link: "", frame: "" }); store.reveal.current = b.id; void go(hrefOf(store.id)); },
  };
  const p = progress(plan);
  return (
    <div data-follow="" className="flex min-h-0 flex-1 max-md:flex-col">
      <Rail plan={plan} shown={shown && shown !== "done" ? shown.id : ""} onShow={setCur} />
      <section aria-label="Step" data-follow-main="" className="flex min-h-0 min-w-0 flex-1 flex-col bg-(--page)">
        {shown === null ? <Message store={store} title="No prompts yet">A plan is followed one Prompt block at a time. Add Prompt blocks on the canvas and link them in the order to run them.</Message>
          : shown === "done" ? <Message store={store} title="Plan complete">{`${p.done} of ${plural(p.total, "prompt")} done${p.skipped ? `, ${p.skipped} skipped` : ""}. Pick any prompt on the left to look at it again or to reopen it.`}</Message>
          : <Step key={shown.id} store={store} b={shown} n={steps.findIndex((x) => x.id === shown.id) + 1} total={steps.length} frame={plan.frames.find((f) => f.id === shown.frame)?.title ?? ""} act={act} />}
      </section>
      <p className="sr-only" role="status" aria-live="polite" data-follow-said="">{said}</p>
    </div>
  );
}
