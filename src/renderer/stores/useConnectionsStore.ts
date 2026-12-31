import { create } from 'zustand';
import type {
  ConnectDatabaseOptions,
  ConnectionConfig,
  ConnectionSavePayload,
  ConnectionStatus,
  ConnectionTestPayload,
  ConnectionTestResult,
} from '../../shared/database';
import { cleanErrorMessage } from '../utils/errorMessage';

function getBridge() {
  if (typeof window === 'undefined' || !window.southApi) {
    return null;
  }
  return window.southApi;
}

interface ConnectionsState {
  connections: ConnectionConfig[];
  statuses: Record<string, ConnectionStatus>;
  connectionErrors: Record<string, string>;
  selectedConnectionId: string | null;
  isModalOpen: boolean;
  editingConnection: ConnectionConfig | null;
  isLoading: boolean;
  error: string | null;
  searchQuery: string;

  loadConnections: () => Promise<void>;
  selectConnection: (id: string | null) => void;
  setSearchQuery: (query: string) => void;
  openNewModal: () => void;
  openEditModal: (connection: ConnectionConfig) => void;
  closeModal: () => void;
  saveConnection: (payload: ConnectionSavePayload) => Promise<ConnectionConfig>;
  deleteConnection: (id: string) => Promise<void>;
  duplicateConnection: (id: string) => Promise<ConnectionConfig>;
  testConnection: (payload: ConnectionTestPayload) => Promise<ConnectionTestResult>;
  listDatabases: (payload: ConnectionTestPayload) => Promise<string[]>;
  connect: (id: string, options?: ConnectDatabaseOptions) => Promise<void>;
  disconnect: (id: string) => Promise<void>;
  markAllDisconnected: () => void;
  clearError: () => void;
}

