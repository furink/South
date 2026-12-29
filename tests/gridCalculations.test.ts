import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CALC_PANEL_PREFS_STORAGE_KEY,
  DEFAULT_VISIBLE_CALC_METRICS,
  calculateGridMetrics,
  detectCalcDataKind,
  loadCalcPanelPrefs,
  parseCalcDate,
  parseCalcNumber,
  sanitizeVisibleMetricIds,
  saveCalcPanelPrefs,
} from '../src/renderer/utils/gridCalculations';
import { toggleVisibleMetricId } from '../src/renderer/components/ResultsAuxPanel';

function findMetric(metrics: ReturnType<typeof calculateGridMetrics>['metrics'], id: string) {
  return metrics.find((item) => item.id === id);
}

describe('gridCalculations — parsers', () => {
  it('converte números finitos, bigints e strings EN/pt-BR corretamente', () => {
    expect(parseCalcNumber(42)).toBe(42);
    expect(parseCalcNumber(-15.75)).toBe(-15.75);
    expect(parseCalcNumber(BigInt(123))).toBe(123);
    expect(parseCalcNumber('1234.56')).toBe(1234.56);
    expect(parseCalcNumber('1.234,56')).toBe(1234.56);
    expect(parseCalcNumber('1,234.56')).toBe(1234.56);
    expect(parseCalcNumber('-42,5')).toBe(-42.5);
    expect(parseCalcNumber(' 1e3 ')).toBe(1000);
  });

  it('rejeita valores não numéricos, infinitos, NaN e booleanos', () => {
    expect(parseCalcNumber(NaN)).toBeNull();
    expect(parseCalcNumber(Infinity)).toBeNull();
    expect(parseCalcNumber(true)).toBeNull();
    expect(parseCalcNumber('')).toBeNull();
    expect(parseCalcNumber('   ')).toBeNull();
    expect(parseCalcNumber('abc')).toBeNull();
    expect(parseCalcNumber('2026-12-29')).toBeNull();
  });

  it('converte datas ISO, SQL e formato brasileiro sem confundir números puros', () => {
    const d1 = parseCalcDate('2026-12-29');
    const d2 = parseCalcDate('29/12/2026');
    const d3 = parseCalcDate('29-12-2026 14:30:15');
    const d4 = parseCalcDate(new Date(2026, 11, 29, 10, 0, 0));

    expect(d1).not.toBeNull();
    expect(d1).toBe(d2);
    expect(d3).not.toBeNull();
    expect(d4).not.toBeNull();
    expect(parseCalcDate('2026-02-31')).toBeNull();
    expect(parseCalcDate('2026')).toBeNull();
    expect(parseCalcDate('12345')).toBeNull();
    expect(parseCalcDate('texto comum')).toBeNull();
  });
});

describe('gridCalculations — detectCalcDataKind', () => {
  it('classifica conjuntos vazios, numéricos, datas, textos e mistos', () => {
    expect(detectCalcDataKind([])).toBe('empty');
    expect(detectCalcDataKind([null, undefined])).toBe('empty');
    expect(detectCalcDataKind([1, 2, '3.5', null])).toBe('numeric');
    expect(detectCalcDataKind(['2026-01-01', '2026-01-02'])).toBe('datetime');
    expect(detectCalcDataKind(['alpha', 'beta'])).toBe('text');
    expect(detectCalcDataKind([10, 'abc'])).toBe('mixed');
    expect(detectCalcDataKind([10, '2026-01-01'])).toBe('mixed');
  });
});

