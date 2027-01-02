import { create } from 'zustand';
import {
  isDestructiveActionPolicy,
  isTransactionIsolationLevel,
  isTransactionMode,
  type DestructiveActionPolicy,
  type TransactionIsolationLevel,
  type TransactionMode,
} from '../../shared/database';
import type { ConnectionEnvironment, ThemePreference } from '../../shared/ipc';
import type { SettingsSectionId } from '../utils/settingsSearch';
import { readSplashEnabled, writeSplashEnabled } from '../utils/splashUtils';
import {
  isSqlTableAliasStyle,
  type SqlTableAliasStyle,
} from '../utils/sqlAutocomplete';
import type { SqlFormatterStyle, SqlSyntaxHighlightMode } from '../utils/sqlTools';
import {
  isEditorCursorBlinkStyle,
  isEditorCursorStyle,
  type EditorCursorBlinkStyle,
  type EditorCursorStyle,
} from '../utils/sqlEditorCursor';
import {
  VALID_INDENT_RAINBOW_STEPS,
  isIndentRainbowDisplayMode,
  isIndentRainbowIntensity,
  type IndentRainbowDisplayMode,
  type IndentRainbowIntensity,
  type IndentRainbowStep,
} from '../utils/sqlIndentRainbow';
import {
  DEFAULT_LIVE_DIFF_EFFECT_MODE,
  DEFAULT_MATCH_HIGHLIGHT_EFFECT_MODE,
  isLiveDiffEffectMode,
  isMatchHighlightEffectPreference,
  type LiveDiffEffectMode,
  type MatchHighlightEffectPreference,
} from '../utils/liveDiffEffect';
import {
  DEFAULT_GRID_COPY_FORMAT,
  isGridCopyFormat,
  type GridCopyFormat,
} from '../utils/gridCopy';
import {
  isSqlWorkspaceLayoutMode,
  type SqlWorkspaceLayoutMode,
} from '../utils/panelLayout';
import { useThemeStore } from './useThemeStore';

export const SETTINGS_STORAGE_KEY = 'south.settings.v1';
export const SETTINGS_SCHEMA_VERSION = 1;
export const EDITOR_FONT_SIZE_MIN = 11;
export const EDITOR_FONT_SIZE_MAX = 20;
export const VALID_ROW_LIMITS = [100, 500, 1000, 5000] as const;

export type RowLimitOption = (typeof VALID_ROW_LIMITS)[number];

export type EditorFontFamilyId = 'jetbrains' | 'fira' | 'cascadia' | 'consolas' | 'system';

export type EnvironmentDestructivePolicies = Record<ConnectionEnvironment, DestructiveActionPolicy>;
export type EnvironmentTransactionModes = Record<ConnectionEnvironment, TransactionMode>;

export type SecuritySettingsPatch = Partial<
  Omit<SecuritySettings, 'destructivePolicies' | 'transactionModes'>
> & {
  destructivePolicies?: Partial<EnvironmentDestructivePolicies>;
  transactionModes?: Partial<EnvironmentTransactionModes>;
};

export interface GeneralSettings {
  showSplashOnStartup: boolean;
  autoOpenWhatsNew: boolean;
  checkUpdatesOnStartup: boolean;
}

export interface EditorSettings {
  formatterStyle: SqlFormatterStyle;
  syntaxHighlightMode: SqlSyntaxHighlightMode;
  defaultMaxRows: RowLimitOption;
  fontFamily: EditorFontFamilyId;
  fontSize: number;
  autoIndentContextual: boolean;
  autoCloseEnabled: boolean;
  autoTableAliasEnabled: boolean;
  autoTableAliasStyle: SqlTableAliasStyle;
  autoFormatOnExecute: boolean;
  indentRainbowEnabled: boolean;
  indentRainbowStep: IndentRainbowStep;
  indentRainbowIntensity: IndentRainbowIntensity;
  indentRainbowDisplayMode: IndentRainbowDisplayMode;
  indentRainbowHighlightMisaligned: boolean;
  cursorStyle: EditorCursorStyle;
  cursorBlinkStyle: EditorCursorBlinkStyle;
  cursorColorByEnvironment: boolean;
  highlightActiveLineByEnvironment: boolean;
  workspaceLayoutMode: SqlWorkspaceLayoutMode;
  autoFocusEditorWhenResultsEmpty: boolean;
  liveDiffEffectMode: LiveDiffEffectMode;
  matchHighlightEffectMode: MatchHighlightEffectPreference;
  defaultCopyFormat: GridCopyFormat;
  copySingleCellPlainText: boolean;
}

