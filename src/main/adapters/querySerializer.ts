export const DEFAULT_MAX_ROWS = 500;
export const MAX_ALLOWED_ROWS = 10_000;

/**
 * Desambigua nomes de colunas repetidos (ex.: `SELECT col, * FROM tabela`),
 * preservando cada ocorrência com uma chave única para exibição posicional na grade.
 */
export function disambiguateColumnNames<T extends { name: string }>(columns: T[]): T[] {
  const used = new Set<string>();
  const baseCounts = new Map<string, number>();

  return columns.map((col) => {
    const rawName = col.name || '(sem nome)';
    if (!used.has(rawName)) {
      used.add(rawName);
      baseCounts.set(rawName, 1);
      return rawName === col.name ? col : { ...col, name: rawName };
    }

    let suffix = (baseCounts.get(rawName) ?? 1) + 1;
    let candidate = `${rawName} (${suffix})`;
    while (used.has(candidate)) {
      suffix += 1;
      candidate = `${rawName} (${suffix})`;
    }
    baseCounts.set(rawName, suffix);
    used.add(candidate);
    return { ...col, name: candidate };
  });
}

/**
 * Converte uma linha em modo array (posicional) em um objeto indexado pelos nomes únicos das colunas.
 */
export function mapArrayRowToRecord(
  values: unknown[],
  columnNames: string[],
): Record<string, unknown> {
  const record: Record<string, unknown> = {};
  for (let i = 0; i < columnNames.length; i += 1) {
    record[columnNames[i]] = values[i];
  }
  return record;
}

/**
 * Limita o teto de linhas solicitadas para proteger a memória e a responsividade do renderer.
 */
export function clampMaxRows(maxRows?: number): number {
  if (typeof maxRows !== 'number' || !Number.isFinite(maxRows) || maxRows <= 0) {
    return DEFAULT_MAX_ROWS;
  }
  return Math.min(Math.floor(maxRows), MAX_ALLOWED_ROWS);
}

/**
 * Converte tipos nativos dos drivers para valores seguros na serialização IPC do Electron.
 */
export function normalizeQueryValue(value: unknown): unknown {
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? String(value) : value.toISOString();
  }
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
    const buf = Buffer.isBuffer(value) ? value : Buffer.from(value);
    const preview = buf.subarray(0, 32).toString('hex');
    return buf.length > 32 ? `0x${preview}… (${buf.length} bytes)` : `0x${preview}`;
  }
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * Aplica paginação/limite de linhas e normaliza todas as células de um conjunto de resultados.
 */
export function normalizeQueryRows(
  rawRows: Record<string, unknown>[],
  maxRows: number,
): { rows: Record<string, unknown>[]; truncated: boolean } {
  const limit = clampMaxRows(maxRows);
  const truncated = rawRows.length > limit;
  const sliced = truncated ? rawRows.slice(0, limit) : rawRows;

  const rows = sliced.map((rawRow) => {
    const normalized: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(rawRow)) {
      normalized[key] = normalizeQueryValue(val);
    }
    return normalized;
  });

  return { rows, truncated };
}