describe('gridCalculations — calculateGridMetrics', () => {
  it('retorna resumo vazio quando não há células selecionadas ou só nulos', () => {
    const empty = calculateGridMetrics([]);
    expect(empty.effectiveKind).toBe('empty');
    expect(findMetric(empty.metrics, 'count')?.copyValue).toBe('0');
    expect(findMetric(empty.metrics, 'nulls')?.copyValue).toBe('0');
    expect(findMetric(empty.metrics, 'sum')).toBeUndefined();

    const onlyNulls = calculateGridMetrics([null, undefined]);
    expect(onlyNulls.effectiveKind).toBe('empty');
    expect(findMetric(onlyNulls.metrics, 'count')?.copyValue).toBe('2');
    expect(findMetric(onlyNulls.metrics, 'nulls')?.copyValue).toBe('2');
    expect(findMetric(onlyNulls.metrics, 'distinct')?.copyValue).toBe('0');
  });

  it('calcula todas as 9 métricas para inteiros e decimais com mediana par e moda', () => {
    const result = calculateGridMetrics([10, 20, 20, 30, null, 40]);
    expect(result.dataKind).toBe('numeric');
    expect(result.effectiveKind).toBe('numeric');
    expect(result.cellCount).toBe(6);
    expect(result.nonNullCount).toBe(5);
    expect(result.nullCount).toBe(1);

    expect(findMetric(result.metrics, 'count')?.copyValue).toBe('6');
    expect(findMetric(result.metrics, 'distinct')?.copyValue).toBe('4');
    expect(findMetric(result.metrics, 'sum')?.copyValue).toBe('120');
    expect(findMetric(result.metrics, 'avg')?.copyValue).toBe('24');
    expect(findMetric(result.metrics, 'min')?.copyValue).toBe('10');
    expect(findMetric(result.metrics, 'max')?.copyValue).toBe('40');
    expect(findMetric(result.metrics, 'median')?.copyValue).toBe('20');
    expect(findMetric(result.metrics, 'mode')?.copyValue).toBe('20');
    expect(findMetric(result.metrics, 'nulls')?.copyValue).toBe('1');

    // Mediana par + decimais + strings numéricas pt-BR
    const even = calculateGridMetrics(['1,5', '2,5', '3,5', '4,5']);
    expect(even.effectiveKind).toBe('numeric');
    expect(findMetric(even.metrics, 'sum')?.copyValue).toBe('12');
    expect(findMetric(even.metrics, 'avg')?.copyValue).toBe('3');
    expect(findMetric(even.metrics, 'median')?.copyValue).toBe('3');
    expect(findMetric(even.metrics, 'mode')?.value).toBe('—');
  });

  it('trata empate de moda e limite de exibição acima de 3 valores', () => {
    const tie = calculateGridMetrics([1, 1, 2, 2, 3]);
    expect(findMetric(tie.metrics, 'mode')?.copyValue).toBe('1, 2');

    const manyModes = calculateGridMetrics([1, 1, 2, 2, 3, 3, 4, 4]);
    expect(findMetric(manyModes.metrics, 'mode')?.value).toBe('1, 2, 3 (+1)');
    expect(findMetric(manyModes.metrics, 'mode')?.copyValue).toBe('1, 2, 3, 4');
  });

  it('calcula métricas cronológicas para datas e horários sem Soma/Média', () => {
    const result = calculateGridMetrics([
      '2026-01-10',
      '2026-01-05',
      '2026-01-10',
      '2026-01-20',
      null,
    ]);
    expect(result.effectiveKind).toBe('datetime');
    expect(findMetric(result.metrics, 'sum')).toBeUndefined();
    expect(findMetric(result.metrics, 'avg')).toBeUndefined();
    expect(findMetric(result.metrics, 'count')?.copyValue).toBe('5');
    expect(findMetric(result.metrics, 'nulls')?.copyValue).toBe('1');
    expect(findMetric(result.metrics, 'distinct')?.copyValue).toBe('3');
    expect(findMetric(result.metrics, 'min')?.value).toBe('05/01/2026');
    expect(findMetric(result.metrics, 'max')?.value).toBe('20/01/2026');
    expect(findMetric(result.metrics, 'mode')?.value).toBe('10/01/2026');

    const withTime = calculateGridMetrics([
      '2026-05-01 08:00:00',
      '2026-05-01 12:30:00',
      '2026-05-01 18:00:00',
    ]);
    expect(findMetric(withTime.metrics, 'min')?.value).toBe('01/05/2026 08:00:00');
    expect(findMetric(withTime.metrics, 'median')?.value).toBe('01/05/2026 12:30:00');
    expect(findMetric(withTime.metrics, 'max')?.value).toBe('01/05/2026 18:00:00');
  });

  it('calcula métricas lexicográficas para textos e suporta alternância Num ↔ Txt', () => {
    const textResult = calculateGridMetrics(['banana', 'abacaxi', 'cereja', 'banana']);
    expect(textResult.effectiveKind).toBe('text');
    expect(findMetric(textResult.metrics, 'sum')).toBeUndefined();
    expect(findMetric(textResult.metrics, 'min')?.copyValue).toBe('abacaxi');
    expect(findMetric(textResult.metrics, 'max')?.copyValue).toBe('cereja');
    expect(findMetric(textResult.metrics, 'mode')?.copyValue).toBe('banana');
    expect(findMetric(textResult.metrics, 'distinct')?.copyValue).toBe('3');

    // Forçando interpretação textual sobre números
    const asText = calculateGridMetrics([10, 2, 100], { interpretMode: 'text' });
    expect(asText.dataKind).toBe('numeric');
    expect(asText.effectiveKind).toBe('text');
    expect(findMetric(asText.metrics, 'sum')).toBeUndefined();
    expect(findMetric(asText.metrics, 'min')?.copyValue).toBe('10');

    // Forçando interpretação numérica sobre conjunto misto
    const mixedAsNum = calculateGridMetrics([10, 'N/A', 20, null, '30,5'], {
      interpretMode: 'numeric',
    });
    expect(mixedAsNum.dataKind).toBe('mixed');
    expect(mixedAsNum.effectiveKind).toBe('numeric');
    expect(mixedAsNum.numericEligibleCount).toBe(3);
    expect(findMetric(mixedAsNum.metrics, 'sum')?.copyValue).toBe('60.5');
    expect(findMetric(mixedAsNum.metrics, 'count')?.copyValue).toBe('5');
    expect(findMetric(mixedAsNum.metrics, 'nulls')?.copyValue).toBe('1');
  });
});

describe('gridCalculations — preferências e visibilidade de métricas', () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('persiste e valida preferências do painel de cálculo', () => {
    saveCalcPanelPrefs({
      isOpen: true,
      interpretMode: 'numeric',
      visibleMetricIds: ['count', 'sum', 'avg'],
      alwaysOnTop: false,
    });
    const loaded = loadCalcPanelPrefs();
    expect(loaded).toEqual({
      isOpen: true,
      interpretMode: 'numeric',
      visibleMetricIds: ['count', 'sum', 'avg'],
      alwaysOnTop: false,
    });

    storage.set(CALC_PANEL_PREFS_STORAGE_KEY, JSON.stringify({ visibleMetricIds: ['invalid'] }));
    expect(loadCalcPanelPrefs().visibleMetricIds).toEqual([...DEFAULT_VISIBLE_CALC_METRICS]);
    expect(sanitizeVisibleMetricIds(['sum', 'sum', 'unknown', 'min'])).toEqual(['sum', 'min']);
  });

  it('impede ocultar a última métrica visível ao alternar', () => {
    expect(toggleVisibleMetricId(['sum'], 'sum')).toEqual(['sum']);
    expect(toggleVisibleMetricId(['count', 'sum'], 'sum')).toEqual(['count']);
    expect(toggleVisibleMetricId(['count', 'max'], 'sum')).toEqual(['count', 'sum', 'max']);
  });
});
