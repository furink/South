import type { ConnectionConfig, ConnectionStatus } from '../../shared/database';

export const SIDEBAR_COLLAPSED_GROUPS_STORAGE_KEY = 'south.sidebar.collapsedGroups';
export const SIDEBAR_DENSITY_STORAGE_KEY = 'south.sidebar.density';

export type SidebarDensity = 'normal' | 'compact';

type StorageReader = Pick<Storage, 'getItem'> | null | undefined;
type StorageWriter = Pick<Storage, 'setItem'> | null | undefined;

function getDefaultStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function normalizeGroupList(groups: readonly unknown[]): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();

  for (const item of groups) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    unique.push(trimmed);
  }

  return unique;
}

/**
 * Lê a lista de grupos recolhidos do armazenamento local com proteção contra dados corrompidos.
 */
export function readCollapsedGroups(storage: StorageReader = getDefaultStorage()): string[] {
  if (!storage) return [];

  try {
    const raw = storage.getItem(SIDEBAR_COLLAPSED_GROUPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeGroupList(parsed);
  } catch {
    return [];
  }
}

/**
 * Persiste a lista normalizada e deduplicada de grupos recolhidos no armazenamento local.
 */
export function writeCollapsedGroups(
  collapsedGroups: readonly string[],
  storage: StorageWriter = getDefaultStorage(),
): void {
  if (!storage) return;

  try {
    const normalized = normalizeGroupList(collapsedGroups);
    storage.setItem(SIDEBAR_COLLAPSED_GROUPS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Falhas de cota ou bloqueio de armazenamento não devem interromper a navegação.
  }
}

/**
 * Lê a preferência de densidade dos cards de conexão na barra lateral.
 */
export function readSidebarDensity(storage: StorageReader = getDefaultStorage()): SidebarDensity {
  if (!storage) return 'normal';

  try {
    const raw = storage.getItem(SIDEBAR_DENSITY_STORAGE_KEY);
    return raw === 'compact' ? 'compact' : 'normal';
  } catch {
    return 'normal';
  }
}

/**
 * Persiste a preferência de densidade (normal ou compacta) dos cards de conexão.
 */
export function writeSidebarDensity(
  density: SidebarDensity,
  storage: StorageWriter = getDefaultStorage(),
): void {
  if (!storage) return;

  try {
    storage.setItem(SIDEBAR_DENSITY_STORAGE_KEY, density === 'compact' ? 'compact' : 'normal');
  } catch {
    // Falhas de cota ou bloqueio de armazenamento não devem interromper a navegação.
  }
}

/**
 * Resolve o nome de exibição do grupo de uma conexão seguindo o mesmo critério da listagem.
 */
export function resolveConnectionGroupName(connection: Pick<ConnectionConfig, 'group'>): string {
  return connection.group?.trim() || 'Geral';
}

/**
 * Alterna o estado recolhido/expandido de um único grupo sem mutar o array de entrada.
 */
export function toggleGroupCollapsed(
  collapsedGroups: readonly string[],
  groupName: string,
): string[] {
  const normalized = normalizeGroupList(collapsedGroups);
  const target = groupName.trim();
  if (!target) return normalized;

  if (normalized.includes(target)) {
    return normalized.filter((name) => name !== target);
  }
  return [...normalized, target];
}

/**
 * Modo "Foco de Grupo" (Alt+Clique): recolhe todos os grupos conhecidos exceto o grupo alvo.
 */
export function focusGroup(allGroupNames: readonly string[], targetGroup: string): string[] {
  const target = targetGroup.trim();
  return normalizeGroupList(allGroupNames).filter((name) => name !== target);
}

/**
 * Indica se todos os grupos atualmente visíveis estão recolhidos.
 */
export function areAllGroupsCollapsed(
  visibleGroupNames: readonly string[],
  collapsedGroups: readonly string[],
): boolean {
  const visible = normalizeGroupList(visibleGroupNames);
  if (visible.length === 0) return false;
  const collapsedSet = new Set(normalizeGroupList(collapsedGroups));
  return visible.every((name) => collapsedSet.has(name));
}

/**
 * Alterna todos os grupos visíveis: expande todos se já estiverem recolhidos; caso contrário, recolhe todos.
 */
export function toggleAllGroupsCollapsed(
  visibleGroupNames: readonly string[],
  collapsedGroups: readonly string[],
): string[] {
  const visible = normalizeGroupList(visibleGroupNames);
  const collapsed = normalizeGroupList(collapsedGroups);
  if (visible.length === 0) return collapsed;

  if (areAllGroupsCollapsed(visible, collapsed)) {
    const visibleSet = new Set(visible);
    return collapsed.filter((name) => !visibleSet.has(name));
  }

  return normalizeGroupList([...collapsed, ...visible]);
}

/**
 * Determina se um grupo deve aparecer visualmente recolhido, expandindo automaticamente durante busca ativa
 * sem sobrescrever o estado persistido pelo usuário.
 */
export function isGroupVisuallyCollapsed(
  groupName: string,
  persistedCollapsed: readonly string[],
  isSearchActive: boolean,
  searchCollapsedOverrides: readonly string[] = [],
): boolean {
  const target = groupName.trim();
  if (!target) return false;
  if (isSearchActive) {
    return searchCollapsedOverrides.includes(target);
  }
  return persistedCollapsed.includes(target);
}

/**
 * Garante que o grupo da conexão selecionada esteja expandido.
 * Retorna a mesma referência do array quando nenhuma mudança é necessária.
 */
export function ensureSelectedConnectionGroupExpanded(
  collapsedGroups: readonly string[],
  connections: readonly ConnectionConfig[],
  selectedConnectionId: string | null,
): string[] {
  if (!selectedConnectionId || collapsedGroups.length === 0) {
    return collapsedGroups as string[];
  }

  const selected = connections.find((conn) => conn.id === selectedConnectionId);
  if (!selected) {
    return collapsedGroups as string[];
  }

  const groupName = resolveConnectionGroupName(selected);
  if (!collapsedGroups.includes(groupName)) {
    return collapsedGroups as string[];
  }

  return collapsedGroups.filter((name) => name !== groupName);
}

/**
 * Retorna apenas as conexões com sessão ativa (conectadas) dentro de um grupo.
 */
export function getActiveConnectionsInGroup(
  items: readonly ConnectionConfig[],
  statuses: Record<string, ConnectionStatus>,
): ConnectionConfig[] {
  return items.filter((conn) => statuses[conn.id] === 'connected');
}
