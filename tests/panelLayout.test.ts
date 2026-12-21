import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_EDITOR_RATIO,
  DEFAULT_EXPLORER_WIDTH,
  DEFAULT_SIDEBAR_WIDTH,
  MAX_EDITOR_RATIO,
  MAX_EXPLORER_WIDTH,
  MAX_SIDEBAR_WIDTH,
  MIN_EDITOR_RATIO,
  MIN_EXPLORER_WIDTH,
  MIN_SIDEBAR_WIDTH,
  PANEL_LAYOUT_STORAGE_KEY,
  applyLayoutPreset,
  clampEditorRatio,
  clampExplorerWidth,
  clampSidebarWidth,
  createDefaultPanelLayout,
  getPresetEditorRatio,
  readPanelLayout,
  toggleMaximizeResults,
  writePanelLayout,
} from '../src/renderer/utils/panelLayout';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('panelLayout (REC-025)', () => {
  it('aplica clamp nas larguras de sidebar e explorer', () => {
    expect(clampSidebarWidth(100)).toBe(MIN_SIDEBAR_WIDTH);
    expect(clampSidebarWidth(900)).toBe(MAX_SIDEBAR_WIDTH);
    expect(clampSidebarWidth(400, 620)).toBe(260);

    expect(clampExplorerWidth(120)).toBe(MIN_EXPLORER_WIDTH);
    expect(clampExplorerWidth(900)).toBe(MAX_EXPLORER_WIDTH);
    expect(clampExplorerWidth(420, 620)).toBe(260);
  });

  it('aplica clamp na proporção do editor SQL', () => {
    expect(clampEditorRatio(0.05)).toBe(MIN_EDITOR_RATIO);
    expect(clampEditorRatio(0.95)).toBe(MAX_EDITOR_RATIO);
    expect(clampEditorRatio(0.51234)).toBe(0.512);
  });

  it('resolve corretamente os presets 80/20, 50/50 e 20/80', () => {
    expect(getPresetEditorRatio('editor-focus')).toBe(0.8);
    expect(getPresetEditorRatio('balanced')).toBe(0.5);
    expect(getPresetEditorRatio('results-focus')).toBe(0.2);

    const base = createDefaultPanelLayout();
    const editorFocus = applyLayoutPreset(base, 'editor-focus');
    expect(editorFocus.editorRatio).toBe(0.8);
    expect(editorFocus.resultsMaximized).toBe(false);

    const balanced = applyLayoutPreset(editorFocus, 'balanced');
    expect(balanced.editorRatio).toBe(0.5);

    const resultsFocus = applyLayoutPreset(balanced, 'results-focus');
    expect(resultsFocus.editorRatio).toBe(0.2);
    expect(resultsFocus.resultsMaximized).toBe(true);
    expect(resultsFocus.previousEditorRatio).toBe(0.5);
  });

  it('maximiza e restaura a grade de resultados preservando a proporção anterior', () => {
    const initial = { ...createDefaultPanelLayout(), editorRatio: 0.65 };
    const maximized = toggleMaximizeResults(initial);

    expect(maximized.resultsMaximized).toBe(true);
    expect(maximized.editorRatio).toBe(MIN_EDITOR_RATIO);
    expect(maximized.previousEditorRatio).toBe(0.65);

    const restored = toggleMaximizeResults(maximized);
    expect(restored.resultsMaximized).toBe(false);
    expect(restored.editorRatio).toBe(0.65);
    expect(restored.previousEditorRatio).toBeNull();
  });

  it('persiste e restaura o layout via localStorage com fallback seguro', () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
      },
    });

    expect(readPanelLayout()).toEqual({
      sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
      explorerWidth: DEFAULT_EXPLORER_WIDTH,
      editorRatio: DEFAULT_EDITOR_RATIO,
      resultsMaximized: false,
      previousEditorRatio: null,
    });

    const custom = {
      sidebarWidth: 340,
      explorerWidth: 310,
      editorRatio: 0.6,
      resultsMaximized: false,
      previousEditorRatio: null,
    };
    writePanelLayout(custom);
    expect(storage.has(PANEL_LAYOUT_STORAGE_KEY)).toBe(true);
    expect(readPanelLayout()).toEqual(custom);
  });
});