export const useConnectionsStore = create<ConnectionsState>((set) => ({
  connections: [],
  statuses: {},
  connectionErrors: {},
  selectedConnectionId: null,
  isModalOpen: false,
  editingConnection: null,
  isLoading: false,
  error: null,
  searchQuery: '',

  loadConnections: async () => {
    const api = getBridge();
    if (!api) return;

    set({ isLoading: true, error: null });
    try {
      const connections = await api.listConnections();
      set((state) => {
        const nextStatuses: Record<string, ConnectionStatus> = {};
        for (const conn of connections) {
          nextStatuses[conn.id] = state.statuses[conn.id] ?? 'disconnected';
        }
        const selectedExists = connections.some((c) => c.id === state.selectedConnectionId);
        return {
          connections,
          statuses: nextStatuses,
          selectedConnectionId: selectedExists
            ? state.selectedConnectionId
            : (connections[0]?.id ?? null),
          isLoading: false,
        };
      });
    } catch (error) {
      set({
        isLoading: false,
        error: cleanErrorMessage(error, 'Não foi possível carregar a lista de conexões.'),
      });
    }
  },

  selectConnection: (id) => set({ selectedConnectionId: id }),

  setSearchQuery: (query) => set({ searchQuery: query }),

  openNewModal: () =>
    set({
      isModalOpen: true,
      editingConnection: null,
      error: null,
    }),

  openEditModal: (connection) =>
    set({
      isModalOpen: true,
      editingConnection: connection,
      error: null,
    }),

  closeModal: () =>
    set({
      isModalOpen: false,
      editingConnection: null,
    }),

  saveConnection: async (payload) => {
    const api = getBridge();
    if (!api) {
      throw new Error('Serviço de gerenciamento de conexões indisponível.');
    }

    const saved = await api.saveConnection(payload);
    set((state) => {
      const exists = state.connections.some((c) => c.id === saved.id);
      const connections = exists
        ? state.connections.map((c) => (c.id === saved.id ? saved : c))
        : [...state.connections, saved];

      return {
        connections,
        statuses: {
          ...state.statuses,
          [saved.id]: state.statuses[saved.id] ?? 'disconnected',
        },
        selectedConnectionId: saved.id,
        isModalOpen: false,
        editingConnection: null,
        error: null,
      };
    });

    return saved;
  },

  deleteConnection: async (id) => {
    const api = getBridge();
    if (!api) return;

    await api.deleteConnection(id);
    set((state) => {
      const connections = state.connections.filter((c) => c.id !== id);
      const nextStatuses = { ...state.statuses };
      delete nextStatuses[id];
      const nextErrors = { ...state.connectionErrors };
      delete nextErrors[id];

      const nextSelected =
        state.selectedConnectionId === id
          ? (connections[0]?.id ?? null)
          : state.selectedConnectionId;

      return {
        connections,
        statuses: nextStatuses,
        connectionErrors: nextErrors,
        selectedConnectionId: nextSelected,
      };
    });
  },

  duplicateConnection: async (id) => {
    const api = getBridge();
    if (!api) {
      throw new Error('Serviço de gerenciamento de conexões indisponível.');
    }

    const duplicated = await api.duplicateConnection(id);
    set((state) => ({
      connections: [...state.connections, duplicated],
      statuses: {
        ...state.statuses,
        [duplicated.id]: 'disconnected',
      },
      selectedConnectionId: duplicated.id,
    }));
    return duplicated;
  },

  testConnection: async (payload) => {
    const api = getBridge();
    if (!api) {
      return {
        success: false,
        latencyMs: 0,
        message: 'Serviço de teste de conexão indisponível fora do aplicativo desktop.',
      };
    }
    return api.testConnection(payload);
  },

  listDatabases: async (payload) => {
    const api = getBridge();
    if (!api) {
      throw new Error('Serviço de listagem de bancos indisponível fora do aplicativo desktop.');
    }
    return api.listDatabases(payload);
  },

  connect: async (id, options) => {
    const api = getBridge();
    if (!api) return;

    set((state) => ({
      statuses: { ...state.statuses, [id]: 'connecting' },
      connectionErrors: { ...state.connectionErrors, [id]: '' },
      selectedConnectionId: id,
    }));

    try {
      const result = await api.connectDatabase(id, options);
      set((state) => ({
        statuses: { ...state.statuses, [id]: result.status },
      }));
    } catch (error) {
      const msg = cleanErrorMessage(error, 'Não foi possível conectar ao servidor.');
      set((state) => ({
        statuses: { ...state.statuses, [id]: 'error' },
        connectionErrors: { ...state.connectionErrors, [id]: msg },
        error: msg,
      }));
    }
  },

  disconnect: async (id) => {
    const api = getBridge();
    if (!api) return;

    try {
      const result = await api.disconnectDatabase(id);
      set((state) => ({
        statuses: { ...state.statuses, [id]: result.status },
        connectionErrors: { ...state.connectionErrors, [id]: '' },
      }));
    } catch (error) {
      const msg = cleanErrorMessage(error, 'Não foi possível encerrar a conexão.');
      set({ error: msg });
    }
  },

  markAllDisconnected: () =>
    set((state) => {
      const nextStatuses: Record<string, ConnectionStatus> = {};
      for (const conn of state.connections) {
        nextStatuses[conn.id] = 'disconnected';
      }
      return {
        statuses: nextStatuses,
        connectionErrors: {},
      };
    }),

  clearError: () => set({ error: null }),
}));

export function filterConnections(
  connections: ConnectionConfig[],
  query: string,
): ConnectionConfig[] {
  const term = query.trim().toLowerCase();
  if (!term) return connections;

  return connections.filter((conn) => {
    const searchable = [conn.name, conn.host, conn.database, conn.group ?? '', conn.engine]
      .join(' ')
      .toLowerCase();
    return searchable.includes(term);
  });
}

export function groupConnections(
  connections: ConnectionConfig[],
): Array<{ group: string; items: ConnectionConfig[] }> {
  const groupsMap = new Map<string, ConnectionConfig[]>();
  for (const conn of connections) {
    const groupName = conn.group?.trim() || 'Geral';
    const current = groupsMap.get(groupName);
    if (current) {
      current.push(conn);
    } else {
      groupsMap.set(groupName, [conn]);
    }
  }

  return Array.from(groupsMap.entries())
    .sort(([a], [b]) => {
      if (a === 'Geral') return -1;
      if (b === 'Geral') return 1;
      return a.localeCompare(b, 'pt-BR');
    })
    .map(([group, items]) => ({ group, items }));
}

export function getConnectionById(id: string | null): ConnectionConfig | undefined {
  if (!id) return undefined;
  return useConnectionsStore.getState().connections.find((c) => c.id === id);
}
