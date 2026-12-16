import { create } from 'zustand';
import type { ThemeMode } from '../../shared/ipc';

const THEME_STORAGE_KEY = 'south-theme-mode';

function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

function readInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') {
    return 'clean';
  }
  const saved = window.localStorage?.getItem(THEME_STORAGE_KEY);
  if (saved === 'dark' || saved === 'clean') {
    return saved;
  }
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'clean';
}

interface ThemeState {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  hydrateTheme: () => void;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: 'clean',
  setTheme: (theme: ThemeMode) => {
    applyThemeToDocument(theme);
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    }
    set({ theme });
  },
  toggleTheme: () => {
    const next: ThemeMode = get().theme === 'clean' ? 'dark' : 'clean';
    get().setTheme(next);
  },
  hydrateTheme: () => {
    const initial = readInitialTheme();
    applyThemeToDocument(initial);
    set({ theme: initial });
  },
}));
