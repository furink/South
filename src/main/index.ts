import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  safeStorage,
  screen,
  shell,
  Tray,
} from 'electron';
import fs from 'fs';
import path from 'path';
import type {
  ConnectDatabaseOptions,
  ConnectionSavePayload,
  ConnectionTestPayload,
  GridApplyEditsRequest,
  ImportCommitItem,
  ImportParseContentRequest,
  ImportPickSourceRequest,
  ListObjectsRequest,
  ObjectDetailsRequest,
  QueryExecutionRequest,
  TableColumnsRequest,
  TcpProbeTarget,
  TransactionIsolationRequest,
  TransactionTabRequest,
} from '../shared/database';
import {
  IPC_CHANNELS,
  type AppInfo,
  type CalcWidgetOptionsPatch,
  type CalcWidgetSnapshot,
  type TransactionAlertPreferencesPayload,
  type UpdateStatusSnapshot,
  type ValueWidgetSnapshot,
  type WindowPreferences,
  type WindowPreferencesPatch,
} from '../shared/ipc';
import {
  detectIsDev,
  formatAppTitle,
  resolveDevUserDataPath,
  resolveIconAssetPath,
} from './appEnvironment';
import { AutoUpdaterService } from './autoUpdater';
import { CalcWidgetManager } from './calcWidgetManager';
import { ValueWidgetManager } from './valueWidgetManager';
import { AdapterRegistry } from './adapters/adapterRegistry';
import { MssqlAdapter } from './adapters/mssqlAdapter';
import { MysqlAdapter } from './adapters/mysqlAdapter';
import { PostgresAdapter } from './adapters/postgresAdapter';
import { ConnectionManager } from './connections/connectionManager';
import { ConnectionRepository } from './connections/connectionRepository';
import {
  commitImportedConnections,
  detectLocalConnections,
  parseImportContent,
  parseImportPaths,
  probeImportTcp,
} from './connections/importers/importService';
import { createElectronCipherBackend, SecretStore } from './security/secretStore';
import { restoreAndFocusWindow, setupSingleInstanceGuard } from './singleInstance';
import { SshTunnelManager } from './ssh/sshTunnelManager';
import {
  buildOverlayBadgeSvgDataUrl,
  sanitizeTxReminderMinutes,
  TransactionAlertTracker,
  type PendingTransactionNotificationPayload,
} from './transactionAlerts';
import {
  buildTrayMenuTemplate,
  DEFAULT_WINDOW_PREFERENCES,
  loadWindowPreferences,
  mergeWindowPreferences,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  resolveRestoredWindowBounds,
  saveWindowPreferences,
  shouldMinimizeToTrayOnClose,
} from './windowPreferences';

const isDev = detectIsDev(app.isPackaged, process.env.NODE_ENV);
const DEV_SERVER_URL = 'http://localhost:5174';
const APP_BASE_TITLE = 'South';
const devUserDataPath = resolveDevUserDataPath(app.getPath('appData'), isDev);
if (devUserDataPath) {
  app.setPath('userData', devUserDataPath);
}

let connectionManager: ConnectionManager | null = null;
let autoUpdaterService: AutoUpdaterService | null = null;
let calcWidgetManager: CalcWidgetManager | null = null;
let valueWidgetManager: ValueWidgetManager | null = null;
let mainWindowRef: BrowserWindow | null = null;
let unsubscribeAutoUpdater: (() => void) | null = null;
let appTray: Tray | null = null;
let allowWindowClose = false;
let isShutdownCleanupDone = false;
let quitRequested = false;
let windowPreferences: WindowPreferences = { ...DEFAULT_WINDOW_PREFERENCES };
let persistBoundsTimer: NodeJS.Timeout | null = null;
let txAlertEnabled = true;
let txAlertReminderMinutes = 0;
let activeTxNotification: Notification | null = null;

function getPendingTransactionsForAlerts() {
  return connectionManager ? connectionManager.getPendingTransactions() : [];
}

