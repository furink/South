import { beforeEach, describe, expect, it } from 'vitest';
import type { ConnectionConfig } from '../src/shared/database';
import {
  filterConnections,
  groupConnections,
  useConnectionsStore,
} from '../src/renderer/stores/useConnectionsStore';

function makeConnection(overrides: Partial<ConnectionConfig> = {}): ConnectionConfig {
  return {
    id: 'conn-1',
    name: 'Produção Core',
    engine: 'postgresql',
    environment: 'production',
    group: 'Clientes',
    host: 'pg.prod.local',
    port: 5432,
    database: 'core',
    username: 'admin',
    ssl: { enabled: true, rejectUnauthorized: true },
    ssh: {
      enabled: false,
      host: '',
      port: 22,
      username: '',
      authMethod: 'password',
    },
    hasPassword: true,
    hasSshSecret: false,
    createdAt: '2026-12-11T00:00:00.000Z',
    updatedAt: '2026-12-11T00:00:00.000Z',
    ...overrides,
  };
}

describe('useConnectionsStore e helpers', () => {
  beforeEach(() => {
    useConnectionsStore.setState({
      connections: [],
      statuses: {},
      connectionErrors: {},
      selectedConnectionId: null,
      isModalOpen: false,
      editingConnection: null,
      isLoading: false,
      error: null,
      searchQuery: '',
    });
  });

  it('controla abertura e fechamento do modal de nova e edição de conexão', () => {
    const conn = makeConnection();

    useConnectionsStore.getState().openNewModal();
    expect(useConnectionsStore.getState().isModalOpen).toBe(true);
    expect(useConnectionsStore.getState().editingConnection).toBeNull();

    useConnectionsStore.getState().openEditModal(conn);
    expect(useConnectionsStore.getState().isModalOpen).toBe(true);
    expect(useConnectionsStore.getState().editingConnection?.id).toBe('conn-1');

    useConnectionsStore.getState().closeModal();
    expect(useConnectionsStore.getState().isModalOpen).toBe(false);
    expect(useConnectionsStore.getState().editingConnection).toBeNull();
  });

  it('filtra e agrupa conexões mantendo Geral primeiro', () => {
    const list = [
      makeConnection({ id: '1', name: 'Analytics', group: 'BI', engine: 'mssql' }),
      makeConnection({ id: '2', name: 'Local Dev', group: undefined, engine: 'mysql' }),
      makeConnection({ id: '3', name: 'Core PG', group: 'Clientes', engine: 'postgresql' }),
    ];

    expect(filterConnections(list, 'mssql')).toHaveLength(1);
    expect(filterConnections(list, 'Local Dev')).toHaveLength(1);

    const grouped = groupConnections(list);
    expect(grouped.map((g) => g.group)).toEqual(['Geral', 'BI', 'Clientes']);
  });
});
