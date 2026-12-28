import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SYSTEM_SETTINGS,
  sanitizeSettings,
} from '../src/renderer/stores/useSettingsStore';
import { computeAutoCloseAction } from '../src/renderer/utils/sqlAutoClose';
import {
  createSqlHistoryStack,
  pushSqlHistoryEntry,
  undoSqlHistory,
} from '../src/renderer/utils/sqlEditorHistory';

describe('sqlAutoClose (REC-034 / IDEIA-050)', () => {
  describe('sincronização com padrão de formatação (South vs Clássico)', () => {
    it('insere agrupadores com espaço interno no modo South', () => {
      for (const [open, expected] of [
        ['(', '(  )'],
        ['[', '[  ]'],
        ['{', '{  }'],
      ] as const) {
        const res = computeAutoCloseAction({
          sql: 'in ',
          selectionStart: 3,
          selectionEnd: 3,
          key: open,
          formatterStyle: 'south',
          engine: 'postgresql',
        });
        expect(res?.nextSql).toBe(`in ${expected}`);
        expect(res?.nextSelectionStart).toBe(5);
        expect(res?.nextSelectionEnd).toBe(5);
      }
    });

    it('insere agrupadores compactos sem espaço interno no modo Clássico', () => {
      for (const [open, expected] of [
        ['(', '()'],
        ['[', '[]'],
        ['{', '{}'],
      ] as const) {
        const res = computeAutoCloseAction({
          sql: 'IN ',
          selectionStart: 3,
          selectionEnd: 3,
          key: open,
          formatterStyle: 'classic',
          engine: 'postgresql',
        });
        expect(res?.nextSql).toBe(`IN ${expected}`);
        expect(res?.nextSelectionStart).toBe(4);
        expect(res?.nextSelectionEnd).toBe(4);
      }
    });
  });

  describe('aspas e crase condicional ao dialeto', () => {
    it('fecha aspas simples e duplas sem espaço em todos os motores', () => {
      for (const engine of ['postgresql', 'mysql', 'mssql'] as const) {
        const single = computeAutoCloseAction({
          sql: 'where nome = ',
          selectionStart: 13,
          selectionEnd: 13,
          key: "'",
          formatterStyle: 'south',
          engine,
        });
        expect(single?.nextSql).toBe("where nome = ''");
        expect(single?.nextSelectionStart).toBe(14);

        const dbl = computeAutoCloseAction({
          sql: 'select ',
          selectionStart: 7,
          selectionEnd: 7,
          key: '"',
          formatterStyle: 'classic',
          engine,
        });
        expect(dbl?.nextSql).toBe('select ""');
        expect(dbl?.nextSelectionStart).toBe(8);
      }
    });

    it('fecha crase automaticamente apenas em MySQL/MariaDB', () => {
      const mysqlRes = computeAutoCloseAction({
        sql: 'select ',
        selectionStart: 7,
        selectionEnd: 7,
        key: '`',
        formatterStyle: 'classic',
        engine: 'mysql',
      });
      expect(mysqlRes?.nextSql).toBe('select ``');
      expect(mysqlRes?.nextSelectionStart).toBe(8);

      const pgRes = computeAutoCloseAction({
        sql: 'select ',
        selectionStart: 7,
        selectionEnd: 7,
        key: '`',
        formatterStyle: 'classic',
        engine: 'postgresql',
      });
      expect(pgRes).toBeNull();

      const mssqlRes = computeAutoCloseAction({
        sql: 'select ',
        selectionStart: 7,
        selectionEnd: 7,
        key: '`',
        formatterStyle: 'classic',
        engine: 'mssql',
      });
      expect(mssqlRes).toBeNull();
    });
  });

  describe('Enter inteligente dentro de agrupadores vazios', () => {
    it('expande ( | ) no modo South em 3 linhas preservando indentação contextual', () => {
      const sql = '  and id in (  )';
      const res = computeAutoCloseAction({
        sql,
        selectionStart: 14,
        selectionEnd: 14,
        key: 'Enter',
        formatterStyle: 'south',
        autoIndentContextual: true,
      });
      expect(res?.nextSql).toBe('  and id in (\n    \n  )');
      expect(res?.nextSelectionStart).toBe(18);
      expect(res?.kind).toBe('indent');
    });

    it('expande (|), [|], {|} no modo Clássico em 3 linhas', () => {
      const res = computeAutoCloseAction({
        sql: 'WHERE id IN ()',
        selectionStart: 13,
        selectionEnd: 13,
        key: 'Enter',
        formatterStyle: 'classic',
        autoIndentContextual: true,
      });
      expect(res?.nextSql).toBe('WHERE id IN (\n  \n)');
      expect(res?.nextSelectionStart).toBe(16);
    });

    it('respeita autoIndentContextual desativado sem herdar indentação da linha', () => {
      const res = computeAutoCloseAction({
        sql: '    and id in (  )',
        selectionStart: 16,
        selectionEnd: 16,
        key: 'Enter',
        formatterStyle: 'south',
        autoIndentContextual: false,
      });
      expect(res?.nextSql).toBe('    and id in (\n  \n)');
    });
  });

  describe('envolvimento de seleção (wrap selection)', () => {
    it('envolve seleção com espaços internos no modo South e sem espaços no Clássico', () => {
      const south = computeAutoCloseAction({
        sql: 'select a, b from t',
        selectionStart: 7,
        selectionEnd: 11,
        key: '(',
        formatterStyle: 'south',
      });
      expect(south?.nextSql).toBe('select ( a, b ) from t');
      expect(south?.nextSql.slice(south.nextSelectionStart, south.nextSelectionEnd)).toBe('a, b');

      const classic = computeAutoCloseAction({
        sql: 'select a, b from t',
        selectionStart: 7,
        selectionEnd: 11,
        key: '(',
        formatterStyle: 'classic',
      });
      expect(classic?.nextSql).toBe('select (a, b) from t');
      expect(classic?.nextSql.slice(classic.nextSelectionStart, classic.nextSelectionEnd)).toBe(
        'a, b',
      );
    });

    it('envolve seleção com aspas sem espaço interno em ambos os modos', () => {
      const res = computeAutoCloseAction({
        sql: 'where nome = joao',
        selectionStart: 13,
        selectionEnd: 17,
        key: "'",
        formatterStyle: 'south',
      });
      expect(res?.nextSql).toBe("where nome = 'joao'");
      expect(res?.nextSql.slice(res.nextSelectionStart, res.nextSelectionEnd)).toBe('joao');
    });
  });

  describe('overtype consciente de espaço', () => {
    it('pula espaço interno e fechamento no modo South', () => {
      const sql = "( 'valor'  )";
      // Cursor após 'valor' e primeiro espaço, antes de " )"
      const res = computeAutoCloseAction({
        sql,
        selectionStart: 10,
        selectionEnd: 10,
        key: ')',
        formatterStyle: 'south',
      });
      expect(res?.isCursorMoveOnly).toBe(true);
      expect(res?.nextSelectionStart).toBe(12);
    });

    it('pula fechamento direto em parênteses, colchetes, chaves, aspas e crase', () => {
      expect(
        computeAutoCloseAction({
          sql: '()',
          selectionStart: 1,
          selectionEnd: 1,
          key: ')',
          formatterStyle: 'classic',
        })?.nextSelectionStart,
      ).toBe(2);

      expect(
        computeAutoCloseAction({
          sql: "'abc'",
          selectionStart: 4,
          selectionEnd: 4,
          key: "'",
          formatterStyle: 'classic',
        })?.nextSelectionStart,
      ).toBe(5);

      expect(
        computeAutoCloseAction({
          sql: '`col`',
          selectionStart: 4,
          selectionEnd: 4,
          key: '`',
          formatterStyle: 'classic',
          engine: 'mysql',
        })?.nextSelectionStart,
      ).toBe(5);
    });

    it('não pula aspa de abertura de outro literal nem dentro de comentário', () => {
      expect(
        computeAutoCloseAction({
          sql: "select 'a' + 'b'",
          selectionStart: 13,
          selectionEnd: 13,
          key: "'",
          formatterStyle: 'classic',
        })?.isCursorMoveOnly,
      ).toBeUndefined();

      expect(
        computeAutoCloseAction({
          sql: "-- 'comentario'",
          selectionStart: 14,
          selectionEnd: 14,
          key: "'",
          formatterStyle: 'classic',
        }),
      ).toBeNull();
    });
  });

  describe('remoção pareada com Backspace e atomicidade', () => {
    it('remove pares vazios em modos South e Clássico em um único passo', () => {
      const cases = [
        { sql: "''", pos: 1, engine: 'postgresql' as const },
        { sql: '""', pos: 1, engine: 'postgresql' as const },
        { sql: '``', pos: 1, engine: 'mysql' as const },
        { sql: '()', pos: 1, engine: 'postgresql' as const },
        { sql: '[]', pos: 1, engine: 'mssql' as const },
        { sql: '{}', pos: 1, engine: 'postgresql' as const },
        { sql: '(  )', pos: 2, engine: 'postgresql' as const },
        { sql: '[  ]', pos: 2, engine: 'mssql' as const },
        { sql: '{  }', pos: 2, engine: 'postgresql' as const },
      ];

      for (const c of cases) {
        const res = computeAutoCloseAction({
          sql: c.sql,
          selectionStart: c.pos,
          selectionEnd: c.pos,
          key: 'Backspace',
          formatterStyle: 'south',
          engine: c.engine,
        });
        expect(res?.nextSql).toBe('');
        expect(res?.nextSelectionStart).toBe(0);
      }
    });

    it('registra inserção e remoção pareada como passos atômicos no histórico', () => {
      let stack = createSqlHistoryStack('in ', 3, 3, 100);
      const inserted = computeAutoCloseAction({
        sql: 'in ',
        selectionStart: 3,
        selectionEnd: 3,
        key: '(',
        formatterStyle: 'south',
      });
      expect(inserted).not.toBeNull();

      stack = pushSqlHistoryEntry(
        stack,
        {
          sql: inserted!.nextSql,
          selectionStart: inserted!.nextSelectionStart,
          selectionEnd: inserted!.nextSelectionEnd,
          timestamp: 120,
        },
        { kind: inserted!.kind, label: inserted!.label },
      );

      const undone = undoSqlHistory(stack);
      expect(undone.entry?.sql).toBe('in ');
    });
  });

  describe('proteções de borda e configuração padrão', () => {
    it('não realiza auto-close dentro de strings, comentários ou antes de alfanumérico', () => {
      // Antes de alfanumérico
      expect(
        computeAutoCloseAction({
          sql: 'select nome',
          selectionStart: 7,
          selectionEnd: 7,
          key: '(',
          formatterStyle: 'classic',
        }),
      ).toBeNull();

      // Dentro de string literal
      expect(
        computeAutoCloseAction({
          sql: "select 'ola mundo'",
          selectionStart: 12,
          selectionEnd: 12,
          key: '(',
          formatterStyle: 'south',
        }),
      ).toBeNull();

      // Dentro de comentário de linha
      expect(
        computeAutoCloseAction({
          sql: '-- nota teste',
          selectionStart: 10,
          selectionEnd: 10,
          key: "'",
          formatterStyle: 'classic',
        }),
      ).toBeNull();

      // Dentro de comentário de bloco
      expect(
        computeAutoCloseAction({
          sql: '/* nota */',
          selectionStart: 5,
          selectionEnd: 5,
          key: '[',
          formatterStyle: 'south',
        }),
      ).toBeNull();
    });

    it('mantém autoCloseEnabled ativado por padrão e sanitiza valores inválidos', () => {
      expect(DEFAULT_SYSTEM_SETTINGS.editor.autoCloseEnabled).toBe(true);
      expect(sanitizeSettings({ editor: { autoCloseEnabled: false } }).editor.autoCloseEnabled).toBe(
        false,
      );
      expect(
        sanitizeSettings({ editor: { autoCloseEnabled: 'invalid' } }).editor.autoCloseEnabled,
      ).toBe(true);
    });
  });
});
