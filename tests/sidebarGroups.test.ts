import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import type { ConnectionConfig, ConnectionStatus } from '../src/shared/database';
import {
  areAllGroupsCollapsed,
  ensureSelectedConnectionGroupExpanded,
  focusGroup,
  getActiveConnectionsInGroup,
  isGroupVisuallyCollapsed,
  readCollapsedGroups,
  readSidebarDensity,
  resolveConnectionGroupName,
  SIDEBAR_COLLAPSED_GROUPS_STORAGE_KEY,
  SIDEBAR_DENSITY_STORAGE_KEY,
  toggleAllGroupsCollapsed,
  toggleGroupCollapsed,
  writeCollapsedGroups,
  writeSidebarDensity,
} from '../src/renderer/utils/sidebarGroups';

function makeConnection(overrides: Partial<ConnectionConfig> = {}): ConnectionConfig {
  return {
    id: 'conn-1',
    name: 'Gruppe Principal',
    group: 'Gruppe',
    engine: 'postgresql',
    environment: 'production',
    host: 'db.exemplo.com',
    port: 5432,
    database: 'south_prod',
    username: 'app_user',
    hasPassword: true,
    hasSshSecret: false,
    ssl: { enabled: true, rejectUnauthorized: true },
    ssh: { enabled: false, host: '', port: 22, username: '', authMethod: 'password' },
    createdAt: '2026-12-30T10:00:00.000Z',
    updatedAt: '2026-12-30T10:00:00.000Z',
    ...overrides,
  };
}

function createMemoryStorage(initial: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    dump: () => Object.fromEntries(data.entries()),
  };
}

