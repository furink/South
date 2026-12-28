import { create } from 'zustand';
import type {
  ColumnMetadata,
  ConnectionConfig,
  DatabaseObjectNode,
  DestructiveActionPolicy,
  QueryExecutionResult,
  QueryTab as SharedQueryTab,
  QueryTabDatabaseContext,
  QueryTabTransactionState,
  ScriptErrorMode,
  ScriptExecutionState,
  ScriptStepState,
  ScriptTransactionPolicy,
  TransactionIsolationLevel,
  TransactionLogEntry,
  TransactionMode,
} from '../../shared/database';
import type { ConnectionEnvironment, DatabaseEngine } from '../../shared/ipc';
import {
  buildTableColumnsCacheKey,
  classifySqlForTransaction,
  detectDestructiveSql,
  formatSql,
  sliceStatementsFromCursor,
  splitSqlScript,
  type AutocompleteItem,
  type DestructiveFinding,
  type DestructiveSeverity,
  type SqlFormatterOptions,
  type SqlFormatterStyle,
  type SqlScriptStatement,
} from '../utils/sqlTools';
import {
  createSqlHistoryStack,
  pushSqlHistoryEntry,
  redoSqlHistory,
  undoSqlHistory,
  type SqlHistoryEditKind,
  type SqlHistoryEntry,
  type SqlHistoryStack,
} from '../utils/sqlEditorHistory';
import type { SqlWorkspaceLayoutMode } from '../utils/panelLayout';
import { cleanErrorMessage } from '../utils/errorMessage';
import type { ConnectionExplorerState } from './useObjectExplorerStore';
import { useConnectionsStore } from './useConnectionsStore';
import {
  resolveDefaultTransactionMode,
  resolveEffectiveDestructivePolicy,
  useSettingsStore,
} from './useSettingsStore';

function getBridge() {
  if (typeof window === 'undefined' || !window.southApi) {
    return null;
  }
  return window.southApi;
}

export interface ExecuteTabQueryOptions {
  selectedSql?: string;
  environment?: ConnectionEnvironment;
  connectionPolicyOverride?: DestructiveActionPolicy;
  connectionName?: string;
  isProduction?: boolean;
  confirmed?: boolean;
}

export interface ExecuteTabScriptOptions {
  engine?: DatabaseEngine;
  errorMode?: ScriptErrorMode;
  transactionPolicy?: ScriptTransactionPolicy;
  startFromStepIndex?: number;
  cursorOffset?: number;
  environment?: ConnectionEnvironment;
  connectionPolicyOverride?: DestructiveActionPolicy;
  connectionName?: string;
  isProduction?: boolean;
  confirmed?: boolean;
}

const cancelledScriptTabs = new Set<string>();

export interface FindingEstimateResult {
  statementIndex: number;
  targetTable?: string;
  estimatedRows?: number;
  error?: string;
}

export interface PendingQueryEstimate {
  status: 'idle' | 'loading' | 'done' | 'error';
  totalEstimatedRows: number | null;
  items: FindingEstimateResult[];
  unavailableCount: number;
  errorMessage?: string;
}

export interface PendingQueryConfirmation {
  sql: string;
  reason: string;
  policy: Exclude<DestructiveActionPolicy, 'disabled'>;
  environment: ConnectionEnvironment;
  connectionName?: string;
  severity: DestructiveSeverity;
  findings: DestructiveFinding[];
  canEstimate: boolean;
  estimate: PendingQueryEstimate;
  scriptRequest?: ExecuteTabScriptOptions;
}

export type QueryTab = SharedQueryTab<PendingQueryConfirmation>;

export const MAX_TRANSACTION_LOG_ENTRIES = 500;

export function createInitialTransactionState(
  mode: TransactionMode = 'auto',
  isolationLevel: TransactionIsolationLevel = 'read_committed',
): QueryTabTransactionState {
  return {
    mode,
    isolationLevel,
    inTransaction: false,
    pendingCount: 0,
    transactionNumber: 0,
    isCommitting: false,
    isRollingBack: false,
    startedAt: null,
    log: [],
  };
}

export function canCommitTabTransaction(tab: Pick<QueryTab, 'isRunning' | 'transaction'> | null): boolean {
  if (!tab) return false;
  return (
    tab.transaction.inTransaction &&
    tab.transaction.pendingCount > 0 &&
    !tab.isRunning &&
    !tab.transaction.isCommitting &&
    !tab.transaction.isRollingBack
  );
}

export function canRollbackTabTransaction(
  tab: Pick<QueryTab, 'isRunning' | 'error' | 'transaction'> | null,
): boolean {
  if (!tab) return false;
  return (
    tab.transaction.inTransaction &&
    (tab.transaction.pendingCount > 0 || tab.error !== null) &&
    !tab.isRunning &&
    !tab.transaction.isCommitting &&
    !tab.transaction.isRollingBack
  );
}

export function hasTabPendingTransaction(tab: Pick<QueryTab, 'transaction'> | null): boolean {
  if (!tab) return false;
  return tab.transaction.inTransaction && tab.transaction.pendingCount > 0;
}

export interface TransactionLogFilterOptions {
  showAllQueries: boolean;
  showPreviousTransactions: boolean;
}

/**
 * Filtra entradas do Log de Transações conforme as opções selecionadas pelo usuário.
 */
export function filterTransactionLogEntries(
  tx: Pick<QueryTabTransactionState, 'inTransaction' | 'transactionNumber' | 'log'>,
  filters: TransactionLogFilterOptions,
): TransactionLogEntry[] {
  return tx.log.filter((entry) => {
    const isTxControl =
      entry.type === 'BEGIN' ||
      entry.type === 'COMMIT' ||
      entry.type === 'ROLLBACK' ||
      entry.type === 'ISOLATION';

    if (!filters.showAllQueries && !entry.isModifying && !isTxControl) {
      return false;
    }

    if (!filters.showPreviousTransactions) {
      if (tx.inTransaction) {
        return entry.transactionNumber === tx.transactionNumber;
      }
      // Sem transação ativa: exibe apenas consultas avulsas (auto-commit/leitura) se "Mostrar todas as consultas" estiver ativo.
      return filters.showAllQueries && entry.transactionNumber === 0;
    }

    return true;
  });
}

function appendLogEntries(
  existing: readonly TransactionLogEntry[],
  added: readonly TransactionLogEntry[],
): TransactionLogEntry[] {
  const combined = [...existing, ...added];
  if (combined.length <= MAX_TRANSACTION_LOG_ENTRIES) {
    return combined;
  }
  return combined.slice(combined.length - MAX_TRANSACTION_LOG_ENTRIES);
}

export function resolveDefaultTabContext(
  connection?: Pick<ConnectionConfig, 'engine' | 'database'> | null,
  override?: QueryTabDatabaseContext,
): QueryTabDatabaseContext {
  const overrideDb = override?.database?.trim();
  const overrideSchema = override?.schema?.trim();

  if (!connection) {
    return {
      ...(overrideDb ? { database: overrideDb } : {}),
      ...(overrideSchema ? { schema: overrideSchema } : {}),
    };
  }

  const connDb = connection.database.trim();
  if (connection.engine === 'postgresql') {
    return {
      database: overrideDb || connDb || 'postgres',
      schema: overrideSchema || 'public',
    };
  }

  if (connection.engine === 'mssql') {
    const db = overrideDb || connDb;
    return {
      ...(db ? { database: db } : {}),
      ...(overrideSchema ? { schema: overrideSchema } : {}),
    };
  }

  const mysqlDb = overrideDb || overrideSchema || connDb;
  return mysqlDb ? { database: mysqlDb } : {};
}

export function buildDatabaseScopeKey(connectionId: string, database?: string): string {
  return `${connectionId}::${database?.trim() ?? ''}`;
}

export function buildObjectScopeKey(
  connectionId: string,
  database?: string,
  schema?: string,
): string {
  return `${connectionId}::${database?.trim() ?? ''}::${schema?.trim() ?? ''}`;
}

export function resolveIntrospectionSchema(
  engine: DatabaseEngine,
  database?: string,
  schema?: string,
): string {
  if (engine === 'mysql') {
    return database?.trim() || schema?.trim() || '';
  }
  if (engine === 'postgresql') {
    return schema?.trim() || 'public';
  }
  return schema?.trim() || 'dbo';
}

