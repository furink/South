import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Calculator,
  Check,
  Copy,
  ExternalLink,
  Eye,
  FileSearch,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { CalcInterpretMode, CalcMetricId, CalcMetricItem } from '../../shared/ipc';
import {
  ALL_CALC_METRICS,
  CALC_DATA_KIND_LABELS,
  DEFAULT_VISIBLE_CALC_METRICS,
  type CalcSummaryResult,
} from '../utils/gridCalculations';
import { Tooltip } from './Tooltip';

export type AuxPanelTabKey = 'calc' | 'value';

export interface AuxPanelWidths {
  calc: number;
  value: number;
}

export const AUX_PANEL_WIDTHS_STORAGE_KEY = 'south.results.auxPanelWidths.v1';
export const MIN_AUX_PANEL_WIDTH = 230;
export const MIN_RESULTS_GRID_WIDTH = 200;

export const DEFAULT_AUX_PANEL_WIDTHS: AuxPanelWidths = {
  calc: 276,
  value: 380,
};

export function clampAuxPanelWidth(desiredWidth: number, containerWidth: number): number {
  const safeDesired = Number.isFinite(desiredWidth) ? desiredWidth : DEFAULT_AUX_PANEL_WIDTHS.calc;
  const maxWidth =
    containerWidth > 0
      ? Math.max(MIN_AUX_PANEL_WIDTH, containerWidth - MIN_RESULTS_GRID_WIDTH)
      : Math.max(MIN_AUX_PANEL_WIDTH, 900);
  return Math.round(Math.min(maxWidth, Math.max(MIN_AUX_PANEL_WIDTH, safeDesired)));
}

export function loadAuxPanelWidths(): AuxPanelWidths {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_AUX_PANEL_WIDTHS };
  }
  try {
    const raw = window.localStorage.getItem(AUX_PANEL_WIDTHS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUX_PANEL_WIDTHS };
    const parsed = JSON.parse(raw) as Partial<AuxPanelWidths>;
    return {
      calc:
        typeof parsed.calc === 'number' && Number.isFinite(parsed.calc) && parsed.calc >= MIN_AUX_PANEL_WIDTH
          ? Math.round(parsed.calc)
          : DEFAULT_AUX_PANEL_WIDTHS.calc,
      value:
        typeof parsed.value === 'number' && Number.isFinite(parsed.value) && parsed.value >= MIN_AUX_PANEL_WIDTH
          ? Math.round(parsed.value)
          : DEFAULT_AUX_PANEL_WIDTHS.value,
    };
  } catch {
    return { ...DEFAULT_AUX_PANEL_WIDTHS };
  }
}

export function saveAuxPanelWidths(widths: AuxPanelWidths): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(AUX_PANEL_WIDTHS_STORAGE_KEY, JSON.stringify(widths));
  } catch {
    // Falha silenciosa se armazenamento estiver indisponível
  }
}

interface InterpretModeOption {
  key: CalcInterpretMode;
  label: string;
  tip: string;
}

const INTERPRET_MODE_OPTIONS: ReadonlyArray<InterpretModeOption> = [
  {
    key: 'auto',
    label: 'Auto',
    tip: 'Detectar automaticamente se os valores são numéricos, datas ou texto',
  },
  {
    key: 'numeric',
    label: 'Num',
    tip: 'Forçar interpretação numérica (ignora valores não numéricos)',
  },
  {
    key: 'text',
    label: 'Txt',
    tip: 'Forçar interpretação como texto (ordenação alfabética e frequência)',
  },
];

export interface CalcMetricsBodyProps {
  summary: CalcSummaryResult;
  visibleMetricIds: readonly CalcMetricId[];
  columnHint?: string;
  compact?: boolean;
  onChangeInterpretMode: (mode: CalcInterpretMode) => void;
  onToggleMetric: (id: CalcMetricId) => void;
  onResetMetrics: () => void;
}

/**
 * Corpo reutilizável do Painel de Cálculo (usado tanto no painel acoplado quanto no widget destacável).
 */
