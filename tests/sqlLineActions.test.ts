import { describe, expect, it } from 'vitest';
import {
  applySqlLineAction,
  computeSmartIndentBackspace,
  deleteSqlLines,
  detectSqlLineActionShortcut,
  duplicateSqlLines,
  indentSqlLines,
  moveSqlLines,
  outdentSqlLines,
  type LineActionShortcutEventLike,
} from '../src/renderer/utils/sqlLineActions';

function makeEvent(
  overrides: Partial<LineActionShortcutEventLike>,
): LineActionShortcutEventLike {
  return {
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    key: '',
    code: '',
    ...overrides,
  };
}

describe('detectSqlLineActionShortcut', () => {
  it('reconhece clonar acima e abaixo via Ctrl+Alt e Shift+Alt', () => {
    expect(
      detectSqlLineActionShortcut(makeEvent({ ctrlKey: true, altKey: true, key: 'ArrowUp' })),
    ).toBe('duplicate_up');
    expect(
      detectSqlLineActionShortcut(makeEvent({ ctrlKey: true, altKey: true, key: 'ArrowDown' })),
    ).toBe('duplicate_down');
    expect(
      detectSqlLineActionShortcut(makeEvent({ shiftKey: true, altKey: true, key: 'ArrowUp' })),
    ).toBe('duplicate_up');
    expect(
      detectSqlLineActionShortcut(makeEvent({ shiftKey: true, altKey: true, key: 'ArrowDown' })),
    ).toBe('duplicate_down');
  });

  it('reconhece mover acima e abaixo via Alt+Arrow', () => {
    expect(detectSqlLineActionShortcut(makeEvent({ altKey: true, key: 'ArrowUp' }))).toBe(
      'move_up',
    );
    expect(detectSqlLineActionShortcut(makeEvent({ altKey: true, key: 'ArrowDown' }))).toBe(
      'move_down',
    );
  });

  it('reconhece excluir linha via Ctrl+D e Cmd+D', () => {
    expect(
      detectSqlLineActionShortcut(makeEvent({ ctrlKey: true, key: 'd', code: 'KeyD' })),
    ).toBe('delete_line');
    expect(
      detectSqlLineActionShortcut(makeEvent({ metaKey: true, key: 'D', code: 'KeyD' })),
    ).toBe('delete_line');
  });

  it('ignora combinações não mapeadas', () => {
    expect(
      detectSqlLineActionShortcut(makeEvent({ ctrlKey: true, shiftKey: true, key: 'd' })),
    ).toBeNull();
    expect(detectSqlLineActionShortcut(makeEvent({ key: 'ArrowUp' }))).toBeNull();
  });

  it('reconhece indentação via Ctrl+]/Ctrl+[ e Cmd+]/Cmd+[ com fallback ABNT2', () => {
    expect(
      detectSqlLineActionShortcut(makeEvent({ ctrlKey: true, key: ']', code: 'BracketRight' })),
    ).toBe('indent_line');
    expect(
      detectSqlLineActionShortcut(makeEvent({ ctrlKey: true, key: '[', code: 'BracketLeft' })),
    ).toBe('outdent_line');
    expect(
      detectSqlLineActionShortcut(makeEvent({ metaKey: true, key: ']', code: 'BracketRight' })),
    ).toBe('indent_line');
    expect(
      detectSqlLineActionShortcut(makeEvent({ metaKey: true, key: '[', code: 'BracketLeft' })),
    ).toBe('outdent_line');
    // Fallback ABNT2 por code quando key varia pelo layout
    expect(
      detectSqlLineActionShortcut(makeEvent({ ctrlKey: true, key: 'Dead', code: 'BracketRight' })),
    ).toBe('indent_line');
    expect(
      detectSqlLineActionShortcut(makeEvent({ ctrlKey: true, key: '´', code: 'BracketLeft' })),
    ).toBe('outdent_line');
    // Prioridade de event.key sobre event.code
    expect(
      detectSqlLineActionShortcut(makeEvent({ ctrlKey: true, key: '[', code: 'BracketRight' })),
    ).toBe('outdent_line');
    // Não aciona com Shift ou Alt pressionados
    expect(
      detectSqlLineActionShortcut(makeEvent({ ctrlKey: true, shiftKey: true, key: ']' })),
    ).toBeNull();
    expect(
      detectSqlLineActionShortcut(makeEvent({ ctrlKey: true, altKey: true, key: '[' })),
    ).toBeNull();
  });
});

