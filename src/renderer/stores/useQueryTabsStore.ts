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
  clampAutoRefreshInterval,
  classifySqlForTransaction,
  detectDestructiveSql,
  formatSql,
  sliceStatementsFromCursor,
  splitSqlScript,
  validateSqlForAutoRefresh,
  type AutocompleteItem,
  type DestructiveFinding,
  type DestructiveSeverity,
  type SqlFormatterOptions,
  type SqlFormatterStyle,
  type SqlScriptStatement,
} from '../utils/sqlTools';
import {
  computeResultsDiff,
  type ResultsDiffSummary,
} from '../utils/resultsDiff';
import {
  applyStagedEditsToResult,
  buildGridEditsPreviewSql,
  buildGridRowDeletesPayload,
  buildGridRowInsertsPayload,
  buildGridRowUpdatesPayload,
  createInitialGridStagingState,
  duplicateGridRow as duplicateGridRowPure,
  evaluateCellEditability,
  hasPendingGridEdits,
  insertGridDraftRow as insertGridDraftRowPure,
  markGridRowsForDelete as markGridRowsForDeletePure,
  revertAllGridEdits,
  revertGridCellEdit as revertGridCellEditPure,
  revertInsertedRow as revertInsertedRowPure,
  stageGridCellEdit as stageGridCellEditPure,
  stageInsertedRowCellEdit as stageInsertedRowCellEditPure,
  toggleDeleteGridRow as toggleDeleteGridRowPure,
  unmarkGridRowsForDelete as unmarkGridRowsForDeletePure,
  type TabGridStagingState,
} from '../utils/gridInlineEdit';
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

export type AutoRefreshStatus = 'idle' | 'active' | 'paused';
export type AutoRefreshPauseReason =
  | 'manual'
  | 'visibility'
  | 'backpressure'
  | 'error'
  | 'cancelled'
  | 'disconnected'
  | null;

export interface TabAutoRefreshState {
  status: AutoRefreshStatus;
  intervalSeconds: number;
  snapshotSql: string;
  secondsRemaining: number;
  lastRefreshedAtMs: number | null;
  lastError: string | null;
  pauseReason: AutoRefreshPauseReason;
  isProductionWarning: boolean;
}

export interface StartAutoRefreshOptions {
  intervalSeconds: number;
  sql?: string;
  environment?: ConnectionEnvironment;
  connectionPolicyOverride?: DestructiveActionPolicy;
  connectionName?: string;
  isProduction?: boolean;
}

