import mysql, { type FieldPacket, type Pool, type PoolConnection, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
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
} from './gridUpdateBuilder';
import { clampMaxRows, normalizeQueryRows } from './querySerializer';
import {
  buildTabTransactionKey,
  DEFAULT_ISOLATION_LEVEL,
  formatSqlIsolationLevel,
} from './transactionUtils';

const CONNECT_TIMEOUT_MS = 10_000;

export const MYSQL_LIST_DATABASES_SQL = 'SHOW DATABASES';

export const MYSQL_SYSTEM_DATABASES = new Set([
  'information_schema',
  'mysql',
  'performance_schema',
  'sys',
]);

export function parseMysqlDatabases(rows: ReadonlyArray<Record<string, unknown>>): string[] {
  const seen = new Set<string>();
  for (const row of rows) {
    const rawValue = row.Database ?? row.database ?? Object.values(row)[0];
    if (typeof rawValue === 'string') {
      const name = rawValue.trim();
      if (name && !MYSQL_SYSTEM_DATABASES.has(name.toLowerCase())) {
        seen.add(name);
      }
    }
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b));
}

export function quoteMysqlDatabaseIdentifier(database: string): string {
  const trimmed = database.trim();
  if (!trimmed || trimmed.includes('\0')) {
    throw new Error('Nome de base de dados inválido para MySQL / MariaDB.');
  }
  return `\`${trimmed.replace(/`/g, '``')}\``;
}

export type MysqlPoolFactory = (config: mysql.PoolOptions) => Pool;

interface VersionRow extends RowDataPacket {
  version: string;
}

interface SchemaRow extends RowDataPacket {
  schema_name: string;
}

interface TableNameRow extends RowDataPacket {
  table_name: string;
}

interface MysqlTableTypeRow extends RowDataPacket {
  table_name?: string;
  table_schema?: string;
  table_type?: string;
}

interface MysqlColumnRow extends RowDataPacket {
  column_name: string;
  column_type: string;
  is_nullable: string;
  column_default: string | null;
  column_key: string;
  extra?: string | null;
}

interface MysqlFkRow extends RowDataPacket {
  column_name: string;
  ref_schema: string | null;
  ref_table: string | null;
  ref_column: string | null;
}

interface MysqlIndexRow extends RowDataPacket {
  index_name: string;
  non_unique: number;
  column_name: string;
  seq_in_index: number;
}

interface MysqlTriggerRow extends RowDataPacket {
  trigger_name: string;
  action_timing: string;
  event_manipulation: string;
  event_object_table: string;
  action_statement: string;
}

interface MysqlViewRow extends RowDataPacket {
  view_definition: string | null;
}

interface MysqlShowCreateRow extends RowDataPacket {
  'Create Table'?: string;
}

interface MysqlTabTransaction {
  connectionId: string;
  tabId: string;
  pool: Pool;
  conn: PoolConnection;
  threadId?: number;
  isolationLevel: TransactionIsolationLevel;
  database?: string;
  defaultDatabase: string;
  needsDefaultRestore: boolean;
  destroyOnRelease: boolean;
}

export class MysqlAdapter implements DatabaseAdapter {
  readonly engine = 'mysql' as const;
  private readonly poolFactory: MysqlPoolFactory;
  private readonly pools = new Map<string, Pool>();
  private readonly sessions = new Map<string, { defaultDatabase: string }>();
  private readonly tabTransactions = new Map<string, MysqlTabTransaction>();
  private readonly tabIsolationPreferences = new Map<string, TransactionIsolationLevel>();

  constructor(poolFactory: MysqlPoolFactory = (cfg) => mysql.createPool(cfg)) {
    this.poolFactory = poolFactory;
  }

  private getPool(connectionId: string): Pool {
    const pool = this.pools.get(connectionId);
    if (!pool) {
      throw new Error('Sessão do MySQL / MariaDB não está ativa.');
    }
    return pool;
  }

