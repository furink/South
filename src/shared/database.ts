import type { ConnectionEnvironment, DatabaseEngine } from './ipc';

export const DEFAULT_PORTS: Record<DatabaseEngine, number> = {
  postgresql: 5432,
  mysql: 3306,
  mssql: 1433,
};

export interface SslConfig {
  enabled: boolean;
  rejectUnauthorized: boolean;
}

export type SshAuthMethod = 'password' | 'privateKey';

export interface SshConfig {
  enabled: boolean;
  host: string;
  port: number;
  username: string;
  authMethod: SshAuthMethod;
  privateKeyPath?: string;
}

export type DestructiveActionPolicy = 'disabled' | 'confirm' | 'strict_confirm' | 'block';

export const VALID_DESTRUCTIVE_ACTION_POLICIES: readonly DestructiveActionPolicy[] = [
  'disabled',
  'confirm',
  'strict_confirm',
  'block',
] as const;

export function isDestructiveActionPolicy(value: unknown): value is DestructiveActionPolicy {
  return (
    typeof value === 'string' &&
    VALID_DESTRUCTIVE_ACTION_POLICIES.includes(value as DestructiveActionPolicy)
  );
}

export type TransactionMode = 'auto' | 'manual' | 'smart';

export const VALID_TRANSACTION_MODES: readonly TransactionMode[] = [
  'auto',
  'manual',
  'smart',
] as const;

export function isTransactionMode(value: unknown): value is TransactionMode {
  return (
    typeof value === 'string' &&
    VALID_TRANSACTION_MODES.includes(value as TransactionMode)
  );
}

export type TransactionIsolationLevel =
  | 'read_uncommitted'
  | 'read_committed'
  | 'repeatable_read'
  | 'serializable';

export const VALID_TRANSACTION_ISOLATION_LEVELS: readonly TransactionIsolationLevel[] = [
  'read_uncommitted',
  'read_committed',
  'repeatable_read',
  'serializable',
] as const;

export function isTransactionIsolationLevel(value: unknown): value is TransactionIsolationLevel {
  return (
    typeof value === 'string' &&
    VALID_TRANSACTION_ISOLATION_LEVELS.includes(value as TransactionIsolationLevel)
  );
}

export type TransactionLogEntryType =
  | 'SELECT'
  | 'INSERT'
  | 'UPDATE'
  | 'DELETE'
  | 'DDL'
  | 'BEGIN'
  | 'COMMIT'
  | 'ROLLBACK'
  | 'ISOLATION'
  | 'OTHER';

export type TransactionLogStatus = 'success' | 'error' | 'cancelled';

export interface TransactionLogEntry {
  id: string;
  transactionNumber: number;
  timestamp: string;
  type: TransactionLogEntryType;
  sql: string;
  durationMs: number;
  affectedRows?: number;
  rowCount?: number;
  status: TransactionLogStatus;
  resultMessage: string;
  isModifying: boolean;
}

export interface QueryTabTransactionState {
  mode: TransactionMode;
  isolationLevel: TransactionIsolationLevel;
  inTransaction: boolean;
  pendingCount: number;
  transactionNumber: number;
  isCommitting: boolean;
  isRollingBack: boolean;
  startedAt: string | null;
  log: TransactionLogEntry[];
}

export interface TransactionTabRequest extends QueryTabDatabaseContext {
  connectionId: string;
  tabId: string;
  isolationLevel?: TransactionIsolationLevel;
}

export interface TransactionIsolationRequest {
  connectionId: string;
  tabId: string;
  isolationLevel: TransactionIsolationLevel;
}

export interface TransactionActionResult {
  connectionId: string;
  tabId: string;
  inTransaction: boolean;
  isolationLevel: TransactionIsolationLevel;
  message: string;
  executionTimeMs: number;
}

