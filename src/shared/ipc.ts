import type {
  ColumnMetadata,
  ConnectDatabaseOptions,
  ConnectionConfig,
  ConnectionSavePayload,
  ConnectionSessionResult,
  ConnectionTestPayload,
  ConnectionTestResult,
  DatabaseObjectNode,
  GridApplyEditsRequest,
  GridApplyEditsResult,
  ImportCommitItem,
  ImportCommitResult,
  ImportParseContentRequest,
  ImportPickSourceRequest,
  ImportScanResult,
  ListObjectsRequest,
  ObjectDetailsRequest,
  ObjectDetailsResult,
  QueryExecutionRequest,
  QueryExecutionResult,
  TableColumnsRequest,
  TcpProbeResult,
  TcpProbeTarget,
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
  CONNECTIONS_IMPORT_DETECT: 'south:connections:import-detect',
  CONNECTIONS_IMPORT_PICK_SOURCE: 'south:connections:import-pick-source',
  CONNECTIONS_IMPORT_PARSE_PATHS: 'south:connections:import-parse-paths',
  CONNECTIONS_IMPORT_PARSE_CONTENT: 'south:connections:import-parse-content',
  CONNECTIONS_IMPORT_PROBE_TCP: 'south:connections:import-probe-tcp',
  CONNECTIONS_IMPORT_COMMIT: 'south:connections:import-commit',
  OBJECTS_LIST: 'south:objects:list',
  OBJECTS_GET_DETAILS: 'south:objects:get-details',
  OBJECTS_GET_COLUMNS: 'south:objects:get-columns',
  QUERY_EXECUTE: 'south:query:execute',
  QUERY_CANCEL: 'south:query:cancel',
  QUERY_APPLY_GRID_EDITS: 'south:query:apply-grid-edits',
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
  CALC_WIDGET_OPEN: 'south:calc-widget:open',
  CALC_WIDGET_CLOSE: 'south:calc-widget:close',
  CALC_WIDGET_DOCK: 'south:calc-widget:dock',
  CALC_WIDGET_DOCK_REQUESTED: 'south:calc-widget:dock-requested',
  CALC_WIDGET_PUSH_STATE: 'south:calc-widget:push-state',
  CALC_WIDGET_GET_STATE: 'south:calc-widget:get-state',
  CALC_WIDGET_STATE_UPDATED: 'south:calc-widget:state-updated',
  CALC_WIDGET_SET_ALWAYS_ON_TOP: 'south:calc-widget:set-always-on-top',
  CALC_WIDGET_STATUS_CHANGED: 'south:calc-widget:status-changed',
  CALC_WIDGET_UPDATE_OPTIONS: 'south:calc-widget:update-options',
  CALC_WIDGET_OPTIONS_UPDATED: 'south:calc-widget:options-updated',
  VALUE_WIDGET_OPEN: 'south:value-widget:open',
  VALUE_WIDGET_CLOSE: 'south:value-widget:close',
  VALUE_WIDGET_DOCK: 'south:value-widget:dock',
  VALUE_WIDGET_DOCK_REQUESTED: 'south:value-widget:dock-requested',
  VALUE_WIDGET_PUSH_STATE: 'south:value-widget:push-state',
  VALUE_WIDGET_GET_STATE: 'south:value-widget:get-state',
  VALUE_WIDGET_STATE_UPDATED: 'south:value-widget:state-updated',
  VALUE_WIDGET_SET_ALWAYS_ON_TOP: 'south:value-widget:set-always-on-top',
  VALUE_WIDGET_STATUS_CHANGED: 'south:value-widget:status-changed',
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

export type CalcMetricId =
  | 'count'
  | 'distinct'
  | 'sum'
  | 'min'
  | 'max'
  | 'avg'
  | 'nulls'
  | 'median'
  | 'mode';

export type CalcInterpretMode = 'auto' | 'numeric' | 'text';

export type CalcDataKind = 'empty' | 'numeric' | 'datetime' | 'text' | 'mixed';

export interface CalcMetricItem {
  id: CalcMetricId;
  label: string;
  description: string;
  value: string;
  copyValue: string;
  rawKind: 'number' | 'text' | 'datetime';
}

export interface CalcWidgetSnapshot {
  cellCount: number;
  nonNullCount: number;
  nullCount: number;
  dataKind: CalcDataKind;
  effectiveKind: CalcDataKind;
  interpretMode: CalcInterpretMode;
  numericEligibleCount: number;
  metrics: CalcMetricItem[];
  visibleMetricIds: CalcMetricId[];
  theme: ThemeMode;
  isDev: boolean;
  alwaysOnTop: boolean;
  columnHint?: string;
}

export interface CalcWidgetOptionsPatch {
  interpretMode?: CalcInterpretMode;
  visibleMetricIds?: CalcMetricId[];
}

export interface CalcWidgetStatusSnapshot {
  isOpen: boolean;
  alwaysOnTop: boolean;
}

export interface ValueWidgetSnapshot {
  hasSelection: boolean;
  value: unknown;
  columnName?: string;
  rowNumber?: number;
  theme: ThemeMode;
  isDev: boolean;
  alwaysOnTop: boolean;
}

export interface ValueWidgetStatusSnapshot {
  isOpen: boolean;
  alwaysOnTop: boolean;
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
  connectDatabase: (id: string, options?: ConnectDatabaseOptions) => Promise<ConnectionSessionResult>;
  disconnectDatabase: (id: string) => Promise<ConnectionSessionResult>;
  detectLocalConnections: () => Promise<ImportScanResult>;
  pickImportSource: (request: ImportPickSourceRequest) => Promise<ImportScanResult | null>;
  parseImportPaths: (paths: string[]) => Promise<ImportScanResult>;
  parseImportContent: (request: ImportParseContentRequest) => Promise<ImportScanResult>;
  probeImportTcp: (targets: TcpProbeTarget[]) => Promise<TcpProbeResult[]>;
  commitImportedConnections: (items: ImportCommitItem[]) => Promise<ImportCommitResult>;
  onAllConnectionsDisconnected: (listener: () => void) => () => void;
  listObjects: (request: ListObjectsRequest) => Promise<DatabaseObjectNode[]>;
  getObjectDetails: (request: ObjectDetailsRequest) => Promise<ObjectDetailsResult>;
  getTableColumns: (request: TableColumnsRequest) => Promise<ColumnMetadata[]>;
  executeQuery: (request: QueryExecutionRequest) => Promise<QueryExecutionResult>;
  cancelQuery: (queryId: string) => Promise<boolean>;
  applyGridEdits: (request: GridApplyEditsRequest) => Promise<GridApplyEditsResult>;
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
  openCalcWidget: (initialState: CalcWidgetSnapshot) => Promise<CalcWidgetStatusSnapshot>;
  closeCalcWidget: () => Promise<void>;
  dockCalcWidget: () => Promise<void>;
  pushCalcWidgetState: (state: CalcWidgetSnapshot) => Promise<void>;
  getCalcWidgetState: () => Promise<CalcWidgetSnapshot | null>;
  setCalcWidgetAlwaysOnTop: (alwaysOnTop: boolean) => Promise<boolean>;
  updateCalcWidgetOptions: (patch: CalcWidgetOptionsPatch) => Promise<void>;
  onCalcWidgetStateUpdated: (listener: (state: CalcWidgetSnapshot) => void) => () => void;
  onCalcWidgetStatusChanged: (
    listener: (status: CalcWidgetStatusSnapshot) => void,
  ) => () => void;
  onCalcWidgetDockRequested: (listener: () => void) => () => void;
  onCalcWidgetOptionsUpdated: (
    listener: (patch: CalcWidgetOptionsPatch) => void,
  ) => () => void;
  openValueWidget: (initialState: ValueWidgetSnapshot) => Promise<ValueWidgetStatusSnapshot>;
  closeValueWidget: () => Promise<void>;
  dockValueWidget: () => Promise<void>;
  pushValueWidgetState: (state: ValueWidgetSnapshot) => Promise<void>;
  getValueWidgetState: () => Promise<ValueWidgetSnapshot | null>;
  setValueWidgetAlwaysOnTop: (alwaysOnTop: boolean) => Promise<boolean>;
  onValueWidgetStateUpdated: (listener: (state: ValueWidgetSnapshot) => void) => () => void;
  onValueWidgetStatusChanged: (
    listener: (status: ValueWidgetStatusSnapshot) => void,
  ) => () => void;
  onValueWidgetDockRequested: (listener: () => void) => () => void;
}
