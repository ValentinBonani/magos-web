"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect } from "react";
import { THEME_STORAGE_KEY } from "./theme";
import { cn } from "@/lib/utils";

function storedTheme() {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function ThemeToggle({ className }: { className?: string }) {
  // Mientras el visitante no elija a mano, seguir los cambios del sistema.
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => {
      if (storedTheme()) return;
      document.documentElement.classList.toggle("dark", !media.matches);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  function toggle() {
    const dark = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", dark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light");
    } catch {}
  }

  // El ícono se elige por CSS (modo de la página), así coincide desde el primer pintado.
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Cambiar entre modo claro y oscuro"
      title="Modo claro / oscuro"
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-muted",
        className,
      )}
    >
      <Sun className="hidden size-5 theme-dark:block" aria-hidden="true" />
      <Moon className="size-5 theme-dark:hidden" aria-hidden="true" />
    </button>
  );
}
