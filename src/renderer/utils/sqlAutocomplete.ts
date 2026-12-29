import type { ColumnMetadata } from '../../shared/database';

export type AutocompleteItemKind =
  | 'keyword'
  | 'function'
  | 'database'
  | 'schema'
  | 'table'
  | 'view'
  | 'cte'
  | 'alias'
  | 'column'
  | 'join_condition';

export type AutocompleteEmptyStateKind =
  | 'no_connection'
  | 'missing_database'
  | 'unknown_table_or_alias';

export interface AutocompleteEmptyState {
  kind: AutocompleteEmptyStateKind;
  title: string;
  description: string;
  referenceName?: string;
  showDatabasePicker?: boolean;
}

export type SqlAliasOrigin = 'table' | 'cte' | 'subquery';

export interface SqlAliasBinding {
  alias: string;
  targetTable: string;
  targetSchema?: string;
  targetDatabase?: string;
  targetRawName: string;
  origin: SqlAliasOrigin;
  viaJoin: boolean;
  isParentScope?: boolean;
  declarationStart?: number;
  declarationEnd?: number;
}

export interface SqlScopeContext {
  start: number;
  end: number;
  parentIndex: number | null;
  tables: TableReference[];
  aliases: SqlAliasBinding[];
}

export interface SqlStatementContext {
  index: number;
  start: number;
  end: number;
  endedWithSemicolon: boolean;
  ctes: CteDefinition[];
  tables: TableReference[];
  aliases: SqlAliasBinding[];
  scopes: SqlScopeContext[];
}

export interface AutocompleteAliasDetail {
  alias: string;
  targetTable: string;
  targetSchema?: string;
  targetDatabase?: string;
  origin: SqlAliasOrigin;
  viaJoin?: boolean;
  isParentScope?: boolean;
  columnCount?: number;
}

export type SqlTableAliasStyle = 'initials' | 'prefix';

export function isSqlTableAliasStyle(value: unknown): value is SqlTableAliasStyle {
  return value === 'initials' || value === 'prefix';
}

export interface AutocompleteInsertionResult {
  nextSql: string;
  nextCursorPos: number;
  nextSelectionStart?: number;
  nextSelectionEnd?: number;
  reopenAutocomplete: boolean;
  /** Indica que o autocomplete reaberto deve sugerir `ON` / condições de junção após a tabela/alias inserido sem substituir a seleção. */
  pendingJoinOn?: boolean;
}

export interface AutocompleteColumnDetail {
  dataType: string;
  nullable?: boolean;
  defaultValue?: string | null;
  isPrimaryKey?: boolean;
  isForeignKey?: boolean;
  foreignKeyTarget?: string;
  tableName?: string;
  tableAlias?: string;
  schema?: string;
  database?: string;
}

export interface AutocompleteItem {
  label: string;
  insertText?: string;
  kind: AutocompleteItemKind;
  detail?: string;
  database?: string;
  schema?: string;
  table?: string;
  columnMeta?: AutocompleteColumnDetail;
  aliasMeta?: AutocompleteAliasDetail;
  /** Índices (0-based) em `label` que corresponderam à busca atual (usado para destaque visual). */
  matchedIndices?: number[];
}

export type AutocompleteClause =
  | 'statement_start'
  | 'select'
  | 'from'
  | 'post_from'
  | 'join'
  | 'post_join'
  | 'on'
  | 'where'
  | 'group_by'
  | 'having'
  | 'order_by'
  | 'update_target'
  | 'set'
  | 'insert_target'
  | 'insert_columns'
  | 'delete_from'
  | 'limit'
  | 'fallback';

export interface TableReference {
  database?: string;
  schema?: string;
  table: string;
  alias?: string;
  rawName: string;
  isCte?: boolean;
  isDerived?: boolean;
  cteColumns?: ColumnMetadata[];
  /** Indica se a referência foi escrita em uma cláusula JOIN */
  viaJoin?: boolean;
  /** Offsets absolutos da declaração da tabela/schema/banco/alias (reuso semântico) */
  databaseStart?: number;
  databaseEnd?: number;
  schemaStart?: number;
  schemaEnd?: number;
  tableStart?: number;
  tableEnd?: number;
  aliasStart?: number;
  aliasEnd?: number;
}

export interface CteDefinition {
  name: string;
  columns: ColumnMetadata[];
  nameStart?: number;
  nameEnd?: number;
}

export interface AutocompleteContextFilter {
  activeDatabase?: string;
  activeSchema?: string;
  connectionId?: string;
  /** Lista de bases disponíveis para sugestões cross-database e supressão inteligente de aviso. */
  availableDatabases?: readonly string[];
  /** Mapa de colunas cacheadas por chave (connectionId::db::schema::table) ou (schema.table / table) */
  columnsByTableKey?: Readonly<Record<string, readonly ColumnMetadata[]>>;
  /** Padrão de caixa para palavras-chave e funções SQL nativas (Clássico = upper, South = lower) */
  keywordCase?: 'upper' | 'lower';
  maxResults?: number;
}

export interface SqlCursorAnalysis {
  inCommentOrString: boolean;
  clause: AutocompleteClause;
  prefix: string;
  replaceStart: number;
  openDelimiter: '[' | '"' | '`' | null;
  qualifiers: string[];
  tablesInScope: TableReference[];
  parentTablesInScope: TableReference[];
  aliasesInScope: SqlAliasBinding[];
  ctesInScope: CteDefinition[];
  hasFromClause: boolean;
  /** Posição absoluta do início da instrução isolada */
  statementStart: number;
  /** Posição absoluta do fim da instrução isolada */
  statementEnd: number;
}

export interface AutocompleteResult {
  items: AutocompleteItem[];
  analysis: SqlCursorAnalysis;
}

type LexTokenKind =
  | 'word'
  | 'quoted'
  | 'string'
  | 'comment'
  | 'number'
  | 'lparen'
  | 'rparen'
  | 'comma'
  | 'dot'
  | 'semicolon'
  | 'star'
  | 'operator';

interface LexToken {
  kind: LexTokenKind;
  raw: string;
  value: string;
  upper: string;
  start: number;
  end: number;
  closed: boolean;
}

const STATEMENT_START_KEYWORDS: readonly string[] = [
  'SELECT',
  'WITH',
  'INSERT',
  'UPDATE',
  'DELETE',
  'CREATE',
  'ALTER',
  'DROP',
  'TRUNCATE',
];

const SELECT_MODIFIER_KEYWORDS: readonly string[] = [
  'DISTINCT',
  'TOP',
  'ALL',
  'AS',
  'FROM',
  'CASE',
  'WHEN',
  'THEN',
  'ELSE',
  'END',
  'NULL',
];

const SQL_FUNCTIONS: readonly string[] = [
  'COUNT',
  'SUM',
  'AVG',
  'MIN',
  'MAX',
  'COALESCE',
  'CAST',
  'UPPER',
  'LOWER',
  'TRIM',
  'SUBSTRING',
  'LENGTH',
  'ROUND',
  'ABS',
  'NOW',
  'CURRENT_TIMESTAMP',
];

const AGGREGATE_FUNCTIONS = new Set<string>(['COUNT', 'SUM', 'AVG', 'MIN', 'MAX']);

const POST_FROM_KEYWORDS: readonly string[] = [
  'WHERE',
  'INNER JOIN',
  'LEFT JOIN',
  'RIGHT JOIN',
  'FULL OUTER JOIN',
  'CROSS JOIN',
  'JOIN',
  'GROUP BY',
  'ORDER BY',
  'LIMIT',
  'UNION',
  'UNION ALL',
  'AS',
];

const POST_JOIN_KEYWORDS: readonly string[] = [
  'ON',
  'USING',
  'WHERE',
  'INNER JOIN',
  'LEFT JOIN',
  'RIGHT JOIN',
  'JOIN',
  'GROUP BY',
  'ORDER BY',
  'LIMIT',
  'AS',
];

const WHERE_KEYWORDS: readonly string[] = [
  'AND',
  'OR',
  'NOT',
  'IN',
  'IS',
  'NULL',
  'LIKE',
  'ILIKE',
  'BETWEEN',
  'EXISTS',
  'CASE',
  'WHEN',
  'THEN',
  'ELSE',
  'END',
  'GROUP BY',
  'ORDER BY',
  'LIMIT',
];

const ON_KEYWORDS: readonly string[] = ['AND', 'OR', 'NOT', 'IS', 'NULL', 'IN', 'BETWEEN'];

const ORDER_BY_KEYWORDS: readonly string[] = ['ASC', 'DESC', 'LIMIT', 'OFFSET'];

const GROUP_BY_KEYWORDS: readonly string[] = ['HAVING', 'ORDER BY', 'LIMIT'];

const SET_KEYWORDS: readonly string[] = ['WHERE', 'NULL', 'DEFAULT', 'CASE', 'COALESCE'];

const FALLBACK_KEYWORDS: readonly string[] = [
  'SELECT',
  'FROM',
  'WHERE',
  'JOIN',
  'INNER JOIN',
  'LEFT JOIN',
  'ON',
  'AND',
  'OR',
  'GROUP BY',
  'HAVING',
  'ORDER BY',
  'LIMIT',
  'UPDATE',
  'SET',
  'INSERT INTO',
  'DELETE FROM',
  'WITH',
  'AS',
];

/**
 * Palavras reservadas e table hints que NUNCA podem ser interpretados como alias de tabela.
 */
export const NON_ALIAS_KEYWORDS = new Set<string>([
  'SELECT',
  'FROM',
  'WHERE',
  'JOIN',
  'INNER',
  'LEFT',
  'RIGHT',
  'FULL',
  'OUTER',
  'CROSS',
  'NATURAL',
  'STRAIGHT_JOIN',
  'APPLY',
  'ON',
  'USING',
  'GROUP',
  'BY',
  'HAVING',
  'ORDER',
  'ASC',
  'DESC',
  'LIMIT',
  'OFFSET',
  'FETCH',
  'NEXT',
  'FIRST',
  'ROWS',
  'ROW',
  'ONLY',
  'UNION',
  'INTERSECT',
  'EXCEPT',
  'ALL',
  'DISTINCT',
  'SET',
  'VALUES',
  'INTO',
  'AS',
  'AND',
  'OR',
  'NOT',
  'IN',
  'IS',
  'NULL',
  'LIKE',
  'ILIKE',
  'BETWEEN',
  'EXISTS',
  'CASE',
  'WHEN',
  'THEN',
  'ELSE',
  'END',
  'WITH',
  // MSSQL table hints & lock hints
  'NOLOCK',
  'READUNCOMMITTED',
  'READCOMMITTED',
  'READCOMMITTEDLOCK',
  'REPEATABLEREAD',
  'SERIALIZABLE',
  'SNAPSHOT',
  'UPDLOCK',
  'HOLDLOCK',
  'ROWLOCK',
  'TABLOCK',
  'TABLOCKX',
  'PAGLOCK',
  'READPAST',
  'XLOCK',
  'NOWAIT',
  'NOEXPAND',
  'FORCESEEK',
  'FORCESCAN',
  'FASTFIRSTROW',
  'KEEPIDENTITY',
  'KEEPDEFAULTS',
  'IGNORE_CONSTRAINTS',
  'IGNORE_TRIGGERS',
  // MySQL / PG / ANSI hints & clauses
  'USE',
  'FORCE',
  'IGNORE',
  'INDEX',
  'KEY',
  'FOR',
  'UPDATE',
  'DELETE',
  'INSERT',
  'MERGE',
  'CREATE',
  'ALTER',
  'DROP',
  'TRUNCATE',
  'RETURNING',
  'OUTPUT',
  'TOP',
  'OPTION',
  'QUALIFY',
  'WINDOW',
  'LATERAL',
  'PIVOT',
  'UNPIVOT',
  'TABLESAMPLE',
  'GO',
  'LOCK',
  'SHARE',
]);

const TABLE_HINT_WORDS = new Set<string>([
  'NOLOCK',
  'READUNCOMMITTED',
  'READCOMMITTED',
  'READCOMMITTEDLOCK',
  'REPEATABLEREAD',
  'SERIALIZABLE',
  'SNAPSHOT',
  'UPDLOCK',
  'HOLDLOCK',
  'ROWLOCK',
  'TABLOCK',
  'TABLOCKX',
  'PAGLOCK',
  'READPAST',
  'XLOCK',
  'NOWAIT',
  'NOEXPAND',
  'FORCESEEK',
  'FORCESCAN',
  'FASTFIRSTROW',
  'INDEX',
]);

const ROOT_STATEMENT_STARTERS = new Set<string>([
  'SELECT',
  'UPDATE',
  'DELETE',
  'INSERT',
  'WITH',
  'MERGE',
  'CREATE',
  'ALTER',
  'DROP',
  'TRUNCATE',
]);

const WITH_MAIN_VERBS = new Set<string>(['SELECT', 'UPDATE', 'DELETE', 'INSERT', 'MERGE']);

/**
 * Constrói a chave canônica de cache de colunas por (connectionId, database, schema, table).
 */
export function buildTableColumnsCacheKey(params: {
  connectionId?: string;
  database?: string;
  schema?: string;
  table: string;
}): string {
  const conn = (params.connectionId ?? '').trim();
  const db = (params.database ?? '').trim().toLowerCase();
  const schema = (params.schema ?? '').trim().toLowerCase();
  const table = params.table.trim().toLowerCase();
  return `${conn}::${db}::${schema}::${table}`;
}

function unquoteIdentifier(raw: string): string {
  if (raw.length < 2) return raw;
  const first = raw[0];
  const last = raw[raw.length - 1];
  if (first === '[' && last === ']') {
    return raw.slice(1, -1).replace(/\]\]/g, ']');
  }
  if (first === '"' && last === '"') {
    return raw.slice(1, -1).replace(/""/g, '"');
  }
  if (first === '`' && last === '`') {
    return raw.slice(1, -1).replace(/``/g, '`');
  }
  if (first === '[' || first === '"' || first === '`') {
    return raw.slice(1);
  }
  return raw;
}

/**
 * Lexer tolerante a SQL incompleto preservando offsets exatos e classificando comentários, strings e delimitadores.
 */
function lexSqlWithOffsets(sql: string, cursorPos?: number): LexToken[] {
  const tokens: LexToken[] = [];
  let i = 0;

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      i += 1;
      continue;
    }

    // Comentário de linha --
    if (ch === '-' && next === '-') {
      const start = i;
      const nlIdx = sql.indexOf('\n', i + 2);
      const end = nlIdx === -1 ? sql.length : nlIdx;
      const raw = sql.slice(start, end);
      tokens.push({
        kind: 'comment',
        raw,
        value: raw,
        upper: raw,
        start,
        end,
        closed: nlIdx !== -1,
      });
      i = end;
      continue;
    }

    // Comentário em bloco /* ... */
    if (ch === '/' && next === '*') {
      const start = i;
      const closeIdx = sql.indexOf('*/', i + 2);
      const closed = closeIdx !== -1;
      const end = closed ? closeIdx + 2 : sql.length;
      const raw = sql.slice(start, end);
      tokens.push({
        kind: 'comment',
        raw,
        value: raw,
        upper: raw,
        start,
        end,
        closed,
      });
      i = end;
      continue;
    }

    // String literal '...' (inclusive N'...' no MSSQL)
    if (ch === "'" || ((ch === 'N' || ch === 'n') && next === "'")) {
      const start = i;
      let end = ch === "'" ? i + 1 : i + 2;
      let closed = false;
      while (end < sql.length) {
        if (sql[end] === "'" && sql[end + 1] === "'") {
          end += 2;
          continue;
        }
        if (sql[end] === "'") {
          end += 1;
          closed = true;
          break;
        }
        end += 1;
      }
      const raw = sql.slice(start, end);
      tokens.push({
        kind: 'string',
        raw,
        value: raw,
        upper: raw,
        start,
        end,
        closed,
      });
      i = end;
      continue;
    }

    // Identificador delimitado: [dbo], "public", `loja`
    if (ch === '[' || ch === '"' || ch === '`') {
      const start = i;
      const closeChar = ch === '[' ? ']' : ch;
      let end = i + 1;
      let closed = false;
      while (end < sql.length) {
        if (sql[end] === closeChar) {
          if (sql[end + 1] === closeChar) {
            end += 2;
            continue;
          }
          end += 1;
          closed = true;
          break;
        }
        if (sql[end] === '\n' || sql[end] === '\r') {
          break;
        }
        if (ch === '[' && sql[end] === '[') {
          break;
        }
        if (
          cursorPos !== undefined &&
          start < cursorPos &&
          end === cursorPos &&
          (sql[end] === ' ' || sql[end] === '\t' || sql[end] === ',' || sql[end] === ')')
        ) {
          break;
        }
        end += 1;
      }
      const raw = sql.slice(start, end);
      const value = unquoteIdentifier(raw);
      tokens.push({
        kind: 'quoted',
        raw,
        value,
        upper: value.toUpperCase(),
        start,
        end,
        closed,
      });
      i = end;
      continue;
    }

    // Número
    if (/[0-9]/.test(ch)) {
      const start = i;
      let end = i + 1;
      while (end < sql.length && /[0-9.]/.test(sql[end])) {
        end += 1;
      }
      const raw = sql.slice(start, end);
      tokens.push({
        kind: 'number',
        raw,
        value: raw,
        upper: raw,
        start,
        end,
        closed: true,
      });
      i = end;
      continue;
    }

    // Palavra / identificador
    if (/[A-Za-z_@#]/.test(ch)) {
      const start = i;
      let end = i + 1;
      while (end < sql.length && /[A-Za-z0-9_$@#]/.test(sql[end])) {
        end += 1;
      }
      const raw = sql.slice(start, end);
      tokens.push({
        kind: 'word',
        raw,
        value: raw,
        upper: raw.toUpperCase(),
        start,
        end,
        closed: true,
      });
      i = end;
      continue;
    }

    if (ch === '(') {
      tokens.push({ kind: 'lparen', raw: '(', value: '(', upper: '(', start: i, end: i + 1, closed: true });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen', raw: ')', value: ')', upper: ')', start: i, end: i + 1, closed: true });
      i += 1;
      continue;
    }
    if (ch === ',') {
      tokens.push({ kind: 'comma', raw: ',', value: ',', upper: ',', start: i, end: i + 1, closed: true });
      i += 1;
      continue;
    }
    if (ch === '.') {
      tokens.push({ kind: 'dot', raw: '.', value: '.', upper: '.', start: i, end: i + 1, closed: true });
      i += 1;
      continue;
    }
    if (ch === ';') {
      tokens.push({ kind: 'semicolon', raw: ';', value: ';', upper: ';', start: i, end: i + 1, closed: true });
      i += 1;
      continue;
    }
    if (ch === '*') {
      tokens.push({ kind: 'star', raw: '*', value: '*', upper: '*', start: i, end: i + 1, closed: true });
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
      tokens.push({
        kind: 'operator',
        raw: twoChar,
        value: twoChar,
        upper: twoChar,
        start: i,
        end: i + 2,
        closed: true,
      });
      i += 2;
      continue;
    }

    tokens.push({
      kind: 'operator',
      raw: ch,
      value: ch,
      upper: ch,
      start: i,
      end: i + 1,
      closed: true,
    });
    i += 1;
  }

  return tokens;
}

