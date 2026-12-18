import { readFileSync } from 'fs';
import { resolve } from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  computeAzimuthAngle,
  formatAzimuthLabel,
  isSplashSkipKey,
  readSplashEnabled,
  SPLASH_ENABLED_STORAGE_KEY,
  SPLASH_START_AZIMUTH,
  SPLASH_TARGET_AZIMUTH,
  writeSplashEnabled,
} from '../src/renderer/utils/splashUtils';

describe('Animação de Abertura do Sistema — Conceito A (REC-012)', () => {
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('lê e persiste south.splash.enabled no localStorage com padrão habilitado', () => {
    expect(readSplashEnabled()).toBe(true);

    const setItem = vi.fn();
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (key: string) =>
            key === SPLASH_ENABLED_STORAGE_KEY ? 'false' : null,
          setItem,
        },
      },
      configurable: true,
      writable: true,
    });

    expect(readSplashEnabled()).toBe(false);
    writeSplashEnabled(true);
    expect(setItem).toHaveBeenCalledWith(SPLASH_ENABLED_STORAGE_KEY, 'true');
  });

  it('interpola o azimute de 042° até travar exatamente em 180° S', () => {
    expect(computeAzimuthAngle(0)).toBe(SPLASH_START_AZIMUTH);
    expect(computeAzimuthAngle(1)).toBe(SPLASH_TARGET_AZIMUTH);
    expect(computeAzimuthAngle(1.5)).toBe(SPLASH_TARGET_AZIMUTH);

    const mid = computeAzimuthAngle(0.5);
    expect(mid).toBeGreaterThanOrEqual(0);
    expect(mid).toBeLessThanOrEqual(359);

    expect(formatAzimuthLabel(42)).toBe('042°');
    expect(formatAzimuthLabel(180)).toBe('180° S');
  });

  it('reconhece apenas Escape, Enter e Espaço como atalhos para pular', () => {
    expect(isSplashSkipKey('Escape')).toBe(true);
    expect(isSplashSkipKey('Enter')).toBe(true);
    expect(isSplashSkipKey(' ')).toBe(true);
    expect(isSplashSkipKey('a')).toBe(false);
  });

  it('garante isolamento de IDs SVG, íris losangular, reduced-motion e orquestração no App.tsx', () => {
    const tsxSource = readFileSync(
      resolve(__dirname, '../src/renderer/components/SplashScreen/SplashScreen.tsx'),
      'utf-8',
    );
    const cssSource = readFileSync(
      resolve(__dirname, '../src/renderer/components/SplashScreen/SplashScreen.module.css'),
      'utf-8',
    );
    const appSource = readFileSync(
      resolve(__dirname, '../src/renderer/App.tsx'),
      'utf-8',
    );

    expect(tsxSource).toContain('south-splash-body-');
    expect(tsxSource).toContain('south-splash-clip-');
    expect(tsxSource).toContain('visibilitychange');
    expect(cssSource).toContain('clip-path: polygon(');
    expect(cssSource).toContain('evenodd');
    expect(cssSource).toContain('pointer-events: none;');
    expect(cssSource).toContain('.reduced');
    expect(appSource).toContain('isOpen={isWhatsNewOpen && !showSplash}');
  });
});
