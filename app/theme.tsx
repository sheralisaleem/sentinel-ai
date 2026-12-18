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

  const labels: Record<Theme, string> = { light: 'Light', dark: 'Dark', system: 'System' };
  return <div className="theme-control" role="group" aria-label="Color theme">
    {options.map(option => {
      const Icon = icons[option];
      return <button key={option} type="button" className="theme-option" aria-pressed={theme === option}
        title={`${labels[option]} theme`} aria-label={`${labels[option]} theme`} onClick={() => change(option)}>
        <Icon size={14} aria-hidden="true"/>
        <span className="theme-option-label">{labels[option]}</span>
      </button>;
    })}
  </div>;
}