export interface SecuritySettings {
  destructivePolicies: EnvironmentDestructivePolicies;
  transactionModes: EnvironmentTransactionModes;
  defaultIsolationLevel: TransactionIsolationLevel;
  showProductionBanner: boolean;
  confirmBeforeDisconnect: boolean;
  notifyPendingTransactionOnBlur: boolean;
  pendingTransactionReminderMinutes: number;
}

export interface BackupSettings {
  includeThemeInExport: boolean;
  lastExportAt: string | null;
}

export interface SystemSettings {
  general: GeneralSettings;
  editor: EditorSettings;
  security: SecuritySettings;
  backup: BackupSettings;
}

interface StoredSettingsEnvelope {
  version: number;
  settings: SystemSettings;
}

interface ExportedSettingsFile {
  app: 'South';
  version: number;
  exportedAt: string;
  themePreference?: ThemePreference;
  settings: SystemSettings;
}

export const EDITOR_FONT_STACKS: Record<EditorFontFamilyId, { label: string; stack: string }> = {
  jetbrains: {
    label: 'JetBrains Mono',
    stack: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', 'Consolas', monospace",
  },
  fira: {
    label: 'Fira Code',
    stack: "'Fira Code', 'JetBrains Mono', 'Cascadia Code', 'Consolas', monospace",
  },
  cascadia: {
    label: 'Cascadia Code',
    stack: "'Cascadia Code', 'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
  },
  consolas: {
    label: 'Consolas',
    stack: "'Consolas', 'Cascadia Code', 'JetBrains Mono', monospace",
  },
  system: {
    label: 'Monoespaçada do sistema',
    stack: "ui-monospace, 'SFMono-Regular', 'Consolas', monospace",
  },
};

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  general: {
    showSplashOnStartup: true,
    autoOpenWhatsNew: true,
    checkUpdatesOnStartup: true,
  },
  editor: {
    formatterStyle: 'classic',
    syntaxHighlightMode: 'semantic',
    defaultMaxRows: 500,
    fontFamily: 'jetbrains',
    fontSize: 13,
    autoIndentContextual: true,
    autoCloseEnabled: true,
    autoTableAliasEnabled: true,
    autoTableAliasStyle: 'initials',
    autoFormatOnExecute: false,
    indentRainbowEnabled: true,
    indentRainbowStep: 2,
    indentRainbowIntensity: 'soft',
    indentRainbowDisplayMode: 'bands-with-guide',
    indentRainbowHighlightMisaligned: true,
    cursorStyle: 'line',
    cursorBlinkStyle: 'blink',
    cursorColorByEnvironment: true,
    highlightActiveLineByEnvironment: true,
    workspaceLayoutMode: 'vertical',
    autoFocusEditorWhenResultsEmpty: false,
    liveDiffEffectMode: DEFAULT_LIVE_DIFF_EFFECT_MODE,
    matchHighlightEffectMode: DEFAULT_MATCH_HIGHLIGHT_EFFECT_MODE,
    defaultCopyFormat: DEFAULT_GRID_COPY_FORMAT,
    copySingleCellPlainText: true,
  },
  security: {
    destructivePolicies: {
      development: 'confirm',
      staging: 'confirm',
      production: 'strict_confirm',
    },
    transactionModes: {
      development: 'auto',
      staging: 'smart',
      production: 'manual',
    },
    defaultIsolationLevel: 'read_committed',
    showProductionBanner: true,
    confirmBeforeDisconnect: false,
    notifyPendingTransactionOnBlur: true,
    pendingTransactionReminderMinutes: 0,
  },
  backup: {
    includeThemeInExport: true,
    lastExportAt: null,
  },
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function readFormatterStyle(value: unknown): SqlFormatterStyle {
  return value === 'south' || value === 'classic'
    ? value
    : DEFAULT_SYSTEM_SETTINGS.editor.formatterStyle;
}

