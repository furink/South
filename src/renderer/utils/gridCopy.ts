export type GridCopyFormat =
  | 'table'
  | 'table-headers'
  | 'in'
  | 'csv'
  | 'json'
  | 'markdown'
  | 'insert'
  | 'tsv';

export interface GridCopyFormatOption {
  value: GridCopyFormat;
  label: string;
  menuLabel: string;
  description: string;
  structured: boolean;
  separatorAfter?: boolean;
}

export const DEFAULT_GRID_COPY_FORMAT: GridCopyFormat = 'table';

/**
 * Catálogo único de formatos de cópia da Grade de Resultados, compartilhado entre
 * Configurações, store e menu de contexto (IDEIA-067).
 */
export const GRID_COPY_FORMAT_OPTIONS: ReadonlyArray<GridCopyFormatOption> = [
  {
    value: 'table',
    label: 'Tabela (sem cabeçalho)',
    menuLabel: 'Copiar como Tabela',
    description: 'Ideal para colar direto em planilhas preservando células e linhas.',
    structured: false,
  },
  {
    value: 'table-headers',
    label: 'Tabela com cabeçalho',
    menuLabel: 'Tabela com cabeçalho',
    description: 'Inclui os nomes das colunas na primeira linha ao colar em planilhas.',
    structured: true,
    separatorAfter: true,
  },
  {
    value: 'in',
    label: 'Cláusula IN (...)',
    menuLabel: 'Copiar como IN (...)',
    description: 'Gera lista de valores únicos pronta para usar em filtros de consulta.',
    structured: true,
  },
  {
    value: 'csv',
    label: 'CSV',
    menuLabel: 'Copiar como CSV',
    description: 'Valores separados por vírgula com cabeçalho na primeira linha.',
    structured: true,
  },
  {
    value: 'tsv',
    label: 'Tabulação (TSV)',
    menuLabel: 'Copiar como TSV',
    description: 'Texto puro separado por tabulações com cabeçalho na primeira linha.',
    structured: false,
  },
  {
    value: 'json',
    label: 'JSON',
    menuLabel: 'Copiar como JSON',
    description: 'Lista estruturada de objetos com pares de coluna e valor.',
    structured: true,
  },
  {
    value: 'markdown',
    label: 'Tabela Markdown',
    menuLabel: 'Copiar como Markdown',
    description: 'Formatação pronta para documentação, chamados e mensagens.',
    structured: true,
    separatorAfter: true,
  },
  {
    value: 'insert',
    label: 'Comandos INSERT',
    menuLabel: 'Copiar como INSERT',
    description: 'Gera instruções de inserção para reutilizar os registros selecionados.',
    structured: true,
  },
] as const;

const GRID_COPY_FORMAT_MAP = new Map<GridCopyFormat, GridCopyFormatOption>(
  GRID_COPY_FORMAT_OPTIONS.map((opt) => [opt.value, opt]),
);

export function isGridCopyFormat(value: unknown): value is GridCopyFormat {
  return typeof value === 'string' && GRID_COPY_FORMAT_MAP.has(value as GridCopyFormat);
}

export function getGridCopyFormatOption(format: GridCopyFormat): GridCopyFormatOption {
  return GRID_COPY_FORMAT_MAP.get(format) ?? GRID_COPY_FORMAT_OPTIONS[0];
}

export function getGridCopyFormatLabel(format: GridCopyFormat): string {
  return getGridCopyFormatOption(format).label;
}

export const GRID_COPY_PREVIEW_COLUMNS: ReadonlyArray<string> = ['cliente', 'status'];
export const GRID_COPY_PREVIEW_ROWS: ReadonlyArray<ReadonlyArray<unknown>> = [
  ['Ana Silva', 'Ativo'],
  ['Bruno Lima', 'Pendente'],
];

/**
 * Gera a prévia em tempo real do texto copiado usando os mesmos formatadores reais
 * sobre um exemplo compacto de 2 linhas por 2 colunas.
 */
export function buildGridCopyPreview(
  format: GridCopyFormat,
  options: { singleCellPlainText?: boolean; singleCellOnly?: boolean } = {},
): string {
  const { singleCellPlainText = true, singleCellOnly = false } = options;
  if (singleCellOnly && (singleCellPlainText || format === 'table' || format === 'tsv')) {
    return formatCellPlainText(GRID_COPY_PREVIEW_ROWS[0][0]);
  }
  const rows = singleCellOnly ? [[GRID_COPY_PREVIEW_ROWS[0][0]]] : GRID_COPY_PREVIEW_ROWS;
  const cols = singleCellOnly ? [GRID_COPY_PREVIEW_COLUMNS[0]] : GRID_COPY_PREVIEW_COLUMNS;
  const flat = rows.flat();
  return formatGridSelection(format, cols, rows, flat, { tableName: 'clientes' });
}

export interface InClauseOptions {
  unique?: boolean;
  includeNull?: boolean;
}

export interface TableCopyOptions {
  includeHeaders?: boolean;
}

export interface GridClipboardPayload {
  text: string;
  html?: string;
}

export function formatCellPlainText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatSelectionAsHtmlTable(
  columns: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
  options: TableCopyOptions = {},
): string {
  const { includeHeaders = false } = options;
  if (rows.length === 0 && (!includeHeaders || columns.length === 0)) return '';

  const cellStyle = 'border:1px solid #888;padding:4px 8px;';
  const parts: string[] = ['<table border="1" style="border-collapse:collapse;">'];

  if (includeHeaders && columns.length > 0) {
    parts.push('<thead><tr>');
    for (const col of columns) {
      parts.push(`<th style="${cellStyle}text-align:left;">${escapeHtml(col)}</th>`);
    }
    parts.push('</tr></thead>');
  }

  parts.push('<tbody>');
  for (const row of rows) {
    parts.push('<tr>');
    for (const cell of row) {
      const text = escapeHtml(formatCellPlainText(cell));
      parts.push(`<td style="${cellStyle}">${text}</td>`);
    }
    parts.push('</tr>');
  }
  parts.push('</tbody></table>');
  return parts.join('');
}

