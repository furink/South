import { describe, expect, it, vi } from 'vitest';
import {
  restoreAndFocusWindow,
  setupSingleInstanceGuard,
  type SingleInstanceWindowLike,
} from '../src/main/singleInstance';

function createMockWindow(overrides: Partial<SingleInstanceWindowLike> = {}) {
  return {
    isDestroyed: vi.fn(() => false),
    isMinimized: vi.fn(() => false),
    restore: vi.fn(),
    show: vi.fn(),
    focus: vi.fn(),
    ...overrides,
  };
}

describe('Instância Única e Foco da Janela (REC-019)', () => {
  it('adquire o lock e registra listener para second-instance sem encerrar o app', () => {
    let secondInstanceHandler: (() => void) | null = null;
    const onSecondInstance = vi.fn();
    const onLockFailed = vi.fn();

    const acquired = setupSingleInstanceGuard({
      requestLock: () => true,
      registerSecondInstanceListener: (listener) => {
        secondInstanceHandler = listener;
      },
      onSecondInstance,
      onLockFailed,
    });

    expect(acquired).toBe(true);
    expect(onLockFailed).not.toHaveBeenCalled();
    expect(secondInstanceHandler).not.toBeNull();

    const handler = secondInstanceHandler as (() => void) | null;
    handler?.();
    expect(onSecondInstance).toHaveBeenCalledTimes(1);
  });

  it('encerra imediatamente e não registra listener quando o lock falha', () => {
    const registerSecondInstanceListener = vi.fn();
    const onSecondInstance = vi.fn();
    const onLockFailed = vi.fn();

    const acquired = setupSingleInstanceGuard({
      requestLock: () => false,
      registerSecondInstanceListener,
      onSecondInstance,
      onLockFailed,
    });

    expect(acquired).toBe(false);
    expect(onLockFailed).toHaveBeenCalledTimes(1);
    expect(registerSecondInstanceListener).not.toHaveBeenCalled();
    expect(onSecondInstance).not.toHaveBeenCalled();
  });

  it('restaura, exibe e foca janela minimizada na ordem correta', () => {
    const callOrder: string[] = [];
    const win = createMockWindow({
      isMinimized: vi.fn(() => true),
      restore: vi.fn(() => callOrder.push('restore')),
      show: vi.fn(() => callOrder.push('show')),
      focus: vi.fn(() => callOrder.push('focus')),
    });

    expect(restoreAndFocusWindow(win)).toBe(true);
    expect(callOrder).toEqual(['restore', 'show', 'focus']);
  });

  it('exibe e foca janela oculta na bandeja sem chamar restore', () => {
    const win = createMockWindow({ isMinimized: vi.fn(() => false) });

    expect(restoreAndFocusWindow(win)).toBe(true);
    expect(win.restore).not.toHaveBeenCalled();
    expect(win.show).toHaveBeenCalledTimes(1);
    expect(win.focus).toHaveBeenCalledTimes(1);
  });

  it('retorna false quando a janela é inexistente ou foi destruída', () => {
    expect(restoreAndFocusWindow(null)).toBe(false);
    expect(restoreAndFocusWindow(undefined)).toBe(false);

    const destroyed = createMockWindow({ isDestroyed: vi.fn(() => true) });
    expect(restoreAndFocusWindow(destroyed)).toBe(false);
    expect(destroyed.show).not.toHaveBeenCalled();
    expect(destroyed.focus).not.toHaveBeenCalled();
  });
});
