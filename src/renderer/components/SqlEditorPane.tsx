import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Braces,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Columns3,
  CornerDownRight,
  Database,
  Eye,
  FolderTree,
  GitMerge,
  History,
  KeyRound,
  Layers,
  Link2,
  ListOrdered,
  Loader2,
  Pause,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Table2,
  Tag,
  Undo2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  ColumnMetadata,
  DestructiveActionPolicy,
  QueryTabDatabaseContext,
  TransactionIsolationLevel,
  TransactionMode,
} from '../../shared/database';
import type { ConnectionEnvironment, DatabaseEngine } from '../../shared/ipc';
import { computeNextEditorFontSize } from '../../shared/zoom';
import {
  EDITOR_FONT_SIZE_MAX,
  EDITOR_FONT_SIZE_MIN,
  useSettingsStore,
} from '../stores/useSettingsStore';
import {
  canCommitTabTransaction,
  canRollbackTabTransaction,
  resolveIntrospectionSchema,
  type ExecuteTabQueryOptions,
  type ExecuteTabScriptOptions,
  type QueryTab,
  type StartAutoRefreshOptions,
  type TabAutoRefreshState,
  type UpdateTabSqlMeta,
} from '../stores/useQueryTabsStore';
import type { SqlHistoryEntry } from '../utils/sqlEditorHistory';
import {
  computeAutocompletePopupPosition,
  measureTextareaCaretLocal,
  measureTextareaCaretViewport,
  type AutocompletePopupPosition,
  type LocalCaretMetrics,
} from '../utils/caretPosition';
import {
  computeCustomCursorLayout,
  getCursorLineAndColumn,
  resolveCursorColorTokens,
  resolveCursorEnvironmentTone,
  shouldShowCustomCursor,
} from '../utils/sqlEditorCursor';
import { decorateTokensWithIndentRainbow } from '../utils/sqlIndentRainbow';
import { computeAutoCloseAction } from '../utils/sqlAutoClose';
import {
  isBlockCommentShortcut,
  isLineCommentShortcut,
  toggleSqlBlockComment,
  toggleSqlLineComment,
} from '../utils/sqlCommentToggle';
import {
  applySqlLineAction,
  computeSmartIndentBackspace,
  detectSqlLineActionShortcut,
} from '../utils/sqlLineActions';
import { filterComboboxOptions } from '../utils/comboboxUtils';
import {
  applyCursorOccurrenceHighlight,
  buildTableColumnsCacheKey,
  AUTO_REFRESH_MAX_SECONDS,
  AUTO_REFRESH_MIN_SECONDS,
  AUTO_REFRESH_PRESET_SECONDS,
  clampAutoRefreshInterval,
  collectUndeclaredAliases,
  computeAutocompleteInsertion,
  computePendingJoinOnInsertion,
  computeEnterIndent,
  extractReferencedTablesForAutocomplete,
  extractStatementAtCursor,
  findStatementAtCursor,
  formatAutoRefreshIntervalLabel,
  getAutocompleteResult,
  getPostJoinOnAutocompleteResult,
  isMetadataDependentContext,
  resolveAutocompleteEmptyState,
  resolveSqlFormatterOptions,
  splitSqlScript,
  tokenizeSqlByMode,
  type AutocompleteItem,
  type SqlFormatterStyle,
} from '../utils/sqlTools';
import {
  getIsolationLevelLabel,
  getTransactionModeLabel,
  getTransactionModeShortLabel,
  TRANSACTION_ISOLATION_OPTIONS,
  TRANSACTION_MODE_OPTIONS,
} from '../utils/transactionLabels';
import { DestructiveGuardModal } from './DestructiveGuardModal';
import { SearchableSelect } from './SearchableSelect';
import { Tooltip } from './Tooltip';
import { TransactionLogModal } from './TransactionLogModal';

export interface ActiveDatabaseTriggerLabel {
  primary: string;
  secondary?: string;
  isCustom: boolean;
  needsSelection?: boolean;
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
  if (!effectiveDb) {
    return {
      primary: 'Selecionar base',
      isCustom: false,
      needsSelection: true,
    };
  }
  const isCustom = Boolean(
    !fallbackDb || effectiveDb.toLowerCase() !== fallbackDb.toLowerCase(),
  );
  return {
    primary: effectiveDb,
    isCustom,
  };
}

interface SqlEditorPaneProps {
  tabs: QueryTab[];
  activeTab: QueryTab | null;
  connectionId?: string;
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
  columnsByTableKey?: Readonly<Record<string, readonly ColumnMetadata[]>>;
  loadingColumnsByTableKey?: Readonly<Record<string, boolean>>;
  columnLoadRetryAfterByTableKey?: Readonly<Record<string, number>>;
  isLoadingDatabaseObjects?: boolean;
  onRequestDatabaseObjects?: (database: string) => void;
  onRequestTableColumns?: (
    tables: ReadonlyArray<{ database?: string; schema?: string; table: string }>,
  ) => void;
  formatterStyle: SqlFormatterStyle;
  onSelectTab: (tabId: string) => void;
  onNewTab: () => void;
  onCloseTab: (tabId: string) => void;
  onSqlChange: (tabId: string, sql: string, meta?: UpdateTabSqlMeta) => void;
  canUndo?: boolean;
  canRedo?: boolean;
  undoTooltip?: string;
  redoTooltip?: string;
  onUndo?: (tabId: string) => SqlHistoryEntry | null;
  onRedo?: (tabId: string) => SqlHistoryEntry | null;
  onMaxRowsChange: (tabId: string, maxRows: number) => void;
  onDatabaseContextChange?: (tabId: string, context: QueryTabDatabaseContext) => void;
  onRefreshDatabases?: () => void;
  onRefreshSchemas?: () => void;
  onOpenDatabaseSelector?: () => void;
  onFormat: (tabId: string) => void;
  onFormatterStyleChange: (style: SqlFormatterStyle) => void;
  onExecute: (tabId: string, options?: ExecuteTabQueryOptions) => void;
  onExecuteScript?: (tabId: string, options?: ExecuteTabScriptOptions) => void;
  jumpToTarget?: {
    line: number;
    startOffset: number;
    endOffset: number;
    nonce: number;
  } | null;
  onEstimateAffectedRows: (tabId: string) => void;
  onCancel: (tabId: string) => void;
  onDismissConfirmation: (tabId: string) => void;
  onTransactionModeChange?: (tabId: string, mode: TransactionMode) => void;
  onIsolationLevelChange?: (tabId: string, level: TransactionIsolationLevel) => void;
  onCommitTransaction?: (tabId: string) => void;
  onRollbackTransaction?: (tabId: string) => void;
  onClearTransactionLog?: (tabId: string) => void;
  highlightTxActions?: boolean;
  onEditorFontSizeZoom?: (fontSize: number) => void;
  autoRefreshState?: TabAutoRefreshState | null;
  onStartAutoRefresh?: (
    tabId: string,
    options: StartAutoRefreshOptions,
  ) => { ok: boolean; reason?: string };
  onPauseAutoRefresh?: (tabId: string) => void;
  onResumeAutoRefresh?: (tabId: string) => { ok: boolean; reason?: string };
  onStopAutoRefresh?: (tabId: string) => void;
  onChangeAutoRefreshInterval?: (tabId: string, intervalSeconds: number) => void;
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
  database: 'Base de dados',
  table: 'Tabela',
  view: 'View',
  column: 'Coluna',
  schema: 'Esquema',
  keyword: 'SQL',
  function: 'Função',
  cte: 'CTE',
  alias: 'Alias',
  join_condition: 'Relacionamento',
};

function renderAutocompleteIcon(item: AutocompleteItem) {
  if (item.kind === 'column') {
    if (item.columnMeta?.isPrimaryKey) return <KeyRound size={12} className="south-ac-icon is-pk" />;
    if (item.columnMeta?.isForeignKey) return <Link2 size={12} className="south-ac-icon is-fk" />;
    return <Columns3 size={12} className="south-ac-icon is-column" />;
  }
  switch (item.kind) {
    case 'database':
      return <Database size={12} className="south-ac-icon is-database" />;
    case 'table':
      return <Table2 size={12} className="south-ac-icon is-table" />;
    case 'view':
      return <Eye size={12} className="south-ac-icon is-view" />;
    case 'schema':
      return <FolderTree size={12} className="south-ac-icon is-schema" />;
    case 'cte':
      return <Braces size={12} className="south-ac-icon is-cte" />;
    case 'alias':
      return <Tag size={12} className="south-ac-icon is-alias" />;
    case 'function':
      return <Sparkles size={12} className="south-ac-icon is-function" />;
    case 'join_condition':
      return <GitMerge size={12} className="south-ac-icon is-join" />;
    case 'keyword':
    default:
      return <Code2 size={12} className="south-ac-icon is-keyword" />;
  }
}

function renderAutocompleteLabel(label: string, matchedIndices?: readonly number[]) {
  if (!matchedIndices || matchedIndices.length === 0) {
    return label;
  }
  const matchedSet = new Set(matchedIndices);
  const parts: Array<{ text: string; isMatch: boolean }> = [];
  for (let i = 0; i < label.length; i += 1) {
    const isMatch = matchedSet.has(i);
    const last = parts[parts.length - 1];
    if (last && last.isMatch === isMatch) {
      last.text += label[i];
    } else {
      parts.push({ text: label[i], isMatch });
    }
  }
  return parts.map((part, idx) =>
    part.isMatch ? (
      <span key={idx} className="south-ac-match">
        {part.text}
      </span>
    ) : (
      <span key={idx}>{part.text}</span>
    ),
  );
}

