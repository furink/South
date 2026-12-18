import { readFileSync } from 'fs';
import { resolve } from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  getNextThemePreference,
  readInitialSidebarCollapsed,
} from '../src/renderer/components/ConnectionsSidebar';

describe('Sidebar Colapsável e Rodapé do Sistema (REC-004 e REC-005)', () => {
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('define --sidebar-collapsed-width: 64px em tokens.css', () => {
    const tokensCss = readFileSync(
      resolve(__dirname, '../src/renderer/styles/tokens.css'),
      'utf-8',
    );
    expect(tokensCss).toMatch(/--sidebar-collapsed-width:\s*64px;/);
  });

  it('remove alternância de tema da TitleBar.tsx', () => {
    const titleBarSource = readFileSync(
      resolve(__dirname, '../src/renderer/components/TitleBar.tsx'),
      'utf-8',
    );
    expect(titleBarSource).not.toContain('toggleTheme');
    expect(titleBarSource).not.toContain('useThemeStore');
  });

  it('cicla corretamente entre Clean -> Dark -> Auto -> Clean no modo compacto', () => {
    expect(getNextThemePreference('clean')).toBe('dark');
    expect(getNextThemePreference('dark')).toBe('auto');
    expect(getNextThemePreference('auto')).toBe('clean');
  });

  it('lê estado inicial colapsado do localStorage com fallback seguro', () => {
    expect(readInitialSidebarCollapsed()).toBe(false);

    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (key: string) =>
            key === 'south.sidebar.collapsed' ? 'true' : null,
        },
      },
      configurable: true,
      writable: true,
    });
    expect(readInitialSidebarCollapsed()).toBe(true);

    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: () => 'false',
        },
      },
      configurable: true,
      writable: true,
    });
    expect(readInitialSidebarCollapsed()).toBe(false);
  });
});
