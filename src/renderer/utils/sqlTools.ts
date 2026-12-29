import type { TransactionLogEntryType } from '../../shared/database';
import type { DatabaseEngine } from '../../shared/ipc';

export type SqlTokenType = 'keyword' | 'string' | 'number' | 'comment' | 'plain';

export type SqlFormatterStyle = 'classic' | 'south';
export type SqlKeywordCase = 'upper' | 'lower';
export type SqlCommaPosition = 'trailing' | 'leading';
export type SqlIndentStyle = 'tab' | 'spaces';

export interface SqlFormatterOptions {
  style?: SqlFormatterStyle;
  keywordCase?: SqlKeywordCase;
  commaPosition?: SqlCommaPosition;
  spaceInsideParens?: boolean;
  indentStyle?: SqlIndentStyle;
  indentSize?: number;
  semicolonOnNewLine?: boolean;
}

export interface ResolvedSqlFormatterOptions {
  style: SqlFormatterStyle;
  keywordCase: SqlKeywordCase;
  commaPosition: SqlCommaPosition;
  spaceInsideParens: boolean;
  indentStyle: SqlIndentStyle;
  indentSize: number;
  semicolonOnNewLine: boolean;
}

export const SQL_FORMATTER_PRESETS: Record<
  SqlFormatterStyle,
  Omit<ResolvedSqlFormatterOptions, 'style'>
> = {
  classic: {
    keywordCase: 'upper',
    commaPosition: 'trailing',
    spaceInsideParens: false,
    indentStyle: 'spaces',
    indentSize: 2,
    semicolonOnNewLine: false,
  },
  south: {
    keywordCase: 'lower',
    commaPosition: 'leading',
    spaceInsideParens: true,
    indentStyle: 'tab',
    indentSize: 1,
    semicolonOnNewLine: true,
  },
};

/**
 * Resolve estilo ou opções parciais do formatador SQL com base nos presets oficiais.
 */
export function resolveSqlFormatterOptions(
  styleOrOptions?: SqlFormatterStyle | SqlFormatterOptions,
): ResolvedSqlFormatterOptions {
  const style: SqlFormatterStyle =
    typeof styleOrOptions === 'string'
      ? styleOrOptions === 'south'
        ? 'south'
        : 'classic'
      : styleOrOptions?.style === 'south'
        ? 'south'
        : 'classic';

  const preset = SQL_FORMATTER_PRESETS[style];
  if (typeof styleOrOptions !== 'object' || styleOrOptions === null) {
    return { style, ...preset };
  }

  return {
    style,
    keywordCase: styleOrOptions.keywordCase ?? preset.keywordCase,
    commaPosition: styleOrOptions.commaPosition ?? preset.commaPosition,
    spaceInsideParens: styleOrOptions.spaceInsideParens ?? preset.spaceInsideParens,
    indentStyle: styleOrOptions.indentStyle ?? preset.indentStyle,
    indentSize:
      typeof styleOrOptions.indentSize === 'number' &&
      Number.isFinite(styleOrOptions.indentSize) &&
      styleOrOptions.indentSize >= 1
        ? Math.round(styleOrOptions.indentSize)
        : preset.indentSize,
    semicolonOnNewLine: styleOrOptions.semicolonOnNewLine ?? preset.semicolonOnNewLine,
  };
}

export const SAMPLE_PREVIEW_SQL =
  "select u.id, u.nome, coalesce(u.apelido, 'Padrão') as exibicao, p.nome as perfil from usuarios u inner join perfis p on p.id = u.perfil_id where u.ativo = 1 and u.perfil_id in (1, 2, 3) and u.criado_em between '2026-01-01' and '2026-12-31' order by u.nome asc limit 100;";

export interface SqlToken {
  type: SqlTokenType;
  value: string;
}

export {
  applyCursorOccurrenceHighlight,
  collectUndeclaredAliases,
  tokenizeSqlByMode,
  tokenizeSqlClassicWithOffsets,
  tokenizeSqlSemantic,
  type SqlSemanticHighlightOptions,
  type SqlSemanticToken,
  type SqlSemanticTokenType,
  type SqlSyntaxHighlightMode,
  type SqlTokenWarning,
} from './sqlSemanticHighlight';

export {
  analyzeSqlAtCursor,
  analyzeSqlStatements,
  buildTableColumnsCacheKey,
  computeAutocompleteInsertion,
  computePendingJoinOnInsertion,
  detectUseDatabaseAboveCursor,
  extractAliasesFromTables,
  extractReferencedTablesForAutocomplete,
  fuzzyScore,
  getAutocompleteResult,
  getAutocompleteSuggestions,
  getPostJoinOnAutocompleteResult,
  hasExplicitDatabaseQualifier,
  isMetadataDependentContext,
  NON_ALIAS_KEYWORDS,
  resolveAutocompleteEmptyState,
  type AutocompleteAliasDetail,
  type AutocompleteClause,
  type AutocompleteColumnDetail,
  type AutocompleteContextFilter,
  type AutocompleteEmptyState,
  type AutocompleteEmptyStateKind,
  type AutocompleteInsertionResult,
  type AutocompleteItem,
  type AutocompleteItemKind,
  type AutocompleteResult,
  type CteDefinition,
  type FuzzyScoreResult,
  type SqlAliasBinding,
  type SqlAliasOrigin,
  type SqlCursorAnalysis,
  type SqlScopeContext,
  type SqlStatementContext,
  type TableReference,
} from './sqlAutocomplete';

export {
  findStatementAtCursor,
  offsetToLineNumber,
  sliceStatementsFromCursor,
  splitSqlScript,
  type SqlScriptStatement,
} from './sqlScriptSplitter';

export const SQL_KEYWORDS: readonly string[] = [
  'SELECT',
  'FROM',
  'WHERE',
  'AND',
  'OR',
  'NOT',
  'IN',
  'IS',
  'NULL',
  'AS',
  'JOIN',
  'INNER',
  'LEFT',
  'RIGHT',
  'FULL',
  'OUTER',
  'CROSS',
  'ON',
  'GROUP',
  'BY',
  'HAVING',
  'ORDER',
  'ASC',
  'DESC',
  'LIMIT',
  'OFFSET',
  'TOP',
  'DISTINCT',
  'UNION',
  'ALL',
  'INSERT',
  'INTO',
  'VALUES',
  'UPDATE',
  'SET',
  'DELETE',
  'CREATE',
  'ALTER',
  'DROP',
  'TRUNCATE',
  'TABLE',
  'VIEW',
  'INDEX',
  'TRIGGER',
  'PRIMARY',
  'KEY',
  'FOREIGN',
  'REFERENCES',
  'CASE',
  'WHEN',
  'THEN',
  'ELSE',
  'END',
  'LIKE',
  'ILIKE',
  'BETWEEN',
  'EXISTS',
  'COUNT',
  'SUM',
  'AVG',
  'MIN',
  'MAX',
  'CAST',
  'COALESCE',
  'WITH',
] as const;

const KEYWORD_SET = new Set<string>(SQL_KEYWORDS);

const FORMAT_BREAK_CLAUSES: readonly string[] = [
  'LEFT OUTER JOIN',
  'RIGHT OUTER JOIN',
  'FULL OUTER JOIN',
  'INNER JOIN',
  'LEFT JOIN',
  'RIGHT JOIN',
  'CROSS JOIN',
  'UNION ALL',
  'GROUP BY',
  'ORDER BY',
  'SELECT',
  'FROM',
  'WHERE',
  'HAVING',
  'LIMIT',
  'OFFSET',
  'UNION',
  'JOIN',
  'SET',
  'VALUES',
];

/**
 * Quebra uma consulta SQL em tokens para destaque de sintaxe no editor.
 */
export function tokenizeSql(sql: string): SqlToken[] {
  const tokens: SqlToken[] = [];
  let i = 0;

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    // Comentário de linha --
    if (ch === '-' && next === '-') {
      const end = sql.indexOf('\n', i);
      const sliceEnd = end === -1 ? sql.length : end;
      tokens.push({ type: 'comment', value: sql.slice(i, sliceEnd) });
      i = sliceEnd;
      continue;
    }

    // Comentário em bloco /* ... */
    if (ch === '/' && next === '*') {
      const closeIdx = sql.indexOf('*/', i + 2);
      const sliceEnd = closeIdx === -1 ? sql.length : closeIdx + 2;
      tokens.push({ type: 'comment', value: sql.slice(i, sliceEnd) });
      i = sliceEnd;
      continue;
    }

    // String literal '...'
    if (ch === "'") {
      let end = i + 1;
      while (end < sql.length) {
        if (sql[end] === "'" && sql[end + 1] === "'") {
          end += 2;
          continue;
        }
        if (sql[end] === "'") {
          end += 1;
          break;
        }
        end += 1;
      }
      tokens.push({ type: 'string', value: sql.slice(i, end) });
      i = end;
      continue;
    }

    // Números
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_$]/.test(sql[i - 1]))) {
      let end = i + 1;
      while (end < sql.length && /[0-9.]/.test(sql[end])) {
        end += 1;
      }
      tokens.push({ type: 'number', value: sql.slice(i, end) });
      i = end;
      continue;
    }

    // Identificadores e palavras-chave
    if (/[A-Za-z_]/.test(ch)) {
      let end = i + 1;
      while (end < sql.length && /[A-Za-z0-9_$]/.test(sql[end])) {
        end += 1;
      }
      const word = sql.slice(i, end);
      tokens.push({
        type: KEYWORD_SET.has(word.toUpperCase()) ? 'keyword' : 'plain',
        value: word,
      });
      i = end;
      continue;
    }

    // Outros caracteres agrupados
    let end = i + 1;
    while (
      end < sql.length &&
      sql[end] !== "'" &&
      !(sql[end] === '-' && sql[end + 1] === '-') &&
      !(sql[end] === '/' && sql[end + 1] === '*') &&
      !/[A-Za-z_0-9]/.test(sql[end])
    ) {
      end += 1;
    }
    tokens.push({ type: 'plain', value: sql.slice(i, end) });
    i = end;
  }

  return tokens;
}

