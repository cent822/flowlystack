// What the whole app needs to know about the Trash: how many items are in it. Every delete and restore calls refreshTrash().
import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api } from "./api";

const COUNT = ["trash", "count"];
export const TRASH_LIST = ["trash", "list"];

/** After something was moved to the Trash, restored or deleted for good. Never throws: a failed answer keeps the old one. */
export const refreshTrash = (client: QueryClient) => client.refetchQueries({ queryKey: ["trash"], type: "active" });

/** For the sidebar. Asked again on every change of page, so a delete from another tab or an agent shows there too. 0 while it is not known. */
export function useTrashCount(page: string) {
  const client = useQueryClient();
  const { data } = useQuery({ queryKey: COUNT, queryFn: () => api<{ count: number }>("trash/count") });
  useEffect(() => { client.refetchQueries({ queryKey: COUNT }, { cancelRefetch: false }); }, [client, page]);   // at the start this joins the first request
  return data?.count ?? 0;
}
