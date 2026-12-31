import type { QueryColumn } from '../../shared/database';

export type GridCursorMode = 'default' | 'pan' | 'select';

export interface GridCellCoord {
  rowIdx: number;
  colIdx: number;
}

export interface SelectedGridMatrix {
  columns: string[];
  columnIndices: number[];
  rowIndices: number[];
  rows: Array<Array<unknown>>;
  flatValues: unknown[];
  cellCount: number;
  isSingleColumn: boolean;
}

export const GRID_CURSOR_MODE_STORAGE_KEY = 'south.resultsGrid.cursorMode';

export function getCellKey(rowIdx: number, colIdx: number): string {
  return `${rowIdx}:${colIdx}`;
}

export function parseCellKey(key: string): GridCellCoord | null {
  const parts = key.split(':');
  if (parts.length !== 2) return null;
  const rowIdx = Number(parts[0]);
  const colIdx = Number(parts[1]);
  if (!Number.isInteger(rowIdx) || !Number.isInteger(colIdx) || rowIdx < 0 || colIdx < 0) {
    return null;
  }
  return { rowIdx, colIdx };
}

export function getRangeCellKeys(anchor: GridCellCoord, target: GridCellCoord): Set<string> {
  const keys = new Set<string>();
  const minRow = Math.min(anchor.rowIdx, target.rowIdx);
  const maxRow = Math.max(anchor.rowIdx, target.rowIdx);
  const minCol = Math.min(anchor.colIdx, target.colIdx);
  const maxCol = Math.max(anchor.colIdx, target.colIdx);

  for (let r = minRow; r <= maxRow; r += 1) {
    for (let c = minCol; c <= maxCol; c += 1) {
      keys.add(getCellKey(r, c));
    }
  }
  return keys;
}

export function getColumnCellKeys(colIdx: number, rowCount: number): Set<string> {
  const keys = new Set<string>();
  if (colIdx < 0 || rowCount <= 0) return keys;
  for (let r = 0; r < rowCount; r += 1) {
    keys.add(getCellKey(r, colIdx));
  }
  return keys;
}

export function toggleCellSelection(
  current: ReadonlySet<string>,
  coord: GridCellCoord,
): Set<string> {
  const next = new Set(current);
  const key = getCellKey(coord.rowIdx, coord.colIdx);
  if (next.has(key)) {
    next.delete(key);
  } else {
    next.add(key);
  }
  return next;
}

export function mergeCellKeys(
  base: ReadonlySet<string>,
  addition: ReadonlySet<string>,
): Set<string> {
  const next = new Set(base);
  for (const key of addition) {
    next.add(key);
  }
  return next;
}

export function getSelectedMatrix(
  rows: ReadonlyArray<Record<string, unknown>>,
  columns: ReadonlyArray<QueryColumn>,
  selectedKeys: ReadonlySet<string>,
): SelectedGridMatrix {
  if (selectedKeys.size === 0 || rows.length === 0 || columns.length === 0) {
    return {
      columns: [],
      columnIndices: [],
      rowIndices: [],
      rows: [],
      flatValues: [],
      cellCount: 0,
      isSingleColumn: false,
    };
  }

  const rowIndexSet = new Set<number>();
  const colIndexSet = new Set<number>();
  const validKeys = new Set<string>();

  for (const key of selectedKeys) {
    const coord = parseCellKey(key);
    if (!coord) continue;
    if (coord.rowIdx >= rows.length || coord.colIdx >= columns.length) continue;
    rowIndexSet.add(coord.rowIdx);
    colIndexSet.add(coord.colIdx);
    validKeys.add(key);
  }

  const rowIndices = Array.from(rowIndexSet).sort((a, b) => a - b);
  const columnIndices = Array.from(colIndexSet).sort((a, b) => a - b);
  const selectedColumnNames = columnIndices.map((idx) => columns[idx].name);
  const matrixRows: Array<Array<unknown>> = [];
  const flatValues: unknown[] = [];

  for (const r of rowIndices) {
    const rowData = rows[r];
    const line: unknown[] = [];
    for (const c of columnIndices) {
      const colName = columns[c].name;
      const key = getCellKey(r, c);
      if (validKeys.has(key)) {
        const value = rowData[colName];
        line.push(value);
        flatValues.push(value);
      } else {
        line.push(null);
      }
    }
    matrixRows.push(line);
  }

  return {
    columns: selectedColumnNames,
    columnIndices,
    rowIndices,
    rows: matrixRows,
    flatValues,
    cellCount: validKeys.size,
    isSingleColumn: columnIndices.length === 1,
  };
}

/**
 * Normaliza um valor de célula para comparação O(1) de igualdade na grade (IDEIA-014).
 * Retorna `null` para valores vazios/nulos, ignorando-os por padrão no destaque.
 */
export function normalizeMatchValue(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') {
    if (value.trim() === '') return null;
    return `str:${value}`;
  }
  if (typeof value === 'boolean') {
    return `bool:${value}`;
  }
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return null;
    return `num:${value}`;
  }
  if (typeof value === 'bigint') {
    return `num:${value.toString()}`;
  }
  if (value instanceof Date) {
    return `str:${value.toISOString()}`;
  }
  try {
    const serialized = JSON.stringify(value);
    if (!serialized || serialized === '""') return null;
    return `obj:${serialized}`;
  } catch {
    return `str:${String(value)}`;
  }
}

export function isCellValueMatch(cellValue: unknown, activeMatchKey: string | null): boolean {
  if (activeMatchKey === null) return false;
  return normalizeMatchValue(cellValue) === activeMatchKey;
}

export function countMatchingCells(
  rows: ReadonlyArray<Record<string, unknown>>,
  columns: ReadonlyArray<QueryColumn>,
  activeMatchKey: string | null,
): number {
  if (activeMatchKey === null || rows.length === 0 || columns.length === 0) return 0;
  let count = 0;
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r];
    for (let c = 0; c < columns.length; c += 1) {
      if (normalizeMatchValue(row[columns[c].name]) === activeMatchKey) {
        count += 1;
      }
    }
  }
  return count;
}

export function isGridCursorMode(value: unknown): value is GridCursorMode {
  return value === 'default' || value === 'pan' || value === 'select';
}

export function loadGridCursorMode(): GridCursorMode {
  try {
    const stored = window.localStorage.getItem(GRID_CURSOR_MODE_STORAGE_KEY);
    return isGridCursorMode(stored) ? stored : 'default';
  } catch {
    return 'default';
  }
}

export function saveGridCursorMode(mode: GridCursorMode): void {
  try {
    window.localStorage.setItem(GRID_CURSOR_MODE_STORAGE_KEY, mode);
  } catch {
    // Silencioso em ambientes sem acesso ao localStorage
  }
}
