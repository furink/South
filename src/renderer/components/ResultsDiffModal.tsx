import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Columns2,
  Copy,
  Download,
  Filter,
  GitCompareArrows,
  Info,
  KeyRound,
  ListOrdered,
  X,
} from 'lucide-react';
import type { QueryExecutionResult } from '../../shared/database';
import {
  buildDiffSummaryCsv,
  buildDiffSummaryMarkdown,
  computeResultsTabDiff,
  formatDiffTableCellValue,
  formatInspectableDiffValue,
  isInspectableDiffValue,
  type TabDiffCell,
  type TabDiffMatchMode,
  type TabDiffRowStatus,
} from '../utils/resultsTabDiff';
import { CELL_FORMAT_LABELS } from '../utils/cellValueFormatter';
import { SearchableSelect, type SearchableSelectOption } from './SearchableSelect';
import { Tooltip } from './Tooltip';

export interface DiffTabOption {
  id: string;
  label: string;
  description: string;
  connectionName: string;
  databaseName: string | null;
  result: QueryExecutionResult;
}

interface ResultsDiffModalProps {
  isOpen: boolean;
  tabs: readonly DiffTabOption[];
  initialLeftTabId: string | null;
  onClose: () => void;
}

const ROW_STATUS_LABEL: Record<TabDiffRowStatus, string> = {
  same: 'Igual',
  modified: 'Modificada',
  added: 'Adicionada',
  removed: 'Removida',
};

const ROW_STATUS_CLASS: Record<TabDiffRowStatus, string> = {
  same: 'is-same',
  modified: 'is-modified',
  added: 'is-added',
  removed: 'is-removed',
};

