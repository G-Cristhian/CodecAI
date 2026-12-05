import { useEffect, useState } from "react";
import { THEME_KEY } from "./storage-keys";
export type Theme = "auto" | "light" | "dark";
function readTheme(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === "auto" || t === "dark") return t;
  } catch {
    /* Light is the default. */
  }
  return "light";
}
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  useEffect(() => {
    if (theme === "auto")
      document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);
  return [
    theme,
    (value: Theme) => {
      try {
        if (value === "light") localStorage.removeItem(THEME_KEY);
        else localStorage.setItem(THEME_KEY, value);
      } catch {
        /* Keep this page's choice. */
      }
      setTheme(value);
    },
  ] as const;
}
