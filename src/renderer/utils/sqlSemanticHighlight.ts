import {
  NON_ALIAS_KEYWORDS,
  analyzeSqlStatements,
  type SqlScopeContext,
  type SqlStatementContext,
  type TableReference,
} from './sqlAutocomplete';

export type SqlSyntaxHighlightMode = 'semantic' | 'classic';

export type SqlSemanticTokenType =
  | 'keyword'
  | 'table'
  | 'alias'
  | 'column'
  | 'function'
  | 'parameter'
  | 'operator'
  | 'delimiter'
  | 'string'
  | 'number'
  | 'comment'
  | 'plain';

export type SqlTokenWarning = 'undeclared-alias';

export interface SqlSemanticToken {
  type: SqlSemanticTokenType;
  value: string;
  start: number;
  end: number;
  statementIndex: number;
  /** Símbolo normalizado (minúsculo, sem delimitadores) usado para destaque de ocorrências. */
  normalizedSymbol?: string;
  /** Aviso semântico leve (nunca bloqueia a execução da consulta). */
  warning?: SqlTokenWarning;
  /** Indica ocorrência destacada do símbolo atualmente sob o cursor na instrução ativa. */
  isOccurrenceHighlight?: boolean;
}

export interface SqlSemanticHighlightOptions {
  /** Posição absoluta (0-based) do cursor para destacar ocorrências do símbolo na instrução ativa. */
  cursorPos?: number;
  /** Contextos pré-analisados via `analyzeSqlStatements` (opcional, para evitar re-análise). */
  statements?: readonly SqlStatementContext[];
}

type RawTokenKind =
  | 'whitespace'
  | 'comment'
  | 'string'
  | 'parameter'
  | 'number'
  | 'quoted'
  | 'word'
  | 'delimiter'
  | 'operator'
  | 'other';

interface RawToken {
  kind: RawTokenKind;
  value: string;
  unquoted: string;
  upper: string;
  lower: string;
  start: number;
  end: number;
}

/**
 * Palavras-chave SQL completas para classificação semântica (unindo cláusulas, DML, DDL,
 * operadores lógicos, tipos e table hints).
 */
const SEMANTIC_KEYWORDS = new Set<string>([
  ...NON_ALIAS_KEYWORDS,
  'TABLE',
  'VIEW',
  'TRIGGER',
  'PRIMARY',
  'FOREIGN',
  'REFERENCES',
  'CONSTRAINT',
  'UNIQUE',
  'CHECK',
  'DEFAULT',
  'CASCADE',
  'RESTRICT',
  'ADD',
  'COLUMN',
  'RENAME',
  'TO',
  'IF',
  'TEMPORARY',
  'TEMP',
  'MATERIALIZED',
  'RECURSIVE',
  'REPLACE',
  'OR',
  'TRUE',
  'FALSE',
  'UNKNOWN',
  'OVER',
  'PARTITION',
  'RANGE',
  'GROUPS',
  'UNBOUNDED',
  'PRECEDING',
  'FOLLOWING',
  'CURRENT',
  'FILTER',
  'WITHIN',
  'NULLS',
  'COLLATE',
  'ESCAPE',
  'SIMILAR',
  'ANY',
  'SOME',
  'CONFLICT',
  'DO',
  'NOTHING',
  'EXCLUDED',
  'EXPLAIN',
  'ANALYZE',
  'VERBOSE',
  'BEGIN',
  'COMMIT',
  'ROLLBACK',
  'TRANSACTION',
  'SAVEPOINT',
  'RELEASE',
  'DECLARE',
  'EXEC',
  'EXECUTE',
  'CALL',
  'PROCEDURE',
  'FUNCTION',
  'SCHEMA',
  'DATABASE',
  'SEQUENCE',
  'TYPE',
  'RETURNS',
  'RETURN',
  'LANGUAGE',
  'GRANT',
  'REVOKE',
  'MATCHED',
  'SOURCE',
  'TARGET',
  'CLUSTERED',
  'NONCLUSTERED',
  'IDENTITY',
  'AUTO_INCREMENT',
  'GENERATED',
  'ALWAYS',
  'STORED',
  'VIRTUAL',
  'COMMENT',
  'ENGINE',
  'CHARSET',
  'INT',
  'INTEGER',
  'BIGINT',
  'SMALLINT',
  'TINYINT',
  'DECIMAL',
  'NUMERIC',
  'FLOAT',
  'REAL',
  'DOUBLE',
  'PRECISION',
  'BOOLEAN',
  'BOOL',
  'BIT',
  'CHAR',
  'NCHAR',
  'VARCHAR',
  'NVARCHAR',
  'TEXT',
  'NTEXT',
  'DATE',
  'TIME',
  'DATETIME',
  'DATETIME2',
  'SMALLDATETIME',
  'TIMESTAMP',
  'TIMESTAMPTZ',
  'INTERVAL',
  'UUID',
  'UNIQUEIDENTIFIER',
  'JSON',
  'JSONB',
  'XML',
  'BYTEA',
  'VARBINARY',
  'BINARY',
  'BLOB',
  'MONEY',
  'SERIAL',
  'BIGSERIAL',
]);

/**
 * Palavras-chave que frequentemente precedem `(` mas NÃO são chamadas de função.
 */
