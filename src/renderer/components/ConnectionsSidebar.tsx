import { memo, useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AlignJustify,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  Copy,
  Database,
  LayoutList,
  Megaphone,
  Moon,
  Pencil,
  Plug,
  PlugZap,
  Plus,
  Search,
  Settings,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ConnectionConfig, ConnectionStatus } from '../../shared/database';
import type {
  ConnectionEnvironment,
  DatabaseEngine,
  ThemeMode,
  ThemePreference,
} from '../../shared/ipc';
import { filterConnections, groupConnections } from '../stores/useConnectionsStore';
import { useThemeStore } from '../stores/useThemeStore';
import {
  buildConnectionMonogram,
  buildConnectionTooltipData,
} from '../utils/connectionRail';
import {
  areAllGroupsCollapsed,
  ensureSelectedConnectionGroupExpanded,
  focusGroup,
  getActiveConnectionsInGroup,
  isGroupVisuallyCollapsed,
  readCollapsedGroups,
  readSidebarDensity,
  resolveConnectionGroupName,
  toggleAllGroupsCollapsed,
  toggleGroupCollapsed,
  writeCollapsedGroups,
  writeSidebarDensity,
  type SidebarDensity,
} from '../utils/sidebarGroups';
import { SouthLogo } from './SouthLogo';
import { Tooltip } from './Tooltip';

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'south.sidebar.collapsed';

interface ConnectionsSidebarProps {
  connections: ConnectionConfig[];
  statuses: Record<string, ConnectionStatus>;
  selectedConnectionId: string | null;
  searchQuery: string;
  appVersion?: string;
  onSearchChange: (query: string) => void;
  onSelect: (id: string) => void;
  onNewConnection: () => void;
  onEdit: (connection: ConnectionConfig) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onConnect: (id: string) => void;
  onDisconnect: (id: string) => void;
  onOpenSettings?: () => void;
  onOpenWhatsNew?: () => void;
  onImportConnections?: () => void;
  isCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  width?: number;
}

const ENGINE_BADGES: Record<DatabaseEngine, string> = {
  postgresql: 'PG',
  mysql: 'MySQL',
  mssql: 'MSSQL',
};

const ENVIRONMENT_LABELS: Record<ConnectionEnvironment, string> = {
  development: 'Dev',
  staging: 'Homol',
  production: 'Prod',
};

const THEME_OPTIONS: ReadonlyArray<{
  value: ThemePreference;
  label: string;
  Icon: typeof Sun;
}> = [
  { value: 'clean', label: 'Clean', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'auto', label: 'Auto', Icon: Clock },
];

export function readInitialSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage?.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true';
}

export function getNextThemePreference(current: ThemePreference): ThemePreference {
  if (current === 'clean') return 'dark';
  if (current === 'dark') return 'auto';
  return 'clean';
}

function getCompactThemeTooltip(preference: ThemePreference, effectiveTheme: ThemeMode): string {
  if (preference === 'clean') return 'Tema: Clean — clique para alternar';
  if (preference === 'dark') return 'Tema: Dark — clique para alternar';
  const resolvedLabel = effectiveTheme === 'clean' ? 'Clean' : 'Dark';
  return `Tema: Auto (${resolvedLabel}) — clique para alternar`;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tagName = target.tagName;
  return (
    tagName === 'INPUT' ||
    tagName === 'TEXTAREA' ||
    tagName === 'SELECT' ||
    target.isContentEditable
  );
}

function renderConnectionTooltip(conn: ConnectionConfig, status: ConnectionStatus) {
  const tip = buildConnectionTooltipData(conn, status);
  return (
    <div className="south-tooltip-conn">
      {tip.group && <span className="south-tooltip-conn-group">{tip.group}</span>}
      <div className="south-tooltip-conn-header">
        <strong>{tip.name}</strong>
        <span className={`south-env-tag south-env-${tip.environment}`}>
          {tip.environmentLabel}
        </span>
      </div>
      <span className="south-tooltip-conn-status">
        <span className={`south-status-dot south-status-${tip.status}`} />
        {tip.statusLabel}
      </span>
      <span>
        {tip.engineLabel} • {tip.hostPort}
      </span>
      {tip.database && <span>Banco: {tip.database}</span>}
      {tip.securityFlags.length > 0 && (
        <span className="south-tooltip-conn-security">
          {tip.securityFlags.join(' • ')}
        </span>
      )}
    </div>
  );
}

