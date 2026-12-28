import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HISTORY_LIMIT,
  canRedoSqlHistory,
  canUndoSqlHistory,
  createSqlHistoryStack,
  getRedoTooltip,
  getUndoTooltip,
  pushSqlHistoryEntry,
  redoSqlHistory,
  undoSqlHistory,
} from '../src/renderer/utils/sqlEditorHistory';

describe('sqlEditorHistory (REC-031 / IDEIA-042)', () => {
  it('cria pilha inicial com posição de cursor válida e sem histórico pendente', () => {
    const stack = createSqlHistoryStack('SELECT 1', 3, 6, 1000);
    expect(stack.present).toEqual({
      sql: 'SELECT 1',
      selectionStart: 3,
      selectionEnd: 6,
      timestamp: 1000,
    });
    expect(canUndoSqlHistory(stack)).toBe(false);
    expect(canRedoSqlHistory(stack)).toBe(false);
    expect(getUndoTooltip(stack)).toBe('Nada para desfazer (Ctrl+Z)');
    expect(getRedoTooltip(stack)).toBe('Nada para refazer (Ctrl+Y)');
  });

  it('coalesce digitação contínua na mesma palavra dentro da janela temporal e quebra em espaço/nova linha/pausa', () => {
    let stack = createSqlHistoryStack('', 0, 0, 1000);
    stack = pushSqlHistoryEntry(stack, { sql: 's', selectionStart: 1, selectionEnd: 1 }, { kind: 'typing', timestamp: 1100 });
    stack = pushSqlHistoryEntry(stack, { sql: 'se', selectionStart: 2, selectionEnd: 2 }, { kind: 'typing', timestamp: 1200 });
    stack = pushSqlHistoryEntry(stack, { sql: 'sel', selectionStart: 3, selectionEnd: 3 }, { kind: 'typing', timestamp: 1300 });
    expect(stack.past).toHaveLength(1);
    expect(stack.present.sql).toBe('sel');

    // Fronteira de palavra (espaço) abre novo snapshot
    stack = pushSqlHistoryEntry(stack, { sql: 'sel ', selectionStart: 4, selectionEnd: 4 }, { kind: 'typing', timestamp: 1400 });
    expect(stack.past).toHaveLength(2);

    // Pausa acima de 800ms abre novo snapshot
    stack = pushSqlHistoryEntry(stack, { sql: 'sel 1', selectionStart: 5, selectionEnd: 5 }, { kind: 'typing', timestamp: 3000 });
    expect(stack.past).toHaveLength(3);

    // Nova linha abre novo snapshot
    stack = pushSqlHistoryEntry(stack, { sql: 'sel 1\n', selectionStart: 6, selectionEnd: 6 }, { kind: 'typing', timestamp: 3100 });
    expect(stack.past).toHaveLength(4);
  });

  it('registra snapshots atômicos para formatação, autocomplete, indentação e colagem com restauração de seleção', () => {
    let stack = createSqlHistoryStack('select id from users', 20, 20, 1000);
    stack = pushSqlHistoryEntry(
      stack,
      { sql: 'select id, users.name from users', selectionStart: 21, selectionEnd: 21 },
      { kind: 'autocomplete', label: 'sugestão users.name', timestamp: 1050 },
    );
    stack = pushSqlHistoryEntry(
      stack,
      { sql: 'SELECT id, users.name\nFROM users', selectionStart: 32, selectionEnd: 32 },
      { kind: 'format', label: 'formatação', timestamp: 1100 },
    );

    expect(canUndoSqlHistory(stack)).toBe(true);
    expect(getUndoTooltip(stack)).toBe('Desfazer formatação (Ctrl+Z)');

    const undo1 = undoSqlHistory(stack);
    expect(undo1.entry?.sql).toBe('select id, users.name from users');
    expect(undo1.entry?.selectionStart).toBe(21);
    expect(undo1.entry?.selectionEnd).toBe(21);
    expect(getUndoTooltip(undo1.stack)).toBe('Desfazer sugestão users.name (Ctrl+Z)');
    expect(getRedoTooltip(undo1.stack)).toBe('Refazer formatação (Ctrl+Y)');

    const undo2 = undoSqlHistory(undo1.stack);
    expect(undo2.entry?.sql).toBe('select id from users');
    expect(undo2.entry?.selectionStart).toBe(20);
    expect(canUndoSqlHistory(undo2.stack)).toBe(false);

    const redo1 = redoSqlHistory(undo2.stack);
    expect(redo1.entry?.sql).toBe('select id, users.name from users');

    // Nova edição após undo limpa pilha de redo (future)
    const branched = pushSqlHistoryEntry(
      redo1.stack,
      { sql: 'select id from users where ativo = 1', selectionStart: 36, selectionEnd: 36 },
      { kind: 'paste', timestamp: 1500 },
    );
    expect(canRedoSqlHistory(branched)).toBe(false);
    expect(getUndoTooltip(branched)).toBe('Desfazer colagem (Ctrl+Z)');
  });

  it('ignora duplicatas quando o texto SQL não sofre alteração', () => {
    const stack = createSqlHistoryStack('SELECT 1', 2, 2, 1000);
    const same = pushSqlHistoryEntry(
      stack,
      { sql: 'SELECT 1', selectionStart: 5, selectionEnd: 5 },
      { kind: 'format', timestamp: 1100 },
    );
    expect(same).toBe(stack);
    expect(same.past).toHaveLength(0);
  });

  it('respeita o limite seguro de profundidade da pilha por aba', () => {
    let stack = createSqlHistoryStack('0', 1, 1, 1000);
    for (let i = 1; i <= DEFAULT_HISTORY_LIMIT + 30; i += 1) {
      stack = pushSqlHistoryEntry(
        stack,
        { sql: String(i), selectionStart: String(i).length, selectionEnd: String(i).length },
        { kind: 'programmatic', timestamp: 1000 + i * 10 },
      );
    }
    expect(stack.past).toHaveLength(DEFAULT_HISTORY_LIMIT);
    expect(stack.past[0]?.sql).toBe('30');
    expect(stack.present.sql).toBe(String(DEFAULT_HISTORY_LIMIT + 30));
  });
});
