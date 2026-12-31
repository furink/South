import { describe, expect, it } from 'vitest';
import type { ColumnMetadata, IndexMetadata, QueryColumn } from '../src/shared/database';
import {
  analyzeSqlForGridEditability,
  evaluateGridEditability,
  type GridTableEditabilityContext,
} from '../src/shared/gridEditability';

function makeColumn(
  name: string,
  overrides: Partial<ColumnMetadata> = {},
): ColumnMetadata {
  return {
    name,
    dataType: 'varchar',
    nullable: true,
    defaultValue: null,
    isPrimaryKey: false,
    isForeignKey: false,
    ...overrides,
  };
}

function makeTableContext(
  columns: ColumnMetadata[],
  indexes: IndexMetadata[],
  overrides: Partial<GridTableEditabilityContext> = {},
): GridTableEditabilityContext {
  return {
    objectKind: 'table',
    target: { schema: 'public', table: 'clientes' },
    tableColumns: columns,
    indexes,
    ...overrides,
  };
}

function toQueryColumns(names: string[]): QueryColumn[] {
  return names.map((name) => ({ name, dataType: 'text' }));
}

describe('analyzeSqlForGridEditability', () => {
  it('aceita SELECT simples de tabela única com wildcard e ponto e vírgula final', () => {
    const result = analyzeSqlForGridEditability('SELECT * FROM clientes;');
    expect(result.eligible).toBe(true);
    if (!result.eligible) return;
    expect(result.target).toEqual({ table: 'clientes' });
    expect(result.hasWildcard).toBe(true);
    expect(result.projections).toEqual([{ kind: 'wildcard' }]);
  });

  it('suporta identificadores qualificados e delimitados de PostgreSQL, MySQL e MSSQL', () => {
    const pg = analyzeSqlForGridEditability(
      'SELECT c.id, c.nome AS razao FROM ONLY "public"."clientes" AS c WHERE c.ativo = true;',
    );
    expect(pg.eligible).toBe(true);
    if (pg.eligible) {
      expect(pg.target).toEqual({ schema: 'public', table: 'clientes' });
      expect(pg.tableAlias).toBe('c');
      expect(pg.projections).toEqual([
        { kind: 'column', sourceColumnName: 'id', outputName: 'id', qualifier: 'c' },
        { kind: 'column', sourceColumnName: 'nome', outputName: 'razao', qualifier: 'c' },
      ]);
    }

    const mysql = analyzeSqlForGridEditability(
      'SELECT `id`, `valor` FROM `erp`.`pedidos` FORCE INDEX (`idx_data`) LIMIT 100',
    );
    expect(mysql.eligible).toBe(true);
    if (mysql.eligible) {
      expect(mysql.target).toEqual({ schema: 'erp', table: 'pedidos' });
    }

    const mssql = analyzeSqlForGridEditability(
      'SELECT TOP (50) [R_E_C_N_O_], [A1_NOME] FROM [ERP].[dbo].[SA1010] WITH (NOLOCK) ORDER BY [R_E_C_N_O_]',
    );
    expect(mssql.eligible).toBe(true);
    if (mssql.eligible) {
      expect(mssql.target).toEqual({ database: 'ERP', schema: 'dbo', table: 'SA1010' });
    }

    const mssqlDefaultSchema = analyzeSqlForGridEditability(
      'SELECT TOP 20 R_E_C_N_O_, A1_NOME FROM ERP..SA1010 (NOLOCK)',
    );
    expect(mssqlDefaultSchema.eligible).toBe(true);
    if (mssqlDefaultSchema.eligible) {
      expect(mssqlDefaultSchema.target).toEqual({
        database: 'ERP',
        schema: undefined,
        table: 'SA1010',
      });
    }
  });

  it('ignora palavras-chave dentro de strings e comentários SQL', () => {
    const sql = `
      -- SELECT DISTINCT * FROM outra_tabela JOIN terceira ON 1 = 1
      SELECT
        id,
        'UNION GROUP BY JOIN' AS descricao /* HAVING COUNT(*) */
      FROM clientes
      WHERE status <> 'DISTINCT'
    `;
    const result = analyzeSqlForGridEditability(sql);
    expect(result.eligible).toBe(true);
    if (!result.eligible) return;
    expect(result.target).toEqual({ table: 'clientes' });
    expect(result.projections).toEqual([
      { kind: 'column', sourceColumnName: 'id', outputName: 'id' },
      { kind: 'expression', outputName: 'descricao' },
    ]);
  });

  it('permite subconsulta escalar na projeção, subconsulta no WHERE e função de janela OVER', () => {
    const sql = `
      SELECT
        c.id,
        c.nome,
        (SELECT COUNT(*) FROM pedidos p WHERE p.cliente_id = c.id) AS total_pedidos,
        ROW_NUMBER() OVER (ORDER BY c.id) AS ordem,
        COUNT(*) OVER () AS total_geral
      FROM clientes c
      WHERE c.id IN (SELECT cliente_id FROM pedidos GROUP BY cliente_id HAVING COUNT(*) > 0)
    `;
    const result = analyzeSqlForGridEditability(sql);
    expect(result.eligible).toBe(true);
    if (!result.eligible) return;
    expect(result.target).toEqual({ table: 'clientes' });
    expect(result.projections[2]).toEqual({ kind: 'expression', outputName: 'total_pedidos' });
    expect(result.projections[3]).toEqual({ kind: 'expression', outputName: 'ordem' });
    expect(result.projections[4]).toEqual({ kind: 'expression', outputName: 'total_geral' });
  });

  it('rejeita comandos não-SELECT e múltiplas instruções', () => {
    const update = analyzeSqlForGridEditability('UPDATE clientes SET nome = \'x\' WHERE id = 1');
    expect(update.eligible).toBe(false);
    if (!update.eligible) expect(update.reasonCode).toBe('not_select');

    const multi = analyzeSqlForGridEditability('SELECT * FROM clientes; SELECT * FROM pedidos;');
    expect(multi.eligible).toBe(false);
    if (!multi.eligible) expect(multi.reasonCode).toBe('multiple_statements');
  });

  it('rejeita CTEs, subconsultas no FROM e funções de tabela', () => {
    const cte = analyzeSqlForGridEditability(
      'WITH base AS (SELECT * FROM clientes) SELECT * FROM base',
    );
    expect(cte.eligible).toBe(false);
    if (!cte.eligible) expect(cte.reasonCode).toBe('derived_or_cte_source');

    const derived = analyzeSqlForGridEditability('SELECT * FROM (SELECT id FROM clientes) sub');
    expect(derived.eligible).toBe(false);
    if (!derived.eligible) expect(derived.reasonCode).toBe('derived_or_cte_source');

    const fn = analyzeSqlForGridEditability('SELECT * FROM gerar_series(1, 10)');
    expect(fn.eligible).toBe(false);
    if (!fn.eligible) expect(fn.reasonCode).toBe('derived_or_cte_source');
  });

  it('rejeita JOINs, vírgulas no FROM, UNION/INTERSECT/EXCEPT, DISTINCT, GROUP BY, HAVING e agregações raiz', () => {
    const cases: Array<[string, string]> = [
      [
        'SELECT c.id FROM clientes c INNER JOIN pedidos p ON p.cliente_id = c.id',
        'multiple_tables_or_join',
      ],
      ['SELECT c.id FROM clientes c, pedidos p WHERE c.id = p.cliente_id', 'multiple_tables_or_join'],
      ['SELECT id FROM clientes UNION SELECT id FROM fornecedores', 'set_operation'],
      ['SELECT id FROM clientes EXCEPT SELECT id FROM bloqueados', 'set_operation'],
      ['SELECT DISTINCT nome FROM clientes', 'distinct_query'],
      ['SELECT nome FROM clientes GROUP BY nome', 'aggregation_or_group_by'],
      ['SELECT nome FROM clientes HAVING COUNT(*) > 1', 'aggregation_or_group_by'],
      ['SELECT COUNT(*) AS qtd FROM clientes', 'aggregation_or_group_by'],
      ['SELECT SUM(valor) FROM pedidos', 'aggregation_or_group_by'],
      ['SELECT MAX(id) FROM clientes', 'aggregation_or_group_by'],
    ];

    for (const [sql, expectedCode] of cases) {
      const result = analyzeSqlForGridEditability(sql);
      expect(result.eligible, `esperava rejeição para: ${sql}`).toBe(false);
      if (!result.eligible) {
        expect(result.reasonCode, `código para: ${sql}`).toBe(expectedCode);
      }
    }
  });
});

