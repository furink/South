import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Database,
  Pencil,
  Plug,
  PlugZap,
  Plus,
  Shield,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type { AppInfo, ConnectionEnvironment, DatabaseEngine } from '../shared/ipc';
import { ConnectionModal } from './components/ConnectionModal';
import { ConnectionsSidebar } from './components/ConnectionsSidebar';
import { ObjectExplorer } from './components/ObjectExplorer';
import { ObjectInspector } from './components/ObjectInspector';
import { TitleBar } from './components/TitleBar';
import { useConnectionsStore } from './stores/useConnectionsStore';
import {
  createInitialExplorerState,
  useObjectExplorerStore,
} from './stores/useObjectExplorerStore';
import { useThemeStore } from './stores/useThemeStore';

const MVP_ENGINES = [
  {
    name: 'PostgreSQL',
    description: 'Schemas, tabelas, views, índices e inspeção de estrutura',
  },
  {
    name: 'MySQL / MariaDB',
    description: 'Bancos relacionais com suporte a conexão segura e túnel SSH',
  },
  {
    name: 'SQL Server (MSSQL)',
    description: 'Consultas corporativas com execução assíncrona e ágil',
  },
] as const;

const ENGINE_NAMES: Record<DatabaseEngine, string> = {
  postgresql: 'PostgreSQL',
  mysql: 'MySQL / MariaDB',
  mssql: 'SQL Server (MSSQL)',
};

const ENVIRONMENT_NAMES: Record<ConnectionEnvironment, string> = {
  development: 'Desenvolvimento',
  staging: 'Homologação',
  production: 'Produção',
};

