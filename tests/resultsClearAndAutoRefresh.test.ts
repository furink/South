import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QueryExecutionResult } from '../src/shared/database';
import { useQueryTabsStore } from '../src/renderer/stores/useQueryTabsStore';
import {
  DEFAULT_SYSTEM_SETTINGS,
  useSettingsStore,
} from '../src/renderer/stores/useSettingsStore';
import {
  DEFAULT_DIFF_FLASH_DURATION_MS,
  computeResultsDiff,
  formatDiffChangesLabel,
  formatRelativeUpdateAge,
  resolveDiffFlashDurationMs,
} from '../src/renderer/utils/resultsDiff';
import {
  clampAutoRefreshInterval,
  formatAutoRefreshIntervalLabel,
  validateSqlForAutoRefresh,
} from '../src/renderer/utils/sqlTools';

function makeResult(
  rows: Record<string, unknown>[],
  columnNames: string[] = ['id', 'status'],
): QueryExecutionResult {
  return {
    columns: columnNames.map((name) => ({ name, dataType: 'text' })),
    rows,
    rowCount: rows.length,
    executionTimeMs: 12,
    truncated: false,
  };
}

describe('validateSqlForAutoRefresh (REC-042)', () => {
  it('permite estritamente consultas de leitura', () => {
    expect(validateSqlForAutoRefresh('SELECT * FROM pedidos LIMIT 10').allowed).toBe(true);
    expect(
      validateSqlForAutoRefresh('WITH ativos AS (SELECT id FROM usuarios) SELECT * FROM ativos')
        .allowed,
    ).toBe(true);
    expect(validateSqlForAutoRefresh('SHOW TABLES').allowed).toBe(true);
    expect(validateSqlForAutoRefresh('EXPLAIN SELECT id FROM clientes').allowed).toBe(true);
    expect(
      validateSqlForAutoRefresh("-- comentário com DELETE\nSELECT 'UPDATE' AS acao").allowed,
    ).toBe(true);
  });

  it('bloqueia DML, DDL, CTE com escrita, SELECT INTO, procedimentos e transações', () => {
    expect(validateSqlForAutoRefresh('').allowed).toBe(false);
    expect(validateSqlForAutoRefresh('INSERT INTO logs VALUES (1)').allowed).toBe(false);
    expect(validateSqlForAutoRefresh('UPDATE usuarios SET ativo = 1 WHERE id = 1').allowed).toBe(
      false,
    );
    expect(validateSqlForAutoRefresh('DELETE FROM sessoes WHERE expirada = 1').allowed).toBe(false);
    expect(validateSqlForAutoRefresh('DROP TABLE temp_dados').allowed).toBe(false);
    expect(validateSqlForAutoRefresh('TRUNCATE TABLE eventos').allowed).toBe(false);
    expect(
      validateSqlForAutoRefresh(
        'WITH apagados AS (DELETE FROM fila RETURNING id) SELECT * FROM apagados',
      ).allowed,
    ).toBe(false);
    expect(validateSqlForAutoRefresh('SELECT * INTO backup_pedidos FROM pedidos').allowed).toBe(
      false,
    );
    expect(validateSqlForAutoRefresh('EXEC sp_atualizar_cache').allowed).toBe(false);
    expect(validateSqlForAutoRefresh('CALL processar_fila()').allowed).toBe(false);
    expect(validateSqlForAutoRefresh('BEGIN TRANSACTION').allowed).toBe(false);
    expect(validateSqlForAutoRefresh('SELECT 1; DELETE FROM logs WHERE id = 1').allowed).toBe(
      false,
    );
  });

  it('limita e formata intervalos de auto-refresh', () => {
    expect(clampAutoRefreshInterval(0)).toBe(2);
    expect(clampAutoRefreshInterval(10.6)).toBe(11);
    expect(clampAutoRefreshInterval(99999)).toBe(3600);
    expect(formatAutoRefreshIntervalLabel(5)).toBe('5s');
    expect(formatAutoRefreshIntervalLabel(300)).toBe('5 min');
  });
});

