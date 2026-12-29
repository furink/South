import type { ConnectionEnvironment } from '../shared/ipc';

export interface OpenTabTransactionMeta {
  key: string;
  connectionId: string;
  tabId: string;
  connectionName: string;
  environment: ConnectionEnvironment;
  startedAt: number;
  hasPendingChanges: boolean;
}

export interface PendingTransactionNotificationPayload {
  title: string;
  body: string;
  targetConnectionId: string;
  targetTabId: string;
  isProduction: boolean;
  pendingCount: number;
}

export const DEFAULT_TX_ALERT_DEBOUNCE_MS = 6000;
export const TX_REMINDER_OPTIONS_MINUTES = [0, 5, 15, 30] as const;

export function sanitizeTxReminderMinutes(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  if (rounded <= 0) return 0;
  if (rounded > 120) return 120;
  return rounded;
}

/**
 * Ordena transações pendentes priorizando conexões de Produção e depois a mais antiga.
 */
export function sortPendingTransactions(
  items: readonly OpenTabTransactionMeta[],
): OpenTabTransactionMeta[] {
  return [...items].sort((a, b) => {
    const aProd = a.environment === 'production' ? 0 : 1;
    const bProd = b.environment === 'production' ? 0 : 1;
    if (aProd !== bProd) return aProd - bProd;
    return a.startedAt - b.startedAt;
  });
}

/**
 * Filtra apenas transações com alterações pendentes de confirmação ou reversão.
 */
export function filterPendingTransactions(
  items: readonly OpenTabTransactionMeta[],
): OpenTabTransactionMeta[] {
  return sortPendingTransactions(items.filter((item) => item.hasPendingChanges));
}

/**
 * Monta o conteúdo funcional da notificação nativa do SO sem jargões técnicos ou IDs internos.
 */
export function buildPendingTransactionNotification(
  pending: readonly OpenTabTransactionMeta[],
): PendingTransactionNotificationPayload | null {
  const ordered = sortPendingTransactions(pending.filter((item) => item.hasPendingChanges));
  if (ordered.length === 0) return null;

  const primary = ordered[0];
  const hasProd = ordered.some((item) => item.environment === 'production');
  const count = ordered.length;

  const title = hasProd
    ? 'Atenção: alteração pendente em Produção'
    : 'Atenção: alteração pendente de confirmação';

  const body =
    count === 1
      ? `A conexão "${primary.connectionName}" possui alterações aguardando confirmação ou reversão. Clique para revisar.`
      : `${count} abas possuem alterações aguardando confirmação ou reversão (prioridade: "${primary.connectionName}"). Clique para revisar.`;

  return {
    title,
    body,
    targetConnectionId: primary.connectionId,
    targetTabId: primary.tabId,
    isProduction: hasProd,
    pendingCount: count,
  };
}

/**
 * Decide se um evento de janela/perda de foco deve disparar alerta de transação pendente.
 */
export function shouldTriggerTransactionAlert(params: {
  enabled: boolean;
  isWindowFocused: boolean;
  pendingCount: number;
}): boolean {
  return params.enabled && !params.isWindowFocused && params.pendingCount > 0;
}

/**
 * Gera um ícone de badge numérico discreto em SVG data URL para o overlay da barra de tarefas no Windows.
 */
export function buildOverlayBadgeSvgDataUrl(count: number, hasProduction: boolean): string {
  const label = count > 9 ? '9+' : String(Math.max(1, count));
  const fill = hasProduction ? '#DC2626' : '#D97706';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><circle cx="16" cy="16" r="15" fill="${fill}" stroke="#FFFFFF" stroke-width="2"/><text x="16" y="21" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" font-weight="700" fill="#FFFFFF">${label}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf-8').toString('base64')}`;
}

export interface TransactionAlertTrackerOptions {
  debounceMs?: number;
  getEnabled: () => boolean;
  getReminderMinutes: () => number;
  getPendingTransactions: () => OpenTabTransactionMeta[];
  onNotify: (payload: PendingTransactionNotificationPayload) => void;
}

/**
 * Controla debounce curto anti-spam e lembretes periódicos opcionais para transações pendentes.
 */
export class TransactionAlertTracker {
  private readonly debounceMs: number;
  private readonly getEnabled: () => boolean;
  private readonly getReminderMinutes: () => number;
  private readonly getPendingTransactions: () => OpenTabTransactionMeta[];
  private readonly onNotify: (payload: PendingTransactionNotificationPayload) => void;

  private isWindowFocused = true;
  private debounceTimer: NodeJS.Timeout | null = null;
  private reminderTimer: NodeJS.Timeout | null = null;

  constructor(options: TransactionAlertTrackerOptions) {
    this.debounceMs = options.debounceMs ?? DEFAULT_TX_ALERT_DEBOUNCE_MS;
    this.getEnabled = options.getEnabled;
    this.getReminderMinutes = options.getReminderMinutes;
    this.getPendingTransactions = options.getPendingTransactions;
    this.onNotify = options.onNotify;
  }

  onWindowFocus(): void {
    this.isWindowFocused = true;
    this.clearTimers();
  }

  onWindowBlurOrHide(): void {
    this.isWindowFocused = false;
    this.scheduleDebouncedAlert();
  }

  onTransactionsUpdated(): void {
    const pending = this.getPendingTransactions();
    if (pending.length === 0) {
      this.clearTimers();
      return;
    }
    if (!this.isWindowFocused && !this.debounceTimer && !this.reminderTimer) {
      this.scheduleDebouncedAlert();
    }
  }

  onPreferencesUpdated(): void {
    if (!this.getEnabled()) {
      this.clearTimers();
      return;
    }
    this.clearReminderTimer();
    if (!this.isWindowFocused && this.getPendingTransactions().length > 0 && !this.debounceTimer) {
      this.scheduleReminderIfConfigured();
    }
  }

  dispose(): void {
    this.clearTimers();
  }

  private scheduleDebouncedAlert(): void {
    this.clearDebounceTimer();
    const pending = this.getPendingTransactions();
    if (
      !shouldTriggerTransactionAlert({
        enabled: this.getEnabled(),
        isWindowFocused: this.isWindowFocused,
        pendingCount: pending.length,
      })
    ) {
      return;
    }

    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      this.dispatchIfEligible();
    }, this.debounceMs);
  }

  private scheduleReminderIfConfigured(): void {
    this.clearReminderTimer();
    const minutes = sanitizeTxReminderMinutes(this.getReminderMinutes());
    if (minutes <= 0 || !this.getEnabled() || this.isWindowFocused) return;
    if (this.getPendingTransactions().length === 0) return;

    this.reminderTimer = setTimeout(() => {
      this.reminderTimer = null;
      this.dispatchIfEligible();
    }, minutes * 60 * 1000);
  }

  private dispatchIfEligible(): void {
    const pending = this.getPendingTransactions();
    if (
      !shouldTriggerTransactionAlert({
        enabled: this.getEnabled(),
        isWindowFocused: this.isWindowFocused,
        pendingCount: pending.length,
      })
    ) {
      return;
    }

    const payload = buildPendingTransactionNotification(pending);
    if (!payload) return;

    this.onNotify(payload);
    this.scheduleReminderIfConfigured();
  }

  private clearDebounceTimer(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  private clearReminderTimer(): void {
    if (this.reminderTimer) {
      clearTimeout(this.reminderTimer);
      this.reminderTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearDebounceTimer();
    this.clearReminderTimer();
  }
}
