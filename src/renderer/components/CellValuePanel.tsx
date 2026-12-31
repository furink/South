import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import {
  AlertTriangle,
  Ban,
  Braces,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Code2,
  Copy,
  Eye,
  FileSearch,
  FileText,
  Pencil,
  Route,
  Search,
  ShieldCheck,
  Undo2,
  WrapText,
  X,
} from 'lucide-react';
import {
  buildJsonPath,
  CELL_FORMAT_LABELS,
  CELL_FORMAT_OPTIONS,
  convertValueToRawText,
  DATE_MASK_OPTIONS,
  describeValueSize,
  detectCellValueFormat,
  findJsonMatches,
  findTextMatches,
  formatBinaryHex,
  formatCellValueForCopy,
  formatDateWithMask,
  formatJsonCompact,
  formatJsonPretty,
  formatXmlPretty,
  isNullOrUndefinedValue,
  loadCellValuePrefs,
  resolveEffectiveFormat,
  saveCellValuePrefs,
  splitTextByMatches,
  tryParseJson,
  type CellValueFormat,
  type CellValuePreferences,
  type DateMaskKey,
  type HtmlViewMode,
  type JsonSearchMatch,
  type JsonViewMode,
} from '../utils/cellValueFormatter';
import {
  coerceInlineInputValue,
  formatOriginalValueTooltip,
  formatValueForInlineEditor,
} from '../utils/gridInlineEdit';
import { SearchableSelect } from './SearchableSelect';
import { Tooltip } from './Tooltip';

const JSON_TREE_DEFAULT_EXPAND_DEPTH = 2;
const JSON_TREE_PAGE_SIZE = 150;

export interface CellValuePanelProps {
  hasSelection: boolean;
  value: unknown;
  columnName?: string;
  rowNumber?: number;
  isEditable?: boolean;
  readOnlyReason?: string;
  isEdited?: boolean;
  originalValue?: unknown;
  columnDataType?: string;
  onChangeValue?: (nextValue: unknown) => void;
  onRevertValue?: () => void;
}

function collectAncestorPaths(jsonPath: string): string[] {
  const ancestors: string[] = ['$'];
  let cursor = 1;
  while (cursor < jsonPath.length) {
    const ch = jsonPath[cursor];
    if (ch === '.') {
      const nextDot = jsonPath.indexOf('.', cursor + 1);
      const nextBracket = jsonPath.indexOf('[', cursor + 1);
      let end = jsonPath.length;
      if (nextDot !== -1 && nextDot < end) end = nextDot;
      if (nextBracket !== -1 && nextBracket < end) end = nextBracket;
      ancestors.push(jsonPath.slice(0, end));
      cursor = end;
    } else if (ch === '[') {
      const closeBracket = jsonPath.indexOf(']', cursor + 1);
      if (closeBracket === -1) break;
      ancestors.push(jsonPath.slice(0, closeBracket + 1));
      cursor = closeBracket + 1;
    } else {
      cursor += 1;
    }
  }
  return ancestors;
}

function collectAllExpandablePaths(node: unknown, path = '$', out = new Set<string>()): Set<string> {
  if (node !== null && typeof node === 'object') {
    if (Array.isArray(node)) {
      if (node.length > 0) {
        out.add(path);
        const limit = Math.min(node.length, JSON_TREE_PAGE_SIZE);
        for (let i = 0; i < limit; i += 1) {
          collectAllExpandablePaths(node[i], buildJsonPath(path, i), out);
        }
      }
    } else {
      const keys = Object.keys(node as Record<string, unknown>);
      if (keys.length > 0) {
        out.add(path);
        const limit = Math.min(keys.length, JSON_TREE_PAGE_SIZE);
        for (let i = 0; i < limit; i += 1) {
          const key = keys[i];
          collectAllExpandablePaths(
            (node as Record<string, unknown>)[key],
            buildJsonPath(path, key),
            out,
          );
        }
      }
    }
  }
  return out;
}

function formatNodeCopyValue(node: unknown): string {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string') return node;
  if (typeof node === 'object') {
    try {
      return JSON.stringify(node, null, 2);
    } catch {
      return String(node);
    }
  }
  return String(node);
}

interface HighlightedTextProps {
  text: string;
  matches: ReturnType<typeof findTextMatches>['matches'];
  activeMatchIndex: number;
  activeMarkRef: React.RefObject<HTMLElement | null>;
}

const HighlightedText = memo(function HighlightedText({
  text,
  matches,
  activeMatchIndex,
  activeMarkRef,
}: HighlightedTextProps) {
  const segments = useMemo(() => splitTextByMatches(text, matches), [text, matches]);

  if (matches.length === 0) {
    return <>{text}</>;
  }

  return (
    <>
      {segments.map((segment, idx) => {
        if (!segment.isMatch) {
          return <span key={idx}>{segment.text}</span>;
        }
        const isActive = segment.matchIndex === activeMatchIndex;
        return (
          <mark
            key={idx}
            ref={isActive ? activeMarkRef : undefined}
            className={`south-val-highlight ${isActive ? 'is-active' : ''}`}
          >
            {segment.text}
          </mark>
        );
      })}
    </>
  );
});

/**
 * Colorização leve e segura (sem `dangerouslySetInnerHTML`) para código JSON.
 */
