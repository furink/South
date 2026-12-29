import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  GridApplyEditsResult,
  QueryEditabilityMetadata,
  QueryExecutionResult,
} from '../src/shared/database';
import type { SouthApi } from '../src/shared/ipc';
import {
  applyStagedEditsToResult,
  areGridCellValuesEqual,
  buildGridEditsPreviewSql,
  buildGridRowUpdatesPayload,
  buildStagingCellKey,
  coerceInlineInputValue,
  createInitialGridStagingState,
  evaluateCellEditability,
  formatOriginalValueTooltip,
  formatValueForInlineEditor,
  getEffectiveCellValue,
  getGridStagingStats,
  hasPendingGridEdits,
  resolveGridSaveSecurityPolicy,
  revertAllGridEdits,
  revertGridCellEdit,
  stageGridCellEdit,
} from '../src/renderer/utils/gridInlineEdit';
import { DEFAULT_SYSTEM_SETTINGS, useSettingsStore } from '../src/renderer/stores/useSettingsStore';
import { useQueryTabsStore } from '../src/renderer/stores/useQueryTabsStore';

function makeEditableResult(overrides: Partial<QueryExecutionResult> = {}): QueryExecutionResult {
  const editability: QueryEditabilityMetadata = {
    editable: true,
    target: { schema: 'public', table: 'clientes' },
    keyKind: 'primary_key',
    keyConstraintName: 'clientes_pkey',
    keyColumns: ['id'],
    keyResultColumns: ['id'],
    columns: [
      {
        resultColumnName: 'id',
        sourceColumnName: 'id',
        editable: true,
        isKeyColumn: true,
        dataType: 'integer',
        nullable: false,
      },
      {
        resultColumnName: 'nome',
        sourceColumnName: 'nome',
        editable: true,
        isKeyColumn: false,
        dataType: 'varchar',
        nullable: true,
      },
      {
        resultColumnName: 'ativo',
        sourceColumnName: 'ativo',
        editable: true,
        isKeyColumn: false,
        dataType: 'boolean',
        nullable: false,
      },
      {
        resultColumnName: 'saldo',
        sourceColumnName: 'saldo',
        editable: true,
        isKeyColumn: false,
        dataType: 'numeric',
        nullable: true,
      },
      {
        resultColumnName: 'total_calc',
        sourceColumnName: 'total_calc',
        editable: false,
        readOnlyReason: 'Coluna calculada ou derivada não pode ser editada diretamente.',
        isKeyColumn: false,
      },
    ],
  };

  return {
    columns: [
      { name: 'id', dataType: 'integer' },
      { name: 'nome', dataType: 'varchar' },
      { name: 'ativo', dataType: 'boolean' },
      { name: 'saldo', dataType: 'numeric' },
      { name: 'total_calc', dataType: 'numeric' },
    ],
    rows: [
      { id: 1, nome: 'Alice', ativo: true, saldo: 100.5, total_calc: 201 },
      { id: 2, nome: null, ativo: false, saldo: 0, total_calc: 0 },
      { id: 3, nome: '', ativo: true, saldo: null, total_calc: 10 },
    ],
    rowCount: 3,
    executionTimeMs: 12,
    truncated: false,
    editability,
    ...overrides,
  };
}

function setupSouthApiMock(overrides: Partial<SouthApi> = {}) {
  const applyGridEdits =
    overrides.applyGridEdits ??
    vi.fn().mockResolvedValue({
      updatedRows: 1,
      updatedCells: 1,
      executionTimeMs: 9,
      inTabTransaction: false,
      message: '1 registro atualizado (1 célula) com sucesso.',
    } satisfies GridApplyEditsResult);
  const executeQuery =
    overrides.executeQuery ??
    vi.fn().mockResolvedValue(makeEditableResult());
  const cancelQuery = overrides.cancelQuery ?? vi.fn().mockResolvedValue(true);

  Object.defineProperty(globalThis, 'window', {
    value: {
      southApi: {
        ...overrides,
        applyGridEdits,
        executeQuery,
        cancelQuery,
      },
    },
    configurable: true,
    writable: true,
  });

  return { applyGridEdits, executeQuery, cancelQuery };
}

