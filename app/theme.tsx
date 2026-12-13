'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { colorQuery, preferenceKey } from './theme-settings';

const options = ['light', 'dark', 'system'] as const;
type Theme = (typeof options)[number];

function storedTheme(): Theme {
  try {
    const saved = localStorage.getItem(preferenceKey);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* System preference remains available. */ }
  return 'system';
}

function applyTheme(theme: Theme, systemDark: boolean) {
  document.documentElement.dataset.theme = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
}

const icons = { light: Sun, dark: Moon, system: Monitor };

export function ThemeControl() {
  const [theme, setTheme] = useState<Theme>('system');

  useEffect(() => {
    const media = window.matchMedia(colorQuery);
    function sync() {
      const saved = storedTheme();
      setTheme(saved);
      applyTheme(saved, media.matches);
    }
    sync();
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  useEffect(() => {
    const media = window.matchMedia(colorQuery);
    const onSchemeChange = () => applyTheme(theme, media.matches);
    media.addEventListener('change', onSchemeChange);
    return () => media.removeEventListener('change', onSchemeChange);
  }, [theme]);

  function change(next: Theme) {
    setTheme(next);
    applyTheme(next, window.matchMedia(colorQuery).matches);
    try { localStorage.setItem(preferenceKey, next); } catch { /* Apply the preference for this session. */ }
  }

  const Icon = icons[theme];
  return <label className="theme-control"><Icon size={16} aria-hidden="true"/><span className="sr-only">Color theme</span>
    <select value={theme} onChange={event => change(event.target.value as Theme)}>
      {options.map(option => <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}
    </select>
  </label>;
}
