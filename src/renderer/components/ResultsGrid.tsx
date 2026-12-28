import { memo } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Columns2,
  Info,
  Loader2,
  Maximize2,
  Minimize2,
  Rows2,
  Table2,
} from 'lucide-react';
import type { QueryExecutionResult } from '../../shared/database';
import type { LayoutPresetKey, SqlWorkspaceLayoutMode } from '../utils/panelLayout';
import { Tooltip } from './Tooltip';

interface ResultsGridProps {
  result: QueryExecutionResult | null;
  isRunning: boolean;
  error: string | null;
  activePreset?: LayoutPresetKey | null;
  isMaximized?: boolean;
  workspaceLayoutMode?: SqlWorkspaceLayoutMode;
  effectiveLayoutMode?: SqlWorkspaceLayoutMode;
  isAutoStacked?: boolean;
  onApplyPreset?: (preset: LayoutPresetKey) => void;
  onToggleMaximize?: () => void;
  onToggleOrientation?: () => void;
  onInvertHorizontalSides?: () => void;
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

export const ResultsGrid = memo(function ResultsGrid({
  result,
  isRunning,
  error,
  activePreset = null,
  isMaximized = false,
  workspaceLayoutMode = 'vertical',
  effectiveLayoutMode = 'vertical',
  isAutoStacked = false,
  onApplyPreset,
  onToggleMaximize,
  onToggleOrientation,
  onInvertHorizontalSides,
}: ResultsGridProps) {
  const isEffectiveHorizontal = effectiveLayoutMode !== 'vertical';
  const orientationTooltip = isAutoStacked
    ? 'Empilhamento automático ativo por falta de largura (preferência horizontal preservada). Clique para fixar em Vertical (Ctrl+Shift+L)'
    : workspaceLayoutMode === 'vertical'
      ? 'Alternar para layout lado a lado (Horizontal) (Ctrl+Shift+L)'
      : 'Alternar para layout empilhado (Vertical) (Ctrl+Shift+L)';

  const layoutControls =
    onApplyPreset || onToggleMaximize || onToggleOrientation ? (
      <div className="south-results-layout-controls" role="group" aria-label="Proporção do painel">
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
      </div>
    ) : null;

  const statusBarDoubleClick = onToggleMaximize ? () => onToggleMaximize() : undefined;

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
        <div className="south-results-table-wrap">
          <table className="south-results-table">
            <thead>
              <tr>
                <th className="south-results-row-index">#</th>
                {result.columns.map((col, colIdx) => (
                  <th key={`${col.name}-${colIdx}`}>{col.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.length === 0 ? (
                <tr>
                  <td colSpan={result.columns.length + 1} className="south-meta-empty">
                    A consulta foi executada com sucesso, mas não retornou registros.
                  </td>
                </tr>
              ) : (
                result.rows.map((row, rowIdx) => (
                  <tr key={rowIdx}>
                    <td className="south-results-row-index">{rowIdx + 1}</td>
                    {result.columns.map((col, colIdx) => {
                      const formatted = formatCellValue(row[col.name]);
                      return (
                        <Tooltip
                          key={`${rowIdx}-${col.name}-${colIdx}`}
                          content={formatted.isEmpty ? 'Valor vazio' : formatted.text}
                        >
                          <td className={formatted.isEmpty ? 'south-cell-empty' : undefined}>
                            {formatted.text}
                          </td>
                        </Tooltip>
                      );
                    })}
                  </tr>
                ))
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
    </section>
  );
});