export function buildTabAutocompleteItems(params: {
  connection: Pick<ConnectionConfig, 'id' | 'engine' | 'database'> | null;
  activeTab: Pick<QueryTab, 'database' | 'schema'> | null;
  explorer: ConnectionExplorerState | null;
  availableDatabases?: readonly string[];
  availableSchemas?: readonly string[];
  scopedObjects?: readonly AutocompleteItem[];
}): AutocompleteItem[] {
  const {
    connection,
    activeTab,
    explorer,
    availableDatabases = [],
    availableSchemas = [],
    scopedObjects = [],
  } = params;
  if (!connection) return [];

  const items: AutocompleteItem[] = [];
  const defaultConnDb =
    connection.database.trim() || (connection.engine === 'postgresql' ? 'postgres' : '');
  const activeDb = activeTab?.database?.trim() || defaultConnDb;

  for (const item of scopedObjects) {
    items.push(item);
  }

  for (const schemaName of availableSchemas) {
    items.push({
      label: schemaName,
      kind: 'schema',
      detail: connection.engine === 'mysql' ? 'Base de dados' : 'Esquema',
      database: connection.engine === 'mysql' ? schemaName : activeDb || undefined,
      schema: schemaName,
    });
  }

  if (connection.engine === 'mysql') {
    for (const dbName of availableDatabases) {
      items.push({
        label: dbName,
        kind: 'schema',
        detail: 'Base de dados',
        database: dbName,
        schema: dbName,
      });
    }
  }

  if (explorer) {
    const explorerMatchesActiveDb =
      connection.engine === 'mysql' ||
      !activeDb ||
      !defaultConnDb ||
      activeDb.toLowerCase() === defaultConnDb.toLowerCase();

    if (explorerMatchesActiveDb) {
      for (const node of explorer.rootNodes) {
        if (node.kind === 'schema') {
          items.push({
            label: node.name,
            kind: 'schema',
            detail: connection.engine === 'mysql' ? 'Base de dados' : 'Esquema',
            database: connection.engine === 'mysql' ? node.name : defaultConnDb || undefined,
            schema: node.name,
          });
        }
      }

      for (const children of Object.values(explorer.childrenByNodeId)) {
        for (const child of children) {
          if (child.kind === 'table' || child.kind === 'view' || child.kind === 'column') {
            const itemDb =
              connection.engine === 'mysql' ? child.schema : defaultConnDb || undefined;
            items.push({
              label: child.name,
              kind: child.kind,
              detail:
                child.kind === 'column'
                  ? child.detail || child.parentObject
                  : (child.schema ?? child.parentObject),
              database: itemDb,
              schema: child.schema,
              ...(child.kind === 'column' && child.parentObject
                ? {
                    table: child.parentObject,
                    columnMeta: {
                      dataType: (child.detail ?? '').split(' • ')[0] || 'coluna',
                      nullable: !(child.detail ?? '').includes('NOT NULL'),
                      isPrimaryKey: child.isPrimaryKey,
                      isForeignKey: child.isForeignKey,
                      tableName: child.parentObject,
                      schema: child.schema,
                      database: itemDb,
                    },
                  }
                : {}),
            });
          }
        }
      }

      if (explorer.selectedDetails) {
        const detailsSchema = explorer.selectedDetails.schema;
        const detailsDb =
          connection.engine === 'mysql' ? detailsSchema : defaultConnDb || undefined;
        for (const col of explorer.selectedDetails.columns) {
          items.push({
            label: col.name,
            kind: 'column',
            detail: col.dataType,
            database: detailsDb,
            schema: detailsSchema,
            table: explorer.selectedDetails.name,
            columnMeta: {
              dataType: col.dataType,
              nullable: col.nullable,
              defaultValue: col.defaultValue,
              isPrimaryKey: col.isPrimaryKey,
              isForeignKey: col.isForeignKey,
              foreignKeyTarget: col.foreignKeyTarget,
              tableName: explorer.selectedDetails.name,
              schema: detailsSchema,
              database: detailsDb,
            },
          });
        }
      }
    }
  }

  return items;
}

export interface UpdateTabSqlMeta {
  selectionStart?: number;
  selectionEnd?: number;
  kind?: SqlHistoryEditKind;
  label?: string;
}

interface QueryTabsState {
  tabs: QueryTab[];
  activeTabId: string | null;
  historyByTabId: Record<string, SqlHistoryStack>;
  layoutOverrideByTabId: Record<string, SqlWorkspaceLayoutMode>;
  databasesByConnection: Record<string, string[]>;
  loadingDatabasesByConnection: Record<string, boolean>;
  databaseListErrorByConnection: Record<string, string | null>;
  schemasByScope: Record<string, string[]>;
  loadingSchemasByScope: Record<string, boolean>;
  objectsByScope: Record<string, AutocompleteItem[]>;
  loadingObjectsByScope: Record<string, boolean>;
  columnsByTableKey: Record<string, ColumnMetadata[]>;
  loadingColumnsByTableKey: Record<string, boolean>;

  openNewTab: (
    connectionId: string,
    initialSql?: string,
    title?: string,
    initialContext?: QueryTabDatabaseContext,
  ) => string;
  ensureTabForConnection: (
    connectionId: string,
    initialContext?: QueryTabDatabaseContext,
  ) => string;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  updateTabSql: (tabId: string, sql: string, meta?: UpdateTabSqlMeta) => void;
  undoTabSql: (tabId: string) => SqlHistoryEntry | null;
  redoTabSql: (tabId: string) => SqlHistoryEntry | null;
  setTabLayoutMode: (tabId: string, mode: SqlWorkspaceLayoutMode) => void;
  setTabMaxRows: (tabId: string, maxRows: number) => void;
  setTabDatabaseContext: (tabId: string, context: QueryTabDatabaseContext) => void;
  loadConnectionDatabases: (connectionId: string, force?: boolean) => Promise<string[]>;
  loadDatabaseSchemas: (
    connectionId: string,
    database?: string,
    force?: boolean,
  ) => Promise<string[]>;
  loadScopeAutocompleteObjects: (
    connectionId: string,
    engine: DatabaseEngine,
    database?: string,
    schema?: string,
  ) => Promise<AutocompleteItem[]>;
  loadTableColumnsForAutocomplete: (params: {
    connectionId: string;
    engine: DatabaseEngine;
    database?: string;
    schema?: string;
    table: string;
    force?: boolean;
  }) => Promise<ColumnMetadata[]>;
  clearAutocompleteColumnsCache: (connectionId?: string) => void;
  formatTabSql: (tabId: string, styleOrOptions?: SqlFormatterStyle | SqlFormatterOptions) => void;
  executeTabQuery: (tabId: string, options?: ExecuteTabQueryOptions) => Promise<void>;
  executeTabScript: (tabId: string, options?: ExecuteTabScriptOptions) => Promise<void>;
  selectScriptStepResult: (tabId: string, stepIndex: number) => void;
  clearScriptExecution: (tabId: string) => void;
  estimateAffectedRows: (tabId: string) => Promise<void>;
  cancelTabQuery: (tabId: string) => Promise<void>;
  dismissConfirmation: (tabId: string) => void;
  closeTabsForConnection: (connectionId: string) => void;
  setTabTransactionMode: (tabId: string, mode: TransactionMode) => Promise<void>;
  setTabIsolationLevel: (tabId: string, level: TransactionIsolationLevel) => Promise<void>;
  beginTabTransaction: (tabId: string) => Promise<boolean>;
  commitTabTransaction: (tabId: string) => Promise<boolean>;
  rollbackTabTransaction: (tabId: string) => Promise<boolean>;
  clearTabTransactionLog: (tabId: string) => void;
}

