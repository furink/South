import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import { Tooltip } from './Tooltip';

export type GridPendingEditsReason =
  | 'close-tab'
  | 're-execute'
  | 'change-database'
  | 'clear-results'
  | 'disconnect'
  | 'close-app';

export interface GridPendingEditsDialogState {
  reason: GridPendingEditsReason;
  tabTitle?: string;
  editedCellCount: number;
  editedRowCount: number;
  insertedRowCount?: number;
  deletedRowCount?: number;
}

interface GridPendingEditsModalProps {
  dialog: GridPendingEditsDialogState | null;
  onCancel: () => void;
  onDiscardAndProceed: () => void;
}

const REASON_COPY: Record<
  GridPendingEditsReason,
  { title: string; subtitle: string; proceedLabel: string }
> = {
  'close-tab': {
    title: 'Alterações não salvas nesta aba',
    subtitle:
      'Existem edições pendentes na grade de resultados. Se você fechar a aba agora, essas alterações serão perdidas.',
    proceedLabel: 'Descartar e Fechar Aba',
  },
  're-execute': {
    title: 'Alterações não salvas na grade',
    subtitle:
      'Re-executar a consulta substituirá os resultados atuais e descartará todas as edições ainda não salvas.',
    proceedLabel: 'Descartar e Re-executar',
  },
  'change-database': {
    title: 'Alterações não salvas ao trocar de base',
    subtitle:
      'Trocar a base de dados ou o esquema ativo descartará as edições pendentes na grade de resultados.',
    proceedLabel: 'Descartar e Trocar Base',
  },
  'clear-results': {
    title: 'Alterações não salvas na grade',
    subtitle:
      'Limpar os resultados removerá todas as edições pendentes que ainda não foram salvas no banco.',
    proceedLabel: 'Descartar e Limpar',
  },
  disconnect: {
    title: 'Alterações não salvas antes de desconectar',
    subtitle:
      'Existem edições pendentes na grade de resultados desta conexão. Desconectar agora descartará essas alterações.',
    proceedLabel: 'Descartar e Desconectar',
  },
  'close-app': {
    title: 'Alterações não salvas antes de encerrar',
    subtitle:
      'Há edições pendentes na grade de resultados que ainda não foram salvas. Deseja descartá-las e encerrar o aplicativo?',
    proceedLabel: 'Descartar e Encerrar',
  },
};

export function GridPendingEditsModal({
  dialog,
  onCancel,
  onDiscardAndProceed,
}: GridPendingEditsModalProps) {
  useEffect(() => {
    if (!dialog) return;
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

  const copy = REASON_COPY[dialog.reason];
  const insertedRowCount = dialog.insertedRowCount ?? 0;
  const deletedRowCount = dialog.deletedRowCount ?? 0;
  const summaryParts: string[] = [];
  if (insertedRowCount > 0) {
    summaryParts.push(
      `${insertedRowCount.toLocaleString('pt-BR')} ${
        insertedRowCount === 1 ? 'novo registro' : 'novos registros'
      }`,
    );
  }
  if (dialog.editedCellCount > 0) {
    const cellLabel = dialog.editedCellCount === 1 ? 'célula alterada' : 'células alteradas';
    const rowLabel = dialog.editedRowCount === 1 ? 'registro' : 'registros';
    summaryParts.push(
      `${dialog.editedCellCount.toLocaleString('pt-BR')} ${cellLabel} em ${dialog.editedRowCount.toLocaleString('pt-BR')} ${rowLabel}`,
    );
  }
  if (deletedRowCount > 0) {
    summaryParts.push(
      `${deletedRowCount.toLocaleString('pt-BR')} ${
        deletedRowCount === 1 ? 'registro para excluir' : 'registros para excluir'
      }`,
    );
  }
  const summaryLabel = summaryParts.join(' • ') || 'Alterações pendentes na grade';

  return createPortal(
    <div
      className="south-modal-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="grid-pending-edits-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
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
              <h2 id="grid-pending-edits-title">{copy.title}</h2>
              <p className="south-modal-subtitle">{copy.subtitle}</p>
            </div>
          </div>

          <Tooltip content="Voltar e manter alterações (Esc)" placement="left">
            <button
              type="button"
              className="south-icon-btn"
              onClick={onCancel}
              aria-label="Cancelar"
            >
              <X size={16} />
            </button>
          </Tooltip>
        </div>

        <div className="south-modal-body south-tx-pending-body">
          <div className="south-tx-pending-summary">
            <div className="south-tx-pending-item">
              <div className="south-tx-pending-item-meta">
                <strong>{dialog.tabTitle || 'Grade de resultados'}</strong>
                <span>Edições locais aguardando salvamento</span>
              </div>
              <span className="south-tx-pending-count">{summaryLabel}</span>
            </div>
          </div>
        </div>

        <div className="south-modal-footer south-tx-pending-footer">
          <button type="button" className="south-btn" onClick={onCancel}>
            Voltar
          </button>

          <button
            type="button"
            className="south-btn south-btn-danger"
            onClick={onDiscardAndProceed}
          >
            <RotateCcw size={14} />
            <span>{copy.proceedLabel}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
