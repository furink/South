import { create } from 'zustand';
import type {
  DatabaseObjectNode,
  InspectableObjectKind,
  ListObjectsParent,
  ObjectDetailsResult,
} from '../../shared/database';

function getBridge() {
  if (typeof window === 'undefined' || !window.southApi) {
    return null;
  }
  return window.southApi;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}

export function isInspectableKind(kind: DatabaseObjectNode['kind']): kind is InspectableObjectKind {
  return kind === 'table' || kind === 'view' || kind === 'index' || kind === 'trigger';
}

export interface ConnectionExplorerState {
  rootNodes: DatabaseObjectNode[];
  childrenByNodeId: Record<string, DatabaseObjectNode[]>;
  expandedIds: string[];
  loadingIds: string[];
  isLoadingRoot: boolean;
  hasLoadedRoot: boolean;
  error: string | null;
  searchQuery: string;
  selectedNodeId: string | null;
  selectedDetails: ObjectDetailsResult | null;
  isLoadingDetails: boolean;
  detailsError: string | null;
}

export function createInitialExplorerState(): ConnectionExplorerState {
  return {
    rootNodes: [],
    childrenByNodeId: {},
    expandedIds: [],
    loadingIds: [],
    isLoadingRoot: false,
    hasLoadedRoot: false,
    error: null,
    searchQuery: '',
    selectedNodeId: null,
    selectedDetails: null,
    isLoadingDetails: false,
    detailsError: null,
  };
}

function toParentPayload(node: DatabaseObjectNode): ListObjectsParent {
  return {
    kind: node.kind,
    name: node.name,
    schema: node.schema,
    parentObject: node.parentObject,
    folderCategory: node.folderCategory,
  };
}

interface ObjectExplorerStore {
  explorers: Record<string, ConnectionExplorerState>;

  loadRootObjects: (connectionId: string, force?: boolean) => Promise<void>;
  refreshConnection: (connectionId: string) => Promise<void>;
  toggleNode: (connectionId: string, node: DatabaseObjectNode) => Promise<void>;
  selectObject: (connectionId: string, node: DatabaseObjectNode) => Promise<void>;
  setSearchQuery: (connectionId: string, query: string) => void;
  clearConnection: (connectionId: string) => void;
}

