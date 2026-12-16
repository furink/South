import { describe, expect, it } from 'vitest';
import {
  buildSelectPreviewSql,
  detectDestructiveSql,
  extractStatementAtCursor,
  formatSql,
  getAutocompleteSuggestions,
  tokenizeSql,
} from '../src/renderer/utils/sqlTools';

describe('sqlTools', () => {
  it('tokeniza palavras-chave, strings, números e comentários', () => {
    const tokens = tokenizeSql("SELECT 42, 'ok' -- nota");
    expect(tokens.some((t) => t.type === 'keyword' && t.value === 'SELECT')).toBe(true);
    expect(tokens.some((t) => t.type === 'number' && t.value === '42')).toBe(true);
    expect(tokens.some((t) => t.type === 'string' && t.value === "'ok'")).toBe(true);
    expect(tokens.some((t) => t.type === 'comment' && t.value === '-- nota')).toBe(true);
  });

  it('formata consultas SQL preservando literais em string', () => {
    const formatted = formatSql("select id, nome from usuarios where nome = 'select from' order by id");
    expect(formatted).toBe("SELECT id, nome\nFROM usuarios\nWHERE nome = 'select from'\nORDER BY id");
  });

  it('detecta comandos destrutivos sem WHERE e DROP/TRUNCATE ignorando comentários', () => {
    expect(detectDestructiveSql('SELECT * FROM usuarios').isDestructive).toBe(false);
    expect(detectDestructiveSql('DELETE FROM usuarios WHERE id = 10').isDestructive).toBe(false);
    expect(detectDestructiveSql('-- DELETE FROM usuarios\nSELECT 1').isDestructive).toBe(false);

    expect(detectDestructiveSql('DELETE FROM usuarios').isDestructive).toBe(true);
    expect(detectDestructiveSql('UPDATE usuarios SET ativo = 0').isDestructive).toBe(true);
    expect(detectDestructiveSql('TRUNCATE TABLE logs').isDestructive).toBe(true);
    expect(detectDestructiveSql('DROP TABLE clientes').isDestructive).toBe(true);
  });

  it('retorna sugestões contextuais ordenadas e monta preview por dialeto', () => {
    const suggestions = getAutocompleteSuggestions('SELECT * FROM cli', 17, [
      { label: 'clientes', kind: 'table', detail: 'dbo' },
      { label: 'cliente_id', kind: 'column', detail: 'int' },
    ]);
    expect(suggestions[0]?.label).toBe('clientes');

    expect(buildSelectPreviewSql('mssql', 'SA1010', 'dbo', 100)).toBe(
      'SELECT TOP 100 *\nFROM [dbo].[SA1010];',
    );
    expect(buildSelectPreviewSql('postgresql', 'users', 'public', 100)).toBe(
      'SELECT *\nFROM "public"."users"\nLIMIT 100;',
    );
    expect(buildSelectPreviewSql('mysql', 'users', 'portal', 100)).toBe(
      'SELECT *\nFROM `portal`.`users`\nLIMIT 100;',
    );
  });

  it('extrai somente a instrução SQL sob o cursor respeitando strings e comentários', () => {
    const script =
      "SELECT 'a;b' FROM t1;\n-- comentário; ignorado\nSELECT COUNT(1) FROM t2;\nSELECT 3;";

    // Cursor dentro da 1ª instrução
    expect(extractStatementAtCursor(script, 10)).toBe("SELECT 'a;b' FROM t1");
    // Cursor dentro da 2ª instrução
    const secondStart = script.indexOf('SELECT COUNT');
    expect(extractStatementAtCursor(script, secondStart + 5)).toBe(
      '-- comentário; ignorado\nSELECT COUNT(1) FROM t2',
    );
    // Cursor logo após ';' final retorna a instrução anterior mais próxima
    expect(extractStatementAtCursor('SELECT 1;\n\n', 11)).toBe('SELECT 1');
  });
});
