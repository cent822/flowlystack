// The saved conversations of a collection, and the ⋯ menu that a row and the title above the thread share: rename, pin, export, delete.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DownloadIcon, EllipsisIcon, PencilIcon, PinIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Menu, MenuItem, MenuLinkItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { api } from "@/lib/api";
import { useHotkeyLabel } from "@/lib/hotkeys";
import { toast } from "@/lib/toast";
import { useConfirm } from "@/shared/confirm";
import { TextField } from "@/shared/fields";
import { FormDialog } from "@/shared/form-dialog";
import { Failed, Loading } from "@/shared/page";
import { newChat, retitle, threadOf } from "./store";

export type Row = { id: string; title: string; pinned: boolean; updated_at?: number };
type Answer = { items: Required<Row>[]; history: boolean };

const chatsPath = (cid: string) => `collections/${encodeURIComponent(cid)}/chats`;
export const chatPath = (cid: string, id: string) => `${chatsPath(cid)}/${encodeURIComponent(id)}`;
export const useChats = (cid: string) => useQuery({ queryKey: ["chats", cid], queryFn: ({ signal }) => api<Answer>(chatsPath(cid), { signal }), gcTime: 0 });

/** What the menu does. `parts` goes on the page once: the rename dialog and the question before deleting. */
export function useChatActions(cid: string, box: () => HTMLElement | null) {
  const client = useQueryClient(), reload = () => client.invalidateQueries({ queryKey: ["chats", cid] });
  const [ask, question] = useConfirm();
  const [of, setOf] = useState<Row>(), [naming, setNaming] = useState(false), [typed, setTyped] = useState<string>(), [error, setError] = useState("");
  const name = typed ?? of?.title ?? "";
  const submit = async () => {
    const title = name.trim();
    if (!title) { setError("Give it a title."); return; }
    if (title === of!.title) { setNaming(false); return; }
    setError("");
    try {
      await api(chatPath(cid, of!.id), { method: "PATCH", body: { title } });
      retitle(cid, of!.id, title);
      await reload();
      setNaming(false);
    } catch (e) { setError("Could not rename: " + (e as Error).message); }   // S6-R20
  };
  return {
    rename: (row: Row) => { setOf(row); setNaming(true); },
    pin: async (row: Row) => {
      try { await api(chatPath(cid, row.id), { method: "PATCH", body: { pinned: !row.pinned } }); } catch (e) { toast({ kind: "failed", message: "Could not change that: " + (e as Error).message }); }
      await reload();
    },
    remove: (row: Row) => ask({
      title: "Delete conversation", confirm: "Delete",
      message: `Delete “${row.title || "this conversation"}” for good? Its saved questions, answers and sources are removed and can't be restored.`,
      run: async () => {
        try { await api(chatPath(cid, row.id), { method: "DELETE" }); } catch { /* already gone */ }
        if (threadOf(cid).chat?.id === row.id) newChat(cid);
        await reload();
        return box();
      },
    }),
    parts: (
      <>
        <FormDialog open={naming} onCancel={() => setNaming(false)} onGone={() => { setTyped(undefined); setError(""); }} title="Rename conversation" confirm="Rename" submit={submit} error={error}>
          <TextField autoFocus onFocus={(e) => e.target.select()} label="Title" autoComplete="off" maxLength={120} value={name} onChange={(e) => setTyped(e.target.value)} />
        </FormDialog>
        {question}
      </>
    ),
  };
}
export type ChatActions = Omit<ReturnType<typeof useChatActions>, "parts">;

const ITEM = "cursor-pointer gap-2.5 px-2.5";

export function ChatMenu({ cid, row, on, className }: { cid: string; row: Row; on: ChatActions; className?: string }) {
  const file = (format: string) => `/api/${chatPath(cid, row.id)}/export?format=${format}`;
  return (
    <Menu modal={false}>
      <MenuTrigger render={<Button size="icon-xs" variant="ghost" className={`size-6.5 shrink-0 text-(--soft) sm:size-6.5 ${className ?? ""}`} aria-label="Conversation options" title="Options" />}><EllipsisIcon /></MenuTrigger>
      <MenuPopup align="end" className="w-55">
        <MenuItem className={ITEM} onClick={() => on.rename(row)}><PencilIcon />Rename</MenuItem>
        <MenuItem className={ITEM} onClick={() => on.pin(row)}><PinIcon />{row.pinned ? "Unpin" : "Pin"}</MenuItem>
        <MenuLinkItem className={ITEM} closeOnClick href={file("md")} download><DownloadIcon />Export as Markdown</MenuLinkItem>
        <MenuLinkItem className={ITEM} closeOnClick href={file("json")} download><DownloadIcon />Export as JSON</MenuLinkItem>
        <MenuSeparator />
        <MenuItem variant="destructive" className={ITEM} onClick={() => on.remove(row)}><Trash2Icon />Delete</MenuItem>
      </MenuPopup>
    </Menu>
  );
}

const DAY = 86400, GROUPS = ["Pinned", "Today", "Yesterday", "Previous 7 days", "Previous 30 days", "Older"];
function groupOf(x: Required<Row>) {
  if (x.pinned) return "Pinned";
  const d = new Date(), ago = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 1000 - x.updated_at;
  return ago < 0 ? "Today" : ago < DAY ? "Yesterday" : ago < 7 * DAY ? "Previous 7 days" : ago < 30 * DAY ? "Previous 30 days" : "Older";
}

type Props = { cid: string; current?: string; open: (id: string) => void; fresh: () => void; on: ChatActions };

export function ChatList({ cid, current, open, fresh, on }: Props) {
  const chats = useChats(cid), key = useHotkeyLabel("conewchat");
  const items = chats.data?.items ?? [], history = chats.data?.history ?? true;
  return (
    <>
      <Button variant="outline" title={`New chat (${key})`} onClick={fresh}><PlusIcon />New chat<Kbd aria-hidden="true">{key}</Kbd></Button>
      <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] content-start gap-0.5 overflow-y-auto p-0.5">
        {!chats.data ? (chats.isError ? <Failed retry={() => chats.refetch()}>Could not load the conversations.</Failed> : <Loading />)   // S6-R18
          : !items.length ? <p className="hint px-2.5 py-1">{history ? "Your conversations will be listed here." : "History is off, so conversations are kept only while this page is open."}</p>
          : (
            <>
              {GROUPS.map((group) => {
                const rows = items.filter((x) => groupOf(x) === group);
                if (!rows.length) return null;
                return (
                  <section key={group} aria-label={group} className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
                    <h3 className="small px-2.5 pt-2">{group}</h3>
                    <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
                      {rows.map((x) => (
                        <li key={x.id} data-chat={x.id} className={`group flex items-center gap-1 rounded-md pe-1 pointer-coarse:gap-3 ${x.id === current ? "bg-(--selected)" : "hover:bg-(--hover)"}`}>
                          <button type="button" title={x.title || "Conversation"} aria-current={x.id === current ? "true" : undefined} onClick={() => open(x.id)} className="h-8 min-w-0 flex-1 cursor-pointer truncate rounded-md px-2.5 text-left font-medium text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 pointer-coarse:h-11">
                            {x.title || "Conversation"}
                          </button>
                          <ChatMenu cid={cid} row={x} on={on} className={x.id === current ? "" : "pointer-fine:not-data-popup-open:opacity-0 group-focus-within:opacity-100! group-hover:opacity-100!"} />
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
              {!history && <p className="hint px-2.5 py-1">History is off in Settings. New conversations are not saved.</p>}
            </>
          )}
      </div>
    </>
  );
}
