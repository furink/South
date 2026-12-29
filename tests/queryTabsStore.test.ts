import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QueryExecutionResult } from '../src/shared/database';
import type { SouthApi } from '../src/shared/ipc';
import { DEFAULT_SYSTEM_SETTINGS, useSettingsStore } from '../src/renderer/stores/useSettingsStore';
import {
  COLUMN_FETCH_FAILURE_COOLDOWN_MS,
  useQueryTabsStore,
} from '../src/renderer/stores/useQueryTabsStore';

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
    useSettingsStore.setState({
      settings: {
        general: { ...DEFAULT_SYSTEM_SETTINGS.general },
        editor: { ...DEFAULT_SYSTEM_SETTINGS.editor },
        security: {
          ...DEFAULT_SYSTEM_SETTINGS.security,
          destructivePolicies: { ...DEFAULT_SYSTEM_SETTINGS.security.destructivePolicies },
        },
        backup: { ...DEFAULT_SYSTEM_SETTINGS.backup },
      },
      lastSavedAt: null,
    });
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

  it('aplica políticas por ambiente, sobrescrita por conexão e bloqueio absoluto (REC-015)', async () => {
    const { executeQuery } = setupSouthApiMock();
    useSettingsStore.getState().updateSecurity({
      destructivePolicies: {
        development: 'disabled',
        staging: 'strict_confirm',
        production: 'block',
      },
    });

    // Desenvolvimento com política disabled executa direto
    const devTab = useQueryTabsStore.getState().openNewTab('conn-dev', 'DELETE FROM logs');
    await useQueryTabsStore.getState().executeTabQuery(devTab, { environment: 'development' });
    expect(executeQuery).toHaveBeenCalledTimes(1);

    // Sobrescrita na conexão de desenvolvimento exige confirmação reforçada
    const overrideTab = useQueryTabsStore.getState().openNewTab('conn-dev-2', 'DELETE FROM logs');
    await useQueryTabsStore.getState().executeTabQuery(overrideTab, {
      environment: 'development',
      connectionPolicyOverride: 'strict_confirm',
      connectionName: 'Dev Crítico',
    });
    const pendingOverride = useQueryTabsStore
      .getState()
      .tabs.find((t) => t.id === overrideTab)?.pendingConfirmation;
    expect(pendingOverride?.policy).toBe('strict_confirm');
    expect(pendingOverride?.connectionName).toBe('Dev Crítico');
    expect(executeQuery).toHaveBeenCalledTimes(1);

    // Política block nunca executa mesmo se confirmed=true
    const prodTab = useQueryTabsStore.getState().openNewTab('conn-prod', 'UPDATE clientes SET a = 1 WHERE 1 = 1');
    await useQueryTabsStore.getState().executeTabQuery(prodTab, {
      environment: 'production',
      confirmed: true,
    });
    const pendingProd = useQueryTabsStore
      .getState()
      .tabs.find((t) => t.id === prodTab)?.pendingConfirmation;
    expect(pendingProd?.policy).toBe('block');
    expect(executeQuery).toHaveBeenCalledTimes(1);
  });

  it('executa prévia segura "Estimar linhas afetadas" com múltiplos comandos e trata erros', async () => {
    const executeQuery = vi
      .fn()
      .mockResolvedValueOnce({
        columns: [{ name: 'total_estimado', dataType: 'bigint' }],
        rows: [{ total_estimado: '42' }],
        rowCount: 1,
        executionTimeMs: 5,
        truncated: false,
      } satisfies QueryExecutionResult)
      .mockResolvedValueOnce({
        columns: [{ name: 'total_estimado', dataType: 'int' }],
        rows: [{ total_estimado: 8 }],
        rowCount: 1,
        executionTimeMs: 4,
        truncated: false,
      } satisfies QueryExecutionResult);
    setupSouthApiMock({ executeQuery });

    const tabId = useQueryTabsStore
      .getState()
      .openNewTab('conn-1', 'DELETE FROM pedidos; UPDATE clientes SET ativo = 0 WHERE 1 = 1;');

    await useQueryTabsStore.getState().executeTabQuery(tabId, { environment: 'staging' });
    await useQueryTabsStore.getState().estimateAffectedRows(tabId);

    expect(executeQuery).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        sql: 'SELECT COUNT(*) AS total_estimado FROM pedidos',
        maxRows: 1,
      }),
    );
    expect(executeQuery).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        sql: 'SELECT COUNT(*) AS total_estimado FROM clientes WHERE 1 = 1',
        maxRows: 1,
      }),
    );

    const estimate = useQueryTabsStore
      .getState()
      .tabs.find((t) => t.id === tabId)?.pendingConfirmation?.estimate;
    expect(estimate?.status).toBe('done');
    expect(estimate?.totalEstimatedRows).toBe(50);
    expect(estimate?.items).toHaveLength(2);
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

  it('formata o SQL da aba conforme a preferência persistida em useSettingsStore', () => {
    const tabId = useQueryTabsStore
      .getState()
      .openNewTab('conn-1', 'select id, nome from usuarios where ativo = 1;');

    useSettingsStore.getState().updateEditor({ formatterStyle: 'south' });
    useQueryTabsStore.getState().formatTabSql(tabId);
    expect(useQueryTabsStore.getState().tabs[0]?.sql).toBe(
      'select\n\tid\n\t, nome\nfrom\n\tusuarios\nwhere\n\tativo = 1\n;',
    );

    useSettingsStore.getState().updateEditor({ formatterStyle: 'classic' });
    useQueryTabsStore.getState().formatTabSql(tabId);
    expect(useQueryTabsStore.getState().tabs[0]?.sql).toBe(
      'SELECT id, nome\nFROM usuarios\nWHERE ativo = 1;',
    );
  });

  it('mantém pilha de Undo/Redo e override de layout independentes por aba (REC-031 e REC-032)', () => {
    const tabA = useQueryTabsStore.getState().openNewTab('conn-1', 'select id from clientes');
    const tabB = useQueryTabsStore.getState().openNewTab('conn-1', 'SELECT 1');

    useQueryTabsStore.getState().updateTabSql(tabA, 'select id, nome from clientes', {
      selectionStart: 15,
      selectionEnd: 15,
      kind: 'autocomplete',
      label: 'sugestão nome',
    });
    useQueryTabsStore.getState().formatTabSql(tabA, 'classic');
    useQueryTabsStore.getState().setTabLayoutMode(tabA, 'horizontal-reversed');
    useQueryTabsStore.getState().setTabLayoutMode(tabB, 'vertical');

    expect(useQueryTabsStore.getState().layoutOverrideByTabId[tabA]).toBe('horizontal-reversed');
    expect(useQueryTabsStore.getState().layoutOverrideByTabId[tabB]).toBe('vertical');

    // Undo na aba A não altera aba B
    const undoneFormat = useQueryTabsStore.getState().undoTabSql(tabA);
    expect(undoneFormat?.sql).toBe('select id, nome from clientes');
    expect(undoneFormat?.selectionStart).toBe(15);
    expect(useQueryTabsStore.getState().tabs.find((t) => t.id === tabB)?.sql).toBe('SELECT 1');

    const undoneAutocomplete = useQueryTabsStore.getState().undoTabSql(tabA);
    expect(undoneAutocomplete?.sql).toBe('select id from clientes');

    const redone = useQueryTabsStore.getState().redoTabSql(tabA);
    expect(redone?.sql).toBe('select id, nome from clientes');

    // Fechar aba limpa histórico e override
    useQueryTabsStore.getState().closeTab(tabA);
    expect(useQueryTabsStore.getState().historyByTabId[tabA]).toBeUndefined();
    expect(useQueryTabsStore.getState().layoutOverrideByTabId[tabA]).toBeUndefined();
    expect(useQueryTabsStore.getState().historyByTabId[tabB]).toBeDefined();
  });

  it('aplica cooldown após falha ao carregar colunas evitando loop infinito de retry (BUG-007)', async () => {
    const getTableColumns = vi
      .fn()
      .mockRejectedValueOnce(new Error('Conexão perdida'))
      .mockResolvedValueOnce([
        {
          name: 'id',
          dataType: 'int',
          nullable: false,
          defaultValue: null,
          isPrimaryKey: true,
          isForeignKey: false,
        },
      ]);
    setupSouthApiMock({ getTableColumns });

    useQueryTabsStore.getState().clearAutocompleteColumnsCache();

    const first = await useQueryTabsStore.getState().loadTableColumnsForAutocomplete({
      connectionId: 'conn-mysql',
      engine: 'mysql',
      database: 'portal',
      schema: 'portal',
      table: 'ordens_de_servico',
    });
    expect(first).toEqual([]);
    expect(getTableColumns).toHaveBeenCalledTimes(1);

    const key = 'conn-mysql::portal::portal::ordens_de_servico';
    expect(useQueryTabsStore.getState().loadingColumnsByTableKey[key]).toBeUndefined();
    const retryAfter = useQueryTabsStore.getState().columnLoadRetryAfterByTableKey[key];
    expect(retryAfter).toBeGreaterThan(Date.now());
    expect(retryAfter).toBeLessThanOrEqual(Date.now() + COLUMN_FETCH_FAILURE_COOLDOWN_MS + 100);

    // Nova tentativa dentro do cooldown não deve disparar nova chamada IPC
    const duringCooldown = await useQueryTabsStore.getState().loadTableColumnsForAutocomplete({
      connectionId: 'conn-mysql',
      engine: 'mysql',
      database: 'portal',
      schema: 'portal',
      table: 'ordens_de_servico',
    });
    expect(duringCooldown).toEqual([]);
    expect(getTableColumns).toHaveBeenCalledTimes(1);

    // Tentativa forçada volta a consultar e limpa o cooldown ao ter sucesso
    const forced = await useQueryTabsStore.getState().loadTableColumnsForAutocomplete({
      connectionId: 'conn-mysql',
      engine: 'mysql',
      database: 'portal',
      schema: 'portal',
      table: 'ordens_de_servico',
      force: true,
    });
    expect(forced).toHaveLength(1);
    expect(getTableColumns).toHaveBeenCalledTimes(2);
    expect(useQueryTabsStore.getState().columnLoadRetryAfterByTableKey[key]).toBeUndefined();

    // Limpeza por conexão remove cooldowns residuais
    useQueryTabsStore.setState({
      columnLoadRetryAfterByTableKey: {
        'conn-mysql::portal::portal::t1': Date.now() + 10_000,
        'conn-other::db::db::t2': Date.now() + 10_000,
      },
    });
    useQueryTabsStore.getState().clearAutocompleteColumnsCache('conn-mysql');
    expect(
      useQueryTabsStore.getState().columnLoadRetryAfterByTableKey['conn-mysql::portal::portal::t1'],
    ).toBeUndefined();
    expect(
      useQueryTabsStore.getState().columnLoadRetryAfterByTableKey['conn-other::db::db::t2'],
    ).toBeDefined();
  });
});
