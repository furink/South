import { describe, expect, it } from 'vitest';
import type { QueryColumn, QueryExecutionResult } from '../src/shared/database';
import {
  addOrToggleGridMatchFilter,
  applyGridMatchFilters,
  buildMatchFiltersWhereClause,
  createGridMatchFilter,
  findMatchingFilterIndex,
  formatMatchFilterValuePreview,
  getMatchFilterOperatorSymbol,
  getMatchFilterScopeLabel,
  removeGridMatchFilter,
  shouldResetMatchFilters,
  toggleGridMatchFilterOperator,
  toggleGridMatchFilterScope,
  type MatchFilterLifecycleSnapshot,
} from '../src/renderer/utils/gridMatchFilter';
import type { ResultsDiffSummary } from '../src/renderer/utils/resultsDiff';

const COLUMNS: QueryColumn[] = [
  { name: 'id', dataType: 'integer' },
  { name: 'cliente', dataType: 'text' },
  { name: 'status', dataType: 'text' },
  { name: 'origem', dataType: 'text' },
  { name: 'ativo', dataType: 'boolean' },
];

const ROWS: Record<string, unknown>[] = [
  { id: 1, cliente: 'Alpha', status: 'ATIVO', origem: 'WEB', ativo: true },
  { id: 2, cliente: 'Beta', status: 'INATIVO', origem: 'ATIVO', ativo: false },
  { id: 3, cliente: "O'Brien", status: 'ATIVO', origem: 'APP', ativo: true },
  { id: 4, cliente: 'Delta', status: null, origem: 'WEB', ativo: null },
  { id: 5, cliente: 'Epsilon', status: '', origem: '', ativo: false },
];

function makeResult(rows: Record<string, unknown>[] = ROWS): QueryExecutionResult {
  return {
    columns: COLUMNS,
    rows,
    rowCount: rows.length,
    executionTimeMs: 12,
    truncated: false,
  };
}

function makeDiff(updatedAtMs: number): ResultsDiffSummary {
  return {
    updatedAtMs,
    changedCells: new Set(),
    previousValues: new Map(),
    addedRows: new Set(),
    changedCellCount: 0,
    addedRowCount: 0,
    totalChanges: 0,
    truncatedComparison: false,
  };
}

