"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { apiFetch, authedFetch, errorMessage } from "../lib/api";
import { Logo } from "./logo";
import { Scene, Street } from "./street";
import { ThemeToggle } from "./theme-toggle";
import { Button, ErrorNote, Field, inputClass } from "./ui";

/** Sign-in and sign-up share this: posts the form, then goes to the dashboard. */
export function AuthForm(props: {
  title: string;
  subtitle: string;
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
      setError(
        res.status === 401 ? "That email and password do not match." : await errorMessage(res),
      );
    } catch {
      setError("Could not reach the API. Check that it is running, then try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <main className="flex flex-col px-6 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="OrderShield home">
            <Logo />
          </Link>
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="display text-5xl leading-none">{props.title}</h1>
          <p className="mt-3 text-ink-2">{props.subtitle}</p>
          <form onSubmit={(e) => void onSubmit(e)} className="mt-8 flex flex-col gap-5">
            {props.children}
            <ErrorNote>{error}</ErrorNote>
            <Button type="submit" size="lg" disabled={busy}>
              {busy ? "One moment…" : props.submitLabel}
            </Button>
          </form>
          <div className="mt-6 text-sm text-ink-2">{props.footer}</div>
        </div>
      </main>
      <aside className="hidden p-3 lg:block">
        <Scene
          className="h-full rounded-[2rem] [--ground:4rem] [--sun-x:76%]"
          scene={
            <Street
              block="home"
              courier
              className="absolute bottom-(--foot) right-0 h-[min(26rem,27vw)] max-w-none"
            />
          }
        >
          <div className="p-10 xl:p-14">
            <p className="display max-w-[9ch] text-6xl leading-[0.94]">Know before it ships.</p>
            <p className="mt-5 max-w-[34ch] text-lg leading-relaxed text-ink-2">
              Every order gets a score with reasons you can read. The doubtful ones are checked with
              the customer first.
            </p>
          </div>
        </Scene>
      </aside>
    </div>
  );
}

export function AuthField(props: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  minLength?: number;
  hint?: string;
}) {
  const [visible, setVisible] = useState(false);
  const password = props.type === "password";
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <Field label={props.label} hint={props.hint}>
        <input
          name={props.name}
          type={password && visible ? "text" : (props.type ?? "text")}
          required
          autoComplete={props.autoComplete}
          minLength={props.minLength}
          className={`${inputClass} h-12 w-full text-base ${password ? "pr-12" : ""}`}
        />
      </Field>
      {password && (
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute right-1 top-[1.9rem] grid size-10 place-items-center rounded-lg text-ink-3 hover:text-ink"
        >
          <Icon className="size-[18px]" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