const NON_FUNCTION_KEYWORDS = new Set<string>([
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
  'ON',
  'USING',
  'AND',
  'OR',
  'NOT',
  'IN',
  'EXISTS',
  'ANY',
  'SOME',
  'ALL',
  'AS',
  'VALUES',
  'SET',
  'WITH',
  'OVER',
  'PARTITION',
  'FILTER',
  'GROUP',
  'ORDER',
  'HAVING',
  'CASE',
  'WHEN',
  'THEN',
  'ELSE',
  'BETWEEN',
  'LIKE',
  'ILIKE',
  'IS',
  'INTO',
  'TOP',
  'LIMIT',
  'OFFSET',
  'RETURN',
  'RETURNS',
  'TABLE',
  'VIEW',
  'INDEX',
  'KEY',
  'PRIMARY',
  'FOREIGN',
  'REFERENCES',
  'UNIQUE',
  'CHECK',
  'CONSTRAINT',
  'DEFAULT',
  'UNION',
  'INTERSECT',
  'EXCEPT',
  'DISTINCT',
  'BY',
  'CONFLICT',
  'OUTPUT',
  'RETURNING',
  'OPTION',
  'TABLESAMPLE',
  'LATERAL',
  'ONLY',
]);

/**
 * Tipos SQL parametrizados que podem vir seguidos de `(` (ex.: `VARCHAR(100)`, `DECIMAL(10, 2)`).
 */
const SQL_TYPE_KEYWORDS = new Set<string>([
  'INT',
  'INTEGER',
  'BIGINT',
  'SMALLINT',
  'TINYINT',
  'DECIMAL',
  'NUMERIC',
  'FLOAT',
  'REAL',
  'DOUBLE',
  'BIT',
  'CHAR',
  'NCHAR',
  'VARCHAR',
  'NVARCHAR',
  'TIME',
  'DATETIME2',
  'TIMESTAMP',
  'TIMESTAMPTZ',
  'VARBINARY',
  'BINARY',
  'INTERVAL',
]);

/**
 * Funções SQL nativas que podem ser invocadas sem parênteses.
 */
const PARAMETERLESS_FUNCTIONS = new Set<string>([
  'CURRENT_TIMESTAMP',
  'CURRENT_DATE',
  'CURRENT_TIME',
  'CURRENT_USER',
  'SESSION_USER',
  'LOCALTIME',
  'LOCALTIMESTAMP',
  'SYSDATE',
  'SYSTIMESTAMP',
]);

const DDL_STARTERS = new Set<string>(['CREATE', 'ALTER', 'DROP', 'TRUNCATE']);
const DDL_OBJECT_KEYWORDS = new Set<string>([
  'TABLE',
  'VIEW',
  'INDEX',
  'TRIGGER',
  'SCHEMA',
  'DATABASE',
  'PROCEDURE',
  'FUNCTION',
  'SEQUENCE',
  'TYPE',
]);
const EXEC_KEYWORDS = new Set<string>(['EXEC', 'EXECUTE', 'CALL']);
const TABLE_INTRO_KEYWORDS = new Set<string>([
  'FROM',
  'JOIN',
  'INTO',
  'UPDATE',
  'ONLY',
  'LATERAL',
  'REFERENCES',
]);
const PSEUDO_RECORD_ALIASES = new Set<string>(['INSERTED', 'DELETED', 'NEW', 'OLD']);

const CLASSIC_KEYWORDS = new Set<string>([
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
]);

const MULTI_CHAR_OPERATORS = new Set<string>([
  '<>',
  '!=',
  '<=',
  '>=',
  '||',
  '::',
  '->',
  '#>',
  '@>',
  '<@',
  ':=',
  '!~',
  '~*',
]);

const THREE_CHAR_OPERATORS = new Set<string>(['->>', '#>>', '!~*']);

const OCCURRENCE_ELIGIBLE_TYPES = new Set<SqlSemanticTokenType>([
  'alias',
  'column',
  'table',
  'parameter',
]);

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

