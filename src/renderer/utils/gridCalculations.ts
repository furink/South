import type {
  CalcDataKind,
  CalcInterpretMode,
  CalcMetricId,
  CalcMetricItem,
} from '../../shared/ipc';

export interface CalcMetricDefinition {
  id: CalcMetricId;
  label: string;
  description: string;
  numericOnly?: boolean;
}

export const ALL_CALC_METRICS: ReadonlyArray<CalcMetricDefinition> = [
  {
    id: 'count',
    label: 'Contagem',
    description: 'Quantidade total de células selecionadas (incluindo nulas)',
  },
  {
    id: 'distinct',
    label: 'Distintos',
    description: 'Quantidade de valores diferentes entre as células não nulas',
  },
  {
    id: 'sum',
    label: 'Soma',
    description: 'Soma total dos valores numéricos selecionados',
    numericOnly: true,
  },
  {
    id: 'avg',
    label: 'Média',
    description: 'Média aritmética dos valores numéricos selecionados',
    numericOnly: true,
  },
  {
    id: 'min',
    label: 'Mínimo',
    description: 'Menor valor encontrado (numérico, cronológico ou alfabético)',
  },
  {
    id: 'max',
    label: 'Máximo',
    description: 'Maior valor encontrado (numérico, cronológico ou alfabético)',
  },
  {
    id: 'median',
    label: 'Mediana',
    description: 'Valor central dos dados ordenados (média dos centrais em contagem par)',
  },
  {
    id: 'mode',
    label: 'Moda',
    description: 'Valor ou valores que mais se repetem na seleção',
  },
  {
    id: 'nulls',
    label: 'Nulos',
    description: 'Quantidade de células vazias/nulas na seleção',
  },
];

export const DEFAULT_VISIBLE_CALC_METRICS: ReadonlyArray<CalcMetricId> = [
  'count',
  'distinct',
  'sum',
  'avg',
  'min',
  'max',
  'median',
  'mode',
  'nulls',
];

export const CALC_DATA_KIND_LABELS: Record<CalcDataKind, string> = {
  empty: 'Vazio',
  numeric: 'Numérico',
  datetime: 'Data e hora',
  text: 'Texto',
  mixed: 'Misto',
};

export interface CalcPanelPreferences {
  isOpen: boolean;
  interpretMode: CalcInterpretMode;
  visibleMetricIds: CalcMetricId[];
  alwaysOnTop: boolean;
}

export const CALC_PANEL_PREFS_STORAGE_KEY = 'south.resultsGrid.calcPanelPrefs';

export const DEFAULT_CALC_PANEL_PREFS: CalcPanelPreferences = {
  isOpen: false,
  interpretMode: 'auto',
  visibleMetricIds: [...DEFAULT_VISIBLE_CALC_METRICS],
  alwaysOnTop: true,
};

export interface CalcSummaryResult {
  cellCount: number;
  nonNullCount: number;
  nullCount: number;
  dataKind: CalcDataKind;
  effectiveKind: CalcDataKind;
  interpretMode: CalcInterpretMode;
  numericEligibleCount: number;
  metrics: CalcMetricItem[];
}

export interface CalculateGridMetricsOptions {
  interpretMode?: CalcInterpretMode;
  locale?: string;
}

const VALID_METRIC_ID_SET = new Set<string>(DEFAULT_VISIBLE_CALC_METRICS);

function isValidDateInstance(value: unknown): value is Date {
  return value instanceof Date && Number.isFinite(value.getTime());
}

/**
 * Converte um valor de célula para número finito, aceitando padrões EN (`1234.56`)
 * e pt-BR (`1.234,56`). Rejeita booleanos, datas e textos arbitrários.
 */
