import type {
  ConnectionConfig,
  ConnectionSavePayload,
  ConnectionSessionResult,
  ConnectionTestPayload,
  ConnectionTestResult,
  DatabaseObjectNode,
  ListObjectsRequest,
  ObjectDetailsRequest,
  ObjectDetailsResult,
  QueryExecutionRequest,
  QueryExecutionResult,
} from './database';

/**
 * Contratos compartilhados entre os processos main, preload e renderer do South.
 */

export type ThemeMode = 'clean' | 'dark';
export type ThemePreference = ThemeMode | 'auto';

export type DatabaseEngine = 'postgresql' | 'mysql' | 'mssql';

export type ConnectionEnvironment = 'development' | 'staging' | 'production';

export const SUPPORTED_ENGINES: readonly DatabaseEngine[] = [
  'postgresql',
  'mysql',
  'mssql',
] as const;

export const IPC_CHANNELS = {
  APP_GET_INFO: 'south:app:get-info',
  WINDOW_MINIMIZE: 'south:window:minimize',
  WINDOW_TOGGLE_MAXIMIZE: 'south:window:toggle-maximize',
  WINDOW_CLOSE: 'south:window:close',
  WINDOW_IS_MAXIMIZED: 'south:window:is-maximized',
  WINDOW_MAXIMIZED_CHANGED: 'south:window:maximized-changed',
  CONNECTIONS_LIST: 'south:connections:list',
  CONNECTIONS_SAVE: 'south:connections:save',
  CONNECTIONS_DELETE: 'south:connections:delete',
  CONNECTIONS_DUPLICATE: 'south:connections:duplicate',
  CONNECTIONS_TEST: 'south:connections:test',
  CONNECTIONS_LIST_DATABASES: 'south:connections:list-databases',
  CONNECTIONS_LIST_SESSION_DATABASES: 'south:connections:list-session-databases',
  CONNECTIONS_CONNECT: 'south:connections:connect',
  CONNECTIONS_DISCONNECT: 'south:connections:disconnect',
  OBJECTS_LIST: 'south:objects:list',
  OBJECTS_GET_DETAILS: 'south:objects:get-details',
  QUERY_EXECUTE: 'south:query:execute',
  QUERY_CANCEL: 'south:query:cancel',
  UPDATE_GET_STATUS: 'south:update:get-status',
  UPDATE_CHECK: 'south:update:check',
  UPDATE_DOWNLOAD: 'south:update:download',
  UPDATE_INSTALL: 'south:update:install',
  UPDATE_STATUS_CHANGED: 'south:update:status-changed',
} as const;

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  secureStorageAvailable: boolean;
  isDev: boolean;
}

export type UpdateState =
  | 'idle'
  | 'dev-mode'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'error';

export type UpdateInstallMode = 'auto' | 'manual-dmg';

export interface UpdateStatusSnapshot {
  state: UpdateState;
  currentVersion: string;
  availableVersion: string | null;
  progressPercent: number | null;
  lastCheckedAt: string | null;
  message: string;
  installMode: UpdateInstallMode;
  downloadedFilePath: string | null;
  runningFromReadOnlyVolume: boolean;
}

export interface SouthApi {
  getAppInfo: () => Promise<AppInfo>;
  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  isWindowMaximized: () => Promise<boolean>;
  onWindowMaximizedChange: (listener: (isMaximized: boolean) => void) => () => void;
  listConnections: () => Promise<ConnectionConfig[]>;
  saveConnection: (payload: ConnectionSavePayload) => Promise<ConnectionConfig>;
  deleteConnection: (id: string) => Promise<void>;
  duplicateConnection: (id: string) => Promise<ConnectionConfig>;
  testConnection: (payload: ConnectionTestPayload) => Promise<ConnectionTestResult>;
  listDatabases: (payload: ConnectionTestPayload) => Promise<string[]>;
  listSessionDatabases: (connectionId: string) => Promise<string[]>;
  connectDatabase: (id: string) => Promise<ConnectionSessionResult>;
  disconnectDatabase: (id: string) => Promise<ConnectionSessionResult>;
  listObjects: (request: ListObjectsRequest) => Promise<DatabaseObjectNode[]>;
  getObjectDetails: (request: ObjectDetailsRequest) => Promise<ObjectDetailsResult>;
  executeQuery: (request: QueryExecutionRequest) => Promise<QueryExecutionResult>;
  cancelQuery: (queryId: string) => Promise<boolean>;
  getUpdateStatus: () => Promise<UpdateStatusSnapshot>;
  checkForUpdates: () => Promise<UpdateStatusSnapshot>;
  downloadUpdate: () => Promise<UpdateStatusSnapshot>;
  installUpdate: () => Promise<UpdateStatusSnapshot>;
  onUpdateStatus: (listener: (snapshot: UpdateStatusSnapshot) => void) => () => void;
}
