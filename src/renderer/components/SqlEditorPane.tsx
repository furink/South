import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Database,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Wand2,
  X,
} from 'lucide-react';
import type { DestructiveActionPolicy, QueryTabDatabaseContext } from '../../shared/database';
import type { ConnectionEnvironment, DatabaseEngine } from '../../shared/ipc';
import type { ExecuteTabQueryOptions, QueryTab } from '../stores/useQueryTabsStore';
import { filterComboboxOptions } from '../utils/comboboxUtils';
import {
  extractStatementAtCursor,
  getAutocompleteSuggestions,
  tokenizeSql,
  type AutocompleteItem,
  type SqlFormatterStyle,
} from '../utils/sqlTools';
import { DestructiveGuardModal } from './DestructiveGuardModal';
import { Tooltip } from './Tooltip';

export interface ActiveDatabaseTriggerLabel {
  primary: string;
  secondary?: string;
  isCustom: boolean;
}

export function formatActiveDatabaseTriggerLabel(params: {
  engine?: DatabaseEngine;
  activeDatabase?: string;
  activeSchema?: string;
  defaultDatabase?: string;
}): ActiveDatabaseTriggerLabel {
  const { engine = 'postgresql', activeDatabase, activeSchema, defaultDatabase } = params;

  if (engine === 'postgresql') {
    const fallbackDb = defaultDatabase?.trim() || 'postgres';
    const effectiveDb = activeDatabase?.trim() || fallbackDb;
    const effectiveSchema = activeSchema?.trim() || 'public';
    const isCustom = effectiveDb !== fallbackDb || effectiveSchema !== 'public';
    return {
      primary: effectiveDb,
      secondary: effectiveSchema,
      isCustom,
    };
  }

  const fallbackDb = defaultDatabase?.trim() || '';
  const effectiveDb = activeDatabase?.trim() || fallbackDb;
  const isCustom = Boolean(
    effectiveDb && (!fallbackDb || effectiveDb.toLowerCase() !== fallbackDb.toLowerCase()),
  );
  return {
    primary: effectiveDb || 'Base padrão',
    isCustom,
  };
}

interface SqlEditorPaneProps {
  tabs: QueryTab[];
  activeTab: QueryTab | null;
  connectionEngine?: DatabaseEngine;
  defaultDatabase?: string;
  availableDatabases?: readonly string[];
  availableSchemas?: readonly string[];
  isLoadingDatabases?: boolean;
  isLoadingSchemas?: boolean;
  databaseListError?: string | null;
  connectionEnvironment: ConnectionEnvironment;
  connectionPolicyOverride?: DestructiveActionPolicy;
  connectionName?: string;
  autocompleteItems: AutocompleteItem[];
  formatterStyle: SqlFormatterStyle;
  onSelectTab: (tabId: string) => void;
  onNewTab: () => void;
  onCloseTab: (tabId: string) => void;
  onSqlChange: (tabId: string, sql: string) => void;
  onMaxRowsChange: (tabId: string, maxRows: number) => void;
  onDatabaseContextChange?: (tabId: string, context: QueryTabDatabaseContext) => void;
  onRefreshDatabases?: () => void;
  onRefreshSchemas?: () => void;
  onOpenDatabaseSelector?: () => void;
  onFormat: (tabId: string) => void;
  onFormatterStyleChange: (style: SqlFormatterStyle) => void;
  onExecute: (tabId: string, options?: ExecuteTabQueryOptions) => void;
  onEstimateAffectedRows: (tabId: string) => void;
  onCancel: (tabId: string) => void;
  onDismissConfirmation: (tabId: string) => void;
}

const ROW_LIMIT_OPTIONS = [100, 500, 1000, 5000] as const;

const FORMATTER_STYLE_OPTIONS: ReadonlyArray<{
  value: SqlFormatterStyle;
  label: string;
  description: string;
}> = [
  {
    value: 'classic',
    label: 'Clássico',
    description: 'Padrão Clássico: palavras-chave em maiúsculas em linhas compactas',
  },
  {
    value: 'south',
    label: 'South',
    description: 'Padrão South: minúsculas, cláusulas isoladas e vírgula à esquerda',
  },
];

const KIND_LABELS: Record<AutocompleteItem['kind'], string> = {
  table: 'Tabela',
  view: 'View',
  column: 'Coluna',
  schema: 'Schema',
  keyword: 'SQL',
};

