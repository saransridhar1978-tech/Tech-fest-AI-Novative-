"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export type ArenaTheme = "dark" | "light";

const STORAGE_KEY = "ai_arena_theme";

function applyThemeToDocument(theme: ArenaTheme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute("data-theme", theme);
  root.classList.remove("dark", "light");
  root.classList.add(theme);
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<ArenaTheme>("dark");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "light" || saved === "dark") {
        setTheme(saved);
        applyThemeToDocument(saved);
      } else {
        applyThemeToDocument("dark");
      }
    } catch {
      applyThemeToDocument("dark");
    }
  }, []);

  const toggle = () => {
    const next: ArenaTheme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyThemeToDocument(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  if (!mounted) {
    return (
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#F38C2B]/40 bg-[#1B274A]" />
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${theme === "dark" ? "Sandal Light" : "Navy Panel"} Mode`}
      title={`Switch to ${theme === "dark" ? "Sandal Light" : "Navy Panel"} Mode`}
      className="theme-toggle-btn inline-flex items-center gap-1.5 rounded-xl border border-[#F38C2B]/45 bg-[#121B36] px-2.5 py-1.5 text-xs font-semibold text-[#E7D7BA] transition hover:border-[#F38C2B] hover:bg-[#263663]"
    >
      {theme === "dark" ? (
        <>
          <Sun className="h-3.5 w-3.5 text-[#F38C2B]" />
          {!compact && <span className="hidden sm:inline">Light</span>}
        </>
      ) : (
        <>
          <Moon className="h-3.5 w-3.5 text-[#F38C2B]" />
          {!compact && <span className="hidden sm:inline">Navy</span>}
        </>
      )}
    </button>
  );
}
