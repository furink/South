import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Ban,
  Calculator,
  Loader2,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { ConnectionEnvironment } from '../../shared/ipc';
import type { PendingQueryConfirmation } from '../stores/useQueryTabsStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { tokenizeSqlByMode, type DestructiveFinding } from '../utils/sqlTools';
import { Tooltip } from './Tooltip';

interface DestructiveGuardModalProps {
  pendingConfirmation: PendingQueryConfirmation | null;
  onDismiss: () => void;
  onEstimate: () => void;
  onConfirm: () => void;
}

const ENVIRONMENT_LABELS: Record<ConnectionEnvironment, string> = {
  development: 'Desenvolvimento',
  staging: 'Homologação',
  production: 'Produção',
};

const STATEMENT_TYPE_LABELS: Record<DestructiveFinding['statementType'], string> = {
  DELETE: 'Exclusão',
  UPDATE: 'Atualização',
  DROP: 'Remoção estrutural',
  TRUNCATE: 'Esvaziamento',
};

export function DestructiveGuardModal({
  pendingConfirmation,
  onDismiss,
  onEstimate,
  onConfirm,
}: DestructiveGuardModalProps) {
  const [confirmText, setConfirmText] = useState('');

  useEffect(() => {
    setConfirmText('');
  }, [pendingConfirmation?.sql, pendingConfirmation?.policy]);

  useEffect(() => {
    if (!pendingConfirmation) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onDismiss();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pendingConfirmation, onDismiss]);

  const syntaxHighlightMode = useSettingsStore((s) => s.settings.editor.syntaxHighlightMode);
  const sqlTokens = useMemo(
    () =>
      pendingConfirmation ? tokenizeSqlByMode(pendingConfirmation.sql, syntaxHighlightMode) : [],
    [pendingConfirmation, syntaxHighlightMode],
  );

  if (!pendingConfirmation || typeof document === 'undefined') {
    return null;
  }

  const {
    policy,
    environment,
    connectionName,
    severity,
    findings,
    canEstimate,
    estimate,
    reason,
  } = pendingConfirmation;

  const isBlocked = policy === 'block';
  const isStrict = policy === 'strict_confirm';
  const isDangerTone = isBlocked || isStrict || severity === 'critical';
  const hasModifyCommand = findings.some(
    (item) => item.statementType === 'DELETE' || item.statementType === 'UPDATE',
  );
  const firstUnavailableReason = findings.find(
    (item) => item.estimateUnavailableReason,
  )?.estimateUnavailableReason;
  const strictConfirmed = confirmText.trim().toUpperCase() === 'CONFIRMAR';
  const canConfirmExecution = !isBlocked && (!isStrict || strictConfirmed);

  const headerTitle = isBlocked
    ? 'Execução bloqueada pela política de segurança'
    : isStrict
      ? 'Confirmação reforçada necessária'
      : 'Confirmar execução de comando de alto risco';

  return createPortal(
    <div
      className="south-modal-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="destructive-guard-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onDismiss();
        }
      }}
    >
      <div className="south-modal south-guard-modal">
        <div className="south-modal-header">
          <div className="south-guard-header-left">
            <span
              className={`south-guard-icon ${isDangerTone ? 'is-danger' : 'is-warning'}`}
              aria-hidden="true"
            >
              {isBlocked ? (
                <Ban size={18} />
              ) : isStrict ? (
                <ShieldAlert size={18} />
              ) : (
                <AlertTriangle size={18} />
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
              <h2 id="destructive-guard-title">{headerTitle}</h2>
              <p className="south-modal-subtitle">{reason}</p>
            </div>
          </div>

          <Tooltip content="Fechar aviso (Esc)" placement="left">
            <button
              type="button"
              className="south-icon-btn"
              onClick={onDismiss}
              aria-label="Fechar aviso de segurança"
            >
              <X size={16} />
            </button>
          </Tooltip>
        </div>

        <div className="south-modal-body south-guard-body">
          <div className="south-guard-section">
            <span className="south-guard-section-label">
              {findings.length === 1
                ? 'Instrução de risco identificada'
                : `Instruções de risco identificadas (${findings.length})`}
            </span>
            <ul className="south-guard-findings">
              {findings.map((finding, idx) => (
                <li
                  key={`${finding.statementIndex}-${finding.kind}-${idx}`}
                  className={`south-guard-finding-item is-${finding.severity}`}
                >
                  <div className="south-guard-finding-top">
                    <span className="south-guard-finding-type">
                      {STATEMENT_TYPE_LABELS[finding.statementType]}
                    </span>
                    <strong>{finding.summary}</strong>
                    {findings.length > 1 && (
                      <span className="south-guard-finding-index">
                        Instrução #{finding.statementIndex}
                      </span>
                    )}
                  </div>
                  <p>{finding.reason}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="south-guard-section">
            <span className="south-guard-section-label">Comando a ser executado</span>
            <pre className="south-guard-sql-preview">
              {sqlTokens.map((token, idx) => (
                <span key={idx} className={`south-tok-${token.type}`}>
                  {token.value}
                </span>
              ))}
            </pre>
          </div>

          {hasModifyCommand && (
            <div className="south-guard-estimate-box">
              <div className="south-guard-estimate-head">
                <div>
                  <strong>Prévia de impacto</strong>
                  <p>
                    {canEstimate
                      ? 'Consulte quantos registros serão atingidos antes de prosseguir.'
                      : (firstUnavailableReason ??
                        'Prévia automática indisponível para a estrutura deste comando.')}
                  </p>
                </div>

                {canEstimate && (
                  <Tooltip
                    content="Executa uma contagem somente leitura para prever quantos registros serão afetados"
                    placement="left"
                  >
                    <button
                      type="button"
                      className="south-btn south-btn-compact"
                      disabled={estimate.status === 'loading'}
                      onClick={onEstimate}
                    >
                      {estimate.status === 'loading' ? (
                        <Loader2 size={13} className="south-spin" />
                      ) : (
                        <Calculator size={13} />
                      )}
                      <span>
                        {estimate.status === 'loading'
                          ? 'Estimando...'
                          : 'Estimar linhas afetadas'}
                      </span>
                    </button>
                  </Tooltip>
                )}
              </div>

              {estimate.status === 'loading' && (
                <div className="south-guard-estimate-status" role="status">
                  Calculando estimativa somente leitura...
                </div>
              )}

              {estimate.status === 'done' && estimate.totalEstimatedRows !== null && (
                <div className="south-guard-estimate-result" role="status">
                  <div className="south-guard-estimate-total">
                    <span>Total estimado de registros afetados:</span>
                    <strong>
                      {estimate.totalEstimatedRows.toLocaleString('pt-BR')}{' '}
                      {estimate.totalEstimatedRows === 1 ? 'registro' : 'registros'}
                    </strong>
                  </div>

                  {estimate.items.length > 1 && (
                    <ul className="south-guard-estimate-breakdown">
                      {estimate.items.map((item, idx) => (
                        <li key={`${item.statementIndex}-${idx}`}>
                          <span>
                            Instrução #{item.statementIndex}
                            {item.targetTable ? ` (${item.targetTable})` : ''}:
                          </span>
                          <strong>
                            {item.estimatedRows !== undefined
                              ? `${item.estimatedRows.toLocaleString('pt-BR')} ${
                                  item.estimatedRows === 1 ? 'linha' : 'linhas'
                                }`
                              : item.error}
                          </strong>
                        </li>
                      ))}
                    </ul>
                  )}

                  {estimate.unavailableCount > 0 && (
                    <p className="south-guard-estimate-note">
                      Observação: {estimate.unavailableCount}{' '}
                      {estimate.unavailableCount === 1
                        ? 'comando do bloco não pôde ser estimado automaticamente.'
                        : 'comandos do bloco não puderam ser estimados automaticamente.'}
                    </p>
                  )}
                </div>
              )}

              {estimate.status === 'error' && estimate.errorMessage && (
                <div className="south-feedback south-feedback-error" role="alert">
                  <AlertTriangle size={15} />
                  <span>{estimate.errorMessage}</span>
                </div>
              )}
            </div>
          )}

          {isStrict && (
            <div className="south-guard-strict-box">
              <label className="south-field">
                <span>
                  Para prosseguir, digite <strong>CONFIRMAR</strong> no campo abaixo:
                </span>
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="Digite CONFIRMAR"
                  aria-label="Confirmação textual para execução destrutiva"
                  autoFocus
                />
              </label>
            </div>
          )}

          {isBlocked && (
            <div className="south-guard-footer-note" role="status">
              <Ban size={15} />
              <span>
                A política ativa impede a execução direta deste comando. Caso precise executá-lo,
                ajuste a regra nas configurações de Segurança ou na edição da conexão.
              </span>
            </div>
          )}
        </div>

        <div className="south-modal-footer">
          <span className="south-guard-hint">
            {isBlocked
              ? 'Nenhuma alteração foi enviada ao banco.'
              : 'Revise o comando antes de confirmar.'}
          </span>

          <div className="south-modal-footer-right">
            <button type="button" className="south-btn" onClick={onDismiss}>
              {isBlocked ? 'Entendi' : 'Cancelar'}
            </button>
            {!isBlocked && (
              <button
                type="button"
                className="south-btn south-btn-danger"
                disabled={!canConfirmExecution}
                onClick={onConfirm}
              >
                Confirmar Execução
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