function isIdentChar(ch: string | undefined): boolean {
  return Boolean(ch && /[A-Za-z0-9_$#]/.test(ch));
}

/**
 * Quebra o SQL completo em tokens léxicos preservando 100% dos caracteres e offsets exatos.
 */
function lexRawSqlPreservingAll(sql: string): RawToken[] {
  const tokens: RawToken[] = [];
  let i = 0;

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    // Espaços e quebras de linha
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      const start = i;
      while (
        i < sql.length &&
        (sql[i] === ' ' || sql[i] === '\t' || sql[i] === '\r' || sql[i] === '\n')
      ) {
        i += 1;
      }
      const value = sql.slice(start, i);
      tokens.push({
        kind: 'whitespace',
        value,
        unquoted: value,
        upper: value,
        lower: value,
        start,
        end: i,
      });
      continue;
    }

    // Comentário de linha --
    if (ch === '-' && next === '-') {
      const start = i;
      const nlIdx = sql.indexOf('\n', i + 2);
      const end = nlIdx === -1 ? sql.length : nlIdx;
      const value = sql.slice(start, end);
      tokens.push({
        kind: 'comment',
        value,
        unquoted: value,
        upper: value,
        lower: value,
        start,
        end,
      });
      i = end;
      continue;
    }

    // Comentário em bloco /* ... */
    if (ch === '/' && next === '*') {
      const start = i;
      const closeIdx = sql.indexOf('*/', i + 2);
      const end = closeIdx === -1 ? sql.length : closeIdx + 2;
      const value = sql.slice(start, end);
      tokens.push({
        kind: 'comment',
        value,
        unquoted: value,
        upper: value,
        lower: value,
        start,
        end,
      });
      i = end;
      continue;
    }

    // String literal '...' (inclusive N'...' no MSSQL e E'...' no PostgreSQL)
    if (
      ch === "'" ||
      ((ch === 'N' || ch === 'n' || ch === 'E' || ch === 'e') &&
        next === "'" &&
        !isIdentChar(sql[i - 1]))
    ) {
      const start = i;
      let end = ch === "'" ? i + 1 : i + 2;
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
      const value = sql.slice(start, end);
      tokens.push({
        kind: 'string',
        value,
        unquoted: value,
        upper: value,
        lower: value,
        start,
        end,
      });
      i = end;
      continue;
    }

    // Identificador delimitado: [dbo], "public", `loja`
    if (ch === '[' || ch === '"' || ch === '`') {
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
        if (sql[end] === '\n' || sql[end] === '\r') {
          break;
        }
        if (ch === '[' && sql[end] === '[') {
          break;
        }
        end += 1;
      }
      const value = sql.slice(start, end);
      const unquoted = unquoteIdentifier(value);
      tokens.push({
        kind: 'quoted',
        value,
        unquoted,
        upper: unquoted.toUpperCase(),
        lower: unquoted.toLowerCase(),
        start,
        end,
      });
      i = end;
      continue;
    }

    // Parâmetro nomeado :param (evita conflito com :: e :=)
    if (
      ch === ':' &&
      sql[i - 1] !== ':' &&
      next !== ':' &&
      next !== '=' &&
      Boolean(next && /[A-Za-z_]/.test(next))
    ) {
      const start = i;
      let end = i + 2;
      while (end < sql.length && /[A-Za-z0-9_]/.test(sql[end])) {
        end += 1;
      }
      const value = sql.slice(start, end);
      tokens.push({
        kind: 'parameter',
        value,
        unquoted: value,
        upper: value.toUpperCase(),
        lower: value.toLowerCase(),
        start,
        end,
      });
      i = end;
      continue;
    }

    // Parâmetro / variável @param ou @@variavel (evita conflito com @>)
    if (ch === '@' && next !== '>' && !isIdentChar(sql[i - 1])) {
      const doubleAt = next === '@';
      const firstIdentChar = doubleAt ? sql[i + 2] : next;
      if (firstIdentChar && /[A-Za-z_]/.test(firstIdentChar)) {
        const start = i;
        let end = doubleAt ? i + 3 : i + 2;
        while (end < sql.length && /[A-Za-z0-9_$]/.test(sql[end])) {
          end += 1;
        }
        const value = sql.slice(start, end);
        tokens.push({
          kind: 'parameter',
          value,
          unquoted: value,
          upper: value.toUpperCase(),
          lower: value.toLowerCase(),
          start,
          end,
        });
        i = end;
        continue;
      }
    }

    // Parâmetro posicional PostgreSQL ($1, $2, ...)
    if (ch === '$' && Boolean(next && /[0-9]/.test(next)) && !isIdentChar(sql[i - 1])) {
      const start = i;
      let end = i + 2;
      while (end < sql.length && /[0-9]/.test(sql[end])) {
        end += 1;
      }
      const value = sql.slice(start, end);
      tokens.push({
        kind: 'parameter',
        value,
        unquoted: value,
        upper: value,
        lower: value,
        start,
        end,
      });
      i = end;
      continue;
    }

    // Número (hex, inteiro, decimal ou notação científica)
    if (/[0-9]/.test(ch) && !isIdentChar(sql[i - 1])) {
      const start = i;
      let end = i + 1;
      if (ch === '0' && (next === 'x' || next === 'X')) {
        end = i + 2;
        while (end < sql.length && /[0-9a-fA-F]/.test(sql[end])) {
          end += 1;
        }
      } else {
        while (end < sql.length && /[0-9]/.test(sql[end])) {
          end += 1;
        }
        if (sql[end] === '.' && /[0-9]/.test(sql[end + 1] ?? '')) {
          end += 1;
          while (end < sql.length && /[0-9]/.test(sql[end])) {
            end += 1;
          }
        }
        if (sql[end] === 'e' || sql[end] === 'E') {
          let expEnd = end + 1;
          if (sql[expEnd] === '+' || sql[expEnd] === '-') {
            expEnd += 1;
          }
          if (/[0-9]/.test(sql[expEnd] ?? '')) {
            end = expEnd + 1;
            while (end < sql.length && /[0-9]/.test(sql[end])) {
              end += 1;
            }
          }
        }
      }
      const value = sql.slice(start, end);
      tokens.push({
        kind: 'number',
        value,
        unquoted: value,
        upper: value,
        lower: value,
        start,
        end,
      });
      i = end;
      continue;
    }

    // Palavra / identificador
    if (/[A-Za-z_#]/.test(ch)) {
      const start = i;
      let end = i + 1;
      while (end < sql.length && /[A-Za-z0-9_$#]/.test(sql[end])) {
        end += 1;
      }
      const value = sql.slice(start, end);
      tokens.push({
        kind: 'word',
        value,
        unquoted: value,
        upper: value.toUpperCase(),
        lower: value.toLowerCase(),
        start,
        end,
      });
      i = end;
      continue;
    }

    // Delimitadores estruturais
    if (ch === ';' || ch === ',' || ch === '.' || ch === '(' || ch === ')') {
      tokens.push({
        kind: 'delimiter',
        value: ch,
        unquoted: ch,
        upper: ch,
        lower: ch,
        start: i,
        end: i + 1,
      });
      i += 1;
      continue;
    }

    // Operadores de 3 ou 2 caracteres
    const threeChar = sql.slice(i, i + 3);
    if (THREE_CHAR_OPERATORS.has(threeChar)) {
      tokens.push({
        kind: 'operator',
        value: threeChar,
        unquoted: threeChar,
        upper: threeChar,
        lower: threeChar,
        start: i,
        end: i + 3,
      });
      i += 3;
      continue;
    }

    const twoChar = sql.slice(i, i + 2);
    if (MULTI_CHAR_OPERATORS.has(twoChar)) {
      tokens.push({
        kind: 'operator',
        value: twoChar,
        unquoted: twoChar,
        upper: twoChar,
        lower: twoChar,
        start: i,
        end: i + 2,
      });
      i += 2;
      continue;
    }

    // Operadores de 1 caractere
    if ('=<>+-*/%~&|^!:?'.includes(ch)) {
      tokens.push({
        kind: 'operator',
        value: ch,
        unquoted: ch,
        upper: ch,
        lower: ch,
        start: i,
        end: i + 1,
      });
      i += 1;
      continue;
    }

    // Fallback seguro (preserva qualquer caractere desconhecido sem perder texto)
    tokens.push({
      kind: 'other',
      value: ch,
      unquoted: ch,
      upper: ch,
      lower: ch,
      start: i,
      end: i + 1,
    });
    i += 1;
  }

  return tokens;
}

function isIdentRaw(tok: RawToken | undefined): boolean {
  return tok?.kind === 'word' || tok?.kind === 'quoted';
}

function findPrevSignificantIndex(tokens: readonly RawToken[], fromIndex: number): number {
  for (let i = fromIndex - 1; i >= 0; i -= 1) {
    if (tokens[i].kind !== 'whitespace' && tokens[i].kind !== 'comment') {
      return i;
    }
  }
  return -1;
}

function findNextSignificantIndex(tokens: readonly RawToken[], fromIndex: number): number {
  for (let i = fromIndex + 1; i < tokens.length; i += 1) {
    if (tokens[i].kind !== 'whitespace' && tokens[i].kind !== 'comment') {
      return i;
    }
  }
  return -1;
}

function spanKey(start: number, end: number): string {
  return `${start}:${end}`;
}

/**
 * Coleta spans de objetos alvo em comandos DDL (`CREATE/ALTER/DROP/TRUNCATE`),
 * chamadas `EXEC`/`CALL` e cláusulas `REFERENCES` para colorir `schema.objeto` como tabela.
 */
function collectDdlObjectSpans(tokens: readonly RawToken[]): Set<string> {
  const spans = new Set<string>();
  const sigIndices: number[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i].kind !== 'whitespace' && tokens[i].kind !== 'comment') {
      sigIndices.push(i);
    }
  }

  const markQualifiedChainAt = (sigPos: number) => {
    let pos = sigPos;
    const first = tokens[sigIndices[pos]];
    if (!isIdentRaw(first)) return;
    if (first.kind === 'word' && NON_ALIAS_KEYWORDS.has(first.upper)) return;

    spans.add(spanKey(first.start, first.end));
    while (pos + 2 < sigIndices.length) {
      const dotTok = tokens[sigIndices[pos + 1]];
      const nextIdent = tokens[sigIndices[pos + 2]];
      if (dotTok?.value === '.' && isIdentRaw(nextIdent)) {
        spans.add(spanKey(nextIdent.start, nextIdent.end));
        pos += 2;
      } else {
        break;
      }
    }
  };

  for (let s = 0; s < sigIndices.length; s += 1) {
    const tok = tokens[sigIndices[s]];
    if (tok.kind !== 'word') continue;

    if (EXEC_KEYWORDS.has(tok.upper) || tok.upper === 'REFERENCES') {
      markQualifiedChainAt(s + 1);
      continue;
    }

    if (tok.upper === 'TRUNCATE') {
      const nextTok = tokens[sigIndices[s + 1]];
      if (nextTok?.kind === 'word' && nextTok.upper === 'TABLE') {
        markQualifiedChainAt(s + 2);
      } else {
        markQualifiedChainAt(s + 1);
      }
      continue;
    }

    if (DDL_STARTERS.has(tok.upper)) {
      let cur = s + 1;
      // Avança modificadores opcionais até o tipo de objeto (ex.: CREATE OR REPLACE MATERIALIZED VIEW)
      while (cur < sigIndices.length && cur <= s + 6) {
        const candidate = tokens[sigIndices[cur]];
        if (candidate.kind !== 'word') break;
        if (DDL_OBJECT_KEYWORDS.has(candidate.upper)) {
          let targetPos = cur + 1;
          // Pula IF [NOT] EXISTS
          const maybeIf = tokens[sigIndices[targetPos]];
          if (maybeIf?.kind === 'word' && maybeIf.upper === 'IF') {
            targetPos += 1;
            const maybeNot = tokens[sigIndices[targetPos]];
            if (maybeNot?.kind === 'word' && maybeNot.upper === 'NOT') {
              targetPos += 1;
            }
            const maybeExists = tokens[sigIndices[targetPos]];
            if (maybeExists?.kind === 'word' && maybeExists.upper === 'EXISTS') {
              targetPos += 1;
            }
          }
          markQualifiedChainAt(targetPos);
          break;
        }
        cur += 1;
      }
    }
  }

  return spans;
}

