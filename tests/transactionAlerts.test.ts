import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildOverlayBadgeSvgDataUrl,
  buildPendingTransactionNotification,
  filterPendingTransactions,
  sanitizeTxReminderMinutes,
  shouldTriggerTransactionAlert,
  sortPendingTransactions,
  TransactionAlertTracker,
  type OpenTabTransactionMeta,
} from '../src/main/transactionAlerts';
import { buildTrayMenuTemplate } from '../src/main/windowPreferences';

function makeTx(overrides: Partial<OpenTabTransactionMeta> = {}): OpenTabTransactionMeta {
  return {
    key: 'c1::t1',
    connectionId: 'c1',
    tabId: 't1',
    connectionName: 'Banco Principal',
    environment: 'development',
    startedAt: 1000,
    hasPendingChanges: true,
    ...overrides,
  };
}

describe('transactionAlerts (REC-043 / IDEIA-057)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('filtra apenas transações com alterações pendentes e prioriza Produção', () => {
    const devOld = makeTx({ key: 'c1::t1', tabId: 't1', environment: 'development', startedAt: 100 });
    const prodNew = makeTx({ key: 'c2::t2', connectionId: 'c2', tabId: 't2', environment: 'production', startedAt: 500 });
    const cleanTx = makeTx({ key: 'c3::t3', connectionId: 'c3', tabId: 't3', hasPendingChanges: false });

    const pending = filterPendingTransactions([devOld, cleanTx, prodNew]);
    expect(pending.map((item) => item.tabId)).toEqual(['t2', 't1']);

    const ordered = sortPendingTransactions([devOld, prodNew]);
    expect(ordered[0].environment).toBe('production');
  });

  it('monta notificação funcional sem jargões técnicos e destaca Produção', () => {
    expect(buildPendingTransactionNotification([])).toBeNull();
    expect(
      buildPendingTransactionNotification([makeTx({ hasPendingChanges: false })]),
    ).toBeNull();

    const prodNotification = buildPendingTransactionNotification([
      makeTx({
        connectionId: 'prod-1',
        tabId: 'tab-9',
        connectionName: 'CRM Produção',
        environment: 'production',
      }),
    ]);
    expect(prodNotification).not.toBeNull();
    expect(prodNotification?.isProduction).toBe(true);
    expect(prodNotification?.title).toContain('Produção');
    expect(prodNotification?.body).toContain('CRM Produção');
    expect(prodNotification?.body).not.toMatch(/COMMIT|ROLLBACK|SQL/i);
    expect(prodNotification?.targetTabId).toBe('tab-9');
  });

  it('controla regra de disparo e gera SVG data URL do badge', () => {
    expect(
      shouldTriggerTransactionAlert({ enabled: true, isWindowFocused: false, pendingCount: 1 }),
    ).toBe(true);
    expect(
      shouldTriggerTransactionAlert({ enabled: false, isWindowFocused: false, pendingCount: 1 }),
    ).toBe(false);
    expect(
      shouldTriggerTransactionAlert({ enabled: true, isWindowFocused: true, pendingCount: 1 }),
    ).toBe(false);
    expect(
      shouldTriggerTransactionAlert({ enabled: true, isWindowFocused: false, pendingCount: 0 }),
    ).toBe(false);

    const badgeProd = buildOverlayBadgeSvgDataUrl(2, true);
    expect(badgeProd.startsWith('data:image/svg+xml;base64,')).toBe(true);
    const decoded = Buffer.from(badgeProd.split(',')[1], 'base64').toString('utf-8');
    expect(decoded).toContain('#DC2626');
    expect(decoded).toContain('>2<');

    const badgeOverflow = buildOverlayBadgeSvgDataUrl(15, false);
    const decodedOverflow = Buffer.from(badgeOverflow.split(',')[1], 'base64').toString('utf-8');
    expect(decodedOverflow).toContain('#D97706');
    expect(decodedOverflow).toContain('>9+<');
  });

  it('aplica debounce curto anti-spam, cancela no foco e dispara lembrete periódico', () => {
    vi.useFakeTimers();
    const onNotify = vi.fn();
    let pending: OpenTabTransactionMeta[] = [makeTx()];

    const tracker = new TransactionAlertTracker({
      debounceMs: 6000,
      getEnabled: () => true,
      getReminderMinutes: () => 5,
      getPendingTransactions: () => pending,
      onNotify,
    });

    // Sai do foco e volta antes do debounce -> não notifica
    tracker.onWindowBlurOrHide();
    vi.advanceTimersByTime(3000);
    tracker.onWindowFocus();
    vi.advanceTimersByTime(5000);
    expect(onNotify).not.toHaveBeenCalled();

    // Sai do foco e permanece -> notifica após 6s
    tracker.onWindowBlurOrHide();
    vi.advanceTimersByTime(6000);
    expect(onNotify).toHaveBeenCalledTimes(1);

    // Lembrete periódico após 5 minutos
    vi.advanceTimersByTime(5 * 60 * 1000);
    expect(onNotify).toHaveBeenCalledTimes(2);

    // Quando não há mais pendentes, limpa timers
    pending = [];
    tracker.onTransactionsUpdated();
    vi.advanceTimersByTime(10 * 60 * 1000);
    expect(onNotify).toHaveBeenCalledTimes(2);

    tracker.dispose();
  });

  it('inclui alerta de transações pendentes no menu da bandeja', () => {
    const onFocus = vi.fn();
    const template = buildTrayMenuTemplate({
      activeConnections: [{ id: 'c1', name: 'Prod', environment: 'production' }],
      pendingTransactionCount: 2,
      hasProductionPendingTransaction: true,
      onFocus,
      onDisconnectAll: vi.fn(),
      onQuit: vi.fn(),
    });

    expect(template[0].label).toContain('2 transações pendentes');
    expect(template[0].label).toContain('Produção');
    template[0].click?.();
    expect(onFocus).toHaveBeenCalledTimes(1);
  });

  it('sanitiza intervalo de lembrete periódico', () => {
    expect(sanitizeTxReminderMinutes(-5)).toBe(0);
    expect(sanitizeTxReminderMinutes(Number.NaN)).toBe(0);
    expect(sanitizeTxReminderMinutes(15)).toBe(15);
    expect(sanitizeTxReminderMinutes(999)).toBe(120);
  });
});
