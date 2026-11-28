"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type Lang = "en" | "gu";

const STORAGE_KEY = "solarium_lang";

/**
 * The Gujarati switch. Gujarati is offered only when the environment variable
 * NEXT_PUBLIC_GUJARATI_ENABLED is "true" when the site is built. When it is missing or holds anything
 * else, the site is English only: the language buttons leave the header, and a saved choice of Gujarati
 * is not applied (it stays saved, for the day the switch is on again). The value is read at build time,
 * so a changed value shows after the next deploy.
 */
export const GUJARATI_ENABLED = ["true", "1", "on", "yes"].includes(
  (process.env.NEXT_PUBLIC_GUJARATI_ENABLED ?? "").trim().toLowerCase()
);

type LanguageContextType = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  isGu: boolean;
};

const LanguageContext = createContext<LanguageContextType>({
  lang: "en",
  setLang: () => {},
  toggleLang: () => {},
  isGu: false,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    if (!GUJARATI_ENABLED) return;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "gu" || saved === "en") {
        setLangState(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // The page language follows the switch, so Gujarati text gets the Gujarati rules of the stylesheet.
  useEffect(() => {
    document.documentElement.lang = GUJARATI_ENABLED && lang === "gu" ? "gu" : "en-IN";
  }, [lang]);

  const setLang = (next: Lang) => {
    if (!GUJARATI_ENABLED) return;
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const toggleLang = () => {
    setLang(lang === "en" ? "gu" : "en");
  };

  return (
    <LanguageContext.Provider
      value={{
        lang: GUJARATI_ENABLED ? lang : "en",
        setLang,
        toggleLang,
        isGu: GUJARATI_ENABLED && lang === "gu",
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
