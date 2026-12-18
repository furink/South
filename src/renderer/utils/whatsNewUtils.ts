import type { ItemRelease, TipoItemRelease, VersaoRelease } from '../../shared/releases';

export const WHATS_NEW_STORAGE_KEY = 'south.last_seen_version';

export type FiltroCategoriaRelease = 'todos' | TipoItemRelease;

export interface ReleaseCategoryCounts {
  todos: number;
  recurso: number;
  melhoria: number;
  correcao: number;
}

/**
 * Lê a última versão visualizada pelo usuário no armazenamento local.
 */
export function readLastSeenVersion(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  const value = window.localStorage.getItem(WHATS_NEW_STORAGE_KEY);
  return value && value.trim() ? value.trim() : null;
}

/**
 * Persiste a última versão visualizada pelo usuário no armazenamento local.
 */
export function writeLastSeenVersion(version: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.setItem(WHATS_NEW_STORAGE_KEY, version);
}

/**
 * Indica se o Modal de Novidades deve abrir automaticamente na inicialização.
 */
export function shouldAutoOpenWhatsNew(
  lastSeen: string | null,
  currentVersion: string,
): boolean {
  if (!lastSeen || !lastSeen.trim()) return true;
  return lastSeen.trim() !== currentVersion;
}

/**
 * Conta os itens de uma release agrupados por categoria.
 */
export function countReleaseItemsByCategory(
  itens: readonly ItemRelease[],
): ReleaseCategoryCounts {
  const counts: ReleaseCategoryCounts = {
    todos: itens.length,
    recurso: 0,
    melhoria: 0,
    correcao: 0,
  };

  for (const item of itens) {
    counts[item.tipo] += 1;
  }

  return counts;
}

/**
 * Filtra os itens de uma release pela categoria selecionada.
 */
export function filterReleaseItems(
  itens: readonly ItemRelease[],
  filtro: FiltroCategoriaRelease,
): ItemRelease[] {
  if (filtro === 'todos') return [...itens];
  return itens.filter((item) => item.tipo === filtro);
}

/**
 * Resolve qual versão deve iniciar selecionada ao abrir o modal.
 */
export function resolveInitialReleaseVersion(
  releases: readonly VersaoRelease[],
  initialVersion: string | undefined,
  currentVersion: string,
): string {
  if (initialVersion && releases.some((rel) => rel.versao === initialVersion)) {
    return initialVersion;
  }
  if (releases.some((rel) => rel.versao === currentVersion)) {
    return currentVersion;
  }
  return releases[0]?.versao ?? currentVersion;
}
