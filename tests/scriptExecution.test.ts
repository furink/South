import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QueryExecutionResult } from '../src/shared/database';
import type { SouthApi } from '../src/shared/ipc';
import {
  findStatementAtCursor,
  sliceStatementsFromCursor,
  splitSqlScript,
} from '../src/renderer/utils/sqlScriptSplitter';
import { DEFAULT_SYSTEM_SETTINGS, useSettingsStore } from '../src/renderer/stores/useSettingsStore';
import { useQueryTabsStore } from '../src/renderer/stores/useQueryTabsStore';

function makeResult(overrides: Partial<QueryExecutionResult> = {}): QueryExecutionResult {
  return {
    columns: [{ name: 'id', dataType: 'int' }],
    rows: [{ id: 1 }],
    rowCount: 1,
    executionTimeMs: 12,
    truncated: false,
    ...overrides,
  };
}

function setupSouthApiMock(overrides: Partial<SouthApi> = {}) {
  const executeQuery = overrides.executeQuery ?? vi.fn().mockResolvedValue(makeResult());
  const cancelQuery = overrides.cancelQuery ?? vi.fn().mockResolvedValue(true);
  const beginTransaction =
    overrides.beginTransaction ??
    vi.fn().mockResolvedValue({
      inTransaction: true,
      message: 'Transação iniciada',
      executionTimeMs: 5,
    });
  const commitTransaction =
    overrides.commitTransaction ??
    vi.fn().mockResolvedValue({
      inTransaction: false,
      message: 'Transação confirmada',
      executionTimeMs: 5,
    });
  const rollbackTransaction =
    overrides.rollbackTransaction ??
    vi.fn().mockResolvedValue({
      inTransaction: false,
      message: 'Transação revertida',
      executionTimeMs: 5,
    });

  Object.defineProperty(globalThis, 'window', {
    value: {
      southApi: {
        ...overrides,
        executeQuery,
        cancelQuery,
        beginTransaction,
        commitTransaction,
        rollbackTransaction,
      },
    },
    configurable: true,
    writable: true,
  });

  return { executeQuery, cancelQuery, beginTransaction, commitTransaction, rollbackTransaction };
}

describe('splitSqlScript', () => {
  it('divide múltiplas instruções ignorando ; em strings e comentários', () => {
    const sql = [
      '-- comentário; com ponto e vírgula',
      "SELECT 'a;b;c' AS txt /* bloco ; */;",
      'SELECT 2;',
      '   -- apenas comentário final',
    ].join('\n');

    const stmts = splitSqlScript(sql, 'postgresql');
    expect(stmts).toHaveLength(2);
    expect(stmts[0].sql).toContain("SELECT 'a;b;c'");
    expect(stmts[0].startLine).toBe(1);
    expect(stmts[0].endLine).toBe(2);
    expect(stmts[1].sql).toBe('SELECT 2');
    expect(stmts[1].startLine).toBe(3);
    expect(stmts[1].endLine).toBe(3);
  });

  it('suporta blocos dollar-quoted $$ e $tag$ do PostgreSQL', () => {
    const sql = [
      'CREATE FUNCTION fn_a() RETURNS void AS $$',
      'BEGIN',
      '  PERFORM 1; PERFORM 2;',
      'END;',
      '$$ LANGUAGE plpgsql;',
      'CREATE FUNCTION fn_b() RETURNS text AS $body$',
      "SELECT 'x;y';",
      '$body$ LANGUAGE sql;',
      'SELECT 10;',
    ].join('\n');

    const stmts = splitSqlScript(sql, 'postgresql');
    expect(stmts).toHaveLength(3);
    expect(stmts[0].sql).toContain('PERFORM 1; PERFORM 2;');
    expect(stmts[1].sql).toContain('$body$');
    expect(stmts[2].sql).toBe('SELECT 10');
  });

  it('suporta separador GO em linha isolada no MSSQL', () => {
    const sql = ['SELECT 1', 'GO', 'SELECT 2', '  go 2 -- repetição', 'SELECT 3'].join('\n');

    const stmts = splitSqlScript(sql, 'mssql');
    expect(stmts).toHaveLength(3);
    expect(stmts[0].sql).toBe('SELECT 1');
    expect(stmts[1].sql).toBe('SELECT 2');
    expect(stmts[2].sql).toBe('SELECT 3');
  });

  it('detecta USE <banco> com ou sem delimitadores', () => {
    const sql = 'USE `app_db`; USE [erp]; USE "analytics"; USE core;';
    const stmts = splitSqlScript(sql, 'mysql');
    expect(stmts.map((s) => s.useDatabaseTarget)).toEqual([
      'app_db',
      'erp',
      'analytics',
      'core',
    ]);
  });

  it('localiza instrução sob o cursor e fatia a partir do cursor', () => {
    const sql = 'SELECT 1;\nSELECT 2;\nSELECT 3;';
    const stmts = splitSqlScript(sql, 'postgresql');
    const secondStart = sql.indexOf('SELECT 2');

    expect(findStatementAtCursor(stmts, secondStart + 3)?.sql).toBe('SELECT 2');
    expect(sliceStatementsFromCursor(stmts, secondStart + 3).map((s) => s.sql)).toEqual([
      'SELECT 2',
      'SELECT 3',
    ]);
  });
});