export function SqlEditorPane({
  tabs,
  activeTab,
  connectionEngine = 'postgresql',
  defaultDatabase = '',
  availableDatabases = [],
  availableSchemas = [],
  isLoadingDatabases = false,
  isLoadingSchemas = false,
  databaseListError = null,
  connectionEnvironment,
  connectionPolicyOverride,
  connectionName,
  autocompleteItems,
  formatterStyle,
  onSelectTab,
  onNewTab,
  onCloseTab,
  onSqlChange,
  onMaxRowsChange,
  onDatabaseContextChange,
  onRefreshDatabases,
  onRefreshSchemas,
  onOpenDatabaseSelector,
  onFormat,
  onFormatterStyleChange,
  onExecute,
  onEstimateAffectedRows,
  onCancel,
  onDismissConfirmation,
}: SqlEditorPaneProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const dbSelectorRef = useRef<HTMLDivElement | null>(null);
  const dbSearchInputRef = useRef<HTMLInputElement | null>(null);
  const dbListboxId = useId();

  const [hasSelection, setHasSelection] = useState(false);
  const [cursorPos, setCursorPos] = useState(0);
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [selectedSuggestionIdx, setSelectedSuggestionIdx] = useState(0);
  const [isDbSelectorOpen, setIsDbSelectorOpen] = useState(false);
  const [dbSelectorSection, setDbSelectorSection] = useState<'database' | 'schema'>('database');
  const [dbFilterQuery, setDbFilterQuery] = useState('');
  const [highlightedContextIdx, setHighlightedContextIdx] = useState(0);

  const tokens = useMemo(() => tokenizeSql(activeTab?.sql ?? ''), [activeTab?.sql]);
  const lineCount = useMemo(() => {
    const text = activeTab?.sql ?? '';
    return Math.max(1, text.split('\n').length);
  }, [activeTab?.sql]);

  const effectiveActiveDatabase = useMemo(() => {
    const tabDb = activeTab?.database?.trim();
    if (tabDb) return tabDb;
    const defDb = defaultDatabase.trim();
    if (defDb) return defDb;
    return connectionEngine === 'postgresql' ? 'postgres' : '';
  }, [activeTab?.database, defaultDatabase, connectionEngine]);

  const effectiveActiveSchema = useMemo(() => {
    if (connectionEngine === 'mysql') {
      return effectiveActiveDatabase;
    }
    const tabSchema = activeTab?.schema?.trim();
    if (tabSchema) return tabSchema;
    return connectionEngine === 'postgresql' ? 'public' : '';
  }, [activeTab?.schema, connectionEngine, effectiveActiveDatabase]);

  const triggerLabel = useMemo(
    () =>
      formatActiveDatabaseTriggerLabel({
        engine: connectionEngine,
        activeDatabase: activeTab?.database,
        activeSchema: activeTab?.schema,
        defaultDatabase,
      }),
    [connectionEngine, activeTab?.database, activeTab?.schema, defaultDatabase],
  );

  const isPostgresEngine = connectionEngine === 'postgresql';
  const activeSection: 'database' | 'schema' = isPostgresEngine ? dbSelectorSection : 'database';

  const rawSectionOptions = useMemo(() => {
    if (activeSection === 'schema') {
      const merged = new Set<string>(availableSchemas);
      if (effectiveActiveSchema) merged.add(effectiveActiveSchema);
      if (merged.size === 0 && isPostgresEngine) merged.add('public');
      return Array.from(merged);
    }
    const merged = new Set<string>(availableDatabases);
    if (defaultDatabase.trim()) merged.add(defaultDatabase.trim());
    if (effectiveActiveDatabase) merged.add(effectiveActiveDatabase);
    return Array.from(merged).sort((a, b) => a.localeCompare(b));
  }, [
    activeSection,
    availableSchemas,
    availableDatabases,
    defaultDatabase,
    effectiveActiveDatabase,
    effectiveActiveSchema,
    isPostgresEngine,
  ]);

  const filteredContextOptions = useMemo(
    () => filterComboboxOptions(rawSectionOptions, dbFilterQuery),
    [rawSectionOptions, dbFilterQuery],
  );

  useEffect(() => {
    setIsDbSelectorOpen(false);
    setDbFilterQuery('');
    setDbSelectorSection('database');
  }, [activeTab?.id]);

  useEffect(() => {
    if (!isDbSelectorOpen) return;

    const handleOutsideMouseDown = (event: MouseEvent) => {
      if (
        dbSelectorRef.current &&
        event.target instanceof Node &&
        !dbSelectorRef.current.contains(event.target)
      ) {
        setIsDbSelectorOpen(false);
        setDbFilterQuery('');
      }
    };

    document.addEventListener('mousedown', handleOutsideMouseDown);
    return () => document.removeEventListener('mousedown', handleOutsideMouseDown);
  }, [isDbSelectorOpen]);

  useEffect(() => {
    if (!isDbSelectorOpen) return;
    const currentSelected =
      activeSection === 'schema' ? effectiveActiveSchema : effectiveActiveDatabase;
    const idx = filteredContextOptions.findIndex(
      (opt) => opt.toLowerCase() === currentSelected.toLowerCase(),
    );
    setHighlightedContextIdx(idx >= 0 ? idx : 0);
  }, [
    isDbSelectorOpen,
    activeSection,
    filteredContextOptions,
    effectiveActiveDatabase,
    effectiveActiveSchema,
  ]);

  const suggestions = useMemo(() => {
    if (!showAutocomplete || !activeTab) return [];
    return getAutocompleteSuggestions(activeTab.sql, cursorPos, autocompleteItems, {
      activeDatabase: effectiveActiveDatabase || undefined,
      activeSchema: effectiveActiveSchema || undefined,
    });
  }, [
    showAutocomplete,
    activeTab,
    cursorPos,
    autocompleteItems,
    effectiveActiveDatabase,
    effectiveActiveSchema,
  ]);

  const closeDbSelector = () => {
    setIsDbSelectorOpen(false);
    setDbFilterQuery('');
  };

  const toggleDbSelector = () => {
    if (!activeTab || activeTab.isRunning) return;
    if (isDbSelectorOpen) {
      closeDbSelector();
      return;
    }
    setDbFilterQuery('');
    setIsDbSelectorOpen(true);
    onOpenDatabaseSelector?.();
    window.requestAnimationFrame(() => {
      dbSearchInputRef.current?.focus();
    });
  };

  const handleSelectContextOption = (chosen: string) => {
    if (!activeTab || !onDatabaseContextChange) {
      closeDbSelector();
      return;
    }
    if (activeSection === 'schema') {
      onDatabaseContextChange(activeTab.id, {
        database: effectiveActiveDatabase || undefined,
        schema: chosen,
      });
    } else if (isPostgresEngine) {
      const nextSchema =
        chosen === effectiveActiveDatabase ? effectiveActiveSchema || 'public' : 'public';
      onDatabaseContextChange(activeTab.id, {
        database: chosen,
        schema: nextSchema,
      });
    } else {
      onDatabaseContextChange(activeTab.id, {
        database: chosen,
      });
    }
    closeDbSelector();
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const handleDbSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeDbSelector();
      textareaRef.current?.focus();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (filteredContextOptions.length > 0) {
        setHighlightedContextIdx((prev) => (prev + 1) % filteredContextOptions.length);
      }
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (filteredContextOptions.length > 0) {
        setHighlightedContextIdx((prev) =>
          prev <= 0 ? filteredContextOptions.length - 1 : prev - 1,
        );
      }
      return;
    }
    if (event.key === 'Enter' && filteredContextOptions.length > 0) {
      event.preventDefault();
      const chosen = filteredContextOptions[highlightedContextIdx] ?? filteredContextOptions[0];
      if (chosen) {
        handleSelectContextOption(chosen);
      }
    }
  };

  const syncScroll = () => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = textarea.scrollTop;
      highlightRef.current.scrollLeft = textarea.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = textarea.scrollTop;
    }
  };

  const updateSelectionState = () => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    setHasSelection(textarea.selectionStart !== textarea.selectionEnd);
    setCursorPos(textarea.selectionStart);
  };

  const getSqlToExecute = (): string | undefined => {
    const textarea = textareaRef.current;
    if (!textarea || !activeTab) return undefined;
    if (textarea.selectionStart !== textarea.selectionEnd) {
      const selected = activeTab.sql.slice(textarea.selectionStart, textarea.selectionEnd).trim();
      return selected || undefined;
    }
    const statement = extractStatementAtCursor(activeTab.sql, textarea.selectionStart);
    return statement || undefined;
  };

  const applySuggestion = (item: AutocompleteItem) => {
    const textarea = textareaRef.current;
    if (!textarea || !activeTab) return;

    const pos = textarea.selectionStart;
    const before = activeTab.sql.slice(0, pos);
    const after = activeTab.sql.slice(pos);
    const match = before.match(/([A-Za-z_][A-Za-z0-9_$]*)$/);
    const replaceStart = match ? pos - match[1].length : pos;

    const nextSql = `${activeTab.sql.slice(0, replaceStart)}${item.label}${after}`;
    const nextCursorPos = replaceStart + item.label.length;

    onSqlChange(activeTab.id, nextSql);
    setShowAutocomplete(false);
    setSelectedSuggestionIdx(0);

    window.requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(nextCursorPos, nextCursorPos);
        setCursorPos(nextCursorPos);
      }
    });
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!activeTab) return;

    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      onExecute(activeTab.id, {
        selectedSql: getSqlToExecute(),
        environment: connectionEnvironment,
        connectionPolicyOverride,
        connectionName,
      });
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      onFormat(activeTab.id);
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
      e.preventDefault();
      setCursorPos(e.currentTarget.selectionStart);
      setSelectedSuggestionIdx(0);
      setShowAutocomplete(true);
      return;
    }

    if (showAutocomplete && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedSuggestionIdx((prev) => (prev + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedSuggestionIdx((prev) => (prev - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = suggestions[selectedSuggestionIdx] ?? suggestions[0];
        if (chosen) applySuggestion(chosen);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowAutocomplete(false);
        return;
      }
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const textarea = e.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const nextSql = `${activeTab.sql.slice(0, start)}  ${activeTab.sql.slice(end)}`;
      onSqlChange(activeTab.id, nextSql);
      window.requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.setSelectionRange(start + 2, start + 2);
        }
      });
    }
  };

  return (
    <section className="south-sql-pane" aria-label="Editor de consultas SQL">
      <div className="south-query-tabs-bar">
        <div className="south-query-tabs-list" role="tablist">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab?.id;
            return (
              <div
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                tabIndex={0}
                className={`south-query-tab ${isActive ? 'is-active' : ''}`}
                onClick={() => onSelectTab(tab.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectTab(tab.id);
                  }
                }}
              >
                {tab.isRunning && <Loader2 size={12} className="south-spin" />}
                <span className="south-query-tab-title">{tab.title}</span>
                <Tooltip content="Fechar aba">
                  <button
                    type="button"
                    className="south-query-tab-close"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tab.id);
                    }}
                    aria-label={`Fechar ${tab.title}`}
                  >
                    <X size={12} />
                  </button>
                </Tooltip>
              </div>
            );
          })}
        </div>

        <Tooltip content="Nova aba de consulta">
          <button
            type="button"
            className="south-icon-btn south-icon-btn-sm"
            onClick={onNewTab}
            aria-label="Nova aba de consulta"
          >
            <Plus size={14} />
          </button>
        </Tooltip>
      </div>

      {activeTab && (
        <>
          <div className="south-sql-toolbar">
            <div className="south-sql-toolbar-left">
              {activeTab.isRunning ? (
                <button
                  type="button"
                  className="south-btn south-btn-danger south-btn-compact"
                  onClick={() => onCancel(activeTab.id)}
                >
                  <Square size={12} />
                  <span>Cancelar</span>
                </button>
              ) : (
                <Tooltip content="Executar consulta no cursor ou seleção (Ctrl+Enter)">
                  <button
                    type="button"
                    className="south-btn south-btn-primary south-btn-compact"
                    onClick={() =>
                      onExecute(activeTab.id, {
                        selectedSql: getSqlToExecute(),
                        environment: connectionEnvironment,
                        connectionPolicyOverride,
                        connectionName,
                      })
                    }
                  >
                    <Play size={12} />
                    <span>{hasSelection ? 'Executar Seleção' : 'Executar'}</span>
                  </button>
                </Tooltip>
              )}

              <div className="south-format-control">
                <Tooltip
                  content={`Formatar SQL no padrão ${formatterStyle === 'south' ? 'South' : 'Clássico'} (Ctrl+Shift+F)`}
                >
                  <button
                    type="button"
                    className="south-btn south-btn-compact"
                    onClick={() => onFormat(activeTab.id)}
                  >
                    <Wand2 size={12} />
                    <span>Formatar</span>
                  </button>
                </Tooltip>

                <div
                  className="south-format-style-switch"
                  role="group"
                  aria-label="Padrão de formatação SQL"
                >
                  {FORMATTER_STYLE_OPTIONS.map((option) => {
                    const isActive = formatterStyle === option.value;
                    return (
                      <Tooltip key={option.value} content={option.description}>
                        <button
                          type="button"
                          className={`south-format-style-btn ${isActive ? 'is-active' : ''}`}
                          onClick={() => onFormatterStyleChange(option.value)}
                          aria-pressed={isActive}
                        >
                          <span>{option.label}</span>
                        </button>
                      </Tooltip>
                    );
                  })}
                </div>
              </div>

              <Tooltip content="Sugestões contextuais (Ctrl+Espaço)">
                <button
                  type="button"
                  className="south-btn south-btn-compact"
                  onClick={() => {
                    setSelectedSuggestionIdx(0);
                    setShowAutocomplete((prev) => !prev);
                    textareaRef.current?.focus();
                  }}
                >
                  <Sparkles size={12} />
                  <span>Sugestões</span>
                </button>
              </Tooltip>

              {onDatabaseContextChange && (
                <div className="south-db-selector" ref={dbSelectorRef}>
                  <Tooltip
                    disabled={isDbSelectorOpen}
                    content={
                      activeTab.isRunning
                        ? 'Aguarde o término da consulta para alterar a base ativa'
                        : isPostgresEngine
                          ? 'Selecionar base de dados e esquema ativos desta aba'
                          : 'Selecionar base de dados ativa desta aba'
                    }
                  >
                    <button
                      type="button"
                      className={`south-btn south-btn-compact south-db-selector-trigger ${
                        triggerLabel.isCustom ? 'is-custom' : ''
                      } ${isDbSelectorOpen ? 'is-open' : ''}`}
                      onClick={toggleDbSelector}
                      disabled={activeTab.isRunning}
                      aria-haspopup="listbox"
                      aria-expanded={isDbSelectorOpen}
                      aria-controls={isDbSelectorOpen ? dbListboxId : undefined}
                      aria-label={
                        triggerLabel.secondary
                          ? `Base ativa da aba: ${triggerLabel.primary}, esquema ${triggerLabel.secondary}`
                          : `Base ativa da aba: ${triggerLabel.primary}`
                      }
                    >
                      <Database size={12} className="south-db-selector-icon" />
                      <span className="south-db-selector-value">
                        <span className="south-db-selector-primary">{triggerLabel.primary}</span>
                        {triggerLabel.secondary && (
                          <>
                            <span className="south-db-selector-sep" aria-hidden="true">
                              /
                            </span>
                            <span className="south-db-selector-secondary">
                              {triggerLabel.secondary}
                            </span>
                          </>
                        )}
                      </span>
                      <ChevronDown size={12} className="south-db-selector-chevron" />
                    </button>
                  </Tooltip>

                  {isDbSelectorOpen && (
                    <div
                      className="south-db-selector-dropdown"
                      role="dialog"
                      aria-label="Seleção de base ativa da aba"
                    >
                      <div className="south-db-selector-header">
                        {isPostgresEngine ? (
                          <div
                            className="south-db-selector-tabs"
                            role="tablist"
                            aria-label="Escopo de contexto PostgreSQL"
                          >
                            <button
                              type="button"
                              role="tab"
                              aria-selected={activeSection === 'database'}
                              className={`south-db-selector-tab ${
                                activeSection === 'database' ? 'is-active' : ''
                              }`}
                              onClick={() => {
                                setDbSelectorSection('database');
                                setDbFilterQuery('');
                                dbSearchInputRef.current?.focus();
                              }}
                            >
                              Base de dados
                            </button>
                            <button
                              type="button"
                              role="tab"
                              aria-selected={activeSection === 'schema'}
                              className={`south-db-selector-tab ${
                                activeSection === 'schema' ? 'is-active' : ''
                              }`}
                              onClick={() => {
                                setDbSelectorSection('schema');
                                setDbFilterQuery('');
                                dbSearchInputRef.current?.focus();
                              }}
                            >
                              Esquema
                            </button>
                          </div>
                        ) : (
                          <span className="south-db-selector-title">Base ativa nesta aba</span>
                        )}

                        {((activeSection === 'database' && onRefreshDatabases) ||
                          (activeSection === 'schema' && onRefreshSchemas)) && (
                          <Tooltip
                            content={
                              activeSection === 'schema'
                                ? 'Atualizar lista de esquemas'
                                : 'Atualizar lista de bases'
                            }
                            placement="top"
                          >
                            <button
                              type="button"
                              className="south-icon-btn south-icon-btn-sm"
                              disabled={
                                activeSection === 'schema' ? isLoadingSchemas : isLoadingDatabases
                              }
                              onClick={() => {
                                if (activeSection === 'schema') {
                                  onRefreshSchemas?.();
                                } else {
                                  onRefreshDatabases?.();
                                }
                              }}
                              aria-label={
                                activeSection === 'schema'
                                  ? 'Atualizar lista de esquemas'
                                  : 'Atualizar lista de bases'
                              }
                            >
                              <RefreshCw
                                size={12}
                                className={
                                  (activeSection === 'schema' ? isLoadingSchemas : isLoadingDatabases)
                                    ? 'south-spin'
                                    : ''
                                }
                              />
                            </button>
                          </Tooltip>
                        )}
                      </div>

                      <div className="south-db-selector-search">
                        <Search size={12} className="south-db-selector-search-icon" />
                        <input
                          ref={dbSearchInputRef}
                          type="text"
                          value={dbFilterQuery}
                          onChange={(e) => {
                            setDbFilterQuery(e.target.value);
                            setHighlightedContextIdx(0);
                          }}
                          onKeyDown={handleDbSearchKeyDown}
                          placeholder={
                            activeSection === 'schema'
                              ? 'Filtrar esquemas...'
                              : 'Filtrar bases de dados...'
                          }
                          aria-label={
                            activeSection === 'schema'
                              ? 'Filtrar esquemas disponíveis'
                              : 'Filtrar bases de dados disponíveis'
                          }
                        />
                        {dbFilterQuery && (
                          <Tooltip content="Limpar filtro" placement="top">
                            <button
                              type="button"
                              className="south-db-selector-clear"
                              onClick={() => {
                                setDbFilterQuery('');
                                dbSearchInputRef.current?.focus();
                              }}
                              aria-label="Limpar filtro"
                            >
                              <X size={11} />
                            </button>
                          </Tooltip>
                        )}
                      </div>

                      {activeSection === 'database' && databaseListError && (
                        <div className="south-db-selector-error" role="status">
                          <AlertCircle size={13} />
                          <span>{databaseListError}</span>
                        </div>
                      )}

                      {(activeSection === 'schema' ? isLoadingSchemas : isLoadingDatabases) &&
                      rawSectionOptions.length === 0 ? (
                        <div className="south-db-selector-empty">
                          <Loader2 size={14} className="south-spin" />
                          <span>
                            {activeSection === 'schema'
                              ? 'Carregando esquemas disponíveis...'
                              : 'Carregando bases disponíveis...'}
                          </span>
                        </div>
                      ) : filteredContextOptions.length === 0 ? (
                        <div className="south-db-selector-empty">
                          <span>
                            {dbFilterQuery.trim()
                              ? 'Nenhum item corresponde ao filtro informado.'
                              : activeSection === 'schema'
                                ? 'Nenhum esquema disponível nesta base.'
                                : 'Nenhuma base disponível para seleção.'}
                          </span>
                        </div>
                      ) : (
                        <div
                          id={dbListboxId}
                          role="listbox"
                          aria-label={
                            activeSection === 'schema'
                              ? 'Esquemas disponíveis para esta aba'
                              : 'Bases de dados disponíveis para esta aba'
                          }
                          className="south-db-selector-list"
                        >
                          {filteredContextOptions.map((option, idx) => {
                            const currentTarget =
                              activeSection === 'schema'
                                ? effectiveActiveSchema
                                : effectiveActiveDatabase;
                            const isSelected =
                              Boolean(currentTarget) &&
                              option.toLowerCase() === currentTarget.toLowerCase();
                            const isHighlighted = idx === highlightedContextIdx;
                            const defaultTarget =
                              activeSection === 'schema'
                                ? 'public'
                                : defaultDatabase.trim() || (isPostgresEngine ? 'postgres' : '');
                            const isDefaultOption =
                              Boolean(defaultTarget) &&
                              option.toLowerCase() === defaultTarget.toLowerCase();

                            return (
                              <button
                                key={`${activeSection}:${option}`}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                className={`south-db-selector-option ${
                                  isHighlighted ? 'is-highlighted' : ''
                                } ${isSelected ? 'is-selected' : ''}`}
                                onMouseEnter={() => setHighlightedContextIdx(idx)}
                                onClick={() => handleSelectContextOption(option)}
                              >
                                <span className="south-db-selector-option-main">
                                  <span className="south-db-selector-option-name">{option}</span>
                                  {isDefaultOption && (
                                    <span className="south-db-selector-default-tag">Padrão</span>
                                  )}
                                </span>
                                {isSelected && <Check size={13} />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <label className="south-limit-select">
              <span>Limite:</span>
              <select
                value={activeTab.maxRows}
                onChange={(e) => onMaxRowsChange(activeTab.id, Number(e.target.value))}
                aria-label="Limite de linhas"
              >
                {ROW_LIMIT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt.toLocaleString('pt-BR')} linhas
                  </option>
                ))}
              </select>
            </label>
          </div>

          <DestructiveGuardModal
            pendingConfirmation={activeTab.pendingConfirmation}
            onDismiss={() => onDismissConfirmation(activeTab.id)}
            onEstimate={() => onEstimateAffectedRows(activeTab.id)}
            onConfirm={() =>
              onExecute(activeTab.id, {
                selectedSql: activeTab.pendingConfirmation?.sql,
                environment: connectionEnvironment,
                connectionPolicyOverride,
                connectionName,
                confirmed: true,
              })
            }
          />

          <div className="south-sql-editor-shell">
            <div className="south-sql-gutter" ref={gutterRef} aria-hidden="true">
              {Array.from({ length: lineCount }, (_, i) => (
                <div key={i + 1}>{i + 1}</div>
              ))}
            </div>

            <div className="south-sql-code-area">
              <pre className="south-sql-highlight" ref={highlightRef} aria-hidden="true">
                {tokens.map((token, idx) => (
                  <span key={idx} className={`south-tok-${token.type}`}>
                    {token.value}
                  </span>
                ))}
                {activeTab.sql.endsWith('\n') ? ' ' : ''}
              </pre>

              <textarea
                ref={textareaRef}
                className="south-sql-textarea"
                value={activeTab.sql}
                spellCheck={false}
                placeholder="Digite sua consulta SQL aqui... (Ctrl+Enter para executar, Ctrl+Espaço para sugestões)"
                aria-label="Editor de código SQL"
                onChange={(e) => {
                  onSqlChange(activeTab.id, e.target.value);
                  setCursorPos(e.target.selectionStart);
                  const before = e.target.value.slice(0, e.target.selectionStart);
                  if (/[A-Za-z_][A-Za-z0-9_$]*$/.test(before)) {
                    setSelectedSuggestionIdx(0);
                    setShowAutocomplete(true);
                  } else {
                    setShowAutocomplete(false);
                  }
                }}
                onScroll={syncScroll}
                onClick={updateSelectionState}
                onKeyUp={updateSelectionState}
                onSelect={updateSelectionState}
                onKeyDown={handleEditorKeyDown}
              />

              {showAutocomplete && suggestions.length > 0 && (
                <div className="south-autocomplete-menu" role="listbox" aria-label="Sugestões SQL">
                  {suggestions.map((item, idx) => (
                    <button
                      key={`${item.kind}:${item.label}`}
                      type="button"
                      role="option"
                      aria-selected={idx === selectedSuggestionIdx}
                      className={`south-autocomplete-item ${idx === selectedSuggestionIdx ? 'is-active' : ''}`}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applySuggestion(item);
                      }}
                    >
                      <span className="south-mono">{item.label}</span>
                      <span className="south-autocomplete-meta">
                        {item.detail || KIND_LABELS[item.kind]}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
