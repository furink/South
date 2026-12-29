import { BrowserWindow, screen } from 'electron';
import fs from 'fs';
import path from 'path';
import {
  IPC_CHANNELS,
  type CalcWidgetOptionsPatch,
  type CalcWidgetSnapshot,
  type CalcWidgetStatusSnapshot,
  type WindowBounds,
} from '../shared/ipc';

const DEFAULT_WIDGET_WIDTH = 310;
const DEFAULT_WIDGET_HEIGHT = 420;
const MIN_WIDGET_WIDTH = 250;
const MIN_WIDGET_HEIGHT = 220;

interface CalcWidgetPrefs {
  alwaysOnTop: boolean;
  bounds: WindowBounds | null;
}

const DEFAULT_WIDGET_PREFS: CalcWidgetPrefs = {
  alwaysOnTop: true,
  bounds: null,
};

export interface CalcWidgetManagerOptions {
  prefsPath: string;
  preloadPath: string;
  iconPath?: string;
  isDev: boolean;
  devServerUrl: string;
  rendererHtmlPath: string;
  getZoomFactor: () => number;
  getMainWindow: () => BrowserWindow | null;
}

function loadPrefs(prefsPath: string): CalcWidgetPrefs {
  try {
    if (!fs.existsSync(prefsPath)) return { ...DEFAULT_WIDGET_PREFS };
    const raw = fs.readFileSync(prefsPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<CalcWidgetPrefs>;
    const bounds = parsed.bounds;
    const validBounds =
      bounds &&
      Number.isFinite(bounds.x) &&
      Number.isFinite(bounds.y) &&
      Number.isFinite(bounds.width) &&
      Number.isFinite(bounds.height) &&
      bounds.width >= MIN_WIDGET_WIDTH &&
      bounds.height >= MIN_WIDGET_HEIGHT
        ? {
            x: Math.round(bounds.x),
            y: Math.round(bounds.y),
            width: Math.round(bounds.width),
            height: Math.round(bounds.height),
          }
        : null;
    return {
      alwaysOnTop: typeof parsed.alwaysOnTop === 'boolean' ? parsed.alwaysOnTop : true,
      bounds: validBounds,
    };
  } catch {
    return { ...DEFAULT_WIDGET_PREFS };
  }
}

function savePrefs(prefsPath: string, prefs: CalcWidgetPrefs): void {
  try {
    const dir = path.dirname(prefsPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(prefsPath, JSON.stringify(prefs, null, 2), 'utf-8');
  } catch {
    // Falha de persistência não deve impedir o uso do widget
  }
}

function resolveWidgetBounds(saved: WindowBounds | null): {
  width: number;
  height: number;
  x?: number;
  y?: number;
} {
  if (!saved) {
    return { width: DEFAULT_WIDGET_WIDTH, height: DEFAULT_WIDGET_HEIGHT };
  }

  const width = Math.max(MIN_WIDGET_WIDTH, saved.width);
  const height = Math.max(MIN_WIDGET_HEIGHT, saved.height);
  const displays = screen.getAllDisplays();
  const visible = displays.some((display) => {
    const area = display.workArea;
    return (
      saved.x < area.x + area.width - 40 &&
      saved.x + width > area.x + 40 &&
      saved.y < area.y + area.height - 40 &&
      saved.y + height > area.y + 40
    );
  });

  if (!visible) {
    return { width, height };
  }
  return { x: saved.x, y: saved.y, width, height };
}

/**
 * Gerencia a janela flutuante destacável do Painel de Cálculo (REC-048 / IDEIA-012).
 */
export class CalcWidgetManager {
  private readonly options: CalcWidgetManagerOptions;
  private widgetWindow: BrowserWindow | null = null;
  private lastState: CalcWidgetSnapshot | null = null;
  private prefs: CalcWidgetPrefs;
  private persistTimer: NodeJS.Timeout | null = null;

  constructor(options: CalcWidgetManagerOptions) {
    this.options = options;
    this.prefs = loadPrefs(options.prefsPath);
  }

  public getStatus(): CalcWidgetStatusSnapshot {
    return {
      isOpen: this.isOpen(),
      alwaysOnTop: this.prefs.alwaysOnTop,
    };
  }

  public isOpen(): boolean {
    return this.widgetWindow !== null && !this.widgetWindow.isDestroyed();
  }

  public getLastState(): CalcWidgetSnapshot | null {
    return this.lastState;
  }

  public applyZoomFactor(zoomFactor: number): void {
    if (this.widgetWindow && !this.widgetWindow.isDestroyed()) {
      this.widgetWindow.webContents.setZoomFactor(zoomFactor);
    }
  }

  public open(initialState: CalcWidgetSnapshot): CalcWidgetStatusSnapshot {
    this.prefs.alwaysOnTop =
      typeof initialState.alwaysOnTop === 'boolean'
        ? initialState.alwaysOnTop
        : this.prefs.alwaysOnTop;
    this.lastState = {
      ...initialState,
      alwaysOnTop: this.prefs.alwaysOnTop,
    };

    if (this.widgetWindow && !this.widgetWindow.isDestroyed()) {
      if (this.widgetWindow.isMinimized()) {
        this.widgetWindow.restore();
      }
      this.widgetWindow.show();
      this.widgetWindow.focus();
      this.widgetWindow.setAlwaysOnTop(this.prefs.alwaysOnTop, 'floating');
      this.sendStateToWidget(this.lastState);
      return this.getStatus();
    }

    const bounds = resolveWidgetBounds(this.prefs.bounds);
    const widget = new BrowserWindow({
      width: bounds.width,
      height: bounds.height,
      ...(bounds.x !== undefined && bounds.y !== undefined
        ? { x: bounds.x, y: bounds.y }
        : {}),
      minWidth: MIN_WIDGET_WIDTH,
      minHeight: MIN_WIDGET_HEIGHT,
      title: this.options.isDev ? 'Cálculo — South [Dev]' : 'Cálculo — South',
      icon:
        this.options.iconPath && fs.existsSync(this.options.iconPath)
          ? this.options.iconPath
          : undefined,
      frame: false,
      resizable: true,
      maximizable: false,
      minimizable: true,
      skipTaskbar: false,
      alwaysOnTop: this.prefs.alwaysOnTop,
      show: false,
      backgroundColor: initialState.theme === 'dark' ? '#0F1117' : '#EEF2F9',
      webPreferences: {
        preload: this.options.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    if (this.prefs.alwaysOnTop) {
      widget.setAlwaysOnTop(true, 'floating');
    }

    widget.webContents.setZoomFactor(this.options.getZoomFactor());
    widget.webContents.on('did-finish-load', () => {
      if (widget.isDestroyed()) return;
      widget.webContents.setZoomFactor(this.options.getZoomFactor());
      if (this.lastState) {
        this.sendStateToWidget(this.lastState);
      }
    });

    widget.once('ready-to-show', () => {
      if (!widget.isDestroyed()) {
        widget.show();
      }
    });

    widget.on('resize', () => this.captureBounds(widget, false));
    widget.on('move', () => this.captureBounds(widget, false));

    widget.on('close', () => {
      this.captureBounds(widget, true);
    });

    widget.on('closed', () => {
      if (this.widgetWindow === widget) {
        this.widgetWindow = null;
      }
      this.clearPersistTimer();
      this.notifyMainStatusChanged();
    });

    this.widgetWindow = widget;

    if (this.options.isDev) {
      const separator = this.options.devServerUrl.includes('?') ? '&' : '?';
      void widget.loadURL(`${this.options.devServerUrl}${separator}widget=calc`);
    } else {
      void widget.loadFile(this.options.rendererHtmlPath, { query: { widget: 'calc' } });
    }

    this.notifyMainStatusChanged();
    return this.getStatus();
  }

  public pushState(state: CalcWidgetSnapshot): void {
    this.lastState = {
      ...state,
      alwaysOnTop: this.prefs.alwaysOnTop,
    };
    this.sendStateToWidget(this.lastState);
  }

  public setAlwaysOnTop(alwaysOnTop: boolean): boolean {
    const enabled = Boolean(alwaysOnTop);
    this.prefs.alwaysOnTop = enabled;
    savePrefs(this.options.prefsPath, this.prefs);
    if (this.widgetWindow && !this.widgetWindow.isDestroyed()) {
      this.widgetWindow.setAlwaysOnTop(enabled, 'floating');
    }
    if (this.lastState) {
      this.lastState = { ...this.lastState, alwaysOnTop: enabled };
      this.sendStateToWidget(this.lastState);
    }
    this.notifyMainStatusChanged();
    return enabled;
  }

  public forwardOptionsToMain(patch: CalcWidgetOptionsPatch): void {
    const mainWin = this.options.getMainWindow();
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send(IPC_CHANNELS.CALC_WIDGET_OPTIONS_UPDATED, patch);
    }
  }

  public dockToMain(): void {
    const mainWin = this.options.getMainWindow();
    this.close();
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send(IPC_CHANNELS.CALC_WIDGET_DOCK_REQUESTED);
      if (mainWin.isMinimized()) {
        mainWin.restore();
      }
      mainWin.show();
      mainWin.focus();
    }
  }

  public close(): void {
    this.clearPersistTimer();
    const widget = this.widgetWindow;
    if (widget && !widget.isDestroyed()) {
      this.captureBounds(widget, true);
      widget.close();
    }
    this.widgetWindow = null;
  }

  public dispose(): void {
    this.clearPersistTimer();
    const widget = this.widgetWindow;
    this.widgetWindow = null;
    if (widget && !widget.isDestroyed()) {
      this.captureBounds(widget, true);
      widget.destroy();
    }
  }

  private sendStateToWidget(state: CalcWidgetSnapshot): void {
    if (this.widgetWindow && !this.widgetWindow.isDestroyed()) {
      this.widgetWindow.webContents.send(IPC_CHANNELS.CALC_WIDGET_STATE_UPDATED, state);
    }
  }

  private notifyMainStatusChanged(): void {
    const mainWin = this.options.getMainWindow();
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send(IPC_CHANNELS.CALC_WIDGET_STATUS_CHANGED, this.getStatus());
    }
  }

  private clearPersistTimer(): void {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
  }

  private captureBounds(widget: BrowserWindow, immediate: boolean): void {
    if (widget.isDestroyed() || widget.isMinimized()) return;

    const persist = (): void => {
      if (widget.isDestroyed() || widget.isMinimized()) return;
      this.prefs.bounds = widget.getBounds();
      savePrefs(this.options.prefsPath, this.prefs);
    };

    this.clearPersistTimer();
    if (immediate) {
      persist();
      return;
    }
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      persist();
    }, 250);
  }
}
