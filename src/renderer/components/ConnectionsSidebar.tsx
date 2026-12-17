import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Database,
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
import { SouthLogo } from './SouthLogo';
import { Tooltip } from './Tooltip';

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'south.sidebar.collapsed';
const NOTICE_DURATION_MS = 3500;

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
  onOpenWhatsNew?: () => void;
}

const ENGINE_BADGES: Record<DatabaseEngine, string> = {
  postgresql: 'PG',
  mysql: 'MySQL',
  mssql: 'MSSQL',
};

const ENGINE_FULL_NAMES: Record<DatabaseEngine, string> = {
  postgresql: 'PostgreSQL',
  mysql: 'MySQL / MariaDB',
  mssql: 'MSSQL',
};

const ENVIRONMENT_LABELS: Record<ConnectionEnvironment, string> = {
  development: 'Dev',
  staging: 'Homol',
  production: 'Prod',
};

const ENVIRONMENT_FULL_NAMES: Record<ConnectionEnvironment, string> = {
  development: 'Desenvolvimento',
  staging: 'Homologação',
  production: 'Produção',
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
  onOpenWhatsNew,
}: ConnectionsSidebarProps) {
  const { preference, theme, setThemePreference } = useThemeStore();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(readInitialSidebarCollapsed);
  const [isSystemMenuOpen, setIsSystemMenuOpen] = useState(false);
  const [pendingNotice, setPendingNotice] = useState<string | null>(null);

  const systemMenuRef = useRef<HTMLDivElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const toggleCollapsed = useCallback(() => {
    setIsCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
      }
      return next;
    });
  }, []);

  const showTemporaryNotice = useCallback((message: string) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setPendingNotice(message);
    noticeTimerRef.current = window.setTimeout(() => {
      setPendingNotice(null);
      noticeTimerRef.current = null;
    }, NOTICE_DURATION_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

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

  const ActiveThemeIcon =
    preference === 'clean' ? Sun : preference === 'dark' ? Moon : Clock;

  return (
    <aside
      className={`south-sidebar ${isCollapsed ? 'is-collapsed' : ''}`}
      aria-label="Navegador de conexões"
    >
      <div className="south-sidebar-header">
        {!isCollapsed && (
          <span className="south-section-title">Conexões ({connections.length})</span>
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

      {!isCollapsed && connections.length > 0 && (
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
      )}

      {isCollapsed ? (
        <div className="south-conn-rail" aria-label="Conexões cadastradas">
          {connections.map((conn) => {
            const status = statuses[conn.id] ?? 'disconnected';
            const isSelected = conn.id === selectedConnectionId;
            const tooltipContent = (
              <div className="south-tooltip-conn">
                <strong>{conn.name}</strong>
                <span>
                  {ENVIRONMENT_FULL_NAMES[conn.environment]} • {ENGINE_FULL_NAMES[conn.engine]}
                </span>
                <span>
                  {conn.host}:{conn.port}
                </span>
              </div>
            );

            return (
              <Tooltip key={conn.id} content={tooltipContent} placement="right">
                <button
                  type="button"
                  className={`south-conn-rail-item ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => onSelect(conn.id)}
                  onDoubleClick={() => {
                    if (status === 'disconnected' || status === 'error') {
                      onConnect(conn.id);
                    }
                  }}
                  aria-label={`Selecionar conexão ${conn.name}`}
                >
                  <Database size={16} />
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
        </div>
      ) : grouped.length === 0 ? (
        <div className="south-empty-card">
          <strong>Nenhum resultado</strong>
          <p>Nenhuma conexão corresponde ao filtro digitado.</p>
        </div>
      ) : (
        <div className="south-conn-list">
          {grouped.map(({ group, items }) => (
            <div key={group} className="south-conn-group">
              <div className="south-conn-group-title">{group}</div>
              {items.map((conn) => {
                const status = statuses[conn.id] ?? 'disconnected';
                const isSelected = conn.id === selectedConnectionId;
                const isConnected = status === 'connected';
                const isConnecting = status === 'connecting';

                return (
                  <div
                    key={conn.id}
                    className={`south-conn-item ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => onSelect(conn.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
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
                  </div>
                );
              })}
            </div>
          ))}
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
                  showTemporaryNotice('Em breve: Configurações do sistema');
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
                  if (onOpenWhatsNew) {
                    onOpenWhatsNew();
                  } else {
                    showTemporaryNotice('Em breve: Novidades da versão');
                  }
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

      {pendingNotice && (
        <div className="south-notice-toast" role="status" aria-live="polite">
          {pendingNotice}
        </div>
      )}
    </aside>
  );
});
