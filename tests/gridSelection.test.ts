import { describe, expect, it } from 'vitest';
import type { QueryColumn } from '../src/shared/database';
import {
  computeStickySafeScrollOffset,
  countMatchingCells,
  extendGridSelection,
  findMatchingCellCoord,
  getCellKey,
  getColumnCellKeys,
  getRangeCellKeys,
  getRowCellKeys,
  getSelectedMatrix,
  isCellValueMatch,
  isGridCursorMode,
  moveGridCell,
  normalizeMatchValue,
  parseCellKey,
  toggleCellSelection,
} from '../src/renderer/utils/gridSelection';

const SAMPLE_COLUMNS: QueryColumn[] = [
  { name: 'id', dataType: 'integer' },
  { name: 'nome', dataType: 'text' },
  { name: 'status', dataType: 'text' },
  { name: 'ref', dataType: 'text' },
];

const SAMPLE_ROWS: Record<string, unknown>[] = [
  { id: 1, nome: 'Alpha', status: 'ATIVO', ref: 'ATIVO' },
  { id: 2, nome: 'Beta', status: 'INATIVO', ref: null },
  { id: 3, nome: 'Gamma', status: 'ATIVO', ref: '' },
  { id: 4, nome: 'Delta', status: null, ref: '   ' },
];

