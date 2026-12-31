import sql from 'mssql';
import type {
  ColumnMetadata,
  ConnectionConfig,
  ConnectionTestPayload,
  ConnectionTestResult,
  DatabaseAdapter,
  DatabaseObjectNode,
  GridApplyEditsRequest,
  GridApplyEditsResult,
  IndexMetadata,
  ListObjectsParent,
  ObjectDetailsRequest,
  ObjectDetailsResult,
  QueryColumn,
  QueryEditabilityMetadata,
  QueryExecutionOptions,
  QueryExecutionResult,
  QueryTabDatabaseContext,
  ResolvedEndpoint,
  TableColumnsRequest,
  TransactionActionResult,
  TransactionIsolationLevel,
  TriggerMetadata,
} from '../../shared/database';
import {
  analyzeSqlForGridEditability,
  evaluateGridEditability,
  type GridTableEditabilityContext,
} from '../../shared/gridEditability';
import { sanitizeDatabaseError } from './adapterRegistry';
import {
  buildIndexDdl,
  buildSchemaFolders,
  buildTableDdl,
  buildTableFolders,
  buildViewFolders,
  formatQualifiedName,
} from './ddlBuilder';
import {
  assertSingleAffectedRowForOperation,
  buildParameterizedGridMutationBatch,
  formatGridApplyEditsMessage,
  GridEditValidationError,
  type BuiltParameterizedMutation,
} from './gridUpdateBuilder';
import {
  clampMaxRows,
  disambiguateColumnNames,
  mapArrayRowToRecord,
  normalizeQueryRows,
} from './querySerializer';
import { buildTabTransactionKey, DEFAULT_ISOLATION_LEVEL } from './transactionUtils';

const CONNECT_TIMEOUT_MS = 10_000;
const REQUEST_TIMEOUT_MS = 30_000;

export const MSSQL_LIST_DATABASES_SQL = `SELECT name
FROM sys.databases
WHERE state = 0
ORDER BY name`;

export const MSSQL_CHECK_DATABASE_SQL = `SELECT state
FROM sys.databases
WHERE name = @dbName`;

const MSSQL_MISSING_DB_MESSAGE = 'O banco de dados informado não foi encontrado no servidor.';

/**
 * Identifica erros de autenticação do driver MSSQL/tedious.
 * Necessário porque o Login7TokenHandler do tedious sobrescreve o erro 4060
 * ("Cannot open database") pelo erro 18456 ("Login failed for user") quando o
 * servidor rejeita a abertura de um banco inexistente ou inacessível.
 */
export function isMssqlLoginError(error: unknown): boolean {
  const err = (error ?? {}) as { code?: unknown; message?: unknown };
  const code = String(err.code ?? '').toUpperCase();
  const message = String(err.message ?? '').toLowerCase();
  return code === 'ELOGIN' || message.includes('login failed');
}

export function parseMssqlDatabases(rows: ReadonlyArray<{ name?: unknown }>): string[] {
  const seen = new Set<string>();
  for (const row of rows) {
    if (typeof row.name === 'string') {
      const name = row.name.trim();
      if (name) seen.add(name);
    }
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b));
}

function formatMssqlColumnType(row: {
  data_type: string;
  max_length: number;
  precision: number;
  scale: number;
}): string {
  const type = row.data_type.toLowerCase();
  if (type === 'nvarchar' || type === 'nchar') {
    const len = row.max_length === -1 ? 'MAX' : String(Math.floor(row.max_length / 2));
    return `${row.data_type}(${len})`;
  }
  if (type === 'varchar' || type === 'char' || type === 'varbinary' || type === 'binary') {
    const len = row.max_length === -1 ? 'MAX' : String(row.max_length);
    return `${row.data_type}(${len})`;
  }
  if (type === 'decimal' || type === 'numeric') {
    return row.scale > 0 ? `${row.data_type}(${row.precision},${row.scale})` : `${row.data_type}(${row.precision})`;
  }
  return row.data_type;
}

function buildMssqlConfig(
  config: Pick<ConnectionTestPayload, 'database' | 'username' | 'ssl'>,
  endpoint: ResolvedEndpoint,
  secretPassword: string,
): sql.config {
  return {
    server: endpoint.host,
    port: endpoint.port,
    database: config.database || undefined,
    user: config.username,
    password: secretPassword,
    connectionTimeout: CONNECT_TIMEOUT_MS,
    requestTimeout: REQUEST_TIMEOUT_MS,
    pool: {
      max: 10,
      min: 0,
      idleTimeoutMillis: 30_000,
    },
    options: {
      encrypt: config.ssl.enabled,
      trustServerCertificate: !config.ssl.rejectUnauthorized,
    },
  };
}

export type MssqlPoolFactory = (config: sql.config) => sql.ConnectionPool;
export type MssqlTransactionFactory = (pool: sql.ConnectionPool) => sql.Transaction;

export function mapMssqlIsolationLevel(level: TransactionIsolationLevel): sql.IIsolationLevel {
  switch (level) {
    case 'read_uncommitted':
      return sql.ISOLATION_LEVEL.READ_UNCOMMITTED;
    case 'read_committed':
      return sql.ISOLATION_LEVEL.READ_COMMITTED;
    case 'repeatable_read':
      return sql.ISOLATION_LEVEL.REPEATABLE_READ;
    case 'serializable':
      return sql.ISOLATION_LEVEL.SERIALIZABLE;
  }
}

interface MssqlSessionMeta {
  config: ConnectionConfig;
  endpoint: ResolvedEndpoint;
  secretPassword: string;
  defaultDatabase: string;
}

interface MssqlTabTransaction {
  connectionId: string;
  tabId: string;
  pool: sql.ConnectionPool;
  transaction: sql.Transaction;
  isolationLevel: TransactionIsolationLevel;
  database?: string;
}

