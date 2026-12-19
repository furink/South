import { app, BrowserWindow, ipcMain, Menu, nativeImage, safeStorage, shell, Tray } from 'electron';
import fs from 'fs';
import path from 'path';
import type {
  ConnectionSavePayload,
  ConnectionTestPayload,
  ListObjectsRequest,
  ObjectDetailsRequest,
  QueryExecutionRequest,
  TableColumnsRequest,
  TransactionIsolationRequest,
  TransactionTabRequest,
} from '../shared/database';
import { IPC_CHANNELS, type AppInfo, type UpdateStatusSnapshot } from '../shared/ipc';
import {
  detectIsDev,
  formatAppTitle,
  resolveDevUserDataPath,
  resolveIconAssetPath,
} from './appEnvironment';
import { AutoUpdaterService } from './autoUpdater';
import { AdapterRegistry } from './adapters/adapterRegistry';
import { MssqlAdapter } from './adapters/mssqlAdapter';
import { MysqlAdapter } from './adapters/mysqlAdapter';
import { PostgresAdapter } from './adapters/postgresAdapter';
import { ConnectionManager } from './connections/connectionManager';
import { ConnectionRepository } from './connections/connectionRepository';
import { SecretStore } from './security/secretStore';
import { SshTunnelManager } from './ssh/sshTunnelManager';

const isDev = detectIsDev(app.isPackaged, process.env.NODE_ENV);
const DEV_SERVER_URL = 'http://localhost:5174';
const APP_BASE_TITLE = 'South';
const devUserDataPath = resolveDevUserDataPath(app.getPath('appData'), isDev);
if (devUserDataPath) {
  app.setPath('userData', devUserDataPath);
}

let connectionManager: ConnectionManager | null = null;
let autoUpdaterService: AutoUpdaterService | null = null;
let unsubscribeAutoUpdater: (() => void) | null = null;
let appTray: Tray | null = null;
let allowWindowClose = false;
let isShutdownCleanupDone = false;
let quitRequested = false;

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
    const secretStore = new SecretStore(storageDir);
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
      for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed()) {
          win.webContents.send(IPC_CHANNELS.UPDATE_STATUS_CHANGED, snapshot);
        }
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

  ipcMain.handle(IPC_CHANNELS.CONNECTIONS_LIST, () => {
    return manager.listConnections();
  });

  ipcMain.handle(IPC_CHANNELS.CONNECTIONS_SAVE, (_event, payload: ConnectionSavePayload) => {
    return manager.saveConnection(payload);
  });

  ipcMain.handle(IPC_CHANNELS.CONNECTIONS_DELETE, (_event, id: string) => {
    return manager.deleteConnection(id);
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

  ipcMain.handle(IPC_CHANNELS.CONNECTIONS_CONNECT, (_event, id: string) => {
    return manager.connect(id);
  });

  ipcMain.handle(IPC_CHANNELS.CONNECTIONS_DISCONNECT, (_event, id: string) => {
    return manager.disconnect(id);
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

  ipcMain.handle(IPC_CHANNELS.QUERY_EXECUTE, (_event, request: QueryExecutionRequest) => {
    return manager.executeQuery(request);
  });

  ipcMain.handle(IPC_CHANNELS.QUERY_CANCEL, (_event, queryId: string) => {
    return manager.cancelQuery(queryId);
  });

  ipcMain.handle(IPC_CHANNELS.TRANSACTION_BEGIN, (_event, request: TransactionTabRequest) => {
    return manager.beginTransaction(request);
  });

  ipcMain.handle(IPC_CHANNELS.TRANSACTION_COMMIT, (_event, request: TransactionTabRequest) => {
    return manager.commitTransaction(request);
  });

  ipcMain.handle(IPC_CHANNELS.TRANSACTION_ROLLBACK, (_event, request: TransactionTabRequest) => {
    return manager.rollbackTransaction(request);
  });

  ipcMain.handle(
    IPC_CHANNELS.TRANSACTION_SET_ISOLATION,
    (_event, request: TransactionIsolationRequest) => {
      return manager.setTransactionIsolation(request);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.TRANSACTION_RELEASE_TAB,
    (_event, request: { connectionId: string; tabId: string }) => {
      return manager.releaseTabSession(request.connectionId, request.tabId);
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
}

function createMainWindow(): BrowserWindow {
  const windowIconFilename = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  const windowIconPath = resolveAppIcon(windowIconFilename);
  const windowTitle = formatAppTitle(APP_BASE_TITLE, isDev);

  const mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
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

  mainWindow.on('maximize', () => {
    mainWindow.webContents.send(IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED, true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow.webContents.send(IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED, false);
  });

  mainWindow.on('close', (event) => {
    if (!allowWindowClose && connectionManager?.hasOpenTransactions()) {
      event.preventDefault();
      if (!mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC_CHANNELS.APP_BEFORE_CLOSE);
      }
    }
  });

  if (isDev) {
    void mainWindow.loadURL(DEV_SERVER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  }

  return mainWindow;
}

function focusMainWindow(): void {
  const existing = BrowserWindow.getAllWindows()[0];
  const win = existing ?? createMainWindow();
  if (win.isMinimized()) {
    win.restore();
  }
  win.show();
  win.focus();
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
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: 'Abrir South',
        click: () => focusMainWindow(),
      },
      { type: 'separator' },
      {
        label: 'Sair',
        click: () => app.quit(),
      },
    ]),
  );
  tray.on('click', () => focusMainWindow());
  appTray = tray;
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createMainWindow();
  createAppTray();
  getAutoUpdaterService().start();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('before-quit', (event) => {
  if (!allowWindowClose && connectionManager?.hasOpenTransactions()) {
    const activeWindow = BrowserWindow.getAllWindows().find((win) => !win.isDestroyed());
    if (activeWindow) {
      quitRequested = true;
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
  if (unsubscribeAutoUpdater) {
    unsubscribeAutoUpdater();
    unsubscribeAutoUpdater = null;
  }
  if (autoUpdaterService) {
    autoUpdaterService.dispose();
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
