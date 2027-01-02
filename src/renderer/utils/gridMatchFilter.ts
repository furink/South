import type { QueryColumn, QueryExecutionResult } from '../../shared/database';
import type { DatabaseEngine } from '../../shared/ipc';
import { formatSqlLiteralForPreview, quotePreviewIdentifier } from './gridInlineEdit';
import { normalizeMatchValue } from './gridSelection';
import type { ResultsDiffSummary } from './resultsDiff';

export type GridMatchFilterScope = 'same-column' | 'any-column';
export type GridMatchFilterOperator = 'equals' | 'not-equals';

export interface GridMatchFilter {
  id: string;
  columnName: string;
  value: unknown;
  matchKey: string | null;
  isNullValue: boolean;
  scope: GridMatchFilterScope;
  operator: GridMatchFilterOperator;
}

export interface DisplayedGridRow {
  row: Record<string, unknown>;
  originalRowIndex: number;
}

export interface ApplyMatchFiltersResult {
  rows: DisplayedGridRow[];
  matchedCount: number;
  totalCount: number;
}

export interface MatchFilterLifecycleSnapshot {
  tabId: string | null;
  resultRef: QueryExecutionResult | null;
  scriptStepIndex: number | null;
  isScriptMode: boolean;
  resultsDiffRef: ResultsDiffSummary | null;
}

let matchFilterCounter = 0;

function generateMatchFilterId(columnName: string): string {
  matchFilterCounter += 1;
  return `mf-${matchFilterCounter}-${columnName}`;
}

/**
 * Cria um filtro estruturado para o funil de filtragem rápida da Grade de Resultados (REC-058).
 * Reutiliza `normalizeMatchValue` para manter paridade exata com o destaque de valores iguais (REC-047).
 */
export function createGridMatchFilter(input: {
  columnName: string;
  value: unknown;
  scope?: GridMatchFilterScope;
  operator?: GridMatchFilterOperator;
  id?: string;
}): GridMatchFilter {
  const isNullValue = input.value === null || input.value === undefined;
  const matchKey = isNullValue ? null : normalizeMatchValue(input.value);
  return {
    id: input.id ?? generateMatchFilterId(input.columnName),
    columnName: input.columnName,
    value: input.value,
    matchKey,
    isNullValue,
    scope: input.scope ?? 'same-column',
    operator: input.operator ?? 'equals',
  };
}

/**
 * Avalia se o valor de uma célula corresponde ao critério bruto do filtro (antes da inversão).
 */
export function matchesCellFilterValue(cellValue: unknown, filter: GridMatchFilter): boolean {
  if (filter.isNullValue) {
    return cellValue === null || cellValue === undefined;
  }
  if (filter.matchKey !== null) {
    return normalizeMatchValue(cellValue) === filter.matchKey;
  }
  // Fallback para strings vazias ou compostas apenas por espaços (onde normalizeMatchValue retorna null).
  return typeof cellValue === 'string' && cellValue === filter.value;
}

/**
 * Avalia se uma linha satisfaz um filtro individual respeitando escopo e operador (`=` ou `≠`).
 */
export function doesRowMatchSingleFilter(
  row: Record<string, unknown>,
  columns: ReadonlyArray<QueryColumn>,
  filter: GridMatchFilter,
): boolean {
  let hasMatch = false;
  if (filter.scope === 'same-column') {
    if (columns.length > 0 && !columns.some((col) => col.name === filter.columnName)) {
      hasMatch = false;
    } else {
      hasMatch = matchesCellFilterValue(row[filter.columnName], filter);
    }
  } else {
    hasMatch = columns.some((col) => matchesCellFilterValue(row[col.name], filter));
  }
  return filter.operator === 'equals' ? hasMatch : !hasMatch;
}

/**
 * Aplica em memória todos os filtros ativos em conjunção lógica (funil) sem mutar `rows`,
 * preservando o `originalRowIndex` de cada registro no resultado completo.
 */
export function applyGridMatchFilters(
  rows: ReadonlyArray<Record<string, unknown>>,
  columns: ReadonlyArray<QueryColumn>,
  filters: ReadonlyArray<GridMatchFilter>,
): ApplyMatchFiltersResult {
  const totalCount = rows.length;
  if (filters.length === 0) {
    return {
      rows: rows.map((row, originalRowIndex) => ({ row, originalRowIndex })),
      matchedCount: totalCount,
      totalCount,
    };
  }

  const matched: DisplayedGridRow[] = [];
  for (let i = 0; i < totalCount; i += 1) {
    const row = rows[i];
    if (filters.every((filter) => doesRowMatchSingleFilter(row, columns, filter))) {
      matched.push({ row, originalRowIndex: i });
    }
  }

  return {
    rows: matched,
    matchedCount: matched.length,
    totalCount,
  };
}

/**
 * Localiza o índice de um filtro existente para a mesma coluna e valor normalizado.
 */
export function findMatchingFilterIndex(
  filters: ReadonlyArray<GridMatchFilter>,
  candidate: { columnName: string; value: unknown },
): number {
  const candidateIsNull = candidate.value === null || candidate.value === undefined;
  const candidateKey = candidateIsNull ? null : normalizeMatchValue(candidate.value);

  return filters.findIndex((existing) => {
    if (existing.columnName !== candidate.columnName) return false;
    if (existing.isNullValue !== candidateIsNull) return false;
    if (candidateIsNull) return true;
    if (existing.matchKey !== null || candidateKey !== null) {
      return existing.matchKey === candidateKey;
    }
    return existing.value === candidate.value;
  });
}

/**
 * Alterna (remove se já existir) ou empilha um novo filtro no funil de filtragem.
 */
