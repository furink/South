import { readFileSync } from 'fs';
import { resolve } from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SYSTEM_SETTINGS,
  EDITOR_FONT_SIZE_MAX,
  EDITOR_FONT_SIZE_MIN,
  EDITOR_FONT_STACKS,
  SETTINGS_STORAGE_KEY,
  applyEditorTypographyToDocument,
  exportSettingsPayload,
  parseImportedSettingsPayload,
  sanitizeSettings,
  useSettingsStore,
} from '../src/renderer/stores/useSettingsStore';
import { useThemeStore } from '../src/renderer/stores/useThemeStore';
import {
  filterSettingsCatalog,
  splitHighlightSegments,
} from '../src/renderer/utils/settingsSearch';
import { formatSql } from '../src/renderer/utils/sqlTools';

function setupMockEnvironment(initialStorage: Record<string, string> = {}) {
  const storage = new Map<string, string>(Object.entries(initialStorage));
  const styleProps = new Map<string, string>();
  const attrs = new Map<string, string>();

  Object.defineProperty(globalThis, 'window', {
    value: {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
        removeItem: (key: string) => {
          storage.delete(key);
        },
      },
      matchMedia: vi.fn().mockReturnValue({ matches: false }),
    },
    configurable: true,
    writable: true,
  });

  Object.defineProperty(globalThis, 'document', {
    value: {
      documentElement: {
        style: {
          setProperty: (prop: string, value: string) => {
            styleProps.set(prop, value);
          },
        },
        setAttribute: (k: string, v: string) => attrs.set(k, v),
        removeAttribute: (k: string) => attrs.delete(k),
      },
    },
    configurable: true,
    writable: true,
  });

  return { storage, styleProps, attrs };
}

