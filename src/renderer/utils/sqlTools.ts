import type { DatabaseEngine } from '../../shared/ipc';

export type SqlTokenType = 'keyword' | 'string' | 'number' | 'comment' | 'plain';

export type SqlFormatterStyle = 'classic' | 'south';

export const SAMPLE_PREVIEW_SQL =
  "select u.id, u.nome, u.email, p.nome as perfil from usuarios u inner join perfis p on p.id = u.perfil_id where u.ativo = 1 and u.ambiente <> 'teste' order by u.nome asc limit 100";

export interface SqlToken {
  type: SqlTokenType;
  value: string;
}

export interface AutocompleteItem {
  label: string;
  kind: 'keyword' | 'schema' | 'table' | 'view' | 'column';
  detail?: string;
}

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

/**
 * Formata uma consulta SQL padronizando palavras-chave e quebras por cláusula.
 */
export function formatSql(sql: string, style: SqlFormatterStyle = 'classic'): string {
  const trimmed = sql.trim();
  if (!trimmed) return '';

  const tokens = tokenizeSql(trimmed);
  let rebuilt = '';

  for (const token of tokens) {
    if (token.type === 'keyword') {
      rebuilt += token.value.toUpperCase();
    } else if (token.type === 'plain') {
      rebuilt += token.value.replace(/[ \t\r\n]+/g, ' ');
    } else {
      rebuilt += token.value;
    }
  }

  rebuilt = rebuilt.replace(/ *, */g, ', ').replace(/ +/g, ' ').trim();

  // Quebras de cláusula respeitando strings e comentários
  const protectedTokens = tokenizeSql(rebuilt);
  let result = '';
  for (const token of protectedTokens) {
    if (token.type === 'string' || token.type === 'comment') {
      result += token.value;
      continue;
    }

    let chunk = token.value;
    if (token.type === 'keyword') {
      chunk = token.value.toUpperCase();
    }
    result += chunk;
  }

  // Insere quebras antes das cláusulas principais fora de strings
  let formatted = '';
  const finalTokens = tokenizeSql(result);
  let idx = 0;

  while (idx < finalTokens.length) {
    const tok = finalTokens[idx];
    if (tok.type === 'string' || tok.type === 'comment') {
      formatted += tok.value;
      idx += 1;
      continue;
    }

    // Verifica cláusulas compostas e simples no início de palavras-chave
    if (tok.type === 'keyword') {
      const lookaheadWords: string[] = [];
      const lookaheadIndices: number[] = [];
      let cursor = idx;
      while (cursor < finalTokens.length && lookaheadWords.length < 3) {
        const current = finalTokens[cursor];
        if (current.type === 'keyword') {
          lookaheadWords.push(current.value.toUpperCase());
          lookaheadIndices.push(cursor);
          cursor += 1;
          if (finalTokens[cursor]?.type === 'plain' && finalTokens[cursor].value === ' ') {
            cursor += 1;
          } else {
            break;
          }
        } else {
          break;
        }
      }

      let matchedClause: string | null = null;
      let matchedCount = 0;
      for (const clause of FORMAT_BREAK_CLAUSES) {
        const parts = clause.split(' ');
        if (
          parts.length <= lookaheadWords.length &&
          parts.every((part, partIdx) => lookaheadWords[partIdx] === part)
        ) {
          matchedClause = clause;
          matchedCount = parts.length;
          break;
        }
      }

      if (matchedClause && matchedCount > 0) {
        const needsNewline = formatted.trim().length > 0 && !formatted.endsWith('\n');
        if (needsNewline) {
          formatted = `${formatted.trimEnd()}\n`;
        }
        formatted += matchedClause;
        idx = lookaheadIndices[matchedCount - 1] + 1;
        continue;
      }
    }

    formatted += tok.value;
    idx += 1;
  }

  const classicLines = formatted
    .split('\n')
    .map((line) => line.trim())
    .filter((line, lineIndex, arr) => line.length > 0 || (lineIndex > 0 && lineIndex < arr.length - 1));

  if (style === 'classic') {
    return classicLines.join('\n');
  }

  return applySouthFormatterStyle(classicLines);
}

function splitCommaColumnsOutsideParens(line: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let inString = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === "'") {
      current += ch;
      if (inString && line[i + 1] === "'") {
        current += "'";
        i += 1;
      } else {
        inString = !inString;
      }
      continue;
    }

    if (!inString) {
      if (ch === '(') depth += 1;
      else if (ch === ')' && depth > 0) depth -= 1;
      else if (ch === ',' && depth === 0) {
        parts.push(current.trim());
        current = '';
        continue;
      }
    }

    current += ch;
  }

  if (current.trim()) {
    parts.push(current.trim());
  }
  return parts;
}