export const ConnectionsSidebar = memo(function ConnectionsSidebar({
  connections,
  statuses,
  selectedConnectionId,
  searchQuery,
  appVersion = '1.0.0',
  onSearchChange,
  onSelect,
  onNewConnection,
  onEdit,
  onDuplicate,
  onDelete,
  onConnect,
  onDisconnect,
  onOpenSettings,
  onOpenWhatsNew,
  onImportConnections,
  isCollapsed: controlledCollapsed,
  onCollapsedChange,
  width,
}: ConnectionsSidebarProps) {
  const { preference, theme, setThemePreference } = useThemeStore();
  const groupListId = useId();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [internalCollapsed, setInternalCollapsed] = useState<boolean>(readInitialSidebarCollapsed);
  const [isSystemMenuOpen, setIsSystemMenuOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>(() => readCollapsedGroups());
  const [searchCollapsedOverrides, setSearchCollapsedOverrides] = useState<string[]>([]);
  const [density, setDensity] = useState<SidebarDensity>(() => readSidebarDensity());

  const isCollapsed = controlledCollapsed ?? internalCollapsed;
  const isSearchActive = searchQuery.trim().length > 0;
  const systemMenuRef = useRef<HTMLDivElement | null>(null);
  const lastHandledSelectionRef = useRef<string | null>(null);

  const toggleCollapsed = useCallback(() => {
    const next = !isCollapsed;
    if (controlledCollapsed === undefined) {
      setInternalCollapsed(next);
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
    }
    onCollapsedChange?.(next);
  }, [isCollapsed, controlledCollapsed, onCollapsedChange]);

  useEffect(() => {
    setSearchCollapsedOverrides((prev) => (prev.length > 0 ? [] : prev));
  }, [searchQuery]);

  useEffect(() => {
    if (!selectedConnectionId) {
      lastHandledSelectionRef.current = null;
      return;
    }
    if (selectedConnectionId === lastHandledSelectionRef.current) {
      return;
    }
    const selectedConn = connections.find((c) => c.id === selectedConnectionId);
    if (!selectedConn) {
      return;
    }

    lastHandledSelectionRef.current = selectedConnectionId;
    setCollapsedGroups((prev) => {
      const next = ensureSelectedConnectionGroupExpanded(prev, connections, selectedConnectionId);
      if (next !== prev) {
        writeCollapsedGroups(next);
      }
      return next;
    });

    const selectedGroupName = resolveConnectionGroupName(selectedConn);
    setSearchCollapsedOverrides((prev) =>
      prev.includes(selectedGroupName)
        ? prev.filter((name) => name !== selectedGroupName)
        : prev,
    );
  }, [selectedConnectionId, connections]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'b'
      ) {
        if (isEditableElement(event.target)) return;
        event.preventDefault();
        toggleCollapsed();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleCollapsed]);

  useEffect(() => {
    if (!isSystemMenuOpen) return;

    const handleMouseDown = (event: MouseEvent) => {
      const menuContainer = systemMenuRef.current;
      if (menuContainer && event.target instanceof Node && !menuContainer.contains(event.target)) {
        setIsSystemMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSystemMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSystemMenuOpen]);

  const filtered = filterConnections(connections, searchQuery);
  const grouped = groupConnections(filtered);
  const visibleGroupNames = grouped.map(({ group }) => group);
  const effectiveCollapsed = isSearchActive ? searchCollapsedOverrides : collapsedGroups;
  const allVisibleCollapsed = areAllGroupsCollapsed(visibleGroupNames, effectiveCollapsed);

  const handleGroupHeaderClick = useCallback(
    (groupName: string, altKey: boolean) => {
      if (isSearchActive) {
        setSearchCollapsedOverrides((prev) =>
          altKey ? focusGroup(visibleGroupNames, groupName) : toggleGroupCollapsed(prev, groupName),
        );
        return;
      }

      setCollapsedGroups((prev) => {
        const next = altKey
          ? focusGroup(visibleGroupNames, groupName)
          : toggleGroupCollapsed(prev, groupName);
        writeCollapsedGroups(next);
        return next;
      });
    },
    [isSearchActive, visibleGroupNames],
  );

  const handleToggleAllGroups = useCallback(() => {
    if (isSearchActive) {
      setSearchCollapsedOverrides((prev) => toggleAllGroupsCollapsed(visibleGroupNames, prev));
      return;
    }

    setCollapsedGroups((prev) => {
      const next = toggleAllGroupsCollapsed(visibleGroupNames, prev);
      writeCollapsedGroups(next);
      return next;
    });
  }, [isSearchActive, visibleGroupNames]);

  const handleDensityChange = useCallback((nextDensity: SidebarDensity) => {
    setDensity(nextDensity);
    writeSidebarDensity(nextDensity);
  }, []);

  const renderConnectionActions = (
    conn: ConnectionConfig,
    isConnected: boolean,
    isConnecting: boolean,
  ) => (
    <div
      className="south-conn-actions"
      onClick={(e) => e.stopPropagation()}
    >
      {isConnected ? (
        <Tooltip content="Desconectar">
          <button
            type="button"
            className="south-icon-btn south-icon-btn-sm"
            onClick={() => onDisconnect(conn.id)}
            aria-label={`Desconectar ${conn.name}`}
          >
            <PlugZap size={13} />
          </button>
        </Tooltip>
      ) : (
        <Tooltip content="Conectar">
          <button
            type="button"
            className="south-icon-btn south-icon-btn-sm"
            onClick={() => onConnect(conn.id)}
            disabled={isConnecting}
            aria-label={`Conectar ${conn.name}`}
          >
            <Plug size={13} />
          </button>
        </Tooltip>
      )}

      <Tooltip content="Editar">
        <button
          type="button"
          className="south-icon-btn south-icon-btn-sm"
          onClick={() => onEdit(conn)}
          aria-label={`Editar ${conn.name}`}
        >
          <Pencil size={13} />
        </button>
      </Tooltip>

      <Tooltip content="Duplicar">
        <button
          type="button"
          className="south-icon-btn south-icon-btn-sm"
          onClick={() => onDuplicate(conn.id)}
          aria-label={`Duplicar ${conn.name}`}
        >
          <Copy size={13} />
        </button>
      </Tooltip>

      {confirmDeleteId === conn.id ? (
        <button
          type="button"
          className="south-btn south-btn-danger south-btn-xs"
          onClick={() => {
            onDelete(conn.id);
            setConfirmDeleteId(null);
          }}
        >
          Confirmar
        </button>
      ) : (
        <Tooltip content="Excluir">
          <button
            type="button"
            className="south-icon-btn south-icon-btn-sm"
            onClick={() => setConfirmDeleteId(conn.id)}
            aria-label={`Excluir ${conn.name}`}
          >
            <Trash2 size={13} />
          </button>
        </Tooltip>
      )}
    </div>
  );

  const ActiveThemeIcon =
    preference === 'clean' ? Sun : preference === 'dark' ? Moon : Clock;

  return (
    <aside
      className={`south-sidebar ${isCollapsed ? 'is-collapsed' : ''}`}
      style={!isCollapsed && width ? { width: `${width}px` } : undefined}
      aria-label="Navegador de conexões"
    >
      <div className="south-sidebar-header">
        {!isCollapsed && (
          <span className="south-section-title">Conexões ({connections.length})</span>
        )}
        <div className="south-sidebar-header-actions">
          {!isCollapsed && onImportConnections && (
            <Tooltip content="Importar conexões" placement="top">
              <button
                type="button"
                className="south-icon-btn"
                onClick={onImportConnections}
                aria-label="Importar conexões"
              >
                <Upload size={14} />
              </button>
            </Tooltip>
          )}
          {!isCollapsed && visibleGroupNames.length >= 2 && (
            <Tooltip
              content={
                allVisibleCollapsed ? 'Expandir todos os grupos' : 'Recolher todos os grupos'
              }
              placement="top"
            >
              <button
                type="button"
                className="south-icon-btn"
                onClick={handleToggleAllGroups}
                aria-label={
                  allVisibleCollapsed ? 'Expandir todos os grupos' : 'Recolher todos os grupos'
                }
              >
                {allVisibleCollapsed ? <ChevronsUpDown size={14} /> : <ChevronsDownUp size={14} />}
              </button>
            </Tooltip>
          )}
          <Tooltip content="Nova conexão" placement={isCollapsed ? 'right' : 'top'}>
            <button
              type="button"
              className="south-icon-btn"
              onClick={onNewConnection}
              aria-label="Criar nova conexão"
            >
              <Plus size={15} />
            </button>
          </Tooltip>
        </div>
      </div>

      {!isCollapsed && connections.length > 0 && (
        <div className="south-sidebar-controls">
          <div className="south-search-box">
            <Search size={14} className="south-search-icon" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filtrar conexões..."
              aria-label="Filtrar conexões"
            />
          </div>

          <div
            className="south-density-segmented"
            role="group"
            aria-label="Densidade da lista de conexões"
          >
            <Tooltip content="Visualização normal com detalhes e ações visíveis" placement="top">
              <button
                type="button"
                className={`south-density-seg-btn ${density === 'normal' ? 'is-active' : ''}`}
                onClick={() => handleDensityChange('normal')}
                aria-pressed={density === 'normal'}
              >
                <LayoutList size={12} />
                <span>Normal</span>
              </button>
            </Tooltip>
            <Tooltip
              content="Visualização compacta em uma linha com detalhes ao passar o mouse"
              placement="top"
            >
              <button
                type="button"
                className={`south-density-seg-btn ${density === 'compact' ? 'is-active' : ''}`}
                onClick={() => handleDensityChange('compact')}
                aria-pressed={density === 'compact'}
              >
                <AlignJustify size={12} />
                <span>Compacto</span>
              </button>
            </Tooltip>
          </div>
        </div>
      )}

      {isCollapsed ? (
        <div className="south-conn-rail" aria-label="Conexões cadastradas">
          {groupConnections(connections).flatMap(({ items }) => items).map((conn) => {
            const status = statuses[conn.id] ?? 'disconnected';
            const isSelected = conn.id === selectedConnectionId;
            const monogram = buildConnectionMonogram(conn.name, conn.group);
            const tip = buildConnectionTooltipData(conn, status);

            return (
              <Tooltip
                key={conn.id}
                content={renderConnectionTooltip(conn, status)}
                placement="right"
              >
                <button
                  type="button"
                  className={`south-conn-rail-item south-conn-rail-env-${conn.environment} ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => onSelect(conn.id)}
                  onDoubleClick={() => {
                    if (status === 'disconnected' || status === 'error') {
                      onConnect(conn.id);
                    }
                  }}
                  aria-label={`Selecionar conexão ${conn.name} (${tip.environmentLabel})`}
                >
                  <span className="south-conn-rail-monogram" aria-hidden="true">
                    {monogram}
                  </span>
                  <span className={`south-status-dot south-status-${status} south-conn-rail-dot`} />
                </button>
              </Tooltip>
            );
          })}
        </div>
      ) : connections.length === 0 ? (
        <div className="south-empty-card">
          <strong>Nenhuma conexão cadastrada</strong>
          <p>
            Cadastre sua primeira conexão de banco de dados para explorar schemas, tabelas e
            executar consultas SQL.
          </p>
          <button
            type="button"
            className="south-btn south-btn-primary south-btn-compact"
            onClick={onNewConnection}
          >
            <Plus size={14} />
            <span>Adicionar Conexão</span>
          </button>
          {onImportConnections && (
            <button
              type="button"
              className="south-btn south-btn-compact"
              onClick={onImportConnections}
            >
              <Upload size={14} />
              <span>Importar conexões</span>
            </button>
          )}
        </div>
      ) : grouped.length === 0 ? (
        <div className="south-empty-card">
          <strong>Nenhum resultado</strong>
          <p>Nenhuma conexão corresponde ao filtro digitado.</p>
        </div>
      ) : (
        <div className={`south-conn-list ${density === 'compact' ? 'is-compact' : ''}`}>
          {grouped.map(({ group, items }, groupIndex) => {
            const isGroupCollapsed = isGroupVisuallyCollapsed(
              group,
              collapsedGroups,
              isSearchActive,
              searchCollapsedOverrides,
            );
            const activeConnections = getActiveConnectionsInGroup(items, statuses);
            const groupPanelId = `${groupListId}-panel-${groupIndex}`;
            const activeCountLabel =
              activeConnections.length === 1
                ? '1 conexão ativa'
                : `${activeConnections.length} conexões ativas`;

            return (
              <div
                key={group}
                className={`south-conn-group ${isGroupCollapsed ? 'is-collapsed' : ''}`}
              >
                <div className="south-conn-group-header">
                  <Tooltip
                    content={
                      isGroupCollapsed
                        ? 'Expandir grupo • Alt+Clique para focar apenas neste grupo'
                        : 'Recolher grupo • Alt+Clique para focar apenas neste grupo'
                    }
                    placement="top"
                  >
                    <button
                      type="button"
                      className="south-conn-group-toggle"
                      aria-expanded={!isGroupCollapsed}
                      aria-controls={groupPanelId}
                      onClick={(event) => handleGroupHeaderClick(group, event.altKey)}
                    >
                      <ChevronDown
                        size={13}
                        className="south-conn-group-chevron"
                        aria-hidden="true"
                      />
                      <span className="south-conn-group-name">{group}</span>
                      <span className="south-conn-group-count">{items.length}</span>
                    </button>
                  </Tooltip>

                  {isGroupCollapsed && activeConnections.length > 0 && (
                    <Tooltip
                      placement="right"
                      content={
                        <div className="south-tooltip-conn">
                          <strong>{activeCountLabel}</strong>
                          <div className="south-tooltip-active-list">
                            {activeConnections.map((activeConn) => (
                              <span key={activeConn.id} className="south-tooltip-active-item">
                                <span
                                  className="south-status-dot south-status-connected"
                                  aria-hidden="true"
                                />
                                <span>{activeConn.name}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      }
                    >
                      <span
                        className="south-conn-group-active-badge"
                        tabIndex={0}
                        role="status"
                        aria-label={`${activeCountLabel} no grupo ${group}`}
                      >
                        <span
                          className="south-status-dot south-status-connected"
                          aria-hidden="true"
                        />
                        <span>{activeConnections.length}</span>
                      </span>
                    </Tooltip>
                  )}
                </div>

                <div
                  id={groupPanelId}
                  className="south-conn-group-collapse"
                  aria-hidden={isGroupCollapsed}
                >
                  <div className="south-conn-group-items">
                    {items.map((conn) => {
                      const status = statuses[conn.id] ?? 'disconnected';
                      const isSelected = conn.id === selectedConnectionId;
                      const isConnected = status === 'connected';
                      const isConnecting = status === 'connecting';

                      if (density === 'compact') {
                        return (
                          <div
                            key={conn.id}
                            className={`south-conn-item is-compact ${isSelected ? 'is-selected' : ''} ${confirmDeleteId === conn.id ? 'has-confirm-delete' : ''}`}
                            onClick={() => onSelect(conn.id)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.target !== e.currentTarget) return;
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onSelect(conn.id);
                              }
                            }}
                          >
                            <Tooltip
                              content={renderConnectionTooltip(conn, status)}
                              placement="right"
                            >
                              <div className="south-conn-compact-main">
                                <span className={`south-status-dot south-status-${status}`} />
                                <span className="south-conn-name">{conn.name}</span>
                                <span className={`south-env-tag south-env-${conn.environment}`}>
                                  {ENVIRONMENT_LABELS[conn.environment]}
                                </span>
                              </div>
                            </Tooltip>

                            {renderConnectionActions(conn, isConnected, isConnecting)}
                          </div>
                        );
                      }

                      return (
                        <div
                          key={conn.id}
                          className={`south-conn-item ${isSelected ? 'is-selected' : ''}`}
                          onClick={() => onSelect(conn.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.target !== e.currentTarget) return;
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelect(conn.id);
                            }
                          }}
                        >
                          <div className="south-conn-item-top">
                            <div className="south-conn-item-title">
                              <Tooltip
                                content={
                                  isConnected
                                    ? 'Conectado'
                                    : isConnecting
                                      ? 'Conectando...'
                                      : status === 'error'
                                        ? 'Erro ao conectar'
                                        : 'Desconectado'
                                }
                              >
                                <span className={`south-status-dot south-status-${status}`} />
                              </Tooltip>
                              <Database size={14} />
                              <span className="south-conn-name">{conn.name}</span>
                            </div>

                            <span className={`south-env-tag south-env-${conn.environment}`}>
                              {ENVIRONMENT_LABELS[conn.environment]}
                            </span>
                          </div>

                          <div className="south-conn-item-meta">
                            <span className="south-engine-pill">{ENGINE_BADGES[conn.engine]}</span>
                            <span className="south-conn-host">
                              {conn.host}:{conn.port}
                            </span>
                          </div>

                          {renderConnectionActions(conn, isConnected, isConnecting)}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="south-sidebar-footer">
        {isCollapsed ? (
          <Tooltip content={getCompactThemeTooltip(preference, theme)} placement="right">
            <button
              type="button"
              className="south-theme-compact-btn"
              onClick={() => setThemePreference(getNextThemePreference(preference))}
              aria-label="Alternar modo de tema"
            >
              <ActiveThemeIcon size={15} />
            </button>
          </Tooltip>
        ) : (
          <div className="south-theme-segmented" role="group" aria-label="Tema da interface">
            {THEME_OPTIONS.map(({ value, label, Icon }) => {
              const isActive = preference === value;
              const buttonEl = (
                <button
                  key={value}
                  type="button"
                  className={`south-theme-seg-btn ${isActive ? 'is-active' : ''}`}
                  onClick={() => setThemePreference(value)}
                  aria-pressed={isActive}
                >
                  <Icon size={13} />
                  <span>{label}</span>
                </button>
              );

              if (value === 'auto') {
                return (
                  <Tooltip
                    key={value}
                    content="Alterna automaticamente: Clean (08h–18h) e Dark (18h–08h)"
                    placement="top"
                  >
                    {buttonEl}
                  </Tooltip>
                );
              }

              return buttonEl;
            })}
          </div>
        )}

        <div className="south-sidebar-system-menu" ref={systemMenuRef}>
          {isSystemMenuOpen && (
            <div className="south-sidebar-dropdown" role="menu" aria-label="Menu do sistema">
              <button
                type="button"
                role="menuitem"
                className="south-sidebar-dropdown-item"
                onClick={() => {
                  setIsSystemMenuOpen(false);
                  onOpenSettings?.();
                }}
              >
                <Settings size={14} />
                <span>Configurações</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="south-sidebar-dropdown-item"
                onClick={() => {
                  setIsSystemMenuOpen(false);
                  onOpenWhatsNew?.();
                }}
              >
                <Megaphone size={14} />
                <span>Novidades da Versão</span>
              </button>
            </div>
          )}

          {isCollapsed ? (
            <Tooltip content={`South v${appVersion} — Menu do sistema`} placement="right">
              <button
                type="button"
                className={`south-sidebar-brand-btn ${isSystemMenuOpen ? 'is-open' : ''}`}
                onClick={() => setIsSystemMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={isSystemMenuOpen}
                aria-label={`South v${appVersion} — Menu do sistema`}
              >
                <SouthLogo size={18} />
              </button>
            </Tooltip>
          ) : (
            <button
              type="button"
              className={`south-sidebar-brand-btn ${isSystemMenuOpen ? 'is-open' : ''}`}
              onClick={() => setIsSystemMenuOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={isSystemMenuOpen}
            >
              <span className="south-sidebar-brand-info">
                <SouthLogo size={18} />
                <span>South v{appVersion}</span>
              </span>
              <ChevronUp size={14} className="south-sidebar-brand-chevron" />
            </button>
          )}
        </div>

        <Tooltip
          content={
            isCollapsed
              ? 'Expandir menu lateral (Ctrl+B)'
              : 'Recolher menu lateral (Ctrl+B)'
          }
          placement={isCollapsed ? 'right' : 'top'}
        >
          <button
            type="button"
            className="south-sidebar-collapse-btn"
            onClick={toggleCollapsed}
            aria-label={isCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
          >
            {isCollapsed ? (
              <ChevronRight size={15} />
            ) : (
              <>
                <ChevronLeft size={15} />
                <span>Recolher</span>
              </>
            )}
          </button>
        </Tooltip>
      </div>
    </aside>
  );
});
