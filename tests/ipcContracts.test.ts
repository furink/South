import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { IPC_CHANNELS, SUPPORTED_ENGINES } from '../src/shared/ipc';

describe('Contratos IPC e Motores Suportados', () => {
  it('inclui os três motores definidos no MVP', () => {
    expect(SUPPORTED_ENGINES).toEqual(['postgresql', 'mysql', 'mssql']);
  });

  it('define prefixo padronizado nos canais IPC', () => {
    for (const channel of Object.values(IPC_CHANNELS)) {
      expect(channel.startsWith('south:')).toBe(true);
    }
  });

  it('expõe os canais IPC de controle da janela frameless', () => {
    expect(IPC_CHANNELS.WINDOW_MINIMIZE).toBe('south:window:minimize');
    expect(IPC_CHANNELS.WINDOW_TOGGLE_MAXIMIZE).toBe('south:window:toggle-maximize');
    expect(IPC_CHANNELS.WINDOW_CLOSE).toBe('south:window:close');
    expect(IPC_CHANNELS.WINDOW_IS_MAXIMIZED).toBe('south:window:is-maximized');
    expect(IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED).toBe('south:window:maximized-changed');
    expect(IPC_CHANNELS.WINDOW_GET_PREFERENCES).toBe('south:window:get-preferences');
    expect(IPC_CHANNELS.WINDOW_UPDATE_PREFERENCES).toBe('south:window:update-preferences');
    expect(IPC_CHANNELS.CONNECTIONS_ALL_DISCONNECTED).toBe('south:connections:all-disconnected');
  });

  it('expõe os canais IPC de gerenciamento de conexões e navegador de objetos', () => {
    expect(IPC_CHANNELS.CONNECTIONS_LIST).toBe('south:connections:list');
    expect(IPC_CHANNELS.CONNECTIONS_SAVE).toBe('south:connections:save');
    expect(IPC_CHANNELS.CONNECTIONS_DELETE).toBe('south:connections:delete');
    expect(IPC_CHANNELS.CONNECTIONS_DUPLICATE).toBe('south:connections:duplicate');
    expect(IPC_CHANNELS.CONNECTIONS_TEST).toBe('south:connections:test');
    expect(IPC_CHANNELS.CONNECTIONS_LIST_DATABASES).toBe('south:connections:list-databases');
    expect(IPC_CHANNELS.CONNECTIONS_CONNECT).toBe('south:connections:connect');
    expect(IPC_CHANNELS.CONNECTIONS_DISCONNECT).toBe('south:connections:disconnect');
    expect(IPC_CHANNELS.OBJECTS_LIST).toBe('south:objects:list');
    expect(IPC_CHANNELS.OBJECTS_GET_DETAILS).toBe('south:objects:get-details');
    expect(IPC_CHANNELS.OBJECTS_GET_COLUMNS).toBe('south:objects:get-columns');
    expect(IPC_CHANNELS.QUERY_EXECUTE).toBe('south:query:execute');
    expect(IPC_CHANNELS.QUERY_CANCEL).toBe('south:query:cancel');
    expect(IPC_CHANNELS.QUERY_APPLY_GRID_EDITS).toBe('south:query:apply-grid-edits');
    expect(IPC_CHANNELS.TRANSACTION_BEGIN).toBe('south:transaction:begin');
    expect(IPC_CHANNELS.TRANSACTION_COMMIT).toBe('south:transaction:commit');
    expect(IPC_CHANNELS.TRANSACTION_ROLLBACK).toBe('south:transaction:rollback');
    expect(IPC_CHANNELS.TRANSACTION_SET_ISOLATION).toBe('south:transaction:set-isolation');
    expect(IPC_CHANNELS.TRANSACTION_RELEASE_TAB).toBe('south:transaction:release-tab');
    expect(IPC_CHANNELS.APP_BEFORE_CLOSE).toBe('south:app:before-close');
    expect(IPC_CHANNELS.APP_CONFIRM_CLOSE).toBe('south:app:confirm-close');
  });

  it('expõe os canais IPC de atualização automática', () => {
    expect(IPC_CHANNELS.UPDATE_GET_STATUS).toBe('south:update:get-status');
    expect(IPC_CHANNELS.UPDATE_CHECK).toBe('south:update:check');
    expect(IPC_CHANNELS.UPDATE_DOWNLOAD).toBe('south:update:download');
    expect(IPC_CHANNELS.UPDATE_INSTALL).toBe('south:update:install');
    expect(IPC_CHANNELS.UPDATE_STATUS_CHANGED).toBe('south:update:status-changed');
  });

  it('expõe os canais IPC do widget destacável de cálculo', () => {
    expect(IPC_CHANNELS.CALC_WIDGET_OPEN).toBe('south:calc-widget:open');
    expect(IPC_CHANNELS.CALC_WIDGET_CLOSE).toBe('south:calc-widget:close');
    expect(IPC_CHANNELS.CALC_WIDGET_DOCK).toBe('south:calc-widget:dock');
    expect(IPC_CHANNELS.CALC_WIDGET_DOCK_REQUESTED).toBe('south:calc-widget:dock-requested');
    expect(IPC_CHANNELS.CALC_WIDGET_PUSH_STATE).toBe('south:calc-widget:push-state');
    expect(IPC_CHANNELS.CALC_WIDGET_GET_STATE).toBe('south:calc-widget:get-state');
    expect(IPC_CHANNELS.CALC_WIDGET_STATE_UPDATED).toBe('south:calc-widget:state-updated');
    expect(IPC_CHANNELS.CALC_WIDGET_SET_ALWAYS_ON_TOP).toBe('south:calc-widget:set-always-on-top');
    expect(IPC_CHANNELS.CALC_WIDGET_STATUS_CHANGED).toBe('south:calc-widget:status-changed');
    expect(IPC_CHANNELS.CALC_WIDGET_UPDATE_OPTIONS).toBe('south:calc-widget:update-options');
    expect(IPC_CHANNELS.CALC_WIDGET_OPTIONS_UPDATED).toBe('south:calc-widget:options-updated');
  });

  it('expõe os canais IPC do widget destacável de valor de célula', () => {
    expect(IPC_CHANNELS.VALUE_WIDGET_OPEN).toBe('south:value-widget:open');
    expect(IPC_CHANNELS.VALUE_WIDGET_CLOSE).toBe('south:value-widget:close');
    expect(IPC_CHANNELS.VALUE_WIDGET_DOCK).toBe('south:value-widget:dock');
    expect(IPC_CHANNELS.VALUE_WIDGET_DOCK_REQUESTED).toBe('south:value-widget:dock-requested');
    expect(IPC_CHANNELS.VALUE_WIDGET_PUSH_STATE).toBe('south:value-widget:push-state');
    expect(IPC_CHANNELS.VALUE_WIDGET_GET_STATE).toBe('south:value-widget:get-state');
    expect(IPC_CHANNELS.VALUE_WIDGET_STATE_UPDATED).toBe('south:value-widget:state-updated');
    expect(IPC_CHANNELS.VALUE_WIDGET_SET_ALWAYS_ON_TOP).toBe('south:value-widget:set-always-on-top');
    expect(IPC_CHANNELS.VALUE_WIDGET_STATUS_CHANGED).toBe('south:value-widget:status-changed');
  });

  it('mantém o preload sem imports de runtime locais para compatibilidade com sandbox', () => {
    const preloadSource = readFileSync(resolve(__dirname, '../src/preload/index.ts'), 'utf-8');
    const relativeImportRegex = /^\s*import\s+(?!type\b)[^;]+from\s+['"]\.\.?\/[^'"]+['"];?/gm;
    const matches = preloadSource.match(relativeImportRegex) ?? [];
    expect(matches).toEqual([]);
  });
});