describe('duplicateSqlLines', () => {
  it('duplica a linha atual para baixo preservando coluna do cursor', () => {
    const sql = 'SELECT 1\nSELECT 2\nSELECT 3';
    const result = duplicateSqlLines(sql, 12, 12, 'down');
    expect(result.changed).toBe(true);
    expect(result.nextSql).toBe('SELECT 1\nSELECT 2\nSELECT 2\nSELECT 3');
    expect(result.nextSelectionStart).toBe(21);
    expect(result.nextSelectionEnd).toBe(21);
  });

  it('duplica bloco multi-linha para cima preservando CRLF', () => {
    const sql = 'line1\r\nline2\r\nline3';
    const result = duplicateSqlLines(sql, 0, 12, 'up');
    expect(result.changed).toBe(true);
    expect(result.nextSql).toBe('line1\r\nline2\r\nline1\r\nline2\r\nline3');
    expect(result.nextSelectionStart).toBe(0);
    expect(result.nextSelectionEnd).toBe(12);
  });
});

describe('moveSqlLines', () => {
  it('move linha para cima e mantém cursor relativo', () => {
    const sql = 'SELECT 1\nSELECT 2\nSELECT 3';
    const result = moveSqlLines(sql, 12, 12, 'up');
    expect(result.changed).toBe(true);
    expect(result.nextSql).toBe('SELECT 2\nSELECT 1\nSELECT 3');
    expect(result.nextSelectionStart).toBe(3);
  });

  it('não altera quando já está no topo ou no fim', () => {
    const sql = 'SELECT 1\nSELECT 2';
    expect(moveSqlLines(sql, 0, 0, 'up').changed).toBe(false);
    expect(moveSqlLines(sql, 12, 12, 'down').changed).toBe(false);
  });

  it('move linha para baixo preservando CRLF', () => {
    const sql = 'a\r\nb\r\nc';
    const result = moveSqlLines(sql, 0, 0, 'down');
    expect(result.changed).toBe(true);
    expect(result.nextSql).toBe('b\r\na\r\nc');
    expect(result.nextSelectionStart).toBe(3);
  });
});

describe('deleteSqlLines', () => {
  it('exclui linha do meio e mantém coluna na linha seguinte', () => {
    const sql = 'SELECT 1\nSELECT 222\nSELECT 3';
    const result = deleteSqlLines(sql, 12, 12);
    expect(result.changed).toBe(true);
    expect(result.nextSql).toBe('SELECT 1\nSELECT 3');
    expect(result.nextSelectionStart).toBe(12);
  });

  it('exclui a última linha sem deixar newline pendente', () => {
    const sql = 'SELECT 1\nSELECT 2';
    const result = deleteSqlLines(sql, 11, 11);
    expect(result.changed).toBe(true);
    expect(result.nextSql).toBe('SELECT 1');
  });

  it('exclui linha única resultando em string vazia', () => {
    const result = applySqlLineAction('SELECT 1', 2, 2, 'delete_line');
    expect(result.changed).toBe(true);
    expect(result.nextSql).toBe('');
    expect(result.nextSelectionStart).toBe(0);
  });
});

describe('indentSqlLines', () => {
  it('avança linha única respeitando indentStep 2, 3 e 4', () => {
    expect(indentSqlLines('SELECT 1', 4, 4, 2)).toMatchObject({
      changed: true,
      nextSql: '  SELECT 1',
      nextSelectionStart: 6,
      nextSelectionEnd: 6,
    });
    expect(indentSqlLines('SELECT 1', 0, 0, 3)).toMatchObject({
      changed: true,
      nextSql: '   SELECT 1',
      nextSelectionStart: 3,
      nextSelectionEnd: 3,
    });
    expect(applySqlLineAction('SELECT 1', 2, 2, 'indent_line', { indentStep: 4 })).toMatchObject({
      changed: true,
      nextSql: '    SELECT 1',
      nextSelectionStart: 6,
      nextSelectionEnd: 6,
    });
  });

  it('aplica snap to indent grid em linhas desalinhadas', () => {
    expect(indentSqlLines(' SELECT 1', 3, 3, 2)).toMatchObject({
      changed: true,
      nextSql: '  SELECT 1',
      nextSelectionStart: 4,
    });
    expect(indentSqlLines('   SELECT 1', 5, 5, 4)).toMatchObject({
      changed: true,
      nextSql: '    SELECT 1',
      nextSelectionStart: 6,
    });
  });

  it('preserva linhas vazias em blocos multi-linha sem trailing whitespace', () => {
    const sql = 'SELECT *\r\n\r\nFROM clientes';
    const result = indentSqlLines(sql, 0, sql.length, 2);
    expect(result.changed).toBe(true);
    expect(result.nextSql).toBe('  SELECT *\r\n\r\n  FROM clientes');
    expect(result.nextSelectionStart).toBe(0);
    expect(result.nextSelectionEnd).toBe(result.nextSql.length);
  });

  it('avança normalmente quando o cursor está em uma única linha vazia', () => {
    const result = indentSqlLines('SELECT 1\n\nFROM t', 9, 9, 4);
    expect(result.changed).toBe(true);
    expect(result.nextSql).toBe('SELECT 1\n    \nFROM t');
    expect(result.nextSelectionStart).toBe(13);
    expect(result.nextSelectionEnd).toBe(13);
  });
});

