"use client";

import { createContext, type ReactNode, useContext, useEffect, useSyncExternalStore } from "react";
import { CUSTOMER_TEXT, type CustomerText, type Language } from "./customer-text";

const KEY = "ordershield-language";
const EVENT = "ordershield-language-change";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

/** The customer's earlier choice, else Hindi for a phone set to Hindi, else English. */
function current(): Language {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "en" || saved === "hi") return saved;
  } catch {
    // Private browsing: fall through to the phone's language.
  }
  return navigator.language.startsWith("hi") ? "hi" : "en";
}

let chosen: Language | null = null;

const LanguageContext = createContext<Language>("en");

export function LanguageProvider({ children }: { children: ReactNode }) {
  const language = useSyncExternalStore(
    subscribe,
    () => chosen ?? current(),
    () => "en" as const,
  );
  useEffect(() => {
    document.documentElement.lang = language;
    return () => {
      document.documentElement.lang = "en";
    };
  }, [language]);
  return <LanguageContext.Provider value={language}>{children}</LanguageContext.Provider>;
}

export const useText = (): CustomerText => CUSTOMER_TEXT[useContext(LanguageContext)];

/** Switches to the other language; the button is written in the language it leads to. */
export function LanguageSwitch() {
  const language = useContext(LanguageContext);
  const other = language === "en" ? "hi" : "en";
  return (
    <button
      type="button"
      lang={other}
      onClick={() => {
        chosen = other;
        try {
          localStorage.setItem(KEY, other);
        } catch {
          // Private browsing: the choice lasts for this page only.
        }
        window.dispatchEvent(new Event(EVENT));
      }}
      className="h-10 shrink-0 rounded-full border border-line-strong bg-surface px-3.5 text-sm font-medium hover:bg-inset"
    >
      {other === "hi" ? "हिन्दी" : "English"}
    </button>
  );
}
