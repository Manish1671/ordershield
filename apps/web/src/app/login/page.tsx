"use client";

import type { AuthSessionResponse } from "@ordershield/shared";
import { type FormEvent, useEffect, useState } from "react";
import { apiFetch } from "../../lib/api";

/**
 * Minimal sign-in page (Phase 1) for exercising the cookie auth flow from a browser.
 * The full dashboard UI arrives in Phase 7.
 */
export default function LoginPage() {
  const [session, setSession] = useState<AuthSessionResponse | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      let res = await apiFetch("/auth/me").catch(() => null);
      if (res?.status === 401) {
        // Access cookie expired or missing: try the refresh cookie once.
        const refreshed = await apiFetch("/auth/refresh", { method: "POST" }).catch(() => null);
        if (refreshed?.ok) res = await apiFetch("/auth/me");
      }
      if (res?.ok) setSession((await res.json()) as AuthSessionResponse);
      setChecking(false);
    })();
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      const res = await apiFetch("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      if (res.ok) setSession((await res.json()) as AuthSessionResponse);
      else
        setError(
          res.status === 401 ? "Invalid email or password" : `Sign-in failed (${res.status})`,
        );
    } catch {
      setError("Could not reach the API. Is it running on port 4000?");
    } finally {
      setBusy(false);
    }
  }

  async function onLogout() {
    await apiFetch("/auth/logout", { method: "POST" }).catch(() => null);
    setSession(null);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <div>
        <p className="text-sm font-medium uppercase tracking-wide text-emerald-700">OrderShield</p>
        <h1 className="text-2xl font-semibold">Merchant sign in</h1>
      </div>

      {checking ? (
        <p className="text-slate-500">Checking session…</p>
      ) : session ? (
        <section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-emerald-700 font-medium">Signed in</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-slate-500">Name</dt>
            <dd>{session.user.name}</dd>
            <dt className="text-slate-500">Email</dt>
            <dd>{session.user.email}</dd>
            <dt className="text-slate-500">Role</dt>
            <dd>{session.user.role}</dd>
            <dt className="text-slate-500">Brand</dt>
            <dd>{session.brand.name}</dd>
          </dl>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="mt-2 rounded-md border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50"
          >
            Sign out
          </button>
        </section>
      ) : (
        <form
          onSubmit={(e) => void onSubmit(e)}
          className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5"
        >
          <label className="flex flex-col gap-1 text-sm">
            Email
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              className="rounded-md border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Password
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="rounded-md border border-slate-300 px-3 py-2"
            />
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      )}
    </main>
  );
}