describe('outdentSqlLines', () => {
  it('recua linha única e bloco multi-linha com snap à grade', () => {
    expect(outdentSqlLines('    SELECT 1', 8, 8, 4)).toMatchObject({
      changed: true,
      nextSql: 'SELECT 1',
      nextSelectionStart: 4,
    });
    expect(outdentSqlLines('     SELECT 1', 7, 7, 4)).toMatchObject({
      changed: true,
      nextSql: '    SELECT 1',
      nextSelectionStart: 6,
    });
    expect(outdentSqlLines('   SELECT 1', 5, 5, 2)).toMatchObject({
      changed: true,
      nextSql: '  SELECT 1',
      nextSelectionStart: 4,
    });
  });

  it('remove 1 tabulação inicial ao recuar SQL com tab', () => {
    expect(outdentSqlLines('\tSELECT 1', 4, 4, 2)).toMatchObject({
      changed: true,
      nextSql: 'SELECT 1',
      nextSelectionStart: 3,
    });
    expect(applySqlLineAction('\t\tSELECT 1', 0, 0, 'outdent_line', { indentStep: 4 })).toMatchObject(
      {
        changed: true,
        nextSql: '\tSELECT 1',
        nextSelectionStart: 0,
      },
    );
  });

  it('retorna changed: false quando já está na coluna 0', () => {
    expect(outdentSqlLines('SELECT 1', 3, 3, 2)).toMatchObject({
      changed: false,
      nextSql: 'SELECT 1',
      nextSelectionStart: 3,
    });
  });

  it('preserva CRLF e ajusta cursor corretamente no início da linha', () => {
    const sql = '  a\r\n  b';
    const result = outdentSqlLines(sql, 1, 8, 2);
    expect(result.changed).toBe(true);
    expect(result.nextSql).toBe('a\r\nb');
    expect(result.nextSelectionStart).toBe(0);
    expect(result.nextSelectionEnd).toBe(4);
  });
});

describe('computeSmartIndentBackspace', () => {
  it('recua para o nível anterior de indentStep quando há apenas espaços antes do cursor', () => {
    expect(computeSmartIndentBackspace('    SELECT 1', 4, 4, 2)).toMatchObject({
      changed: true,
      nextSql: '  SELECT 1',
      nextSelectionStart: 2,
      nextSelectionEnd: 2,
    });
    expect(computeSmartIndentBackspace('      SELECT 1', 6, 6, 4)).toMatchObject({
      changed: true,
      nextSql: '    SELECT 1',
      nextSelectionStart: 4,
      nextSelectionEnd: 4,
    });
    expect(computeSmartIndentBackspace('   SELECT 1', 3, 3, 2)).toMatchObject({
      changed: true,
      nextSql: '  SELECT 1',
      nextSelectionStart: 2,
      nextSelectionEnd: 2,
    });
  });

  it('retorna changed: false quando há texto antes do cursor, seleção ativa ou coluna 0', () => {
    expect(computeSmartIndentBackspace('  SELECT 1', 5, 5, 2).changed).toBe(false);
    expect(computeSmartIndentBackspace('    SELECT 1', 2, 4, 2).changed).toBe(false);
    expect(computeSmartIndentBackspace('    SELECT 1', 0, 0, 2).changed).toBe(false);
    expect(computeSmartIndentBackspace('\tSELECT 1', 1, 1, 2).changed).toBe(false);
  });
});