interface ScopeSymbolLookup {
  explicitAliases: Set<string>;
  declaredTables: Set<string>;
  declaredSchemas: Set<string>;
}

function buildScopeLookup(
  stmt: SqlStatementContext | undefined,
  scope: SqlScopeContext | undefined,
): ScopeSymbolLookup {
  const explicitAliases = new Set<string>();
  const declaredTables = new Set<string>();
  const declaredSchemas = new Set<string>();

  if (!stmt) {
    return { explicitAliases, declaredTables, declaredSchemas };
  }

  const registerRef = (ref: TableReference) => {
    if (ref.alias) {
      explicitAliases.add(ref.alias.toLowerCase());
    }
    if (!ref.isDerived && ref.table) {
      declaredTables.add(ref.table.toLowerCase());
    }
    if (ref.schema) {
      declaredSchemas.add(ref.schema.toLowerCase());
    }
    if (ref.database) {
      declaredSchemas.add(ref.database.toLowerCase());
    }
  };

  if (scope) {
    let cur: SqlScopeContext | undefined = scope;
    const visited = new Set<SqlScopeContext>();
    while (cur && !visited.has(cur)) {
      visited.add(cur);
      for (const ref of cur.tables) {
        registerRef(ref);
      }
      for (const binding of cur.aliases) {
        if (binding.origin === 'subquery' || binding.alias.toLowerCase() !== binding.targetTable.toLowerCase()) {
          explicitAliases.add(binding.alias.toLowerCase());
        } else if (binding.origin === 'cte') {
          declaredTables.add(binding.targetTable.toLowerCase());
        }
      }
      cur = cur.parentIndex !== null ? stmt.scopes[cur.parentIndex] : undefined;
    }
  } else {
    for (const ref of stmt.tables) {
      registerRef(ref);
    }
    for (const cte of stmt.ctes) {
      declaredTables.add(cte.name.toLowerCase());
    }
  }

  return { explicitAliases, declaredTables, declaredSchemas };
}

