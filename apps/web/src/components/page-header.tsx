"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect } from "react";
import { type Block, Scene, Street } from "./street";

/** Names the browser tab after a dashboard page: these pages load their data in the browser. */
export function usePageTitle(title: string | undefined) {
  useEffect(() => {
    if (!title) return;
    const before = document.title;
    const wanted = `${title} · OrderShield`;
    const apply = () => {
      if (document.title !== wanted) document.title = wanted;
    };
    apply();
    // After a client-side move, Next can write the site's default title later than this effect.
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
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
  /** Which stretch of the street the page opens onto. */
  block?: Block;
}) {
  usePageTitle(props.tabTitle ?? (typeof props.title === "string" ? props.title : undefined));
  return (
    <Scene
      className="bleed mb-10 [--skyline:6.5rem]"
      scene={
        <Street
          block={props.block ?? "homes"}
          className="absolute bottom-(--foot) right-0 hidden h-[80%] md:block"
        />
      }
    >
      <header className="column flex min-h-72 flex-col justify-end pb-20 pt-28 lg:min-h-84">
        {props.back && (
          <Link
            href={props.back.href}
            className="mb-2 inline-flex items-center gap-1.5 self-start text-sm font-medium text-ink-2 hover:text-ink"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {props.back.label}
          </Link>
        )}
        <h1 className="display text-5xl leading-none lg:text-6xl">{props.title}</h1>
        {props.subtitle && (
          <p className="mt-3 max-w-[46ch] leading-relaxed text-ink-2">{props.subtitle}</p>
        )}
        {props.actions && <div className="mt-5">{props.actions}</div>}
      </header>
    </Scene>
  );
}
