// One captured prompt (#/prompts/<id>): the shared editor with what the Library adds, the line under the title. It is loaded when it is
// opened, and not under a ["library"] key: a change made elsewhere must not replace what is being typed.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { ApiError, api } from "@/lib/api";
import { go } from "@/lib/leave";
import { useAddress } from "@/lib/route";
import { toast } from "@/lib/toast";
import { type Question, useConfirm } from "@/shared/confirm";
import { Back, type Doc, Editor } from "@/shared/editor/editor";
import { Empty, Loading } from "@/shared/page";

type Prompt = Doc & { project: string; agent?: string; model?: string; source: string };
const stamp = (ts: number) => new Date(ts * 1000).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

export default function PromptPage() {
  // The page can be drawn once with the next address before App has taken it away: nothing is asked for then
  const { page, parts: [id] } = useAddress();
  return page === "prompts" && id ? <One key={id} id={id} /> : null;
}

function One({ id }: { id: string }) {
  const client = useQueryClient(), path = "prompts/" + encodeURIComponent(id);
  const { data, error } = useQuery({ queryKey: ["prompt", id], queryFn: () => api<Prompt>(path), gcTime: 0, staleTime: Infinity, refetchOnReconnect: false });
  const toStudio = useSaveToStudio();
  if (!data) {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-6 max-sm:p-4">
        <Back />
        {!error ? <Loading /> : <div role="alert"><Empty>{error instanceof ApiError && error.status === 404 ? "This prompt no longer exists (it may have been moved to the trash)." : "Could not load this prompt."}</Empty></div>}
      </div>
    );
  }
  return (
    <>
      <Editor
        path={path} doc={data} changed={() => client.invalidateQueries({ queryKey: ["library"] })}
        sub={<><span>{data.id}</span><span>{data.project || "unknown"}</span><span>{data.agent || "claude"}{data.model ? ` · ${data.model}` : ""}</span><span>Captured {stamp(data.ts)} · {data.source}</span></>}
        actions={[{ label: "Save as reusable prompt", run: toStudio.run }]}
        exported={() => ({ front: [`project: ${JSON.stringify(data.project || "")}`], json: { project: data.project || "", source: data.source, captured: new Date(data.ts * 1000).toISOString() } })}
      />
      {toStudio.question}
    </>
  );
}

/** Copies the prompt's saved text into Prompt Studio; the Library prompt itself is never changed, and the copy keeps a link back. */
function useSaveToStudio() {
  const [ask, question] = useConfirm(), running = useRef(false);
  /** True for yes. It answers once the question has gone, so that the next one can come. */
  const yes = (q: Omit<Question, "run" | "gone" | "plain">) => new Promise<boolean>((done) => {
    let agreed = false;
    ask({ ...q, plain: true, run: async () => { agreed = true; return null; }, gone: () => done(agreed) });
  });
  const run = async (doc: Doc, dirty: boolean) => {
    if (running.current) return;
    running.current = true;
    try {
      if (dirty && !await yes({ title: "Unsaved changes", message: "Only the saved text is copied to Prompt Studio. Your unsaved edits stay here.", confirm: "Copy saved text" })) return;
      const have = await api<{ matched: number; items: { title: string }[] }>("studio?page_size=1&derived_from=" + encodeURIComponent(doc.id));
      if (have.matched && !await yes({ title: "Already in Prompt Studio", message: `This prompt was already saved there as “${have.items[0].title}”. Save another copy?`, confirm: "Save another copy" })) return;
      const made = await api<{ id: string }>("studio", { method: "POST", body: { from_library: doc.id } });
      toast({ message: "Saved to Prompt Studio.", action: "Open in Studio", ms: 10000, onAction: () => go("#/studio/" + encodeURIComponent(made.id)) });
    } catch {
      toast({ kind: "failed", message: "Could not save to Prompt Studio." });
    } finally {
      running.current = false;
    }
  };
  return { run, question };
}