describe('resultsDiff — Live Diff Flash (REC-042)', () => {
  it('identifica células alteradas e linhas novas entre ciclos', () => {
    const prev = makeResult([
      { id: 1, status: 'pendente' },
      { id: 2, status: 'ok' },
    ]);
    const next = makeResult([
      { id: 1, status: 'concluido' },
      { id: 2, status: 'ok' },
      { id: 3, status: 'novo' },
    ]);

    const diff = computeResultsDiff(prev, next, { nowMs: 10000 });
    expect(diff).not.toBeNull();
    expect(diff!.changedCellCount).toBe(1);
    expect(diff!.changedCells.has('0:status')).toBe(true);
    expect(diff!.addedRowCount).toBe(1);
    expect(diff!.addedRows.has(2)).toBe(true);
    expect(diff!.totalChanges).toBe(2);
    expect(formatDiffChangesLabel(diff!)).toBe('2 alterações');
    expect(formatRelativeUpdateAge(10000, 14000)).toBe('Atualizado há 4s');
    expect(formatRelativeUpdateAge(10000, 10500)).toBe('Atualizado agora');
  });

  it('retorna null quando colunas mudam ou não há resultado anterior', () => {
    const prev = makeResult([{ id: 1, status: 'ok' }], ['id', 'status']);
    const next = makeResult([{ id: 1, total: 10 }], ['id', 'total']);
    expect(computeResultsDiff(null, next)).toBeNull();
    expect(computeResultsDiff(prev, next)).toBeNull();
  });

  it('sinaliza sem alterações quando resultados são idênticos e respeita teto maxRows', () => {
    const prev = makeResult([{ id: 1, status: 'ok' }]);
    const same = computeResultsDiff(prev, makeResult([{ id: 1, status: 'ok' }]));
    expect(same?.totalChanges).toBe(0);
    expect(formatDiffChangesLabel(same!)).toBe('sem alterações');

    const capped = computeResultsDiff(
      makeResult([{ id: 1, status: 'a' }]),
      makeResult([
        { id: 1, status: 'a' },
        { id: 2, status: 'b' },
      ]),
      { maxRows: 1 },
    );
    expect(capped?.truncatedComparison).toBe(true);
    expect(capped?.addedRowCount).toBe(0);
  });

  it('calcula duração do realce conforme intervalo do auto-refresh (2s a menos ou persistente até 3s)', () => {
    expect(resolveDiffFlashDurationMs(10)).toBe(8000);
    expect(resolveDiffFlashDurationMs(5)).toBe(3000);
    expect(resolveDiffFlashDurationMs(4)).toBe(2000);
    expect(resolveDiffFlashDurationMs(3)).toBeNull();
    expect(resolveDiffFlashDurationMs(2)).toBeNull();
    expect(resolveDiffFlashDurationMs(undefined)).toBe(DEFAULT_DIFF_FLASH_DURATION_MS);
    expect(resolveDiffFlashDurationMs(null)).toBe(DEFAULT_DIFF_FLASH_DURATION_MS);
  });
});

