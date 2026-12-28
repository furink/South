import { describe, expect, it } from 'vitest';
import {
  EDITOR_CURSOR_BLINK_OPTIONS,
  EDITOR_CURSOR_STYLE_OPTIONS,
  computeCustomCursorLayout,
  getCursorLineAndColumn,
  isEditorCursorBlinkStyle,
  isEditorCursorStyle,
  resolveCursorColorTokens,
  resolveCursorEnvironmentTone,
  shouldShowCustomCursor,
} from '../src/renderer/utils/sqlEditorCursor';

describe('sqlEditorCursor', () => {
  it('expõe os 6 estilos de cursor e os 3 estilos de piscar em português', () => {
    expect(EDITOR_CURSOR_STYLE_OPTIONS.map((o) => o.value)).toEqual([
      'line',
      'block',
      'underline',
      'line-thin',
      'block-outline',
      'underline-thin',
    ]);
    expect(EDITOR_CURSOR_BLINK_OPTIONS.map((o) => o.value)).toEqual([
      'blink',
      'smooth',
      'solid',
    ]);
    expect(isEditorCursorStyle('block-outline')).toBe(true);
    expect(isEditorCursorStyle('invalid')).toBe(false);
    expect(isEditorCursorBlinkStyle('smooth')).toBe(true);
    expect(isEditorCursorBlinkStyle('pulse')).toBe(false);
  });

  it('resolve cor por ambiente com fallback neutro sem conexão ou quando desativado', () => {
    expect(
      resolveCursorEnvironmentTone({
        environment: 'development',
        hasConnection: true,
        colorByEnvironment: true,
      }),
    ).toBe('development');
    expect(
      resolveCursorEnvironmentTone({
        environment: 'staging',
        hasConnection: true,
        colorByEnvironment: true,
      }),
    ).toBe('staging');
    expect(
      resolveCursorEnvironmentTone({
        environment: 'production',
        hasConnection: true,
        colorByEnvironment: true,
      }),
    ).toBe('production');
    expect(
      resolveCursorEnvironmentTone({
        environment: 'production',
        hasConnection: false,
        colorByEnvironment: true,
      }),
    ).toBe('neutral');
    expect(
      resolveCursorEnvironmentTone({
        environment: 'production',
        hasConnection: true,
        colorByEnvironment: false,
      }),
    ).toBe('neutral');
  });

  it('mapeia exclusivamente para tokens CSS sem cores hardcoded', () => {
    const tones = ['development', 'staging', 'production', 'neutral'] as const;
    for (const tone of tones) {
      const tokens = resolveCursorColorTokens(tone);
      expect(tokens.cursorColor).toMatch(/^var\(--editor-cursor-/);
      expect(tokens.activeLineBg).toMatch(/^var\(--editor-active-line-/);
      expect(tokens.activeLineBorder).toMatch(/^var\(--editor-active-line-border-/);
      expect(tokens.blockTextColor).toMatch(/^var\(--editor-cursor-block-text-/);
    }
  });

  it('calcula linha (base 1), coluna (base 0) e caractere sob o cursor', () => {
    const sql = 'select\n  u.id\nfrom users u';
    expect(getCursorLineAndColumn(sql, 0)).toEqual({
      line: 1,
      column: 0,
      charUnderCursor: 's',
    });
    expect(getCursorLineAndColumn(sql, 6)).toEqual({
      line: 1,
      column: 6,
      charUnderCursor: '',
    });
    expect(getCursorLineAndColumn(sql, 9)).toEqual({
      line: 2,
      column: 2,
      charUnderCursor: 'u',
    });
    expect(getCursorLineAndColumn(sql, 999)).toEqual({
      line: 3,
      column: 12,
      charUnderCursor: '',
    });
  });

  it('oculta o cursor customizado ao perder foco, durante seleção ou composição IME', () => {
    expect(
      shouldShowCustomCursor({ isFocused: true, selectionStart: 4, selectionEnd: 4 }),
    ).toBe(true);
    expect(
      shouldShowCustomCursor({ isFocused: false, selectionStart: 4, selectionEnd: 4 }),
    ).toBe(false);
    expect(
      shouldShowCustomCursor({ isFocused: true, selectionStart: 2, selectionEnd: 6 }),
    ).toBe(false);
    expect(
      shouldShowCustomCursor({
        isFocused: true,
        selectionStart: 4,
        selectionEnd: 4,
        isComposing: true,
      }),
    ).toBe(false);
  });

  it('calcula dimensões e posição corretas para todos os 6 estilos de cursor', () => {
    const base = { caretTop: 20, caretLeft: 40, lineHeight: 20, charWidth: 8 };

    expect(computeCustomCursorLayout({ ...base, style: 'line' })).toEqual({
      top: 20,
      left: 40,
      width: 2,
      height: 20,
    });
    expect(computeCustomCursorLayout({ ...base, style: 'line-thin' })).toEqual({
      top: 20,
      left: 40,
      width: 1,
      height: 20,
    });
    expect(computeCustomCursorLayout({ ...base, style: 'block' })).toEqual({
      top: 20,
      left: 40,
      width: 8,
      height: 20,
    });
    expect(computeCustomCursorLayout({ ...base, style: 'block-outline' })).toEqual({
      top: 20,
      left: 40,
      width: 8,
      height: 20,
    });
    expect(computeCustomCursorLayout({ ...base, style: 'underline' })).toEqual({
      top: 38,
      left: 40,
      width: 8,
      height: 2,
    });
    expect(computeCustomCursorLayout({ ...base, style: 'underline-thin' })).toEqual({
      top: 39,
      left: 40,
      width: 8,
      height: 1,
    });
  });
});
