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

export interface ConnectionConfig {
  id: string;
  name: string;
  engine: DatabaseEngine;
  environment: ConnectionEnvironment;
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

export interface QueryExecutionResult {
  columns: QueryColumn[];
  rows: Record<string, unknown>[];
  rowCount: number;
  executionTimeMs: number;
  truncated: boolean;
}

export interface DatabaseObjectSummary {
  name: string;
  schema?: string;
  kind: 'database' | 'schema' | 'table' | 'view' | 'index' | 'trigger';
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
  connect(
    config: ConnectionConfig,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<void>;
  disconnect(connectionId: string): Promise<void>;
  listObjects(connectionId: string, parentPath?: string): Promise<DatabaseObjectSummary[]>;
  getObjectDdl(connectionId: string, objectName: string, schema?: string): Promise<string>;
  executeQuery(
    connectionId: string,
    sql: string,
    options?: { maxRows?: number; signal?: AbortSignal },
  ): Promise<QueryExecutionResult>;
}