describe('evaluateGridEditability', () => {
  it('marca como editável quando PK simples está presente (incluindo com alias)', () => {
    const tableMeta = makeTableContext(
      [
        makeColumn('id', { dataType: 'integer', nullable: false, isPrimaryKey: true }),
        makeColumn('nome', { dataType: 'varchar(120)', nullable: false }),
      ],
      [{ name: 'pk_clientes', columns: ['id'], isUnique: true, isPrimary: true }],
    );

    const result = evaluateGridEditability({
      sql: 'SELECT id AS codigo, nome FROM public.clientes',
      resultColumns: toQueryColumns(['codigo', 'nome']),
      tableMeta,
    });

    expect(result.editable).toBe(true);
    expect(result.keyKind).toBe('primary_key');
    expect(result.keyColumns).toEqual(['id']);
    expect(result.keyResultColumns).toEqual(['codigo']);
    expect(result.columns).toEqual([
      {
        resultColumnName: 'codigo',
        sourceColumnName: 'id',
        editable: true,
        isKeyColumn: true,
        isUnique: true,
        isAutoIncrement: false,
        hasDefault: false,
        defaultValue: null,
        readOnlyReason: undefined,
        dataType: 'integer',
        nullable: false,
      },
      {
        resultColumnName: 'nome',
        sourceColumnName: 'nome',
        editable: true,
        isKeyColumn: false,
        isUnique: false,
        isAutoIncrement: false,
        hasDefault: false,
        defaultValue: null,
        readOnlyReason: undefined,
        dataType: 'varchar(120)',
        nullable: false,
      },
    ]);
  });

  it('suporta PK composta somente quando todas as colunas da chave estão selecionadas', () => {
    const tableMeta = makeTableContext(
      [
        makeColumn('filial', { nullable: false, isPrimaryKey: true }),
        makeColumn('codigo', { nullable: false, isPrimaryKey: true }),
        makeColumn('descricao'),
      ],
      [{ name: 'pk_composta', columns: ['filial', 'codigo'], isUnique: true, isPrimary: true }],
    );

    const partial = evaluateGridEditability({
      sql: 'SELECT filial, descricao FROM public.clientes',
      resultColumns: toQueryColumns(['filial', 'descricao']),
      tableMeta,
    });
    expect(partial.editable).toBe(false);
    expect(partial.reasonCode).toBe('key_columns_not_selected');
    expect(partial.reason).toBe('Somente leitura: inclua a chave primária no resultado para editar.');

    const complete = evaluateGridEditability({
      sql: 'SELECT filial, codigo, descricao FROM public.clientes',
      resultColumns: toQueryColumns(['filial', 'codigo', 'descricao']),
      tableMeta,
    });
    expect(complete.editable).toBe(true);
    expect(complete.keyColumns).toEqual(['filial', 'codigo']);
    expect(complete.keyResultColumns).toEqual(['filial', 'codigo']);
  });

  it('suporta índice UNIQUE com R_E_C_N_O_ (case-insensitive) como fallback quando não há PK ou PK não foi selecionada', () => {
    const tableMeta = makeTableContext(
      [
        makeColumn('A1_FILIAL', { nullable: false, isPrimaryKey: true }),
        makeColumn('A1_COD', { nullable: false, isPrimaryKey: true }),
        makeColumn('A1_NOME', { nullable: false }),
        makeColumn('R_E_C_N_O_', { dataType: 'bigint', nullable: false }),
      ],
      [
        { name: 'SA1010_PK', columns: ['A1_FILIAL', 'A1_COD'], isUnique: true, isPrimary: true },
        { name: 'SA1010_UK_RECNO', columns: ['R_E_C_N_O_'], isUnique: true, isPrimary: false },
      ],
      { target: { schema: 'dbo', table: 'SA1010' } },
    );

    const withRecno = evaluateGridEditability({
      sql: 'SELECT r_e_c_n_o_, A1_NOME FROM dbo.SA1010 WITH (NOLOCK)',
      resultColumns: toQueryColumns(['r_e_c_n_o_', 'A1_NOME']),
      tableMeta,
    });

    expect(withRecno.editable).toBe(true);
    expect(withRecno.keyKind).toBe('unique_index');
    expect(withRecno.keyConstraintName).toBe('SA1010_UK_RECNO');
    expect(withRecno.keyColumns).toEqual(['R_E_C_N_O_']);
    expect(withRecno.keyResultColumns).toEqual(['r_e_c_n_o_']);

    const withoutRecnoOrPk = evaluateGridEditability({
      sql: 'SELECT A1_NOME FROM dbo.SA1010',
      resultColumns: toQueryColumns(['A1_NOME']),
      tableMeta,
    });
    expect(withoutRecnoOrPk.editable).toBe(false);
    expect(withoutRecnoOrPk.reasonCode).toBe('key_columns_not_selected');
  });

  it('prefere índice único não-nulo/unitário (incluindo R_E_C_N_O_) quando tabela não possui PK', () => {
    const tableMeta = makeTableContext(
      [
        makeColumn('email', { nullable: true }),
        makeColumn('cpf', { nullable: false }),
        makeColumn('cnpj', { nullable: false }),
        makeColumn('R_E_C_N_O_', { dataType: 'bigint', nullable: false }),
      ],
      [
        { name: 'uk_email', columns: ['email'], isUnique: true, isPrimary: false },
        { name: 'uk_doc', columns: ['cpf', 'cnpj'], isUnique: true, isPrimary: false },
        { name: 'uk_recno', columns: ['R_E_C_N_O_'], isUnique: true, isPrimary: false },
      ],
    );

    const result = evaluateGridEditability({
      sql: 'SELECT * FROM public.clientes',
      resultColumns: toQueryColumns(['email', 'cpf', 'cnpj', 'R_E_C_N_O_']),
      tableMeta,
    });

    expect(result.editable).toBe(true);
    expect(result.keyKind).toBe('unique_index');
    expect(result.keyColumns).toEqual(['R_E_C_N_O_']);
  });

  it('retorna motivo funcional claro quando tabela não tem chave única ou é uma view', () => {
    const noKeyMeta = makeTableContext([makeColumn('nome')], []);
    const noKey = evaluateGridEditability({
      sql: 'SELECT nome FROM public.clientes',
      resultColumns: toQueryColumns(['nome']),
      tableMeta: noKeyMeta,
    });
    expect(noKey.editable).toBe(false);
    expect(noKey.reasonCode).toBe('missing_key_column');
    expect(noKey.reason).toContain('chave primária ou chave única');

    const viewMeta = makeTableContext(
      [makeColumn('id', { isPrimaryKey: true })],
      [{ name: 'pk_view', columns: ['id'], isUnique: true, isPrimary: true }],
      { objectKind: 'view' },
    );
    const viewRes = evaluateGridEditability({
      sql: 'SELECT id FROM public.clientes',
      resultColumns: toQueryColumns(['id']),
      tableMeta: viewMeta,
    });
    expect(viewRes.editable).toBe(false);
    expect(viewRes.reasonCode).toBe('view_or_non_base_table');
    expect(viewRes.reason).toContain('visualizações');
  });

  it('marca colunas calculadas como somente leitura mantendo colunas reais editáveis', () => {
    const tableMeta = makeTableContext(
      [
        makeColumn('id', { nullable: false, isPrimaryKey: true }),
        makeColumn('nome', { nullable: false }),
      ],
      [{ name: 'pk_clientes', columns: ['id'], isUnique: true, isPrimary: true }],
    );

    const result = evaluateGridEditability({
      sql: 'SELECT id, nome, UPPER(nome) AS nome_upper FROM public.clientes',
      resultColumns: toQueryColumns(['id', 'nome', 'nome_upper']),
      tableMeta,
    });

    expect(result.editable).toBe(true);
    expect(result.columns[0].editable).toBe(true);
    expect(result.columns[1].editable).toBe(true);
    expect(result.columns[2].editable).toBe(false);
    expect(result.columns[2].readOnlyReason).toContain('calculada');
  });

  it('rejeita resultado com nomes de coluna duplicados', () => {
    const tableMeta = makeTableContext(
      [makeColumn('id', { nullable: false, isPrimaryKey: true }), makeColumn('nome')],
      [{ name: 'pk_clientes', columns: ['id'], isUnique: true, isPrimary: true }],
    );

    const result = evaluateGridEditability({
      sql: 'SELECT id, nome, nome FROM public.clientes',
      resultColumns: toQueryColumns(['id', 'nome', 'nome']),
      tableMeta,
    });

    expect(result.editable).toBe(false);
    expect(result.reasonCode).toBe('duplicate_column_names');
  });

  it('mantém mensagens de motivo livres de jargões técnicos proibidos', () => {
    const forbidden = /\b(AST|parser|null|undefined|DTO|IPC|JOIN|UNION|GROUP BY|DISTINCT)\b/i;
    const sqlSamples = [
      'UPDATE clientes SET nome = \'a\'',
      'SELECT * FROM a; SELECT * FROM b;',
      'WITH cte AS (SELECT * FROM a) SELECT * FROM cte',
      'SELECT * FROM a JOIN b ON a.id = b.id',
      'SELECT id FROM a UNION SELECT id FROM b',
      'SELECT DISTINCT id FROM a',
      'SELECT id FROM a GROUP BY id',
      'SELECT COUNT(*) FROM a',
    ];

    for (const sql of sqlSamples) {
      const res = analyzeSqlForGridEditability(sql);
      expect(res.eligible).toBe(false);
      if (!res.eligible) {
        expect(res.reason, `mensagem com jargão para "${sql}": ${res.reason}`).not.toMatch(
          forbidden,
        );
      }
    }
  });
});
