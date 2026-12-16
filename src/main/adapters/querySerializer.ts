export const DEFAULT_MAX_ROWS = 500;
export const MAX_ALLOWED_ROWS = 10_000;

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