describe('gridInlineEdit — utilitário puro de staging, NULL vs vazio, reversão e preview SQL', () => {
  it('distingue explicitamente NULL de string vazia ("") em comparações e coerção', () => {
    expect(areGridCellValuesEqual(null, null)).toBe(true);
    expect(areGridCellValuesEqual(null, undefined)).toBe(true);
    expect(areGridCellValuesEqual('', '')).toBe(true);
    expect(areGridCellValuesEqual(null, '')).toBe(false);
    expect(areGridCellValuesEqual('', null)).toBe(false);

    // String vazia digitada no editor inline nunca é convertida para NULL
    expect(coerceInlineInputValue('', 'Alice', 'varchar')).toBe('');
    expect(coerceInlineInputValue('', null, 'varchar')).toBe('');
    expect(coerceInlineInputValue('', 10, 'integer')).toBe('');
  });

  it('coage números, booleanos e preserva strings especiais com segurança', () => {
    expect(coerceInlineInputValue('42', 10, 'integer')).toBe(42);
    expect(coerceInlineInputValue('19.75', 10.5, 'numeric')).toBe(19.75);
    expect(coerceInlineInputValue('90071992547409931234', '1', 'bigint')).toBe(
      '90071992547409931234',
    );
    expect(coerceInlineInputValue('Verdadeiro', false, 'boolean')).toBe(true);
    expect(coerceInlineInputValue('false', true, 'boolean')).toBe(false);
    expect(coerceInlineInputValue('{"a":2}', { a: 1 }, 'jsonb')).toEqual({ a: 2 });
    expect(formatValueForInlineEditor(null)).toBe('');
    expect(formatValueForInlineEditor(true)).toBe('true');
    expect(formatValueForInlineEditor({ a: 1 })).toBe('{"a":1}');
  });

  it('gerencia staging local, contador de pendências, auto-reversão e reversão granular', () => {
    let staging = createInitialGridStagingState();
    expect(hasPendingGridEdits(staging)).toBe(false);

    // Altera NULL -> "" (texto vazio): deve registrar pendência
    staging = stageGridCellEdit(staging, {
      rowIndex: 1,
      columnName: 'nome',
      sourceColumnName: 'nome',
      originalValue: null,
      newValue: '',
    });
    expect(getGridStagingStats(staging).editedCellCount).toBe(1);
    expect(getGridStagingStats(staging).editedRowCount).toBe(1);

    // Altera outra célula na linha 0
    staging = stageGridCellEdit(staging, {
      rowIndex: 0,
      columnName: 'nome',
      sourceColumnName: 'nome',
      originalValue: 'Alice',
      newValue: 'Alicia',
    });
    staging = stageGridCellEdit(staging, {
      rowIndex: 0,
      columnName: 'saldo',
      sourceColumnName: 'saldo',
      originalValue: 100.5,
      newValue: null,
    });
    expect(getGridStagingStats(staging).editedCellCount).toBe(3);
    expect(getGridStagingStats(staging).editedRowCount).toBe(2);

    // Reversão automática quando o valor volta ao original
    staging = stageGridCellEdit(staging, {
      rowIndex: 0,
      columnName: 'nome',
      sourceColumnName: 'nome',
      originalValue: 'Alice',
      newValue: 'Alice',
    });
    expect(getGridStagingStats(staging).editedCellCount).toBe(2);
    expect(staging.editsByCellKey[buildStagingCellKey(0, 'nome')]).toBeUndefined();

    // Reversão granular mantém as demais edições intactas
    staging = revertGridCellEdit(staging, 0, 'saldo');
    expect(getGridStagingStats(staging).editedCellCount).toBe(1);
    expect(staging.editsByCellKey[buildStagingCellKey(1, 'nome')]?.newValue).toBe('');

    // Descarte global limpa tudo
    staging = revertAllGridEdits();
    expect(hasPendingGridEdits(staging)).toBe(false);
  });

  it('formata tooltip com valor original distinguindo NULL e texto vazio', () => {
    expect(formatOriginalValueTooltip(null, '')).toContain('Valor original: NULL');
    expect(formatOriginalValueTooltip(null, '')).toContain('"" (texto vazio)');
    expect(formatOriginalValueTooltip('', null)).toContain('Valor original: "" (texto vazio)');
    expect(formatOriginalValueTooltip('', null)).toContain('Novo: NULL');
    expect(formatOriginalValueTooltip('João', 'Maria')).toContain('"João"');
    expect(formatOriginalValueTooltip('João', 'Maria')).toContain('"Maria"');
  });

  it('gera preview SQL correto nos dialetos PostgreSQL, MySQL e MSSQL usando valores originais de chave', () => {
    const result = makeEditableResult();
    let staging = createInitialGridStagingState();
    // Edita nome com apóstrofo, saldo como NULL e até a própria coluna chave id
    staging = stageGridCellEdit(staging, {
      rowIndex: 0,
      columnName: 'nome',
      sourceColumnName: 'nome',
      originalValue: 'Alice',
      newValue: "O'Connor",
    });
    staging = stageGridCellEdit(staging, {
      rowIndex: 0,
      columnName: 'saldo',
      sourceColumnName: 'saldo',
      originalValue: 100.5,
      newValue: null,
    });
    staging = stageGridCellEdit(staging, {
      rowIndex: 1,
      columnName: 'nome',
      sourceColumnName: 'nome',
      originalValue: null,
      newValue: '',
    });

    const pgPreview = buildGridEditsPreviewSql({ engine: 'postgresql', result, staging });
    expect(pgPreview.rowCount).toBe(2);
    expect(pgPreview.cellCount).toBe(3);
    expect(pgPreview.statements[0]).toBe(
      `UPDATE "public"."clientes" SET "nome" = 'O''Connor', "saldo" = NULL WHERE "id" = 1;`,
    );
    expect(pgPreview.statements[1]).toBe(
      `UPDATE "public"."clientes" SET "nome" = '' WHERE "id" = 2;`,
    );

    const mysqlResult = makeEditableResult({
      editability: {
        ...result.editability!,
        target: { schema: 'loja', table: 'clientes' },
      },
    });
    const myPreview = buildGridEditsPreviewSql({ engine: 'mysql', result: mysqlResult, staging });
    expect(myPreview.statements[0]).toBe(
      "UPDATE `loja`.`clientes` SET `nome` = 'O''Connor', `saldo` = NULL WHERE `id` = 1;",
    );

    const mssqlResult = makeEditableResult({
      editability: {
        ...result.editability!,
        target: { database: 'ERP', schema: 'dbo', table: 'SA1010' },
        keyKind: 'unique_index',
        keyColumns: ['R_E_C_N_O_'],
        keyResultColumns: ['id'],
      },
    });
    const msStaging = stageGridCellEdit(createInitialGridStagingState(), {
      rowIndex: 0,
      columnName: 'ativo',
      sourceColumnName: 'ativo',
      originalValue: true,
      newValue: false,
    });
    const msPreview = buildGridEditsPreviewSql({
      engine: 'mssql',
      result: mssqlResult,
      staging: msStaging,
    });
    expect(msPreview.statements[0]).toBe(
      'UPDATE [ERP].[dbo].[SA1010] SET [ativo] = 0 WHERE [R_E_C_N_O_] = 1;',
    );

    // Payload mantém sempre a chave original (mesmo se a coluna chave foi editada)
    const pkEditStaging = stageGridCellEdit(createInitialGridStagingState(), {
      rowIndex: 0,
      columnName: 'id',
      sourceColumnName: 'id',
      originalValue: 1,
      newValue: 99,
    });
    const payload = buildGridRowUpdatesPayload(result, pkEditStaging);
    expect(payload[0].keys).toEqual([{ column: 'id', value: 1 }]);
    expect(payload[0].changes).toEqual([{ column: 'id', value: 99 }]);
  });

  it('avalia editabilidade por célula e aplica edições salvas imutavelmente no resultado', () => {
    const result = makeEditableResult();
    expect(evaluateCellEditability(result.editability, 'nome').editable).toBe(true);
    expect(evaluateCellEditability(result.editability, 'total_calc').editable).toBe(false);
    expect(evaluateCellEditability(undefined, 'nome').editable).toBe(false);

    const staging = stageGridCellEdit(createInitialGridStagingState(), {
      rowIndex: 0,
      columnName: 'nome',
      sourceColumnName: 'nome',
      originalValue: 'Alice',
      newValue: 'Alicia',
    });
    expect(getEffectiveCellValue(result.rows, staging, 0, 'nome')).toBe('Alicia');

    const updated = applyStagedEditsToResult(result, staging);
    expect(updated.rows[0].nome).toBe('Alicia');
    expect(result.rows[0].nome).toBe('Alice'); // imutável
  });

  it('aplica política de segurança REC-015 reforçada para conexões de Produção', () => {
    const policies = DEFAULT_SYSTEM_SETTINGS.security.destructivePolicies;

    const prodStrict = resolveGridSaveSecurityPolicy({
      environment: 'production',
      destructivePolicies: policies,
    });
    expect(prodStrict.requiresConfirmation).toBe(true);
    expect(prodStrict.requiresStrictConfirmation).toBe(true);
    expect(prodStrict.isBlocked).toBe(false);

    const prodBlock = resolveGridSaveSecurityPolicy({
      environment: 'production',
      destructivePolicies: policies,
      connectionPolicyOverride: 'block',
    });
    expect(prodBlock.isBlocked).toBe(true);

    const prodConfirm = resolveGridSaveSecurityPolicy({
      environment: 'production',
      destructivePolicies: { ...policies, production: 'confirm' },
    });
    expect(prodConfirm.requiresConfirmation).toBe(true);
    expect(prodConfirm.requiresStrictConfirmation).toBe(false);

    const devNormal = resolveGridSaveSecurityPolicy({
      environment: 'development',
      destructivePolicies: policies,
    });
    expect(devNormal.requiresConfirmation).toBe(false);
    expect(devNormal.isBlocked).toBe(false);
  });
});