export interface ExecuteTabQueryOptions {
  selectedSql?: string;
  environment?: ConnectionEnvironment;
  connectionPolicyOverride?: DestructiveActionPolicy;
  connectionName?: string;
  isProduction?: boolean;
  confirmed?: boolean;
  isAutoRefresh?: boolean;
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
export const COLUMN_FETCH_FAILURE_COOLDOWN_MS = 30_000;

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
  autoRefreshByTabId: Record<string, TabAutoRefreshState>;
  resultsDiffByTabId: Record<string, ResultsDiffSummary | null>;
  gridStagingByTabId: Record<string, TabGridStagingState>;
  databasesByConnection: Record<string, string[]>;
  loadingDatabasesByConnection: Record<string, boolean>;
  databaseListErrorByConnection: Record<string, string | null>;
  schemasByScope: Record<string, string[]>;
  loadingSchemasByScope: Record<string, boolean>;
  objectsByScope: Record<string, AutocompleteItem[]>;
  loadingObjectsByScope: Record<string, boolean>;
  columnsByTableKey: Record<string, ColumnMetadata[]>;
  loadingColumnsByTableKey: Record<string, boolean>;
  columnLoadRetryAfterByTableKey: Record<string, number>;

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
  clearTabResults: (tabId: string) => boolean;
  startTabAutoRefresh: (
    tabId: string,
    options: StartAutoRefreshOptions,
  ) => { ok: boolean; reason?: string };
  pauseTabAutoRefresh: (tabId: string, reason?: AutoRefreshPauseReason) => void;
  resumeTabAutoRefresh: (tabId: string) => { ok: boolean; reason?: string };
  stopTabAutoRefresh: (tabId: string) => void;
  setTabAutoRefreshInterval: (tabId: string, intervalSeconds: number) => void;
  tickTabAutoRefresh: (
    tabId: string,
    options?: Omit<ExecuteTabQueryOptions, 'selectedSql' | 'isAutoRefresh'>,
  ) => Promise<void>;
  pauseAllAutoRefreshByVisibility: () => void;
  resumeAutoRefreshAfterVisibility: () => void;
  pauseAutoRefreshForConnection: (connectionId: string, reason?: AutoRefreshPauseReason) => void;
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
  stageGridCellEdit: (
    tabId: string,
    rowIndex: number,
    columnName: string,
    newValue: unknown,
  ) => boolean;
  revertGridCellEdit: (tabId: string, rowIndex: number, columnName: string) => void;
  insertGridRow: (tabId: string, insertAfterRowIndex?: number | null) => string | null;
  duplicateGridRow: (tabId: string, sourceRowIndex: number) => string | null;
  stageInsertedRowCellEdit: (
    tabId: string,
    draftId: string,
    columnName: string,
    value: unknown,
    options?: { useDefault?: boolean },
  ) => boolean;
  revertInsertedRow: (tabId: string, draftId: string) => void;
  toggleDeleteGridRow: (tabId: string, rowIndex: number) => void;
  markGridRowsForDelete: (tabId: string, rowIndices: readonly number[]) => void;
  unmarkGridRowsForDelete: (tabId: string, rowIndices: readonly number[]) => void;
  discardGridEdits: (tabId: string) => void;
  clearGridStagingFeedback: (tabId: string) => void;
  saveGridEdits: (
    tabId: string,
    options?: { engine?: DatabaseEngine },
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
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
  autoRefreshByTabId: {},
  resultsDiffByTabId: {},
  gridStagingByTabId: {},
  databasesByConnection: {},
  loadingDatabasesByConnection: {},
  databaseListErrorByConnection: {},
  schemasByScope: {},
  loadingSchemasByScope: {},
  objectsByScope: {},
  loadingObjectsByScope: {},
  columnsByTableKey: {},
  loadingColumnsByTableKey: {},
  columnLoadRetryAfterByTableKey: {},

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
      const nextAutoRefreshByTabId = { ...state.autoRefreshByTabId };
      delete nextAutoRefreshByTabId[tabId];
      const nextResultsDiffByTabId = { ...state.resultsDiffByTabId };
      delete nextResultsDiffByTabId[tabId];
      const nextGridStagingByTabId = { ...state.gridStagingByTabId };
      delete nextGridStagingByTabId[tabId];

      return {
        tabs: nextTabs,
        activeTabId: nextActiveId,
        historyByTabId: nextHistoryByTabId,
        layoutOverrideByTabId: nextLayoutOverrideByTabId,
        autoRefreshByTabId: nextAutoRefreshByTabId,
        resultsDiffByTabId: nextResultsDiffByTabId,
        gridStagingByTabId: nextGridStagingByTabId,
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

      const contextChanged = nextDatabase !== target.database || nextSchema !== target.schema;
      const nextGridStagingByTabId = contextChanged
        ? (() => {
            const copy = { ...state.gridStagingByTabId };
            delete copy[tabId];
            return copy;
          })()
        : state.gridStagingByTabId;

      return {
        gridStagingByTabId: nextGridStagingByTabId,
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

    const retryAfter = get().columnLoadRetryAfterByTableKey[cacheKey];
    if (!force && retryAfter && retryAfter > Date.now()) {
      return [];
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
          const nextRetryAfter = { ...state.columnLoadRetryAfterByTableKey };
          delete nextRetryAfter[cacheKey];
          return {
            columnsByTableKey: {
              ...state.columnsByTableKey,
              [cacheKey]: columns,
            },
            loadingColumnsByTableKey: nextLoading,
            columnLoadRetryAfterByTableKey: nextRetryAfter,
          };
        });
        return columns;
      } catch {
        set((state) => {
          const nextLoading = { ...state.loadingColumnsByTableKey };
          delete nextLoading[cacheKey];
          return {
            loadingColumnsByTableKey: nextLoading,
            columnLoadRetryAfterByTableKey: {
              ...state.columnLoadRetryAfterByTableKey,
              [cacheKey]: Date.now() + COLUMN_FETCH_FAILURE_COOLDOWN_MS,
            },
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
      set({
        columnsByTableKey: {},
        loadingColumnsByTableKey: {},
        columnLoadRetryAfterByTableKey: {},
      });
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
      const nextRetryAfter: Record<string, number> = {};
      for (const [k, v] of Object.entries(state.columnLoadRetryAfterByTableKey)) {
        if (!k.startsWith(prefix)) nextRetryAfter[k] = v;
      }
      return {
        columnsByTableKey: nextCols,
        loadingColumnsByTableKey: nextLoading,
        columnLoadRetryAfterByTableKey: nextRetryAfter,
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

    let sqlToRun = (options?.selectedSql ?? tab.sql).trim();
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

    const editorSettings = useSettingsStore.getState().settings.editor;
    if (!options?.isAutoRefresh && editorSettings.autoFormatOnExecute) {
      const style = editorSettings.formatterStyle;
      try {
        if (options?.selectedSql) {
          const formattedSelection = formatSql(options.selectedSql, { style });
          if (formattedSelection && formattedSelection !== options.selectedSql) {
            const matchIdx = tab.sql.indexOf(options.selectedSql);
            if (matchIdx !== -1) {
              const nextFullSql =
                tab.sql.slice(0, matchIdx) +
                formattedSelection +
                tab.sql.slice(matchIdx + options.selectedSql.length);
              if (nextFullSql !== tab.sql) {
                get().updateTabSql(tabId, nextFullSql, {
                  selectionStart: matchIdx,
                  selectionEnd: matchIdx + formattedSelection.length,
                  kind: 'format',
                  label: 'formatação ao executar',
                });
              }
            }
            sqlToRun = formattedSelection.trim() || sqlToRun;
          }
        } else {
          const formattedFull = formatSql(tab.sql, { style });
          if (formattedFull && formattedFull !== tab.sql) {
            get().updateTabSql(tabId, formattedFull, {
              kind: 'format',
              label: 'formatação ao executar',
            });
            sqlToRun = formattedFull.trim() || sqlToRun;
          }
        }
      } catch {
        // Mantém o SQL original como fallback se a formatação falhar
      }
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

    set((state) => {
      const nextGridStagingByTabId = { ...state.gridStagingByTabId };
      delete nextGridStagingByTabId[tabId];
      return {
        gridStagingByTabId: nextGridStagingByTabId,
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
      };
    });

    try {
      const previousResult = tab.result;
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

      const finishedAtMs = Date.now();
      const computedDiff = options?.isAutoRefresh
        ? computeResultsDiff(previousResult, result, { nowMs: finishedAtMs })
        : null;

      set((state) => {
        const currentAutoRefresh = state.autoRefreshByTabId[tabId];
        const nextAutoRefreshByTabId =
          options?.isAutoRefresh && currentAutoRefresh
            ? {
                ...state.autoRefreshByTabId,
                [tabId]: {
                  ...currentAutoRefresh,
                  lastRefreshedAtMs: finishedAtMs,
                  lastError: null,
                  pauseReason:
                    currentAutoRefresh.pauseReason === 'backpressure'
                      ? null
                      : currentAutoRefresh.pauseReason,
                  secondsRemaining: currentAutoRefresh.intervalSeconds,
                },
              }
            : state.autoRefreshByTabId;

        const nextResultsDiffByTabId = { ...state.resultsDiffByTabId };
        if (options?.isAutoRefresh) {
          nextResultsDiffByTabId[tabId] = computedDiff;
        } else {
          delete nextResultsDiffByTabId[tabId];
        }

        return {
          autoRefreshByTabId: nextAutoRefreshByTabId,
          resultsDiffByTabId: nextResultsDiffByTabId,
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
        };
      });
    } catch (error) {
      const msg = cleanErrorMessage(error, 'Não foi possível executar a consulta SQL.');
      const durationMs = Date.now() - startedAtMs;
      const isCancelled = msg.toLowerCase().includes('cancelada');

      set((state) => {
        const currentAutoRefresh = state.autoRefreshByTabId[tabId];
        const nextAutoRefreshByTabId =
          options?.isAutoRefresh && currentAutoRefresh
            ? {
                ...state.autoRefreshByTabId,
                [tabId]: {
                  ...currentAutoRefresh,
                  status: 'paused' as const,
                  pauseReason: isCancelled ? ('cancelled' as const) : ('error' as const),
                  lastError: msg,
                },
              }
            : state.autoRefreshByTabId;

        return {
          autoRefreshByTabId: nextAutoRefreshByTabId,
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
        };
      });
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

    set((state) => {
      const nextGridStagingByTabId = { ...state.gridStagingByTabId };
      delete nextGridStagingByTabId[tabId];
      return {
        gridStagingByTabId: nextGridStagingByTabId,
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
      };
    });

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
    set((state) => {
      const nextGridStagingByTabId = { ...state.gridStagingByTabId };
      delete nextGridStagingByTabId[tabId];
      return {
        gridStagingByTabId: nextGridStagingByTabId,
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
      };
    }),

  clearScriptExecution: (tabId) =>
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId ? { ...t, scriptExecution: null } : t,
      ),
    })),

  clearTabResults: (tabId) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    if (!tab || tab.isRunning) return false;
    const hasAnything =
      tab.result !== null ||
      tab.error !== null ||
      Boolean(tab.scriptExecution) ||
      Boolean(get().autoRefreshByTabId[tabId]);
    if (!hasAnything) return false;

    set((state) => {
      const nextAutoRefreshByTabId = { ...state.autoRefreshByTabId };
      delete nextAutoRefreshByTabId[tabId];
      const nextResultsDiffByTabId = { ...state.resultsDiffByTabId };
      delete nextResultsDiffByTabId[tabId];
      const nextGridStagingByTabId = { ...state.gridStagingByTabId };
      delete nextGridStagingByTabId[tabId];

      return {
        autoRefreshByTabId: nextAutoRefreshByTabId,
        resultsDiffByTabId: nextResultsDiffByTabId,
        gridStagingByTabId: nextGridStagingByTabId,
        tabs: state.tabs.map((t) =>
          t.id === tabId
            ? {
                ...t,
                result: null,
                error: null,
                scriptExecution: null,
              }
            : t,
        ),
      };
    });
    return true;
  },

  startTabAutoRefresh: (tabId, options) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    if (!tab) {
      return { ok: false, reason: 'A aba selecionada não está mais disponível.' };
    }
    const candidateSql = (options.sql ?? tab.sql).trim();
    const validation = validateSqlForAutoRefresh(candidateSql);
    if (!validation.allowed) {
      return { ok: false, reason: validation.reason };
    }

    const intervalSeconds = clampAutoRefreshInterval(options.intervalSeconds);
    const isProductionWarning = Boolean(
      options.isProduction || options.environment === 'production',
    );

    set((state) => ({
      autoRefreshByTabId: {
        ...state.autoRefreshByTabId,
        [tabId]: {
          status: 'active',
          intervalSeconds,
          snapshotSql: candidateSql,
          secondsRemaining: intervalSeconds,
          lastRefreshedAtMs: state.autoRefreshByTabId[tabId]?.lastRefreshedAtMs ?? null,
          lastError: null,
          pauseReason: null,
          isProductionWarning,
        },
      },
    }));
    return { ok: true };
  },

  pauseTabAutoRefresh: (tabId, reason = 'manual') =>
    set((state) => {
      const current = state.autoRefreshByTabId[tabId];
      if (!current || current.status === 'idle') return state;
      return {
        autoRefreshByTabId: {
          ...state.autoRefreshByTabId,
          [tabId]: {
            ...current,
            status: 'paused',
            pauseReason: reason,
          },
        },
      };
    }),

  resumeTabAutoRefresh: (tabId) => {
    const current = get().autoRefreshByTabId[tabId];
    if (!current || !current.snapshotSql) {
      return { ok: false, reason: 'Nenhuma consulta aprovada para retomar.' };
    }
    const validation = validateSqlForAutoRefresh(current.snapshotSql);
    if (!validation.allowed) {
      set((state) => {
        const nextAutoRefreshByTabId = { ...state.autoRefreshByTabId };
        delete nextAutoRefreshByTabId[tabId];
        return { autoRefreshByTabId: nextAutoRefreshByTabId };
      });
      return { ok: false, reason: validation.reason };
    }

    set((state) => ({
      autoRefreshByTabId: {
        ...state.autoRefreshByTabId,
        [tabId]: {
          ...current,
          status: 'active',
          pauseReason: null,
          lastError: null,
          secondsRemaining: current.intervalSeconds,
        },
      },
    }));
    return { ok: true };
  },

  stopTabAutoRefresh: (tabId) =>
    set((state) => {
      if (!(tabId in state.autoRefreshByTabId)) return state;
      const nextAutoRefreshByTabId = { ...state.autoRefreshByTabId };
      delete nextAutoRefreshByTabId[tabId];
      return { autoRefreshByTabId: nextAutoRefreshByTabId };
    }),

  setTabAutoRefreshInterval: (tabId, intervalSeconds) =>
    set((state) => {
      const current = state.autoRefreshByTabId[tabId];
      if (!current) return state;
      const safe = clampAutoRefreshInterval(intervalSeconds);
      return {
        autoRefreshByTabId: {
          ...state.autoRefreshByTabId,
          [tabId]: {
            ...current,
            intervalSeconds: safe,
            secondsRemaining: current.status === 'active' ? safe : current.secondsRemaining,
          },
        },
      };
    }),

  tickTabAutoRefresh: async (tabId, options) => {
    const state = get();
    const current = state.autoRefreshByTabId[tabId];
    const tab = state.tabs.find((t) => t.id === tabId);
    if (!current || current.status !== 'active' || !tab) return;

    // Backpressure: aguarda a execução anterior concluir antes de iniciar o próximo ciclo.
    if (tab.isRunning) {
      if (current.pauseReason !== 'backpressure') {
        set((prev) => {
          const entry = prev.autoRefreshByTabId[tabId];
          if (!entry || entry.status !== 'active') return prev;
          return {
            autoRefreshByTabId: {
              ...prev.autoRefreshByTabId,
              [tabId]: { ...entry, pauseReason: 'backpressure', secondsRemaining: 0 },
            },
          };
        });
      }
      return;
    }

    if (current.secondsRemaining > 1) {
      set((prev) => {
        const entry = prev.autoRefreshByTabId[tabId];
        if (!entry || entry.status !== 'active') return prev;
        return {
          autoRefreshByTabId: {
            ...prev.autoRefreshByTabId,
            [tabId]: {
              ...entry,
              pauseReason: null,
              secondsRemaining: entry.secondsRemaining - 1,
            },
          },
        };
      });
      return;
    }

    const validation = validateSqlForAutoRefresh(current.snapshotSql);
    if (!validation.allowed) {
      set((prev) => {
        const entry = prev.autoRefreshByTabId[tabId];
        if (!entry) return prev;
        return {
          autoRefreshByTabId: {
            ...prev.autoRefreshByTabId,
            [tabId]: {
              ...entry,
              status: 'paused',
              pauseReason: 'error',
              lastError: validation.reason ?? 'A consulta salva deixou de ser permitida.',
            },
          },
        };
      });
      return;
    }

    set((prev) => {
      const entry = prev.autoRefreshByTabId[tabId];
      if (!entry || entry.status !== 'active') return prev;
      return {
        autoRefreshByTabId: {
          ...prev.autoRefreshByTabId,
          [tabId]: {
            ...entry,
            pauseReason: null,
            secondsRemaining: entry.intervalSeconds,
          },
        },
      };
    });

    await get().executeTabQuery(tabId, {
      ...options,
      selectedSql: current.snapshotSql,
      isAutoRefresh: true,
    });
  },

  pauseAllAutoRefreshByVisibility: () =>
    set((state) => {
      let changed = false;
      const next: Record<string, TabAutoRefreshState> = {};
      for (const [id, entry] of Object.entries(state.autoRefreshByTabId)) {
        if (entry.status === 'active') {
          changed = true;
          next[id] = { ...entry, status: 'paused', pauseReason: 'visibility' };
        } else {
          next[id] = entry;
        }
      }
      return changed ? { autoRefreshByTabId: next } : state;
    }),

  resumeAutoRefreshAfterVisibility: () =>
    set((state) => {
      let changed = false;
      const next: Record<string, TabAutoRefreshState> = {};
      for (const [id, entry] of Object.entries(state.autoRefreshByTabId)) {
        if (entry.status === 'paused' && entry.pauseReason === 'visibility') {
          changed = true;
          next[id] = {
            ...entry,
            status: 'active',
            pauseReason: null,
            secondsRemaining: entry.intervalSeconds,
          };
        } else {
          next[id] = entry;
        }
      }
      return changed ? { autoRefreshByTabId: next } : state;
    }),

  pauseAutoRefreshForConnection: (connectionId, reason = 'disconnected') =>
    set((state) => {
      const connTabIds = new Set(
        state.tabs.filter((t) => t.connectionId === connectionId).map((t) => t.id),
      );
      let changed = false;
      const next: Record<string, TabAutoRefreshState> = {};
      for (const [id, entry] of Object.entries(state.autoRefreshByTabId)) {
        if (connTabIds.has(id) && entry.status === 'active') {
          changed = true;
          next[id] = { ...entry, status: 'paused', pauseReason: reason };
        } else {
          next[id] = entry;
        }
      }
      return changed ? { autoRefreshByTabId: next } : state;
    }),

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
    if (get().autoRefreshByTabId[tabId]?.status === 'active') {
      get().pauseTabAutoRefresh(tabId, 'cancelled');
    }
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
      const nextRetryAfterColumns: Record<string, number> = {};
      for (const [k, v] of Object.entries(state.columnLoadRetryAfterByTableKey)) {
        if (!k.startsWith(prefix)) nextRetryAfterColumns[k] = v;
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
      const nextAutoRefreshByTabId: Record<string, TabAutoRefreshState> = {};
      for (const [k, v] of Object.entries(state.autoRefreshByTabId)) {
        if (!closedTabIds.has(k)) nextAutoRefreshByTabId[k] = v;
      }
      const nextResultsDiffByTabId: Record<string, ResultsDiffSummary | null> = {};
      for (const [k, v] of Object.entries(state.resultsDiffByTabId)) {
        if (!closedTabIds.has(k)) nextResultsDiffByTabId[k] = v;
      }
      const nextGridStagingByTabId: Record<string, TabGridStagingState> = {};
      for (const [k, v] of Object.entries(state.gridStagingByTabId)) {
        if (!closedTabIds.has(k)) nextGridStagingByTabId[k] = v;
      }

      return {
        tabs: nextTabs,
        activeTabId: activeStillExists ? state.activeTabId : (nextTabs[0]?.id ?? null),
        historyByTabId: nextHistoryByTabId,
        layoutOverrideByTabId: nextLayoutOverrideByTabId,
        autoRefreshByTabId: nextAutoRefreshByTabId,
        resultsDiffByTabId: nextResultsDiffByTabId,
        gridStagingByTabId: nextGridStagingByTabId,
        databasesByConnection: nextDatabases,
        loadingDatabasesByConnection: nextLoadingDbs,
        databaseListErrorByConnection: nextDbErrors,
        schemasByScope: nextSchemas,
        loadingSchemasByScope: nextLoadingSchemas,
        objectsByScope: nextObjects,
        loadingObjectsByScope: nextLoadingObjects,
        columnsByTableKey: nextColumns,
        loadingColumnsByTableKey: nextLoadingColumns,
        columnLoadRetryAfterByTableKey: nextRetryAfterColumns,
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

  stageGridCellEdit: (tabId, rowIndex, columnName, newValue) => {
    const state = get();
    const tab = state.tabs.find((t) => t.id === tabId);
    if (!tab || tab.isRunning) return false;
    const currentStaging = state.gridStagingByTabId[tabId];
    if (currentStaging?.isSaving) return false;

    const effectiveResult = tab.scriptExecution
      ? (tab.scriptExecution.selectedStepIndex !== null
          ? tab.scriptExecution.steps.find(
              (s) => s.index === tab.scriptExecution?.selectedStepIndex,
            )?.result ?? tab.result
          : tab.result)
      : tab.result;

    if (!effectiveResult || rowIndex < 0 || rowIndex >= effectiveResult.rows.length) {
      return false;
    }

    const cellCheck = evaluateCellEditability(effectiveResult.editability, columnName);
    if (!cellCheck.editable || !cellCheck.binding) {
      return false;
    }

    const originalValue = effectiveResult.rows[rowIndex][columnName];
    const nextStaging = stageGridCellEditPure(currentStaging, {
      rowIndex,
      columnName,
      sourceColumnName: cellCheck.binding.sourceColumnName,
      originalValue,
      newValue,
    });

    set((prev) => {
      const currentAuto = prev.autoRefreshByTabId[tabId];
      const nextAutoRefresh =
        currentAuto && currentAuto.status === 'active' && hasPendingGridEdits(nextStaging)
          ? {
              ...prev.autoRefreshByTabId,
              [tabId]: {
                ...currentAuto,
                status: 'paused' as const,
                pauseReason: 'manual' as const,
              },
            }
          : prev.autoRefreshByTabId;

      return {
        autoRefreshByTabId: nextAutoRefresh,
        gridStagingByTabId: {
          ...prev.gridStagingByTabId,
          [tabId]: nextStaging,
        },
      };
    });

    return true;
  },

  revertGridCellEdit: (tabId, rowIndex, columnName) =>
    set((state) => {
      const current = state.gridStagingByTabId[tabId];
      if (!current || current.isSaving) return state;
      const next = revertGridCellEditPure(current, rowIndex, columnName);
      return {
        gridStagingByTabId: {
          ...state.gridStagingByTabId,
          [tabId]: next,
        },
      };
    }),

  insertGridRow: (tabId, insertAfterRowIndex = null) => {
    const state = get();
    const tab = state.tabs.find((t) => t.id === tabId);
    const currentStaging = state.gridStagingByTabId[tabId];
    if (!tab || tab.isRunning || currentStaging?.isSaving) return null;

    const selectedStepIdx = tab.scriptExecution?.selectedStepIndex ?? null;
    const effectiveResult = tab.scriptExecution
      ? (selectedStepIdx !== null
          ? tab.scriptExecution.steps.find((s) => s.index === selectedStepIdx)?.result ?? tab.result
          : tab.result)
      : tab.result;

    if (!effectiveResult?.editability?.editable) return null;

    const { state: nextStaging, draftRow } = insertGridDraftRowPure(
      currentStaging,
      effectiveResult.editability,
      { insertAfterRowIndex },
    );

    set((prev) => {
      const currentAuto = prev.autoRefreshByTabId[tabId];
      const nextAutoRefresh =
        currentAuto && currentAuto.status === 'active'
          ? {
              ...prev.autoRefreshByTabId,
              [tabId]: {
                ...currentAuto,
                status: 'paused' as const,
                pauseReason: 'manual' as const,
              },
            }
          : prev.autoRefreshByTabId;
      return {
        autoRefreshByTabId: nextAutoRefresh,
        gridStagingByTabId: {
          ...prev.gridStagingByTabId,
          [tabId]: nextStaging,
        },
      };
    });

    return draftRow.draftId;
  },

  duplicateGridRow: (tabId, sourceRowIndex) => {
    const state = get();
    const tab = state.tabs.find((t) => t.id === tabId);
    const currentStaging = state.gridStagingByTabId[tabId];
    if (!tab || tab.isRunning || currentStaging?.isSaving) return null;

    const selectedStepIdx = tab.scriptExecution?.selectedStepIndex ?? null;
    const effectiveResult = tab.scriptExecution
      ? (selectedStepIdx !== null
          ? tab.scriptExecution.steps.find((s) => s.index === selectedStepIdx)?.result ?? tab.result
          : tab.result)
      : tab.result;

    if (!effectiveResult?.editability?.editable) return null;
    const sourceRow = effectiveResult.rows[sourceRowIndex];
    if (!sourceRow) return null;

    const { state: nextStaging, draftRow } = duplicateGridRowPure(currentStaging, {
      editability: effectiveResult.editability,
      sourceRow,
      sourceRowIndex,
    });

    set((prev) => {
      const currentAuto = prev.autoRefreshByTabId[tabId];
      const nextAutoRefresh =
        currentAuto && currentAuto.status === 'active'
          ? {
              ...prev.autoRefreshByTabId,
              [tabId]: {
                ...currentAuto,
                status: 'paused' as const,
                pauseReason: 'manual' as const,
              },
            }
          : prev.autoRefreshByTabId;
      return {
        autoRefreshByTabId: nextAutoRefresh,
        gridStagingByTabId: {
          ...prev.gridStagingByTabId,
          [tabId]: nextStaging,
        },
      };
    });

    return draftRow.draftId;
  },

  stageInsertedRowCellEdit: (tabId, draftId, columnName, value, options) => {
    const state = get();
    const tab = state.tabs.find((t) => t.id === tabId);
    const currentStaging = state.gridStagingByTabId[tabId];
    if (!tab || tab.isRunning || !currentStaging || currentStaging.isSaving) return false;

    const selectedStepIdx = tab.scriptExecution?.selectedStepIndex ?? null;
    const effectiveResult = tab.scriptExecution
      ? (selectedStepIdx !== null
          ? tab.scriptExecution.steps.find((s) => s.index === selectedStepIdx)?.result ?? tab.result
          : tab.result)
      : tab.result;

    const check = evaluateCellEditability(effectiveResult?.editability, columnName);
    if (!check.editable) return false;

    const nextStaging = stageInsertedRowCellEditPure(currentStaging, {
      draftId,
      columnName,
      value,
      useDefault: options?.useDefault,
    });

    set((prev) => ({
      gridStagingByTabId: {
        ...prev.gridStagingByTabId,
        [tabId]: nextStaging,
      },
    }));

    return true;
  },

  revertInsertedRow: (tabId, draftId) =>
    set((state) => {
      const current = state.gridStagingByTabId[tabId];
      if (!current || current.isSaving) return state;
      return {
        gridStagingByTabId: {
          ...state.gridStagingByTabId,
          [tabId]: revertInsertedRowPure(current, draftId),
        },
      };
    }),

  toggleDeleteGridRow: (tabId, rowIndex) =>
    set((state) => {
      const tab = state.tabs.find((t) => t.id === tabId);
      const current = state.gridStagingByTabId[tabId];
      if (!tab || tab.isRunning || current?.isSaving) return state;
      const selectedStepIdx = tab.scriptExecution?.selectedStepIndex ?? null;
      const effectiveResult = tab.scriptExecution
        ? (selectedStepIdx !== null
            ? tab.scriptExecution.steps.find((s) => s.index === selectedStepIdx)?.result ?? tab.result
            : tab.result)
        : tab.result;
      if (!effectiveResult?.editability?.editable) return state;
      return {
        gridStagingByTabId: {
          ...state.gridStagingByTabId,
          [tabId]: toggleDeleteGridRowPure(current, rowIndex, effectiveResult.rows.length),
        },
      };
    }),

  markGridRowsForDelete: (tabId, rowIndices) =>
    set((state) => {
      const tab = state.tabs.find((t) => t.id === tabId);
      const current = state.gridStagingByTabId[tabId];
      if (!tab || tab.isRunning || current?.isSaving) return state;
      const selectedStepIdx = tab.scriptExecution?.selectedStepIndex ?? null;
      const effectiveResult = tab.scriptExecution
        ? (selectedStepIdx !== null
            ? tab.scriptExecution.steps.find((s) => s.index === selectedStepIdx)?.result ?? tab.result
            : tab.result)
        : tab.result;
      if (!effectiveResult?.editability?.editable) return state;
      return {
        gridStagingByTabId: {
          ...state.gridStagingByTabId,
          [tabId]: markGridRowsForDeletePure(current, rowIndices, effectiveResult.rows.length),
        },
      };
    }),

  unmarkGridRowsForDelete: (tabId, rowIndices) =>
    set((state) => {
      const current = state.gridStagingByTabId[tabId];
      if (!current || current.isSaving) return state;
      return {
        gridStagingByTabId: {
          ...state.gridStagingByTabId,
          [tabId]: unmarkGridRowsForDeletePure(current, rowIndices),
        },
      };
    }),

  discardGridEdits: (tabId) =>
    set((state) => {
      const current = state.gridStagingByTabId[tabId];
      if (current?.isSaving) return state;
      return {
        gridStagingByTabId: {
          ...state.gridStagingByTabId,
          [tabId]: revertAllGridEdits(),
        },
      };
    }),

  clearGridStagingFeedback: (tabId) =>
    set((state) => {
      const current = state.gridStagingByTabId[tabId];
      if (!current) return state;
      return {
        gridStagingByTabId: {
          ...state.gridStagingByTabId,
          [tabId]: {
            ...current,
            lastError: null,
            lastSuccessMessage: null,
          },
        },
      };
    }),

  saveGridEdits: async (tabId, options) => {
    const state = get();
    const tab = state.tabs.find((t) => t.id === tabId);
    const staging = state.gridStagingByTabId[tabId];
    if (!tab || tab.isRunning || tab.transaction.isCommitting || tab.transaction.isRollingBack) {
      return { ok: false, error: 'A aba está ocupada no momento.' };
    }
    if (!staging || !hasPendingGridEdits(staging)) {
      return { ok: false, error: 'Não há alterações pendentes para salvar.' };
    }
    if (staging.isSaving) {
      return { ok: false, error: 'Salvamento já está em andamento.' };
    }

    const selectedStepIdx = tab.scriptExecution?.selectedStepIndex ?? null;
    const effectiveResult = tab.scriptExecution
      ? (selectedStepIdx !== null
          ? tab.scriptExecution.steps.find((s) => s.index === selectedStepIdx)?.result ?? tab.result
          : tab.result)
      : tab.result;

    if (!effectiveResult?.editability?.editable || !effectiveResult.editability.target) {
      return { ok: false, error: 'Este resultado não permite edição direta.' };
    }

    const updates = buildGridRowUpdatesPayload(effectiveResult, staging);
    const inserts = buildGridRowInsertsPayload(effectiveResult, staging);
    const deletes = buildGridRowDeletesPayload(effectiveResult, staging);
    if (updates.length === 0 && inserts.length === 0 && deletes.length === 0) {
      return { ok: false, error: 'Não há alterações válidas para aplicar.' };
    }

    const api = getBridge();
    if (!api || typeof api.applyGridEdits !== 'function') {
      const msg = 'Serviço de persistência de edições indisponível fora do aplicativo desktop.';
      set((prev) => ({
        gridStagingByTabId: {
          ...prev.gridStagingByTabId,
          [tabId]: {
            ...(prev.gridStagingByTabId[tabId] ?? createInitialGridStagingState()),
            isSaving: false,
            lastError: msg,
            lastSuccessMessage: null,
          },
        },
      }));
      return { ok: false, error: msg };
    }

    const connection = useConnectionsStore
      .getState()
      .connections.find((c) => c.id === tab.connectionId);
    const engine: DatabaseEngine = options?.engine ?? connection?.engine ?? 'postgresql';
    const preview = buildGridEditsPreviewSql({ engine, result: effectiveResult, staging });

    const currentTx = tab.transaction;
    const shouldUseTransaction =
      currentTx.inTransaction ||
      currentTx.mode === 'manual' ||
      currentTx.mode === 'smart';
    const willStartNewTransaction = shouldUseTransaction && !currentTx.inTransaction;
    const startedAtIso = new Date().toISOString();
    const startedAtMs = Date.now();

    set((prev) => ({
      gridStagingByTabId: {
        ...prev.gridStagingByTabId,
        [tabId]: {
          ...staging,
          isSaving: true,
          lastError: null,
          lastSuccessMessage: null,
        },
      },
    }));

    try {
      const res = await api.applyGridEdits({
        connectionId: tab.connectionId,
        tabId: tab.id,
        target: effectiveResult.editability.target,
        updates,
        ...(inserts.length > 0 ? { inserts } : {}),
        ...(deletes.length > 0 ? { deletes } : {}),
        ...(shouldUseTransaction
          ? {
              useTransaction: true,
              isolationLevel: currentTx.isolationLevel,
            }
          : {}),
        ...(tab.database ? { database: tab.database } : {}),
        ...(tab.schema ? { schema: tab.schema } : {}),
      });

      const updatedResult = applyStagedEditsToResult(effectiveResult, staging);
      const primaryLogType: TransactionLogEntry['type'] =
        deletes.length > 0 && updates.length === 0 && inserts.length === 0
          ? 'DELETE'
          : inserts.length > 0 && updates.length === 0 && deletes.length === 0
            ? 'INSERT'
            : 'UPDATE';
      const totalAffected =
        res.updatedRows + (res.insertedRows ?? 0) + (res.deletedRows ?? 0);

      set((prev) => ({
        gridStagingByTabId: {
          ...prev.gridStagingByTabId,
          [tabId]: {
            editsByCellKey: {},
            insertedRows: [],
            deletedRowIndices: {},
            isSaving: false,
            lastError: null,
            lastSuccessMessage: res.message,
          },
        },
        tabs: prev.tabs.map((t) => {
          if (t.id !== tabId) return t;
          const tx = t.transaction;
          const inTabTx = res.inTabTransaction || tx.inTransaction;
          const nextTxNumber =
            willStartNewTransaction && res.inTabTransaction
              ? tx.transactionNumber + 1
              : inTabTx
                ? Math.max(1, tx.transactionNumber)
                : 0;

          const addedEntries: TransactionLogEntry[] = [];
          if (willStartNewTransaction && res.inTabTransaction) {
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
            type: primaryLogType,
            sql: preview.fullSql || 'Edição inline na grade de resultados',
            durationMs: res.executionTimeMs,
            affectedRows: totalAffected,
            status: 'success',
            resultMessage: res.message,
            isModifying: true,
          });

          const nextScriptExecution =
            t.scriptExecution && selectedStepIdx !== null
              ? {
                  ...t.scriptExecution,
                  steps: t.scriptExecution.steps.map((s) =>
                    s.index === selectedStepIdx ? { ...s, result: updatedResult } : s,
                  ),
                }
              : t.scriptExecution;

          return {
            ...t,
            result: updatedResult,
            ...(nextScriptExecution !== undefined ? { scriptExecution: nextScriptExecution } : {}),
            transaction: {
              ...tx,
              inTransaction: inTabTx,
              transactionNumber: inTabTx ? nextTxNumber : tx.transactionNumber,
              pendingCount: res.inTabTransaction ? tx.pendingCount + 1 : tx.pendingCount,
              startedAt:
                willStartNewTransaction && res.inTabTransaction ? startedAtIso : tx.startedAt,
              log: appendLogEntries(tx.log, addedEntries),
            },
          };
        }),
      }));

      return { ok: true, message: res.message };
    } catch (error) {
      const msg = cleanErrorMessage(
        error,
        'Não foi possível salvar as alterações da grade de resultados.',
      );
      const durationMs = Date.now() - startedAtMs;

      set((prev) => ({
        gridStagingByTabId: {
          ...prev.gridStagingByTabId,
          [tabId]: {
            ...(prev.gridStagingByTabId[tabId] ?? staging),
            isSaving: false,
            lastError: msg,
            lastSuccessMessage: null,
          },
        },
        tabs: prev.tabs.map((t) => {
          if (t.id !== tabId) return t;
          const tx = t.transaction;
          const nextTxNumber = tx.inTransaction ? Math.max(1, tx.transactionNumber) : 0;
          return {
            ...t,
            transaction: {
              ...tx,
              log: appendLogEntries(tx.log, [
                {
                  id: createId('txlog'),
                  transactionNumber: nextTxNumber,
                  timestamp: new Date().toISOString(),
                  type: 'UPDATE',
                  sql: preview.fullSql || 'Edição inline na grade de resultados',
                  durationMs,
                  status: 'error',
                  resultMessage: msg,
                  isModifying: true,
                },
              ]),
            },
          };
        }),
      }));

      return { ok: false, error: msg };
    }
  },
}));
