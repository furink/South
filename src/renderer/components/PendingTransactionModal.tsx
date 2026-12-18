import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Loader2, RotateCcw, X } from 'lucide-react';
import { Tooltip } from './Tooltip';

export type PendingTransactionActionReason =
  | 'close-tab'
  | 'disconnect'
  | 'close-app'
  | 'switch-auto';

export interface PendingTransactionItem {
  tabId: string;
  tabTitle: string;
  connectionId: string;
  connectionName: string;
  pendingCount: number;
}

export interface PendingTransactionDialogState {
  reason: PendingTransactionActionReason;
  items: PendingTransactionItem[];
  isProcessing: boolean;
  errorMessage: string | null;
}

interface PendingTransactionModalProps {
  dialog: PendingTransactionDialogState | null;
  onCancel: () => void;
  onCommitAndProceed: () => void;
  onRollbackAndProceed: () => void;
}

const DIALOG_COPY: Record<
  PendingTransactionActionReason,
  { title: string; subtitle: string; commitLabel: string; rollbackLabel: string }
> = {
  'close-tab': {
    title: 'Transação pendente nesta aba',
    subtitle:
      'Escolha se deseja confirmar ou reverter as alterações pendentes antes de fechar a aba.',
    commitLabel: 'Confirmar (Commit)',
    rollbackLabel: 'Reverter (Rollback)',
  },
  disconnect: {
    title: 'Transações pendentes antes de desconectar',
    subtitle:
      'Existem alterações não confirmadas nesta conexão. Decida como finalizar antes de encerrar a sessão.',
    commitLabel: 'Confirmar (Commit)',
    rollbackLabel: 'Reverter (Rollback)',
  },
  'close-app': {
    title: 'Transações pendentes antes de encerrar',
    subtitle:
      'Há transações em aberto que podem manter bloqueios no servidor. Escolha como encerrá-las com segurança.',
    commitLabel: 'Confirmar (Commit)',
    rollbackLabel: 'Reverter (Rollback)',
  },
  'switch-auto': {
    title: 'Transação pendente ao ativar Auto-commit',
    subtitle:
      'Esta aba possui alterações pendentes. Confirme ou reverta a transação atual antes de mudar para Auto-commit.',
    commitLabel: 'Confirmar (Commit)',
    rollbackLabel: 'Reverter (Rollback)',
  },
};

export function PendingTransactionModal({
  dialog,
  onCancel,
  onCommitAndProceed,
  onRollbackAndProceed,
}: PendingTransactionModalProps) {
  useEffect(() => {
    if (!dialog || dialog.isProcessing) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dialog, onCancel]);

  if (!dialog || typeof document === 'undefined') {
    return null;
  }

  const copy = DIALOG_COPY[dialog.reason];
  const totalPendingOps = dialog.items.reduce((acc, item) => acc + item.pendingCount, 0);

  return createPortal(
    <div
      className="south-modal-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="pending-tx-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !dialog.isProcessing) {
          onCancel();
        }
      }}
    >
      <div className="south-modal south-tx-pending-modal">
        <div className="south-modal-header">
          <div className="south-guard-header-left">
            <span className="south-guard-icon is-warning" aria-hidden="true">
              <AlertTriangle size={18} />
            </span>
            <div>
              <h2 id="pending-tx-modal-title">{copy.title}</h2>
              <p className="south-modal-subtitle">{copy.subtitle}</p>
            </div>
          </div>

          <Tooltip content="Cancelar ação (Esc)" placement="left">
            <button
              type="button"
              className="south-icon-btn"
              disabled={dialog.isProcessing}
              onClick={onCancel}
              aria-label="Cancelar"
            >
              <X size={16} />
            </button>
          </Tooltip>
        </div>

        <div className="south-modal-body south-tx-pending-body">
          <div className="south-tx-pending-summary">
            <span>
              {dialog.items.length === 1
                ? 'Aba com transação aberta:'
                : `${dialog.items.length} abas com transações abertas (${totalPendingOps} operações pendentes):`}
            </span>
            <ul className="south-tx-pending-list">
              {dialog.items.map((item) => (
                <li key={item.tabId} className="south-tx-pending-item">
                  <div className="south-tx-pending-item-meta">
                    <strong>{item.tabTitle}</strong>
                    <span>{item.connectionName}</span>
                  </div>
                  <span className="south-tx-pending-count">
                    {item.pendingCount}{' '}
                    {item.pendingCount === 1 ? 'operação pendente' : 'operações pendentes'}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {dialog.errorMessage && (
            <div className="south-feedback south-feedback-error" role="alert">
              <AlertTriangle size={15} />
              <span>{dialog.errorMessage}</span>
            </div>
          )}
        </div>

        <div className="south-modal-footer south-tx-pending-footer">
          <button
            type="button"
            className="south-btn"
            disabled={dialog.isProcessing}
            onClick={onCancel}
          >
            Cancelar
          </button>

          <div className="south-modal-footer-right">
            <button
              type="button"
              className="south-btn south-btn-danger"
              disabled={dialog.isProcessing}
              onClick={onRollbackAndProceed}
            >
              {dialog.isProcessing ? (
                <Loader2 size={14} className="south-spin" />
              ) : (
                <RotateCcw size={14} />
              )}
              <span>{copy.rollbackLabel}</span>
            </button>

            <button
              type="button"
              className="south-btn south-btn-primary"
              disabled={dialog.isProcessing}
              onClick={onCommitAndProceed}
            >
              {dialog.isProcessing ? (
                <Loader2 size={14} className="south-spin" />
              ) : (
                <CheckCircle2 size={14} />
              )}
              <span>{copy.commitLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
