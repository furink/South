import type { QueryExecutionResult } from '../../shared/database';
import {
  detectCellValueFormat,
  formatJsonPretty,
  formatXmlPretty,
  formatBinaryHex,
  convertValueToRawText,
} from './cellValueFormatter';

export type TabDiffMatchMode = 'index' | 'key';
export type TabDiffRowStatus = 'same' | 'modified' | 'added' | 'removed';
export type TabDiffCellStatus = 'equal' | 'modified' | 'missing_left' | 'missing_right';

export interface TabDiffCell {
  column: string;
  status: TabDiffCellStatus;
  leftValue: unknown;
  rightValue: unknown;
  typeMismatch: boolean;
}

export interface TabDiffRow {
  /** Posição sequencial estável da linha no resultado da comparação (base 0). */
  diffIndex: number;
  status: TabDiffRowStatus;
  /** Índice original da linha no resultado da esquerda (null quando adicionada). */
  leftRowIndex: number | null;
  /** Índice original da linha no resultado da direita (null quando removida). */
  rightRowIndex: number | null;
  /** Descrição textual da chave usada no pareamento (quando modo = 'key'). */
  keyDisplay: string | null;
  /** Número de células divergentes nesta linha (modified + missing). */
  changedCellCount: number;
  cells: Record<string, TabDiffCell>;
}

export interface TabDiffSummary {
  totalRows: number;
  sameRowCount: number;
  modifiedRowCount: number;
  addedRowCount: number;
  removedRowCount: number;
  divergentRowCount: number;
  divergentCellCount: number;
  duplicateKeyCountLeft: number;
  duplicateKeyCountRight: number;
  truncatedLeft: boolean;
  truncatedRight: boolean;
}

export interface TabDiffResult {
  matchMode: TabDiffMatchMode;
  keyColumns: string[];
  allColumns: string[];
  commonColumns: string[];
  onlyLeftColumns: string[];
  onlyRightColumns: string[];
  rows: TabDiffRow[];
  summary: TabDiffSummary;
}

export interface ComputeTabDiffOptions {
  matchMode?: TabDiffMatchMode;
  keyColumns?: readonly string[];
  maxRowsPerSide?: number;
  ignoreTypeMismatch?: boolean;
  /**
   * Quando verdadeiro, diferenças apenas em colunas que existem somente em um dos lados
   * não marcam a linha como modificada (a coluna continua listada como divergente no cabeçalho).
   */
  compareOnlyCommonColumns?: boolean;
}

export const DEFAULT_TAB_DIFF_MAX_ROWS = 2000;