function readSyntaxHighlightMode(value: unknown): SqlSyntaxHighlightMode {
  return value === 'classic' || value === 'semantic'
    ? value
    : DEFAULT_SYSTEM_SETTINGS.editor.syntaxHighlightMode;
}

function readTableAliasStyle(value: unknown): SqlTableAliasStyle {
  return isSqlTableAliasStyle(value)
    ? value
    : DEFAULT_SYSTEM_SETTINGS.editor.autoTableAliasStyle;
}

function readIndentRainbowStep(value: unknown): IndentRainbowStep {
  if (
    typeof value === 'number' &&
    VALID_INDENT_RAINBOW_STEPS.includes(value as IndentRainbowStep)
  ) {
    return value as IndentRainbowStep;
  }
  return DEFAULT_SYSTEM_SETTINGS.editor.indentRainbowStep;
}

function readIndentRainbowIntensity(value: unknown): IndentRainbowIntensity {
  return isIndentRainbowIntensity(value)
    ? value
    : DEFAULT_SYSTEM_SETTINGS.editor.indentRainbowIntensity;
}

function readIndentRainbowDisplayMode(value: unknown): IndentRainbowDisplayMode {
  return isIndentRainbowDisplayMode(value)
    ? value
    : DEFAULT_SYSTEM_SETTINGS.editor.indentRainbowDisplayMode;
}

function readCursorStyle(value: unknown): EditorCursorStyle {
  return isEditorCursorStyle(value) ? value : DEFAULT_SYSTEM_SETTINGS.editor.cursorStyle;
}

function readCursorBlinkStyle(value: unknown): EditorCursorBlinkStyle {
  return isEditorCursorBlinkStyle(value)
    ? value
    : DEFAULT_SYSTEM_SETTINGS.editor.cursorBlinkStyle;
}

function readWorkspaceLayoutMode(value: unknown): SqlWorkspaceLayoutMode {
  return isSqlWorkspaceLayoutMode(value)
    ? value
    : DEFAULT_SYSTEM_SETTINGS.editor.workspaceLayoutMode;
}

function readLiveDiffEffectMode(value: unknown): LiveDiffEffectMode {
  return isLiveDiffEffectMode(value)
    ? value
    : DEFAULT_SYSTEM_SETTINGS.editor.liveDiffEffectMode;
}

function readMatchHighlightEffectMode(value: unknown): MatchHighlightEffectPreference {
  return isMatchHighlightEffectPreference(value)
    ? value
    : DEFAULT_SYSTEM_SETTINGS.editor.matchHighlightEffectMode;
}

function readDefaultCopyFormat(value: unknown): GridCopyFormat {
  return isGridCopyFormat(value) ? value : DEFAULT_SYSTEM_SETTINGS.editor.defaultCopyFormat;
}

function readPendingTxReminderMinutes(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  if (rounded <= 0) return 0;
  if (rounded > 120) return 120;
  return rounded;
}

function readRowLimit(value: unknown): RowLimitOption {
  if (typeof value === 'number' && VALID_ROW_LIMITS.includes(value as RowLimitOption)) {
    return value as RowLimitOption;
  }
  return DEFAULT_SYSTEM_SETTINGS.editor.defaultMaxRows;
}

function readFontFamily(value: unknown): EditorFontFamilyId {
  if (typeof value === 'string' && value in EDITOR_FONT_STACKS) {
    return value as EditorFontFamilyId;
  }
  return DEFAULT_SYSTEM_SETTINGS.editor.fontFamily;
}

function readFontSize(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_SYSTEM_SETTINGS.editor.fontSize;
  }
  const rounded = Math.round(value);
  return Math.max(EDITOR_FONT_SIZE_MIN, Math.min(EDITOR_FONT_SIZE_MAX, rounded));
}