export function formatSelectionAsTsv(
  columns: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
  options: TableCopyOptions = {},
): string {
  const { includeHeaders = false } = options;
  const lines: string[] = [];
  if (includeHeaders && columns.length > 0) {
    lines.push(columns.map((col) => escapeCsvCell(col, '\t')).join('\t'));
  }
  for (const row of rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell, '\t')).join('\t'));
  }
  return lines.join('\n');
}

export function formatSqlLiteral(value: unknown): string {
  if (value === null || value === undefined) {
    return 'NULL';
  }
  if (typeof value === 'boolean') {
    return value ? 'TRUE' : 'FALSE';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : 'NULL';
  }
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (value instanceof Date) {
    return `'${value.toISOString()}'`;
  }
  if (typeof value === 'object') {
    try {
      return `'${JSON.stringify(value).replace(/'/g, "''")}'`;
    } catch {
      return `'${String(value).replace(/'/g, "''")}'`;
    }
  }
  return `'${String(value).replace(/'/g, "''")}'`;
}

export function formatSelectionAsInClause(
  values: ReadonlyArray<unknown>,
  options: InClauseOptions = {},
): string {
  const { unique = true, includeNull = false } = options;
  const formatted: string[] = [];
  const seen = new Set<string>();

  for (const raw of values) {
    if (!includeNull && (raw === null || raw === undefined)) {
      continue;
    }
    const literal = formatSqlLiteral(raw);
    if (unique) {
      if (seen.has(literal)) continue;
      seen.add(literal);
    }
    formatted.push(literal);
  }

  return `IN (${formatted.join(', ')})`;
}

function escapeCsvCell(value: unknown, delimiter: string): string {
  if (value === null || value === undefined) return '';
  const text =
    value instanceof Date
      ? value.toISOString()
      : typeof value === 'object'
        ? JSON.stringify(value)
        : String(value);
  const needsQuotes =
    text.includes(delimiter) || text.includes('"') || text.includes('\n') || text.includes('\r');
  if (!needsQuotes) return text;
  return `"${text.replace(/"/g, '""')}"`;
}

export function formatSelectionAsCsv(
  columns: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
  delimiter = ',',
): string {
  const lines: string[] = [];
  if (columns.length > 0) {
    lines.push(columns.map((col) => escapeCsvCell(col, delimiter)).join(delimiter));
  }
  for (const row of rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell, delimiter)).join(delimiter));
  }
  return lines.join('\n');
}

export function formatSelectionAsJson(
  columns: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
): string {
  const payload = rows.map((row) => {
    const obj: Record<string, unknown> = {};
    columns.forEach((col, idx) => {
      const value = row[idx];
      obj[col] = value === undefined ? null : value instanceof Date ? value.toISOString() : value;
    });
    return obj;
  });
  return JSON.stringify(payload, null, 2);
}

function escapeMarkdownCell(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  const text =
    value instanceof Date
      ? value.toISOString()
      : typeof value === 'object'
        ? JSON.stringify(value)
        : String(value);
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function formatSelectionAsMarkdown(
  columns: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
): string {
  if (columns.length === 0) return '';
  const header = `| ${columns.map((col) => escapeMarkdownCell(col)).join(' | ')} |`;
  const separator = `| ${columns.map(() => '---').join(' | ')} |`;
  const body = rows.map((row) => `| ${row.map((cell) => escapeMarkdownCell(cell)).join(' | ')} |`);
  return [header, separator, ...body].join('\n');
}

export function formatSelectionAsInsert(
  columns: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
  tableName = 'tabela_destino',
): string {
  if (columns.length === 0 || rows.length === 0) return '';
  const colList = columns.join(', ');
  return rows
    .map((row) => `INSERT INTO ${tableName} (${colList}) VALUES (${row.map(formatSqlLiteral).join(', ')});`)
    .join('\n');
}

export function formatGridSelection(
  format: GridCopyFormat,
  columns: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
  flatValues: ReadonlyArray<unknown>,
  options: { tableName?: string } = {},
): string {
  switch (format) {
    case 'table':
      return formatSelectionAsTsv(columns, rows, { includeHeaders: false });
    case 'table-headers':
      return formatSelectionAsTsv(columns, rows, { includeHeaders: true });
    case 'in':
      return formatSelectionAsInClause(flatValues);
    case 'csv':
      return formatSelectionAsCsv(columns, rows, ',');
    case 'tsv':
      return formatSelectionAsCsv(columns, rows, '\t');
    case 'json':
      return formatSelectionAsJson(columns, rows);
    case 'markdown':
      return formatSelectionAsMarkdown(columns, rows);
    case 'insert':
      return formatSelectionAsInsert(columns, rows, options.tableName);
  }
}

export function buildGridClipboardPayload(
  format: GridCopyFormat,
  columns: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
  flatValues: ReadonlyArray<unknown>,
  options: { tableName?: string } = {},
): GridClipboardPayload {
  const text = formatGridSelection(format, columns, rows, flatValues, options);
  if (format === 'table') {
    return {
      text,
      html: formatSelectionAsHtmlTable(columns, rows, { includeHeaders: false }),
    };
  }
  if (format === 'table-headers') {
    return {
      text,
      html: formatSelectionAsHtmlTable(columns, rows, { includeHeaders: true }),
    };
  }
  return { text };
}
