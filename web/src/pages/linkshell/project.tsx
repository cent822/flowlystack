// Linkshell: one project, #/linkshell/<id>. The canvas (editing the plan, with its autosave), with Follow and Outline as stand-ins under the same header. Opening a project writes
// nothing but the view. A save waiting is sent when the tab is hidden or closed, when the view changes and when the page goes. An id the server does not know goes back to the list with a message.
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { ApiError, api } from "@/lib/api";
import { homeOf } from "@/lib/backhome";
import { projectTail, useTail } from "@/lib/crumbs";
import { useLeave } from "@/lib/leave";
import { useAddress } from "@/lib/route";
import { toast } from "@/lib/toast";
import { Failed, Loading } from "@/shared/page";
import { Canvas } from "./canvas/canvas";
import { type Store, createStore, useStore } from "./canvas/store";
import type { Loaded } from "./canvas/types";
import { Header, type View } from "./canvas/header";
import { Follow } from "./follow/follow";

const viewOf = (second?: string): View => (second === "follow" || second === "outline" ? second : "canvas");

/** The header and what is under it, once the project is here. The store is made once and kept while the page is open, so a visit to Follow and back finds the view as it was. */
function Opened({ data, view }: { data: Loaded; view: View }) {
  const store = useMemo(() => createStore(data), [data.project.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {   // what is waiting is sent when the tab is hidden (a normal request: the page lives on and learns the new `rev`), when it is closed (the beacon), and when this page goes
    const hide = () => { if (document.visibilityState === "hidden") store.flush(false); }, close = () => store.flush(true);
    const shown = (e: PageTransitionEvent) => { if (e.persisted && store.saver.beaconed()) location.reload(); };   // back from the back-forward cache after a beacon: its `rev` is stale
    addEventListener("pagehide", close); addEventListener("pageshow", shown); document.addEventListener("visibilitychange", hide);
    return () => { removeEventListener("pagehide", close); removeEventListener("pageshow", shown); document.removeEventListener("visibilitychange", hide); store.flush(false); };
  }, [store]);
  useEffect(() => { store.flush(false); }, [store, view]);   // a tab change sends what is waiting
  useLeave({   // text typed into a block and not saved: leaving the project (the list, another project, the tab) asks; Follow and Outline are inside it and keep the text
    dirty: (to) => store.anyDirty() && !(to === `#/linkshell/${store.id}` || to.startsWith(`#/linkshell/${store.id}/`) || to.startsWith(`#/linkshell/${store.id}?`)),
    ask: () => ({ message: "A block has text that is not saved. Leave and discard it?" }),
    discard: () => store.clearDrafts(),
  });
  return <Page store={store} view={view} />;
}

function Page({ store, view }: { store: Store; view: View }) {
  const { plan, project, save } = useStore(store);
  useTail(projectTail({ id: project.id, name: project.name }, view));
  return (
    <div className="flex h-full min-h-120 flex-col" data-linkshell-project={project.id}>
      <Header store={store} project={project} plan={plan} view={view} save={save} />
      {view === "canvas" ? <Canvas store={store} /> : view === "follow" ? <Follow store={store} /> : (
        <div className="p-6 max-sm:p-4"><div className="panel grid gap-1 p-4"><p className="font-[450] text-(--soft)">This page is not rebuilt yet. Use the released app for it.</p></div></div>
      )}
    </div>
  );
}

export default function Project() {
  const { parts } = useAddress(), id = parts[0] ?? "", view = viewOf(parts[1]);
  const project = useQuery({
    queryKey: ["linkshell", "project", id], queryFn: ({ signal }) => api<Loaded>("linkshell/" + encodeURIComponent(id), { signal }),
    gcTime: 0, staleTime: Infinity,   // each visit asks again; while it is open the picture is never replaced by a later answer
  });
  const gone = project.error instanceof ApiError && (project.error.status === 404 || project.error.status === 400);
  useEffect(() => {
    if (!gone) return;
    toast({ message: "That project no longer exists.", ms: 3000 });
    location.replace(homeOf("#/linkshell") ?? "#/linkshell");
  }, [gone]);
  if (project.data) return <Opened key={id} data={project.data} view={view} />;
  if (project.isError && !gone) return <div className="p-6 max-sm:p-4"><Failed retry={() => project.refetch()}>Could not load the project.</Failed></div>;
  return <div className="p-6 max-sm:p-4"><Loading /></div>;
}
