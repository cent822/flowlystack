// One Studio prompt (#/studio/<id>): the shared editor with what Studio adds, the status, its properties, its notes and pictures and where
// it came from. Status is written by Save; properties are written at once by Done, and go with Save only when that failed.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useAddress } from "@/lib/route";
import { Back, type Doc, Editor } from "@/shared/editor/editor";
import { studioExport } from "@/shared/editor/export";
import { Empty, Loading } from "@/shared/page";
import { AssistantButton, AssistantPanel, useAssistantOpen } from "./assistant/panel";
import type { Status } from "./data";
import { NotesButton } from "./notes";
import { PropertiesButton, type Prop, sameProps } from "./properties";
import { FinalHint, StatusControl } from "./status";

type Studio = Doc & {
  meta: Doc["meta"] & { status: Status; properties: Prop[] };
  variables: string[];
  derived_from?: { store: string; id: string; title?: string | null } | null;
};
/** What is chosen on this page and not on the server yet. */
type Draft = { status?: Status; properties?: Prop[] };

const stamp = (ts: number) => new Date(ts * 1000).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

export default function StudioPromptPage() {
  // The page can be drawn once with the next address before App has taken it away: nothing is asked for then
  const { page, parts: [id] } = useAddress();
  return page === "studio" && id && id !== "new" ? <One key={id} id={id} /> : null;
}

function One({ id }: { id: string }) {
  const client = useQueryClient(), path = "studio/" + encodeURIComponent(id);
  // Not under ["studio"]: a write there must not replace what is being typed
  const { data, error } = useQuery({ queryKey: ["studio-prompt", id], queryFn: () => api<Studio>(path), gcTime: 0, staleTime: Infinity, refetchOnReconnect: false });
  // Kept in a ref too, so that the question before leaving reads it as it is this moment
  const [, setDraft] = useState<Draft>({}), now = useRef<Draft>({});
  const choose = (patch: Draft) => { now.current = { ...now.current, ...patch }; setDraft(now.current); };
  const assistant = useAssistantOpen();
  if (!data) {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-6 max-sm:p-4">
        <Back />
        {!error ? <Loading /> : <div role="alert"><Empty>{error instanceof ApiError && error.status === 404 ? "This prompt no longer exists (it may have been moved to the trash)." : "Could not load this prompt."}</Empty></div>}
      </div>
    );
  }
  const status = (saved: Doc) => now.current.status ?? (saved as Studio).meta.status;
  const properties = (saved: Doc) => now.current.properties ?? (saved as Studio).meta.properties;
  const patch = (saved: Doc) => {
    const { meta } = saved as Studio;
    return {
      ...(status(saved) !== meta.status ? { status: status(saved) } : {}),
      ...(sameProps(properties(saved), meta.properties) ? {} : { properties: properties(saved) }),
    };
  };
  const from = data.derived_from, changed = () => client.invalidateQueries({ queryKey: ["studio"] });
  return (
    <Editor
      path={path} doc={data} noNote changed={changed}
      sub={<>
        <span>{data.id}</span><span>Created {stamp(data.ts)}</span>
        {from && <span>Derived from <a className="text-(--link) underline-offset-2 hover:underline" href={"#/prompts/" + encodeURIComponent(from.id)}>{from.title || "a Library prompt"}</a>{from.title === null && " (no longer in the Library)"}</span>}
      </>}
      fields={{ unsaved: (saved) => Object.keys(patch(saved)).length > 0, patch, discard: () => choose({ status: undefined, properties: undefined }) }}
      refuse={(text) => (text.trim() ? undefined : "Write some text first")}
      beside={(saved) => <StatusControl status={status(saved)} choose={(s) => choose({ status: s })} />}
      below={(saved, textChanged) => <FinalHint shown={textChanged && status(saved) === "final"} refine={() => choose({ status: "refined" })} />}
      buttons={(hands) => <>
        <NotesButton id={data.id} path={path} hands={hands} list={properties(hands.saved)} written={() => choose({ properties: undefined })} wrote={changed} />
        <PropertiesButton path={path} hands={hands} list={properties(hands.saved)} hold={(list) => choose({ properties: list })} wrote={changed} />
      </>}
      tools={<AssistantButton open={assistant.open} toggle={assistant.toggle} />}
      side={{ open: assistant.open, panel: (hands) => assistant.opened && <AssistantPanel id={data.id} path={path} open={assistant.open} hands={hands} list={properties(hands.saved)} /> }}
      exported={(saved) => {
        const d = saved as Studio;
        return studioExport({ status: status(saved), properties: properties(saved), variables: d.variables, derived_from: d.derived_from ?? null, ts: d.ts });
      }}
    />
  );
}
