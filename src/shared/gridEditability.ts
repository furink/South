import type {
  ColumnMetadata,
  GridEditableColumnBinding,
  GridEditableTableRef,
  GridEditabilityKeyKind,
  GridReadOnlyReasonCode,
  IndexMetadata,
  QueryColumn,
  QueryEditabilityMetadata,
} from './database';

export type SqlProjectionItem =
  | { kind: 'wildcard'; qualifier?: string }
  | { kind: 'column'; sourceColumnName: string; outputName: string; qualifier?: string }
  | { kind: 'expression'; outputName?: string };

export type SqlEditabilityParseResult =
  | {
      eligible: true;
      target: GridEditableTableRef;
      tableAlias?: string;
      projections: SqlProjectionItem[];
      hasWildcard: boolean;
    }
  | {
      eligible: false;
      reason: string;
      reasonCode: GridReadOnlyReasonCode;
    };

export interface GridTableEditabilityContext {
  objectKind: 'table' | 'view' | 'other';
  target: GridEditableTableRef;
  tableColumns: ColumnMetadata[];
  indexes: IndexMetadata[];
}

export interface GridEditabilityEvaluationInput {
  sql: string;
  resultColumns: QueryColumn[];
  tableMeta?: GridTableEditabilityContext | null;
}

type TokenKind = 'word' | 'quoted_id' | 'string' | 'number' | 'symbol';

interface SqlToken {
  kind: TokenKind;
  value: string;
  upper: string;
  depth: number;
}

interface CandidateKey {
  kind: GridEditabilityKeyKind;
  constraintName?: string;
  columns: string[];
  allNonNullable: boolean;
  isRecnoSingle: boolean;
}

const AGGREGATE_FUNCTIONS = new Set([
  'COUNT',
  'COUNT_BIG',
  'SUM',
  'AVG',
  'MIN',
  'MAX',
  'STRING_AGG',
  'ARRAY_AGG',
  'JSON_AGG',
  'JSONB_AGG',
  'GROUP_CONCAT',
  'STDDEV',
  'STDDEV_POP',
  'STDDEV_SAMP',
  'VARIANCE',
  'VAR_POP',
  'VAR_SAMP',
]);

const SET_OPERATORS = new Set(['UNION', 'INTERSECT', 'EXCEPT']);

const FROM_END_KEYWORDS = new Set([
  'WHERE',
  'GROUP',
  'HAVING',
  'ORDER',
  'LIMIT',
  'OFFSET',
  'FETCH',
  'FOR',
  'OPTION',
  'WINDOW',
  'QUALIFY',
  'INTO',
  'UNION',
  'INTERSECT',
  'EXCEPT',
  'SETTINGS',
]);

const JOIN_KEYWORDS = new Set([
  'JOIN',
  'INNER',
  'LEFT',
  'RIGHT',
  'FULL',
  'CROSS',
  'NATURAL',
  'OUTER',
  'APPLY',
]);

const RESERVED_ALIAS_KEYWORDS = new Set([
  ...FROM_END_KEYWORDS,
  ...JOIN_KEYWORDS,
  'ON',
  'USING',
  'USE',
  'FORCE',
  'IGNORE',
  'INDEX',
  'KEY',
  'WITH',
  'TABLESAMPLE',
  'PIVOT',
  'UNPIVOT',
  'STRAIGHT_JOIN',
]);

const READ_ONLY_COLUMN_EXPRESSION_REASON =
  'Coluna calculada ou derivada não pode ser editada diretamente.';
const READ_ONLY_COLUMN_DUPLICATE_REASON =
  'Coluna repetida no resultado; edite a primeira ocorrência.';

function unescapeDelimitedIdentifier(raw: string): string {
  if (raw.length < 2) {
    return raw;
  }
  const first = raw[0];
  const last = raw[raw.length - 1];
  if (first === '"' && last === '"') {
    return raw.slice(1, -1).replace(/""/g, '"');
  }
  if (first === '`' && last === '`') {
    return raw.slice(1, -1).replace(/``/g, '`');
  }
  if (first === '[' && last === ']') {
    return raw.slice(1, -1).replace(/\]\]/g, ']');
  }
  return raw;
}

