import { beforeEach, describe, expect, it } from 'vitest';
import { useThemeStore } from '../src/renderer/stores/useThemeStore';

describe('useThemeStore', () => {
  beforeEach(() => {
    useThemeStore.setState({ theme: 'clean' });
  });

  it('inicia no tema clean por padrão', () => {
    expect(useThemeStore.getState().theme).toBe('clean');
  });

  it('alterna corretamente entre clean e dark', () => {
    useThemeStore.getState().toggleTheme();
    expect(useThemeStore.getState().theme).toBe('dark');

    useThemeStore.getState().toggleTheme();
    expect(useThemeStore.getState().theme).toBe('clean');
  });

  it('define um tema explicitamente via setTheme', () => {
    useThemeStore.getState().setTheme('dark');
    expect(useThemeStore.getState().theme).toBe('dark');
  });
});
