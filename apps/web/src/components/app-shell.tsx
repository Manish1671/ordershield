"use client";

import { LogOut, Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { NAV } from "../lib/nav";
import { useCanEdit, useSession } from "../lib/session";
import { walk } from "../lib/walk";
import { CommandPalette, signOut } from "./command-palette";
import { Kbd } from "./kbd";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

/** The menu on small screens. */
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
    <div className="flex items-center gap-3 p-4">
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

function TopLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="hidden lg:block">
      <ul className="flex items-center gap-1 xl:gap-3">
        {NAV.flatMap((group) => group.items).map(({ href, label, short }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative block whitespace-nowrap px-2.5 py-2 text-[15px] transition-colors after:absolute after:inset-x-2.5 after:bottom-0.5 after:h-0.5 after:origin-left after:rounded-full after:bg-current after:transition-transform ${
                  active
                    ? "font-semibold text-ink"
                    : "text-ink-2 after:scale-x-0 hover:text-ink hover:after:scale-x-100"
                }`}
              >
                {short ?? label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Brand, user and sign-out, behind the brand's initial. */
function AccountMenu() {
  const { brand } = useSession();
  return (
    <div className="hidden lg:block">
      <button
        type="button"
        popoverTarget="account"
        aria-label={`Account: ${brand.name}`}
        className="display grid size-9 place-items-center rounded-full bg-brand text-lg leading-none text-white hover:bg-brand-hover"
      >
        {brand.name.charAt(0).toUpperCase()}
      </button>
      <div
        id="account"
        popover="auto"
        className="inset-auto right-8 top-20 m-0 w-72 rounded-2xl border-0 p-0 bg-surface text-ink shadow-pop"
      >
        <Account />
      </div>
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
        aria-label="Find an order or a page"
        className="flex h-9 items-center gap-2 rounded-full px-3 text-sm text-ink-2 transition-colors hover:bg-track hover:text-ink"
      >
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="max-sm:hidden">Find</span>
        <span className="hidden gap-1 xl:flex" aria-hidden="true">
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

/** True once the page has moved: the top bar then needs a background of its own. */
function useScrolled() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return scrolled;
}

/** Top bar over the page's street scene, a drawer menu on small screens, and the page itself. */
export function AppShell({ children }: { children: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const scrolled = useScrolled();
  const canEdit = useCanEdit();
  const path = usePathname();
  const [at, setAt] = useState<{ path: string; way: ReturnType<typeof walk> }>({ path, way: null });
  if (at.path !== path) setAt({ path, way: walk(at.path, path) });
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      {/* The negative margin lets the scene start behind the bar. */}
      <div
        className={`sticky top-0 z-30 -mb-18 transition-[background-color,box-shadow] duration-300 ${scrolled ? "bg-bg shadow-card" : ""}`}
      >
        <div className="column flex h-18 items-center justify-between gap-4">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-label="Open menu"
              className="-ml-2 grid size-10 shrink-0 place-items-center rounded-full text-ink hover:bg-surface/60 lg:hidden"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
            <Link href="/dashboard" aria-label="OrderShield overview">
              <Logo />
            </Link>
            {!canEdit && (
              <span
                title="You can look at everything; changes are turned off"
                className="ml-2 whitespace-nowrap rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-ink-2 shadow-card max-sm:hidden"
              >
                View only
              </span>
            )}
          </div>
          <TopLinks />
          <div className="flex items-center gap-1 rounded-full bg-surface p-1 shadow-card">
            <PaletteButton />
            <ThemeToggle />
            <AccountMenu />
          </div>
        </div>
      </div>
      {drawer && <Drawer onClose={() => setDrawer(false)} />}
      <main id="main" data-walk={at.way ?? undefined} className="page-grid flex-1 pb-24">
        {children}
      </main>
    </div>
  );
}
