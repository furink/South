import { EventEmitter } from 'events';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { Pool, PoolClient, PoolConfig } from 'pg';
import type { Pool as MysqlPool, PoolConnection } from 'mysql2/promise';
import type sql from 'mssql';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdapterRegistry } from '../src/main/adapters/adapterRegistry';
import { MssqlAdapter } from '../src/main/adapters/mssqlAdapter';
import {
  MysqlAdapter,
  quoteMysqlDatabaseIdentifier,
} from '../src/main/adapters/mysqlAdapter';
import {
  formatPostgresSearchPath,
  PostgresAdapter,
} from '../src/main/adapters/postgresAdapter';
import { ConnectionManager } from '../src/main/connections/connectionManager';
import { ConnectionRepository } from '../src/main/connections/connectionRepository';
import { SecretStore, type CipherBackend } from '../src/main/security/secretStore';
import type { TunnelOpener } from '../src/main/ssh/sshTunnelManager';
import { formatActiveDatabaseTriggerLabel } from '../src/renderer/components/SqlEditorPane';
import { useConnectionsStore } from '../src/renderer/stores/useConnectionsStore';
import { createInitialExplorerState } from '../src/renderer/stores/useObjectExplorerStore';
import {
  buildTabAutocompleteItems,
  resolveDefaultTabContext,
  useQueryTabsStore,
} from '../src/renderer/stores/useQueryTabsStore';
import { DEFAULT_SYSTEM_SETTINGS, useSettingsStore } from '../src/renderer/stores/useSettingsStore';
import { getAutocompleteSuggestions } from '../src/renderer/utils/sqlTools';
import type { ConnectionConfig, DatabaseAdapter, QueryExecutionResult } from '../src/shared/database';
import { IPC_CHANNELS, type SouthApi } from '../src/shared/ipc';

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
    createdAt: '2026-12-18T00:00:00.000Z',
    updatedAt: '2026-12-18T00:00:00.000Z',
    ...overrides,
  };
}