describe('useQueryTabsStore — clearTabResults (REC-041) e Auto-Refresh (REC-042)', () => {
  const executeQueryMock = vi.fn();
  const cancelQueryMock = vi.fn().mockResolvedValue(true);

  beforeEach(() => {
    executeQueryMock.mockReset();
    cancelQueryMock.mockClear();

    useSettingsStore.setState({
      settings: {
        ...DEFAULT_SYSTEM_SETTINGS,
        editor: {
          ...DEFAULT_SYSTEM_SETTINGS.editor,
          autoFormatOnExecute: true,
        },
      },
      lastSavedAt: null,
    });

    useQueryTabsStore.setState({
      tabs: [],
      activeTabId: null,
      historyByTabId: {},
      layoutOverrideByTabId: {},
      autoRefreshByTabId: {},
      resultsDiffByTabId: {},
    });

    Object.defineProperty(globalThis, 'window', {
      value: {
        southApi: {
          executeQuery: executeQueryMock,
          cancelQuery: cancelQueryMock,
        },
      },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('limpa result, error, scriptExecution e para auto-refresh preservando SQL, banco e transação', () => {
    const store = useQueryTabsStore.getState();
    const tabId = store.openNewTab('conn-1', 'select * from fila', 'Monitor', {
      database: 'app',
      schema: 'public',
    });

    useQueryTabsStore.setState((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId
          ? {
              ...t,
              result: makeResult([{ id: 1, status: 'ok' }]),
              error: 'Erro anterior',
              transaction: {
                ...t.transaction,
                inTransaction: true,
                pendingCount: 2,
              },
            }
          : t,
      ),
    }));

    expect(useQueryTabsStore.getState().startTabAutoRefresh(tabId, { intervalSeconds: 5 }).ok).toBe(
      true,
    );

    const cleared = useQueryTabsStore.getState().clearTabResults(tabId);
    expect(cleared).toBe(true);

    const after = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId)!;
    expect(after.result).toBeNull();
    expect(after.error).toBeNull();
    expect(after.scriptExecution ?? null).toBeNull();
    expect(after.sql).toBe('select * from fila');
    expect(after.database).toBe('app');
    expect(after.transaction.inTransaction).toBe(true);
    expect(after.transaction.pendingCount).toBe(2);
    expect(useQueryTabsStore.getState().autoRefreshByTabId[tabId]).toBeUndefined();
    expect(useQueryTabsStore.getState().resultsDiffByTabId[tabId]).toBeUndefined();
  });

  it('não limpa resultados enquanto uma execução estiver em andamento', () => {
    const tabId = useQueryTabsStore.getState().openNewTab('conn-1', 'SELECT 1');
    useQueryTabsStore.setState((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId
          ? { ...t, isRunning: true, result: makeResult([{ id: 1, status: 'ok' }]) }
          : t,
      ),
    }));

    expect(useQueryTabsStore.getState().clearTabResults(tabId)).toBe(false);
    expect(useQueryTabsStore.getState().tabs[0].result).not.toBeNull();
  });

  it('congela snapshot, ignora auto-format/Undo, aplica backpressure e calcula live diff no tick', async () => {
    executeQueryMock.mockResolvedValueOnce(makeResult([{ id: 1, status: 'processando' }]));
    executeQueryMock.mockResolvedValueOnce(makeResult([{ id: 1, status: 'concluido' }]));

    const tabId = useQueryTabsStore.getState().openNewTab('conn-1', 'select id,status from fila');
    const historyBefore = useQueryTabsStore.getState().historyByTabId[tabId].past.length;

    const startRes = useQueryTabsStore.getState().startTabAutoRefresh(tabId, {
      intervalSeconds: 2,
      environment: 'development',
    });
    expect(startRes.ok).toBe(true);

    // Usuário edita o editor para um comando destrutivo enquanto o snapshot continua congelado
    useQueryTabsStore.getState().updateTabSql(tabId, 'DELETE FROM fila');

    // Ciclo 1: decrementa 2 -> 1
    await useQueryTabsStore.getState().tickTabAutoRefresh(tabId);
    expect(useQueryTabsStore.getState().autoRefreshByTabId[tabId].secondsRemaining).toBe(1);
    expect(executeQueryMock).not.toHaveBeenCalled();

    // Ciclo 2: dispara snapshot congelado com isAutoRefresh (sem formatar editor)
    await useQueryTabsStore.getState().tickTabAutoRefresh(tabId);
    expect(executeQueryMock).toHaveBeenCalledTimes(1);
    expect(executeQueryMock.mock.calls[0][0].sql).toBe('select id,status from fila');

    // Não adicionou entrada extra de formatação ao histórico
    const historyAfterTick = useQueryTabsStore.getState().historyByTabId[tabId].past.length;
    expect(historyAfterTick).toBe(historyBefore + 1); // apenas o updateTabSql manual

    // Simula backpressure: se isRunning=true, não dispara sobreposição
    useQueryTabsStore.setState((state) => ({
      tabs: state.tabs.map((t) => (t.id === tabId ? { ...t, isRunning: true } : t)),
      autoRefreshByTabId: {
        ...state.autoRefreshByTabId,
        [tabId]: { ...state.autoRefreshByTabId[tabId], secondsRemaining: 1 },
      },
    }));
    await useQueryTabsStore.getState().tickTabAutoRefresh(tabId);
    expect(executeQueryMock).toHaveBeenCalledTimes(1);
    expect(useQueryTabsStore.getState().autoRefreshByTabId[tabId].pauseReason).toBe('backpressure');

    // Libera execução e roda novo tick para gerar Live Diff Flash
    useQueryTabsStore.setState((state) => ({
      tabs: state.tabs.map((t) => (t.id === tabId ? { ...t, isRunning: false } : t)),
      autoRefreshByTabId: {
        ...state.autoRefreshByTabId,
        [tabId]: { ...state.autoRefreshByTabId[tabId], secondsRemaining: 1, pauseReason: null },
      },
    }));
    await useQueryTabsStore.getState().tickTabAutoRefresh(tabId);
    expect(executeQueryMock).toHaveBeenCalledTimes(2);
    const diff = useQueryTabsStore.getState().resultsDiffByTabId[tabId];
    expect(diff?.totalChanges).toBe(1);
    expect(diff?.changedCells.has('0:status')).toBe(true);
  });

  it('pausa por visibilidade, desconexão e cancelamento manual', async () => {
    const tabId = useQueryTabsStore.getState().openNewTab('conn-1', 'SELECT 1');
    useQueryTabsStore.getState().startTabAutoRefresh(tabId, { intervalSeconds: 5 });

    useQueryTabsStore.getState().pauseAllAutoRefreshByVisibility();
    expect(useQueryTabsStore.getState().autoRefreshByTabId[tabId].status).toBe('paused');
    expect(useQueryTabsStore.getState().autoRefreshByTabId[tabId].pauseReason).toBe('visibility');

    useQueryTabsStore.getState().resumeAutoRefreshAfterVisibility();
    expect(useQueryTabsStore.getState().autoRefreshByTabId[tabId].status).toBe('active');

    useQueryTabsStore.getState().pauseAutoRefreshForConnection('conn-1', 'disconnected');
    expect(useQueryTabsStore.getState().autoRefreshByTabId[tabId].pauseReason).toBe('disconnected');

    useQueryTabsStore.getState().resumeTabAutoRefresh(tabId);
    useQueryTabsStore.setState((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId ? { ...t, isRunning: true, activeQueryId: 'q-1' } : t,
      ),
    }));
    await useQueryTabsStore.getState().cancelTabQuery(tabId);
    expect(useQueryTabsStore.getState().autoRefreshByTabId[tabId].pauseReason).toBe('cancelled');
  });
});
