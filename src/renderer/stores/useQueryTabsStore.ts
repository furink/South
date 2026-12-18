import { create } from 'zustand';
import type { QueryExecutionResult } from '../../shared/database';
import { detectDestructiveSql, formatSql } from '../utils/sqlTools';
import { cleanErrorMessage } from '../utils/errorMessage';
import { useSettingsStore } from './useSettingsStore';

function getBridge() {
  if (typeof window === 'undefined' || !window.southApi) {
    return null;
  }
  return window.southApi;
}

export interface PendingQueryConfirmation {
  sql: string;
  reason: string;
}

export interface QueryTab {
  id: string;
  connectionId: string;
  title: string;
  sql: string;
  maxRows: number;
  isRunning: boolean;
  activeQueryId: string | null;
  result: QueryExecutionResult | null;
  error: string | null;
  pendingConfirmation: PendingQueryConfirmation | null;
}

interface QueryTabsState {
  tabs: QueryTab[];
  activeTabId: string | null;

  openNewTab: (connectionId: string, initialSql?: string, title?: string) => string;
  ensureTabForConnection: (connectionId: string) => string;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  updateTabSql: (tabId: string, sql: string) => void;
  setTabMaxRows: (tabId: string, maxRows: number) => void;
  formatTabSql: (tabId: string) => void;
  executeTabQuery: (
    tabId: string,
    options?: { selectedSql?: string; isProduction?: boolean; confirmed?: boolean },
  ) => Promise<void>;
  cancelTabQuery: (tabId: string) => Promise<void>;
  dismissConfirmation: (tabId: string) => void;
  closeTabsForConnection: (connectionId: string) => void;
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const useQueryTabsStore = create<QueryTabsState>((set, get) => ({
  tabs: [],
  activeTabId: null,

  openNewTab: (connectionId, initialSql = '', title) => {
    const existingForConn = get().tabs.filter((t) => t.connectionId === connectionId);
    const nextNumber = existingForConn.length + 1;
    const id = createId('tab');
    const defaultMaxRows = useSettingsStore.getState().settings.editor.defaultMaxRows;
    const newTab: QueryTab = {
      id,
      connectionId,
      title: title?.trim() || `Consulta ${nextNumber}`,
      sql: initialSql,
      maxRows: defaultMaxRows,
      isRunning: false,
      activeQueryId: null,
      result: null,
      error: null,
      pendingConfirmation: null,
    };

    set((state) => ({
      tabs: [...state.tabs, newTab],
      activeTabId: id,
    }));

    return id;
  },

  ensureTabForConnection: (connectionId) => {
    const { tabs, activeTabId, openNewTab } = get();
    const active = tabs.find((t) => t.id === activeTabId && t.connectionId === connectionId);
    if (active) return active.id;

    const firstForConn = tabs.find((t) => t.connectionId === connectionId);
    if (firstForConn) {
      set({ activeTabId: firstForConn.id });
      return firstForConn.id;
    }

    return openNewTab(connectionId);
  },

  closeTab: (tabId) => {
    const target = get().tabs.find((t) => t.id === tabId);
    if (target?.isRunning && target.activeQueryId) {
      const api = getBridge();
      if (api) {
        void api.cancelQuery(target.activeQueryId);
      }
    }

    set((state) => {
      const idx = state.tabs.findIndex((t) => t.id === tabId);
      if (idx === -1) return state;
      const closedTab = state.tabs[idx];
      const nextTabs = state.tabs.filter((t) => t.id !== tabId);

      let nextActiveId = state.activeTabId;
      if (state.activeTabId === tabId) {
        const sameConnectionTabs = nextTabs.filter(
          (t) => t.connectionId === closedTab.connectionId,
        );
        nextActiveId = sameConnectionTabs[sameConnectionTabs.length - 1]?.id ?? nextTabs[0]?.id ?? null;
      }

      return {
        tabs: nextTabs,
        activeTabId: nextActiveId,
      };
    });
  },

  setActiveTab: (tabId) => set({ activeTabId: tabId }),

  updateTabSql: (tabId, sql) =>
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === tabId ? { ...tab, sql, pendingConfirmation: null } : tab,
      ),
    })),

  setTabMaxRows: (tabId, maxRows) =>
    set((state) => ({
      tabs: state.tabs.map((tab) => (tab.id === tabId ? { ...tab, maxRows } : tab)),
    })),

  formatTabSql: (tabId) => {
    const formatterStyle = useSettingsStore.getState().settings.editor.formatterStyle;
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === tabId ? { ...tab, sql: formatSql(tab.sql, formatterStyle) } : tab,
      ),
    }));
  },

  executeTabQuery: async (tabId, options) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    if (!tab || tab.isRunning) return;

    const sqlToRun = (options?.selectedSql ?? tab.sql).trim();
    if (!sqlToRun) {
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === tabId
            ? { ...t, error: 'Digite ou selecione uma consulta SQL para executar.' }
            : t,
        ),
      }));
      return;
    }

    const guardPolicy = useSettingsStore.getState().settings.security.destructiveGuardPolicy;
    const shouldCheckDestructive =
      guardPolicy === 'all_environments' ||
      (guardPolicy === 'production_only' && Boolean(options?.isProduction));

    if (shouldCheckDestructive && !options?.confirmed) {
      const check = detectDestructiveSql(sqlToRun);
      if (check.isDestructive && check.reason) {
        set((state) => ({
          tabs: state.tabs.map((t) =>
            t.id === tabId
              ? {
                  ...t,
                  error: null,
                  pendingConfirmation: { sql: sqlToRun, reason: check.reason! },
                }
              : t,
          ),
        }));
        return;
      }
    }

    const api = getBridge();
    if (!api) {
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === tabId
            ? {
                ...t,
                error: 'Serviço de execução SQL indisponível fora do aplicativo desktop.',
                pendingConfirmation: null,
              }
            : t,
        ),
      }));
      return;
    }

    const queryId = createId('qry');
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId
          ? {
              ...t,
              isRunning: true,
              activeQueryId: queryId,
              error: null,
              pendingConfirmation: null,
            }
          : t,
      ),
    }));

    try {
      const result = await api.executeQuery({
        queryId,
        connectionId: tab.connectionId,
        sql: sqlToRun,
        maxRows: tab.maxRows,
      });

      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === tabId && t.activeQueryId === queryId
            ? {
                ...t,
                isRunning: false,
                activeQueryId: null,
                result,
                error: null,
              }
            : t,
        ),
      }));
    } catch (error) {
      const msg = cleanErrorMessage(error, 'Não foi possível executar a consulta SQL.');
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === tabId && t.activeQueryId === queryId
            ? {
                ...t,
                isRunning: false,
                activeQueryId: null,
                error: msg,
              }
            : t,
        ),
      }));
    }
  },

  cancelTabQuery: async (tabId) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    if (!tab?.isRunning || !tab.activeQueryId) return;

    const api = getBridge();
    if (!api) return;
    await api.cancelQuery(tab.activeQueryId).catch(() => false);
  },

  dismissConfirmation: (tabId) =>
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId ? { ...t, pendingConfirmation: null } : t,
      ),
    })),

  closeTabsForConnection: (connectionId) => {
    const api = getBridge();
    const running = get().tabs.filter((t) => t.connectionId === connectionId && t.isRunning);
    for (const tab of running) {
      if (api && tab.activeQueryId) {
        void api.cancelQuery(tab.activeQueryId);
      }
    }

    set((state) => {
      const nextTabs = state.tabs.filter((t) => t.connectionId !== connectionId);
      const activeStillExists = nextTabs.some((t) => t.id === state.activeTabId);
      return {
        tabs: nextTabs,
        activeTabId: activeStillExists ? state.activeTabId : (nextTabs[0]?.id ?? null),
      };
    });
  },
}));
