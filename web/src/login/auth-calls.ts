// The four calls the login page makes, and nothing else. It loads none of the app (no router, no query cache, no lib/api.ts), so it stays small.
// A password, a code and a ticket pass through here and are never kept, logged or put in an address.
import { safeNext } from "./login-rules";

const TAB = "flowlystack-tab";   // the same mark as lib/session.ts reads: written only after a sign-in that worked

export type State = { enabled: boolean; needs_setup: boolean; signed_in: boolean };
export type Answer = { ok: boolean; status: number; data: { twostep?: boolean; ticket?: string }; detail: string; retry: number };

export const readState = async (): Promise<State> => (await fetch("/api/auth/state")).json();

export async function post(path: "signup" | "login" | "login/code", body: object): Promise<Answer> {
  const r = await fetch("/api/auth/" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data, detail: typeof data.detail === "string" ? data.detail : "", retry: Number(r.headers.get("Retry-After")) || 0 };
}

export const tabMarked = () => {
  try { return sessionStorage.getItem(TAB) === "1"; } catch { return true; }   // storage is blocked: the cookie alone decides
};

/** Where to go on: the return address (same site only, hash kept). */
export const nextPath = () => safeNext(new URLSearchParams(location.search).get("next"));

/** Marks this tab as signed in, then loads the page that was asked for (a full load, so the app starts with the new cookie). */
export function goOn() {
  try { sessionStorage.setItem(TAB, "1"); } catch { /* nothing to remember */ }
  location.replace(nextPath());
}
