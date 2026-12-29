import { memo, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Columns2,
  CornerDownRight,
  Eraser,
  Info,
  Loader2,
  Maximize2,
  Minimize2,
  PanelBottomClose,
  PanelLeftClose,
  PanelRightClose,
  Play,
  RotateCcw,
  Rows2,
  SkipForward,
  Table2,
  XCircle,
} from 'lucide-react';
import type {
  QueryExecutionResult,
  ScriptExecutionState,
  ScriptStepState,
} from '../../shared/database';
import type { LayoutPresetKey, SqlWorkspaceLayoutMode } from '../utils/panelLayout';
import { useSettingsStore } from '../stores/useSettingsStore';
import {
  getLiveDiffEffectLabel,
  getNextLiveDiffEffectMode,
} from '../utils/liveDiffEffect';
import {
  formatDiffCellTooltip,
  formatDiffChangesLabel,
  formatRelativeUpdateAge,
  resolveDiffFlashDurationMs,
  type ResultsDiffSummary,
} from '../utils/resultsDiff';
import { computeTooltipPosition, type TooltipCoordinates } from '../utils/tooltipPosition';
import { Tooltip } from './Tooltip';

const CELL_TOOLTIP_DELAY_MS = 280;

interface ActiveCellTooltip {
  content: string;
  coords: TooltipCoordinates;
}

function getCellTooltipTarget(target: EventTarget | null): HTMLTableCellElement | null {
  if (!(target instanceof Element)) return null;
  const cell = target.closest('td[data-cell-empty], td[data-cell-has-tooltip]');
  return cell instanceof HTMLTableCellElement ? cell : null;
}

function readCellTooltipContent(cell: HTMLTableCellElement): string {
  if (cell.dataset.cellPrev) {
    return cell.dataset.cellPrev;
  }
  if (cell.dataset.cellEmpty === 'true') {
    return 'Valor vazio';
  }
  return cell.textContent ?? '';
}

interface ResultsGridProps {
  result: QueryExecutionResult | null;
  isRunning: boolean;
  error: string | null;
  scriptExecution?: ScriptExecutionState | null;
  resultsDiff?: ResultsDiffSummary | null;
  autoRefreshIntervalSeconds?: number | null;
  hasPendingTransaction?: boolean;
  activePreset?: LayoutPresetKey | null;
  isMaximized?: boolean;
  workspaceLayoutMode?: SqlWorkspaceLayoutMode;
  effectiveLayoutMode?: SqlWorkspaceLayoutMode;
  isAutoStacked?: boolean;
  onClearResults?: () => void;
  onCollapseResults?: () => void;
  onApplyPreset?: (preset: LayoutPresetKey) => void;
  onToggleMaximize?: () => void;
  onToggleOrientation?: () => void;
  onInvertHorizontalSides?: () => void;
  onSelectScriptStep?: (stepIndex: number) => void;
  onJumpToScriptStep?: (step: ScriptStepState) => void;
  onResumeScriptFromStep?: (stepIndex: number) => void;
  onCommitDryRun?: () => void;
  onRollbackDryRun?: () => void;
}

const PRESET_OPTIONS: ReadonlyArray<{ key: LayoutPresetKey; label: string; tip: string }> = [
  { key: 'editor-focus', label: '80/20', tip: 'Foco Editor (80% editor / 20% resultados)' },
  { key: 'balanced', label: '50/50', tip: 'Equilibrado (50% editor / 50% resultados)' },
  { key: 'results-focus', label: '20/80', tip: 'Foco Resultados (20% editor / 80% resultados)' },
];

function formatCellValue(value: unknown): { text: string; isEmpty: boolean } {
  if (value === null || value === undefined) {
    return { text: '—', isEmpty: true };
  }
  if (typeof value === 'boolean') {
    return { text: value ? 'Verdadeiro' : 'Falso', isEmpty: false };
  }
  return { text: String(value), isEmpty: false };
}

