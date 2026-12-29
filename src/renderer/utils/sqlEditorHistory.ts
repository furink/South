export const DEFAULT_HISTORY_LIMIT = 150;
export const TYPING_COALESCE_WINDOW_MS = 800;

export type SqlHistoryEditKind =
  | 'typing'
  | 'delete'
  | 'paste'
  | 'autocomplete'
  | 'format'
  | 'indent'
  | 'comment'
  | 'line_action'
  | 'auto_close'
  | 'replace'
  | 'programmatic';

export interface SqlHistoryEntry {
  sql: string;
  selectionStart: number;
  selectionEnd: number;
  label?: string;
  timestamp: number;
}

export interface SqlHistoryStack {
  past: SqlHistoryEntry[];
  present: SqlHistoryEntry;
  future: SqlHistoryEntry[];
  lastEditKind: SqlHistoryEditKind | null;
}

export interface PushSqlHistoryOptions {
  kind?: SqlHistoryEditKind;
  label?: string;
  limit?: number;
  coalesceWindowMs?: number;
  timestamp?: number;
}

export interface SqlHistoryTransition {
  stack: SqlHistoryStack;
  entry: SqlHistoryEntry | null;
}

const DEFAULT_LABELS: Partial<Record<SqlHistoryEditKind, string>> = {
  paste: 'colagem',
  autocomplete: 'sugestão',
  format: 'formatação',
  indent: 'indentação',
  comment: 'comentário',
  line_action: 'ação de linha',
  auto_close: 'delimitador',
  replace: 'substituição',
  programmatic: 'edição automática',
};

const WORD_BOUNDARY_CHARS = new Set([' ', '\t', '\n', '\r', ';', '(', ')']);

function clampSelection(sql: string, pos: number | undefined): number {
  if (typeof pos !== 'number' || !Number.isFinite(pos)) {
    return sql.length;
  }
  return Math.max(0, Math.min(sql.length, Math.round(pos)));
}

function isAtomicKind(kind: SqlHistoryEditKind): boolean {
  return kind !== 'typing' && kind !== 'delete';
}

function hasWordBoundaryChange(prevSql: string, nextSql: string): boolean {
  if (Math.abs(nextSql.length - prevSql.length) > 1) {
    return true;
  }

  if (nextSql.length > prevSql.length) {
    // Descobre o caractere inserido
    let i = 0;
    while (i < prevSql.length && prevSql[i] === nextSql[i]) i += 1;
    const inserted = nextSql[i] ?? '';
    return WORD_BOUNDARY_CHARS.has(inserted);
  }

  if (nextSql.length < prevSql.length) {
    // Descobre o caractere removido
    let i = 0;
    while (i < nextSql.length && prevSql[i] === nextSql[i]) i += 1;
    const removed = prevSql[i] ?? '';
    return WORD_BOUNDARY_CHARS.has(removed);
  }

  return true;
}

/**
 * Cria uma pilha inicial de histórico de edição para uma aba SQL.
 */
export function createSqlHistoryStack(
  initialSql = '',
  selectionStart?: number,
  selectionEnd?: number,
  timestamp = Date.now(),
): SqlHistoryStack {
  const start = clampSelection(initialSql, selectionStart ?? initialSql.length);
  const end = clampSelection(initialSql, selectionEnd ?? start);
  return {
    past: [],
    present: {
      sql: initialSql,
      selectionStart: start,
      selectionEnd: end,
      timestamp,
    },
    future: [],
    lastEditKind: null,
  };
}

/**
 * Empilha uma nova alteração SQL aplicando coalescência para digitação/exclusão contínua
 * e snapshots atômicos para operações programáticas (autocomplete, formatação, indentação, colagem).
 */
