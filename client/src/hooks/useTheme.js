import { useEffect, useState } from "react";

const KEY = "pingboard.theme";

function readStored() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** "light" | "dark" | null (follow the system). */
export function useTheme() {
  const [theme, setTheme] = useState(readStored);

  useEffect(() => {
    const root = document.documentElement;
    if (theme) root.dataset.theme = theme;
    else delete root.dataset.theme;
    try {
      if (theme) localStorage.setItem(KEY, theme);
      else localStorage.removeItem(KEY);
    } catch {
      // Storage unavailable: the choice lasts for this page only.
    }
  }, [theme]);

  const systemDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;
  const effective = theme ?? (systemDark() ? "dark" : "light");
  const toggle = () => setTheme(effective === "dark" ? "light" : "dark");
  return { theme: effective, toggle };
}
