import { describe, expect, it } from 'vitest';
import {
  buildAffectedRowsEstimateSql,
  buildSelectPreviewSql,
  computeEnterIndent,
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

  describe('formatSql — padrões Clássico e South (REC-017)', () => {
    it('suporta preset classic por string ou objeto preservando maiúsculas e linhas compactas', () => {
      const sql =
        'select id, coalesce(apelido, nome), count(*) from usuarios where ativo = 1 and perfil_id in (1, 2, 3) order by nome;';

      const byString = formatSql(sql, 'classic');
      const byObject = formatSql(sql, { style: 'classic' });

      expect(byString).toBe(
        'SELECT id, COALESCE(apelido, nome), COUNT(*)\nFROM usuarios\nWHERE ativo = 1 AND perfil_id IN (1, 2, 3)\nORDER BY nome;',
      );
      expect(byObject).toBe(byString);
    });

    it('aplica padrão south com minúsculas, cláusulas isoladas, vírgula à esquerda e ; em linha própria', () => {
      const sql =
        'SELECT u.Id, u.NomeCompleto, p.Nome AS Perfil FROM UsuariosAtivos u INNER JOIN Perfis p ON p.Id = u.PerfilId AND p.Ativo = 1 WHERE u.Ativo = 1 AND u.Tipo = 2 OR u.Admin = 1 GROUP BY u.Id, u.NomeCompleto, p.Nome HAVING COUNT(*) > 0 ORDER BY u.NomeCompleto DESC LIMIT 50;';

      const formatted = formatSql(sql, 'south');
      expect(formatted).toBe(
        [
          'select',
          '\tu.Id',
          '\t, u.NomeCompleto',
          '\t, p.Nome as Perfil',
          'from',
          '\tUsuariosAtivos u',
          'inner join',
          '\tPerfis p',
          '\ton p.Id = u.PerfilId',
          '\tand p.Ativo = 1',
          'where',
          '\tu.Ativo = 1',
          '\tand u.Tipo = 2',
          '\tor u.Admin = 1',
          'group by',
          '\tu.Id',
          '\t, u.NomeCompleto',
          '\t, p.Nome',
          'having',
          '\tcount( * ) > 0',
          'order by',
          '\tu.NomeCompleto desc',
          'limit 50',
          ';',
        ].join('\n'),
      );
    });

    it('blinda vírgula à esquerda dentro de funções/listas e aplica espaço interno em parênteses preservando ()', () => {
      const sql =
        "select u.id, upper(coalesce(trim(u.nome), 'N/A')) as nome_tratado, now(), count() from usuarios u where u.id in (1, 2, 3) and (u.ativo = 1 or (u.teste = 2))";

      const formatted = formatSql(sql, 'south');
      expect(formatted).toBe(
        [
          'select',
          '\tu.id',
          "\t, upper( coalesce( trim( u.nome ), 'N/A' ) ) as nome_tratado",
          '\t, now()',
          '\t, count()',
          'from',
          '\tusuarios u',
          'where',
          '\tu.id in ( 1, 2, 3 )',
          '\tand ( u.ativo = 1 or ( u.teste = 2 ) )',
        ].join('\n'),
      );
    });

    it('não quebra o and pertencente a expressões between ... and ...', () => {
      const sql =
        "SELECT id, nome FROM pedidos WHERE valor BETWEEN 100 AND 500 AND criado_em NOT BETWEEN '2026-01-01' AND '2026-12-31' AND status = 'PAGO';";

      const formatted = formatSql(sql, 'south');
      expect(formatted).toBe(
        [
          'select',
          '\tid',
          '\t, nome',
          'from',
          '\tpedidos',
          'where',
          '\tvalor between 100 and 500',
          "\tand criado_em not between '2026-01-01' and '2026-12-31'",
          "\tand status = 'PAGO'",
          ';',
        ].join('\n'),
      );
    });

    it('formata UPDATE SET com vírgula à esquerda e SELECT DISTINCT isolado', () => {
      const updateSql =
        "UPDATE usuarios SET nome = 'Ana', ativo = 1, atualizado_em = now() WHERE id = 10;";
      expect(formatSql(updateSql, 'south')).toBe(
        [
          'update usuarios',
          'set',
          "\tnome = 'Ana'",
          '\t, ativo = 1',
          '\t, atualizado_em = now()',
          'where',
          '\tid = 10',
          ';',
        ].join('\n'),
      );

      const distinctSql = 'select distinct u.perfil_id, u.ativo from usuarios u;';
      expect(formatSql(distinctSql, 'south')).toBe(
        ['select distinct', '\tu.perfil_id', '\t, u.ativo', 'from', '\tusuarios u', ';'].join('\n'),
      );
    });

    it('preserva integralmente strings com caracteres especiais e comentários de linha/bloco', () => {
      const sql = [
        '-- Consulta principal de auditoria; não alterar',
        "select u.id -- identificador, chave",
        ", 'SELECT 1, 2; WHERE a AND b -- literal' as texto",
        '/* Bloco SELECT FROM WHERE (1, 2) */',
        "from usuarios u where u.obs = 'it''s (ok), between 1 and 2';",
      ].join('\n');

      const south = formatSql(sql, 'south');
      expect(south).toContain('-- Consulta principal de auditoria; não alterar');
      expect(south).toContain('-- identificador, chave');
      expect(south).toContain("'SELECT 1, 2; WHERE a AND b -- literal'");
      expect(south).toContain('/* Bloco SELECT FROM WHERE (1, 2) */');
      expect(south).toContain("'it''s (ok), between 1 and 2'");

      const classic = formatSql(sql, 'classic');
      expect(classic).toContain("'SELECT 1, 2; WHERE a AND b -- literal'");
      expect(classic).toContain('/* Bloco SELECT FROM WHERE (1, 2) */');
      expect(classic).toContain("'it''s (ok), between 1 and 2'");
    });

    it('preserva nomes de colunas que coincidem com palavras-chave após ponto e é idempotente', () => {
      const sql = 'select u.key, u.order, u.select from tabela u where u.key = -1;';

      const southOnce = formatSql(sql, 'south');
      expect(southOnce).toBe(
        ['select', '\tu.key', '\t, u.order', '\t, u.select', 'from', '\ttabela u', 'where', '\tu.key = -1', ';'].join('\n'),
      );
      expect(formatSql(southOnce, 'south')).toBe(southOnce);

      const classicOnce = formatSql(sql, 'classic');
      expect(classicOnce).toBe('SELECT u.key, u.order, u.select\nFROM tabela u\nWHERE u.key = -1;');
      expect(formatSql(classicOnce, 'classic')).toBe(classicOnce);
    });

    it('aceita sobrescritas granulares no contrato de opções para evolução futura', () => {
      const sql = 'select id, nome from clientes where ativo = 1 and tipo = 2;';
      const custom = formatSql(sql, {
        style: 'south',
        keywordCase: 'upper',
        indentStyle: 'spaces',
        indentSize: 2,
      });

      expect(custom).toBe(
        ['SELECT', '  id', '  , nome', 'FROM', '  clientes', 'WHERE', '  ativo = 1', '  AND tipo = 2', ';'].join('\n'),
      );
    });
  });

  describe('detectDestructiveSql e buildAffectedRowsEstimateSql (REC-015)', () => {
    it('detecta UPDATE e DELETE sem WHERE inclusive com identificadores citados e schema', () => {
      const del = detectDestructiveSql('DELETE FROM "public"."usuarios";');
      expect(del.isDestructive).toBe(true);
      expect(del.severity).toBe('critical');
      expect(del.findings[0]?.kind).toBe('delete_without_where');
      expect(del.findings[0]?.targetTable).toBe('"public"."usuarios"');

      const upd = detectDestructiveSql('UPDATE [dbo].[pedidos] SET ativo = 0');
      expect(upd.isDestructive).toBe(true);
      expect(upd.severity).toBe('high');
      expect(upd.findings[0]?.kind).toBe('update_without_where');
      expect(upd.findings[0]?.targetTable).toBe('[dbo].[pedidos]');
    });

    it('detecta cláusulas WHERE tautológicas sem gerar falso positivo em filtros reais', () => {
      const tautologicalCases = [
        'DELETE FROM usuarios WHERE 1 = 1',
        'DELETE FROM usuarios WHERE true',
        'UPDATE usuarios SET ativo = 0 WHERE 1',
        "DELETE FROM usuarios WHERE 'a' = 'a'",
        'UPDATE usuarios SET ativo = 0 WHERE (1 = 1)',
        "DELETE FROM usuarios WHERE status = 'INATIVO' OR 1 = 1",
        'DELETE FROM usuarios WHERE NOT false',
        'UPDATE usuarios SET ativo = 0 WHERE NOT (1 = 0)',
        'DELETE FROM usuarios WHERE 1 <> 2',
        'DELETE FROM usuarios WHERE 1 = 1 AND true',
        "DELETE FROM usuarios WHERE 'x' IS NOT NULL",
        'DELETE FROM usuarios WHERE NULL IS NULL',
      ];

      for (const sql of tautologicalCases) {
        const res = detectDestructiveSql(sql);
        expect(res.isDestructive, `Esperava detecção para: ${sql}`).toBe(true);
        expect(res.findings[0]?.kind).toMatch(/tautological_where$/);
      }

      const safeCases = [
        'DELETE FROM usuarios WHERE id = 10',
        'DELETE FROM usuarios WHERE 1 = 1 AND id = 10',
        'UPDATE usuarios SET ativo = 0 WHERE (1 = 1 AND empresa_id = 4)',
        'DELETE FROM usuarios WHERE 1 = 1 AND 1 = 0',
        'DELETE FROM usuarios WHERE 0',
        'UPDATE usuarios SET ativo = 0 WHERE false',
        "SELECT 'DELETE FROM usuarios; DROP TABLE clientes;' AS texto",
        '-- DELETE FROM usuarios\n/* UPDATE usuarios SET ativo = 0 */\nSELECT 1',
      ];

      for (const sql of safeCases) {
        const res = detectDestructiveSql(sql);
        expect(res.isDestructive, `Não esperava detecção para: ${sql}`).toBe(false);
        expect(res.findings).toHaveLength(0);
      }
    });

    it('ignora comentários intercalados tentando mascarar ausência de WHERE', () => {
      const maskedDelete = detectDestructiveSql('DELETE FROM usuarios -- WHERE id = 1');
      expect(maskedDelete.isDestructive).toBe(true);
      expect(maskedDelete.findings[0]?.kind).toBe('delete_without_where');

      const blockCommentUpdate = detectDestructiveSql(
        '/* ok */ UPDATE /* coment */ usuarios SET ativo = 0 /* WHERE id = 5 */',
      );
      expect(blockCommentUpdate.isDestructive).toBe(true);
      expect(blockCommentUpdate.findings[0]?.kind).toBe('update_without_where');
    });

    it('detecta comandos destrutivos precedidos por WITH (CTEs) e CTEs graváveis', () => {
      const withDeleteNoWhere = detectDestructiveSql(
        'WITH alvo AS (SELECT id FROM logs WHERE antigo = 1) DELETE FROM logs',
      );
      expect(withDeleteNoWhere.isDestructive).toBe(true);
      expect(withDeleteNoWhere.findings[0]?.hasCte).toBe(true);
      expect(withDeleteNoWhere.findings[0]?.kind).toBe('delete_without_where');

      const withRecursiveTautological = detectDestructiveSql(
        'WITH RECURSIVE tree(id) AS (SELECT 1 UNION ALL SELECT id + 1 FROM tree WHERE id < 5) UPDATE contas SET ativa = 0 WHERE 1 = 1',
      );
      expect(withRecursiveTautological.isDestructive).toBe(true);
      expect(withRecursiveTautological.findings[0]?.hasCte).toBe(true);
      expect(withRecursiveTautological.findings[0]?.kind).toBe('update_tautological_where');

      const writableCte = detectDestructiveSql(
        'WITH removidos AS (DELETE FROM sessoes RETURNING id) SELECT * FROM removidos',
      );
      expect(writableCte.isDestructive).toBe(true);
      expect(writableCte.findings[0]?.kind).toBe('delete_without_where');

      const safeWithDelete = detectDestructiveSql(
        'WITH alvo AS (SELECT id FROM logs WHERE criado_em < \'2024-01-01\') DELETE FROM logs WHERE id IN (SELECT id FROM alvo)',
      );
      expect(safeWithDelete.isDestructive).toBe(false);
    });

    it('analisa todas as instruções quando há múltiplos comandos no mesmo bloco', () => {
      const script = [
        "SELECT 'ok; aqui' FROM dual;",
        'UPDATE clientes SET ativo = 0;',
        'DELETE FROM pedidos WHERE true;',
        'DROP VIEW vw_antiga;',
      ].join('\n');

      const res = detectDestructiveSql(script);
      expect(res.isDestructive).toBe(true);
      expect(res.totalStatements).toBe(4);
      expect(res.severity).toBe('critical');
      expect(res.findings).toHaveLength(3);
      expect(res.findings.map((f) => f.kind)).toEqual([
        'update_without_where',
        'delete_tautological_where',
        'drop',
      ]);
      expect(res.findings.map((f) => f.statementIndex)).toEqual([2, 3, 4]);
    });

    it('gera consulta segura SELECT COUNT(*) para prévia de linhas afetadas e rejeita sintaxes complexas', () => {
      expect(buildAffectedRowsEstimateSql('DELETE FROM usuarios')).toEqual({
        ok: true,
        targetTable: 'usuarios',
        sql: 'SELECT COUNT(*) AS total_estimado FROM usuarios',
      });

      expect(buildAffectedRowsEstimateSql('DELETE FROM "public"."usuarios" WHERE 1 = 1')).toEqual({
        ok: true,
        targetTable: '"public"."usuarios"',
        sql: 'SELECT COUNT(*) AS total_estimado FROM "public"."usuarios" WHERE 1 = 1',
      });

      expect(buildAffectedRowsEstimateSql('UPDATE [dbo].[pedidos] SET ativo = 0')).toEqual({
        ok: true,
        targetTable: '[dbo].[pedidos]',
        sql: 'SELECT COUNT(*) AS total_estimado FROM [dbo].[pedidos]',
      });

      expect(buildAffectedRowsEstimateSql('UPDATE usuarios u SET ativo = 0 WHERE true')).toEqual({
        ok: true,
        targetTable: 'usuarios',
        sql: 'SELECT COUNT(*) AS total_estimado FROM usuarios u WHERE true',
      });

      expect(
        buildAffectedRowsEstimateSql('WITH c AS (SELECT 1) DELETE FROM usuarios').ok,
      ).toBe(false);
      expect(
        buildAffectedRowsEstimateSql('UPDATE a SET x = 1 FROM b WHERE a.id = b.id').ok,
      ).toBe(false);
      expect(
        buildAffectedRowsEstimateSql('DELETE u FROM usuarios u JOIN perfis p ON p.id = u.perfil_id').ok,
      ).toBe(false);
      expect(buildAffectedRowsEstimateSql('DELETE FROM usuarios LIMIT 10').ok).toBe(false);
      expect(buildAffectedRowsEstimateSql('DROP TABLE usuarios').ok).toBe(false);
      expect(
        buildAffectedRowsEstimateSql('DELETE FROM a; DELETE FROM b;').ok,
      ).toBe(false);
    });
  });

  describe('computeEnterIndent (REC-023)', () => {
    it('mantém a indentação da linha superior (espaços ou tabs) quando não termina com ponto e vírgula', () => {
      expect(computeEnterIndent('    and u.ativo = 1')).toBe('    ');
      expect(computeEnterIndent('\t\twhere u.id > 0')).toBe('\t\t');
      expect(computeEnterIndent('  \tselect u.id')).toBe('  \t');
    });

    it('retorna coluna 0 quando a linha termina com ponto e vírgula (ignorando espaços finais)', () => {
      expect(computeEnterIndent('    limit 100;')).toBe('');
      expect(computeEnterIndent('    limit 100;   ')).toBe('');
      expect(computeEnterIndent('\torder by id;\t  ')).toBe('');
    });

    it('retorna coluna 0 quando a linha superior não possui indentação (com ou sem ;)', () => {
      expect(computeEnterIndent('select * from usuarios')).toBe('');
      expect(computeEnterIndent('select * from usuarios;')).toBe('');
      expect(computeEnterIndent('')).toBe('');
    });
  });
});
