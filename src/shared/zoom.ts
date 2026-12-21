/**
 * Constantes e funções puras de cálculo e normalização de zoom global
 * e tamanho da fonte do Editor SQL (compartilhadas entre main e renderer).
 */

export const ZOOM_FACTOR_MIN = 0.75;
export const ZOOM_FACTOR_MAX = 1.5;
export const ZOOM_FACTOR_DEFAULT = 1.0;
export const ZOOM_FACTOR_STEP = 0.1;

export const EDITOR_FONT_SIZE_DEFAULT_MIN = 11;
export const EDITOR_FONT_SIZE_DEFAULT_MAX = 20;

export type ZoomDirection = 'in' | 'out';
export type ZoomShortcutAction = 'in' | 'out' | 'reset';

const MIN_PERCENT = Math.round(ZOOM_FACTOR_MIN * 100);
const MAX_PERCENT = Math.round(ZOOM_FACTOR_MAX * 100);
const STEP_PERCENT = Math.round(ZOOM_FACTOR_STEP * 100);

/**
 * Limita e arredonda um fator de zoom à faixa segura [0.75, 1.50] com 2 casas decimais.
 */
export function clampZoomFactor(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return ZOOM_FACTOR_DEFAULT;
  }
  const percent = Math.round(value * 100);
  const clamped = Math.max(MIN_PERCENT, Math.min(MAX_PERCENT, percent));
  return clamped / 100;
}

/**
 * Avança ou recua o fator de zoom em passos de 10% usando aritmética inteira
 * para evitar deriva de ponto flutuante.
 */
export function stepZoomFactor(current: number, direction: ZoomDirection): number {
  const normalized = clampZoomFactor(current);
  const currentPercent = Math.round(normalized * 100);
  const delta = direction === 'in' ? STEP_PERCENT : -STEP_PERCENT;
  return clampZoomFactor((currentPercent + delta) / 100);
}

/**
 * Formata um fator de zoom como percentual legível (ex.: 1.1 → "110%").
 */
export function formatZoomPercent(factor: number): string {
  return `${Math.round(clampZoomFactor(factor) * 100)}%`;
}

/**
 * Calcula o próximo tamanho de fonte do Editor SQL a partir do evento de rolagem
 * (`deltaY < 0` aumenta, `deltaY > 0` diminui, `deltaY === 0` mantém).
 */
export function computeNextEditorFontSize(
  current: number,
  deltaY: number,
  min = EDITOR_FONT_SIZE_DEFAULT_MIN,
  max = EDITOR_FONT_SIZE_DEFAULT_MAX,
): number {
  const safeCurrent = Number.isFinite(current) ? Math.round(current) : 13;
  const clampedCurrent = Math.max(min, Math.min(max, safeCurrent));
  if (!Number.isFinite(deltaY) || deltaY === 0) {
    return clampedCurrent;
  }
  const delta = deltaY < 0 ? 1 : -1;
  return Math.max(min, Math.min(max, clampedCurrent + delta));
}

/**
 * Identifica se um evento de teclado corresponde a um atalho de zoom global do South.
 */
export function resolveZoomShortcutAction(event: {
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  key: string;
  code: string;
}): ZoomShortcutAction | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) {
    return null;
  }

  if (event.key === '+' || event.key === '=' || event.code === 'NumpadAdd') {
    return 'in';
  }
  if (event.key === '-' || event.key === '_' || event.code === 'NumpadSubtract') {
    return 'out';
  }
  if (event.key === '0' || event.code === 'Numpad0') {
    return 'reset';
  }

  return null;
}
