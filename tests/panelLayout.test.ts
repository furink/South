import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUTO_STACK_MIN_WIDTH,
  DEFAULT_EDITOR_RATIO,
  DEFAULT_EXPLORER_WIDTH,
  DEFAULT_HORIZONTAL_RATIO,
  DEFAULT_SIDEBAR_WIDTH,
  MAX_EDITOR_RATIO,
  MAX_EXPLORER_WIDTH,
  MAX_SIDEBAR_WIDTH,
  MIN_EDITOR_RATIO,
  MIN_EXPLORER_WIDTH,
  MIN_SIDEBAR_WIDTH,
  PANEL_LAYOUT_STORAGE_KEY,
  applyLayoutPreset,
  applyLayoutPresetForMode,
  clampEditorRatio,
  clampExplorerWidth,
  clampSidebarWidth,
  collapseResultsForMode,
  createDefaultPanelLayout,
  expandResultsForMode,
  getOrientationRatio,
  getPresetEditorRatio,
  invertHorizontalWorkspaceLayout,
  isClearResultsShortcut,
  isSqlWorkspaceLayoutMode,
  isToggleWorkspaceLayoutShortcut,
  readPanelLayout,
  resolveEffectiveWorkspaceLayout,
  setOrientationRatio,
  toggleCollapseResultsForMode,
  toggleMaximizeResults,
  toggleMaximizeResultsForMode,
  toggleWorkspaceOrientation,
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
      verticalRatio: DEFAULT_EDITOR_RATIO,
      horizontalRatio: DEFAULT_HORIZONTAL_RATIO,
      resultsMaximized: false,
      resultsCollapsed: false,
      previousEditorRatio: null,
      previousVerticalRatio: null,
      previousHorizontalRatio: null,
    });

    const custom = {
      sidebarWidth: 340,
      explorerWidth: 310,
      editorRatio: 0.6,
      verticalRatio: 0.6,
      horizontalRatio: 0.42,
      resultsMaximized: false,
      resultsCollapsed: false,
      previousEditorRatio: null,
      previousVerticalRatio: null,
      previousHorizontalRatio: null,
    };
    writePanelLayout(custom);
    expect(storage.has(PANEL_LAYOUT_STORAGE_KEY)).toBe(true);
    expect(readPanelLayout()).toEqual(custom);
  });

  it('migra estado legado mantendo verticalRatio e horizontalRatio independentes (REC-032)', () => {
    const storage = new Map<string, string>([
      [
        PANEL_LAYOUT_STORAGE_KEY,
        JSON.stringify({
          sidebarWidth: 300,
          explorerWidth: 290,
          editorRatio: 0.64,
          resultsMaximized: false,
          previousEditorRatio: null,
        }),
      ],
    ]);
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
      },
    });

    const migrated = readPanelLayout();
    expect(migrated.verticalRatio).toBe(0.64);
    expect(migrated.horizontalRatio).toBe(DEFAULT_HORIZONTAL_RATIO);
    expect(migrated.editorRatio).toBe(0.64);
  });

  it('gerencia proporções independentes, presets, maximizar e alternância/inversão horizontal (REC-032)', () => {
    let state = createDefaultPanelLayout();
    state = setOrientationRatio(state, 'vertical', 0.72);
    state = setOrientationRatio(state, 'horizontal', 0.38);

    expect(getOrientationRatio(state, 'vertical')).toBe(0.72);
    expect(getOrientationRatio(state, 'horizontal')).toBe(0.38);
    expect(getOrientationRatio(state, 'horizontal-reversed')).toBe(0.38);

    const horizontalPreset = applyLayoutPresetForMode(state, 'editor-focus', 'horizontal');
    expect(horizontalPreset.horizontalRatio).toBe(0.8);
    expect(horizontalPreset.verticalRatio).toBe(0.72);

    const maxedH = toggleMaximizeResultsForMode(horizontalPreset, 'horizontal-reversed');
    expect(maxedH.resultsMaximized).toBe(true);
    expect(maxedH.horizontalRatio).toBe(MIN_EDITOR_RATIO);
    expect(maxedH.previousHorizontalRatio).toBe(0.8);
    const restoredH = toggleMaximizeResultsForMode(maxedH, 'horizontal');
    expect(restoredH.resultsMaximized).toBe(false);
    expect(restoredH.horizontalRatio).toBe(0.8);

    expect(isSqlWorkspaceLayoutMode('vertical')).toBe(true);
    expect(isSqlWorkspaceLayoutMode('horizontal')).toBe(true);
    expect(isSqlWorkspaceLayoutMode('horizontal-reversed')).toBe(true);
    expect(isSqlWorkspaceLayoutMode('diagonal')).toBe(false);

    expect(toggleWorkspaceOrientation('vertical', 'horizontal-reversed')).toBe(
      'horizontal-reversed',
    );
    expect(toggleWorkspaceOrientation('horizontal-reversed')).toBe('vertical');
    expect(invertHorizontalWorkspaceLayout('horizontal')).toBe('horizontal-reversed');
    expect(invertHorizontalWorkspaceLayout('horizontal-reversed')).toBe('horizontal');
  });

  it('aplica Auto-Stack em janelas estreitas sem perder preferência e reconhece Ctrl+Shift+L (REC-032)', () => {
    expect(resolveEffectiveWorkspaceLayout('horizontal', AUTO_STACK_MIN_WIDTH - 40)).toEqual({
      mode: 'vertical',
      isAutoStacked: true,
    });
    expect(
      resolveEffectiveWorkspaceLayout('horizontal-reversed', AUTO_STACK_MIN_WIDTH - 10),
    ).toEqual({
      mode: 'vertical',
      isAutoStacked: true,
    });
    expect(resolveEffectiveWorkspaceLayout('horizontal', AUTO_STACK_MIN_WIDTH)).toEqual({
      mode: 'horizontal',
      isAutoStacked: false,
    });
    expect(resolveEffectiveWorkspaceLayout('vertical', 500)).toEqual({
      mode: 'vertical',
      isAutoStacked: false,
    });

    expect(
      isToggleWorkspaceLayoutShortcut({
        ctrlKey: true,
        metaKey: false,
        shiftKey: true,
        altKey: false,
        key: 'L',
      }),
    ).toBe(true);
    expect(
      isToggleWorkspaceLayoutShortcut({
        ctrlKey: true,
        metaKey: false,
        shiftKey: false,
        altKey: true,
        key: 'l',
      }),
    ).toBe(false);
  });

  it('recolhe, reabre e preserva proporção anterior da grade em todos os eixos (REC-041)', () => {
    let state = setOrientationRatio(createDefaultPanelLayout(), 'vertical', 0.68);
    state = setOrientationRatio(state, 'horizontal', 0.42);

    const collapsedV = collapseResultsForMode(state, 'vertical');
    expect(collapsedV.resultsCollapsed).toBe(true);
    expect(collapsedV.resultsMaximized).toBe(false);
    expect(collapsedV.previousVerticalRatio).toBe(0.68);

    const expandedV = expandResultsForMode(collapsedV, 'vertical');
    expect(expandedV.resultsCollapsed).toBe(false);
    expect(expandedV.verticalRatio).toBe(0.68);
    expect(expandedV.previousVerticalRatio).toBeNull();

    // Ao recolher enquanto maximizada, preserva a proporção original antes da maximização
    const maxedH = toggleMaximizeResultsForMode(state, 'horizontal');
    expect(maxedH.previousHorizontalRatio).toBe(0.42);
    const collapsedFromMaxH = collapseResultsForMode(maxedH, 'horizontal-reversed');
    expect(collapsedFromMaxH.resultsCollapsed).toBe(true);
    expect(collapsedFromMaxH.resultsMaximized).toBe(false);
    expect(collapsedFromMaxH.previousHorizontalRatio).toBe(0.42);

    const reopenedH = toggleCollapseResultsForMode(collapsedFromMaxH, 'horizontal');
    expect(reopenedH.resultsCollapsed).toBe(false);
    expect(reopenedH.horizontalRatio).toBe(0.42);

    // Arrastar ou aplicar preset reabre automaticamente a grade recolhida
    const afterDrag = setOrientationRatio(collapsedFromMaxH, 'horizontal', 0.55);
    expect(afterDrag.resultsCollapsed).toBe(false);
    expect(afterDrag.horizontalRatio).toBe(0.55);

    const afterPreset = applyLayoutPresetForMode(collapsedV, 'balanced', 'vertical');
    expect(afterPreset.resultsCollapsed).toBe(false);
    expect(afterPreset.verticalRatio).toBe(0.5);

    expect(
      isClearResultsShortcut({
        ctrlKey: true,
        metaKey: false,
        shiftKey: true,
        altKey: false,
        key: 'K',
      }),
    ).toBe(true);
    expect(
      isClearResultsShortcut({
        ctrlKey: true,
        metaKey: false,
        shiftKey: true,
        altKey: false,
        key: 'L',
      }),
    ).toBe(false);
  });
});