type FormatTokenType =
  | 'comment-line'
  | 'comment-block'
  | 'string'
  | 'quoted-ident'
  | 'keyword'
  | 'identifier'
  | 'number'
  | 'lparen'
  | 'rparen'
  | 'comma'
  | 'semicolon'
  | 'dot'
  | 'operator'
  | 'newline'
  | 'whitespace';

interface FormatToken {
  type: FormatTokenType;
  value: string;
  upper: string;
  start: number;
  end: number;
}

const FUNCTION_KEYWORDS = new Set<string>([
  'COUNT',
  'SUM',
  'AVG',
  'MIN',
  'MAX',
  'CAST',
  'COALESCE',
  'LEFT',
  'RIGHT',
]);

const UNARY_MINUS_PREV_KEYWORDS = new Set<string>([
  'SELECT',
  'WHERE',
  'AND',
  'OR',
  'ON',
  'HAVING',
  'SET',
  'VALUES',
  'BETWEEN',
  'CASE',
  'WHEN',
  'THEN',
  'ELSE',
  'RETURN',
  'LIMIT',
  'OFFSET',
  'IN',
  'NOT',
  'IS',
]);

const CLASSIC_BREAK_CLAUSES: readonly string[] = FORMAT_BREAK_CLAUSES;

const SOUTH_ISOLATED_CLAUSES: readonly string[] = [
  'SELECT DISTINCT',
  'SELECT',
  'FROM',
  'LEFT OUTER JOIN',
  'RIGHT OUTER JOIN',
  'FULL OUTER JOIN',
  'INNER JOIN',
  'LEFT JOIN',
  'RIGHT JOIN',
  'CROSS JOIN',
  'JOIN',
  'WHERE',
  'GROUP BY',
  'HAVING',
  'ORDER BY',
  'SET',
];

const SOUTH_INLINE_CLAUSES: readonly string[] = [
  'DELETE FROM',
  'INSERT INTO',
  'UNION ALL',
  'UPDATE',
  'VALUES',
  'LIMIT',
  'OFFSET',
  'UNION',
  'WITH',
];

const LIST_CLAUSES = new Set<string>([
  'SELECT',
  'SELECT DISTINCT',
  'FROM',
  'GROUP BY',
  'ORDER BY',
  'SET',
]);

const LOGICAL_CLAUSES = new Set<string>(['WHERE', 'HAVING', 'ON']);

function lexSqlForFormat(sql: string): FormatToken[] {
  const tokens: FormatToken[] = [];
  let i = 0;

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (ch === '\r' || ch === '\n') {
      const start = i;
      while (i < sql.length && (sql[i] === '\r' || sql[i] === '\n')) {
        i += 1;
      }
      const value = sql.slice(start, i);
      tokens.push({ type: 'newline', value, upper: value, start, end: i });
      continue;
    }

    if (ch === ' ' || ch === '\t') {
      const start = i;
      while (i < sql.length && (sql[i] === ' ' || sql[i] === '\t')) {
        i += 1;
      }
      const value = sql.slice(start, i);
      tokens.push({ type: 'whitespace', value, upper: value, start, end: i });
      continue;
    }

    if (ch === '-' && next === '-') {
      const start = i;
      const nlIdx = sql.indexOf('\n', i);
      let sliceEnd = nlIdx === -1 ? sql.length : nlIdx;
      if (sliceEnd > i && sql[sliceEnd - 1] === '\r') {
        sliceEnd -= 1;
      }
      const value = sql.slice(i, sliceEnd);
      tokens.push({ type: 'comment-line', value, upper: value, start, end: sliceEnd });
      i = sliceEnd;
      continue;
    }

    if (ch === '/' && next === '*') {
      const start = i;
      const closeIdx = sql.indexOf('*/', i + 2);
      const sliceEnd = closeIdx === -1 ? sql.length : closeIdx + 2;
      const value = sql.slice(i, sliceEnd);
      tokens.push({ type: 'comment-block', value, upper: value, start, end: sliceEnd });
      i = sliceEnd;
      continue;
    }

    if (ch === "'") {
      const start = i;
      let end = i + 1;
      while (end < sql.length) {
        if (sql[end] === "'" && sql[end + 1] === "'") {
          end += 2;
          continue;
        }
        if (sql[end] === "'") {
          end += 1;
          break;
        }
        end += 1;
      }
      const value = sql.slice(i, end);
      tokens.push({ type: 'string', value, upper: value, start, end });
      i = end;
      continue;
    }

    if (ch === '"' || ch === '`' || ch === '[') {
      const start = i;
      const closeChar = ch === '[' ? ']' : ch;
      let end = i + 1;
      while (end < sql.length) {
        if (sql[end] === closeChar) {
          if (sql[end + 1] === closeChar) {
            end += 2;
            continue;
          }
          end += 1;
          break;
        }
        end += 1;
      }
      const value = sql.slice(i, end);
      tokens.push({ type: 'quoted-ident', value, upper: value, start, end });
      i = end;
      continue;
    }

    if (/[0-9]/.test(ch)) {
      const start = i;
      let end = i + 1;
      while (end < sql.length && /[0-9.]/.test(sql[end])) {
        end += 1;
      }
      const value = sql.slice(i, end);
      tokens.push({ type: 'number', value, upper: value, start, end });
      i = end;
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      let end = i + 1;
      while (end < sql.length && /[A-Za-z0-9_$]/.test(sql[end])) {
        end += 1;
      }
      const value = sql.slice(i, end);
      const upper = value.toUpperCase();
      tokens.push({
        type: KEYWORD_SET.has(upper) ? 'keyword' : 'identifier',
        value,
        upper,
        start,
        end,
      });
      i = end;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', value: '(', upper: '(', start: i, end: i + 1 });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ')', upper: ')', start: i, end: i + 1 });
      i += 1;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', value: ',', upper: ',', start: i, end: i + 1 });
      i += 1;
      continue;
    }
    if (ch === ';') {
      tokens.push({ type: 'semicolon', value: ';', upper: ';', start: i, end: i + 1 });
      i += 1;
      continue;
    }
    if (ch === '.') {
      tokens.push({ type: 'dot', value: '.', upper: '.', start: i, end: i + 1 });
      i += 1;
      continue;
    }

    const twoChar = sql.slice(i, i + 2);
    if (
      twoChar === '<>' ||
      twoChar === '!=' ||
      twoChar === '<=' ||
      twoChar === '>=' ||
      twoChar === '||' ||
      twoChar === '::'
    ) {
      tokens.push({ type: 'operator', value: twoChar, upper: twoChar, start: i, end: i + 2 });
      i += 2;
      continue;
    }

    tokens.push({ type: 'operator', value: ch, upper: ch, start: i, end: i + 1 });
    i += 1;
  }

  return tokens;
}

function isTriviaToken(token: FormatToken | undefined): boolean {
  return token?.type === 'whitespace' || token?.type === 'newline';
}

function isCommentToken(token: FormatToken | undefined): boolean {
  return token?.type === 'comment-line' || token?.type === 'comment-block';
}

function findNextSignificantIndex(
  tokens: FormatToken[],
  fromIndex: number,
  skipComments = false,
): number {
  let idx = fromIndex;
  while (idx < tokens.length) {
    const tok = tokens[idx];
    if (!isTriviaToken(tok) && (!skipComments || !isCommentToken(tok))) {
      return idx;
    }
    idx += 1;
  }
  return -1;
}

function matchClauseAt(
  tokens: FormatToken[],
  startIndex: number,
  clauses: readonly string[],
): { clause: string; lastTokenIndex: number } | null {
  const words: string[] = [];
  const indices: number[] = [];
  let cursor = startIndex;

  while (cursor < tokens.length && words.length < 3) {
    const tok = tokens[cursor];
    if (isTriviaToken(tok)) {
      cursor += 1;
      continue;
    }
    if (tok.type === 'keyword') {
      words.push(tok.upper);
      indices.push(cursor);
      cursor += 1;
      continue;
    }
    break;
  }

  for (const clause of clauses) {
    const parts = clause.split(' ');
    if (parts.length <= words.length && parts.every((part, idx) => words[idx] === part)) {
      return {
        clause,
        lastTokenIndex: indices[parts.length - 1],
      };
    }
  }

  return null;
}

function formatKeywordText(word: string, keywordCase: SqlKeywordCase): string {
  return keywordCase === 'lower' ? word.toLowerCase() : word.toUpperCase();
}

/**
 * Calcula a indentação da nova linha ao pressionar Enter no Editor SQL.
 * - Linha anterior encerrada com `;` (ignorando espaços finais): retorna `''` (coluna 0).
 * - Linha anterior sem indentação: retorna `''` (coluna 0).
 * - Linha anterior indentada sem `;`: preserva exatamente os espaços ou tabs iniciais.
 */
export function computeEnterIndent(prevLine: string): string {
  if (prevLine.trimEnd().endsWith(';')) {
    return '';
  }
  const match = prevLine.match(/^[ \t]+/);
  return match ? match[0] : '';
}