function renderJsonSyntax(text: string): ReactNode {
  const tokenRe =
    /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const [full, strToken, colonPart, literalToken, numToken] = match;
    if (strToken !== undefined) {
      if (colonPart) {
        parts.push(
          <span key={keyCounter++} className="south-val-tok-key">
            {strToken}
          </span>,
        );
        parts.push(colonPart);
      } else {
        parts.push(
          <span key={keyCounter++} className="south-val-tok-string">
            {strToken}
          </span>,
        );
      }
    } else if (literalToken !== undefined) {
      parts.push(
        <span
          key={keyCounter++}
          className={literalToken === 'null' ? 'south-val-tok-null' : 'south-val-tok-bool'}
        >
          {literalToken}
        </span>,
      );
    } else if (numToken !== undefined) {
      parts.push(
        <span key={keyCounter++} className="south-val-tok-number">
          {numToken}
        </span>,
      );
    } else {
      parts.push(full);
    }
    lastIndex = match.index + full.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

/**
 * Colorização leve e segura para XML e código HTML.
 */
function renderMarkupSyntax(text: string): ReactNode {
  const tokenRe = /(<!--[\s\S]*?-->)|(<!\[CDATA\[[\s\S]*?\]\]>)|(<\?[\s\S]*?\?>)|(<\/?[A-Za-z_][\w.:-]*)|(\/?>)|(\s[A-Za-z_:][\w.:-]*)(=)("[^"]*"|'[^']*')/g;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const [full, comment, cdata, decl, tagStart, tagEnd, attrName, eq, attrVal] = match;
    if (comment || cdata || decl) {
      parts.push(
        <span key={keyCounter++} className="south-val-tok-comment">
          {full}
        </span>,
      );
    } else if (tagStart) {
      parts.push(
        <span key={keyCounter++} className="south-val-tok-tag">
          {tagStart}
        </span>,
      );
    } else if (tagEnd) {
      parts.push(
        <span key={keyCounter++} className="south-val-tok-tag">
          {tagEnd}
        </span>,
      );
    } else if (attrName && eq && attrVal) {
      parts.push(
        <span key={keyCounter++} className="south-val-tok-key">
          {attrName}
        </span>,
      );
      parts.push(eq);
      parts.push(
        <span key={keyCounter++} className="south-val-tok-string">
          {attrVal}
        </span>,
      );
    } else {
      parts.push(full);
    }
    lastIndex = match.index + full.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

interface JsonTreeNodeProps {
  label?: string | number;
  value: unknown;
  path: string;
  depth: number;
  expandedPaths: Set<string>;
  matchedPaths: Set<string>;
  matchedKeyPaths: Set<string>;
  activeMatchPath: string | null;
  copiedToken: string | null;
  onTogglePath: (path: string) => void;
  onCopyText: (text: string, token: string) => void;
  activeNodeRef: React.RefObject<HTMLDivElement | null>;
}

const JsonTreeNode = memo(function JsonTreeNode({
  label,
  value,
  path,
  depth,
  expandedPaths,
  matchedPaths,
  matchedKeyPaths,
  activeMatchPath,
  copiedToken,
  onTogglePath,
  onCopyText,
  activeNodeRef,
}: JsonTreeNodeProps) {
  const [visibleLimit, setVisibleLimit] = useState(JSON_TREE_PAGE_SIZE);
  const isArray = Array.isArray(value);
  const isObject = value !== null && typeof value === 'object' && !isArray;
  const isExpandable = isArray || isObject;
  const isExpanded = expandedPaths.has(path);
  const isActiveMatch = activeMatchPath === path;
  const isKeyMatch = matchedKeyPaths.has(path);
  const isValueMatch = matchedPaths.has(path);

  const labelNode =
    label !== undefined ? (
      <span
        className={`south-json-key ${typeof label === 'number' ? 'is-index' : ''} ${
          isKeyMatch ? 'south-val-highlight' : ''
        } ${isKeyMatch && isActiveMatch ? 'is-active' : ''}`}
      >
        {typeof label === 'number' ? `[${label}]` : label}
        <span className="south-json-colon">:</span>
      </span>
    ) : null;

  const actions = (
    <span className="south-json-node-actions">
      <Tooltip content={`Copiar caminho (${path})`} placement="top">
        <button
          type="button"
          className={`south-json-action-btn ${copiedToken === `path:${path}` ? 'is-copied' : ''}`}
          aria-label={`Copiar caminho ${path}`}
          onClick={(e) => {
            e.stopPropagation();
            onCopyText(path, `path:${path}`);
          }}
        >
          {copiedToken === `path:${path}` ? <Check size={10} /> : <Route size={10} />}
        </button>
      </Tooltip>
      <Tooltip content="Copiar valor deste nó" placement="top">
        <button
          type="button"
          className={`south-json-action-btn ${copiedToken === `val:${path}` ? 'is-copied' : ''}`}
          aria-label={`Copiar valor de ${path}`}
          onClick={(e) => {
            e.stopPropagation();
            onCopyText(formatNodeCopyValue(value), `val:${path}`);
          }}
        >
          {copiedToken === `val:${path}` ? <Check size={10} /> : <Copy size={10} />}
        </button>
      </Tooltip>
    </span>
  );

  if (!isExpandable) {
    let valueClass = 'south-val-tok-string';
    let displayText: string;
    if (value === null || value === undefined) {
      valueClass = 'south-val-tok-null';
      displayText = 'null';
    } else if (typeof value === 'boolean') {
      valueClass = 'south-val-tok-bool';
      displayText = value ? 'true' : 'false';
    } else if (typeof value === 'number') {
      valueClass = 'south-val-tok-number';
      displayText = String(value);
    } else {
      displayText = JSON.stringify(String(value));
    }

    return (
      <div
        ref={isActiveMatch ? activeNodeRef : undefined}
        className={`south-json-row ${isActiveMatch ? 'is-active-match' : ''}`}
        style={{ paddingLeft: `${depth * 14 + 14}px` }}
      >
        {labelNode}
        <span
          className={`south-json-leaf-value ${valueClass} ${
            isValueMatch && !isKeyMatch ? 'south-val-highlight' : ''
          } ${isValueMatch && !isKeyMatch && isActiveMatch ? 'is-active' : ''}`}
        >
          {displayText}
        </span>
        {actions}
      </div>
    );
  }

  const entries: Array<[string | number, unknown]> = isArray
    ? value.map((item, index) => [index, item])
    : Object.entries(value as Record<string, unknown>);
  const count = entries.length;
  const openBracket = isArray ? '[' : '{';
  const closeBracket = isArray ? ']' : '}';
  const summaryLabel = isArray
    ? `${count} ${count === 1 ? 'item' : 'itens'}`
    : `${count} ${count === 1 ? 'campo' : 'campos'}`;
  const visibleEntries = entries.slice(0, visibleLimit);
  const remaining = count - visibleEntries.length;

  return (
    <div className="south-json-branch">
      <div
        ref={isActiveMatch ? activeNodeRef : undefined}
        className={`south-json-row is-branch ${isActiveMatch ? 'is-active-match' : ''}`}
        style={{ paddingLeft: `${depth * 14}px` }}
        onClick={() => {
          if (count > 0) onTogglePath(path);
        }}
        role="button"
        tabIndex={0}
        aria-expanded={count > 0 ? isExpanded : undefined}
        onKeyDown={(e) => {
          if (count > 0 && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onTogglePath(path);
          }
        }}
      >
        <span className="south-json-chevron" aria-hidden="true">
          {count > 0 ? (
            isExpanded ? (
              <ChevronDown size={11} />
            ) : (
              <ChevronRight size={11} />
            )
          ) : null}
        </span>
        {labelNode}
        <span className="south-json-punct">
          {openBracket}
          {!isExpanded && (
            <>
              <span className="south-json-summary">{summaryLabel}</span>
              {closeBracket}
            </>
          )}
        </span>
        {actions}
      </div>

      {isExpanded && count > 0 && (
        <div className="south-json-children">
          {visibleEntries.map(([childKey, childVal]) => {
            const childPath = buildJsonPath(path, childKey);
            return (
              <JsonTreeNode
                key={childPath}
                label={childKey}
                value={childVal}
                path={childPath}
                depth={depth + 1}
                expandedPaths={expandedPaths}
                matchedPaths={matchedPaths}
                matchedKeyPaths={matchedKeyPaths}
                activeMatchPath={activeMatchPath}
                copiedToken={copiedToken}
                onTogglePath={onTogglePath}
                onCopyText={onCopyText}
                activeNodeRef={activeNodeRef}
              />
            );
          })}
          {remaining > 0 && (
            <div
              className="south-json-more-row"
              style={{ paddingLeft: `${(depth + 1) * 14 + 14}px` }}
            >
              <button
                type="button"
                className="south-json-more-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setVisibleLimit((prev) => prev + JSON_TREE_PAGE_SIZE);
                }}
              >
                Mostrar mais {Math.min(remaining, JSON_TREE_PAGE_SIZE)} ({remaining} restantes)
              </button>
            </div>
          )}
          <div
            className="south-json-row is-closing"
            style={{ paddingLeft: `${depth * 14 + 14}px` }}
          >
            <span className="south-json-punct">{closeBracket}</span>
          </div>
        </div>
      )}
    </div>
  );
});