function isCursorInsideCommentOrString(tokens: LexToken[], cursorPos: number): boolean {
  for (const tok of tokens) {
    if (tok.kind !== 'comment' && tok.kind !== 'string') continue;
    if (tok.closed) {
      // Dentro do literal/comentário fechado: estritamente entre abertura e fechamento
      if (cursorPos > tok.start && cursorPos < tok.end) {
        return true;
      }
      // Para comentário de linha `-- ...` que termina antes de '\n', cursor no final da mesma linha ainda está no comentário
      if (tok.kind === 'comment' && tok.raw.startsWith('--') && cursorPos === tok.end) {
        return true;
      }
    } else {
      // Comentário ou string ainda aberto: qualquer posição após o início até EOF está dentro
      if (cursorPos > tok.start && cursorPos <= tok.end) {
        return true;
      }
    }
  }
  return false;
}

interface StatementSpan {
  tokens: LexToken[];
  start: number;
  end: number;
  endedWithSemicolon: boolean;
}

function isIdentLike(tok: LexToken | undefined): boolean {
  return tok?.kind === 'word' || tok?.kind === 'quoted';
}

function isWord(tok: LexToken | undefined, word: string): boolean {
  return tok?.kind === 'word' && tok.upper === word;
}

/**
 * Divide os tokens significativos em instruções independentes, suportando múltiplas queries COM ou SEM ';'.
 */
function splitStatementsWithBounds(allTokens: LexToken[], sqlLength: number): StatementSpan[] {
  const sig = allTokens.filter((t) => t.kind !== 'comment');
  const statements: StatementSpan[] = [];

  let current: LexToken[] = [];
  let stmtStart = 0;
  let parenDepth = 0;
  let expectingWithMainVerb = false;
  let sawWithCteBody = false;

  const flushCurrent = (endOffset: number, endedWithSemicolon: boolean) => {
    if (current.length > 0) {
      statements.push({
        tokens: current,
        start: stmtStart,
        end: endOffset,
        endedWithSemicolon,
      });
    }
    current = [];
    expectingWithMainVerb = false;
    sawWithCteBody = false;
  };

  for (let i = 0; i < sig.length; i += 1) {
    const tok = sig[i];

    if (tok.kind === 'semicolon' && parenDepth === 0) {
      flushCurrent(tok.start, true);
      stmtStart = tok.end;
      continue;
    }

    if (tok.kind === 'lparen') {
      if (current.length === 0) stmtStart = tok.start;
      current.push(tok);
      parenDepth += 1;
      continue;
    }

    if (tok.kind === 'rparen') {
      if (current.length === 0) stmtStart = tok.start;
      current.push(tok);
      if (parenDepth > 0) parenDepth -= 1;
      if (parenDepth === 0 && expectingWithMainVerb) {
        sawWithCteBody = true;
      }
      continue;
    }

    if (parenDepth === 0 && tok.kind === 'word' && ROOT_STATEMENT_STARTERS.has(tok.upper)) {
      const prev = current[current.length - 1];

      let startsNewStatement = false;
      if (current.length > 0) {
        if (tok.upper === 'SELECT') {
          const isSetOpContinuation =
            isWord(prev, 'UNION') ||
            isWord(prev, 'INTERSECT') ||
            isWord(prev, 'EXCEPT') ||
            isWord(prev, 'AS') ||
            (isWord(prev, 'ALL') && isWord(current[current.length - 2], 'UNION'));
          const isWithMainSelect = expectingWithMainVerb && sawWithCteBody && prev?.kind === 'rparen';
          if (isWithMainSelect) {
            expectingWithMainVerb = false;
          } else if (!isSetOpContinuation) {
            startsNewStatement = true;
          }
        } else if (WITH_MAIN_VERBS.has(tok.upper) && expectingWithMainVerb && sawWithCteBody && prev?.kind === 'rparen') {
          expectingWithMainVerb = false;
        } else if (tok.upper === 'WITH') {
          // Table hint `FROM tabela WITH (NOLOCK)` NÃO inicia nova instrução!
          const next = sig[i + 1];
          const isTableHintWith = next?.kind === 'lparen';
          if (!isTableHintWith) {
            startsNewStatement = true;
          }
        } else if (tok.upper === 'UPDATE' || tok.upper === 'DELETE') {
          // `ON UPDATE CASCADE`, `ON DELETE CASCADE`, `FOR UPDATE` não iniciam nova instrução
          const isClauseModifier = isWord(prev, 'ON') || isWord(prev, 'FOR');
          if (!isClauseModifier) {
            startsNewStatement = true;
          }
        } else {
          startsNewStatement = true;
        }
      }

      if (startsNewStatement) {
        flushCurrent(tok.start, false);
        stmtStart = tok.start;
      }
    }

    if (current.length === 0) {
      stmtStart = tok.start;
      if (isWord(tok, 'WITH')) {
        expectingWithMainVerb = true;
        sawWithCteBody = false;
      }
    }

    current.push(tok);
  }

  flushCurrent(sqlLength, false);
  return statements;
}

function selectActiveStatement(
  statements: StatementSpan[],
  cursorPos: number,
  sqlLength: number,
): StatementSpan {
  for (const stmt of statements) {
    if (cursorPos >= stmt.start && cursorPos <= stmt.end) {
      return stmt;
    }
  }
  // Cursor em área vazia após ';' ou antes da primeira instrução
  return {
    tokens: [],
    start: cursorPos,
    end: Math.min(sqlLength, cursorPos),
    endedWithSemicolon: false,
  };
}

/**
 * Divide ramos de UNION / UNION ALL / INTERSECT / EXCEPT no nível raiz de uma consulta,
 * preservando CTEs declaradas antes do primeiro ramo.
 */
function splitSetOperationBranches(tokens: LexToken[]): LexToken[][] {
  const branches: LexToken[][] = [];
  let current: LexToken[] = [];
  let depth = 0;

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok.kind === 'lparen') {
      depth += 1;
      current.push(tok);
      continue;
    }
    if (tok.kind === 'rparen') {
      if (depth > 0) depth -= 1;
      current.push(tok);
      continue;
    }

    if (
      depth === 0 &&
      (isWord(tok, 'UNION') || isWord(tok, 'INTERSECT') || isWord(tok, 'EXCEPT'))
    ) {
      if (current.length > 0) {
        branches.push(current);
        current = [];
      }
      if (isWord(tokens[i + 1], 'ALL') || isWord(tokens[i + 1], 'DISTINCT')) {
        i += 1;
      }
      continue;
    }

    current.push(tok);
  }

  if (current.length > 0) {
    branches.push(current);
  }

  return branches;
}

