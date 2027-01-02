import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import type { QueryExecutionResult } from '../src/shared/database';
import {
  DEFAULT_LIVE_DIFF_EFFECT_MODE,
  DEFAULT_MATCH_HIGHLIGHT_EFFECT_MODE,
  getLiveDiffEffectLabel,
  getMatchHighlightEffectLabel,
  getNextLiveDiffEffectMode,
  getNextMatchHighlightEffectMode,
  isLiveDiffEffectMode,
  isMatchHighlightEffectPreference,
  resolveMatchHighlightEffectMode,
} from '../src/renderer/utils/liveDiffEffect';
import {
  computeResultsDiff,
  formatDiffCellTooltip,
} from '../src/renderer/utils/resultsDiff';
import {
  DEFAULT_SYSTEM_SETTINGS,
  exportSettingsPayload,
  parseImportedSettingsPayload,
  sanitizeSettings,
} from '../src/renderer/stores/useSettingsStore';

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

describe('matchHighlightEffect (REC-059 / IDEIA-066)', () => {
  it('valida opções incluindo inherit e expõe rótulos amigáveis', () => {
    expect(DEFAULT_MATCH_HIGHLIGHT_EFFECT_MODE).toBe('solid');
    expect(isMatchHighlightEffectPreference('inherit')).toBe(true);
    expect(isMatchHighlightEffectPreference('flash')).toBe(true);
    expect(isMatchHighlightEffectPreference('smooth')).toBe(true);
    expect(isMatchHighlightEffectPreference('solid')).toBe(true);
    expect(isMatchHighlightEffectPreference('border')).toBe(true);
    expect(isMatchHighlightEffectPreference('off')).toBe(true);
    expect(isMatchHighlightEffectPreference('pulse-neon')).toBe(false);
    expect(isMatchHighlightEffectPreference(null)).toBe(false);

    expect(getMatchHighlightEffectLabel('inherit')).toBe('Seguir o mesmo efeito do Auto-Refresh');
    expect(getMatchHighlightEffectLabel('inherit', 'border')).toBe(
      'Seguir Auto-Refresh (Borda discreta)',
    );
    expect(getMatchHighlightEffectLabel('solid', 'flash')).toBe('Fixo');
    expect(getMatchHighlightEffectLabel('off', 'smooth')).toBe('Desativado');
  });

  it('resolve inherit seguindo o efeito do Auto-Refresh e preserva modos explícitos', () => {
    const modes = ['flash', 'smooth', 'solid', 'border', 'off'] as const;
    for (const liveMode of modes) {
      expect(resolveMatchHighlightEffectMode('inherit', liveMode)).toBe(liveMode);
      expect(resolveMatchHighlightEffectMode('border', liveMode)).toBe('border');
      expect(resolveMatchHighlightEffectMode('off', liveMode)).toBe('off');
    }
  });

  it('alterna ciclicamente a partir do modo efetivo quando está em inherit', () => {
    expect(getNextMatchHighlightEffectMode('solid', 'flash')).toBe('border');
    expect(getNextMatchHighlightEffectMode('off', 'solid')).toBe('flash');
    expect(getNextMatchHighlightEffectMode('inherit', 'flash')).toBe('smooth');
    expect(getNextMatchHighlightEffectMode('inherit', 'border')).toBe('off');
    expect(getNextMatchHighlightEffectMode('inherit', 'off')).toBe('flash');
  });

  it('usa solid como padrão retrocompatível, valida fallback e preserva em backup/restauração', () => {
    expect(DEFAULT_SYSTEM_SETTINGS.editor.matchHighlightEffectMode).toBe('solid');
    expect(sanitizeSettings({}).editor.matchHighlightEffectMode).toBe('solid');
    expect(
      sanitizeSettings({ editor: { matchHighlightEffectMode: 'invalido' } }).editor
        .matchHighlightEffectMode,
    ).toBe('solid');
    expect(
      sanitizeSettings({ editor: { matchHighlightEffectMode: 'inherit' } }).editor
        .matchHighlightEffectMode,
    ).toBe('inherit');

    const inheritSettings = sanitizeSettings({
      editor: {
        liveDiffEffectMode: 'smooth',
        matchHighlightEffectMode: 'inherit',
      },
    });
    const exportedInherit = exportSettingsPayload(inheritSettings, 'dark');
    const parsedInherit = parseImportedSettingsPayload(exportedInherit);
    expect(parsedInherit.ok).toBe(true);
    if (parsedInherit.ok) {
      expect(parsedInherit.settings.editor.matchHighlightEffectMode).toBe('inherit');
      expect(parsedInherit.settings.editor.liveDiffEffectMode).toBe('smooth');
    }

    const explicitSettings = sanitizeSettings({
      editor: { matchHighlightEffectMode: 'border' },
    });
    const exportedExplicit = exportSettingsPayload(explicitSettings, 'clean');
    const parsedExplicit = parseImportedSettingsPayload(exportedExplicit);
    expect(parsedExplicit.ok).toBe(true);
    if (parsedExplicit.ok) {
      expect(parsedExplicit.settings.editor.matchHighlightEffectMode).toBe('border');
    }
  });

  it('define tokens Clean/Dark e degradação acessível em prefers-reduced-motion', () => {
    const tokensCss = readFileSync(
      resolve(__dirname, '../src/renderer/styles/tokens.css'),
      'utf-8',
    );
    const globalCss = readFileSync(
      resolve(__dirname, '../src/renderer/styles/global.css'),
      'utf-8',
    );

    const tokenNames = [
      '--grid-match-cell-flash-peak-bg',
      '--grid-match-cell-flash-peak-border',
      '--grid-match-cell-settled-bg',
      '--grid-match-cell-settled-border',
      '--grid-match-anchor-ring',
    ];
    for (const token of tokenNames) {
      const occurrences = tokensCss.split(token).length - 1;
      expect(occurrences).toBeGreaterThanOrEqual(2);
    }

    expect(globalCss).toContain("data-match-highlight-effect='flash'");
    expect(globalCss).toContain("data-match-highlight-effect='smooth'");
    expect(globalCss).toContain("data-match-highlight-effect='solid'");
    expect(globalCss).toContain("data-match-highlight-effect='border'");
    expect(globalCss).toContain("data-match-highlight-effect='off'");
    expect(globalCss).toContain('is-match-anchor');
    expect(globalCss).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*data-match-highlight-effect='smooth'[\s\S]*data-match-highlight-effect='flash'/,
    );
  });
});
