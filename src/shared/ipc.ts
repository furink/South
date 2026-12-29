import type {
  ColumnMetadata,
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
  TableColumnsRequest,
  TransactionActionResult,
  TransactionIsolationRequest,
  TransactionTabRequest,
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
  APP_BEFORE_CLOSE: 'south:app:before-close',
  APP_CONFIRM_CLOSE: 'south:app:confirm-close',
  WINDOW_MINIMIZE: 'south:window:minimize',
  WINDOW_TOGGLE_MAXIMIZE: 'south:window:toggle-maximize',
  WINDOW_CLOSE: 'south:window:close',
  WINDOW_IS_MAXIMIZED: 'south:window:is-maximized',
  WINDOW_MAXIMIZED_CHANGED: 'south:window:maximized-changed',
  WINDOW_GET_PREFERENCES: 'south:window:get-preferences',
  WINDOW_UPDATE_PREFERENCES: 'south:window:update-preferences',
  CONNECTIONS_LIST: 'south:connections:list',
  CONNECTIONS_SAVE: 'south:connections:save',
  CONNECTIONS_DELETE: 'south:connections:delete',
  CONNECTIONS_DUPLICATE: 'south:connections:duplicate',
  CONNECTIONS_TEST: 'south:connections:test',
  CONNECTIONS_LIST_DATABASES: 'south:connections:list-databases',
  CONNECTIONS_LIST_SESSION_DATABASES: 'south:connections:list-session-databases',
  CONNECTIONS_CONNECT: 'south:connections:connect',
  CONNECTIONS_DISCONNECT: 'south:connections:disconnect',
  CONNECTIONS_ALL_DISCONNECTED: 'south:connections:all-disconnected',
  OBJECTS_LIST: 'south:objects:list',
  OBJECTS_GET_DETAILS: 'south:objects:get-details',
  OBJECTS_GET_COLUMNS: 'south:objects:get-columns',
  QUERY_EXECUTE: 'south:query:execute',
  QUERY_CANCEL: 'south:query:cancel',
  TRANSACTION_BEGIN: 'south:transaction:begin',
  TRANSACTION_COMMIT: 'south:transaction:commit',
  TRANSACTION_ROLLBACK: 'south:transaction:rollback',
  TRANSACTION_SET_ISOLATION: 'south:transaction:set-isolation',
  TRANSACTION_RELEASE_TAB: 'south:transaction:release-tab',
  TRANSACTION_FOCUS_PENDING: 'south:transaction:focus-pending',
  SECURITY_SET_TX_ALERT_PREFS: 'south:security:set-tx-alert-prefs',
  UPDATE_GET_STATUS: 'south:update:get-status',
  UPDATE_CHECK: 'south:update:check',
  UPDATE_DOWNLOAD: 'south:update:download',
  UPDATE_INSTALL: 'south:update:install',
  UPDATE_STATUS_CHANGED: 'south:update:status-changed',
} as const;

export interface WindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WindowPreferences {
  startMaximized: boolean;
  minimizeToTrayOnClose: boolean;
  zoomFactor: number;
  bounds: WindowBounds | null;
}

export interface WindowPreferencesPatch {
  startMaximized?: boolean;
  minimizeToTrayOnClose?: boolean;
  zoomFactor?: number;
  bounds?: WindowBounds | null;
}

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

export interface FocusPendingTransactionPayload {
  connectionId: string;
  tabId: string;
}

export interface TransactionAlertPreferencesPayload {
  enabled: boolean;
  reminderMinutes: number;
}

export interface SouthApi {
  getAppInfo: () => Promise<AppInfo>;
  onBeforeAppClose: (listener: () => void) => () => void;
  confirmAppClose: () => Promise<void>;
  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  isWindowMaximized: () => Promise<boolean>;
  onWindowMaximizedChange: (listener: (isMaximized: boolean) => void) => () => void;
  getWindowPreferences: () => Promise<WindowPreferences>;
  updateWindowPreferences: (patch: WindowPreferencesPatch) => Promise<WindowPreferences>;
  listConnections: () => Promise<ConnectionConfig[]>;
  saveConnection: (payload: ConnectionSavePayload) => Promise<ConnectionConfig>;
  deleteConnection: (id: string) => Promise<void>;
  duplicateConnection: (id: string) => Promise<ConnectionConfig>;
  testConnection: (payload: ConnectionTestPayload) => Promise<ConnectionTestResult>;
  listDatabases: (payload: ConnectionTestPayload) => Promise<string[]>;
  listSessionDatabases: (connectionId: string) => Promise<string[]>;
  connectDatabase: (id: string) => Promise<ConnectionSessionResult>;
  disconnectDatabase: (id: string) => Promise<ConnectionSessionResult>;
  onAllConnectionsDisconnected: (listener: () => void) => () => void;
  listObjects: (request: ListObjectsRequest) => Promise<DatabaseObjectNode[]>;
  getObjectDetails: (request: ObjectDetailsRequest) => Promise<ObjectDetailsResult>;
  getTableColumns: (request: TableColumnsRequest) => Promise<ColumnMetadata[]>;
  executeQuery: (request: QueryExecutionRequest) => Promise<QueryExecutionResult>;
  cancelQuery: (queryId: string) => Promise<boolean>;
  beginTransaction: (request: TransactionTabRequest) => Promise<TransactionActionResult>;
  commitTransaction: (request: TransactionTabRequest) => Promise<TransactionActionResult>;
  rollbackTransaction: (request: TransactionTabRequest) => Promise<TransactionActionResult>;
  setTransactionIsolation: (
    request: TransactionIsolationRequest,
  ) => Promise<TransactionActionResult>;
  releaseTabSession: (connectionId: string, tabId: string) => Promise<void>;
  onFocusPendingTransaction: (
    listener: (payload: FocusPendingTransactionPayload) => void,
  ) => () => void;
  updateTransactionAlertPreferences: (
    payload: TransactionAlertPreferencesPayload,
  ) => Promise<void>;
  getUpdateStatus: () => Promise<UpdateStatusSnapshot>;
  checkForUpdates: () => Promise<UpdateStatusSnapshot>;
  downloadUpdate: () => Promise<UpdateStatusSnapshot>;
  installUpdate: () => Promise<UpdateStatusSnapshot>;
  onUpdateStatus: (listener: (snapshot: UpdateStatusSnapshot) => void) => () => void;
}