function getStepStatusMeta(step: ScriptStepState): { label: string; className: string } {
  switch (step.status) {
    case 'running':
      return { label: 'Executando', className: 'is-running' };
    case 'success':
      return { label: 'Concluída', className: 'is-success' };
    case 'error':
      return { label: 'Falhou', className: 'is-error' };
    case 'skipped':
      return { label: 'Ignorada', className: 'is-skipped' };
    case 'cancelled':
      return { label: 'Cancelada', className: 'is-cancelled' };
    default:
      return { label: 'Aguardando', className: 'is-pending' };
  }
}

function renderStepStatusIcon(status: ScriptStepState['status']) {
  switch (status) {
    case 'running':
      return <Loader2 size={12} className="south-spin" />;
    case 'success':
      return <CheckCircle2 size={12} />;
    case 'error':
      return <AlertTriangle size={12} />;
    case 'skipped':
      return <SkipForward size={12} />;
    case 'cancelled':
      return <XCircle size={12} />;
    default:
      return <Clock size={12} />;
  }
}

function formatStepSummaryMetric(step: ScriptStepState): string {
  if (step.status === 'error') return 'Erro';
  if (step.status === 'skipped') return 'Ignorada';
  if (step.status === 'cancelled') return 'Cancelada';
  if (step.status === 'running') return 'Executando...';
  if (step.status === 'pending') return 'Aguardando';
  if (step.result && step.result.columns.length > 0) {
    const count = step.rowCount ?? step.result.rowCount;
    return `${count.toLocaleString('pt-BR')} ${count === 1 ? 'linha' : 'linhas'}`;
  }
  if (step.affectedRows !== undefined) {
    return `${step.affectedRows.toLocaleString('pt-BR')} ${step.affectedRows === 1 ? 'afetada' : 'afetadas'}`;
  }
  return step.message || 'Concluída';
}

