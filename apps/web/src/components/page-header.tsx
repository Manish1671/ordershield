"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect } from "react";

/** Names the browser tab after a dashboard page: these pages load their data in the browser. */
function usePageTitle(title: string | undefined) {
  useEffect(() => {
    if (!title) return;
    const before = document.title;
    document.title = `${title} · OrderShield`;
    return () => {
      document.title = before;
    };
  }, [title]);
}

export function PageHeader(props: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
  /** Browser tab title, when `title` is not plain text. */
  tabTitle?: string;
}) {
  usePageTitle(props.tabTitle ?? (typeof props.title === "string" ? props.title : undefined));
  return (
    <header className="mb-6">
      {props.back && (
        <Link
          href={props.back.href}
          className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {props.back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="display text-[2rem] leading-tight">{props.title}</h1>
          {props.subtitle && (
            <p className="mt-1 max-w-[68ch] text-sm leading-relaxed text-ink-3">{props.subtitle}</p>
          )}
        </div>
        {props.actions}
      </div>
    </header>
  );
}