function buildIndentUnit(options: ResolvedSqlFormatterOptions): string {
  return options.indentStyle === 'tab'
    ? '\t'.repeat(options.indentSize)
    : ' '.repeat(options.indentSize);
}

/**
 * Formata uma consulta SQL padronizando palavras-chave, indentação e quebras por cláusula.
 */
export function formatSql(
  sql: string,
  styleOrOptions: SqlFormatterStyle | SqlFormatterOptions = 'classic',
): string {
  const trimmed = sql.trim();
  if (!trimmed) return '';

  const options = resolveSqlFormatterOptions(styleOrOptions);
  const tokens = lexSqlForFormat(trimmed);
  const indent = buildIndentUnit(options);
  const isSouthLayout =
    options.style === 'south' ||
    options.commaPosition === 'leading' ||
    options.semicolonOnNewLine;

  let out = '';
  let parenDepth = 0;
  let activeClause: string | null = null;
  let pendingBetweenAnd = false;
  let prevSig: FormatToken | null = null;
  let needSpaceBeforeNext = false;
  let pendingNewlineAfterComment = false;
  let pendingStatementSeparator = false;

  const ensureLineStart = (prefixIndent = '') => {
    if (out.length === 0) {
      out = prefixIndent;
    } else if (out.endsWith('\n')) {
      out += prefixIndent;
    } else {
      out = `${out.replace(/[ \t]+$/, '')}\n${prefixIndent}`;
    }
    needSpaceBeforeNext = false;
    pendingNewlineAfterComment = false;
  };

  const ensureInlineSpace = () => {
    if (
      needSpaceBeforeNext &&
      out.length > 0 &&
      !out.endsWith('\n') &&
      !out.endsWith('\t') &&
      !out.endsWith(' ')
    ) {
      out += ' ';
    }
    needSpaceBeforeNext = false;
  };

  const flushPendingBreaksBeforeToken = () => {
    if (pendingStatementSeparator) {
      out = `${out.replace(/[ \t\n]+$/, '')}\n\n`;
      pendingStatementSeparator = false;
      pendingNewlineAfterComment = false;
      needSpaceBeforeNext = false;
      return;
    }
    if (pendingNewlineAfterComment) {
      ensureLineStart(parenDepth > 0 || activeClause ? indent : '');
    }
  };

  const isUnaryMinus = (tok: FormatToken, nextNonTrivia: FormatToken | undefined): boolean => {
    if (tok.type !== 'operator' || tok.value !== '-') return false;
    if (nextNonTrivia?.type !== 'number') return false;
    if (!prevSig) return true;
    if (
      prevSig.type === 'lparen' ||
      prevSig.type === 'comma' ||
      prevSig.type === 'operator' ||
      prevSig.type === 'semicolon'
    ) {
      return true;
    }
    return prevSig.type === 'keyword' && UNARY_MINUS_PREV_KEYWORDS.has(prevSig.upper);
  };

  let idx = 0;
  while (idx < tokens.length) {
    const tok = tokens[idx];

    if (isTriviaToken(tok)) {
      idx += 1;
      continue;
    }

    // Comentário de linha --
    if (tok.type === 'comment-line') {
      if (pendingStatementSeparator) {
        out = `${out.replace(/[ \t\n]+$/, '')}\n\n`;
        pendingStatementSeparator = false;
      } else if (pendingNewlineAfterComment) {
        ensureLineStart();
      } else if (out.length > 0 && !out.endsWith('\n') && !out.endsWith('\t')) {
        out = `${out.replace(/[ \t]+$/, '')} `;
      }
      out += tok.value;
      pendingNewlineAfterComment = true;
      needSpaceBeforeNext = false;
      idx += 1;
      continue;
    }

    // Comentário em bloco /* ... */
    if (tok.type === 'comment-block') {
      if (pendingStatementSeparator) {
        out = `${out.replace(/[ \t\n]+$/, '')}\n\n`;
        pendingStatementSeparator = false;
      } else if (pendingNewlineAfterComment) {
        ensureLineStart();
      } else if (out.length > 0 && !out.endsWith('\n') && !out.endsWith('\t') && needSpaceBeforeNext) {
        out += ' ';
      }
      out += tok.value;
      const prevTriviaHadNewline = idx > 0 && tokens[idx - 1]?.type === 'newline';
      const nextToken = tokens[idx + 1];
      if ((prevTriviaHadNewline || tok.value.includes('\n')) && nextToken?.type === 'newline') {
        pendingNewlineAfterComment = true;
      } else {
        needSpaceBeforeNext = true;
      }
      idx += 1;
      continue;
    }

    // Ponto e vírgula ;
    if (tok.type === 'semicolon') {
      pendingNewlineAfterComment = false;
      pendingBetweenAnd = false;
      activeClause = null;
      if (options.semicolonOnNewLine && parenDepth === 0) {
        ensureLineStart();
        out += ';';
      } else {
        out = `${out.replace(/[ \t]+$/, '')};`;
      }
      needSpaceBeforeNext = false;
      pendingStatementSeparator = findNextSignificantIndex(tokens, idx + 1) !== -1;
      prevSig = tok;
      idx += 1;
      continue;
    }

    // Parêntese de abertura (
    if (tok.type === 'lparen') {
      flushPendingBreaksBeforeToken();
      const nextSigIdx = findNextSignificantIndex(tokens, idx + 1);
      const isEmptyParens = nextSigIdx !== -1 && tokens[nextSigIdx].type === 'rparen';

      const prevWasFunctionLike =
        prevSig !== null &&
        (prevSig.type === 'identifier' ||
          (prevSig.type === 'keyword' && FUNCTION_KEYWORDS.has(prevSig.upper)) ||
          prevSig.type === 'quoted-ident');

      if (!prevWasFunctionLike) {
        ensureInlineSpace();
      }

      if (isEmptyParens) {
        out += '()';
        needSpaceBeforeNext = true;
        prevSig = tokens[nextSigIdx];
        idx = nextSigIdx + 1;
        continue;
      }

      out += '(';
      parenDepth += 1;
      needSpaceBeforeNext = options.spaceInsideParens;
      prevSig = tok;
      idx += 1;
      continue;
    }

    // Parêntese de fechamento )
    if (tok.type === 'rparen') {
      pendingNewlineAfterComment = false;
      if (parenDepth > 0) parenDepth -= 1;

      if (options.spaceInsideParens && prevSig?.type !== 'lparen') {
        if (!out.endsWith(' ') && !out.endsWith('\n') && !out.endsWith('\t')) {
          out += ' ';
        }
      } else {
        out = out.replace(/[ \t]+$/, '');
      }

      out += ')';
      needSpaceBeforeNext = true;
      prevSig = tok;
      idx += 1;
      continue;
    }

    // Vírgula ,
    if (tok.type === 'comma') {
      pendingNewlineAfterComment = false;
      if (
        options.commaPosition === 'leading' &&
        parenDepth === 0 &&
        activeClause !== null &&
        LIST_CLAUSES.has(activeClause)
      ) {
        ensureLineStart(indent);
        out += ', ';
        needSpaceBeforeNext = false;
      } else {
        out = `${out.replace(/[ \t]+$/, '')}, `;
        needSpaceBeforeNext = false;
      }
      prevSig = tok;
      idx += 1;
      continue;
    }

    // Ponto .
    if (tok.type === 'dot') {
      pendingNewlineAfterComment = false;
      out = `${out.replace(/[ \t]+$/, '')}.`;
      needSpaceBeforeNext = false;
      prevSig = tok;
      idx += 1;
      continue;
    }

    // Tratamento de cláusulas e palavras-chave
    if (tok.type === 'keyword' && prevSig?.type !== 'dot') {
      // Cláusulas principais no nível raiz (parenDepth === 0)
      if (parenDepth === 0) {
        if (isSouthLayout) {
          const isolatedMatch = matchClauseAt(tokens, idx, SOUTH_ISOLATED_CLAUSES);
          if (isolatedMatch) {
            if (pendingStatementSeparator) {
              out = `${out.replace(/[ \t\n]+$/, '')}\n\n`;
              pendingStatementSeparator = false;
            } else if (out.length > 0) {
              ensureLineStart();
            }
            out += formatKeywordText(isolatedMatch.clause, options.keywordCase);
            activeClause = isolatedMatch.clause;
            pendingBetweenAnd = false;

            const nextAfterClause = findNextSignificantIndex(tokens, isolatedMatch.lastTokenIndex + 1);
            if (nextAfterClause !== -1 && tokens[nextAfterClause].type !== 'semicolon') {
              out += `\n${indent}`;
              needSpaceBeforeNext = false;
            } else {
              needSpaceBeforeNext = true;
            }
            prevSig = tokens[isolatedMatch.lastTokenIndex];
            idx = isolatedMatch.lastTokenIndex + 1;
            continue;
          }

          const inlineMatch = matchClauseAt(tokens, idx, SOUTH_INLINE_CLAUSES);
          if (inlineMatch) {
            if (pendingStatementSeparator) {
              out = `${out.replace(/[ \t\n]+$/, '')}\n\n`;
              pendingStatementSeparator = false;
            } else if (out.length > 0) {
              ensureLineStart();
            }
            out += formatKeywordText(inlineMatch.clause, options.keywordCase);
            activeClause = inlineMatch.clause;
            pendingBetweenAnd = false;
            needSpaceBeforeNext = true;
            prevSig = tokens[inlineMatch.lastTokenIndex];
            idx = inlineMatch.lastTokenIndex + 1;
            continue;
          }
        } else {
          const classicMatch = matchClauseAt(tokens, idx, CLASSIC_BREAK_CLAUSES);
          if (classicMatch) {
            if (pendingStatementSeparator) {
              out = `${out.replace(/[ \t\n]+$/, '')}\n\n`;
              pendingStatementSeparator = false;
            } else if (out.length > 0) {
              ensureLineStart();
            }
            out += formatKeywordText(classicMatch.clause, options.keywordCase);
            activeClause = classicMatch.clause;
            pendingBetweenAnd = false;
            needSpaceBeforeNext = true;
            prevSig = tokens[classicMatch.lastTokenIndex];
            idx = classicMatch.lastTokenIndex + 1;
            continue;
          }
        }

        // ON de JOIN no modo South
        if (isSouthLayout && tok.upper === 'ON' && activeClause?.includes('JOIN')) {
          ensureLineStart(indent);
          out += formatKeywordText('ON', options.keywordCase);
          activeClause = 'ON';
          pendingBetweenAnd = false;
          needSpaceBeforeNext = true;
          prevSig = tok;
          idx += 1;
          continue;
        }

        // BETWEEN ativa blindagem do próximo AND
        if (tok.upper === 'BETWEEN') {
          flushPendingBreaksBeforeToken();
          ensureInlineSpace();
          out += formatKeywordText('BETWEEN', options.keywordCase);
          pendingBetweenAnd = true;
          needSpaceBeforeNext = true;
          prevSig = tok;
          idx += 1;
          continue;
        }

        // AND / OR em WHERE, HAVING e ON (respeitando BETWEEN ... AND ...)
        if ((tok.upper === 'AND' || tok.upper === 'OR') && activeClause && LOGICAL_CLAUSES.has(activeClause)) {
          if (tok.upper === 'AND' && pendingBetweenAnd) {
            pendingBetweenAnd = false;
            flushPendingBreaksBeforeToken();
            ensureInlineSpace();
            out += formatKeywordText('AND', options.keywordCase);
            needSpaceBeforeNext = true;
            prevSig = tok;
            idx += 1;
            continue;
          }

          if (isSouthLayout) {
            ensureLineStart(indent);
            out += formatKeywordText(tok.upper, options.keywordCase);
            needSpaceBeforeNext = true;
            prevSig = tok;
            idx += 1;
            continue;
          }
        }
      }

      flushPendingBreaksBeforeToken();
      ensureInlineSpace();
      out += formatKeywordText(tok.upper, options.keywordCase);
      needSpaceBeforeNext = true;
      prevSig = tok;
      idx += 1;
      continue;
    }

    // Operadores (incluindo ::, ., -, * e comparadores)
    if (tok.type === 'operator') {
      flushPendingBreaksBeforeToken();
      if (tok.value === '::') {
        out = out.replace(/[ \t]+$/, '');
        out += '::';
        needSpaceBeforeNext = false;
      } else {
        const nextIdx = findNextSignificantIndex(tokens, idx + 1);
        const nextTok = nextIdx === -1 ? undefined : tokens[nextIdx];
        if (isUnaryMinus(tok, nextTok)) {
          ensureInlineSpace();
          out += '-';
          needSpaceBeforeNext = false;
        } else {
          ensureInlineSpace();
          out += tok.value;
          needSpaceBeforeNext = true;
        }
      }
      prevSig = tok;
      idx += 1;
      continue;
    }

    // Demais tokens: identificadores, strings, números, identificadores citados e membros pós-ponto
    flushPendingBreaksBeforeToken();
    ensureInlineSpace();
    out += tok.value;
    needSpaceBeforeNext = true;
    prevSig = tok;
    idx += 1;
  }

  return out.trimEnd();
}

