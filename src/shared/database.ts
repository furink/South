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

export interface QueryColumn {
  name: string;
  dataType: string;
}

export interface QueryTabDatabaseContext {
  database?: string;
  schema?: string;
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
}

export interface QueryExecutionRequest extends QueryTabDatabaseContext {
  queryId: string;
  connectionId: string;
  sql: string;
  maxRows?: number;
}

export interface QueryExecutionOptions extends QueryTabDatabaseContext {
  maxRows?: number;
  signal?: AbortSignal;
}

export interface QueryExecutionResult {
  columns: QueryColumn[];
  rows: Record<string, unknown>[];
  rowCount: number;
  executionTimeMs: number;
  truncated: boolean;
  affectedRows?: number;
  message?: string;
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
}

export interface ColumnMetadata {
  name: string;
  dataType: string;
  nullable: boolean;
  defaultValue: string | null;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  foreignKeyTarget?: string;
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
  executeQuery(
    connectionId: string,
    sql: string,
    options?: QueryExecutionOptions,
  ): Promise<QueryExecutionResult>;
}
