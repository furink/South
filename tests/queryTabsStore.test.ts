import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QueryExecutionResult } from '../src/shared/database';
import type { SouthApi } from '../src/shared/ipc';
import { useQueryTabsStore } from '../src/renderer/stores/useQueryTabsStore';

function setupSouthApiMock(overrides: Partial<SouthApi> = {}) {
  const executeQuery =
    overrides.executeQuery ??
    vi.fn().mockResolvedValue({
      columns: [{ name: 'id', dataType: 'int' }],
      rows: [{ id: 1 }],
      rowCount: 1,
      executionTimeMs: 14,
      truncated: false,
    } satisfies QueryExecutionResult);
  const cancelQuery = overrides.cancelQuery ?? vi.fn().mockResolvedValue(true);

  Object.defineProperty(globalThis, 'window', {
    value: {
      southApi: {
        ...overrides,
        executeQuery,
        cancelQuery,
      },
    },
    configurable: true,
    writable: true,
  });

  return { executeQuery, cancelQuery };
}

describe('useQueryTabsStore', () => {
  beforeEach(() => {
    useQueryTabsStore.setState({ tabs: [], activeTabId: null });
  });

  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('gerencia múltiplas abas independentes por conexão', () => {
    const t1 = useQueryTabsStore.getState().openNewTab('conn-1', 'SELECT 1', 'Aba A');
    const t2 = useQueryTabsStore.getState().openNewTab('conn-1', 'SELECT 2', 'Aba B');
    const t3 = useQueryTabsStore.getState().openNewTab('conn-2', 'SELECT 3', 'Aba C');

    expect(useQueryTabsStore.getState().tabs).toHaveLength(3);
    expect(useQueryTabsStore.getState().activeTabId).toBe(t3);

    useQueryTabsStore.getState().setActiveTab(t2);
    useQueryTabsStore.getState().closeTab(t2);
    expect(useQueryTabsStore.getState().activeTabId).toBe(t1);

    useQueryTabsStore.getState().closeTabsForConnection('conn-1');
    expect(useQueryTabsStore.getState().tabs.map((t) => t.connectionId)).toEqual(['conn-2']);
  });

  it('exige confirmação antes de executar comando destrutivo em Produção', async () => {
    const { executeQuery } = setupSouthApiMock();
    const tabId = useQueryTabsStore.getState().openNewTab('conn-prod', 'DELETE FROM pedidos');

    await useQueryTabsStore.getState().executeTabQuery(tabId, { isProduction: true });
    let tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId);
    expect(tab?.pendingConfirmation).not.toBeNull();
    expect(executeQuery).not.toHaveBeenCalled();

    await useQueryTabsStore.getState().executeTabQuery(tabId, {
      isProduction: true,
      confirmed: true,
    });
    tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId);
    expect(tab?.pendingConfirmation).toBeNull();
    expect(executeQuery).toHaveBeenCalledTimes(1);
    expect(tab?.result?.rowCount).toBe(1);
  });

  it('suporta cancelamento de consulta em andamento', async () => {
    let rejectPromise!: (reason?: unknown) => void;
    const { cancelQuery } = setupSouthApiMock({
      executeQuery: vi.fn().mockImplementation(
        () =>
          new Promise((_resolve, reject) => {
            rejectPromise = reject;
          }),
      ),
    });

    const tabId = useQueryTabsStore.getState().openNewTab('conn-1', 'SELECT * FROM grande');
    const execPromise = useQueryTabsStore.getState().executeTabQuery(tabId);

    expect(useQueryTabsStore.getState().tabs[0]?.isRunning).toBe(true);
    await useQueryTabsStore.getState().cancelTabQuery(tabId);
    expect(cancelQuery).toHaveBeenCalledTimes(1);

    rejectPromise(new Error('Consulta cancelada pelo usuário.'));
    await execPromise;

    const tab = useQueryTabsStore.getState().tabs[0];
    expect(tab?.isRunning).toBe(false);
    expect(tab?.error).toBe('Consulta cancelada pelo usuário.');
  });
});