  private async fetchColumns(
    pool: Pool,
    schema: string,
    tableName: string,
  ): Promise<ColumnMetadata[]> {
    const [colRows] = await pool.query<MysqlColumnRow[]>(
      `SELECT
         COLUMN_NAME AS column_name,
         COLUMN_TYPE AS column_type,
         IS_NULLABLE AS is_nullable,
         COLUMN_DEFAULT AS column_default,
         COLUMN_KEY AS column_key,
         EXTRA AS extra
       FROM information_schema.columns
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
       ORDER BY ORDINAL_POSITION`,
      [schema, tableName],
    );

    const [fkRows] = await pool.query<MysqlFkRow[]>(
      `SELECT
         COLUMN_NAME AS column_name,
         REFERENCED_TABLE_SCHEMA AS ref_schema,
         REFERENCED_TABLE_NAME AS ref_table,
         REFERENCED_COLUMN_NAME AS ref_column
       FROM information_schema.key_column_usage
       WHERE TABLE_SCHEMA = ?
         AND TABLE_NAME = ?
         AND REFERENCED_TABLE_NAME IS NOT NULL`,
      [schema, tableName],
    );

    const fkTargets = new Map<string, string>();
    for (const row of fkRows) {
      const target =
        row.ref_schema && row.ref_table && row.ref_column
          ? `${row.ref_schema}.${row.ref_table}.${row.ref_column}`
          : '';
      fkTargets.set(row.column_name, target);
    }

    return colRows.map((row) => {
      const fkTarget = fkTargets.get(row.column_name);
      const isAutoIncrement =
        typeof row.extra === 'string' && row.extra.toLowerCase().includes('auto_increment');
      const hasDefault =
        isAutoIncrement || (row.column_default !== null && row.column_default !== undefined);
      return {
        name: row.column_name,
        dataType: row.column_type,
        nullable: row.is_nullable === 'YES',
        defaultValue: row.column_default,
        isPrimaryKey: row.column_key === 'PRI',
        isForeignKey: fkTargets.has(row.column_name),
        foreignKeyTarget: fkTarget || undefined,
        isAutoIncrement,
        hasDefault,
      };
    });
  }

  private async fetchIndexes(
    pool: Pool,
    schema: string,
    tableName: string,
  ): Promise<IndexMetadata[]> {
    const [rows] = await pool.query<MysqlIndexRow[]>(
      `SELECT
         INDEX_NAME AS index_name,
         NON_UNIQUE AS non_unique,
         COLUMN_NAME AS column_name,
         SEQ_IN_INDEX AS seq_in_index
       FROM information_schema.statistics
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
       ORDER BY CASE WHEN INDEX_NAME = 'PRIMARY' THEN 0 ELSE 1 END, INDEX_NAME, SEQ_IN_INDEX`,
      [schema, tableName],
    );

    const grouped = new Map<string, IndexMetadata>();
    for (const row of rows) {
      if (!row.column_name) {
        continue;
      }
      const existing = grouped.get(row.index_name);
      if (existing) {
        existing.columns.push(row.column_name);
      } else {
        grouped.set(row.index_name, {
          name: row.index_name,
          columns: [row.column_name],
          isUnique: Number(row.non_unique) === 0,
          isPrimary: row.index_name === 'PRIMARY',
        });
      }
    }

    return Array.from(grouped.values());
  }

