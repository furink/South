import { create } from 'zustand';
import type { ThemeMode, ThemePreference } from '../../shared/ipc';

const THEME_STORAGE_KEY = 'south-theme-mode';

export const AUTO_THEME_CHECK_INTERVAL_MS = 60_000;

/**
 * Resolve o tema efetivo com base no horário local:
 * 08:00–17:59 -> 'clean'; 18:00–07:59 -> 'dark'.
 */
export function resolveThemeForDate(date: Date = new Date()): ThemeMode {
  const hours = date.getHours();
  return hours >= 8 && hours < 18 ? 'clean' : 'dark';
}

/**
 * Resolve o tema efetivo a partir da preferência persistida ('clean' | 'dark' | 'auto').
 */
export function resolveEffectiveTheme(
  preference: ThemePreference,
  date: Date = new Date(),
): ThemeMode {
  return preference === 'auto' ? resolveThemeForDate(date) : preference;
}

function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

function readInitialPreference(): ThemePreference {
  if (typeof window === 'undefined') {
    return 'clean';
  }
  const saved = window.localStorage?.getItem(THEME_STORAGE_KEY);
  if (saved === 'dark' || saved === 'clean' || saved === 'auto') {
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
  preference: ThemePreference;
  theme: ThemeMode;
  setThemePreference: (preference: ThemePreference, now?: Date) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  syncAutoTheme: (now?: Date) => void;
  hydrateTheme: (now?: Date) => void;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  preference: 'clean',
  theme: 'clean',
  setThemePreference: (preference: ThemePreference, now?: Date) => {
    const resolved = resolveEffectiveTheme(preference, now);
    applyThemeToDocument(resolved);
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    }
    set({ preference, theme: resolved });
  },
  setTheme: (theme: ThemeMode) => {
    get().setThemePreference(theme);
  },
  toggleTheme: () => {
    const next: ThemeMode = get().theme === 'clean' ? 'dark' : 'clean';
    get().setThemePreference(next);
  },
  syncAutoTheme: (now?: Date) => {
    if (get().preference !== 'auto') return;
    const resolved = resolveThemeForDate(now);
    applyThemeToDocument(resolved);
    if (get().theme !== resolved) {
      set({ theme: resolved });
    }
  },
  hydrateTheme: (now?: Date) => {
    const initialPreference = readInitialPreference();
    const effective = resolveEffectiveTheme(initialPreference, now);
    applyThemeToDocument(effective);
    set({ preference: initialPreference, theme: effective });
  },
}));
