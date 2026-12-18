import { readFileSync } from 'fs';
import { resolve } from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EXPLORER_COLLAPSED_STORAGE_KEY,
  isEditableShortcutTarget,
  isToggleExplorerShortcut,
  readInitialExplorerCollapsed,
  writeExplorerCollapsed,
} from '../src/renderer/utils/explorerLayout';

describe('Explorador de Objetos no Painel Direito Ocultável (REC-007)', () => {
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('define --explorer-width em tokens.css e border-left em global.css', () => {
    const tokensCss = readFileSync(
      resolve(__dirname, '../src/renderer/styles/tokens.css'),
      'utf-8',
    );
    const globalCss = readFileSync(
      resolve(__dirname, '../src/renderer/styles/global.css'),
      'utf-8',
    );

    expect(tokensCss).toMatch(/--explorer-width:\s*280px;/);
    expect(globalCss).toMatch(
      /\.south-explorer-panel\s*\{[\s\S]*width:\s*var\(--explorer-width\);[\s\S]*border-left:\s*1px solid var\(--color-border\);/,
    );
    expect(globalCss).toContain('.south-explorer-panel.is-collapsed');
  });

  it('posiciona ObjectExplorer à direita após o Editor SQL e Inspetor no App.tsx', () => {
    const appSource = readFileSync(resolve(__dirname, '../src/renderer/App.tsx'), 'utf-8');
    const sqlPos = appSource.indexOf('className="south-sql-workspace"');
    const inspectorPos = appSource.indexOf('<ObjectInspector');
    const explorerPos = appSource.indexOf('<ObjectExplorer');

    expect(sqlPos).toBeGreaterThan(-1);
    expect(inspectorPos).toBeGreaterThan(sqlPos);
    expect(explorerPos).toBeGreaterThan(inspectorPos);
  });

  it('lê e persiste south.explorer.collapsed no localStorage com fallback seguro', () => {
    expect(readInitialExplorerCollapsed()).toBe(false);

    const setItem = vi.fn();
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (key: string) =>
            key === EXPLORER_COLLAPSED_STORAGE_KEY ? 'true' : null,
          setItem,
        },
      },
      configurable: true,
      writable: true,
    });

    expect(readInitialExplorerCollapsed()).toBe(true);
    writeExplorerCollapsed(false);
    expect(setItem).toHaveBeenCalledWith(EXPLORER_COLLAPSED_STORAGE_KEY, 'false');
  });

  it('reconhece Ctrl+Shift+O / Cmd+Shift+O e ignora alvos editáveis', () => {
    expect(
      isToggleExplorerShortcut({
        ctrlKey: true,
        metaKey: false,
        shiftKey: true,
        altKey: false,
        key: 'o',
        target: null,
      }),
    ).toBe(true);

    expect(
      isToggleExplorerShortcut({
        ctrlKey: false,
        metaKey: true,
        shiftKey: true,
        altKey: false,
        key: 'O',
        target: { tagName: 'DIV' } as unknown as EventTarget,
      }),
    ).toBe(true);

    expect(
      isToggleExplorerShortcut({
        ctrlKey: true,
        metaKey: false,
        shiftKey: false,
        altKey: false,
        key: 'o',
        target: null,
      }),
    ).toBe(false);

    expect(isEditableShortcutTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
    expect(isEditableShortcutTarget({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true);
    expect(isEditableShortcutTarget({ tagName: 'SELECT' } as unknown as EventTarget)).toBe(true);
    expect(
      isEditableShortcutTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget),
    ).toBe(true);

    expect(
      isToggleExplorerShortcut({
        ctrlKey: true,
        metaKey: false,
        shiftKey: true,
        altKey: false,
        key: 'o',
        target: { tagName: 'TEXTAREA' } as unknown as EventTarget,
      }),
    ).toBe(false);
  });
});
