export interface SearchableSelectOption<T extends string = string> {
  value: T;
  label: string;
  keywords?: string;
  disabled?: boolean;
}

export interface SelectTriggerRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface SelectViewportSize {
  width: number;
  height: number;
}

export interface SelectDropdownPositionConfig {
  minWidth?: number;
  maxHeight?: number;
  offset?: number;
  margin?: number;
  estimatedHeight?: number;
}

export interface SelectDropdownPosition {
  placement: 'bottom' | 'top';
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
}

/**
 * Normaliza texto para comparação de busca case-insensitive e sem acentos.
 */
export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Filtra opções do SearchableSelect por substring normalizada em label e keywords.
 */
export function filterSelectOptions<T extends string>(
  options: readonly SearchableSelectOption<T>[],
  query: string,
): SearchableSelectOption<T>[] {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) {
    return [...options];
  }

  return options.filter((option) => {
    const labelMatch = normalizeSearchText(option.label).includes(normalizedQuery);
    if (labelMatch) return true;
    return option.keywords
      ? normalizeSearchText(option.keywords).includes(normalizedQuery)
      : false;
  });
}

/**
 * Calcula posição e dimensões seguras do dropdown portalizado dentro da viewport.
 */
export function computeSelectDropdownPosition(
  triggerRect: SelectTriggerRect,
  viewport: SelectViewportSize,
  config: SelectDropdownPositionConfig = {},
): SelectDropdownPosition {
  const offset = config.offset ?? 4;
  const margin = config.margin ?? 8;
  const configuredMaxHeight = config.maxHeight ?? 260;
  const estimatedHeight = config.estimatedHeight ?? 220;

  const maxAvailableWidth = Math.max(120, viewport.width - margin * 2);
  const desiredWidth = Math.max(triggerRect.width, config.minWidth ?? 0);
  const width = Math.min(desiredWidth, maxAvailableWidth);

  const spaceBelow = Math.max(0, viewport.height - triggerRect.bottom - offset - margin);
  const spaceAbove = Math.max(0, triggerRect.top - offset - margin);

  const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
  const availableVertical = openUpward ? spaceAbove : spaceBelow;
  const maxHeight = Math.max(100, Math.min(configuredMaxHeight, availableVertical));

  const maxLeft = Math.max(margin, viewport.width - width - margin);
  const left = Math.min(Math.max(triggerRect.left, margin), maxLeft);

  if (openUpward) {
    return {
      placement: 'top',
      left,
      width,
      maxHeight,
      bottom: Math.max(margin, viewport.height - triggerRect.top + offset),
    };
  }

  return {
    placement: 'bottom',
    left,
    width,
    maxHeight,
    top: Math.max(margin, triggerRect.bottom + offset),
  };
}
