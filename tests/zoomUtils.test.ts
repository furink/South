import { describe, expect, it } from 'vitest';
import {
  ZOOM_FACTOR_DEFAULT,
  ZOOM_FACTOR_MAX,
  ZOOM_FACTOR_MIN,
  clampZoomFactor,
  computeNextEditorFontSize,
  formatZoomPercent,
  resolveZoomShortcutAction,
  stepZoomFactor,
} from '../src/shared/zoom';

describe('Controle de Zoom Global e Fonte do Editor (REC-020)', () => {
  it('aplica clamp e arredondamento seguro no fator de zoom', () => {
    expect(clampZoomFactor(0.5)).toBe(ZOOM_FACTOR_MIN);
    expect(clampZoomFactor(2.2)).toBe(ZOOM_FACTOR_MAX);
    expect(clampZoomFactor(Number.NaN)).toBe(ZOOM_FACTOR_DEFAULT);
    expect(clampZoomFactor('invalid')).toBe(ZOOM_FACTOR_DEFAULT);
    expect(clampZoomFactor(0.1 + 0.2 + 0.8)).toBe(1.1);
    expect(clampZoomFactor(1.104)).toBe(1.1);
  });

  it('avança e recua em passos de 10% sem deriva de ponto flutuante', () => {
    let factor = ZOOM_FACTOR_DEFAULT;
    factor = stepZoomFactor(factor, 'in');
    expect(factor).toBe(1.1);
    factor = stepZoomFactor(factor, 'in');
    expect(factor).toBe(1.2);
    factor = stepZoomFactor(factor, 'in');
    expect(factor).toBe(1.3);
    factor = stepZoomFactor(factor, 'in');
    expect(factor).toBe(1.4);
    factor = stepZoomFactor(factor, 'in');
    expect(factor).toBe(1.5);
    factor = stepZoomFactor(factor, 'in');
    expect(factor).toBe(1.5);

    expect(stepZoomFactor(0.8, 'out')).toBe(0.75);
    expect(stepZoomFactor(0.75, 'out')).toBe(0.75);
  });

  it('formata o fator de zoom em percentual', () => {
    expect(formatZoomPercent(0.75)).toBe('75%');
    expect(formatZoomPercent(1)).toBe('100%');
    expect(formatZoomPercent(1.5)).toBe('150%');
  });

  it('calcula o próximo tamanho de fonte do editor via Ctrl+Scroll respeitando limites 11–20', () => {
    expect(computeNextEditorFontSize(13, -100)).toBe(14);
    expect(computeNextEditorFontSize(13, 100)).toBe(12);
    expect(computeNextEditorFontSize(13, 0)).toBe(13);
    expect(computeNextEditorFontSize(11, 100)).toBe(11);
    expect(computeNextEditorFontSize(20, -100)).toBe(20);
  });

  it('reconhece atalhos Ctrl/Cmd de zoom global', () => {
    expect(
      resolveZoomShortcutAction({ ctrlKey: true, metaKey: false, altKey: false, key: '=', code: 'Equal' }),
    ).toBe('in');
    expect(
      resolveZoomShortcutAction({ ctrlKey: true, metaKey: false, altKey: false, key: '+', code: 'NumpadAdd' }),
    ).toBe('in');
    expect(
      resolveZoomShortcutAction({ ctrlKey: false, metaKey: true, altKey: false, key: '-', code: 'Minus' }),
    ).toBe('out');
    expect(
      resolveZoomShortcutAction({ ctrlKey: true, metaKey: false, altKey: false, key: '0', code: 'Digit0' }),
    ).toBe('reset');
    expect(
      resolveZoomShortcutAction({ ctrlKey: true, metaKey: false, altKey: true, key: '=', code: 'Equal' }),
    ).toBeNull();
    expect(
      resolveZoomShortcutAction({ ctrlKey: false, metaKey: false, altKey: false, key: '+', code: 'Equal' }),
    ).toBeNull();
  });
});
