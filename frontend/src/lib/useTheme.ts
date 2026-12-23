/**
 * Current theme, for React islands that need the value in JavaScript
 * rather than in CSS (React Flow's colorMode, canvas grid colour).
 *
 * The theme itself is owned by Layout.astro: it sets data-theme on
 * <html> before first paint and fires "netengineer:themechange" when the
 * user toggles. Everything else follows from CSS variables, so reach for
 * this hook only when a value has to cross into JS.
 */

import { useEffect, useState } from "react";

export type Theme = "light" | "dark";

/** Resolve the active theme: explicit choice, else OS preference. */
function activeTheme(): Theme {
  if (typeof document === "undefined") return "dark";
  const explicit = document.documentElement.dataset.theme;
  if (explicit === "light" || explicit === "dark") return explicit;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export function useTheme(): Theme {
  const [theme, setTheme] = useState<Theme>(activeTheme);

  useEffect(() => {
    const update = () => setTheme(activeTheme());
    const media = window.matchMedia("(prefers-color-scheme: light)");
    window.addEventListener("netengineer:themechange", update);
    media.addEventListener("change", update);
    return () => {
      window.removeEventListener("netengineer:themechange", update);
      media.removeEventListener("change", update);
    };
  }, []);

  return theme;
}
