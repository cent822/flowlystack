// Who is signed in. Each tab signs in for itself: the login page leaves a mark in the tab, and a tab without it (a new one, or after
// the browser was closed) asks for the password again although the cookie is shared. Nothing is shown before the server has answered.
import { useQuery } from "@tanstack/react-query";
import { api, toLogin } from "./api";

const TAB = "flowlystack-tab";   // written by the login page too

/** `avatar` is the version of the profile picture, or null without one. */
type State = { enabled: boolean; signed_in: boolean; username: string; avatar?: number | null };

const marked = () => {
  try { return sessionStorage.getItem(TAB) === "1"; } catch { return true; }   // storage is blocked: the cookie alone decides
};

async function read(): Promise<State> {
  const s = await api<State>("auth/state");
  if (!s.enabled) {
    try { sessionStorage.setItem(TAB, "1"); } catch { /* nothing to remember */ }
    return s;
  }
  if (s.signed_in && marked()) return s;
  toLogin();
  return new Promise(() => {});   // the browser is leaving: keep the page empty
}

export const useSession = () => useQuery({ queryKey: ["session"], queryFn: read, staleTime: Infinity });

/** Asks the server again, for a page that is already open; goes to the login page when the session has ended. Throws when the server is away. */
export async function stillSignedIn() {
  const s = await api<State>("auth/state", { signal: AbortSignal.timeout(10_000) });
  if (!s.enabled || s.signed_in) return true;
  toLogin();
  return false;
}

/** Ends this browser's session. Throws when the server could not be reached, so nobody believes they are signed out when they are not. */
export async function signOut() {
  await api("auth/logout", { method: "POST" });
  location.replace("/login");
}
