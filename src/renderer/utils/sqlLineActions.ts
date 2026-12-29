import { normalizeIndentRainbowStep } from './sqlIndentRainbow';

export interface LineActionShortcutEventLike {
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  key: string;
  code: string;
}

export type SqlLineActionType =
  | 'duplicate_up'
  | 'duplicate_down'
  | 'move_up'
  | 'move_down'
  | 'delete_line'
  | 'indent_line'
  | 'outdent_line';

export interface SqlLineActionOptions {
  indentStep?: number;
}

export interface SqlLineActionResult {
  nextSql: string;
  nextSelectionStart: number;
  nextSelectionEnd: number;
  changed: boolean;
}

/**
 * Reconhece os atalhos de teclado para clonar, mover, excluir e indentar linhas no Editor SQL:
 * - Clonar acima/abaixo: `Ctrl+Alt+↑/↓` (ou `Cmd+Alt+↑/↓`) e `Shift+Alt+↑/↓`
 * - Mover acima/abaixo: `Alt+↑/↓` (`Option+↑/↓` no macOS)
 * - Excluir linha/bloco: `Ctrl+D` (`Cmd+D` no macOS)
 * - Avançar/recuar indentação: `Ctrl+]` / `Ctrl+[` (`Cmd+]` / `Cmd+[` no macOS), com fallback ABNT2 (`BracketRight`/`BracketLeft`)
 */
