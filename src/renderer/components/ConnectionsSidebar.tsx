import { memo, useState } from 'react';
import {
  Copy,
  Database,
  Pencil,
  Plug,
  PlugZap,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { ConnectionConfig, ConnectionStatus } from '../../shared/database';
import type { ConnectionEnvironment, DatabaseEngine } from '../../shared/ipc';
import { filterConnections, groupConnections } from '../stores/useConnectionsStore';

interface ConnectionsSidebarProps {
  connections: ConnectionConfig[];
  statuses: Record<string, ConnectionStatus>;
  selectedConnectionId: string | null;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onSelect: (id: string) => void;
  onNewConnection: () => void;
  onEdit: (connection: ConnectionConfig) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onConnect: (id: string) => void;
  onDisconnect: (id: string) => void;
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

export const ConnectionsSidebar = memo(function ConnectionsSidebar({
  connections,
  statuses,
  selectedConnectionId,
  searchQuery,
  onSearchChange,
  onSelect,
  onNewConnection,
  onEdit,
  onDuplicate,
  onDelete,
  onConnect,
  onDisconnect,
}: ConnectionsSidebarProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = filterConnections(connections, searchQuery);
  const grouped = groupConnections(filtered);

  return (
    <aside className="south-sidebar" aria-label="Navegador de conexões">
      <div className="south-sidebar-header">
        <span className="south-section-title">Conexões ({connections.length})</span>
        <button
          type="button"
          className="south-icon-btn"
          onClick={onNewConnection}
          title="Nova conexão"
          aria-label="Criar nova conexão"
        >
          <Plus size={15} />
        </button>
      </div>

      {connections.length > 0 && (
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

      {connections.length === 0 ? (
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
                        <span
                          className={`south-status-dot south-status-${status}`}
                          title={
                            isConnected
                              ? 'Conectado'
                              : isConnecting
                                ? 'Conectando...'
                                : status === 'error'
                                  ? 'Erro ao conectar'
                                  : 'Desconectado'
                          }
                        />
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
                        <button
                          type="button"
                          className="south-icon-btn south-icon-btn-sm"
                          onClick={() => onDisconnect(conn.id)}
                          title="Desconectar"
                          aria-label={`Desconectar ${conn.name}`}
                        >
                          <PlugZap size={13} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="south-icon-btn south-icon-btn-sm"
                          onClick={() => onConnect(conn.id)}
                          disabled={isConnecting}
                          title="Conectar"
                          aria-label={`Conectar ${conn.name}`}
                        >
                          <Plug size={13} />
                        </button>
                      )}

                      <button
                        type="button"
                        className="south-icon-btn south-icon-btn-sm"
                        onClick={() => onEdit(conn)}
                        title="Editar"
                        aria-label={`Editar ${conn.name}`}
                      >
                        <Pencil size={13} />
                      </button>

                      <button
                        type="button"
                        className="south-icon-btn south-icon-btn-sm"
                        onClick={() => onDuplicate(conn.id)}
                        title="Duplicar"
                        aria-label={`Duplicar ${conn.name}`}
                      >
                        <Copy size={13} />
                      </button>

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
                        <button
                          type="button"
                          className="south-icon-btn south-icon-btn-sm"
                          onClick={() => setConfirmDeleteId(conn.id)}
                          title="Excluir"
                          aria-label={`Excluir ${conn.name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </aside>
  );
});