function findMatchingParenIndex(tokens: LexToken[], openIndex: number): number {
  let depth = 0;
  for (let i = openIndex; i < tokens.length; i += 1) {
    if (tokens[i].kind === 'lparen') depth += 1;
    else if (tokens[i].kind === 'rparen') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Verifica se o conteúdo entre parênteses representa uma lista de table hints (ex.: `(NOLOCK)`).
 */
function isParenthesizedTableHint(tokens: LexToken[], lparenIdx: number, rparenIdx: number): boolean {
  if (rparenIdx <= lparenIdx + 1) return false;
  let sawWord = false;
  for (let i = lparenIdx + 1; i < rparenIdx; i += 1) {
    const tok = tokens[i];
    if (tok.kind === 'comma') continue;
    if (tok.kind === 'word' && TABLE_HINT_WORDS.has(tok.upper)) {
      sawWord = true;
      continue;
    }
    // `INDEX (idx_name)` dentro de WITH (...)
    if (tok.kind === 'lparen' || tok.kind === 'rparen' || tok.kind === 'operator' || tok.kind === 'number') {
      continue;
    }
    if (tok.kind === 'word' && i > lparenIdx + 1 && isWord(tokens[i - 1], 'INDEX')) {
      continue;
    }
    return false;
  }
  return sawWord;
}

function readQualifiedIdentifier(
  tokens: LexToken[],
  startIndex: number,
): {
  parts: string[];
  rawParts: string[];
  partSpans: Array<{ start: number; end: number }>;
  endIndex: number;
} | null {
  const first = tokens[startIndex];
  if (!isIdentLike(first)) return null;
  if (first.kind === 'word' && NON_ALIAS_KEYWORDS.has(first.upper)) {
    return null;
  }

  const parts: string[] = [first.value];
  const rawParts: string[] = [first.raw];
  const partSpans: Array<{ start: number; end: number }> = [
    { start: first.start, end: first.end },
  ];
  let idx = startIndex;

  while (idx + 2 < tokens.length && tokens[idx + 1].kind === 'dot' && isIdentLike(tokens[idx + 2])) {
    const nextPart = tokens[idx + 2];
    parts.push(nextPart.value);
    rawParts.push(nextPart.raw);
    partSpans.push({ start: nextPart.start, end: nextPart.end });
    idx += 2;
  }

  return { parts, rawParts, partSpans, endIndex: idx };
}

function skipTableHints(tokens: LexToken[], startIndex: number): number {
  let idx = startIndex;
  while (idx < tokens.length) {
    // WITH (NOLOCK, ...)
    if (isWord(tokens[idx], 'WITH') && tokens[idx + 1]?.kind === 'lparen') {
      const closeIdx = findMatchingParenIndex(tokens, idx + 1);
      idx = closeIdx === -1 ? tokens.length : closeIdx + 1;
      continue;
    }

    // (NOLOCK) sem WITH (MSSQL legado)
    if (tokens[idx]?.kind === 'lparen') {
      const closeIdx = findMatchingParenIndex(tokens, idx);
      if (closeIdx !== -1 && isParenthesizedTableHint(tokens, idx, closeIdx)) {
        idx = closeIdx + 1;
        continue;
      }
    }

    // MySQL: USE/FORCE/IGNORE INDEX|KEY (...)
    if (
      (isWord(tokens[idx], 'USE') || isWord(tokens[idx], 'FORCE') || isWord(tokens[idx], 'IGNORE')) &&
      (isWord(tokens[idx + 1], 'INDEX') || isWord(tokens[idx + 1], 'KEY'))
    ) {
      let nextIdx = idx + 2;
      if (isWord(tokens[nextIdx], 'FOR')) {
        nextIdx += 2;
        if (isWord(tokens[nextIdx], 'BY')) nextIdx += 1;
      }
      if (tokens[nextIdx]?.kind === 'lparen') {
        const closeIdx = findMatchingParenIndex(tokens, nextIdx);
        idx = closeIdx === -1 ? tokens.length : closeIdx + 1;
        continue;
      }
    }

    break;
  }
  return idx;
}

function readOptionalAlias(
  tokens: LexToken[],
  startIndex: number,
): { alias?: string; aliasStart?: number; aliasEnd?: number; nextIndex: number } {
  let idx = skipTableHints(tokens, startIndex);
  let alias: string | undefined;
  let aliasStart: number | undefined;
  let aliasEnd: number | undefined;

  if (isWord(tokens[idx], 'AS')) {
    const candidate = tokens[idx + 1];
    if (
      isIdentLike(candidate) &&
      !(candidate.kind === 'word' && NON_ALIAS_KEYWORDS.has(candidate.upper))
    ) {
      alias = candidate.value;
      aliasStart = candidate.start;
      aliasEnd = candidate.end;
      idx += 2;
    } else {
      idx += 1;
    }
  } else {
    const candidate = tokens[idx];
    if (
      isIdentLike(candidate) &&
      !(candidate.kind === 'word' && NON_ALIAS_KEYWORDS.has(candidate.upper))
    ) {
      alias = candidate.value;
      aliasStart = candidate.start;
      aliasEnd = candidate.end;
      idx += 1;
    }
  }

  idx = skipTableHints(tokens, idx);
  return { alias, aliasStart, aliasEnd, nextIndex: idx };
}

/**
 * Infere as colunas projetadas por uma subconsulta ou CTE (ex.: `SELECT u.id, u.nome AS cliente FROM usuarios u`).
 */
function inferSelectProjectedColumns(
  subqueryTokens: LexToken[],
  columnLookup: (ref: TableReference) => readonly ColumnMetadata[],
  knownCtes: readonly CteDefinition[],
): ColumnMetadata[] {
  const selectIdx = subqueryTokens.findIndex((t) => isWord(t, 'SELECT'));
  if (selectIdx === -1) return [];

  // Encontra o primeiro FROM no nível 0 da subconsulta
  let fromIdx = -1;
  let depth = 0;
  for (let i = selectIdx + 1; i < subqueryTokens.length; i += 1) {
    const tok = subqueryTokens[i];
    if (tok.kind === 'lparen') depth += 1;
    else if (tok.kind === 'rparen') depth = Math.max(0, depth - 1);
    else if (depth === 0 && isWord(tok, 'FROM')) {
      fromIdx = i;
      break;
    }
  }

  const innerTables = extractTablesFromScopeTokens(subqueryTokens, knownCtes, columnLookup);
  const selectListEnd = fromIdx === -1 ? subqueryTokens.length : fromIdx;

  // Divide itens do SELECT por vírgula no nível 0
  const items: LexToken[][] = [];
  let cur: LexToken[] = [];
  depth = 0;
  let startPos = selectIdx + 1;

  // Pula DISTINCT / ALL / TOP N
  if (isWord(subqueryTokens[startPos], 'DISTINCT') || isWord(subqueryTokens[startPos], 'ALL')) {
    startPos += 1;
  }
  if (isWord(subqueryTokens[startPos], 'TOP')) {
    startPos += 1;
    if (subqueryTokens[startPos]?.kind === 'lparen') {
      const close = findMatchingParenIndex(subqueryTokens, startPos);
      startPos = close === -1 ? selectListEnd : close + 1;
    } else {
      startPos += 1;
    }
  }

  for (let i = startPos; i < selectListEnd; i += 1) {
    const tok = subqueryTokens[i];
    if (tok.kind === 'lparen') {
      depth += 1;
      cur.push(tok);
    } else if (tok.kind === 'rparen') {
      depth = Math.max(0, depth - 1);
      cur.push(tok);
    } else if (depth === 0 && tok.kind === 'comma') {
      if (cur.length > 0) items.push(cur);
      cur = [];
    } else {
      cur.push(tok);
    }
  }
  if (cur.length > 0) items.push(cur);

  const projected: ColumnMetadata[] = [];
  const seen = new Set<string>();

  const pushColumn = (col: ColumnMetadata) => {
    const key = col.name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      projected.push(col);
    }
  };

  for (const expr of items) {
    if (expr.length === 0) continue;

    // SELECT * -> expande colunas de todas as tabelas internas cacheadas
    if (expr.length === 1 && expr[0].kind === 'star') {
      for (const tbl of innerTables) {
        for (const col of columnLookup(tbl)) {
          pushColumn(col);
        }
      }
      continue;
    }

    // SELECT alias.* -> expande colunas do alias/tabela correspondente
    if (expr.length === 3 && isIdentLike(expr[0]) && expr[1].kind === 'dot' && expr[2].kind === 'star') {
      const qualifier = expr[0].value.toLowerCase();
      const matched = innerTables.find(
        (t) => t.alias?.toLowerCase() === qualifier || t.table.toLowerCase() === qualifier,
      );
      if (matched) {
        for (const col of columnLookup(matched)) {
          pushColumn(col);
        }
      }
      continue;
    }

    // Detecta alias explícito `... AS nome` ou implícito no final `expr nome`
    let colName = '';
    let sourceQualifier: string | undefined;
    let sourceColumn: string | undefined;

    const last = expr[expr.length - 1];
    const prev = expr[expr.length - 2];

    if (expr.length >= 3 && isWord(prev, 'AS') && isIdentLike(last)) {
      colName = last.value;
      // Verifica se antes de AS era `a.col` ou `col`
      const beforeAs = expr.slice(0, expr.length - 2);
      if (beforeAs.length === 3 && isIdentLike(beforeAs[0]) && beforeAs[1].kind === 'dot' && isIdentLike(beforeAs[2])) {
        sourceQualifier = beforeAs[0].value;
        sourceColumn = beforeAs[2].value;
      } else if (beforeAs.length === 1 && isIdentLike(beforeAs[0])) {
        sourceColumn = beforeAs[0].value;
      }
    } else if (
      expr.length >= 2 &&
      isIdentLike(last) &&
      !(last.kind === 'word' && NON_ALIAS_KEYWORDS.has(last.upper)) &&
      prev.kind !== 'dot' &&
      prev.kind !== 'operator' &&
      !(prev.kind === 'word' && NON_ALIAS_KEYWORDS.has(prev.upper))
    ) {
      colName = last.value;
      const beforeAlias = expr.slice(0, expr.length - 1);
      if (
        beforeAlias.length === 3 &&
        isIdentLike(beforeAlias[0]) &&
        beforeAlias[1].kind === 'dot' &&
        isIdentLike(beforeAlias[2])
      ) {
        sourceQualifier = beforeAlias[0].value;
        sourceColumn = beforeAlias[2].value;
      } else if (beforeAlias.length === 1 && isIdentLike(beforeAlias[0])) {
        sourceColumn = beforeAlias[0].value;
      }
    } else if (expr.length === 3 && isIdentLike(expr[0]) && expr[1].kind === 'dot' && isIdentLike(expr[2])) {
      sourceQualifier = expr[0].value;
      sourceColumn = expr[2].value;
      colName = expr[2].value;
    } else if (expr.length === 1 && isIdentLike(expr[0])) {
      sourceColumn = expr[0].value;
      colName = expr[0].value;
    }

    if (!colName) continue;

    // Tenta resolver o tipo original a partir das tabelas internas em cache
    let resolvedMeta: ColumnMetadata | undefined;
    if (sourceColumn) {
      const targetColLower = sourceColumn.toLowerCase();
      const candidateTables = sourceQualifier
        ? innerTables.filter(
            (t) =>
              t.alias?.toLowerCase() === sourceQualifier!.toLowerCase() ||
              t.table.toLowerCase() === sourceQualifier!.toLowerCase(),
          )
        : innerTables;

      for (const tbl of candidateTables) {
        const found = columnLookup(tbl).find((c) => c.name.toLowerCase() === targetColLower);
        if (found) {
          resolvedMeta = found;
          break;
        }
      }
    }

    pushColumn({
      name: colName,
      dataType: resolvedMeta?.dataType ?? 'expressão',
      nullable: resolvedMeta?.nullable ?? true,
      defaultValue: resolvedMeta?.defaultValue ?? null,
      isPrimaryKey: resolvedMeta?.isPrimaryKey ?? false,
      isForeignKey: resolvedMeta?.isForeignKey ?? false,
      foreignKeyTarget: resolvedMeta?.foreignKeyTarget,
    });
  }

  return projected;
}

interface ParsedCteBody {
  tokens: LexToken[];
  startOffset: number;
  endOffset: number;
}

/**
 * Extrai definições de CTEs (`WITH [RECURSIVE] nome [(col1, col2)] AS ( ... )`) no nível raiz da instrução,
 * preservando também os corpos para análise de escopos internos.
 */
function parseCteDefinitionsWithBodies(
  stmtTokens: LexToken[],
  columnLookup: (ref: TableReference) => readonly ColumnMetadata[],
): { ctes: CteDefinition[]; mainQueryStartIndex: number; bodies: ParsedCteBody[] } {
  if (!isWord(stmtTokens[0], 'WITH')) {
    return { ctes: [], mainQueryStartIndex: 0, bodies: [] };
  }

  const ctes: CteDefinition[] = [];
  const bodies: ParsedCteBody[] = [];
  let idx = 1;
  if (isWord(stmtTokens[idx], 'RECURSIVE')) {
    idx += 1;
  }

  while (idx < stmtTokens.length) {
    const nameTok = stmtTokens[idx];
    if (!isIdentLike(nameTok)) break;
    if (nameTok.kind === 'word' && WITH_MAIN_VERBS.has(nameTok.upper)) {
      break;
    }

    const cteName = nameTok.value;
    idx += 1;

    // Lista opcional de colunas: `cte (c1, c2)`
    const explicitColumnNames: string[] = [];
    if (stmtTokens[idx]?.kind === 'lparen') {
      const colClose = findMatchingParenIndex(stmtTokens, idx);
      if (colClose !== -1) {
        for (let c = idx + 1; c < colClose; c += 1) {
          if (isIdentLike(stmtTokens[c])) {
            explicitColumnNames.push(stmtTokens[c].value);
          }
        }
        idx = colClose + 1;
      }
    }

    if (!isWord(stmtTokens[idx], 'AS')) {
      break;
    }
    idx += 1;

    // Suporte a `AS MATERIALIZED (` ou `AS NOT MATERIALIZED (` (PostgreSQL)
    if (isWord(stmtTokens[idx], 'NOT')) idx += 1;
    if (isWord(stmtTokens[idx], 'MATERIALIZED')) idx += 1;

    if (stmtTokens[idx]?.kind !== 'lparen') {
      break;
    }

    const bodyOpen = idx;
    const bodyClose = findMatchingParenIndex(stmtTokens, bodyOpen);
    const bodyTokens =
      bodyClose === -1
        ? stmtTokens.slice(bodyOpen + 1)
        : stmtTokens.slice(bodyOpen + 1, bodyClose);
    const startOffset = stmtTokens[bodyOpen].end;
    const endOffset =
      bodyClose === -1
        ? bodyTokens[bodyTokens.length - 1]?.end ?? startOffset
        : stmtTokens[bodyClose].start;

    const inferred = inferSelectProjectedColumns(bodyTokens, columnLookup, ctes);

    let columns: ColumnMetadata[];
    if (explicitColumnNames.length > 0) {
      columns = explicitColumnNames.map((name, i) => ({
        name,
        dataType: inferred[i]?.dataType ?? 'CTE',
        nullable: inferred[i]?.nullable ?? true,
        defaultValue: inferred[i]?.defaultValue ?? null,
        isPrimaryKey: false,
        isForeignKey: false,
      }));
    } else {
      columns = inferred;
    }

    ctes.push({
      name: cteName,
      columns,
      nameStart: nameTok.start,
      nameEnd: nameTok.end,
    });
    bodies.push({ tokens: bodyTokens, startOffset, endOffset });

    if (bodyClose === -1) {
      return { ctes, mainQueryStartIndex: stmtTokens.length, bodies };
    }

    idx = bodyClose + 1;
    if (stmtTokens[idx]?.kind === 'comma') {
      idx += 1;
      continue;
    }
    break;
  }

  return { ctes, mainQueryStartIndex: idx, bodies };
}

/**
 * Extrai definições de CTEs (`WITH [RECURSIVE] nome [(col1, col2)] AS ( ... )`) no nível raiz da instrução.
 */
function parseCteDefinitions(
  stmtTokens: LexToken[],
  columnLookup: (ref: TableReference) => readonly ColumnMetadata[],
): { ctes: CteDefinition[]; mainQueryStartIndex: number } {
  const { ctes, mainQueryStartIndex } = parseCteDefinitionsWithBodies(stmtTokens, columnLookup);
  return { ctes, mainQueryStartIndex };
}

/**
 * Extrai referências de tabelas e aliases no nível 0 dos tokens de um escopo de consulta.
 */
function extractTablesFromScopeTokens(
  scopeTokens: LexToken[],
  ctesInScope: readonly CteDefinition[],
  columnLookup: (ref: TableReference) => readonly ColumnMetadata[],
): TableReference[] {
  const tables: TableReference[] = [];
  const cteMap = new Map<string, CteDefinition>();
  for (const cte of ctesInScope) {
    cteMap.set(cte.name.toLowerCase(), cte);
  }

  const pushTable = (ref: TableReference) => {
    const matchedCte = !ref.schema && !ref.database ? cteMap.get(ref.table.toLowerCase()) : undefined;
    if (matchedCte) {
      tables.push({
        ...ref,
        isCte: true,
        cteColumns: matchedCte.columns,
      });
    } else {
      tables.push(ref);
    }
  };

  let idx = 0;
  let depth = 0;

  const parseTableFactorAt = (startIdx: number, viaJoin: boolean): number => {
    let cur = startIdx;
    if (isWord(scopeTokens[cur], 'ONLY') || isWord(scopeTokens[cur], 'LATERAL')) {
      cur += 1;
    }

    // Tabela derivada: FROM (SELECT ...) alias
    if (scopeTokens[cur]?.kind === 'lparen') {
      const closeIdx = findMatchingParenIndex(scopeTokens, cur);
      const inner =
        closeIdx === -1 ? scopeTokens.slice(cur + 1) : scopeTokens.slice(cur + 1, closeIdx);
      const afterParen = closeIdx === -1 ? scopeTokens.length : closeIdx + 1;
      const { alias, aliasStart, aliasEnd, nextIndex } = readOptionalAlias(scopeTokens, afterParen);
      if (alias) {
        const derivedCols = inferSelectProjectedColumns(inner, columnLookup, ctesInScope);
        tables.push({
          table: alias,
          alias,
          rawName: alias,
          isDerived: true,
          cteColumns: derivedCols,
          viaJoin,
          ...(aliasStart !== undefined ? { aliasStart, aliasEnd } : {}),
        });
      }
      return nextIndex;
    }

    const qualified = readQualifiedIdentifier(scopeTokens, cur);
    if (!qualified) return cur;

    const { parts, rawParts, partSpans, endIndex } = qualified;
    const tableSpan = partSpans[partSpans.length - 1];
    const tableStart = tableSpan?.start;
    const tableEnd = tableSpan?.end;
    let database: string | undefined;
    let databaseStart: number | undefined;
    let databaseEnd: number | undefined;
    let schema: string | undefined;
    let schemaStart: number | undefined;
    let schemaEnd: number | undefined;
    let table: string;

    if (parts.length >= 3) {
      database = parts[parts.length - 3];
      databaseStart = partSpans[partSpans.length - 3]?.start;
      databaseEnd = partSpans[partSpans.length - 3]?.end;
      schema = parts[parts.length - 2];
      schemaStart = partSpans[partSpans.length - 2]?.start;
      schemaEnd = partSpans[partSpans.length - 2]?.end;
      table = parts[parts.length - 1];
    } else if (parts.length === 2) {
      schema = parts[0];
      schemaStart = partSpans[0]?.start;
      schemaEnd = partSpans[0]?.end;
      table = parts[1];
    } else {
      table = parts[0];
    }

    const { alias, aliasStart, aliasEnd, nextIndex } = readOptionalAlias(scopeTokens, endIndex + 1);
    pushTable({
      ...(database ? { database } : {}),
      ...(schema ? { schema } : {}),
      table,
      ...(alias ? { alias } : {}),
      rawName: rawParts.join('.'),
      viaJoin,
      ...(databaseStart !== undefined ? { databaseStart, databaseEnd } : {}),
      ...(schemaStart !== undefined ? { schemaStart, schemaEnd } : {}),
      ...(tableStart !== undefined ? { tableStart, tableEnd } : {}),
      ...(aliasStart !== undefined ? { aliasStart, aliasEnd } : {}),
    });

    return nextIndex;
  };

  while (idx < scopeTokens.length) {
    const tok = scopeTokens[idx];

    if (tok.kind === 'lparen') {
      depth += 1;
      idx += 1;
      continue;
    }
    if (tok.kind === 'rparen') {
      depth = Math.max(0, depth - 1);
      idx += 1;
      continue;
    }
    if (depth > 0) {
      idx += 1;
      continue;
    }

    // FROM t1 [alias] [, t2 [alias] ...]
    if (isWord(tok, 'FROM')) {
      let cur = parseTableFactorAt(idx + 1, false);
      while (cur < scopeTokens.length && scopeTokens[cur]?.kind === 'comma') {
        cur = parseTableFactorAt(cur + 1, false);
      }
      idx = Math.max(idx + 1, cur);
      continue;
    }

    // JOIN t2 [alias]
    if (isWord(tok, 'JOIN')) {
      const cur = parseTableFactorAt(idx + 1, true);
      idx = Math.max(idx + 1, cur);
      continue;
    }

    // UPDATE [TOP (...)] [ONLY] t1 [alias]
    if (isWord(tok, 'UPDATE')) {
      let cur = idx + 1;
      if (isWord(scopeTokens[cur], 'TOP')) {
        cur += 1;
        if (scopeTokens[cur]?.kind === 'lparen') {
          const close = findMatchingParenIndex(scopeTokens, cur);
          cur = close === -1 ? scopeTokens.length : close + 1;
        } else {
          cur += 1;
        }
      }
      const nextIdx = parseTableFactorAt(cur, false);
      idx = Math.max(idx + 1, nextIdx);
      continue;
    }

    // INSERT [INTO] t1
    if (isWord(tok, 'INSERT')) {
      let cur = idx + 1;
      if (isWord(scopeTokens[cur], 'INTO')) cur += 1;
      const nextIdx = parseTableFactorAt(cur, false);
      idx = Math.max(idx + 1, nextIdx);
      continue;
    }

    idx += 1;
  }

  return tables;
}

interface SubqueryScopeFrame {
  tokens: LexToken[];
  startOffset: number;
  endOffset: number;
}

/**
 * Resolve a pilha de escopos de subconsulta contendo o cursor (mais interno primeiro, seguido pelos pais).
 * Parênteses de função (`COALESCE(...)`) ou agrupamento (`WHERE (a = 1)`) não abrem novo escopo de consulta.
 */
function resolveQueryScopeStack(
  rootTokens: LexToken[],
  stmtStart: number,
  stmtEnd: number,
  cursorPos: number,
): SubqueryScopeFrame[] {
  const stack: SubqueryScopeFrame[] = [
    { tokens: rootTokens, startOffset: stmtStart, endOffset: stmtEnd },
  ];

  const descend = (tokens: LexToken[]) => {
    for (let i = 0; i < tokens.length; i += 1) {
      if (tokens[i].kind !== 'lparen') continue;
      const openTok = tokens[i];
      const closeIdx = findMatchingParenIndex(tokens, i);
      const closeOffset = closeIdx === -1 ? stmtEnd : tokens[closeIdx].start;

      if (cursorPos > openTok.start && cursorPos <= closeOffset) {
        const inner =
          closeIdx === -1 ? tokens.slice(i + 1) : tokens.slice(i + 1, closeIdx);
        const firstInner = inner[0];
        const prevOutside = tokens[i - 1];

        const isSubqueryParen =
          isWord(firstInner, 'SELECT') ||
          isWord(firstInner, 'WITH') ||
          (inner.length === 0 &&
            (isWord(prevOutside, 'IN') ||
              isWord(prevOutside, 'EXISTS') ||
              isWord(prevOutside, 'FROM') ||
              isWord(prevOutside, 'JOIN') ||
              isWord(prevOutside, 'AS')));

        if (isSubqueryParen) {
          // Se houver ramos UNION dentro da subconsulta, seleciona o ramo sob o cursor
          const subBranches = splitSetOperationBranches(inner);
          const activeSubBranch =
            subBranches.find((b) => {
              if (b.length === 0) return false;
              const bStart = b[0].start;
              const bEnd = b[b.length - 1].end;
              return cursorPos >= bStart && cursorPos <= bEnd;
            }) ??
            subBranches.find((b, idx) => {
              const nextBranch = subBranches[idx + 1];
              const bStart = b[0]?.start ?? openTok.end;
              const nextStart = nextBranch?.[0]?.start ?? closeOffset;
              return cursorPos >= bStart && cursorPos <= nextStart;
            }) ??
            inner;

          stack.push({
            tokens: activeSubBranch,
            startOffset: openTok.end,
            endOffset: closeOffset,
          });
          descend(activeSubBranch);
          return;
        }

        // Parêntese de agrupamento/função: continua buscando subqueries aninhadas dentro dele
        descend(inner);
        return;
      }

      if (closeIdx !== -1) {
        i = closeIdx;
      }
    }
  };

  descend(rootTokens);
  return stack;
}

interface CursorPrefixInfo {
  prefix: string;
  replaceStart: number;
  openDelimiter: '[' | '"' | '`' | null;
  qualifiers: string[];
  chainStart: number;
}

/**
 * Extrai o prefixo sendo digitado e a cadeia de qualificadores (`a.`, `dbo.clientes.`, `[dbo].[cli`) antes do cursor.
 */
function extractCursorPrefixAndQualifiers(
  sql: string,
  cursorPos: number,
  scopeStart: number,
): CursorPrefixInfo {
  const safeStart = Math.max(0, Math.min(scopeStart, cursorPos));
  const slice = sql.slice(safeStart, cursorPos);

  // Captura delimitador aberto ou identificador parcial no final da fatia
  // Formatos possíveis no final:
  //   "cli"
  //   "[cli"
  //   "u.no"
  //   "u."
  //   "[dbo].[ZCB010]."
  //   "[dbo].[ZCB"
  //   "\"public\".\"usu"
  const chainRegex =
    /((?:(?:\[[^\]\r\n]*\]|"[^"\r\n]*"|`[^`\r\n]*`|[A-Za-z_@#][A-Za-z0-9_$@#]*)\s*\.\s*)*)(\[[^\]\r\n]*|"[^"\r\n]*|`[^`\r\n]*|[A-Za-z_@#][A-Za-z0-9_$@#]*)?$/;

  const match = slice.match(chainRegex);
  if (!match || (match[1] === '' && !match[2])) {
    return {
      prefix: '',
      replaceStart: cursorPos,
      openDelimiter: null,
      qualifiers: [],
      chainStart: cursorPos,
    };
  }

  const qualifierPart = match[1] ?? '';
  const tailPart = match[2] ?? '';
  const chainLength = qualifierPart.length + tailPart.length;
  const chainStart = cursorPos - chainLength;

  const qualifiers: string[] = [];
  if (qualifierPart) {
    const segRegex = /(\[[^\]\r\n]*\]|"[^"\r\n]*"|`[^`\r\n]*`|[A-Za-z_@#][A-Za-z0-9_$@#]*)/g;
    let segMatch: RegExpExecArray | null;
    while ((segMatch = segRegex.exec(qualifierPart)) !== null) {
      qualifiers.push(unquoteIdentifier(segMatch[1]));
    }
  }

  let openDelimiter: '[' | '"' | '`' | null = null;
  let prefix = tailPart;
  if (tailPart.startsWith('[') || tailPart.startsWith('"') || tailPart.startsWith('`')) {
    const delim = tailPart[0] as '[' | '"' | '`';
    const closeChar = delim === '[' ? ']' : delim;
    if (!tailPart.endsWith(closeChar) || tailPart.length === 1) {
      openDelimiter = delim;
      prefix = tailPart.slice(1);
    } else {
      prefix = unquoteIdentifier(tailPart);
    }
  }

  const replaceStart = cursorPos - tailPart.length;

  return {
    prefix: prefix.toLowerCase(),
    replaceStart,
    openDelimiter,
    qualifiers,
    chainStart,
  };
}

/**
 * Máquina de estados de cláusula tolerante a SQL incompleto sobre os tokens do escopo ativo até o cursor.
 */
function detectClauseAtCursor(
  scopeTokens: LexToken[],
  chainStart: number,
  cursorPos: number,
): AutocompleteClause {
  const beforeTokens = scopeTokens.filter((t) => t.end <= chainStart);
  if (beforeTokens.length === 0) {
    return 'statement_start';
  }

  // Verifica se estamos dentro dos parênteses de colunas de INSERT INTO tabela (...)
  let depth = 0;
  let clause: AutocompleteClause = 'statement_start';
  let expectTableAfterFromOrJoin = false;
  let inInsertHeader = false;
  let sawInsertTable = false;

  for (let i = 0; i < beforeTokens.length; i += 1) {
    const tok = beforeTokens[i];
    const next = beforeTokens[i + 1];

    if (tok.kind === 'lparen') {
      if (depth === 0 && inInsertHeader && sawInsertTable) {
        // Verifica se este parêntese ainda está aberto no cursor
        const closeIdx = findMatchingParenIndex(scopeTokens, scopeTokens.indexOf(tok));
        const closeOffset = closeIdx === -1 ? Number.POSITIVE_INFINITY : scopeTokens[closeIdx].start;
        if (cursorPos > tok.start && cursorPos <= closeOffset) {
          return 'insert_columns';
        }
      }
      depth += 1;
      continue;
    }

    if (tok.kind === 'rparen') {
      depth = Math.max(0, depth - 1);
      continue;
    }

    if (depth > 0) {
      continue;
    }

    if (isWord(tok, 'SELECT')) {
      clause = 'select';
      expectTableAfterFromOrJoin = false;
      inInsertHeader = false;
      continue;
    }

    if (isWord(tok, 'FROM')) {
      clause = 'from';
      expectTableAfterFromOrJoin = true;
      inInsertHeader = false;
      continue;
    }

    if (isWord(tok, 'JOIN')) {
      clause = 'join';
      expectTableAfterFromOrJoin = true;
      inInsertHeader = false;
      continue;
    }

    if (
      (isWord(tok, 'INNER') ||
        isWord(tok, 'LEFT') ||
        isWord(tok, 'RIGHT') ||
        isWord(tok, 'FULL') ||
        isWord(tok, 'CROSS') ||
        isWord(tok, 'OUTER')) &&
      (clause === 'from' || clause === 'post_from' || clause === 'join' || clause === 'post_join' || clause === 'on')
    ) {
      // Usuário digitou `LEFT |` esperando completar `JOIN`
      clause = 'post_from';
      expectTableAfterFromOrJoin = false;
      continue;
    }

    if (isWord(tok, 'ON')) {
      clause = 'on';
      expectTableAfterFromOrJoin = false;
      continue;
    }

    if (isWord(tok, 'WHERE')) {
      clause = 'where';
      expectTableAfterFromOrJoin = false;
      inInsertHeader = false;
      continue;
    }

    if (isWord(tok, 'GROUP') && isWord(next, 'BY')) {
      clause = 'group_by';
      expectTableAfterFromOrJoin = false;
      i += 1;
      continue;
    }

    if (isWord(tok, 'HAVING')) {
      clause = 'having';
      expectTableAfterFromOrJoin = false;
      continue;
    }

    if (isWord(tok, 'ORDER') && isWord(next, 'BY')) {
      clause = 'order_by';
      expectTableAfterFromOrJoin = false;
      i += 1;
      continue;
    }

    if (isWord(tok, 'UPDATE')) {
      clause = 'update_target';
      expectTableAfterFromOrJoin = true;
      inInsertHeader = false;
      continue;
    }

    if (isWord(tok, 'SET')) {
      clause = 'set';
      expectTableAfterFromOrJoin = false;
      continue;
    }

    if (isWord(tok, 'INSERT')) {
      clause = 'insert_target';
      inInsertHeader = true;
      sawInsertTable = false;
      expectTableAfterFromOrJoin = true;
      continue;
    }

    if (isWord(tok, 'INTO')) {
      clause = 'insert_target';
      inInsertHeader = true;
      sawInsertTable = false;
      expectTableAfterFromOrJoin = true;
      continue;
    }

    if (isWord(tok, 'VALUES')) {
      clause = 'fallback';
      inInsertHeader = false;
      expectTableAfterFromOrJoin = false;
      continue;
    }

    if (isWord(tok, 'DELETE')) {
      clause = 'delete_from';
      expectTableAfterFromOrJoin = false;
      continue;
    }

    if (isWord(tok, 'LIMIT') || isWord(tok, 'OFFSET')) {
      clause = 'limit';
      expectTableAfterFromOrJoin = false;
      continue;
    }

    if (tok.kind === 'comma') {
      if (clause === 'from' || clause === 'post_from') {
        clause = 'from';
        expectTableAfterFromOrJoin = true;
      }
      continue;
    }

    // Se estávamos esperando uma tabela após FROM/JOIN/UPDATE/INTO e já veio um identificador completo
    if (
      expectTableAfterFromOrJoin &&
      isIdentLike(tok) &&
      !(tok.kind === 'word' && NON_ALIAS_KEYWORDS.has(tok.upper))
    ) {
      if (inInsertHeader) {
        sawInsertTable = true;
      }
      if (clause === 'from') {
        clause = 'post_from';
      } else if (clause === 'join') {
        clause = 'post_join';
      }
      expectTableAfterFromOrJoin = false;
    }
  }

  return clause;
}

/**
 * Resolve colunas em cache para uma TableReference, tentando correspondência por
 * (connectionId, database, schema, table) e fallbacks determinísticos.
 */
function lookupCachedColumnsForTable(
  ref: TableReference,
  contextItems: readonly AutocompleteItem[],
  activeContext?: AutocompleteContextFilter,
): ColumnMetadata[] {
  if ((ref.isCte || ref.isDerived) && ref.cteColumns) {
    return ref.cteColumns;
  }

  const columnsMap = activeContext?.columnsByTableKey;
  const connId = activeContext?.connectionId?.trim() ?? '';
  const targetDb = (ref.database ?? activeContext?.activeDatabase ?? '').trim().toLowerCase();
  const targetSchema = (ref.schema ?? activeContext?.activeSchema ?? '').trim().toLowerCase();
  const targetTable = ref.table.trim().toLowerCase();

  if (columnsMap) {
    const candidateKeys = [
      buildTableColumnsCacheKey({
        connectionId: connId,
        database: targetDb,
        schema: targetSchema,
        table: targetTable,
      }),
      ...(ref.schema
        ? [
            buildTableColumnsCacheKey({
              connectionId: connId,
              database: targetDb,
              schema: ref.schema,
              table: targetTable,
            }),
            buildTableColumnsCacheKey({
              connectionId: '',
              database: targetDb,
              schema: ref.schema,
              table: targetTable,
            }),
          ]
        : []),
      buildTableColumnsCacheKey({
        connectionId: connId,
        database: '',
        schema: targetSchema,
        table: targetTable,
      }),
      buildTableColumnsCacheKey({
        connectionId: '',
        database: targetDb,
        schema: targetSchema,
        table: targetTable,
      }),
      buildTableColumnsCacheKey({
        connectionId: '',
        database: '',
        schema: targetSchema,
        table: targetTable,
      }),
      buildTableColumnsCacheKey({
        connectionId: '',
        database: '',
        schema: '',
        table: targetTable,
      }),
      ...(targetSchema ? [`${targetSchema}.${targetTable}`] : []),
      targetTable,
    ];

    for (const key of candidateKeys) {
      const hit = columnsMap[key];
      if (hit && hit.length > 0) {
        return [...hit];
      }
    }

    // Busca secundária nas chaves do mesmo connectionId + database quando schema não foi explicitado
    const connPrefix = connId ? `${connId}::` : '';
    for (const [key, cols] of Object.entries(columnsMap)) {
      if (!cols || cols.length === 0) continue;
      if (connPrefix && !key.startsWith(connPrefix)) continue;
      const parts = key.split('::');
      if (parts.length === 4) {
        const [, kDb, kSchema, kTable] = parts;
        if (kTable !== targetTable) continue;
        if (targetDb && kDb && kDb !== targetDb) continue;
        if (ref.schema && kSchema && kSchema !== ref.schema.toLowerCase()) continue;
        return [...cols];
      }
    }
  }

  // Fallback para colunas vindas do Explorer (`contextItems` com kind === 'column' e table/detail coincidente)
  const fromContext: ColumnMetadata[] = [];
  const seen = new Set<string>();
  for (const item of contextItems) {
    if (item.kind !== 'column') continue;
    const itemTable = (item.table ?? item.columnMeta?.tableName ?? '').trim().toLowerCase();
    const itemSchema = (item.schema ?? item.columnMeta?.schema ?? '').trim().toLowerCase();
    const itemDb = (item.database ?? item.columnMeta?.database ?? '').trim().toLowerCase();
    if (!itemTable || itemTable !== targetTable) continue;
    if (targetDb && itemDb && itemDb !== targetDb) continue;
    if (ref.schema && itemSchema && itemSchema !== ref.schema.toLowerCase()) continue;

    const colKey = item.label.toLowerCase();
    if (seen.has(colKey)) continue;
    seen.add(colKey);
    fromContext.push({
      name: item.label,
      dataType: item.columnMeta?.dataType ?? item.detail ?? 'coluna',
      nullable: item.columnMeta?.nullable ?? true,
      defaultValue: item.columnMeta?.defaultValue ?? null,
      isPrimaryKey: item.columnMeta?.isPrimaryKey ?? false,
      isForeignKey: item.columnMeta?.isForeignKey ?? false,
      foreignKeyTarget: item.columnMeta?.foreignKeyTarget,
    });
  }

  return fromContext;
}

/**
 * Extrai bindings de aliases declarados a partir das tabelas no escopo interno e nos escopos pais,
 * aplicando deduplicação case-insensitive e sombreamento (escopo interno prevalece sobre pai).
 * Tabelas físicas sem alias não são emitidas como alias; CTEs sem alias explícito são emitidas
 * como referência nomeada do bloco `WITH`.
 */
export function extractAliasesFromTables(
  tablesInScope: readonly TableReference[],
  parentTablesInScope: readonly TableReference[] = [],
): SqlAliasBinding[] {
  const bindings: SqlAliasBinding[] = [];
  const seen = new Set<string>();

  const registerFromList = (refs: readonly TableReference[], isParentScope: boolean) => {
    for (const ref of refs) {
      const hasExplicitAlias = Boolean(ref.alias);
      if (!hasExplicitAlias && !ref.isCte) {
        continue;
      }

      const alias = ref.alias ?? ref.table;
      const key = alias.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const origin: SqlAliasOrigin = ref.isDerived ? 'subquery' : ref.isCte ? 'cte' : 'table';
      const declarationStart = hasExplicitAlias ? ref.aliasStart : ref.tableStart;
      const declarationEnd = hasExplicitAlias ? ref.aliasEnd : ref.tableEnd;

      bindings.push({
        alias,
        targetTable: ref.isDerived ? 'subconsulta' : ref.table,
        ...(ref.schema ? { targetSchema: ref.schema } : {}),
        ...(ref.database ? { targetDatabase: ref.database } : {}),
        targetRawName: ref.rawName,
        origin,
        viaJoin: Boolean(ref.viaJoin),
        isParentScope,
        ...(declarationStart !== undefined ? { declarationStart } : {}),
        ...(declarationEnd !== undefined ? { declarationEnd } : {}),
      });
    }
  };

  registerFromList(tablesInScope, false);
  registerFromList(parentTablesInScope, true);

  return bindings;
}

/**
 * Analisador contextual leve e compartilhado de todas as instruções SQL de um script.
 * Isola instruções por `;` (ou início de nova instrução), extrai CTEs, tabelas, aliases
 * e a árvore plana de escopos de subconsultas com offsets absolutos — reutilizável pelo
 * autocomplete (`REC-027`) e pelo destaque semântico (`IDEIA-046` / `INB-008`).
 */
export function analyzeSqlStatements(
  sql: string,
  contextItems: readonly AutocompleteItem[] = [],
  activeContext?: AutocompleteContextFilter,
): SqlStatementContext[] {
  const allTokens = lexSqlWithOffsets(sql);
  const statements = splitStatementsWithBounds(allTokens, sql.length);
  const columnLookup = (ref: TableReference) =>
    lookupCachedColumnsForTable(ref, contextItems, activeContext);

  return statements.map((stmt, index) => {
    const { ctes, mainQueryStartIndex, bodies } = parseCteDefinitionsWithBodies(
      stmt.tokens,
      columnLookup,
    );
    const mainTokens =
      ctes.length > 0 && mainQueryStartIndex < stmt.tokens.length
        ? stmt.tokens.slice(mainQueryStartIndex)
        : stmt.tokens;

    const scopes: SqlScopeContext[] = [];

    const registerScopeTree = (
      branchTokens: LexToken[],
      scopeStart: number,
      scopeEnd: number,
      parentIndex: number | null,
      ancestorTables: readonly TableReference[],
      knownCtes: readonly CteDefinition[],
    ) => {
      const tables = extractTablesFromScopeTokens(branchTokens, knownCtes, columnLookup);
      const aliases = extractAliasesFromTables(tables, ancestorTables);
      const currentScopeIndex = scopes.length;
      scopes.push({
        start: scopeStart,
        end: scopeEnd,
        parentIndex,
        tables,
        aliases,
      });

      const nextAncestors = [...tables, ...ancestorTables];

      const scanSubqueries = (tokens: LexToken[]) => {
        for (let i = 0; i < tokens.length; i += 1) {
          if (tokens[i].kind !== 'lparen') continue;
          const openTok = tokens[i];
          const closeIdx = findMatchingParenIndex(tokens, i);
          const closeOffset = closeIdx === -1 ? scopeEnd : tokens[closeIdx].start;
          const inner =
            closeIdx === -1 ? tokens.slice(i + 1) : tokens.slice(i + 1, closeIdx);
          const firstInner = inner[0];

          if (isWord(firstInner, 'SELECT') || isWord(firstInner, 'WITH')) {
            const subCtes = isWord(firstInner, 'WITH')
              ? [...knownCtes, ...parseCteDefinitions(inner, columnLookup).ctes]
              : knownCtes;
            const subBranches = splitSetOperationBranches(inner);
            for (let b = 0; b < subBranches.length; b += 1) {
              const subBranch = subBranches[b];
              const subStart = b === 0 ? openTok.end : subBranch[0]?.start ?? openTok.end;
              const nextSubBranch = subBranches[b + 1];
              const subEnd = nextSubBranch ? nextSubBranch[0].start : closeOffset;
              registerScopeTree(
                subBranch,
                subStart,
                subEnd,
                currentScopeIndex,
                nextAncestors,
                subCtes,
              );
            }
          } else {
            // Parêntese de função ou agrupamento: continua buscando subconsultas internas
            scanSubqueries(inner);
          }

          if (closeIdx !== -1) {
            i = closeIdx;
          }
        }
      };

      scanSubqueries(branchTokens);
    };

    // Registra corpos das CTEs (cada CTE enxerga apenas as CTEs declaradas antes dela)
    for (let c = 0; c < bodies.length; c += 1) {
      const body = bodies[c];
      const priorCtes = ctes.slice(0, c);
      const cteBranches = splitSetOperationBranches(body.tokens);
      for (let b = 0; b < cteBranches.length; b += 1) {
        const branch = cteBranches[b];
        const bStart = b === 0 ? body.startOffset : branch[0]?.start ?? body.startOffset;
        const nextBranch = cteBranches[b + 1];
        const bEnd = nextBranch ? nextBranch[0].start : body.endOffset;
        registerScopeTree(branch, bStart, bEnd, null, [], priorCtes);
      }
    }

    // Registra ramos da consulta principal
    const rootTables: TableReference[] = [];
    const seenRootTables = new Set<string>();
    const mainStartOffset =
      ctes.length > 0 && mainQueryStartIndex < stmt.tokens.length
        ? stmt.tokens[mainQueryStartIndex].start
        : stmt.start;
    const branches = splitSetOperationBranches(mainTokens);

    for (let b = 0; b < branches.length; b += 1) {
      const branch = branches[b];
      if (branch.length === 0) continue;
      const bStart = b === 0 ? mainStartOffset : branch[0].start;
      const nextBranch = branches[b + 1];
      const bEnd = nextBranch ? nextBranch[0].start : stmt.end;
      const scopeIdxBefore = scopes.length;
      registerScopeTree(branch, bStart, bEnd, null, [], ctes);

      const branchRootScope = scopes[scopeIdxBefore];
      if (branchRootScope) {
        for (const ref of branchRootScope.tables) {
          const dedupeKey = `${(ref.database ?? '').toLowerCase()}::${(ref.schema ?? '').toLowerCase()}::${ref.table.toLowerCase()}::${(ref.alias ?? '').toLowerCase()}::${ref.aliasStart ?? ref.tableStart ?? ''}`;
          if (!seenRootTables.has(dedupeKey)) {
            seenRootTables.add(dedupeKey);
            rootTables.push(ref);
          }
        }
      }
    }

    return {
      index,
      start: stmt.start,
      end: stmt.end,
      endedWithSemicolon: stmt.endedWithSemicolon,
      ctes,
      tables: rootTables,
      aliases: extractAliasesFromTables(rootTables),
      scopes,
    };
  });
}

/**
 * Analisa a consulta SQL no cursor, devolvendo cláusula, prefixo, qualificadores, CTEs, tabelas e aliases em escopo.
 */
export function analyzeSqlAtCursor(
  sql: string,
  cursorPos: number,
  contextItems: readonly AutocompleteItem[] = [],
  activeContext?: AutocompleteContextFilter,
): SqlCursorAnalysis {
  const clampedCursor = Math.max(0, Math.min(cursorPos, sql.length));
  const allTokens = lexSqlWithOffsets(sql, clampedCursor);

  if (isCursorInsideCommentOrString(allTokens, clampedCursor)) {
    return {
      inCommentOrString: true,
      clause: 'fallback',
      prefix: '',
      replaceStart: clampedCursor,
      openDelimiter: null,
      qualifiers: [],
      tablesInScope: [],
      parentTablesInScope: [],
      aliasesInScope: [],
      ctesInScope: [],
      hasFromClause: false,
      statementStart: clampedCursor,
      statementEnd: clampedCursor,
    };
  }

  const statements = splitStatementsWithBounds(allTokens, sql.length);
  const activeStmt = selectActiveStatement(statements, clampedCursor, sql.length);

  const columnLookup = (ref: TableReference) =>
    lookupCachedColumnsForTable(ref, contextItems, activeContext);

  const { ctes, mainQueryStartIndex } = parseCteDefinitions(activeStmt.tokens, columnLookup);

  // Verifica se o cursor está dentro do corpo de alguma CTE ou na consulta principal
  let rootTokens = activeStmt.tokens;
  let rootStart = activeStmt.start;
  let rootEnd = activeStmt.end;

  if (ctes.length > 0 && mainQueryStartIndex < activeStmt.tokens.length) {
    const mainFirst = activeStmt.tokens[mainQueryStartIndex];
    if (clampedCursor >= mainFirst.start) {
      rootTokens = activeStmt.tokens.slice(mainQueryStartIndex);
      rootStart = mainFirst.start;
    }
  }

  // Isola o ramo UNION / INTERSECT / EXCEPT no nível raiz contendo o cursor
  const branches = splitSetOperationBranches(rootTokens);
  if (branches.length > 1) {
    for (let b = 0; b < branches.length; b += 1) {
      const branch = branches[b];
      const bStart = branch[0]?.start ?? rootStart;
      const nextBranch = branches[b + 1];
      const bEnd = nextBranch ? nextBranch[0].start : rootEnd;
      if (clampedCursor >= bStart && clampedCursor <= bEnd) {
        rootTokens = branch;
        rootStart = bStart;
        rootEnd = bEnd;
        break;
      }
    }
  }

  const scopeStack = resolveQueryScopeStack(rootTokens, rootStart, rootEnd, clampedCursor);
  const innerScope = scopeStack[scopeStack.length - 1];
  const parentScopes = scopeStack.slice(0, -1).reverse();

  const prefixInfo = extractCursorPrefixAndQualifiers(sql, clampedCursor, innerScope.startOffset);
  const clause = detectClauseAtCursor(innerScope.tokens, prefixInfo.chainStart, clampedCursor);

  const tablesInScope = extractTablesFromScopeTokens(innerScope.tokens, ctes, columnLookup);
  const parentTablesInScope: TableReference[] = [];
  for (const parent of parentScopes) {
    parentTablesInScope.push(...extractTablesFromScopeTokens(parent.tokens, ctes, columnLookup));
  }
  const aliasesInScope = extractAliasesFromTables(tablesInScope, parentTablesInScope);

  const hasFromClause =
    tablesInScope.length > 0 ||
    innerScope.tokens.some((tok) => {
      // Verifica se há FROM no nível 0 do escopo ativo
      return isWord(tok, 'FROM');
    });

  return {
    inCommentOrString: false,
    clause,
    prefix: prefixInfo.prefix,
    replaceStart: prefixInfo.replaceStart,
    openDelimiter: prefixInfo.openDelimiter,
    qualifiers: prefixInfo.qualifiers,
    tablesInScope,
    parentTablesInScope,
    aliasesInScope,
    ctesInScope: ctes,
    hasFromClause,
    statementStart: activeStmt.start,
    statementEnd: activeStmt.end,
  };
}

/**
 * Extrai as tabelas reais (não-CTE e não-derivadas) referenciadas na consulta atual para carregamento sob demanda via IPC.
 */
export function extractReferencedTablesForAutocomplete(
  sql: string,
  cursorPos: number,
  activeContext?: Pick<AutocompleteContextFilter, 'activeDatabase' | 'activeSchema'>,
): Array<{ database?: string; schema?: string; table: string }> {
  const analysis = analyzeSqlAtCursor(sql, cursorPos, [], activeContext);
  if (analysis.inCommentOrString) return [];

  const allRefs = [...analysis.tablesInScope, ...analysis.parentTablesInScope];
  const deduped = new Map<string, { database?: string; schema?: string; table: string }>();

  for (const ref of allRefs) {
    if (ref.isCte || ref.isDerived) continue;
    const table = ref.table.trim();
    if (!table || table.length < 1) continue;
    const database = ref.database?.trim() || activeContext?.activeDatabase?.trim() || undefined;
    const schema = ref.schema?.trim() || activeContext?.activeSchema?.trim() || undefined;
    const key = `${(database ?? '').toLowerCase()}::${(schema ?? '').toLowerCase()}::${table.toLowerCase()}`;
    if (!deduped.has(key)) {
      deduped.set(key, { database, schema, table });
    }
  }

  return Array.from(deduped.values());
}

function parseForeignKeyTarget(
  target: string,
): { schema?: string; table: string; column: string } | null {
  const parts = target
    .split('.')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 3) {
    return {
      schema: parts[parts.length - 3],
      table: parts[parts.length - 2],
      column: parts[parts.length - 1],
    };
  }
  if (parts.length === 2) {
    return {
      table: parts[0],
      column: parts[1],
    };
  }
  return null;
}

const JOIN_SINGULAR_EXCEPTIONS: Readonly<Record<string, string>> = {
  ordens: 'ordem',
  itens: 'item',
  imagens: 'imagem',
  mensagens: 'mensagem',
  origens: 'origem',
  viagens: 'viagem',
  usuarios: 'usuario',
  clientes: 'cliente',
  pedidos: 'pedido',
  produtos: 'produto',
  servicos: 'servico',
  paises: 'pais',
  meses: 'mes',
  valores: 'valor',
  autores: 'autor',
  setores: 'setor',
  categorias: 'categoria',
  empresas: 'empresa',
  pessoas: 'pessoa',
  contas: 'conta',
  faturas: 'fatura',
  notas: 'nota',
  categories: 'category',
  companies: 'company',
  countries: 'country',
  entries: 'entry',
  cities: 'city',
  statuses: 'status',
  addresses: 'address',
};

const PT_STOPWORDS_IN_TABLE = new Set<string>(['de', 'da', 'do', 'das', 'dos', 'e']);

function stripOuterIdentifierQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2) {
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      return trimmed.slice(1, -1).replace(/\]\]/g, ']');
    }
    if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
      return trimmed.slice(1, -1).replace(/""/g, '"');
    }
    if (trimmed.startsWith('`') && trimmed.endsWith('`')) {
      return trimmed.slice(1, -1).replace(/``/g, '`');
    }
  }
  return trimmed;
}

