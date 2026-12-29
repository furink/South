import fs from 'fs';
import path from 'path';
import type {
  ConnectionEnvironment,
  WindowBounds,
  WindowPreferences,
  WindowPreferencesPatch,
} from '../shared/ipc';
import { clampZoomFactor, ZOOM_FACTOR_DEFAULT } from '../shared/zoom';

export type { WindowBounds, WindowPreferences, WindowPreferencesPatch };

export const DEFAULT_WINDOW_WIDTH = 1360;
export const DEFAULT_WINDOW_HEIGHT = 860;
export const MIN_WINDOW_WIDTH = 1024;
export const MIN_WINDOW_HEIGHT = 680;
export const MIN_VISIBLE_PX = 80;

export interface DisplayWorkArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DisplayLike {
  workArea: DisplayWorkArea;
}

export interface ActiveTrayConnection {
  id: string;
  name: string;
  environment: ConnectionEnvironment;
}

export interface TrayMenuTemplateItem {
  label?: string;
  type?: 'normal' | 'separator';
  enabled?: boolean;
  click?: () => void;
}

export const DEFAULT_WINDOW_PREFERENCES: WindowPreferences = {
  startMaximized: false,
  minimizeToTrayOnClose: false,
  zoomFactor: ZOOM_FACTOR_DEFAULT,
  bounds: null,
};

const ENVIRONMENT_LABELS: Record<ConnectionEnvironment, string> = {
  development: 'Desenvolvimento',
  staging: 'Homologação',
  production: 'Produção',
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Valida e normaliza coordenadas e dimensões de uma janela.
 */
export function sanitizeWindowBounds(raw: unknown): WindowBounds | null {
  if (!isPlainRecord(raw)) return null;
  const { x, y, width, height } = raw;
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    typeof width !== 'number' ||
    typeof height !== 'number'
  ) {
    return null;
  }
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width) || !Number.isFinite(height)) {
    return null;
  }
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.max(MIN_WINDOW_WIDTH, Math.round(width)),
    height: Math.max(MIN_WINDOW_HEIGHT, Math.round(height)),
  };
}

/**
 * Normaliza preferências de janela garantindo valores padrão seguros para campos ausentes ou inválidos.
 */
export function sanitizeWindowPreferences(raw: unknown): WindowPreferences {
  const root = isPlainRecord(raw) ? raw : {};
  return {
    startMaximized:
      typeof root.startMaximized === 'boolean'
        ? root.startMaximized
        : DEFAULT_WINDOW_PREFERENCES.startMaximized,
    minimizeToTrayOnClose:
      typeof root.minimizeToTrayOnClose === 'boolean'
        ? root.minimizeToTrayOnClose
        : DEFAULT_WINDOW_PREFERENCES.minimizeToTrayOnClose,
    zoomFactor: clampZoomFactor(root.zoomFactor),
    bounds: sanitizeWindowBounds(root.bounds),
  };
}

