import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildTrayMenuTemplate,
  DEFAULT_WINDOW_HEIGHT,
  DEFAULT_WINDOW_PREFERENCES,
  DEFAULT_WINDOW_WIDTH,
  loadWindowPreferences,
  mergeWindowPreferences,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  resolveRestoredWindowBounds,
  sanitizeWindowBounds,
  sanitizeWindowPreferences,
  saveWindowPreferences,
  shouldMinimizeToTrayOnClose,
} from '../src/main/windowPreferences';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('Preferências de Comportamento da Janela (REC-018)', () => {
  it('mantém opções desativadas e zoom 100% por padrão', () => {
    expect(DEFAULT_WINDOW_PREFERENCES).toEqual({
      startMaximized: false,
      minimizeToTrayOnClose: false,
      zoomFactor: 1,
      bounds: null,
    });
  });

  it('sanitiza valores inválidos ou corrompidos com fallback seguro', () => {
    expect(sanitizeWindowPreferences(null)).toEqual(DEFAULT_WINDOW_PREFERENCES);
    expect(
      sanitizeWindowPreferences({
        startMaximized: 'yes',
        minimizeToTrayOnClose: 1,
        zoomFactor: 9,
        bounds: { x: 10, y: 20, width: 400, height: 300 },
      }),
    ).toEqual({
      startMaximized: false,
      minimizeToTrayOnClose: false,
      zoomFactor: 1.5,
      bounds: {
        x: 10,
        y: 20,
        width: MIN_WINDOW_WIDTH,
        height: MIN_WINDOW_HEIGHT,
      },
    });
  });

  it('descarta bounds inválidos', () => {
    expect(sanitizeWindowBounds(null)).toBeNull();
    expect(sanitizeWindowBounds({ x: Number.NaN, y: 0, width: 1200, height: 800 })).toBeNull();
    expect(sanitizeWindowBounds({ x: 0, y: 0, width: '1200', height: 800 })).toBeNull();
  });

  it('restaura bounds válidos no monitor primário ou secundário', () => {
    const displays = [
      { workArea: { x: 0, y: 0, width: 1920, height: 1040 } },
      { workArea: { x: 1920, y: 0, width: 1920, height: 1040 } },
    ];

    expect(
      resolveRestoredWindowBounds({ x: 2000, y: 50, width: 1280, height: 800 }, displays),
    ).toEqual({
      x: 2000,
      y: 50,
      width: 1280,
      height: 800,
    });
  });

  it('aplica fallback centralizado quando o monitor anterior não está mais conectado', () => {
    const displays = [{ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }];

    expect(
      resolveRestoredWindowBounds({ x: 2400, y: 80, width: 1280, height: 800 }, displays),
    ).toEqual({
      width: DEFAULT_WINDOW_WIDTH,
      height: DEFAULT_WINDOW_HEIGHT,
    });
  });

  it('limita dimensões restauradas ao tamanho da área útil do monitor', () => {
    const displays = [{ workArea: { x: 0, y: 0, width: 1280, height: 720 } }];

    const resolved = resolveRestoredWindowBounds(
      { x: 100, y: 40, width: 2000, height: 1200 },
      displays,
    );
    expect(resolved.width).toBe(1280);
    expect(resolved.height).toBe(720);
  });

  it('decide corretamente quando minimizar para a bandeja ao fechar', () => {
    expect(
      shouldMinimizeToTrayOnClose({
        minimizeToTrayOnClose: true,
        quitRequested: false,
        allowWindowClose: false,
        hasTray: true,
      }),
    ).toBe(true);

    expect(
      shouldMinimizeToTrayOnClose({
        minimizeToTrayOnClose: true,
        quitRequested: true,
        allowWindowClose: false,
        hasTray: true,
      }),
    ).toBe(false);

    expect(
      shouldMinimizeToTrayOnClose({
        minimizeToTrayOnClose: true,
        quitRequested: false,
        allowWindowClose: true,
        hasTray: true,
      }),
    ).toBe(false);

    expect(
      shouldMinimizeToTrayOnClose({
        minimizeToTrayOnClose: false,
        quitRequested: false,
        allowWindowClose: false,
        hasTray: true,
      }),
    ).toBe(false);

    expect(
      shouldMinimizeToTrayOnClose({
        minimizeToTrayOnClose: true,
        quitRequested: false,
        allowWindowClose: false,
        hasTray: false,
      }),
    ).toBe(false);
  });

  it('monta menu da bandeja sem conexões ativas', () => {
    const onFocus = vi.fn();
    const onDisconnectAll = vi.fn();
    const onQuit = vi.fn();

    const template = buildTrayMenuTemplate({
      activeConnections: [],
      onFocus,
      onDisconnectAll,
      onQuit,
    });

    expect(template.map((i) => i.label ?? i.type)).toEqual([
      'Nenhuma conexão ativa',
      'separator',
      'Abrir South',
      'Sair',
    ]);
    expect(template[0].enabled).toBe(false);
  });

  it('monta menu da bandeja com conexões ativas e ação Desconectar todas', () => {
    const onFocus = vi.fn();
    const onDisconnectAll = vi.fn();
    const onQuit = vi.fn();

    const template = buildTrayMenuTemplate({
      activeConnections: [
        { id: 'c1', name: 'App Principal', environment: 'production' },
        { id: 'c2', name: 'Local Dev', environment: 'development' },
      ],
      onFocus,
      onDisconnectAll,
      onQuit,
    });

    expect(template.map((i) => i.label ?? i.type)).toEqual([
      'Conexões ativas (2)',
      '• App Principal · Produção',
      '• Local Dev · Desenvolvimento',
      'Desconectar todas',
      'separator',
      'Abrir South',
      'Sair',
    ]);

    const disconnectItem = template.find((item) => item.label === 'Desconectar todas');
    expect(disconnectItem?.enabled).toBe(true);
    disconnectItem?.click?.();
    expect(onDisconnectAll).toHaveBeenCalledTimes(1);

    template.find((item) => item.label === 'Abrir South')?.click?.();
    expect(onFocus).toHaveBeenCalledTimes(1);

    template.find((item) => item.label === 'Sair')?.click?.();
    expect(onQuit).toHaveBeenCalledTimes(1);
  });

  it('persiste e recarrega preferências em disco com fallback para arquivo corrompido', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'south-win-prefs-'));
    tempDirs.push(tempDir);
    const filePath = path.join(tempDir, 'storage', 'window-preferences.json');

    expect(loadWindowPreferences(filePath)).toEqual(DEFAULT_WINDOW_PREFERENCES);

    const updated = mergeWindowPreferences(DEFAULT_WINDOW_PREFERENCES, {
      startMaximized: true,
      minimizeToTrayOnClose: true,
      zoomFactor: 1.2,
      bounds: { x: 120, y: 80, width: 1440, height: 900 },
    });
    saveWindowPreferences(filePath, updated);
    expect(loadWindowPreferences(filePath)).toEqual(updated);

    fs.writeFileSync(filePath, '{json-invalido', 'utf-8');
    expect(loadWindowPreferences(filePath)).toEqual(DEFAULT_WINDOW_PREFERENCES);
  });
});
