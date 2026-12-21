import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  analyzeSqlAtCursor,
  analyzeSqlStatements,
  applyCursorOccurrenceHighlight,
  buildAffectedRowsEstimateSql,
  buildSelectPreviewSql,
  buildTableColumnsCacheKey,
  collectUndeclaredAliases,
  computeAutocompleteInsertion,
  computeEnterIndent,
  detectDestructiveSql,
  extractAliasesFromTables,
  extractStatementAtCursor,
  formatSql,
  getAutocompleteResult,
  getAutocompleteSuggestions,
  tokenizeSql,
  tokenizeSqlByMode,
  tokenizeSqlSemantic,
  type AutocompleteContextFilter,
  type AutocompleteItem,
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

  describe('REC-027 — Sugestão Contextual de Aliases e Analisador Compartilhado (IDEIA-043)', () => {
    const parseCursor = (sqlWithMarker: string): { sql: string; cursorPos: number } => {
      const cursorPos = sqlWithMarker.indexOf('|');
      if (cursorPos === -1) {
        throw new Error('Fixture de cursor deve conter |.');
      }
      return {
        sql: `${sqlWithMarker.slice(0, cursorPos)}${sqlWithMarker.slice(cursorPos + 1)}`,
        cursorPos,
      };
    };

    const ZC3_KEY = buildTableColumnsCacheKey({
      connectionId: 'conn-erp',
      database: 'erp_db',
      schema: 'dbo',
      table: 'zc3010',
    });
    const CLIENTES_KEY = buildTableColumnsCacheKey({
      connectionId: 'conn-erp',
      database: 'erp_db',
      schema: 'dbo',
      table: 'clientes',
    });
    const PEDIDOS_KEY = buildTableColumnsCacheKey({
      connectionId: 'conn-erp',
      database: 'erp_db',
      schema: 'dbo',
      table: 'pedidos',
    });

    const CTX: AutocompleteContextFilter = {
      connectionId: 'conn-erp',
      activeDatabase: 'erp_db',
      activeSchema: 'dbo',
      columnsByTableKey: {
        [ZC3_KEY]: [
          { name: 'ZC3_FILIAL', dataType: 'varchar(4)', nullable: false, defaultValue: null, isPrimaryKey: true, isForeignKey: false },
          { name: 'ZC3_PROTOC', dataType: 'varchar(20)', nullable: true, defaultValue: null, isPrimaryKey: false, isForeignKey: false },
          { name: 'processo_codigo', dataType: 'varchar(12)', nullable: true, defaultValue: null, isPrimaryKey: false, isForeignKey: false },
        ],
        [CLIENTES_KEY]: [
          { name: 'id', dataType: 'integer', nullable: false, defaultValue: null, isPrimaryKey: true, isForeignKey: false },
          { name: 'nome', dataType: 'varchar(120)', nullable: false, defaultValue: null, isPrimaryKey: false, isForeignKey: false },
        ],
        [PEDIDOS_KEY]: [
          { name: 'id', dataType: 'integer', nullable: false, defaultValue: null, isPrimaryKey: true, isForeignKey: false },
          {
            name: 'cliente_id',
            dataType: 'integer',
            nullable: false,
            defaultValue: null,
            isPrimaryKey: false,
            isForeignKey: true,
            foreignKeyTarget: 'dbo.clientes.id',
          },
          { name: 'valor_total', dataType: 'numeric(12,2)', nullable: false, defaultValue: null, isPrimaryKey: false, isForeignKey: false },
        ],
      },
    };

    const OBJECTS: AutocompleteItem[] = [
      { label: 'zc3010', kind: 'table', detail: 'dbo', database: 'erp_db', schema: 'dbo' },
      { label: 'clientes', kind: 'table', detail: 'dbo', database: 'erp_db', schema: 'dbo' },
      { label: 'pedidos', kind: 'table', detail: 'dbo', database: 'erp_db', schema: 'dbo' },
    ];

    it('consolida instruções, CTEs, tabelas, aliases, subconsultas e offsets em analyzeSqlStatements', () => {
      const script = [
        'WITH resumo AS (SELECT c.id, c.nome FROM clientes c)',
        'SELECT r.id, p.valor_total',
        'FROM resumo r',
        'INNER JOIN pedidos p ON p.cliente_id = r.id',
        'WHERE EXISTS (SELECT 1 FROM zc3010 processo WHERE processo.ZC3_FILIAL = r.id);',
        'SELECT cli.nome FROM clientes AS cli, pedidos ped;',
      ].join('\n');

      const statements = analyzeSqlStatements(script, OBJECTS, CTX);
      expect(statements).toHaveLength(2);

      const first = statements[0];
      expect(first.endedWithSemicolon).toBe(true);
      expect(first.ctes).toHaveLength(1);
      expect(first.ctes[0].name).toBe('resumo');
      expect(first.ctes[0].nameStart).toBeDefined();
      expect(script.slice(first.ctes[0].nameStart!, first.ctes[0].nameEnd!)).toBe('resumo');

      expect(first.aliases.map((a) => ({ alias: a.alias, origin: a.origin, viaJoin: a.viaJoin }))).toEqual([
        { alias: 'r', origin: 'cte', viaJoin: false },
        { alias: 'p', origin: 'table', viaJoin: true },
      ]);

      // Valida offsets exatos das declarações de tabela e alias para reuso por INB-008
      const pedidoRef = first.tables.find((t) => t.table === 'pedidos');
      expect(pedidoRef).toBeDefined();
      expect(script.slice(pedidoRef!.tableStart!, pedidoRef!.tableEnd!)).toBe('pedidos');
      expect(script.slice(pedidoRef!.aliasStart!, pedidoRef!.aliasEnd!)).toBe('p');

      // Escopo da subconsulta correlacionada referencia parentIndex e herda aliases do pai
      const correlatedScope = first.scopes.find((s) =>
        s.tables.some((t) => t.alias === 'processo'),
      );
      expect(correlatedScope).toBeDefined();
      expect(correlatedScope!.parentIndex).not.toBeNull();
      expect(correlatedScope!.aliases.map((a) => a.alias)).toEqual(['processo', 'r', 'p']);
      expect(correlatedScope!.aliases.find((a) => a.alias === 'r')?.isParentScope).toBe(true);

      const second = statements[1];
      expect(second.aliases.map((a) => a.alias)).toEqual(['cli', 'ped']);
      expect(second.aliases.some((a) => a.alias === 'processo' || a.alias === 'r')).toBe(false);
    });

    it('bloqueia NOLOCK e palavras reservadas como alias e aplica sombreamento em extractAliasesFromTables', () => {
      const noAlias = analyzeSqlAtCursor('SELECT * FROM zc3010 WITH (NOLOCK) WHERE |', 41, OBJECTS, CTX);
      expect(noAlias.aliasesInScope).toEqual([]);

      const shadowed = extractAliasesFromTables(
        [{ table: 'pedidos', alias: 'x', rawName: 'pedidos', viaJoin: false }],
        [
          { table: 'clientes', alias: 'x', rawName: 'clientes', viaJoin: false },
          { table: 'zc3010', alias: 'zc3', rawName: 'zc3010', viaJoin: true },
          { table: 'sem_alias', rawName: 'sem_alias', viaJoin: false },
        ],
      );
      expect(shadowed.map((a) => ({ alias: a.alias, targetTable: a.targetTable, isParentScope: a.isParentScope }))).toEqual([
        { alias: 'x', targetTable: 'pedidos', isParentScope: false },
        { alias: 'zc3', targetTable: 'zc3010', isParentScope: true },
      ]);
    });

    it('prioriza prefixo exato de alias sobre coluna prefixo e correspondência difusa (REC-022)', () => {
      const fix = parseCursor('SELECT * FROM zc3010 processo WHERE proc|');
      const items = getAutocompleteSuggestions(fix.sql, fix.cursorPos, OBJECTS, CTX);

      expect(items[0]).toEqual(
        expect.objectContaining({
          label: 'processo',
          kind: 'alias',
          detail: 'zc3010',
          matchedIndices: [0, 1, 2, 3],
          aliasMeta: expect.objectContaining({
            alias: 'processo',
            targetTable: 'zc3010',
            origin: 'table',
            viaJoin: false,
            columnCount: 3,
          }),
        }),
      );

      const procColIdx = items.findIndex((i) => i.label === 'processo_codigo');
      const protocIdx = items.findIndex((i) => i.label === 'ZC3_PROTOC');
      expect(procColIdx).toBeGreaterThan(0);
      if (protocIdx !== -1) {
        expect(protocIdx).toBeGreaterThan(procColIdx);
      }
    });

    it('sugere aliases em todas as cláusulas de expressão e omite após FROM, JOIN, UPDATE e INSERT', () => {
      const expressionFixtures = [
        'SELECT | FROM zc3010 processo',
        'SELECT * FROM zc3010 processo WHERE |',
        'SELECT * FROM clientes c INNER JOIN pedidos p ON |',
        'SELECT * FROM zc3010 processo GROUP BY |',
        'SELECT * FROM zc3010 processo HAVING |',
        'SELECT * FROM zc3010 processo ORDER BY |',
        'UPDATE clientes cli SET |',
        'SELECT * FROM clientes cli WHERE EXISTS (SELECT 1 FROM pedidos ped WHERE |)',
      ];

      for (const raw of expressionFixtures) {
        const { sql, cursorPos } = parseCursor(raw);
        const items = getAutocompleteSuggestions(sql, cursorPos, OBJECTS, CTX);
        expect(
          items.some((i) => i.kind === 'alias'),
          `Esperava alias em: ${raw}`,
        ).toBe(true);
      }

      // Em ON | a sugestão automática de FK continua no topo, antes dos aliases
      const onFix = parseCursor('SELECT * FROM clientes c INNER JOIN pedidos p ON |');
      const onItems = getAutocompleteSuggestions(onFix.sql, onFix.cursorPos, OBJECTS, CTX);
      expect(onItems[0]?.kind).toBe('join_condition');
      expect(onItems[1]?.kind).toBe('alias');

      const forbiddenFixtures = [
        'SELECT * FROM |',
        'SELECT * FROM clientes c INNER JOIN |',
        'SELECT * FROM clientes c |',
        'SELECT * FROM clientes c INNER JOIN pedidos p |',
        'UPDATE |',
        'INSERT INTO |',
        'SELECT * FROM clientes c LIMIT |',
        "SELECT 'c|' FROM clientes c",
        'SELECT * FROM clientes c -- c|',
      ];

      for (const raw of forbiddenFixtures) {
        const { sql, cursorPos } = parseCursor(raw);
        const items = getAutocompleteSuggestions(sql, cursorPos, OBJECTS, CTX);
        expect(
          items.some((i) => i.kind === 'alias'),
          `Não esperava alias em: ${raw}`,
        ).toBe(false);
      }
    });

    it('suporta aliases de blocos WITH, subconsultas derivadas e isola múltiplas instruções por ;', () => {
      const cteSelf = parseCursor(
        'WITH resumo AS (SELECT c.id, c.nome FROM clientes c) SELECT * FROM resumo WHERE res|',
      );
      const cteSelfItems = getAutocompleteSuggestions(cteSelf.sql, cteSelf.cursorPos, OBJECTS, CTX);
      expect(cteSelfItems[0]).toEqual(
        expect.objectContaining({
          label: 'resumo',
          kind: 'alias',
          detail: 'CTE',
          aliasMeta: expect.objectContaining({ origin: 'cte', targetTable: 'resumo' }),
        }),
      );

      const cteAliased = parseCursor(
        'WITH resumo AS (SELECT c.id, c.nome FROM clientes c) SELECT * FROM resumo r WHERE r|',
      );
      const cteAliasedItems = getAutocompleteSuggestions(
        cteAliased.sql,
        cteAliased.cursorPos,
        OBJECTS,
        CTX,
      );
      expect(cteAliasedItems[0]).toEqual(
        expect.objectContaining({
          label: 'r',
          kind: 'alias',
          detail: 'CTE • resumo',
          aliasMeta: expect.objectContaining({ origin: 'cte', targetTable: 'resumo' }),
        }),
      );

      const derived = parseCursor(
        'SELECT * FROM (SELECT c.id, c.nome FROM clientes c) sub WHERE su|',
      );
      const derivedItems = getAutocompleteSuggestions(derived.sql, derived.cursorPos, OBJECTS, CTX);
      expect(derivedItems[0]).toEqual(
        expect.objectContaining({
          label: 'sub',
          kind: 'alias',
          detail: 'Subconsulta',
          aliasMeta: expect.objectContaining({ origin: 'subquery', targetTable: 'subconsulta' }),
        }),
      );

      // Isolamento entre instruções delimitadas por ';'
      const multiStmt = parseCursor(
        'SELECT * FROM zc3010 processo; SELECT * FROM clientes cli WHERE proc|',
      );
      const multiItems = getAutocompleteSuggestions(
        multiStmt.sql,
        multiStmt.cursorPos,
        OBJECTS,
        CTX,
      );
      expect(multiItems.some((i) => i.kind === 'alias' && i.label === 'processo')).toBe(false);
    });

    it('aplica fluxo acelerado ao confirmar alias (insere ponto sem duplicar e abre colunas)', () => {
      const fix = parseCursor('SELECT * FROM zc3010 processo WHERE proc|');
      const res = getAutocompleteResult(fix.sql, fix.cursorPos, OBJECTS, CTX);
      const aliasItem = res.items[0];
      expect(aliasItem?.kind).toBe('alias');

      const inserted = computeAutocompleteInsertion({
        sql: fix.sql,
        cursorPos: fix.cursorPos,
        replaceStart: res.analysis.replaceStart,
        openDelimiter: res.analysis.openDelimiter,
        item: aliasItem,
      });
      expect(inserted).toEqual({
        nextSql: 'SELECT * FROM zc3010 processo WHERE processo.',
        nextCursorPos: 'SELECT * FROM zc3010 processo WHERE processo.'.length,
        reopenAutocomplete: true,
      });

      // Na sequência imediata após o ponto, lista as colunas da tabela zc3010
      const colsAfterAccept = getAutocompleteSuggestions(
        inserted.nextSql,
        inserted.nextCursorPos,
        OBJECTS,
        CTX,
      );
      expect(colsAfterAccept.every((i) => i.kind === 'column')).toBe(true);
      expect(colsAfterAccept.map((i) => i.label)).toContain('ZC3_FILIAL');

      // Não duplica '.' quando já existe ponto logo após o cursor
      const beforeDot = parseCursor('SELECT * FROM zc3010 processo WHERE proc|.ZC3_FILIAL');
      const resDot = getAutocompleteResult(beforeDot.sql, beforeDot.cursorPos, OBJECTS, CTX);
      const insertedDot = computeAutocompleteInsertion({
        sql: beforeDot.sql,
        cursorPos: beforeDot.cursorPos,
        replaceStart: resDot.analysis.replaceStart,
        openDelimiter: resDot.analysis.openDelimiter,
        item: resDot.items[0],
      });
      expect(insertedDot.nextSql).toBe('SELECT * FROM zc3010 processo WHERE processo.ZC3_FILIAL');
      expect(insertedDot.nextCursorPos).toBe(
        'SELECT * FROM zc3010 processo WHERE processo.'.length,
      );
      expect(insertedDot.reopenAutocomplete).toBe(true);

      // Mantém delimitador aberto ao confirmar alias
      const bracketed = parseCursor('SELECT * FROM zc3010 processo WHERE [proc|');
      const resBracket = getAutocompleteResult(bracketed.sql, bracketed.cursorPos, OBJECTS, CTX);
      const insertedBracket = computeAutocompleteInsertion({
        sql: bracketed.sql,
        cursorPos: bracketed.cursorPos,
        replaceStart: resBracket.analysis.replaceStart,
        openDelimiter: resBracket.analysis.openDelimiter,
        item: resBracket.items[0],
      });
      expect(insertedBracket.nextSql).toBe('SELECT * FROM zc3010 processo WHERE [processo].');
      expect(insertedBracket.reopenAutocomplete).toBe(true);

      // Demais categorias não reabrem autocomplete automaticamente
      const colFix = parseCursor('SELECT ZC3_| FROM zc3010 processo');
      const colInserted = computeAutocompleteInsertion({
        sql: colFix.sql,
        cursorPos: colFix.cursorPos,
        replaceStart: 7,
        openDelimiter: null,
        item: { label: 'ZC3_FILIAL', kind: 'column' },
      });
      expect(colInserted.nextSql).toBe('SELECT ZC3_FILIAL FROM zc3010 processo');
      expect(colInserted.reopenAutocomplete).toBe(false);
    });

    it('garante tokens CSS (Clean/Dark), ausência de cores hardcoded e uso de Tooltip oficial na UI', () => {
      const tokensCss = fs.readFileSync(
        path.resolve(__dirname, '../src/renderer/styles/tokens.css'),
        'utf-8',
      );
      expect(tokensCss.match(/--sql-alias:/g)).toHaveLength(2);
      expect(tokensCss.match(/--sql-alias-bg:/g)).toHaveLength(2);

      const globalCss = fs.readFileSync(
        path.resolve(__dirname, '../src/renderer/styles/global.css'),
        'utf-8',
      );
      const acStart = globalCss.indexOf('.south-autocomplete-menu {');
      const acEnd = globalCss.indexOf('/* Grade de Resultados */');
      const acCss = globalCss.slice(acStart, acEnd);
      expect(acCss).toContain('var(--sql-alias)');
      expect(acCss).toContain('var(--sql-alias-bg)');
      expect(acCss).not.toMatch(/#[0-9A-Fa-f]{3,8}\b/);
      expect(acCss).not.toMatch(/\brgba?\s*\(/i);
      expect(acCss).not.toMatch(/\bhsla?\s*\(/i);

      const editorSource = fs.readFileSync(
        path.resolve(__dirname, '../src/renderer/components/SqlEditorPane.tsx'),
        'utf-8',
      );
      expect(editorSource).not.toMatch(/\btitle=/);
      expect(editorSource).toContain('computeAutocompleteInsertion');
      expect(editorSource).toContain('south-ac-badge is-alias');
      expect(editorSource).toContain('<Tooltip');
    });
  });

  describe('Destaque de Sintaxe Semântico e Contextual (REC-028 / RF-033)', () => {
    it('classifica todas as categorias semânticas e preserva integralmente o texto original', () => {
      const sql = [
        '-- Consulta de faturamento',
        'select',
        '  zc3.zc3_filial,',
        '  zc3.D_E_L_E_T_,',
        '  count(*) as total,',
        "  coalesce(zc3.obs, 'N/A') as resumo",
        'from dbo.zc3010 zc3',
        'inner join perfis p on p.id = zc3.perfil_id',
        "where zc3.zc3_filial = ''",
        "  and zc3.D_E_L_E_T_ != '*'",
        '  and zc3.codigo = :cod',
        '  and zc3.filial = @filial',
        '  and zc3.seq = $1',
        '  and zc3.valor::numeric >= 10.5;',
      ].join('\n');

      const tokens = tokenizeSqlSemantic(sql);

      // Invariante absoluta: concatenação dos tokens reconstrói exatamente o texto original
      expect(tokens.map((t) => t.value).join('')).toBe(sql);

      expect(tokens.some((t) => t.type === 'comment' && t.value === '-- Consulta de faturamento')).toBe(true);
      expect(tokens.some((t) => t.type === 'keyword' && t.value === 'select')).toBe(true);
      expect(tokens.some((t) => t.type === 'keyword' && t.value === 'from')).toBe(true);
      expect(tokens.some((t) => t.type === 'keyword' && t.value === 'where')).toBe(true);
      expect(tokens.some((t) => t.type === 'table' && t.value === 'dbo')).toBe(true);
      expect(tokens.some((t) => t.type === 'table' && t.value === 'zc3010')).toBe(true);
      expect(tokens.some((t) => t.type === 'table' && t.value === 'perfis')).toBe(true);

      // Aliases declarados e usados como qualificador recebem tipo 'alias' sem aviso
      const zc3Tokens = tokens.filter((t) => t.value === 'zc3');
      expect(zc3Tokens.length).toBe(11);
      expect(zc3Tokens.every((t) => t.type === 'alias' && !t.warning)).toBe(true);

      const pTokens = tokens.filter((t) => t.value === 'p');
      expect(pTokens.length).toBe(2);
      expect(pTokens.every((t) => t.type === 'alias' && !t.warning)).toBe(true);

      // Colunas, funções, parâmetros, operadores, delimitadores, strings e números
      expect(tokens.some((t) => t.type === 'column' && t.value === 'zc3_filial')).toBe(true);
      expect(tokens.some((t) => t.type === 'column' && t.value === 'D_E_L_E_T_')).toBe(true);
      expect(tokens.some((t) => t.type === 'function' && t.value === 'count')).toBe(true);
      expect(tokens.some((t) => t.type === 'function' && t.value === 'coalesce')).toBe(true);
      expect(tokens.some((t) => t.type === 'parameter' && t.value === ':cod')).toBe(true);
      expect(tokens.some((t) => t.type === 'parameter' && t.value === '@filial')).toBe(true);
      expect(tokens.some((t) => t.type === 'parameter' && t.value === '$1')).toBe(true);
      expect(tokens.some((t) => t.type === 'operator' && t.value === '!=')).toBe(true);
      expect(tokens.some((t) => t.type === 'operator' && t.value === '*')).toBe(true);
      expect(tokens.some((t) => t.type === 'operator' && t.value === '::')).toBe(true);
      expect(tokens.some((t) => t.type === 'operator' && t.value === '>=')).toBe(true);
      expect(tokens.some((t) => t.type === 'keyword' && t.value === 'numeric')).toBe(true);
      expect(tokens.some((t) => t.type === 'delimiter' && t.value === ';')).toBe(true);
      expect(tokens.some((t) => t.type === 'delimiter' && t.value === '.')).toBe(true);
      expect(tokens.some((t) => t.type === 'delimiter' && t.value === '(')).toBe(true);
      expect(tokens.some((t) => t.type === 'string' && t.value === "'*'")).toBe(true);
      expect(tokens.some((t) => t.type === 'number' && t.value === '10.5')).toBe(true);
      expect(collectUndeclaredAliases(tokens)).toEqual([]);
    });

    it('reaproveita o analisador compartilhado para CTEs, subconsultas correlacionadas, DML, DDL e table hints', () => {
      const sql = [
        'WITH ativos AS (',
        '  SELECT c.id FROM dbo.clientes c WITH (NOLOCK) WHERE c.ativo = 1',
        ')',
        'SELECT a.id, dbo.fn_desconto(a.id), (SELECT MAX(p.valor) FROM pedidos p WHERE p.cliente_id = a.id) AS maior, u.key',
        'FROM ativos a',
        'LEFT JOIN usuarios u ON u.id = a.id;',
        "INSERT INTO logs (mensagem, criado_em) VALUES ('ok', CURRENT_TIMESTAMP);",
        'DROP TABLE IF EXISTS dbo.temp_relatorio;',
      ].join('\n');

      const statements = analyzeSqlStatements(sql);
      const tokens = tokenizeSqlSemantic(sql, { statements });

      expect(tokens.map((t) => t.value).join('')).toBe(sql);

      // CTE declarada e referenciada como tabela; alias 'a' válido inclusive na subconsulta correlacionada
      const ativosTokens = tokens.filter((t) => t.value === 'ativos');
      expect(ativosTokens).toHaveLength(2);
      expect(ativosTokens.every((t) => t.type === 'table')).toBe(true);

      const aliasATokens = tokens.filter((t) => t.value === 'a');
      expect(aliasATokens.length).toBe(5);
      expect(aliasATokens.every((t) => t.type === 'alias' && !t.warning)).toBe(true);

      // WITH (NOLOCK) permanece keyword e nunca vira alias
      expect(tokens.some((t) => t.type === 'keyword' && t.value === 'NOLOCK')).toBe(true);

      // Schema antes de chamada de função (`dbo.fn_desconto(...)`) é tabela/schema sem aviso
      const fnTok = tokens.find((t) => t.value === 'fn_desconto');
      expect(fnTok?.type).toBe('function');

      // `LEFT JOIN` mantém LEFT como keyword; `MAX(...)` é function; `CURRENT_TIMESTAMP` é function
      expect(tokens.some((t) => t.type === 'keyword' && t.value === 'LEFT')).toBe(true);
      expect(tokens.some((t) => t.type === 'function' && t.value === 'MAX')).toBe(true);
      expect(tokens.some((t) => t.type === 'function' && t.value === 'CURRENT_TIMESTAMP')).toBe(true);

      // Coluna após ponto com nome de keyword (`u.key`) permanece column
      expect(tokens.some((t) => t.type === 'column' && t.value === 'key')).toBe(true);

      // `INSERT INTO logs (mensagem, ...)` mantém `logs` como table (não function)
      expect(tokens.some((t) => t.type === 'table' && t.value === 'logs')).toBe(true);

      // `DROP TABLE IF EXISTS dbo.temp_relatorio` marca schema e tabela sem aviso
      expect(tokens.some((t) => t.type === 'table' && t.value === 'temp_relatorio')).toBe(true);
      expect(collectUndeclaredAliases(tokens)).toEqual([]);
    });

    it('destaca suavemente ocorrências do símbolo sob o cursor restrito à instrução ativa', () => {
      const sql = [
        'SELECT zc3.zc3_filial, zc3.D_E_L_E_T_ FROM zc3010 zc3 WHERE zc3.zc3_filial = \'\';',
        'SELECT zc3.zc3_filial FROM outra_tabela zc3;',
      ].join('\n');

      // Cursor sobre o primeiro `zc3` na instrução 0
      const aliasCursor = sql.indexOf('zc3') + 1;
      const baseTokens = tokenizeSqlSemantic(sql);
      const highlightedAlias = applyCursorOccurrenceHighlight(baseTokens, aliasCursor);

      const stmt0Zc3 = highlightedAlias.filter((t) => t.statementIndex === 0 && t.value === 'zc3');
      const stmt1Zc3 = highlightedAlias.filter((t) => t.statementIndex === 1 && t.value === 'zc3');
      expect(stmt0Zc3).toHaveLength(4);
      expect(stmt0Zc3.every((t) => t.isOccurrenceHighlight === true)).toBe(true);
      expect(stmt1Zc3).toHaveLength(2);
      expect(stmt1Zc3.every((t) => !t.isOccurrenceHighlight)).toBe(true);

      // Cursor sobre coluna `zc3_filial` na instrução 0 destaca apenas as 2 ocorrências da instrução 0
      const colCursor = sql.indexOf('zc3_filial') + 2;
      const highlightedCol = tokenizeSqlSemantic(sql, { cursorPos: colCursor });
      const stmt0Cols = highlightedCol.filter(
        (t) => t.statementIndex === 0 && t.value === 'zc3_filial',
      );
      const stmt1Cols = highlightedCol.filter(
        (t) => t.statementIndex === 1 && t.value === 'zc3_filial',
      );
      expect(stmt0Cols).toHaveLength(2);
      expect(stmt0Cols.every((t) => t.isOccurrenceHighlight === true)).toBe(true);
      expect(stmt1Cols).toHaveLength(1);
      expect(stmt1Cols[0]?.isOccurrenceHighlight).toBeFalsy();

      // Símbolo único na instrução não gera realce desnecessário
      const singleColCursor = sql.indexOf('D_E_L_E_T_') + 2;
      const highlightedSingle = applyCursorOccurrenceHighlight(baseTokens, singleColCursor);
      expect(highlightedSingle.some((t) => t.isOccurrenceHighlight)).toBe(false);
    });

    it('sinaliza aviso sutil para alias não declarado isolado por instrução sem bloquear execução', () => {
      const sql = [
        'SELECT u.id FROM usuarios u;',
        'SELECT u.id, xyz.nome FROM pedidos p WHERE p.id = 1;',
      ].join('\n');

      const tokens = tokenizeSqlSemantic(sql);

      // Na instrução 0, `u` está declarado -> sem aviso
      const stmt0U = tokens.filter((t) => t.statementIndex === 0 && t.value === 'u');
      expect(stmt0U).toHaveLength(2);
      expect(stmt0U.every((t) => !t.warning)).toBe(true);

      // Na instrução 1, `u` e `xyz` não foram declarados -> aviso `undeclared-alias`
      const stmt1U = tokens.find((t) => t.statementIndex === 1 && t.value === 'u');
      const stmt1Xyz = tokens.find((t) => t.statementIndex === 1 && t.value === 'xyz');
      const stmt1P = tokens.filter((t) => t.statementIndex === 1 && t.value === 'p');

      expect(stmt1U?.warning).toBe('undeclared-alias');
      expect(stmt1Xyz?.warning).toBe('undeclared-alias');
      expect(stmt1P.every((t) => !t.warning)).toBe(true);
      expect(collectUndeclaredAliases(tokens)).toEqual(['u', 'xyz']);
    });

    it('alterna corretamente entre os modos Semântico e Clássico via tokenizeSqlByMode', () => {
      const sql = 'SELECT u.id, COUNT(*) FROM usuarios u WHERE u.id = :id;';
      const semantic = tokenizeSqlByMode(sql, 'semantic');
      const classic = tokenizeSqlByMode(sql, 'classic');

      expect(semantic.some((t) => t.type === 'alias' && t.value === 'u')).toBe(true);
      expect(semantic.some((t) => t.type === 'table' && t.value === 'usuarios')).toBe(true);
      expect(semantic.some((t) => t.type === 'function' && t.value === 'COUNT')).toBe(true);
      expect(semantic.some((t) => t.type === 'parameter' && t.value === ':id')).toBe(true);

      expect(classic.some((t) => t.type === 'alias')).toBe(false);
      expect(classic.some((t) => t.type === 'table')).toBe(false);
      expect(classic.some((t) => t.type === 'parameter')).toBe(false);
      expect(classic.some((t) => t.type === 'keyword' && t.value === 'SELECT')).toBe(true);
      expect(classic.map((t) => t.value).join('')).toBe(sql);
    });

    it('garante tokens CSS semânticos (Clean/Dark), itálico em aliases, zero cores hardcoded e conformidade de UI', () => {
      const tokensCss = fs.readFileSync(
        path.resolve(__dirname, '../src/renderer/styles/tokens.css'),
        'utf-8',
      );
      const expectedTokens = [
        '--sql-keyword:',
        '--sql-table:',
        '--sql-alias:',
        '--sql-alias-bg:',
        '--sql-column:',
        '--sql-function:',
        '--sql-parameter:',
        '--sql-operator:',
        '--sql-delimiter:',
        '--sql-string:',
        '--sql-number:',
        '--sql-comment:',
        '--sql-identifier:',
        '--sql-occurrence-bg:',
        '--sql-occurrence-border:',
        '--sql-warning-underline:',
        '--sql-warning-bg:',
      ];

      for (const token of expectedTokens) {
        const matches = tokensCss.match(new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'));
        expect(matches, `Token ${token} deve existir nos modos Clean e Dark`).toHaveLength(2);
      }

      const globalCss = fs.readFileSync(
        path.resolve(__dirname, '../src/renderer/styles/global.css'),
        'utf-8',
      );
      const tokStart = globalCss.indexOf('.south-tok-keyword {');
      const tokEnd = globalCss.indexOf('.south-autocomplete-menu {');
      const tokCss = globalCss.slice(tokStart, tokEnd);

      expect(tokCss).toContain('.south-tok-table');
      expect(tokCss).toContain('.south-tok-alias');
      expect(tokCss).toContain('font-style: italic');
      expect(tokCss).toContain('.south-tok-column');
      expect(tokCss).toContain('.south-tok-function');
      expect(tokCss).toContain('.south-tok-parameter');
      expect(tokCss).toContain('.south-tok-operator');
      expect(tokCss).toContain('.south-tok-delimiter');
      expect(tokCss).toContain('.south-tok-occurrence');
      expect(tokCss).toContain('.south-tok-warning-undeclared-alias');
      expect(tokCss).not.toMatch(/#[0-9A-Fa-f]{3,8}\b/);
      expect(tokCss).not.toMatch(/\brgba?\s*\(/i);
      expect(tokCss).not.toMatch(/\bhsla?\s*\(/i);

      const editorSource = fs.readFileSync(
        path.resolve(__dirname, '../src/renderer/components/SqlEditorPane.tsx'),
        'utf-8',
      );
      const settingsSource = fs.readFileSync(
        path.resolve(__dirname, '../src/renderer/components/SettingsModal.tsx'),
        'utf-8',
      );

      expect(editorSource).not.toMatch(/\btitle=/);
      expect(editorSource).not.toMatch(/<select[\s>]/);
      expect(settingsSource).not.toMatch(/\btitle=/);
      expect(settingsSource).not.toMatch(/<select[\s>]/);
      expect(settingsSource).toContain('Semântico');
      expect(settingsSource).toContain('syntaxHighlightMode');
    });
  });
});
