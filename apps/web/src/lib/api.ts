/** Browser-side base URL of the OrderShield API. Auth cookies are sent with `credentials: "include"`. */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${API_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: { "content-type": "application/json", ...init.headers },
  });
}

let refreshing: Promise<boolean> | null = null;

/**
 * Swaps the refresh cookie for a new session. Refresh tokens work once, and the API treats a second
 * use as theft and signs the user out, so requests that find the session expired at the same time
 * must share one refresh (and the lock keeps other tabs from racing it).
 */
function refreshSession(): Promise<boolean> {
  const refresh = () =>
    apiFetch("/auth/refresh", { method: "POST" }).then(
      (res) => res.ok,
      () => false,
    );
  const locks = globalThis.navigator?.locks;
  refreshing ??= (locks ? locks.request("ordershield-refresh", refresh) : refresh()).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/**
 * Fetches with the auth cookies; on a 401 refreshes the session once and retries. Returns the final
 * response (still 401 when the session is gone).
 */
export async function authedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await apiFetch(path, init);
  if (res.status !== 401) return res;
  return (await refreshSession()) ? apiFetch(path, init) : res;
}

/** Error text from an API error body (NestJS `message` may be a string or a list). */
export async function errorMessage(res: Response): Promise<string> {
  const body = (await res.json().catch(() => ({}))) as { message?: string | string[] };
  const msg = Array.isArray(body.message) ? body.message.join("; ") : body.message;
  return msg ?? `Request failed (${res.status})`;
}
