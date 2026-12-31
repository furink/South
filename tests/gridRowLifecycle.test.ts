import type { Pool, PoolClient, PoolConfig } from 'pg';
import type { Pool as MysqlPool, PoolConnection } from 'mysql2/promise';
import sql from 'mssql';
import { describe, expect, it, vi } from 'vitest';
import {
  assertSingleAffectedRowForOperation,
  buildParameterizedGridDelete,
  buildParameterizedGridInsert,
  buildParameterizedGridMutationBatch,
  formatGridApplyEditsMessage,
  GridEditValidationError,
} from '../src/main/adapters/gridUpdateBuilder';
import { MssqlAdapter } from '../src/main/adapters/mssqlAdapter';
import { MysqlAdapter } from '../src/main/adapters/mysqlAdapter';
import { PostgresAdapter } from '../src/main/adapters/postgresAdapter';
import { evaluateGridEditability } from '../src/shared/gridEditability';
import type { ConnectionConfig, QueryExecutionResult } from '../src/shared/database';
import {
  applyStagedEditsToResult,
  buildGridEditsPreviewSql,
  buildGridRowDeletesPayload,
  buildGridRowInsertsPayload,
  buildGridRowUpdatesPayload,
  createInitialGridStagingState,
  duplicateGridRow,
  formatGridStagingSummaryText,
  getGridStagingStats,
  hasPendingGridEdits,
  insertGridDraftRow,
  markGridRowsForDelete,
  resolveGridSaveSecurityPolicy,
  revertInsertedRow,
  stageGridCellEdit,
  stageInsertedRowCellEdit,
  toggleDeleteGridRow,
  unmarkGridRowsForDelete,
} from '../src/renderer/utils/gridInlineEdit';

function makeConnectionConfig(overrides: Partial<ConnectionConfig> = {}): ConnectionConfig {
  return {
    id: 'conn-crud-1',
    name: 'Conexão Teste CRUD',
    engine: 'postgresql',
    environment: 'development',
    host: '127.0.0.1',
    port: 5432,
    database: 'app_db',
    username: 'app_user',
    ssl: { enabled: false, rejectUnauthorized: true },
    ssh: { enabled: false, host: '', port: 22, username: '', authMethod: 'password' },
    hasPassword: true,
    hasSshSecret: false,
    createdAt: '2026-12-30T00:00:00.000Z',
    updatedAt: '2026-12-30T00:00:00.000Z',
    ...overrides,
  };
}

function makeEditableResult(): QueryExecutionResult {
  const editability = evaluateGridEditability({
    sql: 'SELECT id, email, nome, ativo, r_e_c_n_o_ FROM public.clientes',
    resultColumns: [
      { name: 'id', dataType: 'integer' },
      { name: 'email', dataType: 'varchar' },
      { name: 'nome', dataType: 'varchar' },
      { name: 'ativo', dataType: 'boolean' },
      { name: 'r_e_c_n_o_', dataType: 'integer' },
    ],
    tableMeta: {
      objectKind: 'table',
      target: { schema: 'public', table: 'clientes' },
      tableColumns: [
        {
          name: 'id',
          dataType: 'integer',
          nullable: false,
          defaultValue: "nextval('clientes_id_seq'::regclass)",
          isPrimaryKey: true,
          isForeignKey: false,
          isAutoIncrement: true,
          hasDefault: true,
        },
        {
          name: 'email',
          dataType: 'varchar(120)',
          nullable: false,
          defaultValue: null,
          isPrimaryKey: false,
          isForeignKey: false,
          hasDefault: false,
        },
        {
          name: 'nome',
          dataType: 'varchar(120)',
          nullable: true,
          defaultValue: null,
          isPrimaryKey: false,
          isForeignKey: false,
          hasDefault: false,
        },
        {
          name: 'ativo',
          dataType: 'boolean',
          nullable: false,
          defaultValue: 'true',
          isPrimaryKey: false,
          isForeignKey: false,
          hasDefault: true,
        },
        {
          name: 'r_e_c_n_o_',
          dataType: 'integer',
          nullable: false,
          defaultValue: null,
          isPrimaryKey: false,
          isForeignKey: false,
          hasDefault: false,
        },
      ],
      indexes: [
        { name: 'clientes_pkey', columns: ['id'], isUnique: true, isPrimary: true },
        { name: 'clientes_email_uk', columns: ['email'], isUnique: true, isPrimary: false },
      ],
    },
  });

  return {
    columns: [
      { name: 'id', dataType: 'integer' },
      { name: 'email', dataType: 'varchar' },
      { name: 'nome', dataType: 'varchar' },
      { name: 'ativo', dataType: 'boolean' },
      { name: 'r_e_c_n_o_', dataType: 'integer' },
    ],
    rows: [
      { id: 1, email: 'ana@empresa.com', nome: 'Ana', ativo: true, r_e_c_n_o_: 10 },
      { id: 2, email: 'beto@empresa.com', nome: 'Beto', ativo: false, r_e_c_n_o_: 20 },
    ],
    rowCount: 2,
    executionTimeMs: 5,
    truncated: false,
    editability,
  };
}