function extractBaseTableName(tableName: string): string {
  const trimmed = tableName.trim();
  if (!trimmed) return '';

  const parts: string[] = [];
  let current = '';
  let inBracket = false;
  let inDouble = false;
  let inBacktick = false;

  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === '[' && !inDouble && !inBacktick) {
      inBracket = true;
    } else if (ch === ']' && inBracket) {
      inBracket = false;
    } else if (ch === '"' && !inBracket && !inBacktick) {
      inDouble = !inDouble;
    } else if (ch === '`' && !inBracket && !inDouble) {
      inBacktick = !inBacktick;
    } else if (ch === '.' && !inBracket && !inDouble && !inBacktick) {
      parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  if (current) {
    parts.push(current);
  }

  return stripOuterIdentifierQuotes(parts[parts.length - 1] ?? trimmed);
}

function splitTableNameSegments(baseName: string): string[] {
  const rawParts = baseName
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .split(/[_\-\s]+/)
    .map((segment) => segment.replace(/[^A-Za-z0-9]/g, ''))
    .filter((segment) => segment.length > 0);
  return rawParts;
}

/**
 * Gera um alias curto e legível para uma tabela, evitando palavras reservadas SQL
 * e desambiguando colisões com aliases já declarados via sufixo numérico sequencial (`ods2`, `ods3`, ...).
 */