function isWordStart(ch: string): boolean {
  return /[A-Za-z_@#$]/.test(ch);
}

function isWordPart(ch: string): boolean {
  return /[A-Za-z0-9_@#$]/.test(ch);
}

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function tokenizeSql(sql: string): SqlToken[] {
  const tokens: SqlToken[] = [];
  const length = sql.length;
  let i = 0;
  let depth = 0;

  while (i < length) {
    const ch = sql[i];
    const next = i + 1 < length ? sql[i + 1] : '';

    // Espaço em branco
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    // Comentário de linha --
    if (ch === '-' && next === '-') {
      i += 2;
      while (i < length && sql[i] !== '\n') {
        i += 1;
      }
      continue;
    }

    // Comentário de bloco /* ... */
    if (ch === '/' && next === '*') {
      i += 2;
      while (i + 1 < length && !(sql[i] === '*' && sql[i + 1] === '/')) {
        i += 1;
      }
      i = Math.min(length, i + 2);
      continue;
    }

    // String literal '...'
    if (ch === "'") {
      const start = i;
      i += 1;
      while (i < length) {
        if (sql[i] === '\\' && i + 1 < length) {
          i += 2;
          continue;
        }
        if (sql[i] === "'") {
          if (i + 1 < length && sql[i + 1] === "'") {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      const value = sql.slice(start, i);
      tokens.push({ kind: 'string', value, upper: value, depth });
      continue;
    }

    // Identificador delimitado: "...", `...`, [...]
    if (ch === '"' || ch === '`' || ch === '[') {
      const close = ch === '[' ? ']' : ch;
      const start = i;
      i += 1;
      while (i < length) {
        if (sql[i] === close) {
          if (i + 1 < length && sql[i + 1] === close) {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      const value = unescapeDelimitedIdentifier(sql.slice(start, i));
      tokens.push({ kind: 'quoted_id', value, upper: value.toUpperCase(), depth });
      continue;
    }

    // Número literal
    if (isDigit(ch)) {
      const start = i;
      while (i < length && (isDigit(sql[i]) || sql[i] === '.')) {
        i += 1;
      }
      const value = sql.slice(start, i);
      tokens.push({ kind: 'number', value, upper: value, depth });
      continue;
    }

    // Palavra / identificador simples
    if (isWordStart(ch)) {
      const start = i;
      while (i < length && isWordPart(sql[i])) {
        i += 1;
      }
      const value = sql.slice(start, i);
      tokens.push({ kind: 'word', value, upper: value.toUpperCase(), depth });
      continue;
    }

    // Parênteses com profundidade
    if (ch === '(') {
      tokens.push({ kind: 'symbol', value: '(', upper: '(', depth });
      depth += 1;
      i += 1;
      continue;
    }
    if (ch === ')') {
      depth = Math.max(0, depth - 1);
      tokens.push({ kind: 'symbol', value: ')', upper: ')', depth });
      i += 1;
      continue;
    }

    // Símbolos simples
    tokens.push({ kind: 'symbol', value: ch, upper: ch, depth });
    i += 1;
  }

  return tokens;
}

function isKeyword(token: SqlToken | undefined, keyword: string): boolean {
  return Boolean(token && token.kind === 'word' && token.upper === keyword);
}

function isSymbol(token: SqlToken | undefined, symbol: string): boolean {
  return Boolean(token && token.kind === 'symbol' && token.value === symbol);
}

function isIdentifierToken(token: SqlToken | undefined): token is SqlToken {
  return Boolean(token && (token.kind === 'word' || token.kind === 'quoted_id'));
}

function failParse(
  reasonCode: GridReadOnlyReasonCode,
  reason: string,
): SqlEditabilityParseResult {
  return { eligible: false, reasonCode, reason };
}

function splitByRootComma(tokens: SqlToken[]): SqlToken[][] {
  const groups: SqlToken[][] = [];
  let current: SqlToken[] = [];

  for (const token of tokens) {
    if (token.depth === 0 && isSymbol(token, ',')) {
      if (current.length > 0) {
        groups.push(current);
        current = [];
      }
      continue;
    }
    current.push(token);
  }

  if (current.length > 0) {
    groups.push(current);
  }

  return groups;
}

function skipMatchingParens(tokens: SqlToken[], openIndex: number): number {
  const baseDepth = tokens[openIndex].depth;
  let i = openIndex + 1;
  while (i < tokens.length) {
    if (tokens[i].depth === baseDepth && isSymbol(tokens[i], ')')) {
      return i + 1;
    }
    i += 1;
  }
  return tokens.length;
}

function skipSelectModifiers(tokens: SqlToken[], startIndex: number): {
  nextIndex: number;
  hasDistinct: boolean;
} {
  let i = startIndex;
  let hasDistinct = false;

  while (i < tokens.length) {
    const token = tokens[i];
    if (isKeyword(token, 'DISTINCT')) {
      hasDistinct = true;
      i += 1;
      // PostgreSQL DISTINCT ON (...)
      if (isKeyword(tokens[i], 'ON') && isSymbol(tokens[i + 1], '(')) {
        i = skipMatchingParens(tokens, i + 1);
      }
      continue;
    }
    if (isKeyword(token, 'ALL')) {
      i += 1;
      continue;
    }
    if (isKeyword(token, 'TOP')) {
      i += 1;
      if (isSymbol(tokens[i], '(')) {
        i = skipMatchingParens(tokens, i);
      } else if (tokens[i]?.kind === 'number' || tokens[i]?.kind === 'word') {
        i += 1;
      }
      if (isKeyword(tokens[i], 'PERCENT')) {
        i += 1;
      }
      if (isKeyword(tokens[i], 'WITH') && isKeyword(tokens[i + 1], 'TIES')) {
        i += 2;
      }
      continue;
    }
    break;
  }

  return { nextIndex: i, hasDistinct };
}

function hasRootAggregateFunction(projectionTokens: SqlToken[]): boolean {
  for (let i = 0; i < projectionTokens.length; i += 1) {
    const token = projectionTokens[i];
    if (token.depth !== 0 || token.kind !== 'word') {
      continue;
    }
    if (!AGGREGATE_FUNCTIONS.has(token.upper)) {
      continue;
    }
    const next = projectionTokens[i + 1];
    if (!isSymbol(next, '(')) {
      continue;
    }
    const afterArgs = skipMatchingParens(projectionTokens, i + 1);
    const maybeFilter = projectionTokens[afterArgs];
    let afterFilter = afterArgs;
    if (isKeyword(maybeFilter, 'FILTER') && isSymbol(projectionTokens[afterArgs + 1], '(')) {
      afterFilter = skipMatchingParens(projectionTokens, afterArgs + 1);
    }
    // Funções de janela (ex.: COUNT(*) OVER (...)) não agregam o conjunto inteiro.
    if (isKeyword(projectionTokens[afterFilter], 'OVER')) {
      continue;
    }
    return true;
  }
  return false;
}

function parseProjectionItem(itemTokens: SqlToken[]): SqlProjectionItem {
  if (itemTokens.length === 0) {
    return { kind: 'expression' };
  }

  // *
  if (itemTokens.length === 1 && isSymbol(itemTokens[0], '*')) {
    return { kind: 'wildcard' };
  }

  // tabela.* ou schema.tabela.*
  if (
    itemTokens.length >= 3 &&
    isSymbol(itemTokens[itemTokens.length - 1], '*') &&
    isSymbol(itemTokens[itemTokens.length - 2], '.') &&
    isIdentifierToken(itemTokens[itemTokens.length - 3])
  ) {
    return {
      kind: 'wildcard',
      qualifier: itemTokens[itemTokens.length - 3].value,
    };
  }

  // Detecta alias opcional no final (AS alias ou alias implícito)
  let exprEnd = itemTokens.length;
  let explicitAlias: string | undefined;

  if (
    itemTokens.length >= 3 &&
    isKeyword(itemTokens[itemTokens.length - 2], 'AS') &&
    (isIdentifierToken(itemTokens[itemTokens.length - 1]) ||
      itemTokens[itemTokens.length - 1].kind === 'string')
  ) {
    explicitAlias = itemTokens[itemTokens.length - 1].value;
    exprEnd = itemTokens.length - 2;
  } else if (
    itemTokens.length >= 2 &&
    isIdentifierToken(itemTokens[itemTokens.length - 1]) &&
    !isSymbol(itemTokens[itemTokens.length - 2], '.') &&
    itemTokens[itemTokens.length - 1].depth === 0
  ) {
    const prev = itemTokens[itemTokens.length - 2];
    const last = itemTokens[itemTokens.length - 1];
    // Se o penúltimo token for identificador ou fecha parêntese/string/número, trata o último como alias.
    if (
      prev.kind === 'word' ||
      prev.kind === 'quoted_id' ||
      prev.kind === 'string' ||
      prev.kind === 'number' ||
      isSymbol(prev, ')')
    ) {
      explicitAlias = last.value;
      exprEnd = itemTokens.length - 1;
    }
  }

  const exprTokens = itemTokens.slice(0, exprEnd);

  // Coluna direta: col
  if (exprTokens.length === 1 && isIdentifierToken(exprTokens[0])) {
    const colName = exprTokens[0].value;
    return {
      kind: 'column',
      sourceColumnName: colName,
      outputName: explicitAlias ?? colName,
    };
  }

  // Coluna qualificada: t.col, schema.tabela.col ou db.schema.tabela.col
  if (exprTokens.length >= 3 && exprTokens.length % 2 === 1) {
    let validChain = true;
    for (let i = 0; i < exprTokens.length; i += 1) {
      if (i % 2 === 0 && !isIdentifierToken(exprTokens[i])) {
        validChain = false;
        break;
      }
      if (i % 2 === 1 && !isSymbol(exprTokens[i], '.')) {
        validChain = false;
        break;
      }
    }
    if (validChain) {
      const colName = exprTokens[exprTokens.length - 1].value;
      const qualifier = exprTokens[exprTokens.length - 3].value;
      return {
        kind: 'column',
        sourceColumnName: colName,
        outputName: explicitAlias ?? colName,
        qualifier,
      };
    }
  }

  return {
    kind: 'expression',
    outputName: explicitAlias,
  };
}

function parseTableReference(fromTokens: SqlToken[]): {
  target?: GridEditableTableRef;
  tableAlias?: string;
  error?: SqlEditabilityParseResult;
} {
  if (fromTokens.length === 0) {
    return {
      error: failParse(
        'unresolvable_source',
        'Somente leitura: não foi possível identificar a tabela de origem da consulta.',
      ),
    };
  }

  // Rejeita JOINs, APPLY e vírgulas no nível raiz da cláusula FROM.
  for (const token of fromTokens) {
    if (token.depth !== 0) {
      continue;
    }
    if (isSymbol(token, ',')) {
      return {
        error: failParse(
          'multiple_tables_or_join',
          'Somente leitura: consultas envolvendo múltiplas tabelas não permitem edição direta.',
        ),
      };
    }
    if (token.kind === 'word' && (JOIN_KEYWORDS.has(token.upper) || token.upper === 'STRAIGHT_JOIN')) {
      return {
        error: failParse(
          'multiple_tables_or_join',
          'Somente leitura: consultas com junção entre tabelas não permitem edição direta.',
        ),
      };
    }
  }

  let i = 0;
  // PostgreSQL: FROM ONLY schema.tabela
  if (isKeyword(fromTokens[i], 'ONLY')) {
    i += 1;
  }

  const first = fromTokens[i];
  if (!first) {
    return {
      error: failParse(
        'unresolvable_source',
        'Somente leitura: não foi possível identificar a tabela de origem da consulta.',
      ),
    };
  }

  // Subconsulta no FROM: FROM (SELECT ...)
  if (isSymbol(first, '(')) {
    return {
      error: failParse(
        'derived_or_cte_source',
        'Somente leitura: consultas baseadas em subconsulta não permitem edição direta.',
      ),
    };
  }

  if (!isIdentifierToken(first)) {
    return {
      error: failParse(
        'unresolvable_source',
        'Somente leitura: não foi possível identificar a tabela de origem da consulta.',
      ),
    };
  }

  // Lê cadeia de 1 a 3 partes suportando também `db..tabela` (MSSQL).
  const parts: (string | undefined)[] = [first.value];
  i += 1;

  while (i < fromTokens.length && isSymbol(fromTokens[i], '.')) {
    i += 1;
    // Caso `db..tabela`: ponto imediatamente seguido por outro ponto.
    if (isSymbol(fromTokens[i], '.')) {
      parts.push(undefined);
      continue;
    }
    const nextPart = fromTokens[i];
    if (!isIdentifierToken(nextPart)) {
      return {
        error: failParse(
          'unresolvable_source',
          'Somente leitura: nome de tabela inválido ou incompleto na consulta.',
        ),
      };
    }
    parts.push(nextPart.value);
    i += 1;
  }

  if (parts.length > 3 || !parts[parts.length - 1]) {
    return {
      error: failParse(
        'unresolvable_source',
        'Somente leitura: não foi possível identificar a tabela de origem da consulta.',
      ),
    };
  }

  // Função de tabela: FROM fn(...)
  if (isSymbol(fromTokens[i], '(')) {
    const insideFirst = fromTokens[i + 1];
    // Exceção: hint MSSQL antigo `FROM tabela (NOLOCK)`
    if (!isKeyword(insideFirst, 'NOLOCK')) {
      return {
        error: failParse(
          'derived_or_cte_source',
          'Somente leitura: consultas baseadas em função ou origem derivada não permitem edição direta.',
        ),
      };
    }
    i = skipMatchingParens(fromTokens, i);
  }

  let tableAlias: string | undefined;
  if (isKeyword(fromTokens[i], 'AS') && isIdentifierToken(fromTokens[i + 1])) {
    tableAlias = fromTokens[i + 1].value;
    i += 2;
  } else if (
    isIdentifierToken(fromTokens[i]) &&
    !(fromTokens[i].kind === 'word' && RESERVED_ALIAS_KEYWORDS.has(fromTokens[i].upper))
  ) {
    tableAlias = fromTokens[i].value;
    i += 1;
  }

  // Ignora hints de tabela suportados após alias (MSSQL WITH (NOLOCK)/(NOLOCK), MySQL USE/FORCE/IGNORE INDEX)
  while (i < fromTokens.length) {
    const token = fromTokens[i];
    if (isKeyword(token, 'WITH') && isSymbol(fromTokens[i + 1], '(')) {
      i = skipMatchingParens(fromTokens, i + 1);
      continue;
    }
    if (isSymbol(token, '(') && isKeyword(fromTokens[i + 1], 'NOLOCK')) {
      i = skipMatchingParens(fromTokens, i);
      continue;
    }
    if (
      (isKeyword(token, 'USE') || isKeyword(token, 'FORCE') || isKeyword(token, 'IGNORE')) &&
      (isKeyword(fromTokens[i + 1], 'INDEX') || isKeyword(fromTokens[i + 1], 'KEY')) &&
      isSymbol(fromTokens[i + 2], '(')
    ) {
      i = skipMatchingParens(fromTokens, i + 2);
      continue;
    }
    if (isKeyword(token, 'TABLESAMPLE') && isSymbol(fromTokens[i + 1], '(')) {
      i = skipMatchingParens(fromTokens, i + 1);
      continue;
    }
    break;
  }

  if (i < fromTokens.length) {
    return {
      error: failParse(
        'unresolvable_source',
        'Somente leitura: a origem da consulta contém recursos avançados sem suporte à edição direta.',
      ),
    };
  }

  let target: GridEditableTableRef;
  if (parts.length === 1) {
    target = { table: parts[0]! };
  } else if (parts.length === 2) {
    target = { schema: parts[0], table: parts[1]! };
  } else {
    target = {
      database: parts[0],
      schema: parts[1],
      table: parts[2]!,
    };
  }

  return { target, tableAlias };
}

/**
 * Analisa uma instrução SQL e determina se ela é elegível para edição inline
 * (SELECT único de tabela base sem JOIN, UNION, GROUP BY, DISTINCT ou agregações no nível raiz).
 */
export function analyzeSqlForGridEditability(sql: string): SqlEditabilityParseResult {
  const allTokens = tokenizeSql(sql);
  if (allTokens.length === 0) {
    return failParse('not_select', 'Somente leitura: execute uma consulta para habilitar a edição.');
  }

  // Remove ponto e vírgula final (ou múltiplos vazios no final).
  let end = allTokens.length;
  while (end > 0 && allTokens[end - 1].depth === 0 && isSymbol(allTokens[end - 1], ';')) {
    end -= 1;
  }
  const tokens = allTokens.slice(0, end);
  if (tokens.length === 0) {
    return failParse('not_select', 'Somente leitura: execute uma consulta para habilitar a edição.');
  }

  // Rejeita múltiplas instruções no nível raiz.
  for (const token of tokens) {
    if (token.depth === 0 && isSymbol(token, ';')) {
      return failParse(
        'multiple_statements',
        'Somente leitura: execute apenas uma consulta por vez para editar registros.',
      );
    }
  }

  if (isKeyword(tokens[0], 'WITH')) {
    return failParse(
      'derived_or_cte_source',
      'Somente leitura: consultas com expressões de tabela comuns não permitem edição direta.',
    );
  }

  if (!isKeyword(tokens[0], 'SELECT')) {
    return failParse(
      'not_select',
      'Somente leitura: apenas consultas de leitura sobre uma tabela permitem edição direta.',
    );
  }

  // Checa cláusulas proibidas no nível raiz.
  for (const token of tokens) {
    if (token.depth !== 0 || token.kind !== 'word') {
      continue;
    }
    if (SET_OPERATORS.has(token.upper)) {
      return failParse(
        'set_operation',
        'Somente leitura: consultas combinadas com união ou comparação de conjuntos não permitem edição direta.',
      );
    }
    if (token.upper === 'GROUP' || token.upper === 'HAVING') {
      return failParse(
        'aggregation_or_group_by',
        'Somente leitura: consultas agrupadas ou com totalização não permitem edição direta.',
      );
    }
  }

  const { nextIndex: projectionStart, hasDistinct } = skipSelectModifiers(tokens, 1);
  if (hasDistinct) {
    return failParse(
      'distinct_query',
      'Somente leitura: consultas que removem duplicidades não permitem edição direta.',
    );
  }

  // Localiza FROM no nível raiz.
  let fromIndex = -1;
  for (let i = projectionStart; i < tokens.length; i += 1) {
    if (tokens[i].depth === 0 && isKeyword(tokens[i], 'FROM')) {
      fromIndex = i;
      break;
    }
  }

  if (fromIndex === -1) {
    return failParse(
      'unresolvable_source',
      'Somente leitura: a consulta não referencia uma tabela base editável.',
    );
  }

  const projectionTokens = tokens.slice(projectionStart, fromIndex);
  if (projectionTokens.length === 0) {
    return failParse(
      'unresolvable_source',
      'Somente leitura: não foi possível identificar as colunas retornadas pela consulta.',
    );
  }

  if (hasRootAggregateFunction(projectionTokens)) {
    return failParse(
      'aggregation_or_group_by',
      'Somente leitura: consultas com cálculos de agregação não permitem edição direta.',
    );
  }

  // Extrai fatia da cláusula FROM até a próxima cláusula de nível raiz.
  let fromEnd = tokens.length;
  for (let i = fromIndex + 1; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token.depth === 0 && token.kind === 'word' && FROM_END_KEYWORDS.has(token.upper)) {
      fromEnd = i;
      break;
    }
  }

  const fromTokens = tokens.slice(fromIndex + 1, fromEnd);
  const parsedFrom = parseTableReference(fromTokens);
  if (parsedFrom.error || !parsedFrom.target) {
    return (
      parsedFrom.error ??
      failParse(
        'unresolvable_source',
        'Somente leitura: não foi possível identificar a tabela de origem da consulta.',
      )
    );
  }

  const projectionGroups = splitByRootComma(projectionTokens);
  const projections = projectionGroups.map(parseProjectionItem);
  const hasWildcard = projections.some((item) => item.kind === 'wildcard');

  return {
    eligible: true,
    target: parsedFrom.target,
    tableAlias: parsedFrom.tableAlias,
    projections,
    hasWildcard,
  };
}

function findColumnMetadata(
  tableColumns: ColumnMetadata[],
  candidateName: string,
): ColumnMetadata | undefined {
  const exact = tableColumns.find((col) => col.name === candidateName);
  if (exact) {
    return exact;
  }
  const lower = candidateName.toLowerCase();
  return tableColumns.find((col) => col.name.toLowerCase() === lower);
}

function qualifierMatchesTarget(
  qualifier: string,
  target: GridEditableTableRef,
  tableAlias?: string,
): boolean {
  const normalized = qualifier.toLowerCase();
  if (tableAlias && tableAlias.toLowerCase() === normalized) {
    return true;
  }
  return target.table.toLowerCase() === normalized;
}

function buildCandidateKeys(tableMeta: GridTableEditabilityContext): CandidateKey[] {
  const candidates: CandidateKey[] = [];
  const seenSignatures = new Set<string>();

  const registerCandidate = (
    kind: GridEditabilityKeyKind,
    rawColumns: string[],
    constraintName?: string,
  ): void => {
    const cleaned = rawColumns.filter((c) => c.trim().length > 0);
    if (cleaned.length === 0) {
      return;
    }
    const resolvedColumns = cleaned.map((name) => {
      const meta = findColumnMetadata(tableMeta.tableColumns, name);
      return meta ? meta.name : name;
    });
    const signature = `${kind}:${resolvedColumns.map((c) => c.toLowerCase()).join('|')}`;
    if (seenSignatures.has(signature)) {
      return;
    }
    seenSignatures.add(signature);

    const allNonNullable = resolvedColumns.every((name) => {
      const meta = findColumnMetadata(tableMeta.tableColumns, name);
      return meta ? !meta.nullable : false;
    });
    const isRecnoSingle =
      resolvedColumns.length === 1 && resolvedColumns[0].toLowerCase() === 'r_e_c_n_o_';

    candidates.push({
      kind,
      constraintName,
      columns: resolvedColumns,
      allNonNullable,
      isRecnoSingle,
    });
  };

  // 1. Chave primária explícita via índices
  for (const idx of tableMeta.indexes) {
    if (idx.isPrimary) {
      registerCandidate('primary_key', idx.columns, idx.name);
    }
  }

  // Fallback para PK marcada apenas em ColumnMetadata
  const pkCols = tableMeta.tableColumns.filter((c) => c.isPrimaryKey).map((c) => c.name);
  if (pkCols.length > 0 && !candidates.some((c) => c.kind === 'primary_key')) {
    registerCandidate('primary_key', pkCols);
  }

  // 2. Índices únicos (incluindo chaves corporativas como R_E_C_N_O_)
  const uniqueIndexes = tableMeta.indexes.filter((idx) => idx.isUnique && !idx.isPrimary);
  for (const idx of uniqueIndexes) {
    registerCandidate('unique_index', idx.columns, idx.name);
  }

  // Ordena: PK primeiro; depois UNIQUE totalmente não-nulo; depois R_E_C_N_O_ unitário; depois menor aridade.
  candidates.sort((a, b) => {
    if (a.kind !== b.kind) {
      return a.kind === 'primary_key' ? -1 : 1;
    }
    if (a.allNonNullable !== b.allNonNullable) {
      return a.allNonNullable ? -1 : 1;
    }
    if (a.isRecnoSingle !== b.isRecnoSingle) {
      return a.isRecnoSingle ? -1 : 1;
    }
    return a.columns.length - b.columns.length;
  });

  return candidates;
}

function buildReadOnlyMetadata(
  reasonCode: GridReadOnlyReasonCode,
  reason: string,
  target?: GridEditableTableRef,
): QueryEditabilityMetadata {
  return {
    editable: false,
    reasonCode,
    reason,
    target,
    keyColumns: [],
    keyResultColumns: [],
    columns: [],
  };
}

/**
 * Avalia se um resultado de consulta pode ser editado inline combinando
 * a análise estrutural do SQL com os metadados reais da tabela base.
 */
export function evaluateGridEditability(
  input: GridEditabilityEvaluationInput,
): QueryEditabilityMetadata {
  const parsed = analyzeSqlForGridEditability(input.sql);
  if (!parsed.eligible) {
    return buildReadOnlyMetadata(parsed.reasonCode, parsed.reason);
  }

  const { tableMeta, resultColumns } = input;
  if (!tableMeta) {
    return buildReadOnlyMetadata(
      'unresolvable_source',
      'Somente leitura: não foi possível confirmar a estrutura da tabela para edição.',
      parsed.target,
    );
  }

  if (tableMeta.objectKind !== 'table') {
    return buildReadOnlyMetadata(
      'view_or_non_base_table',
      'Somente leitura: visualizações e objetos derivados não permitem edição direta.',
      tableMeta.target,
    );
  }

  if (resultColumns.length === 0) {
    return buildReadOnlyMetadata(
      'unresolvable_source',
      'Somente leitura: a consulta não retornou colunas identificáveis para edição.',
      tableMeta.target,
    );
  }

  // Rejeita nomes de coluna repetidos no conjunto retornado (evita mapeamento ambíguo).
  const seenResultNames = new Set<string>();
  for (const col of resultColumns) {
    if (seenResultNames.has(col.name)) {
      return buildReadOnlyMetadata(
        'duplicate_column_names',
        'Somente leitura: existem colunas com nomes repetidos no resultado.',
        tableMeta.target,
      );
    }
    seenResultNames.add(col.name);
  }

  // Indexa projeções explícitas por nome de saída (case-insensitive).
  const explicitByOutput = new Map<string, SqlProjectionItem>();
  for (const item of parsed.projections) {
    if (item.kind === 'column') {
      explicitByOutput.set(item.outputName.toLowerCase(), item);
    } else if (item.kind === 'expression' && item.outputName) {
      explicitByOutput.set(item.outputName.toLowerCase(), item);
    }
  }

  const mappedSourceColumns = new Set<string>();
  const bindings: GridEditableColumnBinding[] = resultColumns.map((resultCol, index) => {
    const projection =
      !parsed.hasWildcard && parsed.projections.length === resultColumns.length
        ? parsed.projections[index]
        : explicitByOutput.get(resultCol.name.toLowerCase());

    if (projection?.kind === 'expression') {
      return {
        resultColumnName: resultCol.name,
        sourceColumnName: '',
        editable: false,
        readOnlyReason: READ_ONLY_COLUMN_EXPRESSION_REASON,
        isKeyColumn: false,
        dataType: resultCol.dataType,
      };
    }

    if (projection?.kind === 'column') {
      if (
        projection.qualifier &&
        !qualifierMatchesTarget(projection.qualifier, parsed.target, parsed.tableAlias)
      ) {
        return {
          resultColumnName: resultCol.name,
          sourceColumnName: '',
          editable: false,
          readOnlyReason: READ_ONLY_COLUMN_EXPRESSION_REASON,
          isKeyColumn: false,
          dataType: resultCol.dataType,
        };
      }

      const colMeta = findColumnMetadata(tableMeta.tableColumns, projection.sourceColumnName);
      if (!colMeta) {
        return {
          resultColumnName: resultCol.name,
          sourceColumnName: '',
          editable: false,
          readOnlyReason: READ_ONLY_COLUMN_EXPRESSION_REASON,
          isKeyColumn: false,
          dataType: resultCol.dataType,
        };
      }

      const normalizedKey = colMeta.name.toLowerCase();
      const isDuplicate = mappedSourceColumns.has(normalizedKey);
      mappedSourceColumns.add(normalizedKey);

      return {
        resultColumnName: resultCol.name,
        sourceColumnName: colMeta.name,
        editable: !isDuplicate,
        readOnlyReason: isDuplicate ? READ_ONLY_COLUMN_DUPLICATE_REASON : undefined,
        isKeyColumn: false,
        isAutoIncrement: Boolean(colMeta.isAutoIncrement),
        hasDefault: Boolean(
          colMeta.hasDefault ||
            colMeta.isAutoIncrement ||
            (colMeta.defaultValue !== null && colMeta.defaultValue.trim().length > 0),
        ),
        defaultValue: colMeta.defaultValue,
        dataType: colMeta.dataType || resultCol.dataType,
        nullable: colMeta.nullable,
      };
    }

    // Caso de wildcard (`*` ou `t.*`) ou projeção não mapeada por alias explícito.
    const colMeta = findColumnMetadata(tableMeta.tableColumns, resultCol.name);
    if (!colMeta) {
      return {
        resultColumnName: resultCol.name,
        sourceColumnName: '',
        editable: false,
        readOnlyReason: READ_ONLY_COLUMN_EXPRESSION_REASON,
        isKeyColumn: false,
        dataType: resultCol.dataType,
      };
    }

    const normalizedKey = colMeta.name.toLowerCase();
    const isDuplicate = mappedSourceColumns.has(normalizedKey);
    mappedSourceColumns.add(normalizedKey);

    return {
      resultColumnName: resultCol.name,
      sourceColumnName: colMeta.name,
      editable: !isDuplicate,
      readOnlyReason: isDuplicate ? READ_ONLY_COLUMN_DUPLICATE_REASON : undefined,
      isKeyColumn: false,
      isAutoIncrement: Boolean(colMeta.isAutoIncrement),
      hasDefault: Boolean(
        colMeta.hasDefault ||
          colMeta.isAutoIncrement ||
          (colMeta.defaultValue !== null && colMeta.defaultValue.trim().length > 0),
      ),
      defaultValue: colMeta.defaultValue,
      dataType: colMeta.dataType || resultCol.dataType,
      nullable: colMeta.nullable,
    };
  });

  const candidateKeys = buildCandidateKeys(tableMeta);
  if (candidateKeys.length === 0) {
    return buildReadOnlyMetadata(
      'missing_key_column',
      'Somente leitura: a tabela não possui chave primária ou chave única para identificar cada registro.',
      tableMeta.target,
    );
  }

  // Encontra a primeira chave candidata integralmente presente no resultado.
  const bindingBySource = new Map<string, GridEditableColumnBinding>();
  for (const binding of bindings) {
    if (binding.editable && binding.sourceColumnName) {
      bindingBySource.set(binding.sourceColumnName.toLowerCase(), binding);
    }
  }

  let selectedKey: CandidateKey | undefined;
  let keyResultColumns: string[] = [];

  for (const candidate of candidateKeys) {
    const matchedBindings = candidate.columns.map((colName) =>
      bindingBySource.get(colName.toLowerCase()),
    );
    if (matchedBindings.every((b): b is GridEditableColumnBinding => Boolean(b))) {
      selectedKey = candidate;
      keyResultColumns = matchedBindings.map((b) => b.resultColumnName);
      break;
    }
  }

  if (!selectedKey) {
    const hasPrimaryKey = candidateKeys.some((candidate) => candidate.kind === 'primary_key');
    const reason = hasPrimaryKey
      ? 'Somente leitura: inclua a chave primária no resultado para editar.'
      : 'Somente leitura: inclua uma chave única no resultado para editar.';
    return buildReadOnlyMetadata('key_columns_not_selected', reason, tableMeta.target);
  }

  const keyColumnSet = new Set(selectedKey.columns.map((c) => c.toLowerCase()));
  const uniqueColumnSet = new Set<string>(keyColumnSet);
  for (const col of tableMeta.tableColumns) {
    if (col.isPrimaryKey) {
      uniqueColumnSet.add(col.name.toLowerCase());
    }
  }
  for (const idx of tableMeta.indexes) {
    if (idx.isPrimary || idx.isUnique) {
      for (const colName of idx.columns) {
        if (colName.trim()) {
          uniqueColumnSet.add(colName.toLowerCase());
        }
      }
    }
  }

  const finalColumns: GridEditableColumnBinding[] = bindings.map((binding) => {
    if (!binding.editable) {
      return binding;
    }
    const lowerSource = binding.sourceColumnName.toLowerCase();
    return {
      ...binding,
      isKeyColumn: keyColumnSet.has(lowerSource),
      isUnique: uniqueColumnSet.has(lowerSource),
    };
  });

  return {
    editable: true,
    target: tableMeta.target,
    keyKind: selectedKey.kind,
    keyConstraintName: selectedKey.constraintName,
    keyColumns: selectedKey.columns,
    keyResultColumns,
    columns: finalColumns,
  };
}
