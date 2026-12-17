"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import { authedFetch, errorMessage } from "../lib/session";
import { inputClass } from "./ui";

/** Sign-in and sign-up share this: posts the form, then goes to the dashboard. */
export function AuthForm(props: {
  title: string;
  endpoint: "/auth/login" | "/auth/signup";
  submitLabel: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Already signed in: skip the form.
  useEffect(() => {
    authedFetch("/auth/me")
      .then((res) => res.ok && router.replace("/dashboard"))
      .catch(() => null);
  }, [router]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const body = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const res = await apiFetch(props.endpoint, { method: "POST", body: JSON.stringify(body) });
      if (res.ok) {
        router.replace("/dashboard");
        return;
      }
      setError(res.status === 401 ? "Invalid email or password" : await errorMessage(res));
    } catch {
      setError("Could not reach the API.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <div>
        <Link href="/" className="text-sm font-medium uppercase tracking-wide text-emerald-700">
          OrderShield
        </Link>
        <h1 className="text-2xl font-semibold">{props.title}</h1>
      </div>
      <form
        onSubmit={(e) => void onSubmit(e)}
        className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5"
      >
        {props.children}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
        >
          {busy ? "Please wait…" : props.submitLabel}
        </button>
      </form>
      <p className="text-center text-sm text-slate-600">{props.footer}</p>
    </main>
  );
}

export function Field(props: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  minLength?: number;
  hint?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {props.label}
      <input
        name={props.name}
        type={props.type ?? "text"}
        required
        autoComplete={props.autoComplete}
        minLength={props.minLength}
        className={inputClass}
      />
      {props.hint && <span className="text-xs text-slate-500">{props.hint}</span>}
    </label>
  );
}