export function generateTableAlias(
  tableName: string,
  existingAliases?: Iterable<string>,
  options?: {
    style?: SqlTableAliasStyle;
    reservedKeywords?: ReadonlySet<string>;
  },
): string {
  const style: SqlTableAliasStyle = options?.style ?? 'initials';
  const reservedSource = options?.reservedKeywords ?? NON_ALIAS_KEYWORDS;
  const reservedLower = new Set<string>();
  for (const kw of reservedSource) {
    reservedLower.add(kw.trim().toLowerCase());
  }

  const existingLower = new Set<string>();
  if (existingAliases) {
    for (const alias of existingAliases) {
      const normalized = alias.trim().toLowerCase();
      if (normalized) {
        existingLower.add(normalized);
      }
    }
  }

  const baseName = extractBaseTableName(tableName);
  const segments = splitTableNameSegments(baseName);

  let candidateBase = '';
  if (style === 'prefix') {
    const joined = segments.join('').toLowerCase();
    candidateBase = joined.slice(0, 3);
  } else if (segments.length >= 2) {
    candidateBase = segments.map((seg) => seg[0].toLowerCase()).join('');
  } else if (segments.length === 1) {
    candidateBase = segments[0][0].toLowerCase();
  }

  if (!candidateBase) {
    candidateBase = 't';
  }

  const isReserved = reservedLower.has(candidateBase);
  if (!isReserved && !existingLower.has(candidateBase)) {
    return candidateBase;
  }

  const startSuffix = isReserved ? 1 : 2;
  for (let suffix = startSuffix; suffix < 1000; suffix += 1) {
    const nextCandidate = `${candidateBase}${suffix}`;
    if (!reservedLower.has(nextCandidate) && !existingLower.has(nextCandidate)) {
      return nextCandidate;
    }
  }

  return `${candidateBase}${Date.now()}`;
}

function singularizeWord(word: string): string {
  const lower = word.toLowerCase();
  if (JOIN_SINGULAR_EXCEPTIONS[lower]) {
    return JOIN_SINGULAR_EXCEPTIONS[lower];
  }
  if (lower.length > 4 && lower.endsWith('ies')) {
    return `${lower.slice(0, -3)}y`;
  }
  if (lower.length > 4 && lower.endsWith('ens')) {
    return `${lower.slice(0, -3)}em`;
  }
  if (lower.length > 4 && lower.endsWith('oes')) {
    return `${lower.slice(0, -3)}ao`;
  }
  if (lower.length > 4 && (lower.endsWith('ses') || lower.endsWith('xes') || lower.endsWith('zes'))) {
    return lower.slice(0, -2);
  }
  if (lower.length > 3 && lower.endsWith('s') && !lower.endsWith('ss')) {
    return lower.slice(0, -1);
  }
  return lower;
}

function buildTableNameVariants(tableName: string): Set<string> {
  const variants = new Set<string>();
  const baseName = extractBaseTableName(tableName).toLowerCase();
  if (!baseName) return variants;

  const segments = splitTableNameSegments(baseName).map((s) => s.toLowerCase());
  const normalizedSnake = segments.join('_');
  const normalizedCompact = segments.join('');
  if (normalizedSnake) variants.add(normalizedSnake);
  if (normalizedCompact) variants.add(normalizedCompact);

  const singularSegments = segments.map((seg) => singularizeWord(seg));
  const singularSnake = singularSegments.join('_');
  const singularCompact = singularSegments.join('');
  if (singularSnake) variants.add(singularSnake);
  if (singularCompact) variants.add(singularCompact);

  // Variantes sem preposições PT (ex.: ordens_de_servico -> ordem_servico / ordens_servico)
  const contentSegments = segments.filter((seg) => !PT_STOPWORDS_IN_TABLE.has(seg));
  if (contentSegments.length > 0 && contentSegments.length < segments.length) {
    variants.add(contentSegments.join('_'));
    variants.add(contentSegments.join(''));
    const singularContent = contentSegments.map((seg) => singularizeWord(seg));
    variants.add(singularContent.join('_'));
    variants.add(singularContent.join(''));
  }

  // Também inclui forma singular somente do último segmento (ex.: item_pedidos -> item_pedido)
  if (segments.length >= 2) {
    const lastSingular = [...segments.slice(0, -1), singularizeWord(segments[segments.length - 1])];
    variants.add(lastSingular.join('_'));
    variants.add(lastSingular.join(''));
  }

  return variants;
}

