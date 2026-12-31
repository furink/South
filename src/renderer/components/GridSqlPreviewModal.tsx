import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Ban,
  Check,
  Code2,
  Copy,
  Loader2,
  Save,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { ConnectionEnvironment } from '../../shared/ipc';
import { useSettingsStore } from '../stores/useSettingsStore';
import type {
  GridEditsSqlPreview,
  GridSaveSecurityEvaluation,
} from '../utils/gridInlineEdit';
import { tokenizeSqlByMode } from '../utils/sqlTools';
import { Tooltip } from './Tooltip';

export type GridSqlPreviewModalMode = 'preview' | 'confirm-save';

interface GridSqlPreviewModalProps {
  isOpen: boolean;
  mode: GridSqlPreviewModalMode;
  preview: GridEditsSqlPreview;
  environment: ConnectionEnvironment;
  connectionName?: string;
  security: GridSaveSecurityEvaluation;
  isSaving: boolean;
  willUseTabTransaction: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onConfirmSave: () => void;
}

const ENVIRONMENT_LABELS: Record<ConnectionEnvironment, string> = {
  development: 'Desenvolvimento',
  staging: 'Homologação',
  production: 'Produção',
};

export function GridSqlPreviewModal({
  isOpen,
  mode,
  preview,
  environment,
  connectionName,
  security,
  isSaving,
  willUseTabTransaction,
  errorMessage = null,
  onClose,
  onConfirmSave,
}: GridSqlPreviewModalProps) {
  const [confirmText, setConfirmText] = useState('');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setConfirmText('');
    setCopied(false);
  }, [isOpen, preview.fullSql, mode]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen || isSaving) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onClose]);

  const syntaxHighlightMode = useSettingsStore((s) => s.settings.editor.syntaxHighlightMode);
  const sqlTokens = useMemo(
    () => (isOpen && preview.fullSql ? tokenizeSqlByMode(preview.fullSql, syntaxHighlightMode) : []),
    [isOpen, preview.fullSql, syntaxHighlightMode],
  );

  const handleCopySql = useCallback(async () => {
    if (!preview.fullSql) return;
    try {
      await navigator.clipboard.writeText(preview.fullSql);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
      }, 1800);
    } catch {
      // Falha silenciosa caso área de transferência esteja indisponível
    }
  }, [preview.fullSql]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const isBlocked = security.isBlocked;
  const requiresStrict = security.requiresStrictConfirmation;
  const hasDeletes = preview.deleteCount > 0 || security.hasDeletes;
  const isDangerTone =
    isBlocked ||
    requiresStrict ||
    hasDeletes ||
    (mode === 'confirm-save' && environment === 'production');
  const strictSatisfied = confirmText.trim().toUpperCase() === 'CONFIRMAR';
  const canConfirmSave =
    !isSaving && !isBlocked && preview.rowCount > 0 && (!requiresStrict || strictSatisfied);

  const summaryParts: string[] = [];
  if (preview.insertCount > 0) {
    summaryParts.push(
      `${preview.insertCount} ${preview.insertCount === 1 ? 'inserção' : 'inserções'}`,
    );
  }
  if (preview.updateCount > 0) {
    summaryParts.push(
      `${preview.updateCount} ${preview.updateCount === 1 ? 'atualização' : 'atualizações'} (${preview.cellCount} ${preview.cellCount === 1 ? 'célula' : 'células'})`,
    );
  }
  if (preview.deleteCount > 0) {
    summaryParts.push(
      `${preview.deleteCount} ${preview.deleteCount === 1 ? 'exclusão' : 'exclusões'}`,
    );
  }
  const summaryText = summaryParts.join(' • ');

  const headerTitle = isBlocked
    ? 'Salvamento bloqueado pela política de segurança'
    : mode === 'confirm-save'
      ? requiresStrict
        ? 'Confirmação reforçada para salvar alterações'
        : 'Confirmar salvamento das alterações'
      : 'Prévia dos comandos pendentes';

  const totalOperations = preview.insertCount + preview.updateCount + preview.deleteCount;
  const subtitle =
    security.reason ??
    (summaryText
      ? `${summaryText} ${totalOperations === 1 ? 'pronta' : 'prontas'} para persistência parametrizada.`
      : preview.rowCount === 1
        ? `1 operação pendente pronta para persistência parametrizada.`
        : `${preview.rowCount} operações pendentes prontas para persistência parametrizada.`);

  return createPortal(
    <div
      className="south-modal-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="grid-sql-preview-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSaving) {
          onClose();
        }
      }}
    >
      <div className="south-modal south-guard-modal south-grid-sql-modal">
        <div className="south-modal-header">
          <div className="south-guard-header-left">
            <span
              className={`south-guard-icon ${
                isDangerTone ? 'is-danger' : mode === 'confirm-save' ? 'is-warning' : 'is-info'
              }`}
              aria-hidden="true"
            >
              {isBlocked ? (
                <Ban size={18} />
              ) : requiresStrict ? (
                <ShieldAlert size={18} />
              ) : mode === 'confirm-save' ? (
                <AlertTriangle size={18} />
              ) : (
                <Code2 size={18} />
              )}
            </span>
            <div>
              <div className="south-guard-badges">
                <span className={`south-guard-env-badge is-${environment}`}>
                  {ENVIRONMENT_LABELS[environment]}
                </span>
                {connectionName && (
                  <span className="south-guard-conn-name">{connectionName}</span>
                )}
              </div>
              <h2 id="grid-sql-preview-title">{headerTitle}</h2>
              <p className="south-modal-subtitle">{subtitle}</p>
            </div>
          </div>

          <Tooltip content="Fechar janela (Esc)" placement="left">
            <button
              type="button"
              className="south-icon-btn"
              disabled={isSaving}
              onClick={onClose}
              aria-label="Fechar prévia dos comandos"
            >
              <X size={16} />
            </button>
          </Tooltip>
        </div>

        <div className="south-modal-body south-guard-body">
          <div className="south-guard-section">
            <div className="south-grid-sql-section-head">
              <div className="south-grid-sql-op-badges">
                <span className="south-guard-section-label">
                  {preview.statements.length === 1
                    ? 'Comando equivalente (1 operação)'
                    : `Comandos equivalentes (${preview.statements.length} operações)`}
                </span>
                {preview.insertCount > 0 && (
                  <span className="south-grid-sql-op-badge is-insert">
                    INSERT: {preview.insertCount}
                  </span>
                )}
                {preview.updateCount > 0 && (
                  <span className="south-grid-sql-op-badge is-update">
                    UPDATE: {preview.updateCount}
                  </span>
                )}
                {preview.deleteCount > 0 && (
                  <span className="south-grid-sql-op-badge is-delete">
                    DELETE: {preview.deleteCount}
                  </span>
                )}
              </div>
              <Tooltip
                content={copied ? 'SQL copiado!' : 'Copiar comandos para a área de transferência'}
                placement="left"
              >
                <button
                  type="button"
                  className={`south-btn south-btn-compact ${copied ? 'is-copied' : ''}`}
                  disabled={!preview.fullSql}
                  onClick={() => void handleCopySql()}
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copied ? 'Copiado' : 'Copiar SQL'}</span>
                </button>
              </Tooltip>
            </div>

            <pre className="south-guard-sql-preview">
              {sqlTokens.map((token, idx) => (
                <span key={idx} className={`south-tok-${token.type}`}>
                  {token.value}
                </span>
              ))}
            </pre>

            <p className="south-grid-sql-safety-note">
              {willUseTabTransaction
                ? 'A execução utiliza parâmetros seguros com validação de 1 linha por registro dentro da transação da aba (permitindo Commit ou Rollback).'
                : 'A execução utiliza parâmetros seguros em transação atômica com validação de 1 linha por registro; qualquer falha reverte todo o lote.'}
            </p>
          </div>

          {errorMessage && (
            <div className="south-feedback south-feedback-error" role="alert">
              <AlertTriangle size={15} />
              <span>{errorMessage}</span>
            </div>
          )}

          {requiresStrict && !isBlocked && (
            <div className="south-guard-strict-box">
              <label className="south-field">
                <span>
                  Para aplicar estas alterações em <strong>{ENVIRONMENT_LABELS[environment]}</strong>, digite{' '}
                  <strong>CONFIRMAR</strong> abaixo:
                </span>
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="Digite CONFIRMAR"
                  aria-label="Confirmação textual para salvar alterações na grade"
                  autoFocus
                  disabled={isSaving}
                />
              </label>
            </div>
          )}

          {isBlocked && (
            <div className="south-guard-footer-note" role="status">
              <Ban size={15} />
              <span>
                A política de segurança ativa impede o envio direto destas alterações. Ajuste a
                regra nas configurações de Segurança ou na conexão caso precise aplicar.
              </span>
            </div>
          )}
        </div>

        <div className="south-modal-footer">
          <span className="south-guard-hint">
            {isBlocked
              ? 'Nenhuma alteração foi enviada ao banco.'
              : 'Revise os valores alterados antes de salvar.'}
          </span>

          <div className="south-modal-footer-right">
            <button
              type="button"
              className="south-btn"
              disabled={isSaving}
              onClick={onClose}
            >
              {isBlocked ? 'Entendi' : 'Fechar'}
            </button>
            {!isBlocked && (
              <button
                type="button"
                className={`south-btn ${
                  isDangerTone ? 'south-btn-danger' : 'south-btn-primary'
                }`}
                disabled={!canConfirmSave}
                onClick={onConfirmSave}
              >
                {isSaving ? (
                  <Loader2 size={14} className="south-spin" />
                ) : (
                  <Save size={14} />
                )}
                <span>
                  {isSaving
                    ? 'Salvando...'
                    : mode === 'confirm-save'
                      ? 'Confirmar e Salvar'
                      : 'Salvar Alterações'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