export class MssqlAdapter implements DatabaseAdapter {
  readonly engine = 'mssql' as const;
  private readonly poolFactory: MssqlPoolFactory;
  private readonly transactionFactory: MssqlTransactionFactory;
  private readonly pools = new Map<string, sql.ConnectionPool>();
  private readonly sessions = new Map<string, MssqlSessionMeta>();
  private readonly databasePools = new Map<string, Map<string, sql.ConnectionPool>>();
  private readonly pendingDatabasePools = new Map<string, Promise<sql.ConnectionPool>>();
  private readonly tabTransactions = new Map<string, MssqlTabTransaction>();
  private readonly tabIsolationPreferences = new Map<string, TransactionIsolationLevel>();

  constructor(
    poolFactory: MssqlPoolFactory = (cfg) => new sql.ConnectionPool(cfg),
    transactionFactory: MssqlTransactionFactory = (pool) => new sql.Transaction(pool),
  ) {
    this.poolFactory = poolFactory;
    this.transactionFactory = transactionFactory;
  }

  private getPool(connectionId: string): sql.ConnectionPool {
    const pool = this.pools.get(connectionId);
    if (!pool) {
      throw new Error('Sessão do SQL Server não está ativa.');
    }
    return pool;
  }

  private async resolvePoolForDatabase(
    connectionId: string,
    database?: string,
  ): Promise<sql.ConnectionPool> {
    const defaultPool = this.getPool(connectionId);
    const targetDatabase = database?.trim() ?? '';
    const session = this.sessions.get(connectionId);
    if (
      !targetDatabase ||
      !session ||
      targetDatabase.toLowerCase() === session.defaultDatabase.toLowerCase()
    ) {
      return defaultPool;
    }

    const normalizedKey = targetDatabase.toLowerCase();
    const existing = this.databasePools.get(connectionId)?.get(normalizedKey);
    if (existing) {
      return existing;
    }

    const pendingKey = `${connectionId}::${normalizedKey}`;
    const pending = this.pendingDatabasePools.get(pendingKey);
    if (pending) {
      return pending;
    }

    const creation = (async () => {
      const secondaryConfig = buildMssqlConfig(
        { ...session.config, database: targetDatabase },
        session.endpoint,
        session.secretPassword,
      );
      const secondaryPool = this.poolFactory({
        ...secondaryConfig,
        pool: {
          max: 3,
          min: 0,
          idleTimeoutMillis: 30_000,
        },
      });
      try {
        await secondaryPool.connect();
        if (!this.pools.has(connectionId)) {
          await secondaryPool.close().catch(() => undefined);
          throw new Error('Sessão do SQL Server não está ativa.');
        }
        let byDb = this.databasePools.get(connectionId);
        if (!byDb) {
          byDb = new Map<string, sql.ConnectionPool>();
          this.databasePools.set(connectionId, byDb);
        }
        byDb.set(normalizedKey, secondaryPool);
        return secondaryPool;
      } catch (error) {
        await secondaryPool.close().catch(() => undefined);
        throw new Error(sanitizeDatabaseError(error));
      } finally {
        this.pendingDatabasePools.delete(pendingKey);
      }
    })();

    this.pendingDatabasePools.set(pendingKey, creation);
    return creation;
  }

  private async fetchColumns(
    pool: sql.ConnectionPool,
    schema: string,
    tableName: string,
  ): Promise<ColumnMetadata[]> {
    const colRes = await pool
      .request()
      .input('schema', sql.NVarChar, schema)
      .input('objectName', sql.NVarChar, tableName)
      .query<{
        column_name: string;
        data_type: string;
        max_length: number;
        precision: number;
        scale: number;
        is_nullable: boolean;
        is_identity?: boolean;
        default_definition: string | null;
      }>(
        `SELECT
           c.name AS column_name,
           tp.name AS data_type,
           c.max_length,
           c.precision,
           c.scale,
           c.is_nullable,
           c.is_identity,
           dc.definition AS default_definition
         FROM sys.columns c
         JOIN sys.types tp ON tp.user_type_id = c.user_type_id
         JOIN sys.objects o ON o.object_id = c.object_id
         JOIN sys.schemas s ON s.schema_id = o.schema_id
         LEFT JOIN sys.default_constraints dc ON dc.object_id = c.default_object_id
         WHERE s.name = @schema AND o.name = @objectName
         ORDER BY c.column_id`,
      );

    const pkRes = await pool
      .request()
      .input('schema', sql.NVarChar, schema)
      .input('objectName', sql.NVarChar, tableName)
      .query<{ column_name: string }>(
        `SELECT c.name AS column_name
         FROM sys.indexes i
         JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
         JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
         JOIN sys.objects o ON o.object_id = i.object_id
         JOIN sys.schemas s ON s.schema_id = o.schema_id
         WHERE s.name = @schema AND o.name = @objectName AND i.is_primary_key = 1`,
      );

    const fkRes = await pool
      .request()
      .input('schema', sql.NVarChar, schema)
      .input('objectName', sql.NVarChar, tableName)
      .query<{
        column_name: string;
        ref_schema: string;
        ref_table: string;
        ref_column: string;
      }>(
        `SELECT
           pc.name AS column_name,
           rs.name AS ref_schema,
           rt.name AS ref_table,
           rc.name AS ref_column
         FROM sys.foreign_key_columns fkc
         JOIN sys.tables pt ON pt.object_id = fkc.parent_object_id
         JOIN sys.schemas ps ON ps.schema_id = pt.schema_id
         JOIN sys.columns pc ON pc.object_id = fkc.parent_object_id AND pc.column_id = fkc.parent_column_id
         JOIN sys.tables rt ON rt.object_id = fkc.referenced_object_id
         JOIN sys.schemas rs ON rs.schema_id = rt.schema_id
         JOIN sys.columns rc ON rc.object_id = fkc.referenced_object_id AND rc.column_id = fkc.referenced_column_id
         WHERE ps.name = @schema AND pt.name = @objectName`,
      );

    const pkColumns = new Set(pkRes.recordset.map((row) => row.column_name));
    const fkTargets = new Map<string, string>();
    for (const row of fkRes.recordset) {
      fkTargets.set(row.column_name, `${row.ref_schema}.${row.ref_table}.${row.ref_column}`);
    }

    return colRes.recordset.map((row) => {
      const fkTarget = fkTargets.get(row.column_name);
      const isAutoIncrement = Boolean(row.is_identity);
      const hasDefault =
        isAutoIncrement ||
        (typeof row.default_definition === 'string' && row.default_definition.trim().length > 0);
      return {
        name: row.column_name,
        dataType: formatMssqlColumnType(row),
        nullable: Boolean(row.is_nullable),
        defaultValue: row.default_definition,
        isPrimaryKey: pkColumns.has(row.column_name),
        isForeignKey: fkTargets.has(row.column_name),
        foreignKeyTarget: fkTarget,
        isAutoIncrement,
        hasDefault,
      };
    });
  }

