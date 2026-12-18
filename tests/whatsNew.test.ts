import { readFileSync } from 'fs';
import { resolve } from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  RELEASES_DATA,
  VERSAO_ATUAL,
} from '../src/renderer/components/WhatsNewModal/releasesData';
import {
  countReleaseItemsByCategory,
  filterReleaseItems,
  readLastSeenVersion,
  resolveInitialReleaseVersion,
  shouldAutoOpenWhatsNew,
  WHATS_NEW_STORAGE_KEY,
  writeLastSeenVersion,
} from '../src/renderer/utils/whatsNewUtils';

describe('Modal de Novidades da Versão (REC-011)', () => {
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('mantém VERSAO_ATUAL sincronizada com package.json e no topo de RELEASES_DATA', () => {
    const pkg = JSON.parse(
      readFileSync(resolve(__dirname, '../package.json'), 'utf-8'),
    ) as { version: string };

    expect(VERSAO_ATUAL).toBe(pkg.version);
    expect(RELEASES_DATA.length).toBeGreaterThan(0);
    expect(RELEASES_DATA[0]?.versao).toBe(VERSAO_ATUAL);
  });

  it('determina abertura automática apenas quando a versão vista diverge da atual', () => {
    expect(shouldAutoOpenWhatsNew(null, '1.0.0')).toBe(true);
    expect(shouldAutoOpenWhatsNew('', '1.0.0')).toBe(true);
    expect(shouldAutoOpenWhatsNew('0.9.0', '1.0.0')).toBe(true);
    expect(shouldAutoOpenWhatsNew('1.0.0', '1.0.0')).toBe(false);
  });

  it('lê e grava last_seen_version no localStorage com fallback seguro', () => {
    expect(readLastSeenVersion()).toBeNull();

    const setItem = vi.fn();
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (key: string) =>
            key === WHATS_NEW_STORAGE_KEY ? '1.0.0' : null,
          setItem,
        },
      },
      configurable: true,
      writable: true,
    });

    expect(readLastSeenVersion()).toBe('1.0.0');
    writeLastSeenVersion('1.1.0');
    expect(setItem).toHaveBeenCalledWith(WHATS_NEW_STORAGE_KEY, '1.1.0');
  });

  it('conta e filtra itens por categoria corretamente', () => {
    const itens = [
      { tipo: 'recurso' as const, titulo: 'R1', descricao: 'Desc R1' },
      { tipo: 'melhoria' as const, titulo: 'M1', descricao: 'Desc M1' },
      { tipo: 'melhoria' as const, titulo: 'M2', descricao: 'Desc M2' },
      { tipo: 'correcao' as const, titulo: 'C1', descricao: 'Desc C1' },
    ];

    expect(countReleaseItemsByCategory(itens)).toEqual({
      todos: 4,
      recurso: 1,
      melhoria: 2,
      correcao: 1,
    });

    expect(filterReleaseItems(itens, 'todos')).toHaveLength(4);
    expect(filterReleaseItems(itens, 'recurso')).toHaveLength(1);
    expect(filterReleaseItems(itens, 'melhoria')).toHaveLength(2);
    expect(filterReleaseItems(itens, 'correcao')).toHaveLength(1);
  });

  it('resolve versão inicial e confirma uso de createPortal e integração com ConnectionsSidebar', () => {
    const releases = [
      { versao: '1.1.0', data: '18-12-2026', titulo: 'v1.1', destaque: 'D', itens: [] },
      { versao: '1.0.0', data: '16-12-2026', titulo: 'v1.0', destaque: 'D', itens: [] },
    ];

    expect(resolveInitialReleaseVersion(releases, '1.0.0', '1.1.0')).toBe('1.0.0');
    expect(resolveInitialReleaseVersion(releases, '9.9.9', '1.1.0')).toBe('1.1.0');
    expect(resolveInitialReleaseVersion(releases, undefined, '1.1.0')).toBe('1.1.0');

    const modalSource = readFileSync(
      resolve(__dirname, '../src/renderer/components/WhatsNewModal/WhatsNewModal.tsx'),
      'utf-8',
    );
    const sidebarSource = readFileSync(
      resolve(__dirname, '../src/renderer/components/ConnectionsSidebar.tsx'),
      'utf-8',
    );

    expect(modalSource).toContain('createPortal(');
    expect(sidebarSource).toContain('onOpenWhatsNew');
  });
});