function extractForeignKeyStem(columnName: string): string | null {
  const lower = columnName.trim().toLowerCase();
  if (lower === 'id' || lower.length < 4) return null;
  if (lower.endsWith('_id') && lower.length > 3) {
    return lower.slice(0, -3);
  }
  if (lower.startsWith('id_') && lower.length > 3) {
    return lower.slice(3);
  }
  if (lower.endsWith('id') && !lower.endsWith('_id') && columnName.length > 3) {
    const prevChar = columnName[columnName.length - 3];
    if (/[a-z0-9]/.test(prevChar) && columnName[columnName.length - 2] === 'I') {
      return columnName.slice(0, -2).toLowerCase();
    }
  }
  return null;
}

function isKeyLikeColumnName(columnName: string): boolean {
  const lower = columnName.trim().toLowerCase();
  return lower.endsWith('_id') || lower.startsWith('id_');
}

function findPrimaryKeyCandidate(columns: readonly ColumnMetadata[], targetVariants: Set<string>): ColumnMetadata | null {
  const explicitPk = columns.find((col) => col.isPrimaryKey);
  if (explicitPk) return explicitPk;

  const exactId = columns.find((col) => col.name.toLowerCase() === 'id');
  if (exactId) return exactId;

  for (const col of columns) {
    const stem = extractForeignKeyStem(col.name);
    if (stem && targetVariants.has(stem)) {
      return col;
    }
  }

  return null;
}

function canonicalJoinKey(leftRef: string, leftCol: string, rightRef: string, rightCol: string): string {
  const a = `${leftRef}.${leftCol}`.toLowerCase();
  const b = `${rightRef}.${rightCol}`.toLowerCase();
  return a <= b ? `${a}=${b}` : `${b}=${a}`;
}

/**
 * Gera sugestões de condição `ON` com base em metadados de chaves estrangeiras (`FK`)
 * e heurísticas de correspondência de colunas (`*_id` / `id_*` e colunas-chave em comum),
 * utilizando sempre os aliases já declarados nas tabelas em escopo.
 */
function buildForeignKeyJoinSuggestions(
  tablesInScope: readonly TableReference[],
  contextItems: readonly AutocompleteItem[],
  activeContext?: AutocompleteContextFilter,
): AutocompleteItem[] {
  if (tablesInScope.length < 2) return [];

  const fkSuggestions: AutocompleteItem[] = [];
  const heuristicSuggestions: AutocompleteItem[] = [];
  const sharedSuggestions: AutocompleteItem[] = [];
  const seen = new Set<string>();

  const refLabel = (ref: TableReference): string => ref.alias || ref.table;
  const latest = tablesInScope[tablesInScope.length - 1];
  const others = tablesInScope.slice(0, -1);

  const pushUnique = (
    target: AutocompleteItem[],
    leftRef: TableReference,
    leftCol: string,
    rightRef: TableReference,
    rightCol: string,
    detail: string,
  ) => {
    const leftLabel = refLabel(leftRef);
    const rightLabel = refLabel(rightRef);
    const key = canonicalJoinKey(leftLabel, leftCol, rightLabel, rightCol);
    if (seen.has(key)) return;
    seen.add(key);

    const condition = `${leftLabel}.${leftCol} = ${rightLabel}.${rightCol}`;
    target.push({
      label: condition,
      insertText: condition,
      kind: 'join_condition',
      detail,
    });
  };

  const checkExplicitForeignKey = (sourceRef: TableReference, targetRef: TableReference) => {
    const sourceCols = lookupCachedColumnsForTable(sourceRef, contextItems, activeContext);
    for (const col of sourceCols) {
      if (!col.isForeignKey || !col.foreignKeyTarget) continue;
      const parsed = parseForeignKeyTarget(col.foreignKeyTarget);
      if (!parsed) continue;
      if (parsed.table.toLowerCase() !== targetRef.table.toLowerCase()) continue;
      if (
        parsed.schema &&
        targetRef.schema &&
        parsed.schema.toLowerCase() !== targetRef.schema.toLowerCase()
      ) {
        continue;
      }

      pushUnique(
        fkSuggestions,
        sourceRef,
        col.name,
        targetRef,
        parsed.column,
        `FK → ${targetRef.table}.${parsed.column}`,
      );
    }
  };

  const checkImplicitForeignKey = (sourceRef: TableReference, targetRef: TableReference) => {
    const sourceCols = lookupCachedColumnsForTable(sourceRef, contextItems, activeContext);
    const targetCols = lookupCachedColumnsForTable(targetRef, contextItems, activeContext);
    if (sourceCols.length === 0 || targetCols.length === 0) return;

    const targetVariants = buildTableNameVariants(targetRef.table);
    const targetPk = findPrimaryKeyCandidate(targetCols, targetVariants);
    if (!targetPk) return;

    for (const col of sourceCols) {
      const stem = extractForeignKeyStem(col.name);
      if (!stem) continue;
      if (!targetVariants.has(stem)) continue;

      // Evita sugerir auto-referência idêntica da mesma coluna
      if (
        sourceRef.table.toLowerCase() === targetRef.table.toLowerCase() &&
        refLabel(sourceRef).toLowerCase() === refLabel(targetRef).toLowerCase() &&
        col.name.toLowerCase() === targetPk.name.toLowerCase()
      ) {
        continue;
      }

      pushUnique(
        heuristicSuggestions,
        sourceRef,
        col.name,
        targetRef,
        targetPk.name,
        `Sugestão por coluna → ${targetRef.table}.${targetPk.name}`,
      );
    }
  };

  const checkSharedKeyColumns = (leftRef: TableReference, rightRef: TableReference) => {
    const leftCols = lookupCachedColumnsForTable(leftRef, contextItems, activeContext);
    const rightCols = lookupCachedColumnsForTable(rightRef, contextItems, activeContext);
    if (leftCols.length === 0 || rightCols.length === 0) return;

    const rightByLower = new Map<string, ColumnMetadata>();
    for (const col of rightCols) {
      if (isKeyLikeColumnName(col.name)) {
        rightByLower.set(col.name.toLowerCase(), col);
      }
    }

    for (const col of leftCols) {
      if (!isKeyLikeColumnName(col.name)) continue;
      const match = rightByLower.get(col.name.toLowerCase());
      if (!match) continue;
      pushUnique(
        sharedSuggestions,
        leftRef,
        col.name,
        rightRef,
        match.name,
        `Coluna em comum → ${rightRef.table}.${match.name}`,
      );
    }
  };

  // Prioriza pares envolvendo a tabela recém-unida no JOIN atual
  for (const other of others) {
    checkExplicitForeignKey(latest, other);
    checkExplicitForeignKey(other, latest);
  }
  for (const other of others) {
    checkImplicitForeignKey(latest, other);
    checkImplicitForeignKey(other, latest);
  }
  for (const other of others) {
    checkSharedKeyColumns(latest, other);
  }

  return [...fkSuggestions, ...heuristicSuggestions, ...sharedSuggestions];
}

export interface FuzzyScoreResult {
  /** Nível de correspondência: 0 exata, 1 prefixo, 2 início de segmento, 3 contains, 4 subsequência difusa */
  rank: 0 | 1 | 2 | 3 | 4;
  /** Pontuação composta (maior = melhor) para ordenação fina dentro do mesmo nível */
  score: number;
  /** Índices (0-based) dos caracteres casados em `candidate` */
  matches: number[];
}

function isSegmentBoundaryAt(candidate: string, index: number): boolean {
  if (index <= 0) return true;
  const prev = candidate[index - 1];
  const curr = candidate[index];
  if (prev === '_' || prev === '.' || prev === '-' || prev === ' ' || prev === '\t') {
    return true;
  }
  // Transição de caixa camelCase (ex.: `firstName` -> `N`)
  return /[a-z0-9]/.test(prev) && /[A-Z]/.test(curr);
}

function buildRangeIndices(start: number, length: number): number[] {
  const indices: number[] = [];
  for (let i = 0; i < length; i += 1) {
    indices.push(start + i);
  }
  return indices;
}

/**
 * Avalia correspondência estrita (níveis 0–3: exata, prefixo, início de segmento ou contígua),
 * sem subsequência difusa. Utilizada para palavras-chave e funções SQL nativas.
 */
function strictMatchScore(query: string, candidate: string): FuzzyScoreResult | null {
  if (!query) {
    return { rank: 0, score: 0, matches: [] };
  }
  const qLower = query.toLowerCase();
  const cLower = candidate.toLowerCase();

  // 0. Exata
  if (cLower === qLower) {
    return { rank: 0, score: 10000, matches: buildRangeIndices(0, qLower.length) };
  }

  // 1. Prefixo
  if (cLower.startsWith(qLower)) {
    return {
      rank: 1,
      score: 8000 - Math.min(500, candidate.length - query.length),
      matches: buildRangeIndices(0, qLower.length),
    };
  }

  // 2. Início de segmento (após _, ., -, espaço ou mudança de caixa)
  let searchFrom = 0;
  let firstContiguousIdx = -1;
  while (searchFrom <= cLower.length - qLower.length) {
    const idx = cLower.indexOf(qLower, searchFrom);
    if (idx === -1) break;
    if (firstContiguousIdx === -1) firstContiguousIdx = idx;
    if (isSegmentBoundaryAt(candidate, idx)) {
      return {
        rank: 2,
        score: 6000 - idx * 5 - Math.min(500, candidate.length - query.length),
        matches: buildRangeIndices(idx, qLower.length),
      };
    }
    searchFrom = idx + 1;
  }

  // 3. Contígua em qualquer posição (contains)
  if (firstContiguousIdx !== -1) {
    return {
      rank: 3,
      score: 4000 - firstContiguousIdx * 5 - Math.min(500, candidate.length - query.length),
      matches: buildRangeIndices(firstContiguousIdx, qLower.length),
    };
  }

  return null;
}

/**
 * Calcula correspondência e pontuação difusa (5 níveis):
 * 0 exata > 1 prefixo > 2 início de segmento > 3 contígua > 4 subsequência ordenada por proximidade.
 */
export function fuzzyScore(query: string, candidate: string): FuzzyScoreResult | null {
  const strict = strictMatchScore(query, candidate);
  if (strict !== null) return strict;

  const qLower = query.toLowerCase();
  const cLower = candidate.toLowerCase();
  const qLen = qLower.length;
  const cLen = cLower.length;

  if (qLen > cLen) return null;

  // Coleta posições possíveis de cada caractere da consulta para achar a subsequência mais compacta
  const positionsByChar: number[][] = [];
  let minPossible = 0;
  for (let qi = 0; qi < qLen; qi += 1) {
    const ch = qLower[qi];
    const positions: number[] = [];
    for (let ci = minPossible; ci < cLen; ci += 1) {
      if (cLower[ci] === ch) {
        positions.push(ci);
      }
    }
    if (positions.length === 0) return null;
    positionsByChar.push(positions);
    minPossible = positions[0] + 1;
  }

  // DP sobre as posições: maximiza proximidade (bônus consecutivo / início de segmento, penaliza gaps)
  const NEG_INF = -1e9;
  const dpScores: number[][] = positionsByChar.map((p) => new Array<number>(p.length).fill(NEG_INF));
  const dpPrev: number[][] = positionsByChar.map((p) => new Array<number>(p.length).fill(-1));

  for (let j = 0; j < positionsByChar[0].length; j += 1) {
    const pos = positionsByChar[0][j];
    const boundaryBonus = isSegmentBoundaryAt(candidate, pos) ? 20 : 0;
    dpScores[0][j] = boundaryBonus - pos * 2;
  }

  for (let qi = 1; qi < qLen; qi += 1) {
    const prevPositions = positionsByChar[qi - 1];
    const currPositions = positionsByChar[qi];
    for (let j = 0; j < currPositions.length; j += 1) {
      const currPos = currPositions[j];
      const boundaryBonus = isSegmentBoundaryAt(candidate, currPos) ? 20 : 0;
      let bestScore = NEG_INF;
      let bestPrevIdx = -1;

      for (let k = 0; k < prevPositions.length; k += 1) {
        const prevPos = prevPositions[k];
        if (prevPos >= currPos) break;
        const gap = currPos - prevPos - 1;
        const consecutiveBonus = gap === 0 ? 18 : 0;
        const stepScore = dpScores[qi - 1][k] + consecutiveBonus + boundaryBonus - gap * 6;
        if (stepScore > bestScore) {
          bestScore = stepScore;
          bestPrevIdx = k;
        }
      }

      dpScores[qi][j] = bestScore;
      dpPrev[qi][j] = bestPrevIdx;
    }
  }

  // Seleciona o melhor término
  const lastRow = dpScores[qLen - 1];
  let bestEndIdx = -1;
  let bestTotal = NEG_INF;
  for (let j = 0; j < lastRow.length; j += 1) {
    if (lastRow[j] > bestTotal) {
      bestTotal = lastRow[j];
      bestEndIdx = j;
    }
  }
  if (bestEndIdx === -1) return null;

  const matches = new Array<number>(qLen);
  let cursor = bestEndIdx;
  for (let qi = qLen - 1; qi >= 0; qi -= 1) {
    matches[qi] = positionsByChar[qi][cursor];
    cursor = dpPrev[qi][cursor];
  }

  const span = matches[qLen - 1] - matches[0] + 1;
  const totalGap = span - qLen;
  const lengthPenalty = Math.min(200, cLen - qLen);
  const score = Math.max(
    1,
    2000 + bestTotal - totalGap * 10 - matches[0] - lengthPenalty,
  );

  return { rank: 4, score, matches };
}

function applyKeywordCase(text: string, keywordCase: 'upper' | 'lower'): string {
  return keywordCase === 'lower' ? text.toLowerCase() : text.toUpperCase();
}

