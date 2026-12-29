export const PANEL_LAYOUT_STORAGE_KEY = 'south.panel.layout.v1';

export type LayoutPresetKey = 'editor-focus' | 'balanced' | 'results-focus';

export type SqlWorkspaceLayoutMode = 'vertical' | 'horizontal' | 'horizontal-reversed';

export type SqlWorkspaceOrientation = 'vertical' | 'horizontal';

export interface PanelLayoutState {
  sidebarWidth: number;
  explorerWidth: number;
  editorRatio: number;
  verticalRatio: number;
  horizontalRatio: number;
  resultsMaximized: boolean;
  resultsCollapsed: boolean;
  previousEditorRatio: number | null;
  previousVerticalRatio: number | null;
  previousHorizontalRatio: number | null;
}

export const DEFAULT_SIDEBAR_WIDTH = 280;
export const MIN_SIDEBAR_WIDTH = 200;
export const MAX_SIDEBAR_WIDTH = 480;

export const DEFAULT_EXPLORER_WIDTH = 280;
export const MIN_EXPLORER_WIDTH = 200;
export const MAX_EXPLORER_WIDTH = 520;

export const DEFAULT_EDITOR_RATIO = 0.52;
export const DEFAULT_HORIZONTAL_RATIO = 0.5;
export const MIN_EDITOR_RATIO = 0.2;
export const MAX_EDITOR_RATIO = 0.8;

export const MIN_MAIN_CONTENT_WIDTH = 360;
export const AUTO_STACK_MIN_WIDTH = 760;

export const LAYOUT_PRESET_RATIOS: Record<LayoutPresetKey, number> = {
  'editor-focus': 0.8,
  balanced: 0.5,
  'results-focus': 0.2,
};

export const VALID_SQL_WORKSPACE_LAYOUT_MODES: readonly SqlWorkspaceLayoutMode[] = [
  'vertical',
  'horizontal',
  'horizontal-reversed',
] as const;

export function isSqlWorkspaceLayoutMode(value: unknown): value is SqlWorkspaceLayoutMode {
  return (
    typeof value === 'string' &&
    VALID_SQL_WORKSPACE_LAYOUT_MODES.includes(value as SqlWorkspaceLayoutMode)
  );
}

