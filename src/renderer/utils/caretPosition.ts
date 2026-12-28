export interface CaretCoordinates {
  /** Posição vertical do topo da linha do cursor em relação ao elemento âncora (em px) */
  top: number;
  /** Posição horizontal do cursor em relação ao elemento âncora (em px) */
  left: number;
  /** Altura estimada da linha de código atual (em px) */
  lineHeight: number;
}

export interface AutocompletePopupLayoutInput {
  caret: CaretCoordinates;
  viewport: { width: number; height: number };
  popup: { width: number; height: number };
  gap?: number;
  padding?: number;
}

export interface AutocompletePopupPosition {
  top: number;
  left: number;
  placement: 'bottom' | 'top';
  maxHeight: number;
}

const MIRROR_STYLE_PROPS: readonly string[] = [
  'direction',
  'box-sizing',
  'width',
  'overflow-x',
  'overflow-y',
  'border-top-width',
  'border-right-width',
  'border-bottom-width',
  'border-left-width',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'font-style',
  'font-variant',
  'font-weight',
  'font-stretch',
  'font-size',
  'font-family',
  'line-height',
  'text-align',
  'text-transform',
  'text-indent',
  'text-decoration',
  'letter-spacing',
  'word-spacing',
  'tab-size',
  'white-space',
  'word-wrap',
  'overflow-wrap',
];

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * Calcula a posição `(top, left)` ideal do menu de autocomplete junto ao cursor,
 * aplicando inversão automática (*flip*) para cima e ajuste horizontal próximo às bordas.
 */
export function computeAutocompletePopupPosition(
  input: AutocompletePopupLayoutInput,
): AutocompletePopupPosition {
  const { caret, viewport, popup, gap = 4, padding = 10 } = input;
  const availableBelow = viewport.height - (caret.top + caret.lineHeight + gap) - padding;
  const availableAbove = caret.top - gap - padding;

  const fitsBelow = availableBelow >= popup.height;
  const fitsAbove = availableAbove >= popup.height;

  let placement: 'bottom' | 'top' = 'bottom';
  if (!fitsBelow && (fitsAbove || availableAbove > availableBelow)) {
    placement = 'top';
  }

  const maxHeight = Math.max(
    110,
    Math.min(popup.height, placement === 'bottom' ? availableBelow : availableAbove),
  );
  const effectiveHeight = Math.min(popup.height, maxHeight);

  const rawTop =
    placement === 'bottom'
      ? caret.top + caret.lineHeight + gap
      : caret.top - effectiveHeight - gap;

  const top = clamp(rawTop, padding, viewport.height - effectiveHeight - padding);
  const left = clamp(caret.left, padding, viewport.width - popup.width - padding);

  return {
    top: Math.round(top),
    left: Math.round(left),
    placement,
    maxHeight: Math.round(maxHeight),
  };
}

/**
 * Mede as coordenadas exatas `(top, left, lineHeight)` do cursor de um `<textarea>` na viewport,
 * utilizando um elemento espelho fora da tela que replica fonte, padding, quebra de linha e rolagem.
 */
export function measureTextareaCaretViewport(
  textarea: HTMLTextAreaElement,
  position: number,
): CaretCoordinates {
  const rect = textarea.getBoundingClientRect();
  const clampedPos = Math.max(0, Math.min(position, textarea.value.length));
  const computed = window.getComputedStyle(textarea);

  const parsedFontSize = Number.parseFloat(computed.fontSize) || 13;
  const parsedLineHeight = Number.parseFloat(computed.lineHeight) || parsedFontSize * 1.6;

  if (typeof document === 'undefined' || !document.body) {
    const before = textarea.value.slice(0, clampedPos);
    const lines = before.split('\n');
    const lineIdx = lines.length - 1;
    const colIdx = lines[lineIdx]?.length ?? 0;
    const charWidth = parsedFontSize * 0.6;
    const padTop = Number.parseFloat(computed.paddingTop) || 12;
    const padLeft = Number.parseFloat(computed.paddingLeft) || 12;
    return {
      top: rect.top + padTop + lineIdx * parsedLineHeight - textarea.scrollTop,
      left: rect.left + padLeft + colIdx * charWidth - textarea.scrollLeft,
      lineHeight: parsedLineHeight,
    };
  }

  const mirror = document.createElement('div');
  mirror.setAttribute('aria-hidden', 'true');
  const style = mirror.style;
  style.position = 'fixed';
  style.top = '-9999px';
  style.left = '-9999px';
  style.visibility = 'hidden';
  style.pointerEvents = 'none';

  for (const prop of MIRROR_STYLE_PROPS) {
    const cssVal = computed.getPropertyValue(prop);
    if (cssVal) {
      style.setProperty(prop, cssVal);
    }
  }
  style.width = `${textarea.clientWidth}px`;
  style.whiteSpace = 'pre-wrap';
  style.wordWrap = 'break-word';
  style.overflowWrap = 'break-word';

  const beforeText = textarea.value.slice(0, clampedPos);
  mirror.textContent = beforeText;

  const marker = document.createElement('span');
  marker.textContent = textarea.value.slice(clampedPos, clampedPos + 1) || '\u200b';
  mirror.appendChild(marker);

  document.body.appendChild(mirror);
  try {
    const markerTop = marker.offsetTop;
    const markerLeft = marker.offsetLeft;
    const markerHeight = marker.offsetHeight || parsedLineHeight;

    return {
      top: rect.top + markerTop - textarea.scrollTop,
      left: rect.left + markerLeft - textarea.scrollLeft,
      lineHeight: markerHeight,
    };
  } finally {
    document.body.removeChild(mirror);
  }
}