function findStatementForOffset(
  statements: readonly SqlStatementContext[],
  offset: number,
): SqlStatementContext | undefined {
  for (const stmt of statements) {
    if (offset >= stmt.start && offset < stmt.end) {
      return stmt;
    }
  }
  for (const stmt of statements) {
    if (offset >= stmt.start && offset <= stmt.end) {
      return stmt;
    }
  }
  return statements[statements.length - 1];
}

function findInnermostScopeForOffset(
  stmt: SqlStatementContext | undefined,
  offset: number,
): SqlScopeContext | undefined {
  if (!stmt || stmt.scopes.length === 0) return undefined;
  let best: SqlScopeContext | undefined;
  let bestSpan = Number.POSITIVE_INFINITY;

  for (const scope of stmt.scopes) {
    if (offset >= scope.start && offset <= scope.end) {
      const length = scope.end - scope.start;
      if (length <= bestSpan) {
        best = scope;
        bestSpan = length;
      }
    }
  }

  return best;
}

/**
 * Verifica se o identificador atual integra uma cadeia qualificada que termina em chamada de função
 * (ex.: `dbo.fn_total(...)` ou `pg_catalog.version(...)`).
 */
function isQualifierOfFunctionCall(tokens: readonly RawToken[], tokenIndex: number): boolean {
  let cur = tokenIndex;
  while (true) {
    const dotIdx = findNextSignificantIndex(tokens, cur);
    if (dotIdx === -1 || tokens[dotIdx].value !== '.') break;
    const identIdx = findNextSignificantIndex(tokens, dotIdx);
    if (identIdx === -1 || !isIdentRaw(tokens[identIdx])) return false;
    cur = identIdx;
    const afterIdentIdx = findNextSignificantIndex(tokens, cur);
    if (afterIdentIdx !== -1 && tokens[afterIdentIdx].value === '(') {
      const fnTok = tokens[cur];
      return !(fnTok.kind === 'word' && NON_FUNCTION_KEYWORDS.has(fnTok.upper));
    }
  }
  return false;
}

/**
 * Tokeniza SQL no modo Clássico preservando offsets exatos (compatível com o destaque léxico original).
 */
