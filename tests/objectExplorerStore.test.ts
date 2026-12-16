import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseObjectNode, ObjectDetailsResult } from '../src/shared/database';
import type { SouthApi } from '../src/shared/ipc';
import {
  filterTreeNodes,
  useObjectExplorerStore,
} from '../src/renderer/stores/useObjectExplorerStore';

function setupSouthApiMock(overrides: Partial<SouthApi> = {}) {
  const listObjects =
    overrides.listObjects ?? vi.fn().mockResolvedValue([]);
  const getObjectDetails =
    overrides.getObjectDetails ??
    vi.fn().mockResolvedValue({
      name: 'users',
      schema: 'public',
      kind: 'table',
      ddl: 'CREATE TABLE "public"."users" ();',
      columns: [],
      indexes: [],
      triggers: [],
    } satisfies ObjectDetailsResult);

  Object.defineProperty(globalThis, 'window', {
    value: {
      southApi: {
        ...overrides,
        listObjects,
        getObjectDetails,
      },
    },
    configurable: true,
    writable: true,
  });

  return { listObjects, getObjectDetails };
}

describe('useObjectExplorerStore', () => {
  beforeEach(() => {
    useObjectExplorerStore.setState({ explorers: {} });
  });

  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('carrega schemas na raiz e realiza lazy loading com cache ao expandir nós', async () => {
    const schemaNode: DatabaseObjectNode = {
      id: 'schema:dbo',
      name: 'dbo',
      kind: 'schema',
      schema: 'dbo',
      hasChildren: true,
    };
    const folders: DatabaseObjectNode[] = [
      {
        id: 'folder:dbo:tables',
        name: 'Tabelas',
        kind: 'folder',
        schema: 'dbo',
        folderCategory: 'tables',
        hasChildren: true,
      },
    ];

    const { listObjects } = setupSouthApiMock({
      listObjects: vi.fn().mockImplementation(async ({ parent }) => {
        if (!parent) return [schemaNode];
        return folders;
      }),
    });

    await useObjectExplorerStore.getState().loadRootObjects('conn-1');
    expect(useObjectExplorerStore.getState().explorers['conn-1']?.rootNodes).toEqual([schemaNode]);

    // Primeira expansão consulta o backend
    await useObjectExplorerStore.getState().toggleNode('conn-1', schemaNode);
    expect(useObjectExplorerStore.getState().explorers['conn-1']?.expandedIds).toContain('schema:dbo');
    expect(useObjectExplorerStore.getState().explorers['conn-1']?.childrenByNodeId['schema:dbo']).toEqual(
      folders,
    );
    expect(listObjects).toHaveBeenCalledTimes(2);

    // Recolher e re-expandir reutiliza cache sem nova chamada IPC
    await useObjectExplorerStore.getState().toggleNode('conn-1', schemaNode);
    expect(useObjectExplorerStore.getState().explorers['conn-1']?.expandedIds).not.toContain(
      'schema:dbo',
    );
    await useObjectExplorerStore.getState().toggleNode('conn-1', schemaNode);
    expect(useObjectExplorerStore.getState().explorers['conn-1']?.expandedIds).toContain('schema:dbo');
    expect(listObjects).toHaveBeenCalledTimes(2);
  });

  it('carrega detalhes de objeto inspecionável e limpa estado ao desconectar', async () => {
    const tableNode: DatabaseObjectNode = {
      id: 'table:dbo:SA1010',
      name: 'SA1010',
      kind: 'table',
      schema: 'dbo',
      hasChildren: true,
    };

    const { getObjectDetails } = setupSouthApiMock();

    await useObjectExplorerStore.getState().selectObject('conn-1', tableNode);
    const exp = useObjectExplorerStore.getState().explorers['conn-1'];
    expect(exp?.selectedNodeId).toBe('table:dbo:SA1010');
    expect(exp?.selectedDetails?.ddl).toContain('CREATE TABLE');
    expect(getObjectDetails).toHaveBeenCalledWith({
      connectionId: 'conn-1',
      kind: 'table',
      name: 'SA1010',
      schema: 'dbo',
      parentObject: undefined,
    });

    useObjectExplorerStore.getState().clearConnection('conn-1');
    expect(useObjectExplorerStore.getState().explorers['conn-1']).toBeUndefined();
  });

  it('filtra nós considerando descendentes já carregados na árvore', () => {
    const roots: DatabaseObjectNode[] = [
      { id: 'schema:dbo', name: 'dbo', kind: 'schema', schema: 'dbo', hasChildren: true },
      { id: 'schema:log', name: 'log', kind: 'schema', schema: 'log', hasChildren: true },
    ];
    const childrenByNodeId: Record<string, DatabaseObjectNode[]> = {
      'schema:dbo': [
        {
          id: 'table:dbo:clientes',
          name: 'clientes',
          kind: 'table',
          schema: 'dbo',
          hasChildren: true,
        },
      ],
      'schema:log': [
        {
          id: 'table:log:auditoria',
          name: 'auditoria',
          kind: 'table',
          schema: 'log',
          hasChildren: true,
        },
      ],
    };

    const filtered = filterTreeNodes(roots, childrenByNodeId, 'cli');
    expect(filtered.map((n) => n.name)).toEqual(['dbo']);
  });
});
