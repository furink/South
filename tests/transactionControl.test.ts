import { EventEmitter } from 'events';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { Pool, PoolClient, PoolConfig } from 'pg';
import type { Pool as MysqlPool, PoolConnection } from 'mysql2/promise';
import sql from 'mssql';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdapterRegistry } from '../src/main/adapters/adapterRegistry';
import { mapMssqlIsolationLevel, MssqlAdapter } from '../src/main/adapters/mssqlAdapter';
import { MysqlAdapter } from '../src/main/adapters/mysqlAdapter';
import { PostgresAdapter } from '../src/main/adapters/postgresAdapter';
import { formatSqlIsolationLevel } from '../src/main/adapters/transactionUtils';
import { ConnectionManager } from '../src/main/connections/connectionManager';
import { ConnectionRepository } from '../src/main/connections/connectionRepository';
import { SecretStore, type CipherBackend } from '../src/main/security/secretStore';
import type { TunnelOpener } from '../src/main/ssh/sshTunnelManager';
import { useConnectionsStore } from '../src/renderer/stores/useConnectionsStore';
import {
  canCommitTabTransaction,
  canRollbackTabTransaction,
  filterTransactionLogEntries,
  hasTabPendingTransaction,
  useQueryTabsStore,
} from '../src/renderer/stores/useQueryTabsStore';
import { DEFAULT_SYSTEM_SETTINGS, useSettingsStore } from '../src/renderer/stores/useSettingsStore';
import { classifySqlForTransaction } from '../src/renderer/utils/sqlTools';
import {
  formatTransactionDuration,
  getIsolationLevelLabel,
  getTransactionModeLabel,
} from '../src/renderer/utils/transactionLabels';
import type {
  ConnectionConfig,
  DatabaseAdapter,
  QueryExecutionResult,
  TransactionActionResult,
} from '../src/shared/database';
import type { SouthApi } from '../src/shared/ipc';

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