export type DestructiveKind =
  | 'drop'
  | 'truncate'
  | 'delete_without_where'
  | 'delete_tautological_where'
  | 'update_without_where'
  | 'update_tautological_where';

export type DestructiveSeverity = 'high' | 'critical';

export interface DestructiveFinding {
  kind: DestructiveKind;
  severity: DestructiveSeverity;
  statementIndex: number;
  statementType: 'DROP' | 'TRUNCATE' | 'DELETE' | 'UPDATE';
  targetTable?: string;
  hasCte: boolean;
  reason: string;
  summary: string;
  estimateSql?: string;
  estimateUnavailableReason?: string;
}

export interface DestructiveSqlAnalysis {
  isDestructive: boolean;
  reason?: string;
  severity?: DestructiveSeverity;
  findings: DestructiveFinding[];
  totalStatements: number;
}

export type EstimateSqlResult =
  | { ok: true; sql: string; targetTable: string }
  | { ok: false; reason: string };

const WHERE_END_KEYWORDS = new Set<string>([
  'RETURNING',
  'OUTPUT',
  'ORDER',
  'GROUP',
  'LIMIT',
  'OFFSET',
  'FETCH',
  'OPTION',
  'INTO',
]);

const UNSAFE_ESTIMATE_KEYWORDS = new Set<string>([
  'DELETE',
  'UPDATE',
  'INSERT',
  'DROP',
  'TRUNCATE',
  'ALTER',
  'CREATE',
  'MERGE',
  'EXEC',
  'EXECUTE',
  'CALL',
]);

const DROP_OBJECT_TYPES = new Set<string>([
  'TABLE',
  'VIEW',
  'DATABASE',
  'SCHEMA',
  'INDEX',
  'TRIGGER',
  'FUNCTION',
  'PROCEDURE',
  'SEQUENCE',
  'MATERIALIZED',
]);

const ALIAS_STOP_KEYWORDS = new Set<string>([
  'WHERE',
  'SET',
  'USING',
  'JOIN',
  'INNER',
  'LEFT',
  'RIGHT',
  'FULL',
  'CROSS',
  'NATURAL',
  'ORDER',
  'GROUP',
  'LIMIT',
  'OFFSET',
  'FETCH',
  'RETURNING',
  'OUTPUT',
]);

function isWordToken(token: FormatToken | undefined, expectedUpper?: string): boolean {
  if (!token) return false;
  if (token.type !== 'keyword' && token.type !== 'identifier') return false;
  return expectedUpper ? token.upper === expectedUpper : true;
}

function isIdentLikeToken(token: FormatToken | undefined): boolean {
  return (
    token?.type === 'identifier' ||
    token?.type === 'quoted-ident' ||
    token?.type === 'keyword'
  );
}

function renderTokensSlice(sql: string, tokens: FormatToken[], allTokens: FormatToken[]): string {
  if (tokens.length === 0) return '';
  const start = tokens[0].start;
  const end = tokens[tokens.length - 1].end;
  const commentSpans = allTokens
    .filter((tok) => isCommentToken(tok) && tok.start >= start && tok.end <= end)
    .sort((a, b) => a.start - b.start);

  if (commentSpans.length === 0) {
    return sql.slice(start, end).trim();
  }

  let out = '';
  let cursor = start;
  for (const span of commentSpans) {
    if (span.start > cursor) {
      out += sql.slice(cursor, span.start);
    }
    out += ' ';
    cursor = Math.max(cursor, span.end);
  }
  if (cursor < end) {
    out += sql.slice(cursor, end);
  }
  return out.replace(/[ \t\r\n]+/g, ' ').trim();
}

function splitSignificantStatements(tokens: FormatToken[]): FormatToken[][] {
  const sigTokens = tokens.filter((t) => !isTriviaToken(t) && !isCommentToken(t));
  const statements: FormatToken[][] = [];
  let current: FormatToken[] = [];
  let parenDepth = 0;

  for (const tok of sigTokens) {
    if (tok.type === 'lparen') {
      parenDepth += 1;
      current.push(tok);
      continue;
    }
    if (tok.type === 'rparen') {
      if (parenDepth > 0) parenDepth -= 1;
      current.push(tok);
      continue;
    }
    if (tok.type === 'semicolon' && parenDepth === 0) {
      if (current.length > 0) {
        statements.push(current);
        current = [];
      }
      continue;
    }
    current.push(tok);
  }

  if (current.length > 0) {
    statements.push(current);
  }

  return statements;
}

