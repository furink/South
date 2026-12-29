import type { QueryExecutionResult } from '../../shared/database';

export const DEFAULT_DIFF_MAX_ROWS = 500;
export const DEFAULT_DIFF_FLASH_DURATION_MS = 4000;
export const DIFF_FLASH_PERSISTENT_THRESHOLD_SECONDS = 3;
export const DIFF_FLASH_LEAD_MARGIN_SECONDS = 2;

/**
 * Calcula a duração do realce visual (Live Diff Flash) em função do intervalo de atualização automática:
 * - Intervalo <= 3s: retorna `null` (realce permanece ativo até a próxima execução).
 * - Intervalo > 3s: retorna `(intervalo - 2) * 1000` ms.
 * - Sem intervalo válido: fallback de 4000 ms.
 */
export function resolveDiffFlashDurationMs(intervalSeconds?: number | null): number | null {
  if (
    typeof intervalSeconds !== 'number' ||
    !Number.isFinite(intervalSeconds) ||
    intervalSeconds <= 0
  ) {
    return DEFAULT_DIFF_FLASH_DURATION_MS;
  }
  if (intervalSeconds <= DIFF_FLASH_PERSISTENT_THRESHOLD_SECONDS) {
    return null;
  }
  return Math.max(
    1000,
    Math.round((intervalSeconds - DIFF_FLASH_LEAD_MARGIN_SECONDS) * 1000),
  );
}

export interface ResultsDiffSummary {
  updatedAtMs: number;
  changedCells: Set<string>;
  addedRows: Set<number>;
  changedCellCount: number;
  addedRowCount: number;
  totalChanges: number;
  truncatedComparison: boolean;
}

function normalizeComparableValue(value: unknown): string {
  if (value === null || value === undefined) return '__null__';
  if (typeof value === 'bigint') return `bigint:${value.toString()}`;
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return 'number:NaN';
    return `number:${Object.is(value, -0) ? '0' : String(value)}`;
  }
  if (typeof value === 'boolean') return `bool:${value ? '1' : '0'}`;
  if (typeof value === 'string') return `str:${value}`;
  if (value instanceof Date) return `date:${value.toISOString()}`;
  try {
    return `obj:${JSON.stringify(value)}`;
  } catch {
    return `raw:${String(value)}`;
  }
}

export function areCellValuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if ((a === null || a === undefined) && (b === null || b === undefined)) return true;
  return normalizeComparableValue(a) === normalizeComparableValue(b);
}

function haveSameColumns(prev: QueryExecutionResult, next: QueryExecutionResult): boolean {
  if (prev.columns.length !== next.columns.length) return false;
  for (let i = 0; i < prev.columns.length; i += 1) {
    if (prev.columns[i].name !== next.columns[i].name) return false;
  }
  return true;
}

/**
 * Compara em memória o resultado anterior e o atual para destacar células alteradas e linhas novas
 * entre ciclos de atualização automática (Live Diff Flash).
 */
export function computeResultsDiff(
  prev: QueryExecutionResult | null,
  next: QueryExecutionResult | null,
  options?: { maxRows?: number; nowMs?: number },
): ResultsDiffSummary | null {
  const nowMs = options?.nowMs ?? Date.now();
  const maxRows = options?.maxRows ?? DEFAULT_DIFF_MAX_ROWS;

  if (!prev || !next || next.columns.length === 0) {
    return null;
  }

  if (!haveSameColumns(prev, next)) {
    return null;
  }

  const changedCells = new Set<string>();
  const addedRows = new Set<number>();
  const limit = Math.min(next.rows.length, maxRows);
  const truncatedComparison = next.rows.length > maxRows;

  for (let rowIdx = 0; rowIdx < limit; rowIdx += 1) {
    const nextRow = next.rows[rowIdx];
    if (rowIdx >= prev.rows.length) {
      addedRows.add(rowIdx);
      continue;
    }

    const prevRow = prev.rows[rowIdx];
    for (const col of next.columns) {
      if (!areCellValuesEqual(prevRow[col.name], nextRow[col.name])) {
        changedCells.add(`${rowIdx}:${col.name}`);
      }
    }
  }

  const changedCellCount = changedCells.size;
  const addedRowCount = addedRows.size;

  return {
    updatedAtMs: nowMs,
    changedCells,
    addedRows,
    changedCellCount,
    addedRowCount,
    totalChanges: changedCellCount + addedRowCount,
    truncatedComparison,
  };
}

/**
 * Formata o tempo decorrido desde a última atualização em linguagem simples e curta.
 */
export function formatRelativeUpdateAge(updatedAtMs: number, nowMs = Date.now()): string {
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - updatedAtMs) / 1000));
  if (elapsedSeconds <= 1) {
    return 'Atualizado agora';
  }
  if (elapsedSeconds < 60) {
    return `Atualizado há ${elapsedSeconds}s`;
  }
  const minutes = Math.floor(elapsedSeconds / 60);
  return `Atualizado há ${minutes} min`;
}

/**
 * Formata o resumo textual de alterações para o micro-indicador da barra da grade.
 */
export function formatDiffChangesLabel(diff: ResultsDiffSummary): string {
  if (diff.totalChanges === 0) {
    return 'sem alterações';
  }
  return `${diff.totalChanges.toLocaleString('pt-BR')} ${
    diff.totalChanges === 1 ? 'alteração' : 'alterações'
  }`;
}