export function detectSqlLineActionShortcut(
  event: LineActionShortcutEventLike,
): SqlLineActionType | null {
  const hasPrimaryMod = event.ctrlKey || event.metaKey;
  const isUp = event.key === 'ArrowUp' || event.code === 'ArrowUp';
  const isDown = event.key === 'ArrowDown' || event.code === 'ArrowDown';

  if (event.altKey && (isUp || isDown)) {
    if ((hasPrimaryMod && !event.shiftKey) || (!hasPrimaryMod && event.shiftKey)) {
      return isUp ? 'duplicate_up' : 'duplicate_down';
    }
    if (!hasPrimaryMod && !event.shiftKey) {
      return isUp ? 'move_up' : 'move_down';
    }
    return null;
  }

  if (
    hasPrimaryMod &&
    !event.altKey &&
    !event.shiftKey &&
    (event.key === 'd' || event.key === 'D' || event.code === 'KeyD')
  ) {
    return 'delete_line';
  }

  if (hasPrimaryMod && !event.altKey && !event.shiftKey) {
    if (event.key === ']') return 'indent_line';
    if (event.key === '[') return 'outdent_line';
    if (event.code === 'BracketRight') return 'indent_line';
    if (event.code === 'BracketLeft') return 'outdent_line';
  }

  return null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function detectDefaultEol(sql: string): '\r\n' | '\n' {
  return sql.includes('\r\n') ? '\r\n' : '\n';
}

interface LineBlockRange {
  start: number;
  end: number;
  /** Início da primeira linha abrangida pela seleção. */
  blockStart: number;
  /** Fim do conteúdo da última linha (sem o `\r\n` ou `\n` final). */
  blockContentEnd: number;
  /** Índice imediatamente após o `\n` final (ou `sql.length` se última linha). */
  blockFullEnd: number;
  /** Separador de linha após o bloco (`'\r\n'`, `'\n'` ou `''`). */
  trailingEol: '\r\n' | '\n' | '';
  /** Separador padrão do documento para inserções. */
  defaultEol: '\r\n' | '\n';
}

function getLineBlockRange(
  sql: string,
  selectionStart: number,
  selectionEnd: number,
): LineBlockRange {
  const rawStart = Math.min(selectionStart, selectionEnd);
  const rawEnd = Math.max(selectionStart, selectionEnd);
  const start = clamp(rawStart, 0, sql.length);
  const end = clamp(rawEnd, 0, sql.length);

  const blockStart = sql.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  const endsAtNextLineStart = end > start && sql[end - 1] === '\n';
  const effectiveEnd = endsAtNextLineStart ? end - 1 : end;
  const nextNewlineIdx = sql.indexOf('\n', effectiveEnd);

  let blockContentEnd: number;
  let blockFullEnd: number;
  let trailingEol: '\r\n' | '\n' | '';

  if (nextNewlineIdx === -1) {
    blockContentEnd = sql.length;
    blockFullEnd = sql.length;
    trailingEol = '';
  } else if (nextNewlineIdx > blockStart && sql[nextNewlineIdx - 1] === '\r') {
    blockContentEnd = nextNewlineIdx - 1;
    blockFullEnd = nextNewlineIdx + 1;
    trailingEol = '\r\n';
  } else {
    blockContentEnd = nextNewlineIdx;
    blockFullEnd = nextNewlineIdx + 1;
    trailingEol = '\n';
  }

  return {
    start,
    end,
    blockStart,
    blockContentEnd,
    blockFullEnd,
    trailingEol,
    defaultEol: trailingEol || detectDefaultEol(sql),
  };
}

/**
 * Clona a linha atual ou o bloco de linhas selecionadas para cima ou para baixo,
 * preservando `\r\n`/`\n`, a coluna do cursor e a seleção multi-linha.
 */
export function duplicateSqlLines(
  sql: string,
  selectionStart: number,
  selectionEnd: number,
  direction: 'up' | 'down',
): SqlLineActionResult {
  const range = getLineBlockRange(sql, selectionStart, selectionEnd);
  const blockContent = sql.slice(range.blockStart, range.blockContentEnd);
  const eol = range.defaultEol;
  const insertion = `${blockContent}${eol}`;

  const nextSql =
    direction === 'up'
      ? `${sql.slice(0, range.blockStart)}${insertion}${sql.slice(range.blockStart)}`
      : `${sql.slice(0, range.blockContentEnd)}${eol}${blockContent}${sql.slice(range.blockContentEnd)}`;

  const shift = direction === 'down' ? insertion.length : 0;

  return {
    nextSql,
    nextSelectionStart: clamp(range.start + shift, 0, nextSql.length),
    nextSelectionEnd: clamp(range.end + shift, 0, nextSql.length),
    changed: true,
  };
}

/**
 * Move a linha atual ou o bloco de linhas selecionadas uma posição acima ou abaixo,
 * preservando `\r\n`/`\n`, a coluna do cursor e a seleção multi-linha.
 */
export function moveSqlLines(
  sql: string,
  selectionStart: number,
  selectionEnd: number,
  direction: 'up' | 'down',
): SqlLineActionResult {
  const range = getLineBlockRange(sql, selectionStart, selectionEnd);

  if (direction === 'up') {
    if (range.blockStart === 0) {
      return {
        nextSql: sql,
        nextSelectionStart: range.start,
        nextSelectionEnd: range.end,
        changed: false,
      };
    }

    const prevNewlineIdx = range.blockStart - 1;
    const prevEol: '\r\n' | '\n' =
      prevNewlineIdx > 0 && sql[prevNewlineIdx - 1] === '\r' ? '\r\n' : '\n';
    const prevContentEnd = prevEol === '\r\n' ? prevNewlineIdx - 1 : prevNewlineIdx;
    const prevLineStart = sql.lastIndexOf('\n', Math.max(0, prevContentEnd - 1)) + 1;

    const prevLineContent = sql.slice(prevLineStart, prevContentEnd);
    const blockContent = sql.slice(range.blockStart, range.blockContentEnd);
    const nextSql = `${sql.slice(0, prevLineStart)}${blockContent}${prevEol}${prevLineContent}${sql.slice(range.blockContentEnd)}`;
    const shift = -(prevLineContent.length + prevEol.length);

    return {
      nextSql,
      nextSelectionStart: clamp(range.start + shift, 0, nextSql.length),
      nextSelectionEnd: clamp(range.end + shift, 0, nextSql.length),
      changed: true,
    };
  }

  // direction === 'down'
  if (range.blockFullEnd >= sql.length && range.trailingEol === '') {
    return {
      nextSql: sql,
      nextSelectionStart: range.start,
      nextSelectionEnd: range.end,
      changed: false,
    };
  }

  const nextLineStart = range.blockFullEnd;
  const nextLineNewlineIdx = sql.indexOf('\n', nextLineStart);
  const nextLineContentEnd =
    nextLineNewlineIdx === -1
      ? sql.length
      : nextLineNewlineIdx > nextLineStart && sql[nextLineNewlineIdx - 1] === '\r'
        ? nextLineNewlineIdx - 1
        : nextLineNewlineIdx;

  const blockContent = sql.slice(range.blockStart, range.blockContentEnd);
  const nextLineContent = sql.slice(nextLineStart, nextLineContentEnd);
  const sep = range.trailingEol || range.defaultEol;
  const nextSql = `${sql.slice(0, range.blockStart)}${nextLineContent}${sep}${blockContent}${sql.slice(nextLineContentEnd)}`;
  const shift = nextLineContent.length + sep.length;

  return {
    nextSql,
    nextSelectionStart: clamp(range.start + shift, 0, nextSql.length),
    nextSelectionEnd: clamp(range.end + shift, 0, nextSql.length),
    changed: true,
  };
}

/**
 * Exclui a linha atual ou todas as linhas abrangidas pela seleção,
 * posicionando o cursor de forma previsível na coluna equivalente da linha seguinte.
 */
export function deleteSqlLines(
  sql: string,
  selectionStart: number,
  selectionEnd: number,
): SqlLineActionResult {
  const range = getLineBlockRange(sql, selectionStart, selectionEnd);
  const column = Math.max(0, range.start - range.blockStart);

  if (range.trailingEol !== '') {
    const nextSql = `${sql.slice(0, range.blockStart)}${sql.slice(range.blockFullEnd)}`;
    const nextNewlineIdx = nextSql.indexOf('\n', range.blockStart);
    const lineEnd =
      nextNewlineIdx === -1
        ? nextSql.length
        : nextNewlineIdx > range.blockStart && nextSql[nextNewlineIdx - 1] === '\r'
          ? nextNewlineIdx - 1
          : nextNewlineIdx;
    const nextPos = clamp(range.blockStart + column, range.blockStart, lineEnd);

    return {
      nextSql,
      nextSelectionStart: nextPos,
      nextSelectionEnd: nextPos,
      changed: nextSql !== sql,
    };
  }

  if (range.blockStart > 0) {
    const prevNewlineIdx = range.blockStart - 1;
    const cutFrom =
      prevNewlineIdx > 0 && sql[prevNewlineIdx - 1] === '\r'
        ? prevNewlineIdx - 1
        : prevNewlineIdx;
    const nextSql = sql.slice(0, cutFrom);
    const prevLineStart = nextSql.lastIndexOf('\n') + 1;
    const nextPos = clamp(prevLineStart + column, prevLineStart, nextSql.length);

    return {
      nextSql,
      nextSelectionStart: nextPos,
      nextSelectionEnd: nextPos,
      changed: nextSql !== sql,
    };
  }

  return {
    nextSql: '',
    nextSelectionStart: 0,
    nextSelectionEnd: 0,
    changed: sql.length > 0,
  };
}

function getLeadingIndentColumnWidth(line: string, step: number): number {
  let width = 0;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === ' ') {
      width += 1;
    } else if (ch === '\t') {
      const rem = width % step;
      width += rem === 0 ? step : step - rem;
    } else {
      break;
    }
  }
  return width;
}