function indentLogicalOperators(line: string): string[] {
  const tokens = tokenizeSql(line);
  const output: string[] = [];
  let current = '';
  let parenDepth = 0;

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok.type === 'plain') {
      for (const ch of tok.value) {
        if (ch === '(') parenDepth += 1;
        else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
      }
    }

    if (
      tok.type === 'keyword' &&
      parenDepth === 0 &&
      (tok.value === 'AND' || tok.value === 'OR') &&
      current.trim().length > 0
    ) {
      output.push(current.trimEnd());
      current = `  ${tok.value}`;
      continue;
    }

    current += tok.value;
  }

  if (current.trim().length > 0) {
    output.push(current.trimEnd());
  }
  return output;
}

function applySouthFormatterStyle(classicLines: string[]): string {
  const styled: string[] = [];

  for (const line of classicLines) {
    if (/^SELECT(?:\s+DISTINCT)?\s+/i.test(line)) {
      const prefixMatch = line.match(/^(SELECT(?:\s+DISTINCT)?)\s+([\s\S]+)$/i);
      if (prefixMatch) {
        const prefix = prefixMatch[1].toUpperCase();
        const columns = splitCommaColumnsOutsideParens(prefixMatch[2]);
        if (columns.length > 1) {
          styled.push(prefix);
          columns.forEach((col, colIdx) => {
            const suffix = colIdx < columns.length - 1 ? ',' : '';
            styled.push(`  ${col}${suffix}`);
          });
          continue;
        }
      }
    }

    if (/^(WHERE|HAVING|INNER JOIN|LEFT JOIN|RIGHT JOIN|LEFT OUTER JOIN|RIGHT OUTER JOIN|FULL OUTER JOIN|CROSS JOIN|JOIN)\b/i.test(line)) {
      styled.push(...indentLogicalOperators(line));
      continue;
    }

    styled.push(line);
  }

  return styled.join('\n');
}

/**
 * Identifica comandos com risco potencial de alteração ou perda em lote sem filtro.
 */
export function detectDestructiveSql(sql: string): { isDestructive: boolean; reason?: string } {
  const sanitized = tokenizeSql(sql)
    .filter((token) => token.type !== 'comment')
    .map((token) => (token.type === 'string' ? "''" : token.value))
    .join(' ');

  const statements = sanitized
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const stmt of statements) {
    if (/\bDROP\s+(TABLE|VIEW|DATABASE|SCHEMA|INDEX|TRIGGER)\b/i.test(stmt)) {
      return {
        isDestructive: true,
        reason: 'Comando de remoção estrutural permanente detectado.',
      };
    }
    if (/\bTRUNCATE\s+TABLE\b/i.test(stmt) || /^\s*TRUNCATE\b/i.test(stmt)) {
      return {
        isDestructive: true,
        reason: 'Comando de esvaziamento completo de tabela detectado.',
      };
    }
    if (/^\s*DELETE\b/i.test(stmt) && !/\bWHERE\b/i.test(stmt)) {
      return {
        isDestructive: true,
        reason: 'Comando de exclusão sem filtro de condição pode apagar todos os registros.',
      };
    }
    if (/^\s*UPDATE\b/i.test(stmt) && !/\bWHERE\b/i.test(stmt)) {
      return {
        isDestructive: true,
        reason: 'Comando de atualização sem filtro de condição pode alterar todos os registros.',
      };
    }
  }

  return { isDestructive: false };
}

/**
 * Extrai a palavra parcial antes do cursor e devolve sugestões contextuais ordenadas.
 */
export function getAutocompleteSuggestions(
  sql: string,
  cursorPos: number,
  contextItems: AutocompleteItem[],
): AutocompleteItem[] {
  const beforeCursor = sql.slice(0, cursorPos);
  const match = beforeCursor.match(/([A-Za-z_][A-Za-z0-9_$]*)$/);
  const prefix = (match?.[1] ?? '').toLowerCase();

  const deduped = new Map<string, AutocompleteItem>();
  for (const item of contextItems) {
    const key = `${item.kind}:${item.label.toLowerCase()}`;
    if (!deduped.has(key)) {
      deduped.set(key, item);
    }
  }
  for (const kw of SQL_KEYWORDS) {
    const key = `keyword:${kw.toLowerCase()}`;
    if (!deduped.has(key)) {
      deduped.set(key, { label: kw, kind: 'keyword', detail: 'Palavra-chave' });
    }
  }

  const allItems = Array.from(deduped.values());
  const filtered = prefix
    ? allItems.filter((item) => item.label.toLowerCase().startsWith(prefix))
    : allItems;

  const kindWeight: Record<AutocompleteItem['kind'], number> = {
    table: 0,
    view: 1,
    column: 2,
    schema: 3,
    keyword: 4,
  };

  return filtered
    .sort((a, b) => {
      const weightDiff = kindWeight[a.kind] - kindWeight[b.kind];
      if (weightDiff !== 0) return weightDiff;
      return a.label.localeCompare(b.label, 'pt-BR');
    })
    .slice(0, 12);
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
