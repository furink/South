import { describe, expect, it } from 'vitest';
import type { QueryExecutionResult } from '../src/shared/database';
import {
  DEFAULT_LIVE_DIFF_EFFECT_MODE,
  getLiveDiffEffectLabel,
  getNextLiveDiffEffectMode,
  isLiveDiffEffectMode,
} from '../src/renderer/utils/liveDiffEffect';
import {
  computeResultsDiff,
  formatDiffCellTooltip,
} from '../src/renderer/utils/resultsDiff';
import { sanitizeSettings } from '../src/renderer/stores/useSettingsStore';

function makeResult(rows: Array<Record<string, unknown>>): QueryExecutionResult {
  return {
    columns: [
      { name: 'id', dataType: 'int' },
      { name: 'total', dataType: 'int' },
      { name: 'status', dataType: 'text' },
    ],
    rows,
    rowCount: rows.length,
    affectedRows: undefined,
    executionTimeMs: 12,
    truncated: false,
    message: undefined,
  };
}

describe('liveDiffEffect (REC-044 / IDEIA-059)', () => {
  it('valida, rotula e alterna ciclicamente os modos de efeito visual', () => {
    expect(isLiveDiffEffectMode('flash')).toBe(true);
    expect(isLiveDiffEffectMode('smooth')).toBe(true);
    expect(isLiveDiffEffectMode('solid')).toBe(true);
    expect(isLiveDiffEffectMode('border')).toBe(true);
    expect(isLiveDiffEffectMode('off')).toBe(true);
    expect(isLiveDiffEffectMode('invalid')).toBe(false);

    expect(getLiveDiffEffectLabel('solid')).toBe('Fixo');
    expect(getLiveDiffEffectLabel('smooth')).toBe('Piscar suave');
    expect(getLiveDiffEffectLabel('flash')).toBe('Flash gradual');
    expect(getLiveDiffEffectLabel('border')).toBe('Borda discreta');
    expect(getLiveDiffEffectLabel('off')).toBe('Desativado');

    expect(getNextLiveDiffEffectMode('flash')).toBe('smooth');
    expect(getNextLiveDiffEffectMode('smooth')).toBe('solid');
    expect(getNextLiveDiffEffectMode('solid')).toBe('border');
    expect(getNextLiveDiffEffectMode('border')).toBe('off');
    expect(getNextLiveDiffEffectMode('off')).toBe('flash');
  });

  it('persiste e faz fallback seguro de liveDiffEffectMode e preferências de alerta', () => {
    const valid = sanitizeSettings({
      editor: { liveDiffEffectMode: 'border' },
      security: {
        notifyPendingTransactionOnBlur: false,
        pendingTransactionReminderMinutes: 15,
      },
    });
    expect(valid.editor.liveDiffEffectMode).toBe('border');
    expect(valid.security.notifyPendingTransactionOnBlur).toBe(false);
    expect(valid.security.pendingTransactionReminderMinutes).toBe(15);

    const invalid = sanitizeSettings({
      editor: { liveDiffEffectMode: 'neon-party' },
      security: { pendingTransactionReminderMinutes: -10 },
    });
    expect(invalid.editor.liveDiffEffectMode).toBe(DEFAULT_LIVE_DIFF_EFFECT_MODE);
    expect(invalid.security.notifyPendingTransactionOnBlur).toBe(true);
    expect(invalid.security.pendingTransactionReminderMinutes).toBe(0);
  });

  it('armazena valor anterior apenas das células alteradas em resultsDiff', () => {
    const prev = makeResult([
      { id: 1, total: 100, status: 'aberto' },
      { id: 2, total: 50, status: 'pago' },
    ]);
    const next = makeResult([
      { id: 1, total: 125, status: 'fechado' },
      { id: 2, total: 50, status: 'pago' },
      { id: 3, total: 10, status: 'novo' },
    ]);

    const diff = computeResultsDiff(prev, next, { nowMs: 12345 });
    expect(diff).not.toBeNull();
    expect(diff?.changedCells.size).toBe(2);
    expect(diff?.addedRows.has(2)).toBe(true);
    expect(diff?.previousValues.size).toBe(2);
    expect(diff?.previousValues.get('0:total')).toBe(100);
    expect(diff?.previousValues.get('0:status')).toBe('aberto');
    expect(diff?.previousValues.has('1:total')).toBe(false);
  });

  it('formata tooltip Antes → Depois com delta numérico quando aplicável', () => {
    expect(formatDiffCellTooltip(10, 15)).toBe('Antes: 10 → Depois: 15 (+5)');
    expect(formatDiffCellTooltip(20, 14)).toBe('Antes: 20 → Depois: 14 (-6)');
    expect(formatDiffCellTooltip('aberto', 'fechado')).toBe(
      'Antes: aberto → Depois: fechado',
    );
    expect(formatDiffCellTooltip(null, 'ativo')).toBe('Antes: Vazio → Depois: ativo');
  });
});
