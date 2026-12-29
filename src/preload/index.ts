import { contextBridge, ipcRenderer } from 'electron';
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
} from '../shared/database';
import type {
  AppInfo,
  FocusPendingTransactionPayload,
  IPC_CHANNELS as SharedIpcChannels,
  SouthApi,
  TransactionAlertPreferencesPayload,
  UpdateStatusSnapshot,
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
  connectDatabase: (id: string): Promise<ConnectionSessionResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_CONNECT, id),
  disconnectDatabase: (id: string): Promise<ConnectionSessionResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECTIONS_DISCONNECT, id),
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
};

contextBridge.exposeInMainWorld('southApi', southApi);