export function addOrToggleGridMatchFilter(
  filters: ReadonlyArray<GridMatchFilter>,
  input: {
    columnName: string;
    value: unknown;
    scope?: GridMatchFilterScope;
    operator?: GridMatchFilterOperator;
  },
): GridMatchFilter[] {
  const existingIdx = findMatchingFilterIndex(filters, input);
  if (existingIdx >= 0) {
    return filters.filter((_, idx) => idx !== existingIdx);
  }
  return [...filters, createGridMatchFilter(input)];
}

/**
 * Alterna o escopo de um chip individual entre `Mesma coluna` e `Qualquer coluna`.
 */
export function toggleGridMatchFilterScope(
  filters: ReadonlyArray<GridMatchFilter>,
  filterId: string,
): GridMatchFilter[] {
  return filters.map((filter) =>
    filter.id === filterId
      ? {
          ...filter,
          scope: filter.scope === 'same-column' ? 'any-column' : 'same-column',
        }
      : filter,
  );
}

/**
 * Alterna o operador de um chip individual entre igualdade (`=`) e diferença (`≠`).
 */
export function toggleGridMatchFilterOperator(
  filters: ReadonlyArray<GridMatchFilter>,
  filterId: string,
): GridMatchFilter[] {
  return filters.map((filter) =>
    filter.id === filterId
      ? {
          ...filter,
          operator: filter.operator === 'equals' ? 'not-equals' : 'equals',
        }
      : filter,
  );
}

/**
 * Remove um chip específico do funil de filtros ativos.
 */
export function removeGridMatchFilter(
  filters: ReadonlyArray<GridMatchFilter>,
  filterId: string,
): GridMatchFilter[] {
  return filters.filter((filter) => filter.id !== filterId);
}

/**
 * Formata uma prévia curta e segura do valor filtrado para exibição nos chips da UI.
 */
export function formatMatchFilterValuePreview(value: unknown, maxLength = 28): string {
  let raw: string;
  if (value === null || value === undefined) {
    raw = 'NULL';
  } else if (value === '') {
    raw = '""';
  } else if (typeof value === 'boolean') {
    raw = value ? 'Verdadeiro' : 'Falso';
  } else if (typeof value === 'object') {
    try {
      raw = JSON.stringify(value);
    } catch {
      raw = String(value);
    }
  } else {
    raw = String(value);
  }

  if (maxLength > 1 && raw.length > maxLength) {
    return `${raw.slice(0, maxLength - 1)}…`;
  }
  return raw;
}

export function getMatchFilterScopeLabel(scope: GridMatchFilterScope): string {
  return scope === 'same-column' ? 'Mesma coluna' : 'Qualquer coluna';
}

export function getMatchFilterOperatorSymbol(operator: GridMatchFilterOperator): string {
  return operator === 'equals' ? '=' : '≠';
}

function buildColumnPredicate(
  engine: DatabaseEngine,
  columnName: string,
  filter: GridMatchFilter,
): string {
  const colIdent = quotePreviewIdentifier(engine, columnName);
  if (filter.isNullValue) {
    return filter.operator === 'equals' ? `${colIdent} IS NULL` : `${colIdent} IS NOT NULL`;
  }
  const literal = formatSqlLiteralForPreview(engine, filter.value);
  return filter.operator === 'equals' ? `${colIdent} = ${literal}` : `${colIdent} <> ${literal}`;
}

/**
 * Gera a cláusula `WHERE` SQL equivalente aos filtros ativos, com tratamento seguro
 * de `IS NULL` / `IS NOT NULL`, escape de literais e agrupamento explícito para `Qualquer coluna`.
 */
export function buildMatchFiltersWhereClause(params: {
  filters: ReadonlyArray<GridMatchFilter>;
  columns: ReadonlyArray<QueryColumn>;
  engine?: DatabaseEngine;
  includeWhereKeyword?: boolean;
}): string {
  const { filters, columns, engine = 'postgresql', includeWhereKeyword = true } = params;
  if (filters.length === 0) return '';

  const clauses: string[] = [];
  for (const filter of filters) {
    if (filter.scope === 'same-column') {
      clauses.push(buildColumnPredicate(engine, filter.columnName, filter));
      continue;
    }

    const targetColumns =
      columns.length > 0 ? columns.map((col) => col.name) : [filter.columnName];
    const predicates = targetColumns.map((colName) =>
      buildColumnPredicate(engine, colName, filter),
    );
    if (predicates.length === 1) {
      clauses.push(predicates[0]);
    } else {
      const joiner = filter.operator === 'equals' ? ' OR ' : ' AND ';
      clauses.push(`(${predicates.join(joiner)})`);
    }
  }

  const combined = clauses.join(' AND ');
  return includeWhereKeyword ? `WHERE ${combined}` : combined;
}

/**
 * Determina se o funil de filtros ativos deve ser limpo na transição de estado da grade:
 * limpa em troca de aba, nova consulta manual, limpeza de resultados e troca de etapa do Modo Script (REC-038),
 * e preserva os filtros quando os dados forem atualizados via Auto-Refresh (REC-042).
 */
export function shouldResetMatchFilters(
  prev: MatchFilterLifecycleSnapshot,
  next: MatchFilterLifecycleSnapshot,
): boolean {
  if (prev.tabId !== next.tabId) return true;
  if (next.resultRef === null) return true;
  if (prev.isScriptMode !== next.isScriptMode) return true;
  if (next.isScriptMode && prev.scriptStepIndex !== next.scriptStepIndex) return true;

  if (prev.resultRef !== next.resultRef) {
    if (prev.resultRef === null) return false;
    const isAutoRefreshUpdate =
      !next.isScriptMode &&
      next.resultsDiffRef !== null &&
      next.resultsDiffRef !== prev.resultsDiffRef;
    if (isAutoRefreshUpdate) return false;
    return true;
  }

  return false;
}
