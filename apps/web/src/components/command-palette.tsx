"use client";

import type { OrderListResponse } from "@ordershield/shared";
import {
  Hand,
  LogOut,
  type LucideIcon,
  Package,
  Search,
  SunMoon,
  TriangleAlert,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { apiFetch } from "../lib/api";
import { rupees } from "../lib/format";
import { NAV } from "../lib/nav";
import { orderName } from "../lib/order-detail";
import { useTheme } from "../lib/theme";
import { useApi } from "../lib/use-api";
import { Kbd } from "./kbd";
import { RiskBadge } from "./ui";

interface Command {
  id: string;
  group: "Orders" | "Go to" | "Do";
  label: string;
  detail?: string;
  icon: LucideIcon;
  risk?: OrderListResponse["items"][number]["risk"];
  /** Extra words that find it. */
  words?: string;
  run: () => void;
}

export async function signOut(leave: () => void) {
  await apiFetch("/auth/logout", { method: "POST" }).catch(() => null);
  leave();
}

/** Search for orders, pages and actions from anywhere. Mount it to open it. */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [theme, setTheme] = useTheme();
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [index, setIndex] = useState(0);
  useEffect(() => dialog.current?.showModal(), []);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 180);
    return () => clearTimeout(timer);
  }, [text]);

  const query = text.trim().toLowerCase();
  const found = useApi<OrderListResponse>(
    search.length >= 2 ? `/orders?limit=6&q=${encodeURIComponent(search)}` : null,
  );
  const go = (href: string) => () => router.push(href);

  const fixed: Command[] = [
    ...NAV.flatMap((g) => g.items).map((item) => ({
      id: item.href,
      group: "Go to" as const,
      label: item.label,
      icon: item.icon,
      words: item.words,
      run: go(item.href),
    })),
    {
      id: "held",
      group: "Go to",
      label: "Orders on hold",
      icon: Hand,
      words: "review waiting decision",
      run: go("/orders?status=ON_HOLD"),
    },
    {
      id: "high",
      group: "Go to",
      label: "High-risk orders",
      icon: TriangleAlert,
      words: "risky",
      run: go("/orders?riskBand=HIGH"),
    },
    {
      id: "theme",
      group: "Do",
      label: theme === "dark" ? "Switch to light mode" : "Switch to dark mode",
      icon: SunMoon,
      words: "theme colour color",
      run: () => setTheme(theme === "dark" ? "light" : "dark"),
    },
    {
      id: "out",
      group: "Do",
      label: "Sign out",
      icon: LogOut,
      words: "log out logout",
      run: () => void signOut(() => router.replace("/login")),
    },
  ];
  const orders: Command[] =
    query.length >= 2
      ? (found.data?.items ?? []).map((o) => ({
          id: o.id,
          group: "Orders",
          label: orderName(o),
          detail: `${o.customer.name ?? o.customer.phoneE164}, ${o.city}, ${rupees(o.amountPaise)}`,
          icon: Package,
          risk: o.risk,
          run: go(`/orders/${o.id}`),
        }))
      : [];
  const commands = [
    ...orders,
    ...fixed.filter((c) => `${c.label} ${c.words ?? ""}`.toLowerCase().includes(query)),
  ];
  const active = Math.min(index, commands.length - 1);
  const waiting = query.length >= 2 && (search.toLowerCase() !== query || found.loading);

  function pick(command: Command | undefined) {
    if (!command) return;
    dialog.current?.close();
    command.run();
  }

  function onKeyDown(event: KeyboardEvent) {
    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (move && commands.length) {
      event.preventDefault();
      const next = (active + move + commands.length) % commands.length;
      setIndex(next);
      document.getElementById(`command-${next}`)?.scrollIntoView({ block: "nearest" });
    }
    if (event.key === "Enter") {
      event.preventDefault();
      // Results still on their way: Enter must not open whatever happens to be listed first.
      if (!waiting) pick(commands[active]);
    }
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && dialog.current.close()}
      aria-label="Search orders and pages"
      className="palette-in mx-auto mb-auto mt-[min(12vh,7rem)] w-[min(38rem,calc(100vw-1.5rem))] overflow-hidden rounded-[1.75rem] border border-line bg-surface p-0 text-ink shadow-pop"
    >
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="commands"
          aria-activedescendant={commands.length ? `command-${active}` : undefined}
          aria-label="Search"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setIndex(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Order number, customer, phone, or a page"
          className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink-3"
        />
        <Kbd>Esc</Kbd>
      </div>
      <ul
        id="commands"
        role="listbox"
        aria-label="Results"
        className="max-h-[min(26rem,55vh)] overflow-y-auto p-2"
      >
        {commands.map((c, i) => (
          <li key={c.id} role="presentation">
            {commands[i - 1]?.group !== c.group && (
              <p className="px-3 pb-1 pt-3 text-xs text-ink-3 first:pt-1">{c.group}</p>
            )}
            <button
              id={`command-${i}`}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={i === active}
              onMouseMove={() => i !== active && setIndex(i)}
              onClick={() => pick(c)}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${i === active ? "bg-brand-soft text-brand-ink" : ""}`}
            >
              <c.icon
                className={`size-[18px] shrink-0 ${i === active ? "" : "text-ink-3"}`}
                aria-hidden="true"
              />
              <span className="shrink-0 font-medium">{c.label}</span>
              {c.detail && <span className="min-w-0 flex-1 truncate text-ink-3">{c.detail}</span>}
              {c.risk !== undefined && (
                <span className="ml-auto">
                  <RiskBadge risk={c.risk} />
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <p role="status" className="px-5 pb-4 text-sm text-ink-3 empty:hidden">
        {waiting
          ? "Searching orders…"
          : commands.length === 0
            ? `Nothing matches “${text.trim()}”.`
            : ""}
      </p>
    </dialog>
  );
}