/**
 * Painel de Visualização e Formatação de Valor de Célula (REC-049 / IDEIA-015).
 * Exibido na aba **Valor** do `ResultsAuxPanel`.
 */
export const CellValuePanel = memo(function CellValuePanel({
  hasSelection,
  value,
  columnName,
  rowNumber,
  isEditable = false,
  readOnlyReason,
  isEdited = false,
  originalValue,
  columnDataType,
  onChangeValue,
  onRevertValue,
}: CellValuePanelProps) {
  const [prefs, setPrefs] = useState<CellValuePreferences>(() => loadCellValuePrefs());
  const [selectedFormat, setSelectedFormat] = useState<CellValueFormat>('auto');
  const [searchQuery, setSearchQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => new Set(['$']));
  const [isEditMode, setIsEditMode] = useState(false);
  const [editDraft, setEditDraft] = useState('');

  const copyTimerRef = useRef<number | null>(null);
  const activeMarkRef = useRef<HTMLElement | null>(null);
  const activeTreeNodeRef = useRef<HTMLDivElement | null>(null);
  const localEditRef = useRef(false);

  const canEdit = Boolean(isEditable && onChangeValue);

  // Sai do modo de edição apenas ao trocar a célula selecionada ou perder permissão
  useEffect(() => {
    setIsEditMode(false);
    setEditDraft(formatValueForInlineEditor(value));
  }, [columnName, rowNumber, canEdit]);

  // Sincroniza rascunho quando o valor muda externamente (ex.: edição inline na grade ou reversão)
  useEffect(() => {
    if (localEditRef.current) {
      localEditRef.current = false;
      return;
    }
    setEditDraft(formatValueForInlineEditor(value));
  }, [value]);

  const emitEditedDraft = useCallback(
    (nextText: string) => {
      if (!onChangeValue) return;
      setEditDraft(nextText);
      localEditRef.current = true;
      const coerced = coerceInlineInputValue(nextText, originalValue, columnDataType);
      onChangeValue(coerced);
    },
    [onChangeValue, originalValue, columnDataType],
  );

  const handleSetNullFromPanel = useCallback(() => {
    if (!onChangeValue) return;
    localEditRef.current = false;
    setEditDraft('');
    setIsEditMode(false);
    onChangeValue(null);
  }, [onChangeValue]);

  const handleSetEmptyStringFromPanel = useCallback(() => {
    if (!onChangeValue) return;
    setEditDraft('');
    localEditRef.current = true;
    onChangeValue('');
  }, [onChangeValue]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const updatePrefs = useCallback(
    (updater: (prev: CellValuePreferences) => CellValuePreferences) => {
      setPrefs((prev) => {
        const next = updater(prev);
        saveCellValuePrefs(next);
        return next;
      });
    },
    [],
  );

  const detectedFormat = useMemo(() => detectCellValueFormat(value), [value]);
  const effectiveFormat = useMemo(
    () => resolveEffectiveFormat(value, selectedFormat),
    [value, selectedFormat],
  );
  const sizeLabel = useMemo(() => describeValueSize(value), [value]);
  const rawText = useMemo(() => convertValueToRawText(value), [value]);
  const parsedJson = useMemo(() => tryParseJson(value), [value]);

  const jsonPrettyText = useMemo(
    () => (effectiveFormat === 'json' ? formatJsonPretty(value, 2) : ''),
    [effectiveFormat, value],
  );
  const jsonCompactText = useMemo(
    () => (effectiveFormat === 'json' ? formatJsonCompact(value) : ''),
    [effectiveFormat, value],
  );
  const markupPrettyText = useMemo(
    () =>
      effectiveFormat === 'xml' || effectiveFormat === 'html' ? formatXmlPretty(rawText, 2) : '',
    [effectiveFormat, rawText],
  );
  const hexDump = useMemo(
    () => (effectiveFormat === 'binary' ? formatBinaryHex(value, 16, 4096) : null),
    [effectiveFormat, value],
  );
  const formattedDate = useMemo(
    () =>
      effectiveFormat === 'date'
        ? formatDateWithMask(value, prefs.dateMask, { allowNumericTimestamp: true })
        : null,
    [effectiveFormat, value, prefs.dateMask],
  );

  const editDraftDatePreview = useMemo(
    () =>
      isEditMode && effectiveFormat === 'date' && editDraft.trim()
        ? formatDateWithMask(editDraft, prefs.dateMask, { allowNumericTimestamp: true })
        : null,
    [isEditMode, effectiveFormat, editDraft, prefs.dateMask],
  );

  const editDraftJsonValidation = useMemo(() => {
    if (!isEditMode || effectiveFormat !== 'json') return null;
    if (!editDraft.trim()) return { ok: false, error: 'Conteúdo vazio.' };
    try {
      JSON.parse(editDraft);
      return { ok: true, error: null };
    } catch {
      return { ok: false, error: 'Sintaxe JSON incompleta ou inválida.' };
    }
  }, [isEditMode, effectiveFormat, editDraft]);

  const handleEnterEditMode = useCallback(() => {
    if (!canEdit) return;
    if (effectiveFormat === 'json' && parsedJson.ok) {
      setEditDraft(formatJsonPretty(value, 2));
    } else if (effectiveFormat === 'xml') {
      setEditDraft(formatXmlPretty(rawText, 2));
    } else {
      setEditDraft(formatValueForInlineEditor(value));
    }
    setIsEditMode(true);
  }, [canEdit, effectiveFormat, parsedJson.ok, value, rawText]);

  const handleFormatDraftJson = useCallback(
    (compact: boolean) => {
      try {
        const parsed = JSON.parse(editDraft);
        const formatted = compact ? JSON.stringify(parsed) : JSON.stringify(parsed, null, 2);
        emitEditedDraft(formatted);
      } catch {
        // Mantém rascunho atual quando JSON ainda não é válido
      }
    },
    [editDraft, emitEditedDraft],
  );

  const handleFormatDraftXml = useCallback(() => {
    const formatted = formatXmlPretty(editDraft, 2);
    emitEditedDraft(formatted);
  }, [editDraft, emitEditedDraft]);

  const handleInsertNowIso = useCallback(() => {
    const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
    emitEditedDraft(nowIso);
  }, [emitEditedDraft]);

  // Reinicia expansão padrão da árvore ao trocar o conteúdo inspecionado
  useEffect(() => {
    if (!parsedJson.ok) {
      setExpandedPaths(new Set(['$']));
      return;
    }
    const defaults = new Set<string>(['$']);
    const expandDefaults = (node: unknown, path: string, depth: number) => {
      if (depth >= JSON_TREE_DEFAULT_EXPAND_DEPTH || node === null || typeof node !== 'object') {
        return;
      }
      defaults.add(path);
      if (Array.isArray(node)) {
        const limit = Math.min(node.length, 25);
        for (let i = 0; i < limit; i += 1) {
          expandDefaults(node[i], buildJsonPath(path, i), depth + 1);
        }
      } else {
        const keys = Object.keys(node as Record<string, unknown>);
        const limit = Math.min(keys.length, 25);
        for (let i = 0; i < limit; i += 1) {
          const key = keys[i];
          expandDefaults(
            (node as Record<string, unknown>)[key],
            buildJsonPath(path, key),
            depth + 1,
          );
        }
      }
    };
    expandDefaults(parsedJson.data, '$', 0);
    setExpandedPaths(defaults);
  }, [parsedJson]);

  // Conteúdo textual pesquisável (para modos que exibem texto/código)
  const searchableText = useMemo(() => {
    if (effectiveFormat === 'text') return rawText;
    if (effectiveFormat === 'json' && prefs.jsonViewMode !== 'tree') {
      return prefs.jsonViewMode === 'compact' ? jsonCompactText : jsonPrettyText;
    }
    if (effectiveFormat === 'xml') return markupPrettyText;
    if (effectiveFormat === 'html' && prefs.htmlViewMode === 'code') return markupPrettyText;
    return '';
  }, [
    effectiveFormat,
    rawText,
    prefs.jsonViewMode,
    prefs.htmlViewMode,
    jsonCompactText,
    jsonPrettyText,
    markupPrettyText,
  ]);

  const isJsonTreeMode =
    effectiveFormat === 'json' && prefs.jsonViewMode === 'tree' && parsedJson.ok;
  const showSearchBar =
    !isEditMode &&
    hasSelection &&
    !isNullOrUndefinedValue(value) &&
    (effectiveFormat === 'text' ||
      effectiveFormat === 'json' ||
      effectiveFormat === 'xml' ||
      (effectiveFormat === 'html' && prefs.htmlViewMode === 'code'));

  const textSearch = useMemo(
    () =>
      showSearchBar && !isJsonTreeMode && searchQuery
        ? findTextMatches(searchableText, searchQuery, { caseSensitive })
        : { matches: [], totalFound: 0, truncated: false },
    [showSearchBar, isJsonTreeMode, searchableText, searchQuery, caseSensitive],
  );

  const jsonTreeSearch = useMemo<JsonSearchMatch[]>(
    () =>
      isJsonTreeMode && parsedJson.ok && searchQuery
        ? findJsonMatches(parsedJson.data, searchQuery, { caseSensitive })
        : [],
    [isJsonTreeMode, parsedJson, searchQuery, caseSensitive],
  );

  const matchedPaths = useMemo(
    () => new Set(jsonTreeSearch.filter((m) => m.target === 'value').map((m) => m.path)),
    [jsonTreeSearch],
  );
  const matchedKeyPaths = useMemo(
    () => new Set(jsonTreeSearch.filter((m) => m.target === 'key').map((m) => m.path)),
    [jsonTreeSearch],
  );

  const totalMatches = isJsonTreeMode ? jsonTreeSearch.length : textSearch.matches.length;
  const totalMatchesLabel = isJsonTreeMode
    ? jsonTreeSearch.length
    : textSearch.totalFound;

  useEffect(() => {
    setActiveMatchIdx(0);
  }, [searchQuery, caseSensitive, effectiveFormat, prefs.jsonViewMode, prefs.htmlViewMode, value]);

  const activeJsonMatch = isJsonTreeMode ? jsonTreeSearch[activeMatchIdx] ?? null : null;

  // Auto-expande os caminhos ancestrais da ocorrência ativa na árvore JSON
  useEffect(() => {
    if (!activeJsonMatch) return;
    const ancestors = collectAncestorPaths(activeJsonMatch.path);
    setExpandedPaths((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const anc of ancestors) {
        if (!next.has(anc)) {
          next.add(anc);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activeJsonMatch]);

  useEffect(() => {
    if (!searchQuery || totalMatches === 0) return;
    const raf = window.requestAnimationFrame(() => {
      const target = isJsonTreeMode ? activeTreeNodeRef.current : activeMarkRef.current;
      target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeMatchIdx, isJsonTreeMode, searchQuery, totalMatches]);

  const handleCopyText = useCallback(async (text: string, token: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedToken(token);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedToken(null);
      }, 1500);
    } catch {
      // Falha silenciosa caso área de transferência não esteja disponível
    }
  }, []);

  const handleCopyMain = useCallback(() => {
    const content = formatCellValueForCopy({
      value,
      effectiveFormat,
      jsonViewMode: prefs.jsonViewMode,
      dateMask: prefs.dateMask,
    });
    if (!content) return;
    void handleCopyText(content, 'main');
  }, [value, effectiveFormat, prefs.jsonViewMode, prefs.dateMask, handleCopyText]);

  const handleStepMatch = useCallback(
    (delta: 1 | -1) => {
      if (totalMatches === 0) return;
      setActiveMatchIdx((prev) => (prev + delta + totalMatches) % totalMatches);
    },
    [totalMatches],
  );

  const handleSearchKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleStepMatch(event.shiftKey ? -1 : 1);
    } else if (event.key === 'Escape' && searchQuery) {
      event.stopPropagation();
      setSearchQuery('');
    }
  };

  const handleTogglePath = useCallback((path: string) => {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }, []);

  const handleExpandAllJson = useCallback(() => {
    if (!parsedJson.ok) return;
    setExpandedPaths(collectAllExpandablePaths(parsedJson.data));
  }, [parsedJson]);

  const handleCollapseAllJson = useCallback(() => {
    setExpandedPaths(new Set(['$']));
  }, []);

  if (!hasSelection) {
    return (
      <div className="south-calc-empty">
        <FileSearch size={18} />
        <strong>Selecione uma célula</strong>
        <span>
          Clique em qualquer célula da grade para inspecionar seu conteúdo completo em JSON,
          texto, data, XML, HTML ou hexadecimal.
        </span>
      </div>
    );
  }

  const isNullValue = isNullOrUndefinedValue(value);
  const canCopyMain = !isNullValue && formatCellValueForCopy({
    value,
    effectiveFormat,
    jsonViewMode: prefs.jsonViewMode,
    dateMask: prefs.dateMask,
  }).length > 0;

  return (
    <div className="south-val-body">
      <div className="south-val-meta-bar">
        <div className="south-val-meta-info">
          <Tooltip
            content={
              columnName
                ? rowNumber
                  ? `Coluna ${columnName} • Linha ${rowNumber}`
                  : `Coluna ${columnName}`
                : 'Célula selecionada'
            }
            placement="top"
          >
            <span className="south-val-col-name">
              {columnName || 'Célula'}
              {rowNumber ? <span className="south-val-row-num">#{rowNumber}</span> : null}
            </span>
          </Tooltip>
          <span className="south-val-size">{sizeLabel}</span>
          {isEdited && (
            <Tooltip
              content={formatOriginalValueTooltip(originalValue, value)}
              placement="top"
            >
              <span className="south-val-edited-pill">Alterado</span>
            </Tooltip>
          )}
        </div>

        <div className="south-val-meta-actions">
          {isEdited && onRevertValue && (
            <Tooltip
              content={`Reverter célula • ${formatOriginalValueTooltip(originalValue, value)}`}
              placement="top"
            >
              <button
                type="button"
                className="south-icon-btn south-icon-btn-sm"
                aria-label="Reverter valor desta célula"
                onClick={() => {
                  setIsEditMode(false);
                  onRevertValue();
                }}
              >
                <Undo2 size={11} />
              </button>
            </Tooltip>
          )}

          {canEdit && (
            <Tooltip
              content={
                isEditMode
                  ? 'Voltar para visualização formatada'
                  : 'Editar valor desta célula (reflete em tempo real na grade)'
              }
              placement="top"
            >
              <button
                type="button"
                className={`south-val-copy-main ${isEditMode ? 'is-active' : ''}`}
                aria-label={isEditMode ? 'Visualizar valor' : 'Editar valor da célula'}
                aria-pressed={isEditMode}
                onClick={() => {
                  if (isEditMode) {
                    setIsEditMode(false);
                  } else {
                    handleEnterEditMode();
                  }
                }}
              >
                {isEditMode ? <Eye size={11} /> : <Pencil size={11} />}
                <span>{isEditMode ? 'Visualizar' : 'Editar'}</span>
              </button>
            </Tooltip>
          )}

          {!canEdit && readOnlyReason && (
            <Tooltip content={readOnlyReason} placement="top">
              <span className="south-val-size" aria-label="Célula somente leitura">
                Somente leitura
              </span>
            </Tooltip>
          )}

          <Tooltip
            content={copiedToken === 'main' ? 'Copiado!' : 'Copiar valor no formato selecionado'}
            placement="top"
          >
            <button
              type="button"
              className={`south-val-copy-main ${copiedToken === 'main' ? 'is-copied' : ''}`}
              disabled={!canCopyMain}
              aria-label="Copiar valor formatado"
              onClick={handleCopyMain}
            >
              {copiedToken === 'main' ? <Check size={11} /> : <Copy size={11} />}
              <span>{copiedToken === 'main' ? 'Copiado' : 'Copiar'}</span>
            </button>
          </Tooltip>
        </div>
      </div>

      {(!isNullValue || isEditMode) && (
        <div className="south-val-toolbar">
          <div className="south-val-format-select">
            <SearchableSelect<CellValueFormat>
              value={selectedFormat}
              options={CELL_FORMAT_OPTIONS}
              onChange={setSelectedFormat}
              ariaLabel="Formato de exibição do valor"
              variant="compact"
              placeholder="Formato"
              searchPlaceholder="Filtrar formato..."
              dropdownMinWidth={168}
            />
          </div>

          {selectedFormat === 'auto' && (
            <Tooltip content={`Formato detectado automaticamente: ${CELL_FORMAT_LABELS[detectedFormat]}`} placement="top">
              <span className="south-val-detected-badge">
                {CELL_FORMAT_LABELS[detectedFormat]}
              </span>
            </Tooltip>
          )}

          {effectiveFormat === 'text' && (
            <Tooltip
              content={prefs.wordWrap ? 'Desativar quebra de linha' : 'Ativar quebra de linha'}
              placement="top"
            >
              <button
                type="button"
                className={`south-icon-btn south-icon-btn-sm ${prefs.wordWrap ? 'is-active' : ''}`}
                aria-label="Alternar quebra de linha"
                aria-pressed={prefs.wordWrap}
                onClick={() => updatePrefs((prev) => ({ ...prev, wordWrap: !prev.wordWrap }))}
              >
                <WrapText size={12} />
              </button>
            </Tooltip>
          )}

          {effectiveFormat === 'json' && (
            <div className="south-val-mode-switch" role="group" aria-label="Modo de visualização JSON">
              {(
                [
                  { key: 'pretty', label: 'Fmt', tip: 'Código JSON formatado com indentação' },
                  { key: 'compact', label: 'Min', tip: 'JSON compactado em uma única linha' },
                  { key: 'tree', label: 'Árvore', tip: 'Árvore colapsável interativa com cópia de caminho' },
                ] as ReadonlyArray<{ key: JsonViewMode; label: string; tip: string }>
              ).map((opt) => (
                <Tooltip key={opt.key} content={opt.tip} placement="top">
                  <button
                    type="button"
                    className={`south-val-mode-btn ${prefs.jsonViewMode === opt.key ? 'is-active' : ''}`}
                    aria-pressed={prefs.jsonViewMode === opt.key}
                    onClick={() => updatePrefs((prev) => ({ ...prev, jsonViewMode: opt.key }))}
                  >
                    {opt.label}
                  </button>
                </Tooltip>
              ))}
            </div>
          )}

          {effectiveFormat === 'html' && (
            <div className="south-val-mode-switch" role="group" aria-label="Modo de visualização HTML">
              {(
                [
                  { key: 'code', label: 'Código', tip: 'Exibir código HTML formatado' },
                  { key: 'preview', label: 'Prévia', tip: 'Pré-visualização isolada sem execução de scripts' },
                ] as ReadonlyArray<{ key: HtmlViewMode; label: string; tip: string }>
              ).map((opt) => (
                <Tooltip key={opt.key} content={opt.tip} placement="top">
                  <button
                    type="button"
                    className={`south-val-mode-btn ${prefs.htmlViewMode === opt.key ? 'is-active' : ''}`}
                    aria-pressed={prefs.htmlViewMode === opt.key}
                    onClick={() => updatePrefs((prev) => ({ ...prev, htmlViewMode: opt.key }))}
                  >
                    {opt.label}
                  </button>
                </Tooltip>
              ))}
            </div>
          )}
        </div>
      )}

      {showSearchBar && (
        <div className="south-val-search-bar">
          <Search size={12} className="south-val-search-icon" aria-hidden="true" />
          <input
            type="text"
            className="south-val-search-input"
            value={searchQuery}
            placeholder={
              effectiveFormat === 'json' ? 'Buscar chave ou valor...' : 'Buscar no conteúdo...'
            }
            aria-label="Buscar dentro do valor da célula"
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={handleSearchKeyDown}
          />
          {searchQuery && (
            <span className="south-val-search-count">
              {totalMatches === 0
                ? '0'
                : `${activeMatchIdx + 1}/${totalMatchesLabel}${textSearch.truncated && !isJsonTreeMode ? '+' : ''}`}
            </span>
          )}
          <Tooltip content="Diferenciar maiúsculas e minúsculas" placement="top">
            <button
              type="button"
              className={`south-val-search-btn ${caseSensitive ? 'is-active' : ''}`}
              aria-label="Diferenciar maiúsculas e minúsculas"
              aria-pressed={caseSensitive}
              onClick={() => setCaseSensitive((prev) => !prev)}
            >
              Aa
            </button>
          </Tooltip>
          {searchQuery && totalMatches > 0 && (
            <>
              <Tooltip content="Ocorrência anterior (Shift+Enter)" placement="top">
                <button
                  type="button"
                  className="south-val-search-btn"
                  aria-label="Ocorrência anterior"
                  onClick={() => handleStepMatch(-1)}
                >
                  <ChevronUp size={12} />
                </button>
              </Tooltip>
              <Tooltip content="Próxima ocorrência (Enter)" placement="top">
                <button
                  type="button"
                  className="south-val-search-btn"
                  aria-label="Próxima ocorrência"
                  onClick={() => handleStepMatch(1)}
                >
                  <ChevronDown size={12} />
                </button>
              </Tooltip>
            </>
          )}
          {searchQuery && (
            <Tooltip content="Limpar busca" placement="top">
              <button
                type="button"
                className="south-val-search-btn"
                aria-label="Limpar busca"
                onClick={() => setSearchQuery('')}
              >
                <X size={11} />
              </button>
            </Tooltip>
          )}
        </div>
      )}

      <div className="south-val-viewer">
        {isEditMode && canEdit ? (
          <div className="south-val-edit-wrap">
            <div className="south-val-edit-toolbar">
              <div className="south-val-edit-toolbar-group">
                {effectiveFormat === 'json' && (
                  <>
                    <Tooltip content="Formatar JSON com indentação" placement="top">
                      <button
                        type="button"
                        className="south-val-mini-btn"
                        disabled={!editDraftJsonValidation?.ok}
                        onClick={() => handleFormatDraftJson(false)}
                      >
                        Formatar JSON
                      </button>
                    </Tooltip>
                    <Tooltip content="Compactar JSON em uma única linha" placement="top">
                      <button
                        type="button"
                        className="south-val-mini-btn"
                        disabled={!editDraftJsonValidation?.ok}
                        onClick={() => handleFormatDraftJson(true)}
                      >
                        Compactar
                      </button>
                    </Tooltip>
                  </>
                )}
                {effectiveFormat === 'xml' && (
                  <Tooltip content="Formatar XML com indentação" placement="top">
                    <button
                      type="button"
                      className="south-val-mini-btn"
                      onClick={handleFormatDraftXml}
                    >
                      Formatar XML
                    </button>
                  </Tooltip>
                )}
                {effectiveFormat === 'date' && (
                  <Tooltip content="Preencher com data e hora atual em formato ISO" placement="top">
                    <button
                      type="button"
                      className="south-val-mini-btn"
                      onClick={handleInsertNowIso}
                    >
                      <Clock size={10} />
                      <span>Agora</span>
                    </button>
                  </Tooltip>
                )}
              </div>

              <div className="south-val-edit-toolbar-group">
                <Tooltip content='Definir como texto vazio ("") — diferente de NULL' placement="top">
                  <button
                    type="button"
                    className="south-val-mini-btn"
                    onClick={handleSetEmptyStringFromPanel}
                  >
                    Texto vazio ("")
                  </button>
                </Tooltip>
                <Tooltip content="Definir valor ausente (NULL)" placement="top">
                  <button
                    type="button"
                    className="south-val-mini-btn"
                    onClick={handleSetNullFromPanel}
                  >
                    <Ban size={10} />
                    <span>Definir NULL</span>
                  </button>
                </Tooltip>
              </div>
            </div>

            {effectiveFormat === 'date' ? (
              <div className="south-val-date-view">
                <div className="south-val-date-field">
                  <label className="south-val-field-label">
                    <Calendar size={11} />
                    <span>Valor da data / hora</span>
                  </label>
                  <input
                    type="text"
                    className="south-val-edit-date-input"
                    value={editDraft}
                    placeholder="AAAA-MM-DD HH:mm:ss"
                    aria-label="Editar valor de data da célula"
                    onChange={(e) => emitEditedDraft(e.target.value)}
                  />
                </div>

                <div className="south-val-date-field">
                  <label className="south-val-field-label">
                    <Calendar size={11} />
                    <span>Máscara de pré-visualização</span>
                  </label>
                  <SearchableSelect<DateMaskKey>
                    value={prefs.dateMask}
                    options={DATE_MASK_OPTIONS}
                    onChange={(mask) => updatePrefs((prev) => ({ ...prev, dateMask: mask }))}
                    ariaLabel="Máscara de formatação de data"
                    variant="compact"
                    searchPlaceholder="Filtrar máscara..."
                    dropdownMinWidth={210}
                  />
                </div>

                {editDraftDatePreview ? (
                  <div className="south-val-date-result">
                    <span className="south-val-date-value">{editDraftDatePreview}</span>
                  </div>
                ) : editDraft.trim() ? (
                  <div className="south-val-notice">
                    Formato não reconhecido para pré-visualização de data; o valor será enviado exatamente como digitado.
                  </div>
                ) : null}
              </div>
            ) : (
              <>
                <textarea
                  className="south-val-edit-textarea"
                  value={editDraft}
                  placeholder="Digite o novo valor da célula..."
                  aria-label={`Editar conteúdo de ${columnName || 'célula'}`}
                  spellCheck={false}
                  onChange={(e) => emitEditedDraft(e.target.value)}
                />
                {effectiveFormat === 'json' && editDraftJsonValidation && (
                  <div
                    className={`south-val-edit-status ${
                      editDraftJsonValidation.ok ? 'is-valid' : 'is-invalid'
                    }`}
                    role="status"
                  >
                    {editDraftJsonValidation.ok ? (
                      <>
                        <Check size={12} />
                        <span>JSON válido</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle size={12} />
                        <span>{editDraftJsonValidation.error}</span>
                      </>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        ) : isNullValue ? (
          <div className="south-calc-empty">
            <FileText size={18} />
            <strong>NULL (valor ausente)</strong>
            <span>Esta célula não possui conteúdo preenchido.</span>
            {canEdit && (
              <div className="south-val-empty-actions">
                <button
                  type="button"
                  className="south-btn south-btn-compact south-btn-primary"
                  onClick={handleEnterEditMode}
                >
                  <Pencil size={11} />
                  <span>Preencher valor</span>
                </button>
                <Tooltip content='Gravar texto vazio ("") diferente de NULL' placement="top">
                  <button
                    type="button"
                    className="south-btn south-btn-compact"
                    onClick={handleSetEmptyStringFromPanel}
                  >
                    <span>Texto vazio ("")</span>
                  </button>
                </Tooltip>
              </div>
            )}
          </div>
        ) : effectiveFormat === 'date' ? (
          <div className="south-val-date-view">
            <div className="south-val-date-field">
              <label className="south-val-field-label">
                <Calendar size={11} />
                <span>Máscara de exibição</span>
              </label>
              <SearchableSelect<DateMaskKey>
                value={prefs.dateMask}
                options={DATE_MASK_OPTIONS}
                onChange={(mask) => updatePrefs((prev) => ({ ...prev, dateMask: mask }))}
                ariaLabel="Máscara de formatação de data"
                variant="compact"
                searchPlaceholder="Filtrar máscara..."
                dropdownMinWidth={210}
              />
            </div>

            {formattedDate ? (
              <div className="south-val-date-result">
                <span className="south-val-date-value">{formattedDate}</span>
                <Tooltip
                  content={copiedToken === 'date' ? 'Copiado!' : 'Copiar data neste formato'}
                  placement="top"
                >
                  <button
                    type="button"
                    className={`south-calc-copy-btn ${copiedToken === 'date' ? 'is-copied' : ''}`}
                    aria-label="Copiar data formatada"
                    onClick={() => void handleCopyText(formattedDate, 'date')}
                  >
                    {copiedToken === 'date' ? <Check size={11} /> : <Copy size={11} />}
                  </button>
                </Tooltip>
              </div>
            ) : (
              <div className="south-val-notice">
                Não foi possível interpretar este conteúdo como uma data válida.
              </div>
            )}

            <div className="south-val-date-original">
              <span className="south-val-field-label">Valor original</span>
              <code>{rawText}</code>
            </div>

            {formattedDate && (
              <div className="south-val-date-presets">
                <span className="south-val-field-label">Outros formatos rápidos</span>
                <div className="south-val-date-list">
                  {DATE_MASK_OPTIONS.map((maskOpt) => {
                    const preview = formatDateWithMask(value, maskOpt.value, {
                      allowNumericTimestamp: true,
                    });
                    if (!preview) return null;
                    const isActive = prefs.dateMask === maskOpt.value;
                    const token = `preset:${maskOpt.value}`;
                    return (
                      <div
                        key={maskOpt.value}
                        className={`south-val-date-preset-row ${isActive ? 'is-active' : ''}`}
                      >
                        <button
                          type="button"
                          className="south-val-date-preset-select"
                          onClick={() =>
                            updatePrefs((prev) => ({ ...prev, dateMask: maskOpt.value }))
                          }
                        >
                          <span className="south-val-preset-mask">{maskOpt.label}</span>
                          <span className="south-val-preset-val">{preview}</span>
                        </button>
                        <Tooltip
                          content={copiedToken === token ? 'Copiado!' : `Copiar como ${maskOpt.label}`}
                          placement="left"
                        >
                          <button
                            type="button"
                            className={`south-calc-copy-btn ${copiedToken === token ? 'is-copied' : ''}`}
                            aria-label={`Copiar data no formato ${maskOpt.label}`}
                            onClick={() => void handleCopyText(preview, token)}
                          >
                            {copiedToken === token ? <Check size={10} /> : <Copy size={10} />}
                          </button>
                        </Tooltip>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : effectiveFormat === 'json' ? (
          prefs.jsonViewMode === 'tree' && parsedJson.ok ? (
            <div className="south-json-tree-wrap">
              <div className="south-json-tree-bar">
                <span className="south-json-tree-hint">
                  <Braces size={11} />
                  {activeJsonMatch ? (
                    <span className="south-json-active-path">
                      {activeJsonMatch.path}
                    </span>
                  ) : (
                    <span>Clique nos nós para expandir</span>
                  )}
                </span>
                <div className="south-json-tree-bar-actions">
                  <Tooltip content="Expandir todos os níveis" placement="top">
                    <button
                      type="button"
                      className="south-val-mini-btn"
                      onClick={handleExpandAllJson}
                    >
                      Expandir
                    </button>
                  </Tooltip>
                  <Tooltip content="Recolher para a raiz" placement="top">
                    <button
                      type="button"
                      className="south-val-mini-btn"
                      onClick={handleCollapseAllJson}
                    >
                      Recolher
                    </button>
                  </Tooltip>
                </div>
              </div>
              <div className="south-json-tree" role="tree" aria-label="Árvore JSON">
                <JsonTreeNode
                  value={parsedJson.data}
                  path="$"
                  depth={0}
                  expandedPaths={expandedPaths}
                  matchedPaths={matchedPaths}
                  matchedKeyPaths={matchedKeyPaths}
                  activeMatchPath={activeJsonMatch?.path ?? null}
                  copiedToken={copiedToken}
                  onTogglePath={handleTogglePath}
                  onCopyText={(txt, tok) => void handleCopyText(txt, tok)}
                  activeNodeRef={activeTreeNodeRef}
                />
              </div>
            </div>
          ) : (
            <pre
              className={`south-val-code ${prefs.jsonViewMode === 'compact' ? 'is-wrap' : ''}`}
            >
              {!parsedJson.ok && (
                <span className="south-val-inline-warn">
                  Conteúdo não pôde ser interpretado como JSON válido. Exibindo texto original.
                  {'\n\n'}
                </span>
              )}
              {searchQuery && textSearch.matches.length > 0 ? (
                <HighlightedText
                  text={searchableText}
                  matches={textSearch.matches}
                  activeMatchIndex={activeMatchIdx}
                  activeMarkRef={activeMarkRef}
                />
              ) : parsedJson.ok ? (
                renderJsonSyntax(searchableText)
              ) : (
                searchableText
              )}
            </pre>
          )
        ) : effectiveFormat === 'xml' ? (
          <pre className="south-val-code">
            {searchQuery && textSearch.matches.length > 0 ? (
              <HighlightedText
                text={markupPrettyText}
                matches={textSearch.matches}
                activeMatchIndex={activeMatchIdx}
                activeMarkRef={activeMarkRef}
              />
            ) : (
              renderMarkupSyntax(markupPrettyText)
            )}
          </pre>
        ) : effectiveFormat === 'html' ? (
          prefs.htmlViewMode === 'preview' ? (
            <div className="south-val-html-preview-wrap">
              <div className="south-val-html-safety">
                <ShieldCheck size={12} />
                <span>Pré-visualização isolada (scripts e formulários desabilitados).</span>
              </div>
              <iframe
                className="south-val-html-iframe"
                sandbox=""
                srcDoc={rawText}
                aria-label="Pré-visualização segura de conteúdo HTML"
              />
            </div>
          ) : (
            <pre className="south-val-code">
              {searchQuery && textSearch.matches.length > 0 ? (
                <HighlightedText
                  text={markupPrettyText}
                  matches={textSearch.matches}
                  activeMatchIndex={activeMatchIdx}
                  activeMarkRef={activeMarkRef}
                />
              ) : (
                renderMarkupSyntax(markupPrettyText)
              )}
            </pre>
          )
        ) : effectiveFormat === 'binary' && hexDump ? (
          <div className="south-val-hex-wrap">
            <div className="south-val-hex-header">
              <Code2 size={11} />
              <span>
                {hexDump.totalBytes.toLocaleString('pt-BR')}{' '}
                {hexDump.totalBytes === 1 ? 'byte' : 'bytes'}
                {hexDump.truncated ? ' (exibindo primeiros 4.096 bytes)' : ''}
              </span>
            </div>
            <div className="south-val-hex-table" role="region" aria-label="Visualização hexadecimal">
              {hexDump.lines.map((line) => (
                <div key={line.offset} className="south-val-hex-row">
                  <span className="south-val-hex-offset">{line.offset}</span>
                  <span className="south-val-hex-bytes">{line.hex}</span>
                  <span className="south-val-hex-ascii">{line.ascii}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <pre className={`south-val-code south-val-text ${prefs.wordWrap ? 'is-wrap' : ''}`}>
            {searchQuery && textSearch.matches.length > 0 ? (
              <HighlightedText
                text={rawText}
                matches={textSearch.matches}
                activeMatchIndex={activeMatchIdx}
                activeMarkRef={activeMarkRef}
              />
            ) : (
              rawText
            )}
          </pre>
        )}
      </div>
    </div>
  );
});