export function tokenizeSqlClassicWithOffsets(sql: string): SqlSemanticToken[] {
  const tokens: SqlSemanticToken[] = [];
  let i = 0;

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (ch === '-' && next === '-') {
      const end = sql.indexOf('\n', i);
      const sliceEnd = end === -1 ? sql.length : end;
      tokens.push({
        type: 'comment',
        value: sql.slice(i, sliceEnd),
        start: i,
        end: sliceEnd,
        statementIndex: 0,
      });
      i = sliceEnd;
      continue;
    }

    if (ch === '/' && next === '*') {
      const closeIdx = sql.indexOf('*/', i + 2);
      const sliceEnd = closeIdx === -1 ? sql.length : closeIdx + 2;
      tokens.push({
        type: 'comment',
        value: sql.slice(i, sliceEnd),
        start: i,
        end: sliceEnd,
        statementIndex: 0,
      });
      i = sliceEnd;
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
      tokens.push({
        type: 'string',
        value: sql.slice(i, end),
        start: i,
        end,
        statementIndex: 0,
      });
      i = end;
      continue;
    }

    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_$]/.test(sql[i - 1]))) {
      let end = i + 1;
      while (end < sql.length && /[0-9.]/.test(sql[end])) {
        end += 1;
      }
      tokens.push({
        type: 'number',
        value: sql.slice(i, end),
        start: i,
        end,
        statementIndex: 0,
      });
      i = end;
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      let end = i + 1;
      while (end < sql.length && /[A-Za-z0-9_$]/.test(sql[end])) {
        end += 1;
      }
      const word = sql.slice(i, end);
      tokens.push({
        type: CLASSIC_KEYWORDS.has(word.toUpperCase()) ? 'keyword' : 'plain',
        value: word,
        start: i,
        end,
        statementIndex: 0,
      });
      i = end;
      continue;
    }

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
    tokens.push({
      type: 'plain',
      value: sql.slice(i, end),
      start: i,
      end,
      statementIndex: 0,
    });
    i = end;
  }

  return tokens;
}

/**
 * Aplica o destaque suave de ocorrências do símbolo sob o cursor exclusivamente dentro da
 * instrução ativa (execução O(n) sobre os tokens já classificados).
 */
export function applyCursorOccurrenceHighlight(
  tokens: readonly SqlSemanticToken[],
  cursorPos?: number,
): SqlSemanticToken[] {
  if (cursorPos === undefined || cursorPos < 0 || tokens.length === 0) {
    return tokens as SqlSemanticToken[];
  }

  let activeToken: SqlSemanticToken | undefined;

  // Prioriza cursor estritamente interno ao token; em seguida aceita fronteiras (start/end)
  for (const tok of tokens) {
    if (!OCCURRENCE_ELIGIBLE_TYPES.has(tok.type) || !tok.normalizedSymbol) continue;
    if (cursorPos > tok.start && cursorPos < tok.end) {
      activeToken = tok;
      break;
    }
    if (cursorPos >= tok.start && cursorPos <= tok.end && !activeToken) {
      activeToken = tok;
    }
  }

  if (!activeToken || !activeToken.normalizedSymbol) {
    return tokens as SqlSemanticToken[];
  }

  const targetSymbol = activeToken.normalizedSymbol;
  const targetType = activeToken.type;
  const targetStmt = activeToken.statementIndex;

  let matchCount = 0;
  for (const tok of tokens) {
    if (
      tok.statementIndex === targetStmt &&
      tok.type === targetType &&
      tok.normalizedSymbol === targetSymbol
    ) {
      matchCount += 1;
    }
  }

  if (matchCount < 2) {
    return tokens as SqlSemanticToken[];
  }

  return tokens.map((tok) => {
    if (
      tok.statementIndex === targetStmt &&
      tok.type === targetType &&
      tok.normalizedSymbol === targetSymbol
    ) {
      return { ...tok, isOccurrenceHighlight: true };
    }
    return tok;
  });
}

/**
 * Retorna a lista única (preservando ordem de aparição) de aliases não declarados sinalizados nos tokens.
 */
export function collectUndeclaredAliases(tokens: readonly SqlSemanticToken[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const tok of tokens) {
    if (tok.warning !== 'undeclared-alias') continue;
    const key = (tok.normalizedSymbol ?? tok.value).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(unquoteIdentifier(tok.value));
  }

  return result;
}

/**
 * Tokenizador semântico e contextual do Editor SQL (`REC-028` / `RF-033`).
 * Reaproveita obrigatoriamente o analisador contextual compartilhado `analyzeSqlStatements` (`REC-027`)
 * para classificar palavras-chave, tabelas/schemas/CTEs, aliases (itálico), colunas, funções,
 * parâmetros (`:param`, `@param`, `$1`), operadores, delimitadores, strings, números e comentários,
 * além de sinalizar aliases não declarados sem bloquear a execução e realçar ocorrências sob o cursor.
 */
