import { describe, expect, it } from 'vitest';
import {
  applySqlLineAction,
  deleteSqlLines,
  detectSqlLineActionShortcut,
  duplicateSqlLines,
  moveSqlLines,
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