function canonicalizeObject(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'bigint') return `bigint:${value.toString()}`;
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return 'number:NaN';
    return `number:${Object.is(value, -0) ? '0' : String(value)}`;
  }
  if (typeof value === 'boolean') return `bool:${value ? '1' : '0'}`;
  if (typeof value === 'string') return `str:${value}`;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? 'date:Invalid' : `date:${value.toISOString()}`;
  }
  if (value instanceof Uint8Array) {
    return `bytes:${Array.from(value, (b) => b.toString(16).padStart(2, '0')).join('')}`;
  }
  if (Array.isArray(value)) {
    return `arr:[${value.map((item) => canonicalizeObject(item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    const pairs = keys.map((k) => `${JSON.stringify(k)}:${canonicalizeObject(record[k])}`);
    return `obj:{${pairs.join(',')}}`;
  }
  return `other:${String(value)}`;
}

function getValueTypeTag(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (value instanceof Date) return 'date';
  if (value instanceof Uint8Array) return 'bytes';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function normalizeLooseString(value: unknown): string {
  if (value === null || value === undefined) return '__null__';
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return 'NaN';
    return Object.is(value, -0) ? '0' : String(value);
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
  }
  if (value instanceof Uint8Array) {
    return Array.from(value, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  if (typeof value === 'object') {
    return canonicalizeObject(value);
  }
  return String(value);
}

export function areValuesEqualForTabDiff(
  left: unknown,
  right: unknown,
  ignoreTypeMismatch = false,
): { equal: boolean; typeMismatch: boolean } {
  const leftIsNull = left === null || left === undefined;
  const rightIsNull = right === null || right === undefined;
  if (leftIsNull && rightIsNull) {
    return { equal: true, typeMismatch: false };
  }
  if (leftIsNull !== rightIsNull) {
    return { equal: false, typeMismatch: false };
  }

  const leftTag = getValueTypeTag(left);
  const rightTag = getValueTypeTag(right);
  const typeMismatch = leftTag !== rightTag;

  if (ignoreTypeMismatch) {
    const equal = normalizeLooseString(left) === normalizeLooseString(right);
    return { equal, typeMismatch: equal ? typeMismatch : typeMismatch };
  }

  if (Object.is(left, right)) {
    return { equal: true, typeMismatch: false };
  }
  if (canonicalizeObject(left) === canonicalizeObject(right)) {
    return { equal: true, typeMismatch: false };
  }
  return { equal: false, typeMismatch };
}

function buildCompositeKey(
  row: Record<string, unknown>,
  keyColumns: readonly string[],
  ignoreTypeMismatch: boolean,
): { key: string; display: string } {
  const encodedParts: string[] = [];
  const displayParts: string[] = [];

  for (const col of keyColumns) {
    const val = row[col];
    const encoded = ignoreTypeMismatch
      ? JSON.stringify(normalizeLooseString(val))
      : JSON.stringify(canonicalizeObject(val));
    encodedParts.push(encoded);
    displayParts.push(
      val === null || val === undefined
        ? `${col}=NULL`
        : `${col}=${convertValueToRawText(val)}`,
    );
  }

  return {
    key: encodedParts.join('\u001f'),
    display: displayParts.join(' · '),
  };
}

function buildColumnsAnalysis(
  left: QueryExecutionResult | null,
  right: QueryExecutionResult | null,
): {
  allColumns: string[];
  commonColumns: string[];
  onlyLeftColumns: string[];
  onlyRightColumns: string[];
  leftColumnSet: Set<string>;
  rightColumnSet: Set<string>;
} {
  const leftCols = left ? left.columns.map((c) => c.name) : [];
  const rightCols = right ? right.columns.map((c) => c.name) : [];
  const leftColumnSet = new Set(leftCols);
  const rightColumnSet = new Set(rightCols);

  const allColumns: string[] = [];
  const commonColumns: string[] = [];
  const onlyLeftColumns: string[] = [];
  const onlyRightColumns: string[] = [];

  for (const col of leftCols) {
    allColumns.push(col);
    if (rightColumnSet.has(col)) {
      commonColumns.push(col);
    } else {
      onlyLeftColumns.push(col);
    }
  }
  for (const col of rightCols) {
    if (!leftColumnSet.has(col)) {
      allColumns.push(col);
      onlyRightColumns.push(col);
    }
  }

  return {
    allColumns,
    commonColumns,
    onlyLeftColumns,
    onlyRightColumns,
    leftColumnSet,
    rightColumnSet,
  };
}

function comparePairedRowCells(
  allColumns: readonly string[],
  leftColumnSet: ReadonlySet<string>,
  rightColumnSet: ReadonlySet<string>,
  leftRow: Record<string, unknown> | null,
  rightRow: Record<string, unknown> | null,
  ignoreTypeMismatch: boolean,
  compareOnlyCommonColumns: boolean,
): { cells: Record<string, TabDiffCell>; changedCellCount: number } {
  const cells: Record<string, TabDiffCell> = {};
  let changedCellCount = 0;

  for (const col of allColumns) {
    const inLeft = leftColumnSet.has(col);
    const inRight = rightColumnSet.has(col);
    const leftValue = leftRow && inLeft ? leftRow[col] : undefined;
    const rightValue = rightRow && inRight ? rightRow[col] : undefined;

    if (leftRow && !rightRow) {
      cells[col] = {
        column: col,
        status: inLeft ? 'missing_right' : 'equal',
        leftValue,
        rightValue: undefined,
        typeMismatch: false,
      };
      continue;
    }

    if (!leftRow && rightRow) {
      cells[col] = {
        column: col,
        status: inRight ? 'missing_left' : 'equal',
        leftValue: undefined,
        rightValue,
        typeMismatch: false,
      };
      continue;
    }

    if (!inLeft && inRight) {
      const isDiff = !compareOnlyCommonColumns;
      cells[col] = {
        column: col,
        status: 'missing_left',
        leftValue: undefined,
        rightValue,
        typeMismatch: false,
      };
      if (isDiff) changedCellCount += 1;
      continue;
    }

    if (inLeft && !inRight) {
      const isDiff = !compareOnlyCommonColumns;
      cells[col] = {
        column: col,
        status: 'missing_right',
        leftValue,
        rightValue: undefined,
        typeMismatch: false,
      };
      if (isDiff) changedCellCount += 1;
      continue;
    }

    const { equal, typeMismatch } = areValuesEqualForTabDiff(
      leftValue,
      rightValue,
      ignoreTypeMismatch,
    );
    cells[col] = {
      column: col,
      status: equal ? 'equal' : 'modified',
      leftValue,
      rightValue,
      typeMismatch,
    };
    if (!equal) changedCellCount += 1;
  }

  return { cells, changedCellCount };
}

/**
 * Compara dois resultados tabulares de abas distintas inteiramente em memória.
 * Suporta pareamento por índice de linha ou por uma ou mais colunas-chave comuns.
 */
export function computeResultsTabDiff(
  left: QueryExecutionResult | null,
  right: QueryExecutionResult | null,
  options: ComputeTabDiffOptions = {},
): TabDiffResult {
  const maxRowsPerSide = options.maxRowsPerSide ?? DEFAULT_TAB_DIFF_MAX_ROWS;
  const ignoreTypeMismatch = options.ignoreTypeMismatch ?? false;
  const compareOnlyCommonColumns = options.compareOnlyCommonColumns ?? false;

  const {
    allColumns,
    commonColumns,
    onlyLeftColumns,
    onlyRightColumns,
    leftColumnSet,
    rightColumnSet,
  } = buildColumnsAnalysis(left, right);

  const validKeyColumns = (options.keyColumns ?? []).filter(
    (col) => leftColumnSet.has(col) && rightColumnSet.has(col),
  );
  const matchMode: TabDiffMatchMode =
    options.matchMode === 'key' && validKeyColumns.length > 0 ? 'key' : 'index';

  const leftRowsFull = left?.rows ?? [];
  const rightRowsFull = right?.rows ?? [];
  const truncatedLeft = leftRowsFull.length > maxRowsPerSide;
  const truncatedRight = rightRowsFull.length > maxRowsPerSide;
  const leftRows = truncatedLeft ? leftRowsFull.slice(0, maxRowsPerSide) : leftRowsFull;
  const rightRows = truncatedRight ? rightRowsFull.slice(0, maxRowsPerSide) : rightRowsFull;

  const rows: TabDiffRow[] = [];
  let sameRowCount = 0;
  let modifiedRowCount = 0;
  let addedRowCount = 0;
  let removedRowCount = 0;
  let divergentCellCount = 0;
  let duplicateKeyCountLeft = 0;
  let duplicateKeyCountRight = 0;

  if (matchMode === 'index') {
    const total = Math.max(leftRows.length, rightRows.length);
    for (let i = 0; i < total; i += 1) {
      const leftRow = i < leftRows.length ? leftRows[i] : null;
      const rightRow = i < rightRows.length ? rightRows[i] : null;

      const { cells, changedCellCount } = comparePairedRowCells(
        allColumns,
        leftColumnSet,
        rightColumnSet,
        leftRow,
        rightRow,
        ignoreTypeMismatch,
        compareOnlyCommonColumns,
      );

      let status: TabDiffRowStatus;
      if (leftRow && !rightRow) {
        status = 'removed';
        removedRowCount += 1;
      } else if (!leftRow && rightRow) {
        status = 'added';
        addedRowCount += 1;
      } else if (changedCellCount > 0) {
        status = 'modified';
        modifiedRowCount += 1;
        divergentCellCount += changedCellCount;
      } else {
        status = 'same';
        sameRowCount += 1;
      }

      rows.push({
        diffIndex: i,
        status,
        leftRowIndex: leftRow ? i : null,
        rightRowIndex: rightRow ? i : null,
        keyDisplay: null,
        changedCellCount,
        cells,
      });
    }
  } else {
    const leftBuckets = new Map<string, { display: string; indices: number[] }>();
    const rightBuckets = new Map<string, { display: string; indices: number[] }>();
    const orderedKeys: string[] = [];
    const seenKeys = new Set<string>();

    for (let i = 0; i < leftRows.length; i += 1) {
      const { key, display } = buildCompositeKey(
        leftRows[i],
        validKeyColumns,
        ignoreTypeMismatch,
      );
      let bucket = leftBuckets.get(key);
      if (!bucket) {
        bucket = { display, indices: [] };
        leftBuckets.set(key, bucket);
      } else {
        duplicateKeyCountLeft += 1;
      }
      bucket.indices.push(i);
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        orderedKeys.push(key);
      }
    }

    for (let i = 0; i < rightRows.length; i += 1) {
      const { key, display } = buildCompositeKey(
        rightRows[i],
        validKeyColumns,
        ignoreTypeMismatch,
      );
      let bucket = rightBuckets.get(key);
      if (!bucket) {
        bucket = { display, indices: [] };
        rightBuckets.set(key, bucket);
      } else {
        duplicateKeyCountRight += 1;
      }
      bucket.indices.push(i);
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        orderedKeys.push(key);
      }
    }

    let diffIndex = 0;
    for (const key of orderedKeys) {
      const leftBucket = leftBuckets.get(key);
      const rightBucket = rightBuckets.get(key);
      const leftIndices = leftBucket?.indices ?? [];
      const rightIndices = rightBucket?.indices ?? [];
      const display = leftBucket?.display ?? rightBucket?.display ?? '';
      const pairCount = Math.max(leftIndices.length, rightIndices.length);

      for (let p = 0; p < pairCount; p += 1) {
        const leftRowIndex = p < leftIndices.length ? leftIndices[p] : null;
        const rightRowIndex = p < rightIndices.length ? rightIndices[p] : null;
        const leftRow = leftRowIndex !== null ? leftRows[leftRowIndex] : null;
        const rightRow = rightRowIndex !== null ? rightRows[rightRowIndex] : null;

        const { cells, changedCellCount } = comparePairedRowCells(
          allColumns,
          leftColumnSet,
          rightColumnSet,
          leftRow,
          rightRow,
          ignoreTypeMismatch,
          compareOnlyCommonColumns,
        );

        let status: TabDiffRowStatus;
        if (leftRow && !rightRow) {
          status = 'removed';
          removedRowCount += 1;
        } else if (!leftRow && rightRow) {
          status = 'added';
          addedRowCount += 1;
        } else if (changedCellCount > 0) {
          status = 'modified';
          modifiedRowCount += 1;
          divergentCellCount += changedCellCount;
        } else {
          status = 'same';
          sameRowCount += 1;
        }

        const keyDisplay =
          pairCount > 1 ? `${display} (#${p + 1})` : display;

        rows.push({
          diffIndex,
          status,
          leftRowIndex,
          rightRowIndex,
          keyDisplay,
          changedCellCount,
          cells,
        });
        diffIndex += 1;
      }
    }
  }

  return {
    matchMode,
    keyColumns: matchMode === 'key' ? validKeyColumns : [],
    allColumns,
    commonColumns,
    onlyLeftColumns,
    onlyRightColumns,
    rows,
    summary: {
      totalRows: rows.length,
      sameRowCount,
      modifiedRowCount,
      addedRowCount,
      removedRowCount,
      divergentRowCount: modifiedRowCount + addedRowCount + removedRowCount,
      divergentCellCount,
      duplicateKeyCountLeft,
      duplicateKeyCountRight,
      truncatedLeft,
      truncatedRight,
    },
  };
}