describe('REC-014 — Controle de Transações por Aba do Editor SQL', () => {
  describe('Classificação SQL para Commit inteligente e Log de Transações', () => {
    it('mantém leituras puras fora de transação e ignora palavras de escrita em comentários e strings', () => {
      expect(classifySqlForTransaction('SELECT * FROM clientes')).toMatchObject({
        category: 'read',
        entryType: 'SELECT',
        requiresTransactionInSmartMode: false,
        isWriteOperation: false,
        controlCommand: null,
      });

      expect(
        classifySqlForTransaction(
          "-- UPDATE clientes SET ativo = 0\n/* DELETE FROM pedidos */\nSELECT 'DROP TABLE x' AS texto FROM dual;",
        ),
      ).toMatchObject({
        category: 'read',
        entryType: 'SELECT',
        requiresTransactionInSmartMode: false,
        isWriteOperation: false,
      });

      expect(classifySqlForTransaction('EXPLAIN SELECT id FROM vendas')).toMatchObject({
        category: 'read',
        requiresTransactionInSmartMode: false,
      });
    });

    it('detecta comandos DML, DDL, CTEs de escrita e blocos mistos no modo Commit inteligente', () => {
      const writeCases: Array<{ sql: string; category: 'dml' | 'ddl'; entryType: string }> = [
        { sql: "INSERT INTO usuarios (nome) VALUES ('Ana')", category: 'dml', entryType: 'INSERT' },
        { sql: 'UPDATE pedidos SET status = 2 WHERE id = 10', category: 'dml', entryType: 'UPDATE' },
        { sql: 'DELETE FROM logs WHERE id = 5', category: 'dml', entryType: 'DELETE' },
        { sql: 'CREATE TABLE auditoria (id INT)', category: 'ddl', entryType: 'DDL' },
        { sql: 'ALTER TABLE usuarios ADD COLUMN ativo BOOLEAN', category: 'ddl', entryType: 'DDL' },
        { sql: 'DROP TABLE temp_dados', category: 'ddl', entryType: 'DDL' },
        { sql: 'TRUNCATE TABLE sessoes', category: 'ddl', entryType: 'DDL' },
      ];

      for (const testCase of writeCases) {
        const res = classifySqlForTransaction(testCase.sql);
        expect(res.category).toBe(testCase.category);
        expect(res.entryType).toBe(testCase.entryType);
        expect(res.requiresTransactionInSmartMode).toBe(true);
        expect(res.isWriteOperation).toBe(true);
      }

      // CTE com DELETE interno
      expect(
        classifySqlForTransaction(
          'WITH removidos AS (DELETE FROM filas WHERE status = 0 RETURNING id) SELECT * FROM removidos;',
        ),
      ).toMatchObject({
        category: 'dml',
        entryType: 'DELETE',
        requiresTransactionInSmartMode: true,
        isWriteOperation: true,
      });

      // Bloco misto SELECT + UPDATE
      expect(
        classifySqlForTransaction('SELECT 1; UPDATE contas SET saldo = 100 WHERE id = 1;'),
      ).toMatchObject({
        category: 'dml',
        entryType: 'UPDATE',
        requiresTransactionInSmartMode: true,
        statementCount: 2,
      });
    });

    it('identifica comandos explícitos BEGIN, COMMIT e ROLLBACK sem confundir SAVEPOINT', () => {
      expect(classifySqlForTransaction('BEGIN;').controlCommand).toBe('begin');
      expect(classifySqlForTransaction('START TRANSACTION').controlCommand).toBe('begin');
      expect(classifySqlForTransaction('COMMIT TRANSACTION;').controlCommand).toBe('commit');
      expect(classifySqlForTransaction('ROLLBACK').controlCommand).toBe('rollback');
      expect(classifySqlForTransaction('ROLLBACK TO SAVEPOINT sp1').controlCommand).toBeNull();
    });
  });

  describe('Sessões Transacionais Isoladas por tabId nos 3 Adaptadores', () => {
    it('formata níveis de isolamento SQL e mapeia enums do MSSQL corretamente', () => {
      expect(formatSqlIsolationLevel('read_uncommitted')).toBe('READ UNCOMMITTED');
      expect(formatSqlIsolationLevel('read_committed')).toBe('READ COMMITTED');
      expect(formatSqlIsolationLevel('repeatable_read')).toBe('REPEATABLE READ');
      expect(formatSqlIsolationLevel('serializable')).toBe('SERIALIZABLE');

      expect(mapMssqlIsolationLevel('read_uncommitted')).toBe(sql.ISOLATION_LEVEL.READ_UNCOMMITTED);
      expect(mapMssqlIsolationLevel('read_committed')).toBe(sql.ISOLATION_LEVEL.READ_COMMITTED);
      expect(mapMssqlIsolationLevel('repeatable_read')).toBe(sql.ISOLATION_LEVEL.REPEATABLE_READ);
      expect(mapMssqlIsolationLevel('serializable')).toBe(sql.ISOLATION_LEVEL.SERIALIZABLE);
    });

    it('isola sessões dedicadas por tabId no PostgresAdapter, evita BEGIN aninhado em cursor e faz ROLLBACK no disconnect', async () => {
      const clientRecords: Array<{
        id: number;
        queries: string[];
        released: boolean;
      }> = [];

      const pgFactory = (_cfg: PoolConfig): Pool => {
        const mockPool: Partial<Pool> = {
          connect: vi.fn().mockImplementation(async () => {
            const record = { id: clientRecords.length + 1, queries: [] as string[], released: false };
            clientRecords.push(record);
            const mockClient: Partial<PoolClient> = {
              query: vi.fn().mockImplementation(async (text: string) => {
                record.queries.push(text);
                if (text.includes('pg_backend_pid')) {
                  return { rows: [{ pid: 1000 + record.id }], fields: [] };
                }
                if (text.startsWith('FETCH')) {
                  return {
                    rows: [{ client_id: record.id }],
                    fields: [{ name: 'client_id', dataTypeID: 23 }],
                  };
                }
                return { rows: [], fields: [], rowCount: 1 };
              }) as unknown as PoolClient['query'],
              release: vi.fn(() => {
                record.released = true;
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
        makeConnectionConfig({ id: 'pg-tx', engine: 'postgresql', database: 'app_db' }),
        { host: '127.0.0.1', port: 5432 },
        'pw',
      );

      // Aba 1 abre transação com REPEATABLE READ
      await adapter.executeQuery('pg-tx', "INSERT INTO clientes (nome) VALUES ('A')", {
        tabId: 'tab-1',
        useTransaction: true,
        isolationLevel: 'repeatable_read',
      });

      // Aba 2 executa SELECT avulso (auto-commit) em outro client do pool
      const tab2Res = await adapter.executeQuery('pg-tx', 'SELECT * FROM clientes', {
        tabId: 'tab-2',
        useTransaction: false,
      });

      // Aba 1 executa SELECT dentro da própria transação (mesmo client, sem novo BEGIN/COMMIT)
      const tab1Select = await adapter.executeQuery('pg-tx', 'SELECT * FROM clientes', {
        tabId: 'tab-1',
        useTransaction: true,
      });

      // clientRecords[0] = connect test, [1] = tab-1 dedicada, [2] = tab-2 avulsa
      const tab1Client = clientRecords[1];
      const tab2Client = clientRecords[2];

      expect(tab1Client.queries).toContain('BEGIN ISOLATION LEVEL REPEATABLE READ');
      expect(tab1Client.queries).toContain("INSERT INTO clientes (nome) VALUES ('A')");
      expect(tab1Client.queries.filter((q) => q.startsWith('BEGIN'))).toHaveLength(1);
      expect(tab1Client.queries.some((q) => q === 'COMMIT')).toBe(false);
      expect(tab1Client.released).toBe(false);
      expect(tab1Select.rows).toEqual([{ client_id: tab1Client.id }]);

      expect(tab2Client.released).toBe(true);
      expect(tab2Res.rows).toEqual([{ client_id: tab2Client.id }]);

      // Commit da Aba 1 confirma e devolve o client ao pool
      const commitRes = await adapter.commitTransaction('pg-tx', 'tab-1');
      expect(commitRes.inTransaction).toBe(false);
      expect(tab1Client.queries).toContain('COMMIT');
      expect(tab1Client.released).toBe(true);

      // Nova transação na Aba 3 seguida de disconnect() -> ROLLBACK automático (prevenção de lock órfão)
      await adapter.beginTransaction('pg-tx', 'tab-3', { isolationLevel: 'serializable' });
      const tab3Client = clientRecords[3];
      expect(tab3Client.queries).toContain('BEGIN ISOLATION LEVEL SERIALIZABLE');
      expect(tab3Client.released).toBe(false);

      await adapter.disconnect('pg-tx');
      expect(tab3Client.queries).toContain('ROLLBACK');
      expect(tab3Client.released).toBe(true);
    });

    it('isola sessões dedicadas por tabId no MysqlAdapter com SET TRANSACTION ISOLATION LEVEL + START TRANSACTION e ROLLBACK em releaseTabSession', async () => {
      const connRecords: Array<{
        queries: string[];
        released: boolean;
        destroyed: boolean;
      }> = [];

      const adapter = new MysqlAdapter(() => {
        const pool: Partial<MysqlPool> = {
          getConnection: vi.fn().mockImplementation(async () => {
            const record = { queries: [] as string[], released: false, destroyed: false };
            connRecords.push(record);
            const conn: Partial<PoolConnection> = {
              threadId: connRecords.length,
              query: vi.fn().mockImplementation(async (sqlText: string) => {
                record.queries.push(sqlText);
                return [{ affectedRows: 1 }, []];
              }) as unknown as PoolConnection['query'],
              release: vi.fn(() => {
                record.released = true;
              }),
              destroy: vi.fn(() => {
                record.destroyed = true;
              }),
            };
            return conn as PoolConnection;
          }),
          query: vi.fn().mockResolvedValue([[], []]) as unknown as MysqlPool['query'],
          end: vi.fn().mockResolvedValue(undefined),
        };
        return pool as MysqlPool;
      });

      await adapter.connect(
        makeConnectionConfig({ id: 'my-tx', engine: 'mysql', port: 3306, database: 'loja' }),
        { host: '127.0.0.1', port: 3306 },
        'pw',
      );

      await adapter.executeQuery('my-tx', 'UPDATE produtos SET preco = 10 WHERE id = 1', {
        tabId: 'tab-my-1',
        useTransaction: true,
        isolationLevel: 'serializable',
        database: 'loja',
      });

      // connRecords[0] = connect test, [1] = tab-my-1
      const txConn = connRecords[1];
      expect(txConn.queries).toContain('SET TRANSACTION ISOLATION LEVEL SERIALIZABLE');
      expect(txConn.queries).toContain('START TRANSACTION');
      expect(txConn.queries).toContain('UPDATE produtos SET preco = 10 WHERE id = 1');
      expect(txConn.released).toBe(false);

      // Fechamento abrupto da aba libera com ROLLBACK automático
      await adapter.releaseTabSession('my-tx', 'tab-my-1');
      expect(txConn.queries).toContain('ROLLBACK');
      expect(txConn.released).toBe(true);

      await adapter.disconnect('my-tx');
    });

    it('isola transações por tabId no MssqlAdapter usando sql.Transaction com isolamento e rollback automático', async () => {
      const createdTxs: Array<{
        begunWith?: sql.IIsolationLevel;
        committed: boolean;
        rolledBack: boolean;
        queries: string[];
      }> = [];

      const createMockRequest = (queries: string[]) => {
        const emitter = new EventEmitter() as EventEmitter & {
          stream: boolean;
          cancel: () => void;
          query: (sqlText: string) => void;
        };
        emitter.stream = false;
        emitter.cancel = vi.fn();
        emitter.query = vi.fn((sqlText: string) => {
          queries.push(sqlText);
          queueMicrotask(() => {
            emitter.emit('rowsaffected', 2);
            emitter.emit('done', {});
          });
        });
        return emitter;
      };

      const poolFactory = () => {
        const mockPool = {
          connect: vi.fn().mockResolvedValue(undefined),
          close: vi.fn().mockResolvedValue(undefined),
          request: vi.fn(() => createMockRequest([])),
        };
        return mockPool as unknown as sql.ConnectionPool;
      };

      const txFactory = () => {
        const rec = {
          begunWith: undefined as sql.IIsolationLevel | undefined,
          committed: false,
          rolledBack: false,
          queries: [] as string[],
        };
        createdTxs.push(rec);
        const mockTx = {
          begin: vi.fn().mockImplementation(async (iso?: sql.IIsolationLevel) => {
            rec.begunWith = iso;
            return mockTx;
          }),
          commit: vi.fn().mockImplementation(async () => {
            rec.committed = true;
          }),
          rollback: vi.fn().mockImplementation(async () => {
            rec.rolledBack = true;
          }),
          request: vi.fn(() => createMockRequest(rec.queries)),
        };
        return mockTx as unknown as sql.Transaction;
      };

      const adapter = new MssqlAdapter(poolFactory, txFactory);
      await adapter.connect(
        makeConnectionConfig({ id: 'ms-tx', engine: 'mssql', port: 1433, database: 'ERP' }),
        { host: '127.0.0.1', port: 1433 },
        'pw',
      );

      const res = await adapter.executeQuery('ms-tx', 'UPDATE Clientes SET Ativo = 1 WHERE Id = 3', {
        tabId: 'tab-ms-1',
        useTransaction: true,
        isolationLevel: 'read_uncommitted',
      });

      expect(res.affectedRows).toBe(2);
      expect(createdTxs).toHaveLength(1);
      expect(createdTxs[0].begunWith).toBe(sql.ISOLATION_LEVEL.READ_UNCOMMITTED);
      expect(createdTxs[0].queries).toEqual(['UPDATE Clientes SET Ativo = 1 WHERE Id = 3']);

      await adapter.commitTransaction('ms-tx', 'tab-ms-1');
      expect(createdTxs[0].committed).toBe(true);

      // Segunda transação encerrada via disconnect -> rollback automático
      await adapter.beginTransaction('ms-tx', 'tab-ms-2', { isolationLevel: 'repeatable_read' });
      expect(createdTxs[1].begunWith).toBe(sql.ISOLATION_LEVEL.REPEATABLE_READ);
      await adapter.disconnect('ms-tx');
      expect(createdTxs[1].rolledBack).toBe(true);
    });
  });

  describe('ConnectionManager — rastreamento e ciclo de vida de transações', () => {
    let tempDir: string;
    let manager: ConnectionManager;
    let mockAdapter: DatabaseAdapter;

    beforeEach(() => {
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'south-rec014-test-'));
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
        executeQuery: vi.fn().mockResolvedValue({
          columns: [],
          rows: [],
          rowCount: 0,
          affectedRows: 1,
          executionTimeMs: 4,
          truncated: false,
        }),
        beginTransaction: vi.fn().mockResolvedValue({
          connectionId: 'c1',
          tabId: 't1',
          inTransaction: true,
          isolationLevel: 'read_committed',
          message: 'Transação iniciada com sucesso.',
          executionTimeMs: 2,
        } satisfies TransactionActionResult),
        commitTransaction: vi.fn().mockResolvedValue({
          connectionId: 'c1',
          tabId: 't1',
          inTransaction: false,
          isolationLevel: 'read_committed',
          message: 'Transação confirmada com sucesso.',
          executionTimeMs: 2,
        } satisfies TransactionActionResult),
        rollbackTransaction: vi.fn().mockResolvedValue({
          connectionId: 'c1',
          tabId: 't1',
          inTransaction: false,
          isolationLevel: 'read_committed',
          message: 'Transação revertida com sucesso.',
          executionTimeMs: 2,
        } satisfies TransactionActionResult),
        setTransactionIsolation: vi.fn().mockResolvedValue({
          connectionId: 'c1',
          tabId: 't1',
          inTransaction: false,
          isolationLevel: 'serializable',
          message: 'Nível de isolamento atualizado com sucesso.',
          executionTimeMs: 1,
        } satisfies TransactionActionResult),
        releaseTabSession: vi.fn().mockResolvedValue(undefined),
      };
      const tunnelOpener: TunnelOpener = { openTunnel: vi.fn() };
      manager = new ConnectionManager(repo, new AdapterRegistry([mockAdapter]), tunnelOpener);
    });

    afterEach(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    it('rastreia transações abertas por conexão/aba e limpa ao confirmar, reverter ou desconectar', async () => {
      const saved = manager.saveConnection({
        name: 'PG Tx',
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
      expect(manager.hasOpenTransactions()).toBe(false);

      await manager.executeQuery({
        queryId: 'q1',
        connectionId: saved.id,
        tabId: 'tab-1',
        sql: 'UPDATE clientes SET ativo = true WHERE id = 1',
        useTransaction: true,
        isolationLevel: 'repeatable_read',
      });

      expect(manager.hasOpenTransactions()).toBe(true);
      expect(manager.hasOpenTransactions(saved.id)).toBe(true);
      expect(mockAdapter.executeQuery).toHaveBeenCalledWith(
        saved.id,
        'UPDATE clientes SET ativo = true WHERE id = 1',
        expect.objectContaining({
          tabId: 'tab-1',
          useTransaction: true,
          isolationLevel: 'repeatable_read',
        }),
      );

      await manager.commitTransaction({ connectionId: saved.id, tabId: 'tab-1' });
      expect(manager.hasOpenTransactions()).toBe(false);

      await manager.beginTransaction({
        connectionId: saved.id,
        tabId: 'tab-2',
        isolationLevel: 'serializable',
      });
      expect(manager.hasOpenTransactions(saved.id)).toBe(true);

      await manager.releaseTabSession(saved.id, 'tab-2');
      expect(manager.hasOpenTransactions(saved.id)).toBe(false);
      expect(mockAdapter.releaseTabSession).toHaveBeenCalledWith(saved.id, 'tab-2');
    });
  });

  describe('Máquina de Estados na Store (useQueryTabsStore), Filtros do Log e Padrões por Ambiente', () => {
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
      });
      useSettingsStore.setState({
        settings: {
          general: { ...DEFAULT_SYSTEM_SETTINGS.general },
          editor: { ...DEFAULT_SYSTEM_SETTINGS.editor },
          security: {
            ...DEFAULT_SYSTEM_SETTINGS.security,
            destructivePolicies: { ...DEFAULT_SYSTEM_SETTINGS.security.destructivePolicies },
            transactionModes: { ...DEFAULT_SYSTEM_SETTINGS.security.transactionModes },
          },
          backup: { ...DEFAULT_SYSTEM_SETTINGS.backup },
        },
        lastSavedAt: null,
      });
    });

    afterEach(() => {
      delete (globalThis as { window?: unknown }).window;
    });

    it('inicializa o modo transacional padrão conforme o ambiente da conexão (Dev=Auto, Homolog=Inteligente, Prod=Manual)', () => {
      useConnectionsStore.setState({
        connections: [
          makeConnectionConfig({ id: 'c-dev', environment: 'development' }),
          makeConnectionConfig({ id: 'c-stg', environment: 'staging' }),
          makeConnectionConfig({ id: 'c-prod', environment: 'production' }),
        ],
      });

      const devTab = useQueryTabsStore.getState().openNewTab('c-dev');
      const stgTab = useQueryTabsStore.getState().openNewTab('c-stg');
      const prodTab = useQueryTabsStore.getState().openNewTab('c-prod');

      const getTab = (id: string) => useQueryTabsStore.getState().tabs.find((t) => t.id === id);
      expect(getTab(devTab)?.transaction.mode).toBe('auto');
      expect(getTab(stgTab)?.transaction.mode).toBe('smart');
      expect(getTab(prodTab)?.transaction.mode).toBe('manual');
      expect(getTab(prodTab)?.transaction.isolationLevel).toBe('read_committed');
    });

    it('opera o modo Commit inteligente mantendo SELECT livre e abrindo transação apenas em escritas, com Commit, Rollback e Log filtrável', async () => {
      const executeQuery = vi.fn().mockImplementation(async (req) => {
        if (String(req.sql).toUpperCase().startsWith('SELECT')) {
          return {
            columns: [{ name: 'id', dataType: 'int' }],
            rows: [{ id: 1 }],
            rowCount: 1,
            executionTimeMs: 7,
            truncated: false,
          } satisfies QueryExecutionResult;
        }
        return {
          columns: [],
          rows: [],
          rowCount: 0,
          affectedRows: 3,
          executionTimeMs: 11,
          truncated: false,
          message: 'Comando executado com sucesso (3 registros afetados).',
        } satisfies QueryExecutionResult;
      });
      const commitTransaction = vi.fn().mockResolvedValue({
        connectionId: 'c-stg',
        tabId: 'any',
        inTransaction: false,
        isolationLevel: 'repeatable_read',
        message: 'Transação confirmada com sucesso.',
        executionTimeMs: 4,
      } satisfies TransactionActionResult);
      const rollbackTransaction = vi.fn().mockResolvedValue({
        connectionId: 'c-stg',
        tabId: 'any',
        inTransaction: false,
        isolationLevel: 'repeatable_read',
        message: 'Transação revertida com sucesso.',
        executionTimeMs: 3,
      } satisfies TransactionActionResult);
      const setTransactionIsolation = vi.fn().mockResolvedValue({
        connectionId: 'c-stg',
        tabId: 'any',
        inTransaction: false,
        isolationLevel: 'repeatable_read',
        message: 'Nível de isolamento atualizado com sucesso.',
        executionTimeMs: 1,
      } satisfies TransactionActionResult);
      const releaseTabSession = vi.fn().mockResolvedValue(undefined);

      Object.defineProperty(globalThis, 'window', {
        value: {
          southApi: {
            executeQuery,
            cancelQuery: vi.fn().mockResolvedValue(true),
            commitTransaction,
            rollbackTransaction,
            setTransactionIsolation,
            releaseTabSession,
          } satisfies Partial<SouthApi>,
        },
        configurable: true,
        writable: true,
      });

      useConnectionsStore.setState({
        connections: [makeConnectionConfig({ id: 'c-stg', environment: 'staging' })],
      });

      const tabId = useQueryTabsStore.getState().openNewTab('c-stg', 'SELECT * FROM produtos');
      await useQueryTabsStore.getState().setTabIsolationLevel(tabId, 'repeatable_read');
      expect(setTransactionIsolation).toHaveBeenCalledTimes(1);

      // 1) SELECT no modo inteligente: não abre transação
      await useQueryTabsStore.getState().executeTabQuery(tabId);
      let tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId)!;
      expect(tab.transaction.inTransaction).toBe(false);
      expect(tab.transaction.pendingCount).toBe(0);
      expect(canCommitTabTransaction(tab)).toBe(false);
      expect(canRollbackTabTransaction(tab)).toBe(false);

      // 2) UPDATE no modo inteligente: abre transação e conta 1 pendência
      useQueryTabsStore.getState().updateTabSql(tabId, 'UPDATE produtos SET ativo = 1 WHERE id = 7');
      await useQueryTabsStore.getState().executeTabQuery(tabId);
      tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId)!;
      expect(tab.transaction.inTransaction).toBe(true);
      expect(tab.transaction.pendingCount).toBe(1);
      expect(hasTabPendingTransaction(tab)).toBe(true);
      expect(canCommitTabTransaction(tab)).toBe(true);
      expect(canRollbackTabTransaction(tab)).toBe(true);
      expect(executeQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({
          tabId,
          useTransaction: true,
          isolationLevel: 'repeatable_read',
        }),
      );

      // Troca de base de dados é bloqueada enquanto houver transação aberta (alinhamento REC-013)
      useQueryTabsStore.getState().setTabDatabaseContext(tabId, { database: 'outra_base' });
      expect(useQueryTabsStore.getState().tabs.find((t) => t.id === tabId)?.database).toBe('app_db');

      // 3) SELECT com transação já aberta: roda na mesma sessão dedicada sem inflar contador de escritas
      useQueryTabsStore.getState().updateTabSql(tabId, 'SELECT * FROM produtos WHERE id = 7');
      await useQueryTabsStore.getState().executeTabQuery(tabId);
      tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId)!;
      expect(tab.transaction.pendingCount).toBe(1);
      expect(executeQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({ tabId, useTransaction: true }),
      );

      // Filtros do Log de Transações na transação ativa:
      // Padrão (sem leituras): mostra BEGIN + UPDATE
      const defaultLog = filterTransactionLogEntries(tab.transaction, {
        showAllQueries: false,
        showPreviousTransactions: false,
      });
      expect(defaultLog.map((e) => e.type)).toEqual(['BEGIN', 'UPDATE']);

      // Com "Mostrar todas as consultas": inclui o SELECT dentro da transação atual
      const withReads = filterTransactionLogEntries(tab.transaction, {
        showAllQueries: true,
        showPreviousTransactions: false,
      });
      expect(withReads.map((e) => e.type)).toEqual(['BEGIN', 'UPDATE', 'SELECT']);

      // 4) Commit encerra transação e zera contador
      const committed = await useQueryTabsStore.getState().commitTabTransaction(tabId);
      expect(committed).toBe(true);
      tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId)!;
      expect(tab.transaction.inTransaction).toBe(false);
      expect(tab.transaction.pendingCount).toBe(0);
      expect(canCommitTabTransaction(tab)).toBe(false);

      // Com "Mostrar transações anteriores": exibe histórico completo da transação #1
      const previousOnly = filterTransactionLogEntries(tab.transaction, {
        showAllQueries: false,
        showPreviousTransactions: true,
      });
      expect(previousOnly.map((e) => e.type)).toEqual(['BEGIN', 'UPDATE', 'COMMIT']);

      // 5) Nova escrita seguida de fechamento da aba libera sessão (prevenção de lock órfão)
      useQueryTabsStore.getState().updateTabSql(tabId, 'INSERT INTO logs (msg) VALUES (\'ok\')');
      await useQueryTabsStore.getState().executeTabQuery(tabId);
      expect(useQueryTabsStore.getState().tabs.find((t) => t.id === tabId)?.transaction.pendingCount).toBe(1);

      useQueryTabsStore.getState().closeTab(tabId);
      expect(releaseTabSession).toHaveBeenCalledWith('c-stg', tabId);
    });
  });

  describe('Conformidade Visual, Rótulos em pt-BR, Tokens CSS e Proibição de title=', () => {
    it('formata rótulos e durações sem vazamento de termos internos', () => {
      expect(getTransactionModeLabel('auto')).toBe('Auto-commit');
      expect(getTransactionModeLabel('manual')).toBe('Commit manual');
      expect(getTransactionModeLabel('smart')).toBe('Commit inteligente');
      expect(getIsolationLevelLabel('read_committed')).toBe('Read Committed');
      expect(formatTransactionDuration(42)).toBe('42 ms');
      expect(formatTransactionDuration(1250)).toBe('1,25 s');
    });

    it('proíbe title= nativo e cores hardcoded nos novos componentes e estilos do REC-014', () => {
      const filesToCheck = [
        '../src/renderer/components/SqlEditorPane.tsx',
        '../src/renderer/components/TransactionLogModal.tsx',
        '../src/renderer/components/PendingTransactionModal.tsx',
        '../src/renderer/components/SettingsModal.tsx',
      ];

      for (const relPath of filesToCheck) {
        const source = fs.readFileSync(path.resolve(__dirname, relPath), 'utf-8');
        expect(source).not.toMatch(/\btitle=/);
      }

      const cssSource = fs.readFileSync(
        path.resolve(__dirname, '../src/renderer/styles/global.css'),
        'utf-8',
      );
      const rec014Start = cssSource.indexOf('/* ── REC-014:');
      expect(rec014Start).toBeGreaterThan(-1);
      const rec014Css = cssSource.slice(rec014Start);
      expect(rec014Css).not.toMatch(/#[0-9A-Fa-f]{3,8}\b/);
      expect(rec014Css).not.toMatch(/\brgba?\s*\(/i);
      expect(rec014Css).not.toMatch(/\bhsla?\s*\(/i);
    });
  });
});
