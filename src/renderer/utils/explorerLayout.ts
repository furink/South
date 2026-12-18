export const EXPLORER_COLLAPSED_STORAGE_KEY = 'south.explorer.collapsed';

/**
 * Lê o estado inicial de visibilidade do painel Explorador de Objetos no localStorage.
 */
export function readInitialExplorerCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage?.getItem(EXPLORER_COLLAPSED_STORAGE_KEY) === 'true';
}

/**
 * Persiste o estado de visibilidade do painel Explorador de Objetos no localStorage.
 */
export function writeExplorerCollapsed(collapsed: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.setItem(EXPLORER_COLLAPSED_STORAGE_KEY, String(collapsed));
}

/**
 * Verifica se o alvo do evento de teclado é um campo editável que deve ignorar atalhos globais.
 */
export function isEditableShortcutTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const candidate = target as { tagName?: unknown; isContentEditable?: unknown };
  const tagName = typeof candidate.tagName === 'string' ? candidate.tagName.toUpperCase() : '';
  return (
    tagName === 'INPUT' ||
    tagName === 'TEXTAREA' ||
    tagName === 'SELECT' ||
    candidate.isContentEditable === true
  );
}

/**
 * Identifica o atalho Ctrl+Shift+O / Cmd+Shift+O fora de campos editáveis.
 */
export function isToggleExplorerShortcut(
  event: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey' | 'key' | 'target'>,
): boolean {
  if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey) {
    return false;
  }
  if (event.key.toLowerCase() !== 'o') {
    return false;
  }
  return !isEditableShortcutTarget(event.target);
}