function readEnvironmentPolicies(security: Record<string, unknown>): EnvironmentDestructivePolicies {
  const defaults = DEFAULT_SYSTEM_SETTINGS.security.destructivePolicies;

  if (isPlainRecord(security.destructivePolicies)) {
    const raw = security.destructivePolicies;
    return {
      development: isDestructiveActionPolicy(raw.development)
        ? raw.development
        : defaults.development,
      staging: isDestructiveActionPolicy(raw.staging) ? raw.staging : defaults.staging,
      production: isDestructiveActionPolicy(raw.production) ? raw.production : defaults.production,
    };
  }

  // Migração retroativa a partir do formato legado destructiveGuardPolicy
  if (security.destructiveGuardPolicy === 'disabled') {
    return { development: 'disabled', staging: 'disabled', production: 'disabled' };
  }
  if (security.destructiveGuardPolicy === 'all_environments') {
    return { development: 'confirm', staging: 'confirm', production: 'strict_confirm' };
  }
  if (security.destructiveGuardPolicy === 'production_only') {
    return { development: 'disabled', staging: 'disabled', production: 'strict_confirm' };
  }

  return { ...defaults };
}

function readEnvironmentTransactionModes(
  security: Record<string, unknown>,
): EnvironmentTransactionModes {
  const defaults = DEFAULT_SYSTEM_SETTINGS.security.transactionModes;
  if (isPlainRecord(security.transactionModes)) {
    const raw = security.transactionModes;
    return {
      development: isTransactionMode(raw.development) ? raw.development : defaults.development,
      staging: isTransactionMode(raw.staging) ? raw.staging : defaults.staging,
      production: isTransactionMode(raw.production) ? raw.production : defaults.production,
    };
  }
  return { ...defaults };
}

function readIsolationLevel(value: unknown): TransactionIsolationLevel {
  return isTransactionIsolationLevel(value)
    ? value
    : DEFAULT_SYSTEM_SETTINGS.security.defaultIsolationLevel;
}

/**
 * Resolve o modo transacional padrão para o ambiente da conexão.
 */
export function resolveDefaultTransactionMode(
  environment: ConnectionEnvironment,
  modes: EnvironmentTransactionModes,
): TransactionMode {
  return modes[environment] ?? 'auto';
}

/**
 * Resolve a política efetiva considerando sobrescrita da conexão ou padrão global do ambiente.
 */
export function resolveEffectiveDestructivePolicy(
  environment: ConnectionEnvironment,
  policies: EnvironmentDestructivePolicies,
  connectionOverride?: DestructiveActionPolicy,
): DestructiveActionPolicy {
  return connectionOverride ?? policies[environment];
}

function readOptionalIsoDate(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : value;
}

function readThemePreference(value: unknown): ThemePreference | undefined {
  if (value === 'clean' || value === 'dark' || value === 'auto') {
    return value;
  }
  return undefined;
}

/**
 * Valida e migra preferências brutas garantindo fallback seguro para valores padrão.
 */