describe('gridMatchFilter', () => {
  it('filtra em memória no escopo Mesma coluna por padrão sem mutar o array original', () => {
    const snapshot = JSON.stringify(ROWS);
    const filter = createGridMatchFilter({ columnName: 'status', value: 'ATIVO' });

    const res = applyGridMatchFilters(ROWS, COLUMNS, [filter]);
    expect(filter.scope).toBe('same-column');
    expect(filter.operator).toBe('equals');
    expect(res.totalCount).toBe(5);
    expect(res.matchedCount).toBe(2);
    expect(res.rows.map((entry) => entry.originalRowIndex)).toEqual([0, 2]);
    expect(JSON.stringify(ROWS)).toBe(snapshot);
  });

  it('alterna para escopo Qualquer coluna localizando ocorrências em outras colunas', () => {
    const initial = [createGridMatchFilter({ id: 'f1', columnName: 'status', value: 'ATIVO' })];
    const updated = toggleGridMatchFilterScope(initial, 'f1');

    expect(updated[0].scope).toBe('any-column');
    const res = applyGridMatchFilters(ROWS, COLUMNS, updated);
    expect(res.matchedCount).toBe(3);
    expect(res.rows.map((entry) => entry.originalRowIndex)).toEqual([0, 1, 2]);
  });

  it('suporta inversão (= / ≠ — Excluir iguais) inclusive em NULL e string vazia', () => {
    const statusFilter = createGridMatchFilter({ id: 'f1', columnName: 'status', value: 'ATIVO' });
    const excluded = toggleGridMatchFilterOperator([statusFilter], 'f1');
    const resExcluded = applyGridMatchFilters(ROWS, COLUMNS, excluded);
    expect(resExcluded.rows.map((entry) => entry.originalRowIndex)).toEqual([1, 3, 4]);

    const nullFilter = createGridMatchFilter({ id: 'fn', columnName: 'status', value: null });
    expect(applyGridMatchFilters(ROWS, COLUMNS, [nullFilter]).rows.map((r) => r.originalRowIndex)).toEqual([3]);
    const notNullFilter = toggleGridMatchFilterOperator([nullFilter], 'fn');
    expect(applyGridMatchFilters(ROWS, COLUMNS, notNullFilter).rows.map((r) => r.originalRowIndex)).toEqual([0, 1, 2, 4]);

    const emptyFilter = createGridMatchFilter({ id: 'fe', columnName: 'status', value: '' });
    expect(applyGridMatchFilters(ROWS, COLUMNS, [emptyFilter]).rows.map((r) => r.originalRowIndex)).toEqual([4]);
  });

  it('empilha múltiplos chips em funil (conjunção) com toggle, inversão e remoção individual', () => {
    let filters = addOrToggleGridMatchFilter([], { columnName: 'status', value: 'ATIVO' });
    filters = addOrToggleGridMatchFilter(filters, { columnName: 'origem', value: 'WEB' });
    expect(filters).toHaveLength(2);

    const funneled = applyGridMatchFilters(ROWS, COLUMNS, filters);
    expect(funneled.matchedCount).toBe(1);
    expect(funneled.rows.map((r) => r.originalRowIndex)).toEqual([0]);

    // Clicar novamente no mesmo par coluna+valor remove (reversível)
    const toggledOff = addOrToggleGridMatchFilter(filters, { columnName: 'origem', value: 'WEB' });
    expect(toggledOff).toHaveLength(1);
    expect(applyGridMatchFilters(ROWS, COLUMNS, toggledOff).matchedCount).toBe(2);

    // Remoção explícita por ID
    const removed = removeGridMatchFilter(filters, filters[0].id);
    expect(removed).toHaveLength(1);
    expect(removed[0].columnName).toBe('origem');

    // Localização do filtro correspondente
    expect(findMatchingFilterIndex(filters, { columnName: 'origem', value: 'WEB' })).toBe(1);
    expect(findMatchingFilterIndex(filters, { columnName: 'origem', value: 'APP' })).toBe(-1);
  });

  it('formata prévias e rótulos em linguagem clara para a interface', () => {
    expect(formatMatchFilterValuePreview(null)).toBe('NULL');
    expect(formatMatchFilterValuePreview('')).toBe('""');
    expect(formatMatchFilterValuePreview(true)).toBe('Verdadeiro');
    expect(formatMatchFilterValuePreview(false)).toBe('Falso');
    expect(formatMatchFilterValuePreview('A'.repeat(40), 10)).toBe('AAAAAAAAA…');
    expect(getMatchFilterScopeLabel('same-column')).toBe('Mesma coluna');
    expect(getMatchFilterScopeLabel('any-column')).toBe('Qualquer coluna');
    expect(getMatchFilterOperatorSymbol('equals')).toBe('=');
    expect(getMatchFilterOperatorSymbol('not-equals')).toBe('≠');
  });

  it('gera cláusula WHERE segura com escape de literais, IS NULL / IS NOT NULL e agrupamento por parênteses', () => {
    const emptyWhere = buildMatchFiltersWhereClause({ filters: [], columns: COLUMNS });
    expect(emptyWhere).toBe('');

    const escapedString = createGridMatchFilter({ columnName: 'cliente', value: "O'Brien" });
    const nullEq = createGridMatchFilter({ columnName: 'status', value: null });
    const notNull = createGridMatchFilter({
      columnName: 'ativo',
      value: null,
      operator: 'not-equals',
    });
    const numNeq = createGridMatchFilter({
      columnName: 'id',
      value: 10,
      operator: 'not-equals',
    });

    expect(
      buildMatchFiltersWhereClause({
        filters: [escapedString, nullEq, notNull, numNeq],
        columns: COLUMNS,
        engine: 'postgresql',
      }),
    ).toBe(
      `WHERE "cliente" = 'O''Brien' AND "status" IS NULL AND "ativo" IS NOT NULL AND "id" <> 10`,
    );

    const anyColEq = createGridMatchFilter({
      columnName: 'status',
      value: 'ATIVO',
      scope: 'any-column',
      operator: 'equals',
    });
    expect(
      buildMatchFiltersWhereClause({
        filters: [anyColEq],
        columns: [
          { name: 'status', dataType: 'text' },
          { name: 'origem', dataType: 'text' },
        ],
        engine: 'mysql',
      }),
    ).toBe("WHERE (`status` = 'ATIVO' OR `origem` = 'ATIVO')");

    const anyColNeq = createGridMatchFilter({
      columnName: 'status',
      value: 'ATIVO',
      scope: 'any-column',
      operator: 'not-equals',
    });
    expect(
      buildMatchFiltersWhereClause({
        filters: [anyColNeq],
        columns: [
          { name: 'status', dataType: 'text' },
          { name: 'origem', dataType: 'text' },
        ],
        engine: 'mssql',
      }),
    ).toBe("WHERE ([status] <> 'ATIVO' AND [origem] <> 'ATIVO')");

    const boolFilter = createGridMatchFilter({ columnName: 'ativo', value: true });
    expect(
      buildMatchFiltersWhereClause({
        filters: [boolFilter],
        columns: COLUMNS,
        engine: 'mssql',
        includeWhereKeyword: false,
      }),
    ).toBe('[ativo] = 1');
    expect(
      buildMatchFiltersWhereClause({
        filters: [boolFilter],
        columns: COLUMNS,
        engine: 'postgresql',
        includeWhereKeyword: false,
      }),
    ).toBe('"ativo" = TRUE');
  });

  it('reaplica filtros no Auto-Refresh (REC-042) e limpa em nova consulta, aba ou step de script (REC-038)', () => {
    const res1 = makeResult();
    const res2 = makeResult([...ROWS, { id: 6, cliente: 'Zeta', status: 'ATIVO', origem: 'WEB', ativo: true }]);

    const base: MatchFilterLifecycleSnapshot = {
      tabId: 'tab-1',
      resultRef: res1,
      scriptStepIndex: null,
      isScriptMode: false,
      resultsDiffRef: null,
    };

    // Auto-Refresh: novo resultRef acompanhado de novo resultsDiffRef -> PRESERVA filtros
    expect(
      shouldResetMatchFilters(base, {
        ...base,
        resultRef: res2,
        resultsDiffRef: makeDiff(1000),
      }),
    ).toBe(false);

    // Nova consulta manual: novo resultRef sem novo resultsDiffRef -> LIMPA filtros
    expect(
      shouldResetMatchFilters(base, {
        ...base,
        resultRef: res2,
        resultsDiffRef: null,
      }),
    ).toBe(true);

    // Troca de aba -> LIMPA filtros
    expect(
      shouldResetMatchFilters(base, {
        ...base,
        tabId: 'tab-2',
      }),
    ).toBe(true);

    // Limpeza de resultados -> LIMPA filtros
    expect(
      shouldResetMatchFilters(base, {
        ...base,
        resultRef: null,
      }),
    ).toBe(true);

    // Troca de etapa no Modo Script (REC-038) -> LIMPA filtros
    const scriptBase: MatchFilterLifecycleSnapshot = {
      tabId: 'tab-1',
      resultRef: res1,
      scriptStepIndex: 0,
      isScriptMode: true,
      resultsDiffRef: null,
    };
    expect(
      shouldResetMatchFilters(scriptBase, {
        ...scriptBase,
        resultRef: res2,
        scriptStepIndex: 1,
      }),
    ).toBe(true);
  });
});