export function parseCalcNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'bigint') {
    const converted = Number(value);
    return Number.isFinite(converted) ? converted : null;
  }
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  if (trimmed === '') return null;

  // Formato com ponto como separador de milhar e vírgula decimal (pt-BR): 1.234,56
  if (/^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(trimmed)) {
    const normalized = trimmed.replace(/\./g, '').replace(',', '.');
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  // Formato com vírgula como separador de milhar e ponto decimal (EN): 1,234.56
  if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(trimmed)) {
    const normalized = trimmed.replace(/,/g, '');
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  // Formato decimal simples com vírgula: 123,45
  if (/^[+-]?\d+,\d+$/.test(trimmed)) {
    const normalized = trimmed.replace(',', '.');
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  // Formato padrão numérico/científico: 123, -45.67, 1e5
  if (/^[+-]?(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?$/.test(trimmed)) {
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function buildValidatedTimestamp(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  ms = 0,
): number | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return null;
  }
  const date = new Date(year, month - 1, day, hour, minute, second, ms);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date.getTime();
}

/**
 * Converte valores de data/hora para timestamp (ms).
 * Evita confundir números puros com datas.
 */
export function parseCalcDate(value: unknown): number | null {
  if (isValidDateInstance(value)) {
    return value.getTime();
  }
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed === '') return null;

  // YYYY-MM-DD ou YYYY-MM-DD[ T]HH:mm[:ss[.SSS]][Z|±HH:mm]
  const isoMatch = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:?\d{2})?)?$/,
  );
  if (isoMatch) {
    const hasTimezone = Boolean(isoMatch[8]);
    if (hasTimezone) {
      const parsed = Date.parse(trimmed);
      return Number.isFinite(parsed) ? parsed : null;
    }
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const hour = isoMatch[4] ? Number(isoMatch[4]) : 0;
    const minute = isoMatch[5] ? Number(isoMatch[5]) : 0;
    const second = isoMatch[6] ? Number(isoMatch[6]) : 0;
    const ms = isoMatch[7] ? Number(isoMatch[7].padEnd(3, '0')) : 0;
    return buildValidatedTimestamp(year, month, day, hour, minute, second, ms);
  }

  // DD/MM/YYYY ou DD-MM-YYYY com hora opcional
  const brMatch = trimmed.match(
    /^(\d{2})[/-](\d{2})[/-](\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$/,
  );
  if (brMatch) {
    const day = Number(brMatch[1]);
    const month = Number(brMatch[2]);
    const year = Number(brMatch[3]);
    const hour = brMatch[4] ? Number(brMatch[4]) : 0;
    const minute = brMatch[5] ? Number(brMatch[5]) : 0;
    const second = brMatch[6] ? Number(brMatch[6]) : 0;
    return buildValidatedTimestamp(year, month, day, hour, minute, second);
  }

  return null;
}

function isCalcNull(value: unknown): boolean {
  return value === null || value === undefined;
}

