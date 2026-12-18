import { readFileSync } from 'fs';
import { resolve } from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  resolveEffectiveTheme,
  resolveThemeForDate,
  useThemeStore,
} from '../src/renderer/stores/useThemeStore';

function setupMockDom(savedTheme: string | null = null, prefersDark = false) {
  const storage = new Map<string, string>();
  if (savedTheme !== null) {
    storage.set('south-theme-mode', savedTheme);
  }
  const attrs = new Map<string, string>();

  Object.defineProperty(globalThis, 'window', {
    value: {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
      },
      matchMedia: vi.fn().mockReturnValue({ matches: prefersDark }),
    },
    configurable: true,
    writable: true,
  });

  Object.defineProperty(globalThis, 'document', {
    value: {
      documentElement: {
        setAttribute: (k: string, v: string) => attrs.set(k, v),
        removeAttribute: (k: string) => attrs.delete(k),
      },
    },
    configurable: true,
    writable: true,
  });

  return { storage, attrs };
}

describe('useThemeStore e Design System', () => {
  beforeEach(() => {
    useThemeStore.setState({ preference: 'clean', theme: 'clean' });
  });

  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
    delete (globalThis as { document?: unknown }).document;
  });

  it('inicia no tema clean por padrão', () => {
    expect(useThemeStore.getState().preference).toBe('clean');
    expect(useThemeStore.getState().theme).toBe('clean');
  });

  it('alterna corretamente entre clean e dark', () => {
    useThemeStore.getState().toggleTheme();
    expect(useThemeStore.getState().preference).toBe('dark');
    expect(useThemeStore.getState().theme).toBe('dark');

    useThemeStore.getState().toggleTheme();
    expect(useThemeStore.getState().preference).toBe('clean');
    expect(useThemeStore.getState().theme).toBe('clean');
  });

  it('define um tema explicitamente via setTheme', () => {
    useThemeStore.getState().setTheme('dark');
    expect(useThemeStore.getState().preference).toBe('dark');
    expect(useThemeStore.getState().theme).toBe('dark');
  });

  it('persiste no localStorage e aplica data-theme no elemento raiz', () => {
    const { storage, attrs } = setupMockDom();

    useThemeStore.getState().setTheme('dark');
    expect(storage.get('south-theme-mode')).toBe('dark');
    expect(attrs.get('data-theme')).toBe('dark');

    useThemeStore.getState().setTheme('clean');
    expect(storage.get('south-theme-mode')).toBe('clean');
    expect(attrs.has('data-theme')).toBe(false);
  });

  it('detecta preferência escura do sistema operacional quando não há tema salvo', () => {
    const { attrs } = setupMockDom(null, true);

    useThemeStore.getState().hydrateTheme();
    expect(useThemeStore.getState().preference).toBe('dark');
    expect(useThemeStore.getState().theme).toBe('dark');
    expect(attrs.get('data-theme')).toBe('dark');
  });

  it('resolveThemeForDate respeita as bordas 07:59, 08:00, 17:59 e 18:00', () => {
    expect(resolveThemeForDate(new Date(2026, 11, 17, 0, 0))).toBe('dark');
    expect(resolveThemeForDate(new Date(2026, 11, 17, 7, 59))).toBe('dark');
    expect(resolveThemeForDate(new Date(2026, 11, 17, 8, 0))).toBe('clean');
    expect(resolveThemeForDate(new Date(2026, 11, 17, 12, 30))).toBe('clean');
    expect(resolveThemeForDate(new Date(2026, 11, 17, 17, 59))).toBe('clean');
    expect(resolveThemeForDate(new Date(2026, 11, 17, 18, 0))).toBe('dark');
    expect(resolveThemeForDate(new Date(2026, 11, 17, 23, 59))).toBe('dark');
  });

  it('resolveEffectiveTheme preserva preferência fixa e calcula horário em auto', () => {
    const nightDate = new Date(2026, 11, 17, 21, 0);
    const dayDate = new Date(2026, 11, 17, 10, 0);

    expect(resolveEffectiveTheme('clean', nightDate)).toBe('clean');
    expect(resolveEffectiveTheme('dark', dayDate)).toBe('dark');
    expect(resolveEffectiveTheme('auto', dayDate)).toBe('clean');
    expect(resolveEffectiveTheme('auto', nightDate)).toBe('dark');
  });

  it('separa preference auto do tema efetivo e atualiza na virada de horário via syncAutoTheme', () => {
    const { storage, attrs } = setupMockDom();
    const dayDate = new Date(2026, 11, 17, 17, 59);
    const nightDate = new Date(2026, 11, 17, 18, 0);

    useThemeStore.getState().setThemePreference('auto', dayDate);
    expect(useThemeStore.getState().preference).toBe('auto');
    expect(useThemeStore.getState().theme).toBe('clean');
    expect(storage.get('south-theme-mode')).toBe('auto');
    expect(attrs.has('data-theme')).toBe(false);

    useThemeStore.getState().syncAutoTheme(nightDate);
    expect(useThemeStore.getState().preference).toBe('auto');
    expect(useThemeStore.getState().theme).toBe('dark');
    expect(attrs.get('data-theme')).toBe('dark');
  });

  it('não altera tema em syncAutoTheme quando preferência é fixa (clean ou dark)', () => {
    setupMockDom();
    useThemeStore.getState().setThemePreference('clean');
    useThemeStore.getState().syncAutoTheme(new Date(2026, 11, 17, 22, 0));

    expect(useThemeStore.getState().preference).toBe('clean');
    expect(useThemeStore.getState().theme).toBe('clean');
  });

  it('migra preferências antigas e restaura auto corretamente no hydrateTheme', () => {
    setupMockDom('clean');
    useThemeStore.getState().hydrateTheme(new Date(2026, 11, 17, 22, 0));
    expect(useThemeStore.getState().preference).toBe('clean');
    expect(useThemeStore.getState().theme).toBe('clean');

    const { attrs } = setupMockDom('auto');
    useThemeStore.getState().hydrateTheme(new Date(2026, 11, 17, 19, 15));
    expect(useThemeStore.getState().preference).toBe('auto');
    expect(useThemeStore.getState().theme).toBe('dark');
    expect(attrs.get('data-theme')).toBe('dark');
  });

  it('garante ausência de cores hardcoded em global.css fora de tokens.css', () => {
    const globalCss = readFileSync(
      resolve(__dirname, '../src/renderer/styles/global.css'),
      'utf-8',
    );
    const hardcodedColors = globalCss.match(/(#[0-9a-fA-F]{3,8}\b|rgba?\()/g) ?? [];
    expect(hardcodedColors).toEqual([]);
  });
});
