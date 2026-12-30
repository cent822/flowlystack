// Every call to the backend goes through here. The body is sent as JSON, except a picture (a Blob), which goes as it is, with its own type.
// A failed call throws an ApiError with the server's own message. A 401 means the
// session is over: the browser goes to the login page and comes back to this address afterwards.

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

let leaving = false;
export function toLogin() {
  if (leaving) return;
  leaving = true;
  const here = location.pathname + location.search + location.hash;
  location.replace("/login" + (here === "/" ? "" : "?next=" + encodeURIComponent(here)));
}

type Options = { method?: string; body?: unknown; signal?: AbortSignal };

/** The answer itself, for what is not JSON: a stream or a file. */
export async function request(path: string, options: Options = {}) {
  const { method = "GET", body, signal } = options;
  const res = await fetch("/api/" + path, {
    method,
    signal,
    ...(body === undefined ? {}
      : body instanceof Blob ? { headers: { "Content-Type": body.type }, body }
      : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  if (res.ok) return res;
  if (res.status === 401 && !path.startsWith("auth/")) toLogin();
  const detail = (await res.json().catch(() => null))?.detail;
  throw new ApiError(typeof detail === "string" ? detail : `The server answered with an error (${res.status}).`, res.status);
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  return (await request(path, options)).json();
}
