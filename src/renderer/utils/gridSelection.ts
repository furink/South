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

export function getRowCellKeys(rowIdx: number, colCount: number): Set<string> {
  const keys = new Set<string>();
  if (rowIdx < 0 || colCount <= 0) return keys;
  for (let c = 0; c < colCount; c += 1) {
    keys.add(getCellKey(rowIdx, c));
  }
  return keys;
}

export type GridMoveDirection =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'row-start'
  | 'row-end'
  | 'col-start'
  | 'col-end'
  | 'grid-start'
  | 'grid-end'
  | 'page-up'
  | 'page-down'
  | 'next-cell'
  | 'prev-cell'
  | 'next-row';

export interface GridBounds {
  rowCount: number;
  colCount: number;
}

export interface GridSelectionMoveResult {
  target: GridCellCoord;
  keys: Set<string>;
}

/**
 * Move a coordenada ativa na grade respeitando os limites e quebras de linha do Tab.
 */
export function moveGridCell(
  current: GridCellCoord | null,
  direction: GridMoveDirection,
  bounds: GridBounds,
  pageStep = 10,
): GridCellCoord | null {
  if (bounds.rowCount <= 0 || bounds.colCount <= 0) return null;
  const maxRow = bounds.rowCount - 1;
  const maxCol = bounds.colCount - 1;
  const step = Math.max(1, Math.floor(pageStep));

  const base: GridCellCoord = current
    ? {
        rowIdx: Math.max(0, Math.min(current.rowIdx, maxRow)),
        colIdx: Math.max(0, Math.min(current.colIdx, maxCol)),
      }
    : { rowIdx: 0, colIdx: 0 };

  if (!current) {
    if (direction === 'grid-end') return { rowIdx: maxRow, colIdx: maxCol };
    return base;
  }

  switch (direction) {
    case 'up':
      return { rowIdx: Math.max(0, base.rowIdx - 1), colIdx: base.colIdx };
    case 'down':
    case 'next-row':
      return { rowIdx: Math.min(maxRow, base.rowIdx + 1), colIdx: base.colIdx };
    case 'left':
      return { rowIdx: base.rowIdx, colIdx: Math.max(0, base.colIdx - 1) };
    case 'right':
      return { rowIdx: base.rowIdx, colIdx: Math.min(maxCol, base.colIdx + 1) };
    case 'row-start':
      return { rowIdx: base.rowIdx, colIdx: 0 };
    case 'row-end':
      return { rowIdx: base.rowIdx, colIdx: maxCol };
    case 'col-start':
      return { rowIdx: 0, colIdx: base.colIdx };
    case 'col-end':
      return { rowIdx: maxRow, colIdx: base.colIdx };
    case 'grid-start':
      return { rowIdx: 0, colIdx: 0 };
    case 'grid-end':
      return { rowIdx: maxRow, colIdx: maxCol };
    case 'page-up':
      return { rowIdx: Math.max(0, base.rowIdx - step), colIdx: base.colIdx };
    case 'page-down':
      return { rowIdx: Math.min(maxRow, base.rowIdx + step), colIdx: base.colIdx };
    case 'next-cell': {
      if (base.colIdx < maxCol) {
        return { rowIdx: base.rowIdx, colIdx: base.colIdx + 1 };
      }
      if (base.rowIdx < maxRow) {
        return { rowIdx: base.rowIdx + 1, colIdx: 0 };
      }
      return base;
    }
    case 'prev-cell': {
      if (base.colIdx > 0) {
        return { rowIdx: base.rowIdx, colIdx: base.colIdx - 1 };
      }
      if (base.rowIdx > 0) {
        return { rowIdx: base.rowIdx - 1, colIdx: maxCol };
      }
      return base;
    }
  }
}

/**
 * Move o destino e expande a seleção retangular a partir da âncora reutilizando `getRangeCellKeys`.
 */