export interface LocalCaretMetrics extends CaretCoordinates {
  /** Largura estimada de um caractere monoespaçado no editor (em px) */
  charWidth: number;
}

/**
 * Mede coordenadas `(top, left, lineHeight, charWidth)` do cursor relativas ao container do `<textarea>`.
 */
export function measureTextareaCaretLocal(
  textarea: HTMLTextAreaElement,
  position: number,
): LocalCaretMetrics {
  const clampedPos = Math.max(0, Math.min(position, textarea.value.length));
  const computed = window.getComputedStyle(textarea);

  const parsedFontSize = Number.parseFloat(computed.fontSize) || 13;
  const parsedLineHeight = Number.parseFloat(computed.lineHeight) || parsedFontSize * 1.6;
  const fallbackCharWidth = parsedFontSize * 0.6;

  if (typeof document === 'undefined' || !document.body) {
    const before = textarea.value.slice(0, clampedPos);
    const lines = before.split('\n');
    const lineIdx = lines.length - 1;
    const colIdx = lines[lineIdx]?.length ?? 0;
    const padTop = Number.parseFloat(computed.paddingTop) || 12;
    const padLeft = Number.parseFloat(computed.paddingLeft) || 12;
    return {
      top: padTop + lineIdx * parsedLineHeight - textarea.scrollTop,
      left: padLeft + colIdx * fallbackCharWidth - textarea.scrollLeft,
      lineHeight: parsedLineHeight,
      charWidth: fallbackCharWidth,
    };
  }

  const mirror = document.createElement('div');
  mirror.setAttribute('aria-hidden', 'true');
  const style = mirror.style;
  style.position = 'fixed';
  style.top = '-9999px';
  style.left = '-9999px';
  style.visibility = 'hidden';
  style.pointerEvents = 'none';

  for (const prop of MIRROR_STYLE_PROPS) {
    const cssVal = computed.getPropertyValue(prop);
    if (cssVal) {
      style.setProperty(prop, cssVal);
    }
  }
  style.width = `${textarea.clientWidth}px`;
  style.whiteSpace = 'pre-wrap';
  style.wordWrap = 'break-word';
  style.overflowWrap = 'break-word';

  const beforeText = textarea.value.slice(0, clampedPos);
  mirror.textContent = beforeText;

  const marker = document.createElement('span');
  const charAtPos = textarea.value.slice(clampedPos, clampedPos + 1);
  marker.textContent = charAtPos && charAtPos !== '\n' ? charAtPos : '\u200b';
  mirror.appendChild(marker);

  const measureProbe = document.createElement('span');
  measureProbe.textContent = '0';
  measureProbe.style.display = 'inline-block';
  mirror.appendChild(measureProbe);

  document.body.appendChild(mirror);
  try {
    const markerTop = marker.offsetTop;
    const markerLeft = marker.offsetLeft;
    const markerHeight = marker.offsetHeight || parsedLineHeight;
    const probedWidth = measureProbe.getBoundingClientRect().width;
    const markerWidth =
      charAtPos && charAtPos !== '\n' ? marker.getBoundingClientRect().width : 0;
    const charWidth = markerWidth > 0 ? markerWidth : probedWidth > 0 ? probedWidth : fallbackCharWidth;

    return {
      top: markerTop - textarea.scrollTop,
      left: markerLeft - textarea.scrollLeft,
      lineHeight: markerHeight,
      charWidth,
    };
  } finally {
    document.body.removeChild(mirror);
  }
}