describe('useSettingsStore, busca de configurações e formatador SQL (REC-009)', () => {
  beforeEach(() => {
    useThemeStore.setState({ preference: 'clean', theme: 'clean' });
    useSettingsStore.setState({
      settings: {
        general: { ...DEFAULT_SYSTEM_SETTINGS.general },
        editor: { ...DEFAULT_SYSTEM_SETTINGS.editor },
        security: { ...DEFAULT_SYSTEM_SETTINGS.security },
        backup: { ...DEFAULT_SYSTEM_SETTINGS.backup },
      },
      lastSavedAt: null,
    });
  });

  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
    delete (globalThis as { document?: unknown }).document;
  });

  it('hidrata valores padrão e aplica variáveis CSS iniciais no documento', () => {
    const { storage, styleProps } = setupMockEnvironment();

    useSettingsStore.getState().hydrateSettings();
    const { settings } = useSettingsStore.getState();

    expect(settings).toEqual(DEFAULT_SYSTEM_SETTINGS);
    expect(storage.has(SETTINGS_STORAGE_KEY)).toBe(true);
    expect(styleProps.get('--editor-font-family')).toBe(EDITOR_FONT_STACKS.jetbrains.stack);
    expect(styleProps.get('--editor-font-size')).toBe('13px');
    expect(styleProps.get('--grid-font-size')).toBe('12px');
  });

  it('migra com segurança valores corrompidos ou fora do intervalo permitido', () => {
    const sanitized = sanitizeSettings({
      version: 99,
      settings: {
        general: { showSplashOnStartup: 'sim', autoOpenWhatsNew: false },
        editor: {
          formatterStyle: 'desconhecido',
          defaultMaxRows: 999999,
          fontFamily: 'comic-sans',
          fontSize: 99,
        },
        security: {
          destructiveGuardPolicy: 'invalido',
          showProductionBanner: false,
        },
        backup: {
          includeThemeInExport: 'nao',
          lastExportAt: 'data-invalida',
        },
      },
    });

    expect(sanitized.general.showSplashOnStartup).toBe(true);
    expect(sanitized.general.autoOpenWhatsNew).toBe(false);
    expect(sanitized.editor.formatterStyle).toBe('classic');
    expect(sanitized.editor.defaultMaxRows).toBe(500);
    expect(sanitized.editor.fontFamily).toBe('jetbrains');
    expect(sanitized.editor.fontSize).toBe(EDITOR_FONT_SIZE_MAX);
    expect(sanitized.security.destructiveGuardPolicy).toBe('production_only');
    expect(sanitized.security.showProductionBanner).toBe(false);
    expect(sanitized.backup.includeThemeInExport).toBe(true);
    expect(sanitized.backup.lastExportAt).toBeNull();

    expect(sanitizeSettings({ editor: { fontSize: 3 } }).editor.fontSize).toBe(
      EDITOR_FONT_SIZE_MIN,
    );
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SYSTEM_SETTINGS);
  });

  it('recupera de conteúdo malformado no localStorage durante hydrateSettings', () => {
    const { styleProps } = setupMockEnvironment({
      [SETTINGS_STORAGE_KEY]: '{conteudo-corrompido',
    });

    useSettingsStore.getState().hydrateSettings();
    expect(useSettingsStore.getState().settings).toEqual(DEFAULT_SYSTEM_SETTINGS);
    expect(styleProps.get('--editor-font-size')).toBe('13px');
  });

  it('persiste alterações do editor e atualiza tokens CSS dinamicamente', () => {
    const { storage, styleProps } = setupMockEnvironment();

    useSettingsStore.getState().updateEditor({
      fontFamily: 'fira',
      fontSize: 16,
      defaultMaxRows: 1000,
      formatterStyle: 'south',
    });

    const { settings, lastSavedAt } = useSettingsStore.getState();
    expect(settings.editor).toEqual({
      formatterStyle: 'south',
      defaultMaxRows: 1000,
      fontFamily: 'fira',
      fontSize: 16,
    });
    expect(lastSavedAt).not.toBeNull();
    expect(styleProps.get('--editor-font-family')).toBe(EDITOR_FONT_STACKS.fira.stack);
    expect(styleProps.get('--editor-font-size')).toBe('16px');
    expect(styleProps.get('--grid-font-size')).toBe('15px');

    const persisted = JSON.parse(storage.get(SETTINGS_STORAGE_KEY) ?? '{}');
    expect(persisted.settings.editor.defaultMaxRows).toBe(1000);
  });

  it('aplica resetSection isoladamente e resetAll globalmente sincronizando tema e splash', () => {
    const { storage, styleProps } = setupMockEnvironment();

    useThemeStore.getState().setThemePreference('dark');
    useSettingsStore.getState().updateGeneral({
      showSplashOnStartup: false,
      autoOpenWhatsNew: false,
    });
    useSettingsStore.getState().updateEditor({ fontSize: 18, fontFamily: 'consolas' });

    useSettingsStore.getState().resetSection('editor');
    expect(useSettingsStore.getState().settings.editor).toEqual(DEFAULT_SYSTEM_SETTINGS.editor);
    expect(useSettingsStore.getState().settings.general.showSplashOnStartup).toBe(false);
    expect(styleProps.get('--editor-font-size')).toBe('13px');

    useSettingsStore.getState().resetSection('general');
    expect(useSettingsStore.getState().settings.general).toEqual(DEFAULT_SYSTEM_SETTINGS.general);
    expect(useThemeStore.getState().preference).toBe('clean');
    expect(storage.get('south.splash.enabled')).toBe('true');

    useThemeStore.getState().setThemePreference('auto');
    useSettingsStore.getState().updateSecurity({ destructiveGuardPolicy: 'disabled' });
    useSettingsStore.getState().resetAll();
    expect(useSettingsStore.getState().settings).toEqual(DEFAULT_SYSTEM_SETTINGS);
    expect(useThemeStore.getState().preference).toBe('clean');
  });

  it('exporta e importa preferências válidas sem incluir segredos e rejeita payloads inválidos', () => {
    setupMockEnvironment();
    useThemeStore.getState().setThemePreference('dark');
    useSettingsStore.getState().updateEditor({ fontFamily: 'cascadia', fontSize: 15 });

    const exported = exportSettingsPayload(
      useSettingsStore.getState().settings,
      useThemeStore.getState().preference,
    );
    expect(exported).not.toContain('password');
    expect(exported).not.toContain('ssh');

    const parsed = parseImportedSettingsPayload(exported);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.themePreference).toBe('dark');
      expect(parsed.settings.editor.fontFamily).toBe('cascadia');
      expect(parsed.settings.editor.fontSize).toBe(15);
    }

    useSettingsStore.getState().resetAll();
    const importResult = useSettingsStore.getState().importSettings(exported);
    expect(importResult.ok).toBe(true);
    expect(useSettingsStore.getState().settings.editor.fontFamily).toBe('cascadia');
    expect(useThemeStore.getState().preference).toBe('dark');

    const invalidResult = useSettingsStore.getState().importSettings('{"unrelated": true}');
    expect(invalidResult.ok).toBe(false);
    expect(invalidResult.message).not.toMatch(/JSON|schema|null|undefined/i);
  });

  it('aplica tipografia no documento diretamente via applyEditorTypographyToDocument', () => {
    const { styleProps } = setupMockEnvironment();
    applyEditorTypographyToDocument({
      formatterStyle: 'classic',
      defaultMaxRows: 500,
      fontFamily: 'system',
      fontSize: 11,
    });

    expect(styleProps.get('--editor-font-family')).toBe(EDITOR_FONT_STACKS.system.stack);
    expect(styleProps.get('--editor-font-size')).toBe('11px');
    expect(styleProps.get('--grid-font-size')).toBe('10px');
  });

  it('filtra catálogo de configurações sem acentos e destaca trechos encontrados', () => {
    const result = filterSettingsCatalog('producao');
    expect(result.totalMatches).toBeGreaterThanOrEqual(2);
    expect(result.matchedSectionIds.has('security')).toBe(true);
    expect(result.matchedCardIds.has('security-destructive')).toBe(true);
    expect(result.matchedCardIds.has('security-environment')).toBe(true);

    const emptyResult = filterSettingsCatalog('termo-inexistente-xyz');
    expect(emptyResult.totalMatches).toBe(0);

    const segments = splitHighlightSegments('Alertas de Produção no Sistema', 'producao');
    expect(segments.some((seg) => seg.match && seg.text === 'Produção')).toBe(true);
  });

  it('formata SQL nos estilos clássico e south preservando compatibilidade', () => {
    const raw = 'select id, nome, email from clientes where ativo = 1 and tipo = 2 order by nome';
    const classic = formatSql(raw, 'classic');
    const south = formatSql(raw, 'south');

    expect(classic).toBe(
      'SELECT id, nome, email\nFROM clientes\nWHERE ativo = 1 AND tipo = 2\nORDER BY nome',
    );
    expect(south).toBe(
      'SELECT\n  id,\n  nome,\n  email\nFROM clientes\nWHERE ativo = 1\n  AND tipo = 2\nORDER BY nome',
    );
  });

  it('garante ausência de title= nativo em SettingsModal e remoção do aviso temporário no rodapé', () => {
    const settingsSource = readFileSync(
      resolve(__dirname, '../src/renderer/components/SettingsModal.tsx'),
      'utf-8',
    );
    const sidebarSource = readFileSync(
      resolve(__dirname, '../src/renderer/components/ConnectionsSidebar.tsx'),
      'utf-8',
    );

    expect(settingsSource).not.toMatch(/\btitle=/);
    expect(sidebarSource).not.toContain('Em breve: Configurações');
  });
});