function showPendingTransactionOsNotification(
  payload: PendingTransactionNotificationPayload,
): void {
  if (!Notification.isSupported()) return;
  try {
    if (activeTxNotification) {
      activeTxNotification.close();
      activeTxNotification = null;
    }
    const notification = new Notification({
      title: payload.title,
      body: payload.body,
      urgency: payload.isProduction ? 'critical' : 'normal',
    });
    notification.on('click', () => {
      focusMainWindow();
      const targetWin = getActiveMainWindow();
      if (targetWin) {
        targetWin.webContents.send(IPC_CHANNELS.TRANSACTION_FOCUS_PENDING, {
          connectionId: payload.targetConnectionId,
          tabId: payload.targetTabId,
        });
      }
    });
    notification.on('close', () => {
      if (activeTxNotification === notification) {
        activeTxNotification = null;
      }
    });
    activeTxNotification = notification;
    notification.show();
  } catch {
    // Falha de notificação nativa não deve interromper o fluxo principal.
  }
}

const txAlertTracker = new TransactionAlertTracker({
  getEnabled: () => txAlertEnabled,
  getReminderMinutes: () => txAlertReminderMinutes,
  getPendingTransactions: getPendingTransactionsForAlerts,
  onNotify: showPendingTransactionOsNotification,
});

function updateTaskbarBadge(): void {
  const pending = getPendingTransactionsForAlerts();
  const count = pending.length;
  const hasProd = pending.some((item) => item.environment === 'production');

  if (process.platform === 'win32') {
    const win = getActiveMainWindow();
    if (!win) return;
    if (count === 0) {
      win.setOverlayIcon(null, '');
      return;
    }
    const dataUrl = buildOverlayBadgeSvgDataUrl(count, hasProd);
    const badgeImage = nativeImage.createFromDataURL(dataUrl);
    if (!badgeImage.isEmpty()) {
      const desc =
        count === 1
          ? '1 transação pendente de confirmação'
          : `${count} transações pendentes de confirmação`;
      win.setOverlayIcon(badgeImage, desc);
    }
    return;
  }

  try {
    app.setBadgeCount(count);
  } catch {
    // Ambientes Linux sem suporte a badge não devem gerar erro.
  }
}

function syncTransactionAlertsState(): void {
  refreshTrayMenu();
  updateTaskbarBadge();
  txAlertTracker.onTransactionsUpdated();
}

function getWindowPreferencesPath(): string {
  return path.join(app.getPath('userData'), 'storage', 'window-preferences.json');
}

function loadCurrentWindowPreferences(): WindowPreferences {
  windowPreferences = loadWindowPreferences(getWindowPreferencesPath());
  return windowPreferences;
}

function persistCurrentWindowPreferences(): void {
  try {
    saveWindowPreferences(getWindowPreferencesPath(), windowPreferences);
  } catch {
    // Falha de persistência não deve impedir o funcionamento da janela.
  }
}

function getActiveMainWindow(): BrowserWindow | null {
  if (mainWindowRef && !mainWindowRef.isDestroyed()) {
    return mainWindowRef;
  }
  return null;
}

function getCalcWidgetManager(): CalcWidgetManager {
  if (!calcWidgetManager) {
    const iconFilename = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
    calcWidgetManager = new CalcWidgetManager({
      prefsPath: path.join(app.getPath('userData'), 'storage', 'calc-widget-prefs.json'),
      preloadPath: path.join(__dirname, '..', 'preload', 'index.js'),
      iconPath: resolveAppIcon(iconFilename),
      isDev,
      devServerUrl: DEV_SERVER_URL,
      rendererHtmlPath: path.join(__dirname, '..', '..', 'dist', 'index.html'),
      getZoomFactor: () => windowPreferences.zoomFactor,
      getMainWindow: getActiveMainWindow,
    });
  }
  return calcWidgetManager;
}

