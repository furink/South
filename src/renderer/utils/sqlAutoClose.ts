import type { DatabaseEngine } from '../../shared/ipc';
import type { SqlHistoryEditKind } from './sqlEditorHistory';
import { computeEnterIndent, type SqlFormatterStyle } from './sqlTools';

export interface AutoCloseInput {
  sql: string;
  selectionStart: number;
  selectionEnd: number;
  key: string;
  formatterStyle: SqlFormatterStyle;
  engine?: DatabaseEngine;
  autoIndentContextual?: boolean;
}

export interface AutoCloseResult {
  nextSql: string;
  nextSelectionStart: number;
  nextSelectionEnd: number;
  kind: SqlHistoryEditKind;
  label: string;
  /** Quando true, apenas desloca o cursor (overtype) sem alterar o conteúdo SQL. */
  isCursorMoveOnly?: boolean;
}

type LexicalContext =
  | { type: 'comment' }
  | { type: 'string'; quote: string }
  | null;

const BRACKET_PAIRS: Readonly<Record<string, string>> = {
  '(': ')',
  '[': ']',
  '{': '}',
};

const CLOSING_BRACKETS = new Set<string>([')', ']', '}']);

const QUOTE_CHARS = new Set<string>(["'", '"']);

const WORD_CHAR_RE = /[A-Za-z0-9_]/;

function isQuoteEnabledForEngine(char: string, engine?: DatabaseEngine): boolean {
  if (QUOTE_CHARS.has(char)) return true;
  if (char === '`') return engine === 'mysql';
  return false;
}

function getClosingChar(open: string, engine?: DatabaseEngine): string | null {
  if (open in BRACKET_PAIRS) {
    return BRACKET_PAIRS[open];
  }
  if (isQuoteEnabledForEngine(open, engine)) {
    return open;
  }
  return null;
}

/**
 * Scanner léxico leve que identifica se a posição `pos` está dentro de comentário SQL
 * (`--` ou `/* ... *\/`) ou de uma string/identificador delimitado (`'`, `"` ou `` ` `` em MySQL).
 */
export function getLexicalContextAt(
  sql: string,
  pos: number,
  engine?: DatabaseEngine,
): LexicalContext {
  const limit = Math.max(0, Math.min(pos, sql.length));
  let i = 0;

  while (i < limit) {
    const ch = sql[i];
    const next = sql[i + 1];

    // Comentário de linha --
    if (ch === '-' && next === '-') {
      const nl = sql.indexOf('\n', i + 2);
      if (nl === -1 || nl >= limit) return { type: 'comment' };
      i = nl + 1;
      continue;
    }

    // Comentário de bloco /* ... */
    if (ch === '/' && next === '*') {
      const close = sql.indexOf('*/', i + 2);
      if (close === -1 || close + 1 >= limit) return { type: 'comment' };
      i = close + 2;
      continue;
    }

    // String simples '...' ou aspas duplas "..." (e crase `...` em MySQL/MariaDB)
    if (ch === "'" || ch === '"' || (ch === '`' && engine === 'mysql')) {
      let j = i + 1;
      let closed = false;
      while (j < sql.length) {
        if (sql[j] === ch) {
          // Escape por duplicação SQL ('' / "" / ``)
          if (sql[j + 1] === ch) {
            if (j + 1 >= limit) {
              return { type: 'string', quote: ch };
            }
            j += 2;
            continue;
          }
          // Cursor exatamente antes ou no fechamento ainda está dentro do literal
          if (j >= limit) {
            return { type: 'string', quote: ch };
          }
          i = j + 1;
          closed = true;
          break;
        }
        j += 1;
      }
      if (!closed) {
        return { type: 'string', quote: ch };
      }
      continue;
    }

    i += 1;
  }

  return null;
}

/**
 * Indica se a posição `pos` está dentro de string literal, identificador entre aspas/crase
 * ou comentário SQL.
 */
export function isPositionInsideCommentOrString(
  sql: string,
  pos: number,
  engine?: DatabaseEngine,
): boolean {
  return getLexicalContextAt(sql, pos, engine) !== null;
}

/**
 * Detecta se o cursor está centralizado dentro de um par vazio de agrupadores
 * (ex.: `(|)`, `[|]`, `{|}`, `( | )`, `[ | ]`, `{ | }`).
 */
function findEmptyBracketPairAroundCursor(
  sql: string,
  pos: number,
): { openIdx: number; closeIdx: number; hasInnerSpaces: boolean } | null {
  // Modo South: "( | )", "[ | ]", "{ | }"
  if (pos >= 2 && pos + 2 <= sql.length) {
    const open = sql[pos - 2];
    const leftSpace = sql[pos - 1];
    const rightSpace = sql[pos];
    const close = sql[pos + 1];
    if (
      open in BRACKET_PAIRS &&
      BRACKET_PAIRS[open] === close &&
      leftSpace === ' ' &&
      rightSpace === ' '
    ) {
      return { openIdx: pos - 2, closeIdx: pos + 1, hasInnerSpaces: true };
    }
  }

  // Modo Clássico: "(|)", "[|]", "{|}"
  if (pos >= 1 && pos + 1 <= sql.length) {
    const open = sql[pos - 1];
    const close = sql[pos];
    if (open in BRACKET_PAIRS && BRACKET_PAIRS[open] === close) {
      return { openIdx: pos - 1, closeIdx: pos, hasInnerSpaces: false };
    }
  }

  return null;
}

/**
 * Processa teclas de fechamento automático, wrap de seleção, overtype consciente de espaço,
 * Enter inteligente dentro de agrupadores vazios e Backspace pareado no Editor SQL.
 */