export function extendGridSelection(
  anchor: GridCellCoord | null,
  current: GridCellCoord | null,
  direction: GridMoveDirection,
  bounds: GridBounds,
  pageStep = 10,
): GridSelectionMoveResult | null {
  const target = moveGridCell(current ?? anchor, direction, bounds, pageStep);
  if (!target) return null;
  const effectiveAnchor = anchor
    ? {
        rowIdx: Math.max(0, Math.min(anchor.rowIdx, bounds.rowCount - 1)),
        colIdx: Math.max(0, Math.min(anchor.colIdx, bounds.colCount - 1)),
      }
    : target;
  return {
    target,
    keys: getRangeCellKeys(effectiveAnchor, target),
  };
}

export interface StickyScrollRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * Calcula ajuste mínimo de rolagem mantendo a célula visível sem ficar oculta
 * atrás do cabeçalho fixo (`thead`) ou da coluna de índice `#`.
 */
export function computeStickySafeScrollOffset(
  containerRect: StickyScrollRect,
  cellRect: StickyScrollRect,
  stickyTopHeight: number,
  stickyLeftWidth: number,
  currentScrollTop: number,
  currentScrollLeft: number,
): { scrollTop: number; scrollLeft: number } {
  const safeTop = containerRect.top + Math.max(0, stickyTopHeight);
  const safeBottom = containerRect.bottom;
  const safeLeft = containerRect.left + Math.max(0, stickyLeftWidth);
  const safeRight = containerRect.right;

  let scrollTop = currentScrollTop;
  let scrollLeft = currentScrollLeft;

  if (cellRect.top < safeTop) {
    scrollTop -= safeTop - cellRect.top;
  } else if (cellRect.bottom > safeBottom) {
    scrollTop += cellRect.bottom - safeBottom;
  }

  if (cellRect.left < safeLeft) {
    scrollLeft -= safeLeft - cellRect.left;
  } else if (cellRect.right > safeRight) {
    scrollLeft += cellRect.right - safeRight;
  }

  return {
    scrollTop: Math.max(0, scrollTop),
    scrollLeft: Math.max(0, scrollLeft),
  };
}

/**
 * Localiza a próxima ou anterior célula com o mesmo valor normalizado (`REC-047`),
 * com retorno circular (wrap-around). Suporta escopo na coluna atual ou grade inteira.
 */
export function findMatchingCellCoord(
  rows: ReadonlyArray<Record<string, unknown>>,
  columns: ReadonlyArray<QueryColumn>,
  current: GridCellCoord,
  activeMatchKey: string | null,
  direction: 'next' | 'prev' = 'next',
  scope: 'column' | 'grid' = 'grid',
): GridCellCoord | null {
  if (!activeMatchKey || rows.length === 0 || columns.length === 0) return null;
  const rowCount = rows.length;
  const colCount = columns.length;
  const safeRow = Math.max(0, Math.min(current.rowIdx, rowCount - 1));
  const safeCol = Math.max(0, Math.min(current.colIdx, colCount - 1));
  const step = direction === 'next' ? 1 : -1;

  if (scope === 'column') {
    const colName = columns[safeCol].name;
    for (let offset = 1; offset <= rowCount; offset += 1) {
      const r = (safeRow + step * offset + rowCount * offset) % rowCount;
      if (normalizeMatchValue(rows[r][colName]) === activeMatchKey) {
        return { rowIdx: r, colIdx: safeCol };
      }
    }
    return null;
  }

  const total = rowCount * colCount;
  const startLinear = safeRow * colCount + safeCol;
  for (let offset = 1; offset <= total; offset += 1) {
    const linear = (startLinear + step * offset + total * offset) % total;
    const r = Math.floor(linear / colCount);
    const c = linear % colCount;
    if (normalizeMatchValue(rows[r][columns[c].name]) === activeMatchKey) {
      return { rowIdx: r, colIdx: c };
    }
  }
  return null;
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