function findMatchingParen(tokens: FormatToken[], openIndex: number): number {
  let depth = 0;
  for (let i = openIndex; i < tokens.length; i += 1) {
    if (tokens[i].type === 'lparen') depth += 1;
    else if (tokens[i].type === 'rparen') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function unwrapWithClause(stmtTokens: FormatToken[]): {
  mainTokens: FormatToken[];
  cteBodies: FormatToken[][];
  hasCte: boolean;
} {
  if (!isWordToken(stmtTokens[0], 'WITH')) {
    return { mainTokens: stmtTokens, cteBodies: [], hasCte: false };
  }

  let idx = 1;
  if (isWordToken(stmtTokens[idx], 'RECURSIVE')) {
    idx += 1;
  }

  const cteBodies: FormatToken[][] = [];
  while (idx < stmtTokens.length) {
    if (!isIdentLikeToken(stmtTokens[idx])) {
      return { mainTokens: stmtTokens.slice(idx), cteBodies, hasCte: true };
    }
    idx += 1;

    // Lista opcional de colunas da CTE: cte(col1, col2)
    if (stmtTokens[idx]?.type === 'lparen') {
      const closeCols = findMatchingParen(stmtTokens, idx);
      if (closeCols === -1) break;
      idx = closeCols + 1;
    }

    if (!isWordToken(stmtTokens[idx], 'AS')) {
      break;
    }
    idx += 1;

    if (isWordToken(stmtTokens[idx], 'NOT')) {
      idx += 1;
    }
    if (isWordToken(stmtTokens[idx], 'MATERIALIZED')) {
      idx += 1;
    }

    if (stmtTokens[idx]?.type !== 'lparen') {
      break;
    }
    const closeBody = findMatchingParen(stmtTokens, idx);
    if (closeBody === -1) {
      break;
    }

    cteBodies.push(stmtTokens.slice(idx + 1, closeBody));
    idx = closeBody + 1;

    if (stmtTokens[idx]?.type === 'comma') {
      idx += 1;
      continue;
    }
    break;
  }

  return {
    mainTokens: stmtTokens.slice(idx),
    cteBodies,
    hasCte: true,
  };
}

function readQualifiedIdentifier(
  tokens: FormatToken[],
  startIndex: number,
  maxParts = 3,
): { name: string; nextIndex: number; identTokens: FormatToken[] } | null {
  if (startIndex >= tokens.length || !isIdentLikeToken(tokens[startIndex])) {
    return null;
  }

  const identTokens: FormatToken[] = [tokens[startIndex]];
  let cursor = startIndex + 1;
  let parts = 1;

  while (
    parts < maxParts &&
    cursor + 1 < tokens.length &&
    tokens[cursor].type === 'dot' &&
    isIdentLikeToken(tokens[cursor + 1])
  ) {
    identTokens.push(tokens[cursor], tokens[cursor + 1]);
    cursor += 2;
    parts += 1;
  }

  return {
    name: identTokens.map((t) => t.value).join(''),
    nextIndex: cursor,
    identTokens,
  };
}

function findRootKeywordIndex(tokens: FormatToken[], keywordUpper: string, fromIndex = 0): number {
  let parenDepth = 0;
  for (let i = fromIndex; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok.type === 'lparen') parenDepth += 1;
    else if (tok.type === 'rparen' && parenDepth > 0) parenDepth -= 1;
    else if (parenDepth === 0 && isWordToken(tok, keywordUpper)) {
      return i;
    }
  }
  return -1;
}

function extractWhereClauseTokens(tokens: FormatToken[], whereIndex: number): FormatToken[] {
  let parenDepth = 0;
  const result: FormatToken[] = [];
  for (let i = whereIndex + 1; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok.type === 'lparen') {
      parenDepth += 1;
    } else if (tok.type === 'rparen') {
      if (parenDepth > 0) parenDepth -= 1;
    } else if (
      parenDepth === 0 &&
      (tok.type === 'keyword' || tok.type === 'identifier') &&
      WHERE_END_KEYWORDS.has(tok.upper)
    ) {
      break;
    }
    result.push(tok);
  }
  return result;
}

type ConstantLiteral =
  | { kind: 'number'; value: number }
  | { kind: 'string'; value: string }
  | { kind: 'boolean'; value: boolean }
  | { kind: 'null' };

function parseConstantLiteral(tokens: FormatToken[]): ConstantLiteral | null {
  if (tokens.length === 0) return null;

  if (tokens.length === 1) {
    const tok = tokens[0];
    if (tok.type === 'number') {
      const n = Number(tok.value);
      return Number.isFinite(n) ? { kind: 'number', value: n } : null;
    }
    if (tok.type === 'string') {
      return { kind: 'string', value: tok.value.slice(1, -1).replace(/''/g, "'") };
    }
    if (isWordToken(tok, 'TRUE')) return { kind: 'boolean', value: true };
    if (isWordToken(tok, 'FALSE')) return { kind: 'boolean', value: false };
    if (isWordToken(tok, 'NULL')) return { kind: 'null' };
    return null;
  }

  if (
    tokens.length === 2 &&
    tokens[0].type === 'operator' &&
    (tokens[0].value === '-' || tokens[0].value === '+') &&
    tokens[1].type === 'number'
  ) {
    const n = Number(tokens[1].value);
    if (!Number.isFinite(n)) return null;
    return { kind: 'number', value: tokens[0].value === '-' ? -n : n };
  }

  return null;
}

function areOuterParensBalanced(tokens: FormatToken[]): boolean {
  if (tokens.length < 2 || tokens[0].type !== 'lparen' || tokens[tokens.length - 1].type !== 'rparen') {
    return false;
  }
  let depth = 0;
  for (let i = 0; i < tokens.length - 1; i += 1) {
    if (tokens[i].type === 'lparen') depth += 1;
    else if (tokens[i].type === 'rparen') {
      depth -= 1;
      if (depth === 0) return false;
    }
  }
  return depth === 1;
}

function splitAtRootLogicalOp(tokens: FormatToken[], op: 'OR' | 'AND'): FormatToken[][] {
  const parts: FormatToken[][] = [];
  let current: FormatToken[] = [];
  let parenDepth = 0;
  let caseDepth = 0;
  let pendingBetweenAnd = false;

  for (const tok of tokens) {
    if (tok.type === 'lparen') {
      parenDepth += 1;
      current.push(tok);
      continue;
    }
    if (tok.type === 'rparen') {
      if (parenDepth > 0) parenDepth -= 1;
      current.push(tok);
      continue;
    }

    if (parenDepth === 0) {
      if (isWordToken(tok, 'CASE')) {
        caseDepth += 1;
      } else if (isWordToken(tok, 'END') && caseDepth > 0) {
        caseDepth -= 1;
      } else if (caseDepth === 0) {
        if (op === 'AND' && isWordToken(tok, 'BETWEEN')) {
          pendingBetweenAnd = true;
          current.push(tok);
          continue;
        }
        if (isWordToken(tok, op)) {
          if (op === 'AND' && pendingBetweenAnd) {
            pendingBetweenAnd = false;
            current.push(tok);
            continue;
          }
          parts.push(current);
          current = [];
          continue;
        }
      }
    }

    current.push(tok);
  }

  parts.push(current);
  return parts;
}

function evaluateComparison(
  left: ConstantLiteral,
  op: string,
  right: ConstantLiteral,
): 'true' | 'false' | 'unknown' {
  if (left.kind === 'null' || right.kind === 'null') {
    return 'unknown';
  }
  if (left.kind !== right.kind) {
    return 'unknown';
  }

  const eq = left.value === right.value;
  switch (op) {
    case '=':
      return eq ? 'true' : 'false';
    case '!=':
    case '<>':
      return eq ? 'false' : 'true';
    case '<':
      return left.value < right.value ? 'true' : 'false';
    case '<=':
      return left.value <= right.value ? 'true' : 'false';
    case '>':
      return left.value > right.value ? 'true' : 'false';
    case '>=':
      return left.value >= right.value ? 'true' : 'false';
    default:
      return 'unknown';
  }
}

type BoolEvalResult = 'true' | 'false' | 'unknown';

function evaluateBooleanTokens(rawTokens: FormatToken[]): BoolEvalResult {
  let tokens = rawTokens;
  while (areOuterParensBalanced(tokens)) {
    tokens = tokens.slice(1, -1);
  }

  if (tokens.length === 0) return 'unknown';

  const orParts = splitAtRootLogicalOp(tokens, 'OR');
  if (orParts.length > 1) {
    let allFalse = true;
    for (const part of orParts) {
      const res = evaluateBooleanTokens(part);
      if (res === 'true') return 'true';
      if (res !== 'false') allFalse = false;
    }
    return allFalse ? 'false' : 'unknown';
  }

  const andParts = splitAtRootLogicalOp(tokens, 'AND');
  if (andParts.length > 1) {
    let allTrue = true;
    for (const part of andParts) {
      const res = evaluateBooleanTokens(part);
      if (res === 'false') return 'false';
      if (res !== 'true') allTrue = false;
    }
    return allTrue ? 'true' : 'unknown';
  }

  if (isWordToken(tokens[0], 'NOT')) {
    const inner = evaluateBooleanTokens(tokens.slice(1));
    if (inner === 'true') return 'false';
    if (inner === 'false') return 'true';
    return 'unknown';
  }

  // Átomo constante isolado (TRUE, FALSE, 1, 0)
  const singleLiteral = parseConstantLiteral(tokens);
  if (singleLiteral) {
    if (singleLiteral.kind === 'boolean') return singleLiteral.value ? 'true' : 'false';
    if (singleLiteral.kind === 'number') return singleLiteral.value !== 0 ? 'true' : 'false';
    return 'unknown';
  }

  // Expressões IS [NOT] NULL / TRUE / FALSE
  const isIdx = findRootKeywordIndex(tokens, 'IS');
  if (isIdx > 0) {
    const leftLit = parseConstantLiteral(tokens.slice(0, isIdx));
    if (leftLit) {
      let cursor = isIdx + 1;
      let negated = false;
      if (isWordToken(tokens[cursor], 'NOT')) {
        negated = true;
        cursor += 1;
      }
      const targetTok = tokens[cursor];
      if (cursor === tokens.length - 1 && targetTok) {
        if (isWordToken(targetTok, 'NULL')) {
          const isNull = leftLit.kind === 'null';
          return (negated ? !isNull : isNull) ? 'true' : 'false';
        }
        if (isWordToken(targetTok, 'TRUE') && leftLit.kind === 'boolean') {
          const match = leftLit.value === true;
          return (negated ? !match : match) ? 'true' : 'false';
        }
        if (isWordToken(targetTok, 'FALSE') && leftLit.kind === 'boolean') {
          const match = leftLit.value === false;
          return (negated ? !match : match) ? 'true' : 'false';
        }
      }
    }
  }

  // Comparações binárias entre constantes: 1 = 1, 'a' = 'a', 1 <> 2, 2 > 1
  for (let i = 1; i < tokens.length - 1; i += 1) {
    const tok = tokens[i];
    if (
      tok.type === 'operator' &&
      (tok.value === '=' ||
        tok.value === '!=' ||
        tok.value === '<>' ||
        tok.value === '<' ||
        tok.value === '<=' ||
        tok.value === '>' ||
        tok.value === '>=')
    ) {
      const leftLit = parseConstantLiteral(tokens.slice(0, i));
      const rightLit = parseConstantLiteral(tokens.slice(i + 1));
      if (leftLit && rightLit) {
        return evaluateComparison(leftLit, tok.value, rightLit);
      }
      return 'unknown';
    }
  }

  return 'unknown';
}