export function ResultsDiffModal({
  isOpen,
  tabs,
  initialLeftTabId,
  onClose,
}: ResultsDiffModalProps) {
  const [leftTabId, setLeftTabId] = useState<string>('');
  const [rightTabId, setRightTabId] = useState<string>('');
  const [matchMode, setMatchMode] = useState<TabDiffMatchMode>('index');
  const [selectedKeyColumns, setSelectedKeyColumns] = useState<string[]>([]);
  const [onlyDifferences, setOnlyDifferences] = useState(true);
  const [ignoreTypeMismatch, setIgnoreTypeMismatch] = useState(false);
  const [compareOnlyCommonColumns, setCompareOnlyCommonColumns] = useState(false);
  const [inspectedCell, setInspectedCell] = useState<{
    rowLabel: string;
    cell: TabDiffCell;
  } | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<'csv' | 'md' | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const defaultLeft =
      tabs.find((t) => t.id === initialLeftTabId)?.id ?? tabs[0]?.id ?? '';
    const defaultRight =
      tabs.find((t) => t.id !== defaultLeft)?.id ?? tabs[1]?.id ?? defaultLeft;
    setLeftTabId(defaultLeft);
    setRightTabId(defaultRight);
    setMatchMode('index');
    setSelectedKeyColumns([]);
    setOnlyDifferences(true);
    setIgnoreTypeMismatch(false);
    setCompareOnlyCommonColumns(false);
    setInspectedCell(null);
    setCopyFeedback(null);
  }, [isOpen, initialLeftTabId, tabs]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (inspectedCell) {
          setInspectedCell(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, inspectedCell, onClose]);

  const leftTab = useMemo(
    () => tabs.find((t) => t.id === leftTabId) ?? null,
    [tabs, leftTabId],
  );
  const rightTab = useMemo(
    () => tabs.find((t) => t.id === rightTabId) ?? null,
    [tabs, rightTabId],
  );

  const selectOptions = useMemo<SearchableSelectOption<string>[]>(
    () =>
      tabs.map((tab) => ({
        value: tab.id,
        label: tab.label,
        description: tab.description,
      })),
    [tabs],
  );

  const diff = useMemo(() => {
    if (!leftTab || !rightTab) return null;
    return computeResultsTabDiff(leftTab.result, rightTab.result, {
      matchMode,
      keyColumns: selectedKeyColumns,
      ignoreTypeMismatch,
      compareOnlyCommonColumns,
    });
  }, [
    leftTab,
    rightTab,
    matchMode,
    selectedKeyColumns,
    ignoreTypeMismatch,
    compareOnlyCommonColumns,
  ]);

  useEffect(() => {
    if (!diff) return;
    setSelectedKeyColumns((prev) => {
      const filtered = prev.filter((col) => diff.commonColumns.includes(col));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [diff]);

  const visibleRows = useMemo(() => {
    if (!diff) return [];
    return onlyDifferences
      ? diff.rows.filter((r) => r.status !== 'same')
      : diff.rows;
  }, [diff, onlyDifferences]);

  const handleSwapTabs = useCallback(() => {
    setLeftTabId(rightTabId);
    setRightTabId(leftTabId);
    setInspectedCell(null);
  }, [leftTabId, rightTabId]);

  const handleToggleKeyColumn = useCallback((col: string) => {
    setSelectedKeyColumns((prev) =>
      prev.includes(col) ? prev.filter((item) => item !== col) : [...prev, col],
    );
    setInspectedCell(null);
  }, []);

  const handleChangeMatchMode = useCallback(
    (nextMode: TabDiffMatchMode) => {
      setMatchMode(nextMode);
      if (
        nextMode === 'key' &&
        selectedKeyColumns.length === 0 &&
        diff &&
        diff.commonColumns.length > 0
      ) {
        const suggested =
          diff.commonColumns.find((c) => /^(id|codigo|cod|protocolo|uuid)$/i.test(c)) ??
          diff.commonColumns[0];
        setSelectedKeyColumns([suggested]);
      }
      setInspectedCell(null);
    },
    [diff, selectedKeyColumns.length],
  );

  const showCopyFeedback = useCallback((kind: 'csv' | 'md') => {
    setCopyFeedback(kind);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyFeedback(null);
    }, 1800);
  }, []);

  const handleCopyMarkdown = useCallback(async () => {
    if (!diff || !leftTab || !rightTab) return;
    const text = buildDiffSummaryMarkdown(diff, {
      leftLabel: leftTab.label,
      rightLabel: rightTab.label,
      onlyDifferences,
    });
    try {
      await navigator.clipboard.writeText(text);
      showCopyFeedback('md');
    } catch {
      // Falha silenciosa caso área de transferência esteja indisponível
    }
  }, [diff, leftTab, rightTab, onlyDifferences, showCopyFeedback]);

  const handleDownloadCsv = useCallback(() => {
    if (!diff || !leftTab || !rightTab) return;
    const csv = buildDiffSummaryCsv(diff, {
      leftLabel: leftTab.label,
      rightLabel: rightTab.label,
      onlyDifferences,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'comparacao-resultados.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showCopyFeedback('csv');
  }, [diff, leftTab, rightTab, onlyDifferences, showCopyFeedback]);

  const inspectedLeft = useMemo(
    () => (inspectedCell ? formatInspectableDiffValue(inspectedCell.cell.leftValue) : null),
    [inspectedCell],
  );
  const inspectedRight = useMemo(
    () => (inspectedCell ? formatInspectableDiffValue(inspectedCell.cell.rightValue) : null),
    [inspectedCell],
  );

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const hasEnoughTabs = tabs.length >= 2;
  const hasColumnMismatch =
    diff !== null && (diff.onlyLeftColumns.length > 0 || diff.onlyRightColumns.length > 0);
  const isTruncated =
    diff !== null && (diff.summary.truncatedLeft || diff.summary.truncatedRight);

  return createPortal(
    <div
      className="south-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="results-diff-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="south-modal south-diff-modal">
        <div className="south-modal-header">
          <div className="south-diff-header-left">
            <span className="south-diff-header-icon" aria-hidden="true">
              <GitCompareArrows size={18} />
            </span>
            <div className="south-diff-header-text">
              <h2 id="results-diff-modal-title" className="south-modal-title">
                Comparador de Resultados
              </h2>
              <p className="south-diff-subtitle">
                Compare lado a lado os dados de duas abas (incluindo conexões ou bases distintas) sem alterar as consultas abertas.
              </p>
            </div>
          </div>

          <div className="south-diff-header-actions">
            {diff && (
              <>
                <Tooltip content="Copiar resumo das divergências em Markdown" placement="bottom">
                  <button
                    type="button"
                    className="south-btn south-btn-compact"
                    onClick={handleCopyMarkdown}
                  >
                    {copyFeedback === 'md' ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copyFeedback === 'md' ? 'Copiado' : 'Copiar resumo'}</span>
                  </button>
                </Tooltip>
                <Tooltip content="Baixar relatório de divergências em CSV" placement="bottom">
                  <button
                    type="button"
                    className="south-btn south-btn-compact"
                    onClick={handleDownloadCsv}
                  >
                    {copyFeedback === 'csv' ? <Check size={13} /> : <Download size={13} />}
                    <span>{copyFeedback === 'csv' ? 'Exportado' : 'Exportar CSV'}</span>
                  </button>
                </Tooltip>
              </>
            )}
            <Tooltip content="Fechar comparador (Esc)" placement="bottom">
              <button
                type="button"
                className="south-icon-btn"
                aria-label="Fechar comparador de resultados"
                onClick={onClose}
              >
                <X size={16} />
              </button>
            </Tooltip>
          </div>
        </div>

        {!hasEnoughTabs ? (
          <div className="south-diff-empty">
            <GitCompareArrows size={32} />
            <h3>Nenhuma outra aba com resultados disponível</h3>
            <p>
              Execute uma consulta em pelo menos duas abas para comparar os resultados lado a lado.
            </p>
          </div>
        ) : (
          <>
            <div className="south-diff-selectors">
              <div className="south-diff-selector-group">
                <span className="south-diff-side-badge is-left">A</span>
                <div className="south-diff-select-wrap">
                  <span className="south-diff-selector-label">Aba base (A)</span>
                  <SearchableSelect
                    value={leftTabId}
                    options={selectOptions}
                    onChange={(nextId) => {
                      setLeftTabId(nextId);
                      setInspectedCell(null);
                    }}
                    ariaLabel="Selecionar aba base para comparação"
                    searchPlaceholder="Buscar aba ou conexão..."
                    variant="compact"
                  />
                </div>
              </div>

              <Tooltip content="Inverter lados (A ↔ B)" placement="bottom">
                <button
                  type="button"
                  className="south-icon-btn south-diff-swap-btn"
                  aria-label="Inverter abas comparadas"
                  onClick={handleSwapTabs}
                >
                  <ArrowLeftRight size={15} />
                </button>
              </Tooltip>

              <div className="south-diff-selector-group">
                <span className="south-diff-side-badge is-right">B</span>
                <div className="south-diff-select-wrap">
                  <span className="south-diff-selector-label">Aba comparada (B)</span>
                  <SearchableSelect
                    value={rightTabId}
                    options={selectOptions}
                    onChange={(nextId) => {
                      setRightTabId(nextId);
                      setInspectedCell(null);
                    }}
                    ariaLabel="Selecionar aba comparada"
                    searchPlaceholder="Buscar aba ou conexão..."
                    variant="compact"
                  />
                </div>
              </div>
            </div>

            <div className="south-diff-controls">
              <div className="south-diff-segmented" role="group" aria-label="Modo de pareamento">
                <Tooltip content="Parear linhas pela posição ordinal em cada resultado" placement="bottom">
                  <button
                    type="button"
                    className={`south-diff-segmented-btn ${matchMode === 'index' ? 'is-active' : ''}`}
                    aria-pressed={matchMode === 'index'}
                    onClick={() => handleChangeMatchMode('index')}
                  >
                    <ListOrdered size={12} />
                    <span>Por índice</span>
                  </button>
                </Tooltip>
                <Tooltip
                  content="Parear linhas pelo valor de uma ou mais colunas-chave comuns"
                  placement="bottom"
                >
                  <button
                    type="button"
                    className={`south-diff-segmented-btn ${matchMode === 'key' ? 'is-active' : ''}`}
                    aria-pressed={matchMode === 'key'}
                    disabled={!diff || diff.commonColumns.length === 0}
                    onClick={() => handleChangeMatchMode('key')}
                  >
                    <KeyRound size={12} />
                    <span>Por chave</span>
                  </button>
                </Tooltip>
              </div>

              <div className="south-diff-toggles">
                <Tooltip content="Ocultar linhas idênticas e exibir apenas divergências" placement="bottom">
                  <button
                    type="button"
                    className={`south-diff-toggle-btn ${onlyDifferences ? 'is-active' : ''}`}
                    aria-pressed={onlyDifferences}
                    onClick={() => setOnlyDifferences((prev) => !prev)}
                  >
                    <Filter size={12} />
                    <span>Somente diferenças</span>
                  </button>
                </Tooltip>

                <Tooltip
                  content="Tratar valores equivalentes de tipos diferentes (ex.: número 1 e texto '1') como iguais"
                  placement="bottom"
                >
                  <button
                    type="button"
                    className={`south-diff-toggle-btn ${ignoreTypeMismatch ? 'is-active' : ''}`}
                    aria-pressed={ignoreTypeMismatch}
                    onClick={() => setIgnoreTypeMismatch((prev) => !prev)}
                  >
                    <span>Ignorar tipo</span>
                  </button>
                </Tooltip>

                {hasColumnMismatch && (
                  <Tooltip
                    content="Desconsiderar colunas exclusivas de apenas um dos lados ao classificar linhas como modificadas"
                    placement="bottom"
                  >
                    <button
                      type="button"
                      className={`south-diff-toggle-btn ${compareOnlyCommonColumns ? 'is-active' : ''}`}
                      aria-pressed={compareOnlyCommonColumns}
                      onClick={() => setCompareOnlyCommonColumns((prev) => !prev)}
                    >
                      <Columns2 size={12} />
                      <span>Apenas colunas comuns</span>
                    </button>
                  </Tooltip>
                )}
              </div>
            </div>

            {matchMode === 'key' && diff && (
              <div className="south-diff-keys-bar">
                <span className="south-diff-keys-label">Colunas-chave:</span>
                <div className="south-diff-keys-list">
                  {diff.commonColumns.map((col) => {
                    const active = selectedKeyColumns.includes(col);
                    return (
                      <button
                        key={col}
                        type="button"
                        className={`south-diff-key-chip ${active ? 'is-active' : ''}`}
                        aria-pressed={active}
                        onClick={() => handleToggleKeyColumn(col)}
                      >
                        {active && <Check size={11} />}
                        <span>{col}</span>
                      </button>
                    );
                  })}
                </div>
                {selectedKeyColumns.length === 0 && (
                  <span className="south-diff-keys-hint">
                    Selecione ao menos uma coluna (exibindo por índice até lá).
                  </span>
                )}
              </div>
            )}

            {diff && (
              <div className="south-diff-summary-bar">
                <span className="south-diff-stat is-same">
                  Iguais: <strong>{diff.summary.sameRowCount}</strong>
                </span>
                <span className="south-diff-stat is-modified">
                  Modificadas: <strong>{diff.summary.modifiedRowCount}</strong>
                </span>
                <span className="south-diff-stat is-added">
                  Adicionadas (B): <strong>{diff.summary.addedRowCount}</strong>
                </span>
                <span className="south-diff-stat is-removed">
                  Removidas (A): <strong>{diff.summary.removedRowCount}</strong>
                </span>
                <span className="south-diff-stat">
                  Células divergentes: <strong>{diff.summary.divergentCellCount}</strong>
                </span>

                {hasColumnMismatch && (
                  <Tooltip
                    content={[
                      diff.onlyLeftColumns.length > 0
                        ? `Apenas em A: ${diff.onlyLeftColumns.join(', ')}`
                        : null,
                      diff.onlyRightColumns.length > 0
                        ? `Apenas em B: ${diff.onlyRightColumns.join(', ')}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                    placement="bottom"
                  >
                    <span className="south-diff-stat is-warning">
                      <Info size={12} />
                      <span>
                        Colunas divergentes ({diff.onlyLeftColumns.length + diff.onlyRightColumns.length})
                      </span>
                    </span>
                  </Tooltip>
                )}

                {(diff.summary.duplicateKeyCountLeft > 0 ||
                  diff.summary.duplicateKeyCountRight > 0) && (
                  <Tooltip
                    content="Há chaves repetidas; o pareamento foi realizado pela ordem de ocorrência em cada aba."
                    placement="bottom"
                  >
                    <span className="south-diff-stat is-warning">
                      <Info size={12} />
                      <span>Chaves duplicadas detectadas</span>
                    </span>
                  </Tooltip>
                )}

                {isTruncated && (
                  <Tooltip
                    content="A comparação em memória foi limitada às primeiras 2.000 linhas de cada aba para manter a fluidez."
                    placement="bottom"
                  >
                    <span className="south-diff-stat is-warning">
                      <Info size={12} />
                      <span>Limite de 2.000 linhas</span>
                    </span>
                  </Tooltip>
                )}
              </div>
            )}

            <div className="south-diff-body">
              {diff && visibleRows.length === 0 ? (
                <div className="south-diff-empty">
                  <CheckCircle2 size={30} />
                  <h3>
                    {onlyDifferences
                      ? 'Nenhuma divergência encontrada'
                      : 'Nenhum registro para exibir'}
                  </h3>
                  <p>
                    {onlyDifferences
                      ? 'Os resultados das duas abas estão equivalentes para os critérios selecionados.'
                      : 'Execute uma consulta com registros em ambas as abas.'}
                  </p>
                  {onlyDifferences && diff.summary.sameRowCount > 0 && (
                    <button
                      type="button"
                      className="south-btn south-btn-compact"
                      onClick={() => setOnlyDifferences(false)}
                    >
                      Exibir todas as {diff.summary.sameRowCount} linhas iguais
                    </button>
                  )}
                </div>
              ) : (
                diff && (
                  <div className="south-diff-table-wrap">
                    <table className="south-diff-table">
                      <thead>
                        <tr>
                          <th className="south-diff-col-sticky-status">Status</th>
                          <th className="south-diff-col-sticky-ref">
                            {diff.matchMode === 'key' ? 'Chave / Linhas' : 'Linha (A / B)'}
                          </th>
                          {diff.allColumns.map((col) => {
                            const onlyLeft = diff.onlyLeftColumns.includes(col);
                            const onlyRight = diff.onlyRightColumns.includes(col);
                            return (
                              <th
                                key={col}
                                className={
                                  onlyLeft || onlyRight ? 'south-diff-th-missing' : undefined
                                }
                              >
                                <span className="south-diff-th-inner">
                                  <span>{col}</span>
                                  {onlyLeft && (
                                    <Tooltip content="Coluna presente apenas na Aba A" placement="bottom">
                                      <span className="south-diff-col-badge is-left">só A</span>
                                    </Tooltip>
                                  )}
                                  {onlyRight && (
                                    <Tooltip content="Coluna presente apenas na Aba B" placement="bottom">
                                      <span className="south-diff-col-badge is-right">só B</span>
                                    </Tooltip>
                                  )}
                                </span>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody>
                        {visibleRows.map((row) => {
                          const rowRefLabel =
                            row.keyDisplay ??
                            `${row.leftRowIndex !== null ? row.leftRowIndex + 1 : '—'} / ${
                              row.rightRowIndex !== null ? row.rightRowIndex + 1 : '—'
                            }`;
                          const rowRefSub =
                            row.keyDisplay !== null
                              ? `A: ${row.leftRowIndex !== null ? row.leftRowIndex + 1 : '—'} • B: ${
                                  row.rightRowIndex !== null ? row.rightRowIndex + 1 : '—'
                                }`
                              : null;

                          return (
                            <tr
                              key={`${row.diffIndex}-${row.status}`}
                              className={`south-diff-row ${ROW_STATUS_CLASS[row.status]}`}
                            >
                              <td className="south-diff-col-sticky-status">
                                <span
                                  className={`south-diff-status-pill ${ROW_STATUS_CLASS[row.status]}`}
                                >
                                  {ROW_STATUS_LABEL[row.status]}
                                </span>
                              </td>
                              <td className="south-diff-col-sticky-ref">
                                <div className="south-diff-ref-cell">
                                  <span className="south-diff-ref-main">{rowRefLabel}</span>
                                  {rowRefSub && (
                                    <span className="south-diff-ref-sub">{rowRefSub}</span>
                                  )}
                                </div>
                              </td>
                              {diff.allColumns.map((col) => {
                                const cell = row.cells[col];
                                if (!cell) {
                                  return <td key={col} />;
                                }

                                const isModified =
                                  row.status === 'modified' && cell.status === 'modified';
                                const isMissingLeft = cell.status === 'missing_left';
                                const isMissingRight = cell.status === 'missing_right';
                                const isSelectedForInspect =
                                  inspectedCell?.rowLabel === rowRefLabel &&
                                  inspectedCell.cell.column === col;
                                const canInspect =
                                  isInspectableDiffValue(cell.leftValue) ||
                                  isInspectableDiffValue(cell.rightValue) ||
                                  isModified;

                                const leftFormatted = formatDiffTableCellValue(cell.leftValue);
                                const rightFormatted = formatDiffTableCellValue(cell.rightValue);

                                return (
                                  <td
                                    key={col}
                                    className={[
                                      'south-diff-cell',
                                      isModified ? 'is-modified' : '',
                                      isMissingLeft ? 'is-missing-left' : '',
                                      isMissingRight ? 'is-missing-right' : '',
                                      isSelectedForInspect ? 'is-inspected' : '',
                                      canInspect ? 'is-inspectable' : '',
                                    ]
                                      .filter(Boolean)
                                      .join(' ')}
                                    onClick={() => {
                                      if (canInspect) {
                                        setInspectedCell({ rowLabel: rowRefLabel, cell });
                                      }
                                    }}
                                  >
                                    {isModified ? (
                                      <div className="south-diff-split-cell">
                                        <span className="south-diff-val-left">
                                          <em className="south-diff-mini-tag">A</em>
                                          <span
                                            className={
                                              leftFormatted.isNull
                                                ? 'south-grid-null'
                                                : leftFormatted.isEmptyString
                                                  ? 'south-grid-empty'
                                                  : undefined
                                            }
                                          >
                                            {leftFormatted.text}
                                          </span>
                                        </span>
                                        <span className="south-diff-val-right">
                                          <em className="south-diff-mini-tag">B</em>
                                          <span
                                            className={
                                              rightFormatted.isNull
                                                ? 'south-grid-null'
                                                : rightFormatted.isEmptyString
                                                  ? 'south-grid-empty'
                                                  : undefined
                                            }
                                          >
                                            {rightFormatted.text}
                                          </span>
                                        </span>
                                        {cell.typeMismatch && (
                                          <span className="south-diff-type-note">
                                            Tipos diferentes
                                          </span>
                                        )}
                                      </div>
                                    ) : row.status === 'added' ? (
                                      <span
                                        className={
                                          rightFormatted.isNull
                                            ? 'south-grid-null'
                                            : rightFormatted.isEmptyString
                                              ? 'south-grid-empty'
                                              : undefined
                                        }
                                      >
                                        {rightFormatted.text}
                                      </span>
                                    ) : row.status === 'removed' ? (
                                      <span
                                        className={
                                          leftFormatted.isNull
                                            ? 'south-grid-null'
                                            : leftFormatted.isEmptyString
                                              ? 'south-grid-empty'
                                              : undefined
                                        }
                                      >
                                        {leftFormatted.text}
                                      </span>
                                    ) : isMissingLeft ? (
                                      <span className="south-diff-val-right">
                                        <em className="south-diff-mini-tag">B</em>
                                        <span>{rightFormatted.text}</span>
                                      </span>
                                    ) : isMissingRight ? (
                                      <span className="south-diff-val-left">
                                        <em className="south-diff-mini-tag">A</em>
                                        <span>{leftFormatted.text}</span>
                                      </span>
                                    ) : (
                                      <span
                                        className={
                                          leftFormatted.isNull
                                            ? 'south-grid-null'
                                            : leftFormatted.isEmptyString
                                              ? 'south-grid-empty'
                                              : undefined
                                        }
                                      >
                                        {leftFormatted.text}
                                      </span>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              )}
            </div>

            {inspectedCell && inspectedLeft && inspectedRight && (
              <div className="south-diff-inspector">
                <div className="south-diff-inspector-header">
                  <div className="south-diff-inspector-title">
                    <span>
                      Inspeção de campo: <strong>{inspectedCell.cell.column}</strong>
                    </span>
                    <span className="south-diff-inspector-ref">{inspectedCell.rowLabel}</span>
                  </div>
                  <Tooltip content="Fechar inspeção detalhada" placement="top">
                    <button
                      type="button"
                      className="south-icon-btn south-icon-btn-sm"
                      aria-label="Fechar inspeção detalhada"
                      onClick={() => setInspectedCell(null)}
                    >
                      <X size={13} />
                    </button>
                  </Tooltip>
                </div>
                <div className="south-diff-inspector-grid">
                  <div className="south-diff-inspector-pane is-left">
                    <div className="south-diff-inspector-pane-head">
                      <span className="south-diff-side-badge is-left">A</span>
                      <span>{leftTab?.label ?? 'Aba A'}</span>
                      <span className="south-diff-format-pill">
                        {CELL_FORMAT_LABELS[inspectedLeft.format]}
                      </span>
                    </div>
                    <pre className="south-diff-inspector-pre">{inspectedLeft.text}</pre>
                  </div>
                  <div className="south-diff-inspector-pane is-right">
                    <div className="south-diff-inspector-pane-head">
                      <span className="south-diff-side-badge is-right">B</span>
                      <span>{rightTab?.label ?? 'Aba B'}</span>
                      <span className="south-diff-format-pill">
                        {CELL_FORMAT_LABELS[inspectedRight.format]}
                      </span>
                    </div>
                    <pre className="south-diff-inspector-pre">{inspectedRight.text}</pre>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
