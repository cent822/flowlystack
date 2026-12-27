// The two answers behind the notices after login, each read once per app load (never per page change): the badge on the version line and
// shell/notices.tsx read the same query. A failed call is silent: nothing shows and nothing is said.
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { Pending, Update } from "./notices-rules";

export const useUpdate = () => useQuery({ queryKey: ["update"], queryFn: () => api<Update>("update"), staleTime: Infinity });
export const usePending = () => useQuery({ queryKey: ["whatsnew-pending"], queryFn: () => api<Pending>("about/whatsnew"), staleTime: Infinity });
