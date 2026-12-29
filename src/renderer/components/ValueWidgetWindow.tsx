import { useCallback, useEffect, useState } from 'react';
import { ArrowDownLeft, Eye, Pin, PinOff, X } from 'lucide-react';
import type { ValueWidgetSnapshot } from '../../shared/ipc';
import { CellValuePanel } from './CellValuePanel';
import { Tooltip } from './Tooltip';

function applyWidgetTheme(theme: 'clean' | 'dark', isDev: boolean): void {
  if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
  if (isDev) {
    document.documentElement.setAttribute('data-env', 'dev');
    document.title = 'Valor — South [Dev]';
  } else {
    document.documentElement.removeAttribute('data-env');
    document.title = 'Valor — South';
  }
}

/**
 * Mini-janela flutuante destacável do Painel de Valor de Célula (REC-049 / IDEIA-015).
 * Carregada via `?widget=value` em uma BrowserWindow leve e sem moldura.
 */
export function ValueWidgetWindow() {
  const [snapshot, setSnapshot] = useState<ValueWidgetSnapshot | null>(null);

  useEffect(() => {
    let active = true;
    const api = window.southApi;
    if (!api) return undefined;

    if (typeof api.getValueWidgetState === 'function') {
      void api.getValueWidgetState().then((initial) => {
        if (!active || !initial) return;
        applyWidgetTheme(initial.theme, initial.isDev);
        setSnapshot(initial);
      });
    }

    const unsubscribe =
      typeof api.onValueWidgetStateUpdated === 'function'
        ? api.onValueWidgetStateUpdated((next) => {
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

  const handleToggleAlwaysOnTop = useCallback(() => {
    if (!snapshot || !window.southApi) return;
    const next = !snapshot.alwaysOnTop;
    void window.southApi.setValueWidgetAlwaysOnTop(next);
    setSnapshot((prev) => (prev ? { ...prev, alwaysOnTop: next } : prev));
  }, [snapshot]);

  const handleDock = useCallback(() => {
    void window.southApi?.dockValueWidget();
  }, []);

  const handleClose = useCallback(() => {
    void window.southApi?.closeValueWidget();
  }, []);

  const alwaysOnTop = snapshot?.alwaysOnTop ?? true;

  return (
    <div className="south-calc-widget-shell south-value-widget-shell">
      <header className="south-calc-widget-titlebar">
        <div className="south-calc-widget-title">
          <Eye size={13} />
          <span>Valor</span>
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

      <main className="south-value-widget-content">
        <CellValuePanel
          hasSelection={snapshot?.hasSelection ?? false}
          value={snapshot?.value ?? null}
          columnName={snapshot?.columnName}
          rowNumber={snapshot?.rowNumber}
        />
      </main>
    </div>
  );
}