export function computeAutoCloseAction(input: AutoCloseInput): AutoCloseResult | null {
  const { sql, key, formatterStyle, engine, autoIndentContextual = true } = input;

  const start = Math.max(
    0,
    Math.min(Math.min(input.selectionStart, input.selectionEnd), sql.length),
  );
  const end = Math.max(
    start,
    Math.min(Math.max(input.selectionStart, input.selectionEnd), sql.length),
  );
  const hasSelection = start !== end;
  const isSouth = formatterStyle === 'south';

  // 1. Remoção pareada com Backspace
  if (key === 'Backspace' && !hasSelection) {
    const emptyBracket = findEmptyBracketPairAroundCursor(sql, start);
    if (emptyBracket) {
      const nextSql = `${sql.slice(0, emptyBracket.openIdx)}${sql.slice(emptyBracket.closeIdx + 1)}`;
      return {
        nextSql,
        nextSelectionStart: emptyBracket.openIdx,
        nextSelectionEnd: emptyBracket.openIdx,
        kind: 'auto_close',
        label: 'remoção pareada',
      };
    }

    if (start >= 1 && start < sql.length) {
      const prev = sql[start - 1];
      const next = sql[start];
      if (isQuoteEnabledForEngine(prev, engine) && prev === next) {
        const ctx = getLexicalContextAt(sql, start, engine);
        if (ctx?.type !== 'comment') {
          const nextSql = `${sql.slice(0, start - 1)}${sql.slice(start + 1)}`;
          return {
            nextSql,
            nextSelectionStart: start - 1,
            nextSelectionEnd: start - 1,
            kind: 'auto_close',
            label: 'remoção pareada',
          };
        }
      }
    }

    return null;
  }

  const lexicalCtx = hasSelection ? null : getLexicalContextAt(sql, start, engine);

  // 2. Enter inteligente dentro de agrupadores vazios
  if (key === 'Enter' && !hasSelection) {
    if (lexicalCtx !== null) {
      return null;
    }

    const emptyBracket = findEmptyBracketPairAroundCursor(sql, start);
    if (!emptyBracket) {
      return null;
    }

    const lineStart = sql.lastIndexOf('\n', Math.max(0, emptyBracket.openIdx - 1)) + 1;
    const lineBefore = sql.slice(lineStart, emptyBracket.openIdx);
    const baseIndent = autoIndentContextual ? computeEnterIndent(lineBefore) : '';
    const innerIndent = `${baseIndent}  `;
    const expanded = `\n${innerIndent}\n${baseIndent}`;
    const nextSql = `${sql.slice(0, emptyBracket.openIdx + 1)}${expanded}${sql.slice(emptyBracket.closeIdx)}`;
    const cursorPos = emptyBracket.openIdx + 2 + innerIndent.length;

    return {
      nextSql,
      nextSelectionStart: cursorPos,
      nextSelectionEnd: cursorPos,
      kind: 'indent',
      label: 'expansão de bloco',
    };
  }

  // 3. Overtype consciente de espaço para delimitadores de fechamento e aspas
  if (!hasSelection) {
    const nextChar = sql[start];
    const charAfterNext = sql[start + 1];

    if (
      isQuoteEnabledForEngine(key, engine) &&
      nextChar === key &&
      lexicalCtx?.type === 'string' &&
      lexicalCtx.quote === key
    ) {
      return {
        nextSql: sql,
        nextSelectionStart: start + 1,
        nextSelectionEnd: start + 1,
        kind: 'auto_close',
        label: 'sobrescrita de fechamento',
        isCursorMoveOnly: true,
      };
    }

    if (CLOSING_BRACKETS.has(key) && lexicalCtx === null) {
      if (nextChar === key) {
        return {
          nextSql: sql,
          nextSelectionStart: start + 1,
          nextSelectionEnd: start + 1,
          kind: 'auto_close',
          label: 'sobrescrita de fechamento',
          isCursorMoveOnly: true,
        };
      }
      if (isSouth && nextChar === ' ' && charAfterNext === key) {
        return {
          nextSql: sql,
          nextSelectionStart: start + 2,
          nextSelectionEnd: start + 2,
          kind: 'auto_close',
          label: 'sobrescrita de fechamento',
          isCursorMoveOnly: true,
        };
      }
    }
  }

  // 4. Fechamento automático e wrap de seleção ao digitar abertura
  const closeChar = getClosingChar(key, engine);
  if (!closeChar) {
    return null;
  }

  const isBracket = key in BRACKET_PAIRS;
  const pad = isBracket && isSouth ? ' ' : '';

  if (hasSelection) {
    const selected = sql.slice(start, end);
    const wrapped = `${key}${pad}${selected}${pad}${closeChar}`;
    const nextSql = `${sql.slice(0, start)}${wrapped}${sql.slice(end)}`;
    const innerStart = start + key.length + pad.length;
    const innerEnd = innerStart + selected.length;

    return {
      nextSql,
      nextSelectionStart: innerStart,
      nextSelectionEnd: innerEnd,
      kind: 'auto_close',
      label: 'envolvimento por delimitador',
    };
  }

  // Proteção: não duplicar dentro de strings/comentários nem imediatamente antes de alfanumérico
  if (lexicalCtx !== null) {
    return null;
  }

  const nextChar = sql[start];
  if (nextChar && WORD_CHAR_RE.test(nextChar)) {
    return null;
  }

  const insertion = `${key}${pad}${pad}${closeChar}`;
  const nextSql = `${sql.slice(0, start)}${insertion}${sql.slice(end)}`;
  const cursorPos = start + key.length + pad.length;

  return {
    nextSql,
    nextSelectionStart: cursorPos,
    nextSelectionEnd: cursorPos,
    kind: 'auto_close',
    label: 'fechamento automático',
  };
}
