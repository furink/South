import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, Calculator, Pin, PinOff, X } from 'lucide-react';
import type { CalcInterpretMode, CalcMetricId, CalcWidgetSnapshot } from '../../shared/ipc';
import { DEFAULT_VISIBLE_CALC_METRICS, type CalcSummaryResult } from '../utils/gridCalculations';
import { CalcMetricsBody, toggleVisibleMetricId } from './ResultsAuxPanel';
import { Tooltip } from './Tooltip';

function applyWidgetTheme(theme: 'clean' | 'dark', isDev: boolean): void {
  if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
  if (isDev) {
    document.documentElement.setAttribute('data-env', 'dev');
    document.title = 'Cálculo — South [Dev]';
  } else {
    document.documentElement.removeAttribute('data-env');
    document.title = 'Cálculo — South';
  }
}

const EMPTY_SUMMARY: CalcSummaryResult = {
  cellCount: 0,
  nonNullCount: 0,
  nullCount: 0,
  dataKind: 'empty',
  effectiveKind: 'empty',
  interpretMode: 'auto',
  numericEligibleCount: 0,
  metrics: [],
};

/**
 * Mini-janela flutuante destacável do Painel de Cálculo (REC-048 / IDEIA-012).
 * Carregada via `?widget=calc` em uma BrowserWindow leve e sem moldura.
 */
export function CalcWidgetWindow() {
  const [snapshot, setSnapshot] = useState<CalcWidgetSnapshot | null>(null);

  useEffect(() => {
    let active = true;
    const api = window.southApi;
    if (!api) return undefined;

    if (typeof api.getCalcWidgetState === 'function') {
      void api.getCalcWidgetState().then((initial) => {
        if (!active || !initial) return;
        applyWidgetTheme(initial.theme, initial.isDev);
        setSnapshot(initial);
      });
    }

    const unsubscribe =
      typeof api.onCalcWidgetStateUpdated === 'function'
        ? api.onCalcWidgetStateUpdated((next) => {
            if (!active) return;
            applyWidgetTheme(next.theme, next.isDev);
            setSnapshot(next);
          })
        : () => undefined;

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const summary = useMemo<CalcSummaryResult>(() => {
    if (!snapshot) return EMPTY_SUMMARY;
    return {
      cellCount: snapshot.cellCount,
      nonNullCount: snapshot.nonNullCount,
      nullCount: snapshot.nullCount,
      dataKind: snapshot.dataKind,
      effectiveKind: snapshot.effectiveKind,
      interpretMode: snapshot.interpretMode,
      numericEligibleCount: snapshot.numericEligibleCount,
      metrics: snapshot.metrics,
    };
  }, [snapshot]);

  const handleToggleAlwaysOnTop = useCallback(() => {
    if (!snapshot || !window.southApi) return;
    const next = !snapshot.alwaysOnTop;
    void window.southApi.setCalcWidgetAlwaysOnTop(next);
    setSnapshot((prev) => (prev ? { ...prev, alwaysOnTop: next } : prev));
  }, [snapshot]);

  const handleDock = useCallback(() => {
    void window.southApi?.dockCalcWidget();
  }, []);

  const handleClose = useCallback(() => {
    void window.southApi?.closeCalcWidget();
  }, []);

  const handleChangeInterpretMode = useCallback((interpretMode: CalcInterpretMode) => {
    void window.southApi?.updateCalcWidgetOptions({ interpretMode });
  }, []);

  const handleToggleMetric = useCallback(
    (id: CalcMetricId) => {
      const current = snapshot?.visibleMetricIds ?? DEFAULT_VISIBLE_CALC_METRICS;
      const next = toggleVisibleMetricId(current, id);
      setSnapshot((prev) => (prev ? { ...prev, visibleMetricIds: next } : prev));
      void window.southApi?.updateCalcWidgetOptions({ visibleMetricIds: next });
    },
    [snapshot?.visibleMetricIds],
  );

  const handleResetMetrics = useCallback(() => {
    const next = [...DEFAULT_VISIBLE_CALC_METRICS];
    setSnapshot((prev) => (prev ? { ...prev, visibleMetricIds: next } : prev));
    void window.southApi?.updateCalcWidgetOptions({ visibleMetricIds: next });
  }, []);

  const alwaysOnTop = snapshot?.alwaysOnTop ?? true;

  return (
    <div className="south-calc-widget-shell">
      <header className="south-calc-widget-titlebar">
        <div className="south-calc-widget-title">
          <Calculator size={13} />
          <span>Cálculo</span>
          {snapshot?.isDev && <span className="south-calc-widget-dev-badge">DEV</span>}
        </div>
        <div className="south-calc-widget-actions">
          <Tooltip
            content={
              alwaysOnTop
                ? 'Desfixar do topo das demais janelas'
                : 'Manter widget sempre no topo'
            }
            placement="bottom"
          >
            <button
              type="button"
              className={`south-icon-btn south-icon-btn-sm ${alwaysOnTop ? 'is-active' : ''}`}
              aria-label={alwaysOnTop ? 'Desfixar do topo' : 'Manter sempre no topo'}
              aria-pressed={alwaysOnTop}
              onClick={handleToggleAlwaysOnTop}
            >
              {alwaysOnTop ? <Pin size={12} /> : <PinOff size={12} />}
            </button>
          </Tooltip>
          <Tooltip content="Acoplar novamente na Grade de Resultados" placement="bottom">
            <button
              type="button"
              className="south-icon-btn south-icon-btn-sm"
              aria-label="Acoplar na janela principal"
              onClick={handleDock}
            >
              <ArrowDownLeft size={12} />
            </button>
          </Tooltip>
          <Tooltip content="Fechar widget flutuante" placement="bottom">
            <button
              type="button"
              className="south-icon-btn south-icon-btn-sm"
              aria-label="Fechar widget"
              onClick={handleClose}
            >
              <X size={12} />
            </button>
          </Tooltip>
        </div>
      </header>

      <main className="south-calc-widget-content">
        <CalcMetricsBody
          summary={summary}
          visibleMetricIds={snapshot?.visibleMetricIds ?? DEFAULT_VISIBLE_CALC_METRICS}
          columnHint={snapshot?.columnHint}
          compact
          onChangeInterpretMode={handleChangeInterpretMode}
          onToggleMetric={handleToggleMetric}
          onResetMetrics={handleResetMetrics}
        />
      </main>
    </div>
  );
}
