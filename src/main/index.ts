import { app, BrowserWindow, ipcMain, safeStorage } from 'electron';
import path from 'path';
import type {
  ConnectionSavePayload,
  ConnectionTestPayload,
  ListObjectsRequest,
  ObjectDetailsRequest,
  QueryExecutionRequest,
} from '../shared/database';
import { IPC_CHANNELS, type AppInfo } from '../shared/ipc';
import { AdapterRegistry } from './adapters/adapterRegistry';
import { MssqlAdapter } from './adapters/mssqlAdapter';
import { MysqlAdapter } from './adapters/mysqlAdapter';
import { PostgresAdapter } from './adapters/postgresAdapter';
import { ConnectionManager } from './connections/connectionManager';
import { ConnectionRepository } from './connections/connectionRepository';
import { SecretStore } from './security/secretStore';
import { SshTunnelManager } from './ssh/sshTunnelManager';

const isDev = process.env.NODE_ENV === 'development';
const DEV_SERVER_URL = 'http://localhost:5174';

let connectionManager: ConnectionManager | null = null;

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

function registerIpcHandlers(): void {
  const manager = getConnectionManager();

  ipcMain.handle(IPC_CHANNELS.APP_GET_INFO, (): AppInfo => {
    return {
      name: app.getName(),
      version: app.getVersion(),
      platform: process.platform,
      secureStorageAvailable: safeStorage.isEncryptionAvailable(),
    };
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

  ipcMain.handle(IPC_CHANNELS.QUERY_EXECUTE, (_event, request: QueryExecutionRequest) => {
    return manager.executeQuery(request);
  });

  ipcMain.handle(IPC_CHANNELS.QUERY_CANCEL, (_event, queryId: string) => {
    return manager.cancelQuery(queryId);
  });
}

function createMainWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: 'South',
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

  if (isDev) {
    void mainWindow.loadURL(DEV_SERVER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  }

  return mainWindow;
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('before-quit', () => {
  if (connectionManager) {
    void connectionManager.disconnectAll();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