describe('useQueryTabsStore — staging inline, reversão granular e persistência IPC', () => {
  beforeEach(() => {
    useQueryTabsStore.setState({
      tabs: [],
      activeTabId: null,
      gridStagingByTabId: {},
      autoRefreshByTabId: {},
      resultsDiffByTabId: {},
    });
    useSettingsStore.setState({
      settings: {
        general: { ...DEFAULT_SYSTEM_SETTINGS.general },
        editor: { ...DEFAULT_SYSTEM_SETTINGS.editor },
        security: {
          ...DEFAULT_SYSTEM_SETTINGS.security,
          destructivePolicies: { ...DEFAULT_SYSTEM_SETTINGS.security.destructivePolicies },
          transactionModes: { ...DEFAULT_SYSTEM_SETTINGS.security.transactionModes },
        },
        backup: { ...DEFAULT_SYSTEM_SETTINGS.backup },
      },
      lastSavedAt: null,
    });
  });

  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('permite stage, reversão granular, bloqueia coluna calculada e persiste via IPC em auto-commit', async () => {
    const { applyGridEdits } = setupSouthApiMock();
    const tabId = useQueryTabsStore.getState().openNewTab('conn-1', 'SELECT * FROM public.clientes');

    useQueryTabsStore.setState((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId ? { ...t, result: makeEditableResult() } : t,
      ),
    }));

    // Coluna calculada não pode ser editada
    expect(
      useQueryTabsStore.getState().stageGridCellEdit(tabId, 0, 'total_calc', 999),
    ).toBe(false);

    // Edita duas células
    expect(
      useQueryTabsStore.getState().stageGridCellEdit(tabId, 0, 'nome', 'Alice Silva'),
    ).toBe(true);
    expect(
      useQueryTabsStore.getState().stageGridCellEdit(tabId, 1, 'nome', ''),
    ).toBe(true);
    expect(
      getGridStagingStats(useQueryTabsStore.getState().gridStagingByTabId[tabId]).editedCellCount,
    ).toBe(2);

    // Reverte apenas uma célula
    useQueryTabsStore.getState().revertGridCellEdit(tabId, 1, 'nome');
    expect(
      getGridStagingStats(useQueryTabsStore.getState().gridStagingByTabId[tabId]).editedCellCount,
    ).toBe(1);

    // Salva alterações
    const outcome = await useQueryTabsStore.getState().saveGridEdits(tabId, {
      engine: 'postgresql',
    });
    expect(outcome.ok).toBe(true);
    expect(applyGridEdits).toHaveBeenCalledTimes(1);
    expect(applyGridEdits).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId: 'conn-1',
        tabId,
        target: { schema: 'public', table: 'clientes' },
        updates: [
          {
            rowIndex: 0,
            keys: [{ column: 'id', value: 1 }],
            changes: [{ column: 'nome', value: 'Alice Silva' }],
          },
        ],
      }),
    );

    // Staging limpo e resultado atualizado em memória
    const afterTab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId);
    expect(afterTab?.result?.rows[0].nome).toBe('Alice Silva');
    expect(hasPendingGridEdits(useQueryTabsStore.getState().gridStagingByTabId[tabId])).toBe(false);
    expect(useQueryTabsStore.getState().gridStagingByTabId[tabId]?.lastSuccessMessage).toContain(
      '1 registro atualizado',
    );
  });

  it('integra persistência em modo transacional (REC-014) e preserva staging quando ocorre erro', async () => {
    const applyGridEdits = vi
      .fn()
      .mockRejectedValueOnce(new Error('Registro #1 já foi alterado por outro usuário.'))
      .mockResolvedValueOnce({
        updatedRows: 1,
        updatedCells: 1,
        executionTimeMs: 7,
        inTabTransaction: true,
        message: '1 registro atualizado (1 célula) na transação aberta da aba.',
      } satisfies GridApplyEditsResult);

    setupSouthApiMock({ applyGridEdits });
    const tabId = useQueryTabsStore.getState().openNewTab('conn-1', 'SELECT * FROM public.clientes');

    useQueryTabsStore.setState((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId
          ? {
              ...t,
              result: makeEditableResult(),
              transaction: { ...t.transaction, mode: 'manual' },
            }
          : t,
      ),
    }));

    useQueryTabsStore.getState().stageGridCellEdit(tabId, 0, 'saldo', null);

    // Primeira tentativa falha: staging é preservado
    const failOutcome = await useQueryTabsStore.getState().saveGridEdits(tabId, {
      engine: 'postgresql',
    });
    expect(failOutcome.ok).toBe(false);
    expect(hasPendingGridEdits(useQueryTabsStore.getState().gridStagingByTabId[tabId])).toBe(true);
    expect(useQueryTabsStore.getState().gridStagingByTabId[tabId]?.lastError).toContain(
      'Registro #1',
    );

    // Segunda tentativa funciona dentro da transação da aba
    const okOutcome = await useQueryTabsStore.getState().saveGridEdits(tabId, {
      engine: 'postgresql',
    });
    expect(okOutcome.ok).toBe(true);
    const tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId);
    expect(tab?.transaction.inTransaction).toBe(true);
    expect(tab?.transaction.pendingCount).toBe(1);
    expect(tab?.result?.rows[0].saldo).toBeNull();
    expect(tab?.transaction.log.some((entry) => entry.type === 'UPDATE' && entry.status === 'success')).toBe(
      true,
    );
  });

  it('limpa staging ao descartar, limpar resultados, trocar de base ou fechar aba', () => {
    const tabId = useQueryTabsStore.getState().openNewTab('conn-1', 'SELECT * FROM public.clientes');
    useQueryTabsStore.setState((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId ? { ...t, result: makeEditableResult() } : t,
      ),
    }));

    useQueryTabsStore.getState().stageGridCellEdit(tabId, 0, 'nome', 'Novo Nome');
    expect(hasPendingGridEdits(useQueryTabsStore.getState().gridStagingByTabId[tabId])).toBe(true);

    // Troca de base limpa staging
    useQueryTabsStore.getState().setTabDatabaseContext(tabId, { database: 'outra_base' });
    expect(hasPendingGridEdits(useQueryTabsStore.getState().gridStagingByTabId[tabId])).toBe(false);

    // Stage novamente e testa clearTabResults
    useQueryTabsStore.getState().stageGridCellEdit(tabId, 0, 'nome', 'Outro Nome');
    useQueryTabsStore.getState().clearTabResults(tabId);
    expect(hasPendingGridEdits(useQueryTabsStore.getState().gridStagingByTabId[tabId])).toBe(false);

    // Fecha aba remove chave da store
    useQueryTabsStore.getState().closeTab(tabId);
    expect(useQueryTabsStore.getState().gridStagingByTabId[tabId]).toBeUndefined();
  });
});