function extractRowCountFromResult(result: QueryExecutionResult): number | null {
  const firstRow = result.rows?.[0];
  if (!firstRow) return null;
  const firstValue = Object.values(firstRow)[0];
  if (typeof firstValue === 'number' && Number.isFinite(firstValue)) {
    return firstValue;
  }
  if (typeof firstValue === 'bigint') {
    return Number(firstValue);
  }
  if (typeof firstValue === 'string' && firstValue.trim() !== '') {
    const parsed = Number(firstValue.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const inFlightColumnRequests = new Map<string, Promise<ColumnMetadata[]>>();

export const useQueryTabsStore = create<QueryTabsState>((set, get) => ({
  tabs: [],
  activeTabId: null,
  historyByTabId: {},
  layoutOverrideByTabId: {},
  databasesByConnection: {},
  loadingDatabasesByConnection: {},
  databaseListErrorByConnection: {},
  schemasByScope: {},
  loadingSchemasByScope: {},
  objectsByScope: {},
  loadingObjectsByScope: {},
  columnsByTableKey: {},
  loadingColumnsByTableKey: {},

  openNewTab: (connectionId, initialSql = '', title, initialContext) => {
    const existingForConn = get().tabs.filter((t) => t.connectionId === connectionId);
    const nextNumber = existingForConn.length + 1;
    const id = createId('tab');
    const defaultMaxRows = useSettingsStore.getState().settings.editor.defaultMaxRows;
    const securitySettings = useSettingsStore.getState().settings.security;
    const connection = useConnectionsStore
      .getState()
      .connections.find((c) => c.id === connectionId);
    const resolvedContext = resolveDefaultTabContext(connection, initialContext);
    const defaultTxMode = resolveDefaultTransactionMode(
      connection?.environment ?? 'development',
      securitySettings.transactionModes,
    );
    const newTab: QueryTab = {
      id,
      connectionId,
      title: title?.trim() || `Consulta ${nextNumber}`,
      sql: initialSql,
      ...(resolvedContext.database ? { database: resolvedContext.database } : {}),
      ...(resolvedContext.schema ? { schema: resolvedContext.schema } : {}),
      maxRows: defaultMaxRows,
      isRunning: false,
      activeQueryId: null,
      result: null,
      error: null,
      pendingConfirmation: null,
      transaction: createInitialTransactionState(
        defaultTxMode,
        securitySettings.defaultIsolationLevel,
      ),
    };

    set((state) => ({
      tabs: [...state.tabs, newTab],
      activeTabId: id,
      historyByTabId: {
        ...state.historyByTabId,
        [id]: createSqlHistoryStack(initialSql),
      },
    }));

    return id;
  },

  ensureTabForConnection: (connectionId, initialContext) => {
    const { tabs, activeTabId, openNewTab } = get();
    const active = tabs.find((t) => t.id === activeTabId && t.connectionId === connectionId);
    if (active) return active.id;

    const firstForConn = tabs.find((t) => t.connectionId === connectionId);
    if (firstForConn) {
      set({ activeTabId: firstForConn.id });
      return firstForConn.id;
    }

    return openNewTab(connectionId, '', undefined, initialContext);
  },

  closeTab: (tabId) => {
    const target = get().tabs.find((t) => t.id === tabId);
    const api = getBridge();
    if (target?.isRunning && target.activeQueryId && api) {
      void api.cancelQuery(target.activeQueryId);
    }
    if (target?.transaction.inTransaction && api && typeof api.releaseTabSession === 'function') {
      void api.releaseTabSession(target.connectionId, target.id).catch(() => undefined);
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

      const nextHistoryByTabId = { ...state.historyByTabId };
      delete nextHistoryByTabId[tabId];
      const nextLayoutOverrideByTabId = { ...state.layoutOverrideByTabId };
      delete nextLayoutOverrideByTabId[tabId];

      return {
        tabs: nextTabs,
        activeTabId: nextActiveId,
        historyByTabId: nextHistoryByTabId,
        layoutOverrideByTabId: nextLayoutOverrideByTabId,
      };
    });
  },

  setActiveTab: (tabId) => set({ activeTabId: tabId }),

  updateTabSql: (tabId, sql, meta) =>
    set((state) => {
      const targetTab = state.tabs.find((tab) => tab.id === tabId);
      if (!targetTab) return state;
      const baseHistory =
        state.historyByTabId[tabId] ?? createSqlHistoryStack(targetTab.sql);
      const nextHistory = pushSqlHistoryEntry(
        baseHistory,
        {
          sql,
          selectionStart: meta?.selectionStart,
          selectionEnd: meta?.selectionEnd,
          label: meta?.label,
        },
        { kind: meta?.kind, label: meta?.label },
      );

      return {
        tabs: state.tabs.map((tab) =>
          tab.id === tabId ? { ...tab, sql, pendingConfirmation: null } : tab,
        ),
        historyByTabId: {
          ...state.historyByTabId,
          [tabId]: nextHistory,
        },
      };
    }),

  undoTabSql: (tabId) => {
    const state = get();
    const targetTab = state.tabs.find((t) => t.id === tabId);
    if (!targetTab) return null;
    const currentHistory = state.historyByTabId[tabId];
    if (!currentHistory) return null;

    const { stack: nextHistory, entry } = undoSqlHistory(currentHistory);
    if (!entry) return null;

    set((prev) => ({
      tabs: prev.tabs.map((tab) =>
        tab.id === tabId ? { ...tab, sql: entry.sql, pendingConfirmation: null } : tab,
      ),
      historyByTabId: {
        ...prev.historyByTabId,
        [tabId]: nextHistory,
      },
    }));
    return entry;
  },

  redoTabSql: (tabId) => {
    const state = get();
    const targetTab = state.tabs.find((t) => t.id === tabId);
    if (!targetTab) return null;
    const currentHistory = state.historyByTabId[tabId];
    if (!currentHistory) return null;

    const { stack: nextHistory, entry } = redoSqlHistory(currentHistory);
    if (!entry) return null;

    set((prev) => ({
      tabs: prev.tabs.map((tab) =>
        tab.id === tabId ? { ...tab, sql: entry.sql, pendingConfirmation: null } : tab,
      ),
      historyByTabId: {
        ...prev.historyByTabId,
        [tabId]: nextHistory,
      },
    }));
    return entry;
  },

  setTabLayoutMode: (tabId, mode) =>
    set((state) => ({
      layoutOverrideByTabId: {
        ...state.layoutOverrideByTabId,
        [tabId]: mode,
      },
    })),

  setTabMaxRows: (tabId, maxRows) =>
    set((state) => ({
      tabs: state.tabs.map((tab) => (tab.id === tabId ? { ...tab, maxRows } : tab)),
    })),

  setTabDatabaseContext: (tabId, context) =>
    set((state) => {
      const target = state.tabs.find((t) => t.id === tabId);
      if (!target || target.isRunning || target.transaction.inTransaction) return state;

      const connection = useConnectionsStore
        .getState()
        .connections.find((c) => c.id === target.connectionId);

      const hasDatabaseKey = Object.prototype.hasOwnProperty.call(context, 'database');
      const hasSchemaKey = Object.prototype.hasOwnProperty.call(context, 'schema');

      const nextDatabase = hasDatabaseKey
        ? context.database?.trim() || undefined
        : target.database;

      let nextSchema = hasSchemaKey ? context.schema?.trim() || undefined : target.schema;
      if (!hasSchemaKey && connection?.engine === 'postgresql' && nextDatabase !== target.database) {
        nextSchema = 'public';
      }
      if (connection?.engine === 'mysql') {
        nextSchema = undefined;
      }

      return {
        tabs: state.tabs.map((tab) =>
          tab.id === tabId
            ? {
                ...tab,
                database: nextDatabase,
                schema: nextSchema,
                pendingConfirmation: null,
              }
            : tab,
        ),
      };
    }),

  loadConnectionDatabases: async (connectionId, force = false) => {
    const api = getBridge();
    if (!api) return [];

    const existing = get().databasesByConnection[connectionId];
    const isLoading = get().loadingDatabasesByConnection[connectionId];
    if (!force && (isLoading || (existing && existing.length > 0))) {
      return existing ?? [];
    }

    set((state) => ({
      loadingDatabasesByConnection: {
        ...state.loadingDatabasesByConnection,
        [connectionId]: true,
      },
      databaseListErrorByConnection: {
        ...state.databaseListErrorByConnection,
        [connectionId]: null,
      },
    }));

    try {
      const connection = useConnectionsStore
        .getState()
        .connections.find((c) => c.id === connectionId);

      let fetched: string[] = [];
      if (typeof api.listSessionDatabases === 'function') {
        fetched = await api.listSessionDatabases(connectionId);
      } else if (connection && typeof api.listDatabases === 'function') {
        fetched = await api.listDatabases({
          id: connection.id,
          engine: connection.engine,
          host: connection.host,
          port: connection.port,
          database: connection.database,
          username: connection.username,
          ssl: connection.ssl,
          ssh: connection.ssh,
        });
      }

      const merged = new Set<string>();
      for (const name of fetched) {
        const trimmed = name.trim();
        if (trimmed) merged.add(trimmed);
      }
      if (connection?.database.trim()) {
        merged.add(connection.database.trim());
      }
      for (const tab of get().tabs) {
        if (tab.connectionId === connectionId && tab.database?.trim()) {
          merged.add(tab.database.trim());
        }
      }

      const sorted = Array.from(merged).sort((a, b) => a.localeCompare(b));
      set((state) => ({
        databasesByConnection: {
          ...state.databasesByConnection,
          [connectionId]: sorted,
        },
        loadingDatabasesByConnection: {
          ...state.loadingDatabasesByConnection,
          [connectionId]: false,
        },
        databaseListErrorByConnection: {
          ...state.databaseListErrorByConnection,
          [connectionId]: null,
        },
      }));
      return sorted;
    } catch (error) {
      const message = cleanErrorMessage(
        error,
        'Não foi possível carregar as bases de dados disponíveis.',
      );
      set((state) => ({
        loadingDatabasesByConnection: {
          ...state.loadingDatabasesByConnection,
          [connectionId]: false,
        },
        databaseListErrorByConnection: {
          ...state.databaseListErrorByConnection,
          [connectionId]: message,
        },
      }));
      return [];
    }
  },

  loadDatabaseSchemas: async (connectionId, database, force = false) => {
    const api = getBridge();
    if (!api || typeof api.listObjects !== 'function') return [];

    const scopeKey = buildDatabaseScopeKey(connectionId, database);
    const existing = get().schemasByScope[scopeKey];
    const isLoading = get().loadingSchemasByScope[scopeKey];
    if (!force && (isLoading || (existing && existing.length > 0))) {
      return existing ?? [];
    }

    set((state) => ({
      loadingSchemasByScope: {
        ...state.loadingSchemasByScope,
        [scopeKey]: true,
      },
    }));

    try {
      const targetDatabase = database?.trim();
      const nodes = await api.listObjects({
        connectionId,
        ...(targetDatabase ? { database: targetDatabase } : {}),
      });

      const schemas = Array.from(
        new Set(
          nodes
            .filter((node) => node.kind === 'schema')
            .map((node) => node.name.trim())
            .filter(Boolean),
        ),
      );

      set((state) => ({
        schemasByScope: {
          ...state.schemasByScope,
          [scopeKey]: schemas,
        },
        loadingSchemasByScope: {
          ...state.loadingSchemasByScope,
          [scopeKey]: false,
        },
      }));
      return schemas;
    } catch {
      set((state) => ({
        loadingSchemasByScope: {
          ...state.loadingSchemasByScope,
          [scopeKey]: false,
        },
      }));
      return [];
    }
  },

  loadScopeAutocompleteObjects: async (connectionId, engine, database, schema) => {
    const api = getBridge();
    if (!api || typeof api.listObjects !== 'function') return [];

    const targetSchema = resolveIntrospectionSchema(engine, database, schema);
    if (!targetSchema) return [];

    const effectiveDb = engine === 'mysql' ? targetSchema : database?.trim() || '';
    const scopeKey = buildObjectScopeKey(connectionId, effectiveDb, targetSchema);
    const existing = get().objectsByScope[scopeKey];
    const isLoading = get().loadingObjectsByScope[scopeKey];
    if (isLoading || existing !== undefined) {
      return existing ?? [];
    }

    set((state) => ({
      loadingObjectsByScope: {
        ...state.loadingObjectsByScope,
        [scopeKey]: true,
      },
    }));

    try {
      const dbParam = engine === 'mysql' ? undefined : effectiveDb || undefined;
      const [tableNodes, viewNodes] = await Promise.all([
        api
          .listObjects({
            connectionId,
            ...(dbParam ? { database: dbParam } : {}),
            parent: {
              kind: 'folder',
              name: 'Tabelas',
              schema: targetSchema,
              folderCategory: 'tables',
            },
          })
          .catch((): DatabaseObjectNode[] => []),
        api
          .listObjects({
            connectionId,
            ...(dbParam ? { database: dbParam } : {}),
            parent: {
              kind: 'folder',
              name: 'Views',
              schema: targetSchema,
              folderCategory: 'views',
            },
          })
          .catch((): DatabaseObjectNode[] => []),
      ]);

      const items: AutocompleteItem[] = [];
      for (const node of [...tableNodes, ...viewNodes]) {
        if (node.kind === 'table' || node.kind === 'view') {
          items.push({
            label: node.name,
            kind: node.kind,
            detail: targetSchema,
            database: effectiveDb || undefined,
            schema: targetSchema,
          });
        }
      }

      set((state) => ({
        objectsByScope: {
          ...state.objectsByScope,
          [scopeKey]: items,
        },
        loadingObjectsByScope: {
          ...state.loadingObjectsByScope,
          [scopeKey]: false,
        },
      }));
      return items;
    } catch {
      set((state) => ({
        loadingObjectsByScope: {
          ...state.loadingObjectsByScope,
          [scopeKey]: false,
        },
      }));
      return [];
    }
  },

  loadTableColumnsForAutocomplete: async ({
    connectionId,
    engine,
    database,
    schema,
    table,
    force = false,
  }) => {
    const api = getBridge();
    const cleanTable = table.trim();
    if (!api || !cleanTable) return [];

    const targetSchema = resolveIntrospectionSchema(engine, database, schema);
    const effectiveDb = engine === 'mysql' ? targetSchema : database?.trim() || '';
    const cacheKey = buildTableColumnsCacheKey({
      connectionId,
      database: effectiveDb,
      schema: targetSchema,
      table: cleanTable,
    });

    const existing = get().columnsByTableKey[cacheKey];
    if (!force && existing !== undefined) {
      return existing;
    }

    const inFlight = inFlightColumnRequests.get(cacheKey);
    if (!force && inFlight) {
      return inFlight;
    }

    set((state) => ({
      loadingColumnsByTableKey: {
        ...state.loadingColumnsByTableKey,
        [cacheKey]: true,
      },
    }));

    const requestPromise = (async (): Promise<ColumnMetadata[]> => {
      try {
        const dbParam = engine === 'mysql' ? undefined : effectiveDb || undefined;
        let columns: ColumnMetadata[] = [];

        if (typeof api.getTableColumns === 'function') {
          columns = await api.getTableColumns({
            connectionId,
            table: cleanTable,
            ...(targetSchema ? { schema: targetSchema } : {}),
            ...(dbParam ? { database: dbParam } : {}),
          });
        } else if (typeof api.getObjectDetails === 'function') {
          const details = await api.getObjectDetails({
            connectionId,
            kind: 'table',
            name: cleanTable,
            ...(targetSchema ? { schema: targetSchema } : {}),
            ...(dbParam ? { database: dbParam } : {}),
          });
          columns = details.columns;
        }

        set((state) => {
          const nextLoading = { ...state.loadingColumnsByTableKey };
          delete nextLoading[cacheKey];
          return {
            columnsByTableKey: {
              ...state.columnsByTableKey,
              [cacheKey]: columns,
            },
            loadingColumnsByTableKey: nextLoading,
          };
        });
        return columns;
      } catch {
        set((state) => {
          const nextLoading = { ...state.loadingColumnsByTableKey };
          delete nextLoading[cacheKey];
          return {
            loadingColumnsByTableKey: nextLoading,
          };
        });
        return [];
      } finally {
        inFlightColumnRequests.delete(cacheKey);
      }
    })();

    inFlightColumnRequests.set(cacheKey, requestPromise);
    return requestPromise;
  },

  clearAutocompleteColumnsCache: (connectionId) => {
    if (!connectionId) {
      inFlightColumnRequests.clear();
      set({ columnsByTableKey: {}, loadingColumnsByTableKey: {} });
      return;
    }
    const prefix = `${connectionId}::`;
    for (const key of Array.from(inFlightColumnRequests.keys())) {
      if (key.startsWith(prefix)) {
        inFlightColumnRequests.delete(key);
      }
    }
    set((state) => {
      const nextCols: Record<string, ColumnMetadata[]> = {};
      for (const [k, v] of Object.entries(state.columnsByTableKey)) {
        if (!k.startsWith(prefix)) nextCols[k] = v;
      }
      const nextLoading: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(state.loadingColumnsByTableKey)) {
        if (!k.startsWith(prefix)) nextLoading[k] = v;
      }
      return {
        columnsByTableKey: nextCols,
        loadingColumnsByTableKey: nextLoading,
      };
    });
  },

  formatTabSql: (tabId, styleOrOptions) => {
    const resolvedStyleOrOptions =
      styleOrOptions ?? useSettingsStore.getState().settings.editor.formatterStyle;
    set((state) => {
      const targetTab = state.tabs.find((t) => t.id === tabId);
      if (!targetTab) return state;
      const formatted = formatSql(targetTab.sql, resolvedStyleOrOptions);
      if (formatted === targetTab.sql) return state;

      const baseHistory =
        state.historyByTabId[tabId] ?? createSqlHistoryStack(targetTab.sql);
      const nextHistory = pushSqlHistoryEntry(
        baseHistory,
        {
          sql: formatted,
          selectionStart: formatted.length,
          selectionEnd: formatted.length,
          label: 'formatação',
        },
        { kind: 'format', label: 'formatação' },
      );

      return {
        tabs: state.tabs.map((tab) =>
          tab.id === tabId ? { ...tab, sql: formatted, pendingConfirmation: null } : tab,
        ),
        historyByTabId: {
          ...state.historyByTabId,
          [tabId]: nextHistory,
        },
      };
    });
  },

  executeTabQuery: async (tabId, options) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    if (!tab || tab.isRunning || tab.transaction.isCommitting || tab.transaction.isRollingBack) {
      return;
    }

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

    const classification = classifySqlForTransaction(sqlToRun);

    // Sincroniza comandos SQL explícitos de controle de transação com a sessão dedicada da aba
    if (classification.controlCommand === 'commit' && tab.transaction.inTransaction) {
      const ok = await get().commitTabTransaction(tabId);
      if (ok) {
        set((state) => ({
          tabs: state.tabs.map((t) =>
            t.id === tabId
              ? {
                  ...t,
                  result: {
                    columns: [],
                    rows: [],
                    rowCount: 0,
                    executionTimeMs: 0,
                    truncated: false,
                    message: 'Transação confirmada com sucesso.',
                  },
                }
              : t,
          ),
        }));
      }
      return;
    }

    if (classification.controlCommand === 'rollback' && tab.transaction.inTransaction) {
      const ok = await get().rollbackTabTransaction(tabId);
      if (ok) {
        set((state) => ({
          tabs: state.tabs.map((t) =>
            t.id === tabId
              ? {
                  ...t,
                  result: {
                    columns: [],
                    rows: [],
                    rowCount: 0,
                    executionTimeMs: 0,
                    truncated: false,
                    message: 'Transação revertida com sucesso.',
                  },
                }
              : t,
          ),
        }));
      }
      return;
    }

    if (classification.controlCommand === 'begin' && !tab.transaction.inTransaction) {
      const ok = await get().beginTabTransaction(tabId);
      if (ok) {
        set((state) => ({
          tabs: state.tabs.map((t) =>
            t.id === tabId
              ? {
                  ...t,
                  result: {
                    columns: [],
                    rows: [],
                    rowCount: 0,
                    executionTimeMs: 0,
                    truncated: false,
                    message: 'Transação iniciada com sucesso.',
                  },
                }
              : t,
          ),
        }));
      }
      return;
    }

    const environment: ConnectionEnvironment =
      options?.environment ?? (options?.isProduction ? 'production' : 'development');
    const policies = useSettingsStore.getState().settings.security.destructivePolicies;
    const effectivePolicy = resolveEffectiveDestructivePolicy(
      environment,
      policies,
      options?.connectionPolicyOverride,
    );

    if (effectivePolicy !== 'disabled') {
      const check = detectDestructiveSql(sqlToRun);
      if (check.isDestructive && check.reason && (effectivePolicy === 'block' || !options?.confirmed)) {
        const canEstimate = check.findings.some((finding) => Boolean(finding.estimateSql));
        const unavailableCount = check.findings.filter((finding) => !finding.estimateSql).length;

        set((state) => ({
          tabs: state.tabs.map((t) =>
            t.id === tabId
              ? {
                  ...t,
                  error: null,
                  pendingConfirmation: {
                    sql: sqlToRun,
                    reason: check.reason!,
                    policy: effectivePolicy,
                    environment,
                    connectionName: options?.connectionName,
                    severity: check.severity ?? 'high',
                    findings: check.findings,
                    canEstimate,
                    estimate: {
                      status: 'idle',
                      totalEstimatedRows: null,
                      items: [],
                      unavailableCount,
                    },
                  },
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

    const currentTx = tab.transaction;
    const shouldUseTransaction =
      currentTx.inTransaction ||
      currentTx.mode === 'manual' ||
      (currentTx.mode === 'smart' && classification.requiresTransactionInSmartMode);
    const willStartNewTransaction = shouldUseTransaction && !currentTx.inTransaction;

    const queryId = createId('qry');
    const startedAtIso = new Date().toISOString();
    const startedAtMs = Date.now();

    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId
          ? {
              ...t,
              isRunning: true,
              activeQueryId: queryId,
              error: null,
              pendingConfirmation: null,
              scriptExecution: null,
            }
          : t,
      ),
    }));

    try {
      const result = await api.executeQuery({
        queryId,
        connectionId: tab.connectionId,
        tabId: tab.id,
        sql: sqlToRun,
        maxRows: tab.maxRows,
        ...(shouldUseTransaction
          ? {
              useTransaction: true,
              isolationLevel: currentTx.isolationLevel,
            }
          : {}),
        ...(tab.database ? { database: tab.database } : {}),
        ...(tab.schema ? { schema: tab.schema } : {}),
      });

      set((state) => ({
        tabs: state.tabs.map((t) => {
          if (t.id !== tabId || t.activeQueryId !== queryId) return t;

          const tx = t.transaction;
          const nextTxNumber = willStartNewTransaction
            ? tx.transactionNumber + 1
            : shouldUseTransaction
              ? Math.max(1, tx.transactionNumber)
              : 0;
          const incrementsPending =
            shouldUseTransaction && (tx.mode === 'manual' || classification.isWriteOperation);

          const addedEntries: TransactionLogEntry[] = [];
          if (willStartNewTransaction) {
            addedEntries.push({
              id: createId('txlog'),
              transactionNumber: nextTxNumber,
              timestamp: startedAtIso,
              type: 'BEGIN',
              sql: 'Início de transação',
              durationMs: 0,
              status: 'success',
              resultMessage: 'Transação aberta',
              isModifying: false,
            });
          }

          const resultSummary =
            result.message ??
            (result.affectedRows !== undefined
              ? `${result.affectedRows} ${result.affectedRows === 1 ? 'linha afetada' : 'linhas afetadas'}`
              : `${result.rowCount} ${result.rowCount === 1 ? 'registro retornado' : 'registros retornados'}`);

          addedEntries.push({
            id: createId('txlog'),
            transactionNumber: nextTxNumber,
            timestamp: new Date().toISOString(),
            type: classification.entryType,
            sql: sqlToRun,
            durationMs: result.executionTimeMs,
            ...(result.affectedRows !== undefined ? { affectedRows: result.affectedRows } : {}),
            ...(result.columns.length > 0 ? { rowCount: result.rowCount } : {}),
            status: 'success',
            resultMessage: resultSummary,
            isModifying: classification.isWriteOperation,
          });

          return {
            ...t,
            isRunning: false,
            activeQueryId: null,
            result,
            error: null,
            transaction: {
              ...tx,
              inTransaction: shouldUseTransaction ? true : tx.inTransaction,
              transactionNumber: shouldUseTransaction ? nextTxNumber : tx.transactionNumber,
              pendingCount: incrementsPending ? tx.pendingCount + 1 : tx.pendingCount,
              startedAt: willStartNewTransaction ? startedAtIso : tx.startedAt,
              log: appendLogEntries(tx.log, addedEntries),
            },
          };
        }),
      }));
    } catch (error) {
      const msg = cleanErrorMessage(error, 'Não foi possível executar a consulta SQL.');
      const durationMs = Date.now() - startedAtMs;
      const isCancelled = msg.toLowerCase().includes('cancelada');

      set((state) => ({
        tabs: state.tabs.map((t) => {
          if (t.id !== tabId || t.activeQueryId !== queryId) return t;

          const tx = t.transaction;
          const nextTxNumber = willStartNewTransaction
            ? tx.transactionNumber + 1
            : shouldUseTransaction
              ? Math.max(1, tx.transactionNumber)
              : 0;

          const addedEntries: TransactionLogEntry[] = [];
          if (willStartNewTransaction) {
            addedEntries.push({
              id: createId('txlog'),
              transactionNumber: nextTxNumber,
              timestamp: startedAtIso,
              type: 'BEGIN',
              sql: 'Início de transação',
              durationMs: 0,
              status: 'success',
              resultMessage: 'Transação aberta',
              isModifying: false,
            });
          }

          addedEntries.push({
            id: createId('txlog'),
            transactionNumber: nextTxNumber,
            timestamp: new Date().toISOString(),
            type: classification.entryType,
            sql: sqlToRun,
            durationMs,
            status: isCancelled ? 'cancelled' : 'error',
            resultMessage: msg,
            isModifying: classification.isWriteOperation,
          });

          return {
            ...t,
            isRunning: false,
            activeQueryId: null,
            error: msg,
            transaction: {
              ...tx,
              inTransaction: shouldUseTransaction ? true : tx.inTransaction,
              transactionNumber: shouldUseTransaction ? nextTxNumber : tx.transactionNumber,
              startedAt: willStartNewTransaction ? startedAtIso : tx.startedAt,
              log: appendLogEntries(tx.log, addedEntries),
            },
          };
        }),
      }));
    }
  },

  executeTabScript: async (tabId, options) => {
    const initialTab = get().tabs.find((t) => t.id === tabId);
    if (
      !initialTab ||
      initialTab.isRunning ||
      initialTab.transaction.isCommitting ||
      initialTab.transaction.isRollingBack
    ) {
      return;
    }

    const allStatements = splitSqlScript(initialTab.sql, options?.engine);
    if (allStatements.length === 0) {
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === tabId
            ? { ...t, error: 'Digite uma ou mais instruções SQL para executar em modo script.' }
            : t,
        ),
      }));
      return;
    }

    let targetStatements: SqlScriptStatement[] = allStatements;
    if (options?.cursorOffset !== undefined) {
      targetStatements = sliceStatementsFromCursor(allStatements, options.cursorOffset);
    } else if (options?.startFromStepIndex !== undefined) {
      targetStatements = allStatements.filter((s) => s.index >= options.startFromStepIndex!);
    }

    if (targetStatements.length === 0) {
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === tabId
            ? { ...t, error: 'Nenhuma instrução SQL encontrada a partir do ponto selecionado.' }
            : t,
        ),
      }));
      return;
    }

    const environment: ConnectionEnvironment =
      options?.environment ?? (options?.isProduction ? 'production' : 'development');
    const policies = useSettingsStore.getState().settings.security.destructivePolicies;
    const effectivePolicy = resolveEffectiveDestructivePolicy(
      environment,
      policies,
      options?.connectionPolicyOverride,
    );

    const combinedSql = targetStatements.map((s) => s.sql).join(';\n');
    if (effectivePolicy !== 'disabled') {
      const check = detectDestructiveSql(combinedSql);
      if (check.isDestructive && check.reason && (effectivePolicy === 'block' || !options?.confirmed)) {
        const canEstimate = check.findings.some((finding) => Boolean(finding.estimateSql));
        const unavailableCount = check.findings.filter((finding) => !finding.estimateSql).length;

        set((state) => ({
          tabs: state.tabs.map((t) =>
            t.id === tabId
              ? {
                  ...t,
                  error: null,
                  pendingConfirmation: {
                    sql: combinedSql,
                    reason: check.reason!,
                    policy: effectivePolicy,
                    environment,
                    connectionName: options?.connectionName,
                    severity: check.severity ?? 'high',
                    findings: check.findings,
                    canEstimate,
                    estimate: {
                      status: 'idle',
                      totalEstimatedRows: null,
                      items: [],
                      unavailableCount,
                    },
                    scriptRequest: { ...options },
                  },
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

    const errorMode: ScriptErrorMode = options?.errorMode ?? 'stop-on-error';
    const transactionPolicy: ScriptTransactionPolicy = options?.transactionPolicy ?? 'default';

    // Para modos transacionais automáticos, abre transação antes do loop quando ainda não há uma ativa
    const needsAutoTx = transactionPolicy === 'all-or-nothing' || transactionPolicy === 'dry-run';
    let autoStartedTx = false;
    if (needsAutoTx && !initialTab.transaction.inTransaction) {
      const started = await get().beginTabTransaction(tabId);
      if (!started) {
        return;
      }
      autoStartedTx = true;
    }

    cancelledScriptTabs.delete(tabId);

    const startedAtMs = Date.now();
    const initialSteps: ScriptStepState[] = targetStatements.map((stmt) => ({
      index: stmt.index,
      sql: stmt.sql,
      commandPreview: stmt.commandPreview,
      startOffset: stmt.startOffset,
      endOffset: stmt.endOffset,
      startLine: stmt.startLine,
      endLine: stmt.endLine,
      status: 'pending',
      ...(stmt.useDatabaseTarget ? { useDatabaseTarget: stmt.useDatabaseTarget } : {}),
    }));

    const initialScriptState: ScriptExecutionState = {
      isRunning: true,
      totalSteps: initialSteps.length,
      completedSteps: 0,
      currentStepIndex: initialSteps[0].index,
      failedStepIndex: null,
      selectedStepIndex: null,
      errorMode,
      transactionPolicy,
      startedAtMs,
      finishedAtMs: null,
      wasCancelled: false,
      rolledBackAutomatically: false,
      dryRunPendingCommit: false,
      steps: initialSteps,
    };

    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId
          ? {
              ...t,
              isRunning: true,
              error: null,
              pendingConfirmation: null,
              scriptExecution: initialScriptState,
            }
          : t,
      ),
    }));

    let activeDatabase = get().tabs.find((t) => t.id === tabId)?.database;
    let hasFailure = false;
    let firstFailedStepIndex: number | null = null;
    let wasCancelled = false;
    let latestTabularStepIndex: number | null = null;
    let latestTabularResult: QueryExecutionResult | null = null;
    let latestAnyStepIndex: number | null = null;
    let latestAnyResult: QueryExecutionResult | null = null;
    let completedCount = 0;

    const updateScriptState = (
      updater: (prev: ScriptExecutionState, tab: QueryTab) => Partial<QueryTab>,
    ) => {
      set((state) => ({
        tabs: state.tabs.map((t) => {
          if (t.id !== tabId || !t.scriptExecution) return t;
          return { ...t, ...updater(t.scriptExecution, t) };
        }),
      }));
    };

    for (let pos = 0; pos < targetStatements.length; pos += 1) {
      const currentTab = get().tabs.find((t) => t.id === tabId);
      if (!currentTab) {
        cancelledScriptTabs.delete(tabId);
        return;
      }

      if (cancelledScriptTabs.has(tabId)) {
        wasCancelled = true;
        updateScriptState((prev) => ({
          scriptExecution: {
            ...prev,
            steps: prev.steps.map((s, idx) => (idx >= pos ? { ...s, status: 'cancelled' } : s)),
          },
        }));
        break;
      }

      const stmt = targetStatements[pos];
      const classification = classifySqlForTransaction(stmt.sql);
      const stepStartedAtIso = new Date().toISOString();
      const stepStartedAtMs = Date.now();
      const queryId = createId('qry');

      updateScriptState((prev) => ({
        activeQueryId: queryId,
        scriptExecution: {
          ...prev,
          currentStepIndex: stmt.index,
          steps: prev.steps.map((s, idx) => (idx === pos ? { ...s, status: 'running' } : s)),
        },
      }));

      // Sincroniza comandos explícitos BEGIN/COMMIT/ROLLBACK com a sessão dedicada da aba
      const runTxActionWhileScriptActive = async (
        action: () => Promise<boolean>,
      ): Promise<boolean> => {
        updateScriptState(() => ({ isRunning: false, activeQueryId: null }));
        try {
          return await action();
        } finally {
          updateScriptState(() => ({ isRunning: true }));
        }
      };

      if (classification.controlCommand === 'begin') {
        const ok = currentTab.transaction.inTransaction
          ? true
          : await runTxActionWhileScriptActive(() => get().beginTabTransaction(tabId));
        const durationMs = Date.now() - stepStartedAtMs;
        if (!ok) {
          hasFailure = true;
          if (firstFailedStepIndex === null) firstFailedStepIndex = stmt.index;
          const errMsg = get().tabs.find((t) => t.id === tabId)?.error ?? 'Falha ao iniciar transação.';
          updateScriptState((prev) => ({
            activeQueryId: null,
            scriptExecution: {
              ...prev,
              failedStepIndex: prev.failedStepIndex ?? stmt.index,
              steps: prev.steps.map((s, idx) =>
                idx === pos ? { ...s, status: 'error', executionTimeMs: durationMs, error: errMsg } : s,
              ),
            },
          }));
          if (errorMode === 'stop-on-error' || transactionPolicy === 'all-or-nothing') {
            updateScriptState((prev) => ({
              scriptExecution: {
                ...prev,
                steps: prev.steps.map((s, idx) => (idx > pos ? { ...s, status: 'skipped' } : s)),
              },
            }));
            break;
          }
          continue;
        }
        completedCount += 1;
        const msgResult: QueryExecutionResult = {
          columns: [],
          rows: [],
          rowCount: 0,
          executionTimeMs: durationMs,
          truncated: false,
          message: 'Transação iniciada com sucesso.',
        };
        latestAnyStepIndex = stmt.index;
        latestAnyResult = msgResult;
        updateScriptState((prev) => ({
          activeQueryId: null,
          scriptExecution: {
            ...prev,
            completedSteps: completedCount,
            steps: prev.steps.map((s, idx) =>
              idx === pos
                ? {
                    ...s,
                    status: 'success',
                    executionTimeMs: durationMs,
                    message: msgResult.message,
                    result: msgResult,
                  }
                : s,
            ),
          },
        }));
        continue;
      }

      if (classification.controlCommand === 'commit' && currentTab.transaction.inTransaction) {
        const ok = await runTxActionWhileScriptActive(() => get().commitTabTransaction(tabId));
        const durationMs = Date.now() - stepStartedAtMs;
        if (!ok) {
          hasFailure = true;
          if (firstFailedStepIndex === null) firstFailedStepIndex = stmt.index;
          const errMsg = get().tabs.find((t) => t.id === tabId)?.error ?? 'Falha ao confirmar transação.';
          updateScriptState((prev) => ({
            activeQueryId: null,
            scriptExecution: {
              ...prev,
              failedStepIndex: prev.failedStepIndex ?? stmt.index,
              steps: prev.steps.map((s, idx) =>
                idx === pos ? { ...s, status: 'error', executionTimeMs: durationMs, error: errMsg } : s,
              ),
            },
          }));
          if (errorMode === 'stop-on-error' || transactionPolicy === 'all-or-nothing') {
            updateScriptState((prev) => ({
              scriptExecution: {
                ...prev,
                steps: prev.steps.map((s, idx) => (idx > pos ? { ...s, status: 'skipped' } : s)),
              },
            }));
            break;
          }
          continue;
        }
        completedCount += 1;
        const msgResult: QueryExecutionResult = {
          columns: [],
          rows: [],
          rowCount: 0,
          executionTimeMs: durationMs,
          truncated: false,
          message: 'Transação confirmada com sucesso.',
        };
        latestAnyStepIndex = stmt.index;
        latestAnyResult = msgResult;
        updateScriptState((prev) => ({
          activeQueryId: null,
          scriptExecution: {
            ...prev,
            completedSteps: completedCount,
            steps: prev.steps.map((s, idx) =>
              idx === pos
                ? {
                    ...s,
                    status: 'success',
                    executionTimeMs: durationMs,
                    message: msgResult.message,
                    result: msgResult,
                  }
                : s,
            ),
          },
        }));
        continue;
      }

      if (classification.controlCommand === 'rollback' && currentTab.transaction.inTransaction) {
        const ok = await runTxActionWhileScriptActive(() => get().rollbackTabTransaction(tabId));
        const durationMs = Date.now() - stepStartedAtMs;
        if (!ok) {
          hasFailure = true;
          if (firstFailedStepIndex === null) firstFailedStepIndex = stmt.index;
          const errMsg = get().tabs.find((t) => t.id === tabId)?.error ?? 'Falha ao reverter transação.';
          updateScriptState((prev) => ({
            activeQueryId: null,
            scriptExecution: {
              ...prev,
              failedStepIndex: prev.failedStepIndex ?? stmt.index,
              steps: prev.steps.map((s, idx) =>
                idx === pos ? { ...s, status: 'error', executionTimeMs: durationMs, error: errMsg } : s,
              ),
            },
          }));
          if (errorMode === 'stop-on-error' || transactionPolicy === 'all-or-nothing') {
            updateScriptState((prev) => ({
              scriptExecution: {
                ...prev,
                steps: prev.steps.map((s, idx) => (idx > pos ? { ...s, status: 'skipped' } : s)),
              },
            }));
            break;
          }
          continue;
        }
        completedCount += 1;
        const msgResult: QueryExecutionResult = {
          columns: [],
          rows: [],
          rowCount: 0,
          executionTimeMs: durationMs,
          truncated: false,
          message: 'Transação revertida com sucesso.',
        };
        latestAnyStepIndex = stmt.index;
        latestAnyResult = msgResult;
        updateScriptState((prev) => ({
          activeQueryId: null,
          scriptExecution: {
            ...prev,
            completedSteps: completedCount,
            steps: prev.steps.map((s, idx) =>
              idx === pos
                ? {
                    ...s,
                    status: 'success',
                    executionTimeMs: durationMs,
                    message: msgResult.message,
                    result: msgResult,
                  }
                : s,
            ),
          },
        }));
        continue;
      }

      const tx = currentTab.transaction;
      const shouldUseTransaction =
        tx.inTransaction ||
        tx.mode === 'manual' ||
        (tx.mode === 'smart' && classification.requiresTransactionInSmartMode);
      const willStartNewTransaction = shouldUseTransaction && !tx.inTransaction;

      try {
        const result = await api.executeQuery({
          queryId,
          connectionId: currentTab.connectionId,
          tabId: currentTab.id,
          sql: stmt.sql,
          maxRows: currentTab.maxRows,
          ...(shouldUseTransaction
            ? {
                useTransaction: true,
                isolationLevel: tx.isolationLevel,
              }
            : {}),
          ...(activeDatabase ? { database: activeDatabase } : {}),
          ...(currentTab.schema ? { schema: currentTab.schema } : {}),
        });

        completedCount += 1;
        if (stmt.useDatabaseTarget) {
          activeDatabase = stmt.useDatabaseTarget;
        }

        if (result.columns.length > 0) {
          latestTabularStepIndex = stmt.index;
          latestTabularResult = result;
        }
        latestAnyStepIndex = stmt.index;
        latestAnyResult = result;

        const nextSelectedIdx = latestTabularStepIndex ?? latestAnyStepIndex;
        const nextDisplayResult = latestTabularResult ?? latestAnyResult;

        updateScriptState((prev, t) => {
          const curTx = t.transaction;
          const nextTxNumber = willStartNewTransaction
            ? curTx.transactionNumber + 1
            : shouldUseTransaction
              ? Math.max(1, curTx.transactionNumber)
              : 0;
          const incrementsPending =
            shouldUseTransaction && (curTx.mode === 'manual' || classification.isWriteOperation);

          const addedEntries: TransactionLogEntry[] = [];
          if (willStartNewTransaction) {
            addedEntries.push({
              id: createId('txlog'),
              transactionNumber: nextTxNumber,
              timestamp: stepStartedAtIso,
              type: 'BEGIN',
              sql: 'Início de transação',
              durationMs: 0,
              status: 'success',
              resultMessage: 'Transação aberta',
              isModifying: false,
            });
          }

          const resultSummary =
            result.message ??
            (result.affectedRows !== undefined
              ? `${result.affectedRows} ${result.affectedRows === 1 ? 'linha afetada' : 'linhas afetadas'}`
              : `${result.rowCount} ${result.rowCount === 1 ? 'registro retornado' : 'registros retornados'}`);

          addedEntries.push({
            id: createId('txlog'),
            transactionNumber: nextTxNumber,
            timestamp: new Date().toISOString(),
            type: classification.entryType,
            sql: stmt.sql,
            durationMs: result.executionTimeMs,
            ...(result.affectedRows !== undefined ? { affectedRows: result.affectedRows } : {}),
            ...(result.columns.length > 0 ? { rowCount: result.rowCount } : {}),
            status: 'success',
            resultMessage: resultSummary,
            isModifying: classification.isWriteOperation,
          });

          return {
            activeQueryId: null,
            result: nextDisplayResult,
            ...(stmt.useDatabaseTarget ? { database: stmt.useDatabaseTarget } : {}),
            transaction: {
              ...curTx,
              inTransaction: shouldUseTransaction ? true : curTx.inTransaction,
              transactionNumber: shouldUseTransaction ? nextTxNumber : curTx.transactionNumber,
              pendingCount: incrementsPending ? curTx.pendingCount + 1 : curTx.pendingCount,
              startedAt: willStartNewTransaction ? stepStartedAtIso : curTx.startedAt,
              log: appendLogEntries(curTx.log, addedEntries),
            },
            scriptExecution: {
              ...prev,
              completedSteps: completedCount,
              selectedStepIndex: nextSelectedIdx,
              steps: prev.steps.map((s, idx) =>
                idx === pos
                  ? {
                      ...s,
                      status: 'success',
                      executionTimeMs: result.executionTimeMs,
                      rowCount: result.rowCount,
                      ...(result.affectedRows !== undefined
                        ? { affectedRows: result.affectedRows }
                        : {}),
                      ...(result.message ? { message: result.message } : {}),
                      result,
                    }
                  : s,
              ),
            },
          };
        });
      } catch (error) {
        const msg = cleanErrorMessage(error, 'Não foi possível executar a instrução SQL.');
        const durationMs = Date.now() - stepStartedAtMs;
        const stepCancelled = cancelledScriptTabs.has(tabId) || msg.toLowerCase().includes('cancelada');

        if (stepCancelled) {
          wasCancelled = true;
          updateScriptState((prev, t) => ({
            activeQueryId: null,
            transaction: {
              ...t.transaction,
              log: appendLogEntries(t.transaction.log, [
                {
                  id: createId('txlog'),
                  transactionNumber: shouldUseTransaction ? Math.max(1, t.transaction.transactionNumber) : 0,
                  timestamp: new Date().toISOString(),
                  type: classification.entryType,
                  sql: stmt.sql,
                  durationMs,
                  status: 'cancelled',
                  resultMessage: msg,
                  isModifying: classification.isWriteOperation,
                },
              ]),
            },
            scriptExecution: {
              ...prev,
              steps: prev.steps.map((s, idx) =>
                idx === pos
                  ? { ...s, status: 'cancelled', executionTimeMs: durationMs, error: msg }
                  : idx > pos
                    ? { ...s, status: 'cancelled' }
                    : s,
              ),
            },
          }));
          break;
        }

        hasFailure = true;
        if (firstFailedStepIndex === null) firstFailedStepIndex = stmt.index;
        const shouldStop = errorMode === 'stop-on-error' || transactionPolicy === 'all-or-nothing';

        updateScriptState((prev, t) => {
          const curTx = t.transaction;
          const nextTxNumber = willStartNewTransaction
            ? curTx.transactionNumber + 1
            : shouldUseTransaction
              ? Math.max(1, curTx.transactionNumber)
              : 0;

          return {
            activeQueryId: null,
            transaction: {
              ...curTx,
              inTransaction: shouldUseTransaction ? true : curTx.inTransaction,
              transactionNumber: shouldUseTransaction ? nextTxNumber : curTx.transactionNumber,
              startedAt: willStartNewTransaction ? stepStartedAtIso : curTx.startedAt,
              log: appendLogEntries(curTx.log, [
                {
                  id: createId('txlog'),
                  transactionNumber: shouldUseTransaction ? nextTxNumber : 0,
                  timestamp: new Date().toISOString(),
                  type: classification.entryType,
                  sql: stmt.sql,
                  durationMs,
                  status: 'error',
                  resultMessage: msg,
                  isModifying: classification.isWriteOperation,
                },
              ]),
            },
            scriptExecution: {
              ...prev,
              failedStepIndex: prev.failedStepIndex ?? stmt.index,
              steps: prev.steps.map((s, idx) => {
                if (idx === pos) {
                  return { ...s, status: 'error', executionTimeMs: durationMs, error: msg };
                }
                if (shouldStop && idx > pos) {
                  return { ...s, status: 'skipped' };
                }
                return s;
              }),
            },
          };
        });

        if (shouldStop) {
          break;
        }
      }
    }

    cancelledScriptTabs.delete(tabId);

    let rolledBackAutomatically = false;
    let dryRunPendingCommit = false;

    const endTab = get().tabs.find((t) => t.id === tabId);
    if (endTab && needsAutoTx && endTab.transaction.inTransaction) {
      // Libera flag isRunning temporariamente para permitir commit/rollback pela própria store
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === tabId ? { ...t, isRunning: false, activeQueryId: null } : t,
        ),
      }));
      if (transactionPolicy === 'all-or-nothing') {
        if (hasFailure || wasCancelled) {
          rolledBackAutomatically = await get().rollbackTabTransaction(tabId);
        } else if (autoStartedTx || endTab.transaction.pendingCount > 0) {
          await get().commitTabTransaction(tabId);
        }
      } else if (transactionPolicy === 'dry-run' && !wasCancelled) {
        dryRunPendingCommit = true;
      }
    }

    set((state) => ({
      tabs: state.tabs.map((t) => {
        if (t.id !== tabId || !t.scriptExecution) return t;
        return {
          ...t,
          isRunning: false,
          activeQueryId: null,
          scriptExecution: {
            ...t.scriptExecution,
            isRunning: false,
            currentStepIndex: null,
            failedStepIndex: firstFailedStepIndex,
            finishedAtMs: Date.now(),
            wasCancelled,
            rolledBackAutomatically,
            dryRunPendingCommit,
          },
        };
      }),
    }));
  },

  selectScriptStepResult: (tabId, stepIndex) =>
    set((state) => ({
      tabs: state.tabs.map((t) => {
        if (t.id !== tabId || !t.scriptExecution) return t;
        const step = t.scriptExecution.steps.find((s) => s.index === stepIndex);
        if (!step) return t;
        return {
          ...t,
          ...(step.result ? { result: step.result } : {}),
          scriptExecution: {
            ...t.scriptExecution,
            selectedStepIndex: stepIndex,
          },
        };
      }),
    })),

  clearScriptExecution: (tabId) =>
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId ? { ...t, scriptExecution: null } : t,
      ),
    })),

  estimateAffectedRows: async (tabId) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    const pending = tab?.pendingConfirmation;
    if (!tab || !pending || tab.isRunning || pending.estimate.status === 'loading') return;

    const estimableFindings = pending.findings.filter((f) => Boolean(f.estimateSql));
    const unavailableCount = pending.findings.length - estimableFindings.length;
    if (estimableFindings.length === 0) {
      const firstReason =
        pending.findings.find((f) => f.estimateUnavailableReason)?.estimateUnavailableReason ??
        'Não foi possível gerar uma prévia segura para este comando.';
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === tabId && t.pendingConfirmation?.sql === pending.sql
            ? {
                ...t,
                pendingConfirmation: {
                  ...t.pendingConfirmation,
                  estimate: {
                    status: 'error',
                    totalEstimatedRows: null,
                    items: [],
                    unavailableCount,
                    errorMessage: firstReason,
                  },
                },
              }
            : t,
        ),
      }));
      return;
    }

    const api = getBridge();
    if (!api) {
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === tabId && t.pendingConfirmation?.sql === pending.sql
            ? {
                ...t,
                pendingConfirmation: {
                  ...t.pendingConfirmation,
                  estimate: {
                    status: 'error',
                    totalEstimatedRows: null,
                    items: [],
                    unavailableCount,
                    errorMessage: 'Serviço de estimativa indisponível fora do aplicativo desktop.',
                  },
                },
              }
            : t,
        ),
      }));
      return;
    }

    const pendingSql = pending.sql;
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId && t.pendingConfirmation?.sql === pendingSql
          ? {
              ...t,
              pendingConfirmation: {
                ...t.pendingConfirmation,
                estimate: {
                  ...t.pendingConfirmation.estimate,
                  status: 'loading',
                  errorMessage: undefined,
                },
              },
            }
          : t,
      ),
    }));

    const items: FindingEstimateResult[] = [];
    let totalRows = 0;
    let successCount = 0;

    for (const finding of estimableFindings) {
      try {
        const result = await api.executeQuery({
          queryId: createId('est'),
          connectionId: tab.connectionId,
          sql: finding.estimateSql!,
          maxRows: 1,
          ...(tab.database ? { database: tab.database } : {}),
          ...(tab.schema ? { schema: tab.schema } : {}),
        });
        const count = extractRowCountFromResult(result);
        if (count === null) {
          items.push({
            statementIndex: finding.statementIndex,
            targetTable: finding.targetTable,
            error: 'O servidor não retornou uma contagem numérica válida.',
          });
        } else {
          totalRows += count;
          successCount += 1;
          items.push({
            statementIndex: finding.statementIndex,
            targetTable: finding.targetTable,
            estimatedRows: count,
          });
        }
      } catch (error) {
        items.push({
          statementIndex: finding.statementIndex,
          targetTable: finding.targetTable,
          error: cleanErrorMessage(error, 'Não foi possível estimar as linhas afetadas.'),
        });
      }
    }

    set((state) => ({
      tabs: state.tabs.map((t) => {
        if (t.id !== tabId || t.pendingConfirmation?.sql !== pendingSql) {
          return t;
        }
        if (successCount === 0) {
          const firstError =
            items.find((item) => item.error)?.error ??
            'Não foi possível estimar as linhas afetadas.';
          return {
            ...t,
            pendingConfirmation: {
              ...t.pendingConfirmation,
              estimate: {
                status: 'error',
                totalEstimatedRows: null,
                items,
                unavailableCount,
                errorMessage: firstError,
              },
            },
          };
        }
        return {
          ...t,
          pendingConfirmation: {
            ...t.pendingConfirmation,
            estimate: {
              status: 'done',
              totalEstimatedRows: totalRows,
              items,
              unavailableCount,
            },
          },
        };
      }),
    }));
  },

  cancelTabQuery: async (tabId) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    if (!tab?.isRunning) return;
    if (tab.scriptExecution?.isRunning) {
      cancelledScriptTabs.add(tabId);
    }
    if (!tab.activeQueryId) return;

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
    const connTabs = get().tabs.filter((t) => t.connectionId === connectionId);
    for (const tab of connTabs) {
      if (api && tab.isRunning && tab.activeQueryId) {
        void api.cancelQuery(tab.activeQueryId);
      }
      if (api && tab.transaction.inTransaction && typeof api.releaseTabSession === 'function') {
        void api.releaseTabSession(connectionId, tab.id).catch(() => undefined);
      }
    }

    set((state) => {
      const nextTabs = state.tabs.filter((t) => t.connectionId !== connectionId);
      const activeStillExists = nextTabs.some((t) => t.id === state.activeTabId);
      const prefix = `${connectionId}::`;

      const nextDatabases = { ...state.databasesByConnection };
      delete nextDatabases[connectionId];
      const nextLoadingDbs = { ...state.loadingDatabasesByConnection };
      delete nextLoadingDbs[connectionId];
      const nextDbErrors = { ...state.databaseListErrorByConnection };
      delete nextDbErrors[connectionId];

      const nextSchemas: Record<string, string[]> = {};
      for (const [k, v] of Object.entries(state.schemasByScope)) {
        if (!k.startsWith(prefix)) nextSchemas[k] = v;
      }
      const nextLoadingSchemas: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(state.loadingSchemasByScope)) {
        if (!k.startsWith(prefix)) nextLoadingSchemas[k] = v;
      }
      const nextObjects: Record<string, AutocompleteItem[]> = {};
      for (const [k, v] of Object.entries(state.objectsByScope)) {
        if (!k.startsWith(prefix)) nextObjects[k] = v;
      }
      const nextLoadingObjects: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(state.loadingObjectsByScope)) {
        if (!k.startsWith(prefix)) nextLoadingObjects[k] = v;
      }
      const nextColumns: Record<string, ColumnMetadata[]> = {};
      for (const [k, v] of Object.entries(state.columnsByTableKey)) {
        if (!k.startsWith(prefix)) nextColumns[k] = v;
      }
      const nextLoadingColumns: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(state.loadingColumnsByTableKey)) {
        if (!k.startsWith(prefix)) nextLoadingColumns[k] = v;
      }

      for (const key of Array.from(inFlightColumnRequests.keys())) {
        if (key.startsWith(prefix)) {
          inFlightColumnRequests.delete(key);
        }
      }

      const closedTabIds = new Set(
        state.tabs.filter((t) => t.connectionId === connectionId).map((t) => t.id),
      );
      const nextHistoryByTabId: Record<string, SqlHistoryStack> = {};
      for (const [k, v] of Object.entries(state.historyByTabId)) {
        if (!closedTabIds.has(k)) nextHistoryByTabId[k] = v;
      }
      const nextLayoutOverrideByTabId: Record<string, SqlWorkspaceLayoutMode> = {};
      for (const [k, v] of Object.entries(state.layoutOverrideByTabId)) {
        if (!closedTabIds.has(k)) nextLayoutOverrideByTabId[k] = v;
      }

      return {
        tabs: nextTabs,
        activeTabId: activeStillExists ? state.activeTabId : (nextTabs[0]?.id ?? null),
        historyByTabId: nextHistoryByTabId,
        layoutOverrideByTabId: nextLayoutOverrideByTabId,
        databasesByConnection: nextDatabases,
        loadingDatabasesByConnection: nextLoadingDbs,
        databaseListErrorByConnection: nextDbErrors,
        schemasByScope: nextSchemas,
        loadingSchemasByScope: nextLoadingSchemas,
        objectsByScope: nextObjects,
        loadingObjectsByScope: nextLoadingObjects,
        columnsByTableKey: nextColumns,
        loadingColumnsByTableKey: nextLoadingColumns,
      };
    });
  },

  setTabTransactionMode: async (tabId, mode) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    if (!tab || tab.isRunning) return;

    if (mode === 'auto' && tab.transaction.inTransaction && tab.transaction.pendingCount === 0) {
      const api = getBridge();
      if (api && typeof api.releaseTabSession === 'function') {
        await api.releaseTabSession(tab.connectionId, tab.id).catch(() => undefined);
      }
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === tabId
            ? {
                ...t,
                transaction: {
                  ...t.transaction,
                  mode,
                  inTransaction: false,
                  pendingCount: 0,
                  startedAt: null,
                },
              }
            : t,
        ),
      }));
      return;
    }

    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId
          ? {
              ...t,
              transaction: {
                ...t.transaction,
                mode,
              },
            }
          : t,
      ),
    }));
  },

  setTabIsolationLevel: async (tabId, isolationLevel) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    if (!tab || tab.isRunning || tab.transaction.inTransaction) return;

    const api = getBridge();
    if (api && typeof api.setTransactionIsolation === 'function') {
      try {
        await api.setTransactionIsolation({
          connectionId: tab.connectionId,
          tabId: tab.id,
          isolationLevel,
        });
      } catch (error) {
        const msg = cleanErrorMessage(
          error,
          'Não foi possível alterar o nível de isolamento da aba.',
        );
        set((state) => ({
          tabs: state.tabs.map((t) => (t.id === tabId ? { ...t, error: msg } : t)),
        }));
        return;
      }
    }

    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId
          ? {
              ...t,
              transaction: {
                ...t.transaction,
                isolationLevel,
              },
            }
          : t,
      ),
    }));
  },

  beginTabTransaction: async (tabId) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    if (!tab || tab.isRunning || tab.transaction.inTransaction) return false;

    const api = getBridge();
    if (!api || typeof api.beginTransaction !== 'function') {
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === tabId
            ? { ...t, error: 'Controle de transações indisponível fora do aplicativo desktop.' }
            : t,
        ),
      }));
      return false;
    }

    const startedAtIso = new Date().toISOString();
    try {
      const res = await api.beginTransaction({
        connectionId: tab.connectionId,
        tabId: tab.id,
        isolationLevel: tab.transaction.isolationLevel,
        ...(tab.database ? { database: tab.database } : {}),
        ...(tab.schema ? { schema: tab.schema } : {}),
      });

      set((state) => ({
        tabs: state.tabs.map((t) => {
          if (t.id !== tabId) return t;
          const nextTxNumber = t.transaction.transactionNumber + 1;
          const entry: TransactionLogEntry = {
            id: createId('txlog'),
            transactionNumber: nextTxNumber,
            timestamp: startedAtIso,
            type: 'BEGIN',
            sql: 'Início de transação',
            durationMs: res.executionTimeMs,
            status: 'success',
            resultMessage: res.message,
            isModifying: false,
          };
          return {
            ...t,
            error: null,
            transaction: {
              ...t.transaction,
              inTransaction: res.inTransaction,
              transactionNumber: nextTxNumber,
              startedAt: startedAtIso,
              log: appendLogEntries(t.transaction.log, [entry]),
            },
          };
        }),
      }));
      return true;
    } catch (error) {
      const msg = cleanErrorMessage(error, 'Não foi possível iniciar a transação.');
      set((state) => ({
        tabs: state.tabs.map((t) => (t.id === tabId ? { ...t, error: msg } : t)),
      }));
      return false;
    }
  },

  commitTabTransaction: async (tabId) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    if (
      !tab ||
      tab.isRunning ||
      !tab.transaction.inTransaction ||
      tab.transaction.isCommitting ||
      tab.transaction.isRollingBack
    ) {
      return false;
    }

    const api = getBridge();
    if (!api || typeof api.commitTransaction !== 'function') {
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === tabId
            ? { ...t, error: 'Serviço de confirmação de transação indisponível.' }
            : t,
        ),
      }));
      return false;
    }

    const startedAtMs = Date.now();
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId
          ? {
              ...t,
              error: null,
              transaction: { ...t.transaction, isCommitting: true },
            }
          : t,
      ),
    }));

    try {
      const res = await api.commitTransaction({
        connectionId: tab.connectionId,
        tabId: tab.id,
      });

      set((state) => ({
        tabs: state.tabs.map((t) => {
          if (t.id !== tabId) return t;
          const entry: TransactionLogEntry = {
            id: createId('txlog'),
            transactionNumber: t.transaction.transactionNumber,
            timestamp: new Date().toISOString(),
            type: 'COMMIT',
            sql: 'Confirmar transação (Commit)',
            durationMs: res.executionTimeMs,
            status: 'success',
            resultMessage: res.message,
            isModifying: false,
          };
          return {
            ...t,
            error: null,
            ...(t.scriptExecution?.dryRunPendingCommit
              ? {
                  scriptExecution: {
                    ...t.scriptExecution,
                    dryRunPendingCommit: false,
                  },
                }
              : {}),
            transaction: {
              ...t.transaction,
              inTransaction: false,
              pendingCount: 0,
              isCommitting: false,
              startedAt: null,
              log: appendLogEntries(t.transaction.log, [entry]),
            },
          };
        }),
      }));
      return true;
    } catch (error) {
      const msg = cleanErrorMessage(error, 'Não foi possível confirmar a transação.');
      const durationMs = Date.now() - startedAtMs;
      set((state) => ({
        tabs: state.tabs.map((t) => {
          if (t.id !== tabId) return t;
          const entry: TransactionLogEntry = {
            id: createId('txlog'),
            transactionNumber: t.transaction.transactionNumber,
            timestamp: new Date().toISOString(),
            type: 'COMMIT',
            sql: 'Confirmar transação (Commit)',
            durationMs,
            status: 'error',
            resultMessage: msg,
            isModifying: false,
          };
          return {
            ...t,
            error: msg,
            transaction: {
              ...t.transaction,
              inTransaction: false,
              pendingCount: 0,
              isCommitting: false,
              startedAt: null,
              log: appendLogEntries(t.transaction.log, [entry]),
            },
          };
        }),
      }));
      return false;
    }
  },

  rollbackTabTransaction: async (tabId) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    if (
      !tab ||
      tab.isRunning ||
      !tab.transaction.inTransaction ||
      tab.transaction.isCommitting ||
      tab.transaction.isRollingBack
    ) {
      return false;
    }

    const api = getBridge();
    if (!api || typeof api.rollbackTransaction !== 'function') {
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === tabId
            ? { ...t, error: 'Serviço de reversão de transação indisponível.' }
            : t,
        ),
      }));
      return false;
    }

    const startedAtMs = Date.now();
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId
          ? {
              ...t,
              error: null,
              transaction: { ...t.transaction, isRollingBack: true },
            }
          : t,
      ),
    }));

    try {
      const res = await api.rollbackTransaction({
        connectionId: tab.connectionId,
        tabId: tab.id,
      });

      set((state) => ({
        tabs: state.tabs.map((t) => {
          if (t.id !== tabId) return t;
          const entry: TransactionLogEntry = {
            id: createId('txlog'),
            transactionNumber: t.transaction.transactionNumber,
            timestamp: new Date().toISOString(),
            type: 'ROLLBACK',
            sql: 'Reverter transação (Rollback)',
            durationMs: res.executionTimeMs,
            status: 'success',
            resultMessage: res.message,
            isModifying: false,
          };
          return {
            ...t,
            error: null,
            ...(t.scriptExecution?.dryRunPendingCommit
              ? {
                  scriptExecution: {
                    ...t.scriptExecution,
                    dryRunPendingCommit: false,
                  },
                }
              : {}),
            transaction: {
              ...t.transaction,
              inTransaction: false,
              pendingCount: 0,
              isRollingBack: false,
              startedAt: null,
              log: appendLogEntries(t.transaction.log, [entry]),
            },
          };
        }),
      }));
      return true;
    } catch (error) {
      const msg = cleanErrorMessage(error, 'Não foi possível reverter a transação.');
      const durationMs = Date.now() - startedAtMs;
      set((state) => ({
        tabs: state.tabs.map((t) => {
          if (t.id !== tabId) return t;
          const entry: TransactionLogEntry = {
            id: createId('txlog'),
            transactionNumber: t.transaction.transactionNumber,
            timestamp: new Date().toISOString(),
            type: 'ROLLBACK',
            sql: 'Reverter transação (Rollback)',
            durationMs,
            status: 'error',
            resultMessage: msg,
            isModifying: false,
          };
          return {
            ...t,
            error: msg,
            transaction: {
              ...t.transaction,
              inTransaction: false,
              pendingCount: 0,
              isRollingBack: false,
              startedAt: null,
              log: appendLogEntries(t.transaction.log, [entry]),
            },
          };
        }),
      }));
      return false;
    }
  },

  clearTabTransactionLog: (tabId) =>
    set((state) => ({
      tabs: state.tabs.map((t) => {
        if (t.id !== tabId) return t;
        const preserved = t.transaction.inTransaction
          ? t.transaction.log.filter(
              (entry) => entry.transactionNumber === t.transaction.transactionNumber,
            )
          : [];
        return {
          ...t,
          transaction: {
            ...t.transaction,
            log: preserved,
          },
        };
      }),
    })),
}));
