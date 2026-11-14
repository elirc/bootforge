import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Theme = 'dark' | 'light';
const STORAGE_KEY = 'bootforge:theme';
/** Mirrors the theme for the server: the component preview page (/api/preview) reads it to match the app. */
const COOKIE = 'bootforge-theme';

/** The learner's own choice, if they made one. */
function storedTheme(): Theme | null {
  try { const value = localStorage.getItem(STORAGE_KEY); return value === 'light' || value === 'dark' ? value : null; }
  catch { return null; }
}
const systemTheme = (): Theme => {
  try { return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; }
  catch { return 'dark'; }
};

// index.html applies the theme to <html> before first paint; this must stay in sync with it:
// the stored choice, else the operating system's preference (first run).
const initialTheme = (): Theme => storedTheme() ?? systemTheme();

const ThemeContext = createContext<{ theme: Theme; toggle: () => void }>({ theme: 'dark', toggle: () => {} });

export const useTheme = () => useContext(ThemeContext);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  // Only an explicit toggle is remembered; until then the app keeps following the OS setting.
  const [chosen, setChosen] = useState(() => storedTheme() !== null);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f6f8fa' : '#0d1117');
    try { document.cookie = `${COOKIE}=${theme}; path=/; max-age=31536000; SameSite=Strict`; } catch { /* The preview falls back to light. */ }
    if (chosen) try { localStorage.setItem(STORAGE_KEY, theme); } catch { /* Preference lasts for this visit only. */ }
  }, [theme, chosen]);
  useEffect(() => {
    if (chosen || !window.matchMedia) return;
    const query = window.matchMedia('(prefers-color-scheme: light)');
    const follow = () => setTheme(query.matches ? 'light' : 'dark');
    query.addEventListener?.('change', follow);
    return () => query.removeEventListener?.('change', follow);
  }, [chosen]);
  const toggle = () => { setChosen(true); setTheme((previous) => previous === 'dark' ? 'light' : 'dark'); };
  return <ThemeContext.Provider value={{ theme, toggle }}>{children}</ThemeContext.Provider>;
}
