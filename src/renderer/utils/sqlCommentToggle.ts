export interface CommentShortcutEventLike {
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  key: string;
  code: string;
}

export interface SqlCommentToggleResult {
  nextSql: string;
  nextSelectionStart: number;
  nextSelectionEnd: number;
  changed: boolean;
  mode: 'comment' | 'uncomment' | 'none';
}

/**
 * Reconhece o atalho de alternância de comentário de linha (`Ctrl+/` / `Cmd+/`),
 * incluindo suporte nativo a teclado ABNT2 (`Slash`, `NumpadDivide` e fallback `Ctrl+;`).
 */
export function isLineCommentShortcut(event: CommentShortcutEventLike): boolean {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) {
    return false;
  }

  return (
    event.key === '/' ||
    event.code === 'Slash' ||
    event.code === 'NumpadDivide' ||
    event.key === ';' ||
    event.code === 'Semicolon'
  );
}

/**
 * Reconhece o atalho de alternância de comentário de bloco inline (`Ctrl+Shift+/` / `Cmd+Shift+/`).
 */
export function isBlockCommentShortcut(event: CommentShortcutEventLike): boolean {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || !event.shiftKey) {
    return false;
  }

  return (
    event.key === '/' ||
    event.key === '?' ||
    event.code === 'Slash' ||
    event.code === 'NumpadDivide'
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getLeadingWhitespace(line: string): string {
  const match = line.match(/^[ \t]*/);
  return match ? match[0] : '';
}

function computeCommonIndentPrefix(indents: readonly string[]): string {
  if (indents.length === 0) return '';
  let prefix = indents[0];
  for (let i = 1; i < indents.length; i += 1) {
    const current = indents[i];
    let j = 0;
    while (j < prefix.length && j < current.length && prefix[j] === current[j]) {
      j += 1;
    }
    prefix = prefix.slice(0, j);
    if (prefix.length === 0) break;
  }
  return prefix;
}

interface ParsedLine {
  start: number;
  content: string;
  eol: string;
  isEmpty: boolean;
}

/**
 * Alterna comentário de linha SQL (`-- `) sobre a linha do cursor ou todas as linhas
 * abrangidas pela seleção, respeitando a menor indentação comum e pulando linhas vazias.
 */
export function toggleSqlLineComment(
  sql: string,
  selectionStart: number,
  selectionEnd: number,
): SqlCommentToggleResult {
  const rawStart = Math.min(selectionStart, selectionEnd);
  const rawEnd = Math.max(selectionStart, selectionEnd);
  const start = clamp(rawStart, 0, sql.length);
  const end = clamp(rawEnd, 0, sql.length);

  const firstLineStart = sql.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  const endsAtNextLineStart = end > start && sql[end - 1] === '\n';
  const effectiveEnd = endsAtNextLineStart ? end - 1 : end;
  const nextNewlineIdx = sql.indexOf('\n', effectiveEnd);
  const blockEnd = nextNewlineIdx === -1 ? sql.length : nextNewlineIdx;

  const blockText = sql.slice(firstLineStart, blockEnd);
  const rawLines = blockText.split('\n');

  const lines: ParsedLine[] = [];
  let cursorOffset = firstLineStart;
  for (const rawLine of rawLines) {
    const hasCr = rawLine.endsWith('\r');
    const content = hasCr ? rawLine.slice(0, -1) : rawLine;
    const eol = hasCr ? '\r' : '';
    lines.push({
      start: cursorOffset,
      content,
      eol,
      isEmpty: content.trim().length === 0,
    });
    cursorOffset += rawLine.length + 1;
  }

  const nonEmptyLines = lines.filter((line) => !line.isEmpty);
  if (nonEmptyLines.length === 0) {
    return {
      nextSql: sql,
      nextSelectionStart: start,
      nextSelectionEnd: end,
      changed: false,
      mode: 'none',
    };
  }

  const allCommented = nonEmptyLines.every((line) => /^[ \t]*--/.test(line.content));
  const commonIndent = allCommented
    ? ''
    : computeCommonIndentPrefix(nonEmptyLines.map((line) => getLeadingWhitespace(line.content)));

  const hasSelection = start !== end;
  let cumulativeDelta = 0;
  let nextStart = start;
  let nextEnd = end;
  const updatedLines: string[] = [];

  for (const line of lines) {
    if (line.isEmpty) {
      updatedLines.push(`${line.content}${line.eol}`);
      continue;
    }

    let updatedContent = line.content;
    let editPos = line.start;
    let editDelta = 0;

    if (allCommented) {
      const match = line.content.match(/^([ \t]*)(-- ?)/);
      if (match) {
        const leading = match[1];
        const token = match[2];
        editPos = line.start + leading.length;
        editDelta = -token.length;
        updatedContent = `${leading}${line.content.slice(leading.length + token.length)}`;
      }
    } else {
      editPos = line.start + commonIndent.length;
      editDelta = 3;
      updatedContent = `${line.content.slice(0, commonIndent.length)}-- ${line.content.slice(commonIndent.length)}`;
    }

    const lineOriginalEnd = line.start + line.content.length;

    // Ajusta início da seleção
    if (start >= line.start && start <= lineOriginalEnd) {
      if (allCommented) {
        const removeEnd = editPos + Math.abs(editDelta);
        if (start <= editPos) {
          nextStart = start + cumulativeDelta;
        } else if (start < removeEnd) {
          nextStart = editPos + cumulativeDelta;
        } else {
          nextStart = start + cumulativeDelta + editDelta;
        }
      } else {
        const shiftStart = hasSelection ? start > editPos : start >= editPos;
        if (shiftStart) {
          nextStart = start + cumulativeDelta + editDelta;
        } else {
          nextStart = start + cumulativeDelta;
        }
      }
    }

    // Ajusta fim da seleção
    if (!endsAtNextLineStart && end >= line.start && end <= lineOriginalEnd) {
      if (allCommented) {
        const removeEnd = editPos + Math.abs(editDelta);
        if (end <= editPos) {
          nextEnd = end + cumulativeDelta;
        } else if (end < removeEnd) {
          nextEnd = editPos + cumulativeDelta;
        } else {
          nextEnd = end + cumulativeDelta + editDelta;
        }
      } else {
        if (end >= editPos) {
          nextEnd = end + cumulativeDelta + editDelta;
        } else {
          nextEnd = end + cumulativeDelta;
        }
      }
    }

    cumulativeDelta += editDelta;
    updatedLines.push(`${updatedContent}${line.eol}`);
  }

  if (endsAtNextLineStart) {
    nextEnd = end + cumulativeDelta;
  }

  const nextSql = `${sql.slice(0, firstLineStart)}${updatedLines.join('\n')}${sql.slice(blockEnd)}`;
  const clampedStart = clamp(nextStart, 0, nextSql.length);
  const clampedEnd = clamp(Math.max(clampedStart, nextEnd), clampedStart, nextSql.length);

  return {
    nextSql,
    nextSelectionStart: clampedStart,
    nextSelectionEnd: clampedEnd,
    changed: nextSql !== sql,
    mode: allCommented ? 'uncomment' : 'comment',
  };
}

/**
 * Alterna comentário de bloco SQL (`/* ... *\/`) exatamente no trecho selecionado
 * ou insere/remove `/*  *\/` na posição do cursor quando não há seleção.
 */
export function toggleSqlBlockComment(
  sql: string,
  selectionStart: number,
  selectionEnd: number,
): SqlCommentToggleResult {
  const rawStart = Math.min(selectionStart, selectionEnd);
  const rawEnd = Math.max(selectionStart, selectionEnd);
  const start = clamp(rawStart, 0, sql.length);
  const end = clamp(rawEnd, 0, sql.length);

  const selected = sql.slice(start, end);

  // Caso 1: a própria seleção começa com /* e termina com */
  if (selected.length >= 4 && selected.startsWith('/*') && selected.endsWith('*/')) {
    const hasInnerSpaces = selected.length >= 6 && selected.startsWith('/* ') && selected.endsWith(' */');
    const inner = hasInnerSpaces ? selected.slice(3, -3) : selected.slice(2, -2);
    const nextSql = `${sql.slice(0, start)}${inner}${sql.slice(end)}`;
    return {
      nextSql,
      nextSelectionStart: start,
      nextSelectionEnd: start + inner.length,
      changed: true,
      mode: 'uncomment',
    };
  }

  // Caso 2: o trecho imediatamente ao redor da seleção já está envolvido por /* ... */
  if (sql.slice(Math.max(0, start - 3), start) === '/* ' && sql.slice(end, end + 3) === ' */') {
    const nextSql = `${sql.slice(0, start - 3)}${selected}${sql.slice(end + 3)}`;
    return {
      nextSql,
      nextSelectionStart: start - 3,
      nextSelectionEnd: start - 3 + selected.length,
      changed: true,
      mode: 'uncomment',
    };
  }

  if (sql.slice(Math.max(0, start - 2), start) === '/*' && sql.slice(end, end + 2) === '*/') {
    const nextSql = `${sql.slice(0, start - 2)}${selected}${sql.slice(end + 2)}`;
    return {
      nextSql,
      nextSelectionStart: start - 2,
      nextSelectionEnd: start - 2 + selected.length,
      changed: true,
      mode: 'uncomment',
    };
  }

  // Caso 3: sem seleção — insere /*  */ com cursor no centro
  if (start === end) {
    const insertion = '/*  */';
    const nextSql = `${sql.slice(0, start)}${insertion}${sql.slice(end)}`;
    return {
      nextSql,
      nextSelectionStart: start + 3,
      nextSelectionEnd: start + 3,
      changed: true,
      mode: 'comment',
    };
  }

  // Caso 4: envolve a seleção com /* ... */
  const wrapped = `/* ${selected} */`;
  const nextSql = `${sql.slice(0, start)}${wrapped}${sql.slice(end)}`;
  return {
    nextSql,
    nextSelectionStart: start,
    nextSelectionEnd: start + wrapped.length,
    changed: true,
    mode: 'comment',
  };
}