  private async resolveQueryEditability(
    pool: Pool,
    effectiveDatabase: string,
    sqlText: string,
    resultColumns: QueryColumn[],
  ): Promise<QueryEditabilityMetadata> {
    const parsed = analyzeSqlForGridEditability(sqlText);
    if (!parsed.eligible) {
      return evaluateGridEditability({ sql: sqlText, resultColumns });
    }

    let tableMeta: GridTableEditabilityContext | null = null;
    try {
      const targetSchema =
        parsed.target.schema?.trim() || parsed.target.database?.trim() || effectiveDatabase;

      if (targetSchema && typeof pool.query === 'function') {
        const [tableRows] = await pool.query<MysqlTableTypeRow[]>(
          `SELECT TABLE_NAME AS table_name, TABLE_SCHEMA AS table_schema, TABLE_TYPE AS table_type
           FROM information_schema.tables
           WHERE LOWER(TABLE_SCHEMA) = LOWER(?) AND LOWER(TABLE_NAME) = LOWER(?)
           ORDER BY CASE WHEN TABLE_NAME = ? THEN 0 ELSE 1 END
           LIMIT 1`,
          [targetSchema, parsed.target.table, parsed.target.table],
        );

        const row = tableRows?.[0];
        const rawType = typeof row?.table_type === 'string' ? row.table_type.toUpperCase() : '';
        if (row?.table_name && row?.table_schema && (rawType === 'BASE TABLE' || rawType === 'VIEW')) {
          const objectKind: GridTableEditabilityContext['objectKind'] =
            rawType === 'BASE TABLE' ? 'table' : 'view';
          const resolvedTarget = {
            database: row.table_schema,
            schema: row.table_schema,
            table: row.table_name,
          };

          if (objectKind === 'table') {
            const [tableColumns, indexes] = await Promise.all([
              this.fetchColumns(pool, row.table_schema, row.table_name),
              this.fetchIndexes(pool, row.table_schema, row.table_name),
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
    pool: Pool,
    schema: string,
    tableName: string,
  ): Promise<TriggerMetadata[]> {
    const [rows] = await pool.query<MysqlTriggerRow[]>(
      `SELECT
         TRIGGER_NAME AS trigger_name,
         ACTION_TIMING AS action_timing,
         EVENT_MANIPULATION AS event_manipulation,
         EVENT_OBJECT_TABLE AS event_object_table,
         ACTION_STATEMENT AS action_statement
       FROM information_schema.triggers
       WHERE TRIGGER_SCHEMA = ? AND EVENT_OBJECT_TABLE = ?
       ORDER BY TRIGGER_NAME`,
      [schema, tableName],
    );

    return rows.map((row) => ({
      name: row.trigger_name,
      timing: row.action_timing,
      event: row.event_manipulation,
    }));
  }

  async testConnection(
    config: ConnectionTestPayload,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<ConnectionTestResult> {
    const startedAt = Date.now();
    let conn: mysql.Connection | null = null;

    try {
      conn = await mysql.createConnection({
        host: endpoint.host,
        port: endpoint.port,
        database: config.database || undefined,
        user: config.username,
        password: secretPassword,
        connectTimeout: CONNECT_TIMEOUT_MS,
        ssl: config.ssl.enabled ? { rejectUnauthorized: config.ssl.rejectUnauthorized } : undefined,
      });

      const [rows] = await conn.query<VersionRow[]>('SELECT VERSION() AS version');
      const serverVersion = rows[0]?.version ? `MySQL / MariaDB ${rows[0].version}` : 'MySQL / MariaDB';

      return {
        success: true,
        latencyMs: Date.now() - startedAt,
        serverVersion,
        message: 'Conexão estabelecida com sucesso.',
      };
    } catch (error) {
      return {
        success: false,
        latencyMs: Date.now() - startedAt,
        message: sanitizeDatabaseError(error),
      };
    } finally {
      if (conn) {
        await conn.end().catch(() => undefined);
      }
    }
  }

  async listDatabases(
    config: ConnectionTestPayload,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<string[]> {
    let conn: mysql.Connection | null = null;
    try {
      conn = await mysql.createConnection({
        host: endpoint.host,
        port: endpoint.port,
        user: config.username,
        password: secretPassword,
        connectTimeout: CONNECT_TIMEOUT_MS,
        ssl: config.ssl.enabled ? { rejectUnauthorized: config.ssl.rejectUnauthorized } : undefined,
      });

      const [rows] = await conn.query<RowDataPacket[]>(MYSQL_LIST_DATABASES_SQL);
      return parseMysqlDatabases(rows);
    } catch (error) {
      throw new Error(sanitizeDatabaseError(error));
    } finally {
      if (conn) {
        await conn.end().catch(() => undefined);
      }
    }
  }

  async connect(
    config: ConnectionConfig,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<void> {
    await this.disconnect(config.id);

    const defaultDatabase = config.database.trim();
    const pool = this.poolFactory({
      host: endpoint.host,
      port: endpoint.port,
      database: defaultDatabase || undefined,
      user: config.username,
      password: secretPassword,
      connectionLimit: 10,
      connectTimeout: CONNECT_TIMEOUT_MS,
      ssl: config.ssl.enabled ? { rejectUnauthorized: config.ssl.rejectUnauthorized } : undefined,
    });

    try {
      const conn = await pool.getConnection();
      conn.release();
      this.pools.set(config.id, pool);
      this.sessions.set(config.id, { defaultDatabase });
    } catch (error) {
      await pool.end().catch(() => undefined);
      throw new Error(sanitizeDatabaseError(error));
    }
  }

  private async finishTabTransaction(
    key: string,
    tx: MysqlTabTransaction,
    action: 'COMMIT' | 'ROLLBACK',
    silent = false,
  ): Promise<void> {
    this.tabTransactions.delete(key);
    let destroyConn = tx.destroyOnRelease;
    try {
      await tx.conn.query(action);
    } catch (error) {
      destroyConn = true;
      if (!silent) {
        throw new Error(sanitizeDatabaseError(error));
      }
    } finally {
      if (!destroyConn && tx.needsDefaultRestore && tx.defaultDatabase) {
        try {
          await tx.conn.query(`USE ${quoteMysqlDatabaseIdentifier(tx.defaultDatabase)}`);
        } catch {
          destroyConn = true;
        }
      }
      if (destroyConn && typeof tx.conn.destroy === 'function') {
        tx.conn.destroy();
      } else {
        tx.conn.release();
      }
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

    const pool = this.getPool(connectionId);
    const isolationLevel =
      options?.isolationLevel ?? this.tabIsolationPreferences.get(key) ?? DEFAULT_ISOLATION_LEVEL;
    const defaultDatabase = this.sessions.get(connectionId)?.defaultDatabase ?? '';
    const requestedDatabase = options?.database?.trim() || options?.schema?.trim() || '';
    const effectiveDatabase = requestedDatabase || defaultDatabase;
    let needsDefaultRestore = false;
    let destroyOnRelease = false;

    const conn = await pool.getConnection();
    try {
      if (effectiveDatabase) {
        await conn.query(`USE ${quoteMysqlDatabaseIdentifier(effectiveDatabase)}`);
        if (!defaultDatabase && requestedDatabase) {
          destroyOnRelease = true;
        } else if (defaultDatabase && requestedDatabase && requestedDatabase !== defaultDatabase) {
          needsDefaultRestore = true;
        }
      }

      await conn.query(
        `SET TRANSACTION ISOLATION LEVEL ${formatSqlIsolationLevel(isolationLevel)}`,
      );
      await conn.query('START TRANSACTION');

      this.tabIsolationPreferences.set(key, isolationLevel);
      this.tabTransactions.set(key, {
        connectionId,
        tabId,
        pool,
        conn,
        threadId: conn.threadId,
        isolationLevel,
        database: effectiveDatabase || undefined,
        defaultDatabase,
        needsDefaultRestore,
        destroyOnRelease,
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
      if (typeof conn.destroy === 'function') {
        conn.destroy();
      } else {
        conn.release();
      }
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

    await this.finishTabTransaction(key, tx, 'COMMIT');
    return {
      connectionId,
      tabId,
      inTransaction: false,
      isolationLevel: tx.isolationLevel,
      message: 'Transação confirmada com sucesso.',
      executionTimeMs: Date.now() - startedAt,
    };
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

    await this.finishTabTransaction(key, tx, 'ROLLBACK');
    return {
      connectionId,
      tabId,
      inTransaction: false,
      isolationLevel: tx.isolationLevel,
      message: 'Transação revertida com sucesso.',
      executionTimeMs: Date.now() - startedAt,
    };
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
      await this.finishTabTransaction(key, tx, 'ROLLBACK', true);
    }
  }

  async disconnect(connectionId: string): Promise<void> {
    const prefix = `${connectionId}::`;
    const activeForConn = Array.from(this.tabTransactions.entries()).filter(([key]) =>
      key.startsWith(prefix),
    );
    await Promise.allSettled(
      activeForConn.map(([key, tx]) => this.finishTabTransaction(key, tx, 'ROLLBACK', true)),
    );
    for (const key of Array.from(this.tabIsolationPreferences.keys())) {
      if (key.startsWith(prefix)) {
        this.tabIsolationPreferences.delete(key);
      }
    }

    this.sessions.delete(connectionId);
    const pool = this.pools.get(connectionId);
    if (!pool) return;
    this.pools.delete(connectionId);
    await pool.end().catch(() => undefined);
  }

  async listSessionDatabases(connectionId: string): Promise<string[]> {
    const pool = this.getPool(connectionId);
    try {
      const [rows] = await pool.query<RowDataPacket[]>(MYSQL_LIST_DATABASES_SQL);
      return parseMysqlDatabases(rows);
    } catch (error) {
      throw new Error(sanitizeDatabaseError(error));
    }
  }

  async listObjects(
    connectionId: string,
    parent?: ListObjectsParent,
    _options?: { database?: string },
  ): Promise<DatabaseObjectNode[]> {
    const pool = this.getPool(connectionId);

    try {
      if (!parent) {
        const [rows] = await pool.query<SchemaRow[]>(
          `SELECT SCHEMA_NAME AS schema_name
           FROM information_schema.schemata
           WHERE SCHEMA_NAME NOT IN ('information_schema', 'mysql', 'performance_schema', 'sys')
           ORDER BY CASE WHEN SCHEMA_NAME = DATABASE() THEN 0 ELSE 1 END, SCHEMA_NAME`,
        );

        return rows.map((row) => ({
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
          const [rows] = await pool.query<TableNameRow[]>(
            `SELECT TABLE_NAME AS table_name
             FROM information_schema.tables
             WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'
             ORDER BY TABLE_NAME`,
            [parent.schema],
          );
          return rows.map((row) => ({
            id: `table:${parent.schema}:${row.table_name}`,
            name: row.table_name,
            kind: 'table',
            schema: parent.schema,
            hasChildren: true,
          }));
        }

        if (parent.folderCategory === 'views') {
          const [rows] = await pool.query<TableNameRow[]>(
            `SELECT TABLE_NAME AS table_name
             FROM information_schema.tables
             WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'VIEW'
             ORDER BY TABLE_NAME`,
            [parent.schema],
          );
          return rows.map((row) => ({
            id: `view:${parent.schema}:${row.table_name}`,
            name: row.table_name,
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
    const pool = this.getPool(connectionId);
    const schema = request.schema || request.database || this.sessions.get(connectionId)?.defaultDatabase;
    if (!schema) {
      throw new Error('Selecione um banco/schema para inspecionar o objeto.');
    }

    try {
      if (request.kind === 'table') {
        const [existsRows] = await pool.query<TableNameRow[]>(
          `SELECT TABLE_NAME AS table_name
           FROM information_schema.tables
           WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND TABLE_TYPE = 'BASE TABLE'`,
          [schema, request.name],
        );

        const [columns, indexes, triggers] = await Promise.all([
          this.fetchColumns(pool, schema, request.name),
          this.fetchIndexes(pool, schema, request.name),
          this.fetchTriggers(pool, schema, request.name),
        ]);

        let ddl = '';
        if (existsRows.length > 0) {
          try {
            const qualified = formatQualifiedName('mysql', request.name, schema);
            const [showRows] = await pool.query<MysqlShowCreateRow[]>(`SHOW CREATE TABLE ${qualified}`);
            const rawCreate = showRows[0]?.['Create Table'];
            if (rawCreate) {
              ddl = rawCreate.endsWith(';') ? rawCreate : `${rawCreate};`;
            }
          } catch {
            ddl = '';
          }
        }

        if (!ddl) {
          ddl = buildTableDdl('mysql', request.name, schema, columns, indexes);
        }

        return {
          name: request.name,
          schema,
          kind: 'table',
          ddl,
          columns,
          indexes,
          triggers,
        };
      }

      if (request.kind === 'view') {
        const [columns, [viewRows]] = await Promise.all([
          this.fetchColumns(pool, schema, request.name),
          pool.query<MysqlViewRow[]>(
            `SELECT VIEW_DEFINITION AS view_definition
             FROM information_schema.views
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?`,
            [schema, request.name],
          ),
        ]);

        const rawDef = viewRows[0]?.view_definition?.trim() ?? '';
        const qualified = formatQualifiedName('mysql', request.name, schema);
        const ddl = rawDef
          ? `CREATE OR REPLACE VIEW ${qualified} AS\n${rawDef};`
          : `-- Definição não disponível para a view ${qualified}.`;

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
            ? buildIndexDdl('mysql', targetIndex, tableName, schema)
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

      const [trigRows] = await pool.query<MysqlTriggerRow[]>(
        `SELECT
           TRIGGER_NAME AS trigger_name,
           ACTION_TIMING AS action_timing,
           EVENT_MANIPULATION AS event_manipulation,
           EVENT_OBJECT_TABLE AS event_object_table,
           ACTION_STATEMENT AS action_statement
         FROM information_schema.triggers
         WHERE TRIGGER_SCHEMA = ? AND TRIGGER_NAME = ?`,
        [schema, request.name],
      );

      const trig = trigRows[0];
      const ddl = trig
        ? `CREATE TRIGGER ${formatQualifiedName('mysql', trig.trigger_name, schema)}\n  ${trig.action_timing} ${trig.event_manipulation} ON ${formatQualifiedName('mysql', trig.event_object_table, schema)}\n  FOR EACH ROW\n  ${trig.action_statement};`
        : `-- Definição não disponível para a trigger ${request.name}.`;

      return {
        name: request.name,
        schema,
        kind: 'trigger',
        ddl,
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
    const pool = this.getPool(connectionId);
    const schema =
      request.schema?.trim() ||
      request.database?.trim() ||
      this.sessions.get(connectionId)?.defaultDatabase ||
      '';
    if (!schema) return [];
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
    const pool = this.getPool(connectionId);
    const maxRows = clampMaxRows(options?.maxRows);
    const startedAt = Date.now();
    const defaultDatabase = this.sessions.get(connectionId)?.defaultDatabase ?? '';
    const requestedDatabase = options?.database?.trim() || options?.schema?.trim() || '';
    const effectiveDatabase = requestedDatabase || defaultDatabase;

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

    let conn: PoolConnection | null = activeTx ? activeTx.conn : null;
    const ownsConn = !activeTx;
    let aborted = false;
    let needsDefaultRestore = false;
    let destroyOnRelease = false;

    try {
      if (ownsConn) {
        conn = await pool.getConnection();
      }
      if (!conn) {
        throw new Error('Sessão do MySQL / MariaDB não está ativa.');
      }

      const threadId = activeTx?.threadId ?? conn.threadId;

      const cancelHandler = () => {
        aborted = true;
        if (threadId) {
          void pool.query('KILL QUERY ?', [threadId]).catch(() => undefined);
        }
      };

      options?.signal?.addEventListener('abort', cancelHandler, { once: true });

      try {
        if (options?.signal?.aborted) {
          throw new Error('Consulta cancelada pelo usuário.');
        }

        if (ownsConn && effectiveDatabase) {
          await conn.query(`USE ${quoteMysqlDatabaseIdentifier(effectiveDatabase)}`);
          if (!defaultDatabase && requestedDatabase) {
            destroyOnRelease = true;
          } else if (defaultDatabase && requestedDatabase && requestedDatabase !== defaultDatabase) {
            needsDefaultRestore = true;
          }
        }

        // Limita linhas diretamente no servidor MySQL/MariaDB sem reescrever a consulta do usuário.
        await conn.query('SET SESSION sql_select_limit = ?', [maxRows + 1]);
        try {
          const [rawResult, fields] = await conn.query<RowDataPacket[] | ResultSetHeader>(sqlText);
          const executionTimeMs = Date.now() - startedAt;

          if (Array.isArray(rawResult)) {
            const rawRows = rawResult as Record<string, unknown>[];
            const fieldPackets = Array.isArray(fields) ? (fields as FieldPacket[]) : [];
            const columns: QueryColumn[] =
              fieldPackets.length > 0
                ? fieldPackets.map((field) => ({
                    name: field.name,
                    dataType: String(field.columnType ?? ''),
                  }))
                : rawRows[0]
                  ? Object.keys(rawRows[0]).map((name) => ({ name, dataType: '' }))
                  : [];

            const { rows, truncated } = normalizeQueryRows(rawRows, maxRows);
            const editability = await this.resolveQueryEditability(
              pool,
              effectiveDatabase,
              sqlText,
              columns,
            );
            return {
              columns,
              rows,
              rowCount: rows.length,
              executionTimeMs,
              truncated,
              editability,
            };
          }

          const header = rawResult as ResultSetHeader;
          const affectedRows = typeof header.affectedRows === 'number' ? header.affectedRows : 0;
          return {
            columns: [],
            rows: [],
            rowCount: 0,
            affectedRows,
            executionTimeMs,
            truncated: false,
            message: `Comando executado com sucesso (${affectedRows} ${affectedRows === 1 ? 'registro afetado' : 'registros afetados'}).`,
          };
        } finally {
          await conn.query('SET SESSION sql_select_limit = DEFAULT').catch(() => undefined);
        }
      } finally {
        options?.signal?.removeEventListener('abort', cancelHandler);
      }
    } catch (error) {
      if (aborted || options?.signal?.aborted) {
        throw new Error('Consulta cancelada pelo usuário.');
      }
      const errCode = String((error as { code?: string })?.code ?? '');
      if (errCode === 'ER_QUERY_INTERRUPTED') {
        throw new Error('Consulta cancelada pelo usuário.');
      }
      throw new Error(sanitizeDatabaseError(error));
    } finally {
      if (ownsConn && conn) {
        if (needsDefaultRestore) {
          try {
            await conn.query(`USE ${quoteMysqlDatabaseIdentifier(defaultDatabase)}`);
          } catch {
            destroyOnRelease = true;
          }
        }
        if (destroyOnRelease && typeof conn.destroy === 'function') {
          conn.destroy();
        } else {
          conn.release();
        }
      }
    }
  }

  async applyGridEdits(
    connectionId: string,
    request: Omit<GridApplyEditsRequest, 'connectionId'>,
  ): Promise<GridApplyEditsResult> {
    const batch = buildParameterizedGridMutationBatch('mysql', request);
    const { statements, updateCount, insertCount, deleteCount, updatedCells } = batch;
    const startedAt = Date.now();

    const pool = this.getPool(connectionId);
    const defaultDatabase = this.sessions.get(connectionId)?.defaultDatabase ?? '';
    const requestedDatabase =
      request.target.database?.trim() ||
      request.target.schema?.trim() ||
      request.database?.trim() ||
      request.schema?.trim() ||
      '';
    const effectiveDatabase = requestedDatabase || defaultDatabase;

    const tabId = request.tabId?.trim();
    const txKey = tabId ? buildTabTransactionKey(connectionId, tabId) : null;
    let activeTx = txKey ? this.tabTransactions.get(txKey) : undefined;
    let startedNewTabTx = false;

    if (!activeTx && tabId && request.useTransaction) {
      await this.beginTransaction(connectionId, tabId, {
        database: effectiveDatabase || undefined,
        schema: request.schema,
        isolationLevel: request.isolationLevel,
      });
      activeTx = txKey ? this.tabTransactions.get(txKey) : undefined;
      startedNewTabTx = Boolean(activeTx);
    }

    if (activeTx) {
      const savepoint = '_south_grid_edit';
      try {
        await activeTx.conn.query(`SAVEPOINT ${savepoint}`);
        for (const stmt of statements) {
          const [header] = await activeTx.conn.query<ResultSetHeader>(stmt.sql, stmt.params);
          const affected = typeof header?.affectedRows === 'number' ? header.affectedRows : 0;
          assertSingleAffectedRowForOperation(affected, stmt.operation, stmt.rowIndex);
        }
        await activeTx.conn.query(`RELEASE SAVEPOINT ${savepoint}`);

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
          await activeTx.conn.query(`ROLLBACK TO SAVEPOINT ${savepoint}`).catch(() => undefined);
          await activeTx.conn.query(`RELEASE SAVEPOINT ${savepoint}`).catch(() => undefined);
        }
        if (error instanceof GridEditValidationError) {
          throw error;
        }
        throw new Error(sanitizeDatabaseError(error));
      }
    }

    const conn = await pool.getConnection();
    let needsDefaultRestore = false;
    let destroyOnRelease = false;

    try {
      if (effectiveDatabase) {
        await conn.query(`USE ${quoteMysqlDatabaseIdentifier(effectiveDatabase)}`);
        if (!defaultDatabase && requestedDatabase) {
          destroyOnRelease = true;
        } else if (defaultDatabase && requestedDatabase && requestedDatabase !== defaultDatabase) {
          needsDefaultRestore = true;
        }
      }

      await conn.query('START TRANSACTION');
      for (const stmt of statements) {
        const [header] = await conn.query<ResultSetHeader>(stmt.sql, stmt.params);
        const affected = typeof header?.affectedRows === 'number' ? header.affectedRows : 0;
        assertSingleAffectedRowForOperation(affected, stmt.operation, stmt.rowIndex);
      }
      await conn.query('COMMIT');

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
      await conn.query('ROLLBACK').catch(() => {
        destroyOnRelease = true;
      });
      if (error instanceof GridEditValidationError) {
        throw error;
      }
      throw new Error(sanitizeDatabaseError(error));
    } finally {
      if (!destroyOnRelease && needsDefaultRestore && defaultDatabase) {
        try {
          await conn.query(`USE ${quoteMysqlDatabaseIdentifier(defaultDatabase)}`);
        } catch {
          destroyOnRelease = true;
        }
      }
      if (destroyOnRelease && typeof conn.destroy === 'function') {
        conn.destroy();
      } else {
        conn.release();
      }
    }
  }
}
