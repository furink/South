/**
 * Guarda de instância única e restauração segura da janela principal.
 */

export interface SingleInstanceWindowLike {
  isDestroyed: () => boolean;
  isMinimized: () => boolean;
  restore: () => void;
  show: () => void;
  focus: () => void;
}

export interface SetupSingleInstanceOptions {
  requestLock: () => boolean;
  registerSecondInstanceListener: (listener: () => void) => void;
  onSecondInstance: () => void;
  onLockFailed: () => void;
}

/**
 * Restaura (se minimizada), exibe (se oculta na bandeja) e foca a janela principal.
 * Retorna true se uma janela válida foi focada; false se for necessário criar outra.
 */
export function restoreAndFocusWindow(win: SingleInstanceWindowLike | null | undefined): boolean {
  if (!win || win.isDestroyed()) {
    return false;
  }
  if (win.isMinimized()) {
    win.restore();
  }
  win.show();
  win.focus();
  return true;
}

/**
 * Executa o bloqueio de instância única: encerra imediatamente se outra instância já
 * estiver ativa ou registra o listener para focar a janela existente em novas tentativas.
 */
export function setupSingleInstanceGuard(options: SetupSingleInstanceOptions): boolean {
  const gotLock = options.requestLock();
  if (!gotLock) {
    options.onLockFailed();
    return false;
  }
  options.registerSecondInstanceListener(() => {
    options.onSecondInstance();
  });
  return true;
}
