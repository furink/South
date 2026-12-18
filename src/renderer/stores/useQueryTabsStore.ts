import { create } from 'zustand';
import type {
  ConnectionConfig,
  DatabaseObjectNode,
  DestructiveActionPolicy,
  QueryExecutionResult,
  QueryTab as SharedQueryTab,
  QueryTabDatabaseContext,
} from '../../shared/database';
import type { ConnectionEnvironment, DatabaseEngine } from '../../shared/ipc';
import {
  detectDestructiveSql,
  formatSql,
  type AutocompleteItem,
  type DestructiveFinding,
  type DestructiveSeverity,
  type SqlFormatterOptions,
  type SqlFormatterStyle,
} from '../utils/sqlTools';
import { cleanErrorMessage } from '../utils/errorMessage';
import type { ConnectionExplorerState } from './useObjectExplorerStore';
import { useConnectionsStore } from './useConnectionsStore';
import { resolveEffectiveDestructivePolicy, useSettingsStore } from './useSettingsStore';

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
}

export type QueryTab = SharedQueryTab<PendingQueryConfirmation>;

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
      detail: 'Esquema',
      database: activeDb || undefined,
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
              detail: child.schema ?? child.parentObject,
              database: itemDb,
              schema: child.schema,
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
          });
        }
      }
    }
  }

  return items;
}

interface QueryTabsState {
  tabs: QueryTab[];
  activeTabId: string | null;
  databasesByConnection: Record<string, string[]>;
  loadingDatabasesByConnection: Record<string, boolean>;
  databaseListErrorByConnection: Record<string, string | null>;
  schemasByScope: Record<string, string[]>;
  loadingSchemasByScope: Record<string, boolean>;
  objectsByScope: Record<string, AutocompleteItem[]>;
  loadingObjectsByScope: Record<string, boolean>;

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
  updateTabSql: (tabId: string, sql: string) => void;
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
  formatTabSql: (tabId: string, styleOrOptions?: SqlFormatterStyle | SqlFormatterOptions) => void;
  executeTabQuery: (tabId: string, options?: ExecuteTabQueryOptions) => Promise<void>;
  estimateAffectedRows: (tabId: string) => Promise<void>;
  cancelTabQuery: (tabId: string) => Promise<void>;
  dismissConfirmation: (tabId: string) => void;
  closeTabsForConnection: (connectionId: string) => void;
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

export const useQueryTabsStore = create<QueryTabsState>((set, get) => ({
  tabs: [],
  activeTabId: null,
  databasesByConnection: {},
  loadingDatabasesByConnection: {},
  databaseListErrorByConnection: {},
  schemasByScope: {},
  loadingSchemasByScope: {},
  objectsByScope: {},
  loadingObjectsByScope: {},

  openNewTab: (connectionId, initialSql = '', title, initialContext) => {
    const existingForConn = get().tabs.filter((t) => t.connectionId === connectionId);
    const nextNumber = existingForConn.length + 1;
    const id = createId('tab');
    const defaultMaxRows = useSettingsStore.getState().settings.editor.defaultMaxRows;
    const connection = useConnectionsStore
      .getState()
      .connections.find((c) => c.id === connectionId);
    const resolvedContext = resolveDefaultTabContext(connection, initialContext);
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
    };

    set((state) => ({
      tabs: [...state.tabs, newTab],
      activeTabId: id,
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

  setTabDatabaseContext: (tabId, context) =>
    set((state) => {
      const target = state.tabs.find((t) => t.id === tabId);
      if (!target || target.isRunning) return state;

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

  formatTabSql: (tabId, styleOrOptions) => {
    const resolvedStyleOrOptions =
      styleOrOptions ?? useSettingsStore.getState().settings.editor.formatterStyle;
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === tabId ? { ...tab, sql: formatSql(tab.sql, resolvedStyleOrOptions) } : tab,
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
        ...(tab.database ? { database: tab.database } : {}),
        ...(tab.schema ? { schema: tab.schema } : {}),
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

      return {
        tabs: nextTabs,
        activeTabId: activeStillExists ? state.activeTabId : (nextTabs[0]?.id ?? null),
        databasesByConnection: nextDatabases,
        loadingDatabasesByConnection: nextLoadingDbs,
        databaseListErrorByConnection: nextDbErrors,
        schemasByScope: nextSchemas,
        loadingSchemasByScope: nextLoadingSchemas,
        objectsByScope: nextObjects,
        loadingObjectsByScope: nextLoadingObjects,
      };
    });
  },
}));