/**
 * Formata um valor para exibição compacta dentro da célula da tabela de diff.
 */
export function formatDiffTableCellValue(value: unknown): {
  text: string;
  isNull: boolean;
  isEmptyString: boolean;
} {
  if (value === null || value === undefined) {
    return { text: 'NULL', isNull: true, isEmptyString: false };
  }
  if (value === '') {
    return { text: '""', isNull: false, isEmptyString: true };
  }
  if (typeof value === 'boolean') {
    return { text: value ? 'Verdadeiro' : 'Falso', isNull: false, isEmptyString: false };
  }
  if (value instanceof Date) {
    return {
      text: Number.isNaN(value.getTime()) ? 'Data inválida' : value.toISOString(),
      isNull: false,
      isEmptyString: false,
    };
  }
  if (typeof value === 'object') {
    try {
      return { text: JSON.stringify(value), isNull: false, isEmptyString: false };
    } catch {
      return { text: String(value), isNull: false, isEmptyString: false };
    }
  }
  return { text: String(value), isNull: false, isEmptyString: false };
}

/**
 * Indica se o valor é longo ou estruturado (JSON, XML, HTML ou binário),
 * justificando inspeção detalhada lado a lado com formatadores do Painel de Valor.
 */
export function isInspectableDiffValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'object') return true;
  if (typeof value !== 'string') return false;
  if (value.length > 60 || value.includes('\n')) return true;
  const format = detectCellValueFormat(value);
  return format === 'json' || format === 'xml' || format === 'html' || format === 'binary';
}