/**
 * Avança a indentação da linha atual ou do bloco de linhas selecionadas
 * usando espaços conforme `indentStep` (com snap à grade do Indent-Rainbow).
 * Linhas vazias em blocos multi-linha são preservadas sem trailing whitespace.
 */
export function indentSqlLines(
  sql: string,
  selectionStart: number,
  selectionEnd: number,
  indentStep = 2,
): SqlLineActionResult {
  const step = normalizeIndentRainbowStep(indentStep);
  const range = getLineBlockRange(sql, selectionStart, selectionEnd);
  const blockText = sql.slice(range.blockStart, range.blockContentEnd);
  const rawLines = blockText.split('\n');
  const isMultiLineBlock = rawLines.length > 1;
  const endsAtNextLineStart = range.end > range.start && sql[range.end - 1] === '\n';
  const hasSelection = range.start !== range.end;

  let lineStart = range.blockStart;
  let cumulativeDelta = 0;
  let nextStart = range.start;
  let nextEnd = range.end;
  const updatedLines: string[] = [];

  for (const rawLine of rawLines) {
    const hasCr = rawLine.endsWith('\r');
    const content = hasCr ? rawLine.slice(0, -1) : rawLine;
    const eol = hasCr ? '\r' : '';
    const lineEnd = lineStart + content.length;

    let editDelta = 0;
    let updatedContent = content;

    if (!isMultiLineBlock || content.trim().length > 0) {
      const currentWidth = getLeadingIndentColumnWidth(content, step);
      const remainder = currentWidth % step;
      const insertSpaces = remainder === 0 ? step : step - remainder;
      updatedContent = `${' '.repeat(insertSpaces)}${content}`;
      editDelta = insertSpaces;
    }

    if (range.start >= lineStart && range.start <= lineEnd) {
      const shiftStart = hasSelection ? range.start > lineStart : true;
      nextStart = range.start + cumulativeDelta + (shiftStart ? editDelta : 0);
    }

    if (!endsAtNextLineStart && range.end >= lineStart && range.end <= lineEnd) {
      nextEnd = range.end + cumulativeDelta + editDelta;
    }

    cumulativeDelta += editDelta;
    updatedLines.push(`${updatedContent}${eol}`);
    lineStart += rawLine.length + 1;
  }

  if (endsAtNextLineStart) {
    nextEnd = range.end + cumulativeDelta;
  }

  const nextSql = `${sql.slice(0, range.blockStart)}${updatedLines.join('\n')}${sql.slice(range.blockContentEnd)}`;
  const clampedStart = clamp(nextStart, 0, nextSql.length);
  const clampedEnd = clamp(Math.max(clampedStart, nextEnd), clampedStart, nextSql.length);

  return {
    nextSql,
    nextSelectionStart: clampedStart,
    nextSelectionEnd: clampedEnd,
    changed: nextSql !== sql,
  };
}

