import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  RotateCcw,
  Slash,
  Trash2,
  X,
} from 'lucide-react';
import type { TransactionLogEntry } from '../../shared/database';
import {
  canCommitTabTransaction,
  canRollbackTabTransaction,
  filterTransactionLogEntries,
  type QueryTab,
} from '../stores/useQueryTabsStore';
import {
  formatTransactionDuration,
  formatTransactionTime,
  getIsolationLevelLabel,
  getTransactionModeLabel,
  TRANSACTION_LOG_TYPE_LABELS,
} from '../utils/transactionLabels';
import { Tooltip } from './Tooltip';

interface TransactionLogModalProps {
  isOpen: boolean;
  tab: QueryTab | null;
  connectionName?: string;
  onClose: () => void;
  onCommit: (tabId: string) => void;
  onRollback: (tabId: string) => void;
  onClearHistory: (tabId: string) => void;
}

function getEntryTypeTone(type: TransactionLogEntry['type']): string {
  switch (type) {
    case 'COMMIT':
      return 'is-success';
    case 'ROLLBACK':
    case 'DELETE':
      return 'is-danger';
    case 'INSERT':
    case 'UPDATE':
    case 'DDL':
      return 'is-warning';
    case 'BEGIN':
    case 'ISOLATION':
      return 'is-brand';
    default:
      return 'is-neutral';
  }
}

