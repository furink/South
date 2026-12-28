import { describe, expect, it } from 'vitest';
import {
  isBlockCommentShortcut,
  isLineCommentShortcut,
  toggleSqlBlockComment,
  toggleSqlLineComment,
} from '../src/renderer/utils/sqlCommentToggle';
import {
  createSqlHistoryStack,
  getRedoTooltip,
  getUndoTooltip,
  pushSqlHistoryEntry,
  redoSqlHistory,
  undoSqlHistory,
} from '../src/renderer/utils/sqlEditorHistory';

describe('sqlCommentToggle (REC-033 / IDEIA-049)', () => {
  describe('detecção de atalhos (incluindo ABNT2)', () => {
    it('reconhece Ctrl+/, Cmd+/, Slash, NumpadDivide e fallback Ctrl+; para comentário de linha', () => {
      const base = { ctrlKey: true, metaKey: false, altKey: false, shiftKey: false };
      expect(isLineCommentShortcut({ ...base, key: '/', code: 'IntlRo' })).toBe(true);
      expect(isLineCommentShortcut({ ...base, key: ';', code: 'Slash' })).toBe(true);
      expect(isLineCommentShortcut({ ...base, key: '/', code: 'NumpadDivide' })).toBe(true);
      expect(isLineCommentShortcut({ ...base, key: ';', code: 'Semicolon' })).toBe(true);
      expect(isLineCommentShortcut({ ctrlKey: false, metaKey: true, altKey: false, shiftKey: false, key: '/', code: 'Slash' })).toBe(true);

      // Rejeita combinações inválidas
      expect(isLineCommentShortcut({ ...base, shiftKey: true, key: '/', code: 'Slash' })).toBe(false);
      expect(isLineCommentShortcut({ ...base, altKey: true, key: '/', code: 'Slash' })).toBe(false);
      expect(isLineCommentShortcut({ ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, key: '/', code: 'Slash' })).toBe(false);
    });

    it('reconhece Ctrl+Shift+/ e Cmd+Shift+/ para comentário de bloco', () => {
      const base = { ctrlKey: true, metaKey: false, altKey: false, shiftKey: true };
      expect(isBlockCommentShortcut({ ...base, key: '?', code: 'Slash' })).toBe(true);
      expect(isBlockCommentShortcut({ ...base, key: '/', code: 'NumpadDivide' })).toBe(true);
      expect(isBlockCommentShortcut({ ctrlKey: false, metaKey: true, altKey: false, shiftKey: true, key: '?', code: 'IntlRo' })).toBe(true);
      expect(isBlockCommentShortcut({ ...base, shiftKey: false, key: '/', code: 'Slash' })).toBe(false);
      expect(isBlockCommentShortcut({ ...base, altKey: true, key: '?', code: 'Slash' })).toBe(false);
      expect(isBlockCommentShortcut({ ...base, key: ';', code: 'Semicolon' })).toBe(false);
    });
  });

  describe('comentário de linha (toggleSqlLineComment)', () => {
    it('comenta e descomenta linha única sem seleção mantendo o cursor alinhado', () => {
      const sql = 'select * from usuarios;';
      const commented = toggleSqlLineComment(sql, 7, 7);
      expect(commented.changed).toBe(true);
      expect(commented.mode).toBe('comment');
      expect(commented.nextSql).toBe('-- select * from usuarios;');
      expect(commented.nextSelectionStart).toBe(10);
      expect(commented.nextSelectionEnd).toBe(10);

      const uncommented = toggleSqlLineComment(
        commented.nextSql,
        commented.nextSelectionStart,
        commented.nextSelectionEnd,
      );
      expect(uncommented.changed).toBe(true);
      expect(uncommented.mode).toBe('uncomment');
      expect(uncommented.nextSql).toBe(sql);
      expect(uncommented.nextSelectionStart).toBe(7);
      expect(uncommented.nextSelectionEnd).toBe(7);
    });

    it('comenta bloco multi-linha pulando linhas vazias e preservando seleção', () => {
      const sql = 'update ordens_de_servico\nset status = 2\n\nwhere id = 10;';
      const commented = toggleSqlLineComment(sql, 0, sql.length);

      expect(commented.mode).toBe('comment');
      expect(commented.nextSql).toBe(
        '-- update ordens_de_servico\n-- set status = 2\n\n-- where id = 10;',
      );

      const uncommented = toggleSqlLineComment(
        commented.nextSql,
        commented.nextSelectionStart,
        commented.nextSelectionEnd,
      );
      expect(uncommented.mode).toBe('uncomment');
      expect(uncommented.nextSql).toBe(sql);
      expect(uncommented.nextSelectionStart).toBe(0);
      expect(uncommented.nextSelectionEnd).toBe(sql.length);
    });

    it('alinha -- na menor indentação comum e ignora linhas contendo apenas espaços', () => {
      const sql = '  select\n    id\n   \n    , nome\n  from usuarios;';
      const commented = toggleSqlLineComment(sql, 0, sql.length);

      expect(commented.nextSql).toBe(
        '  -- select\n  --   id\n   \n  --   , nome\n  -- from usuarios;',
      );

      const uncommented = toggleSqlLineComment(
        commented.nextSql,
        commented.nextSelectionStart,
        commented.nextSelectionEnd,
      );
      expect(uncommented.nextSql).toBe(sql);
    });

    it('trata indentação mista de tabs e espaços sem quebrar alinhamento', () => {
      const sql = '  select a\n\tfrom t';
      const commented = toggleSqlLineComment(sql, 0, sql.length);
      expect(commented.nextSql).toBe('--   select a\n-- \tfrom t');

      const tabSql = '\tselect a\n\t\tfrom t';
      const tabCommented = toggleSqlLineComment(tabSql, 0, tabSql.length);
      expect(tabCommented.nextSql).toBe('\t-- select a\n\t-- \tfrom t');
    });

    it('comenta todas as linhas não vazias quando apenas parte delas já está comentada', () => {
      const sql = '-- select a\nselect b';
      const result = toggleSqlLineComment(sql, 0, sql.length);
      expect(result.mode).toBe('comment');
      expect(result.nextSql).toBe('-- -- select a\n-- select b');
    });

    it('remove tanto "-- " quanto "--" sem espaço ao descomentar', () => {
      const sql = '--select a\n  -- from t';
      const result = toggleSqlLineComment(sql, 0, sql.length);
      expect(result.mode).toBe('uncomment');
      expect(result.nextSql).toBe('select a\n  from t');
    });

    it('não inclui a linha seguinte quando a seleção termina exatamente após quebra de linha', () => {
      const sql = 'select 1\nselect 2\nselect 3';
      const endOfLine1 = sql.indexOf('\n') + 1;
      const result = toggleSqlLineComment(sql, 0, endOfLine1);
      expect(result.nextSql).toBe('-- select 1\nselect 2\nselect 3');
      expect(result.nextSql.slice(result.nextSelectionStart, result.nextSelectionEnd)).toBe(
        '-- select 1\n',
      );
    });

    it('preserva quebras de linha CRLF e ignora blocos exclusivamente vazios', () => {
      const crlfSql = 'select 1\r\nselect 2';
      const res = toggleSqlLineComment(crlfSql, 0, crlfSql.length);
      expect(res.nextSql).toBe('-- select 1\r\n-- select 2');

      const empty = toggleSqlLineComment('   \n\t', 0, 5);
      expect(empty.changed).toBe(false);
      expect(empty.mode).toBe('none');
    });
  });

  describe('comentário de bloco inline (toggleSqlBlockComment)', () => {
    it('envolve e desfaz comentário de bloco /* ... */ na seleção inline', () => {
      const sql = 'select id, nome from usuarios where ativo = 1 and perfil_id = 2;';
      const target = 'and perfil_id = 2';
      const start = sql.indexOf(target);
      const end = start + target.length;

      const wrapped = toggleSqlBlockComment(sql, start, end);
      expect(wrapped.mode).toBe('comment');
      expect(wrapped.nextSql).toBe(
        'select id, nome from usuarios where ativo = 1 /* and perfil_id = 2 */;',
      );

      const unwrapped = toggleSqlBlockComment(
        wrapped.nextSql,
        wrapped.nextSelectionStart,
        wrapped.nextSelectionEnd,
      );
      expect(unwrapped.mode).toBe('uncomment');
      expect(unwrapped.nextSql).toBe(sql);
      expect(unwrapped.nextSql.slice(unwrapped.nextSelectionStart, unwrapped.nextSelectionEnd)).toBe(
        target,
      );
    });

    it('remove comentário de bloco imediatamente ao redor da seleção ou sem espaços internos', () => {
      const sqlSpaced = 'select /* a, b */ from t';
      const startS = sqlSpaced.indexOf('a, b');
      const unwrappedSpaced = toggleSqlBlockComment(sqlSpaced, startS, startS + 4);
      expect(unwrappedSpaced.nextSql).toBe('select a, b from t');

      const sqlTight = 'select /*a, b*/ from t';
      const startT = sqlTight.indexOf('/*a, b*/');
      const unwrappedTight = toggleSqlBlockComment(sqlTight, startT, startT + 8);
      expect(unwrappedTight.nextSql).toBe('select a, b from t');
    });

    it('insere /*  */ com cursor no centro quando não há seleção e remove ao repetir', () => {
      const sql = 'select 1 ';
      const inserted = toggleSqlBlockComment(sql, 9, 9);
      expect(inserted.nextSql).toBe('select 1 /*  */');
      expect(inserted.nextSelectionStart).toBe(12);

      const removed = toggleSqlBlockComment(
        inserted.nextSql,
        inserted.nextSelectionStart,
        inserted.nextSelectionEnd,
      );
      expect(removed.nextSql).toBe(sql);
    });
  });

  describe('integração atômica com histórico Undo/Redo (REC-031)', () => {
    it('registra alternância de comentário como único passo atômico no Ctrl+Z / Ctrl+Y', () => {
      const initialSql = 'select id\nfrom usuarios;';
      let stack = createSqlHistoryStack(initialSql, 0, initialSql.length, 100);

      const res = toggleSqlLineComment(initialSql, 0, initialSql.length);
      stack = pushSqlHistoryEntry(
        stack,
        {
          sql: res.nextSql,
          selectionStart: res.nextSelectionStart,
          selectionEnd: res.nextSelectionEnd,
          timestamp: 150,
        },
        { kind: 'comment' },
      );

      expect(getUndoTooltip(stack)).toBe('Desfazer comentário (Ctrl+Z)');

      const undone = undoSqlHistory(stack);
      expect(undone.entry?.sql).toBe(initialSql);
      expect(getRedoTooltip(undone.stack)).toBe('Refazer comentário (Ctrl+Y)');

      const redone = redoSqlHistory(undone.stack);
      expect(redone.entry?.sql).toBe(res.nextSql);
    });
  });
});