  private async fetchIndexes(
    pool: sql.ConnectionPool,
    schema: string,
    tableName: string,
  ): Promise<IndexMetadata[]> {
    const res = await pool
      .request()
      .input('schema', sql.NVarChar, schema)
      .input('objectName', sql.NVarChar, tableName)
      .query<{
        index_name: string;
        is_unique: boolean;
        is_primary_key: boolean;
        column_name: string;
      }>(
        `SELECT
           i.name AS index_name,
           i.is_unique,
           i.is_primary_key,
           c.name AS column_name
         FROM sys.indexes i
         JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
         JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
         JOIN sys.objects o ON o.object_id = i.object_id
         JOIN sys.schemas s ON s.schema_id = o.schema_id
         WHERE s.name = @schema
           AND o.name = @objectName
           AND i.name IS NOT NULL
           AND ic.is_included_column = 0
         ORDER BY i.is_primary_key DESC, i.name, ic.key_ordinal`,
      );

    const grouped = new Map<string, IndexMetadata>();
    for (const row of res.recordset) {
      const existing = grouped.get(row.index_name);
      if (existing) {
        existing.columns.push(row.column_name);
      } else {
        grouped.set(row.index_name, {
          name: row.index_name,
          columns: [row.column_name],
          isUnique: Boolean(row.is_unique),
          isPrimary: Boolean(row.is_primary_key),
        });
      }
    }

    return Array.from(grouped.values());
  }

  private async fetchEditabilityIndexes(
    pool: sql.ConnectionPool,
    schema: string,
    tableName: string,
  ): Promise<IndexMetadata[]> {
    const res = await pool
      .request()
      .input('schema', sql.NVarChar, schema)
      .input('objectName', sql.NVarChar, tableName)
      .query<{
        index_name: string;
        is_unique: boolean;
        is_primary_key: boolean;
        column_name: string;
      }>(
        `SELECT
           i.name AS index_name,
           i.is_unique,
           i.is_primary_key,
           c.name AS column_name
         FROM sys.indexes i
         JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
         JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
         JOIN sys.objects o ON o.object_id = i.object_id
         JOIN sys.schemas s ON s.schema_id = o.schema_id
         WHERE s.name = @schema
           AND o.name = @objectName
           AND i.name IS NOT NULL
           AND (i.is_primary_key = 1 OR i.is_unique = 1)
           AND i.is_disabled = 0
           AND i.has_filter = 0
           AND ic.is_included_column = 0
         ORDER BY i.is_primary_key DESC, i.name, ic.key_ordinal`,
      );

    const grouped = new Map<string, IndexMetadata>();
    for (const row of res.recordset) {
      const existing = grouped.get(row.index_name);
      if (existing) {
        existing.columns.push(row.column_name);
      } else {
        grouped.set(row.index_name, {
          name: row.index_name,
          columns: [row.column_name],
          isUnique: Boolean(row.is_unique),
          isPrimary: Boolean(row.is_primary_key),
        });
      }
    }

    return Array.from(grouped.values());
  }

  private async resolveQueryEditability(
    connectionId: string,
    pool: sql.ConnectionPool,
    sqlText: string,
    resultColumns: QueryColumn[],
    options?: QueryExecutionOptions,
  ): Promise<QueryEditabilityMetadata> {
    const parsed = analyzeSqlForGridEditability(sqlText);
    if (!parsed.eligible) {
      return evaluateGridEditability({ sql: sqlText, resultColumns });
    }

    let tableMeta: GridTableEditabilityContext | null = null;
    try {
      const targetDatabase = parsed.target.database?.trim() || options?.database?.trim() || undefined;
      const metaPool = parsed.target.database?.trim()
        ? await this.resolvePoolForDatabase(connectionId, parsed.target.database)
        : pool;

      const explicitSchema = parsed.target.schema?.trim();
      const objRes = explicitSchema
        ? await metaPool
            .request()
            .input('schema', sql.NVarChar, explicitSchema)
            .input('objectName', sql.NVarChar, parsed.target.table)
            .query<{ schema_name?: string; object_name?: string; object_type?: string }>(
              `SELECT TOP 1
                 s.name AS schema_name,
                 o.name AS object_name,
                 o.type AS object_type
               FROM sys.objects o
               JOIN sys.schemas s ON s.schema_id = o.schema_id
               WHERE LOWER(s.name) = LOWER(@schema)
                 AND LOWER(o.name) = LOWER(@objectName)
                 AND o.type IN ('U', 'V')
               ORDER BY CASE WHEN o.name = @objectName THEN 0 ELSE 1 END`,
            )
        : await metaPool
            .request()
            .input('preferredSchema', sql.NVarChar, options?.schema?.trim() || 'dbo')
            .input('objectName', sql.NVarChar, parsed.target.table)
            .query<{ schema_name?: string; object_name?: string; object_type?: string }>(
              `SELECT TOP 1
                 s.name AS schema_name,
                 o.name AS object_name,
                 o.type AS object_type
               FROM sys.objects o
               JOIN sys.schemas s ON s.schema_id = o.schema_id
               WHERE LOWER(o.name) = LOWER(@objectName)
                 AND o.type IN ('U', 'V')
                 AND s.name IN (@preferredSchema, SCHEMA_NAME(), 'dbo')
               ORDER BY
                 CASE
                   WHEN LOWER(s.name) = LOWER(@preferredSchema) THEN 0
                   WHEN s.name = SCHEMA_NAME() THEN 1
                   WHEN s.name = 'dbo' THEN 2
                   ELSE 3
                 END,
                 CASE WHEN o.name = @objectName THEN 0 ELSE 1 END`,
            );

      const row = objRes.recordset?.[0];
      const objectType = typeof row?.object_type === 'string' ? row.object_type.trim().toUpperCase() : '';
      if (row?.schema_name && row?.object_name && (objectType === 'U' || objectType === 'V')) {
        const objectKind: GridTableEditabilityContext['objectKind'] =
          objectType === 'U' ? 'table' : 'view';
        const resolvedTarget = {
          ...(targetDatabase ? { database: targetDatabase } : {}),
          schema: row.schema_name,
          table: row.object_name,
        };

        if (objectKind === 'table') {
          const [tableColumns, indexes] = await Promise.all([
            this.fetchColumns(metaPool, row.schema_name, row.object_name),
            this.fetchEditabilityIndexes(metaPool, row.schema_name, row.object_name),
          ]);
          tableMeta = {
            objectKind,
            target: resolvedTarget,
            tableColumns,
            indexes,
          };
        } else {
          tableMeta = {
            objectKind,
            target: resolvedTarget,
            tableColumns: [],
            indexes: [],
          };
        }
      }
    } catch {
      tableMeta = null;
    }

    return evaluateGridEditability({
      sql: sqlText,
      resultColumns,
      tableMeta,
    });
  }

