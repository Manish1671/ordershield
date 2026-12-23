"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "../lib/theme";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const [theme, setTheme] = useTheme();
  return (
    <button
      type="button"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      aria-label="Switch between light and dark mode"
      title="Light or dark mode"
      className={`grid size-9 place-items-center rounded-full transition-colors ${className || "text-ink-2 hover:bg-track hover:text-ink"}`}
    >
      {/* Both icons render; CSS picks one, so server and client markup always match. */}
      <Sun className="hidden size-[18px] dark:block" aria-hidden="true" />
      <Moon className="size-[18px] dark:hidden" aria-hidden="true" />
    </button>
  );
}
