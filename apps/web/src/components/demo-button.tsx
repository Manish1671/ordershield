"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiFetch, errorMessage } from "../lib/api";
import { Button, ErrorNote } from "./ui";

/** Opens the view-only demo brand, with no account needed. */
export function DemoButton({ variant = "primary" }: { variant?: "primary" | "secondary" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [waking, setWaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A free server sleeps when nobody visits: wake it while the visitor is still reading.
  useEffect(() => {
    apiFetch("/health").catch(() => null);
  }, []);

  async function enter() {
    setBusy(true);
    setError(null);
    const patience = setTimeout(() => setWaking(true), 4_000);
    const giveUp = Date.now() + 4 * 60_000;
    let res: Response | null = null;
    do {
      if (res) await new Promise((resolve) => setTimeout(resolve, 5_000));
      res = await apiFetch("/auth/demo", { method: "POST" }).catch(() => Response.error());
    } while ((res.status === 0 || res.status >= 502) && Date.now() < giveUp);
    clearTimeout(patience);
    setWaking(false);
    if (res.ok) {
      router.push("/dashboard");
      return;
    }
    setError(
      res.status >= 400 && res.status < 500
        ? await errorMessage(res)
        : "The demo server did not wake up. Try again in a minute.",
    );
    setBusy(false);
  }

  return (
    <>
      <Button size="lg" variant={variant} disabled={busy} onClick={() => void enter()}>
        {busy ? "Opening the demo…" : "See the live demo"}
      </Button>
      <p role="status" className="basis-full text-sm text-ink-2 empty:hidden">
        {waking && "The free server was asleep. Waking it can take a minute or two."}
      </p>
      <ErrorNote>{error}</ErrorNote>
    </>
  );
}