  private async fetchTriggers(
    pool: sql.ConnectionPool,
    schema: string,
    tableName: string,
  ): Promise<TriggerMetadata[]> {
    const res = await pool
      .request()
      .input('schema', sql.NVarChar, schema)
      .input('objectName', sql.NVarChar, tableName)
      .query<{
        trigger_name: string;
        is_instead_of_trigger: boolean;
        event_type: string | null;
      }>(
        `SELECT
           tr.name AS trigger_name,
           tr.is_instead_of_trigger,
           te.type_desc AS event_type
         FROM sys.triggers tr
         JOIN sys.objects o ON o.object_id = tr.parent_id
         JOIN sys.schemas s ON s.schema_id = o.schema_id
         LEFT JOIN sys.trigger_events te ON te.object_id = tr.object_id
         WHERE s.name = @schema AND o.name = @objectName
         ORDER BY tr.name, te.type_desc`,
      );

    const grouped = new Map<string, { timing: string; events: string[] }>();
    for (const row of res.recordset) {
      const timing = row.is_instead_of_trigger ? 'INSTEAD OF' : 'AFTER';
      const existing = grouped.get(row.trigger_name);
      if (existing) {
        if (row.event_type && !existing.events.includes(row.event_type)) {
          existing.events.push(row.event_type);
        }
      } else {
        grouped.set(row.trigger_name, {
          timing,
          events: row.event_type ? [row.event_type] : [],
        });
      }
    }

    return Array.from(grouped.entries()).map(([name, info]) => ({
      name,
      timing: info.timing,
      event: info.events.join(', ') || 'DML',
    }));
  }

