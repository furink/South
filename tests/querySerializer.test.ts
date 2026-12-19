import { describe, expect, it } from 'vitest';
import {
  clampMaxRows,
  DEFAULT_MAX_ROWS,
  disambiguateColumnNames,
  mapArrayRowToRecord,
  MAX_ALLOWED_ROWS,
  normalizeQueryRows,
  normalizeQueryValue,
} from '../src/main/adapters/querySerializer';

describe('querySerializer', () => {
  it('aplica limites seguros para maxRows', () => {
    expect(clampMaxRows(undefined)).toBe(DEFAULT_MAX_ROWS);
    expect(clampMaxRows(0)).toBe(DEFAULT_MAX_ROWS);
    expect(clampMaxRows(-10)).toBe(DEFAULT_MAX_ROWS);
    expect(clampMaxRows(250)).toBe(250);
    expect(clampMaxRows(99_999)).toBe(MAX_ALLOWED_ROWS);
  });

  it('normaliza tipos nativos de drivers para serialização IPC segura', () => {
    const dt = new Date('2026-12-16T10:00:00.000Z');
    expect(normalizeQueryValue(undefined)).toBeNull();
    expect(normalizeQueryValue(null)).toBeNull();
    expect(normalizeQueryValue(dt)).toBe('2026-12-16T10:00:00.000Z');
    expect(normalizeQueryValue(12345678901234567890n)).toBe('12345678901234567890');
    expect(normalizeQueryValue(Buffer.from([0xab, 0xcd]))).toBe('0xabcd');
    expect(normalizeQueryValue({ nested: true })).toBe('{"nested":true}');
    expect(normalizeQueryValue('texto')).toBe('texto');
    expect(normalizeQueryValue(42)).toBe(42);
    expect(normalizeQueryValue(false)).toBe(false);
  });

  it('trunca linhas excedentes ao limite configurado e sinaliza truncated', () => {
    const raw = [
      { id: 1, name: 'A' },
      { id: 2, name: 'B' },
      { id: 3, name: 'C' },
    ];
    const res = normalizeQueryRows(raw, 2);
    expect(res.truncated).toBe(true);
    expect(res.rows).toEqual([
      { id: 1, name: 'A' },
      { id: 2, name: 'B' },
    ]);
  });

  it('desambigua nomes de colunas repetidos preservando a ordem posicional', () => {
    const columns = disambiguateColumnNames([
      { name: 'D_E_L_E_T_', dataType: 'varchar' },
      { name: 'ZC3_FILIAL', dataType: 'varchar' },
      { name: 'D_E_L_E_T_', dataType: 'varchar' },
      { name: 'D_E_L_E_T_ (2)', dataType: 'varchar' },
      { name: 'D_E_L_E_T_', dataType: 'varchar' },
      { name: '', dataType: 'varchar' },
    ]);

    expect(columns.map((c) => c.name)).toEqual([
      'D_E_L_E_T_',
      'ZC3_FILIAL',
      'D_E_L_E_T_ (2)',
      'D_E_L_E_T_ (2) (2)',
      'D_E_L_E_T_ (3)',
      '(sem nome)',
    ]);
  });

  it('mapeia linha posicional em array para registro com chaves desambiguadas', () => {
    const cols = disambiguateColumnNames([
      { name: 'D_E_L_E_T_', dataType: 'varchar' },
      { name: 'ZC3_FILIAL', dataType: 'varchar' },
      { name: 'D_E_L_E_T_', dataType: 'varchar' },
    ]);
    const record = mapArrayRowToRecord(['*', '', ' '], cols.map((c) => c.name));
    expect(record).toEqual({
      D_E_L_E_T_: '*',
      ZC3_FILIAL: '',
      'D_E_L_E_T_ (2)': ' ',
    });
  });
});