export const useObjectExplorerStore = create<ObjectExplorerStore>((set, get) => ({
  explorers: {},

  loadRootObjects: async (connectionId, force = false) => {
    const api = getBridge();
    if (!api) return;

    const current = get().explorers[connectionId];
    if (!force && current && (current.isLoadingRoot || current.hasLoadedRoot)) {
      return;
    }

    set((state) => ({
      explorers: {
        ...state.explorers,
        [connectionId]: {
          ...(state.explorers[connectionId] ?? createInitialExplorerState()),
          isLoadingRoot: true,
          error: null,
        },
      },
    }));

    try {
      const nodes = await api.listObjects({ connectionId });
      set((state) => ({
        explorers: {
          ...state.explorers,
          [connectionId]: {
            ...(state.explorers[connectionId] ?? createInitialExplorerState()),
            rootNodes: nodes,
            isLoadingRoot: false,
            hasLoadedRoot: true,
            error: null,
          },
        },
      }));
    } catch (error) {
      set((state) => ({
        explorers: {
          ...state.explorers,
          [connectionId]: {
            ...(state.explorers[connectionId] ?? createInitialExplorerState()),
            isLoadingRoot: false,
            error: getErrorMessage(error, 'Não foi possível carregar os objetos do servidor.'),
          },
        },
      }));
    }
  },

  refreshConnection: async (connectionId) => {
    set((state) => ({
      explorers: {
        ...state.explorers,
        [connectionId]: createInitialExplorerState(),
      },
    }));
    await get().loadRootObjects(connectionId, true);
  },

  toggleNode: async (connectionId, node) => {
    if (!node.hasChildren) return;

    const current = get().explorers[connectionId] ?? createInitialExplorerState();
    const isExpanded = current.expandedIds.includes(node.id);

    if (isExpanded) {
      set((state) => {
        const exp = state.explorers[connectionId] ?? createInitialExplorerState();
        return {
          explorers: {
            ...state.explorers,
            [connectionId]: {
              ...exp,
              expandedIds: exp.expandedIds.filter((id) => id !== node.id),
            },
          },
        };
      });
      return;
    }

    const alreadyLoaded = Object.prototype.hasOwnProperty.call(current.childrenByNodeId, node.id);
    if (alreadyLoaded) {
      set((state) => {
        const exp = state.explorers[connectionId] ?? createInitialExplorerState();
        return {
          explorers: {
            ...state.explorers,
            [connectionId]: {
              ...exp,
              expandedIds: [...exp.expandedIds, node.id],
            },
          },
        };
      });
      return;
    }

    const api = getBridge();
    if (!api) return;

    set((state) => {
      const exp = state.explorers[connectionId] ?? createInitialExplorerState();
      return {
        explorers: {
          ...state.explorers,
          [connectionId]: {
            ...exp,
            loadingIds: exp.loadingIds.includes(node.id)
              ? exp.loadingIds
              : [...exp.loadingIds, node.id],
            error: null,
          },
        },
      };
    });

    try {
      const children = await api.listObjects({
        connectionId,
        parent: toParentPayload(node),
      });

      set((state) => {
        const exp = state.explorers[connectionId] ?? createInitialExplorerState();
        return {
          explorers: {
            ...state.explorers,
            [connectionId]: {
              ...exp,
              childrenByNodeId: {
                ...exp.childrenByNodeId,
                [node.id]: children,
              },
              expandedIds: exp.expandedIds.includes(node.id)
                ? exp.expandedIds
                : [...exp.expandedIds, node.id],
              loadingIds: exp.loadingIds.filter((id) => id !== node.id),
            },
          },
        };
      });
    } catch (error) {
      set((state) => {
        const exp = state.explorers[connectionId] ?? createInitialExplorerState();
        return {
          explorers: {
            ...state.explorers,
            [connectionId]: {
              ...exp,
              loadingIds: exp.loadingIds.filter((id) => id !== node.id),
              error: getErrorMessage(error, `Não foi possível carregar os itens de ${node.name}.`),
            },
          },
        };
      });
    }
  },

  selectObject: async (connectionId, node) => {
    if (!isInspectableKind(node.kind)) return;

    const api = getBridge();
    if (!api) return;

    set((state) => {
      const exp = state.explorers[connectionId] ?? createInitialExplorerState();
      return {
        explorers: {
          ...state.explorers,
          [connectionId]: {
            ...exp,
            selectedNodeId: node.id,
            isLoadingDetails: true,
            detailsError: null,
          },
        },
      };
    });

    try {
      const details = await api.getObjectDetails({
        connectionId,
        kind: node.kind,
        name: node.name,
        schema: node.schema,
        parentObject: node.parentObject,
      });

      set((state) => {
        const exp = state.explorers[connectionId] ?? createInitialExplorerState();
        if (exp.selectedNodeId !== node.id) {
          return state;
        }
        return {
          explorers: {
            ...state.explorers,
            [connectionId]: {
              ...exp,
              selectedDetails: details,
              isLoadingDetails: false,
              detailsError: null,
            },
          },
        };
      });
    } catch (error) {
      set((state) => {
        const exp = state.explorers[connectionId] ?? createInitialExplorerState();
        if (exp.selectedNodeId !== node.id) {
          return state;
        }
        return {
          explorers: {
            ...state.explorers,
            [connectionId]: {
              ...exp,
              selectedDetails: null,
              isLoadingDetails: false,
              detailsError: getErrorMessage(
                error,
                `Não foi possível carregar os detalhes de ${node.name}.`,
              ),
            },
          },
        };
      });
    }
  },

  setSearchQuery: (connectionId, query) =>
    set((state) => {
      const exp = state.explorers[connectionId] ?? createInitialExplorerState();
      return {
        explorers: {
          ...state.explorers,
          [connectionId]: {
            ...exp,
            searchQuery: query,
          },
        },
      };
    }),

  clearConnection: (connectionId) =>
    set((state) => {
      if (!state.explorers[connectionId]) return state;
      const nextExplorers = { ...state.explorers };
      delete nextExplorers[connectionId];
      return { explorers: nextExplorers };
    }),
}));

/**
 * Filtra os nós mantendo aqueles cujo nome (ou de qualquer descendente já carregado) corresponde à busca.
 */
export function filterTreeNodes(
  nodes: DatabaseObjectNode[],
  childrenByNodeId: Record<string, DatabaseObjectNode[]>,
  query: string,
): DatabaseObjectNode[] {
  const term = query.trim().toLowerCase();
  if (!term) return nodes;

  const hasMatchingDescendant = (nodeId: string): boolean => {
    const children = childrenByNodeId[nodeId];
    if (!children || children.length === 0) return false;
    return children.some(
      (child) => child.name.toLowerCase().includes(term) || hasMatchingDescendant(child.id),
    );
  };

  return nodes.filter(
    (node) => node.name.toLowerCase().includes(term) || hasMatchingDescendant(node.id),
  );
}
