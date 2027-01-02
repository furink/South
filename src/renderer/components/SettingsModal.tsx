import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowUpCircle,
  Check,
  Clock,
  Code2,
  Download,
  HardDrive,
  Info,
  Minus,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { DestructiveActionPolicy } from '../../shared/database';
import type {
  ConnectionEnvironment,
  ThemePreference,
  UpdateState,
  UpdateStatusSnapshot,
  WindowPreferences,
  WindowPreferencesPatch,
} from '../../shared/ipc';
import {
  ZOOM_FACTOR_DEFAULT,
  ZOOM_FACTOR_MAX,
  ZOOM_FACTOR_MIN,
  formatZoomPercent,
  stepZoomFactor,
} from '../../shared/zoom';
import {
  EDITOR_FONT_SIZE_MAX,
  EDITOR_FONT_SIZE_MIN,
  EDITOR_FONT_STACKS,
  VALID_ROW_LIMITS,
  exportSettingsPayload,
  useSettingsStore,
  type EditorFontFamilyId,
  type RowLimitOption,
} from '../stores/useSettingsStore';
import { useThemeStore } from '../stores/useThemeStore';
import type { SqlWorkspaceLayoutMode } from '../utils/panelLayout';
import {
  SETTINGS_SECTIONS,
  filterSettingsCatalog,
  splitHighlightSegments,
  type SettingsSectionId,
} from '../utils/settingsSearch';
import type { SqlTableAliasStyle } from '../utils/sqlAutocomplete';
import {
  SAMPLE_PREVIEW_SQL,
  formatSql,
  tokenizeSqlByMode,
  type SqlFormatterStyle,
  type SqlSyntaxHighlightMode,
} from '../utils/sqlTools';
import {
  EDITOR_CURSOR_BLINK_OPTIONS,
  EDITOR_CURSOR_STYLE_OPTIONS,
  resolveCursorColorTokens,
  resolveCursorEnvironmentTone,
} from '../utils/sqlEditorCursor';
import {
  LIVE_DIFF_EFFECT_OPTIONS,
  MATCH_HIGHLIGHT_EFFECT_OPTIONS,
  getLiveDiffEffectLabel,
  resolveMatchHighlightEffectMode,
  type LiveDiffEffectMode,
  type MatchHighlightEffectPreference,
} from '../utils/liveDiffEffect';
import {
  GRID_COPY_FORMAT_OPTIONS,
  buildGridCopyPreview,
  type GridCopyFormat,
} from '../utils/gridCopy';
import {
  VALID_INDENT_RAINBOW_STEPS,
  decorateTokensWithIndentRainbow,
  type IndentRainbowDisplayMode,
  type IndentRainbowIntensity,
  type IndentRainbowStep,
} from '../utils/sqlIndentRainbow';
import {
  TRANSACTION_ISOLATION_OPTIONS,
  TRANSACTION_MODE_OPTIONS,
} from '../utils/transactionLabels';
import { SearchableSelect } from './SearchableSelect';
import { Tooltip } from './Tooltip';

interface SettingsModalProps {
  isOpen: boolean;
  appVersion: string;
  onClose: () => void;
  onClearMetadataCache?: () => void;
  updateStatus?: UpdateStatusSnapshot | null;
  updateStatusText?: string;
  onCheckForUpdates?: () => void;
  onDownloadUpdate?: () => void;
  onInstallUpdate?: () => void;
  windowPreferences?: WindowPreferences;
  onUpdateWindowPreferences?: (patch: WindowPreferencesPatch) => void;
  onOpenImportConnections?: () => void;
}

const UPDATE_STATE_BADGE: Record<
  UpdateState,
  { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }
> = {
  idle: { label: 'Pronto', tone: 'neutral' },
  'dev-mode': { label: 'Modo desenvolvimento', tone: 'warning' },
  checking: { label: 'Verificando', tone: 'info' },
  available: { label: 'Nova versão disponível', tone: 'info' },
  'not-available': { label: 'Atualizado', tone: 'success' },
  downloading: { label: 'Baixando', tone: 'info' },
  downloaded: { label: 'Pronto para instalar', tone: 'success' },
  installing: { label: 'Reiniciando', tone: 'info' },
  error: { label: 'Atenção', tone: 'danger' },
};

const SECTION_ICONS: Record<SettingsSectionId, typeof Settings> = {
  general: SlidersHorizontal,
  editor: Code2,
  security: ShieldCheck,
  backup: HardDrive,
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

const FORMATTER_OPTIONS: ReadonlyArray<{
  value: SqlFormatterStyle;
  label: string;
}> = [
  { value: 'classic', label: 'Clássico' },
  { value: 'south', label: 'South' },
];

const SYNTAX_HIGHLIGHT_OPTIONS: ReadonlyArray<{
  value: SqlSyntaxHighlightMode;
  label: string;
  tooltip: string;
}> = [
  {
    value: 'semantic',
    label: 'Semântico',
    tooltip:
      'Diferencia tabelas, aliases em itálico, colunas, funções, parâmetros, operadores e delimitadores conforme o contexto da instrução',
  },
  {
    value: 'classic',
    label: 'Clássico',
    tooltip: 'Realce simplificado para palavras-chave, literais de texto, números e comentários',
  },
];

const TABLE_ALIAS_STYLE_OPTIONS: ReadonlyArray<{
  value: SqlTableAliasStyle;
  label: string;
  tooltip: string;
}> = [
  {
    value: 'initials',
    label: 'Iniciais',
    tooltip:
      'Usa a primeira letra de cada segmento do nome da tabela (ex.: ordens_de_servico → ods)',
  },
  {
    value: 'prefix',
    label: 'Prefixo curto',
    tooltip:
      'Usa até os três primeiros caracteres da tabela (ex.: ordens_de_servico → ord)',
  },
];

const INDENT_INTENSITY_OPTIONS: ReadonlyArray<{
  value: IndentRainbowIntensity;
  label: string;
  tooltip: string;
}> = [
  {
    value: 'soft',
    label: 'Suave',
    tooltip: 'Faixas discretas e guia fina para leitura prolongada sem competir com o código',
  },
  {
    value: 'normal',
    label: 'Normal',
    tooltip: 'Equilíbrio ideal de nitidez e conforto visual entre níveis vizinhos',
  },
  {
    value: 'vibrant',
    label: 'Vibrante',
    tooltip: 'Cores mais saturadas e guia mais espessa para máxima separação visual',
  },
];

const INDENT_DISPLAY_MODE_OPTIONS: ReadonlyArray<{
  value: IndentRainbowDisplayMode;
  label: string;
  description: string;
}> = [
  {
    value: 'bands-with-guide',
    label: 'Faixas + Guia (padrão)',
    description: 'Combina faixas coloridas com linha guia vertical à esquerda de cada nível',
  },
  {
    value: 'bands',
    label: 'Apenas faixas',
    description: 'Exibe somente o preenchimento colorido nos espaços iniciais',
  },
  {
    value: 'guides',
    label: 'Apenas linhas guia',
    description: 'Exibe apenas trilhos verticais coloridos sem preencher o fundo',
  },
];

const CURSOR_PREVIEW_ENVIRONMENTS: ReadonlyArray<{
  env: ConnectionEnvironment;
  label: string;
}> = [
  { env: 'development', label: 'Desenvolvimento' },
  { env: 'staging', label: 'Homologação' },
  { env: 'production', label: 'Produção' },
];

const TX_REMINDER_SELECT_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
  description: string;
}> = [
  { value: '0', label: 'Desativado', description: 'Envia apenas o aviso inicial ao sair do foco' },
  { value: '5', label: 'A cada 5 min', description: 'Lembrete frequente para ambientes críticos' },
  { value: '15', label: 'A cada 15 min', description: 'Lembrete equilibrado enquanto estiver pendente' },
  { value: '30', label: 'A cada 30 min', description: 'Lembrete discreto para sessões longas' },
];

const DESTRUCTIVE_POLICY_OPTIONS: ReadonlyArray<{
  value: DestructiveActionPolicy;
  label: string;
}> = [
  { value: 'disabled', label: 'Desativado' },
  { value: 'confirm', label: 'Confirmar execução' },
  { value: 'strict_confirm', label: 'Confirmação reforçada' },
  { value: 'block', label: 'Bloquear execução' },
];

const DESTRUCTIVE_ENVIRONMENTS: ReadonlyArray<{
  env: ConnectionEnvironment;
  label: string;
  description: string;
}> = [
  {
    env: 'development',
    label: 'Ambiente de Desenvolvimento',
    description: 'Política aplicada por padrão às conexões marcadas como Desenvolvimento.',
  },
  {
    env: 'staging',
    label: 'Ambiente de Homologação',
    description: 'Política aplicada por padrão às conexões marcadas como Homologação.',
  },
  {
    env: 'production',
    label: 'Ambiente de Produção',
    description: 'Política aplicada por padrão às conexões marcadas como Produção.',
  },
];

