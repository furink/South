import { describe, expect, it } from 'vitest';
import type { QueryExecutionResult } from '../src/shared/database';
import {
  areValuesEqualForTabDiff,
  buildDiffSummaryCsv,
  buildDiffSummaryMarkdown,
  computeResultsTabDiff,
  formatInspectableDiffValue,
  isInspectableDiffValue,
} from '../src/renderer/utils/resultsTabDiff';

function makeResult(
  columns: string[],
  rows: Array<Record<string, unknown>>,
): QueryExecutionResult {
  return {
    columns: columns.map((name) => ({ name, dataType: 'text' })),
    rows,
    rowCount: rows.length,
    executionTimeMs: 12,
    truncated: false,
  };
}

describe('resultsTabDiff', () => {
  it('compara resultados idênticos por índice sem divergências', () => {
    const left = makeResult(['id', 'nome'], [
      { id: 1, nome: 'Alice' },
      { id: 2, nome: 'Bob' },
    ]);
    const right = makeResult(['id', 'nome'], [
      { id: 1, nome: 'Alice' },
      { id: 2, nome: 'Bob' },
    ]);

    const diff = computeResultsTabDiff(left, right);
    expect(diff.matchMode).toBe('index');
    expect(diff.summary.totalRows).toBe(2);
    expect(diff.summary.sameRowCount).toBe(2);
    expect(diff.summary.modifiedRowCount).toBe(0);
    expect(diff.summary.addedRowCount).toBe(0);
    expect(diff.summary.removedRowCount).toBe(0);
    expect(diff.summary.divergentCellCount).toBe(0);
  });

  it('detecta linhas modificadas, adicionadas e removidas por índice', () => {
    const left = makeResult(['id', 'valor'], [
      { id: 1, valor: 10 },
      { id: 2, valor: 20 },
      { id: 3, valor: 30 },
    ]);
    const right = makeResult(['id', 'valor'], [
      { id: 1, valor: 10 },
      { id: 2, valor: 99 },
    ]);

    const diff = computeResultsTabDiff(left, right);
    expect(diff.summary.sameRowCount).toBe(1);
    expect(diff.summary.modifiedRowCount).toBe(1);
    expect(diff.summary.removedRowCount).toBe(1);
    expect(diff.summary.addedRowCount).toBe(0);
    expect(diff.summary.divergentCellCount).toBe(1);
    expect(diff.rows[1].status).toBe('modified');
    expect(diff.rows[1].cells.valor.status).toBe('modified');
    expect(diff.rows[2].status).toBe('removed');

    const diffReverse = computeResultsTabDiff(right, left);
    expect(diffReverse.summary.addedRowCount).toBe(1);
    expect(diffReverse.rows[2].status).toBe('added');
  });

  it('pareia corretamente por chave única mesmo com linhas em ordem diferente', () => {
    const left = makeResult(['id', 'nome'], [
      { id: 2, nome: 'Bob' },
      { id: 1, nome: 'Alice' },
      { id: 3, nome: 'Carol' },
    ]);
    const right = makeResult(['id', 'nome'], [
      { id: 1, nome: 'Alice' },
      { id: 2, nome: 'Bob Silva' },
      { id: 4, nome: 'Dan' },
    ]);

    const diff = computeResultsTabDiff(left, right, {
      matchMode: 'key',
      keyColumns: ['id'],
    });

    expect(diff.matchMode).toBe('key');
    expect(diff.keyColumns).toEqual(['id']);
    expect(diff.summary.sameRowCount).toBe(1);
    expect(diff.summary.modifiedRowCount).toBe(1);
    expect(diff.summary.removedRowCount).toBe(1);
    expect(diff.summary.addedRowCount).toBe(1);

    const modified = diff.rows.find((r) => r.status === 'modified');
    expect(modified?.keyDisplay).toBe('id=2');
    expect(modified?.cells.nome.leftValue).toBe('Bob');
    expect(modified?.cells.nome.rightValue).toBe('Bob Silva');
  });

  it('pareia corretamente por chave composta e evita colisão de separadores', () => {
    const left = makeResult(['empresa', 'protocolo', 'status'], [
      { empresa: 'A|B', protocolo: 'C', status: 'OK' },
      { empresa: 'A', protocolo: 'B|C', status: 'PENDENTE' },
    ]);
    const right = makeResult(['empresa', 'protocolo', 'status'], [
      { empresa: 'A', protocolo: 'B|C', status: 'PENDENTE' },
      { empresa: 'A|B', protocolo: 'C', status: 'ERRO' },
    ]);

    const diff = computeResultsTabDiff(left, right, {
      matchMode: 'key',
      keyColumns: ['empresa', 'protocolo'],
    });

    expect(diff.summary.sameRowCount).toBe(1);
    expect(diff.summary.modifiedRowCount).toBe(1);
    expect(diff.summary.addedRowCount).toBe(0);
    expect(diff.summary.removedRowCount).toBe(0);
    expect(diff.rows.find((r) => r.status === 'modified')?.keyDisplay).toBe(
      'empresa=A|B · protocolo=C',
    );
  });

  it('contabiliza chaves duplicadas e pareia por ordem de ocorrência', () => {
    const left = makeResult(['grupo', 'valor'], [
      { grupo: 'X', valor: 1 },
      { grupo: 'X', valor: 2 },
    ]);
    const right = makeResult(['grupo', 'valor'], [
      { grupo: 'X', valor: 1 },
      { grupo: 'X', valor: 3 },
      { grupo: 'X', valor: 4 },
    ]);

    const diff = computeResultsTabDiff(left, right, {
      matchMode: 'key',
      keyColumns: ['grupo'],
    });

    expect(diff.summary.duplicateKeyCountLeft).toBe(1);
    expect(diff.summary.duplicateKeyCountRight).toBe(2);
    expect(diff.summary.sameRowCount).toBe(1);
    expect(diff.summary.modifiedRowCount).toBe(1);
    expect(diff.summary.addedRowCount).toBe(1);
  });

  it('trata tipos variados, nulos, undefined, datas, objetos e ignoreTypeMismatch', () => {
    expect(areValuesEqualForTabDiff(null, undefined)).toEqual({
      equal: true,
      typeMismatch: false,
    });
    expect(areValuesEqualForTabDiff(1, '1', false)).toEqual({
      equal: false,
      typeMismatch: true,
    });
    expect(areValuesEqualForTabDiff(1, '1', true)).toEqual({
      equal: true,
      typeMismatch: true,
    });
    expect(
      areValuesEqualForTabDiff(
        new Date('2026-01-01T00:00:00.000Z'),
        new Date('2026-01-01T00:00:00.000Z'),
      ).equal,
    ).toBe(true);
    expect(areValuesEqualForTabDiff({ a: 1, b: 2 }, { b: 2, a: 1 }).equal).toBe(true);
    expect(areValuesEqualForTabDiff('', null).equal).toBe(false);
    expect(areValuesEqualForTabDiff(NaN, NaN).equal).toBe(true);
  });

  it('identifica colunas ausentes e respeita compareOnlyCommonColumns', () => {
    const left = makeResult(['id', 'nome', 'antiga'], [{ id: 1, nome: 'Ana', antiga: 'x' }]);
    const right = makeResult(['id', 'nome', 'nova'], [{ id: 1, nome: 'Ana', nova: 'y' }]);

    const strictDiff = computeResultsTabDiff(left, right);
    expect(strictDiff.commonColumns).toEqual(['id', 'nome']);
    expect(strictDiff.onlyLeftColumns).toEqual(['antiga']);
    expect(strictDiff.onlyRightColumns).toEqual(['nova']);
    expect(strictDiff.rows[0].status).toBe('modified');
    expect(strictDiff.rows[0].cells.antiga.status).toBe('missing_right');
    expect(strictDiff.rows[0].cells.nova.status).toBe('missing_left');

    const commonOnly = computeResultsTabDiff(left, right, {
      compareOnlyCommonColumns: true,
    });
    expect(commonOnly.rows[0].status).toBe('same');
    expect(commonOnly.summary.divergentRowCount).toBe(0);
  });

  it('reaproveita formatadores do Painel de Valor para campos longos/estruturados', () => {
    expect(isInspectableDiffValue('curto')).toBe(false);
    expect(isInspectableDiffValue('{"a":1,"b":2}')).toBe(true);
    expect(isInspectableDiffValue('x'.repeat(80))).toBe(true);

    const formattedJson = formatInspectableDiffValue('{"a":1}');
    expect(formattedJson.format).toBe('json');
    expect(formattedJson.text).toContain('\n  "a": 1\n');
  });

  it('exporta resumo de divergências em CSV e Markdown', () => {
    const left = makeResult(['id', 'nome'], [{ id: 1, nome: 'Alice' }]);
    const right = makeResult(['id', 'nome'], [{ id: 1, nome: 'Alicia' }]);
    const diff = computeResultsTabDiff(left, right, { matchMode: 'key', keyColumns: ['id'] });

    const csv = buildDiffSummaryCsv(diff, { leftLabel: 'Aba 1', rightLabel: 'Aba 2' });
    expect(csv).toContain('Modificada');
    expect(csv).toContain('Alice');
    expect(csv).toContain('Alicia');

    const md = buildDiffSummaryMarkdown(diff, { leftLabel: 'Aba 1', rightLabel: 'Aba 2' });
    expect(md).toContain('# Resumo de Comparação de Resultados');
    expect(md).toContain('**Pareamento:** Por chave (id)');
    expect(md).toContain('Alicia');
  });
});