export function createDefaultPanelLayout(): PanelLayoutState {
  return {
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
 * Limita a proporção do Editor SQL (fração entre 0.2 e 0.8).
 */
export function clampEditorRatio(ratio: number): number {
  return Math.round(clamp(ratio, MIN_EDITOR_RATIO, MAX_EDITOR_RATIO) * 1000) / 1000;
}

/**
 * Retorna a proporção correspondente ao preset escolhido.
 */
export function getPresetEditorRatio(preset: LayoutPresetKey): number {
  return LAYOUT_PRESET_RATIOS[preset];
}

/**
 * Retorna o eixo (vertical ou horizontal) correspondente ao modo de layout.
 */
export function getLayoutOrientation(mode: SqlWorkspaceLayoutMode): SqlWorkspaceOrientation {
  return mode === 'vertical' ? 'vertical' : 'horizontal';
}

/**
 * Resolve o layout efetivo considerando o fallback automático (Auto-Stack) em janelas estreitas,
 * sem sobrescrever a preferência salva pelo usuário.
 */
export function resolveEffectiveWorkspaceLayout(
  preferredMode: SqlWorkspaceLayoutMode,
  workspaceWidth: number,
  minWidth = AUTO_STACK_MIN_WIDTH,
): { mode: SqlWorkspaceLayoutMode; isAutoStacked: boolean } {
  if (
    preferredMode !== 'vertical' &&
    workspaceWidth > 0 &&
    workspaceWidth < minWidth
  ) {
    return { mode: 'vertical', isAutoStacked: true };
  }
  return { mode: preferredMode, isAutoStacked: false };
}

/**
 * Obtém a proporção do Editor SQL para o modo/eixo especificado.
 */
export function getOrientationRatio(
  state: PanelLayoutState,
  mode: SqlWorkspaceLayoutMode,
): number {
  return getLayoutOrientation(mode) === 'horizontal' ? state.horizontalRatio : state.verticalRatio;
}

/**
 * Atualiza a proporção do Editor SQL apenas no eixo especificado, preservando o outro eixo.
 */
export function setOrientationRatio(
  state: PanelLayoutState,
  mode: SqlWorkspaceLayoutMode,
  ratio: number,
): PanelLayoutState {
  const clamped = clampEditorRatio(ratio);
  if (getLayoutOrientation(mode) === 'horizontal') {
    return {
      ...state,
      horizontalRatio: clamped,
      resultsMaximized: false,
      resultsCollapsed: false,
      previousHorizontalRatio: null,
    };
  }
  return {
    ...state,
    editorRatio: clamped,
    verticalRatio: clamped,
    resultsMaximized: false,
    resultsCollapsed: false,
    previousEditorRatio: null,
    previousVerticalRatio: null,
  };
}

/**
 * Aplica um preset de proporção ao estado de layout no modo/eixo especificado.
 */
export function applyLayoutPresetForMode(
  state: PanelLayoutState,
  preset: LayoutPresetKey,
  mode: SqlWorkspaceLayoutMode,
): PanelLayoutState {
  const nextRatio = clampEditorRatio(getPresetEditorRatio(preset));
  const isMaximizePreset = preset === 'results-focus';

  if (getLayoutOrientation(mode) === 'horizontal') {
    return {
      ...state,
      horizontalRatio: nextRatio,
      resultsMaximized: isMaximizePreset,
      resultsCollapsed: false,
      previousHorizontalRatio: isMaximizePreset ? state.horizontalRatio : null,
    };
  }

  return {
    ...state,
    editorRatio: nextRatio,
    verticalRatio: nextRatio,
    resultsMaximized: isMaximizePreset,
    resultsCollapsed: false,
    previousEditorRatio: isMaximizePreset ? state.verticalRatio : null,
    previousVerticalRatio: isMaximizePreset ? state.verticalRatio : null,
  };
}

/**
 * Aplica um preset de proporção ao estado de layout (retrocompatível com eixo vertical).
 */
export function applyLayoutPreset(
  state: PanelLayoutState,
  preset: LayoutPresetKey,
): PanelLayoutState {
  return applyLayoutPresetForMode(state, preset, 'vertical');
}

/**
 * Alterna entre maximizar a grade de resultados (20% editor / 80% resultados) e restaurar a proporção anterior no eixo ativo.
 */
export function toggleMaximizeResultsForMode(
  state: PanelLayoutState,
  mode: SqlWorkspaceLayoutMode,
): PanelLayoutState {
  if (getLayoutOrientation(mode) === 'horizontal') {
    if (state.resultsMaximized) {
      return {
        ...state,
        horizontalRatio: clampEditorRatio(
          state.previousHorizontalRatio ?? DEFAULT_HORIZONTAL_RATIO,
        ),
        resultsMaximized: false,
        resultsCollapsed: false,
        previousHorizontalRatio: null,
      };
    }
    return {
      ...state,
      previousHorizontalRatio: state.resultsCollapsed
        ? (state.previousHorizontalRatio ?? state.horizontalRatio)
        : state.horizontalRatio,
      horizontalRatio: MIN_EDITOR_RATIO,
      resultsMaximized: true,
      resultsCollapsed: false,
    };
  }

  if (state.resultsMaximized) {
    const restored = clampEditorRatio(
      state.previousVerticalRatio ?? state.previousEditorRatio ?? DEFAULT_EDITOR_RATIO,
    );
    return {
      ...state,
      editorRatio: restored,
      verticalRatio: restored,
      resultsMaximized: false,
      resultsCollapsed: false,
      previousEditorRatio: null,
      previousVerticalRatio: null,
    };
  }

  const savedVertical = state.resultsCollapsed
    ? (state.previousVerticalRatio ?? state.previousEditorRatio ?? state.verticalRatio)
    : state.verticalRatio;

  return {
    ...state,
    previousEditorRatio: savedVertical,
    previousVerticalRatio: savedVertical,
    editorRatio: MIN_EDITOR_RATIO,
    verticalRatio: MIN_EDITOR_RATIO,
    resultsMaximized: true,
    resultsCollapsed: false,
  };
}

/**
 * Alterna entre maximizar a grade de resultados e restaurar a proporção anterior (eixo vertical).
 */
export function toggleMaximizeResults(state: PanelLayoutState): PanelLayoutState {
  const synced: PanelLayoutState =
    state.editorRatio !== state.verticalRatio
      ? { ...state, verticalRatio: state.editorRatio }
      : state;
  return toggleMaximizeResultsForMode(synced, 'vertical');
}

/**
 * Recolhe a grade de resultados (dando 100% de espaço útil ao Editor SQL) e preserva a proporção anterior do eixo ativo.
 */
export function collapseResultsForMode(
  state: PanelLayoutState,
  mode: SqlWorkspaceLayoutMode,
): PanelLayoutState {
  if (state.resultsCollapsed) {
    return state;
  }

  if (getLayoutOrientation(mode) === 'horizontal') {
    const ratioToSave = state.resultsMaximized
      ? (state.previousHorizontalRatio ?? DEFAULT_HORIZONTAL_RATIO)
      : state.horizontalRatio;
    return {
      ...state,
      resultsCollapsed: true,
      resultsMaximized: false,
      previousHorizontalRatio: clampEditorRatio(ratioToSave),
    };
  }

  const ratioToSave = state.resultsMaximized
    ? (state.previousVerticalRatio ?? state.previousEditorRatio ?? DEFAULT_EDITOR_RATIO)
    : state.verticalRatio;
  const clamped = clampEditorRatio(ratioToSave);

  return {
    ...state,
    resultsCollapsed: true,
    resultsMaximized: false,
    previousEditorRatio: clamped,
    previousVerticalRatio: clamped,
  };
}

/**
 * Reabre a grade de resultados restaurando suavemente a proporção salva do eixo ativo.
 */
export function expandResultsForMode(
  state: PanelLayoutState,
  mode: SqlWorkspaceLayoutMode,
): PanelLayoutState {
  if (!state.resultsCollapsed) {
    return state;
  }

  if (getLayoutOrientation(mode) === 'horizontal') {
    return {
      ...state,
      horizontalRatio: clampEditorRatio(
        state.previousHorizontalRatio ?? state.horizontalRatio ?? DEFAULT_HORIZONTAL_RATIO,
      ),
      resultsCollapsed: false,
      resultsMaximized: false,
      previousHorizontalRatio: null,
    };
  }

  const restored = clampEditorRatio(
    state.previousVerticalRatio ?? state.previousEditorRatio ?? state.verticalRatio ?? DEFAULT_EDITOR_RATIO,
  );
  return {
    ...state,
    editorRatio: restored,
    verticalRatio: restored,
    resultsCollapsed: false,
    resultsMaximized: false,
    previousEditorRatio: null,
    previousVerticalRatio: null,
  };
}

/**
 * Alterna o recolhimento da grade de resultados no eixo especificado.
 */
export function toggleCollapseResultsForMode(
  state: PanelLayoutState,
  mode: SqlWorkspaceLayoutMode,
): PanelLayoutState {
  return state.resultsCollapsed
    ? expandResultsForMode(state, mode)
    : collapseResultsForMode(state, mode);
}

/**
 * Alterna a orientação entre Vertical e Horizontal (preservando a inversão caso já esteja no modo horizontal).
 */
export function toggleWorkspaceOrientation(
  currentMode: SqlWorkspaceLayoutMode,
  lastHorizontalVariant: 'horizontal' | 'horizontal-reversed' = 'horizontal',
): SqlWorkspaceLayoutMode {
  return currentMode === 'vertical' ? lastHorizontalVariant : 'vertical';
}

/**
 * Inverte os lados entre Editor | Grade e Grade | Editor quando o modo horizontal está ativo.
 */
export function invertHorizontalWorkspaceLayout(
  currentMode: SqlWorkspaceLayoutMode,
): SqlWorkspaceLayoutMode {
  if (currentMode === 'horizontal') return 'horizontal-reversed';
  if (currentMode === 'horizontal-reversed') return 'horizontal';
  return 'horizontal-reversed';
}

/**
 * Identifica o atalho de teclado para alternar orientação Editor/Grade (Ctrl+Shift+L / Cmd+Shift+L).
 * Nota: Ctrl+Alt+L permanece reservado ao Log de Transações.
 */
export function isToggleWorkspaceLayoutShortcut(event: {
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  key: string;
}): boolean {
  if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey) {
    return false;
  }
  return event.key.toLowerCase() === 'l';
}

/**
 * Identifica o atalho de teclado para limpar resultados da aba (Ctrl+Shift+K / Cmd+Shift+K).
 * Nota: Ctrl+Shift+L permanece reservado à alternância de orientação Editor/Grade (REC-032).
 */
export function isClearResultsShortcut(event: {
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  key: string;
}): boolean {
  if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey) {
    return false;
  }
  return event.key.toLowerCase() === 'k';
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
    const legacyEditorRatio =
      typeof parsed.editorRatio === 'number'
        ? clampEditorRatio(parsed.editorRatio)
        : fallback.editorRatio;
    const verticalRatio =
      typeof parsed.verticalRatio === 'number'
        ? clampEditorRatio(parsed.verticalRatio)
        : legacyEditorRatio;
    const horizontalRatio =
      typeof parsed.horizontalRatio === 'number'
        ? clampEditorRatio(parsed.horizontalRatio)
        : fallback.horizontalRatio;
    const legacyPrev =
      typeof parsed.previousEditorRatio === 'number'
        ? clampEditorRatio(parsed.previousEditorRatio)
        : null;

    return {
      sidebarWidth:
        typeof parsed.sidebarWidth === 'number'
          ? clampSidebarWidth(parsed.sidebarWidth)
          : fallback.sidebarWidth,
      explorerWidth:
        typeof parsed.explorerWidth === 'number'
          ? clampExplorerWidth(parsed.explorerWidth)
          : fallback.explorerWidth,
      editorRatio: verticalRatio,
      verticalRatio,
      horizontalRatio,
      resultsMaximized: Boolean(parsed.resultsMaximized) && !parsed.resultsCollapsed,
      resultsCollapsed: Boolean(parsed.resultsCollapsed),
      previousEditorRatio: legacyPrev,
      previousVerticalRatio:
        typeof parsed.previousVerticalRatio === 'number'
          ? clampEditorRatio(parsed.previousVerticalRatio)
          : legacyPrev,
      previousHorizontalRatio:
        typeof parsed.previousHorizontalRatio === 'number'
          ? clampEditorRatio(parsed.previousHorizontalRatio)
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