describe('gridSelection', () => {
  it('gera e interpreta chaves de célula corretamente', () => {
    expect(getCellKey(2, 5)).toBe('2:5');
    expect(parseCellKey('2:5')).toEqual({ rowIdx: 2, colIdx: 5 });
    expect(parseCellKey('invalid')).toBeNull();
    expect(parseCellKey('-1:0')).toBeNull();
  });

  it('calcula faixa retangular independentemente da direção do arraste', () => {
    const keys = getRangeCellKeys({ rowIdx: 2, colIdx: 2 }, { rowIdx: 1, colIdx: 0 });
    expect(keys.size).toBe(6);
    expect(keys.has('1:0')).toBe(true);
    expect(keys.has('1:1')).toBe(true);
    expect(keys.has('1:2')).toBe(true);
    expect(keys.has('2:0')).toBe(true);
    expect(keys.has('2:2')).toBe(true);
  });

  it('seleciona todas as linhas de uma coluna', () => {
    const keys = getColumnCellKeys(1, 4);
    expect(Array.from(keys)).toEqual(['0:1', '1:1', '2:1', '3:1']);
    expect(getColumnCellKeys(-1, 4).size).toBe(0);
    expect(getColumnCellKeys(1, 0).size).toBe(0);
  });

  it('alterna seleção individual com Ctrl+Clique', () => {
    const initial = new Set(['0:0', '1:1']);
    const added = toggleCellSelection(initial, { rowIdx: 2, colIdx: 0 });
    expect(added.has('2:0')).toBe(true);
    expect(added.size).toBe(3);

    const removed = toggleCellSelection(added, { rowIdx: 1, colIdx: 1 });
    expect(removed.has('1:1')).toBe(false);
    expect(removed.size).toBe(2);
  });

  it('extrai matriz ordenada para seleção contígua e esparsa', () => {
    const selected = new Set(['2:2', '0:0', '0:2']);
    const matrix = getSelectedMatrix(SAMPLE_ROWS, SAMPLE_COLUMNS, selected);

    expect(matrix.columns).toEqual(['id', 'status']);
    expect(matrix.rowIndices).toEqual([0, 2]);
    expect(matrix.columnIndices).toEqual([0, 2]);
    expect(matrix.cellCount).toBe(3);
    expect(matrix.isSingleColumn).toBe(false);
    expect(matrix.rows).toEqual([
      [1, 'ATIVO'],
      [null, 'ATIVO'],
    ]);
    expect(matrix.flatValues).toEqual([1, 'ATIVO', 'ATIVO']);
  });

  it('identifica seleção de coluna única', () => {
    const selected = getColumnCellKeys(0, 3);
    const matrix = getSelectedMatrix(SAMPLE_ROWS, SAMPLE_COLUMNS, selected);
    expect(matrix.isSingleColumn).toBe(true);
    expect(matrix.flatValues).toEqual([1, 2, 3]);
  });

  it('normaliza valores para comparação O(1) ignorando nulos e vazios', () => {
    expect(normalizeMatchValue(null)).toBeNull();
    expect(normalizeMatchValue(undefined)).toBeNull();
    expect(normalizeMatchValue('')).toBeNull();
    expect(normalizeMatchValue('   ')).toBeNull();
    expect(normalizeMatchValue(NaN)).toBeNull();

    expect(normalizeMatchValue(10)).toBe('num:10');
    expect(normalizeMatchValue('10')).toBe('str:10');
    expect(normalizeMatchValue(true)).toBe('bool:true');
    expect(normalizeMatchValue('ATIVO')).toBe('str:ATIVO');
  });

  it('destaca e conta ocorrências iguais independentemente da coluna', () => {
    const matchKey = normalizeMatchValue('ATIVO');
    expect(isCellValueMatch('ATIVO', matchKey)).toBe(true);
    expect(isCellValueMatch('INATIVO', matchKey)).toBe(false);
    expect(isCellValueMatch(null, matchKey)).toBe(false);
    expect(countMatchingCells(SAMPLE_ROWS, SAMPLE_COLUMNS, matchKey)).toBe(3);

    expect(countMatchingCells(SAMPLE_ROWS, SAMPLE_COLUMNS, normalizeMatchValue(null))).toBe(0);
    expect(countMatchingCells(SAMPLE_ROWS, SAMPLE_COLUMNS, normalizeMatchValue(''))).toBe(0);
  });

  it('valida modos de cursor suportados', () => {
    expect(isGridCursorMode('default')).toBe(true);
    expect(isGridCursorMode('pan')).toBe(true);
    expect(isGridCursorMode('select')).toBe(true);
    expect(isGridCursorMode('zoom')).toBe(false);
  });

  it('seleciona linha inteira com getRowCellKeys', () => {
    expect(Array.from(getRowCellKeys(2, 3))).toEqual(['2:0', '2:1', '2:2']);
    expect(getRowCellKeys(-1, 3).size).toBe(0);
    expect(getRowCellKeys(0, 0).size).toBe(0);
  });

  it('navega nas células respeitando limites, saltos e quebra de linha do Tab', () => {
    const bounds = { rowCount: 4, colCount: 3 };
    expect(moveGridCell(null, 'down', bounds)).toEqual({ rowIdx: 0, colIdx: 0 });
    expect(moveGridCell(null, 'grid-end', bounds)).toEqual({ rowIdx: 3, colIdx: 2 });
    expect(moveGridCell({ rowIdx: 0, colIdx: 0 }, 'up', bounds)).toEqual({ rowIdx: 0, colIdx: 0 });
    expect(moveGridCell({ rowIdx: 0, colIdx: 0 }, 'left', bounds)).toEqual({ rowIdx: 0, colIdx: 0 });
    expect(moveGridCell({ rowIdx: 3, colIdx: 2 }, 'down', bounds)).toEqual({ rowIdx: 3, colIdx: 2 });
    expect(moveGridCell({ rowIdx: 1, colIdx: 1 }, 'row-start', bounds)).toEqual({ rowIdx: 1, colIdx: 0 });
    expect(moveGridCell({ rowIdx: 1, colIdx: 1 }, 'row-end', bounds)).toEqual({ rowIdx: 1, colIdx: 2 });
    expect(moveGridCell({ rowIdx: 1, colIdx: 1 }, 'col-start', bounds)).toEqual({ rowIdx: 0, colIdx: 1 });
    expect(moveGridCell({ rowIdx: 1, colIdx: 1 }, 'col-end', bounds)).toEqual({ rowIdx: 3, colIdx: 1 });
    expect(moveGridCell({ rowIdx: 1, colIdx: 2 }, 'next-cell', bounds)).toEqual({ rowIdx: 2, colIdx: 0 });
    expect(moveGridCell({ rowIdx: 2, colIdx: 0 }, 'prev-cell', bounds)).toEqual({ rowIdx: 1, colIdx: 2 });
    expect(moveGridCell({ rowIdx: 0, colIdx: 1 }, 'page-down', bounds, 2)).toEqual({ rowIdx: 2, colIdx: 1 });
    expect(moveGridCell({ rowIdx: 2, colIdx: 1 }, 'page-up', bounds, 5)).toEqual({ rowIdx: 0, colIdx: 1 });
    expect(moveGridCell({ rowIdx: 1, colIdx: 2 }, 'next-row', bounds)).toEqual({ rowIdx: 2, colIdx: 2 });
    expect(moveGridCell({ rowIdx: 0, colIdx: 0 }, 'down', { rowCount: 0, colCount: 3 })).toBeNull();
  });

  it('expande seleção retangular com extendGridSelection reutilizando âncora', () => {
    const bounds = { rowCount: 4, colCount: 4 };
    const step1 = extendGridSelection({ rowIdx: 1, colIdx: 1 }, { rowIdx: 1, colIdx: 1 }, 'right', bounds);
    expect(step1?.target).toEqual({ rowIdx: 1, colIdx: 2 });
    expect(Array.from(step1?.keys ?? [])).toEqual(['1:1', '1:2']);

    const step2 = extendGridSelection({ rowIdx: 1, colIdx: 1 }, step1!.target, 'down', bounds);
    expect(step2?.target).toEqual({ rowIdx: 2, colIdx: 2 });
    expect(step2?.keys.size).toBe(4);
    expect(step2?.keys.has('2:2')).toBe(true);
  });

  it('calcula rolagem mínima respeitando cabeçalho fixo e coluna #', () => {
    const container = { top: 100, bottom: 300, left: 50, right: 450 };
    // Célula encoberta pelo thead (sticky 32px)
    const hiddenTop = { top: 110, bottom: 138, left: 100, right: 180 };
    expect(computeStickySafeScrollOffset(container, hiddenTop, 32, 40, 100, 20)).toEqual({
      scrollTop: 78,
      scrollLeft: 20,
    });
    // Célula encoberta pela coluna # (sticky 40px)
    const hiddenLeft = { top: 150, bottom: 178, left: 70, right: 140 };
    expect(computeStickySafeScrollOffset(container, hiddenLeft, 32, 40, 100, 50)).toEqual({
      scrollTop: 100,
      scrollLeft: 30,
    });
    // Célula já totalmente visível
    const visible = { top: 150, bottom: 178, left: 120, right: 200 };
    expect(computeStickySafeScrollOffset(container, visible, 32, 40, 100, 50)).toEqual({
      scrollTop: 100,
      scrollLeft: 50,
    });
  });

  it('salta circularmente para próximo e anterior valor igual (F3 / Shift+F3)', () => {
    const key = normalizeMatchValue('ATIVO');
    expect(findMatchingCellCoord(SAMPLE_ROWS, SAMPLE_COLUMNS, { rowIdx: 0, colIdx: 2 }, key, 'next', 'grid')).toEqual({
      rowIdx: 0,
      colIdx: 3,
    });
    expect(findMatchingCellCoord(SAMPLE_ROWS, SAMPLE_COLUMNS, { rowIdx: 0, colIdx: 3 }, key, 'next', 'grid')).toEqual({
      rowIdx: 2,
      colIdx: 2,
    });
    expect(findMatchingCellCoord(SAMPLE_ROWS, SAMPLE_COLUMNS, { rowIdx: 0, colIdx: 2 }, key, 'prev', 'grid')).toEqual({
      rowIdx: 2,
      colIdx: 2,
    });
    expect(findMatchingCellCoord(SAMPLE_ROWS, SAMPLE_COLUMNS, { rowIdx: 0, colIdx: 2 }, key, 'next', 'column')).toEqual({
      rowIdx: 2,
      colIdx: 2,
    });
    expect(findMatchingCellCoord(SAMPLE_ROWS, SAMPLE_COLUMNS, { rowIdx: 0, colIdx: 2 }, null, 'next', 'grid')).toBeNull();
  });
});