function buildEstimateFromTokens(
  sql: string,
  allTokens: FormatToken[],
  stmtTokens: FormatToken[],
): EstimateSqlResult {
  if (stmtTokens.length === 0) {
    return { ok: false, reason: 'Nenhuma instrução SQL reconhecida para estimativa.' };
  }

  if (isWordToken(stmtTokens[0], 'WITH')) {
    return {
      ok: false,
      reason: 'Estimativa automática indisponível para comandos precedidos por subconsultas nomeadas (WITH).',
    };
  }

  const head = stmtTokens[0];
  if (!isWordToken(head, 'DELETE') && !isWordToken(head, 'UPDATE')) {
    return {
      ok: false,
      reason: 'A estimativa de linhas afetadas está disponível apenas para comandos DELETE ou UPDATE.',
    };
  }

  const isDelete = isWordToken(head, 'DELETE');
  let cursor = 1;

  if (isWordToken(stmtTokens[cursor], 'TOP')) {
    return {
      ok: false,
      reason: 'Estimativa automática indisponível para comandos com cláusula TOP.',
    };
  }

  if (isDelete && isWordToken(stmtTokens[cursor], 'FROM')) {
    cursor += 1;
  }

  if (isWordToken(stmtTokens[cursor], 'ONLY')) {
    cursor += 1;
  }

  const tableIdent = readQualifiedIdentifier(stmtTokens, cursor);
  if (!tableIdent) {
    return {
      ok: false,
      reason: 'Não foi possível identificar a tabela alvo com segurança para estimativa.',
    };
  }

  const targetTable = renderTokensSlice(sql, tableIdent.identTokens, allTokens);
  cursor = tableIdent.nextIndex;

  // Alias opcional
  let aliasText = '';
  if (isWordToken(stmtTokens[cursor], 'AS')) {
    cursor += 1;
    if (!isIdentLikeToken(stmtTokens[cursor])) {
      return {
        ok: false,
        reason: 'Sintaxe de alias não suportada para estimativa automática.',
      };
    }
    aliasText = stmtTokens[cursor].value;
    cursor += 1;
  } else if (
    cursor < stmtTokens.length &&
    isIdentLikeToken(stmtTokens[cursor]) &&
    !ALIAS_STOP_KEYWORDS.has(stmtTokens[cursor].upper)
  ) {
    aliasText = stmtTokens[cursor].value;
    cursor += 1;
  }

  if (isDelete) {
    const nextTok = stmtTokens[cursor];
    if (
      nextTok &&
      (nextTok.type === 'comma' ||
        isWordToken(nextTok, 'USING') ||
        isWordToken(nextTok, 'JOIN') ||
        isWordToken(nextTok, 'INNER') ||
        isWordToken(nextTok, 'LEFT') ||
        isWordToken(nextTok, 'RIGHT') ||
        isWordToken(nextTok, 'FULL') ||
        isWordToken(nextTok, 'CROSS'))
    ) {
      return {
        ok: false,
        reason: 'Estimativa automática indisponível para exclusões com múltiplas tabelas ou JOIN.',
      };
    }
  } else {
    const nextTok = stmtTokens[cursor];
    if (!isWordToken(nextTok, 'SET')) {
      return {
        ok: false,
        reason: 'Estimativa automática indisponível para atualizações com JOIN ou múltiplas tabelas.',
      };
    }
  }

  // Rejeitar JOIN, FROM em UPDATE, LIMIT ou FETCH no nível raiz
  let parenDepth = 0;
  for (let i = cursor; i < stmtTokens.length; i += 1) {
    const tok = stmtTokens[i];
    if (tok.type === 'lparen') {
      parenDepth += 1;
      continue;
    }
    if (tok.type === 'rparen') {
      if (parenDepth > 0) parenDepth -= 1;
      continue;
    }
    if (parenDepth === 0) {
      if (isWordToken(tok, 'JOIN') || isWordToken(tok, 'USING')) {
        return {
          ok: false,
          reason: 'Estimativa automática indisponível para comandos com JOIN ou USING.',
        };
      }
      if (!isDelete && isWordToken(tok, 'FROM')) {
        return {
          ok: false,
          reason: 'Estimativa automática indisponível para UPDATE com cláusula FROM.',
        };
      }
      if (isWordToken(tok, 'LIMIT') || isWordToken(tok, 'FETCH')) {
        return {
          ok: false,
          reason: 'Estimativa automática indisponível para comandos com LIMIT ou FETCH.',
        };
      }
    }
  }

  const whereIdx = findRootKeywordIndex(stmtTokens, 'WHERE', cursor);
  let whereSql = '';
  if (whereIdx !== -1) {
    const whereTokens = extractWhereClauseTokens(stmtTokens, whereIdx);
    if (whereTokens.length === 0) {
      return {
        ok: false,
        reason: 'Não foi possível isolar a condição WHERE com segurança.',
      };
    }
    const hasUnsafeToken = whereTokens.some(
      (tok) =>
        tok.type === 'semicolon' ||
        ((tok.type === 'keyword' || tok.type === 'identifier') &&
          UNSAFE_ESTIMATE_KEYWORDS.has(tok.upper)),
    );
    if (hasUnsafeToken) {
      return {
        ok: false,
        reason: 'A cláusula WHERE contém instruções não elegíveis para estimativa somente leitura.',
      };
    }
    whereSql = renderTokensSlice(sql, whereTokens, allTokens);
  }

  const fromTarget = aliasText ? `${targetTable} ${aliasText}` : targetTable;
  const estimateSql = whereSql
    ? `SELECT COUNT(*) AS total_estimado FROM ${fromTarget} WHERE ${whereSql}`
    : `SELECT COUNT(*) AS total_estimado FROM ${fromTarget}`;

  return { ok: true, sql: estimateSql, targetTable };
}

/**
 * Converte uma instrução DELETE ou UPDATE simples em consulta somente leitura SELECT COUNT(*) para prévia segura.
 */
export function buildAffectedRowsEstimateSql(sql: string): EstimateSqlResult {
  const trimmed = sql.trim();
  if (!trimmed) {
    return { ok: false, reason: 'Nenhuma instrução SQL informada para estimativa.' };
  }

  const allTokens = lexSqlForFormat(trimmed);
  const statements = splitSignificantStatements(allTokens);
  if (statements.length !== 1) {
    return {
      ok: false,
      reason: 'A prévia direta aceita apenas uma instrução SQL por vez.',
    };
  }

  return buildEstimateFromTokens(trimmed, allTokens, statements[0]);
}

function extractDropTarget(stmtTokens: FormatToken[]): string | undefined {
  let cursor = 1;
  if (isWordToken(stmtTokens[cursor], 'TEMPORARY')) cursor += 1;
  if (isWordToken(stmtTokens[cursor], 'MATERIALIZED')) cursor += 1;
  if (
    stmtTokens[cursor] &&
    (stmtTokens[cursor].type === 'keyword' || stmtTokens[cursor].type === 'identifier') &&
    DROP_OBJECT_TYPES.has(stmtTokens[cursor].upper)
  ) {
    cursor += 1;
  }
  if (isWordToken(stmtTokens[cursor], 'IF') && isWordToken(stmtTokens[cursor + 1], 'EXISTS')) {
    cursor += 2;
  }
  return readQualifiedIdentifier(stmtTokens, cursor)?.name;
}

function extractTruncateTarget(stmtTokens: FormatToken[]): string | undefined {
  let cursor = 1;
  if (isWordToken(stmtTokens[cursor], 'TABLE')) cursor += 1;
  if (isWordToken(stmtTokens[cursor], 'ONLY')) cursor += 1;
  return readQualifiedIdentifier(stmtTokens, cursor)?.name;
}

function extractModifyTarget(stmtTokens: FormatToken[], isDelete: boolean): string | undefined {
  let cursor = 1;
  if (isWordToken(stmtTokens[cursor], 'TOP')) {
    cursor += 1;
    if (stmtTokens[cursor]?.type === 'lparen') {
      const closeIdx = findMatchingParen(stmtTokens, cursor);
      if (closeIdx !== -1) cursor = closeIdx + 1;
    } else {
      cursor += 1;
    }
  }
  if (isDelete && isWordToken(stmtTokens[cursor], 'FROM')) cursor += 1;
  if (isWordToken(stmtTokens[cursor], 'ONLY')) cursor += 1;
  return readQualifiedIdentifier(stmtTokens, cursor)?.name;
}

