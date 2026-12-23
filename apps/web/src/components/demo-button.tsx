"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiFetch, errorMessage } from "../lib/api";
import { Button, ErrorNote } from "./ui";

/** Opens the view-only demo brand, with no account needed. */
export function DemoButton({ variant = "primary" }: { variant?: "primary" | "secondary" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enter() {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch("/auth/demo", { method: "POST" });
      if (res.ok) {
        router.push("/dashboard");
        return;
      }
      setError(await errorMessage(res));
    } catch {
      setError("Could not open the demo. Try again in a minute.");
    }
    setBusy(false);
  }

  return (
    <>
      <Button size="lg" variant={variant} disabled={busy} onClick={() => void enter()}>
        {busy ? "Opening the demo…" : "See the live demo"}
      </Button>
      <ErrorNote>{error}</ErrorNote>
    </>
  );
}
