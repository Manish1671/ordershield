"use client";

import type { AuthSessionResponse } from "@ordershield/shared";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { apiFetch } from "./api";

/**
 * Fetches with the auth cookies; on a 401 tries the refresh cookie once and retries. Returns the
 * final response (still 401 when the session is gone).
 */
export async function authedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await apiFetch(path, init);
  if (res.status !== 401) return res;
  const refreshed = await apiFetch("/auth/refresh", { method: "POST" }).catch(() => null);
  return refreshed?.ok ? apiFetch(path, init) : res;
}

/** Error text from an API error body (NestJS `message` may be a string or a list). */
export async function errorMessage(res: Response): Promise<string> {
  const body = (await res.json().catch(() => ({}))) as { message?: string | string[] };
  const msg = Array.isArray(body.message) ? body.message.join("; ") : body.message;
  return msg ?? `Request failed (${res.status})`;
}

const SessionContext = createContext<AuthSessionResponse | null>(null);

export function useSession(): AuthSessionResponse {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession outside SessionGate");
  return session;
}

/** Can this user change brand configuration (rules, stores, keys, settings, reviews)? */
export function useCanEdit(): boolean {
  return useSession().user.role !== "VIEWER";
}

/** Renders children only for a signed-in user; otherwise sends them to /login. */
export function SessionGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<AuthSessionResponse | null>(null);

  useEffect(() => {
    let active = true;
    authedFetch("/auth/me")
      .then(async (res) => {
        if (!active) return;
        if (res.ok) setSession((await res.json()) as AuthSessionResponse);
        else router.replace("/login");
      })
      .catch(() => router.replace("/login"));
    return () => {
      active = false;
    };
  }, [router]);

  if (!session) {
    return <p className="p-8 text-sm text-slate-500">Loading…</p>;
  }
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}