/**
 * Recua a indentação da linha atual ou do bloco de linhas selecionadas
 * usando espaços conforme `indentStep` (com snap à grade e remoção de `\t` inicial).
 */
export function outdentSqlLines(
  sql: string,
  selectionStart: number,
  selectionEnd: number,
  indentStep = 2,
): SqlLineActionResult {
  const step = normalizeIndentRainbowStep(indentStep);
  const range = getLineBlockRange(sql, selectionStart, selectionEnd);
  const blockText = sql.slice(range.blockStart, range.blockContentEnd);
  const rawLines = blockText.split('\n');
  const endsAtNextLineStart = range.end > range.start && sql[range.end - 1] === '\n';

  let lineStart = range.blockStart;
  let cumulativeDelta = 0;
  let nextStart = range.start;
  let nextEnd = range.end;
  const updatedLines: string[] = [];

  for (const rawLine of rawLines) {
    const hasCr = rawLine.endsWith('\r');
    const content = hasCr ? rawLine.slice(0, -1) : rawLine;
    const eol = hasCr ? '\r' : '';
    const lineEnd = lineStart + content.length;

    let removeCount = 0;
    if (content.startsWith(' ')) {
      let spaceCount = 0;
      while (spaceCount < content.length && content[spaceCount] === ' ') {
        spaceCount += 1;
      }
      const remainder = spaceCount % step;
      removeCount = remainder === 0 ? step : remainder;
    } else if (content.startsWith('\t')) {
      removeCount = 1;
    }

    const updatedContent = removeCount > 0 ? content.slice(removeCount) : content;
    const editDelta = -removeCount;

    if (range.start >= lineStart && range.start <= lineEnd) {
      const col = range.start - lineStart;
      nextStart =
        col <= removeCount
          ? lineStart + cumulativeDelta
          : range.start + cumulativeDelta + editDelta;
    }

    if (!endsAtNextLineStart && range.end >= lineStart && range.end <= lineEnd) {
      const col = range.end - lineStart;
      nextEnd =
        col <= removeCount
          ? lineStart + cumulativeDelta
          : range.end + cumulativeDelta + editDelta;
    }

    cumulativeDelta += editDelta;
    updatedLines.push(`${updatedContent}${eol}`);
    lineStart += rawLine.length + 1;
  }

  if (endsAtNextLineStart) {
    nextEnd = range.end + cumulativeDelta;
  }

  const nextSql = `${sql.slice(0, range.blockStart)}${updatedLines.join('\n')}${sql.slice(range.blockContentEnd)}`;
  const clampedStart = clamp(nextStart, 0, nextSql.length);
  const clampedEnd = clamp(Math.max(clampedStart, nextEnd), clampedStart, nextSql.length);

  return {
    nextSql,
    nextSelectionStart: clampedStart,
    nextSelectionEnd: clampedEnd,
    changed: nextSql !== sql,
  };
}

