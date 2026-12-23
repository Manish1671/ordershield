"use client";

import { useSyncExternalStore } from "react";
import { THEME_KEY } from "./theme-script";

export type Theme = "light" | "dark";

const EVENT = "ordershield-theme-change";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

const current = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

export function useTheme(): [Theme, (next: Theme) => void] {
  const theme = useSyncExternalStore(subscribe, current, () => "light" as const);
  return [theme, setTheme];
}

function setTheme(next: Theme) {
  const root = document.documentElement;
  // Every colour changes at once: with transitions on, text would lag behind its new background.
  root.dataset.themeSwitching = "";
  root.dataset.theme = next;
  void getComputedStyle(document.body).color;
  delete root.dataset.themeSwitching;
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // Private browsing: the choice lasts for this page only.
  }
  window.dispatchEvent(new Event(EVENT));
}