function getValueWidgetManager(): ValueWidgetManager {
  if (!valueWidgetManager) {
    const iconFilename = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
    valueWidgetManager = new ValueWidgetManager({
      prefsPath: path.join(app.getPath('userData'), 'storage', 'value-widget-prefs.json'),
      preloadPath: path.join(__dirname, '..', 'preload', 'index.js'),
      iconPath: resolveAppIcon(iconFilename),
      isDev,
      devServerUrl: DEV_SERVER_URL,
      rendererHtmlPath: path.join(__dirname, '..', '..', 'dist', 'index.html'),
      getZoomFactor: () => windowPreferences.zoomFactor,
      getMainWindow: getActiveMainWindow,
    });
  }
  return valueWidgetManager;
}

function applyZoomFactorToAllWindows(zoomFactor: number): void {
  const mainWin = getActiveMainWindow();
  if (mainWin) {
    mainWin.webContents.setZoomFactor(zoomFactor);
  }
  calcWidgetManager?.applyZoomFactor(zoomFactor);
  valueWidgetManager?.applyZoomFactor(zoomFactor);
}

function captureAndSaveWindowBounds(win: BrowserWindow, immediate = false): void {
  if (win.isDestroyed() || win.isMaximized() || win.isMinimized()) {
    return;
  }
  const writeBounds = (): void => {
    if (win.isDestroyed() || win.isMaximized() || win.isMinimized()) {
      return;
    }
    const nextBounds = win.getBounds();
    windowPreferences = mergeWindowPreferences(windowPreferences, { bounds: nextBounds });
    persistCurrentWindowPreferences();
  };

  if (persistBoundsTimer) {
    clearTimeout(persistBoundsTimer);
    persistBoundsTimer = null;
  }

  if (immediate) {
    writeBounds();
    return;
  }

  persistBoundsTimer = setTimeout(() => {
    persistBoundsTimer = null;
    writeBounds();
  }, 250);
}

function getActiveTrayConnections() {
  if (!connectionManager) return [];
  return connectionManager
    .listConnections()
    .filter((conn) => connectionManager?.isConnected(conn.id))
    .map((conn) => ({
      id: conn.id,
      name: conn.name,
      environment: conn.environment,
    }));
}

function refreshTrayMenu(): void {
  if (!appTray) return;
  const pending = getPendingTransactionsForAlerts();
  const hasProductionPendingTransaction = pending.some(
    (item) => item.environment === 'production',
  );
  const template = buildTrayMenuTemplate({
    activeConnections: getActiveTrayConnections(),
    pendingTransactionCount: pending.length,
    hasProductionPendingTransaction,
    onFocus: () => focusMainWindow(),
    onDisconnectAll: () => {
      if (!connectionManager) return;
      if (connectionManager.hasOpenTransactions()) {
        focusMainWindow();
        return;
      }
      void connectionManager.disconnectAll().finally(() => {
        syncTransactionAlertsState();
        const mainWin = getActiveMainWindow();
        if (mainWin) {
          mainWin.webContents.send(IPC_CHANNELS.CONNECTIONS_ALL_DISCONNECTED);
        }
      });
    },
    onQuit: () => {
      quitRequested = true;
      app.quit();
    },
  });
  appTray.setContextMenu(Menu.buildFromTemplate(template));
}

function resolveAppIcon(filename: string): string {
  return resolveIconAssetPath({
    isPackaged: app.isPackaged,
    projectRoot: path.resolve(__dirname, '..', '..'),
    resourcesPath: process.resourcesPath,
    filename,
  });
}

function getSenderWindow(event: Electron.IpcMainInvokeEvent): BrowserWindow | null {
  return BrowserWindow.fromWebContents(event.sender);
}

function getConnectionManager(): ConnectionManager {
  if (!connectionManager) {
    const storageDir = path.join(app.getPath('userData'), 'storage');
    const secretStore = new SecretStore(storageDir, createElectronCipherBackend(safeStorage));
    const repository = new ConnectionRepository(storageDir, secretStore);
    const registry = new AdapterRegistry([
      new PostgresAdapter(),
      new MysqlAdapter(),
      new MssqlAdapter(),
    ]);
    const tunnelManager = new SshTunnelManager();
    connectionManager = new ConnectionManager(repository, registry, tunnelManager);
  }
  return connectionManager;
}