export const ResultsGrid = memo(function ResultsGrid({
  result,
  isRunning,
  error,
  scriptExecution = null,
  resultsDiff = null,
  autoRefreshIntervalSeconds = null,
  hasPendingTransaction = false,
  activePreset = null,
  isMaximized = false,
  workspaceLayoutMode = 'vertical',
  effectiveLayoutMode = 'vertical',
  isAutoStacked = false,
  onClearResults,
  onCollapseResults,
  onApplyPreset,
  onToggleMaximize,
  onToggleOrientation,
  onInvertHorizontalSides,
  onSelectScriptStep,
  onJumpToScriptStep,
  onResumeScriptFromStep,
  onCommitDryRun,
  onRollbackDryRun,
}: ResultsGridProps) {
  const cellTooltipId = useId();
  const activeCellRef = useRef<HTMLTableCellElement | null>(null);
  const cellTooltipElRef = useRef<HTMLDivElement | null>(null);
  const cellTooltipTimerRef = useRef<number | null>(null);
  const [cellTooltip, setCellTooltip] = useState<ActiveCellTooltip | null>(null);
  const [diffNowMs, setDiffNowMs] = useState(() => Date.now());
  const [isDiffFlashActive, setIsDiffFlashActive] = useState(false);
  const liveDiffEffectMode = useSettingsStore((s) => s.settings.editor.liveDiffEffectMode);
  const updateEditor = useSettingsStore((s) => s.updateEditor);

  const diffFlashDurationMs = resolveDiffFlashDurationMs(autoRefreshIntervalSeconds);
  const isPersistentDiffFlash = diffFlashDurationMs === null;

  useEffect(() => {
    if (!resultsDiff) {
      setIsDiffFlashActive(false);
      return;
    }
    setDiffNowMs(Date.now());
    const hasChanges = resultsDiff.totalChanges > 0;
    setIsDiffFlashActive(hasChanges);

    const flashTimer =
      hasChanges && diffFlashDurationMs !== null
        ? window.setTimeout(() => {
            setIsDiffFlashActive(false);
          }, diffFlashDurationMs)
        : null;
    const ageInterval = window.setInterval(() => {
      setDiffNowMs(Date.now());
    }, 1000);
    return () => {
      if (flashTimer !== null) {
        window.clearTimeout(flashTimer);
      }
      window.clearInterval(ageInterval);
    };
  }, [resultsDiff?.updatedAtMs, resultsDiff?.totalChanges, diffFlashDurationMs]);

  const clearCellTooltipTimer = useCallback(() => {
    if (cellTooltipTimerRef.current !== null) {
      window.clearTimeout(cellTooltipTimerRef.current);
      cellTooltipTimerRef.current = null;
    }
  }, []);

  const hideCellTooltip = useCallback(() => {
    clearCellTooltipTimer();
    if (activeCellRef.current) {
      activeCellRef.current.removeAttribute('aria-describedby');
      activeCellRef.current = null;
    }
    setCellTooltip(null);
  }, [clearCellTooltipTimer]);

  const scheduleCellTooltip = useCallback(
    (cell: HTMLTableCellElement) => {
      if (activeCellRef.current === cell) return;
      clearCellTooltipTimer();
      if (activeCellRef.current) {
        activeCellRef.current.removeAttribute('aria-describedby');
      }
      activeCellRef.current = cell;

      const content = readCellTooltipContent(cell);
      if (!content) {
        setCellTooltip(null);
        return;
      }

      cellTooltipTimerRef.current = window.setTimeout(() => {
        if (activeCellRef.current !== cell || !cell.isConnected) return;
        cell.setAttribute('aria-describedby', cellTooltipId);
        setCellTooltip({
          content,
          coords: { top: -9999, left: -9999, placement: 'top' },
        });
      }, CELL_TOOLTIP_DELAY_MS);
    },
    [clearCellTooltipTimer, cellTooltipId],
  );

  const updateCellTooltipPosition = useCallback(() => {
    const triggerEl = activeCellRef.current;
    const tooltipEl = cellTooltipElRef.current;
    if (!triggerEl || !tooltipEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const tooltipRect = tooltipEl.getBoundingClientRect();
    const next = computeTooltipPosition(
      triggerRect,
      { width: tooltipRect.width, height: tooltipRect.height },
      { width: window.innerWidth, height: window.innerHeight },
      'top',
    );
    setCellTooltip((prev) => (prev ? { ...prev, coords: next } : null));
  }, []);

  useLayoutEffect(() => {
    if (!cellTooltip) return;
    updateCellTooltipPosition();
  }, [cellTooltip?.content, updateCellTooltipPosition]);

  useEffect(() => {
    if (!cellTooltip) return;

    const handleWindowChange = () => updateCellTooltipPosition();
    const handleGlobalKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        hideCellTooltip();
      }
    };

    window.addEventListener('resize', handleWindowChange);
    window.addEventListener('scroll', handleWindowChange, true);
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('resize', handleWindowChange);
      window.removeEventListener('scroll', handleWindowChange, true);
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [Boolean(cellTooltip), updateCellTooltipPosition, hideCellTooltip]);

  useEffect(() => {
    hideCellTooltip();
  }, [result, scriptExecution?.selectedStepIndex, hideCellTooltip]);

  useEffect(() => {
    return () => {
      clearCellTooltipTimer();
      if (activeCellRef.current) {
        activeCellRef.current.removeAttribute('aria-describedby');
        activeCellRef.current = null;
      }
    };
  }, [clearCellTooltipTimer]);

  const handleTableBodyMouseOver = useCallback(
    (event: MouseEvent<HTMLTableSectionElement>) => {
      const cell = getCellTooltipTarget(event.target);
      if (!cell) {
        hideCellTooltip();
        return;
      }
      scheduleCellTooltip(cell);
    },
    [hideCellTooltip, scheduleCellTooltip],
  );

  const handleTableBodyMouseOut = useCallback(
    (event: MouseEvent<HTMLTableSectionElement>) => {
      const cell = getCellTooltipTarget(event.target);
      if (!cell) return;
      if (event.relatedTarget instanceof Node && cell.contains(event.relatedTarget)) {
        return;
      }
      hideCellTooltip();
    },
    [hideCellTooltip],
  );

  const handleTableBodyFocus = useCallback(
    (event: FocusEvent<HTMLTableSectionElement>) => {
      const cell = getCellTooltipTarget(event.target);
      if (cell) {
        scheduleCellTooltip(cell);
      }
    },
    [scheduleCellTooltip],
  );

  const handleTableBodyBlur = useCallback(() => {
    hideCellTooltip();
  }, [hideCellTooltip]);

  const cellTooltipPortal = cellTooltip
    ? createPortal(
        <div
          ref={cellTooltipElRef}
          id={cellTooltipId}
          role="tooltip"
          data-placement={cellTooltip.coords.placement}
          className="south-tooltip"
          style={{
            top: `${cellTooltip.coords.top}px`,
            left: `${cellTooltip.coords.left}px`,
          }}
        >
          {cellTooltip.content}
        </div>,
        document.body,
      )
    : null;

  const isEffectiveHorizontal = effectiveLayoutMode !== 'vertical';
  const hasClearableResult = Boolean(result || error || scriptExecution);
  const canClearResults = hasClearableResult && !isRunning && !scriptExecution?.isRunning;
  const collapseIcon =
    effectiveLayoutMode === 'horizontal' ? (
      <PanelRightClose size={12} />
    ) : effectiveLayoutMode === 'horizontal-reversed' ? (
      <PanelLeftClose size={12} />
    ) : (
      <PanelBottomClose size={12} />
    );

  const orientationTooltip = isAutoStacked
    ? 'Empilhamento automático ativo por falta de largura (preferência horizontal preservada). Clique para fixar em Vertical (Ctrl+Shift+L)'
    : workspaceLayoutMode === 'vertical'
      ? 'Alternar para layout lado a lado (Horizontal) (Ctrl+Shift+L)'
      : 'Alternar para layout empilhado (Vertical) (Ctrl+Shift+L)';

  const layoutControls =
    onClearResults ||
    onCollapseResults ||
    onApplyPreset ||
    onToggleMaximize ||
    onToggleOrientation ? (
      <div className="south-results-layout-controls" role="group" aria-label="Proporção do painel">
        {onClearResults && (
          <Tooltip
            content={
              isRunning || scriptExecution?.isRunning
                ? 'Aguarde o término da execução para limpar os resultados'
                : !hasClearableResult
                  ? 'Não há resultados exibidos para limpar'
                  : 'Limpar resultados da aba (Ctrl+Shift+K)'
            }
            placement="top"
          >
            <span className="south-inline-tooltip-wrap">
              <button
                type="button"
                className="south-icon-btn south-icon-btn-sm"
                disabled={!canClearResults}
                onClick={(e) => {
                  e.stopPropagation();
                  onClearResults();
                }}
                aria-label="Limpar resultados da aba"
              >
                <Eraser size={12} />
              </button>
            </span>
          </Tooltip>
        )}
        {onToggleOrientation && (
          <Tooltip content={orientationTooltip} placement="top">
            <button
              type="button"
              className={`south-icon-btn south-icon-btn-sm ${
                workspaceLayoutMode !== 'vertical' ? 'is-active' : ''
              } ${isAutoStacked ? 'is-auto-stacked' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleOrientation();
              }}
              aria-label={orientationTooltip}
              aria-pressed={workspaceLayoutMode !== 'vertical'}
            >
              {isEffectiveHorizontal ? <Rows2 size={12} /> : <Columns2 size={12} />}
            </button>
          </Tooltip>
        )}
        {onInvertHorizontalSides && isEffectiveHorizontal && (
          <Tooltip
            content={
              effectiveLayoutMode === 'horizontal-reversed'
                ? 'Inverter lados: colocar Editor SQL à esquerda e Resultados à direita'
                : 'Inverter lados: colocar Resultados à esquerda e Editor SQL à direita'
            }
            placement="top"
          >
            <button
              type="button"
              className={`south-icon-btn south-icon-btn-sm ${
                effectiveLayoutMode === 'horizontal-reversed' ? 'is-active' : ''
              }`}
              onClick={(e) => {
                e.stopPropagation();
                onInvertHorizontalSides();
              }}
              aria-label="Inverter lados do editor e dos resultados"
              aria-pressed={effectiveLayoutMode === 'horizontal-reversed'}
            >
              <ArrowLeftRight size={12} />
            </button>
          </Tooltip>
        )}
        {onApplyPreset &&
          PRESET_OPTIONS.map((opt) => (
            <Tooltip key={opt.key} content={opt.tip} placement="top">
              <button
                type="button"
                className={`south-layout-preset-btn ${activePreset === opt.key ? 'is-active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onApplyPreset(opt.key);
                }}
                aria-pressed={activePreset === opt.key}
                aria-label={opt.tip}
              >
                {opt.label}
              </button>
            </Tooltip>
          ))}
        {onToggleMaximize && (
          <Tooltip
            content={
              isMaximized
                ? 'Restaurar proporção anterior dos resultados (duplo clique na barra)'
                : 'Maximizar grade de resultados (duplo clique na barra)'
            }
            placement="top"
          >
            <button
              type="button"
              className={`south-icon-btn south-icon-btn-sm ${isMaximized ? 'is-active' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleMaximize();
              }}
              aria-label={isMaximized ? 'Restaurar grade de resultados' : 'Maximizar grade de resultados'}
            >
              {isMaximized ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            </button>
          </Tooltip>
        )}
        {onCollapseResults && (
          <Tooltip content="Recolher grade de resultados e expandir o editor" placement="top">
            <button
              type="button"
              className="south-icon-btn south-icon-btn-sm"
              onClick={(e) => {
                e.stopPropagation();
                onCollapseResults();
              }}
              aria-label="Recolher grade de resultados"
            >
              {collapseIcon}
            </button>
          </Tooltip>
        )}
      </div>
    ) : null;

  const statusBarDoubleClick = onToggleMaximize ? () => onToggleMaximize() : undefined;

  if (scriptExecution) {
    const selectedStep =
      scriptExecution.selectedStepIndex !== null
        ? scriptExecution.steps.find((s) => s.index === scriptExecution.selectedStepIndex) ?? null
        : null;
    const displayResult = selectedStep?.result ?? result;
    const hasTabularData = Boolean(displayResult && displayResult.columns.length > 0);
    const hasError = scriptExecution.failedStepIndex !== null;

    return (
      <section className="south-results-pane" aria-label="Resultados da execução do script">
        <div className="south-results-statusbar" onDoubleClick={statusBarDoubleClick}>
          <div className="south-results-metrics">
            <span
              className={`south-badge ${
                scriptExecution.isRunning
                  ? 'south-badge-warning'
                  : hasError || scriptExecution.wasCancelled
                    ? 'south-badge-danger'
                    : 'south-badge-success'
              }`}
            >
              {scriptExecution.isRunning ? (
                <Loader2 size={12} className="south-spin" />
              ) : hasError ? (
                <AlertTriangle size={12} />
              ) : scriptExecution.wasCancelled ? (
                <XCircle size={12} />
              ) : (
                <CheckCircle2 size={12} />
              )}
              <span>
                Script: {scriptExecution.completedSteps}/{scriptExecution.totalSteps}{' '}
                {scriptExecution.totalSteps === 1 ? 'etapa' : 'etapas'}
              </span>
            </span>

            {scriptExecution.rolledBackAutomatically && (
              <span className="south-badge south-badge-warning">
                <RotateCcw size={11} />
                <span>Alterações revertidas automaticamente</span>
              </span>
            )}

            {scriptExecution.dryRunPendingCommit && !scriptExecution.isRunning && (
              <div className="south-script-dryrun-actions">
                <span className="south-badge south-badge-warning">Prévia Segura pendente</span>
                {onCommitDryRun && (
                  <button
                    type="button"
                    className="south-btn south-btn-primary south-btn-compact"
                    onClick={onCommitDryRun}
                  >
                    <CheckCircle2 size={12} />
                    <span>Confirmar Transação</span>
                  </button>
                )}
                {onRollbackDryRun && (
                  <button
                    type="button"
                    className="south-btn south-btn-danger south-btn-compact"
                    onClick={onRollbackDryRun}
                  >
                    <RotateCcw size={12} />
                    <span>Reverter Prévia</span>
                  </button>
                )}
              </div>
            )}

            {hasError &&
              !scriptExecution.isRunning &&
              onResumeScriptFromStep &&
              scriptExecution.failedStepIndex !== null && (
                <Tooltip
                  content={`Reexecutar a partir da etapa ${scriptExecution.failedStepIndex + 1} até o final do script`}
                  placement="top"
                >
                  <button
                    type="button"
                    className="south-btn south-btn-compact"
                    onClick={() => onResumeScriptFromStep(scriptExecution.failedStepIndex!)}
                  >
                    <Play size={11} />
                    <span>Retomar da etapa {scriptExecution.failedStepIndex + 1}</span>
                  </button>
                </Tooltip>
              )}
          </div>

          <div className="south-results-statusbar-right">{layoutControls}</div>
        </div>

        <div className="south-script-steps-panel" role="list" aria-label="Resumo das etapas do script">
          {scriptExecution.steps.map((step) => {
            const statusMeta = getStepStatusMeta(step);
            const isSelected = scriptExecution.selectedStepIndex === step.index;
            return (
              <div
                key={step.index}
                role="listitem"
                className={`south-script-step-row ${statusMeta.className} ${isSelected ? 'is-selected' : ''}`}
                onClick={() => {
                  onSelectScriptStep?.(step.index);
                  if (step.status === 'error') {
                    onJumpToScriptStep?.(step);
                  }
                }}
              >
                <span className="south-script-step-index">#{step.index + 1}</span>
                <span className={`south-script-step-status ${statusMeta.className}`}>
                  {renderStepStatusIcon(step.status)}
                </span>
                <Tooltip content={step.error ? `${step.commandPreview} — ${step.error}` : step.commandPreview}>
                  <span className="south-script-step-preview">{step.commandPreview}</span>
                </Tooltip>
                <span className="south-script-step-metric">{formatStepSummaryMetric(step)}</span>
                {step.executionTimeMs !== undefined && (
                  <span className="south-script-step-time">{step.executionTimeMs} ms</span>
                )}
                {onJumpToScriptStep && (
                  <Tooltip content={`Ir para a linha ${step.startLine} no editor`} placement="left">
                    <button
                      type="button"
                      className="south-icon-btn south-icon-btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onJumpToScriptStep(step);
                      }}
                      aria-label={`Ir para a linha ${step.startLine} no editor`}
                    >
                      <CornerDownRight size={12} />
                    </button>
                  </Tooltip>
                )}
              </div>
            );
          })}
        </div>

        {selectedStep?.error ? (
          <div className="south-feedback south-feedback-error" role="alert">
            <AlertTriangle size={16} />
            <span>{selectedStep.error}</span>
          </div>
        ) : hasTabularData && displayResult ? (
          <div className="south-results-table-wrap">
            <table className="south-results-table">
              <thead>
                <tr>
                  <th className="south-results-row-index">#</th>
                  {displayResult.columns.map((col, colIdx) => (
                    <th key={`${col.name}-${colIdx}`}>{col.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody
                onMouseOver={handleTableBodyMouseOver}
                onMouseOut={handleTableBodyMouseOut}
                onFocus={handleTableBodyFocus}
                onBlur={handleTableBodyBlur}
              >
                {displayResult.rows.length === 0 ? (
                  <tr>
                    <td colSpan={displayResult.columns.length + 1} className="south-meta-empty">
                      A consulta foi executada com sucesso, mas não retornou registros.
                    </td>
                  </tr>
                ) : (
                  displayResult.rows.map((row, rowIdx) => (
                    <tr key={rowIdx}>
                      <td className="south-results-row-index">{rowIdx + 1}</td>
                      {displayResult.columns.map((col, colIdx) => {
                        const formatted = formatCellValue(row[col.name]);
                        return (
                          <td
                            key={`${rowIdx}-${col.name}-${colIdx}`}
                            className={formatted.isEmpty ? 'south-cell-empty' : undefined}
                            data-cell-empty={formatted.isEmpty ? 'true' : undefined}
                            data-cell-has-tooltip={formatted.isEmpty ? undefined : 'true'}
                          >
                            {formatted.text}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : displayResult && displayResult.message ? (
          <div className="south-feedback south-feedback-success">
            <CheckCircle2 size={16} />
            <span>{displayResult.message}</span>
          </div>
        ) : null}
        {cellTooltipPortal}
      </section>
    );
  }

  if (isRunning) {
    return (
      <section className="south-results-pane" aria-label="Resultados da consulta">
        <div
          className="south-results-statusbar south-results-statusbar-compact"
          onDoubleClick={statusBarDoubleClick}
        >
          <span className="south-results-time">Resultados</span>
          {layoutControls}
        </div>
        <div className="south-results-empty">
          <Loader2 size={20} className="south-spin" />
          <strong>Executando consulta...</strong>
          <span>Aguardando resposta do servidor. Você pode cancelar a qualquer momento.</span>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="south-results-pane" aria-label="Resultados da consulta">
        <div
          className="south-results-statusbar south-results-statusbar-compact"
          onDoubleClick={statusBarDoubleClick}
        >
          <span className="south-results-time">Resultados</span>
          {layoutControls}
        </div>
        <div className="south-feedback south-feedback-error" role="alert">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      </section>
    );
  }

  if (!result) {
    return (
      <section className="south-results-pane" aria-label="Resultados da consulta">
        <div
          className="south-results-statusbar south-results-statusbar-compact"
          onDoubleClick={statusBarDoubleClick}
        >
          <span className="south-results-time">Resultados</span>
          {layoutControls}
        </div>
        <div className="south-results-empty">
          <Table2 size={22} />
          <strong>Nenhum resultado exibido ainda</strong>
          <span>Execute uma consulta acima ou selecione um trecho e pressione Ctrl+Enter.</span>
          {hasPendingTransaction && (
            <div className="south-results-empty-tx-warning" role="status">
              <AlertTriangle size={14} />
              <span>
                Esta aba possui uma transação pendente de confirmação ou reversão.
              </span>
            </div>
          )}
        </div>
      </section>
    );
  }

  const hasTabularData = result.columns.length > 0;

  return (
    <section className="south-results-pane" aria-label="Resultados da consulta">
      <div className="south-results-statusbar" onDoubleClick={statusBarDoubleClick}>
        <div className="south-results-metrics">
          <span className="south-badge south-badge-success">
            <CheckCircle2 size={12} />
            {hasTabularData
              ? `${result.rowCount.toLocaleString('pt-BR')} ${result.rowCount === 1 ? 'registro' : 'registros'}`
              : `${(result.affectedRows ?? 0).toLocaleString('pt-BR')} ${result.affectedRows === 1 ? 'registro afetado' : 'registros afetados'}`}
          </span>

          <span className="south-results-time">
            <Clock size={12} />
            <span>{result.executionTimeMs} ms</span>
          </span>

          {resultsDiff && (
            <Tooltip
              content={`Efeito visual: ${getLiveDiffEffectLabel(liveDiffEffectMode)} — clique para alternar`}
              placement="top"
            >
              <button
                type="button"
                className={`south-diff-indicator is-clickable ${
                  resultsDiff.totalChanges > 0 ? 'has-changes' : ''
                }`}
                onClick={() =>
                  updateEditor({
                    liveDiffEffectMode: getNextLiveDiffEffectMode(liveDiffEffectMode),
                  })
                }
                aria-label={`Alternar efeito visual do Live Diff (atual: ${getLiveDiffEffectLabel(liveDiffEffectMode)})`}
              >
                <span>
                  {formatRelativeUpdateAge(resultsDiff.updatedAtMs, diffNowMs)} •{' '}
                  {formatDiffChangesLabel(resultsDiff)}
                </span>
              </button>
            </Tooltip>
          )}
        </div>

        <div className="south-results-statusbar-right">
          {result.truncated && (
            <span className="south-results-truncated">
              <Info size={12} />
              <span>Exibição limitada ao teto configurado para manter a fluidez da interface.</span>
            </span>
          )}
          {layoutControls}
        </div>
      </div>

      {hasTabularData ? (
        <div
          className={`south-results-table-wrap ${isPersistentDiffFlash ? 'is-diff-persistent' : ''}`}
          data-live-diff-effect={liveDiffEffectMode}
          style={
            diffFlashDurationMs !== null
              ? ({ '--diff-flash-duration': `${diffFlashDurationMs}ms` } as React.CSSProperties)
              : undefined
          }
        >
          <table className="south-results-table">
            <thead>
              <tr>
                <th className="south-results-row-index">#</th>
                {result.columns.map((col, colIdx) => (
                  <th key={`${col.name}-${colIdx}`}>{col.name}</th>
                ))}
              </tr>
            </thead>
            <tbody
              onMouseOver={handleTableBodyMouseOver}
              onMouseOut={handleTableBodyMouseOut}
              onFocus={handleTableBodyFocus}
              onBlur={handleTableBodyBlur}
            >
              {result.rows.length === 0 ? (
                <tr>
                  <td colSpan={result.columns.length + 1} className="south-meta-empty">
                    A consulta foi executada com sucesso, mas não retornou registros.
                  </td>
                </tr>
              ) : (
                result.rows.map((row, rowIdx) => {
                  const isAddedRow =
                    isDiffFlashActive && Boolean(resultsDiff?.addedRows.has(rowIdx));
                  return (
                    <tr
                      key={isAddedRow ? `added-${resultsDiff?.updatedAtMs}-${rowIdx}` : rowIdx}
                      className={isAddedRow ? 'is-diff-added' : undefined}
                    >
                      <td className="south-results-row-index">{rowIdx + 1}</td>
                      {result.columns.map((col, colIdx) => {
                        const formatted = formatCellValue(row[col.name]);
                        const cellKey = `${rowIdx}:${col.name}`;
                        const isChangedCell =
                          isDiffFlashActive &&
                          !isAddedRow &&
                          Boolean(resultsDiff?.changedCells.has(cellKey));
                        const prevValueTooltip =
                          isChangedCell && resultsDiff?.previousValues?.has(cellKey)
                            ? formatDiffCellTooltip(
                                resultsDiff.previousValues.get(cellKey),
                                row[col.name],
                              )
                            : undefined;
                        const cellClass = [
                          formatted.isEmpty ? 'south-cell-empty' : '',
                          isChangedCell ? 'is-diff-changed' : '',
                        ]
                          .filter(Boolean)
                          .join(' ');
                        return (
                          <td
                            key={
                              isChangedCell
                                ? `chg-${resultsDiff?.updatedAtMs}-${rowIdx}-${col.name}-${colIdx}`
                                : `${rowIdx}-${col.name}-${colIdx}`
                            }
                            className={cellClass || undefined}
                            data-cell-empty={formatted.isEmpty ? 'true' : undefined}
                            data-cell-prev={prevValueTooltip}
                            data-cell-has-tooltip={
                              formatted.isEmpty && !prevValueTooltip ? undefined : 'true'
                            }
                          >
                            {formatted.text}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="south-feedback south-feedback-success">
          <CheckCircle2 size={16} />
          <span>{result.message || 'Comando concluído com sucesso.'}</span>
        </div>
      )}
      {cellTooltipPortal}
    </section>
  );
});