export function sanitizeSettings(raw: unknown): SystemSettings {
  let candidate: unknown = raw;
  if (isPlainRecord(raw) && 'settings' in raw && isPlainRecord(raw.settings)) {
    candidate = raw.settings;
  }

  const root = isPlainRecord(candidate) ? candidate : {};
  const general = isPlainRecord(root.general) ? root.general : {};
  const editor = isPlainRecord(root.editor) ? root.editor : {};
  const security = isPlainRecord(root.security) ? root.security : {};
  const backup = isPlainRecord(root.backup) ? root.backup : {};

  return {
    general: {
      showSplashOnStartup: readBoolean(
        general.showSplashOnStartup,
        DEFAULT_SYSTEM_SETTINGS.general.showSplashOnStartup,
      ),
      autoOpenWhatsNew: readBoolean(
        general.autoOpenWhatsNew,
        DEFAULT_SYSTEM_SETTINGS.general.autoOpenWhatsNew,
      ),
      checkUpdatesOnStartup: readBoolean(
        general.checkUpdatesOnStartup,
        DEFAULT_SYSTEM_SETTINGS.general.checkUpdatesOnStartup,
      ),
    },
    editor: {
      formatterStyle: readFormatterStyle(editor.formatterStyle),
      syntaxHighlightMode: readSyntaxHighlightMode(editor.syntaxHighlightMode),
      defaultMaxRows: readRowLimit(editor.defaultMaxRows),
      fontFamily: readFontFamily(editor.fontFamily),
      fontSize: readFontSize(editor.fontSize),
      autoIndentContextual: readBoolean(
        editor.autoIndentContextual,
        DEFAULT_SYSTEM_SETTINGS.editor.autoIndentContextual,
      ),
      autoCloseEnabled: readBoolean(
        editor.autoCloseEnabled,
        DEFAULT_SYSTEM_SETTINGS.editor.autoCloseEnabled,
      ),
      autoTableAliasEnabled: readBoolean(
        editor.autoTableAliasEnabled,
        DEFAULT_SYSTEM_SETTINGS.editor.autoTableAliasEnabled,
      ),
      autoTableAliasStyle: readTableAliasStyle(editor.autoTableAliasStyle),
      autoFormatOnExecute: readBoolean(
        editor.autoFormatOnExecute,
        DEFAULT_SYSTEM_SETTINGS.editor.autoFormatOnExecute,
      ),
      indentRainbowEnabled: readBoolean(
        editor.indentRainbowEnabled,
        DEFAULT_SYSTEM_SETTINGS.editor.indentRainbowEnabled,
      ),
      indentRainbowStep: readIndentRainbowStep(editor.indentRainbowStep),
      indentRainbowIntensity: readIndentRainbowIntensity(editor.indentRainbowIntensity),
      indentRainbowDisplayMode: readIndentRainbowDisplayMode(editor.indentRainbowDisplayMode),
      indentRainbowHighlightMisaligned: readBoolean(
        editor.indentRainbowHighlightMisaligned,
        DEFAULT_SYSTEM_SETTINGS.editor.indentRainbowHighlightMisaligned,
      ),
      cursorStyle: readCursorStyle(editor.cursorStyle),
      cursorBlinkStyle: readCursorBlinkStyle(editor.cursorBlinkStyle),
      cursorColorByEnvironment: readBoolean(
        editor.cursorColorByEnvironment,
        DEFAULT_SYSTEM_SETTINGS.editor.cursorColorByEnvironment,
      ),
      highlightActiveLineByEnvironment: readBoolean(
        editor.highlightActiveLineByEnvironment,
        DEFAULT_SYSTEM_SETTINGS.editor.highlightActiveLineByEnvironment,
      ),
      workspaceLayoutMode: readWorkspaceLayoutMode(editor.workspaceLayoutMode),
      autoFocusEditorWhenResultsEmpty: readBoolean(
        editor.autoFocusEditorWhenResultsEmpty,
        DEFAULT_SYSTEM_SETTINGS.editor.autoFocusEditorWhenResultsEmpty,
      ),
      liveDiffEffectMode: readLiveDiffEffectMode(editor.liveDiffEffectMode),
      matchHighlightEffectMode: readMatchHighlightEffectMode(editor.matchHighlightEffectMode),
      defaultCopyFormat: readDefaultCopyFormat(editor.defaultCopyFormat),
      copySingleCellPlainText: readBoolean(
        editor.copySingleCellPlainText,
        DEFAULT_SYSTEM_SETTINGS.editor.copySingleCellPlainText,
      ),
    },
    security: {
      destructivePolicies: readEnvironmentPolicies(security),
      transactionModes: readEnvironmentTransactionModes(security),
      defaultIsolationLevel: readIsolationLevel(security.defaultIsolationLevel),
      showProductionBanner: readBoolean(
        security.showProductionBanner,
        DEFAULT_SYSTEM_SETTINGS.security.showProductionBanner,
      ),
      confirmBeforeDisconnect: readBoolean(
        security.confirmBeforeDisconnect,
        DEFAULT_SYSTEM_SETTINGS.security.confirmBeforeDisconnect,
      ),
      notifyPendingTransactionOnBlur: readBoolean(
        security.notifyPendingTransactionOnBlur,
        DEFAULT_SYSTEM_SETTINGS.security.notifyPendingTransactionOnBlur,
      ),
      pendingTransactionReminderMinutes: readPendingTxReminderMinutes(
        security.pendingTransactionReminderMinutes,
      ),
    },
    backup: {
      includeThemeInExport: readBoolean(
        backup.includeThemeInExport,
        DEFAULT_SYSTEM_SETTINGS.backup.includeThemeInExport,
      ),
      lastExportAt: readOptionalIsoDate(backup.lastExportAt),
    },
  };
}

