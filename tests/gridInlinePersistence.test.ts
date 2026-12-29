import { EventEmitter } from 'events';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { Pool, PoolClient, PoolConfig } from 'pg';
import type { Pool as MysqlPool, PoolConnection } from 'mysql2/promise';
import sql from 'mssql';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdapterRegistry } from '../src/main/adapters/adapterRegistry';
import {
  assertSingleAffectedRow,
  buildParameterizedGridUpdate,
  buildParameterizedGridUpdateBatch,
  formatEditableTableTarget,
  GridEditValidationError,
} from '../src/main/adapters/gridUpdateBuilder';
import { MssqlAdapter } from '../src/main/adapters/mssqlAdapter';
import { MysqlAdapter } from '../src/main/adapters/mysqlAdapter';
import { PostgresAdapter } from '../src/main/adapters/postgresAdapter';
import { ConnectionManager } from '../src/main/connections/connectionManager';
import { ConnectionRepository } from '../src/main/connections/connectionRepository';
import { SecretStore, type CipherBackend } from '../src/main/security/secretStore';
import type { TunnelOpener } from '../src/main/ssh/sshTunnelManager';
import type {
  ConnectionConfig,
  DatabaseAdapter,
  GridApplyEditsRequest,
  GridApplyEditsResult,
} from '../src/shared/database';

function makeConnectionConfig(overrides: Partial<ConnectionConfig> = {}): ConnectionConfig {
  return {
    id: 'conn-1',
    name: 'Conexão Teste',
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
    createdAt: '2026-12-29T00:00:00.000Z',
    updatedAt: '2026-12-29T00:00:00.000Z',
    ...overrides,
  };
}

