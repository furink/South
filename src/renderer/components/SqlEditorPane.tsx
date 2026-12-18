import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  Play,
  Plus,
  Sparkles,
  Square,
  Wand2,
  X,
} from 'lucide-react';
import type { QueryTab } from '../stores/useQueryTabsStore';
import {
  extractStatementAtCursor,
  getAutocompleteSuggestions,
  tokenizeSql,
  type AutocompleteItem,
} from '../utils/sqlTools';
import { Tooltip } from './Tooltip';

interface SqlEditorPaneProps {
  tabs: QueryTab[];
  activeTab: QueryTab | null;
  isProduction: boolean;
  autocompleteItems: AutocompleteItem[];
  onSelectTab: (tabId: string) => void;
  onNewTab: () => void;
  onCloseTab: (tabId: string) => void;
  onSqlChange: (tabId: string, sql: string) => void;
  onMaxRowsChange: (tabId: string, maxRows: number) => void;
  onFormat: (tabId: string) => void;
  onExecute: (
    tabId: string,
    options?: { selectedSql?: string; isProduction?: boolean; confirmed?: boolean },
  ) => void;
  onCancel: (tabId: string) => void;
  onDismissConfirmation: (tabId: string) => void;
}

const ROW_LIMIT_OPTIONS = [100, 500, 1000, 5000] as const;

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
  isProduction,
  autocompleteItems,
  onSelectTab,
  onNewTab,
  onCloseTab,
  onSqlChange,
  onMaxRowsChange,
  onFormat,
  onExecute,
  onCancel,
  onDismissConfirmation,
}: SqlEditorPaneProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const [hasSelection, setHasSelection] = useState(false);
  const [cursorPos, setCursorPos] = useState(0);
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [selectedSuggestionIdx, setSelectedSuggestionIdx] = useState(0);

  const tokens = useMemo(() => tokenizeSql(activeTab?.sql ?? ''), [activeTab?.sql]);
  const lineCount = useMemo(() => {
    const text = activeTab?.sql ?? '';
    return Math.max(1, text.split('\n').length);
  }, [activeTab?.sql]);

  const suggestions = useMemo(() => {
    if (!showAutocomplete || !activeTab) return [];
    return getAutocompleteSuggestions(activeTab.sql, cursorPos, autocompleteItems);
  }, [showAutocomplete, activeTab, cursorPos, autocompleteItems]);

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
      onExecute(activeTab.id, { selectedSql: getSqlToExecute(), isProduction });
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
                      onExecute(activeTab.id, { selectedSql: getSqlToExecute(), isProduction })
                    }
                  >
                    <Play size={12} />
                    <span>{hasSelection ? 'Executar Seleção' : 'Executar'}</span>
                  </button>
                </Tooltip>
              )}

              <Tooltip content="Formatar SQL (Ctrl+Shift+F)">
                <button
                  type="button"
                  className="south-btn south-btn-compact"
                  onClick={() => onFormat(activeTab.id)}
                >
                  <Wand2 size={12} />
                  <span>Formatar</span>
                </button>
              </Tooltip>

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

          {activeTab.pendingConfirmation && (
            <div className="south-confirm-banner" role="alert">
              <div className="south-confirm-banner-text">
                <AlertTriangle size={16} />
                <div>
                  <strong>Confirmação necessária em ambiente de Produção</strong>
                  <p>{activeTab.pendingConfirmation.reason}</p>
                </div>
              </div>
              <div className="south-detail-actions">
                <button
                  type="button"
                  className="south-btn south-btn-compact"
                  onClick={() => onDismissConfirmation(activeTab.id)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="south-btn south-btn-danger south-btn-compact"
                  onClick={() =>
                    onExecute(activeTab.id, {
                      selectedSql: activeTab.pendingConfirmation?.sql,
                      isProduction,
                      confirmed: true,
                    })
                  }
                >
                  Confirmar Execução
                </button>
              </div>
            </div>
          )}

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