function cloneDefaultSettings(): SystemSettings {
  return {
    general: { ...DEFAULT_SYSTEM_SETTINGS.general },
    editor: { ...DEFAULT_SYSTEM_SETTINGS.editor },
    security: {
      ...DEFAULT_SYSTEM_SETTINGS.security,
      destructivePolicies: { ...DEFAULT_SYSTEM_SETTINGS.security.destructivePolicies },
      transactionModes: { ...DEFAULT_SYSTEM_SETTINGS.security.transactionModes },
    },
    backup: { ...DEFAULT_SYSTEM_SETTINGS.backup },
  };
}

function readStoredSettings(): SystemSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return cloneDefaultSettings();
  }

  const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
  const splashFromStorage = readSplashEnabled();

  if (!raw) {
    const defaults = cloneDefaultSettings();
    defaults.general.showSplashOnStartup = splashFromStorage;
    return defaults;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    const sanitized = sanitizeSettings(parsed);
    if (window.localStorage.getItem('south.splash.enabled') !== null) {
      sanitized.general.showSplashOnStartup = splashFromStorage;
    }
    return sanitized;
  } catch {
    const fallback = cloneDefaultSettings();
    fallback.general.showSplashOnStartup = splashFromStorage;
    return fallback;
  }
}

function persistSettings(settings: SystemSettings): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const envelope: StoredSettingsEnvelope = {
    version: SETTINGS_SCHEMA_VERSION,
    settings,
  };
  window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(envelope));
  writeSplashEnabled(settings.general.showSplashOnStartup);
}

function syncTxAlertPrefsToMain(security: SecuritySettings): void {
  if (
    typeof window !== 'undefined' &&
    typeof window.southApi?.updateTransactionAlertPreferences === 'function'
  ) {
    void window.southApi
      .updateTransactionAlertPreferences({
        enabled: security.notifyPendingTransactionOnBlur,
        reminderMinutes: security.pendingTransactionReminderMinutes,
      })
      .catch(() => undefined);
  }
}

/**
 * Aplica fonte monoespaçada e tamanho configurado às variáveis CSS globais do editor e da grade.
 */
export function applyEditorTypographyToDocument(editor: EditorSettings): void {
  if (typeof document === 'undefined') return;
  const rootStyle = document.documentElement?.style;
  if (!rootStyle || typeof rootStyle.setProperty !== 'function') return;

  const fontStack = EDITOR_FONT_STACKS[editor.fontFamily].stack;
  const gridSize = Math.max(10, editor.fontSize - 1);

  rootStyle.setProperty('--editor-font-family', fontStack);
  rootStyle.setProperty('--editor-font-size', `${editor.fontSize}px`);
  rootStyle.setProperty('--grid-font-size', `${gridSize}px`);
  rootStyle.setProperty('--editor-tab-size', String(editor.indentRainbowStep));
}

/**
 * Serializa preferências do sistema para exportação segura sem credenciais ou conexões.
 */
export function exportSettingsPayload(
  settings: SystemSettings,
  themePreference?: ThemePreference,
): string {
  const payload: ExportedSettingsFile = {
    app: 'South',
    version: SETTINGS_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    settings: sanitizeSettings(settings),
  };
  if (settings.backup.includeThemeInExport && themePreference) {
    payload.themePreference = themePreference;
  }
  return JSON.stringify(payload, null, 2);
}

/**
 * Lê e valida um arquivo de backup de preferências antes de aplicá-lo.
 */
