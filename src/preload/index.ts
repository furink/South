import { contextBridge, ipcRenderer } from 'electron';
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
} from '../shared/database';
import type {
  AppInfo,
  CalcWidgetOptionsPatch,
  CalcWidgetSnapshot,
  CalcWidgetStatusSnapshot,
  FocusPendingTransactionPayload,
  IPC_CHANNELS as SharedIpcChannels,
  SouthApi,
  TransactionAlertPreferencesPayload,
  UpdateStatusSnapshot,
  ValueWidgetSnapshot,
  ValueWidgetStatusSnapshot,
  WindowPreferences,
  WindowPreferencesPatch,
} from '../shared/ipc';

// Mantido inline porque o preload roda com sandbox: true e não permite require() de módulos relativos.
const IPC_CHANNELS: typeof SharedIpcChannels = {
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
};

const southApi: SouthApi = {
  getAppInfo: (): Promise<AppInfo> => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_INFO),
  onBeforeAppClose: (listener: () => void): (() => void) => {
    const handler = (): void => {
      listener();
    };
    ipcRenderer.on(IPC_CHANNELS.APP_BEFORE_CLOSE, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.APP_BEFORE_CLOSE, handler);
    };
  },
  confirmAppClose: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.APP_CONFIRM_CLOSE),
  minimizeWindow: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_MINIMIZE),
  toggleMaximizeWindow: (): Promise<boolean> =>
    ipcRenderer.invoke(IPC_CHANNELS.WINDOW_TOGGLE_MAXIMIZE),
  closeWindow: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_CLOSE),
  isWindowMaximized: (): Promise<boolean> => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_IS_MAXIMIZED),
  onWindowMaximizedChange: (listener: (isMaximized: boolean) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, isMaximized: boolean): void => {
      listener(isMaximized);
    };
    ipcRenderer.on(IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED, handler);
    };
  },
  getWindowPreferences: (): Promise<WindowPreferences> =>
    ipcRenderer.invoke(IPC_CHANNELS.WINDOW_GET_PREFERENCES),
  updateWindowPreferences: (patch: WindowPreferencesPatch): Promise<WindowPreferences> =>
    ipcRenderer.invoke(IPC_CHANNELS.WINDOW_UPDATE_PREFERENCES, patch),
  listConnections: (): Promise<ConnectionConfig[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_LIST),
  saveConnection: (payload: ConnectionSavePayload): Promise<ConnectionConfig> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_SAVE, payload),
  deleteConnection: (id: string): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_DELETE, id),
  duplicateConnection: (id: string): Promise<ConnectionConfig> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_DUPLICATE, id),
  testConnection: (payload: ConnectionTestPayload): Promise<ConnectionTestResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_TEST, payload),
  listDatabases: (payload: ConnectionTestPayload): Promise<string[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_LIST_DATABASES, payload),
  listSessionDatabases: (connectionId: string): Promise<string[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_LIST_SESSION_DATABASES, connectionId),
  connectDatabase: (
    id: string,
    options?: ConnectDatabaseOptions,
  ): Promise<ConnectionSessionResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_CONNECT, id, options),
  disconnectDatabase: (id: string): Promise<ConnectionSessionResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_DISCONNECT, id),
  detectLocalConnections: (): Promise<ImportScanResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_IMPORT_DETECT),
  pickImportSource: (request: ImportPickSourceRequest): Promise<ImportScanResult | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_IMPORT_PICK_SOURCE, request),
  parseImportPaths: (paths: string[]): Promise<ImportScanResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_IMPORT_PARSE_PATHS, paths),
  parseImportContent: (request: ImportParseContentRequest): Promise<ImportScanResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_IMPORT_PARSE_CONTENT, request),
  probeImportTcp: (targets: TcpProbeTarget[]): Promise<TcpProbeResult[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_IMPORT_PROBE_TCP, targets),
  commitImportedConnections: (items: ImportCommitItem[]): Promise<ImportCommitResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_IMPORT_COMMIT, items),
  onAllConnectionsDisconnected: (listener: () => void): (() => void) => {
    const handler = (): void => {
      listener();
    };
    ipcRenderer.on(IPC_CHANNELS.CONNECTIONS_ALL_DISCONNECTED, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.CONNECTIONS_ALL_DISCONNECTED, handler);
    };
  },
  listObjects: (request: ListObjectsRequest): Promise<DatabaseObjectNode[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.OBJECTS_LIST, request),
  getObjectDetails: (request: ObjectDetailsRequest): Promise<ObjectDetailsResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.OBJECTS_GET_DETAILS, request),
  getTableColumns: (request: TableColumnsRequest): Promise<ColumnMetadata[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.OBJECTS_GET_COLUMNS, request),
  executeQuery: (request: QueryExecutionRequest): Promise<QueryExecutionResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.QUERY_EXECUTE, request),
  cancelQuery: (queryId: string): Promise<boolean> =>
    ipcRenderer.invoke(IPC_CHANNELS.QUERY_CANCEL, queryId),
  applyGridEdits: (request: GridApplyEditsRequest): Promise<GridApplyEditsResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.QUERY_APPLY_GRID_EDITS, request),
  beginTransaction: (request: TransactionTabRequest): Promise<TransactionActionResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.TRANSACTION_BEGIN, request),
  commitTransaction: (request: TransactionTabRequest): Promise<TransactionActionResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.TRANSACTION_COMMIT, request),
  rollbackTransaction: (request: TransactionTabRequest): Promise<TransactionActionResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.TRANSACTION_ROLLBACK, request),
  setTransactionIsolation: (
    request: TransactionIsolationRequest,
  ): Promise<TransactionActionResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.TRANSACTION_SET_ISOLATION, request),
  releaseTabSession: (connectionId: string, tabId: string): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.TRANSACTION_RELEASE_TAB, { connectionId, tabId }),
  onFocusPendingTransaction: (
    listener: (payload: FocusPendingTransactionPayload) => void,
  ): (() => void) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      payload: FocusPendingTransactionPayload,
    ): void => {
      listener(payload);
    };
    ipcRenderer.on(IPC_CHANNELS.TRANSACTION_FOCUS_PENDING, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.TRANSACTION_FOCUS_PENDING, handler);
    };
  },
  updateTransactionAlertPreferences: (
    payload: TransactionAlertPreferencesPayload,
  ): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.SECURITY_SET_TX_ALERT_PREFS, payload),
  getUpdateStatus: (): Promise<UpdateStatusSnapshot> =>
    ipcRenderer.invoke(IPC_CHANNELS.UPDATE_GET_STATUS),
  checkForUpdates: (): Promise<UpdateStatusSnapshot> =>
    ipcRenderer.invoke(IPC_CHANNELS.UPDATE_CHECK),
  downloadUpdate: (): Promise<UpdateStatusSnapshot> =>
    ipcRenderer.invoke(IPC_CHANNELS.UPDATE_DOWNLOAD),
  installUpdate: (): Promise<UpdateStatusSnapshot> =>
    ipcRenderer.invoke(IPC_CHANNELS.UPDATE_INSTALL),
  onUpdateStatus: (listener: (snapshot: UpdateStatusSnapshot) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, snapshot: UpdateStatusSnapshot): void => {
      listener(snapshot);
    };
    ipcRenderer.on(IPC_CHANNELS.UPDATE_STATUS_CHANGED, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.UPDATE_STATUS_CHANGED, handler);
    };
  },
  openCalcWidget: (initialState: CalcWidgetSnapshot): Promise<CalcWidgetStatusSnapshot> =>
    ipcRenderer.invoke(IPC_CHANNELS.CALC_WIDGET_OPEN, initialState),
  closeCalcWidget: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.CALC_WIDGET_CLOSE),
  dockCalcWidget: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.CALC_WIDGET_DOCK),
  pushCalcWidgetState: (state: CalcWidgetSnapshot): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.CALC_WIDGET_PUSH_STATE, state),
  getCalcWidgetState: (): Promise<CalcWidgetSnapshot | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.CALC_WIDGET_GET_STATE),
  setCalcWidgetAlwaysOnTop: (alwaysOnTop: boolean): Promise<boolean> =>
    ipcRenderer.invoke(IPC_CHANNELS.CALC_WIDGET_SET_ALWAYS_ON_TOP, alwaysOnTop),
  updateCalcWidgetOptions: (patch: CalcWidgetOptionsPatch): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.CALC_WIDGET_UPDATE_OPTIONS, patch),
  onCalcWidgetStateUpdated: (listener: (state: CalcWidgetSnapshot) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, state: CalcWidgetSnapshot): void => {
      listener(state);
    };
    ipcRenderer.on(IPC_CHANNELS.CALC_WIDGET_STATE_UPDATED, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.CALC_WIDGET_STATE_UPDATED, handler);
    };
  },
  onCalcWidgetStatusChanged: (
    listener: (status: CalcWidgetStatusSnapshot) => void,
  ): (() => void) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      status: CalcWidgetStatusSnapshot,
    ): void => {
      listener(status);
    };
    ipcRenderer.on(IPC_CHANNELS.CALC_WIDGET_STATUS_CHANGED, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.CALC_WIDGET_STATUS_CHANGED, handler);
    };
  },
  onCalcWidgetDockRequested: (listener: () => void): (() => void) => {
    const handler = (): void => {
      listener();
    };
    ipcRenderer.on(IPC_CHANNELS.CALC_WIDGET_DOCK_REQUESTED, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.CALC_WIDGET_DOCK_REQUESTED, handler);
    };
  },
  onCalcWidgetOptionsUpdated: (
    listener: (patch: CalcWidgetOptionsPatch) => void,
  ): (() => void) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      patch: CalcWidgetOptionsPatch,
    ): void => {
      listener(patch);
    };
    ipcRenderer.on(IPC_CHANNELS.CALC_WIDGET_OPTIONS_UPDATED, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.CALC_WIDGET_OPTIONS_UPDATED, handler);
    };
  },
  openValueWidget: (initialState: ValueWidgetSnapshot): Promise<ValueWidgetStatusSnapshot> =>
    ipcRenderer.invoke(IPC_CHANNELS.VALUE_WIDGET_OPEN, initialState),
  closeValueWidget: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.VALUE_WIDGET_CLOSE),
  dockValueWidget: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.VALUE_WIDGET_DOCK),
  pushValueWidgetState: (state: ValueWidgetSnapshot): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.VALUE_WIDGET_PUSH_STATE, state),
  getValueWidgetState: (): Promise<ValueWidgetSnapshot | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.VALUE_WIDGET_GET_STATE),
  setValueWidgetAlwaysOnTop: (alwaysOnTop: boolean): Promise<boolean> =>
    ipcRenderer.invoke(IPC_CHANNELS.VALUE_WIDGET_SET_ALWAYS_ON_TOP, alwaysOnTop),
  onValueWidgetStateUpdated: (listener: (state: ValueWidgetSnapshot) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, state: ValueWidgetSnapshot): void => {
      listener(state);
    };
    ipcRenderer.on(IPC_CHANNELS.VALUE_WIDGET_STATE_UPDATED, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.VALUE_WIDGET_STATE_UPDATED, handler);
    };
  },
  onValueWidgetStatusChanged: (
    listener: (status: ValueWidgetStatusSnapshot) => void,
  ): (() => void) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      status: ValueWidgetStatusSnapshot,
    ): void => {
      listener(status);
    };
    ipcRenderer.on(IPC_CHANNELS.VALUE_WIDGET_STATUS_CHANGED, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.VALUE_WIDGET_STATUS_CHANGED, handler);
    };
  },
  onValueWidgetDockRequested: (listener: () => void): (() => void) => {
    const handler = (): void => {
      listener();
    };
    ipcRenderer.on(IPC_CHANNELS.VALUE_WIDGET_DOCK_REQUESTED, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.VALUE_WIDGET_DOCK_REQUESTED, handler);
    };
  },
};

contextBridge.exposeInMainWorld('southApi', southApi);
