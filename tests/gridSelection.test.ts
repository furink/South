import { describe, expect, it } from 'vitest';
import type { QueryColumn } from '../src/shared/database';
import {
  countMatchingCells,
  getCellKey,
  getColumnCellKeys,
  getRangeCellKeys,
  getSelectedMatrix,
  isCellValueMatch,
  isGridCursorMode,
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
});
