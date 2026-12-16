import { describe, expect, it } from 'vitest';
import {
  clampMaxRows,
  DEFAULT_MAX_ROWS,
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
});