/**
 * Smart Backspace na área de indentação: quando não há seleção e antes do cursor
 * na linha atual existem apenas espaços, recua diretamente para o múltiplo anterior
 * de `indentStep`.
 */
export function computeSmartIndentBackspace(
  sql: string,
  selectionStart: number,
  selectionEnd: number,
  indentStep = 2,
): SqlLineActionResult {
  const pos = clamp(selectionStart, 0, sql.length);
  const end = clamp(selectionEnd, 0, sql.length);

  if (pos !== end) {
    return {
      nextSql: sql,
      nextSelectionStart: pos,
      nextSelectionEnd: end,
      changed: false,
    };
  }

  const lineStart = sql.lastIndexOf('\n', Math.max(0, pos - 1)) + 1;
  const beforeCursor = sql.slice(lineStart, pos);

  if (beforeCursor.length === 0 || !/^ +$/.test(beforeCursor)) {
    return {
      nextSql: sql,
      nextSelectionStart: pos,
      nextSelectionEnd: end,
      changed: false,
    };
  }

  const step = normalizeIndentRainbowStep(indentStep);
  const remainder = beforeCursor.length % step;
  const removeCount = remainder === 0 ? step : remainder;
  const cutFrom = Math.max(lineStart, pos - removeCount);
  const nextSql = `${sql.slice(0, cutFrom)}${sql.slice(pos)}`;

  return {
    nextSql,
    nextSelectionStart: cutFrom,
    nextSelectionEnd: cutFrom,
    changed: true,
  };
}

/**
 * Executa a ação de linha correspondente ao tipo informado.
 */
export function applySqlLineAction(
  sql: string,
  selectionStart: number,
  selectionEnd: number,
  action: SqlLineActionType,
  options?: SqlLineActionOptions,
): SqlLineActionResult {
  switch (action) {
    case 'duplicate_up':
      return duplicateSqlLines(sql, selectionStart, selectionEnd, 'up');
    case 'duplicate_down':
      return duplicateSqlLines(sql, selectionStart, selectionEnd, 'down');
    case 'move_up':
      return moveSqlLines(sql, selectionStart, selectionEnd, 'up');
    case 'move_down':
      return moveSqlLines(sql, selectionStart, selectionEnd, 'down');
    case 'delete_line':
      return deleteSqlLines(sql, selectionStart, selectionEnd);
    case 'indent_line':
      return indentSqlLines(sql, selectionStart, selectionEnd, options?.indentStep ?? 2);
    case 'outdent_line':
      return outdentSqlLines(sql, selectionStart, selectionEnd, options?.indentStep ?? 2);
  }
}