describe('useQueryTabsStore.executeTabScript', () => {
  beforeEach(() => {
    useQueryTabsStore.setState({ tabs: [], activeTabId: null });
    useSettingsStore.setState({
      settings: {
        general: { ...DEFAULT_SYSTEM_SETTINGS.general },
        editor: { ...DEFAULT_SYSTEM_SETTINGS.editor },
        security: {
          ...DEFAULT_SYSTEM_SETTINGS.security,
          destructivePolicies: {
            development: 'disabled',
            staging: 'confirm',
            production: 'confirm',
          },
          transactionModes: {
            development: 'auto',
            staging: 'auto',
            production: 'auto',
          },
        },
        backup: { ...DEFAULT_SYSTEM_SETTINGS.backup },
      },
      lastSavedAt: null,
    });
  });

  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('executa sequencialmente e propaga USE <banco> para as etapas seguintes', async () => {
    const executeQuery = vi.fn().mockResolvedValue(makeResult());
    setupSouthApiMock({ executeQuery });

    const tabId = useQueryTabsStore
      .getState()
      .openNewTab('conn-1', 'USE loja_db;\nSELECT * FROM pedidos;\nSELECT * FROM clientes;', 'Script');

    await useQueryTabsStore.getState().executeTabScript(tabId, { engine: 'mysql' });

    const tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId)!;
    expect(executeQuery).toHaveBeenCalledTimes(3);
    expect(executeQuery.mock.calls[1][0].database).toBe('loja_db');
    expect(executeQuery.mock.calls[2][0].database).toBe('loja_db');
    expect(tab.database).toBe('loja_db');
    expect(tab.scriptExecution?.completedSteps).toBe(3);
    expect(tab.scriptExecution?.failedStepIndex).toBeNull();
    expect(tab.scriptExecution?.isRunning).toBe(false);
  });

  it('interrompe na primeira falha em stop-on-error e permite retomar da etapa N', async () => {
    const executeQuery = vi
      .fn()
      .mockResolvedValueOnce(makeResult({ message: 'OK 1', columns: [], rows: [], rowCount: 0 }))
      .mockRejectedValueOnce(new Error('Coluna inválida'))
      .mockResolvedValueOnce(makeResult({ message: 'OK 2', columns: [], rows: [], rowCount: 0 }))
      .mockResolvedValueOnce(makeResult({ message: 'OK 3', columns: [], rows: [], rowCount: 0 }));
    setupSouthApiMock({ executeQuery });

    const tabId = useQueryTabsStore
      .getState()
      .openNewTab('conn-1', 'SELECT 1;\nSELECT x;\nSELECT 3;', 'Script');

    await useQueryTabsStore.getState().executeTabScript(tabId, { errorMode: 'stop-on-error' });

    let tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId)!;
    expect(tab.scriptExecution?.failedStepIndex).toBe(1);
    expect(tab.scriptExecution?.steps.map((s) => s.status)).toEqual([
      'success',
      'error',
      'skipped',
    ]);

    // Retomar da etapa 1 (índice 1 -> #2 no UI)
    await useQueryTabsStore
      .getState()
      .executeTabScript(tabId, { startFromStepIndex: 1, errorMode: 'stop-on-error' });

    tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId)!;
    expect(executeQuery).toHaveBeenCalledTimes(4);
    expect(tab.scriptExecution?.totalSteps).toBe(2);
    expect(tab.scriptExecution?.completedSteps).toBe(2);
    expect(tab.scriptExecution?.failedStepIndex).toBeNull();
  });

  it('continua em continue-on-error registrando falha sem pular as demais etapas', async () => {
    const executeQuery = vi
      .fn()
      .mockResolvedValueOnce(makeResult())
      .mockRejectedValueOnce(new Error('Falha no meio'))
      .mockResolvedValueOnce(makeResult());
    setupSouthApiMock({ executeQuery });

    const tabId = useQueryTabsStore
      .getState()
      .openNewTab('conn-1', 'SELECT 1;\nSELECT erro;\nSELECT 3;', 'Script');

    await useQueryTabsStore.getState().executeTabScript(tabId, { errorMode: 'continue-on-error' });

    const tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId)!;
    expect(tab.scriptExecution?.steps.map((s) => s.status)).toEqual([
      'success',
      'error',
      'success',
    ]);
    expect(tab.scriptExecution?.completedSteps).toBe(2);
    expect(tab.scriptExecution?.failedStepIndex).toBe(1);
  });

  it('reverte transação automaticamente em falha no modo all-or-nothing', async () => {
    const executeQuery = vi
      .fn()
      .mockResolvedValueOnce(makeResult({ columns: [], rows: [], rowCount: 0, affectedRows: 1 }))
      .mockRejectedValueOnce(new Error('Violação de chave'));
    const { beginTransaction, rollbackTransaction, commitTransaction } = setupSouthApiMock({
      executeQuery,
    });

    const tabId = useQueryTabsStore
      .getState()
      .openNewTab('conn-1', "INSERT INTO a VALUES (1);\nINSERT INTO b VALUES (1);", 'Tx');

    await useQueryTabsStore
      .getState()
      .executeTabScript(tabId, { transactionPolicy: 'all-or-nothing' });

    const tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId)!;
    expect(beginTransaction).toHaveBeenCalledTimes(1);
    expect(rollbackTransaction).toHaveBeenCalledTimes(1);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(tab.scriptExecution?.rolledBackAutomatically).toBe(true);
  });

  it('mantém transação pendente no modo dry-run até confirmação ou reversão', async () => {
    const executeQuery = vi
      .fn()
      .mockResolvedValue(makeResult({ columns: [], rows: [], rowCount: 0, affectedRows: 2 }));
    const { beginTransaction, commitTransaction, rollbackTransaction } = setupSouthApiMock({
      executeQuery,
    });

    const tabId = useQueryTabsStore
      .getState()
      .openNewTab('conn-1', 'INSERT INTO a VALUES (1);\nINSERT INTO a VALUES (2);', 'DryRun');

    await useQueryTabsStore.getState().executeTabScript(tabId, { transactionPolicy: 'dry-run' });

    let tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId)!;
    expect(beginTransaction).toHaveBeenCalledTimes(1);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(tab.scriptExecution?.dryRunPendingCommit).toBe(true);

    await useQueryTabsStore.getState().commitTabTransaction(tabId);
    tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId)!;
    expect(commitTransaction).toHaveBeenCalledTimes(1);
    expect(tab.scriptExecution?.dryRunPendingCommit).toBe(false);
  });

  it('solicita confirmação única para comandos destrutivos em produção (REC-015)', async () => {
    const executeQuery = vi.fn().mockResolvedValue(makeResult());
    setupSouthApiMock({ executeQuery });

    const tabId = useQueryTabsStore
      .getState()
      .openNewTab('conn-1', 'SELECT 1;\nDROP TABLE clientes;', 'Prod');

    await useQueryTabsStore
      .getState()
      .executeTabScript(tabId, { environment: 'production' });

    const tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId)!;
    expect(executeQuery).not.toHaveBeenCalled();
    expect(tab.pendingConfirmation?.scriptRequest).toBeDefined();

    await useQueryTabsStore
      .getState()
      .executeTabScript(tabId, { ...tab.pendingConfirmation!.scriptRequest, confirmed: true });

    expect(executeQuery).toHaveBeenCalledTimes(2);
  });

  it('interrompe etapas seguintes quando cancelTabQuery é acionado durante o script', async () => {
    let tabId = '';
    const executeQuery = vi.fn().mockImplementation(async () => {
      await useQueryTabsStore.getState().cancelTabQuery(tabId);
      return makeResult();
    });
    setupSouthApiMock({ executeQuery });

    tabId = useQueryTabsStore
      .getState()
      .openNewTab('conn-1', 'SELECT 1;\nSELECT 2;\nSELECT 3;', 'Cancel');

    await useQueryTabsStore.getState().executeTabScript(tabId);

    const tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId)!;
    expect(executeQuery).toHaveBeenCalledTimes(1);
    expect(tab.scriptExecution?.wasCancelled).toBe(true);
    expect(tab.scriptExecution?.steps[1].status).toBe('cancelled');
    expect(tab.scriptExecution?.steps[2].status).toBe('cancelled');
  });
});
