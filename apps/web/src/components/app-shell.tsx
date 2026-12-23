"use client";

import { LogOut, Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { NAV } from "../lib/nav";
import { useSession } from "../lib/session";
import { CommandPalette, signOut } from "./command-palette";
import { Kbd } from "./kbd";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4">
      {NAV.map((group) => (
        <div key={group.heading}>
          <p className="mb-1.5 px-3 text-xs text-ink-3">{group.heading}</p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors ${
                      active
                        ? "bg-brand font-medium text-white"
                        : "text-ink-2 hover:bg-track hover:text-ink"
                    }`}
                  >
                    <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Account() {
  const { user, brand } = useSession();
  const router = useRouter();

  return (
    <div className="flex items-center gap-3 border-t border-line p-4">
      <span
        aria-hidden="true"
        className="display grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-lg text-brand-ink"
      >
        {brand.name.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1 text-[13px] leading-snug">
        <p className="truncate font-medium" title={brand.name}>
          {brand.name}
        </p>
        <p className="truncate text-ink-3" title={user.email}>
          {user.name}, {user.role.toLowerCase()}
        </p>
      </div>
      <button
        type="button"
        onClick={() => void signOut(() => router.replace("/login"))}
        aria-label="Sign out"
        title="Sign out"
        className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-track hover:text-ink"
      >
        <LogOut className="size-[18px]" aria-hidden="true" />
      </button>
    </div>
  );
}

/** Opens the command palette, from here or with Ctrl K (Cmd K) or / anywhere. */
function PaletteButton() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      const typing = target.closest("input, textarea, select, dialog");
      const shortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
      if (shortcut || (event.key === "/" && !typing)) {
        event.preventDefault();
        if (!target.closest("dialog")) setOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-keyshortcuts="Control+K Meta+K /"
        className="flex h-10 w-full max-w-sm items-center gap-2.5 rounded-lg border border-line bg-surface px-3 text-left text-sm text-ink-3 transition-colors hover:border-line-strong"
      >
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">Find an order or a page</span>
        <span className="hidden gap-1 sm:flex" aria-hidden="true">
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </span>
      </button>
      {open && <CommandPalette onClose={close} />}
    </>
  );
}

function Drawer({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      aria-label="Menu"
      className="m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-bg p-0 text-ink"
    >
      <div className="flex h-full flex-col">
        <div className="flex h-16 items-center justify-between pl-5 pr-3">
          <Logo />
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label="Close menu"
            className="grid size-10 place-items-center rounded-lg text-ink-2 hover:bg-track"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <Navigation onNavigate={() => ref.current?.close()} />
        <Account />
      </div>
    </dialog>
  );
}

/** Sidebar (a drawer on small screens), search bar and page area. */
export function AppShell({ children }: { children: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  return (
    <div className="flex min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line lg:flex">
        <Link href="/dashboard" className="flex h-16 items-center px-5">
          <Logo />
        </Link>
        <Navigation />
        <Account />
      </aside>
      {drawer && <Drawer onClose={() => setDrawer(false)} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-20 flex h-16 items-center gap-2 bg-bg/90 px-4 backdrop-blur sm:px-8">
          <button
            type="button"
            onClick={() => setDrawer(true)}
            aria-label="Open menu"
            className="-ml-2 grid size-10 shrink-0 place-items-center rounded-lg text-ink-2 hover:bg-track lg:hidden"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
          <PaletteButton />
          <span className="ml-auto" />
          <ThemeToggle />
        </div>
        <main id="main" className="mx-auto w-full max-w-[1280px] flex-1 px-4 pb-16 pt-4 sm:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
