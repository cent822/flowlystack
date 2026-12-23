// One captured prompt (#/prompts/<id>): the shared editor with what the Library adds, the line under the title. It is loaded when it is
// opened, and not under a ["library"] key: a change made elsewhere must not replace what is being typed.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api } from "@/lib/api";
import { useAddress } from "@/lib/route";
import { Back, type Doc, Editor } from "@/shared/editor/editor";
import { Empty, Loading } from "@/shared/page";
import { usePromote } from "@/shared/use-promote";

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
  const toStudio = usePromote();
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
        actions={[{ label: "Save as reusable prompt", run: (doc, dirty) => toStudio.run(doc.id, { dirty }) }]}
        exported={() => ({ front: [`project: ${JSON.stringify(data.project || "")}`], json: { project: data.project || "", source: data.source, captured: new Date(data.ts * 1000).toISOString() } })}
      />
      {toStudio.question}
    </>
  );
}