describe('REC-050 (INB-011) — Persistência parametrizada e introspecção de chaves', () => {
  describe('gridUpdateBuilder — geração 100% parametrizada e validações', () => {
    it('gera UPDATE parametrizado para PostgreSQL ($1), MySQL (?) e MSSQL (@p1) sem interpolar valores', () => {
      const malicious = "'; DROP TABLE clientes; --";

      const pgStmt = buildParameterizedGridUpdate(
        'postgresql',
        { schema: 'public', table: 'clientes' },
        {
          rowIndex: 0,
          keys: [{ column: 'id', value: 42 }],
          changes: [
            { column: 'nome', value: malicious },
            { column: 'observacao', value: null },
          ],
        },
      );
      expect(pgStmt.sql).toBe(
        'UPDATE "public"."clientes" SET "nome" = $1, "observacao" = $2 WHERE "id" = $3',
      );
      expect(pgStmt.params).toEqual([malicious, null, 42]);
      expect(pgStmt.sql).not.toContain('DROP TABLE');

      const myStmt = buildParameterizedGridUpdate(
        'mysql',
        { schema: 'loja', table: 'produtos' },
        {
          rowIndex: 1,
          keys: [
            { column: 'filial', value: '01' },
            { column: 'codigo', value: 'P100' },
          ],
          changes: [{ column: 'preco', value: 199.9 }],
        },
      );
      expect(myStmt.sql).toBe(
        'UPDATE `loja`.`produtos` SET `preco` = ? WHERE `filial` = ? AND `codigo` = ?',
      );
      expect(myStmt.params).toEqual([199.9, '01', 'P100']);

      const msStmt = buildParameterizedGridUpdate(
        'mssql',
        { database: 'ERP', schema: 'dbo', table: 'SA1010' },
        {
          rowIndex: 2,
          keys: [{ column: 'R_E_C_N_O_', value: 1050 }],
          changes: [{ column: 'A1_NOME', value: 'ACME LTDA' }],
        },
      );
      expect(msStmt.sql).toBe(
        'UPDATE [ERP].[dbo].[SA1010] SET [A1_NOME] = @p1 WHERE [R_E_C_N_O_] = @p2',
      );
      expect(msStmt.namedParams).toEqual([
        { name: 'p1', value: 'ACME LTDA' },
        { name: 'p2', value: 1050 },
      ]);
    });

    it('trata chave nula com IS NULL no WHERE e formata alvo MSSQL sem schema', () => {
      expect(formatEditableTableTarget('mssql', { database: 'ERP', table: 'SA1010' })).toBe(
        '[ERP]..[SA1010]',
      );

      const stmt = buildParameterizedGridUpdate(
        'postgresql',
        { schema: 'public', table: 'itens' },
        {
          rowIndex: 0,
          keys: [
            { column: 'lote', value: 'L1' },
            { column: 'sublote', value: null },
          ],
          changes: [{ column: 'qtd', value: 5 }],
        },
      );
      expect(stmt.sql).toBe(
        'UPDATE "public"."itens" SET "qtd" = $1 WHERE "lote" = $2 AND "sublote" IS NULL',
      );
      expect(stmt.params).toEqual([5, 'L1']);
    });

    it('rejeita lotes inválidos, chaves ausentes, colunas duplicadas e affectedRows !== 1', () => {
      expect(() =>
        buildParameterizedGridUpdateBatch('postgresql', {
          target: { table: 'clientes' },
          updates: [],
        }),
      ).toThrow(GridEditValidationError);

      expect(() =>
        buildParameterizedGridUpdate(
          'mysql',
          { table: 'clientes' },
          { rowIndex: 0, keys: [], changes: [{ column: 'nome', value: 'A' }] },
        ),
      ).toThrow(GridEditValidationError);

      expect(() =>
        buildParameterizedGridUpdate(
          'mssql',
          { table: 'clientes' },
          {
            rowIndex: 0,
            keys: [{ column: 'id', value: 1 }],
            changes: [
              { column: 'nome', value: 'A' },
              { column: 'NOME', value: 'B' },
            ],
          },
        ),
      ).toThrow(GridEditValidationError);

      expect(() => assertSingleAffectedRow(1, 0)).not.toThrow();
      expect(() => assertSingleAffectedRow(0, 0)).toThrow(GridEditValidationError);
      expect(() => assertSingleAffectedRow(2, 1)).toThrow(/afetaria 2 linhas/);
    });
  });

  describe('PostgresAdapter — introspecção de editabilidade e applyGridEdits', () => {
    it('popula metadados de editabilidade com PK, UNIQUE R_E_C_N_O_ e VIEW somente leitura', async () => {
      let catalogQueriesCount = 0;

      const pgFactory = (_cfg: PoolConfig): Pool => {
        const mockClient: Partial<PoolClient> = {
          query: vi.fn().mockImplementation(async (text: string) => {
            if (text.includes('pg_backend_pid')) return { rows: [{ pid: 901 }], fields: [] };
            if (text.startsWith('FETCH')) {
              if (text.includes('_south_cur')) {
                return {
                  rows: [{ r_e_c_n_o_: 100, nome: 'Cliente A' }],
                  fields: [
                    { name: 'r_e_c_n_o_', dataTypeID: 20 },
                    { name: 'nome', dataTypeID: 1043 },
                  ],
                };
              }
            }
            return { rows: [], fields: [], rowCount: 0 };
          }) as unknown as PoolClient['query'],
          release: vi.fn(),
        };

        const mockPool: Partial<Pool> = {
          connect: vi.fn().mockResolvedValue(mockClient),
          query: vi.fn().mockImplementation(async (text: string, params?: unknown[]) => {
            catalogQueriesCount += 1;
            if (text.includes('FROM pg_class c') && text.includes('relkind::text')) {
              const target = String(params?.[1] ?? '').toLowerCase();
              if (target === 'vw_clientes') {
                return { rows: [{ schema_name: 'public', object_name: 'vw_clientes', relkind: 'v' }] };
              }
              return { rows: [{ schema_name: 'public', object_name: 'sa1010', relkind: 'r' }] };
            }
            if (text.includes('information_schema.columns')) {
              return {
                rows: [
                  {
                    column_name: 'r_e_c_n_o_',
                    data_type: 'bigint',
                    udt_name: 'int8',
                    is_nullable: 'NO',
                    column_default: null,
                    character_maximum_length: null,
                    numeric_precision: null,
                    numeric_scale: null,
                  },
                  {
                    column_name: 'nome',
                    data_type: 'character varying',
                    udt_name: 'varchar',
                    is_nullable: 'NO',
                    column_default: null,
                    character_maximum_length: 100,
                    numeric_precision: null,
                    numeric_scale: null,
                  },
                ],
              };
            }
            if (text.includes('information_schema.table_constraints')) {
              return { rows: [] };
            }
            if (text.includes('FROM pg_class t') && text.includes('pg_index')) {
              return {
                rows: [
                  {
                    index_name: 'sa1010_uk_recno',
                    is_unique: true,
                    is_primary: false,
                    columns: ['r_e_c_n_o_'],
                  },
                ],
              };
            }
            return { rows: [] };
          }) as unknown as Pool['query'],
          end: vi.fn().mockResolvedValue(undefined),
        };
        return mockPool as Pool;
      };

      const adapter = new PostgresAdapter(pgFactory);
      await adapter.connect(
        makeConnectionConfig({ id: 'pg-meta', engine: 'postgresql' }),
        { host: '127.0.0.1', port: 5432 },
        'pw',
      );

      // 1) Tabela com índice UNIQUE em r_e_c_n_o_
      const editableRes = await adapter.executeQuery(
        'pg-meta',
        'SELECT r_e_c_n_o_, nome FROM public.sa1010',
      );
      expect(editableRes.editability?.editable).toBe(true);
      expect(editableRes.editability?.keyKind).toBe('unique_index');
      expect(editableRes.editability?.keyColumns).toEqual(['r_e_c_n_o_']);
      expect(editableRes.editability?.target).toEqual({ schema: 'public', table: 'sa1010' });

      // 2) VIEW retorna somente leitura
      const viewRes = await adapter.executeQuery(
        'pg-meta',
        'SELECT r_e_c_n_o_, nome FROM public.vw_clientes',
      );
      expect(viewRes.editability?.editable).toBe(false);
      expect(viewRes.editability?.reasonCode).toBe('view_or_non_base_table');

      // 3) JOIN retorna somente leitura sem consultar catálogo
      const beforeJoinCount = catalogQueriesCount;
      const joinRes = await adapter.executeQuery(
        'pg-meta',
        'SELECT a.r_e_c_n_o_, a.nome FROM sa1010 a JOIN pedidos p ON p.cli = a.r_e_c_n_o_',
      );
      expect(joinRes.editability?.editable).toBe(false);
      expect(joinRes.editability?.reasonCode).toBe('multiple_tables_or_join');
      expect(catalogQueriesCount).toBe(beforeJoinCount);

      await adapter.disconnect('pg-meta');
    });

    it('executa lote em Auto-commit com BEGIN/COMMIT, rollback integral quando affectedRows !== 1 e SAVEPOINT na transação da aba (REC-014)', async () => {
      const clientLogs: Array<{
        queries: Array<{ text: string; params?: unknown[] }>;
        released: boolean;
      }> = [];
      let rowCountOverride: number[] = [1, 1];

      const pgFactory = (_cfg: PoolConfig): Pool => {
        const mockPool: Partial<Pool> = {
          connect: vi.fn().mockImplementation(async () => {
            const log = { queries: [] as Array<{ text: string; params?: unknown[] }>, released: false };
            clientLogs.push(log);
            const mockClient: Partial<PoolClient> = {
              query: vi.fn().mockImplementation(async (text: string, params?: unknown[]) => {
                log.queries.push({ text, params });
                if (text.includes('pg_backend_pid')) return { rows: [{ pid: 777 }], fields: [] };
                if (text.startsWith('UPDATE ')) {
                  const next = rowCountOverride.shift() ?? 1;
                  return { rows: [], fields: [], rowCount: next };
                }
                return { rows: [], fields: [], rowCount: 0 };
              }) as unknown as PoolClient['query'],
              release: vi.fn(() => {
                log.released = true;
              }),
            };
            return mockClient as PoolClient;
          }),
          query: vi.fn().mockResolvedValue({ rows: [] }) as unknown as Pool['query'],
          end: vi.fn().mockResolvedValue(undefined),
        };
        return mockPool as Pool;
      };

      const adapter = new PostgresAdapter(pgFactory);
      await adapter.connect(
        makeConnectionConfig({ id: 'pg-upd', engine: 'postgresql' }),
        { host: '127.0.0.1', port: 5432 },
        'pw',
      );

      // 1) Auto-commit com sucesso (2 linhas)
      rowCountOverride = [1, 1];
      const autoOk = await adapter.applyGridEdits('pg-upd', {
        target: { schema: 'public', table: 'clientes' },
        updates: [
          {
            rowIndex: 0,
            keys: [{ column: 'id', value: 1 }],
            changes: [{ column: 'nome', value: 'Ana' }],
          },
          {
            rowIndex: 1,
            keys: [{ column: 'id', value: 2 }],
            changes: [{ column: 'nome', value: 'Bruno' }],
          },
        ],
      });
      expect(autoOk.updatedRows).toBe(2);
      expect(autoOk.updatedCells).toBe(2);
      expect(autoOk.inTabTransaction).toBe(false);
      // clientLogs[0] = connect test; clientLogs[1] = auto-commit batch
      const autoClient = clientLogs[1];
      expect(autoClient.queries.map((q) => q.text)).toEqual([
        'BEGIN',
        'UPDATE "public"."clientes" SET "nome" = $1 WHERE "id" = $2',
        'UPDATE "public"."clientes" SET "nome" = $1 WHERE "id" = $2',
        'COMMIT',
      ]);
      expect(autoClient.queries[1].params).toEqual(['Ana', 1]);
      expect(autoClient.queries[2].params).toEqual(['Bruno', 2]);
      expect(autoClient.released).toBe(true);

      // 2) Auto-commit com erro de integridade na 2ª linha (affectedRows = 2) -> ROLLBACK integral
      rowCountOverride = [1, 2];
      await expect(
        adapter.applyGridEdits('pg-upd', {
          target: { schema: 'public', table: 'clientes' },
          updates: [
            { rowIndex: 0, keys: [{ column: 'id', value: 1 }], changes: [{ column: 'nome', value: 'X' }] },
            { rowIndex: 1, keys: [{ column: 'id', value: 2 }], changes: [{ column: 'nome', value: 'Y' }] },
          ],
        }),
      ).rejects.toThrow(/afetaria 2 linhas/);
      const rollbackClient = clientLogs[2];
      expect(rollbackClient.queries.map((q) => q.text)).toEqual([
        'BEGIN',
        'UPDATE "public"."clientes" SET "nome" = $1 WHERE "id" = $2',
        'UPDATE "public"."clientes" SET "nome" = $1 WHERE "id" = $2',
        'ROLLBACK',
      ]);
      expect(rollbackClient.released).toBe(true);

      // 3) Modo Manual/Inteligente (REC-014): executa na transação da aba com SAVEPOINT e mantém transação aberta
      await adapter.beginTransaction('pg-upd', 'tab-1', { isolationLevel: 'repeatable_read' });
      const txClient = clientLogs[3];
      rowCountOverride = [1];
      const txOk = await adapter.applyGridEdits('pg-upd', {
        tabId: 'tab-1',
        useTransaction: true,
        target: { schema: 'public', table: 'clientes' },
        updates: [
          { rowIndex: 0, keys: [{ column: 'id', value: 10 }], changes: [{ column: 'ativo', value: false }] },
        ],
      });
      expect(txOk.inTabTransaction).toBe(true);
      expect(txClient.queries.map((q) => q.text)).toContain('SAVEPOINT _south_grid_edit');
      expect(txClient.queries.map((q) => q.text)).toContain('RELEASE SAVEPOINT _south_grid_edit');
      expect(txClient.queries.some((q) => q.text === 'COMMIT')).toBe(false);
      expect(txClient.released).toBe(false);

      // Erro de affectedRows = 0 dentro da transação da aba -> ROLLBACK TO SAVEPOINT (preserva transação aberta)
      rowCountOverride = [0];
      await expect(
        adapter.applyGridEdits('pg-upd', {
          tabId: 'tab-1',
          useTransaction: true,
          target: { schema: 'public', table: 'clientes' },
          updates: [
            { rowIndex: 0, keys: [{ column: 'id', value: 999 }], changes: [{ column: 'ativo', value: true }] },
          ],
        }),
      ).rejects.toThrow(/não foi encontrado/);
      expect(txClient.queries.map((q) => q.text)).toContain('ROLLBACK TO SAVEPOINT _south_grid_edit');
      expect(txClient.released).toBe(false);

      await adapter.commitTransaction('pg-upd', 'tab-1');
      expect(txClient.queries.map((q) => q.text)).toContain('COMMIT');
      expect(txClient.released).toBe(true);

      await adapter.disconnect('pg-upd');
    });
  });

  describe('MysqlAdapter — introspecção de editabilidade e applyGridEdits', () => {
    it('popula metadados com PK/UNIQUE (R_E_C_N_O_) e executa UPDATE parametrizado (?) em Auto-commit e transação da aba', async () => {
      const connLogs: Array<{
        queries: Array<{ sql: string; params?: unknown[] }>;
        released: boolean;
      }> = [];
      let affectedQueue: number[] = [1];

      const adapter = new MysqlAdapter(() => {
        const pool: Partial<MysqlPool> = {
          getConnection: vi.fn().mockImplementation(async () => {
            const log = { queries: [] as Array<{ sql: string; params?: unknown[] }>, released: false };
            connLogs.push(log);
            const conn: Partial<PoolConnection> = {
              threadId: connLogs.length,
              query: vi.fn().mockImplementation(async (sqlText: string, params?: unknown[]) => {
                log.queries.push({ sql: sqlText, params });
                if (sqlText.startsWith('SELECT ')) {
                  return [
                    [{ R_E_C_N_O_: 55, descricao: 'Item A' }],
                    [
                      { name: 'R_E_C_N_O_', columnType: 8 },
                      { name: 'descricao', columnType: 253 },
                    ],
                  ];
                }
                if (sqlText.startsWith('UPDATE ')) {
                  const affectedRows = affectedQueue.shift() ?? 1;
                  return [{ affectedRows }, []];
                }
                return [{ affectedRows: 0 }, []];
              }) as unknown as PoolConnection['query'],
              release: vi.fn(() => {
                log.released = true;
              }),
              destroy: vi.fn(),
            };
            return conn as PoolConnection;
          }),
          query: vi.fn().mockImplementation(async (sqlText: string) => {
            if (sqlText.includes('FROM information_schema.tables')) {
              return [[{ table_name: 'itens', table_schema: 'loja', table_type: 'BASE TABLE' }], []];
            }
            if (sqlText.includes('FROM information_schema.columns')) {
              return [
                [
                  {
                    column_name: 'R_E_C_N_O_',
                    column_type: 'bigint',
                    is_nullable: 'NO',
                    column_default: null,
                    column_key: 'UNI',
                  },
                  {
                    column_name: 'descricao',
                    column_type: 'varchar(120)',
                    is_nullable: 'NO',
                    column_default: null,
                    column_key: '',
                  },
                ],
                [],
              ];
            }
            if (sqlText.includes('FROM information_schema.key_column_usage')) {
              return [[], []];
            }
            if (sqlText.includes('FROM information_schema.statistics')) {
              return [
                [
                  {
                    index_name: 'uk_itens_recno',
                    non_unique: 0,
                    column_name: 'R_E_C_N_O_',
                    seq_in_index: 1,
                  },
                ],
                [],
              ];
            }
            return [[], []];
          }) as unknown as MysqlPool['query'],
          end: vi.fn().mockResolvedValue(undefined),
        };
        return pool as MysqlPool;
      });

      await adapter.connect(
        makeConnectionConfig({ id: 'my-ed', engine: 'mysql', port: 3306, database: 'loja' }),
        { host: '127.0.0.1', port: 3306 },
        'pw',
      );

      // 1) Introspecção via executeQuery
      const selectRes = await adapter.executeQuery('my-ed', 'SELECT R_E_C_N_O_, descricao FROM itens');
      expect(selectRes.editability?.editable).toBe(true);
      expect(selectRes.editability?.keyKind).toBe('unique_index');
      expect(selectRes.editability?.keyColumns).toEqual(['R_E_C_N_O_']);

      // 2) Auto-commit com erro na 2ª linha -> ROLLBACK atômico
      affectedQueue = [1, 0];
      await expect(
        adapter.applyGridEdits('my-ed', {
          target: { schema: 'loja', table: 'itens' },
          updates: [
            { rowIndex: 0, keys: [{ column: 'R_E_C_N_O_', value: 55 }], changes: [{ column: 'descricao', value: 'Novo' }] },
            { rowIndex: 1, keys: [{ column: 'R_E_C_N_O_', value: 99 }], changes: [{ column: 'descricao', value: 'Outro' }] },
          ],
        }),
      ).rejects.toThrow(/não foi encontrado/);

      const autoFailConn = connLogs[2];
      expect(autoFailConn.queries.map((q) => q.sql)).toEqual([
        'USE `loja`',
        'START TRANSACTION',
        'UPDATE `loja`.`itens` SET `descricao` = ? WHERE `R_E_C_N_O_` = ?',
        'UPDATE `loja`.`itens` SET `descricao` = ? WHERE `R_E_C_N_O_` = ?',
        'ROLLBACK',
      ]);
      expect(autoFailConn.queries[2].params).toEqual(['Novo', 55]);
      expect(autoFailConn.released).toBe(true);

      // 3) Modo Inteligente (REC-014): abre transação da aba automaticamente e mantém aberta
      affectedQueue = [1];
      const smartRes = await adapter.applyGridEdits('my-ed', {
        tabId: 'tab-my-1',
        useTransaction: true,
        isolationLevel: 'read_committed',
        target: { schema: 'loja', table: 'itens' },
        updates: [
          { rowIndex: 0, keys: [{ column: 'R_E_C_N_O_', value: 55 }], changes: [{ column: 'descricao', value: 'Atualizado' }] },
        ],
      });
      expect(smartRes.inTabTransaction).toBe(true);
      const txConn = connLogs[3];
      expect(txConn.queries.map((q) => q.sql)).toContain('START TRANSACTION');
      expect(txConn.queries.map((q) => q.sql)).toContain('SAVEPOINT _south_grid_edit');
      expect(txConn.queries.map((q) => q.sql)).toContain('RELEASE SAVEPOINT _south_grid_edit');
      expect(txConn.queries.some((q) => q.sql === 'COMMIT')).toBe(false);
      expect(txConn.released).toBe(false);

      await adapter.commitTransaction('my-ed', 'tab-my-1');
      expect(txConn.queries.map((q) => q.sql)).toContain('COMMIT');
      expect(txConn.released).toBe(true);

      await adapter.disconnect('my-ed');
    });
  });

  describe('MssqlAdapter — introspecção de editabilidade (incluindo R_E_C_N_O_) e applyGridEdits', () => {
    it('identifica tabela Protheus com R_E_C_N_O_, executa UPDATE com @p1 e valida rowsAffected[0] === 1 em Auto-commit e transação da aba', async () => {
      interface RecordedTx {
        committed: boolean;
        rolledBack: boolean;
        executions: Array<{ sql: string; inputs: Array<{ name: string; value: unknown }> }>;
      }
      const createdTxs: RecordedTx[] = [];
      let rowsAffectedQueue: number[][] = [[1, 1]];

      const createPoolRequest = () => {
        const emitter = new EventEmitter() as EventEmitter & {
          stream: boolean;
          arrayRowMode: boolean;
          cancel: () => void;
          input: (name: string, typeOrVal?: unknown, val?: unknown) => unknown;
          query: (sqlText: string) => Promise<{ recordset: Array<Record<string, unknown>> }>;
        };
        emitter.stream = false;
        emitter.arrayRowMode = false;
        emitter.cancel = vi.fn();
        emitter.input = vi.fn().mockReturnValue(emitter);
        emitter.query = vi.fn().mockImplementation(async (sqlText: string) => {
          if (emitter.stream) {
            queueMicrotask(() => {
              emitter.emit('recordset', [
                { name: 'R_E_C_N_O_', type: { name: 'BigInt' } },
                { name: 'A1_NOME', type: { name: 'VarChar' } },
              ]);
              emitter.emit('row', [1001, 'EMPRESA ALFA']);
              emitter.emit('done', {});
            });
            return { recordset: [] };
          }
          if (sqlText.includes('FROM sys.objects o') && sqlText.includes('o.type AS object_type')) {
            return {
              recordset: [{ schema_name: 'dbo', object_name: 'SA1010', object_type: 'U ' }],
            };
          }
          if (sqlText.includes('FROM sys.columns c')) {
            return {
              recordset: [
                {
                  column_name: 'R_E_C_N_O_',
                  data_type: 'bigint',
                  max_length: 8,
                  precision: 19,
                  scale: 0,
                  is_nullable: false,
                  default_definition: null,
                },
                {
                  column_name: 'A1_NOME',
                  data_type: 'varchar',
                  max_length: 60,
                  precision: 0,
                  scale: 0,
                  is_nullable: false,
                  default_definition: null,
                },
              ],
            };
          }
          if (sqlText.includes('FROM sys.indexes i') && sqlText.includes('i.has_filter = 0')) {
            return {
              recordset: [
                {
                  index_name: 'SA1010_UNQ_RECNO',
                  is_unique: true,
                  is_primary_key: false,
                  column_name: 'R_E_C_N_O_',
                },
              ],
            };
          }
          if (sqlText.includes('AND i.is_primary_key = 1')) {
            return { recordset: [] };
          }
          if (sqlText.includes('FROM sys.foreign_key_columns')) {
            return { recordset: [] };
          }
          return { recordset: [] };
        });
        return emitter;
      };

      const poolFactory = () => {
        const mockPool = {
          connect: vi.fn().mockResolvedValue(undefined),
          close: vi.fn().mockResolvedValue(undefined),
          request: vi.fn(() => createPoolRequest()),
        };
        return mockPool as unknown as sql.ConnectionPool;
      };

      const txFactory = () => {
        const rec: RecordedTx = { committed: false, rolledBack: false, executions: [] };
        createdTxs.push(rec);
        const mockTx = {
          begin: vi.fn().mockResolvedValue(undefined),
          commit: vi.fn().mockImplementation(async () => {
            rec.committed = true;
          }),
          rollback: vi.fn().mockImplementation(async () => {
            rec.rolledBack = true;
          }),
          request: vi.fn(() => {
            const inputs: Array<{ name: string; value: unknown }> = [];
            const req = {
              input: vi.fn((name: string, value: unknown) => {
                inputs.push({ name, value });
                return req;
              }),
              query: vi.fn(async (sqlText: string) => {
                rec.executions.push({ sql: sqlText, inputs: [...inputs] });
                if (sqlText.startsWith('UPDATE ')) {
                  const rowsAffected = rowsAffectedQueue.shift() ?? [1];
                  return { rowsAffected, recordset: [] };
                }
                return { rowsAffected: [0], recordset: [] };
              }),
            };
            return req;
          }),
        };
        return mockTx as unknown as sql.Transaction;
      };

      const adapter = new MssqlAdapter(poolFactory, txFactory);
      await adapter.connect(
        makeConnectionConfig({ id: 'ms-ed', engine: 'mssql', port: 1433, database: 'ERP' }),
        { host: '127.0.0.1', port: 1433 },
        'pw',
      );

      // 1) Introspecção via executeQuery com WITH (NOLOCK)
      const selectRes = await adapter.executeQuery(
        'ms-ed',
        'SELECT R_E_C_N_O_, A1_NOME FROM dbo.SA1010 WITH (NOLOCK)',
      );
      expect(selectRes.editability?.editable).toBe(true);
      expect(selectRes.editability?.keyKind).toBe('unique_index');
      expect(selectRes.editability?.keyColumns).toEqual(['R_E_C_N_O_']);
      expect(selectRes.editability?.target).toEqual({ schema: 'dbo', table: 'SA1010' });

      // 2) Auto-commit com trigger (rowsAffected = [1, 1]) -> aceita pois UPDATE afetou 1 linha
      rowsAffectedQueue = [[1, 1]];
      const autoRes = await adapter.applyGridEdits('ms-ed', {
        target: { schema: 'dbo', table: 'SA1010' },
        updates: [
          {
            rowIndex: 0,
            keys: [{ column: 'R_E_C_N_O_', value: 1001 }],
            changes: [{ column: 'A1_NOME', value: 'EMPRESA BETA' }],
          },
        ],
      });
      expect(autoRes.inTabTransaction).toBe(false);
      expect(autoRes.updatedRows).toBe(1);
      expect(createdTxs[0].committed).toBe(true);
      expect(createdTxs[0].rolledBack).toBe(false);
      expect(createdTxs[0].executions[0]).toEqual({
        sql: 'UPDATE [dbo].[SA1010] SET [A1_NOME] = @p1 WHERE [R_E_C_N_O_] = @p2',
        inputs: [
          { name: 'p1', value: 'EMPRESA BETA' },
          { name: 'p2', value: 1001 },
        ],
      });

      // 3) Auto-commit com affectedRows = 2 -> rollback atômico
      rowsAffectedQueue = [[2]];
      await expect(
        adapter.applyGridEdits('ms-ed', {
          target: { schema: 'dbo', table: 'SA1010' },
          updates: [
            {
              rowIndex: 0,
              keys: [{ column: 'R_E_C_N_O_', value: 1001 }],
              changes: [{ column: 'A1_NOME', value: 'DUPLICADO' }],
            },
          ],
        }),
      ).rejects.toThrow(/afetaria 2 linhas/);
      expect(createdTxs[1].committed).toBe(false);
      expect(createdTxs[1].rolledBack).toBe(true);

      // 4) Modo Manual/Inteligente (REC-014): usa transação da aba com SAVE TRANSACTION
      await adapter.beginTransaction('ms-ed', 'tab-ms-1', { isolationLevel: 'read_committed' });
      rowsAffectedQueue = [[1]];
      const txRes = await adapter.applyGridEdits('ms-ed', {
        tabId: 'tab-ms-1',
        useTransaction: true,
        target: { schema: 'dbo', table: 'SA1010' },
        updates: [
          {
            rowIndex: 0,
            keys: [{ column: 'R_E_C_N_O_', value: 1001 }],
            changes: [{ column: 'A1_NOME', value: 'EMPRESA GAMA' }],
          },
        ],
      });
      expect(txRes.inTabTransaction).toBe(true);
      expect(createdTxs[2].committed).toBe(false);
      expect(createdTxs[2].executions.map((e) => e.sql)).toEqual([
        'SAVE TRANSACTION _south_grid_edit',
        'UPDATE [dbo].[SA1010] SET [A1_NOME] = @p1 WHERE [R_E_C_N_O_] = @p2',
      ]);

      // Erro dentro da transação da aba -> ROLLBACK TRANSACTION _south_grid_edit sem derrubar a aba
      rowsAffectedQueue = [[0]];
      await expect(
        adapter.applyGridEdits('ms-ed', {
          tabId: 'tab-ms-1',
          useTransaction: true,
          target: { schema: 'dbo', table: 'SA1010' },
          updates: [
            {
              rowIndex: 0,
              keys: [{ column: 'R_E_C_N_O_', value: 9999 }],
              changes: [{ column: 'A1_NOME', value: 'INEXISTENTE' }],
            },
          ],
        }),
      ).rejects.toThrow(/não foi encontrado/);
      expect(createdTxs[2].executions.map((e) => e.sql)).toContain(
        'ROLLBACK TRANSACTION _south_grid_edit',
      );
      expect(createdTxs[2].rolledBack).toBe(false);

      await adapter.disconnect('ms-ed');
    });
  });

  describe('ConnectionManager e canal IPC QUERY_APPLY_GRID_EDITS', () => {
    let tempDir: string;
    let manager: ConnectionManager;
    let mockAdapter: DatabaseAdapter;

    beforeEach(() => {
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'south-grid-edits-test-'));
      const cipher: CipherBackend = {
        isAvailable: () => true,
        encrypt: (plain) => Buffer.from(plain, 'utf8').toString('base64'),
        decrypt: (enc) => Buffer.from(enc, 'base64').toString('utf8'),
      };
      const repo = new ConnectionRepository(tempDir, new SecretStore(tempDir, cipher));
      mockAdapter = {
        engine: 'postgresql',
        testConnection: vi.fn(),
        listDatabases: vi.fn().mockResolvedValue(['app_db']),
        connect: vi.fn().mockResolvedValue(undefined),
        disconnect: vi.fn().mockResolvedValue(undefined),
        listObjects: vi.fn().mockResolvedValue([]),
        getObjectDetails: vi.fn(),
        executeQuery: vi.fn(),
        applyGridEdits: vi
          .fn()
          .mockImplementation(
            async (_connId: string, req: Omit<GridApplyEditsRequest, 'connectionId'>) => {
              return {
                updatedRows: req.updates.length,
                updatedCells: req.updates.reduce((acc, u) => acc + u.changes.length, 0),
                executionTimeMs: 5,
                inTabTransaction: Boolean(req.useTransaction),
                message: 'ok',
              } satisfies GridApplyEditsResult;
            },
          ),
      };
      const tunnelOpener: TunnelOpener = { openTunnel: vi.fn() };
      manager = new ConnectionManager(repo, new AdapterRegistry([mockAdapter]), tunnelOpener);
    });

    afterEach(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    it('delega applyGridEdits ao adaptador e rastreia transação pendente somente quando inTabTransaction === true', async () => {
      const saved = manager.saveConnection({
        name: 'PG Edits',
        engine: 'postgresql',
        environment: 'production',
        host: 'localhost',
        port: 5432,
        database: 'app_db',
        username: 'postgres',
        password: 'pw',
        ssl: { enabled: false, rejectUnauthorized: true },
        ssh: { enabled: false, host: '', port: 22, username: '', authMethod: 'password' },
      });

      await manager.connect(saved.id);

      // Auto-commit não marca transação aberta
      const autoRes = await manager.applyGridEdits({
        connectionId: saved.id,
        tabId: 'tab-1',
        useTransaction: false,
        target: { schema: 'public', table: 'clientes' },
        updates: [
          { rowIndex: 0, keys: [{ column: 'id', value: 1 }], changes: [{ column: 'nome', value: 'A' }] },
        ],
      });
      expect(autoRes.inTabTransaction).toBe(false);
      expect(manager.hasOpenTransactions(saved.id)).toBe(false);

      // Manual/Inteligente marca transação pendente
      const txRes = await manager.applyGridEdits({
        connectionId: saved.id,
        tabId: 'tab-1',
        useTransaction: true,
        isolationLevel: 'read_committed',
        target: { schema: 'public', table: 'clientes' },
        updates: [
          { rowIndex: 0, keys: [{ column: 'id', value: 1 }], changes: [{ column: 'nome', value: 'B' }] },
        ],
      });
      expect(txRes.inTabTransaction).toBe(true);
      expect(manager.hasOpenTransactions(saved.id)).toBe(true);
      expect(manager.getPendingTransactions()).toHaveLength(1);
    });

    it('expõe handler IPC QUERY_APPLY_GRID_EDITS em src/main/index.ts e bridge em src/preload/index.ts', () => {
      const mainSource = fs.readFileSync(
        path.resolve(__dirname, '../src/main/index.ts'),
        'utf-8',
      );
      const preloadSource = fs.readFileSync(
        path.resolve(__dirname, '../src/preload/index.ts'),
        'utf-8',
      );

      expect(mainSource).toContain('IPC_CHANNELS.QUERY_APPLY_GRID_EDITS');
      expect(mainSource).toContain('manager.applyGridEdits(request)');
      expect(preloadSource).toContain('IPC_CHANNELS.QUERY_APPLY_GRID_EDITS');
      expect(preloadSource).toContain('applyGridEdits: (request: GridApplyEditsRequest)');
    });
  });
});