describe('REC-013 — Seletor de Base de Dados Ativa por Aba do Editor SQL', () => {
  describe('Isolamento nos Adaptadores (PostgreSQL, MySQL/MariaDB e MSSQL)', () => {
    it('formata search_path do PostgreSQL com escape seguro e fallback public', () => {
      expect(formatPostgresSearchPath('public')).toBe('"public"');
      expect(formatPostgresSearchPath('financeiro')).toBe('"financeiro", "public"');
      expect(formatPostgresSearchPath('Meu"Schema')).toBe('"Meu""Schema", "public"');
      expect(() => formatPostgresSearchPath('   ')).toThrow('Nome de esquema inválido');
      expect(() => formatPostgresSearchPath('abc\0def')).toThrow('Nome de esquema inválido');
    });

    it('isola base (pool dedicado) e esquema (search_path + RESET) por execução no PostgresAdapter', async () => {
      const createdPools: Array<{
        database: string;
        endMock: ReturnType<typeof vi.fn>;
        clientQueries: Array<{ text: string; values?: unknown[] }>;
        releaseCalls: Array<boolean | Error | undefined>;
      }> = [];

      const pgFactory = (cfg: PoolConfig): Pool => {
        const dbName = String(cfg.database ?? '');
        const clientQueries: Array<{ text: string; values?: unknown[] }> = [];
        const releaseCalls: Array<boolean | Error | undefined> = [];
        const endMock = vi.fn().mockResolvedValue(undefined);

        const mockClient: Partial<PoolClient> = {
          query: vi.fn().mockImplementation(async (text: string, values?: unknown[]) => {
            clientQueries.push({ text, values });
            if (text.includes('pg_backend_pid')) {
              return { rows: [{ pid: 101 }], fields: [] };
            }
            if (text.startsWith('FETCH')) {
              return {
                rows: [{ db: dbName }],
                fields: [{ name: 'db', dataTypeID: 25 }],
              };
            }
            return { rows: [], fields: [], rowCount: 0 };
          }) as unknown as PoolClient['query'],
          release: vi.fn((err?: boolean | Error) => {
            releaseCalls.push(err);
          }),
        };

        const mockPool: Partial<Pool> = {
          connect: vi.fn().mockResolvedValue(mockClient),
          query: vi.fn().mockImplementation(async (text: string) => {
            if (text.includes('pg_database')) {
              return { rows: [{ datname: 'analytics_db' }, { datname: 'app_db' }] };
            }
            if (text.includes('information_schema.schemata')) {
              return {
                rows:
                  dbName === 'analytics_db'
                    ? [{ schema_name: 'public' }, { schema_name: 'dw' }]
                    : [{ schema_name: 'public' }, { schema_name: 'financeiro' }],
              };
            }
            return { rows: [] };
          }) as unknown as Pool['query'],
          end: endMock,
        };

        createdPools.push({ database: dbName, endMock, clientQueries, releaseCalls });
        return mockPool as Pool;
      };

      const adapter = new PostgresAdapter(pgFactory);
      const config = makeConnectionConfig({ id: 'pg-1', engine: 'postgresql', database: 'app_db' });
      await adapter.connect(config, { host: '127.0.0.1', port: 5432 }, 'secret');

      expect(await adapter.listSessionDatabases('pg-1')).toEqual(['analytics_db', 'app_db']);

      // Execução concorrente entre Aba 1 (app_db / financeiro) e Aba 2 (analytics_db / dw)
      const [resTab1, resTab2] = await Promise.all([
        adapter.executeQuery('pg-1', 'SELECT * FROM lancamentos', {
          database: 'app_db',
          schema: 'financeiro',
        }),
        adapter.executeQuery('pg-1', 'SELECT * FROM eventos', {
          database: 'analytics_db',
          schema: 'dw',
        }),
      ]);

      expect(resTab1.rows).toEqual([{ db: 'app_db' }]);
      expect(resTab2.rows).toEqual([{ db: 'analytics_db' }]);
      expect(createdPools.map((p) => p.database)).toEqual(['app_db', 'analytics_db']);

      const primaryPoolRecord = createdPools[0];
      expect(primaryPoolRecord.clientQueries).toContainEqual({
        text: 'SELECT set_config($1, $2, false)',
        values: ['search_path', '"financeiro", "public"'],
      });
      expect(
        primaryPoolRecord.clientQueries.some((q) => q.text === 'RESET search_path'),
      ).toBe(true);

      const secondaryPoolRecord = createdPools[1];
      expect(secondaryPoolRecord.clientQueries).toContainEqual({
        text: 'SELECT set_config($1, $2, false)',
        values: ['search_path', '"dw", "public"'],
      });
      expect(
        secondaryPoolRecord.clientQueries.some((q) => q.text === 'RESET search_path'),
      ).toBe(true);

      // Reutiliza o pool dedicado ao listar objetos de analytics_db
      const analyticsSchemas = await adapter.listObjects('pg-1', undefined, {
        database: 'analytics_db',
      });
      expect(analyticsSchemas.map((n) => n.name)).toEqual(['public', 'dw']);
      expect(createdPools).toHaveLength(2);

      // Disconnect encerra tanto o pool principal quanto o pool dedicado
      await adapter.disconnect('pg-1');
      expect(primaryPoolRecord.endMock).toHaveBeenCalledTimes(1);
      expect(secondaryPoolRecord.endMock).toHaveBeenCalledTimes(1);
    });

    it('isola base por conexão do pool e restaura base padrão no MysqlAdapter', async () => {
      expect(quoteMysqlDatabaseIdentifier('loja_db')).toBe('`loja_db`');
      expect(quoteMysqlDatabaseIdentifier('meu`banco')).toBe('`meu``banco`');
      expect(() => quoteMysqlDatabaseIdentifier('')).toThrow('Nome de base de dados inválido');

      const connectionLogs: Array<{
        queries: string[];
        released: boolean;
        destroyed: boolean;
      }> = [];

      const createMockMysqlConn = () => {
        const record = { queries: [] as string[], released: false, destroyed: false };
        connectionLogs.push(record);
        const conn: Partial<PoolConnection> = {
          threadId: connectionLogs.length,
          query: vi.fn().mockImplementation(async (sqlText: string) => {
            record.queries.push(sqlText);
            if (sqlText.startsWith('SELECT')) {
              return [[{ ok: 1 }], [{ name: 'ok', columnType: 3 }]];
            }
            return [{ affectedRows: 0 }, []];
          }) as unknown as PoolConnection['query'],
          release: vi.fn(() => {
            record.released = true;
          }),
          destroy: vi.fn(() => {
            record.destroyed = true;
          }),
        };
        return conn as PoolConnection;
      };

      const adapter = new MysqlAdapter(() => {
        const pool: Partial<MysqlPool> = {
          getConnection: vi.fn().mockImplementation(async () => createMockMysqlConn()),
          query: vi.fn().mockResolvedValue([
            [{ Database: 'loja_db' }, { Database: 'analytics' }, { Database: 'mysql' }],
            [],
          ]) as unknown as MysqlPool['query'],
          end: vi.fn().mockResolvedValue(undefined),
        };
        return pool as MysqlPool;
      });

      const config = makeConnectionConfig({
        id: 'my-1',
        engine: 'mysql',
        port: 3306,
        database: 'loja_db',
      });
      await adapter.connect(config, { host: '127.0.0.1', port: 3306 }, 'secret');

      expect(await adapter.listSessionDatabases('my-1')).toEqual(['analytics', 'loja_db']);

      // Execução paralela em duas abas com bases distintas
      await Promise.all([
        adapter.executeQuery('my-1', 'SELECT * FROM eventos', { database: 'analytics' }),
        adapter.executeQuery('my-1', 'SELECT * FROM pedidos', { database: 'loja_db' }),
      ]);

      // connectionLogs[0] é o teste de connect(); [1] é Aba 1 (analytics); [2] é Aba 2 (loja_db)
      const tab1Conn = connectionLogs[1];
      const tab2Conn = connectionLogs[2];

      expect(tab1Conn.queries[0]).toBe('USE `analytics`');
      expect(tab1Conn.queries).toContain('SELECT * FROM eventos');
      expect(tab1Conn.queries[tab1Conn.queries.length - 1]).toBe('USE `loja_db`');
      expect(tab1Conn.released).toBe(true);
      expect(tab1Conn.destroyed).toBe(false);

      expect(tab2Conn.queries[0]).toBe('USE `loja_db`');
      expect(tab2Conn.queries).toContain('SELECT * FROM pedidos');
      expect(tab2Conn.released).toBe(true);

      await adapter.disconnect('my-1');
    });

    it('descarta conexão do pool no MysqlAdapter quando sessão sem banco padrão troca temporariamente de base', async () => {
      let destroyedCount = 0;
      let releasedCount = 0;

      const adapter = new MysqlAdapter(() => {
        const pool: Partial<MysqlPool> = {
          getConnection: vi.fn().mockImplementation(async () => {
            const conn: Partial<PoolConnection> = {
              threadId: 99,
              query: vi.fn().mockResolvedValue([[{ id: 1 }], [{ name: 'id', columnType: 3 }]]) as unknown as PoolConnection['query'],
              release: vi.fn(() => {
                releasedCount += 1;
              }),
              destroy: vi.fn(() => {
                destroyedCount += 1;
              }),
            };
            return conn as PoolConnection;
          }),
          end: vi.fn().mockResolvedValue(undefined),
        };
        return pool as MysqlPool;
      });

      await adapter.connect(
        makeConnectionConfig({ id: 'my-no-db', engine: 'mysql', database: '' }),
        { host: '127.0.0.1', port: 3306 },
        'pw',
      );
      // 1 release no connect()
      expect(releasedCount).toBe(1);

      await adapter.executeQuery('my-no-db', 'SELECT 1', { database: 'analytics' });
      expect(destroyedCount).toBe(1);
      expect(releasedCount).toBe(1);
    });

    it('isola base por pool dedicado sob demanda no MssqlAdapter sem contaminar abas paralelas', async () => {
      const createdMssqlPools: Array<{
        database: string;
        closeMock: ReturnType<typeof vi.fn>;
        queries: string[];
      }> = [];

      const mssqlFactory = (cfg: sql.config): sql.ConnectionPool => {
        const dbName = String(cfg.database ?? '');
        const queries: string[] = [];
        const closeMock = vi.fn().mockResolvedValue(undefined);

        const mockPool = {
          connect: vi.fn().mockResolvedValue(undefined),
          close: closeMock,
          request: vi.fn().mockImplementation(() => {
            const emitter = new EventEmitter() as EventEmitter & {
              stream: boolean;
              cancel: () => void;
              input: () => unknown;
              query: (sqlText: string) => Promise<{ recordset: Array<Record<string, unknown>> }>;
            };
            emitter.stream = false;
            emitter.cancel = vi.fn();
            emitter.input = vi.fn().mockReturnValue(emitter);
            emitter.query = vi.fn().mockImplementation(async (sqlText: string) => {
              queries.push(sqlText);
              if (emitter.stream) {
                queueMicrotask(() => {
                  emitter.emit('recordset', {
                    db: { name: 'db', type: { name: 'NVarChar' } },
                  });
                  emitter.emit('row', { db: dbName });
                  emitter.emit('done', {});
                });
                return { recordset: [] };
              }
              if (sqlText.includes('sys.databases')) {
                return { recordset: [{ name: 'ERP_Main' }, { name: 'ERP_Audit' }] };
              }
              return { recordset: [{ schema_name: 'dbo' }] };
            });
            return emitter;
          }),
        };

        createdMssqlPools.push({ database: dbName, closeMock, queries });
        return mockPool as unknown as sql.ConnectionPool;
      };

      const adapter = new MssqlAdapter(mssqlFactory);
      await adapter.connect(
        makeConnectionConfig({
          id: 'ms-1',
          engine: 'mssql',
          port: 1433,
          database: 'ERP_Main',
        }),
        { host: '127.0.0.1', port: 1433 },
        'secret',
      );

      expect(await adapter.listSessionDatabases('ms-1')).toEqual(['ERP_Audit', 'ERP_Main']);

      const [resMain, resAudit, resAuditCached] = await Promise.all([
        adapter.executeQuery('ms-1', 'SELECT * FROM Clientes', { database: 'ERP_Main' }),
        adapter.executeQuery('ms-1', 'SELECT * FROM Logs', { database: 'ERP_Audit' }),
        adapter.executeQuery('ms-1', 'SELECT * FROM Eventos', { database: 'erp_audit' }),
      ]);

      expect(resMain.rows).toEqual([{ db: 'ERP_Main' }]);
      expect(resAudit.rows).toEqual([{ db: 'ERP_Audit' }]);
      expect(resAuditCached.rows).toEqual([{ db: 'ERP_Audit' }]);
      // Apenas 2 pools criados: ERP_Main e ERP_Audit (reutilizado de forma case-insensitive)
      expect(createdMssqlPools.map((p) => p.database)).toEqual(['ERP_Main', 'ERP_Audit']);

      await adapter.disconnect('ms-1');
      expect(createdMssqlPools[0].closeMock).toHaveBeenCalledTimes(1);
      expect(createdMssqlPools[1].closeMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('ConnectionManager — repasse de contexto e listSessionDatabases', () => {
    let tempDir: string;
    let manager: ConnectionManager;
    let mockAdapter: DatabaseAdapter;

    beforeEach(() => {
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'south-rec013-test-'));
      const cipher: CipherBackend = {
        isAvailable: () => true,
        encrypt: (plain) => Buffer.from(plain, 'utf8').toString('base64'),
        decrypt: (enc) => Buffer.from(enc, 'base64').toString('utf8'),
      };
      const secretStore = new SecretStore(tempDir, cipher);
      const repo = new ConnectionRepository(tempDir, secretStore);
      mockAdapter = {
        engine: 'postgresql',
        testConnection: vi.fn(),
        listDatabases: vi.fn().mockResolvedValue(['postgres', 'analytics']),
        listSessionDatabases: vi.fn().mockResolvedValue(['analytics', 'app_db', 'postgres']),
        connect: vi.fn().mockResolvedValue(undefined),
        disconnect: vi.fn().mockResolvedValue(undefined),
        listObjects: vi.fn().mockResolvedValue([]),
        getObjectDetails: vi.fn(),
        executeQuery: vi.fn().mockResolvedValue({
          columns: [],
          rows: [],
          rowCount: 0,
          executionTimeMs: 2,
          truncated: false,
        }),
      };
      const registry = new AdapterRegistry([mockAdapter]);
      const tunnelOpener: TunnelOpener = { openTunnel: vi.fn() };
      manager = new ConnectionManager(repo, registry, tunnelOpener);
    });

    afterEach(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    it('repassa database e schema em executeQuery, listObjects e listSessionDatabases', async () => {
      expect(IPC_CHANNELS.CONNECTIONS_LIST_SESSION_DATABASES).toBe(
        'south:connections:list-session-databases',
      );

      const saved = manager.saveConnection({
        name: 'PG Contexto',
        engine: 'postgresql',
        environment: 'development',
        host: 'localhost',
        port: 5432,
        database: 'app_db',
        username: 'postgres',
        password: 'pw',
        ssl: { enabled: false, rejectUnauthorized: true },
        ssh: { enabled: false, host: '', port: 22, username: '', authMethod: 'password' },
      });

      await expect(manager.listSessionDatabases(saved.id)).rejects.toThrow(
        'Conecte-se ao servidor antes de listar as bases disponíveis.',
      );

      await manager.connect(saved.id);

      const sessionDbs = await manager.listSessionDatabases(saved.id);
      expect(sessionDbs).toEqual(['analytics', 'app_db', 'postgres']);
      expect(mockAdapter.listSessionDatabases).toHaveBeenCalledWith(saved.id);

      await manager.listObjects({ connectionId: saved.id, database: 'analytics' });
      expect(mockAdapter.listObjects).toHaveBeenCalledWith(saved.id, undefined, {
        database: 'analytics',
      });

      await manager.executeQuery({
        queryId: 'q-ctx',
        connectionId: saved.id,
        sql: 'SELECT * FROM vendas',
        database: 'analytics',
        schema: 'dw',
        maxRows: 500,
      });

      expect(mockAdapter.executeQuery).toHaveBeenCalledWith(
        saved.id,
        'SELECT * FROM vendas',
        expect.objectContaining({
          maxRows: 500,
          database: 'analytics',
          schema: 'dw',
        }),
      );
    });
  });

  describe('useQueryTabsStore, Autocomplete e UI do Seletor por Aba', () => {
    beforeEach(() => {
      useConnectionsStore.setState({
        connections: [],
        statuses: {},
        connectionErrors: {},
        selectedConnectionId: null,
      });
      useQueryTabsStore.setState({
        tabs: [],
        activeTabId: null,
        databasesByConnection: {},
        loadingDatabasesByConnection: {},
        databaseListErrorByConnection: {},
        schemasByScope: {},
        loadingSchemasByScope: {},
        objectsByScope: {},
        loadingObjectsByScope: {},
      });
      useSettingsStore.setState({
        settings: {
          general: { ...DEFAULT_SYSTEM_SETTINGS.general },
          editor: { ...DEFAULT_SYSTEM_SETTINGS.editor },
          security: {
            ...DEFAULT_SYSTEM_SETTINGS.security,
            destructivePolicies: { ...DEFAULT_SYSTEM_SETTINGS.security.destructivePolicies },
          },
          backup: { ...DEFAULT_SYSTEM_SETTINGS.backup },
        },
        lastSavedAt: null,
      });
    });

    afterEach(() => {
      delete (globalThis as { window?: unknown }).window;
    });

    it('inicializa cada aba com a base padrão da conexão e isola trocas por tabId', async () => {
      const executeQuery = vi.fn().mockResolvedValue({
        columns: [{ name: 'ok', dataType: 'int' }],
        rows: [{ ok: 1 }],
        rowCount: 1,
        executionTimeMs: 5,
        truncated: false,
      } satisfies QueryExecutionResult);

      Object.defineProperty(globalThis, 'window', {
        value: {
          southApi: {
            executeQuery,
            cancelQuery: vi.fn().mockResolvedValue(true),
            listSessionDatabases: vi.fn().mockResolvedValue(['app_db', 'analytics_db']),
            listObjects: vi.fn().mockResolvedValue([
              { id: 'schema:public', name: 'public', kind: 'schema', schema: 'public', hasChildren: true },
              { id: 'schema:dw', name: 'dw', kind: 'schema', schema: 'dw', hasChildren: true },
            ]),
          } satisfies Partial<SouthApi>,
        },
        configurable: true,
        writable: true,
      });

      const pgConn = makeConnectionConfig({
        id: 'conn-pg',
        engine: 'postgresql',
        database: 'app_db',
      });
      useConnectionsStore.setState({ connections: [pgConn] });

      const tab1Id = useQueryTabsStore.getState().openNewTab('conn-pg', 'SELECT * FROM usuarios');
      const tab2Id = useQueryTabsStore.getState().openNewTab('conn-pg', 'SELECT * FROM metricas');

      const tab1Initial = useQueryTabsStore.getState().tabs.find((t) => t.id === tab1Id);
      const tab2Initial = useQueryTabsStore.getState().tabs.find((t) => t.id === tab2Id);
      expect(tab1Initial?.database).toBe('app_db');
      expect(tab1Initial?.schema).toBe('public');
      expect(tab2Initial?.database).toBe('app_db');
      expect(tab2Initial?.schema).toBe('public');

      // Altera base na Aba 2 (deve resetar schema para public) e depois seleciona schema 'dw'
      useQueryTabsStore.getState().setTabDatabaseContext(tab2Id, { database: 'analytics_db' });
      expect(useQueryTabsStore.getState().tabs.find((t) => t.id === tab2Id)?.schema).toBe('public');

      useQueryTabsStore.getState().setTabDatabaseContext(tab2Id, { schema: 'dw' });

      // Aba 1 permanece intacta em app_db / public
      expect(useQueryTabsStore.getState().tabs.find((t) => t.id === tab1Id)).toEqual(
        expect.objectContaining({ database: 'app_db', schema: 'public' }),
      );
      expect(useQueryTabsStore.getState().tabs.find((t) => t.id === tab2Id)).toEqual(
        expect.objectContaining({ database: 'analytics_db', schema: 'dw' }),
      );

      // Execução envia o contexto isolado de cada aba
      await useQueryTabsStore.getState().executeTabQuery(tab1Id);
      await useQueryTabsStore.getState().executeTabQuery(tab2Id);

      expect(executeQuery).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          connectionId: 'conn-pg',
          sql: 'SELECT * FROM usuarios',
          database: 'app_db',
          schema: 'public',
        }),
      );
      expect(executeQuery).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          connectionId: 'conn-pg',
          sql: 'SELECT * FROM metricas',
          database: 'analytics_db',
          schema: 'dw',
        }),
      );

      // Bloqueia troca de base enquanto a aba está executando
      useQueryTabsStore.setState((state) => ({
        tabs: state.tabs.map((t) => (t.id === tab1Id ? { ...t, isRunning: true } : t)),
      }));
      useQueryTabsStore.getState().setTabDatabaseContext(tab1Id, { database: 'outra_base' });
      expect(useQueryTabsStore.getState().tabs.find((t) => t.id === tab1Id)?.database).toBe(
        'app_db',
      );
    });

    it('carrega bases, esquemas e objetos de autocomplete por escopo e prioriza base ativa', async () => {
      const listObjects = vi.fn().mockImplementation(async ({ database, parent }) => {
        if (!parent) {
          return database === 'analytics_db'
            ? [{ id: 's:dw', name: 'dw', kind: 'schema', schema: 'dw', hasChildren: true }]
            : [{ id: 's:public', name: 'public', kind: 'schema', schema: 'public', hasChildren: true }];
        }
        if (parent.folderCategory === 'tables' && parent.schema === 'analytics') {
          return [
            {
              id: 't:analytics:eventos_click',
              name: 'eventos_click',
              kind: 'table',
              schema: 'analytics',
              hasChildren: true,
            },
          ];
        }
        return [];
      });

      Object.defineProperty(globalThis, 'window', {
        value: {
          southApi: {
            listSessionDatabases: vi.fn().mockResolvedValue(['analytics', 'loja_db']),
            listObjects,
          } satisfies Partial<SouthApi>,
        },
        configurable: true,
        writable: true,
      });

      const mysqlConn = makeConnectionConfig({
        id: 'conn-my',
        engine: 'mysql',
        database: 'loja_db',
      });
      useConnectionsStore.setState({ connections: [mysqlConn] });

      const dbs = await useQueryTabsStore.getState().loadConnectionDatabases('conn-my');
      expect(dbs).toEqual(['analytics', 'loja_db']);

      const scoped = await useQueryTabsStore
        .getState()
        .loadScopeAutocompleteObjects('conn-my', 'mysql', 'analytics');
      expect(scoped).toEqual([
        {
          label: 'eventos_click',
          kind: 'table',
          detail: 'analytics',
          database: 'analytics',
          schema: 'analytics',
        },
      ]);

      const explorer = {
        ...createInitialExplorerState(),
        childrenByNodeId: {
          'folder:loja_db:tables': [
            {
              id: 'table:loja_db:eventos_loja',
              name: 'eventos_loja',
              kind: 'table' as const,
              schema: 'loja_db',
              hasChildren: true,
            },
          ],
        },
      };

      const itemsForAnalyticsTab = buildTabAutocompleteItems({
        connection: mysqlConn,
        activeTab: { database: 'analytics', schema: undefined },
        explorer,
        availableDatabases: dbs,
        scopedObjects: scoped,
      });

      const suggestions = getAutocompleteSuggestions(
        'SELECT * FROM ev',
        16,
        itemsForAnalyticsTab,
        { activeDatabase: 'analytics', activeSchema: 'analytics' },
      );

      expect(suggestions.map((s) => s.label)).toContain('eventos_click');
      expect(suggestions.map((s) => s.label)).not.toContain('eventos_loja');

      // Priorização de esquema ativo dentro da mesma base PostgreSQL
      const pgSuggestions = getAutocompleteSuggestions(
        'SELECT * FROM rel',
        17,
        [
          {
            label: 'relatorio_geral',
            kind: 'table',
            detail: 'public',
            database: 'app_db',
            schema: 'public',
          },
          {
            label: 'relatorio_fiscal',
            kind: 'table',
            detail: 'financeiro',
            database: 'app_db',
            schema: 'financeiro',
          },
        ],
        { activeDatabase: 'app_db', activeSchema: 'financeiro' },
      );
      expect(pgSuggestions[0]?.label).toBe('relatorio_fiscal');
      expect(pgSuggestions[0]?.detail).toBe('financeiro');

      useQueryTabsStore.getState().closeTabsForConnection('conn-my');
      expect(useQueryTabsStore.getState().databasesByConnection['conn-my']).toBeUndefined();
    });

    it('formata rótulos do botão gatilho e resolve contextos padrão para os 3 motores', () => {
      expect(resolveDefaultTabContext({ engine: 'postgresql', database: '' })).toEqual({
        database: 'postgres',
        schema: 'public',
      });
      expect(resolveDefaultTabContext({ engine: 'mysql', database: 'loja' })).toEqual({
        database: 'loja',
      });
      expect(resolveDefaultTabContext({ engine: 'mssql', database: 'ERP' })).toEqual({
        database: 'ERP',
      });

      expect(
        formatActiveDatabaseTriggerLabel({
          engine: 'postgresql',
          activeDatabase: 'app_db',
          activeSchema: 'public',
          defaultDatabase: 'app_db',
        }),
      ).toEqual({ primary: 'app_db', secondary: 'public', isCustom: false });

      expect(
        formatActiveDatabaseTriggerLabel({
          engine: 'postgresql',
          activeDatabase: 'app_db',
          activeSchema: 'financeiro',
          defaultDatabase: 'app_db',
        }),
      ).toEqual({ primary: 'app_db', secondary: 'financeiro', isCustom: true });

      expect(
        formatActiveDatabaseTriggerLabel({
          engine: 'mssql',
          activeDatabase: 'ERP_Audit',
          defaultDatabase: 'ERP_Main',
        }),
      ).toEqual({ primary: 'ERP_Audit', isCustom: true });

      expect(
        formatActiveDatabaseTriggerLabel({
          engine: 'mysql',
          activeDatabase: undefined,
          defaultDatabase: '',
        }),
      ).toEqual({ primary: 'Selecionar base', isCustom: false, needsSelection: true });
    });

    it('usa exclusivamente tokens CSS no estilo do seletor (Clean/Dark/Modo Dev) sem cores hardcoded', () => {
      const cssSource = fs.readFileSync(
        path.resolve(__dirname, '../src/renderer/styles/global.css'),
        'utf-8',
      );
      const rec013BlockStart = cssSource.indexOf('/* ── REC-013:');
      expect(rec013BlockStart).toBeGreaterThan(-1);

      const rec013Css = cssSource.slice(rec013BlockStart);
      expect(rec013Css).not.toMatch(/#[0-9A-Fa-f]{3,8}\b/);
      expect(rec013Css).not.toMatch(/\brgba?\s*\(/i);
      expect(rec013Css).not.toMatch(/\bhsla?\s*\(/i);

      const editorSource = fs.readFileSync(
        path.resolve(__dirname, '../src/renderer/components/SqlEditorPane.tsx'),
        'utf-8',
      );
      expect(editorSource).toContain('south-db-selector');
      const suggestionsPos = editorSource.indexOf('<span>Sugestões</span>');
      const dbSelectorPos = editorSource.indexOf('className="south-db-selector"');
      expect(suggestionsPos).toBeGreaterThan(-1);
      expect(dbSelectorPos).toBeGreaterThan(suggestionsPos);
    });
  });
});
