"use client";

import { useEffect, useRef } from "react";

/**
 * Single-key shortcuts for a page. Ignored while typing, while a dialog is open, and together
 * with Ctrl, Alt or Cmd, so they never get in the way of the browser's own.
 */
export function useHotkeys(keys: Record<string, (() => void) | undefined>, enabled = true) {
  const latest = useRef(keys);
  useEffect(() => {
    latest.current = keys;
  });
  useEffect(() => {
    if (!enabled) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable], dialog")) return;
      // Enter and Space on a button or link belong to it.
      if (event.key === "Enter" && target.closest("button, a")) return;
      const run = latest.current[event.key.length === 1 ? event.key.toLowerCase() : event.key];
      if (!run) return;
      // Holding a key down may move through a list, but must not repeat a decision.
      if (event.repeat && !["j", "k", "ArrowDown", "ArrowUp"].includes(event.key)) return;
      event.preventDefault();
      run();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