function getAutoUpdaterService(): AutoUpdaterService {
  if (!autoUpdaterService) {
    autoUpdaterService = new AutoUpdaterService({
      currentVersion: app.getVersion(),
      isPackaged: app.isPackaged,
      platform: process.platform,
      arch: process.arch,
      execPath: process.execPath,
      downloadsDir: app.getPath('downloads'),
      openPath: (targetPath) => shell.openPath(targetPath),
      showItemInFolder: (targetPath) => shell.showItemInFolder(targetPath),
    });

    unsubscribeAutoUpdater = autoUpdaterService.onStatusChange((snapshot: UpdateStatusSnapshot) => {
      const mainWin = getActiveMainWindow();
      if (mainWin) {
        mainWin.webContents.send(IPC_CHANNELS.UPDATE_STATUS_CHANGED, snapshot);
      }
    });
  }
  return autoUpdaterService;
}

function registerIpcHandlers(): void {
  const manager = getConnectionManager();
  const updater = getAutoUpdaterService();

  ipcMain.handle(IPC_CHANNELS.APP_GET_INFO, (): AppInfo => {
    return {
      name: app.getName(),
      version: app.getVersion(),
      platform: process.platform,
      secureStorageAvailable: safeStorage.isEncryptionAvailable(),
      isDev,
    };
  });

  ipcMain.handle(IPC_CHANNELS.APP_CONFIRM_CLOSE, async (event): Promise<void> => {
    allowWindowClose = true;
    if (connectionManager) {
      await connectionManager.disconnectAll().catch(() => undefined);
      refreshTrayMenu();
    }
    const win = getSenderWindow(event);
    if (quitRequested) {
      app.quit();
      return;
    }
    if (win && !win.isDestroyed()) {
      win.close();
    } else {
      app.quit();
    }
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_MINIMIZE, (event): void => {
    getSenderWindow(event)?.minimize();
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_TOGGLE_MAXIMIZE, (event): boolean => {
    const win = getSenderWindow(event);
    if (!win) return false;
    if (win.isMaximized()) {
      win.unmaximize();
      return false;
    }
    win.maximize();
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_CLOSE, (event): void => {
    getSenderWindow(event)?.close();
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_IS_MAXIMIZED, (event): boolean => {
    return getSenderWindow(event)?.isMaximized() ?? false;
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_GET_PREFERENCES, (): WindowPreferences => {
    return { ...windowPreferences };
  });

  ipcMain.handle(
    IPC_CHANNELS.WINDOW_UPDATE_PREFERENCES,
    (_event, patch: WindowPreferencesPatch): WindowPreferences => {
      const previousZoom = windowPreferences.zoomFactor;
      windowPreferences = mergeWindowPreferences(windowPreferences, patch ?? {});
      persistCurrentWindowPreferences();
      if (windowPreferences.zoomFactor !== previousZoom || patch?.zoomFactor !== undefined) {
        applyZoomFactorToAllWindows(windowPreferences.zoomFactor);
      }
      if (windowPreferences.minimizeToTrayOnClose && !appTray) {
        createAppTray();
      }
      return { ...windowPreferences };
    },
  );

  ipcMain.handle(IPC_CHANNELS.CONNECTIONS_LIST, () => {
    return manager.listConnections();
  });

  ipcMain.handle(IPC_CHANNELS.CONNECTIONS_SAVE, (_event, payload: ConnectionSavePayload) => {
    const saved = manager.saveConnection(payload);
    refreshTrayMenu();
    return saved;
  });

  ipcMain.handle(IPC_CHANNELS.CONNECTIONS_DELETE, async (_event, id: string) => {
    await manager.deleteConnection(id);
    refreshTrayMenu();
  });

  ipcMain.handle(IPC_CHANNELS.CONNECTIONS_DUPLICATE, (_event, id: string) => {
    return manager.duplicateConnection(id);
  });

  ipcMain.handle(IPC_CHANNELS.CONNECTIONS_TEST, (_event, payload: ConnectionTestPayload) => {
    return manager.testConnection(payload);
  });

  ipcMain.handle(
    IPC_CHANNELS.CONNECTIONS_LIST_DATABASES,
    (_event, payload: ConnectionTestPayload) => {
      return manager.listDatabases(payload);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.CONNECTIONS_LIST_SESSION_DATABASES,
    (_event, id: string) => {
      return manager.listSessionDatabases(id);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.CONNECTIONS_CONNECT,
    async (_event, id: string, options?: ConnectDatabaseOptions) => {
      const result = await manager.connect(id, options);
      refreshTrayMenu();
      return result;
    },
  );

  ipcMain.handle(IPC_CHANNELS.CONNECTIONS_DISCONNECT, async (_event, id: string) => {
    const result = await manager.disconnect(id);
    syncTransactionAlertsState();
    return result;
  });

  ipcMain.handle(IPC_CHANNELS.CONNECTIONS_IMPORT_DETECT, () => {
    return detectLocalConnections();
  });

  ipcMain.handle(
    IPC_CHANNELS.CONNECTIONS_IMPORT_PICK_SOURCE,
    async (event, request: ImportPickSourceRequest) => {
      const win = getSenderWindow(event) ?? getActiveMainWindow();
      const isDirectory = request?.mode === 'directory';
      const dialogOptions: Electron.OpenDialogOptions = isDirectory
        ? {
            title: 'Selecionar pasta de projeto para importar conexões',
            properties: ['openDirectory'],
          }
        : {
            title: 'Selecionar arquivos de conexões para importação',
            properties: ['openFile', 'multiSelections'],
            filters: [
              {
                name: 'Arquivos de conexões',
                extensions: ['json', 'xml', 'txt', 'env', 'yml', 'yaml'],
              },
              { name: 'Todos os arquivos', extensions: ['*'] },
            ],
          };

      const selection = win
        ? await dialog.showOpenDialog(win, dialogOptions)
        : await dialog.showOpenDialog(dialogOptions);

      if (selection.canceled || selection.filePaths.length === 0) {
        return null;
      }

      return parseImportPaths(selection.filePaths);
    },
  );

  ipcMain.handle(IPC_CHANNELS.CONNECTIONS_IMPORT_PARSE_PATHS, (_event, paths: string[]) => {
    return parseImportPaths(Array.isArray(paths) ? paths : []);
  });

  ipcMain.handle(
    IPC_CHANNELS.CONNECTIONS_IMPORT_PARSE_CONTENT,
    (_event, request: ImportParseContentRequest) => {
      return parseImportContent(request?.content ?? '', request?.fileName);
    },
  );

  ipcMain.handle(IPC_CHANNELS.CONNECTIONS_IMPORT_PROBE_TCP, (_event, targets: TcpProbeTarget[]) => {
    return probeImportTcp(Array.isArray(targets) ? targets : []);
  });

  ipcMain.handle(IPC_CHANNELS.CONNECTIONS_IMPORT_COMMIT, (_event, items: ImportCommitItem[]) => {
    const result = commitImportedConnections(Array.isArray(items) ? items : [], manager);
    refreshTrayMenu();
    return result;
  });

  ipcMain.handle(IPC_CHANNELS.OBJECTS_LIST, (_event, request: ListObjectsRequest) => {
    return manager.listObjects(request);
  });

  ipcMain.handle(IPC_CHANNELS.OBJECTS_GET_DETAILS, (_event, request: ObjectDetailsRequest) => {
    return manager.getObjectDetails(request);
  });

  ipcMain.handle(IPC_CHANNELS.OBJECTS_GET_COLUMNS, (_event, request: TableColumnsRequest) => {
    return manager.getTableColumns(request);
  });

  ipcMain.handle(IPC_CHANNELS.QUERY_EXECUTE, async (_event, request: QueryExecutionRequest) => {
    const result = await manager.executeQuery(request);
    syncTransactionAlertsState();
    return result;
  });

  ipcMain.handle(IPC_CHANNELS.QUERY_CANCEL, (_event, queryId: string) => {
    return manager.cancelQuery(queryId);
  });

  ipcMain.handle(
    IPC_CHANNELS.QUERY_APPLY_GRID_EDITS,
    async (_event, request: GridApplyEditsRequest) => {
      const result = await manager.applyGridEdits(request);
      syncTransactionAlertsState();
      return result;
    },
  );

  ipcMain.handle(IPC_CHANNELS.TRANSACTION_BEGIN, async (_event, request: TransactionTabRequest) => {
    const result = await manager.beginTransaction(request);
    syncTransactionAlertsState();
    return result;
  });

  ipcMain.handle(IPC_CHANNELS.TRANSACTION_COMMIT, async (_event, request: TransactionTabRequest) => {
    const result = await manager.commitTransaction(request);
    syncTransactionAlertsState();
    return result;
  });

  ipcMain.handle(
    IPC_CHANNELS.TRANSACTION_ROLLBACK,
    async (_event, request: TransactionTabRequest) => {
      const result = await manager.rollbackTransaction(request);
      syncTransactionAlertsState();
      return result;
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.TRANSACTION_SET_ISOLATION,
    (_event, request: TransactionIsolationRequest) => {
      return manager.setTransactionIsolation(request);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.TRANSACTION_RELEASE_TAB,
    async (_event, request: { connectionId: string; tabId: string }) => {
      await manager.releaseTabSession(request.connectionId, request.tabId);
      syncTransactionAlertsState();
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.SECURITY_SET_TX_ALERT_PREFS,
    (_event, payload: TransactionAlertPreferencesPayload) => {
      txAlertEnabled = Boolean(payload?.enabled);
      txAlertReminderMinutes = sanitizeTxReminderMinutes(payload?.reminderMinutes);
      txAlertTracker.onPreferencesUpdated();
    },
  );

  ipcMain.handle(IPC_CHANNELS.UPDATE_GET_STATUS, () => {
    return updater.getStatus();
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_CHECK, () => {
    return updater.checkForUpdates();
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_DOWNLOAD, () => {
    return updater.downloadUpdate();
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_INSTALL, () => {
    return updater.installUpdate();
  });

  const widgetManager = getCalcWidgetManager();

  ipcMain.handle(IPC_CHANNELS.CALC_WIDGET_OPEN, (_event, initialState: CalcWidgetSnapshot) => {
    return widgetManager.open(initialState);
  });

  ipcMain.handle(IPC_CHANNELS.CALC_WIDGET_CLOSE, (): void => {
    widgetManager.close();
  });

  ipcMain.handle(IPC_CHANNELS.CALC_WIDGET_DOCK, (): void => {
    widgetManager.dockToMain();
  });

  ipcMain.handle(IPC_CHANNELS.CALC_WIDGET_PUSH_STATE, (_event, state: CalcWidgetSnapshot): void => {
    widgetManager.pushState(state);
  });

  ipcMain.handle(IPC_CHANNELS.CALC_WIDGET_GET_STATE, (): CalcWidgetSnapshot | null => {
    return widgetManager.getLastState();
  });

  ipcMain.handle(
    IPC_CHANNELS.CALC_WIDGET_SET_ALWAYS_ON_TOP,
    (_event, alwaysOnTop: boolean): boolean => {
      return widgetManager.setAlwaysOnTop(alwaysOnTop);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.CALC_WIDGET_UPDATE_OPTIONS,
    (_event, patch: CalcWidgetOptionsPatch): void => {
      widgetManager.forwardOptionsToMain(patch);
    },
  );

  const valWidgetManager = getValueWidgetManager();

  ipcMain.handle(
    IPC_CHANNELS.VALUE_WIDGET_OPEN,
    (_event, initialState: ValueWidgetSnapshot) => {
      return valWidgetManager.open(initialState);
    },
  );

  ipcMain.handle(IPC_CHANNELS.VALUE_WIDGET_CLOSE, (): void => {
    valWidgetManager.close();
  });

  ipcMain.handle(IPC_CHANNELS.VALUE_WIDGET_DOCK, (): void => {
    valWidgetManager.dockToMain();
  });

  ipcMain.handle(
    IPC_CHANNELS.VALUE_WIDGET_PUSH_STATE,
    (_event, state: ValueWidgetSnapshot): void => {
      valWidgetManager.pushState(state);
    },
  );

  ipcMain.handle(IPC_CHANNELS.VALUE_WIDGET_GET_STATE, (): ValueWidgetSnapshot | null => {
    return valWidgetManager.getLastState();
  });

  ipcMain.handle(
    IPC_CHANNELS.VALUE_WIDGET_SET_ALWAYS_ON_TOP,
    (_event, alwaysOnTop: boolean): boolean => {
      return valWidgetManager.setAlwaysOnTop(alwaysOnTop);
    },
  );
}

function createMainWindow(): BrowserWindow {
  const windowIconFilename = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  const windowIconPath = resolveAppIcon(windowIconFilename);
  const windowTitle = formatAppTitle(APP_BASE_TITLE, isDev);
  const resolvedBounds = resolveRestoredWindowBounds(
    windowPreferences.bounds,
    screen.getAllDisplays(),
  );

  const mainWindow = new BrowserWindow({
    width: resolvedBounds.width,
    height: resolvedBounds.height,
    ...(resolvedBounds.x !== undefined && resolvedBounds.y !== undefined
      ? { x: resolvedBounds.x, y: resolvedBounds.y }
      : {}),
    minWidth: MIN_WINDOW_WIDTH,
    minHeight: MIN_WINDOW_HEIGHT,
    title: windowTitle,
    icon: fs.existsSync(windowIconPath) ? windowIconPath : undefined,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#0F1117',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setZoomFactor(windowPreferences.zoomFactor);
  mainWindow.webContents.on('did-finish-load', () => {
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.setZoomFactor(windowPreferences.zoomFactor);
    }
  });

  if (windowPreferences.startMaximized) {
    mainWindow.maximize();
  }

  mainWindow.on('resize', () => {
    captureAndSaveWindowBounds(mainWindow);
  });

  mainWindow.on('move', () => {
    captureAndSaveWindowBounds(mainWindow);
  });

  mainWindow.on('maximize', () => {
    mainWindow.webContents.send(IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED, true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow.webContents.send(IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED, false);
  });

  mainWindow.on('focus', () => {
    txAlertTracker.onWindowFocus();
    if (activeTxNotification) {
      activeTxNotification.close();
      activeTxNotification = null;
    }
  });

  mainWindow.on('blur', () => {
    txAlertTracker.onWindowBlurOrHide();
  });

  mainWindow.on('minimize', () => {
    txAlertTracker.onWindowBlurOrHide();
  });

  mainWindow.on('hide', () => {
    txAlertTracker.onWindowBlurOrHide();
  });

  mainWindow.on('close', (event) => {
    captureAndSaveWindowBounds(mainWindow, true);

    if (
      shouldMinimizeToTrayOnClose({
        minimizeToTrayOnClose: windowPreferences.minimizeToTrayOnClose,
        quitRequested,
        allowWindowClose,
        hasTray: appTray !== null,
      })
    ) {
      event.preventDefault();
      mainWindow.hide();
      return;
    }

    if (!allowWindowClose && connectionManager?.hasOpenTransactions()) {
      event.preventDefault();
      if (!mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC_CHANNELS.APP_BEFORE_CLOSE);
      }
    }
  });

  mainWindow.on('closed', () => {
    if (mainWindowRef === mainWindow) {
      mainWindowRef = null;
    }
    calcWidgetManager?.dispose();
    valueWidgetManager?.dispose();
  });

  mainWindowRef = mainWindow;

  if (isDev) {
    void mainWindow.loadURL(DEV_SERVER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  }

  return mainWindow;
}

function focusMainWindow(): void {
  const existing = getActiveMainWindow();
  if (restoreAndFocusWindow(existing ?? undefined)) {
    return;
  }
  if (app.isReady()) {
    createMainWindow();
  }
}

function createAppTray(): void {
  if (appTray) return;

  const trayFilename = process.platform === 'win32' ? 'tray-icon-16.png' : 'tray-icon.png';
  const trayPath = resolveAppIcon(trayFilename);
  if (!fs.existsSync(trayPath)) return;

  const image = nativeImage.createFromPath(trayPath);
  if (image.isEmpty()) return;

  const tray = new Tray(image);
  tray.setToolTip(formatAppTitle(APP_BASE_TITLE, isDev));
  tray.on('click', () => focusMainWindow());
  appTray = tray;
  refreshTrayMenu();
}

const hasSingleInstanceLock = setupSingleInstanceGuard({
  requestLock: () => app.requestSingleInstanceLock(),
  registerSecondInstanceListener: (listener) => {
    app.on('second-instance', () => {
      listener();
    });
  },
  onSecondInstance: () => {
    focusMainWindow();
  },
  onLockFailed: () => {
    app.quit();
  },
});

if (hasSingleInstanceLock) {
  app.whenReady().then(() => {
    loadCurrentWindowPreferences();
    registerIpcHandlers();
    createMainWindow();
    createAppTray();
    getAutoUpdaterService().start();

    app.on('activate', () => {
      if (!getActiveMainWindow()) {
        createMainWindow();
      }
    });
  });

  app.on('before-quit', (event) => {
    quitRequested = true;
    const activeWindow = getActiveMainWindow();
    if (activeWindow) {
      captureAndSaveWindowBounds(activeWindow, true);
    }
    if (persistBoundsTimer) {
      clearTimeout(persistBoundsTimer);
      persistBoundsTimer = null;
    }

    if (!allowWindowClose && connectionManager?.hasOpenTransactions()) {
      if (activeWindow) {
        event.preventDefault();
        if (activeWindow.isMinimized()) {
          activeWindow.restore();
        }
        activeWindow.show();
        activeWindow.focus();
        activeWindow.webContents.send(IPC_CHANNELS.APP_BEFORE_CLOSE);
        return;
      }
    }

    if (!isShutdownCleanupDone && connectionManager?.hasOpenTransactions()) {
      event.preventDefault();
      isShutdownCleanupDone = true;
    txAlertTracker.dispose();
    if (activeTxNotification) {
      activeTxNotification.close();
      activeTxNotification = null;
    }
      allowWindowClose = true;
      const managerToClose = connectionManager;
      void Promise.race([
        managerToClose.disconnectAll().catch(() => undefined),
        new Promise<void>((resolve) => setTimeout(resolve, 3000)),
      ]).finally(() => {
        app.quit();
      });
      return;
    }

    isShutdownCleanupDone = true;
    txAlertTracker.dispose();
    if (activeTxNotification) {
      activeTxNotification.close();
      activeTxNotification = null;
    }
    if (unsubscribeAutoUpdater) {
      unsubscribeAutoUpdater();
      unsubscribeAutoUpdater = null;
    }
    if (autoUpdaterService) {
      autoUpdaterService.dispose();
    }
    if (calcWidgetManager) {
      calcWidgetManager.dispose();
      calcWidgetManager = null;
    }
    if (valueWidgetManager) {
      valueWidgetManager.dispose();
      valueWidgetManager = null;
    }
    if (appTray) {
      appTray.destroy();
      appTray = null;
    }
    if (connectionManager) {
      void connectionManager.disconnectAll();
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
