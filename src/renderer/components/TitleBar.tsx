import { useEffect, useState } from 'react';
import { Copy, Minus, Plus, Square, X } from 'lucide-react';
import { useConnectionsStore } from '../stores/useConnectionsStore';
import { SouthLogo } from './SouthLogo';
import { Tooltip } from './Tooltip';

interface TitleBarProps {
  isDev?: boolean;
}

export function TitleBar({ isDev = false }: TitleBarProps) {
  const openNewModal = useConnectionsStore((state) => state.openNewModal);
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    const api = window.southApi;
    if (!api) return;

    void api.isWindowMaximized().then(setIsMaximized);
    const unsubscribe = api.onWindowMaximizedChange(setIsMaximized);
    return unsubscribe;
  }, []);

  const handleMinimize = (): void => {
    void window.southApi?.minimizeWindow();
  };

  const handleToggleMaximize = (): void => {
    void window.southApi?.toggleMaximizeWindow().then(setIsMaximized);
  };

  const handleClose = (): void => {
    void window.southApi?.closeWindow();
  };

  return (
    <header className="south-titlebar" onDoubleClick={handleToggleMaximize}>
      <div className="south-brand">
        <span className="south-brand-mark" aria-hidden="true">
          <SouthLogo size={22} />
        </span>
        <span>South</span>
        {isDev && (
          <Tooltip content="Ambiente de desenvolvimento local (dados isolados)" placement="bottom">
            <span className="south-dev-badge">Dev</span>
          </Tooltip>
        )}
      </div>

      <div className="south-titlebar-right">
        <div className="south-topbar-actions">
          <button
            type="button"
            className="south-btn south-btn-primary south-btn-compact"
            onClick={openNewModal}
          >
            <Plus size={14} />
            <span>Nova Conexão</span>
          </button>
        </div>

        <span className="south-titlebar-divider" aria-hidden="true" />

        <div className="south-window-controls" aria-label="Controles da janela">
          <Tooltip content="Minimizar" placement="bottom">
            <button
              type="button"
              className="south-window-btn"
              onClick={handleMinimize}
              aria-label="Minimizar janela"
            >
              <Minus size={14} />
            </button>
          </Tooltip>

          <Tooltip content={isMaximized ? 'Restaurar' : 'Maximizar'} placement="bottom">
            <button
              type="button"
              className="south-window-btn"
              onClick={handleToggleMaximize}
              aria-label={isMaximized ? 'Restaurar janela' : 'Maximizar janela'}
            >
              {isMaximized ? <Copy size={12} /> : <Square size={12} />}
            </button>
          </Tooltip>

          <Tooltip content="Fechar" placement="bottom">
            <button
              type="button"
              className="south-window-btn south-window-btn-close"
              onClick={handleClose}
              aria-label="Fechar janela"
            >
              <X size={15} />
            </button>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}