export function tokenizeSqlSemantic(
  sql: string,
  options?: SqlSemanticHighlightOptions,
): SqlSemanticToken[] {
  if (!sql) return [];

  const statements = options?.statements ?? analyzeSqlStatements(sql);
  const rawTokens = lexRawSqlPreservingAll(sql);
  const ddlObjectSpans = collectDdlObjectSpans(rawTokens);

  // Indexa declarações exatas de tabelas, schemas, bancos, CTEs e aliases por instrução
  const tableDeclarationSpans = new Set<string>();
  const aliasDeclarationSpans = new Set<string>();
  const stmtHasPseudoRecords = new Set<number>();

  for (const stmt of statements) {
    for (const cte of stmt.ctes) {
      if (cte.nameStart !== undefined && cte.nameEnd !== undefined) {
        tableDeclarationSpans.add(spanKey(cte.nameStart, cte.nameEnd));
      }
    }
    for (const scope of stmt.scopes) {
      for (const ref of scope.tables) {
        if (!ref.isDerived) {
          if (ref.databaseStart !== undefined && ref.databaseEnd !== undefined) {
            tableDeclarationSpans.add(spanKey(ref.databaseStart, ref.databaseEnd));
          }
          if (ref.schemaStart !== undefined && ref.schemaEnd !== undefined) {
            tableDeclarationSpans.add(spanKey(ref.schemaStart, ref.schemaEnd));
          }
          if (ref.tableStart !== undefined && ref.tableEnd !== undefined) {
            tableDeclarationSpans.add(spanKey(ref.tableStart, ref.tableEnd));
          }
        }
        if (ref.aliasStart !== undefined && ref.aliasEnd !== undefined) {
          aliasDeclarationSpans.add(spanKey(ref.aliasStart, ref.aliasEnd));
        }
      }
    }
  }

  // Detecta instruções com OUTPUT ou TRIGGER para liberar pseudo-registros (INSERTED/DELETED/NEW/OLD)
  for (const tok of rawTokens) {
    if (tok.kind === 'word' && (tok.upper === 'OUTPUT' || tok.upper === 'TRIGGER')) {
      const stmt = findStatementForOffset(statements, tok.start);
      if (stmt) {
        stmtHasPseudoRecords.add(stmt.index);
      }
    }
  }

  // Cache de lookups por escopo para evitar reconstrução repetida
  const scopeLookupCache = new Map<SqlScopeContext | undefined, Map<number, ScopeSymbolLookup>>();
  const getScopeLookup = (
    stmt: SqlStatementContext | undefined,
    scope: SqlScopeContext | undefined,
  ): ScopeSymbolLookup => {
    const stmtIdx = stmt?.index ?? -1;
    let byStmt = scopeLookupCache.get(scope);
    if (!byStmt) {
      byStmt = new Map<number, ScopeSymbolLookup>();
      scopeLookupCache.set(scope, byStmt);
    }
    let cached = byStmt.get(stmtIdx);
    if (!cached) {
      cached = buildScopeLookup(stmt, scope);
      byStmt.set(stmtIdx, cached);
    }
    return cached;
  };

  const result: SqlSemanticToken[] = [];

  for (let i = 0; i < rawTokens.length; i += 1) {
    const tok = rawTokens[i];
    const stmt = findStatementForOffset(statements, tok.start);
    const statementIndex = stmt?.index ?? 0;

    if (tok.kind === 'whitespace' || tok.kind === 'other') {
      result.push({
        type: 'plain',
        value: tok.value,
        start: tok.start,
        end: tok.end,
        statementIndex,
      });
      continue;
    }

    if (tok.kind === 'comment') {
      result.push({
        type: 'comment',
        value: tok.value,
        start: tok.start,
        end: tok.end,
        statementIndex,
      });
      continue;
    }

    if (tok.kind === 'string') {
      result.push({
        type: 'string',
        value: tok.value,
        start: tok.start,
        end: tok.end,
        statementIndex,
      });
      continue;
    }

    if (tok.kind === 'number') {
      result.push({
        type: 'number',
        value: tok.value,
        start: tok.start,
        end: tok.end,
        statementIndex,
      });
      continue;
    }

    if (tok.kind === 'parameter') {
      result.push({
        type: 'parameter',
        value: tok.value,
        start: tok.start,
        end: tok.end,
        statementIndex,
        normalizedSymbol: tok.lower,
      });
      continue;
    }

    if (tok.kind === 'delimiter') {
      result.push({
        type: 'delimiter',
        value: tok.value,
        start: tok.start,
        end: tok.end,
        statementIndex,
      });
      continue;
    }

    if (tok.kind === 'operator') {
      result.push({
        type: 'operator',
        value: tok.value,
        start: tok.start,
        end: tok.end,
        statementIndex,
      });
      continue;
    }

    // Identificador (`word` ou `quoted`)
    const key = spanKey(tok.start, tok.end);
    const prevIdx = findPrevSignificantIndex(rawTokens, i);
    const nextIdx = findNextSignificantIndex(rawTokens, i);
    const prevSig = prevIdx !== -1 ? rawTokens[prevIdx] : undefined;
    const nextSig = nextIdx !== -1 ? rawTokens[nextIdx] : undefined;

    // 1. Declarações exatas provenientes do analisador compartilhado ou alvos DDL/EXEC
    if (aliasDeclarationSpans.has(key)) {
      result.push({
        type: 'alias',
        value: tok.value,
        start: tok.start,
        end: tok.end,
        statementIndex,
        normalizedSymbol: tok.lower,
      });
      continue;
    }

    if (tableDeclarationSpans.has(key) || ddlObjectSpans.has(key)) {
      result.push({
        type: 'table',
        value: tok.value,
        start: tok.start,
        end: tok.end,
        statementIndex,
        normalizedSymbol: tok.lower,
      });
      continue;
    }

    // 2. Chamadas de função (lookahead `(`) ou funções nativas sem parênteses
    if (nextSig?.value === '(') {
      if (tok.kind === 'word' && (NON_FUNCTION_KEYWORDS.has(tok.upper) || SQL_TYPE_KEYWORDS.has(tok.upper))) {
        result.push({
          type: 'keyword',
          value: tok.value,
          start: tok.start,
          end: tok.end,
          statementIndex,
        });
        continue;
      }
      result.push({
        type: 'function',
        value: tok.value,
        start: tok.start,
        end: tok.end,
        statementIndex,
        normalizedSymbol: tok.lower,
      });
      continue;
    }

    if (
      tok.kind === 'word' &&
      prevSig?.value !== '.' &&
      PARAMETERLESS_FUNCTIONS.has(tok.upper)
    ) {
      result.push({
        type: 'function',
        value: tok.value,
        start: tok.start,
        end: tok.end,
        statementIndex,
        normalizedSymbol: tok.lower,
      });
      continue;
    }

    // 3. Qualificador antes de `.` (alias.coluna, tabela.coluna, schema.tabela.coluna, schema.funcao())
    if (nextSig?.value === '.') {
      // Schema/banco de chamada de função (ex.: dbo.fn_desconto(x))
      if (isQualifierOfFunctionCall(rawTokens, i)) {
        result.push({
          type: 'table',
          value: tok.value,
          start: tok.start,
          end: tok.end,
          statementIndex,
          normalizedSymbol: tok.lower,
        });
        continue;
      }

      // Digitação parcial de schema em cláusula de tabela (ex.: FROM dbo.)
      if (prevSig?.kind === 'word' && TABLE_INTRO_KEYWORDS.has(prevSig.upper)) {
        result.push({
          type: 'table',
          value: tok.value,
          start: tok.start,
          end: tok.end,
          statementIndex,
          normalizedSymbol: tok.lower,
        });
        continue;
      }

      const scope = findInnermostScopeForOffset(stmt, tok.start);
      const lookup = getScopeLookup(stmt, scope);

      if (lookup.explicitAliases.has(tok.lower)) {
        result.push({
          type: 'alias',
          value: tok.value,
          start: tok.start,
          end: tok.end,
          statementIndex,
          normalizedSymbol: tok.lower,
        });
        continue;
      }

      if (lookup.declaredTables.has(tok.lower) || lookup.declaredSchemas.has(tok.lower)) {
        result.push({
          type: 'table',
          value: tok.value,
          start: tok.start,
          end: tok.end,
          statementIndex,
          normalizedSymbol: tok.lower,
        });
        continue;
      }

      // Pseudo-registros válidos em OUTPUT / TRIGGER (INSERTED/DELETED/NEW/OLD)
      if (
        tok.kind === 'word' &&
        PSEUDO_RECORD_ALIASES.has(tok.upper) &&
        stmtHasPseudoRecords.has(statementIndex)
      ) {
        result.push({
          type: 'alias',
          value: tok.value,
          start: tok.start,
          end: tok.end,
          statementIndex,
          normalizedSymbol: tok.lower,
        });
        continue;
      }

      // Qualificador não declarado na instrução ativa: aviso sutil sem bloquear execução
      result.push({
        type: 'alias',
        value: tok.value,
        start: tok.start,
        end: tok.end,
        statementIndex,
        normalizedSymbol: tok.lower,
        warning: 'undeclared-alias',
      });
      continue;
    }

    // 4. Identificador imediatamente após `.` (coluna qualificada — inclusive se coincidir com keyword)
    if (prevSig?.value === '.') {
      result.push({
        type: 'column',
        value: tok.value,
        start: tok.start,
        end: tok.end,
        statementIndex,
        normalizedSymbol: tok.lower,
      });
      continue;
    }

    // 5. Palavra-chave SQL (apenas para identificadores não delimitados)
    if (tok.kind === 'word' && SEMANTIC_KEYWORDS.has(tok.upper)) {
      result.push({
        type: 'keyword',
        value: tok.value,
        start: tok.start,
        end: tok.end,
        statementIndex,
      });
      continue;
    }

    // 6. Demais identificadores em cláusulas de expressão -> coluna
    result.push({
      type: 'column',
      value: tok.value,
      start: tok.start,
      end: tok.end,
      statementIndex,
      normalizedSymbol: tok.lower,
    });
  }

  return options?.cursorPos !== undefined
    ? applyCursorOccurrenceHighlight(result, options.cursorPos)
    : result;
}

/**
 * Despacha a tokenização conforme o modo configurado (`semantic` ou `classic`).
 */
export function tokenizeSqlByMode(
  sql: string,
  mode: SqlSyntaxHighlightMode,
  options?: SqlSemanticHighlightOptions,
): SqlSemanticToken[] {
  if (mode === 'classic') {
    return tokenizeSqlClassicWithOffsets(sql);
  }
  return tokenizeSqlSemantic(sql, options);
}