function getIntersectionArea(a: WindowBounds, b: DisplayWorkArea): { width: number; height: number } {
  const left = Math.max(a.x, b.x);
  const top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  return {
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

/**
 * Valida se os bounds salvos estão suficientemente visíveis em algum monitor conectado.
 * Caso contrário, retorna dimensões padrão sem coordenadas para abertura centralizada.
 */
export function resolveRestoredWindowBounds(
  savedBounds: WindowBounds | null,
  displays: readonly DisplayLike[],
): { x?: number; y?: number; width: number; height: number } {
  const fallback = {
    width: DEFAULT_WINDOW_WIDTH,
    height: DEFAULT_WINDOW_HEIGHT,
  };

  if (!savedBounds || displays.length === 0) {
    return fallback;
  }

  const normalized = sanitizeWindowBounds(savedBounds);
  if (!normalized) {
    return fallback;
  }

  const matchingDisplay = displays.find((display) => {
    const intersection = getIntersectionArea(normalized, display.workArea);
    return intersection.width >= MIN_VISIBLE_PX && intersection.height >= MIN_VISIBLE_PX;
  });

  if (!matchingDisplay) {
    return fallback;
  }

  const area = matchingDisplay.workArea;
  const maxWidth = Math.max(MIN_WINDOW_WIDTH, area.width);
  const maxHeight = Math.max(MIN_WINDOW_HEIGHT, area.height);
  const width = Math.max(MIN_WINDOW_WIDTH, Math.min(normalized.width, maxWidth));
  const height = Math.max(MIN_WINDOW_HEIGHT, Math.min(normalized.height, maxHeight));

  const minX = area.x - width + MIN_VISIBLE_PX;
  const maxX = area.x + area.width - MIN_VISIBLE_PX;
  const minY = area.y;
  const maxY = Math.max(area.y, area.y + area.height - MIN_VISIBLE_PX);

  return {
    x: Math.round(Math.max(minX, Math.min(normalized.x, maxX))),
    y: Math.round(Math.max(minY, Math.min(normalized.y, maxY))),
    width: Math.round(width),
    height: Math.round(height),
  };
}

/**
 * Decide se o evento de fechamento da janela deve ocultar o aplicativo na bandeja.
 */
export function shouldMinimizeToTrayOnClose(params: {
  minimizeToTrayOnClose: boolean;
  quitRequested: boolean;
  allowWindowClose: boolean;
  hasTray: boolean;
}): boolean {
  return (
    params.minimizeToTrayOnClose &&
    !params.quitRequested &&
    !params.allowWindowClose &&
    params.hasTray
  );
}

/**
 * Monta o template do menu de contexto da bandeja com conexões ativas e ações rápidas.
 */
export function buildTrayMenuTemplate(params: {
  activeConnections: readonly ActiveTrayConnection[];
  pendingTransactionCount?: number;
  hasProductionPendingTransaction?: boolean;
  onFocus: () => void;
  onDisconnectAll: () => void;
  onQuit: () => void;
}): TrayMenuTemplateItem[] {
  const {
    activeConnections,
    pendingTransactionCount = 0,
    hasProductionPendingTransaction = false,
    onFocus,
    onDisconnectAll,
    onQuit,
  } = params;
  const items: TrayMenuTemplateItem[] = [];

  if (pendingTransactionCount > 0) {
    const label =
      pendingTransactionCount === 1
        ? hasProductionPendingTransaction
          ? '⚠ 1 transação pendente em Produção'
          : '⚠ 1 transação pendente de confirmação'
        : hasProductionPendingTransaction
          ? `⚠ ${pendingTransactionCount} transações pendentes (inclui Produção)`
          : `⚠ ${pendingTransactionCount} transações pendentes de confirmação`;
    items.push({
      label,
      enabled: true,
      click: onFocus,
    });
    items.push({ type: 'separator' });
  }

  if (activeConnections.length === 0) {
    items.push({
      label: 'Nenhuma conexão ativa',
      enabled: false,
    });
  } else {
    items.push({
      label: `Conexões ativas (${activeConnections.length})`,
      enabled: false,
    });
    for (const conn of activeConnections) {
      items.push({
        label: `• ${conn.name} · ${ENVIRONMENT_LABELS[conn.environment]}`,
        enabled: false,
      });
    }
    items.push({
      label: 'Desconectar todas',
      enabled: true,
      click: onDisconnectAll,
    });
  }

  items.push(
    { type: 'separator' },
    {
      label: 'Abrir South',
      click: onFocus,
    },
    {
      label: 'Sair',
      click: onQuit,
    },
  );

  return items;
}

/**
 * Lê preferências de janela do disco com fallback seguro caso o arquivo não exista ou esteja inválido.
 */
export function loadWindowPreferences(filePath: string): WindowPreferences {
  try {
    if (!fs.existsSync(filePath)) {
      return { ...DEFAULT_WINDOW_PREFERENCES };
    }
    const rawText = fs.readFileSync(filePath, 'utf-8');
    const parsed: unknown = JSON.parse(rawText);
    return sanitizeWindowPreferences(parsed);
  } catch {
    return { ...DEFAULT_WINDOW_PREFERENCES };
  }
}

/**
 * Persiste preferências de janela em disco garantindo criação do diretório e escrita atômica.
 */
export function saveWindowPreferences(filePath: string, preferences: WindowPreferences): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const normalized = sanitizeWindowPreferences(preferences);
  const tempPath = `${filePath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(normalized, null, 2), 'utf-8');
  fs.renameSync(tempPath, filePath);
}

/**
 * Aplica um patch parcial sobre preferências existentes e normaliza o resultado.
 */
export function mergeWindowPreferences(
  current: WindowPreferences,
  patch: WindowPreferencesPatch,
): WindowPreferences {
  return sanitizeWindowPreferences({
    startMaximized: patch.startMaximized ?? current.startMaximized,
    minimizeToTrayOnClose: patch.minimizeToTrayOnClose ?? current.minimizeToTrayOnClose,
    zoomFactor: patch.zoomFactor ?? current.zoomFactor,
    bounds: patch.bounds === undefined ? current.bounds : patch.bounds,
  });
}