  private async resolveMssqlConnectionError(
    error: unknown,
    config: Pick<ConnectionTestPayload, 'database' | 'username' | 'ssl'>,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<string> {
    const sanitized = sanitizeDatabaseError(error);
    const targetDb = config.database.trim();

    if (
      !targetDb ||
      sanitized === MSSQL_MISSING_DB_MESSAGE ||
      !isMssqlLoginError(error)
    ) {
      return sanitized;
    }

    const probePool = this.poolFactory(
      buildMssqlConfig({ ...config, database: '' }, endpoint, secretPassword),
    );
    try {
      await probePool.connect();
      const result = await probePool
        .request()
        .input('dbName', sql.NVarChar, targetDb)
        .query<{ state: number }>(MSSQL_CHECK_DATABASE_SQL);
      const row = result.recordset[0];
      if (!row) {
        return MSSQL_MISSING_DB_MESSAGE;
      }
      if (row.state !== 0) {
        return 'O banco de dados informado está indisponível ou offline no servidor.';
      }
      return 'O usuário informado não possui permissão para acessar este banco de dados.';
    } catch {
      return sanitized;
    } finally {
      await probePool.close().catch(() => undefined);
    }
  }

  async testConnection(
    config: ConnectionTestPayload,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<ConnectionTestResult> {
    const startedAt = Date.now();
    const pool = this.poolFactory(buildMssqlConfig(config, endpoint, secretPassword));

    try {
      await pool.connect();
      const result = await pool.request().query<{ version: string }>('SELECT @@VERSION AS version');
      const rawVersion = result.recordset[0]?.version ?? '';
      const serverVersion = rawVersion.split('\n')[0]?.trim() || 'Microsoft SQL Server';

      return {
        success: true,
        latencyMs: Date.now() - startedAt,
        serverVersion,
        message: 'Conexão estabelecida com sucesso.',
      };
    } catch (error) {
      const message = await this.resolveMssqlConnectionError(
        error,
        config,
        endpoint,
        secretPassword,
      );
      return {
        success: false,
        latencyMs: Date.now() - startedAt,
        message,
      };
    } finally {
      await pool.close().catch(() => undefined);
    }
  }

  async listDatabases(
    config: ConnectionTestPayload,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<string[]> {
    const pool = new sql.ConnectionPool(
      buildMssqlConfig({ ...config, database: '' }, endpoint, secretPassword),
    );

    try {
      await pool.connect();
      const result = await pool.request().query<{ name: string }>(MSSQL_LIST_DATABASES_SQL);
      return parseMssqlDatabases(result.recordset);
    } catch (error) {
      throw new Error(sanitizeDatabaseError(error));
    } finally {
      await pool.close().catch(() => undefined);
    }
  }

  async connect(
    config: ConnectionConfig,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<void> {
    await this.disconnect(config.id);

    const pool = this.poolFactory(buildMssqlConfig(config, endpoint, secretPassword));
    try {
      await pool.connect();
      this.pools.set(config.id, pool);
      this.sessions.set(config.id, {
        config,
        endpoint,
        secretPassword,
        defaultDatabase: config.database.trim(),
      });
    } catch (error) {
      await pool.close().catch(() => undefined);
      const message = await this.resolveMssqlConnectionError(
        error,
        config,
        endpoint,
        secretPassword,
      );
      throw new Error(message);
    }
  }

  async beginTransaction(
    connectionId: string,
    tabId: string,
    options?: QueryTabDatabaseContext & { isolationLevel?: TransactionIsolationLevel },
  ): Promise<TransactionActionResult> {
    const startedAt = Date.now();
    const key = buildTabTransactionKey(connectionId, tabId);
    const existing = this.tabTransactions.get(key);
    if (existing) {
      return {
        connectionId,
        tabId,
        inTransaction: true,
        isolationLevel: existing.isolationLevel,
        message: 'Transação já está ativa nesta aba.',
        executionTimeMs: Date.now() - startedAt,
      };
    }

    const isolationLevel =
      options?.isolationLevel ?? this.tabIsolationPreferences.get(key) ?? DEFAULT_ISOLATION_LEVEL;
    const pool = await this.resolvePoolForDatabase(connectionId, options?.database);
    const transaction = this.transactionFactory(pool);

    try {
      await transaction.begin(mapMssqlIsolationLevel(isolationLevel));
      this.tabIsolationPreferences.set(key, isolationLevel);
      this.tabTransactions.set(key, {
        connectionId,
        tabId,
        pool,
        transaction,
        isolationLevel,
        database: options?.database?.trim() || undefined,
      });

      return {
        connectionId,
        tabId,
        inTransaction: true,
        isolationLevel,
        message: 'Transação iniciada com sucesso.',
        executionTimeMs: Date.now() - startedAt,
      };
    } catch (error) {
      throw new Error(sanitizeDatabaseError(error));
    }
  }

  async commitTransaction(connectionId: string, tabId: string): Promise<TransactionActionResult> {
    const startedAt = Date.now();
    const key = buildTabTransactionKey(connectionId, tabId);
    const tx = this.tabTransactions.get(key);
    const fallbackLevel = this.tabIsolationPreferences.get(key) ?? DEFAULT_ISOLATION_LEVEL;
    if (!tx) {
      return {
        connectionId,
        tabId,
        inTransaction: false,
        isolationLevel: fallbackLevel,
        message: 'Nenhuma transação ativa nesta aba.',
        executionTimeMs: Date.now() - startedAt,
      };
    }

    this.tabTransactions.delete(key);
    try {
      await tx.transaction.commit();
      return {
        connectionId,
        tabId,
        inTransaction: false,
        isolationLevel: tx.isolationLevel,
        message: 'Transação confirmada com sucesso.',
        executionTimeMs: Date.now() - startedAt,
      };
    } catch (error) {
      throw new Error(sanitizeDatabaseError(error));
    }
  }

  async rollbackTransaction(connectionId: string, tabId: string): Promise<TransactionActionResult> {
    const startedAt = Date.now();
    const key = buildTabTransactionKey(connectionId, tabId);
    const tx = this.tabTransactions.get(key);
    const fallbackLevel = this.tabIsolationPreferences.get(key) ?? DEFAULT_ISOLATION_LEVEL;
    if (!tx) {
      return {
        connectionId,
        tabId,
        inTransaction: false,
        isolationLevel: fallbackLevel,
        message: 'Nenhuma transação ativa nesta aba.',
        executionTimeMs: Date.now() - startedAt,
      };
    }

    this.tabTransactions.delete(key);
    try {
      await tx.transaction.rollback();
      return {
        connectionId,
        tabId,
        inTransaction: false,
        isolationLevel: tx.isolationLevel,
        message: 'Transação revertida com sucesso.',
        executionTimeMs: Date.now() - startedAt,
      };
    } catch (error) {
      throw new Error(sanitizeDatabaseError(error));
    }
  }

  async setTransactionIsolation(
    connectionId: string,
    tabId: string,
    isolationLevel: TransactionIsolationLevel,
  ): Promise<TransactionActionResult> {
    const startedAt = Date.now();
    const key = buildTabTransactionKey(connectionId, tabId);
    const tx = this.tabTransactions.get(key);
    this.tabIsolationPreferences.set(key, isolationLevel);

    return {
      connectionId,
      tabId,
      inTransaction: Boolean(tx),
      isolationLevel,
      message: tx
        ? 'Nível de isolamento salvo para a próxima transação.'
        : 'Nível de isolamento atualizado com sucesso.',
      executionTimeMs: Date.now() - startedAt,
    };
  }

  async releaseTabSession(connectionId: string, tabId: string): Promise<void> {
    const key = buildTabTransactionKey(connectionId, tabId);
    this.tabIsolationPreferences.delete(key);
    const tx = this.tabTransactions.get(key);
    if (tx) {
      this.tabTransactions.delete(key);
      await tx.transaction.rollback().catch(() => undefined);
    }
  }

  async disconnect(connectionId: string): Promise<void> {
    const prefix = `${connectionId}::`;
    const activeForConn = Array.from(this.tabTransactions.entries()).filter(([key]) =>
      key.startsWith(prefix),
    );
    await Promise.allSettled(
      activeForConn.map(async ([key, tx]) => {
        this.tabTransactions.delete(key);
        await tx.transaction.rollback().catch(() => undefined);
      }),
    );
    for (const key of Array.from(this.tabIsolationPreferences.keys())) {
      if (key.startsWith(prefix)) {
        this.tabIsolationPreferences.delete(key);
      }
    }

    this.sessions.delete(connectionId);
    const pool = this.pools.get(connectionId);
    const secondaryMap = this.databasePools.get(connectionId);
    this.pools.delete(connectionId);
    this.databasePools.delete(connectionId);

    const toClose: sql.ConnectionPool[] = [];
    if (pool) toClose.push(pool);
    if (secondaryMap) {
      toClose.push(...secondaryMap.values());
    }
    if (toClose.length === 0) return;
    await Promise.allSettled(toClose.map((p) => p.close().catch(() => undefined)));
  }

  async listSessionDatabases(connectionId: string): Promise<string[]> {
    const pool = this.getPool(connectionId);
    try {
      const result = await pool.request().query<{ name: string }>(MSSQL_LIST_DATABASES_SQL);
      return parseMssqlDatabases(result.recordset);
    } catch (error) {
      throw new Error(sanitizeDatabaseError(error));
    }
  }

  async listObjects(
    connectionId: string,
    parent?: ListObjectsParent,
    options?: { database?: string },
  ): Promise<DatabaseObjectNode[]> {
    const pool = await this.resolvePoolForDatabase(connectionId, options?.database);

    try {
      if (!parent) {
        const res = await pool.request().query<{ schema_name: string }>(
          `SELECT s.name AS schema_name
           FROM sys.schemas s
           WHERE s.name NOT IN ('sys', 'INFORMATION_SCHEMA', 'guest')
             AND s.name NOT LIKE 'db[_]%'
             AND (
               s.name = 'dbo'
               OR EXISTS (
                 SELECT 1 FROM sys.objects o
                 WHERE o.schema_id = s.schema_id AND o.type IN ('U', 'V')
               )
             )
           ORDER BY CASE WHEN s.name = 'dbo' THEN 0 ELSE 1 END, s.name`,
        );

        return res.recordset.map((row) => ({
          id: `schema:${row.schema_name}`,
          name: row.schema_name,
          kind: 'schema',
          schema: row.schema_name,
          hasChildren: true,
        }));
      }

      if (parent.kind === 'schema') {
        return buildSchemaFolders(parent.name);
      }

      if (parent.kind === 'table' && parent.schema) {
        return buildTableFolders(parent.schema, parent.name);
      }

      if (parent.kind === 'view' && parent.schema) {
        return buildViewFolders(parent.schema, parent.name);
      }

      if (parent.kind === 'folder' && parent.schema) {
        if (parent.folderCategory === 'tables') {
          const res = await pool
            .request()
            .input('schema', sql.NVarChar, parent.schema)
            .query<{ name: string }>(
              `SELECT t.name
               FROM sys.tables t
               JOIN sys.schemas s ON s.schema_id = t.schema_id
               WHERE s.name = @schema
               ORDER BY t.name`,
            );
          return res.recordset.map((row) => ({
            id: `table:${parent.schema}:${row.name}`,
            name: row.name,
            kind: 'table',
            schema: parent.schema,
            hasChildren: true,
          }));
        }

        if (parent.folderCategory === 'views') {
          const res = await pool
            .request()
            .input('schema', sql.NVarChar, parent.schema)
            .query<{ name: string }>(
              `SELECT v.name
               FROM sys.views v
               JOIN sys.schemas s ON s.schema_id = v.schema_id
               WHERE s.name = @schema
               ORDER BY v.name`,
            );
          return res.recordset.map((row) => ({
            id: `view:${parent.schema}:${row.name}`,
            name: row.name,
            kind: 'view',
            schema: parent.schema,
            hasChildren: true,
          }));
        }

        if (parent.folderCategory === 'columns' && parent.parentObject) {
          const columns = await this.fetchColumns(pool, parent.schema, parent.parentObject);
          return columns.map((col) => ({
            id: `column:${parent.schema}:${parent.parentObject}:${col.name}`,
            name: col.name,
            kind: 'column',
            schema: parent.schema,
            parentObject: parent.parentObject,
            hasChildren: false,
            detail: `${col.dataType}${col.nullable ? '' : ' • NOT NULL'}`,
            isPrimaryKey: col.isPrimaryKey,
            isForeignKey: col.isForeignKey,
          }));
        }

        if (parent.folderCategory === 'indexes' && parent.parentObject) {
          const indexes = await this.fetchIndexes(pool, parent.schema, parent.parentObject);
          return indexes.map((idx) => ({
            id: `index:${parent.schema}:${parent.parentObject}:${idx.name}`,
            name: idx.name,
            kind: 'index',
            schema: parent.schema,
            parentObject: parent.parentObject,
            hasChildren: false,
            detail: idx.isPrimary ? 'PK' : idx.isUnique ? 'UNIQUE' : idx.columns.join(', '),
          }));
        }

        if (parent.folderCategory === 'triggers' && parent.parentObject) {
          const triggers = await this.fetchTriggers(pool, parent.schema, parent.parentObject);
          return triggers.map((tr) => ({
            id: `trigger:${parent.schema}:${parent.parentObject}:${tr.name}`,
            name: tr.name,
            kind: 'trigger',
            schema: parent.schema,
            parentObject: parent.parentObject,
            hasChildren: false,
            detail: `${tr.timing} ${tr.event}`,
          }));
        }
      }

      return [];
    } catch (error) {
      throw new Error(sanitizeDatabaseError(error));
    }
  }

  async getObjectDetails(
    connectionId: string,
    request: Omit<ObjectDetailsRequest, 'connectionId'>,
  ): Promise<ObjectDetailsResult> {
    const pool = await this.resolvePoolForDatabase(connectionId, request.database);
    const schema = request.schema || 'dbo';

    try {
      if (request.kind === 'table') {
        const [columns, indexes, triggers] = await Promise.all([
          this.fetchColumns(pool, schema, request.name),
          this.fetchIndexes(pool, schema, request.name),
          this.fetchTriggers(pool, schema, request.name),
        ]);

        return {
          name: request.name,
          schema,
          kind: 'table',
          ddl: buildTableDdl('mssql', request.name, schema, columns, indexes),
          columns,
          indexes,
          triggers,
        };
      }

      if (request.kind === 'view') {
        const [columns, defRes] = await Promise.all([
          this.fetchColumns(pool, schema, request.name),
          pool
            .request()
            .input('schema', sql.NVarChar, schema)
            .input('objectName', sql.NVarChar, request.name)
            .query<{ definition: string | null }>(
              `SELECT OBJECT_DEFINITION(v.object_id) AS definition
               FROM sys.views v
               JOIN sys.schemas s ON s.schema_id = v.schema_id
               WHERE s.name = @schema AND v.name = @objectName`,
            ),
        ]);

        const rawDef = defRes.recordset[0]?.definition?.trim() ?? '';
        const qualified = formatQualifiedName('mssql', request.name, schema);
        const ddl = rawDef || `-- Definição não disponível para a view ${qualified}.`;

        return {
          name: request.name,
          schema,
          kind: 'view',
          ddl,
          columns,
          indexes: [],
          triggers: [],
        };
      }

      if (request.kind === 'index') {
        const tableName = request.parentObject ?? '';
        const indexes = tableName ? await this.fetchIndexes(pool, schema, tableName) : [];
        const targetIndex = indexes.find((idx) => idx.name === request.name);

        const ddl =
          targetIndex && tableName
            ? buildIndexDdl('mssql', targetIndex, tableName, schema)
            : `-- Definição não disponível para o índice ${request.name}.`;

        return {
          name: request.name,
          schema,
          kind: 'index',
          ddl,
          columns: [],
          indexes: [],
          triggers: [],
        };
      }

      const trigRes = await pool
        .request()
        .input('schema', sql.NVarChar, schema)
        .input('objectName', sql.NVarChar, request.name)
        .query<{ definition: string | null }>(
          `SELECT OBJECT_DEFINITION(tr.object_id) AS definition
           FROM sys.triggers tr
           JOIN sys.objects o ON o.object_id = tr.parent_id
           JOIN sys.schemas s ON s.schema_id = o.schema_id
           WHERE s.name = @schema AND tr.name = @objectName`,
        );

      const trigDef =
        trigRes.recordset[0]?.definition?.trim() ||
        `-- Definição não disponível para a trigger ${request.name}.`;

      return {
        name: request.name,
        schema,
        kind: 'trigger',
        ddl: trigDef,
        columns: [],
        indexes: [],
        triggers: [],
      };
    } catch (error) {
      throw new Error(sanitizeDatabaseError(error));
    }
  }

  async getTableColumns(
    connectionId: string,
    request: Omit<TableColumnsRequest, 'connectionId'>,
  ): Promise<ColumnMetadata[]> {
    const pool = await this.resolvePoolForDatabase(connectionId, request.database);
    const schema = request.schema?.trim() || 'dbo';
    try {
      return await this.fetchColumns(pool, schema, request.table.trim());
    } catch (error) {
      throw new Error(sanitizeDatabaseError(error));
    }
  }

  async executeQuery(
    connectionId: string,
    sqlText: string,
    options?: QueryExecutionOptions,
  ): Promise<QueryExecutionResult> {
    if (options?.signal?.aborted) {
      throw new Error('Consulta cancelada pelo usuário.');
    }

    const tabId = options?.tabId?.trim();
    const txKey = tabId ? buildTabTransactionKey(connectionId, tabId) : null;
    let activeTx = txKey ? this.tabTransactions.get(txKey) : undefined;

    if (!activeTx && tabId && options?.useTransaction) {
      await this.beginTransaction(connectionId, tabId, {
        database: options.database,
        schema: options.schema,
        isolationLevel: options.isolationLevel,
      });
      activeTx = txKey ? this.tabTransactions.get(txKey) : undefined;
    }

    const pool = activeTx
      ? activeTx.pool
      : await this.resolvePoolForDatabase(connectionId, options?.database);
    const maxRows = clampMaxRows(options?.maxRows);
    const startedAt = Date.now();

    const request = activeTx ? activeTx.transaction.request() : pool.request();
    request.stream = true;
    // Evita que o driver `mssql` agrupe colunas com nomes repetidos em arrays (ex.: [" ", " "]).
    request.arrayRowMode = true;

    let abortedByUser = false;
    let limitReached = false;
    let settled = false;
    let hasRecordset = false;
    let columns: QueryColumn[] = [];
    let columnNames: string[] = [];
    const collectedRows: Record<string, unknown>[] = [];
    let totalAffectedRows = 0;

    const queryResult = await new Promise<QueryExecutionResult>((resolve, reject) => {
      const cleanup = () => {
        options?.signal?.removeEventListener('abort', cancelHandler);
      };

      const finishSuccess = () => {
        if (settled) return;
        settled = true;
        cleanup();
        const executionTimeMs = Date.now() - startedAt;

        if (hasRecordset || columns.length > 0 || collectedRows.length > 0) {
          const finalColumns =
            columns.length > 0
              ? columns
              : collectedRows[0]
                ? Object.keys(collectedRows[0]).map((name) => ({ name, dataType: '' }))
                : [];
          const { rows } = normalizeQueryRows(collectedRows, maxRows);
          resolve({
            columns: finalColumns,
            rows,
            rowCount: rows.length,
            executionTimeMs,
            truncated: limitReached,
          });
          return;
        }

        resolve({
          columns: [],
          rows: [],
          rowCount: 0,
          affectedRows: totalAffectedRows,
          executionTimeMs,
          truncated: false,
          message: `Comando executado com sucesso (${totalAffectedRows} ${totalAffectedRows === 1 ? 'registro afetado' : 'registros afetados'}).`,
        });
      };

      const cancelHandler = () => {
        abortedByUser = true;
        request.cancel();
      };

      options?.signal?.addEventListener('abort', cancelHandler, { once: true });

      request.on('recordset', (colMetadata) => {
        if (limitReached || settled) return;
        hasRecordset = true;
        if (columns.length === 0 && colMetadata) {
          const rawEntries = (
            Array.isArray(colMetadata) ? colMetadata : Object.values(colMetadata)
          ) as Array<{ name: string; type?: { name?: string } }>;
          columns = disambiguateColumnNames(
            rawEntries.map((col) => ({
              name: col.name,
              dataType: col.type?.name ? String(col.type.name) : '',
            })),
          );
          columnNames = columns.map((col) => col.name);
        }
      });

      request.on('row', (row: Record<string, unknown> | unknown[]) => {
        if (limitReached || settled) return;
        if (collectedRows.length >= maxRows) {
          limitReached = true;
          request.cancel();
          finishSuccess();
          return;
        }
        collectedRows.push(
          Array.isArray(row) ? mapArrayRowToRecord(row, columnNames) : row,
        );
      });

      request.on('rowsaffected', (rowCount: number) => {
        if (typeof rowCount === 'number' && Number.isFinite(rowCount)) {
          totalAffectedRows += rowCount;
        }
      });

      request.on('error', (error: unknown) => {
        if (settled) return;
        const errCode = String((error as { code?: string })?.code ?? '').toUpperCase();
        if (limitReached && !abortedByUser && errCode === 'ECANCEL') {
          finishSuccess();
          return;
        }
        settled = true;
        cleanup();
        if (abortedByUser || options?.signal?.aborted || errCode === 'ECANCEL') {
          reject(new Error('Consulta cancelada pelo usuário.'));
          return;
        }
        reject(new Error(sanitizeDatabaseError(error)));
      });

      request.on('done', () => {
        finishSuccess();
      });

      request.query(sqlText);
    });

    if (queryResult.columns.length > 0 || queryResult.rows.length > 0) {
      queryResult.editability = await this.resolveQueryEditability(
        connectionId,
        pool,
        sqlText,
        queryResult.columns,
        options,
      );
    }

    return queryResult;
  }

  private async executeParameterizedGridMutation(
    transaction: sql.Transaction,
    stmt: BuiltParameterizedMutation,
  ): Promise<void> {
    const req = transaction.request();
    for (const param of stmt.namedParams) {
      req.input(param.name, param.value);
    }
    const res = await req.query(stmt.sql);
    const affected =
      Array.isArray(res.rowsAffected) && res.rowsAffected.length > 0
        ? Number(res.rowsAffected[0])
        : 0;
    assertSingleAffectedRowForOperation(affected, stmt.operation, stmt.rowIndex);
  }

  async applyGridEdits(
    connectionId: string,
    request: Omit<GridApplyEditsRequest, 'connectionId'>,
  ): Promise<GridApplyEditsResult> {
    const batch = buildParameterizedGridMutationBatch('mssql', request);
    const { statements, updateCount, insertCount, deleteCount, updatedCells } = batch;
    const startedAt = Date.now();

    const targetDatabase = request.target.database?.trim() || request.database?.trim();
    const tabId = request.tabId?.trim();
    const txKey = tabId ? buildTabTransactionKey(connectionId, tabId) : null;
    let activeTx = txKey ? this.tabTransactions.get(txKey) : undefined;
    let startedNewTabTx = false;

    if (!activeTx && tabId && request.useTransaction) {
      await this.beginTransaction(connectionId, tabId, {
        database: targetDatabase,
        schema: request.schema,
        isolationLevel: request.isolationLevel,
      });
      activeTx = txKey ? this.tabTransactions.get(txKey) : undefined;
      startedNewTabTx = Boolean(activeTx);
    }

    if (activeTx) {
      const savepoint = '_south_grid_edit';
      try {
        await activeTx.transaction.request().query(`SAVE TRANSACTION ${savepoint}`);
        for (const stmt of statements) {
          await this.executeParameterizedGridMutation(activeTx.transaction, stmt);
        }

        const executionTimeMs = Date.now() - startedAt;
        return {
          updatedRows: updateCount,
          updatedCells,
          insertedRows: insertCount,
          deletedRows: deleteCount,
          executionTimeMs,
          inTabTransaction: true,
          message: formatGridApplyEditsMessage(updateCount, updatedCells, true, {
            insertedRows: insertCount,
            deletedRows: deleteCount,
          }),
        };
      } catch (error) {
        if (startedNewTabTx && tabId) {
          await this.rollbackTransaction(connectionId, tabId).catch(() => undefined);
        } else {
          await activeTx.transaction
            .request()
            .query(`ROLLBACK TRANSACTION ${savepoint}`)
            .catch(() => undefined);
        }
        if (error instanceof GridEditValidationError) {
          throw error;
        }
        throw new Error(sanitizeDatabaseError(error));
      }
    }

    const pool = await this.resolvePoolForDatabase(connectionId, targetDatabase);
    const atomicTx = this.transactionFactory(pool);
    let begun = false;

    try {
      await atomicTx.begin();
      begun = true;
      for (const stmt of statements) {
        await this.executeParameterizedGridMutation(atomicTx, stmt);
      }
      await atomicTx.commit();

      const executionTimeMs = Date.now() - startedAt;
      return {
        updatedRows: updateCount,
        updatedCells,
        insertedRows: insertCount,
        deletedRows: deleteCount,
        executionTimeMs,
        inTabTransaction: false,
        message: formatGridApplyEditsMessage(updateCount, updatedCells, false, {
          insertedRows: insertCount,
          deletedRows: deleteCount,
        }),
      };
    } catch (error) {
      if (begun) {
        await atomicTx.rollback().catch(() => undefined);
      }
      if (error instanceof GridEditValidationError) {
        throw error;
      }
      throw new Error(sanitizeDatabaseError(error));
    }
  }
}