/**
 * Formata um valor para inspeção detalhada reaproveitando os utilitários do Painel de Valor.
 */
export function formatInspectableDiffValue(value: unknown): {
  format: ReturnType<typeof detectCellValueFormat>;
  text: string;
} {
  const format = detectCellValueFormat(value);
  if (format === 'null') {
    return { format, text: 'NULL' };
  }
  if (format === 'json') {
    return { format, text: formatJsonPretty(value) };
  }
  if (format === 'xml') {
    return { format, text: formatXmlPretty(convertValueToRawText(value)) };
  }
  if (format === 'binary') {
    return { format, text: formatBinaryHex(value).text };
  }
  return { format, text: convertValueToRawText(value) };
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r;]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

const ROW_STATUS_LABELS: Record<TabDiffRowStatus, string> = {
  same: 'Igual',
  modified: 'Modificada',
  added: 'Adicionada',
  removed: 'Removida',
};

export interface DiffExportOptions {
  leftLabel: string;
  rightLabel: string;
  onlyDifferences?: boolean;
}

export function buildDiffSummaryCsv(
  diff: TabDiffResult,
  options: DiffExportOptions,
): string {
  const onlyDiff = options.onlyDifferences ?? true;
  const targetRows = onlyDiff ? diff.rows.filter((r) => r.status !== 'same') : diff.rows;

  const header = [
    'Status',
    'Chave / Índice',
    `Linha (${options.leftLabel})`,
    `Linha (${options.rightLabel})`,
    'Coluna',
    `Valor (${options.leftLabel})`,
    `Valor (${options.rightLabel})`,
  ];

  const lines: string[] = [header.map(escapeCsvCell).join(',')];

  for (const row of targetRows) {
    const keyOrIndex =
      row.keyDisplay ?? `#${(row.leftRowIndex ?? row.rightRowIndex ?? row.diffIndex) + 1}`;
    const leftIdx = row.leftRowIndex !== null ? String(row.leftRowIndex + 1) : '';
    const rightIdx = row.rightRowIndex !== null ? String(row.rightRowIndex + 1) : '';

    if (row.status === 'added' || row.status === 'removed') {
      lines.push(
        [
          ROW_STATUS_LABELS[row.status],
          keyOrIndex,
          leftIdx,
          rightIdx,
          '(linha inteira)',
          row.status === 'removed' ? 'Presente' : '',
          row.status === 'added' ? 'Presente' : '',
        ]
          .map(escapeCsvCell)
          .join(','),
      );
      continue;
    }

    const columnsToEmit = onlyDiff
      ? diff.allColumns.filter((col) => row.cells[col]?.status !== 'equal')
      : diff.allColumns;

    for (const col of columnsToEmit) {
      const cell = row.cells[col];
      if (!cell) continue;
      lines.push(
        [
          ROW_STATUS_LABELS[row.status],
          keyOrIndex,
          leftIdx,
          rightIdx,
          col,
          cell.status === 'missing_left'
            ? '(coluna ausente)'
            : formatDiffTableCellValue(cell.leftValue).text,
          cell.status === 'missing_right'
            ? '(coluna ausente)'
            : formatDiffTableCellValue(cell.rightValue).text,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
  }

  return lines.join('\n');
}

function escapeMarkdownPipe(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function buildDiffSummaryMarkdown(
  diff: TabDiffResult,
  options: DiffExportOptions,
): string {
  const onlyDiff = options.onlyDifferences ?? true;
  const targetRows = onlyDiff ? diff.rows.filter((r) => r.status !== 'same') : diff.rows;

  const lines: string[] = [
    '# Resumo de Comparação de Resultados',
    '',
    `- **Lado A (Base):** ${options.leftLabel}`,
    `- **Lado B (Comparado):** ${options.rightLabel}`,
    `- **Pareamento:** ${
      diff.matchMode === 'key'
        ? `Por chave (${diff.keyColumns.join(', ')})`
        : 'Por índice de linha'
    }`,
    `- **Total de linhas:** ${diff.summary.totalRows}`,
    `- **Iguais:** ${diff.summary.sameRowCount}`,
    `- **Modificadas:** ${diff.summary.modifiedRowCount}`,
    `- **Adicionadas (B):** ${diff.summary.addedRowCount}`,
    `- **Removidas (A):** ${diff.summary.removedRowCount}`,
    `- **Células divergentes:** ${diff.summary.divergentCellCount}`,
    '',
  ];

  if (diff.onlyLeftColumns.length > 0 || diff.onlyRightColumns.length > 0) {
    lines.push('## Diferenças de Colunas');
    if (diff.onlyLeftColumns.length > 0) {
      lines.push(`- Apenas em A: ${diff.onlyLeftColumns.join(', ')}`);
    }
    if (diff.onlyRightColumns.length > 0) {
      lines.push(`- Apenas em B: ${diff.onlyRightColumns.join(', ')}`);
    }
    lines.push('');
  }

  if (targetRows.length === 0) {
    lines.push('Nenhuma divergência encontrada.');
    return lines.join('\n');
  }

  lines.push('| Status | Chave / Linha | Coluna | Lado A | Lado B |');
  lines.push('|---|---|---|---|---|');

  for (const row of targetRows) {
    const keyOrIndex =
      row.keyDisplay ?? `#${(row.leftRowIndex ?? row.rightRowIndex ?? row.diffIndex) + 1}`;
    if (row.status === 'added' || row.status === 'removed') {
      lines.push(
        `| ${ROW_STATUS_LABELS[row.status]} | ${escapeMarkdownPipe(keyOrIndex)} | *(linha inteira)* | ${
          row.status === 'removed' ? 'Presente' : '—'
        } | ${row.status === 'added' ? 'Presente' : '—'} |`,
      );
      continue;
    }

    const columnsToEmit = onlyDiff
      ? diff.allColumns.filter((col) => row.cells[col]?.status !== 'equal')
      : diff.allColumns;

    for (const col of columnsToEmit) {
      const cell = row.cells[col];
      if (!cell) continue;
      const leftText =
        cell.status === 'missing_left'
          ? '*(ausente)*'
          : formatDiffTableCellValue(cell.leftValue).text;
      const rightText =
        cell.status === 'missing_right'
          ? '*(ausente)*'
          : formatDiffTableCellValue(cell.rightValue).text;
      lines.push(
        `| ${ROW_STATUS_LABELS[row.status]} | ${escapeMarkdownPipe(keyOrIndex)} | ${escapeMarkdownPipe(
          col,
        )} | ${escapeMarkdownPipe(leftText)} | ${escapeMarkdownPipe(rightText)} |`,
      );
    }
  }

  return lines.join('\n');
}