function analyzeSingleCommandTokens(
  rawSql: string,
  allTokens: FormatToken[],
  stmtTokens: FormatToken[],
  statementIndex: number,
  hasCte: boolean,
  isFullStatementWithoutCte: boolean,
): DestructiveFinding | null {
  if (stmtTokens.length === 0) return null;
  const head = stmtTokens[0];

  if (isWordToken(head, 'DROP')) {
    const targetTable = extractDropTarget(stmtTokens);
    return {
      kind: 'drop',
      severity: 'critical',
      statementIndex,
      statementType: 'DROP',
      targetTable,
      hasCte,
      reason: 'Comando de remoção estrutural permanente detectado.',
      summary: targetTable ? `DROP (${targetTable})` : 'DROP estrutural',
    };
  }

  if (isWordToken(head, 'TRUNCATE')) {
    const targetTable = extractTruncateTarget(stmtTokens);
    return {
      kind: 'truncate',
      severity: 'critical',
      statementIndex,
      statementType: 'TRUNCATE',
      targetTable,
      hasCte,
      reason: 'Comando de esvaziamento completo de tabela detectado.',
      summary: targetTable ? `TRUNCATE (${targetTable})` : 'TRUNCATE de tabela',
    };
  }

  const isDelete = isWordToken(head, 'DELETE');
  const isUpdate = isWordToken(head, 'UPDATE');
  if (!isDelete && !isUpdate) {
    return null;
  }

  const targetTable = extractModifyTarget(stmtTokens, isDelete);
  const whereIdx = findRootKeywordIndex(stmtTokens, 'WHERE', 1);
  let findingKind: DestructiveKind | null = null;
  let reason = '';

  if (whereIdx === -1) {
    findingKind = isDelete ? 'delete_without_where' : 'update_without_where';
    reason = isDelete
      ? hasCte
        ? 'Comando DELETE precedido por expressão WITH sem cláusula WHERE pode apagar todos os registros.'
        : 'Comando de exclusão sem filtro WHERE pode apagar todos os registros.'
      : hasCte
        ? 'Comando UPDATE precedido por expressão WITH sem cláusula WHERE pode alterar todos os registros.'
        : 'Comando de atualização sem filtro WHERE pode alterar todos os registros.';
  } else {
    const whereTokens = extractWhereClauseTokens(stmtTokens, whereIdx);
    if (evaluateBooleanTokens(whereTokens) === 'true') {
      findingKind = isDelete ? 'delete_tautological_where' : 'update_tautological_where';
      reason = isDelete
        ? 'Comando de exclusão com condição WHERE sempre verdadeira pode apagar todos os registros.'
        : 'Comando de atualização com condição WHERE sempre verdadeira pode alterar todos os registros.';
    }
  }

  if (!findingKind) {
    return null;
  }

  const estimate = isFullStatementWithoutCte
    ? buildEstimateFromTokens(rawSql, allTokens, stmtTokens)
    : {
        ok: false as const,
        reason:
          'Estimativa automática indisponível para comandos precedidos por subconsultas nomeadas (WITH).',
      };

  const prefix = hasCte ? 'WITH ... ' : '';
  const actionName = isDelete ? 'DELETE' : 'UPDATE';
  const whereTag =
    findingKind === 'delete_tautological_where' || findingKind === 'update_tautological_where'
      ? 'com WHERE sempre verdadeiro'
      : 'sem WHERE';

  return {
    kind: findingKind,
    severity: isDelete ? 'critical' : 'high',
    statementIndex,
    statementType: actionName,
    targetTable,
    hasCte,
    reason,
    summary: targetTable
      ? `${prefix}${actionName} em ${targetTable} (${whereTag})`
      : `${prefix}${actionName} (${whereTag})`,
    ...(estimate.ok
      ? { estimateSql: estimate.sql }
      : { estimateUnavailableReason: estimate.reason }),
  };
}

/**
 * Analisa todas as instruções SQL (inclusive precedidas por WITH e múltiplas instruções) contra riscos destrutivos.
 */
export function detectDestructiveSql(sql: string): DestructiveSqlAnalysis {
  if (!sql.trim()) {
    return { isDestructive: false, findings: [], totalStatements: 0 };
  }

  const allTokens = lexSqlForFormat(sql);
  const statements = splitSignificantStatements(allTokens);
  const findings: DestructiveFinding[] = [];

  statements.forEach((stmtTokens, index) => {
    const statementIndex = index + 1;
    const { mainTokens, cteBodies, hasCte } = unwrapWithClause(stmtTokens);

    for (const cteBody of cteBodies) {
      const cteFinding = analyzeSingleCommandTokens(
        sql,
        allTokens,
        cteBody,
        statementIndex,
        true,
        false,
      );
      if (cteFinding) {
        findings.push(cteFinding);
      }
    }

    const mainFinding = analyzeSingleCommandTokens(
      sql,
      allTokens,
      mainTokens,
      statementIndex,
      hasCte,
      !hasCte,
    );
    if (mainFinding) {
      findings.push(mainFinding);
    }
  });

  if (findings.length === 0) {
    return { isDestructive: false, findings: [], totalStatements: statements.length };
  }

  const severity: DestructiveSeverity = findings.some((f) => f.severity === 'critical')
    ? 'critical'
    : 'high';
  const reason =
    findings.length === 1
      ? findings[0].reason
      : `Foram detectados ${findings.length} comandos de alto risco neste bloco de execução.`;

  return {
    isDestructive: true,
    reason,
    severity,
    findings,
    totalStatements: statements.length,
  };
}

/**
 * Monta consulta de pré-visualização rápida para tabela ou view conforme o dialeto do motor.
 */
export function buildSelectPreviewSql(
  engine: DatabaseEngine,
  name: string,
  schema?: string,
  limit = 100,
): string {
  const quote = (id: string) => {
    switch (engine) {
      case 'postgresql':
        return `"${id.replace(/"/g, '""')}"`;
      case 'mysql':
        return `\`${id.replace(/`/g, '``')}\``;
      case 'mssql':
        return `[${id.replace(/\]/g, ']]')}]`;
    }
  };

  const target = schema ? `${quote(schema)}.${quote(name)}` : quote(name);
  if (engine === 'mssql') {
    return `SELECT TOP ${limit} *\nFROM ${target};`;
  }
  return `SELECT *\nFROM ${target}\nLIMIT ${limit};`;
}

/**
 * Extrai a instrução SQL isolada sob a posição do cursor (separada por ';'), ignorando strings e comentários.
 */
export function extractStatementAtCursor(sql: string, cursorPos: number): string {
  if (!sql.trim()) return '';

  const statements: Array<{ text: string; start: number; end: number }> = [];
  let stmtStart = 0;
  let i = 0;

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (ch === '-' && next === '-') {
      const end = sql.indexOf('\n', i);
      i = end === -1 ? sql.length : end + 1;
      continue;
    }

    if (ch === '/' && next === '*') {
      const closeIdx = sql.indexOf('*/', i + 2);
      i = closeIdx === -1 ? sql.length : closeIdx + 2;
      continue;
    }

    if (ch === "'") {
      let end = i + 1;
      while (end < sql.length) {
        if (sql[end] === "'" && sql[end + 1] === "'") {
          end += 2;
          continue;
        }
        if (sql[end] === "'") {
          end += 1;
          break;
        }
        end += 1;
      }
      i = end;
      continue;
    }

    if (ch === ';') {
      const rawSlice = sql.slice(stmtStart, i);
      if (rawSlice.trim()) {
        statements.push({
          text: rawSlice.trim(),
          start: stmtStart,
          end: i,
        });
      }
      stmtStart = i + 1;
    }

    i += 1;
  }

  const tailSlice = sql.slice(stmtStart);
  if (tailSlice.trim()) {
    statements.push({
      text: tailSlice.trim(),
      start: stmtStart,
      end: sql.length,
    });
  }

  if (statements.length === 0) return '';

  const clampedCursor = Math.max(0, Math.min(cursorPos, sql.length));
  const exact = statements.find(
    (stmt) => clampedCursor >= stmt.start && clampedCursor <= stmt.end,
  );
  if (exact) return exact.text;

  // Caso o cursor esteja após ';' ou em linhas vazias entre/após instruções, pega a anterior mais próxima.
  let previous: { text: string; start: number; end: number } | undefined;
  for (const stmt of statements) {
    if (stmt.end < clampedCursor) {
      previous = stmt;
    }
  }
  return previous?.text ?? statements[0].text;
}

export type SqlOperationCategory = 'read' | 'dml' | 'ddl' | 'transaction' | 'other';
export type TransactionControlCommand = 'begin' | 'commit' | 'rollback' | null;

export interface SqlTransactionClassification {
  category: SqlOperationCategory;
  entryType: TransactionLogEntryType;
  commandVerb: string;
  requiresTransactionInSmartMode: boolean;
  isWriteOperation: boolean;
  controlCommand: TransactionControlCommand;
  statementCount: number;
}

const DML_VERBS = new Set<string>(['INSERT', 'UPDATE', 'DELETE', 'MERGE', 'REPLACE', 'UPSERT']);
const DDL_VERBS = new Set<string>(['CREATE', 'ALTER', 'DROP', 'TRUNCATE', 'RENAME', 'COMMENT']);
const READ_VERBS = new Set<string>([
  'SELECT',
  'SHOW',
  'DESCRIBE',
  'DESC',
  'EXPLAIN',
  'VALUES',
  'TABLE',
  'PRAGMA',
]);

