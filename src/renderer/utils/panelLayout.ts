export const PANEL_LAYOUT_STORAGE_KEY = 'south.panel.layout.v1';

export type LayoutPresetKey = 'editor-focus' | 'balanced' | 'results-focus';

export interface PanelLayoutState {
  sidebarWidth: number;
  explorerWidth: number;
  editorRatio: number;
  resultsMaximized: boolean;
  previousEditorRatio: number | null;
}

export const DEFAULT_SIDEBAR_WIDTH = 280;
export const MIN_SIDEBAR_WIDTH = 200;
export const MAX_SIDEBAR_WIDTH = 480;

export const DEFAULT_EXPLORER_WIDTH = 280;
export const MIN_EXPLORER_WIDTH = 200;
export const MAX_EXPLORER_WIDTH = 520;

export const DEFAULT_EDITOR_RATIO = 0.52;
export const MIN_EDITOR_RATIO = 0.2;
export const MAX_EDITOR_RATIO = 0.8;

export const MIN_MAIN_CONTENT_WIDTH = 360;

export const LAYOUT_PRESET_RATIOS: Record<LayoutPresetKey, number> = {
  'editor-focus': 0.8,
  balanced: 0.5,
  'results-focus': 0.2,
};

export function createDefaultPanelLayout(): PanelLayoutState {
  return {
    sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
    explorerWidth: DEFAULT_EXPLORER_WIDTH,
    editorRatio: DEFAULT_EDITOR_RATIO,
    resultsMaximized: false,
    previousEditorRatio: null,
  };
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * Limita a largura da barra lateral de conexões respeitando mínimos/máximos e o espaço da janela.
 */
export function clampSidebarWidth(width: number, containerWidth?: number): number {
  const responsiveMax =
    typeof containerWidth === 'number' && containerWidth > 0
      ? Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, containerWidth - MIN_MAIN_CONTENT_WIDTH))
      : MAX_SIDEBAR_WIDTH;
  return Math.round(clamp(width, MIN_SIDEBAR_WIDTH, responsiveMax));
}

/**
 * Limita a largura do explorador de objetos respeitando mínimos/máximos e o espaço da janela.
 */
export function clampExplorerWidth(width: number, containerWidth?: number): number {
  const responsiveMax =
    typeof containerWidth === 'number' && containerWidth > 0
      ? Math.min(
          MAX_EXPLORER_WIDTH,
          Math.max(MIN_EXPLORER_WIDTH, containerWidth - MIN_MAIN_CONTENT_WIDTH),
        )
      : MAX_EXPLORER_WIDTH;
  return Math.round(clamp(width, MIN_EXPLORER_WIDTH, responsiveMax));
}

/**
 * Limita a proporção vertical do Editor SQL (fração entre 0.2 e 0.8).
 */
export function clampEditorRatio(ratio: number): number {
  return Math.round(clamp(ratio, MIN_EDITOR_RATIO, MAX_EDITOR_RATIO) * 1000) / 1000;
}

/**
 * Retorna a proporção vertical correspondente ao preset escolhido.
 */
export function getPresetEditorRatio(preset: LayoutPresetKey): number {
  return LAYOUT_PRESET_RATIOS[preset];
}

/**
 * Aplica um preset de proporção ao estado de layout.
 */
export function applyLayoutPreset(
  state: PanelLayoutState,
  preset: LayoutPresetKey,
): PanelLayoutState {
  const nextRatio = clampEditorRatio(getPresetEditorRatio(preset));
  return {
    ...state,
    editorRatio: nextRatio,
    resultsMaximized: preset === 'results-focus',
    previousEditorRatio: preset === 'results-focus' ? state.editorRatio : null,
  };
}

/**
 * Alterna entre maximizar a grade de resultados (20% editor / 80% resultados) e restaurar a proporção anterior.
 */
export function toggleMaximizeResults(state: PanelLayoutState): PanelLayoutState {
  if (state.resultsMaximized) {
    return {
      ...state,
      editorRatio: clampEditorRatio(state.previousEditorRatio ?? DEFAULT_EDITOR_RATIO),
      resultsMaximized: false,
      previousEditorRatio: null,
    };
  }

  return {
    ...state,
    previousEditorRatio: state.editorRatio,
    editorRatio: MIN_EDITOR_RATIO,
    resultsMaximized: true,
  };
}

/**
 * Lê o estado persistido de layout dos painéis no localStorage.
 */
export function readPanelLayout(): PanelLayoutState {
  const fallback = createDefaultPanelLayout();
  if (typeof window === 'undefined' || !window.localStorage) return fallback;

  try {
    const raw = window.localStorage.getItem(PANEL_LAYOUT_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PanelLayoutState>;
    return {
      sidebarWidth:
        typeof parsed.sidebarWidth === 'number'
          ? clampSidebarWidth(parsed.sidebarWidth)
          : fallback.sidebarWidth,
      explorerWidth:
        typeof parsed.explorerWidth === 'number'
          ? clampExplorerWidth(parsed.explorerWidth)
          : fallback.explorerWidth,
      editorRatio:
        typeof parsed.editorRatio === 'number'
          ? clampEditorRatio(parsed.editorRatio)
          : fallback.editorRatio,
      resultsMaximized: Boolean(parsed.resultsMaximized),
      previousEditorRatio:
        typeof parsed.previousEditorRatio === 'number'
          ? clampEditorRatio(parsed.previousEditorRatio)
          : null,
    };
  } catch {
    return fallback;
  }
}

/**
 * Persiste o estado de layout dos painéis no localStorage.
 */
export function writePanelLayout(state: PanelLayoutState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(PANEL_LAYOUT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignora falhas de quota/armazenamento para não interromper a interação.
  }
}