function buildColumnAutocompleteItems(
  refs: readonly TableReference[],
  contextItems: readonly AutocompleteItem[],
  activeContext: AutocompleteContextFilter | undefined,
  includeTablePrefixInDetail: boolean,
): AutocompleteItem[] {
  const items: AutocompleteItem[] = [];
  const seen = new Set<string>();

  for (const ref of refs) {
    const cols = lookupCachedColumnsForTable(ref, contextItems, activeContext);
    const displayOwner = ref.alias || ref.table;
    for (const col of cols) {
      const dedupeKey = `${displayOwner.toLowerCase()}:${col.name.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const detail = includeTablePrefixInDetail
        ? `${displayOwner} • ${col.dataType}`
        : col.dataType;

      items.push({
        label: col.name,
        kind: 'column',
        detail,
        database: ref.database ?? activeContext?.activeDatabase,
        schema: ref.schema ?? activeContext?.activeSchema,
        table: ref.table,
        columnMeta: {
          dataType: col.dataType,
          nullable: col.nullable,
          defaultValue: col.defaultValue,
          isPrimaryKey: col.isPrimaryKey,
          isForeignKey: col.isForeignKey,
          foreignKeyTarget: col.foreignKeyTarget,
          tableName: ref.table,
          tableAlias: ref.alias,
          schema: ref.schema ?? activeContext?.activeSchema,
          database: ref.database ?? activeContext?.activeDatabase,
        },
      });
    }
  }

  return items;
}

function buildAliasAutocompleteItems(
  aliasesInScope: readonly SqlAliasBinding[],
  tablesInScope: readonly TableReference[],
  parentTablesInScope: readonly TableReference[],
  contextItems: readonly AutocompleteItem[],
  activeContext: AutocompleteContextFilter | undefined,
): AutocompleteItem[] {
  const items: AutocompleteItem[] = [];

  for (const binding of aliasesInScope) {
    const candidateRefs = binding.isParentScope ? parentTablesInScope : tablesInScope;
    const lowerAlias = binding.alias.toLowerCase();
    const matchingRef =
      candidateRefs.find((r) => (r.alias ?? r.table).toLowerCase() === lowerAlias) ??
      candidateRefs.find((r) => r.table.toLowerCase() === binding.targetTable.toLowerCase());

    const colsCount = matchingRef
      ? lookupCachedColumnsForTable(matchingRef, contextItems, activeContext).length
      : 0;

    let detail: string;
    if (binding.origin === 'table') {
      detail = binding.targetSchema
        ? `${binding.targetSchema}.${binding.targetTable}`
        : binding.targetTable;
    } else if (binding.origin === 'cte') {
      detail =
        binding.alias.toLowerCase() === binding.targetTable.toLowerCase()
          ? 'CTE'
          : `CTE • ${binding.targetTable}`;
    } else {
      detail = 'Subconsulta';
    }

    items.push({
      label: binding.alias,
      kind: 'alias',
      detail,
      database: binding.targetDatabase ?? activeContext?.activeDatabase,
      schema: binding.targetSchema ?? activeContext?.activeSchema,
      table: binding.origin === 'subquery' ? undefined : binding.targetTable,
      aliasMeta: {
        alias: binding.alias,
        targetTable: binding.targetTable,
        targetSchema: binding.targetSchema,
        targetDatabase: binding.targetDatabase,
        origin: binding.origin,
        viaJoin: binding.viaJoin,
        isParentScope: binding.isParentScope,
        columnCount: colsCount > 0 ? colsCount : undefined,
      },
    });
  }

  return items;
}

/**
 * Calcula o texto final, posição do cursor/seleção e se o autocomplete deve reabrir imediatamente
 * após a confirmação de uma sugestão (fluxo acelerado para aliases, bancos, criação automática
 * de alias em FROM/JOIN e sugestão imediata após `ON` em `JOIN`).
 */
export function computeAutocompleteInsertion(params: {
  sql: string;
  cursorPos: number;
  replaceStart: number;
  openDelimiter: '[' | '"' | '`' | null;
  item: AutocompleteItem;
  analysis?: SqlCursorAnalysis;
  autoTableAliasEnabled?: boolean;
  autoTableAliasStyle?: SqlTableAliasStyle;
}): AutocompleteInsertionResult {
  const {
    sql,
    cursorPos,
    replaceStart,
    openDelimiter,
    item,
    analysis,
    autoTableAliasEnabled = false,
    autoTableAliasStyle = 'initials',
  } = params;
  const after = sql.slice(cursorPos);

  let baseInsertion = item.insertText ?? item.label;
  if (
    openDelimiter &&
    item.kind !== 'keyword' &&
    item.kind !== 'join_condition' &&
    item.kind !== 'function'
  ) {
    const closeDelimiter = openDelimiter === '[' ? ']' : openDelimiter;
    baseInsertion = `${openDelimiter}${baseInsertion}${closeDelimiter}`;
  }

  if (item.kind === 'alias' || item.kind === 'database') {
    if (after.startsWith('.')) {
      return {
        nextSql: `${sql.slice(0, replaceStart)}${baseInsertion}${after}`,
        nextCursorPos: replaceStart + baseInsertion.length + 1,
        reopenAutocomplete: true,
      };
    }
    const insertion = `${baseInsertion}.`;
    return {
      nextSql: `${sql.slice(0, replaceStart)}${insertion}${after}`,
      nextCursorPos: replaceStart + insertion.length,
      reopenAutocomplete: true,
    };
  }

  const isJoinTableSelection =
    (item.kind === 'table' || item.kind === 'view' || item.kind === 'cte') &&
    analysis?.clause === 'join' &&
    !after.startsWith('.');

  const trailingWordMatch = /^[ \t]+([A-Za-z_][A-Za-z0-9_$]*)/.exec(after);
  const trailingWordUpper = trailingWordMatch ? trailingWordMatch[1].toUpperCase() : null;
  const hasExistingAliasAfter =
    trailingWordUpper !== null &&
    (trailingWordUpper === 'AS' || !NON_ALIAS_KEYWORDS.has(trailingWordUpper));

  if (
    autoTableAliasEnabled &&
    (item.kind === 'table' || item.kind === 'view' || item.kind === 'cte') &&
    analysis &&
    (analysis.clause === 'from' || analysis.clause === 'join') &&
    !after.startsWith('.')
  ) {
    if (!hasExistingAliasAfter) {
      const existingAliases = new Set<string>();
      for (const binding of analysis.aliasesInScope) {
        if (binding.alias) existingAliases.add(binding.alias);
      }
      for (const ref of analysis.tablesInScope) {
        if (ref.alias) existingAliases.add(ref.alias);
      }

      const alias = generateTableAlias(item.label, existingAliases, {
        style: autoTableAliasStyle,
      });

      const prefix = sql.slice(0, replaceStart);
      const separator = after.startsWith(' ') || after.startsWith('\t') ? '' : '';
      const inserted = `${baseInsertion} ${alias}`;
      const normalizedAfter =
        after.length === 0 || /^[\r\n,;)]/.test(after) || /^[ \t]/.test(after)
          ? after
          : ` ${after}`;
      const aliasStart = replaceStart + baseInsertion.length + 1;
      const aliasEnd = aliasStart + alias.length;

      return {
        nextSql: `${prefix}${inserted}${separator}${normalizedAfter}`,
        nextCursorPos: aliasEnd,
        nextSelectionStart: aliasStart,
        nextSelectionEnd: aliasEnd,
        reopenAutocomplete: isJoinTableSelection,
        ...(isJoinTableSelection ? { pendingJoinOn: true } : {}),
      };
    }
  }

  if (isJoinTableSelection && !hasExistingAliasAfter) {
    return {
      nextSql: `${sql.slice(0, replaceStart)}${baseInsertion}${after}`,
      nextCursorPos: replaceStart + baseInsertion.length,
      reopenAutocomplete: true,
      pendingJoinOn: true,
    };
  }

  if (
    item.kind === 'keyword' &&
    item.label.toUpperCase() === 'ON' &&
    analysis?.clause === 'post_join'
  ) {
    const needsSpace = !/^[ \t]/.test(after);
    const insertion = needsSpace ? `${baseInsertion} ` : baseInsertion;
    const nextPos = replaceStart + insertion.length + (needsSpace ? 0 : 1);
    return {
      nextSql: `${sql.slice(0, replaceStart)}${insertion}${after}`,
      nextCursorPos: Math.min(nextPos, replaceStart + insertion.length + after.length),
      reopenAutocomplete: true,
    };
  }

  return {
    nextSql: `${sql.slice(0, replaceStart)}${baseInsertion}${after}`,
    nextCursorPos: replaceStart + baseInsertion.length,
    reopenAutocomplete: false,
  };
}

/**
 * Calcula a inserção de uma sugestão `ON` / `ON <condição>` exibida logo após escolher uma
 * tabela em `JOIN`, preservando intactos a tabela e o alias recém-inseridos (mesmo se selecionado).
 */
export function computePendingJoinOnInsertion(params: {
  sql: string;
  insertPos: number;
  item: AutocompleteItem;
}): AutocompleteInsertionResult {
  const { sql, insertPos, item } = params;
  const prefix = sql.slice(0, insertPos);
  const after = sql.slice(insertPos);
  const rawInsert = item.insertText ?? item.label;

  if (item.kind === 'keyword' && item.label.toUpperCase() === 'ON') {
    const needsTrailingSpace = !/^[ \t]/.test(after);
    const insertion = ` ${rawInsert}${needsTrailingSpace ? ' ' : ''}`;
    const nextCursorPos = insertPos + insertion.length + (needsTrailingSpace ? 0 : 1);
    return {
      nextSql: `${prefix}${insertion}${after}`,
      nextCursorPos: Math.min(nextCursorPos, prefix.length + insertion.length + after.length),
      reopenAutocomplete: true,
    };
  }

  const insertion = ` ${rawInsert}`;
  return {
    nextSql: `${prefix}${insertion}${after}`,
    nextCursorPos: insertPos + insertion.length,
    reopenAutocomplete: false,
  };
}

/**
 * Monta sugestões `ON <condição>` (e a palavra-chave `ON`) imediatamente após selecionar uma
 * tabela em `JOIN`, avaliando um contexto virtual ` on ` sem alterar o texto real do editor.
 */
export function getPostJoinOnAutocompleteResult(
  sql: string,
  insertPos: number,
  contextItems: readonly AutocompleteItem[],
  activeContext?: AutocompleteContextFilter,
): AutocompleteResult {
  const clampedPos = Math.max(0, Math.min(insertPos, sql.length));
  const virtualSql = `${sql.slice(0, clampedPos)} on ${sql.slice(clampedPos)}`;
  const virtualCursor = clampedPos + 4;
  const base = getAutocompleteResult(virtualSql, virtualCursor, contextItems, activeContext);
  const effectiveKeywordCase: 'upper' | 'lower' = activeContext?.keywordCase ?? 'upper';
  const onKeyword = applyKeywordCase('ON', effectiveKeywordCase);

  const joinItems: AutocompleteItem[] = base.items
    .filter((item) => item.kind === 'join_condition')
    .map((item) => ({
      ...item,
      label: `${onKeyword} ${item.label}`,
      insertText: `${onKeyword} ${item.insertText ?? item.label}`,
    }));

  const onKeywordItem: AutocompleteItem = {
    label: onKeyword,
    insertText: onKeyword,
    kind: 'keyword',
    detail: 'Palavra-chave',
  };

  return {
    items: [...joinItems, onKeywordItem],
    analysis: base.analysis,
  };
}

function isTableExpectingClause(clause: AutocompleteClause): boolean {
  return (
    clause === 'from' ||
    clause === 'join' ||
    clause === 'update_target' ||
    clause === 'insert_target' ||
    clause === 'delete_from'
  );
}

/**
 * Indica se o contexto no cursor depende de metadados do banco (tabelas, colunas, views).
 * Usado para não interromper a digitação de palavras-chave iniciais (SELECT, WITH, etc.).
 */
export function isMetadataDependentContext(analysis: SqlCursorAnalysis): boolean {
  return analysis.qualifiers.length > 0 || isTableExpectingClause(analysis.clause);
}

/**
 * Detecta a última instrução `USE <banco>` válida acima do cursor,
 * ignorando comentários (`--`, `/* ... *\/`) e strings literais.
 */