function detectSingleStatementControlCommand(stmtTokens: FormatToken[]): TransactionControlCommand {
  if (stmtTokens.length === 0) return null;
  const first = stmtTokens[0];
  const second = stmtTokens[1];

  if (isWordToken(first, 'BEGIN')) {
    // Evita confundir blocos procedurais BEGIN ... END com BEGIN TRANSACTION
    if (stmtTokens.length === 1) return 'begin';
    if (
      isWordToken(second, 'TRANSACTION') ||
      isWordToken(second, 'TRAN') ||
      isWordToken(second, 'WORK') ||
      isWordToken(second, 'ISOLATION') ||
      isWordToken(second, 'READ')
    ) {
      return 'begin';
    }
    return null;
  }

  if (isWordToken(first, 'START') && isWordToken(second, 'TRANSACTION')) {
    return 'begin';
  }

  if (isWordToken(first, 'COMMIT')) {
    return 'commit';
  }

  if (isWordToken(first, 'ROLLBACK')) {
    // ROLLBACK TO [SAVEPOINT] não encerra a transação inteira
    if (isWordToken(second, 'TO')) {
      return null;
    }
    return 'rollback';
  }

  return null;
}

function mapVerbToLogEntryType(verb: string, category: SqlOperationCategory): TransactionLogEntryType {
  if (verb === 'SELECT' || category === 'read') return 'SELECT';
  if (verb === 'INSERT' || verb === 'REPLACE' || verb === 'UPSERT') return 'INSERT';
  if (verb === 'UPDATE' || verb === 'MERGE') return 'UPDATE';
  if (verb === 'DELETE') return 'DELETE';
  if (category === 'ddl') return 'DDL';
  if (verb === 'BEGIN' || verb === 'START') return 'BEGIN';
  if (verb === 'COMMIT') return 'COMMIT';
  if (verb === 'ROLLBACK') return 'ROLLBACK';
  return 'OTHER';
}

/**
 * Classifica instruções SQL (ignorando comentários e strings literais) para o modo Commit inteligente e o Log de Transações.
 */
export function classifySqlForTransaction(sql: string): SqlTransactionClassification {
  const trimmed = sql.trim();
  if (!trimmed) {
    return {
      category: 'other',
      entryType: 'OTHER',
      commandVerb: 'OTHER',
      requiresTransactionInSmartMode: false,
      isWriteOperation: false,
      controlCommand: null,
      statementCount: 0,
    };
  }

  const allTokens = lexSqlForFormat(trimmed);
  const statements = splitSignificantStatements(allTokens);
  if (statements.length === 0) {
    return {
      category: 'other',
      entryType: 'OTHER',
      commandVerb: 'OTHER',
      requiresTransactionInSmartMode: false,
      isWriteOperation: false,
      controlCommand: null,
      statementCount: 0,
    };
  }

  if (statements.length === 1) {
    const controlCommand = detectSingleStatementControlCommand(statements[0]);
    if (controlCommand) {
      const verb = controlCommand.toUpperCase();
      return {
        category: 'transaction',
        entryType: mapVerbToLogEntryType(verb, 'transaction'),
        commandVerb: verb,
        requiresTransactionInSmartMode: false,
        isWriteOperation: false,
        controlCommand,
        statementCount: 1,
      };
    }
  }

  let firstVerb = '';
  let detectedWriteVerb = '';
  let hasDml = false;
  let hasDdl = false;
  let allReads = true;

  for (const stmtTokens of statements) {
    const { mainTokens, cteBodies } = unwrapWithClause(stmtTokens);
    const candidateGroups = [...cteBodies, mainTokens];

    for (const group of candidateGroups) {
      const head = group[0];
      if (!head || (head.type !== 'keyword' && head.type !== 'identifier')) continue;
      const verb = head.upper;
      if (!firstVerb) firstVerb = verb;

      if (DML_VERBS.has(verb)) {
        hasDml = true;
        allReads = false;
        if (!detectedWriteVerb) detectedWriteVerb = verb;
      } else if (DDL_VERBS.has(verb)) {
        hasDdl = true;
        allReads = false;
        if (!detectedWriteVerb) detectedWriteVerb = verb;
      } else if (!READ_VERBS.has(verb)) {
        allReads = false;
      }
    }
  }

  if (hasDml || hasDdl) {
    const category: SqlOperationCategory = hasDml ? 'dml' : 'ddl';
    const commandVerb = detectedWriteVerb || firstVerb || 'OTHER';
    return {
      category,
      entryType: mapVerbToLogEntryType(commandVerb, category),
      commandVerb,
      requiresTransactionInSmartMode: true,
      isWriteOperation: true,
      controlCommand: null,
      statementCount: statements.length,
    };
  }

  if (allReads && firstVerb) {
    return {
      category: 'read',
      entryType: 'SELECT',
      commandVerb: firstVerb,
      requiresTransactionInSmartMode: false,
      isWriteOperation: false,
      controlCommand: null,
      statementCount: statements.length,
    };
  }

  const commandVerb = firstVerb || 'OTHER';
  return {
    category: 'other',
    entryType: 'OTHER',
    commandVerb,
    requiresTransactionInSmartMode: false,
    isWriteOperation: false,
    controlCommand: null,
    statementCount: statements.length,
  };
}

export const AUTO_REFRESH_PRESET_SECONDS = [5, 10, 30, 60, 300] as const;
export const AUTO_REFRESH_MIN_SECONDS = 2;
export const AUTO_REFRESH_MAX_SECONDS = 3600;

export interface AutoRefreshValidationResult {
  allowed: boolean;
  reason?: string;
}

const DISALLOWED_AUTO_REFRESH_VERBS = new Set<string>([
  'EXEC',
  'EXECUTE',
  'CALL',
  'DO',
  'MERGE',
  'COPY',
  'GRANT',
  'REVOKE',
  'LOCK',
]);

function hasRootSelectInto(tokens: FormatToken[]): boolean {
  if (tokens.length === 0) return false;
  const head = tokens[0];
  if (!isWordToken(head, 'SELECT')) return false;

  let parenDepth = 0;
  for (let i = 1; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok.type === 'lparen') {
      parenDepth += 1;
      continue;
    }
    if (tok.type === 'rparen') {
      if (parenDepth > 0) parenDepth -= 1;
      continue;
    }
    if (parenDepth === 0 && isWordToken(tok, 'INTO')) {
      return true;
    }
  }
  return false;
}

/**
 * Limita e arredonda o intervalo de atualização automática dentro dos limites seguros em segundos.
 */
export function clampAutoRefreshInterval(seconds: number): number {
  if (!Number.isFinite(seconds)) return AUTO_REFRESH_PRESET_SECONDS[0];
  return Math.min(AUTO_REFRESH_MAX_SECONDS, Math.max(AUTO_REFRESH_MIN_SECONDS, Math.round(seconds)));
}

/**
 * Formata um intervalo em segundos para exibição amigável na interface (ex.: 5s, 30s, 5 min).
 */
export function formatAutoRefreshIntervalLabel(seconds: number): string {
  const safe = clampAutoRefreshInterval(seconds);
  if (safe >= 60 && safe % 60 === 0) {
    const minutes = safe / 60;
    return `${minutes} min`;
  }
  return `${safe}s`;
}

/**
 * Valida estritamente (allowlist) se a instrução SQL é apenas de leitura e segura para atualização automática.
 * Reaproveita classifySqlForTransaction() e bloqueia explicitamente SELECT ... INTO e comandos procedurais.
 */
export function validateSqlForAutoRefresh(sql: string): AutoRefreshValidationResult {
  const trimmed = sql.trim();
  if (!trimmed) {
    return {
      allowed: false,
      reason: 'Informe ou selecione uma consulta de leitura antes de ativar a atualização automática.',
    };
  }

  const classification = classifySqlForTransaction(trimmed);
  if (classification.category !== 'read') {
    if (classification.category === 'dml') {
      return {
        allowed: false,
        reason:
          'A atualização automática aceita apenas consultas de leitura. Instruções que alteram registros não são permitidas.',
      };
    }
    if (classification.category === 'ddl') {
      return {
        allowed: false,
        reason:
          'A atualização automática aceita apenas consultas de leitura. Instruções que alteram a estrutura do banco não são permitidas.',
      };
    }
    if (classification.category === 'transaction') {
      return {
        allowed: false,
        reason:
          'Comandos de controle de transação não podem ser executados na atualização automática.',
      };
    }
    return {
      allowed: false,
      reason:
        'A atualização automática aceita apenas consultas de leitura. Comandos procedurais ou não reconhecidos não são permitidos.',
    };
  }

  const allTokens = lexSqlForFormat(trimmed);
  const statements = splitSignificantStatements(allTokens);
  if (statements.length === 0) {
    return {
      allowed: false,
      reason: 'Nenhuma consulta de leitura válida foi encontrada para atualização automática.',
    };
  }

  for (const stmtTokens of statements) {
    const { mainTokens, cteBodies } = unwrapWithClause(stmtTokens);
    const groups = [...cteBodies, mainTokens];

    for (const group of groups) {
      const head = group[0];
      if (!head) continue;
      if (
        (head.type === 'keyword' || head.type === 'identifier') &&
        DISALLOWED_AUTO_REFRESH_VERBS.has(head.upper)
      ) {
        return {
          allowed: false,
          reason:
            'A atualização automática aceita apenas consultas de leitura. Chamadas de procedimentos ou comandos externos não são permitidos.',
        };
      }
      if (hasRootSelectInto(group)) {
        return {
          allowed: false,
          reason:
            'Consultas que gravam resultados em tabela ou arquivo externo não são permitidas na atualização automática.',
        };
      }
    }
  }

  return { allowed: true };
}