export function pushSqlHistoryEntry(
  stack: SqlHistoryStack,
  next: {
    sql: string;
    selectionStart?: number;
    selectionEnd?: number;
    label?: string;
    timestamp?: number;
  },
  options: PushSqlHistoryOptions = {},
): SqlHistoryStack {
  if (next.sql === stack.present.sql) {
    return stack;
  }

  const kind: SqlHistoryEditKind = options.kind ?? 'typing';
  const limit = Math.max(1, options.limit ?? DEFAULT_HISTORY_LIMIT);
  const coalesceWindowMs = options.coalesceWindowMs ?? TYPING_COALESCE_WINDOW_MS;
  const now = next.timestamp ?? options.timestamp ?? Date.now();
  const label = options.label ?? next.label ?? DEFAULT_LABELS[kind];

  const start = clampSelection(next.sql, next.selectionStart ?? next.sql.length);
  const end = clampSelection(next.sql, next.selectionEnd ?? start);

  const nextEntry: SqlHistoryEntry = {
    sql: next.sql,
    selectionStart: start,
    selectionEnd: end,
    ...(label ? { label } : {}),
    timestamp: now,
  };

  const canCoalesce =
    !isAtomicKind(kind) &&
    stack.lastEditKind === kind &&
    stack.past.length > 0 &&
    now - stack.present.timestamp <= coalesceWindowMs &&
    !hasWordBoundaryChange(stack.present.sql, next.sql);

  if (canCoalesce) {
    return {
      past: stack.past,
      present: nextEntry,
      future: [],
      lastEditKind: kind,
    };
  }

  const nextPast =
    stack.past.length >= limit
      ? [...stack.past.slice(stack.past.length - limit + 1), stack.present]
      : [...stack.past, stack.present];

  return {
    past: nextPast,
    present: nextEntry,
    future: [],
    lastEditKind: kind,
  };
}

/**
 * Executa Desfazer (Undo) e retorna a nova pilha junto à entrada restaurada.
 */
export function undoSqlHistory(stack: SqlHistoryStack): SqlHistoryTransition {
  if (stack.past.length === 0) {
    return { stack, entry: null };
  }

  const previous = stack.past[stack.past.length - 1];
  const nextPast = stack.past.slice(0, -1);
  const nextFuture = [stack.present, ...stack.future];

  return {
    stack: {
      past: nextPast,
      present: previous,
      future: nextFuture,
      lastEditKind: null,
    },
    entry: previous,
  };
}

/**
 * Executa Refazer (Redo) e retorna a nova pilha junto à entrada restaurada.
 */
export function redoSqlHistory(stack: SqlHistoryStack): SqlHistoryTransition {
  if (stack.future.length === 0) {
    return { stack, entry: null };
  }

  const nextEntry = stack.future[0];
  const nextFuture = stack.future.slice(1);
  const nextPast = [...stack.past, stack.present];

  return {
    stack: {
      past: nextPast,
      present: nextEntry,
      future: nextFuture,
      lastEditKind: null,
    },
    entry: nextEntry,
  };
}

export function canUndoSqlHistory(stack: SqlHistoryStack | undefined): boolean {
  return Boolean(stack && stack.past.length > 0);
}

export function canRedoSqlHistory(stack: SqlHistoryStack | undefined): boolean {
  return Boolean(stack && stack.future.length > 0);
}

export function getUndoTooltip(stack: SqlHistoryStack | undefined): string {
  if (!canUndoSqlHistory(stack) || !stack) {
    return 'Nada para desfazer (Ctrl+Z)';
  }
  const label = stack.present.label?.trim();
  return label ? `Desfazer ${label} (Ctrl+Z)` : 'Desfazer (Ctrl+Z)';
}

export function getRedoTooltip(stack: SqlHistoryStack | undefined): string {
  if (!canRedoSqlHistory(stack) || !stack) {
    return 'Nada para refazer (Ctrl+Y)';
  }
  const label = stack.future[0]?.label?.trim();
  return label ? `Refazer ${label} (Ctrl+Y)` : 'Refazer (Ctrl+Y)';
}
