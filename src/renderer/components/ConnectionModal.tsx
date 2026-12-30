import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Eye,
  EyeOff,
  Loader2,
  Shield,
  ShieldAlert,
  Terminal,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  inferConnectionEnvironment,
  parseConnectionString,
} from '../../shared/connectionStringParser';
import {
  DEFAULT_PORTS,
  type ConnectionConfig,
  type ConnectionSavePayload,
  type ConnectionTestPayload,
  type ConnectionTestResult,
  type DestructiveActionPolicy,
  type SshAuthMethod,
} from '../../shared/database';
import type { ConnectionEnvironment, DatabaseEngine } from '../../shared/ipc';
import { useSettingsStore } from '../stores/useSettingsStore';
import { buildDatabaseCacheKey } from '../utils/comboboxUtils';
import { getDatabasePlaceholder } from '../utils/databasePlaceholder';
import { cleanErrorMessage } from '../utils/errorMessage';
import { SearchableCombobox } from './SearchableCombobox';
import { SearchableSelect } from './SearchableSelect';

interface ConnectionModalProps {
  isOpen: boolean;
  editingConnection: ConnectionConfig | null;
  onClose: () => void;
  onSave: (payload: ConnectionSavePayload) => Promise<ConnectionConfig>;
  onTest: (payload: ConnectionTestPayload) => Promise<ConnectionTestResult>;
  onListDatabases: (payload: ConnectionTestPayload) => Promise<string[]>;
  onOpenImport?: () => void;
}

const ENGINE_OPTIONS: Array<{ value: DatabaseEngine; label: string }> = [
  { value: 'postgresql', label: 'PostgreSQL' },
  { value: 'mysql', label: 'MySQL / MariaDB' },
  { value: 'mssql', label: 'SQL Server (MSSQL)' },
];

const ENVIRONMENT_OPTIONS: Array<{ value: ConnectionEnvironment; label: string }> = [
  { value: 'development', label: 'Desenvolvimento' },
  { value: 'staging', label: 'Homologação' },
  { value: 'production', label: 'Produção' },
];

const DESTRUCTIVE_POLICY_LABELS: Record<DestructiveActionPolicy, string> = {
  disabled: 'Desativado',
  confirm: 'Confirmar execução',
  strict_confirm: 'Confirmação reforçada',
  block: 'Bloquear execução',
};

const DESTRUCTIVE_OVERRIDE_OPTIONS: Array<{
  value: DestructiveActionPolicy;
  label: string;
}> = [
  { value: 'disabled', label: 'Desativado' },
  { value: 'confirm', label: 'Confirmar execução' },
  { value: 'strict_confirm', label: 'Confirmação reforçada' },
  { value: 'block', label: 'Bloquear execução' },
];

interface FormState {
  name: string;
  engine: DatabaseEngine;
  environment: ConnectionEnvironment;
  destructivePolicy: DestructiveActionPolicy | '';
  group: string;
  host: string;
  port: string;
  database: string;
  username: string;
  password: string;
  sslEnabled: boolean;
  sslRejectUnauthorized: boolean;
  sshEnabled: boolean;
  sshHost: string;
  sshPort: string;
  sshUsername: string;
  sshAuthMethod: SshAuthMethod;
  sshPrivateKeyPath: string;
  sshPassword: string;
  sshPassphrase: string;
}

function buildInitialState(conn: ConnectionConfig | null): FormState {
  if (!conn) {
    return {
      name: '',
      engine: 'postgresql',
      environment: 'development',
      destructivePolicy: '',
      group: '',
      host: 'localhost',
      port: String(DEFAULT_PORTS.postgresql),
      database: '',
      username: 'postgres',
      password: '',
      sslEnabled: false,
      sslRejectUnauthorized: true,
      sshEnabled: false,
      sshHost: '',
      sshPort: '22',
      sshUsername: '',
      sshAuthMethod: 'password',
      sshPrivateKeyPath: '',
      sshPassword: '',
      sshPassphrase: '',
    };
  }

  return {
    name: conn.name,
    engine: conn.engine,
    environment: conn.environment,
    destructivePolicy: conn.destructivePolicy ?? '',
    group: conn.group ?? '',
    host: conn.host,
    port: String(conn.port),
    database: conn.database,
    username: conn.username,
    password: '',
    sslEnabled: conn.ssl.enabled,
    sslRejectUnauthorized: conn.ssl.rejectUnauthorized,
    sshEnabled: conn.ssh.enabled,
    sshHost: conn.ssh.host,
    sshPort: String(conn.ssh.port || 22),
    sshUsername: conn.ssh.username,
    sshAuthMethod: conn.ssh.authMethod,
    sshPrivateKeyPath: conn.ssh.privateKeyPath ?? '',
    sshPassword: '',
    sshPassphrase: '',
  };
}