export function detectUseDatabaseAboveCursor(sql: string, cursorPos: number): string | undefined {
  const limit = Math.max(0, Math.min(cursorPos, sql.length));
  const slice = sql.slice(0, limit);
  let lastDb: string | undefined;
  let i = 0;

  while (i < slice.length) {
    const ch = slice[i];
    const next = slice[i + 1];

    // Comentário de linha --
    if (ch === '-' && next === '-') {
      const nl = slice.indexOf('\n', i + 2);
      if (nl === -1) break;
      i = nl + 1;
      continue;
    }

    // Comentário de bloco /* ... */
    if (ch === '/' && next === '*') {
      const close = slice.indexOf('*/', i + 2);
      if (close === -1) break;
      i = close + 2;
      continue;
    }

    // String literal '...'
    if (ch === "'") {
      let j = i + 1;
      while (j < slice.length) {
        if (slice[j] === "'" && slice[j + 1] === "'") {
          j += 2;
          continue;
        }
        if (slice[j] === "'") {
          j += 1;
          break;
        }
        j += 1;
      }
      i = j;
      continue;
    }

    // Palavra USE fora de identificador maior
    if (
      (ch === 'u' || ch === 'U') &&
      (i === 0 || !/[A-Za-z0-9_$.]/.test(slice[i - 1])) &&
      slice.slice(i, i + 3).toUpperCase() === 'USE' &&
      i + 3 < slice.length &&
      /[ \t\r\n]/.test(slice[i + 3])
    ) {
      let j = i + 3;
      while (j < slice.length && /[ \t\r\n]/.test(slice[j])) j += 1;
      if (j < slice.length) {
        const delim = slice[j];
        if (delim === '`' || delim === '"' || delim === '[') {
          const closeChar = delim === '[' ? ']' : delim;
          let k = j + 1;
          let name = '';
          while (k < slice.length) {
            if (slice[k] === closeChar) {
              if (slice[k + 1] === closeChar) {
                name += closeChar;
                k += 2;
                continue;
              }
              k += 1;
              break;
            }
            name += slice[k];
            k += 1;
          }
          if (name.trim()) {
            lastDb = name.trim();
          }
          i = k;
          continue;
        }
        const match = slice.slice(j).match(/^[A-Za-z_@#][A-Za-z0-9_$@#-]*/);
        if (match) {
          lastDb = match[0];
          i = j + match[0].length;
          continue;
        }
      }
    }

    i += 1;
  }

  return lastDb;
}

/**
 * Verifica se a consulta no cursor já utiliza qualificador explícito de banco/esquema
 * (ex.: `banco.tabela`, `banco.esquema.tabela` ou `<banco>.` em FROM/JOIN).
 */
export function hasExplicitDatabaseQualifier(
  analysis: SqlCursorAnalysis,
  availableDatabases: readonly string[] = [],
): boolean {
  if (analysis.qualifiers.length >= 2) {
    return true;
  }

  const dbSet = new Set(availableDatabases.map((d) => d.trim().toLowerCase()).filter(Boolean));

  if (analysis.qualifiers.length === 1 && isTableExpectingClause(analysis.clause)) {
    const qLower = analysis.qualifiers[0].toLowerCase();
    if (dbSet.has(qLower)) {
      return true;
    }
  }

  const allRefs = [...analysis.tablesInScope, ...analysis.parentTablesInScope];
  for (const ref of allRefs) {
    if (ref.database) return true;
    if (ref.schema && (dbSet.size === 0 || dbSet.has(ref.schema.toLowerCase()))) {
      return true;
    }
  }

  return false;
}

/**
 * Resolve o estado orientativo exibido no popup de autocomplete (ou `null` quando não aplicável).
 * Todas as mensagens usam linguagem amigável sem detalhes técnicos internos.
 */
export function resolveAutocompleteEmptyState(params: {
  hasConnection: boolean;
  activeDatabase?: string;
  sql: string;
  cursorPos: number;
  analysis: SqlCursorAnalysis;
  itemsCount: number;
  isLoadingColumns: boolean;
  availableDatabases?: readonly string[];
}): AutocompleteEmptyState | null {
  const {
    hasConnection,
    activeDatabase,
    sql,
    cursorPos,
    analysis,
    itemsCount,
    isLoadingColumns,
    availableDatabases = [],
  } = params;

  if (!hasConnection) {
    return {
      kind: 'no_connection',
      title: 'Nenhuma conexão ativa',
      description: 'Conecte-se a um servidor para carregar tabelas, colunas e sugestões.',
    };
  }

  const hasActiveDb = Boolean(activeDatabase?.trim());
  const useDb = detectUseDatabaseAboveCursor(sql, cursorPos);
  const explicitQualifier = hasExplicitDatabaseQualifier(analysis, availableDatabases);

  if (!hasActiveDb && !useDb && !explicitQualifier) {
    return {
      kind: 'missing_database',
      title: 'Nenhuma base selecionada',
      description: 'Escolha uma base de dados para carregar tabelas e colunas.',
      showDatabasePicker: true,
    };
  }

  if (itemsCount === 0 && !isLoadingColumns) {
    if (analysis.qualifiers.length > 0) {
      const refName = analysis.qualifiers.join('.');
      return {
        kind: 'unknown_table_or_alias',
        title: `"${refName}" não encontrado`,
        description:
          'Verifique se o nome ou alias está correto na base ativa ou se a tabela foi declarada na consulta.',
        referenceName: refName,
      };
    }

    return {
      kind: 'unknown_table_or_alias',
      title: 'Nenhuma sugestão encontrada',
      description:
        'Não há tabelas, aliases ou colunas correspondentes neste ponto na base ativa.',
    };
  }

  return null;
}

/**
 * Motor completo de autocomplete contextual: retorna sugestões ordenadas e metadados de posição/substituição.
 */
export function getAutocompleteResult(
  sql: string,
  cursorPos: number,
  contextItems: readonly AutocompleteItem[],
  activeContext?: AutocompleteContextFilter,
): AutocompleteResult {
  const detectedUseDb = !activeContext?.activeDatabase?.trim()
    ? detectUseDatabaseAboveCursor(sql, cursorPos)
    : undefined;
  const effectiveContext: AutocompleteContextFilter | undefined = detectedUseDb
    ? { ...activeContext, activeDatabase: detectedUseDb }
    : activeContext;

  const analysis = analyzeSqlAtCursor(sql, cursorPos, contextItems, effectiveContext);
  const maxResults = effectiveContext?.maxResults ?? 24;

  if (analysis.inCommentOrString) {
    return { items: [], analysis };
  }

  const activeDb = effectiveContext?.activeDatabase?.trim().toLowerCase() ?? '';
  const activeSchema = effectiveContext?.activeSchema?.trim().toLowerCase() ?? '';
  const {
    clause,
    prefix,
    qualifiers,
    tablesInScope,
    parentTablesInScope,
    aliasesInScope,
    ctesInScope,
  } = analysis;

  const getContextPriority = (item: AutocompleteItem): number => {
    if (item.kind === 'keyword' || item.kind === 'function') return 2;
    const itemSchema = item.schema?.trim().toLowerCase() ?? '';
    const itemDb = item.database?.trim().toLowerCase() ?? '';
    if (activeSchema && itemSchema === activeSchema) return 0;
    if (!activeSchema && activeDb && (itemDb === activeDb || itemSchema === activeDb)) return 0;
    return 1;
  };

  const filterScopedContextObjects = (
    kinds: readonly AutocompleteItemKind[],
    schemaFilter?: string,
    dbFilter?: string,
  ): AutocompleteItem[] => {
    const kindSet = new Set(kinds);
    const deduped = new Map<string, AutocompleteItem>();

    for (const item of contextItems) {
      if (!kindSet.has(item.kind)) continue;
      const itemDb = item.database?.trim().toLowerCase() ?? '';
      const itemSchema = item.schema?.trim().toLowerCase() ?? '';

      if (dbFilter) {
        if (item.kind === 'schema') {
          if (itemDb !== dbFilter) continue;
        } else if (itemDb && itemDb !== dbFilter && itemSchema !== dbFilter) {
          continue;
        } else if (!itemDb && itemSchema && itemSchema !== dbFilter) {
          continue;
        }
      } else if (activeDb && itemDb && itemDb !== activeDb && item.kind !== 'schema') {
        continue;
      }

      if (schemaFilter && itemSchema && itemSchema !== schemaFilter) {
        continue;
      }
      if (schemaFilter && !itemSchema) {
        continue;
      }

      const key = `${item.kind}:${item.label.toLowerCase()}`;
      const existing = deduped.get(key);
      if (!existing || getContextPriority(item) < getContextPriority(existing)) {
        deduped.set(key, item);
      }
    }

    return Array.from(deduped.values());
  };

  const effectiveKeywordCase: 'upper' | 'lower' = activeContext?.keywordCase ?? 'upper';

  const makeKeywords = (words: readonly string[]): AutocompleteItem[] =>
    words.map((kw) => ({
      label: applyKeywordCase(kw, effectiveKeywordCase),
      kind: 'keyword',
      detail: 'Palavra-chave',
    }));

  const makeFunctions = (funcs: readonly string[]): AutocompleteItem[] =>
    funcs.map((fn) => ({
      label: applyKeywordCase(fn, effectiveKeywordCase),
      kind: 'function',
      detail: 'Função SQL',
    }));

  const rankAndTrim = (
    candidates: AutocompleteItem[],
    kindOrder: Partial<Record<AutocompleteItemKind, number>>,
  ): AutocompleteItem[] => {
    const deduped = new Map<string, AutocompleteItem>();
    for (const item of candidates) {
      const owner = item.columnMeta?.tableAlias || item.columnMeta?.tableName || item.schema || '';
      const key =
        item.kind === 'column'
          ? `col:${owner.toLowerCase()}:${item.label.toLowerCase()}`
          : `${item.kind}:${item.label.toLowerCase()}`;
      if (!deduped.has(key)) {
        deduped.set(key, item);
      }
    }

    const scored: Array<{
      item: AutocompleteItem;
      matchRank: number;
      matchScore: number;
      matches: number[];
    }> = [];
    for (const item of deduped.values()) {
      const isStrictKind = item.kind === 'keyword' || item.kind === 'function';
      const result = isStrictKind
        ? strictMatchScore(prefix, item.label)
        : fuzzyScore(prefix, item.label);
      if (!result) continue;
      scored.push({
        item,
        matchRank: result.rank,
        matchScore: result.score,
        matches: result.matches,
      });
    }

    scored.sort((a, b) => {
      // Nível de correspondência primeiro: prefixo/exata de alias sempre supera início de segmento/contains/fuzzy de coluna
      if (a.matchRank !== b.matchRank) return a.matchRank - b.matchRank;

      // Prioridade por categoria na cláusula atual
      const weightA = kindOrder[a.item.kind] ?? 10;
      const weightB = kindOrder[b.item.kind] ?? 10;

      // Entre objetos de banco da mesma camada (table/view), respeita prioridade do esquema ativo
      if (
        (a.item.kind === 'table' || a.item.kind === 'view') &&
        (b.item.kind === 'table' || b.item.kind === 'view')
      ) {
        const ctxDiff = getContextPriority(a.item) - getContextPriority(b.item);
        if (ctxDiff !== 0) return ctxDiff;
      }

      if (weightA !== weightB) return weightA - weightB;

      // Entre aliases, escopo interno prevalece sobre escopo pai (correlacionado)
      if (a.item.kind === 'alias' && b.item.kind === 'alias') {
        const scopeDiff =
          (a.item.aliasMeta?.isParentScope ? 1 : 0) - (b.item.aliasMeta?.isParentScope ? 1 : 0);
        if (scopeDiff !== 0) return scopeDiff;
      }

      if (a.matchScore !== b.matchScore) return b.matchScore - a.matchScore;

      // Entre sugestões de condição ON, preserva prioridade: FK explícita > heurística *_id/id_* > coluna em comum
      if (a.item.kind === 'join_condition' && b.item.kind === 'join_condition') {
        const joinPriority = (detail?: string): number => {
          if (detail?.startsWith('FK →')) return 0;
          if (detail?.startsWith('Sugestão por coluna →')) return 1;
          return 2;
        };
        const joinDiff = joinPriority(a.item.detail) - joinPriority(b.item.detail);
        if (joinDiff !== 0) return joinDiff;
      }

      // Colunas PK/FK têm ligeira prioridade em ON/WHERE
      if (a.item.kind === 'column' && b.item.kind === 'column') {
        const keyBoostA = a.item.columnMeta?.isPrimaryKey ? 0 : a.item.columnMeta?.isForeignKey ? 1 : 2;
        const keyBoostB = b.item.columnMeta?.isPrimaryKey ? 0 : b.item.columnMeta?.isForeignKey ? 1 : 2;
        if (keyBoostA !== keyBoostB) return keyBoostA - keyBoostB;
      }

      const ctxDiff = getContextPriority(a.item) - getContextPriority(b.item);
      if (ctxDiff !== 0) return ctxDiff;

      return a.item.label.localeCompare(b.item.label, 'pt-BR');
    });

    return scored.slice(0, maxResults).map((s) =>
      s.matches.length > 0 ? { ...s.item, matchedIndices: s.matches } : s.item,
    );
  };

  // ── 1. Qualificado após ponto (`<alias>.`, `<schema>.`, `<schema>.<table>.`) ──
  if (qualifiers.length > 0) {
    const lowerQuals = qualifiers.map((q) => q.toLowerCase());

    if (isTableExpectingClause(clause)) {
      if (lowerQuals.length === 1) {
        const schemaOrDb = lowerQuals[0];
        const tablesInSchema = filterScopedContextObjects(['table', 'view'], schemaOrDb);
        if (tablesInSchema.length > 0) {
          return {
            items: rankAndTrim(tablesInSchema, { table: 0, view: 1 }),
            analysis,
          };
        }
        // Fallback para MySQL/MariaDB quando tabelas carregam `database` sem `schema`
        const tablesInDb = filterScopedContextObjects(['table', 'view'], undefined, schemaOrDb);
        if (tablesInDb.length > 0) {
          return {
            items: rankAndTrim(tablesInDb, { table: 0, view: 1 }),
            analysis,
          };
        }
        // Pode ser `database.` em MSSQL/PG -> sugere apenas esquemas filhos distintos do próprio banco
        const schemas = filterScopedContextObjects(['schema'], undefined, schemaOrDb).filter(
          (s) => s.label.toLowerCase() !== schemaOrDb,
        );
        return {
          items: rankAndTrim(schemas, { schema: 0 }),
          analysis,
        };
      }

      if (lowerQuals.length >= 2) {
        const dbName = lowerQuals[lowerQuals.length - 2];
        const schemaName = lowerQuals[lowerQuals.length - 1];
        const tables = filterScopedContextObjects(['table', 'view'], schemaName, dbName);
        return {
          items: rankAndTrim(tables, { table: 0, view: 1 }),
          analysis,
        };
      }
    }

    // Cláusula de expressão/coluna (`SELECT`, `WHERE`, `ON`, `GROUP BY`, `HAVING`, `ORDER BY`, `SET`, etc.)
    const findMatchingTableRef = (refs: readonly TableReference[]): TableReference | undefined => {
      if (lowerQuals.length === 1) {
        const q = lowerQuals[0];
        return (
          refs.find((r) => r.alias?.toLowerCase() === q) ??
          refs.find((r) => r.table.toLowerCase() === q)
        );
      }
      if (lowerQuals.length === 2) {
        const [qSchema, qTable] = lowerQuals;
        return refs.find(
          (r) =>
            r.table.toLowerCase() === qTable &&
            (!r.schema || r.schema.toLowerCase() === qSchema),
        );
      }
      const qDb = lowerQuals[lowerQuals.length - 3];
      const qSchema = lowerQuals[lowerQuals.length - 2];
      const qTable = lowerQuals[lowerQuals.length - 1];
      return refs.find(
        (r) =>
          r.table.toLowerCase() === qTable &&
          (!r.schema || r.schema.toLowerCase() === qSchema) &&
          (!r.database || r.database.toLowerCase() === qDb),
      );
    };

    // Primeiro no escopo interno, depois nos escopos pais (subqueries correlacionadas)
    const matchedRef =
      findMatchingTableRef(tablesInScope) ?? findMatchingTableRef(parentTablesInScope);

    if (matchedRef) {
      const cols = buildColumnAutocompleteItems([matchedRef], contextItems, effectiveContext, false);
      return {
        items: rankAndTrim(cols, { column: 0 }),
        analysis,
      };
    }

    // Se qualificou `schema.tabela.` diretamente mesmo sem alias, tenta buscar no cache de colunas
    if (lowerQuals.length >= 2) {
      const syntheticRef: TableReference =
        lowerQuals.length >= 3
          ? {
              database: qualifiers[qualifiers.length - 3],
              schema: qualifiers[qualifiers.length - 2],
              table: qualifiers[qualifiers.length - 1],
              rawName: qualifiers.join('.'),
            }
          : {
              schema: qualifiers[0],
              table: qualifiers[1],
              rawName: qualifiers.join('.'),
            };
      const cols = buildColumnAutocompleteItems([syntheticRef], contextItems, effectiveContext, false);
      if (cols.length > 0) {
        return {
          items: rankAndTrim(cols, { column: 0 }),
          analysis,
        };
      }
    }

    // Se qualificou `schema.` em cláusula de expressão ou `tabela.` conhecida no cache
    if (lowerQuals.length === 1) {
      const q = lowerQuals[0];
      const syntheticRef: TableReference = { table: qualifiers[0], rawName: qualifiers[0] };
      const cachedCols = buildColumnAutocompleteItems([syntheticRef], contextItems, effectiveContext, false);
      if (cachedCols.length > 0) {
        return {
          items: rankAndTrim(cachedCols, { column: 0 }),
          analysis,
        };
      }
      const tablesInSchema = filterScopedContextObjects(['table', 'view'], q);
      if (tablesInSchema.length > 0) {
        return {
          items: rankAndTrim(tablesInSchema, { table: 0, view: 1 }),
          analysis,
        };
      }
    }

    return { items: [], analysis };
  }

  // ── 2. Sugestões sensíveis à cláusula (não qualificadas) ─────────────────────
  const multiTableScope = tablesInScope.length > 1;
  const scopedColumns = buildColumnAutocompleteItems(
    tablesInScope,
    contextItems,
    effectiveContext,
    multiTableScope,
  );
  const parentColumns =
    parentTablesInScope.length > 0
      ? buildColumnAutocompleteItems(parentTablesInScope, contextItems, effectiveContext, true)
      : [];
  const scopedAliases = buildAliasAutocompleteItems(
    aliasesInScope,
    tablesInScope,
    parentTablesInScope,
    contextItems,
    effectiveContext,
  );

  switch (clause) {
    case 'statement_start': {
      return {
        items: rankAndTrim(makeKeywords(STATEMENT_START_KEYWORDS), { keyword: 0 }),
        analysis,
      };
    }

    case 'select': {
      if (tablesInScope.length === 0 && parentTablesInScope.length === 0) {
        const candidates = [
          ...makeFunctions(SQL_FUNCTIONS),
          ...makeKeywords(SELECT_MODIFIER_KEYWORDS),
        ];
        return {
          items: rankAndTrim(candidates, { function: 0, keyword: 1 }),
          analysis,
        };
      }

      const candidates = [
        ...scopedAliases,
        ...scopedColumns,
        ...parentColumns,
        ...makeFunctions(SQL_FUNCTIONS),
        ...makeKeywords(SELECT_MODIFIER_KEYWORDS),
      ];
      return {
        items: rankAndTrim(candidates, { alias: 0, column: 1, function: 2, keyword: 3 }),
        analysis,
      };
    }

    case 'from':
    case 'join':
    case 'update_target':
    case 'insert_target': {
      const cteItems: AutocompleteItem[] =
        clause === 'from' || clause === 'join'
          ? ctesInScope.map((cte) => ({
              label: cte.name,
              kind: 'cte',
              detail: 'CTE',
            }))
          : [];
      const tableAndViewItems = filterScopedContextObjects(['table', 'view', 'schema']);
      const crossDbItems: AutocompleteItem[] =
        !activeDb &&
        (clause === 'from' || clause === 'join') &&
        (effectiveContext?.availableDatabases?.length ?? 0) > 0
          ? (effectiveContext?.availableDatabases ?? []).map((dbName) => ({
              label: dbName,
              kind: 'database',
              detail: 'Base de dados',
              database: dbName,
            }))
          : [];
      return {
        items: rankAndTrim([...cteItems, ...crossDbItems, ...tableAndViewItems], {
          cte: 0,
          database: 1,
          table: 2,
          view: 3,
          schema: 4,
        }),
        analysis,
      };
    }

    case 'delete_from': {
      const candidates = [
        ...makeKeywords(['FROM']),
        ...filterScopedContextObjects(['table', 'schema']),
      ];
      return {
        items: rankAndTrim(candidates, { keyword: 0, table: 1, schema: 2 }),
        analysis,
      };
    }

    case 'post_from': {
      return {
        items: rankAndTrim(makeKeywords(POST_FROM_KEYWORDS), { keyword: 0 }),
        analysis,
      };
    }

    case 'post_join': {
      const ranked = rankAndTrim(makeKeywords(POST_JOIN_KEYWORDS), { keyword: 0 });
      if (!prefix) {
        const onIdx = ranked.findIndex(
          (item) => item.kind === 'keyword' && item.label.toUpperCase() === 'ON',
        );
        if (onIdx > 0) {
          const [onItem] = ranked.splice(onIdx, 1);
          ranked.unshift(onItem);
        }
      }
      return {
        items: ranked,
        analysis,
      };
    }

    case 'on': {
      const fkJoins = buildForeignKeyJoinSuggestions(tablesInScope, contextItems, effectiveContext);
      const candidates = [
        ...fkJoins,
        ...scopedAliases,
        ...scopedColumns,
        ...parentColumns,
        ...makeKeywords(ON_KEYWORDS),
      ];
      return {
        items: rankAndTrim(candidates, { join_condition: 0, alias: 1, column: 2, keyword: 3 }),
        analysis,
      };
    }

    case 'where': {
      const candidates = [
        ...scopedAliases,
        ...scopedColumns,
        ...parentColumns,
        ...makeFunctions(SQL_FUNCTIONS),
        ...makeKeywords(WHERE_KEYWORDS),
      ];
      return {
        items: rankAndTrim(candidates, { alias: 0, column: 1, function: 2, keyword: 3 }),
        analysis,
      };
    }

    case 'having': {
      const aggFuncs = makeFunctions(SQL_FUNCTIONS.filter((fn) => AGGREGATE_FUNCTIONS.has(fn)));
      const otherFuncs = makeFunctions(SQL_FUNCTIONS.filter((fn) => !AGGREGATE_FUNCTIONS.has(fn)));
      const candidates = [
        ...scopedAliases,
        ...scopedColumns,
        ...aggFuncs,
        ...otherFuncs,
        ...makeKeywords(WHERE_KEYWORDS),
      ];
      return {
        items: rankAndTrim(candidates, { alias: 0, column: 1, function: 2, keyword: 3 }),
        analysis,
      };
    }

    case 'group_by': {
      const candidates = [
        ...scopedAliases,
        ...scopedColumns,
        ...makeKeywords(GROUP_BY_KEYWORDS),
      ];
      return {
        items: rankAndTrim(candidates, { alias: 0, column: 1, keyword: 2 }),
        analysis,
      };
    }

    case 'order_by': {
      const candidates = [
        ...scopedAliases,
        ...scopedColumns,
        ...makeKeywords(ORDER_BY_KEYWORDS),
      ];
      return {
        items: rankAndTrim(candidates, { alias: 0, column: 1, keyword: 2 }),
        analysis,
      };
    }

    case 'set': {
      const candidates = [
        ...scopedAliases,
        ...scopedColumns,
        ...makeFunctions(SQL_FUNCTIONS),
        ...makeKeywords(SET_KEYWORDS),
      ];
      return {
        items: rankAndTrim(candidates, { alias: 0, column: 1, function: 2, keyword: 3 }),
        analysis,
      };
    }

    case 'insert_columns': {
      return {
        items: rankAndTrim(scopedColumns, { column: 0 }),
        analysis,
      };
    }

    case 'limit': {
      return {
        items: rankAndTrim(makeKeywords(['OFFSET']), { keyword: 0 }),
        analysis,
      };
    }

    case 'fallback':
    default: {
      const fallbackObjects = filterScopedContextObjects(['table', 'view', 'schema']);
      const candidates = [
        ...scopedColumns,
        ...fallbackObjects,
        ...makeKeywords(FALLBACK_KEYWORDS),
      ];
      return {
        items: rankAndTrim(candidates, { column: 0, table: 1, view: 2, schema: 3, keyword: 4 }),
        analysis,
      };
    }
  }
}

/**
 * Compatibilidade direta: devolve apenas a lista ordenada de sugestões contextuais no cursor.
 */
export function getAutocompleteSuggestions(
  sql: string,
  cursorPos: number,
  contextItems: readonly AutocompleteItem[],
  activeContext?: AutocompleteContextFilter,
): AutocompleteItem[] {
  return getAutocompleteResult(sql, cursorPos, contextItems, activeContext).items;
}