describe('sidebarGroups (IDEIA-074 / REC-055)', () => {
  it('lê e grava grupos recolhidos de forma defensiva no localStorage', () => {
    expect(readCollapsedGroups(null)).toEqual([]);
    expect(readCollapsedGroups(createMemoryStorage())).toEqual([]);
    expect(
      readCollapsedGroups(
        createMemoryStorage({ [SIDEBAR_COLLAPSED_GROUPS_STORAGE_KEY]: '{invalido' }),
      ),
    ).toEqual([]);
    expect(
      readCollapsedGroups(
        createMemoryStorage({ [SIDEBAR_COLLAPSED_GROUPS_STORAGE_KEY]: '"nao-array"' }),
      ),
    ).toEqual([]);
    expect(
      readCollapsedGroups(
        createMemoryStorage({
          [SIDEBAR_COLLAPSED_GROUPS_STORAGE_KEY]: JSON.stringify([
            '  Gruppe  ',
            '',
            42,
            null,
            'Gruppe',
            'Poly',
          ]),
        }),
      ),
    ).toEqual(['Gruppe', 'Poly']);

    const throwingStorage = {
      getItem: () => {
        throw new Error('storage bloqueado');
      },
      setItem: () => {
        throw new Error('quota excedida');
      },
    };
    expect(readCollapsedGroups(throwingStorage)).toEqual([]);
    expect(() => writeCollapsedGroups(['Gruppe'], throwingStorage)).not.toThrow();

    const storage = createMemoryStorage();
    writeCollapsedGroups([' Gruppe ', 'Poly', 'Gruppe', '   '], storage);
    expect(storage.dump()[SIDEBAR_COLLAPSED_GROUPS_STORAGE_KEY]).toBe(
      JSON.stringify(['Gruppe', 'Poly']),
    );
  });

  it('lê e grava densidade da lista com fallback seguro para normal', () => {
    expect(readSidebarDensity(null)).toBe('normal');
    expect(readSidebarDensity(createMemoryStorage())).toBe('normal');
    expect(
      readSidebarDensity(createMemoryStorage({ [SIDEBAR_DENSITY_STORAGE_KEY]: 'invalido' })),
    ).toBe('normal');
    expect(
      readSidebarDensity(createMemoryStorage({ [SIDEBAR_DENSITY_STORAGE_KEY]: 'compact' })),
    ).toBe('compact');

    const storage = createMemoryStorage();
    writeSidebarDensity('compact', storage);
    expect(storage.dump()[SIDEBAR_DENSITY_STORAGE_KEY]).toBe('compact');
    writeSidebarDensity('normal', storage);
    expect(storage.dump()[SIDEBAR_DENSITY_STORAGE_KEY]).toBe('normal');

    const throwingStorage = {
      getItem: () => {
        throw new Error('storage indisponível');
      },
      setItem: () => {
        throw new Error('storage indisponível');
      },
    };
    expect(readSidebarDensity(throwingStorage)).toBe('normal');
    expect(() => writeSidebarDensity('compact', throwingStorage)).not.toThrow();
  });

  it('alterna colapso individual sem mutar o array de entrada', () => {
    const initial = ['Gruppe'];
    const expanded = toggleGroupCollapsed(initial, 'Gruppe');
    expect(expanded).toEqual([]);
    expect(initial).toEqual(['Gruppe']);

    const collapsed = toggleGroupCollapsed(initial, 'Poly');
    expect(collapsed).toEqual(['Gruppe', 'Poly']);
    expect(initial).toEqual(['Gruppe']);
  });

  it('aplica Modo Foco de Grupo (Alt+Clique) recolhendo apenas os demais grupos conhecidos', () => {
    expect(focusGroup(['Geral', 'Gruppe', 'Poly', 'OrfaoIgnorado'], 'Gruppe')).toEqual([
      'Geral',
      'Poly',
      'OrfaoIgnorado',
    ]);
    expect(focusGroup(['Gruppe'], 'Gruppe')).toEqual([]);
    expect(focusGroup(['Gruppe', 'Gruppe', 'Poly'], 'Poly')).toEqual(['Gruppe']);
  });

  it('calcula estado global e alterna recolher/expandir todos os grupos visíveis ignorando órfãos', () => {
    expect(areAllGroupsCollapsed([], ['Gruppe'])).toBe(false);
    expect(areAllGroupsCollapsed(['Gruppe', 'Poly'], ['Gruppe', 'Orfao'])).toBe(false);
    expect(areAllGroupsCollapsed(['Gruppe', 'Poly'], ['Gruppe', 'Poly', 'Orfao'])).toBe(true);

    expect(toggleAllGroupsCollapsed(['Gruppe', 'Poly'], ['Gruppe', 'Orfao'])).toEqual([
      'Gruppe',
      'Orfao',
      'Poly',
    ]);
    expect(toggleAllGroupsCollapsed(['Gruppe', 'Poly'], ['Gruppe', 'Poly', 'Orfao'])).toEqual([
      'Orfao',
    ]);
  });

  it('expande automaticamente durante a busca sem sobrescrever o estado persistido', () => {
    const persisted = ['Gruppe', 'Poly'];

    expect(isGroupVisuallyCollapsed('Gruppe', persisted, false)).toBe(true);
    expect(isGroupVisuallyCollapsed('Gruppe', persisted, true)).toBe(false);
    expect(isGroupVisuallyCollapsed('Gruppe', persisted, true, ['Gruppe'])).toBe(true);
    expect(isGroupVisuallyCollapsed('Poly', persisted, true, ['Gruppe'])).toBe(false);
    expect(isGroupVisuallyCollapsed('Poly', persisted, false)).toBe(true);
  });

  it('expande automaticamente o grupo da conexão selecionada externamente (sinergia IDEIA-073)', () => {
    const connections = [
      makeConnection({ id: 'c1', group: 'Gruppe' }),
      makeConnection({ id: 'c2', group: 'Poly' }),
      makeConnection({ id: 'c3', group: undefined }),
    ];

    expect(resolveConnectionGroupName(connections[2])).toBe('Geral');

    const alreadyExpanded = ['Poly'];
    expect(ensureSelectedConnectionGroupExpanded(alreadyExpanded, connections, 'c1')).toBe(
      alreadyExpanded,
    );
    expect(ensureSelectedConnectionGroupExpanded(alreadyExpanded, connections, null)).toBe(
      alreadyExpanded,
    );
    expect(
      ensureSelectedConnectionGroupExpanded(alreadyExpanded, connections, 'inexistente'),
    ).toBe(alreadyExpanded);

    expect(
      ensureSelectedConnectionGroupExpanded(['Gruppe', 'Poly'], connections, 'c2'),
    ).toEqual(['Gruppe']);
    expect(
      ensureSelectedConnectionGroupExpanded(['Geral', 'Gruppe'], connections, 'c3'),
    ).toEqual(['Gruppe']);
  });

  it('filtra apenas conexões ativas (connected) para o indicador de grupo recolhido', () => {
    const items = [
      makeConnection({ id: 'c1', name: 'Prod' }),
      makeConnection({ id: 'c2', name: 'Homol' }),
      makeConnection({ id: 'c3', name: 'Dev' }),
      makeConnection({ id: 'c4', name: 'Backup' }),
    ];
    const statuses: Record<string, ConnectionStatus> = {
      c1: 'connected',
      c2: 'connecting',
      c3: 'error',
      c4: 'disconnected',
    };

    expect(getActiveConnectionsInGroup(items, statuses).map((c) => c.name)).toEqual(['Prod']);
  });

  it('mantém conformidade com o Design System (sem title= nativo, sem <select> nativo e animação CSS grid-template-rows)', () => {
    const sidebarSource = readFileSync(
      resolve(__dirname, '../src/renderer/components/ConnectionsSidebar.tsx'),
      'utf-8',
    );
    const globalCss = readFileSync(
      resolve(__dirname, '../src/renderer/styles/global.css'),
      'utf-8',
    );

    expect(sidebarSource).not.toMatch(/\btitle\s*=/);
    expect(sidebarSource).not.toMatch(/<select[\s>]/);
    expect(globalCss).toMatch(/\.south-conn-group-collapse\s*\{[^}]*grid-template-rows:\s*1fr;/);
    expect(globalCss).toMatch(
      /\.south-conn-group\.is-collapsed\s+\.south-conn-group-collapse\s*\{[^}]*grid-template-rows:\s*0fr;/,
    );
  });
});
