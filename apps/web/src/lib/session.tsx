"use client";

import type { AuthSessionResponse } from "@ordershield/shared";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { LogoMark } from "../components/logo";
import { authedFetch } from "./api";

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
    return (
      <div role="status" aria-label="Loading" className="grid min-h-screen place-items-center">
        <LogoMark className="size-10 animate-pulse" />
      </div>
    );
  }
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}