export function TransactionLogModal({
  isOpen,
  tab,
  connectionName,
  onClose,
  onCommit,
  onRollback,
  onClearHistory,
}: TransactionLogModalProps) {
  const [showAllQueries, setShowAllQueries] = useState(false);
  const [showPreviousTransactions, setShowPreviousTransactions] = useState(false);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const filteredEntries = useMemo(() => {
    if (!tab) return [];
    return filterTransactionLogEntries(tab.transaction, {
      showAllQueries,
      showPreviousTransactions,
    });
  }, [tab, showAllQueries, showPreviousTransactions]);

  const selectedEntry = useMemo(() => {
    if (!selectedEntryId) return null;
    return filteredEntries.find((entry) => entry.id === selectedEntryId) ?? null;
  }, [filteredEntries, selectedEntryId]);

  if (!isOpen || !tab || typeof document === 'undefined') {
    return null;
  }

  const { transaction } = tab;
  const canCommit = canCommitTabTransaction(tab);
  const canRollback = canRollbackTabTransaction(tab);
  const hasPreviousEntries = transaction.log.some(
    (entry) =>
      entry.transactionNumber > 0 &&
      (!transaction.inTransaction || entry.transactionNumber !== transaction.transactionNumber),
  );
  const hasReadEntries = transaction.log.some((entry) => entry.type === 'SELECT');
  const canClearHistory = transaction.log.some(
    (entry) =>
      !transaction.inTransaction || entry.transactionNumber !== transaction.transactionNumber,
  );

  return createPortal(
    <div
      className="south-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-log-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="south-modal south-tx-log-modal">
        <div className="south-modal-header">
          <div className="south-tx-log-header-left">
            <span className="south-tx-log-header-icon" aria-hidden="true">
              <History size={18} />
            </span>
            <div>
              <h2 id="tx-log-modal-title">Log de Transações</h2>
              <p className="south-modal-subtitle">
                {tab.title}
                {connectionName ? ` • ${connectionName}` : ''} •{' '}
                {getTransactionModeLabel(transaction.mode)} •{' '}
                {getIsolationLevelLabel(transaction.isolationLevel)}
              </p>
            </div>
          </div>

          <div className="south-tx-log-header-right">
            <span
              className={`south-tx-status-pill ${
                transaction.inTransaction ? 'is-active' : 'is-idle'
              }`}
            >
              {transaction.inTransaction
                ? `Transação ativa • ${transaction.pendingCount} ${
                    transaction.pendingCount === 1 ? 'pendência' : 'pendências'
                  }`
                : 'Sem transação ativa'}
            </span>

            <Tooltip content="Fechar log de transações (Esc)" placement="left">
              <button
                type="button"
                className="south-icon-btn"
                onClick={onClose}
                aria-label="Fechar log de transações"
              >
                <X size={16} />
              </button>
            </Tooltip>
          </div>
        </div>

        <div className="south-tx-log-toolbar">
          <div className="south-tx-log-filters">
            <label className="south-tx-log-checkbox">
              <input
                type="checkbox"
                checked={showAllQueries}
                onChange={(e) => setShowAllQueries(e.target.checked)}
              />
              <span>Mostrar todas as consultas</span>
            </label>

            <label className="south-tx-log-checkbox">
              <input
                type="checkbox"
                checked={showPreviousTransactions}
                onChange={(e) => setShowPreviousTransactions(e.target.checked)}
              />
              <span>Mostrar transações anteriores</span>
            </label>
          </div>

          <div className="south-tx-log-actions">
            {transaction.inTransaction && (
              <>
                <Tooltip content="Confirmar alterações pendentes desta aba (Ctrl+Alt+C)">
                  <button
                    type="button"
                    className="south-btn south-btn-compact south-tx-btn-commit"
                    disabled={!canCommit}
                    onClick={() => onCommit(tab.id)}
                  >
                    {transaction.isCommitting ? (
                      <Loader2 size={12} className="south-spin" />
                    ) : (
                      <CheckCircle2 size={12} />
                    )}
                    <span>Commit</span>
                  </button>
                </Tooltip>

                <Tooltip content="Reverter alterações pendentes desta aba (Ctrl+Alt+R)">
                  <button
                    type="button"
                    className="south-btn south-btn-compact south-tx-btn-rollback"
                    disabled={!canRollback}
                    onClick={() => onRollback(tab.id)}
                  >
                    {transaction.isRollingBack ? (
                      <Loader2 size={12} className="south-spin" />
                    ) : (
                      <RotateCcw size={12} />
                    )}
                    <span>Rollback</span>
                  </button>
                </Tooltip>
              </>
            )}

            <Tooltip content="Limpar registros de transações já encerradas">
              <button
                type="button"
                className="south-btn south-btn-compact"
                disabled={!canClearHistory}
                onClick={() => {
                  onClearHistory(tab.id);
                  setSelectedEntryId(null);
                }}
              >
                <Trash2 size={12} />
                <span>Limpar histórico</span>
              </button>
            </Tooltip>
          </div>
        </div>

        <div className="south-tx-log-body">
          {filteredEntries.length === 0 ? (
            <div className="south-tx-log-empty">
              <Clock size={22} />
              <strong>Nenhum registro para exibir com os filtros atuais</strong>
              <p>
                {!transaction.inTransaction && hasPreviousEntries && !showPreviousTransactions
                  ? 'Não há transação aberta no momento. Ative "Mostrar transações anteriores" para consultar o histórico desta aba.'
                  : !showAllQueries && hasReadEntries
                    ? 'Apenas consultas de leitura foram executadas. Ative "Mostrar todas as consultas" para visualizá-las.'
                    : 'As operações executadas nesta aba aparecerão aqui em tempo real com duração, linhas afetadas e resultado.'}
              </p>
            </div>
          ) : (
            <div className="south-tx-log-table-wrap">
              <table className="south-tx-log-table">
                <thead>
                  <tr>
                    <th>Hora</th>
                    <th>Tipo</th>
                    <th>Consulta</th>
                    <th>Duração</th>
                    <th>Linhas afetadas</th>
                    <th>Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEntries.map((entry) => {
                    const isSelected = selectedEntry?.id === entry.id;
                    return (
                      <tr
                        key={entry.id}
                        className={`south-tx-log-row ${isSelected ? 'is-selected' : ''} ${
                          entry.status === 'error' ? 'is-error' : ''
                        }`}
                        onClick={() => setSelectedEntryId(isSelected ? null : entry.id)}
                      >
                        <td className="south-tx-log-cell-time">
                          {formatTransactionTime(entry.timestamp)}
                        </td>
                        <td>
                          <span className={`south-tx-type-badge ${getEntryTypeTone(entry.type)}`}>
                            {TRANSACTION_LOG_TYPE_LABELS[entry.type]}
                          </span>
                        </td>
                        <td className="south-tx-log-cell-sql">
                          <span className="south-mono">{entry.sql}</span>
                        </td>
                        <td className="south-tx-log-cell-num">
                          {formatTransactionDuration(entry.durationMs)}
                        </td>
                        <td className="south-tx-log-cell-num">
                          {entry.affectedRows !== undefined
                            ? entry.affectedRows.toLocaleString('pt-BR')
                            : entry.rowCount !== undefined
                              ? `${entry.rowCount.toLocaleString('pt-BR')} lidas`
                              : '—'}
                        </td>
                        <td className="south-tx-log-cell-status">
                          <span className={`south-tx-result-tag is-${entry.status}`}>
                            {entry.status === 'success' ? (
                              <CheckCircle2 size={12} />
                            ) : entry.status === 'cancelled' ? (
                              <Slash size={12} />
                            ) : (
                              <AlertCircle size={12} />
                            )}
                            <span>{entry.resultMessage}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {selectedEntry && (
            <div className="south-tx-log-preview">
              <div className="south-tx-log-preview-head">
                <strong>Detalhes do comando selecionado</strong>
                <span>
                  {formatTransactionTime(selectedEntry.timestamp)} •{' '}
                  {formatTransactionDuration(selectedEntry.durationMs)}
                </span>
              </div>
              <pre className="south-tx-log-preview-sql">{selectedEntry.sql}</pre>
            </div>
          )}
        </div>

        <div className="south-modal-footer south-tx-log-footer">
          <span className="south-tx-log-footer-meta">
            {filteredEntries.length}{' '}
            {filteredEntries.length === 1 ? 'registro exibido' : 'registros exibidos'} de{' '}
            {transaction.log.length} no total desta aba.
          </span>

          <button type="button" className="south-btn south-btn-primary" onClick={onClose}>
            Fechar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
