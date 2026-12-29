import type { DatabaseEngine } from '../../shared/ipc';

export interface SqlScriptStatement {
  index: number;
  sql: string;
  startOffset: number;
  endOffset: number;
  startLine: number;
  endLine: number;
  commandPreview: string;
  useDatabaseTarget?: string;
}

interface RawSegment {
  start: number;
  end: number;
}

/**
 * Converte um offset de caractere (base 0) em número de linha (base 1).
 */
export function offsetToLineNumber(sql: string, offset: number): number {
  const clamped = Math.max(0, Math.min(offset, sql.length));
  let line = 1;
  for (let i = 0; i < clamped; i += 1) {
    if (sql[i] === '\n') line += 1;
  }
  return line;
}

/**
 * Remove comentários de linha/bloco do início e verifica se há código SQL significativo.
 */
function stripLeadingAndTrailingComments(sql: string): string {
  let i = 0;
  const len = sql.length;
  let result = '';

  while (i < len) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (ch === '-' && next === '-') {
      i += 2;
      while (i < len && sql[i] !== '\n') i += 1;
      if (i < len) {
        result += '\n';
        i += 1;
      }
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len && !(sql[i] === '*' && sql[i + 1] === '/')) i += 1;
      i += 2;
      result += ' ';
      continue;
    }

    result += ch;
    i += 1;
  }

  return result.trim();
}

function buildCommandPreview(sql: string): string {
  const cleaned = stripLeadingAndTrailingComments(sql)
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= 80) return cleaned;
  return `${cleaned.slice(0, 77).trimEnd()}...`;
}

function unquoteIdentifier(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2) {
    if (
      (trimmed.startsWith('`') && trimmed.endsWith('`')) ||
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'))
    ) {
      return trimmed.slice(1, -1).trim();
    }
  }
  return trimmed;
}

/**
 * Extrai o nome do banco de dados de uma instrução `USE <banco>` (suportando delimitadores).
 */