export function parseImportedSettingsPayload(
  raw: string,
): { ok: true; settings: SystemSettings; themePreference?: ThemePreference } | { ok: false; message: string } {
  if (!raw.trim()) {
    return { ok: false, message: 'O arquivo selecionado está vazio.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      message: 'Não foi possível ler o arquivo selecionado. Verifique se é um arquivo de preferências válido.',
    };
  }

  if (!isPlainRecord(parsed)) {
    return {
      ok: false,
      message: 'O conteúdo do arquivo não corresponde a um pacote válido de preferências.',
    };
  }

  const candidateSettings = 'settings' in parsed ? parsed.settings : parsed;
  if (!isPlainRecord(candidateSettings)) {
    return {
      ok: false,
      message: 'As configurações esperadas não foram encontradas neste arquivo.',
    };
  }

  const hasRecognizedSection =
    'general' in candidateSettings ||
    'editor' in candidateSettings ||
    'security' in candidateSettings ||
    'backup' in candidateSettings;

  if (!hasRecognizedSection) {
    return {
      ok: false,
      message: 'O arquivo selecionado não contém preferências reconhecidas pelo South.',
    };
  }

  return {
    ok: true,
    settings: sanitizeSettings(candidateSettings),
    themePreference: readThemePreference(parsed.themePreference),
  };
}

interface SettingsState {
  settings: SystemSettings;
  lastSavedAt: number | null;
  hydrateSettings: () => void;
  updateGeneral: (patch: Partial<GeneralSettings>) => void;
  updateEditor: (patch: Partial<EditorSettings>) => void;
  updateSecurity: (patch: SecuritySettingsPatch) => void;
  updateBackup: (patch: Partial<BackupSettings>) => void;
  resetSection: (section: SettingsSectionId) => void;
  resetAll: () => void;
  importSettings: (raw: string) => { ok: boolean; message: string };
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: cloneDefaultSettings(),
  lastSavedAt: null,

  hydrateSettings: () => {
    const loaded = readStoredSettings();
    applyEditorTypographyToDocument(loaded.editor);
    syncTxAlertPrefsToMain(loaded.security);
    persistSettings(loaded);
    set({ settings: loaded });
  },

  updateGeneral: (patch) => {
    const current = get().settings;
    const next = sanitizeSettings({
      ...current,
      general: { ...current.general, ...patch },
    });
    persistSettings(next);
    set({ settings: next, lastSavedAt: Date.now() });
  },

  updateEditor: (patch) => {
    const current = get().settings;
    const next = sanitizeSettings({
      ...current,
      editor: { ...current.editor, ...patch },
    });
    applyEditorTypographyToDocument(next.editor);
    persistSettings(next);
    set({ settings: next, lastSavedAt: Date.now() });
  },

  updateSecurity: (patch) => {
    const current = get().settings;
    const next = sanitizeSettings({
      ...current,
      security: {
        ...current.security,
        ...patch,
        destructivePolicies: {
          ...current.security.destructivePolicies,
          ...(patch.destructivePolicies ?? {}),
        },
        transactionModes: {
          ...current.security.transactionModes,
          ...(patch.transactionModes ?? {}),
        },
      },
    });
    syncTxAlertPrefsToMain(next.security);
    persistSettings(next);
    set({ settings: next, lastSavedAt: Date.now() });
  },

  updateBackup: (patch) => {
    const current = get().settings;
    const next = sanitizeSettings({
      ...current,
      backup: { ...current.backup, ...patch },
    });
    persistSettings(next);
    set({ settings: next, lastSavedAt: Date.now() });
  },

  resetSection: (section) => {
    const current = get().settings;
    const defaults = cloneDefaultSettings();
    const next: SystemSettings = {
      ...current,
      [section]: defaults[section],
    };

    if (section === 'general') {
      useThemeStore.getState().setThemePreference('clean');
    }
    if (section === 'editor') {
      applyEditorTypographyToDocument(next.editor);
    }

    persistSettings(next);
    set({ settings: next, lastSavedAt: Date.now() });
  },

  resetAll: () => {
    const defaults = cloneDefaultSettings();
    useThemeStore.getState().setThemePreference('clean');
    applyEditorTypographyToDocument(defaults.editor);
    persistSettings(defaults);
    set({ settings: defaults, lastSavedAt: Date.now() });
  },

  importSettings: (raw) => {
    const result = parseImportedSettingsPayload(raw);
    if (!result.ok) {
      return result;
    }

    if (result.themePreference) {
      useThemeStore.getState().setThemePreference(result.themePreference);
    }
    applyEditorTypographyToDocument(result.settings.editor);
    persistSettings(result.settings);
    set({ settings: result.settings, lastSavedAt: Date.now() });

    return { ok: true, message: 'Preferências importadas com sucesso.' };
  },
}));