function normalizeTextValue(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Verdadeiro' : 'Falso';
  if (isValidDateInstance(value)) return formatCalcDate(value.getTime());
  if (typeof value === 'object' && value !== null) {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function pad2(num: number): string {
  return String(num).padStart(2, '0');
}

export function formatCalcDate(timestampMs: number): string {
  const date = new Date(timestampMs);
  if (!Number.isFinite(date.getTime())) return '—';
  const day = pad2(date.getDate());
  const month = pad2(date.getMonth() + 1);
  const year = date.getFullYear();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = date.getSeconds();
  if (hours === 0 && minutes === 0 && seconds === 0) {
    return `${day}/${month}/${year}`;
  }
  return `${day}/${month}/${year} ${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
}

export function formatCalcNumber(value: number, locale = 'pt-BR'): string {
  if (!Number.isFinite(value)) return '—';
  const normalized = Object.is(value, -0) ? 0 : value;
  const formatter = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 6,
  });
  return formatter.format(normalized);
}

function formatNumberCopyValue(value: number): string {
  const normalized = Object.is(value, -0) ? 0 : value;
  return Number.isInteger(normalized)
    ? String(normalized)
    : String(Number(normalized.toFixed(6)));
}

/**
 * Classifica o tipo predominante dos valores não nulos na seleção.
 */
export function detectCalcDataKind(values: readonly unknown[]): CalcDataKind {
  let hasNumeric = false;
  let hasDatetime = false;
  let hasText = false;

  for (const value of values) {
    if (isCalcNull(value)) continue;
    if (typeof value === 'string' && value.trim() === '') {
      hasText = true;
      continue;
    }
    if (parseCalcNumber(value) !== null) {
      hasNumeric = true;
    } else if (parseCalcDate(value) !== null) {
      hasDatetime = true;
    } else {
      hasText = true;
    }
  }

  const kindCount = Number(hasNumeric) + Number(hasDatetime) + Number(hasText);
  if (kindCount === 0) return 'empty';
  if (kindCount > 1) return 'mixed';
  if (hasNumeric) return 'numeric';
  if (hasDatetime) return 'datetime';
  return 'text';
}

function computeModes<T>(
  items: ReadonlyArray<{ key: string; value: T }>,
  formatValue: (value: T) => string,
  formatCopy: (value: T) => string,
): { value: string; copyValue: string } {
  if (items.length === 0) {
    return { value: '—', copyValue: '' };
  }

  const freqMap = new Map<string, { count: number; sample: T }>();
  let maxFreq = 0;

  for (const item of items) {
    const existing = freqMap.get(item.key);
    if (existing) {
      existing.count += 1;
      if (existing.count > maxFreq) maxFreq = existing.count;
    } else {
      freqMap.set(item.key, { count: 1, sample: item.value });
      if (1 > maxFreq) maxFreq = 1;
    }
  }

  if (maxFreq <= 1 && items.length > 1) {
    return { value: '—', copyValue: '' };
  }

  const winners: T[] = [];
  for (const entry of freqMap.values()) {
    if (entry.count === maxFreq) {
      winners.push(entry.sample);
    }
  }

  const displayed = winners.slice(0, 3).map(formatValue);
  const suffix = winners.length > 3 ? ` (+${winners.length - 3})` : '';
  const value = `${displayed.join(', ')}${suffix}`;
  const copyValue = winners.map(formatCopy).join(', ');
  return { value, copyValue };
}

function createMetric(
  id: CalcMetricId,
  value: string,
  copyValue: string,
  rawKind: CalcMetricItem['rawKind'],
): CalcMetricItem {
  const def = ALL_CALC_METRICS.find((item) => item.id === id);
  return {
    id,
    label: def?.label ?? id,
    description: def?.description ?? '',
    value,
    copyValue,
    rawKind,
  };
}

/**
 * Motor estatístico puro para o Painel de Cálculo de Células Selecionadas (REC-048 / IDEIA-012).
 */
export function calculateGridMetrics(
  values: readonly unknown[],
  options: CalculateGridMetricsOptions = {},
): CalcSummaryResult {
  const interpretMode: CalcInterpretMode = options.interpretMode ?? 'auto';
  const locale = options.locale ?? 'pt-BR';
  const cellCount = values.length;

  let nullCount = 0;
  const nonNullValues: unknown[] = [];
  const parsedNumbers: number[] = [];

  for (const value of values) {
    if (isCalcNull(value)) {
      nullCount += 1;
      continue;
    }
    nonNullValues.push(value);
    const num = parseCalcNumber(value);
    if (num !== null) {
      parsedNumbers.push(num);
    }
  }

  const nonNullCount = nonNullValues.length;
  const dataKind = detectCalcDataKind(values);

  let effectiveKind: CalcDataKind;
  if (dataKind === 'empty') {
    effectiveKind = 'empty';
  } else if (interpretMode === 'text') {
    effectiveKind = 'text';
  } else if (interpretMode === 'numeric') {
    effectiveKind = parsedNumbers.length > 0 ? 'numeric' : 'text';
  } else {
    effectiveKind = dataKind;
  }

  const countMetric = createMetric(
    'count',
    formatCalcNumber(cellCount, locale),
    String(cellCount),
    'number',
  );
  const nullsMetric = createMetric(
    'nulls',
    formatCalcNumber(nullCount, locale),
    String(nullCount),
    'number',
  );

  if (effectiveKind === 'empty') {
    return {
      cellCount,
      nonNullCount,
      nullCount,
      dataKind,
      effectiveKind,
      interpretMode,
      numericEligibleCount: 0,
      metrics: [
        countMetric,
        createMetric('distinct', '0', '0', 'number'),
        nullsMetric,
      ],
    };
  }

  if (effectiveKind === 'numeric') {
    const sorted = [...parsedNumbers].sort((a, b) => a - b);
    const distinctCount = new Set(sorted.map((n) => (Object.is(n, -0) ? 0 : n))).size;
    const sum = sorted.reduce((acc, num) => acc + num, 0);
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    const avg = sum / sorted.length;
    const mid = Math.floor(sorted.length / 2);
    const median =
      sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    const modeRes = computeModes(
      parsedNumbers.map((num) => ({
        key: String(Object.is(num, -0) ? 0 : num),
        value: num,
      })),
      (num) => formatCalcNumber(num, locale),
      (num) => formatNumberCopyValue(num),
    );

    return {
      cellCount,
      nonNullCount,
      nullCount,
      dataKind,
      effectiveKind,
      interpretMode,
      numericEligibleCount: parsedNumbers.length,
      metrics: [
        countMetric,
        createMetric('distinct', formatCalcNumber(distinctCount, locale), String(distinctCount), 'number'),
        createMetric('sum', formatCalcNumber(sum, locale), formatNumberCopyValue(sum), 'number'),
        createMetric('avg', formatCalcNumber(avg, locale), formatNumberCopyValue(avg), 'number'),
        createMetric('min', formatCalcNumber(min, locale), formatNumberCopyValue(min), 'number'),
        createMetric('max', formatCalcNumber(max, locale), formatNumberCopyValue(max), 'number'),
        createMetric('median', formatCalcNumber(median, locale), formatNumberCopyValue(median), 'number'),
        createMetric('mode', modeRes.value, modeRes.copyValue, 'number'),
        nullsMetric,
      ],
    };
  }

  if (effectiveKind === 'datetime') {
    const timestamps = nonNullValues
      .map((value) => parseCalcDate(value))
      .filter((ts): ts is number => ts !== null)
      .sort((a, b) => a - b);
    const distinctCount = new Set(timestamps).size;
    const minTs = timestamps[0];
    const maxTs = timestamps[timestamps.length - 1];
    const mid = Math.floor(timestamps.length / 2);
    const medianTs =
      timestamps.length % 2 === 1
        ? timestamps[mid]
        : Math.round((timestamps[mid - 1] + timestamps[mid]) / 2);
    const modeRes = computeModes(
      timestamps.map((ts) => ({ key: String(ts), value: ts })),
      (ts) => formatCalcDate(ts),
      (ts) => formatCalcDate(ts),
    );

    return {
      cellCount,
      nonNullCount,
      nullCount,
      dataKind,
      effectiveKind,
      interpretMode,
      numericEligibleCount: parsedNumbers.length,
      metrics: [
        countMetric,
        createMetric('distinct', formatCalcNumber(distinctCount, locale), String(distinctCount), 'number'),
        createMetric('min', formatCalcDate(minTs), formatCalcDate(minTs), 'datetime'),
        createMetric('max', formatCalcDate(maxTs), formatCalcDate(maxTs), 'datetime'),
        createMetric('median', formatCalcDate(medianTs), formatCalcDate(medianTs), 'datetime'),
        createMetric('mode', modeRes.value, modeRes.copyValue, 'datetime'),
        nullsMetric,
      ],
    };
  }

  // Texto ou Misto (comparação lexicográfica consistente em pt-BR)
  const texts = nonNullValues.map((value) => normalizeTextValue(value));
  const sortedTexts = [...texts].sort((a, b) => a.localeCompare(b, locale));
  const distinctCount = new Set(texts).size;
  const minText = sortedTexts[0];
  const maxText = sortedTexts[sortedTexts.length - 1];
  const medianText = sortedTexts[Math.floor((sortedTexts.length - 1) / 2)];
  const modeRes = computeModes(
    texts.map((text) => ({ key: text, value: text })),
    (text) => (text === '' ? '(vazio)' : text),
    (text) => text,
  );

  return {
    cellCount,
    nonNullCount,
    nullCount,
    dataKind,
    effectiveKind,
    interpretMode,
    numericEligibleCount: parsedNumbers.length,
    metrics: [
      countMetric,
      createMetric('distinct', formatCalcNumber(distinctCount, locale), String(distinctCount), 'number'),
      createMetric('min', minText === '' ? '(vazio)' : minText, minText, 'text'),
      createMetric('max', maxText === '' ? '(vazio)' : maxText, maxText, 'text'),
      createMetric('median', medianText === '' ? '(vazio)' : medianText, medianText, 'text'),
      createMetric('mode', modeRes.value, modeRes.copyValue, 'text'),
      nullsMetric,
    ],
  };
}

export function sanitizeVisibleMetricIds(ids: unknown): CalcMetricId[] {
  if (!Array.isArray(ids)) {
    return [...DEFAULT_VISIBLE_CALC_METRICS];
  }
  const unique: CalcMetricId[] = [];
  for (const id of ids) {
    if (typeof id === 'string' && VALID_METRIC_ID_SET.has(id)) {
      const typed = id as CalcMetricId;
      if (!unique.includes(typed)) {
        unique.push(typed);
      }
    }
  }
  return unique.length > 0 ? unique : [...DEFAULT_VISIBLE_CALC_METRICS];
}

export function isCalcInterpretMode(value: unknown): value is CalcInterpretMode {
  return value === 'auto' || value === 'numeric' || value === 'text';
}

export function loadCalcPanelPrefs(): CalcPanelPreferences {
  try {
    const raw = window.localStorage.getItem(CALC_PANEL_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CALC_PANEL_PREFS, visibleMetricIds: [...DEFAULT_VISIBLE_CALC_METRICS] };
    const parsed = JSON.parse(raw) as Partial<CalcPanelPreferences>;
    return {
      isOpen: typeof parsed.isOpen === 'boolean' ? parsed.isOpen : DEFAULT_CALC_PANEL_PREFS.isOpen,
      interpretMode: isCalcInterpretMode(parsed.interpretMode)
        ? parsed.interpretMode
        : DEFAULT_CALC_PANEL_PREFS.interpretMode,
      visibleMetricIds: sanitizeVisibleMetricIds(parsed.visibleMetricIds),
      alwaysOnTop:
        typeof parsed.alwaysOnTop === 'boolean'
          ? parsed.alwaysOnTop
          : DEFAULT_CALC_PANEL_PREFS.alwaysOnTop,
    };
  } catch {
    return { ...DEFAULT_CALC_PANEL_PREFS, visibleMetricIds: [...DEFAULT_VISIBLE_CALC_METRICS] };
  }
}

export function saveCalcPanelPrefs(prefs: CalcPanelPreferences): void {
  try {
    window.localStorage.setItem(CALC_PANEL_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Silencioso em ambientes sem acesso ao localStorage
  }
}