function detectUseDatabaseTarget(sql: string): string | undefined {
  const cleaned = stripLeadingAndTrailingComments(sql);
  const match = cleaned.match(
    /^USE\s+(`[^`]+`|"[^"]+"|\[[^\]]+\]|[A-Za-z0-9_$-]+)\s*;?\s*$/i,
  );
  if (!match) return undefined;
  const target = unquoteIdentifier(match[1]);
  return target.length > 0 ? target : undefined;
}

/**
 * Tenta ler uma tag dollar-quoted do PostgreSQL (`$$` ou `$ident$`) a partir da posição `pos`.
 */
function matchDollarQuoteTag(sql: string, pos: number): string | null {
  if (sql[pos] !== '$') return null;
  let j = pos + 1;
  if (j < sql.length && sql[j] === '$') {
    return '$$';
  }
  if (j >= sql.length || !/[A-Za-z_]/.test(sql[j])) {
    return null;
  }
  j += 1;
  while (j < sql.length && /[A-Za-z0-9_]/.test(sql[j])) {
    j += 1;
  }
  if (j < sql.length && sql[j] === '$') {
    return sql.slice(pos, j + 1);
  }
  return null;
}

/**
 * Verifica se a linha iniciada em `lineStart` é um separador de lote `GO` do MSSQL.
 */
function matchMssqlGoSeparator(sql: string, lineStart: number): { end: number } | null {
  let lineEnd = sql.indexOf('\n', lineStart);
  if (lineEnd === -1) lineEnd = sql.length;
  const line = sql.slice(lineStart, lineEnd);
  if (/^[ \t]*GO(?:[ \t]+\d+)?[ \t]*(?:--.*)?\r?$/i.test(line)) {
    return { end: lineEnd < sql.length ? lineEnd + 1 : lineEnd };
  }
  return null;
}

/**
 * Divide um script SQL em instruções individuais preservando offsets e linhas exatos.
 * Ignora `;` dentro de strings literais, identificadores delimitados, comentários e blocos
 * dollar-quoted (`$$...$$` / `$tag$...$tag$`). Para MSSQL, também reconhece `GO` isolado.
 */
export function splitSqlScript(
  sql: string,
  engine?: DatabaseEngine,
): SqlScriptStatement[] {
  if (!sql || !sql.trim()) return [];

  const segments: RawSegment[] = [];
  const len = sql.length;
  const isMssql = engine === 'mssql';

  let segStart = 0;
  let i = 0;
  let atLineStart = true;

  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inBacktick = false;
  let inBracket = false;
  let inLineComment = false;
  let inBlockComment = false;
  let dollarQuoteTag: string | null = null;

  const isNeutralState = () =>
    !inSingleQuote &&
    !inDoubleQuote &&
    !inBacktick &&
    !inBracket &&
    !inLineComment &&
    !inBlockComment &&
    dollarQuoteTag === null;

  while (i < len) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
        atLineStart = true;
      }
      i += 1;
      continue;
    }

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 2;
        continue;
      }
      if (ch === '\n') {
        atLineStart = true;
      } else if (ch !== ' ' && ch !== '\t' && ch !== '\r') {
        atLineStart = false;
      }
      i += 1;
      continue;
    }

    if (dollarQuoteTag !== null) {
      if (sql.startsWith(dollarQuoteTag, i)) {
        i += dollarQuoteTag.length;
        dollarQuoteTag = null;
        atLineStart = false;
        continue;
      }
      atLineStart = ch === '\n';
      i += 1;
      continue;
    }

    if (inSingleQuote) {
      if (ch === '\\' && next !== undefined && engine === 'mysql') {
        i += 2;
        atLineStart = false;
        continue;
      }
      if (ch === "'") {
        if (next === "'") {
          i += 2;
          continue;
        }
        inSingleQuote = false;
      } else if (ch === '\\' && next === "'") {
        i += 2;
        continue;
      }
      atLineStart = ch === '\n';
      i += 1;
      continue;
    }

    if (inDoubleQuote) {
      if (ch === '"') {
        if (next === '"') {
          i += 2;
          continue;
        }
        inDoubleQuote = false;
      }
      atLineStart = ch === '\n';
      i += 1;
      continue;
    }

    if (inBacktick) {
      if (ch === '`') {
        if (next === '`') {
          i += 2;
          continue;
        }
        inBacktick = false;
      }
      atLineStart = ch === '\n';
      i += 1;
      continue;
    }

    if (inBracket) {
      if (ch === ']') {
        if (next === ']') {
          i += 2;
          continue;
        }
        inBracket = false;
      }
      atLineStart = ch === '\n';
      i += 1;
      continue;
    }

    // Estado neutro
    if (isMssql && atLineStart && isNeutralState()) {
      const goMatch = matchMssqlGoSeparator(sql, i);
      if (goMatch) {
        segments.push({ start: segStart, end: i });
        segStart = goMatch.end;
        i = goMatch.end;
        atLineStart = true;
        continue;
      }
    }

    if (ch === '-' && next === '-') {
      inLineComment = true;
      atLineStart = false;
      i += 2;
      continue;
    }

    if (ch === '/' && next === '*') {
      inBlockComment = true;
      atLineStart = false;
      i += 2;
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      atLineStart = false;
      i += 1;
      continue;
    }

    if (ch === '"') {
      inDoubleQuote = true;
      atLineStart = false;
      i += 1;
      continue;
    }

    if (ch === '`') {
      inBacktick = true;
      atLineStart = false;
      i += 1;
      continue;
    }

    if (ch === '[') {
      inBracket = true;
      atLineStart = false;
      i += 1;
      continue;
    }

    if (ch === '$') {
      const tag = matchDollarQuoteTag(sql, i);
      if (tag) {
        dollarQuoteTag = tag;
        atLineStart = false;
        i += tag.length;
        continue;
      }
    }

    if (ch === ';') {
      segments.push({ start: segStart, end: i });
      segStart = i + 1;
      atLineStart = false;
      i += 1;
      continue;
    }

    if (ch === '\n') {
      atLineStart = true;
    } else if (ch !== ' ' && ch !== '\t' && ch !== '\r') {
      atLineStart = false;
    }

    i += 1;
  }

  if (segStart < len) {
    segments.push({ start: segStart, end: len });
  }

  const statements: SqlScriptStatement[] = [];

  for (const seg of segments) {
    let start = seg.start;
    let end = seg.end;

    while (start < end && /\s/.test(sql[start])) start += 1;
    while (end > start && /\s/.test(sql[end - 1])) end -= 1;

    if (start >= end) continue;

    const rawSql = sql.slice(start, end);
    const significant = stripLeadingAndTrailingComments(rawSql);
    if (!significant) continue;

    const startLine = offsetToLineNumber(sql, start);
    const endLine = offsetToLineNumber(sql, Math.max(start, end - 1));
    const useDatabaseTarget = detectUseDatabaseTarget(rawSql);

    statements.push({
      index: statements.length,
      sql: rawSql,
      startOffset: start,
      endOffset: end,
      startLine,
      endLine,
      commandPreview: buildCommandPreview(rawSql),
      ...(useDatabaseTarget ? { useDatabaseTarget } : {}),
    });
  }

  return statements;
}

/**
 * Localiza a instrução que contém `cursorOffset` ou a mais próxima (anterior em caso de
 * espaço/separador após uma instrução, ou primeira se o cursor estiver antes de todas).
 */
export function findStatementAtCursor(
  statements: readonly SqlScriptStatement[],
  cursorOffset: number,
): SqlScriptStatement | null {
  if (statements.length === 0) return null;

  for (const stmt of statements) {
    if (cursorOffset >= stmt.startOffset && cursorOffset <= stmt.endOffset) {
      return stmt;
    }
  }

  let previous: SqlScriptStatement | null = null;
  for (const stmt of statements) {
    if (stmt.endOffset < cursorOffset) {
      previous = stmt;
      continue;
    }
    return previous ?? stmt;
  }

  return previous ?? statements[statements.length - 1];
}

/**
 * Retorna as instruções a partir da instrução sob o cursor (inclusive) até o fim do script.
 */
export function sliceStatementsFromCursor(
  statements: readonly SqlScriptStatement[],
  cursorOffset: number,
): SqlScriptStatement[] {
  const target = findStatementAtCursor(statements, cursorOffset);
  if (!target) return [];
  return statements.filter((stmt) => stmt.index >= target.index);
}
