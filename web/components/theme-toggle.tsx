'use client';
import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export type Theme = 'light' | 'dark';
const key = 'cissp-buddy-theme';
/** The account keeps the real preference; this device copy only avoids a flash on load. */
export function deviceTheme(): Theme {
  try {
    const saved = window.localStorage.getItem(key);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}
/** Use the saved preference once it is loaded, and the device's until then. */
export function useTheme(saved: Theme | null): [Theme, (theme: Theme) => void] {
  const [device, setDevice] = useState<Theme>(deviceTheme);
  const theme = saved ?? device;
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    // Match the browser's own bar and overscroll area to the page.
    const paper = getComputedStyle(root).getPropertyValue('--page').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', paper);
    try {
      window.localStorage.setItem(key, theme);
    } catch {
      // Private browsing may refuse storage; the theme still applies to this page.
    }
  }, [theme]);
  return [theme, setDevice];
}

export function ThemeToggle({ theme, onChange }: { theme: Theme; onChange: (theme: Theme) => void }) {
  const dark = theme === 'dark';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="theme-toggle"
      onClick={() => onChange(dark ? 'light' : 'dark')}
    >
      <Sun size={16} aria-hidden="true" />
      <Moon size={16} aria-hidden="true" />
    </button>
  );
}