export const CalcMetricsBody = memo(function CalcMetricsBody({
  summary,
  visibleMetricIds,
  columnHint,
  compact = false,
  onChangeInterpretMode,
  onToggleMetric,
  onResetMetrics,
}: CalcMetricsBodyProps) {
  const [copiedId, setCopiedId] = useState<CalcMetricId | null>(null);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);
  const configWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isConfigOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        configWrapRef.current &&
        event.target instanceof Node &&
        !configWrapRef.current.contains(event.target)
      ) {
        setIsConfigOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsConfigOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isConfigOpen]);

  const handleCopyMetric = useCallback(async (metric: CalcMetricItem) => {
    const valueToCopy = metric.copyValue || metric.value;
    if (!valueToCopy || valueToCopy === '—') return;
    try {
      await navigator.clipboard.writeText(valueToCopy);
      setCopiedId(metric.id);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        setCopiedId(null);
      }, 1500);
    } catch {
      // Falha silenciosa caso a área de transferência não esteja disponível
    }
  }, []);

  const visibleSet = new Set<CalcMetricId>(visibleMetricIds);
  const displayedMetrics = summary.metrics.filter((metric) => visibleSet.has(metric.id));
  const kindLabel = CALC_DATA_KIND_LABELS[summary.effectiveKind];
  const isOverridden =
    summary.interpretMode !== 'auto' && summary.effectiveKind !== summary.dataKind;
  const canSwitchNumeric =
    summary.numericEligibleCount > 0 && summary.effectiveKind !== 'numeric';

  return (
    <div className={`south-calc-body ${compact ? 'is-compact' : ''}`}>
      <div className="south-calc-toolbar">
        <div className="south-calc-meta">
          <span className="south-calc-count-label">
            {summary.cellCount === 0
              ? 'Nenhuma célula'
              : summary.cellCount === 1
                ? '1 célula'
                : `${summary.cellCount.toLocaleString('pt-BR')} células`}
          </span>
          {summary.cellCount > 0 && (
            <Tooltip
              content={
                isOverridden
                  ? `Tipo detectado originalmente: ${CALC_DATA_KIND_LABELS[summary.dataKind]}. Exibindo como ${kindLabel}.`
                  : columnHint
                    ? `Coluna: ${columnHint} • Tipo: ${kindLabel}`
                    : `Tipo detectado: ${kindLabel}`
              }
              placement="top"
            >
              <span className={`south-calc-kind-badge is-${summary.effectiveKind}`}>
                {kindLabel}
              </span>
            </Tooltip>
          )}
        </div>

        <div className="south-calc-controls">
          <div
            className="south-calc-mode-switch"
            role="group"
            aria-label="Interpretação dos valores"
          >
            {INTERPRET_MODE_OPTIONS.map((opt) => {
              const isActive = summary.interpretMode === opt.key;
              return (
                <Tooltip key={opt.key} content={opt.tip} placement="top">
                  <button
                    type="button"
                    className={`south-calc-mode-btn ${isActive ? 'is-active' : ''}`}
                    aria-pressed={isActive}
                    onClick={() => onChangeInterpretMode(opt.key)}
                  >
                    {opt.label}
                  </button>
                </Tooltip>
              );
            })}
          </div>

          <div className="south-calc-config-wrap" ref={configWrapRef}>
            <Tooltip content="Configurar métricas visíveis" placement="top">
              <button
                type="button"
                className={`south-icon-btn south-icon-btn-sm ${isConfigOpen ? 'is-active' : ''}`}
                aria-label="Configurar métricas visíveis"
                aria-expanded={isConfigOpen}
                onClick={() => setIsConfigOpen((prev) => !prev)}
              >
                <SlidersHorizontal size={12} />
              </button>
            </Tooltip>

            {isConfigOpen && (
              <div
                className="south-calc-config-popover"
                role="dialog"
                aria-label="Selecionar métricas visíveis"
              >
                <div className="south-calc-config-header">
                  <span>Métricas exibidas</span>
                  <Tooltip content="Restaurar todas as métricas padrão" placement="top">
                    <button
                      type="button"
                      className="south-calc-config-reset"
                      onClick={onResetMetrics}
                    >
                      <RotateCcw size={11} />
                      <span>Padrão</span>
                    </button>
                  </Tooltip>
                </div>
                <div className="south-calc-config-list">
                  {ALL_CALC_METRICS.map((metric) => {
                    const checked = visibleSet.has(metric.id);
                    const isLastActive = checked && visibleSet.size <= 1;
                    return (
                      <label
                        key={metric.id}
                        className={`south-calc-config-item ${isLastActive ? 'is-disabled' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isLastActive}
                          onChange={() => onToggleMetric(metric.id)}
                        />
                        <span>{metric.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {summary.cellCount === 0 ? (
        <div className="south-calc-empty">
          <Calculator size={18} />
          <strong>Selecione células na grade</strong>
          <span>
            Use o modo Seleção (+) para faixas, Ctrl+Clique ou colunas inteiras e acompanhe os
            cálculos em tempo real.
          </span>
        </div>
      ) : displayedMetrics.length === 0 ? (
        <div className="south-calc-empty">
          <SlidersHorizontal size={16} />
          <strong>Nenhuma métrica visível</strong>
          <button type="button" className="south-btn south-btn-compact" onClick={onResetMetrics}>
            Restaurar padrão
          </button>
        </div>
      ) : (
        <div className="south-calc-metrics-list" role="list" aria-label="Métricas calculadas">
          {displayedMetrics.map((metric) => {
            const isCopied = copiedId === metric.id;
            const canCopy = Boolean(metric.copyValue || (metric.value && metric.value !== '—'));
            return (
              <div key={metric.id} className="south-calc-metric-row" role="listitem">
                <Tooltip content={metric.description} placement="left">
                  <span className="south-calc-metric-label">{metric.label}</span>
                </Tooltip>
                <div className="south-calc-metric-value-wrap">
                  <Tooltip
                    content={metric.value !== '—' ? metric.value : 'Sem valor disponível'}
                    placement="left"
                  >
                    <span className={`south-calc-metric-value ${metric.value === '—' ? 'is-muted' : ''}`}>
                      {metric.value}
                    </span>
                  </Tooltip>
                  <Tooltip
                    content={isCopied ? 'Copiado!' : `Copiar ${metric.label}`}
                    placement="left"
                  >
                    <button
                      type="button"
                      className={`south-calc-copy-btn ${isCopied ? 'is-copied' : ''}`}
                      disabled={!canCopy}
                      aria-label={`Copiar ${metric.label}`}
                      onClick={() => void handleCopyMetric(metric)}
                    >
                      {isCopied ? <Check size={11} /> : <Copy size={11} />}
                    </button>
                  </Tooltip>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {summary.cellCount > 0 && canSwitchNumeric && (
        <button
          type="button"
          className="south-calc-quick-toggle"
          onClick={() => onChangeInterpretMode('numeric')}
        >
          <span>
            Calcular como número ({summary.numericEligibleCount.toLocaleString('pt-BR')} válidos)
          </span>
        </button>
      )}

      {summary.cellCount > 0 && summary.effectiveKind === 'numeric' && summary.interpretMode === 'numeric' && summary.numericEligibleCount < summary.nonNullCount && (
        <div className="south-calc-hint">
          Ignorando {(summary.nonNullCount - summary.numericEligibleCount).toLocaleString('pt-BR')}{' '}
          {summary.nonNullCount - summary.numericEligibleCount === 1
            ? 'valor não numérico'
            : 'valores não numéricos'}.
        </div>
      )}
    </div>
  );
});

export interface ResultsAuxPanelProps {
  activeTab: AuxPanelTabKey;
  onChangeTab: (tab: AuxPanelTabKey) => void;
  width?: number;
  summary: CalcSummaryResult;
  visibleMetricIds: readonly CalcMetricId[];
  columnHint?: string;
  isWidgetDetached: boolean;
  canDetachWidget: boolean;
  isValueWidgetDetached?: boolean;
  canDetachValueWidget?: boolean;
  valueTabContent?: ReactNode;
  onChangeInterpretMode: (mode: CalcInterpretMode) => void;
  onToggleMetric: (id: CalcMetricId) => void;
  onResetMetrics: () => void;
  onDetachWidget: () => void;
  onDockWidget: () => void;
  onDetachValueWidget?: () => void;
  onDockValueWidget?: () => void;
  onClose: () => void;
}

/**
 * Painel lateral auxiliar acoplado à Grade de Resultados (REC-048 / REC-049).
 * Estruturado em abas (`Cálculo | Valor`), ambas destacáveis como widget flutuante.
 */
export const ResultsAuxPanel = memo(function ResultsAuxPanel({
  activeTab,
  onChangeTab,
  width,
  summary,
  visibleMetricIds,
  columnHint,
  isWidgetDetached,
  canDetachWidget,
  isValueWidgetDetached = false,
  canDetachValueWidget = false,
  valueTabContent,
  onChangeInterpretMode,
  onToggleMetric,
  onResetMetrics,
  onDetachWidget,
  onDockWidget,
  onDetachValueWidget,
  onDockValueWidget,
  onClose,
}: ResultsAuxPanelProps) {
  const isActiveDetached = activeTab === 'calc' ? isWidgetDetached : isValueWidgetDetached;
  const canDetachActive = activeTab === 'calc' ? canDetachWidget : canDetachValueWidget;
  const handleDetachOrDockActive =
    activeTab === 'calc'
      ? isWidgetDetached
        ? onDockWidget
        : onDetachWidget
      : isValueWidgetDetached
        ? onDockValueWidget
        : onDetachValueWidget;

  return (
    <aside
      className={`south-aux-panel ${activeTab === 'value' ? 'is-value-tab' : ''}`}
      style={width ? { width: `${width}px` } : undefined}
      aria-label="Painel auxiliar da grade de resultados"
    >
      <div className="south-aux-panel-header">
        <div className="south-aux-tabs" role="tablist" aria-label="Abas do painel auxiliar">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'calc'}
            className={`south-aux-tab-btn ${activeTab === 'calc' ? 'is-active' : ''}`}
            onClick={() => onChangeTab('calc')}
          >
            <Calculator size={12} />
            <span>Cálculo</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'value'}
            className={`south-aux-tab-btn ${activeTab === 'value' ? 'is-active' : ''}`}
            onClick={() => onChangeTab('value')}
          >
            <Eye size={12} />
            <span>Valor</span>
          </button>
        </div>

        <div className="south-aux-header-actions">
          {canDetachActive && handleDetachOrDockActive && (
            <Tooltip
              content={
                isActiveDetached
                  ? activeTab === 'calc'
                    ? 'Trazer o widget de cálculo de volta ao painel acoplado'
                    : 'Trazer o widget de valor de volta ao painel acoplado'
                  : activeTab === 'calc'
                    ? 'Destacar painel de cálculo como janela flutuante'
                    : 'Destacar painel de valor como janela flutuante'
              }
              placement="top"
            >
              <button
                type="button"
                className={`south-icon-btn south-icon-btn-sm ${isActiveDetached ? 'is-active' : ''}`}
                aria-label={
                  isActiveDetached
                    ? activeTab === 'calc'
                      ? 'Acoplar widget de cálculo'
                      : 'Acoplar widget de valor'
                    : activeTab === 'calc'
                      ? 'Destacar widget de cálculo'
                      : 'Destacar widget de valor'
                }
                onClick={handleDetachOrDockActive}
              >
                <ExternalLink size={12} />
              </button>
            </Tooltip>
          )}
          <Tooltip content="Ocultar painel auxiliar" placement="top">
            <button
              type="button"
              className="south-icon-btn south-icon-btn-sm"
              aria-label="Ocultar painel auxiliar"
              onClick={onClose}
            >
              <X size={12} />
            </button>
          </Tooltip>
        </div>
      </div>

      <div className="south-aux-panel-content" role="tabpanel">
        {activeTab === 'calc' ? (
          isWidgetDetached ? (
            <div className="south-calc-detached-notice">
              <ExternalLink size={18} />
              <strong>Widget flutuante ativo</strong>
              <span>
                Os cálculos continuam sincronizados em tempo real na janela destacada.
              </span>
              <button
                type="button"
                className="south-btn south-btn-compact"
                onClick={onDockWidget}
              >
                Trazer de volta
              </button>
            </div>
          ) : (
            <CalcMetricsBody
              summary={summary}
              visibleMetricIds={visibleMetricIds}
              columnHint={columnHint}
              onChangeInterpretMode={onChangeInterpretMode}
              onToggleMetric={onToggleMetric}
              onResetMetrics={onResetMetrics}
            />
          )
        ) : isValueWidgetDetached ? (
          <div className="south-calc-detached-notice">
            <ExternalLink size={18} />
            <strong>Widget flutuante ativo</strong>
            <span>
              A inspeção de valor continua sincronizada em tempo real na janela destacada.
            </span>
            {onDockValueWidget && (
              <button
                type="button"
                className="south-btn south-btn-compact"
                onClick={onDockValueWidget}
              >
                Trazer de volta
              </button>
            )}
          </div>
        ) : valueTabContent ? (
          valueTabContent
        ) : (
          <div className="south-calc-empty">
            <FileSearch size={18} />
            <strong>Visualizador de valor</strong>
            <span>
              Clique em uma célula da grade para inspecionar seu conteúdo formatado.
            </span>
          </div>
        )}
      </div>
    </aside>
  );
});

export function toggleVisibleMetricId(
  current: readonly CalcMetricId[],
  id: CalcMetricId,
): CalcMetricId[] {
  const exists = current.includes(id);
  if (exists) {
    if (current.length <= 1) return [...current];
    return current.filter((item) => item !== id);
  }
  const nextSet = new Set<CalcMetricId>([...current, id]);
  return DEFAULT_VISIBLE_CALC_METRICS.filter((metricId) => nextSet.has(metricId));
}