function shouldAutoOpenAutocomplete(beforeCursor: string): boolean {
  if (!beforeCursor) return false;
  // Prefixo de identificador
  if (/[A-Za-z_@#][A-Za-z0-9_$@#]*$/.test(beforeCursor)) return true;
  // Ponto após alias, tabela, esquema ou identificador delimitado
  if (/(?:[A-Za-z_@#][A-Za-z0-9_$@#]*|\]|"|`)\.$/.test(beforeCursor)) return true;
  // Abertura de identificador delimitado após ponto
  if (/\.(?:\[|"|`)[A-Za-z0-9_$@#]*$/.test(beforeCursor)) return true;
  return false;
}

export function SqlEditorPane({
  tabs,
  activeTab,
  connectionId,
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
  columnsByTableKey,
  loadingColumnsByTableKey,
  columnLoadRetryAfterByTableKey,
  isLoadingDatabaseObjects = false,
  onRequestDatabaseObjects,
  onRequestTableColumns,
  formatterStyle,
  onSelectTab,
  onNewTab,
  onCloseTab,
  onSqlChange,
  canUndo = false,
  canRedo = false,
  undoTooltip = 'Desfazer (Ctrl+Z)',
  redoTooltip = 'Refazer (Ctrl+Y)',
  onUndo,
  onRedo,
  onMaxRowsChange,
  onDatabaseContextChange,
  onRefreshDatabases,
  onRefreshSchemas,
  onOpenDatabaseSelector,
  onFormat,
  onFormatterStyleChange,
  onExecute,
  onExecuteScript,
  jumpToTarget = null,
  onEstimateAffectedRows,
  onCancel,
  onDismissConfirmation,
  onTransactionModeChange,
  onIsolationLevelChange,
  onCommitTransaction,
  onRollbackTransaction,
  onClearTransactionLog,
  highlightTxActions = false,
  onEditorFontSizeZoom,
  autoRefreshState = null,
  onStartAutoRefresh,
  onPauseAutoRefresh,
  onResumeAutoRefresh,
  onStopAutoRefresh,
  onChangeAutoRefreshInterval,
}: SqlEditorPaneProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const autocompleteMenuRef = useRef<HTMLDivElement | null>(null);
  const activeOptionRef = useRef<HTMLButtonElement | null>(null);
  const autocompleteRequestSeqRef = useRef(0);
  const dbSelectorRef = useRef<HTMLDivElement | null>(null);
  const dbSearchInputRef = useRef<HTMLInputElement | null>(null);
  const txMenuRef = useRef<HTMLDivElement | null>(null);
  const execMenuRef = useRef<HTMLDivElement | null>(null);
  const codeAreaRef = useRef<HTMLDivElement | null>(null);
  const paneRef = useRef<HTMLElement | null>(null);
  const lastInputWasPasteRef = useRef(false);
  const pendingSelectionRef = useRef<{
    expectedSql: string;
    start: number;
    end: number;
    caretPos?: number;
    focus?: boolean;
  } | null>(null);
  const [isCompactToolbar, setIsCompactToolbar] = useState(false);
  const dbListboxId = useId();

  useEffect(() => {
    const pane = paneRef.current;
    if (!pane) return;

    const updateCompact = (width: number) => {
      if (width > 0) {
        setIsCompactToolbar(width < 640);
      }
    };

    updateCompact(pane.clientWidth);

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? pane.clientWidth;
      updateCompact(width);
    });
    observer.observe(pane);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const codeArea = codeAreaRef.current;
    if (!codeArea) return;

    const handleWheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      event.stopPropagation();
      const currentSize = useSettingsStore.getState().settings.editor.fontSize;
      const nextSize = computeNextEditorFontSize(
        currentSize,
        event.deltaY,
        EDITOR_FONT_SIZE_MIN,
        EDITOR_FONT_SIZE_MAX,
      );
      if (nextSize !== currentSize) {
        useSettingsStore.getState().updateEditor({ fontSize: nextSize });
      }
      onEditorFontSizeZoom?.(nextSize);
    };

    codeArea.addEventListener('wheel', handleWheel, { passive: false });
    return () => codeArea.removeEventListener('wheel', handleWheel);
  }, [activeTab?.id, onEditorFontSizeZoom]);

  const [hasSelection, setHasSelection] = useState(false);
  const [cursorPos, setCursorPos] = useState(0);
  const [selectionRange, setSelectionRange] = useState<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });
  const [isEditorFocused, setIsEditorFocused] = useState(false);
  const [isComposing, setIsComposing] = useState(false);
  const [caretMetrics, setCaretMetrics] = useState<LocalCaretMetrics | null>(null);
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [autocompleteTrigger, setAutocompleteTrigger] = useState<'auto' | 'manual'>('auto');
  const [pendingJoinOnInsertPos, setPendingJoinOnInsertPos] = useState<number | null>(null);
  const [selectedSuggestionIdx, setSelectedSuggestionIdx] = useState(0);
  const [selectedInlineDbIdx, setSelectedInlineDbIdx] = useState(0);
  const [autocompletePos, setAutocompletePos] = useState<AutocompletePopupPosition | null>(null);
  const [isDbSelectorOpen, setIsDbSelectorOpen] = useState(false);
  const [dbSelectorSection, setDbSelectorSection] = useState<'database' | 'schema'>('database');
  const [dbFilterQuery, setDbFilterQuery] = useState('');
  const [highlightedContextIdx, setHighlightedContextIdx] = useState(0);
  const [isTxMenuOpen, setIsTxMenuOpen] = useState(false);
  const [isExecMenuOpen, setIsExecMenuOpen] = useState(false);
  const [continueScriptOnError, setContinueScriptOnError] = useState(false);
  const [isTxLogOpen, setIsTxLogOpen] = useState(false);
  const [isAutoRefreshMenuOpen, setIsAutoRefreshMenuOpen] = useState(false);
  const [autoRefreshIntervalInput, setAutoRefreshIntervalInput] = useState('10');
  const [autoRefreshError, setAutoRefreshError] = useState<string | null>(null);
  const autoRefreshMenuRef = useRef<HTMLDivElement | null>(null);

  const syntaxHighlightMode = useSettingsStore((s) => s.settings.editor.syntaxHighlightMode);
  const editorFontFamily = useSettingsStore((s) => s.settings.editor.fontFamily);
  const editorFontSize = useSettingsStore((s) => s.settings.editor.fontSize);
  const indentRainbowEnabled = useSettingsStore((s) => s.settings.editor.indentRainbowEnabled);
  const indentRainbowStep = useSettingsStore((s) => s.settings.editor.indentRainbowStep);
  const indentRainbowIntensity = useSettingsStore((s) => s.settings.editor.indentRainbowIntensity);
  const indentRainbowDisplayMode = useSettingsStore(
    (s) => s.settings.editor.indentRainbowDisplayMode,
  );
  const indentRainbowHighlightMisaligned = useSettingsStore(
    (s) => s.settings.editor.indentRainbowHighlightMisaligned,
  );
  const cursorStyle = useSettingsStore((s) => s.settings.editor.cursorStyle);
  const cursorBlinkStyle = useSettingsStore((s) => s.settings.editor.cursorBlinkStyle);
  const cursorColorByEnvironment = useSettingsStore(
    (s) => s.settings.editor.cursorColorByEnvironment,
  );
  const highlightActiveLineByEnvironment = useSettingsStore(
    (s) => s.settings.editor.highlightActiveLineByEnvironment,
  );

  const baseTokens = useMemo(
    () => tokenizeSqlByMode(activeTab?.sql ?? '', syntaxHighlightMode),
    [activeTab?.sql, syntaxHighlightMode],
  );
  const tokens = useMemo(
    () =>
      syntaxHighlightMode === 'semantic'
        ? applyCursorOccurrenceHighlight(baseTokens, cursorPos)
        : baseTokens,
    [baseTokens, cursorPos, syntaxHighlightMode],
  );
  const decoratedTokens = useMemo(
    () =>
      decorateTokensWithIndentRainbow(tokens, {
        enabled: indentRainbowEnabled,
        step: indentRainbowStep,
        highlightMisaligned: indentRainbowHighlightMisaligned,
      }),
    [tokens, indentRainbowEnabled, indentRainbowStep, indentRainbowHighlightMisaligned],
  );
  const undeclaredAliases = useMemo(
    () => (syntaxHighlightMode === 'semantic' ? collectUndeclaredAliases(baseTokens) : []),
    [baseTokens, syntaxHighlightMode],
  );
  const lineCount = useMemo(() => {
    const text = activeTab?.sql ?? '';
    return Math.max(1, text.split('\n').length);
  }, [activeTab?.sql]);

  const cursorTone = useMemo(
    () =>
      resolveCursorEnvironmentTone({
        environment: connectionEnvironment,
        hasConnection: Boolean(connectionId),
        colorByEnvironment: cursorColorByEnvironment,
      }),
    [connectionEnvironment, connectionId, cursorColorByEnvironment],
  );
  const cursorTokens = useMemo(() => resolveCursorColorTokens(cursorTone), [cursorTone]);
  const cursorLineInfo = useMemo(
    () => getCursorLineAndColumn(activeTab?.sql ?? '', cursorPos),
    [activeTab?.sql, cursorPos],
  );
  const isCustomCursorVisible = shouldShowCustomCursor({
    isFocused: isEditorFocused,
    selectionStart: selectionRange.start,
    selectionEnd: selectionRange.end,
    isComposing,
  });
  const customCursorLayout = useMemo(() => {
    if (!caretMetrics) return null;
    return computeCustomCursorLayout({
      caretTop: caretMetrics.top,
      caretLeft: caretMetrics.left,
      lineHeight: caretMetrics.lineHeight,
      charWidth: caretMetrics.charWidth,
      style: cursorStyle,
    });
  }, [caretMetrics, cursorStyle]);
  const showActiveLineHighlight =
    highlightActiveLineByEnvironment && isEditorFocused && Boolean(caretMetrics);
  const shellThemeVars = useMemo(
    () =>
      ({
        '--cursor-color': cursorTokens.cursorColor,
        '--cursor-block-text': cursorTokens.blockTextColor,
        '--active-line-bg': cursorTokens.activeLineBg,
        '--active-line-border': cursorTokens.activeLineBorder,
      }) as React.CSSProperties,
    [cursorTokens],
  );

  const refreshCaretMetrics = useCallback((positionOverride?: number) => {
    const textarea = textareaRef.current;
    if (!textarea) {
      setCaretMetrics(null);
      return;
    }
    const targetPos = positionOverride ?? textarea.selectionStart;
    setCaretMetrics(measureTextareaCaretLocal(textarea, targetPos));
  }, []);

  const queueSelectionAfterSqlChange = useCallback(
    (
      nextSql: string,
      currentSql: string,
      selection: { start: number; end: number; caretPos?: number; focus?: boolean },
    ) => {
      if (nextSql === currentSql) {
        pendingSelectionRef.current = null;
        const textarea = textareaRef.current;
        if (textarea) {
          const maxLen = textarea.value.length;
          const start = Math.max(0, Math.min(selection.start, maxLen));
          const end = Math.max(start, Math.min(selection.end, maxLen));
          const nextCaret = Math.max(0, Math.min(selection.caretPos ?? start, maxLen));
          if (selection.focus && document.activeElement !== textarea) {
            textarea.focus();
          }
          textarea.setSelectionRange(start, end);
          refreshCaretMetrics(nextCaret);
        }
        return;
      }

      pendingSelectionRef.current = {
        expectedSql: nextSql,
        start: selection.start,
        end: selection.end,
        caretPos: selection.caretPos,
        focus: selection.focus,
      };
    },
    [refreshCaretMetrics],
  );

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || !activeTab) return;

    const pending = pendingSelectionRef.current;
    if (pending) {
      pendingSelectionRef.current = null;
      if (pending.expectedSql === textarea.value) {
        const maxLen = textarea.value.length;
        const start = Math.max(0, Math.min(pending.start, maxLen));
        const end = Math.max(start, Math.min(pending.end, maxLen));
        const nextCaret = Math.max(0, Math.min(pending.caretPos ?? start, maxLen));
        if (pending.focus && document.activeElement !== textarea) {
          textarea.focus();
        }
        textarea.setSelectionRange(start, end);
        setHasSelection(start !== end);
        setSelectionRange({ start, end });
        setCursorPos(nextCaret);
        if (isEditorFocused || pending.focus || document.activeElement === textarea) {
          refreshCaretMetrics(nextCaret);
        }
        return;
      }
    }

    if (!isEditorFocused) return;
    refreshCaretMetrics(cursorPos);
  }, [
    isEditorFocused,
    activeTab?.id,
    activeTab?.sql,
    cursorPos,
    editorFontFamily,
    editorFontSize,
    indentRainbowStep,
    refreshCaretMetrics,
  ]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (document.activeElement === textarea) {
        refreshCaretMetrics(textarea.selectionStart);
      }
    });
    observer.observe(textarea);
    return () => observer.disconnect();
  }, [activeTab?.id, refreshCaretMetrics]);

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
    setIsTxMenuOpen(false);
    setIsExecMenuOpen(false);
    setShowAutocomplete(false);
    setPendingJoinOnInsertPos(null);
    setSelectedSuggestionIdx(0);
  }, [activeTab?.id]);

  useEffect(() => {
    if (!isTxMenuOpen) return;

    const handleOutsideMouseDown = (event: MouseEvent) => {
      if (
        txMenuRef.current &&
        event.target instanceof Node &&
        !txMenuRef.current.contains(event.target)
      ) {
        setIsTxMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsTxMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideMouseDown);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isTxMenuOpen]);

  useEffect(() => {
    if (!isExecMenuOpen) return;

    const handleOutsideMouseDown = (event: MouseEvent) => {
      if (
        execMenuRef.current &&
        event.target instanceof Node &&
        !execMenuRef.current.contains(event.target)
      ) {
        setIsExecMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsExecMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideMouseDown);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isExecMenuOpen]);

  useEffect(() => {
    if (!jumpToTarget) return;
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.focus();
    const maxLen = textarea.value.length;
    const start = Math.max(0, Math.min(jumpToTarget.startOffset, maxLen));
    const end = Math.max(start, Math.min(jumpToTarget.endOffset, maxLen));
    textarea.setSelectionRange(start, end);
    setSelectionRange({ start, end });
    setHasSelection(start !== end);
    setCursorPos(start);

    const computed = window.getComputedStyle(textarea);
    const lineHeight = parseFloat(computed.lineHeight) || 20;
    const targetTop = Math.max(0, (jumpToTarget.line - 3) * lineHeight);
    textarea.scrollTop = targetTop;
    syncScroll();
  }, [jumpToTarget]);

  useEffect(() => {
    if (!activeTab) return;

    const handleTransactionShortcuts = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !event.altKey || event.shiftKey) return;
      const key = event.key.toLowerCase();

      if (key === 'c' && onCommitTransaction && canCommitTabTransaction(activeTab)) {
        event.preventDefault();
        onCommitTransaction(activeTab.id);
        return;
      }

      if (key === 'r' && onRollbackTransaction && canRollbackTabTransaction(activeTab)) {
        event.preventDefault();
        onRollbackTransaction(activeTab.id);
        return;
      }

      if (key === 'l') {
        event.preventDefault();
        setIsTxLogOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleTransactionShortcuts);
    return () => window.removeEventListener('keydown', handleTransactionShortcuts);
  }, [activeTab, onCommitTransaction, onRollbackTransaction]);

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
    if (!isAutoRefreshMenuOpen) return;

    const handleOutsideMouseDown = (event: MouseEvent) => {
      if (
        autoRefreshMenuRef.current &&
        event.target instanceof Node &&
        !autoRefreshMenuRef.current.contains(event.target)
      ) {
        setIsAutoRefreshMenuOpen(false);
        setAutoRefreshError(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsAutoRefreshMenuOpen(false);
        setAutoRefreshError(null);
      }
    };

    document.addEventListener('mousedown', handleOutsideMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAutoRefreshMenuOpen]);

  useEffect(() => {
    setAutoRefreshError(null);
    if (autoRefreshState?.intervalSeconds) {
      setAutoRefreshIntervalInput(String(autoRefreshState.intervalSeconds));
    }
  }, [activeTab?.id, autoRefreshState?.intervalSeconds]);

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

  const autoIndentContextual = useSettingsStore((s) => s.settings.editor.autoIndentContextual);
  const autoCloseEnabled = useSettingsStore((s) => s.settings.editor.autoCloseEnabled);
  const autoTableAliasEnabled = useSettingsStore((s) => s.settings.editor.autoTableAliasEnabled);
  const autoTableAliasStyle = useSettingsStore((s) => s.settings.editor.autoTableAliasStyle);
  const keywordCase = useMemo(
    () => resolveSqlFormatterOptions(formatterStyle).keywordCase,
    [formatterStyle],
  );

  const autocompleteResult = useMemo(() => {
    if (!showAutocomplete || !activeTab) return null;
    const contextFilter = {
      activeDatabase: effectiveActiveDatabase || undefined,
      activeSchema: effectiveActiveSchema || undefined,
      connectionId,
      availableDatabases,
      columnsByTableKey,
      keywordCase,
    };
    if (pendingJoinOnInsertPos !== null && pendingJoinOnInsertPos <= activeTab.sql.length) {
      return getPostJoinOnAutocompleteResult(
        activeTab.sql,
        pendingJoinOnInsertPos,
        autocompleteItems,
        contextFilter,
      );
    }
    return getAutocompleteResult(activeTab.sql, cursorPos, autocompleteItems, contextFilter);
  }, [
    showAutocomplete,
    activeTab,
    pendingJoinOnInsertPos,
    cursorPos,
    autocompleteItems,
    effectiveActiveDatabase,
    effectiveActiveSchema,
    connectionId,
    availableDatabases,
    columnsByTableKey,
    keywordCase,
  ]);

  const suggestions = useMemo(
    () => autocompleteResult?.items ?? [],
    [autocompleteResult],
  );

  const clampedSuggestionIdx =
    suggestions.length === 0 ? 0 : Math.min(selectedSuggestionIdx, suggestions.length - 1);
  const activeSuggestion = suggestions[clampedSuggestionIdx] ?? null;
  const hasDetailPanel = Boolean(activeSuggestion?.columnMeta || activeSuggestion?.aliasMeta);

  const referencedTables = useMemo(() => {
    if (!showAutocomplete || !activeTab) return [];
    return extractReferencedTablesForAutocomplete(activeTab.sql, cursorPos, {
      activeDatabase: effectiveActiveDatabase || undefined,
      activeSchema: effectiveActiveSchema || undefined,
    });
  }, [showAutocomplete, activeTab, cursorPos, effectiveActiveDatabase, effectiveActiveSchema]);

  const isLoadingAutocompleteColumns = useMemo(() => {
    if (!showAutocomplete || !connectionId || !loadingColumnsByTableKey || referencedTables.length === 0) {
      return false;
    }
    return referencedTables.some((ref) => {
      const targetSchema = resolveIntrospectionSchema(
        connectionEngine,
        ref.database || effectiveActiveDatabase,
        ref.schema || effectiveActiveSchema,
      );
      const effectiveDb =
        connectionEngine === 'mysql'
          ? targetSchema
          : (ref.database || effectiveActiveDatabase || '').trim();
      const key = buildTableColumnsCacheKey({
        connectionId,
        database: effectiveDb,
        schema: targetSchema,
        table: ref.table,
      });
      return Boolean(loadingColumnsByTableKey[key]);
    });
  }, [
    showAutocomplete,
    connectionId,
    connectionEngine,
    effectiveActiveDatabase,
    effectiveActiveSchema,
    loadingColumnsByTableKey,
    referencedTables,
  ]);

  const onRequestTableColumnsRef = useRef(onRequestTableColumns);
  onRequestTableColumnsRef.current = onRequestTableColumns;

  // Carrega colunas sob demanda apenas para as tabelas referenciadas na consulta atual,
  // descartando efeitos obsoletos quando o cursor ou a consulta mudam e respeitando cooldown após falha.
  useEffect(() => {
    if (
      !showAutocomplete ||
      !onRequestTableColumnsRef.current ||
      !connectionId ||
      referencedTables.length === 0
    ) {
      return;
    }

    const seq = ++autocompleteRequestSeqRef.current;
    const nowMs = Date.now();
    const missing = referencedTables.filter((ref) => {
      const targetSchema = resolveIntrospectionSchema(
        connectionEngine,
        ref.database || effectiveActiveDatabase,
        ref.schema || effectiveActiveSchema,
      );
      const effectiveDb =
        connectionEngine === 'mysql'
          ? targetSchema
          : (ref.database || effectiveActiveDatabase || '').trim();
      const key = buildTableColumnsCacheKey({
        connectionId,
        database: effectiveDb,
        schema: targetSchema,
        table: ref.table,
      });
      const retryAfter = columnLoadRetryAfterByTableKey?.[key] ?? 0;
      return (
        columnsByTableKey?.[key] === undefined &&
        !loadingColumnsByTableKey?.[key] &&
        retryAfter <= nowMs
      );
    });

    if (missing.length === 0) return;

    const timerId = window.setTimeout(() => {
      if (autocompleteRequestSeqRef.current !== seq) return;
      onRequestTableColumnsRef.current?.(missing);
    }, 60);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [
    showAutocomplete,
    connectionId,
    connectionEngine,
    effectiveActiveDatabase,
    effectiveActiveSchema,
    referencedTables,
    columnsByTableKey,
    loadingColumnsByTableKey,
    columnLoadRetryAfterByTableKey,
  ]);

  const qualifiedDatabaseToLoad = useMemo(() => {
    if (!showAutocomplete || !connectionId || !autocompleteResult) return null;
    const { qualifiers, clause } = autocompleteResult.analysis;
    if (qualifiers.length !== 1) return null;
    if (
      clause !== 'from' &&
      clause !== 'join' &&
      clause !== 'update_target' &&
      clause !== 'insert_target' &&
      clause !== 'delete_from'
    ) {
      return null;
    }
    const targetLower = qualifiers[0].toLowerCase();
    return availableDatabases.find((db) => db.trim().toLowerCase() === targetLower) ?? null;
  }, [showAutocomplete, connectionId, autocompleteResult, availableDatabases]);

  const onRequestDatabaseObjectsRef = useRef(onRequestDatabaseObjects);
  onRequestDatabaseObjectsRef.current = onRequestDatabaseObjects;

  // Carrega tabelas/views sob demanda ao qualificar `<banco>.` em FROM/JOIN/UPDATE/INTO/DELETE
  useEffect(() => {
    if (!qualifiedDatabaseToLoad || !onRequestDatabaseObjectsRef.current) return;
    onRequestDatabaseObjectsRef.current(qualifiedDatabaseToLoad);
  }, [qualifiedDatabaseToLoad]);

  const autocompleteEmptyState = useMemo(() => {
    if (!showAutocomplete || !activeTab || !autocompleteResult || autocompleteResult.analysis.inCommentOrString) {
      return null;
    }
    return resolveAutocompleteEmptyState({
      hasConnection: Boolean(connectionId),
      activeDatabase: effectiveActiveDatabase || undefined,
      sql: activeTab.sql,
      cursorPos,
      analysis: autocompleteResult.analysis,
      itemsCount: suggestions.length,
      isLoadingColumns: isLoadingAutocompleteColumns,
      availableDatabases,
    });
  }, [
    showAutocomplete,
    activeTab,
    autocompleteResult,
    connectionId,
    effectiveActiveDatabase,
    cursorPos,
    suggestions.length,
    isLoadingAutocompleteColumns,
    availableDatabases,
  ]);

  const showMissingDbBanner = useMemo(() => {
    if (autocompleteEmptyState?.kind !== 'missing_database' || !autocompleteResult) return false;
    return (
      autocompleteTrigger === 'manual' ||
      isMetadataDependentContext(autocompleteResult.analysis)
    );
  }, [autocompleteEmptyState, autocompleteResult, autocompleteTrigger]);

  const showInlineDatabasePicker = showMissingDbBanner && suggestions.length === 0;
  const clampedInlineDbIdx =
    availableDatabases.length === 0
      ? 0
      : Math.min(selectedInlineDbIdx, availableDatabases.length - 1);

  const showOrientativeEmptyState = useMemo(() => {
    if (!autocompleteEmptyState || !autocompleteResult) return false;
    if (autocompleteEmptyState.kind === 'missing_database') {
      return showInlineDatabasePicker;
    }
    if (suggestions.length > 0 || isLoadingAutocompleteColumns || isLoadingDatabaseObjects) {
      return false;
    }
    if (autocompleteTrigger === 'manual') {
      return true;
    }
    if (autocompleteEmptyState.kind === 'unknown_table_or_alias') {
      return autocompleteResult.analysis.qualifiers.length > 0;
    }
    return isMetadataDependentContext(autocompleteResult.analysis);
  }, [
    autocompleteEmptyState,
    autocompleteResult,
    showInlineDatabasePicker,
    suggestions.length,
    isLoadingAutocompleteColumns,
    isLoadingDatabaseObjects,
    autocompleteTrigger,
  ]);

  const isAutocompleteVisible =
    showAutocomplete &&
    !autocompleteResult?.analysis.inCommentOrString &&
    (suggestions.length > 0 ||
      isLoadingAutocompleteColumns ||
      isLoadingDatabaseObjects ||
      showOrientativeEmptyState);

  const updateAutocompleteCoordinates = useCallback(
    (overridePos?: number) => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      const pos = overridePos ?? textarea.selectionStart;
      const caret = measureTextareaCaretViewport(textarea, pos);
      const popupWidth = hasDetailPanel ? 532 : 312;
      const popupHeight = 256;
      const layout = computeAutocompletePopupPosition({
        caret,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        popup: { width: popupWidth, height: popupHeight },
      });
      setAutocompletePos(layout);
    },
    [hasDetailPanel],
  );

  useEffect(() => {
    if (!isAutocompleteVisible) return;
    updateAutocompleteCoordinates(cursorPos);

    const handleViewportChange = () => {
      updateAutocompleteCoordinates();
    };
    window.addEventListener('resize', handleViewportChange);
    return () => {
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [isAutocompleteVisible, cursorPos, activeTab?.sql, updateAutocompleteCoordinates]);

  useEffect(() => {
    if (!isAutocompleteVisible) return;
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        autocompleteMenuRef.current?.contains(target) ||
        textareaRef.current?.contains(target)
      ) {
        return;
      }
      setShowAutocomplete(false);
      setPendingJoinOnInsertPos(null);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isAutocompleteVisible]);

  useEffect(() => {
    if (isAutocompleteVisible && activeOptionRef.current) {
      activeOptionRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [isAutocompleteVisible, clampedSuggestionIdx]);

  const closeDbSelector = () => {
    setIsDbSelectorOpen(false);
    setDbFilterQuery('');
  };

  const openDbSelector = () => {
    if (!activeTab || activeTab.isRunning || activeTab.transaction.inTransaction) return;
    setShowAutocomplete(false);
    setPendingJoinOnInsertPos(null);
    setDbFilterQuery('');
    setIsDbSelectorOpen(true);
    onOpenDatabaseSelector?.();
    window.requestAnimationFrame(() => {
      dbSearchInputRef.current?.focus();
    });
  };

  const toggleDbSelector = () => {
    if (!activeTab || activeTab.isRunning || activeTab.transaction.inTransaction) return;
    if (isDbSelectorOpen) {
      closeDbSelector();
      return;
    }
    openDbSelector();
  };

  const isDbSelectorBlocked = Boolean(
    activeTab?.isRunning || activeTab?.transaction.inTransaction,
  );
  const dbSelectorBlockedReason = activeTab?.isRunning
    ? 'Aguarde o término da consulta para alterar a base ativa'
    : activeTab?.transaction.inTransaction
      ? 'Confirme ou reverta a transação pendente antes de alterar a base ativa'
      : '';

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
    if (isEditorFocused) {
      refreshCaretMetrics(textarea.selectionStart);
    }
    if (showAutocomplete) {
      updateAutocompleteCoordinates(textarea.selectionStart);
    }
  };

  const updateSelectionState = () => {
    if (pendingSelectionRef.current) return;
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    setHasSelection(start !== end);
    setSelectionRange({ start, end });
    setCursorPos(start);
    if (document.activeElement === textarea) {
      refreshCaretMetrics(start);
    }
  };

  const getSqlToExecute = (): string | undefined => {
    const textarea = textareaRef.current;
    if (!textarea || !activeTab) return undefined;
    if (textarea.selectionStart !== textarea.selectionEnd) {
      const selected = activeTab.sql.slice(textarea.selectionStart, textarea.selectionEnd).trim();
      return selected || undefined;
    }
    const statements = splitSqlScript(activeTab.sql, connectionEngine);
    if (statements.length > 0) {
      const underCursor = findStatementAtCursor(statements, textarea.selectionStart);
      if (underCursor) return underCursor.sql;
    }
    const statement = extractStatementAtCursor(activeTab.sql, textarea.selectionStart);
    return statement || undefined;
  };

  const triggerScriptExecution = (extra?: Partial<ExecuteTabScriptOptions>) => {
    if (!activeTab || !onExecuteScript) return;
    setIsExecMenuOpen(false);
    onExecuteScript(activeTab.id, {
      engine: connectionEngine,
      errorMode: continueScriptOnError ? 'continue-on-error' : 'stop-on-error',
      transactionPolicy: 'default',
      environment: connectionEnvironment,
      connectionPolicyOverride,
      connectionName,
      ...extra,
    });
  };

  const applySuggestion = (item: AutocompleteItem) => {
    const textarea = textareaRef.current;
    if (!textarea || !activeTab) return;

    const pos = textarea.selectionStart;
    const analysis = autocompleteResult?.analysis;
    const replaceStart = analysis ? analysis.replaceStart : pos;
    const openDelimiter = analysis?.openDelimiter ?? null;

    const usePendingJoinOn =
      pendingJoinOnInsertPos !== null && pendingJoinOnInsertPos <= activeTab.sql.length;

    const {
      nextSql,
      nextCursorPos,
      nextSelectionStart,
      nextSelectionEnd,
      reopenAutocomplete,
      pendingJoinOn,
    } = usePendingJoinOn
      ? computePendingJoinOnInsertion({
          sql: activeTab.sql,
          insertPos: pendingJoinOnInsertPos,
          item,
        })
      : computeAutocompleteInsertion({
          sql: activeTab.sql,
          cursorPos: pos,
          replaceStart,
          openDelimiter,
          item,
          analysis,
          autoTableAliasEnabled,
          autoTableAliasStyle,
        });

    const selStart = nextSelectionStart ?? nextCursorPos;
    const selEnd = nextSelectionEnd ?? nextCursorPos;

    if (item.kind === 'database' && onRequestDatabaseObjects) {
      onRequestDatabaseObjects(item.label);
    }

    queueSelectionAfterSqlChange(nextSql, activeTab.sql, {
      start: selStart,
      end: selEnd,
      caretPos: selEnd,
      focus: true,
    });
    onSqlChange(activeTab.id, nextSql, {
      selectionStart: selStart,
      selectionEnd: selEnd,
      kind: 'autocomplete',
      label: `sugestão ${item.label}`,
    });
    setHasSelection(selStart !== selEnd);
    setSelectionRange({ start: selStart, end: selEnd });
    setCursorPos(selEnd);
    setSelectedSuggestionIdx(0);
    setAutocompleteTrigger('auto');
    setShowAutocomplete(reopenAutocomplete);
    setPendingJoinOnInsertPos(reopenAutocomplete && pendingJoinOn ? selEnd : null);

    if (reopenAutocomplete) {
      window.requestAnimationFrame(() => {
        if (textareaRef.current) {
          updateAutocompleteCoordinates(selEnd);
        }
      });
    }
  };

  const applyInlineDatabaseSelection = (chosenDatabase: string) => {
    if (!activeTab || !onDatabaseContextChange) return;
    const textarea = textareaRef.current;
    const preservedStart = textarea ? textarea.selectionStart : cursorPos;
    const preservedEnd = textarea ? textarea.selectionEnd : cursorPos;

    if (isPostgresEngine) {
      onDatabaseContextChange(activeTab.id, {
        database: chosenDatabase,
        schema: 'public',
      });
    } else {
      onDatabaseContextChange(activeTab.id, {
        database: chosenDatabase,
      });
    }

    setSelectedSuggestionIdx(0);
    setSelectedInlineDbIdx(0);
    setAutocompleteTrigger('manual');
    setShowAutocomplete(true);

    window.requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(preservedStart, preservedEnd);
        setCursorPos(preservedStart);
        updateAutocompleteCoordinates(preservedStart);
      }
    });
  };

  const restoreHistorySelection = (entry: SqlHistoryEntry | null) => {
    if (!entry) return;
    setShowAutocomplete(false);
    setPendingJoinOnInsertPos(null);
    queueSelectionAfterSqlChange(entry.sql, activeTab?.sql ?? '', {
      start: entry.selectionStart,
      end: entry.selectionEnd,
      caretPos: entry.selectionStart,
      focus: true,
    });
    setHasSelection(entry.selectionStart !== entry.selectionEnd);
    setSelectionRange({ start: entry.selectionStart, end: entry.selectionEnd });
    setCursorPos(entry.selectionStart);
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!activeTab) return;

    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const lowerKey = e.key.toLowerCase();
      if (lowerKey === 'z' && !e.shiftKey && onUndo) {
        e.preventDefault();
        restoreHistorySelection(onUndo(activeTab.id));
        return;
      }
      if ((lowerKey === 'y' && !e.shiftKey) || (lowerKey === 'z' && e.shiftKey)) {
        if (onRedo) {
          e.preventDefault();
          restoreHistorySelection(onRedo(activeTab.id));
          return;
        }
      }
    }

    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey && onExecuteScript) {
        triggerScriptExecution();
        return;
      }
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

    const lineAction = detectSqlLineActionShortcut(e);
    if (lineAction) {
      e.preventDefault();
      const textarea = e.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const value = textarea.value;
      const result = applySqlLineAction(value, start, end, lineAction, {
        indentStep: indentRainbowStep,
      });

      setShowAutocomplete(false);
      setPendingJoinOnInsertPos(null);
      if (!result.changed) {
        return;
      }

      const isIndentAction = lineAction === 'indent_line' || lineAction === 'outdent_line';
      queueSelectionAfterSqlChange(result.nextSql, value, {
        start: result.nextSelectionStart,
        end: result.nextSelectionEnd,
        caretPos: result.nextSelectionStart,
        focus: true,
      });
      onSqlChange(activeTab.id, result.nextSql, {
        selectionStart: result.nextSelectionStart,
        selectionEnd: result.nextSelectionEnd,
        kind: isIndentAction ? 'indent' : 'line_action',
        label: isIndentAction ? 'indentação' : 'ação de linha',
      });
      setHasSelection(result.nextSelectionStart !== result.nextSelectionEnd);
      setSelectionRange({
        start: result.nextSelectionStart,
        end: result.nextSelectionEnd,
      });
      setCursorPos(result.nextSelectionStart);
      return;
    }

    if (isBlockCommentShortcut(e) || isLineCommentShortcut(e)) {
      e.preventDefault();
      const textarea = e.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const value = textarea.value;
      const result = isBlockCommentShortcut(e)
        ? toggleSqlBlockComment(value, start, end)
        : toggleSqlLineComment(value, start, end);

      setShowAutocomplete(false);
      setPendingJoinOnInsertPos(null);
      if (!result.changed) {
        return;
      }

      queueSelectionAfterSqlChange(result.nextSql, value, {
        start: result.nextSelectionStart,
        end: result.nextSelectionEnd,
        caretPos: result.nextSelectionStart,
        focus: true,
      });
      onSqlChange(activeTab.id, result.nextSql, {
        selectionStart: result.nextSelectionStart,
        selectionEnd: result.nextSelectionEnd,
        kind: 'comment',
        label: 'comentário',
      });
      setHasSelection(result.nextSelectionStart !== result.nextSelectionEnd);
      setSelectionRange({
        start: result.nextSelectionStart,
        end: result.nextSelectionEnd,
      });
      setCursorPos(result.nextSelectionStart);
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
      e.preventDefault();
      setPendingJoinOnInsertPos(null);
      setCursorPos(e.currentTarget.selectionStart);
      setSelectedSuggestionIdx(0);
      setSelectedInlineDbIdx(0);
      setAutocompleteTrigger('manual');
      setShowAutocomplete(true);
      return;
    }

    if (isAutocompleteVisible) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowAutocomplete(false);
        setPendingJoinOnInsertPos(null);
        return;
      }
      if (
        pendingJoinOnInsertPos !== null &&
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End')
      ) {
        setShowAutocomplete(false);
        setPendingJoinOnInsertPos(null);
      }
      if (showInlineDatabasePicker && availableDatabases.length > 0 && onDatabaseContextChange) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setSelectedInlineDbIdx((prev) => (prev + 1) % availableDatabases.length);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setSelectedInlineDbIdx(
            (prev) => (prev - 1 + availableDatabases.length) % availableDatabases.length,
          );
          return;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          const chosenDb = availableDatabases[clampedInlineDbIdx] ?? availableDatabases[0];
          if (chosenDb) applyInlineDatabaseSelection(chosenDb);
          return;
        }
      }
      if (suggestions.length > 0) {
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
          const chosen = suggestions[clampedSuggestionIdx] ?? suggestions[0];
          if (chosen) applySuggestion(chosen);
          return;
        }
      }
    }

    if (
      autoCloseEnabled &&
      !isComposing &&
      !e.nativeEvent.isComposing &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      const textarea = e.currentTarget;
      const autoCloseResult = computeAutoCloseAction({
        sql: textarea.value,
        selectionStart: textarea.selectionStart,
        selectionEnd: textarea.selectionEnd,
        key: e.key,
        formatterStyle,
        engine: connectionEngine,
        autoIndentContextual,
      });

      if (autoCloseResult) {
        e.preventDefault();
        setShowAutocomplete(false);
        const { nextSelectionStart, nextSelectionEnd } = autoCloseResult;

        if (autoCloseResult.isCursorMoveOnly) {
          textarea.setSelectionRange(nextSelectionStart, nextSelectionEnd);
          setHasSelection(nextSelectionStart !== nextSelectionEnd);
          setSelectionRange({ start: nextSelectionStart, end: nextSelectionEnd });
          setCursorPos(nextSelectionStart);
          refreshCaretMetrics(nextSelectionStart);
          return;
        }

        queueSelectionAfterSqlChange(autoCloseResult.nextSql, textarea.value, {
          start: nextSelectionStart,
          end: nextSelectionEnd,
          caretPos: nextSelectionStart,
        });
        onSqlChange(activeTab.id, autoCloseResult.nextSql, {
          selectionStart: nextSelectionStart,
          selectionEnd: nextSelectionEnd,
          kind: autoCloseResult.kind,
          label: autoCloseResult.label,
        });
        setHasSelection(nextSelectionStart !== nextSelectionEnd);
        setSelectionRange({ start: nextSelectionStart, end: nextSelectionEnd });
        setCursorPos(nextSelectionStart);
        return;
      }
    }

    if (
      e.key === 'Enter' &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !e.shiftKey &&
      autoIndentContextual
    ) {
      const textarea = e.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const value = textarea.value;
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const prevLine = value.slice(lineStart, start);
      const indent = computeEnterIndent(prevLine);

      if (indent.length > 0) {
        e.preventDefault();
        const insertion = `\n${indent}`;
        const nextSql = `${value.slice(0, start)}${insertion}${value.slice(end)}`;
        const nextPos = start + insertion.length;
        queueSelectionAfterSqlChange(nextSql, value, {
          start: nextPos,
          end: nextPos,
          caretPos: nextPos,
        });
        onSqlChange(activeTab.id, nextSql, {
          selectionStart: nextPos,
          selectionEnd: nextPos,
          kind: 'indent',
          label: 'indentação',
        });
        setHasSelection(false);
        setSelectionRange({ start: nextPos, end: nextPos });
        setCursorPos(nextPos);
        setShowAutocomplete(false);
        return;
      }
    }

    if (
      e.key === 'Backspace' &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !e.shiftKey &&
      !isComposing &&
      !e.nativeEvent.isComposing
    ) {
      const textarea = e.currentTarget;
      const result = computeSmartIndentBackspace(
        textarea.value,
        textarea.selectionStart,
        textarea.selectionEnd,
        indentRainbowStep,
      );
      if (result.changed) {
        e.preventDefault();
        setShowAutocomplete(false);
        setPendingJoinOnInsertPos(null);
        queueSelectionAfterSqlChange(result.nextSql, textarea.value, {
          start: result.nextSelectionStart,
          end: result.nextSelectionEnd,
          caretPos: result.nextSelectionStart,
          focus: true,
        });
        onSqlChange(activeTab.id, result.nextSql, {
          selectionStart: result.nextSelectionStart,
          selectionEnd: result.nextSelectionEnd,
          kind: 'indent',
          label: 'indentação',
        });
        setHasSelection(false);
        setSelectionRange({
          start: result.nextSelectionStart,
          end: result.nextSelectionEnd,
        });
        setCursorPos(result.nextSelectionStart);
        return;
      }
    }

    if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const textarea = e.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const value = textarea.value;
      const hasMultiLineSelection = value
        .slice(Math.min(start, end), Math.max(start, end))
        .includes('\n');

      if (e.shiftKey || hasMultiLineSelection) {
        const result = applySqlLineAction(
          value,
          start,
          end,
          e.shiftKey ? 'outdent_line' : 'indent_line',
          { indentStep: indentRainbowStep },
        );
        setShowAutocomplete(false);
        setPendingJoinOnInsertPos(null);
        if (!result.changed) {
          return;
        }
        queueSelectionAfterSqlChange(result.nextSql, value, {
          start: result.nextSelectionStart,
          end: result.nextSelectionEnd,
          caretPos: result.nextSelectionStart,
          focus: true,
        });
        onSqlChange(activeTab.id, result.nextSql, {
          selectionStart: result.nextSelectionStart,
          selectionEnd: result.nextSelectionEnd,
          kind: 'indent',
          label: 'indentação',
        });
        setHasSelection(result.nextSelectionStart !== result.nextSelectionEnd);
        setSelectionRange({
          start: result.nextSelectionStart,
          end: result.nextSelectionEnd,
        });
        setCursorPos(result.nextSelectionStart);
        return;
      }

      const spaces = ' '.repeat(Math.max(1, Math.round(indentRainbowStep || 2)));
      const nextSql = `${value.slice(0, start)}${spaces}${value.slice(end)}`;
      const nextPos = start + spaces.length;
      queueSelectionAfterSqlChange(nextSql, value, {
        start: nextPos,
        end: nextPos,
        caretPos: nextPos,
      });
      onSqlChange(activeTab.id, nextSql, {
        selectionStart: nextPos,
        selectionEnd: nextPos,
        kind: 'indent',
        label: 'indentação',
      });
      setHasSelection(false);
      setSelectionRange({ start: nextPos, end: nextPos });
      setCursorPos(nextPos);
    }
  };

  return (
    <section
      ref={paneRef}
      className={`south-sql-pane ${isCompactToolbar ? 'is-compact-pane' : ''}`}
      aria-label="Editor de consultas SQL"
    >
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
                {tab.transaction.inTransaction && tab.transaction.pendingCount > 0 && (
                  <Tooltip
                    content={`Transação pendente (${tab.transaction.pendingCount} ${
                      tab.transaction.pendingCount === 1 ? 'operação' : 'operações'
                    })`}
                  >
                    <span className="south-query-tab-tx-badge" aria-label="Operações pendentes">
                      {tab.transaction.pendingCount}
                    </span>
                  </Tooltip>
                )}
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
          <div className={`south-sql-toolbar ${isCompactToolbar ? 'is-compact' : ''}`}>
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
                <div className="south-split-btn" ref={execMenuRef}>
                  <Tooltip content="Executar instrução no cursor ou seleção (Ctrl+Enter)">
                    <button
                      type="button"
                      className="south-btn south-btn-primary south-btn-compact south-split-btn-main"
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
                  {onExecuteScript && (
                    <Tooltip content="Opções de execução em modo script (Ctrl+Shift+Enter)">
                      <button
                        type="button"
                        className={`south-btn south-btn-primary south-btn-compact south-split-btn-toggle ${
                          isExecMenuOpen ? 'is-open' : ''
                        }`}
                        onClick={() => setIsExecMenuOpen((prev) => !prev)}
                        aria-haspopup="menu"
                        aria-expanded={isExecMenuOpen}
                        aria-label="Opções de execução em modo script"
                      >
                        <ChevronDown size={12} />
                      </button>
                    </Tooltip>
                  )}
                  {onExecuteScript && isExecMenuOpen && (
                    <div className="south-exec-menu" role="menu" aria-label="Modos de execução de script">
                      <button
                        type="button"
                        className="south-exec-menu-item"
                        role="menuitem"
                        onClick={() => triggerScriptExecution()}
                      >
                        <ListOrdered size={14} />
                        <span className="south-exec-menu-item-text">
                          <strong>Executar Script Completo</strong>
                          <small>Executa cada instrução em sequência (Ctrl+Shift+Enter)</small>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="south-exec-menu-item"
                        role="menuitem"
                        onClick={() =>
                          triggerScriptExecution({
                            cursorOffset: textareaRef.current?.selectionStart ?? cursorPos,
                          })
                        }
                      >
                        <CornerDownRight size={14} />
                        <span className="south-exec-menu-item-text">
                          <strong>Executar a partir do Cursor</strong>
                          <small>Inicia na instrução atual e segue até o final</small>
                        </span>
                      </button>
                      <div className="south-exec-menu-divider" />
                      <button
                        type="button"
                        className="south-exec-menu-item"
                        role="menuitem"
                        onClick={() => triggerScriptExecution({ transactionPolicy: 'all-or-nothing' })}
                      >
                        <ShieldCheck size={14} />
                        <span className="south-exec-menu-item-text">
                          <strong>Tudo-ou-Nada (Transação Automática)</strong>
                          <small>Reverte todas as etapas automaticamente se alguma falhar</small>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="south-exec-menu-item"
                        role="menuitem"
                        onClick={() => triggerScriptExecution({ transactionPolicy: 'dry-run' })}
                      >
                        <Eye size={14} />
                        <span className="south-exec-menu-item-text">
                          <strong>Prévia Segura (Dry-Run)</strong>
                          <small>Executa em transação aberta para conferência antes de confirmar</small>
                        </span>
                      </button>
                      <div className="south-exec-menu-divider" />
                      <button
                        type="button"
                        className="south-exec-menu-item south-exec-menu-toggle"
                        role="menuitemcheckbox"
                        aria-checked={continueScriptOnError}
                        onClick={() => setContinueScriptOnError((prev) => !prev)}
                      >
                        <span className={`south-exec-menu-check ${continueScriptOnError ? 'is-checked' : ''}`}>
                          {continueScriptOnError ? <Check size={11} /> : null}
                        </span>
                        <span className="south-exec-menu-item-text">
                          <strong>Continuar ao encontrar erro</strong>
                          <small>Padrão: interromper na primeira falha</small>
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="south-format-control">
                {(onUndo || onRedo) && (
                  <div
                    className="south-history-controls"
                    role="group"
                    aria-label="Histórico de edição"
                  >
                    <Tooltip content={undoTooltip}>
                      <button
                        type="button"
                        className="south-icon-btn south-icon-btn-sm"
                        disabled={!canUndo}
                        onClick={() => restoreHistorySelection(onUndo?.(activeTab.id) ?? null)}
                        aria-label={undoTooltip}
                      >
                        <Undo2 size={13} />
                      </button>
                    </Tooltip>
                    <Tooltip content={redoTooltip}>
                      <button
                        type="button"
                        className="south-icon-btn south-icon-btn-sm"
                        disabled={!canRedo}
                        onClick={() => restoreHistorySelection(onRedo?.(activeTab.id) ?? null)}
                        aria-label={redoTooltip}
                      >
                        <Redo2 size={13} />
                      </button>
                    </Tooltip>
                  </div>
                )}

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
                    setSelectedInlineDbIdx(0);
                    setAutocompleteTrigger('manual');
                    setPendingJoinOnInsertPos(null);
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
                        : activeTab.transaction.inTransaction
                          ? 'Confirme ou reverta a transação pendente antes de alterar a base ativa'
                          : isPostgresEngine
                            ? 'Selecionar base de dados e esquema ativos desta aba'
                            : 'Selecionar base de dados ativa desta aba'
                    }
                  >
                    <button
                      type="button"
                      className={`south-btn south-btn-compact south-db-selector-trigger ${
                        triggerLabel.isCustom ? 'is-custom' : ''
                      } ${triggerLabel.needsSelection ? 'is-needs-selection' : ''} ${
                        isDbSelectorOpen ? 'is-open' : ''
                      }`}
                      onClick={toggleDbSelector}
                      disabled={activeTab.isRunning || activeTab.transaction.inTransaction}
                      aria-haspopup="listbox"
                      aria-expanded={isDbSelectorOpen}
                      aria-controls={isDbSelectorOpen ? dbListboxId : undefined}
                      aria-label={
                        triggerLabel.needsSelection
                          ? 'Nenhuma base ativa selecionada. Clique para selecionar uma base'
                          : triggerLabel.secondary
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

              <span className="south-toolbar-divider" aria-hidden="true" />

              <div className="south-tx-controls" role="group" aria-label="Controle de transações">
                <div className="south-tx-selector" ref={txMenuRef}>
                  <Tooltip
                    disabled={isTxMenuOpen}
                    content={`Modo: ${getTransactionModeLabel(activeTab.transaction.mode)} • Isolamento: ${getIsolationLevelLabel(activeTab.transaction.isolationLevel)}`}
                  >
                    <button
                      type="button"
                      className={`south-btn south-btn-compact south-tx-mode-trigger ${
                        activeTab.transaction.inTransaction ? 'is-tx-active' : ''
                      } ${isTxMenuOpen ? 'is-open' : ''}`}
                      disabled={
                        activeTab.isRunning ||
                        activeTab.transaction.isCommitting ||
                        activeTab.transaction.isRollingBack
                      }
                      aria-haspopup="dialog"
                      aria-expanded={isTxMenuOpen}
                      aria-label={`Modo transacional: ${getTransactionModeLabel(activeTab.transaction.mode)}`}
                      onClick={() => setIsTxMenuOpen((prev) => !prev)}
                    >
                      <span
                        className={`south-tx-mode-dot ${
                          activeTab.transaction.inTransaction
                            ? 'is-pending'
                            : activeTab.transaction.mode === 'auto'
                              ? 'is-auto'
                              : 'is-ready'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="south-tx-mode-label">
                        {getTransactionModeShortLabel(activeTab.transaction.mode)}
                      </span>
                      <ChevronDown size={12} className="south-db-selector-chevron" />
                    </button>
                  </Tooltip>

                  {isTxMenuOpen && (
                    <div
                      className="south-tx-dropdown"
                      role="dialog"
                      aria-label="Configurações de transação da aba"
                    >
                      <div className="south-tx-dropdown-section">
                        <span className="south-tx-dropdown-title">Modo de Transação</span>
                        <div className="south-tx-dropdown-list">
                          {TRANSACTION_MODE_OPTIONS.map((opt) => {
                            const isSelected = activeTab.transaction.mode === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                className={`south-tx-dropdown-option ${
                                  isSelected ? 'is-selected' : ''
                                }`}
                                onClick={() => {
                                  setIsTxMenuOpen(false);
                                  onTransactionModeChange?.(activeTab.id, opt.value);
                                }}
                              >
                                <div className="south-tx-dropdown-option-text">
                                  <strong>{opt.label}</strong>
                                  <span>{opt.description}</span>
                                </div>
                                {isSelected && <Check size={13} />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="south-tx-dropdown-divider" />

                      <div className="south-tx-dropdown-section">
                        <span className="south-tx-dropdown-title">Nível de Isolamento</span>
                        {activeTab.transaction.inTransaction && (
                          <p className="south-tx-dropdown-hint">
                            Finalize a transação ativa para alterar o nível de isolamento.
                          </p>
                        )}
                        <div className="south-tx-dropdown-list">
                          {TRANSACTION_ISOLATION_OPTIONS.map((opt) => {
                            const isSelected =
                              activeTab.transaction.isolationLevel === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                className={`south-tx-dropdown-option ${
                                  isSelected ? 'is-selected' : ''
                                }`}
                                disabled={activeTab.transaction.inTransaction}
                                onClick={() => {
                                  setIsTxMenuOpen(false);
                                  onIsolationLevelChange?.(activeTab.id, opt.value);
                                }}
                              >
                                <div className="south-tx-dropdown-option-text">
                                  <strong>{opt.label}</strong>
                                  <span>{opt.description}</span>
                                </div>
                                {isSelected && <Check size={13} />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <Tooltip
                  content={
                    activeTab.transaction.inTransaction
                      ? 'Nível de isolamento bloqueado enquanto houver transação aberta'
                      : 'Alterar nível de isolamento desta aba'
                  }
                >
                  <div className="south-tx-isolation-control">
                    <SearchableSelect
                      variant="compact"
                      leadingIcon={<Layers size={12} aria-hidden="true" />}
                      value={activeTab.transaction.isolationLevel}
                      options={TRANSACTION_ISOLATION_OPTIONS}
                      disabled={activeTab.isRunning || activeTab.transaction.inTransaction}
                      ariaLabel="Nível de isolamento da transação"
                      dropdownMinWidth={210}
                      onChange={(val) => onIsolationLevelChange?.(activeTab.id, val)}
                    />
                  </div>
                </Tooltip>

                <Tooltip
                  content={
                    canCommitTabTransaction(activeTab)
                      ? 'Confirmar alterações pendentes (Ctrl+Alt+C)'
                      : 'Nenhuma alteração pendente para confirmar'
                  }
                >
                  <button
                    type="button"
                    className={`south-btn south-btn-compact south-tx-btn-commit ${
                      highlightTxActions ? 'is-tx-alert-pulse' : ''
                    }`}
                    disabled={!canCommitTabTransaction(activeTab)}
                    onClick={() => onCommitTransaction?.(activeTab.id)}
                  >
                    {activeTab.transaction.isCommitting ? (
                      <Loader2 size={12} className="south-spin" />
                    ) : (
                      <CheckCircle2 size={12} />
                    )}
                    <span>Commit</span>
                  </button>
                </Tooltip>

                <Tooltip
                  content={
                    canRollbackTabTransaction(activeTab)
                      ? 'Reverter alterações pendentes (Ctrl+Alt+R)'
                      : 'Nenhuma transação pendente para reverter'
                  }
                >
                  <button
                    type="button"
                    className={`south-btn south-btn-compact south-tx-btn-rollback ${
                      highlightTxActions ? 'is-tx-alert-pulse' : ''
                    }`}
                    disabled={!canRollbackTabTransaction(activeTab)}
                    onClick={() => onRollbackTransaction?.(activeTab.id)}
                  >
                    {activeTab.transaction.isRollingBack ? (
                      <Loader2 size={12} className="south-spin" />
                    ) : (
                      <RotateCcw size={12} />
                    )}
                    <span>Rollback</span>
                  </button>
                </Tooltip>

                <Tooltip
                  content={`Abrir Log de Transações — ${activeTab.transaction.pendingCount} ${
                    activeTab.transaction.pendingCount === 1
                      ? 'operação pendente'
                      : 'operações pendentes'
                  } (Ctrl+Alt+L)`}
                >
                  <button
                    type="button"
                    className={`south-btn south-btn-compact south-tx-log-trigger ${
                      activeTab.transaction.pendingCount > 0 ? 'has-pending' : ''
                    }`}
                    onClick={() => setIsTxLogOpen(true)}
                    aria-label={`Log de Transações, ${activeTab.transaction.pendingCount} operações pendentes`}
                  >
                    <History size={12} />
                    <span className="south-tx-pending-badge">
                      {activeTab.transaction.pendingCount}
                    </span>
                  </button>
                </Tooltip>
              </div>
            </div>

            <div className="south-limit-select">
              {undeclaredAliases.length > 0 && (
                <Tooltip
                  content={
                    undeclaredAliases.length === 1
                      ? `Alias "${undeclaredAliases[0]}" não declarado na instrução atual. Aviso visual apenas — não impede a execução.`
                      : `Aliases não declarados na instrução atual: ${undeclaredAliases.join(', ')}. Aviso visual apenas — não impede a execução.`
                  }
                  placement="left"
                >
                  <span
                    className="south-sql-semantic-warning-pill"
                    role="status"
                    aria-live="polite"
                  >
                    <AlertCircle size={12} aria-hidden="true" />
                    <span>
                      {undeclaredAliases.length === 1
                        ? `Alias não declarado: ${undeclaredAliases[0]}`
                        : `${undeclaredAliases.length} aliases não declarados`}
                    </span>
                  </span>
                </Tooltip>
              )}
              <span>Limite:</span>
              <SearchableSelect
                variant="compact"
                value={String(activeTab.maxRows)}
                options={ROW_LIMIT_OPTIONS.map((opt) => ({
                  value: String(opt),
                  label: `${opt.toLocaleString('pt-BR')} linhas`,
                }))}
                ariaLabel="Limite de linhas"
                dropdownMinWidth={170}
                onChange={(val) => onMaxRowsChange(activeTab.id, Number(val))}
              />

              {onStartAutoRefresh && (
                <div className="south-autorefresh-control" ref={autoRefreshMenuRef}>
                  {autoRefreshState?.status === 'active' ? (
                    <div
                      className="south-autorefresh-pill is-active"
                      role="status"
                      aria-live="polite"
                    >
                      <Tooltip content="Ajustar intervalo da atualização automática">
                        <button
                          type="button"
                          className="south-autorefresh-trigger"
                          onClick={() => setIsAutoRefreshMenuOpen((prev) => !prev)}
                          aria-expanded={isAutoRefreshMenuOpen}
                          aria-label={`Atualização automática ativa. Próxima em ${autoRefreshState.secondsRemaining} segundos`}
                        >
                          <RefreshCw
                            size={12}
                            className={
                              activeTab.isRunning ||
                              autoRefreshState.pauseReason === 'backpressure'
                                ? 'south-spin'
                                : undefined
                            }
                          />
                          <span>
                            {autoRefreshState.pauseReason === 'backpressure'
                              ? 'Aguardando...'
                              : `${autoRefreshState.secondsRemaining}s`}
                          </span>
                        </button>
                      </Tooltip>
                      <Tooltip content="Pausar atualização automática">
                        <button
                          type="button"
                          className="south-icon-btn south-icon-btn-sm"
                          onClick={() => onPauseAutoRefresh?.(activeTab.id)}
                          aria-label="Pausar atualização automática"
                        >
                          <Pause size={11} />
                        </button>
                      </Tooltip>
                      <Tooltip content="Encerrar atualização automática">
                        <button
                          type="button"
                          className="south-icon-btn south-icon-btn-sm"
                          onClick={() => onStopAutoRefresh?.(activeTab.id)}
                          aria-label="Encerrar atualização automática"
                        >
                          <X size={11} />
                        </button>
                      </Tooltip>
                    </div>
                  ) : autoRefreshState?.status === 'paused' ? (
                    <div className="south-autorefresh-pill is-paused" role="status">
                      <Tooltip
                        content={
                          autoRefreshState.pauseReason === 'visibility'
                            ? 'Pausado automaticamente enquanto a janela está oculta'
                            : autoRefreshState.pauseReason === 'cancelled'
                              ? 'Pausado após cancelamento manual da consulta'
                              : autoRefreshState.pauseReason === 'disconnected'
                                ? 'Pausado porque a conexão foi encerrada'
                                : autoRefreshState.pauseReason === 'error'
                                  ? autoRefreshState.lastError ||
                                    'Pausado após falha na execução da consulta'
                                  : 'Atualização automática pausada'
                        }
                      >
                        <button
                          type="button"
                          className="south-autorefresh-trigger"
                          onClick={() => setIsAutoRefreshMenuOpen((prev) => !prev)}
                          aria-expanded={isAutoRefreshMenuOpen}
                          aria-label="Atualização automática pausada"
                        >
                          <Pause size={11} />
                          <span>Pausado</span>
                        </button>
                      </Tooltip>
                      <Tooltip content="Retomar atualização automática">
                        <button
                          type="button"
                          className="south-icon-btn south-icon-btn-sm"
                          onClick={() => {
                            const res = onResumeAutoRefresh?.(activeTab.id);
                            if (res && !res.ok) {
                              setAutoRefreshError(
                                res.reason ?? 'Não foi possível retomar a atualização automática.',
                              );
                              setIsAutoRefreshMenuOpen(true);
                            }
                          }}
                          aria-label="Retomar atualização automática"
                        >
                          <Play size={11} />
                        </button>
                      </Tooltip>
                      <Tooltip content="Encerrar atualização automática">
                        <button
                          type="button"
                          className="south-icon-btn south-icon-btn-sm"
                          onClick={() => onStopAutoRefresh?.(activeTab.id)}
                          aria-label="Encerrar atualização automática"
                        >
                          <X size={11} />
                        </button>
                      </Tooltip>
                    </div>
                  ) : (
                    <Tooltip
                      disabled={isAutoRefreshMenuOpen}
                      content="Atualização automática de consultas de leitura"
                    >
                      <button
                        type="button"
                        className={`south-btn south-btn-compact ${
                          isAutoRefreshMenuOpen ? 'is-open' : ''
                        }`}
                        onClick={() => {
                          setAutoRefreshError(null);
                          setIsAutoRefreshMenuOpen((prev) => !prev);
                        }}
                        aria-haspopup="dialog"
                        aria-expanded={isAutoRefreshMenuOpen}
                        aria-label="Configurar atualização automática"
                      >
                        <RefreshCw size={12} />
                        <span>Auto</span>
                      </button>
                    </Tooltip>
                  )}

                  {isAutoRefreshMenuOpen && (
                    <div
                      className="south-autorefresh-popover"
                      role="dialog"
                      aria-label="Configurar atualização automática da aba"
                    >
                      <div className="south-autorefresh-popover-head">
                        <strong>Atualização automática</strong>
                        <span>
                          Reexecuta a última consulta de leitura aprovada sem alterar o editor.
                        </span>
                      </div>

                      <div className="south-autorefresh-presets" role="group" aria-label="Intervalos rápidos">
                        {AUTO_REFRESH_PRESET_SECONDS.map((seconds) => {
                          const selected = Number(autoRefreshIntervalInput) === seconds;
                          return (
                            <button
                              key={seconds}
                              type="button"
                              className={`south-autorefresh-preset-btn ${
                                selected ? 'is-active' : ''
                              }`}
                              onClick={() => {
                                setAutoRefreshIntervalInput(String(seconds));
                                setAutoRefreshError(null);
                                if (autoRefreshState?.status === 'active') {
                                  onChangeAutoRefreshInterval?.(activeTab.id, seconds);
                                }
                              }}
                            >
                              {formatAutoRefreshIntervalLabel(seconds)}
                            </button>
                          );
                        })}
                      </div>

                      <div className="south-autorefresh-custom-row">
                        <input
                          type="number"
                          min={AUTO_REFRESH_MIN_SECONDS}
                          max={AUTO_REFRESH_MAX_SECONDS}
                          value={autoRefreshIntervalInput}
                          aria-label="Intervalo personalizado em segundos"
                          onChange={(event) => {
                            setAutoRefreshIntervalInput(event.target.value);
                            setAutoRefreshError(null);
                          }}
                        />
                        <span>segundos ({AUTO_REFRESH_MIN_SECONDS}–{AUTO_REFRESH_MAX_SECONDS})</span>
                      </div>

                      {connectionEnvironment === 'production' && (
                        <div className="south-autorefresh-alert is-warning" role="status">
                          <AlertCircle size={13} />
                          <span>
                            Conexão de <strong>Produção</strong>: a consulta será repetida no
                            servidor durante o monitoramento.
                          </span>
                        </div>
                      )}

                      {autoRefreshError && (
                        <div className="south-autorefresh-alert is-error" role="alert">
                          <AlertCircle size={13} />
                          <span>{autoRefreshError}</span>
                        </div>
                      )}

                      <div className="south-autorefresh-actions">
                        {autoRefreshState && autoRefreshState.status !== 'idle' && (
                          <button
                            type="button"
                            className="south-btn south-btn-compact"
                            onClick={() => {
                              onStopAutoRefresh?.(activeTab.id);
                              setIsAutoRefreshMenuOpen(false);
                              setAutoRefreshError(null);
                            }}
                          >
                            <span>Parar</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="south-btn south-btn-primary south-btn-compact"
                          onClick={() => {
                            const parsed = Number(autoRefreshIntervalInput);
                            const clamped = clampAutoRefreshInterval(parsed);
                            setAutoRefreshIntervalInput(String(clamped));
                            const result = onStartAutoRefresh(activeTab.id, {
                              intervalSeconds: clamped,
                              sql: getSqlToExecute(),
                              environment: connectionEnvironment,
                              connectionPolicyOverride,
                              connectionName,
                            });
                            if (!result.ok) {
                              setAutoRefreshError(
                                result.reason ??
                                  'Não foi possível iniciar a atualização automática para esta consulta.',
                              );
                              return;
                            }
                            setAutoRefreshError(null);
                            setIsAutoRefreshMenuOpen(false);
                          }}
                        >
                          <RefreshCw size={12} />
                          <span>
                            {autoRefreshState?.status === 'active' ? 'Aplicar' : 'Iniciar'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <DestructiveGuardModal
            pendingConfirmation={activeTab.pendingConfirmation}
            onDismiss={() => onDismissConfirmation(activeTab.id)}
            onEstimate={() => onEstimateAffectedRows(activeTab.id)}
            onConfirm={() => {
              const scriptRequest = activeTab.pendingConfirmation?.scriptRequest;
              if (scriptRequest && onExecuteScript) {
                onExecuteScript(activeTab.id, {
                  ...scriptRequest,
                  confirmed: true,
                });
                return;
              }
              onExecute(activeTab.id, {
                selectedSql: activeTab.pendingConfirmation?.sql,
                environment: connectionEnvironment,
                connectionPolicyOverride,
                connectionName,
                confirmed: true,
              });
            }}
          />

          <TransactionLogModal
            isOpen={isTxLogOpen}
            tab={activeTab}
            connectionName={connectionName}
            onClose={() => setIsTxLogOpen(false)}
            onCommit={(id) => onCommitTransaction?.(id)}
            onRollback={(id) => onRollbackTransaction?.(id)}
            onClearHistory={(id) => onClearTransactionLog?.(id)}
          />

          <div className="south-sql-editor-shell" style={shellThemeVars}>
            <div className="south-sql-gutter" ref={gutterRef} aria-hidden="true">
              {Array.from({ length: lineCount }, (_, i) => {
                const lineNum = i + 1;
                const isActiveLine =
                  highlightActiveLineByEnvironment &&
                  isEditorFocused &&
                  cursorLineInfo.line === lineNum;
                const scriptExec = activeTab.scriptExecution;
                const runningStep =
                  scriptExec?.isRunning && scriptExec.currentStepIndex !== null
                    ? scriptExec.steps.find((s) => s.index === scriptExec.currentStepIndex)
                    : undefined;
                const failedStep =
                  scriptExec && scriptExec.failedStepIndex !== null
                    ? scriptExec.steps.find((s) => s.index === scriptExec.failedStepIndex)
                    : undefined;
                const isScriptRunningLine = Boolean(
                  runningStep && lineNum >= runningStep.startLine && lineNum <= runningStep.endLine,
                );
                const isScriptErrorLine = Boolean(
                  failedStep && lineNum >= failedStep.startLine && lineNum <= failedStep.endLine,
                );
                return (
                  <div
                    key={lineNum}
                    className={[
                      'south-sql-gutter-line',
                      isActiveLine ? 'is-active-line' : '',
                      isScriptRunningLine ? 'is-script-running-line' : '',
                      isScriptErrorLine ? 'is-script-error-line' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {lineNum}
                  </div>
                );
              })}
            </div>

            <div className="south-sql-code-area" ref={codeAreaRef}>
              {showActiveLineHighlight && caretMetrics && (
                <div
                  className="south-sql-active-line"
                  aria-hidden="true"
                  style={{
                    top: `${caretMetrics.top}px`,
                    height: `${caretMetrics.lineHeight}px`,
                  }}
                />
              )}

              <pre
                className="south-sql-highlight"
                ref={highlightRef}
                data-indent-intensity={indentRainbowIntensity}
                data-indent-display={indentRainbowDisplayMode}
                aria-hidden="true"
              >
                {decoratedTokens.map((piece, idx) => {
                  const className = [
                    `south-tok-${piece.tokenType}`,
                    piece.isOccurrenceHighlight ? 'south-tok-occurrence' : '',
                    piece.warning === 'undeclared-alias'
                      ? 'south-tok-warning-undeclared-alias'
                      : '',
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
                {activeTab.sql.endsWith('\n') ? ' ' : ''}
              </pre>

              {isCustomCursorVisible && customCursorLayout && (
                <span
                  className={`south-sql-custom-cursor is-style-${cursorStyle} is-blink-${cursorBlinkStyle}`}
                  aria-hidden="true"
                  style={{
                    top: `${customCursorLayout.top}px`,
                    left: `${customCursorLayout.left}px`,
                    width: `${customCursorLayout.width}px`,
                    height: `${customCursorLayout.height}px`,
                  }}
                >
                  {cursorStyle === 'block' ? cursorLineInfo.charUnderCursor : null}
                </span>
              )}

              <textarea
                ref={textareaRef}
                className={`south-sql-textarea ${
                  isCustomCursorVisible && customCursorLayout ? 'has-custom-cursor' : ''
                }`}
                style={{
                  caretColor:
                    isCustomCursorVisible && customCursorLayout
                      ? undefined
                      : cursorTokens.cursorColor,
                }}
                value={activeTab.sql}
                spellCheck={false}
                placeholder="Digite sua consulta SQL aqui... (Ctrl+Enter para executar, Ctrl+Espaço para sugestões)"
                aria-label="Editor de código SQL"
                onFocus={(e) => {
                  setIsEditorFocused(true);
                  const start = e.currentTarget.selectionStart;
                  const end = e.currentTarget.selectionEnd;
                  setHasSelection(start !== end);
                  setSelectionRange({ start, end });
                  setCursorPos(start);
                  refreshCaretMetrics(start);
                }}
                onBlur={() => {
                  setIsEditorFocused(false);
                }}
                onCompositionStart={() => {
                  setIsComposing(true);
                }}
                onCompositionEnd={(e) => {
                  setIsComposing(false);
                  const start = e.currentTarget.selectionStart;
                  const end = e.currentTarget.selectionEnd;
                  setSelectionRange({ start, end });
                  setCursorPos(start);
                  refreshCaretMetrics(start);
                }}
                onPaste={() => {
                  lastInputWasPasteRef.current = true;
                }}
                onChange={(e) => {
                  pendingSelectionRef.current = null;
                  const nextVal = e.target.value;
                  const nextStart = e.target.selectionStart;
                  const nextEnd = e.target.selectionEnd;
                  const prevVal = activeTab.sql;
                  const wasPaste = lastInputWasPasteRef.current;
                  lastInputWasPasteRef.current = false;
                  const editKind = wasPaste
                    ? 'paste'
                    : nextVal.length < prevVal.length
                      ? 'delete'
                      : 'typing';
                  onSqlChange(activeTab.id, nextVal, {
                    selectionStart: nextStart,
                    selectionEnd: nextEnd,
                    kind: editKind,
                  });
                  setHasSelection(nextStart !== nextEnd);
                  setSelectionRange({ start: nextStart, end: nextEnd });
                  setCursorPos(nextStart);
                  setPendingJoinOnInsertPos(null);
                  const before = nextVal.slice(0, nextStart);
                  if (shouldAutoOpenAutocomplete(before)) {
                    setSelectedSuggestionIdx(0);
                    setSelectedInlineDbIdx(0);
                    setAutocompleteTrigger('auto');
                    setShowAutocomplete(true);
                  } else {
                    setShowAutocomplete(false);
                  }
                }}
                onScroll={syncScroll}
                onClick={() => {
                  updateSelectionState();
                  if (showAutocomplete) {
                    setShowAutocomplete(false);
                    setPendingJoinOnInsertPos(null);
                  }
                }}
                onKeyUp={updateSelectionState}
                onSelect={updateSelectionState}
                onKeyDown={handleEditorKeyDown}
              />

              {isAutocompleteVisible && (
                <div
                  ref={autocompleteMenuRef}
                  className={`south-autocomplete-menu ${
                    hasDetailPanel ? 'has-detail-panel' : ''
                  } ${autocompletePos?.placement === 'top' ? 'is-above' : 'is-below'}`}
                  style={
                    autocompletePos
                      ? {
                          top: `${autocompletePos.top}px`,
                          left: `${autocompletePos.left}px`,
                          maxHeight: `${autocompletePos.maxHeight}px`,
                        }
                      : undefined
                  }
                  role="dialog"
                  aria-label="Sugestões contextuais SQL"
                >
                  <div className="south-autocomplete-list-column">
                    {showMissingDbBanner && suggestions.length > 0 && (
                      <div className="south-autocomplete-notice" role="status" aria-live="polite">
                        <div className="south-autocomplete-notice-text">
                          <AlertCircle size={12} className="south-autocomplete-notice-icon" />
                          <span>Nenhuma base selecionada</span>
                        </div>
                        {onDatabaseContextChange && (
                          <Tooltip
                            disabled={!isDbSelectorBlocked}
                            content={dbSelectorBlockedReason}
                            placement="top"
                          >
                            <button
                              type="button"
                              className="south-autocomplete-notice-action"
                              disabled={isDbSelectorBlocked}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                e.nativeEvent.stopPropagation();
                                if (!isDbSelectorBlocked) {
                                  openDbSelector();
                                }
                              }}
                            >
                              Selecionar base
                            </button>
                          </Tooltip>
                        )}
                      </div>
                    )}

                    {(isLoadingAutocompleteColumns || isLoadingDatabaseObjects) && (
                      <div className="south-autocomplete-loading" role="status" aria-live="polite">
                        <Loader2 size={11} className="south-spin" />
                        <span>
                          {isLoadingDatabaseObjects
                            ? 'Carregando tabelas da base selecionada...'
                            : 'Carregando colunas das tabelas...'}
                        </span>
                      </div>
                    )}

                    {showOrientativeEmptyState && autocompleteEmptyState && (
                      <div
                        className={`south-autocomplete-empty-state is-${autocompleteEmptyState.kind}`}
                        role="status"
                        aria-live="polite"
                      >
                        <div className="south-autocomplete-empty-header">
                          <AlertCircle size={13} className="south-autocomplete-empty-icon" />
                          <div className="south-autocomplete-empty-copy">
                            <strong>{autocompleteEmptyState.title}</strong>
                            <span>{autocompleteEmptyState.description}</span>
                          </div>
                        </div>

                        {showInlineDatabasePicker && onDatabaseContextChange && (
                          <>
                            {availableDatabases.length > 0 ? (
                              <div
                                className="south-autocomplete-list south-autocomplete-db-list"
                                role="listbox"
                                aria-label="Selecionar base de dados ativa"
                              >
                                {availableDatabases.map((dbName, idx) => {
                                  const isSelected = idx === clampedInlineDbIdx;
                                  return (
                                    <button
                                      key={dbName}
                                      type="button"
                                      role="option"
                                      aria-selected={isSelected}
                                      className={`south-autocomplete-item ${
                                        isSelected ? 'is-active' : ''
                                      }`}
                                      onMouseEnter={() => setSelectedInlineDbIdx(idx)}
                                      onMouseDown={(e) => {
                                        e.preventDefault();
                                        applyInlineDatabaseSelection(dbName);
                                      }}
                                    >
                                      <span className="south-autocomplete-label-wrap">
                                        <Database
                                          size={12}
                                          className="south-ac-icon is-database"
                                        />
                                        <span className="south-mono south-autocomplete-label">
                                          {dbName}
                                        </span>
                                      </span>
                                      <span className="south-autocomplete-meta">Usar na aba</span>
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="south-autocomplete-empty-hint">
                                Nenhuma base listada ainda. Abra o seletor completo para atualizar.
                              </p>
                            )}

                            <div className="south-autocomplete-empty-footer">
                              <Tooltip
                                disabled={!isDbSelectorBlocked}
                                content={dbSelectorBlockedReason}
                                placement="top"
                              >
                                <button
                                  type="button"
                                  className="south-autocomplete-notice-action"
                                  disabled={isDbSelectorBlocked}
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    e.nativeEvent.stopPropagation();
                                    if (!isDbSelectorBlocked) {
                                      openDbSelector();
                                    }
                                  }}
                                >
                                  Abrir seletor completo
                                </button>
                              </Tooltip>
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {suggestions.length > 0 && (
                      <div
                        className="south-autocomplete-list"
                        role="listbox"
                        aria-label="Sugestões SQL"
                      >
                        {suggestions.map((item, idx) => {
                          const isSelected = idx === clampedSuggestionIdx;
                          const itemKey = `${item.kind}:${item.columnMeta?.tableAlias ?? item.columnMeta?.tableName ?? item.aliasMeta?.targetTable ?? item.schema ?? ''}:${item.label}`;
                          return (
                            <button
                              key={itemKey}
                              ref={isSelected ? activeOptionRef : null}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              className={`south-autocomplete-item ${isSelected ? 'is-active' : ''}`}
                              onMouseEnter={() => setSelectedSuggestionIdx(idx)}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                applySuggestion(item);
                              }}
                            >
                              <span className="south-autocomplete-label-wrap">
                                {renderAutocompleteIcon(item)}
                                <span className="south-mono south-autocomplete-label">
                                  {renderAutocompleteLabel(item.label, item.matchedIndices)}
                                </span>
                              </span>
                              <span className="south-autocomplete-meta">
                                {item.kind === 'alias' ? (
                                  <span className="south-autocomplete-alias-meta">
                                    <span className="south-ac-badge is-alias">Alias</span>
                                    {item.detail && (
                                      <span className="south-autocomplete-alias-origin">
                                        {item.detail}
                                      </span>
                                    )}
                                  </span>
                                ) : (
                                  item.detail || KIND_LABELS[item.kind]
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {activeSuggestion?.columnMeta && (
                    <aside
                      className="south-autocomplete-detail-panel"
                      aria-label="Detalhes da coluna selecionada"
                    >
                      <div className="south-autocomplete-detail-header">
                        <span className="south-mono south-autocomplete-detail-name">
                          {activeSuggestion.label}
                        </span>
                        <div className="south-autocomplete-detail-badges">
                          {activeSuggestion.columnMeta.isPrimaryKey && (
                            <span className="south-ac-badge is-pk">PK</span>
                          )}
                          {activeSuggestion.columnMeta.isForeignKey && (
                            <span className="south-ac-badge is-fk">FK</span>
                          )}
                        </div>
                      </div>

                      <dl className="south-autocomplete-detail-grid">
                        <div className="south-autocomplete-detail-row">
                          <dt>Tipo</dt>
                          <dd className="south-mono">{activeSuggestion.columnMeta.dataType}</dd>
                        </div>

                        {activeSuggestion.columnMeta.tableName && (
                          <div className="south-autocomplete-detail-row">
                            <dt>Origem</dt>
                            <dd className="south-mono">
                              {activeSuggestion.columnMeta.schema
                                ? `${activeSuggestion.columnMeta.schema}.${activeSuggestion.columnMeta.tableName}`
                                : activeSuggestion.columnMeta.tableName}
                              {activeSuggestion.columnMeta.tableAlias &&
                              activeSuggestion.columnMeta.tableAlias.toLowerCase() !==
                                activeSuggestion.columnMeta.tableName.toLowerCase()
                                ? ` (${activeSuggestion.columnMeta.tableAlias})`
                                : ''}
                            </dd>
                          </div>
                        )}

                        {activeSuggestion.columnMeta.nullable !== undefined && (
                          <div className="south-autocomplete-detail-row">
                            <dt>Nulabilidade</dt>
                            <dd>
                              {activeSuggestion.columnMeta.nullable
                                ? 'Permite nulo'
                                : 'Obrigatório (NOT NULL)'}
                            </dd>
                          </div>
                        )}

                        {activeSuggestion.columnMeta.defaultValue !== undefined &&
                          activeSuggestion.columnMeta.defaultValue !== null &&
                          activeSuggestion.columnMeta.defaultValue !== '' && (
                            <div className="south-autocomplete-detail-row">
                              <dt>Valor padrão</dt>
                              <dd className="south-mono">
                                {activeSuggestion.columnMeta.defaultValue}
                              </dd>
                            </div>
                          )}

                        {activeSuggestion.columnMeta.foreignKeyTarget && (
                          <div className="south-autocomplete-detail-row">
                            <dt>Referência</dt>
                            <dd className="south-mono">
                              {activeSuggestion.columnMeta.foreignKeyTarget}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </aside>
                  )}

                  {!activeSuggestion?.columnMeta && activeSuggestion?.aliasMeta && (
                    <aside
                      className="south-autocomplete-detail-panel"
                      aria-label="Detalhes do alias selecionado"
                    >
                      <div className="south-autocomplete-detail-header">
                        <span className="south-mono south-autocomplete-detail-name">
                          {activeSuggestion.aliasMeta.alias}
                        </span>
                        <div className="south-autocomplete-detail-badges">
                          <Tooltip content="Ao confirmar, insere o alias com ponto e abre as colunas">
                            <span className="south-ac-badge is-alias">Alias</span>
                          </Tooltip>
                          {activeSuggestion.aliasMeta.origin === 'cte' && (
                            <span className="south-ac-badge is-cte">CTE</span>
                          )}
                          {activeSuggestion.aliasMeta.origin === 'subquery' && (
                            <span className="south-ac-badge is-subquery">Subconsulta</span>
                          )}
                        </div>
                      </div>

                      <dl className="south-autocomplete-detail-grid">
                        <div className="south-autocomplete-detail-row">
                          <dt>Origem</dt>
                          <dd className="south-mono">
                            {activeSuggestion.aliasMeta.origin === 'subquery'
                              ? 'Subconsulta derivada'
                              : activeSuggestion.aliasMeta.origin === 'cte'
                                ? `CTE (${activeSuggestion.aliasMeta.targetTable})`
                                : activeSuggestion.aliasMeta.targetSchema
                                  ? `${activeSuggestion.aliasMeta.targetSchema}.${activeSuggestion.aliasMeta.targetTable}`
                                  : activeSuggestion.aliasMeta.targetTable}
                          </dd>
                        </div>

                        <div className="south-autocomplete-detail-row">
                          <dt>Declaração</dt>
                          <dd>
                            {activeSuggestion.aliasMeta.viaJoin
                              ? 'Cláusula JOIN'
                              : activeSuggestion.aliasMeta.origin === 'cte' &&
                                  activeSuggestion.aliasMeta.alias.toLowerCase() ===
                                    activeSuggestion.aliasMeta.targetTable.toLowerCase()
                                ? 'Bloco WITH'
                                : 'Cláusula FROM'}
                          </dd>
                        </div>

                        {activeSuggestion.aliasMeta.isParentScope && (
                          <div className="south-autocomplete-detail-row">
                            <dt>Escopo</dt>
                            <dd>Consulta externa (correlacionada)</dd>
                          </div>
                        )}

                        {activeSuggestion.aliasMeta.columnCount !== undefined && (
                          <div className="south-autocomplete-detail-row">
                            <dt>Colunas</dt>
                            <dd>
                              {activeSuggestion.aliasMeta.columnCount}{' '}
                              {activeSuggestion.aliasMeta.columnCount === 1
                                ? 'coluna em cache'
                                : 'colunas em cache'}
                            </dd>
                          </div>
                        )}
                      </dl>

                      <p className="south-autocomplete-detail-hint">
                        Confirme com Enter ou Tab para inserir{' '}
                        <span className="south-mono">{activeSuggestion.aliasMeta.alias}.</span> e
                        listar colunas.
                      </p>
                    </aside>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
