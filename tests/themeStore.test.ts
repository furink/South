import { readFileSync } from 'fs';
import { resolve } from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useThemeStore } from '../src/renderer/stores/useThemeStore';

describe('useThemeStore e Design System', () => {
  beforeEach(() => {
    useThemeStore.setState({ theme: 'clean' });
  });

  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
    delete (globalThis as { document?: unknown }).document;
  });

  it('inicia no tema clean por padrão', () => {
    expect(useThemeStore.getState().theme).toBe('clean');
  });

  it('alterna corretamente entre clean e dark', () => {
    useThemeStore.getState().toggleTheme();
    expect(useThemeStore.getState().theme).toBe('dark');

    useThemeStore.getState().toggleTheme();
    expect(useThemeStore.getState().theme).toBe('clean');
  });

  it('define um tema explicitamente via setTheme', () => {
    useThemeStore.getState().setTheme('dark');
    expect(useThemeStore.getState().theme).toBe('dark');
  });

  it('persiste no localStorage e aplica data-theme no elemento raiz', () => {
    const storage = new Map<string, string>();
    const attrs = new Map<string, string>();

    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (key: string) => storage.get(key) ?? null,
          setItem: (key: string, value: string) => {
            storage.set(key, value);
          },
        },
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

    useThemeStore.getState().setTheme('dark');
    expect(storage.get('south-theme-mode')).toBe('dark');
    expect(attrs.get('data-theme')).toBe('dark');

    useThemeStore.getState().setTheme('clean');
    expect(storage.get('south-theme-mode')).toBe('clean');
    expect(attrs.has('data-theme')).toBe(false);
  });

  it('detecta preferência escura do sistema operacional quando não há tema salvo', () => {
    const attrs = new Map<string, string>();

    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: () => null,
          setItem: vi.fn(),
        },
        matchMedia: vi.fn().mockReturnValue({ matches: true }),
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

    useThemeStore.getState().hydrateTheme();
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
