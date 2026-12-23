"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { Button } from "./ui";

/** Asks before something that is hard to undo. Mount it to open it; the browser traps focus. */
export function ConfirmDialog(props: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      onClose={props.onClose}
      aria-labelledby="confirm-title"
      className="w-[min(26rem,calc(100vw-2rem))] rounded-[1.75rem] border border-line bg-surface p-6 text-ink shadow-pop"
    >
      <h2 id="confirm-title" className="display text-xl">
        {props.title}
      </h2>
      <div className="mt-2 text-sm leading-relaxed text-ink-2">{props.children}</div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="secondary" onClick={() => ref.current?.close()}>
          Keep it
        </Button>
        <button
          type="button"
          onClick={() => {
            props.onConfirm();
            ref.current?.close();
          }}
          className="inline-flex h-10 items-center rounded-lg bg-bad px-3.5 text-sm font-medium text-white hover:opacity-90"
        >
          {props.confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