export function ConnectionModal({
  isOpen,
  editingConnection,
  onClose,
  onSave,
  onTest,
  onListDatabases,
  onOpenImport,
}: ConnectionModalProps) {
  const destructivePolicies = useSettingsStore((state) => state.settings.security.destructivePolicies);
  const [form, setForm] = useState<FormState>(() => buildInitialState(editingConnection));
  const envDefaultPolicy = destructivePolicies[form.environment];
  const [showPassword, setShowPassword] = useState(false);
  const [showSshSecret, setShowSshSecret] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPastePanelOpen, setIsPastePanelOpen] = useState(false);
  const [pasteRaw, setPasteRaw] = useState('');
  const [pasteFeedback, setPasteFeedback] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);
  const [databases, setDatabases] = useState<string[]>([]);
  const [isLoadingDatabases, setIsLoadingDatabases] = useState(false);
  const [databasesError, setDatabasesError] = useState<string | null>(null);
  const [loadedCacheKey, setLoadedCacheKey] = useState<string | null>(null);

  const cacheKey = useMemo(
    () =>
      buildDatabaseCacheKey({
        connectionId: editingConnection?.id,
        engine: form.engine,
        host: form.host,
        port: form.port,
        username: form.username,
        password: form.password,
        sslEnabled: form.sslEnabled,
        sslRejectUnauthorized: form.sslRejectUnauthorized,
        sshEnabled: form.sshEnabled,
        sshHost: form.sshHost,
        sshPort: form.sshPort,
        sshUsername: form.sshUsername,
        sshAuthMethod: form.sshAuthMethod,
        sshPrivateKeyPath: form.sshPrivateKeyPath,
        sshPassword: form.sshPassword,
        sshPassphrase: form.sshPassphrase,
      }),
    [
      editingConnection?.id,
      form.engine,
      form.host,
      form.port,
      form.username,
      form.password,
      form.sslEnabled,
      form.sslRejectUnauthorized,
      form.sshEnabled,
      form.sshHost,
      form.sshPort,
      form.sshUsername,
      form.sshAuthMethod,
      form.sshPrivateKeyPath,
      form.sshPassword,
      form.sshPassphrase,
    ],
  );

  const latestCacheKeyRef = useRef(cacheKey);
  latestCacheKeyRef.current = cacheKey;

  useEffect(() => {
    if (isOpen) {
      setForm(buildInitialState(editingConnection));
      setShowPassword(false);
      setShowSshSecret(false);
      setTestResult(null);
      setFormError(null);
      setIsPastePanelOpen(false);
      setPasteRaw('');
      setPasteFeedback(null);
    }
  }, [isOpen, editingConnection]);

  useEffect(() => {
    setDatabases([]);
    setDatabasesError(null);
    setLoadedCacheKey(null);
    setIsLoadingDatabases(false);
  }, [cacheKey, isOpen]);

  const parsePort = (raw: string, fallback: number): number => {
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) ? parsed : fallback;
  };

  const buildSshConfig = useCallback(
    () => ({
      enabled: form.sshEnabled,
      host: form.sshHost.trim(),
      port: parsePort(form.sshPort, 22),
      username: form.sshUsername.trim(),
      authMethod: form.sshAuthMethod,
      privateKeyPath:
        form.sshAuthMethod === 'privateKey' && form.sshPrivateKeyPath.trim()
          ? form.sshPrivateKeyPath.trim()
          : undefined,
    }),
    [
      form.sshEnabled,
      form.sshHost,
      form.sshPort,
      form.sshUsername,
      form.sshAuthMethod,
      form.sshPrivateKeyPath,
    ],
  );

  const buildTestPayload = useCallback(
    (): ConnectionTestPayload => ({
      id: editingConnection?.id,
      engine: form.engine,
      host: form.host.trim(),
      port: parsePort(form.port, DEFAULT_PORTS[form.engine]),
      database: form.database.trim(),
      username: form.username.trim(),
      password: form.password || undefined,
      ssl: {
        enabled: form.sslEnabled,
        rejectUnauthorized: form.sslRejectUnauthorized,
      },
      ssh: buildSshConfig(),
      sshPassword: form.sshPassword || undefined,
      sshPassphrase: form.sshPassphrase || undefined,
    }),
    [
      editingConnection?.id,
      form.engine,
      form.host,
      form.port,
      form.database,
      form.username,
      form.password,
      form.sslEnabled,
      form.sslRejectUnauthorized,
      form.sshPassword,
      form.sshPassphrase,
      buildSshConfig,
    ],
  );

  const canFetchDatabases = Boolean(form.host.trim() && form.username.trim());

  const fetchDatabases = useCallback(
    async (force = false): Promise<void> => {
      if (!canFetchDatabases || isLoadingDatabases) return;
      if (!force && loadedCacheKey === cacheKey) return;

      const requestKey = cacheKey;
      setIsLoadingDatabases(true);
      setDatabasesError(null);

      try {
        const list = await onListDatabases(buildTestPayload());
        if (latestCacheKeyRef.current !== requestKey) return;
        setDatabases(list);
        setLoadedCacheKey(requestKey);
      } catch (error) {
        if (latestCacheKeyRef.current !== requestKey) return;
        setDatabasesError(
          cleanErrorMessage(
            error,
            'Não foi possível listar os bancos de dados. Você pode digitar o nome manualmente.',
          ),
        );
      } finally {
        if (latestCacheKeyRef.current === requestKey) {
          setIsLoadingDatabases(false);
        }
      }
    },
    [
      canFetchDatabases,
      isLoadingDatabases,
      loadedCacheKey,
      cacheKey,
      onListDatabases,
      buildTestPayload,
    ],
  );

  if (!isOpen) {
    return null;
  }

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]): void => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFormError(null);
  };

  const handleEngineChange = (nextEngine: DatabaseEngine): void => {
    setForm((prev) => {
      const currentDefault = String(DEFAULT_PORTS[prev.engine]);
      const shouldUpdatePort = !editingConnection && prev.port === currentDefault;
      return {
        ...prev,
        engine: nextEngine,
        port: shouldUpdatePort ? String(DEFAULT_PORTS[nextEngine]) : prev.port,
      };
    });
    setTestResult(null);
    setFormError(null);
  };

  const handleTest = async (): Promise<void> => {
    setIsTesting(true);
    setTestResult(null);
    setFormError(null);

    try {
      const payload = buildTestPayload();
      const result = await onTest(payload);
      setTestResult(result);

      if (result.success && canFetchDatabases && loadedCacheKey !== cacheKey) {
        void fetchDatabases(true);
      }
    } catch (error) {
      setTestResult({
        success: false,
        latencyMs: 0,
        message:
          error instanceof Error
            ? error.message
            : 'Não foi possível concluir o teste de conexão.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setIsSaving(true);
    setFormError(null);

    try {
      const payload: ConnectionSavePayload = {
        id: editingConnection?.id,
        name: form.name,
        engine: form.engine,
        environment: form.environment,
        destructivePolicy: form.destructivePolicy || undefined,
        group: form.group || undefined,
        host: form.host,
        port: parsePort(form.port, DEFAULT_PORTS[form.engine]),
        database: form.database,
        username: form.username,
        password: form.password || undefined,
        ssl: {
          enabled: form.sslEnabled,
          rejectUnauthorized: form.sslRejectUnauthorized,
        },
        ssh: buildSshConfig(),
        sshPassword: form.sshPassword || undefined,
        sshPassphrase: form.sshPassphrase || undefined,
      };

      await onSave(payload);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Não foi possível salvar os dados da conexão.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleApplyConnectionString = (): void => {
    const parsed = parseConnectionString(pasteRaw);
    if (!parsed.ok) {
      setPasteFeedback({ tone: 'error', message: parsed.error });
      return;
    }

    const value = parsed.value;
    setForm((prev) => {
      const nextName = prev.name.trim() ? prev.name : value.name;
      const inferred = inferConnectionEnvironment({
        name: nextName,
        group: prev.group,
        host: value.host,
        database: value.database,
      });
      return {
        ...prev,
        name: nextName,
        engine: value.engine,
        host: value.host,
        port: String(value.port),
        database: value.database,
        username: value.username,
        password: value.password ?? prev.password,
        sslEnabled: value.ssl.enabled,
        sslRejectUnauthorized: value.ssl.rejectUnauthorized,
        environment: inferred.environment,
        destructivePolicy: inferred.destructivePolicy ?? prev.destructivePolicy,
      };
    });
    setTestResult(null);
    setFormError(null);
    setPasteFeedback({
      tone: 'success',
      message: 'Campos preenchidos com sucesso. Revise os dados e teste a conexão antes de salvar.',
    });
  };

  return (
    <div className="south-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="conn-modal-title">
      <div className="south-modal">
        <div className="south-modal-header">
          <div>
            <h2 id="conn-modal-title">
              {editingConnection ? 'Editar Conexão' : 'Nova Conexão'}
            </h2>
            <p className="south-modal-subtitle">
              As senhas são protegidas automaticamente pelo cofre seguro do sistema.
            </p>
          </div>
          <button
            type="button"
            className="south-icon-btn"
            onClick={onClose}
            aria-label="Fechar janela de conexão"
          >
            <X size={16} />
          </button>
        </div>

        <form className="south-modal-body" onSubmit={handleSubmit}>
          <div className="south-conn-quick-actions">
            <button
              type="button"
              className={`south-btn south-btn-compact ${isPastePanelOpen ? 'south-btn-primary' : ''}`}
              onClick={() => {
                setIsPastePanelOpen((prev) => !prev);
                setPasteFeedback(null);
              }}
            >
              <ClipboardPaste size={13} />
              <span>Colar string de conexão</span>
            </button>

            {!editingConnection && onOpenImport && (
              <button
                type="button"
                className="south-btn south-btn-compact"
                onClick={() => {
                  onClose();
                  onOpenImport();
                }}
              >
                <Upload size={13} />
                <span>Importar de outro cliente</span>
              </button>
            )}
          </div>

          {isPastePanelOpen && (
            <div className="south-paste-conn-panel">
              <label className="south-field">
                <span>Cadeia de conexão</span>
                <textarea
                  className="south-paste-conn-input"
                  rows={2}
                  value={pasteRaw}
                  onChange={(e) => {
                    setPasteRaw(e.target.value);
                    setPasteFeedback(null);
                  }}
                  placeholder="Ex.: postgres://usuario:senha@servidor:5432/banco ou Server=servidor,1433;Database=erp;User Id=sa;"
                />
              </label>
              <div className="south-paste-conn-actions">
                <button
                  type="button"
                  className="south-btn south-btn-primary south-btn-compact"
                  onClick={handleApplyConnectionString}
                  disabled={!pasteRaw.trim()}
                >
                  Preencher campos
                </button>
                <button
                  type="button"
                  className="south-btn south-btn-compact"
                  onClick={() => {
                    setIsPastePanelOpen(false);
                    setPasteFeedback(null);
                  }}
                >
                  Fechar painel
                </button>
              </div>
              {pasteFeedback && (
                <div
                  className={`south-feedback ${
                    pasteFeedback.tone === 'success'
                      ? 'south-feedback-success'
                      : 'south-feedback-error'
                  }`}
                  role="status"
                >
                  {pasteFeedback.tone === 'success' ? (
                    <CheckCircle2 size={15} />
                  ) : (
                    <XCircle size={15} />
                  )}
                  <span>{pasteFeedback.message}</span>
                </div>
              )}
            </div>
          )}

          <div className="south-form-grid">
            <label className="south-field south-col-span-2">
              <span>Nome da conexão</span>
              <input
                type="text"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="Ex.: Banco Principal - Homologação"
                required
              />
            </label>

            <div className="south-field">
              <span>Motor do banco</span>
              <SearchableSelect
                variant="field"
                ariaLabel="Motor do banco"
                value={form.engine}
                options={ENGINE_OPTIONS}
                onChange={(engine) => handleEngineChange(engine)}
              />
            </div>

            <div className="south-field">
              <span>Ambiente</span>
              <SearchableSelect
                variant="field"
                ariaLabel="Ambiente"
                value={form.environment}
                options={ENVIRONMENT_OPTIONS}
                onChange={(environment) => updateField('environment', environment)}
              />
            </div>

            <label className="south-field">
              <span>Grupo (opcional)</span>
              <input
                type="text"
                value={form.group}
                onChange={(e) => updateField('group', e.target.value)}
                placeholder="Ex.: Clientes, Analytics"
              />
            </label>

            <div className="south-field">
              <span>Banco de dados</span>
              <SearchableCombobox
                value={form.database}
                options={databases}
                placeholder={getDatabasePlaceholder(form.engine)}
                ariaLabel="Banco de dados"
                isLoading={isLoadingDatabases}
                error={databasesError}
                canRefresh={canFetchDatabases}
                refreshTooltip="Atualizar lista de bancos do servidor"
                toggleTooltip="Selecionar banco de dados"
                emptyMessage={
                  canFetchDatabases
                    ? 'Nenhum banco listado. Clique em atualizar ou digite manualmente.'
                    : 'Informe servidor e usuário para listar bancos ou digite manualmente.'
                }
                onChange={(val) => updateField('database', val)}
                onRefresh={() => {
                  void fetchDatabases(true);
                }}
                onOpen={() => {
                  if (canFetchDatabases && loadedCacheKey !== cacheKey && !databasesError) {
                    void fetchDatabases(false);
                  }
                }}
              />
            </div>

            <label className="south-field">
              <span>Servidor (Host)</span>
              <input
                type="text"
                value={form.host}
                onChange={(e) => updateField('host', e.target.value)}
                placeholder="localhost ou endereço IP"
                required
              />
            </label>

            <label className="south-field">
              <span>Porta</span>
              <input
                type="number"
                min={1}
                max={65535}
                value={form.port}
                onChange={(e) => updateField('port', e.target.value)}
                required
              />
            </label>

            <label className="south-field">
              <span>Usuário</span>
              <input
                type="text"
                value={form.username}
                onChange={(e) => updateField('username', e.target.value)}
                placeholder="Usuário do banco"
                required
              />
            </label>

            <label className="south-field">
              <span>Senha</span>
              <div className="south-input-with-action">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => updateField('password', e.target.value)}
                  placeholder={
                    editingConnection?.hasPassword
                      ? '•••••••• (mantida no cofre seguro)'
                      : 'Digite a senha'
                  }
                />
                <button
                  type="button"
                  className="south-input-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </label>
          </div>

          <div className="south-section-box">
            <label className="south-checkbox-row">
              <input
                type="checkbox"
                checked={form.sslEnabled}
                onChange={(e) => updateField('sslEnabled', e.target.checked)}
              />
              <Shield size={15} />
              <span>Usar conexão criptografada (SSL / TLS)</span>
            </label>

            {form.sslEnabled && (
              <label className="south-checkbox-row south-checkbox-nested">
                <input
                  type="checkbox"
                  checked={form.sslRejectUnauthorized}
                  onChange={(e) => updateField('sslRejectUnauthorized', e.target.checked)}
                />
                <span>Validar certificado do servidor</span>
              </label>
            )}
          </div>

          <div className="south-section-box">
            <div className="south-field">
              <span className="south-connection-guard-label">
                <ShieldAlert size={14} />
                <span>Proteção contra comandos destrutivos</span>
              </span>
              <SearchableSelect<DestructiveActionPolicy | ''>
                variant="field"
                value={form.destructivePolicy}
                ariaLabel="Política de proteção contra comandos destrutivos da conexão"
                options={[
                  {
                    value: '',
                    label: `Seguir padrão do ambiente (${DESTRUCTIVE_POLICY_LABELS[envDefaultPolicy]})`,
                  },
                  ...DESTRUCTIVE_OVERRIDE_OPTIONS,
                ]}
                onChange={(policy) => updateField('destructivePolicy', policy)}
              />
            </div>
            <p className="south-connection-guard-hint">
              Permite sobrescrever a regra global do ambiente apenas para esta conexão.
            </p>
          </div>

          <div className="south-section-box">
            <label className="south-checkbox-row">
              <input
                type="checkbox"
                checked={form.sshEnabled}
                onChange={(e) => updateField('sshEnabled', e.target.checked)}
              />
              <Terminal size={15} />
              <span>Conectar através de túnel SSH</span>
            </label>

            {form.sshEnabled && (
              <div className="south-form-grid south-nested-grid">
                <label className="south-field">
                  <span>Servidor SSH</span>
                  <input
                    type="text"
                    value={form.sshHost}
                    onChange={(e) => updateField('sshHost', e.target.value)}
                    placeholder="bastion.empresa.com"
                  />
                </label>

                <label className="south-field">
                  <span>Porta SSH</span>
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    value={form.sshPort}
                    onChange={(e) => updateField('sshPort', e.target.value)}
                  />
                </label>

                <label className="south-field">
                  <span>Usuário SSH</span>
                  <input
                    type="text"
                    value={form.sshUsername}
                    onChange={(e) => updateField('sshUsername', e.target.value)}
                    placeholder="ubuntu"
                  />
                </label>

                <div className="south-field">
                  <span>Autenticação SSH</span>
                  <SearchableSelect<SshAuthMethod>
                    variant="field"
                    ariaLabel="Autenticação SSH"
                    value={form.sshAuthMethod}
                    options={[
                      { value: 'password', label: 'Senha' },
                      { value: 'privateKey', label: 'Chave Privada' },
                    ]}
                    onChange={(sshAuthMethod) => updateField('sshAuthMethod', sshAuthMethod)}
                  />
                </div>

                {form.sshAuthMethod === 'privateKey' && (
                  <label className="south-field south-col-span-2">
                    <span>Caminho da chave privada</span>
                    <input
                      type="text"
                      value={form.sshPrivateKeyPath}
                      onChange={(e) => updateField('sshPrivateKeyPath', e.target.value)}
                      placeholder="~/.ssh/id_ed25519"
                    />
                  </label>
                )}

                <label className="south-field south-col-span-2">
                  <span>
                    {form.sshAuthMethod === 'privateKey'
                      ? 'Frase secreta da chave (opcional)'
                      : 'Senha SSH'}
                  </span>
                  <div className="south-input-with-action">
                    <input
                      type={showSshSecret ? 'text' : 'password'}
                      value={
                        form.sshAuthMethod === 'privateKey' ? form.sshPassphrase : form.sshPassword
                      }
                      onChange={(e) =>
                        updateField(
                          form.sshAuthMethod === 'privateKey' ? 'sshPassphrase' : 'sshPassword',
                          e.target.value,
                        )
                      }
                      placeholder={
                        editingConnection?.hasSshSecret
                          ? '•••••••• (mantida no cofre seguro)'
                          : 'Digite a credencial SSH'
                      }
                    />
                    <button
                      type="button"
                      className="south-input-eye-btn"
                      onClick={() => setShowSshSecret((prev) => !prev)}
                      aria-label={showSshSecret ? 'Ocultar credencial SSH' : 'Mostrar credencial SSH'}
                    >
                      {showSshSecret ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </label>
              </div>
            )}
          </div>

          {testResult && (
            <div
              className={`south-feedback ${
                testResult.success ? 'south-feedback-success' : 'south-feedback-error'
              }`}
              role="status"
            >
              {testResult.success ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
              <div>
                <strong>{testResult.message}</strong>
                {testResult.success && (
                  <span>
                    {' '}
                    {testResult.serverVersion ? `${testResult.serverVersion} • ` : ''}
                    Latência: {testResult.latencyMs} ms
                  </span>
                )}
              </div>
            </div>
          )}

          {formError && (
            <div className="south-feedback south-feedback-error" role="alert">
              <XCircle size={16} />
              <span>{formError}</span>
            </div>
          )}

          <div className="south-modal-footer">
            <button
              type="button"
              className="south-btn"
              onClick={handleTest}
              disabled={isTesting || isSaving}
            >
              {isTesting && <Loader2 size={14} className="south-spin" />}
              <span>{isTesting ? 'Testando...' : 'Testar Conexão'}</span>
            </button>

            <div className="south-modal-footer-right">
              <button type="button" className="south-btn" onClick={onClose} disabled={isSaving}>
                Cancelar
              </button>
              <button type="submit" className="south-btn south-btn-primary" disabled={isSaving}>
                {isSaving && <Loader2 size={14} className="south-spin" />}
                <span>{isSaving ? 'Salvando...' : 'Salvar Conexão'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
