import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Code2, Copy, Filter, Lock, X } from 'lucide-react';
import type { QueryColumn } from '../../shared/database';
import type { DatabaseEngine } from '../../shared/ipc';
import { buildGridClipboardPayload, formatCellPlainText } from '../utils/gridCopy';
import {
  applyGridMatchFilters,
  buildMatchFiltersWhereClause,
  formatMatchFilterValuePreview,
  getMatchFilterOperatorSymbol,
  getMatchFilterScopeLabel,
  matchesCellFilterValue,
  toggleGridMatchFilterOperator,
  toggleGridMatchFilterScope,
  type GridMatchFilter,
} from '../utils/gridMatchFilter';
import { Tooltip } from './Tooltip';

export interface GridMatchFilterModalProps {
  isOpen: boolean;
  initialFilters: ReadonlyArray<GridMatchFilter>;
  rows: ReadonlyArray<Record<string, unknown>>;
  columns: ReadonlyArray<QueryColumn>;
  engine: DatabaseEngine;
  onClose: () => void;
}

type ModalCopyState = 'table' | 'where' | 'cell' | null;

async function copyTextWithOptionalHtml(text: string, html?: string): Promise<void> {
  if (html && typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard.write === 'function') {
    try {
      const item = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      });
      await navigator.clipboard.write([item]);
      return;
    } catch {
      // Fallback para texto simples se ClipboardItem não for aceito pelo ambiente
    }
  }
  await navigator.clipboard.writeText(text);
}

function formatModalCellDisplay(value: unknown): {
  text: string;
  isNull: boolean;
  isEmptyString: boolean;
} {
  if (value === null || value === undefined) {
    return { text: 'NULL', isNull: true, isEmptyString: false };
  }
  if (value === '') {
    return { text: '""', isNull: false, isEmptyString: true };
  }
  if (typeof value === 'boolean') {
    return { text: value ? 'Verdadeiro' : 'Falso', isNull: false, isEmptyString: false };
  }
  if (typeof value === 'object') {
    try {
      return { text: JSON.stringify(value), isNull: false, isEmptyString: false };
    } catch {
      return { text: String(value), isNull: false, isEmptyString: false };
    }
  }
  return { text: String(value), isNull: false, isEmptyString: false };
}