function HighlightedText({ text, query }: { text: string; query: string }) {
  const segments = useMemo(() => splitHighlightSegments(text, query), [text, query]);
  return (
    <>
      {segments.map((segment, index) =>
        segment.match ? (
          <mark key={index} className="south-settings-highlight">
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  );
}

function ToggleSwitch({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`south-settings-toggle ${checked ? 'is-checked' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="south-settings-toggle-thumb" />
    </button>
  );
}

export function SettingsModal({
  isOpen,
  appVersion,
  onClose,
  onClearMetadataCache,
  updateStatus,
  updateStatusText,
  onCheckForUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  windowPreferences,
  onUpdateWindowPreferences,
  onOpenImportConnections,
}: SettingsModalProps) {
  const { preference, setThemePreference } = useThemeStore();
  const {
    settings,
    lastSavedAt,
    updateGeneral,
    updateEditor,
    updateSecurity,
    updateBackup,
    resetSection,
    resetAll,
    importSettings,
  } = useSettingsStore();

  const [activeSection, setActiveSection] = useState<SettingsSectionId>('general');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSavePulsing, setIsSavePulsing] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<{
    tone: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [localUpdateStatus, setLocalUpdateStatus] = useState<string | null>(null);
  const [matchPreviewTick, setMatchPreviewTick] = useState(0);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery('');
    setConfirmResetAll(false);
    setBackupFeedback(null);
    setLocalUpdateStatus(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || lastSavedAt === null) return;
    setIsSavePulsing(true);
    const timer = window.setTimeout(() => setIsSavePulsing(false), 750);
    return () => window.clearTimeout(timer);
  }, [isOpen, lastSavedAt]);

  const searchResult = useMemo(() => filterSettingsCatalog(searchQuery), [searchQuery]);
  const hasSearch = searchQuery.trim().length > 0;

  useEffect(() => {
    if (!hasSearch || searchResult.totalMatches === 0) return;
    if (!searchResult.matchedSectionIds.has(activeSection)) {
      const firstMatch = SETTINGS_SECTIONS.find((sec) =>
        searchResult.matchedSectionIds.has(sec.id),
      );
      if (firstMatch) {
        setActiveSection(firstMatch.id);
      }
    }
  }, [hasSearch, searchResult, activeSection]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        if (document.activeElement === searchInputRef.current && searchQuery.trim()) {
          setSearchQuery('');
          return;
        }
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, searchQuery]);

  const formattedPreview = useMemo(
    () => formatSql(SAMPLE_PREVIEW_SQL, settings.editor.formatterStyle),
    [settings.editor.formatterStyle],
  );
  const previewTokens = useMemo(
    () => tokenizeSqlByMode(formattedPreview, settings.editor.syntaxHighlightMode),
    [formattedPreview, settings.editor.syntaxHighlightMode],
  );
  const decoratedPreviewTokens = useMemo(
    () =>
      decorateTokensWithIndentRainbow(previewTokens, {
        enabled: settings.editor.indentRainbowEnabled,
        step: settings.editor.indentRainbowStep,
        highlightMisaligned: settings.editor.indentRainbowHighlightMisaligned,
      }),
    [
      previewTokens,
      settings.editor.indentRainbowEnabled,
      settings.editor.indentRainbowStep,
      settings.editor.indentRainbowHighlightMisaligned,
    ],
  );

  const showCard = useCallback(
    (cardId: string) => !hasSearch || searchResult.matchedCardIds.has(cardId),
    [hasSearch, searchResult.matchedCardIds],
  );

  const handleExportSettings = () => {
    if (typeof document === 'undefined') return;
    const nowIso = new Date().toISOString();
    const content = exportSettingsPayload(
      { ...settings, backup: { ...settings.backup, lastExportAt: nowIso } },
      preference,
    );
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `south-preferencias-${nowIso.slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);

    updateBackup({ lastExportAt: nowIso });
    setBackupFeedback({
      tone: 'success',
      message: 'Cópia das suas preferências exportada com sucesso.',
    });
  };

  const handleImportFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const result = importSettings(content);
      setBackupFeedback({
        tone: result.ok ? 'success' : 'error',
        message: result.message,
      });
    };
    reader.onerror = () => {
      setBackupFeedback({
        tone: 'error',
        message: 'Não foi possível abrir o arquivo selecionado.',
      });
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleClearCache = () => {
    onClearMetadataCache?.();
    setBackupFeedback({
      tone: 'info',
      message: 'Memória temporária de objetos limpa. Ela será recarregada ao expandir conexões.',
    });
  };

  const handleCheckUpdatesClick = () => {
    if (onCheckForUpdates) {
      onCheckForUpdates();
      return;
    }
    setLocalUpdateStatus(
      `Você está usando a versão ${appVersion}. A verificação automática completa chegará na próxima atualização do sistema.`,
    );
  };

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const activeSectionMeta =
    SETTINGS_SECTIONS.find((section) => section.id === activeSection) ?? SETTINGS_SECTIONS[0];
  const isUpdateBusy =
    updateStatus?.state === 'checking' ||
    updateStatus?.state === 'downloading' ||
    updateStatus?.state === 'installing';
  const updateBadge = updateStatus ? UPDATE_STATE_BADGE[updateStatus.state] : UPDATE_STATE_BADGE.idle;
  const formattedLastUpdateCheck = updateStatus?.lastCheckedAt
    ? new Date(updateStatus.lastCheckedAt).toLocaleString('pt-BR')
    : null;
  const resolvedUpdateStatus = updateStatus?.message ?? updateStatusText ?? localUpdateStatus;
  const effectiveMatchHighlightEffect = resolveMatchHighlightEffectMode(
    settings.editor.matchHighlightEffectMode,
    settings.editor.liveDiffEffectMode,
  );
  const formattedLastExport = settings.backup.lastExportAt
    ? new Date(settings.backup.lastExportAt).toLocaleString('pt-BR')
    : null;

  return createPortal(
    <div
      className="south-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="south-modal south-settings-modal">
        <div className="south-modal-header">
          <div className="south-settings-header-left">
            <span className="south-settings-header-icon" aria-hidden="true">
              <Settings size={18} />
            </span>
            <div>
              <h2 id="settings-modal-title">Configurações</h2>
              <p className="south-modal-subtitle">
                Personalize aparência, editor de consultas, segurança e cópia de segurança do South.
              </p>
            </div>
          </div>

          <div className="south-settings-header-right">
            <span
              className={`south-settings-saved-pill ${isSavePulsing ? 'is-pulse' : ''}`}
              role="status"
              aria-live="polite"
            >
              <Check size={12} />
              <span>Salvo automaticamente</span>
            </span>

            <Tooltip content="Fechar configurações (Esc)" placement="left">
              <button
                type="button"
                className="south-icon-btn"
                onClick={onClose}
                aria-label="Fechar configurações"
              >
                <X size={16} />
              </button>
            </Tooltip>
          </div>
        </div>

        <div className="south-settings-shell">
          <nav className="south-settings-nav" aria-label="Categorias de configurações">
            <div className="south-settings-search-wrap">
              <Search size={14} />
              <input
                ref={searchInputRef}
                type="text"
                className="south-settings-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar configuração..."
                aria-label="Buscar configuração"
              />
              {searchQuery ? (
                <Tooltip content="Limpar busca" placement="top">
                  <button
                    type="button"
                    className="south-settings-search-clear"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpar busca"
                  >
                    <X size={12} />
                  </button>
                </Tooltip>
              ) : (
                <span className="south-settings-search-kbd">Ctrl+F</span>
              )}
            </div>

            {hasSearch && (
              <div className="south-settings-search-summary" role="status" aria-live="polite">
                {searchResult.totalMatches === 0
                  ? 'Nenhuma opção encontrada'
                  : `${searchResult.totalMatches} ${searchResult.totalMatches === 1 ? 'opção encontrada' : 'opções encontradas'}`}
              </div>
            )}

            <div className="south-settings-nav-list">
              {SETTINGS_SECTIONS.map((section) => {
                const Icon = SECTION_ICONS[section.id];
                const isActive = activeSection === section.id;
                const matchCount = searchResult.countBySection[section.id];
                const isDimmed = hasSearch && matchCount === 0;

                return (
                  <button
                    key={section.id}
                    type="button"
                    className={`south-settings-nav-item ${isActive ? 'is-active' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                    onClick={() => setActiveSection(section.id)}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <span className="south-settings-nav-label">
                      <Icon size={15} />
                      <span>
                        <HighlightedText text={section.label} query={searchQuery} />
                      </span>
                    </span>
                    {hasSearch && matchCount > 0 && (
                      <span className="south-settings-nav-count">{matchCount}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>

          <div className="south-settings-content">
            {hasSearch && searchResult.totalMatches === 0 ? (
              <div className="south-settings-empty">
                <Search size={24} />
                <strong>Nenhuma configuração encontrada</strong>
                <p>
                  Não encontramos opções para &ldquo;{searchQuery.trim()}&rdquo;. Tente outro termo
                  como tema, fonte, limite, segurança ou backup.
                </p>
                <button
                  type="button"
                  className="south-btn south-btn-compact"
                  onClick={() => setSearchQuery('')}
                >
                  Limpar busca
                </button>
              </div>
            ) : (
              <>
                <div className="south-settings-section-head">
                  <div>
                    <h3>
                      <HighlightedText text={activeSectionMeta.label} query={searchQuery} />
                    </h3>
                    <p>
                      <HighlightedText text={activeSectionMeta.description} query={searchQuery} />
                    </p>
                  </div>

                  <Tooltip content="Restaurar opções padrão desta categoria" placement="left">
                    <button
                      type="button"
                      className="south-btn south-btn-compact"
                      onClick={() => {
                        resetSection(activeSection);
                        if (activeSection === 'general') {
                          onUpdateWindowPreferences?.({
                            startMaximized: false,
                            minimizeToTrayOnClose: false,
                            zoomFactor: ZOOM_FACTOR_DEFAULT,
                          });
                        }
                        setBackupFeedback(null);
                      }}
                    >
                      <RotateCcw size={13} />
                      <span>Restaurar Padrão</span>
                    </button>
                  </Tooltip>
                </div>

                {activeSection === 'general' && (
                  <>
                    {showCard('general-theme') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText text="Aparência e Tema" query={searchQuery} />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Escolha entre o modo claro, escuro ou alternância automática por horário."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Modo de exibição</strong>
                            <span>
                              No modo Auto, o tema claro fica ativo das 08h às 18h e o escuro no
                              restante do dia.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <div
                              className="south-settings-segmented"
                              role="group"
                              aria-label="Modo de tema"
                            >
                              {THEME_OPTIONS.map(({ value, label, Icon }) => {
                                const isActive = preference === value;
                                return (
                                  <button
                                    key={value}
                                    type="button"
                                    className={`south-settings-seg-btn ${isActive ? 'is-active' : ''}`}
                                    onClick={() => setThemePreference(value)}
                                    aria-pressed={isActive}
                                  >
                                    <Icon size={13} />
                                    <span>{label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </section>
                    )}

                    {showCard('general-startup') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText text="Comportamento ao Iniciar" query={searchQuery} />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Defina a exibição da tela de abertura e do resumo de novidades ao abrir o aplicativo."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Exibir tela de abertura ao iniciar</strong>
                            <span>Mostra a animação da bússola ao abrir o South.</span>
                          </div>
                          <div className="south-settings-control">
                            <ToggleSwitch
                              checked={settings.general.showSplashOnStartup}
                              label="Exibir tela de abertura ao iniciar"
                              onChange={(checked) => updateGeneral({ showSplashOnStartup: checked })}
                            />
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Abrir novidades automaticamente após atualizar</strong>
                            <span>
                              Exibe o resumo de novidades quando uma nova versão do sistema é
                              instalada.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <ToggleSwitch
                              checked={settings.general.autoOpenWhatsNew}
                              label="Abrir novidades automaticamente após atualizar"
                              onChange={(checked) => updateGeneral({ autoOpenWhatsNew: checked })}
                            />
                          </div>
                        </div>
                      </section>
                    )}

                    {showCard('general-window') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText text="Comportamento da Janela" query={searchQuery} />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Configure a abertura maximizada, memória de posição e o envio para a bandeja do sistema ao fechar."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Iniciar com janela maximizada</strong>
                            <span>
                              Abre a janela principal ocupando toda a tela ao iniciar o aplicativo.
                              Quando desativado, o South restaura a última posição e tamanho
                              utilizados.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <ToggleSwitch
                              checked={windowPreferences?.startMaximized ?? false}
                              label="Iniciar com janela maximizada"
                              onChange={(checked) =>
                                onUpdateWindowPreferences?.({ startMaximized: checked })
                              }
                            />
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Minimizar para a bandeja ao fechar</strong>
                            <span>
                              Ao fechar a janela, o aplicativo continua em execução na bandeja do
                              sistema para preservar conexões e abas abertas.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <ToggleSwitch
                              checked={windowPreferences?.minimizeToTrayOnClose ?? false}
                              label="Minimizar para a bandeja ao fechar"
                              onChange={(checked) =>
                                onUpdateWindowPreferences?.({ minimizeToTrayOnClose: checked })
                              }
                            />
                          </div>
                        </div>
                      </section>
                    )}

                    {showCard('general-zoom') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText text="Zoom da Interface" query={searchQuery} />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Ajuste a escala geral de leitura do aplicativo entre 75% e 150%."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Escala de exibição</strong>
                            <span>
                              Use Ctrl + e Ctrl − para ajustar em passos de 10% ou Ctrl + 0 para
                              voltar a 100%.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <div className="south-settings-zoom-control">
                              <Tooltip content="Diminuir zoom (Ctrl -)" placement="top">
                                <button
                                  type="button"
                                  className="south-icon-btn south-icon-btn-sm"
                                  aria-label="Diminuir zoom da interface"
                                  disabled={
                                    (windowPreferences?.zoomFactor ?? ZOOM_FACTOR_DEFAULT) <=
                                    ZOOM_FACTOR_MIN
                                  }
                                  onClick={() =>
                                    onUpdateWindowPreferences?.({
                                      zoomFactor: stepZoomFactor(
                                        windowPreferences?.zoomFactor ?? ZOOM_FACTOR_DEFAULT,
                                        'out',
                                      ),
                                    })
                                  }
                                >
                                  <Minus size={13} />
                                </button>
                              </Tooltip>
                              <span
                                className="south-settings-zoom-value"
                                aria-live="polite"
                              >
                                {formatZoomPercent(
                                  windowPreferences?.zoomFactor ?? ZOOM_FACTOR_DEFAULT,
                                )}
                              </span>
                              <Tooltip content="Aumentar zoom (Ctrl +)" placement="top">
                                <button
                                  type="button"
                                  className="south-icon-btn south-icon-btn-sm"
                                  aria-label="Aumentar zoom da interface"
                                  disabled={
                                    (windowPreferences?.zoomFactor ?? ZOOM_FACTOR_DEFAULT) >=
                                    ZOOM_FACTOR_MAX
                                  }
                                  onClick={() =>
                                    onUpdateWindowPreferences?.({
                                      zoomFactor: stepZoomFactor(
                                        windowPreferences?.zoomFactor ?? ZOOM_FACTOR_DEFAULT,
                                        'in',
                                      ),
                                    })
                                  }
                                >
                                  <Plus size={13} />
                                </button>
                              </Tooltip>
                              <Tooltip content="Restaurar escala padrão (Ctrl 0)" placement="top">
                                <button
                                  type="button"
                                  className="south-btn south-btn-compact"
                                  disabled={
                                    (windowPreferences?.zoomFactor ?? ZOOM_FACTOR_DEFAULT) ===
                                    ZOOM_FACTOR_DEFAULT
                                  }
                                  onClick={() =>
                                    onUpdateWindowPreferences?.({
                                      zoomFactor: ZOOM_FACTOR_DEFAULT,
                                    })
                                  }
                                >
                                  Restaurar 100%
                                </button>
                              </Tooltip>
                            </div>
                          </div>
                        </div>
                      </section>
                    )}

                    {showCard('general-updates') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText text="Atualizações do Aplicativo" query={searchQuery} />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Controle a verificação automática de novas versões disponíveis para o South."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Verificar novas versões ao iniciar</strong>
                            <span>
                              Consulta periodicamente se há atualizações disponíveis para o
                              aplicativo.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <ToggleSwitch
                              checked={settings.general.checkUpdatesOnStartup}
                              label="Verificar novas versões ao iniciar"
                              onChange={(checked) =>
                                updateGeneral({ checkUpdatesOnStartup: checked })
                              }
                            />
                          </div>
                        </div>

                        <div className="south-settings-update-box">
                          <div className="south-settings-update-top">
                            <div className="south-settings-update-badges">
                              <span className="south-update-chip">
                                Versão atual: <strong>v{appVersion}</strong>
                              </span>
                              {updateStatus?.availableVersion && (
                                <span className="south-update-chip is-info">
                                  Disponível: <strong>v{updateStatus.availableVersion}</strong>
                                </span>
                              )}
                              <span className={`south-update-chip is-${updateBadge.tone}`}>
                                {updateBadge.label}
                              </span>
                            </div>

                            <div className="south-settings-actions-row">
                              <button
                                type="button"
                                className="south-btn south-btn-compact"
                                disabled={isUpdateBusy}
                                onClick={handleCheckUpdatesClick}
                              >
                                <RefreshCw
                                  size={13}
                                  className={updateStatus?.state === 'checking' ? 'south-spin' : ''}
                                />
                                <span>
                                  {updateStatus?.state === 'checking'
                                    ? 'Verificando...'
                                    : 'Verificar agora'}
                                </span>
                              </button>

                              {updateStatus?.state === 'available' && onDownloadUpdate && (
                                <button
                                  type="button"
                                  className="south-btn south-btn-primary south-btn-compact"
                                  onClick={onDownloadUpdate}
                                >
                                  <Download size={13} />
                                  <span>Baixar atualização</span>
                                </button>
                              )}

                              {updateStatus?.state === 'downloaded' && onInstallUpdate && (
                                <button
                                  type="button"
                                  className="south-btn south-btn-primary south-btn-compact"
                                  onClick={onInstallUpdate}
                                >
                                  <ArrowUpCircle size={13} />
                                  <span>
                                    {updateStatus.installMode === 'manual-dmg'
                                      ? 'Abrir instalador'
                                      : 'Reiniciar e instalar'}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>

                          {updateStatus?.state === 'downloading' && (
                            <div
                              className="south-update-progress"
                              role="progressbar"
                              aria-valuenow={updateStatus.progressPercent ?? 0}
                              aria-valuemin={0}
                              aria-valuemax={100}
                            >
                              <div
                                className="south-update-progress-bar"
                                style={{ width: `${updateStatus.progressPercent ?? 0}%` }}
                              />
                            </div>
                          )}

                          {updateStatus?.runningFromReadOnlyVolume && (
                            <div className="south-settings-feedback is-info" role="status">
                              <AlertTriangle size={14} />
                              <span>
                                O aplicativo está sendo executado direto da imagem de instalação.
                                Arraste o South para a pasta Aplicativos para receber atualizações
                                diretamente.
                              </span>
                            </div>
                          )}

                          <div className="south-settings-inline-note">
                            <Info size={14} />
                            <span>
                              {resolvedUpdateStatus ??
                                `Você está usando o South v${appVersion}.`}
                              {formattedLastUpdateCheck
                                ? ` Última verificação: ${formattedLastUpdateCheck}.`
                                : ''}
                            </span>
                          </div>
                        </div>
                      </section>
                    )}
                  </>
                )}

                {activeSection === 'editor' && (
                  <>
                    {showCard('editor-typography') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText text="Tipografia do Editor" query={searchQuery} />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Configure a fonte monoespaçada e o tamanho do texto no editor e na grade de resultados."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Família de fonte monoespaçada</strong>
                            <span>
                              Aplicada exclusivamente ao código e aos resultados, preservando a
                              tipografia da interface.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <SearchableSelect
                              variant="settings"
                              ariaLabel="Família de fonte do editor"
                              value={settings.editor.fontFamily}
                              options={(
                                Object.entries(EDITOR_FONT_STACKS) as Array<
                                  [EditorFontFamilyId, { label: string; stack: string }]
                                >
                              ).map(([fontId, meta]) => ({
                                value: fontId,
                                label: meta.label,
                              }))}
                              onChange={(fontFamily) => updateEditor({ fontFamily })}
                            />
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Tamanho da fonte</strong>
                            <span>
                              Ajusta o tamanho de leitura entre {EDITOR_FONT_SIZE_MIN} e{' '}
                              {EDITOR_FONT_SIZE_MAX} pontos. Dica: Ctrl + rolagem no editor altera
                              apenas a fonte do código.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <div className="south-settings-range-wrap">
                              <input
                                type="range"
                                className="south-settings-range"
                                min={EDITOR_FONT_SIZE_MIN}
                                max={EDITOR_FONT_SIZE_MAX}
                                step={1}
                                value={settings.editor.fontSize}
                                aria-label="Tamanho da fonte do editor"
                                onChange={(e) =>
                                  updateEditor({ fontSize: Number(e.target.value) })
                                }
                              />
                              <span className="south-settings-range-value">
                                {settings.editor.fontSize} px
                              </span>
                              <Tooltip content="Restaurar tamanho padrão (13 px)" placement="top">
                                <button
                                  type="button"
                                  className="south-btn south-btn-compact"
                                  disabled={settings.editor.fontSize === 13}
                                  onClick={() => updateEditor({ fontSize: 13 })}
                                >
                                  13 px
                                </button>
                              </Tooltip>
                            </div>
                          </div>
                        </div>
                      </section>
                    )}

                    {showCard('editor-limits') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText text="Limite Padrão de Linhas" query={searchQuery} />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Define a quantidade máxima inicial de registros carregados em cada nova aba de consulta."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Limite inicial por nova aba</strong>
                            <span>
                              Mantém o desempenho fluido mesmo em tabelas volumosas. Pode ser
                              ajustado individualmente em cada aba.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <SearchableSelect
                              variant="settings"
                              ariaLabel="Limite padrão de linhas"
                              value={String(settings.editor.defaultMaxRows)}
                              options={VALID_ROW_LIMITS.map((limit) => ({
                                value: String(limit),
                                label: `${limit.toLocaleString('pt-BR')} linhas`,
                              }))}
                              onChange={(val) =>
                                updateEditor({
                                  defaultMaxRows: Number(val) as RowLimitOption,
                                })
                              }
                            />
                          </div>
                        </div>
                      </section>
                    )}

                    {showCard('editor-formatter') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText
                              text="Formatador SQL, Destaque de Sintaxe e Pré-visualização"
                              query={searchQuery}
                            />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Escolha o estilo de organização e o destaque de sintaxe (Semântico ou Clássico) das consultas SQL com pré-visualização em tempo real."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Destaque de sintaxe</strong>
                            <span>
                              No modo Semântico (padrão), tabelas, aliases em itálico, colunas,
                              funções, parâmetros, operadores e delimitadores recebem cores
                              contextuais, com realce de ocorrências sob o cursor e aviso sutil
                              para aliases não declarados.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <div
                              className="south-settings-segmented"
                              role="group"
                              aria-label="Modo de destaque de sintaxe SQL"
                            >
                              {SYNTAX_HIGHLIGHT_OPTIONS.map((option) => {
                                const isActive =
                                  settings.editor.syntaxHighlightMode === option.value;
                                return (
                                  <Tooltip key={option.value} content={option.tooltip} placement="top">
                                    <button
                                      type="button"
                                      className={`south-settings-seg-btn ${isActive ? 'is-active' : ''}`}
                                      onClick={() =>
                                        updateEditor({ syntaxHighlightMode: option.value })
                                      }
                                      aria-pressed={isActive}
                                    >
                                      <span>{option.label}</span>
                                    </button>
                                  </Tooltip>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Estilo de formatação</strong>
                            <span>
                              Clássico usa palavras-chave em maiúsculas em linhas compactas; South usa
                              minúsculas, cláusulas isoladas, vírgula à esquerda e espaço interno em
                              parênteses.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <div
                              className="south-settings-segmented"
                              role="group"
                              aria-label="Estilo do formatador SQL"
                            >
                              {FORMATTER_OPTIONS.map((option) => {
                                const isActive = settings.editor.formatterStyle === option.value;
                                return (
                                  <button
                                    key={option.value}
                                    type="button"
                                    className={`south-settings-seg-btn ${isActive ? 'is-active' : ''}`}
                                    onClick={() => updateEditor({ formatterStyle: option.value })}
                                    aria-pressed={isActive}
                                  >
                                    <span>{option.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Manter indentação automática ao quebrar linha</strong>
                            <span>
                              Preserva os espaços ou tabulações da linha anterior ao pressionar
                              Enter e retorna ao início da linha após ponto e vírgula.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <Tooltip
                              content={
                                settings.editor.autoIndentContextual
                                  ? 'Desativar indentação automática ao quebrar linha'
                                  : 'Ativar indentação automática ao quebrar linha'
                              }
                              placement="top"
                            >
                              <div>
                                <ToggleSwitch
                                  checked={settings.editor.autoIndentContextual}
                                  label="Manter indentação automática ao quebrar linha"
                                  onChange={(checked) =>
                                    updateEditor({ autoIndentContextual: checked })
                                  }
                                />
                              </div>
                            </Tooltip>
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Fechar automaticamente delimitadores e aspas</strong>
                            <span>
                              Insere pares automaticamente seguindo o estilo de formatação ativo
                              (com espaço interno no padrão South e compacto no Clássico), além de
                              crase apenas em conexões MySQL e MariaDB.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <Tooltip
                              content={
                                settings.editor.autoCloseEnabled
                                  ? 'Desativar fechamento automático de delimitadores e aspas'
                                  : 'Ativar fechamento automático de delimitadores e aspas'
                              }
                              placement="top"
                            >
                              <div>
                                <ToggleSwitch
                                  checked={settings.editor.autoCloseEnabled}
                                  label="Fechar automaticamente delimitadores e aspas"
                                  onChange={(checked) =>
                                    updateEditor({ autoCloseEnabled: checked })
                                  }
                                />
                              </div>
                            </Tooltip>
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Formatar automaticamente ao executar</strong>
                            <span>
                              Aplica a formatação ativa (Clássico ou South) ao trecho selecionado
                              ou ao script completo antes de executar manualmente uma consulta.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <Tooltip
                              content={
                                settings.editor.autoFormatOnExecute
                                  ? 'Desativar formatação automática ao executar'
                                  : 'Ativar formatação automática ao executar'
                              }
                              placement="top"
                            >
                              <div>
                                <ToggleSwitch
                                  checked={settings.editor.autoFormatOnExecute}
                                  label="Formatar automaticamente ao executar"
                                  onChange={(checked) =>
                                    updateEditor({ autoFormatOnExecute: checked })
                                  }
                                />
                              </div>
                            </Tooltip>
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Gerar apelido automático ao selecionar tabela</strong>
                            <span>
                              Ao confirmar uma tabela em consultas, adiciona automaticamente um
                              apelido curto já selecionado para confirmação rápida ou troca
                              imediata.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <Tooltip
                              content={
                                settings.editor.autoTableAliasEnabled
                                  ? 'Desativar geração automática de apelido ao selecionar tabela'
                                  : 'Ativar geração automática de apelido ao selecionar tabela'
                              }
                              placement="top"
                            >
                              <div>
                                <ToggleSwitch
                                  checked={settings.editor.autoTableAliasEnabled}
                                  label="Gerar apelido automático ao selecionar tabela"
                                  onChange={(checked) =>
                                    updateEditor({ autoTableAliasEnabled: checked })
                                  }
                                />
                              </div>
                            </Tooltip>
                          </div>
                        </div>

                        {settings.editor.autoTableAliasEnabled && (
                          <div className="south-settings-row">
                            <div className="south-settings-row-info">
                              <strong>Formato do apelido automático</strong>
                              <span>
                                Define como o apelido sugerido é formado a partir do nome da tabela
                                (com numeração automática em caso de repetição).
                              </span>
                            </div>
                            <div className="south-settings-control">
                              <div
                                className="south-settings-segmented"
                                role="group"
                                aria-label="Formato do apelido automático"
                              >
                                {TABLE_ALIAS_STYLE_OPTIONS.map((option) => {
                                  const isActive =
                                    settings.editor.autoTableAliasStyle === option.value;
                                  return (
                                    <Tooltip
                                      key={option.value}
                                      content={option.tooltip}
                                      placement="top"
                                    >
                                      <button
                                        type="button"
                                        className={`south-settings-seg-btn ${isActive ? 'is-active' : ''}`}
                                        onClick={() =>
                                          updateEditor({ autoTableAliasStyle: option.value })
                                        }
                                        aria-pressed={isActive}
                                      >
                                        <span>{option.label}</span>
                                      </button>
                                    </Tooltip>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="south-settings-preview-box">
                          <span className="south-settings-preview-label">
                            Pré-visualização ao vivo
                          </span>
                          <pre
                            className="south-settings-preview-code"
                            data-indent-intensity={settings.editor.indentRainbowIntensity}
                            data-indent-display={settings.editor.indentRainbowDisplayMode}
                            style={{
                              fontFamily: EDITOR_FONT_STACKS[settings.editor.fontFamily].stack,
                              fontSize: `${settings.editor.fontSize}px`,
                            }}
                          >
                            {decoratedPreviewTokens.map((piece, idx) => {
                              const className = [
                                `south-tok-${piece.tokenType}`,
                                piece.indentKind === 'indent' && piece.indentLevel !== undefined
                                  ? `south-indent-band is-level-${piece.indentLevel}`
                                  : '',
                                piece.indentKind === 'misaligned' ? 'south-indent-misaligned' : '',
                              ]
                                .filter(Boolean)
                                .join(' ');
                              return (
                                <span key={idx} className={className}>
                                  {piece.value}
                                </span>
                              );
                            })}
                          </pre>
                        </div>
                      </section>
                    )}

                    {showCard('editor-indent-rainbow') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText
                              text="Coloração de Indentação (Arco-íris)"
                              query={searchQuery}
                            />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Destaca os níveis de indentação a partir da coluna 0 com faixas suaves em sequência de arco-íris e sinaliza desalinhamentos."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Colorir níveis de indentação (Arco-íris)</strong>
                            <span>
                              Exibe 7 faixas suaves em sequência (vermelho, laranja, amarelo, verde,
                              azul, anil e violeta), repetindo o ciclo em níveis mais profundos.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <Tooltip
                              content={
                                settings.editor.indentRainbowEnabled
                                  ? 'Desativar coloração de níveis de indentação'
                                  : 'Ativar coloração de níveis de indentação'
                              }
                              placement="top"
                            >
                              <div>
                                <ToggleSwitch
                                  checked={settings.editor.indentRainbowEnabled}
                                  label="Colorir níveis de indentação (Arco-íris)"
                                  onChange={(checked) =>
                                    updateEditor({ indentRainbowEnabled: checked })
                                  }
                                />
                              </div>
                            </Tooltip>
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Espaços por nível</strong>
                            <span>
                              Define a largura de cada faixa de indentação e a equivalência visual
                              das tabulações no editor.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <SearchableSelect
                              variant="settings"
                              ariaLabel="Espaços por nível de indentação"
                              value={String(settings.editor.indentRainbowStep)}
                              options={VALID_INDENT_RAINBOW_STEPS.map((step) => ({
                                value: String(step),
                                label: step === 2 ? '2 espaços (padrão)' : `${step} espaços`,
                              }))}
                              onChange={(val) =>
                                updateEditor({
                                  indentRainbowStep: Number(val) as IndentRainbowStep,
                                })
                              }
                            />
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Modo de exibição</strong>
                            <span>
                              Escolha entre faixas com linha guia vertical, apenas preenchimento ou
                              apenas linhas guia (estilo mais limpo).
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <SearchableSelect
                              variant="settings"
                              ariaLabel="Modo de exibição das faixas de indentação"
                              value={settings.editor.indentRainbowDisplayMode}
                              options={INDENT_DISPLAY_MODE_OPTIONS.map((opt) => ({
                                value: opt.value,
                                label: opt.label,
                                description: opt.description,
                              }))}
                              onChange={(indentRainbowDisplayMode) =>
                                updateEditor({ indentRainbowDisplayMode })
                              }
                            />
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Intensidade das faixas</strong>
                            <span>
                              Ajusta a presença visual das cores mantendo conforto de leitura nos
                              modos claro e escuro.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <div
                              className="south-settings-segmented"
                              role="group"
                              aria-label="Intensidade das faixas de indentação"
                            >
                              {INDENT_INTENSITY_OPTIONS.map((option) => {
                                const isActive =
                                  settings.editor.indentRainbowIntensity === option.value;
                                return (
                                  <Tooltip key={option.value} content={option.tooltip} placement="top">
                                    <button
                                      type="button"
                                      className={`south-settings-seg-btn ${isActive ? 'is-active' : ''}`}
                                      onClick={() =>
                                        updateEditor({ indentRainbowIntensity: option.value })
                                      }
                                      aria-pressed={isActive}
                                    >
                                      <span>{option.label}</span>
                                    </button>
                                  </Tooltip>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Sinalizar indentação desalinhada</strong>
                            <span>
                              Destaca de forma sutil linhas cuja quantidade de espaços iniciais não
                              seja múltipla do passo escolhido.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <Tooltip
                              content={
                                settings.editor.indentRainbowHighlightMisaligned
                                  ? 'Ocultar sinalização de indentação desalinhada'
                                  : 'Sinalizar indentação desalinhada'
                              }
                              placement="top"
                            >
                              <div>
                                <ToggleSwitch
                                  checked={settings.editor.indentRainbowHighlightMisaligned}
                                  label="Sinalizar indentação desalinhada"
                                  onChange={(checked) =>
                                    updateEditor({ indentRainbowHighlightMisaligned: checked })
                                  }
                                />
                              </div>
                            </Tooltip>
                          </div>
                        </div>
                      </section>
                    )}

                    {showCard('editor-cursor') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText
                              text="Estilo e Cor do Cursor do Editor"
                              query={searchQuery}
                            />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Personalize o formato e animação do cursor e identifique automaticamente o ambiente da conexão pela cor."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Estilo do cursor</strong>
                            <span>
                              Escolha o formato exibido no ponto de digitação dentro do Editor SQL.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <SearchableSelect
                              variant="settings"
                              ariaLabel="Estilo do cursor do editor"
                              value={settings.editor.cursorStyle}
                              options={EDITOR_CURSOR_STYLE_OPTIONS.map((opt) => ({
                                value: opt.value,
                                label: opt.label,
                                description: opt.description,
                              }))}
                              onChange={(cursorStyle) => updateEditor({ cursorStyle })}
                            />
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Estilo de piscar</strong>
                            <span>
                              Define o comportamento visual de animação enquanto o editor está em
                              foco.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <SearchableSelect
                              variant="settings"
                              ariaLabel="Estilo de piscar do cursor"
                              value={settings.editor.cursorBlinkStyle}
                              options={EDITOR_CURSOR_BLINK_OPTIONS.map((opt) => ({
                                value: opt.value,
                                label: opt.label,
                                description: opt.description,
                              }))}
                              onChange={(cursorBlinkStyle) => updateEditor({ cursorBlinkStyle })}
                            />
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Colorir cursor conforme o ambiente da conexão</strong>
                            <span>
                              Verde em Desenvolvimento, âmbar em Homologação e vermelho em Produção.
                              Sem conexão vinculada, usa a cor padrão do tema.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <Tooltip
                              content={
                                settings.editor.cursorColorByEnvironment
                                  ? 'Usar sempre a cor padrão do tema no cursor'
                                  : 'Ativar coloração automática do cursor por ambiente'
                              }
                              placement="top"
                            >
                              <div>
                                <ToggleSwitch
                                  checked={settings.editor.cursorColorByEnvironment}
                                  label="Colorir cursor conforme o ambiente da conexão"
                                  onChange={(checked) =>
                                    updateEditor({ cursorColorByEnvironment: checked })
                                  }
                                />
                              </div>
                            </Tooltip>
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Destacar linha ativa na cor do ambiente</strong>
                            <span>
                              Aplica fundo discreto na linha atual e borda sutil na numeração para
                              reforçar o contexto da conexão.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <Tooltip
                              content={
                                settings.editor.highlightActiveLineByEnvironment
                                  ? 'Ocultar destaque sutil da linha ativa'
                                  : 'Ativar destaque sutil da linha ativa'
                              }
                              placement="top"
                            >
                              <div>
                                <ToggleSwitch
                                  checked={settings.editor.highlightActiveLineByEnvironment}
                                  label="Destacar linha ativa na cor do ambiente"
                                  onChange={(checked) =>
                                    updateEditor({ highlightActiveLineByEnvironment: checked })
                                  }
                                />
                              </div>
                            </Tooltip>
                          </div>
                        </div>

                        <div className="south-settings-preview-box">
                          <span className="south-settings-preview-label">
                            Preview ao vivo por ambiente
                          </span>
                          <div className="south-cursor-preview-grid">
                            {CURSOR_PREVIEW_ENVIRONMENTS.map(({ env, label }) => {
                              const tone = resolveCursorEnvironmentTone({
                                environment: env,
                                hasConnection: true,
                                colorByEnvironment: settings.editor.cursorColorByEnvironment,
                              });
                              const tokens = resolveCursorColorTokens(tone);
                              return (
                                <div
                                  key={env}
                                  className="south-cursor-preview-item"
                                  style={
                                    {
                                      '--cursor-color': tokens.cursorColor,
                                      '--cursor-block-text': tokens.blockTextColor,
                                      '--active-line-bg': tokens.activeLineBg,
                                      '--active-line-border': tokens.activeLineBorder,
                                    } as React.CSSProperties
                                  }
                                >
                                  <span className="south-cursor-preview-env">
                                    <span
                                      className="south-cursor-preview-dot"
                                      style={{ backgroundColor: tokens.cursorColor }}
                                      aria-hidden="true"
                                    />
                                    <span>{label}</span>
                                  </span>
                                  <div
                                    className="south-cursor-preview-line"
                                    style={{
                                      backgroundColor: settings.editor
                                        .highlightActiveLineByEnvironment
                                        ? tokens.activeLineBg
                                        : 'transparent',
                                      borderLeftColor: settings.editor
                                        .highlightActiveLineByEnvironment
                                        ? tokens.activeLineBorder
                                        : 'transparent',
                                      fontFamily:
                                        EDITOR_FONT_STACKS[settings.editor.fontFamily].stack,
                                    }}
                                  >
                                    <span className="south-tok-keyword">select</span>
                                    <span> </span>
                                    <span className="south-cursor-preview-char-slot">
                                      <span className="south-tok-column">u</span>
                                      <span
                                        className={`south-sql-custom-cursor is-style-${settings.editor.cursorStyle} is-blink-${settings.editor.cursorBlinkStyle}`}
                                        aria-hidden="true"
                                      >
                                        {settings.editor.cursorStyle === 'block' ? 'u' : null}
                                      </span>
                                    </span>
                                    <span className="south-tok-delimiter">.</span>
                                    <span className="south-tok-column">id</span>
                                    <span className="south-tok-keyword"> from</span>
                                    <span className="south-tok-table"> users</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </section>
                    )}

                    {showCard('editor-workspace-layout') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText
                              text="Layout da Área de Consultas (Editor e Resultados)"
                              query={searchQuery}
                            />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Define o posicionamento padrão entre o Editor SQL e a Grade de Resultados em novas abas. Cada aba pode alternar seu layout na sessão sem alterar esta preferência."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Disposição padrão dos painéis</strong>
                            <span>
                              No modo automático para janelas estreitas, os painéis são empilhados
                              temporariamente na vertical sem sobrescrever sua escolha. Atalho
                              rápido: Ctrl+Shift+L.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <SearchableSelect
                              variant="settings"
                              ariaLabel="Layout padrão do Editor e Grade de Resultados"
                              value={settings.editor.workspaceLayoutMode}
                              options={[
                                {
                                  value: 'vertical' as SqlWorkspaceLayoutMode,
                                  label: 'Vertical (Editor acima)',
                                },
                                {
                                  value: 'horizontal' as SqlWorkspaceLayoutMode,
                                  label: 'Horizontal (Editor à esquerda)',
                                },
                                {
                                  value: 'horizontal-reversed' as SqlWorkspaceLayoutMode,
                                  label: 'Horizontal Invertido (Grade à esquerda)',
                                },
                              ]}
                              onChange={(workspaceLayoutMode) =>
                                updateEditor({ workspaceLayoutMode })
                              }
                            />
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Modo &ldquo;Foco Total no Editor&rdquo; ao limpar resultados</strong>
                            <span>
                              Recolhe automaticamente a grade de resultados ao limpar uma aba
                              (liberando 100% da área para o editor) e reabre suavemente na
                              proporção anterior ao executar uma nova consulta.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <ToggleSwitch
                              checked={settings.editor.autoFocusEditorWhenResultsEmpty}
                              label="Recolher grade automaticamente ao limpar resultados"
                              onChange={(checked) =>
                                updateEditor({ autoFocusEditorWhenResultsEmpty: checked })
                              }
                            />
                          </div>
                        </div>
                      </section>
                    )}

                    {showCard('editor-live-diff') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText
                              text="Efeito Visual do Live Diff (Auto-Refresh)"
                              query={searchQuery}
                            />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Define como células alteradas e linhas novas são destacadas na grade durante a atualização automática de consultas."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Modo de destaque das alterações</strong>
                            <span>
                              Você também pode alternar rapidamente clicando no indicador de
                              alterações da barra da grade.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <SearchableSelect
                              variant="settings"
                              ariaLabel="Modo de efeito visual do Live Diff"
                              value={settings.editor.liveDiffEffectMode}
                              options={LIVE_DIFF_EFFECT_OPTIONS.map((opt) => ({
                                value: opt.value,
                                label: opt.label,
                                description: opt.description,
                              }))}
                              onChange={(mode: LiveDiffEffectMode) =>
                                updateEditor({ liveDiffEffectMode: mode })
                              }
                            />
                          </div>
                        </div>

                        <div className="south-live-diff-preview-wrap">
                          <span className="south-live-diff-preview-label">Pré-visualização</span>
                          <div
                            className="south-results-table-wrap south-live-diff-preview"
                            data-live-diff-effect={settings.editor.liveDiffEffectMode}
                          >
                            <table className="south-results-table">
                              <thead>
                                <tr>
                                  <th>Status</th>
                                  <th>Total</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <td>Em andamento</td>
                                  <td
                                    key={`preview-chg-${settings.editor.liveDiffEffectMode}`}
                                    className="is-diff-changed"
                                  >
                                    142 → 158 (+16)
                                  </td>
                                </tr>
                                <tr
                                  key={`preview-add-${settings.editor.liveDiffEffectMode}`}
                                  className="is-diff-added"
                                >
                                  <td>Nova linha</td>
                                  <td>1</td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </section>
                    )}

                    {showCard('editor-match-highlight') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText
                              text="Efeito Visual no Destaque de Valores Iguais"
                              query={searchQuery}
                            />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Define como as ocorrências iguais à célula selecionada são destacadas na grade de resultados, com opção de seguir o mesmo efeito do Auto-Refresh."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <div className="south-settings-label-with-tip">
                              <strong>Modo de destaque de valores iguais</strong>
                              <Tooltip
                                content="A célula selecionada mantém contorno âncora fixo diferenciado das demais ocorrências iguais. No modo Desativado, a contagem clicável permanece visível na barra da grade."
                                placement="top"
                              >
                                <span
                                  className="south-settings-info-icon"
                                  tabIndex={0}
                                  aria-label="Detalhes sobre o destaque visual de valores iguais"
                                >
                                  <Info size={13} />
                                </span>
                              </Tooltip>
                            </div>
                            <span>
                              {settings.editor.matchHighlightEffectMode === 'inherit'
                                ? `Seguindo o Auto-Refresh (${getLiveDiffEffectLabel(effectiveMatchHighlightEffect)}). Você também pode alternar rapidamente pela barra da grade.`
                                : 'Você também pode alternar rapidamente clicando na ação de efeito junto à contagem de iguais na barra da grade.'}
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <SearchableSelect
                              variant="settings"
                              ariaLabel="Modo de efeito visual no destaque de valores iguais"
                              value={settings.editor.matchHighlightEffectMode}
                              options={MATCH_HIGHLIGHT_EFFECT_OPTIONS.map((opt) => ({
                                value: opt.value,
                                label: opt.label,
                                description: opt.description,
                              }))}
                              onChange={(mode: MatchHighlightEffectPreference) =>
                                updateEditor({ matchHighlightEffectMode: mode })
                              }
                            />
                          </div>
                        </div>

                        <div className="south-live-diff-preview-wrap">
                          <div className="south-match-preview-header">
                            <span className="south-live-diff-preview-label">Pré-visualização</span>
                            <div className="south-match-preview-legend">
                              <span className="south-match-legend-item">
                                <span className="south-match-legend-swatch is-anchor" aria-hidden="true" />
                                <span>Célula âncora</span>
                              </span>
                              <span className="south-match-legend-item">
                                <span className="south-match-legend-swatch is-occurrence" aria-hidden="true" />
                                <span>
                                  Ocorrência igual —{' '}
                                  {getLiveDiffEffectLabel(effectiveMatchHighlightEffect)}
                                </span>
                              </span>
                              <Tooltip
                                content="Reproduzir novamente a pré-visualização do efeito"
                                placement="top"
                              >
                                <button
                                  type="button"
                                  className="south-match-preview-replay"
                                  aria-label="Reproduzir novamente a pré-visualização do efeito"
                                  onClick={() => setMatchPreviewTick((tick) => tick + 1)}
                                >
                                  <RefreshCw size={11} />
                                </button>
                              </Tooltip>
                            </div>
                          </div>
                          <div
                            className="south-results-table-wrap south-live-diff-preview south-match-highlight-preview"
                            data-match-highlight-effect={effectiveMatchHighlightEffect}
                          >
                            <table className="south-results-table">
                              <thead>
                                <tr>
                                  <th>Empresa</th>
                                  <th>Situação</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <td>Empresa Alpha</td>
                                  <td className="is-active-cell is-match-anchor">ATIVO</td>
                                </tr>
                                <tr>
                                  <td>Empresa Beta</td>
                                  <td>INATIVO</td>
                                </tr>
                                <tr>
                                  <td>Empresa Gama</td>
                                  <td
                                    key={`preview-match-${effectiveMatchHighlightEffect}-${matchPreviewTick}`}
                                    className="is-match-cell"
                                  >
                                    ATIVO
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </section>
                    )}

                    {showCard('editor-grid-copy') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText
                              text="Estilo Padrão de Cópia na Grade (Ctrl+C)"
                              query={searchQuery}
                            />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Escolha o formato aplicado automaticamente ao copiar células ou linhas da Grade de Resultados com Ctrl+C."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Formato padrão do Ctrl+C</strong>
                            <span>
                              O atalho Ctrl+Shift+C copia sempre com cabeçalho. Você também pode
                              definir o padrão direto no menu de contexto da grade usando o ícone de
                              estrela.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <SearchableSelect
                              variant="settings"
                              ariaLabel="Formato padrão de cópia da grade"
                              value={settings.editor.defaultCopyFormat}
                              options={GRID_COPY_FORMAT_OPTIONS.map((opt) => ({
                                value: opt.value,
                                label: opt.label,
                                description: opt.description,
                              }))}
                              onChange={(format: GridCopyFormat) =>
                                updateEditor({ defaultCopyFormat: format })
                              }
                            />
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Célula única sempre em texto puro</strong>
                            <span>
                              Quando ativado, copiar uma única célula isolada retorna apenas o valor
                              limpo, mesmo em formatos estruturados como JSON, Markdown ou INSERT.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <ToggleSwitch
                              checked={settings.editor.copySingleCellPlainText}
                              label="Copiar célula única sempre em texto puro"
                              onChange={(checked) =>
                                updateEditor({ copySingleCellPlainText: checked })
                              }
                            />
                          </div>
                        </div>

                        <div className="south-copy-preview-wrap">
                          <span className="south-copy-preview-label">
                            Prévia do texto copiado (exemplo 2×2)
                          </span>
                          <pre className="south-copy-preview-box" aria-label="Prévia do formato de cópia">
                            {buildGridCopyPreview(settings.editor.defaultCopyFormat, {
                              singleCellPlainText: settings.editor.copySingleCellPlainText,
                            })}
                          </pre>
                        </div>
                      </section>
                    )}
                  </>
                )}

                {activeSection === 'security' && (
                  <>
                    {showCard('security-destructive') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText
                              text="Proteção contra Comandos Destrutivos"
                              query={searchQuery}
                            />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Define políticas por ambiente para alterações em lote, comandos sem filtro e remoção estrutural."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        {DESTRUCTIVE_ENVIRONMENTS.map(({ env, label, description }) => (
                          <div key={env} className="south-settings-row">
                            <div className="south-settings-row-info">
                              <strong>{label}</strong>
                              <span>{description}</span>
                            </div>
                            <div className="south-settings-control">
                              <SearchableSelect
                                variant="settings"
                                ariaLabel={`Política de proteção para ${label}`}
                                value={settings.security.destructivePolicies[env]}
                                options={DESTRUCTIVE_POLICY_OPTIONS}
                                onChange={(policy) =>
                                  updateSecurity({
                                    destructivePolicies: {
                                      [env]: policy,
                                    },
                                  })
                                }
                              />
                            </div>
                          </div>
                        ))}

                        <div className="south-settings-inline-note">
                          <Info size={14} />
                          <span>
                            Cada conexão pode sobrescrever a política do seu ambiente na tela de
                            edição da conexão.
                          </span>
                        </div>
                      </section>
                    )}

                    {showCard('security-transactions') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText
                              text="Controle de Transações Padrão"
                              query={searchQuery}
                            />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Define o modo transacional padrão aplicado ao abrir novas abas conforme o ambiente da conexão e o nível de isolamento inicial."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        {DESTRUCTIVE_ENVIRONMENTS.map(({ env, label }) => (
                          <div key={`tx-${env}`} className="south-settings-row">
                            <div className="south-settings-row-info">
                              <strong>{label}</strong>
                              <span>
                                Modo inicial aplicado a novas abas abertas neste ambiente.
                              </span>
                            </div>
                            <div className="south-settings-control">
                              <SearchableSelect
                                variant="settings"
                                ariaLabel={`Modo transacional padrão para ${label}`}
                                value={settings.security.transactionModes[env]}
                                options={TRANSACTION_MODE_OPTIONS}
                                onChange={(mode) =>
                                  updateSecurity({
                                    transactionModes: {
                                      [env]: mode,
                                    },
                                  })
                                }
                              />
                            </div>
                          </div>
                        ))}

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Nível de isolamento padrão</strong>
                            <span>
                              Aplicado ao iniciar transações manuais ou inteligentes em novas abas.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <SearchableSelect
                              variant="settings"
                              ariaLabel="Nível de isolamento padrão"
                              value={settings.security.defaultIsolationLevel}
                              options={TRANSACTION_ISOLATION_OPTIONS}
                              onChange={(defaultIsolationLevel) =>
                                updateSecurity({
                                  defaultIsolationLevel,
                                })
                              }
                            />
                          </div>
                        </div>
                      </section>
                    )}

                    {showCard('security-environment') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText text="Alertas por Ambiente" query={searchQuery} />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Exibe sinalização visual para conexões de Produção e protege contra desconexões acidentais."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Exibir faixa de alerta em conexões de Produção</strong>
                            <span>
                              Mantém uma barra de atenção visível no topo enquanto uma conexão de
                              Produção estiver selecionada.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <ToggleSwitch
                              checked={settings.security.showProductionBanner}
                              label="Exibir faixa de alerta em conexões de Produção"
                              onChange={(checked) =>
                                updateSecurity({ showProductionBanner: checked })
                              }
                            />
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Confirmar antes de encerrar sessão ativa</strong>
                            <span>
                              Solicita confirmação ao clicar em Desconectar quando houver consultas
                              em aberto.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <ToggleSwitch
                              checked={settings.security.confirmBeforeDisconnect}
                              label="Confirmar antes de encerrar sessão ativa"
                              onChange={(checked) =>
                                updateSecurity({ confirmBeforeDisconnect: checked })
                              }
                            />
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Notificar quando houver alterações pendentes em segundo plano</strong>
                            <span>
                              Envia uma notificação do sistema se você minimizar ou sair do
                              aplicativo com alterações aguardando confirmação ou reversão.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <ToggleSwitch
                              checked={settings.security.notifyPendingTransactionOnBlur}
                              label="Notificar quando houver alterações pendentes em segundo plano"
                              onChange={(checked) =>
                                updateSecurity({ notifyPendingTransactionOnBlur: checked })
                              }
                            />
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Lembrete periódico de alteração pendente</strong>
                            <span>
                              Repete o aviso enquanto o aplicativo permanecer fora de foco e houver
                              alterações pendentes.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <SearchableSelect
                              variant="settings"
                              ariaLabel="Intervalo de lembrete periódico de alteração pendente"
                              value={String(settings.security.pendingTransactionReminderMinutes)}
                              options={TX_REMINDER_SELECT_OPTIONS}
                              disabled={!settings.security.notifyPendingTransactionOnBlur}
                              onChange={(val) =>
                                updateSecurity({ pendingTransactionReminderMinutes: Number(val) })
                              }
                            />
                          </div>
                        </div>
                      </section>
                    )}
                  </>
                )}

                {activeSection === 'backup' && (
                  <>
                    {showCard('backup-transfer') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText
                              text="Exportar e Importar Preferências"
                              query={searchQuery}
                            />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Salve ou restaure suas preferências pessoais em arquivo sem incluir senhas ou conexões."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Incluir preferência de tema na exportação</strong>
                            <span>
                              Salva também o modo de tema escolhido junto com as demais
                              configurações do aplicativo.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <ToggleSwitch
                              checked={settings.backup.includeThemeInExport}
                              label="Incluir preferência de tema na exportação"
                              onChange={(checked) =>
                                updateBackup({ includeThemeInExport: checked })
                              }
                            />
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Arquivo de preferências</strong>
                            <span>
                              {formattedLastExport
                                ? `Última exportação realizada em ${formattedLastExport}.`
                                : 'Nenhuma exportação registrada ainda neste computador.'}
                            </span>
                          </div>
                          <div className="south-settings-actions-row">
                            <button
                              type="button"
                              className="south-btn south-btn-compact"
                              onClick={handleExportSettings}
                            >
                              <Download size={13} />
                              <span>Exportar preferências</span>
                            </button>

                            <button
                              type="button"
                              className="south-btn south-btn-compact"
                              onClick={() => fileInputRef.current?.click()}
                            >
                              <Upload size={13} />
                              <span>Importar preferências</span>
                            </button>
                            <input
                              ref={fileInputRef}
                              type="file"
                              accept=".json,application/json"
                              className="south-settings-hidden-input"
                              onChange={handleImportFileChange}
                              aria-label="Selecionar arquivo de preferências"
                            />
                          </div>
                        </div>
                      </section>
                    )}

                    {onOpenImportConnections &&
                      (!hasSearch ||
                        searchQuery.toLowerCase().includes('import') ||
                        searchQuery.toLowerCase().includes('conex')) && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText
                              text="Importar conexões de outros clientes"
                              query={searchQuery}
                            />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Localize e traga conexões de DBeaver, pgAdmin, HeidiSQL, DataGrip, arquivos de ambiente ou texto colado sem copiar senhas."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Assistente de importação</strong>
                            <span>
                              Você poderá revisar nomes, grupos, ambientes e duplicidades antes de
                              salvar.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <button
                              type="button"
                              className="south-btn south-btn-compact"
                              onClick={() => {
                                onClose();
                                onOpenImportConnections();
                              }}
                            >
                              <Upload size={13} />
                              <span>Importar conexões</span>
                            </button>
                          </div>
                        </div>
                      </section>
                    )}

                    {showCard('backup-maintenance') && (
                      <section className="south-settings-card">
                        <div className="south-settings-card-head">
                          <h4>
                            <HighlightedText text="Cache Local e Restauração" query={searchQuery} />
                          </h4>
                          <p>
                            <HighlightedText
                              text="Limpe a memória temporária da árvore de objetos ou restaure todas as opções de fábrica."
                              query={searchQuery}
                            />
                          </p>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Limpar memória temporária de objetos</strong>
                            <span>
                              Remove apenas o carregamento temporário da árvore de objetos; suas
                              conexões e consultas permanecem intactas.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            <button
                              type="button"
                              className="south-btn south-btn-compact"
                              onClick={handleClearCache}
                            >
                              <Trash2 size={13} />
                              <span>Limpar cache</span>
                            </button>
                          </div>
                        </div>

                        <div className="south-settings-row">
                          <div className="south-settings-row-info">
                            <strong>Restaurar todas as configurações padrão</strong>
                            <span>
                              Volta todas as seções de preferências ao estado original de fábrica.
                            </span>
                          </div>
                          <div className="south-settings-control">
                            {confirmResetAll ? (
                              <div className="south-settings-actions-row">
                                <button
                                  type="button"
                                  className="south-btn south-btn-compact"
                                  onClick={() => setConfirmResetAll(false)}
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  className="south-btn south-btn-danger south-btn-compact"
                                  onClick={() => {
                                    resetAll();
                                    setConfirmResetAll(false);
                                    setBackupFeedback({
                                      tone: 'info',
                                      message:
                                        'Todas as preferências foram restauradas para o padrão original.',
                                    });
                                  }}
                                >
                                  Confirmar restauração
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="south-btn south-btn-danger south-btn-compact"
                                onClick={() => setConfirmResetAll(true)}
                              >
                                <RotateCcw size={13} />
                                <span>Restaurar tudo</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </section>
                    )}

                    {backupFeedback && (
                      <div
                        className={`south-settings-feedback is-${backupFeedback.tone}`}
                        role="status"
                        aria-live="polite"
                      >
                        <Info size={14} />
                        <span>{backupFeedback.message}</span>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>

        <div className="south-modal-footer south-settings-footer">
          <div className="south-settings-footer-meta">
            <span className="south-settings-version">South v{appVersion}</span>
            {resolvedUpdateStatus && (
              <span className="south-settings-update-status" role="status" aria-live="polite">
                {resolvedUpdateStatus}
              </span>
            )}
          </div>

          <div className="south-modal-footer-right">
            <button
              type="button"
              className="south-btn"
              disabled={isUpdateBusy}
              onClick={handleCheckUpdatesClick}
            >
              <RefreshCw
                size={14}
                className={updateStatus?.state === 'checking' ? 'south-spin' : ''}
              />
              <span>
                {updateStatus?.state === 'checking' ? 'Verificando...' : 'Verificar atualizações'}
              </span>
            </button>
            <button type="button" className="south-btn south-btn-primary" onClick={onClose}>
              <Check size={14} />
              <span>Fechar</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