export interface ConnectionConfig {
  id: string;
  name: string;
  engine: DatabaseEngine;
  environment: ConnectionEnvironment;
  destructivePolicy?: DestructiveActionPolicy;
  group?: string;
  host: string;
  port: number;
  database: string;
  username: string;
  ssl: SslConfig;
  ssh: SshConfig;
  hasPassword: boolean;
  hasSshSecret: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ConnectionSavePayload {
  id?: string;
  name: string;
  engine: DatabaseEngine;
  environment: ConnectionEnvironment;
  destructivePolicy?: DestructiveActionPolicy;
  group?: string;
  host: string;
  port: number;
  database: string;
  username: string;
  password?: string;
  clearPassword?: boolean;
  ssl: SslConfig;
  ssh: SshConfig;
  sshPassword?: string;
  sshPassphrase?: string;
  clearSshSecret?: boolean;
}

export interface ConnectionTestPayload {
  id?: string;
  engine: DatabaseEngine;
  host: string;
  port: number;
  database: string;
  username: string;
  password?: string;
  ssl: SslConfig;
  ssh: SshConfig;
  sshPassword?: string;
  sshPassphrase?: string;
}

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface ResolvedEndpoint {
  host: string;
  port: number;
}

export interface ConnectionTestResult {
  success: boolean;
  latencyMs: number;
  serverVersion?: string;
  message: string;
}

export interface ConnectionSessionResult {
  connectionId: string;
  status: ConnectionStatus;
  message: string;
}

export interface ConnectDatabaseOptions {
  transientPassword?: string;
}

export type ImportSourceKind =
  | 'dbeaver'
  | 'mysql-workbench'
  | 'pgadmin'
  | 'heidisql'
  | 'datagrip'
  | 'env'
  | 'docker-compose'
  | 'connection-string';

export interface ImportedConnectionCandidate {
  candidateId: string;
  source: ImportSourceKind;
  sourceLabel: string;
  sourcePath?: string;
  name: string;
  engine: DatabaseEngine;
  environment: ConnectionEnvironment;
  destructivePolicy?: DestructiveActionPolicy;
  group?: string;
  host: string;
  port: number;
  database: string;
  username: string;
  ssl: SslConfig;
  ssh: SshConfig;
}

export interface ImportUnsupportedSummary {
  engineName: string;
  count: number;
  source: ImportSourceKind;
}

export interface ImportScanResult {
  candidates: ImportedConnectionCandidate[];
  unsupported: ImportUnsupportedSummary[];
  scannedSources: string[];
  warnings: string[];
}

export interface ImportPickSourceRequest {
  mode: 'file' | 'directory';
}

export interface ImportParseContentRequest {
  content: string;
  fileName?: string;
}

export interface TcpProbeTarget {
  candidateId: string;
  host: string;
  port: number;
}

export interface TcpProbeResult {
  candidateId: string;
  reachable: boolean;
  latencyMs: number;
  message: string;
}

export type ImportDuplicateResolution = 'skip' | 'copy' | 'update';

export interface ImportCommitItem {
  candidateId: string;
  action: 'create' | 'copy' | 'update';
  existingConnectionId?: string;
  payload: ConnectionSavePayload;
}

export interface ImportCommitResult {
  importedCount: number;
  updatedCount: number;
  failed: Array<{ candidateId: string; name: string; message: string }>;
  connections: ConnectionConfig[];
}

export interface QueryColumn {
  name: string;
  dataType: string;
}

export interface QueryTabDatabaseContext {
  database?: string;
  schema?: string;
}

export type ScriptErrorMode = 'stop-on-error' | 'continue-on-error';
export type ScriptTransactionPolicy = 'default' | 'all-or-nothing' | 'dry-run';
export type ScriptStepStatus =
  | 'pending'
  | 'running'
  | 'success'
  | 'error'
  | 'skipped'
  | 'cancelled';

export interface ScriptStepState {
  index: number;
  sql: string;
  commandPreview: string;
  startOffset: number;
  endOffset: number;
  startLine: number;
  endLine: number;
  status: ScriptStepStatus;
  executionTimeMs?: number;
  rowCount?: number;
  affectedRows?: number;
  message?: string;
  error?: string;
  result?: QueryExecutionResult;
  useDatabaseTarget?: string;
}

export interface ScriptExecutionState {
  isRunning: boolean;
  totalSteps: number;
  completedSteps: number;
  currentStepIndex: number | null;
  failedStepIndex: number | null;
  selectedStepIndex: number | null;
  errorMode: ScriptErrorMode;
  transactionPolicy: ScriptTransactionPolicy;
  startedAtMs: number;
  finishedAtMs: number | null;
  wasCancelled: boolean;
  rolledBackAutomatically: boolean;
  dryRunPendingCommit: boolean;
  steps: ScriptStepState[];
}

export interface QueryTab<TPendingConfirmation = unknown> extends QueryTabDatabaseContext {
  id: string;
  connectionId: string;
  title: string;
  sql: string;
  maxRows: number;
  isRunning: boolean;
  activeQueryId: string | null;
  result: QueryExecutionResult | null;
  error: string | null;
  pendingConfirmation: TPendingConfirmation | null;
  transaction: QueryTabTransactionState;
  scriptExecution?: ScriptExecutionState | null;
}

export interface QueryExecutionRequest extends QueryTabDatabaseContext {
  queryId: string;
  connectionId: string;
  tabId?: string;
  sql: string;
  maxRows?: number;
  useTransaction?: boolean;
  isolationLevel?: TransactionIsolationLevel;
}

export interface QueryExecutionOptions extends QueryTabDatabaseContext {
  tabId?: string;
  maxRows?: number;
  signal?: AbortSignal;
  useTransaction?: boolean;
  isolationLevel?: TransactionIsolationLevel;
}

export type GridEditabilityKeyKind = 'primary_key' | 'unique_index';

export type GridReadOnlyReasonCode =
  | 'not_select'
  | 'multiple_statements'
  | 'multiple_tables_or_join'
  | 'set_operation'
  | 'aggregation_or_group_by'
  | 'distinct_query'
  | 'derived_or_cte_source'
  | 'view_or_non_base_table'
  | 'missing_key_column'
  | 'key_columns_not_selected'
  | 'duplicate_column_names'
  | 'unresolvable_source';

export interface GridEditableTableRef {
  table: string;
  schema?: string;
  database?: string;
}

export interface GridEditableColumnBinding {
  resultColumnName: string;
  sourceColumnName: string;
  editable: boolean;
  readOnlyReason?: string;
  isKeyColumn: boolean;
  isUnique?: boolean;
  isAutoIncrement?: boolean;
  hasDefault?: boolean;
  defaultValue?: string | null;
  dataType?: string;
  nullable?: boolean;
}

export interface QueryEditabilityMetadata {
  editable: boolean;
  reason?: string;
  reasonCode?: GridReadOnlyReasonCode;
  target?: GridEditableTableRef;
  keyKind?: GridEditabilityKeyKind;
  keyConstraintName?: string;
  keyColumns: string[];
  keyResultColumns: string[];
  columns: GridEditableColumnBinding[];
}

export interface GridCellChangePayload {
  column: string;
  value: unknown;
}

export interface GridKeyMatchValue {
  column: string;
  value: unknown;
}

export interface GridRowUpdatePayload {
  rowIndex: number;
  keys: GridKeyMatchValue[];
  changes: GridCellChangePayload[];
}

export interface GridRowInsertPayload {
  draftId: string;
  values: GridCellChangePayload[];
  omitColumns: string[];
}

export interface GridRowDeletePayload {
  rowIndex: number;
  keys: GridKeyMatchValue[];
}

export interface GridApplyEditsRequest extends QueryTabDatabaseContext {
  connectionId: string;
  tabId?: string;
  target: GridEditableTableRef;
  updates: GridRowUpdatePayload[];
  inserts?: GridRowInsertPayload[];
  deletes?: GridRowDeletePayload[];
  useTransaction?: boolean;
  isolationLevel?: TransactionIsolationLevel;
}

export interface GridApplyEditsResult {
  updatedRows: number;
  updatedCells: number;
  insertedRows?: number;
  deletedRows?: number;
  executionTimeMs: number;
  inTabTransaction: boolean;
  message: string;
}

export interface QueryExecutionResult {
  columns: QueryColumn[];
  rows: Record<string, unknown>[];
  rowCount: number;
  executionTimeMs: number;
  truncated: boolean;
  affectedRows?: number;
  message?: string;
  editability?: QueryEditabilityMetadata;
}

export type DatabaseObjectKind =
  | 'database'
  | 'schema'
  | 'folder'
  | 'table'
  | 'view'
  | 'column'
  | 'index'
  | 'trigger';

export type FolderCategory = 'tables' | 'views' | 'columns' | 'indexes' | 'triggers';

export type InspectableObjectKind = 'table' | 'view' | 'index' | 'trigger';

export interface DatabaseObjectNode {
  id: string;
  name: string;
  kind: DatabaseObjectKind;
  schema?: string;
  parentObject?: string;
  folderCategory?: FolderCategory;
  hasChildren: boolean;
  detail?: string;
  isPrimaryKey?: boolean;
  isForeignKey?: boolean;
}

export type ListObjectsParent = Pick<
  DatabaseObjectNode,
  'kind' | 'name' | 'schema' | 'parentObject' | 'folderCategory'
>;

export interface ListObjectsRequest {
  connectionId: string;
  parent?: ListObjectsParent;
  database?: string;
}

export interface ObjectDetailsRequest {
  connectionId: string;
  kind: InspectableObjectKind;
  name: string;
  schema?: string;
  parentObject?: string;
  database?: string;
}

export interface TableColumnsRequest {
  connectionId: string;
  table: string;
  schema?: string;
  database?: string;
}

export interface ColumnMetadata {
  name: string;
  dataType: string;
  nullable: boolean;
  defaultValue: string | null;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  foreignKeyTarget?: string;
  isAutoIncrement?: boolean;
  hasDefault?: boolean;
}

export interface IndexMetadata {
  name: string;
  columns: string[];
  isUnique: boolean;
  isPrimary: boolean;
}

export interface TriggerMetadata {
  name: string;
  timing: string;
  event: string;
}

export interface ObjectDetailsResult {
  name: string;
  schema?: string;
  kind: InspectableObjectKind;
  ddl: string;
  columns: ColumnMetadata[];
  indexes: IndexMetadata[];
  triggers: TriggerMetadata[];
}

/**
 * Contrato único para adaptadores de SGBD (executados exclusivamente no processo main).
 */
export interface DatabaseAdapter {
  readonly engine: DatabaseEngine;
  testConnection(
    config: ConnectionTestPayload,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<ConnectionTestResult>;
  listDatabases(
    config: ConnectionTestPayload,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<string[]>;
  connect(
    config: ConnectionConfig,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<void>;
  disconnect(connectionId: string): Promise<void>;
  listSessionDatabases?(connectionId: string): Promise<string[]>;
  listObjects(
    connectionId: string,
    parent?: ListObjectsParent,
    options?: { database?: string },
  ): Promise<DatabaseObjectNode[]>;
  getObjectDetails(
    connectionId: string,
    request: Omit<ObjectDetailsRequest, 'connectionId'>,
  ): Promise<ObjectDetailsResult>;
  getTableColumns?(
    connectionId: string,
    request: Omit<TableColumnsRequest, 'connectionId'>,
  ): Promise<ColumnMetadata[]>;
  executeQuery(
    connectionId: string,
    sql: string,
    options?: QueryExecutionOptions,
  ): Promise<QueryExecutionResult>;
  applyGridEdits?(
    connectionId: string,
    request: Omit<GridApplyEditsRequest, 'connectionId'>,
  ): Promise<GridApplyEditsResult>;
  beginTransaction?(
    connectionId: string,
    tabId: string,
    options?: QueryTabDatabaseContext & { isolationLevel?: TransactionIsolationLevel },
  ): Promise<TransactionActionResult>;
  commitTransaction?(connectionId: string, tabId: string): Promise<TransactionActionResult>;
  rollbackTransaction?(connectionId: string, tabId: string): Promise<TransactionActionResult>;
  setTransactionIsolation?(
    connectionId: string,
    tabId: string,
    isolationLevel: TransactionIsolationLevel,
  ): Promise<TransactionActionResult>;
  releaseTabSession?(connectionId: string, tabId: string): Promise<void>;
}