describe('REC-052 (IDEIA-061) — Inserção, Duplicação e Exclusão de Linhas', () => {
  describe('gridEditability — propagação de DEFAULT, autoincremento e unicidade', () => {
    it('propaga flags isAutoIncrement, hasDefault e isUnique nos bindings de coluna', () => {
      const result = makeEditableResult();
      expect(result.editability?.editable).toBe(true);
      const cols = result.editability!.columns;
      const idCol = cols.find((c) => c.sourceColumnName === 'id');
      const emailCol = cols.find((c) => c.sourceColumnName === 'email');
      const nomeCol = cols.find((c) => c.sourceColumnName === 'nome');
      const ativoCol = cols.find((c) => c.sourceColumnName === 'ativo');

      expect(idCol?.isAutoIncrement).toBe(true);
      expect(idCol?.hasDefault).toBe(true);
      expect(idCol?.isUnique).toBe(true);

      expect(emailCol?.isUnique).toBe(true);
      expect(emailCol?.isKeyColumn).toBe(false);

      expect(nomeCol?.isAutoIncrement).toBe(false);
      expect(nomeCol?.hasDefault).toBe(false);
      expect(nomeCol?.isUnique).toBe(false);

      expect(ativoCol?.hasDefault).toBe(true);
      expect(ativoCol?.defaultValue).toBe('true');
    });
  });

  describe('gridUpdateBuilder — INSERT, DELETE e lote ordenado', () => {
    it('gera INSERT parametrizado omitindo colunas DEFAULT/autoincremento nos 3 dialetos', () => {
      const pgInsert = buildParameterizedGridInsert(
        'postgresql',
        { schema: 'public', table: 'clientes' },
        {
          draftId: 'd1',
          values: [
            { column: 'id', value: 999 },
            { column: 'nome', value: "O'Brien" },
            { column: 'email', value: 'obrien@empresa.com' },
          ],
          omitColumns: ['id'],
        },
      );
      expect(pgInsert.sql).toBe(
        'INSERT INTO "public"."clientes" ("nome", "email") VALUES ($1, $2)',
      );
      expect(pgInsert.params).toEqual(["O'Brien", 'obrien@empresa.com']);

      const myInsert = buildParameterizedGridInsert(
        'mysql',
        { schema: 'loja', table: 'clientes' },
        {
          draftId: 'd2',
          values: [{ column: 'nome', value: 'Carlos' }],
          omitColumns: ['id'],
        },
      );
      expect(myInsert.sql).toBe('INSERT INTO `loja`.`clientes` (`nome`) VALUES (?)');
      expect(myInsert.params).toEqual(['Carlos']);

      const msInsert = buildParameterizedGridInsert(
        'mssql',
        { database: 'ERP', schema: 'dbo', table: 'clientes' },
        {
          draftId: 'd3',
          values: [{ column: 'nome', value: 'Diana' }],
          omitColumns: ['id'],
        },
      );
      expect(msInsert.sql).toBe('INSERT INTO [ERP].[dbo].[clientes] ([nome]) VALUES (@p1)');
      expect(msInsert.namedParams).toEqual([{ name: 'p1', value: 'Diana' }]);
    });

    it('gera DEFAULT VALUES (PG/MSSQL) e () VALUES () (MySQL) quando todas as colunas são omitidas', () => {
      expect(
        buildParameterizedGridInsert(
          'postgresql',
          { schema: 'public', table: 'seq_tbl' },
          { draftId: 'd1', values: [{ column: 'id', value: null }], omitColumns: ['id'] },
        ).sql,
      ).toBe('INSERT INTO "public"."seq_tbl" DEFAULT VALUES');

      expect(
        buildParameterizedGridInsert(
          'mssql',
          { schema: 'dbo', table: 'seq_tbl' },
          { draftId: 'd2', values: [], omitColumns: ['id'] },
        ).sql,
      ).toBe('INSERT INTO [dbo].[seq_tbl] DEFAULT VALUES');

      expect(
        buildParameterizedGridInsert(
          'mysql',
          { schema: 'loja', table: 'seq_tbl' },
          { draftId: 'd3', values: [], omitColumns: ['id'] },
        ).sql,
      ).toBe('INSERT INTO `loja`.`seq_tbl` () VALUES ()');
    });

    it('gera DELETE parametrizado com suporte a chave nula (IS NULL) e rejeita chave ausente', () => {
      const pgDelete = buildParameterizedGridDelete(
        'postgresql',
        { schema: 'public', table: 'itens' },
        {
          rowIndex: 3,
          keys: [
            { column: 'pedido_id', value: 55 },
            { column: 'sub_item', value: null },
          ],
        },
      );
      expect(pgDelete.sql).toBe(
        'DELETE FROM "public"."itens" WHERE "pedido_id" = $1 AND "sub_item" IS NULL',
      );
      expect(pgDelete.params).toEqual([55]);

      expect(() =>
        buildParameterizedGridDelete(
          'mysql',
          { table: 'itens' },
          { rowIndex: 0, keys: [] },
        ),
      ).toThrow(GridEditValidationError);
    });

    it('ordena mutações como DELETE → UPDATE → INSERT e valida affectedRows === 1', () => {
      const batch = buildParameterizedGridMutationBatch('postgresql', {
        target: { schema: 'public', table: 'clientes' },
        deletes: [{ rowIndex: 0, keys: [{ column: 'id', value: 1 }] }],
        updates: [
          {
            rowIndex: 1,
            keys: [{ column: 'id', value: 2 }],
            changes: [{ column: 'nome', value: 'Beto Silva' }],
          },
        ],
        inserts: [
          {
            draftId: 'd-new',
            values: [{ column: 'nome', value: 'Carla' }],
            omitColumns: ['id'],
          },
        ],
      });

      expect(batch.statements.map((s) => s.operation)).toEqual(['delete', 'update', 'insert']);
      expect(batch.deleteCount).toBe(1);
      expect(batch.updateCount).toBe(1);
      expect(batch.insertCount).toBe(1);
      expect(batch.updatedCells).toBe(1);

      expect(() => assertSingleAffectedRowForOperation(1, 'insert')).not.toThrow();
      expect(() => assertSingleAffectedRowForOperation(0, 'insert')).toThrow(
        GridEditValidationError,
      );
      expect(() => assertSingleAffectedRowForOperation(2, 'delete', 1)).toThrow(
        GridEditValidationError,
      );
      expect(() => assertSingleAffectedRowForOperation(0, 'delete', 0)).toThrow(
        GridEditValidationError,
      );

      expect(
        formatGridApplyEditsMessage(1, 2, false, { insertedRows: 1, deletedRows: 1 }),
      ).toContain('Re-execute a consulta');
    });
  });

  describe('gridInlineEdit — staging de inserção, duplicação, exclusão e segurança', () => {
    it('insere rascunho com colunas DEFAULT/autoincremento marcadas e permite alternar DEFAULT/NULL/valor', () => {
      const result = makeEditableResult();
      const { state: s1, draftRow } = insertGridDraftRow(
        createInitialGridStagingState(),
        result.editability!,
        { draftId: 'draft-1' },
      );

      expect(draftRow.useDefaultColumns.id).toBe(true);
      expect(draftRow.useDefaultColumns.ativo).toBe(true);
      expect(draftRow.useDefaultColumns.nome).toBeUndefined();

      const s2 = stageInsertedRowCellEdit(s1, {
        draftId: 'draft-1',
        columnName: 'email',
        value: 'novo@empresa.com',
      });
      const s3 = stageInsertedRowCellEdit(s2, {
        draftId: 'draft-1',
        columnName: 'nome',
        value: 'Novo Usuário',
      });
      const s4 = stageInsertedRowCellEdit(s3, {
        draftId: 'draft-1',
        columnName: 'ativo',
        value: false,
        useDefault: false,
      });

      const inserts = buildGridRowInsertsPayload(result, s4);
      expect(inserts).toHaveLength(1);
      expect(inserts[0].omitColumns).toEqual(['id']);
      expect(inserts[0].values).toEqual([
        { column: 'email', value: 'novo@empresa.com' },
        { column: 'nome', value: 'Novo Usuário' },
        { column: 'ativo', value: false },
        { column: 'r_e_c_n_o_', value: null },
      ]);

      const reverted = revertInsertedRow(s4, 'draft-1');
      expect(hasPendingGridEdits(reverted)).toBe(false);
    });

    it('duplica linha existente clonando valores editados e limpando PK, UNIQUE, autoincremento e R_E_C_N_O_', () => {
      const result = makeEditableResult();
      const edited = stageGridCellEdit(createInitialGridStagingState(), {
        rowIndex: 0,
        columnName: 'nome',
        sourceColumnName: 'nome',
        originalValue: 'Ana',
        newValue: 'Ana Paula',
      });

      const { draftRow } = duplicateGridRow(edited, {
        editability: result.editability!,
        sourceRow: result.rows[0],
        sourceRowIndex: 0,
        draftId: 'dup-1',
      });

      expect(draftRow.sourceRowIndex).toBe(0);
      expect(draftRow.values.nome).toBe('Ana Paula');
      expect(draftRow.values.ativo).toBe(true);
      // Limpas automaticamente
      expect(draftRow.values.id).toBeNull();
      expect(draftRow.useDefaultColumns.id).toBe(true);
      expect(draftRow.values.email).toBeNull();
      expect(draftRow.values.r_e_c_n_o_).toBeNull();
    });

    it('marca/desmarca exclusões, ignora edições em linhas excluídas, gera preview SQL e aplica no resultado', () => {
      const result = makeEditableResult();
      let staging = stageGridCellEdit(createInitialGridStagingState(), {
        rowIndex: 0,
        columnName: 'nome',
        sourceColumnName: 'nome',
        originalValue: 'Ana',
        newValue: 'Ana Editada',
      });
      staging = stageGridCellEdit(staging, {
        rowIndex: 1,
        columnName: 'nome',
        sourceColumnName: 'nome',
        originalValue: 'Beto',
        newValue: 'Beto Editado',
      });
      staging = markGridRowsForDelete(staging, [0], result.rows.length);
      staging = insertGridDraftRow(staging, result.editability!, { draftId: 'new-1' }).state;
      staging = stageInsertedRowCellEdit(staging, {
        draftId: 'new-1',
        columnName: 'email',
        value: 'clara@empresa.com',
      });

      const stats = getGridStagingStats(staging);
      expect(stats.deletedRowCount).toBe(1);
      expect(stats.editedCellCount).toBe(1); // edição da linha 0 ignorada pois está marcada para exclusão
      expect(stats.insertedRowCount).toBe(1);
      expect(stats.totalPendingCount).toBe(3);
      expect(formatGridStagingSummaryText(stats)).toContain('1 novo');
      expect(formatGridStagingSummaryText(stats)).toContain('1 célula alterada');
      expect(formatGridStagingSummaryText(stats)).toContain('1 para excluir');

      expect(buildGridRowDeletesPayload(result, staging)).toEqual([
        { rowIndex: 0, keys: [{ column: 'id', value: 1 }] },
      ]);
      expect(buildGridRowUpdatesPayload(result, staging)).toHaveLength(1);
      expect(buildGridRowUpdatesPayload(result, staging)[0].rowIndex).toBe(1);

      const preview = buildGridEditsPreviewSql({ engine: 'postgresql', result, staging });
      expect(preview.deleteCount).toBe(1);
      expect(preview.updateCount).toBe(1);
      expect(preview.insertCount).toBe(1);
      expect(preview.statements[0]).toBe('DELETE FROM "public"."clientes" WHERE "id" = 1;');
      expect(preview.statements[1]).toBe(
        'UPDATE "public"."clientes" SET "nome" = \'Beto Editado\' WHERE "id" = 2;',
      );
      expect(preview.statements[2]).toContain('INSERT INTO "public"."clientes"');

      const applied = applyStagedEditsToResult(result, staging);
      expect(applied.rowCount).toBe(1);
      expect(applied.rows[0].nome).toBe('Beto Editado');

      const toggled = toggleDeleteGridRow(staging, 0, result.rows.length);
      expect(getGridStagingStats(toggled).deletedRowCount).toBe(0);
      const remark = markGridRowsForDelete(toggled, [0, 1], result.rows.length);
      expect(getGridStagingStats(remark).deletedRowCount).toBe(2);
      const unmarked = unmarkGridRowsForDelete(remark, [0, 1]);
      expect(getGridStagingStats(unmarked).deletedRowCount).toBe(0);
    });

    it('exige confirmação reforçada em Produção quando houver exclusões pendentes (REC-015)', () => {
      const security = resolveGridSaveSecurityPolicy({
        environment: 'production',
        destructivePolicies: {
          development: 'disabled',
          staging: 'confirm',
          production: 'confirm',
        },
        hasDeletes: true,
      });

      expect(security.isBlocked).toBe(false);
      expect(security.requiresConfirmation).toBe(true);
      expect(security.requiresStrictConfirmation).toBe(true);
      expect(security.hasDeletes).toBe(true);
      expect(security.reason).toContain('CONFIRMAR');
    });
  });

  describe('Adaptadores — persistência transacional de DELETE + UPDATE + INSERT', () => {
    it('PostgreSQL executa lote misto em transação atômica e reverte tudo se DELETE afetar 0 linhas', async () => {
      const executed: { sql: string; params?: unknown[] }[] = [];
      let failDelete = false;

      const client = {
        query: vi.fn(async (text: string, params?: unknown[]) => {
          executed.push({ sql: text, params });
          if (text.startsWith('DELETE') && failDelete) {
            return { rowCount: 0, rows: [] };
          }
          return { rowCount: 1, rows: [] };
        }),
        release: vi.fn(),
      } as unknown as PoolClient;

      const pool = {
        connect: vi.fn(async () => client),
        end: vi.fn(async () => undefined),
      } as unknown as Pool;

      const adapter = new PostgresAdapter((_cfg: PoolConfig) => pool);
      await adapter.connect(
        makeConnectionConfig({ engine: 'postgresql' }),
        { host: '127.0.0.1', port: 5432 },
        'secret',
      );

      const res = await adapter.applyGridEdits('conn-crud-1', {
        target: { schema: 'public', table: 'clientes' },
        deletes: [{ rowIndex: 0, keys: [{ column: 'id', value: 1 }] }],
        updates: [
          {
            rowIndex: 1,
            keys: [{ column: 'id', value: 2 }],
            changes: [{ column: 'nome', value: 'Beto' }],
          },
        ],
        inserts: [
          {
            draftId: 'd1',
            values: [{ column: 'nome', value: 'Nova' }],
            omitColumns: ['id'],
          },
        ],
      });

      expect(res.deletedRows).toBe(1);
      expect(res.updatedRows).toBe(1);
      expect(res.insertedRows).toBe(1);
      expect(executed.map((e) => e.sql.split(' ')[0])).toEqual([
        'BEGIN',
        'DELETE',
        'UPDATE',
        'INSERT',
        'COMMIT',
      ]);

      executed.length = 0;
      failDelete = true;
      await expect(
        adapter.applyGridEdits('conn-crud-1', {
          target: { schema: 'public', table: 'clientes' },
          deletes: [{ rowIndex: 0, keys: [{ column: 'id', value: 999 }] }],
          updates: [],
        }),
      ).rejects.toThrow(GridEditValidationError);
      expect(executed.map((e) => e.sql)).toContain('ROLLBACK');
    });

    it('MySQL executa lote misto dentro da transação da aba com SAVEPOINT', async () => {
      const queries: string[] = [];
      const conn = {
        query: vi.fn(async (text: string) => {
          queries.push(text);
          return [{ affectedRows: 1 }, []];
        }),
        release: vi.fn(),
      } as unknown as PoolConnection;

      const pool = {
        query: vi.fn(async () => [[], []]),
        getConnection: vi.fn(async () => conn),
        end: vi.fn(async () => undefined),
      } as unknown as MysqlPool;

      const adapter = new MysqlAdapter(() => pool);
      await adapter.connect(
        makeConnectionConfig({ engine: 'mysql', port: 3306 }),
        { host: '127.0.0.1', port: 3306 },
        'secret',
      );

      const res = await adapter.applyGridEdits('conn-crud-1', {
        tabId: 'tab-1',
        useTransaction: true,
        target: { schema: 'app_db', table: 'clientes' },
        updates: [],
        inserts: [{ draftId: 'd1', values: [{ column: 'nome', value: 'A' }], omitColumns: [] }],
        deletes: [{ rowIndex: 0, keys: [{ column: 'id', value: 1 }] }],
      });

      expect(res.inTabTransaction).toBe(true);
      expect(res.insertedRows).toBe(1);
      expect(res.deletedRows).toBe(1);
      expect(queries.some((q) => q.startsWith('SAVEPOINT'))).toBe(true);
      expect(queries.some((q) => q.startsWith('RELEASE SAVEPOINT'))).toBe(true);
    });

    it('MSSQL executa DELETE + INSERT em transação atômica validando rowsAffected === 1', async () => {
      const executed: string[] = [];
      let shouldFailInsert = false;

      const tx = {
        begin: vi.fn(async () => {
          executed.push('BEGIN');
        }),
        commit: vi.fn(async () => {
          executed.push('COMMIT');
        }),
        rollback: vi.fn(async () => {
          executed.push('ROLLBACK');
        }),
        request: () => {
          const req = {
            input: vi.fn(() => req),
            query: vi.fn(async (text: string) => {
              executed.push(text.split(' ')[0]);
              if (text.startsWith('INSERT') && shouldFailInsert) {
                return { rowsAffected: [2] };
              }
              return { rowsAffected: [1] };
            }),
          };
          return req;
        },
      } as unknown as sql.Transaction;

      const pool = {
        connected: true,
        connect: vi.fn(async () => pool),
        close: vi.fn(async () => undefined),
        request: () => ({
          query: vi.fn(async () => ({ recordset: [{ ok: 1 }] })),
        }),
      } as unknown as sql.ConnectionPool;

      const adapter = new MssqlAdapter(
        () => pool,
        () => tx,
      );
      await adapter.connect(
        makeConnectionConfig({ engine: 'mssql', port: 1433 }),
        { host: '127.0.0.1', port: 1433 },
        'secret',
      );

      const okRes = await adapter.applyGridEdits('conn-crud-1', {
        target: { schema: 'dbo', table: 'clientes' },
        updates: [],
        deletes: [{ rowIndex: 0, keys: [{ column: 'id', value: 1 }] }],
        inserts: [{ draftId: 'd1', values: [{ column: 'nome', value: 'M' }], omitColumns: ['id'] }],
      });

      expect(okRes.deletedRows).toBe(1);
      expect(okRes.insertedRows).toBe(1);
      expect(executed).toEqual(['BEGIN', 'DELETE', 'INSERT', 'COMMIT']);

      executed.length = 0;
      shouldFailInsert = true;
      await expect(
        adapter.applyGridEdits('conn-crud-1', {
          target: { schema: 'dbo', table: 'clientes' },
          updates: [],
          inserts: [{ draftId: 'd2', values: [{ column: 'nome', value: 'M' }], omitColumns: [] }],
        }),
      ).rejects.toThrow(GridEditValidationError);
      expect(executed).toContain('ROLLBACK');
    });
  });
});
