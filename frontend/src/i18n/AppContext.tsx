"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type Lang = "en" | "zh";
export type ColorScheme = "us" | "hk"; // us = green up / red down; hk = red up / green down

interface AppContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  theme: "dark" | "light";
  toggleTheme: () => void;
  colorScheme: ColorScheme;
  toggleColorScheme: () => void;
  t: (en: string, zh: string) => string;
  upClass: string;
  downClass: string;
  upHex: string;
  downHex: string;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Lang>("en");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [colorScheme, setColorScheme] = useState<ColorScheme>("us");

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [theme]);

  const value: AppContextValue = {
    lang,
    setLang,
    theme,
    toggleTheme: () => setTheme((prev) => (prev === "dark" ? "light" : "dark")),
    colorScheme,
    toggleColorScheme: () => setColorScheme((prev) => (prev === "us" ? "hk" : "us")),
    t: (en, zh) => (lang === "zh" ? zh : en),
    upClass: colorScheme === "us" ? "text-emerald-400" : "text-rose-400",
    downClass: colorScheme === "us" ? "text-rose-400" : "text-emerald-400",
    upHex: colorScheme === "us" ? "#10b981" : "#f43f5e",
    downHex: colorScheme === "us" ? "#f43f5e" : "#10b981",
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