export function App() {
  const { hydrateTheme } = useThemeStore();
  const {
    connections,
    statuses,
    connectionErrors,
    selectedConnectionId,
    isModalOpen,
    editingConnection,
    searchQuery,
    loadConnections,
    selectConnection,
    setSearchQuery,
    openNewModal,
    openEditModal,
    closeModal,
    saveConnection,
    deleteConnection,
    duplicateConnection,
    testConnection,
    connect,
    disconnect,
  } = useConnectionsStore();

  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const {
    explorers,
    loadRootObjects,
    refreshConnection,
    toggleNode,
    selectObject,
    setSearchQuery: setExplorerSearchQuery,
    clearConnection,
  } = useObjectExplorerStore();

  useEffect(() => {
    hydrateTheme();
    void loadConnections();
    if (window.southApi) {
      void window.southApi.getAppInfo().then(setAppInfo);
    }
  }, [hydrateTheme, loadConnections]);

  const selectedConnection = connections.find((c) => c.id === selectedConnectionId) ?? null;
  const selectedStatus = selectedConnection
    ? (statuses[selectedConnection.id] ?? 'disconnected')
    : 'disconnected';
  const selectedError = selectedConnection ? connectionErrors[selectedConnection.id] : '';
  const connectedCount = Object.values(statuses).filter((s) => s === 'connected').length;

  useEffect(() => {
    if (selectedConnection && selectedStatus === 'connected') {
      void loadRootObjects(selectedConnection.id);
    }
  }, [selectedConnection, selectedStatus, loadRootObjects]);

  const handleDisconnect = async (id: string) => {
    await disconnect(id);
    clearConnection(id);
  };

  const activeExplorer = selectedConnection
    ? (explorers[selectedConnection.id] ?? createInitialExplorerState())
    : null;

  return (
    <div className="south-shell">
      <TitleBar />

      <div className="south-workspace">
        <ConnectionsSidebar
          connections={connections}
          statuses={statuses}
          selectedConnectionId={selectedConnectionId}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSelect={selectConnection}
          onNewConnection={openNewModal}
          onEdit={openEditModal}
          onDuplicate={(id) => {
            void duplicateConnection(id);
          }}
          onDelete={(id) => {
            void deleteConnection(id);
          }}
          onConnect={(id) => {
            void connect(id);
          }}
          onDisconnect={(id) => {
            void handleDisconnect(id);
          }}
        />

        <main className={`south-main ${selectedConnection && selectedStatus === 'connected' ? 'south-main-explorer' : ''}`}>
          {selectedConnection && selectedStatus === 'connected' && activeExplorer ? (
            <div className="south-connected-workspace">
              <header className="south-session-bar">
                <div className="south-session-meta">
                  <span className="south-status-dot south-status-connected" />
                  <strong>{selectedConnection.name}</strong>
                  <span className="south-detail-subtitle">
                    {ENGINE_NAMES[selectedConnection.engine]} •{' '}
                    {selectedConnection.database || 'Padrão do servidor'} •{' '}
                    {ENVIRONMENT_NAMES[selectedConnection.environment]}
                  </span>
                </div>

                <div className="south-detail-actions">
                  <button
                    type="button"
                    className="south-btn south-btn-compact"
                    onClick={() => openEditModal(selectedConnection)}
                  >
                    <Pencil size={13} />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    className="south-btn south-btn-compact"
                    onClick={() => void handleDisconnect(selectedConnection.id)}
                  >
                    <PlugZap size={13} />
                    <span>Desconectar</span>
                  </button>
                </div>
              </header>

              {selectedConnection.environment === 'production' && (
                <div className="south-prod-banner">
                  <AlertTriangle size={15} />
                  <span>
                    Conexão marcada como <strong>Produção</strong>. Tenha atenção redobrada ao
                    executar alterações de dados ou estrutura.
                  </span>
                </div>
              )}

              <div className="south-explorer-body">
                <ObjectExplorer
                  explorer={activeExplorer}
                  onRefresh={() => {
                    void refreshConnection(selectedConnection.id);
                  }}
                  onSearchChange={(query) => {
                    setExplorerSearchQuery(selectedConnection.id, query);
                  }}
                  onToggleNode={(node) => {
                    void toggleNode(selectedConnection.id, node);
                  }}
                  onSelectObject={(node) => {
                    void selectObject(selectedConnection.id, node);
                  }}
                />

                <ObjectInspector
                  details={activeExplorer.selectedDetails}
                  isLoading={activeExplorer.isLoadingDetails}
                  error={activeExplorer.detailsError}
                />
              </div>
            </div>
          ) : selectedConnection ? (
            <section className="south-welcome-card">
              <div className="south-detail-header">
                <div className="south-detail-title">
                  <span className="south-brand-icon" aria-hidden="true">
                    <Database size={16} />
                  </span>
                  <div>
                    <h1>{selectedConnection.name}</h1>
                    <span className="south-detail-subtitle">
                      {ENGINE_NAMES[selectedConnection.engine]} •{' '}
                      {ENVIRONMENT_NAMES[selectedConnection.environment]}
                    </span>
                  </div>
                </div>

                <div className="south-detail-actions">
                  <button
                    type="button"
                    className="south-btn"
                    onClick={() => openEditModal(selectedConnection)}
                  >
                    <Pencil size={14} />
                    <span>Editar</span>
                  </button>

                  <button
                    type="button"
                    className="south-btn south-btn-primary"
                    disabled={selectedStatus === 'connecting'}
                    onClick={() => void connect(selectedConnection.id)}
                  >
                    <Plug size={14} />
                    <span>
                      {selectedStatus === 'connecting' ? 'Conectando...' : 'Conectar'}
                    </span>
                  </button>
                </div>
              </div>

              {selectedConnection.environment === 'production' && (
                <div className="south-prod-banner">
                  <AlertTriangle size={16} />
                  <span>
                    Conexão marcada como <strong>Produção</strong>. Tenha atenção redobrada ao
                    executar alterações de dados ou estrutura.
                  </span>
                </div>
              )}

              {selectedError && (
                <div className="south-feedback south-feedback-error" role="alert">
                  <AlertTriangle size={16} />
                  <span>{selectedError}</span>
                </div>
              )}

              <div className="south-detail-grid">
                <div className="south-engine-item">
                  <span>Servidor</span>
                  <strong>
                    {selectedConnection.host}:{selectedConnection.port}
                  </strong>
                </div>
                <div className="south-engine-item">
                  <span>Banco de dados</span>
                  <strong>{selectedConnection.database || 'Padrão do servidor'}</strong>
                </div>
                <div className="south-engine-item">
                  <span>Usuário</span>
                  <strong>{selectedConnection.username}</strong>
                </div>
                <div className="south-engine-item">
                  <span>Segurança</span>
                  <strong className="south-security-summary">
                    {selectedConnection.ssl.enabled && <Shield size={13} />}
                    {selectedConnection.ssh.enabled && <Terminal size={13} />}
                    <span>
                      {selectedConnection.ssl.enabled ? 'SSL ativo' : 'Sem SSL'}
                      {' • '}
                      {selectedConnection.ssh.enabled ? 'Túnel SSH' : 'Conexão direta'}
                    </span>
                  </strong>
                </div>
              </div>

              <div className="south-status-callout">
                <strong>
                  Conexão salva no perfil local. Clique em Conectar para abrir a sessão.
                </strong>
                <p>
                  {selectedConnection.hasPassword
                    ? 'A senha está protegida no cofre seguro do sistema operacional.'
                    : 'Nenhuma senha salva para esta conexão.'}
                </p>
              </div>
            </section>
          ) : (
            <section className="south-welcome-card">
              <h1>Bem-vindo ao South</h1>
              <p>
                Gerencie suas conexões com segurança e rapidez. Escolha um dos motores abaixo ou
                crie sua primeira conexão para começar.
              </p>

              <div className="south-engine-grid">
                {MVP_ENGINES.map((engine) => (
                  <div key={engine.name} className="south-engine-item">
                    <strong>{engine.name}</strong>
                    <span>{engine.description}</span>
                  </div>
                ))}
              </div>

              <div>
                <button
                  type="button"
                  className="south-btn south-btn-primary"
                  onClick={openNewModal}
                >
                  <Plus size={15} />
                  <span>Criar Primeira Conexão</span>
                </button>
              </div>
            </section>
          )}
        </main>
      </div>

      <footer className="south-statusbar">
        <span>
          South {appInfo ? `v${appInfo.version}` : 'v0.1.0'} — {connectedCount}{' '}
          {connectedCount === 1 ? 'conexão ativa' : 'conexões ativas'}
        </span>
        {appInfo?.secureStorageAvailable && (
          <span className="south-badge south-badge-success">
            <ShieldCheck size={13} />
            Cofre de credenciais ativo
          </span>
        )}
      </footer>

      <ConnectionModal
        isOpen={isModalOpen}
        editingConnection={editingConnection}
        onClose={closeModal}
        onSave={saveConnection}
        onTest={testConnection}
      />
    </div>
  );
}
