import type { ReactNode } from "react";
import { AppShell } from "../../components/app-shell";
import { SessionGate } from "../../lib/session";
import { ToastProvider } from "../../lib/toast";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <SessionGate>
      <ToastProvider>
        <AppShell>{children}</AppShell>
      </ToastProvider>
    </SessionGate>
  );
}
