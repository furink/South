import { useEffect, useState } from 'react';
import { Copy, Database, Minus, Moon, Plus, Square, Sun, X } from 'lucide-react';
import { useConnectionsStore } from '../stores/useConnectionsStore';
import { useThemeStore } from '../stores/useThemeStore';

export function TitleBar() {
  const { theme, toggleTheme } = useThemeStore();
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
        <span className="south-brand-icon" aria-hidden="true">
          <Database size={15} />
        </span>
        <span>South</span>
      </div>

      <div className="south-titlebar-right">
        <div className="south-topbar-actions">
          <button
            type="button"
            className="south-icon-btn"
            onClick={toggleTheme}
            title={theme === 'clean' ? 'Ativar modo escuro' : 'Ativar modo claro'}
            aria-label={theme === 'clean' ? 'Ativar modo escuro' : 'Ativar modo claro'}
          >
            {theme === 'clean' ? <Moon size={15} /> : <Sun size={15} />}
          </button>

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
          <button
            type="button"
            className="south-window-btn"
            onClick={handleMinimize}
            title="Minimizar"
            aria-label="Minimizar janela"
          >
            <Minus size={14} />
          </button>

          <button
            type="button"
            className="south-window-btn"
            onClick={handleToggleMaximize}
            title={isMaximized ? 'Restaurar' : 'Maximizar'}
            aria-label={isMaximized ? 'Restaurar janela' : 'Maximizar janela'}
          >
            {isMaximized ? <Copy size={12} /> : <Square size={12} />}
          </button>

          <button
            type="button"
            className="south-window-btn south-window-btn-close"
            onClick={handleClose}
            title="Fechar"
            aria-label="Fechar janela"
          >
            <X size={15} />
          </button>
        </div>
      </div>
    </header>
  );
}