export function GridMatchFilterModal({
  isOpen,
  initialFilters,
  rows,
  columns,
  engine,
  onClose,
}: GridMatchFilterModalProps) {
  const [modalFilters, setModalFilters] = useState<GridMatchFilter[]>([]);
  const [copiedState, setCopiedState] = useState<ModalCopyState>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setModalFilters(initialFilters.map((filter) => ({ ...filter })));
    setCopiedState(null);
  }, [isOpen, initialFilters]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Fase de captura para garantir que Esc feche somente o modal sem limpar os filtros da grade principal.
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  const filtered = useMemo(
    () => applyGridMatchFilters(rows, columns, modalFilters),
    [rows, columns, modalFilters],
  );

  const showCopiedFeedback = useCallback((state: Exclude<ModalCopyState, null>) => {
    setCopiedState(state);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedState(null);
    }, 1800);
  }, []);

  const handleCopyTable = useCallback(async () => {
    if (filtered.rows.length === 0 || columns.length === 0) return;
    const columnNames = columns.map((col) => col.name);
    const matrixRows = filtered.rows.map((entry) =>
      columnNames.map((colName) => entry.row[colName]),
    );
    const flatValues = matrixRows.flat();
    const payload = buildGridClipboardPayload('table-headers', columnNames, matrixRows, flatValues);
    if (!payload.text && !payload.html) return;
    try {
      await copyTextWithOptionalHtml(payload.text, payload.html);
      showCopiedFeedback('table');
    } catch {
      // Silencioso caso a área de transferência esteja indisponível
    }
  }, [filtered.rows, columns, showCopiedFeedback]);

  const handleCopyWhere = useCallback(async () => {
    const whereClause = buildMatchFiltersWhereClause({
      filters: modalFilters,
      columns,
      engine,
    });
    if (!whereClause) return;
    try {
      await navigator.clipboard.writeText(whereClause);
      showCopiedFeedback('where');
    } catch {
      // Silencioso caso a área de transferência esteja indisponível
    }
  }, [modalFilters, columns, engine, showCopiedFeedback]);

  const handleCopyCell = useCallback(
    async (value: unknown) => {
      try {
        await navigator.clipboard.writeText(formatCellPlainText(value));
        showCopiedFeedback('cell');
      } catch {
        // Silencioso caso a área de transferência esteja indisponível
      }
    },
    [showCopiedFeedback],
  );

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const totalLabel = filtered.totalCount === 1 ? 'linha' : 'linhas';
  const countSummary = `${filtered.matchedCount.toLocaleString('pt-BR')} de ${filtered.totalCount.toLocaleString('pt-BR')} ${totalLabel}`;

  return createPortal(
    <div
      className="south-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="grid-match-filter-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="south-modal south-match-filter-modal">
        <div className="south-modal-header">
          <div className="south-match-modal-header-left">
            <span className="south-match-modal-icon" aria-hidden="true">
              <Filter size={16} />
            </span>
            <div>
              <div className="south-match-modal-title-row">
                <h2 id="grid-match-filter-modal-title">Registros correspondentes</h2>
                <span className="south-grid-edit-badge is-readonly">
                  <Lock size={10} />
                  <span>Somente leitura</span>
                </span>
              </div>
              <p className="south-modal-subtitle">
                Exibindo {countSummary} em visualização independente.
              </p>
            </div>
          </div>

          <Tooltip content="Fechar visualização (Esc)" placement="left">
            <button
              type="button"
              className="south-icon-btn"
              onClick={onClose}
              aria-label="Fechar visualização de registros correspondentes"
            >
              <X size={16} />
            </button>
          </Tooltip>
        </div>

        <div className="south-modal-body south-match-modal-body">
          <div className="south-match-modal-toolbar">
            <div className="south-grid-filter-chips" aria-label="Critérios da visualização separada">
              {modalFilters.map((filter) => {
                const isInverted = filter.operator === 'not-equals';
                const scopeLabel = getMatchFilterScopeLabel(filter.scope);
                const fullValue = formatMatchFilterValuePreview(filter.value, 200);
                const shortValue = formatMatchFilterValuePreview(filter.value, 24);
                return (
                  <div
                    key={filter.id}
                    className={`south-grid-filter-chip ${isInverted ? 'is-inverted' : ''}`}
                  >
                    <span className="south-grid-filter-chip-col">
                      {filter.scope === 'any-column' ? 'Qualquer coluna' : filter.columnName}
                    </span>
                    <Tooltip
                      content={
                        isInverted
                          ? 'Excluir iguais — clique para voltar a incluir iguais (=)'
                          : 'Incluir iguais — clique para excluir iguais (≠)'
                      }
                      placement="top"
                    >
                      <button
                        type="button"
                        className="south-grid-filter-chip-op"
                        aria-label={isInverted ? 'Alternar para igual (=)' : 'Alternar para diferente (≠)'}
                        onClick={() =>
                          setModalFilters((prev) => toggleGridMatchFilterOperator(prev, filter.id))
                        }
                      >
                        {getMatchFilterOperatorSymbol(filter.operator)}
                      </button>
                    </Tooltip>
                    <Tooltip content={fullValue} placement="top">
                      <span className="south-grid-filter-chip-val">{shortValue}</span>
                    </Tooltip>
                    <Tooltip
                      content={`Escopo: ${scopeLabel}. Clique para alternar entre Mesma coluna e Qualquer coluna.`}
                      placement="top"
                    >
                      <button
                        type="button"
                        className="south-grid-filter-chip-scope"
                        onClick={() =>
                          setModalFilters((prev) => toggleGridMatchFilterScope(prev, filter.id))
                        }
                      >
                        {scopeLabel}
                      </button>
                    </Tooltip>
                  </div>
                );
              })}
            </div>

            <div className="south-grid-filter-actions">
              <Tooltip
                content={
                  copiedState === 'table'
                    ? 'Tabela copiada!'
                    : 'Copiar os registros exibidos com cabeçalho'
                }
                placement="top"
              >
                <button
                  type="button"
                  className={`south-btn south-btn-compact ${copiedState === 'table' ? 'is-copied' : ''}`}
                  disabled={filtered.rows.length === 0}
                  onClick={() => void handleCopyTable()}
                >
                  {copiedState === 'table' ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedState === 'table' ? 'Copiado' : 'Copiar tabela'}</span>
                </button>
              </Tooltip>

              <Tooltip
                content={
                  copiedState === 'where'
                    ? 'Cláusula WHERE copiada!'
                    : 'Copiar cláusula WHERE equivalente aos critérios acima'
                }
                placement="top"
              >
                <button
                  type="button"
                  className={`south-btn south-btn-compact ${copiedState === 'where' ? 'is-copied' : ''}`}
                  disabled={modalFilters.length === 0}
                  onClick={() => void handleCopyWhere()}
                >
                  {copiedState === 'where' ? <Check size={12} /> : <Code2 size={12} />}
                  <span>{copiedState === 'where' ? 'Copiado' : 'Copiar como WHERE'}</span>
                </button>
              </Tooltip>
            </div>
          </div>

          <div className="south-match-modal-table-wrap">
            {filtered.rows.length === 0 ? (
              <div className="south-match-modal-empty">
                <Filter size={18} />
                <span>Nenhum registro corresponde aos critérios selecionados.</span>
              </div>
            ) : (
              <table className="south-results-table south-match-modal-table">
                <thead>
                  <tr>
                    <th className="south-results-row-index">#</th>
                    {columns.map((col, idx) => (
                      <th key={`${col.name}-${idx}`}>{col.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.rows.map((entry) => (
                    <tr key={entry.originalRowIndex}>
                      <td className="south-results-row-index">{entry.originalRowIndex + 1}</td>
                      {columns.map((col, colIdx) => {
                        const cellValue = entry.row[col.name];
                        const formatted = formatModalCellDisplay(cellValue);
                        const isMatchedCell = modalFilters.some((filter) => {
                          if (filter.operator !== 'equals') return false;
                          if (filter.scope === 'same-column' && filter.columnName !== col.name) {
                            return false;
                          }
                          return matchesCellFilterValue(cellValue, filter);
                        });
                        const cellClass = [
                          formatted.isNull ? 'south-cell-empty' : '',
                          isMatchedCell ? 'is-match-cell' : '',
                          'is-copyable-cell',
                        ]
                          .filter(Boolean)
                          .join(' ');
                        return (
                          <td
                            key={colIdx}
                            className={cellClass}
                            onClick={() => void handleCopyCell(cellValue)}
                          >
                            {formatted.isNull ? (
                              <span className="south-cell-null-tag">NULL</span>
                            ) : formatted.isEmptyString ? (
                              <span className="south-cell-empty-str">""</span>
                            ) : (
                              formatted.text
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="south-modal-footer">
          <span className="south-match-modal-hint">
            {copiedState === 'cell'
              ? 'Valor da célula copiado para a área de transferência.'
              : 'Visualização somente leitura — a grade principal permanece intacta ao fundo.'}
          </span>
          <div className="south-modal-footer-right">
            <button type="button" className="south-btn" onClick={onClose}>
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
