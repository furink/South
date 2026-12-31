import { Client, Pool, type PoolClient, type PoolConfig } from 'pg';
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

export const POSTGRES_LIST_DATABASES_SQL = `SELECT datname
FROM pg_database
WHERE datistemplate = false AND datallowconn = true
ORDER BY datname`;

export function buildPostgresMaintenanceCandidates(
  config: Pick<ConnectionTestPayload, 'database' | 'username'>,
): string[] {
  const rawCandidates = [
    'postgres',
    config.database.trim(),
    config.username.trim(),
    'template1',
  ];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const candidate of rawCandidates) {
    if (candidate && !seen.has(candidate)) {
      seen.add(candidate);
      result.push(candidate);
    }
  }
  return result;
}

export function parsePostgresDatabases(rows: ReadonlyArray<{ datname?: unknown }>): string[] {
  const seen = new Set<string>();
  for (const row of rows) {
    if (typeof row.datname === 'string') {
      const name = row.datname.trim();
      if (name) seen.add(name);
    }
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b));
}

export function formatPostgresSearchPath(schema: string): string {
  const trimmed = schema.trim();
  if (!trimmed || trimmed.includes('\0')) {
    throw new Error('Nome de esquema inválido para PostgreSQL.');
  }
  const quoted = `"${trimmed.replace(/"/g, '""')}"`;
  return trimmed === 'public' ? quoted : `${quoted}, "public"`;
}

export type PostgresPoolFactory = (config: PoolConfig) => Pool;

interface PostgresSessionMeta {
  config: ConnectionConfig;
  endpoint: ResolvedEndpoint;
  secretPassword: string;
  defaultDatabase: string;
}

interface PostgresTabTransaction {
  connectionId: string;
  tabId: string;
  pool: Pool;
  client: PoolClient;
  backendPid?: number;
  isolationLevel: TransactionIsolationLevel;
  database?: string;
  schema?: string;
  searchPathApplied: boolean;
}

function formatPgColumnType(row: {
  data_type: string;
  udt_name: string;
  character_maximum_length: number | null;
  numeric_precision: number | null;
  numeric_scale: number | null;
}): string {
  const base = row.data_type === 'USER-DEFINED' ? row.udt_name : row.data_type;
  if (row.character_maximum_length !== null) {
    return `${base}(${row.character_maximum_length})`;
  }
  if (
    row.numeric_precision !== null &&
    (base === 'numeric' || base === 'decimal')
  ) {
    return row.numeric_scale !== null && row.numeric_scale > 0
      ? `${base}(${row.numeric_precision},${row.numeric_scale})`
      : `${base}(${row.numeric_precision})`;
  }
  return base;
}

/**
 * Verifica se a consulta é uma única instrução SELECT/WITH elegível para cursor server-side.
 */
function stripTrailingSemicolonIfSingleSelect(sqlText: string): string | null {
  let cleaned = '';
  let i = 0;

  while (i < sqlText.length) {
    const ch = sqlText[i];
    const next = sqlText[i + 1];
    if (ch === '-' && next === '-') {
      const end = sqlText.indexOf('\n', i);
      i = end === -1 ? sqlText.length : end + 1;
      cleaned += ' ';
      continue;
    }
    if (ch === '/' && next === '*') {
      const end = sqlText.indexOf('*/', i + 2);
      i = end === -1 ? sqlText.length : end + 2;
      cleaned += ' ';
      continue;
    }
    if (ch === "'") {
      let end = i + 1;
      while (end < sqlText.length) {
        if (sqlText[end] === "'" && sqlText[end + 1] === "'") {
          end += 2;
          continue;
        }
        if (sqlText[end] === "'") {
          end += 1;
          break;
        }
        end += 1;
      }
      cleaned += "''";
      i = end;
      continue;
    }
    cleaned += ch;
    i += 1;
  }

  const trimmedCleaned = cleaned.trim().replace(/;+\s*$/, '');
  if (!trimmedCleaned || trimmedCleaned.includes(';')) {
    return null;
  }
  if (!/^(SELECT|WITH)\b/i.test(trimmedCleaned)) {
    return null;
  }
  return sqlText.trim().replace(/;+\s*$/, '');
}

export class PostgresAdapter implements DatabaseAdapter {
  readonly engine = 'postgresql' as const;
  private readonly poolFactory: PostgresPoolFactory;
  private readonly pools = new Map<string, Pool>();
  private readonly sessions = new Map<string, PostgresSessionMeta>();
  private readonly databasePools = new Map<string, Map<string, Pool>>();
  private readonly pendingDatabasePools = new Map<string, Promise<Pool>>();
  private readonly tabTransactions = new Map<string, PostgresTabTransaction>();
  private readonly tabIsolationPreferences = new Map<string, TransactionIsolationLevel>();

  constructor(poolFactory: PostgresPoolFactory = (cfg) => new Pool(cfg)) {
    this.poolFactory = poolFactory;
  }

  private getPool(connectionId: string): Pool {
    const pool = this.pools.get(connectionId);
    if (!pool) {
      throw new Error('Sessão do PostgreSQL não está ativa.');
    }
    return pool;
  }

  private buildPoolOptions(
    config: ConnectionConfig,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
    database: string,
    max = 5,
  ): PoolConfig {
    return {
      host: endpoint.host,
      port: endpoint.port,
      database,
      user: config.username,
      password: secretPassword,
      max,
      connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
      ssl: config.ssl.enabled ? { rejectUnauthorized: config.ssl.rejectUnauthorized } : false,
    };
  }

  private async resolvePoolForDatabase(connectionId: string, database?: string): Promise<Pool> {
    const defaultPool = this.getPool(connectionId);
    const targetDatabase = database?.trim() ?? '';
    const session = this.sessions.get(connectionId);
    if (!targetDatabase || !session || targetDatabase === session.defaultDatabase) {
      return defaultPool;
    }

    const existing = this.databasePools.get(connectionId)?.get(targetDatabase);
    if (existing) {
      return existing;
    }

    const pendingKey = `${connectionId}::${targetDatabase}`;
    const pending = this.pendingDatabasePools.get(pendingKey);
    if (pending) {
      return pending;
    }

    const creation = (async () => {
      const secondaryPool = this.poolFactory(
        this.buildPoolOptions(
          session.config,
          session.endpoint,
          session.secretPassword,
          targetDatabase,
          3,
        ),
      );
      try {
        const client = await secondaryPool.connect();
        client.release();
        if (!this.pools.has(connectionId)) {
          await secondaryPool.end().catch(() => undefined);
          throw new Error('Sessão do PostgreSQL não está ativa.');
        }
        let byDb = this.databasePools.get(connectionId);
        if (!byDb) {
          byDb = new Map<string, Pool>();
          this.databasePools.set(connectionId, byDb);
        }
        byDb.set(targetDatabase, secondaryPool);
        return secondaryPool;
      } catch (error) {
        await secondaryPool.end().catch(() => undefined);
        throw new Error(sanitizeDatabaseError(error));
      } finally {
        this.pendingDatabasePools.delete(pendingKey);
      }
    })();

    this.pendingDatabasePools.set(pendingKey, creation);
    return creation;
  }

  private async fetchColumns(
    pool: Pool,
    schema: string,
    tableName: string,
  ): Promise<ColumnMetadata[]> {
    const colResult = await pool.query<{
      column_name: string;
      data_type: string;
      udt_name: string;
      is_nullable: string;
      column_default: string | null;
      is_identity: string | null;
      character_maximum_length: number | null;
      numeric_precision: number | null;
      numeric_scale: number | null;
    }>(
      `SELECT
         column_name,
         data_type,
         udt_name,
         is_nullable,
         column_default,
         is_identity,
         character_maximum_length,
         numeric_precision,
         numeric_scale
       FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = $2
       ORDER BY ordinal_position`,
      [schema, tableName],
    );

    const keyResult = await pool.query<{
      column_name: string;
      constraint_type: string;
      ref_schema: string | null;
      ref_table: string | null;
      ref_column: string | null;
    }>(
      `SELECT
         kcu.column_name,
         tc.constraint_type,
         ccu.table_schema AS ref_schema,
         ccu.table_name AS ref_table,
         ccu.column_name AS ref_column
       FROM information_schema.table_constraints tc
       JOIN information_schema.key_column_usage kcu
         ON tc.constraint_name = kcu.constraint_name
        AND tc.table_schema = kcu.table_schema
       LEFT JOIN information_schema.constraint_column_usage ccu
         ON tc.constraint_type = 'FOREIGN KEY'
        AND ccu.constraint_name = tc.constraint_name
        AND ccu.constraint_schema = tc.constraint_schema
       WHERE tc.table_schema = $1
         AND tc.table_name = $2
         AND tc.constraint_type IN ('PRIMARY KEY', 'FOREIGN KEY')`,
      [schema, tableName],
    );

    const pkColumns = new Set<string>();
    const fkTargets = new Map<string, string>();
    for (const row of keyResult.rows) {
      if (row.constraint_type === 'PRIMARY KEY') {
        pkColumns.add(row.column_name);
      } else if (row.constraint_type === 'FOREIGN KEY') {
        const target =
          row.ref_schema && row.ref_table && row.ref_column
            ? `${row.ref_schema}.${row.ref_table}.${row.ref_column}`
            : undefined;
        fkTargets.set(row.column_name, target ?? '');
      }
    }

    return colResult.rows.map((row) => {
      const fkTarget = fkTargets.get(row.column_name);
      const defaultValue = row.column_default;
      const isAutoIncrement =
        String(row.is_identity ?? '').toUpperCase() === 'YES' ||
        (typeof defaultValue === 'string' && /nextval\s*\(/i.test(defaultValue));
      const hasDefault =
        isAutoIncrement || (typeof defaultValue === 'string' && defaultValue.trim().length > 0);
      return {
        name: row.column_name,
        dataType: formatPgColumnType(row),
        nullable: row.is_nullable === 'YES',
        defaultValue,
        isPrimaryKey: pkColumns.has(row.column_name),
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
    const res = await pool.query<{
      index_name: string;
      is_unique: boolean;
      is_primary: boolean;
      columns: string[];
    }>(
      `SELECT
         i.relname AS index_name,
         ix.indisunique AS is_unique,
         ix.indisprimary AS is_primary,
         ARRAY_AGG(COALESCE(a.attname, '(expr)') ORDER BY ord.n) AS columns
       FROM pg_class t
       JOIN pg_namespace n ON n.oid = t.relnamespace
       JOIN pg_index ix ON ix.indrelid = t.oid
       JOIN pg_class i ON i.oid = ix.indexrelid
       CROSS JOIN LATERAL unnest(ix.indkey) WITH ORDINALITY AS ord(attnum, n)
       LEFT JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ord.attnum
       WHERE n.nspname = $1 AND t.relname = $2
       GROUP BY i.relname, ix.indisunique, ix.indisprimary
       ORDER BY ix.indisprimary DESC, i.relname`,
      [schema, tableName],
    );

    return res.rows.map((row) => ({
      name: row.index_name,
      columns: Array.isArray(row.columns) ? row.columns : [],
      isUnique: Boolean(row.is_unique),
      isPrimary: Boolean(row.is_primary),
    }));
  }

  private async fetchEditabilityIndexes(
    pool: Pool,
    schema: string,
    tableName: string,
  ): Promise<IndexMetadata[]> {
    const res = await pool.query<{
      index_name: string;
      is_unique: boolean;
      is_primary: boolean;
      columns: string[];
    }>(
      `SELECT
         i.relname AS index_name,
         ix.indisunique AS is_unique,
         ix.indisprimary AS is_primary,
         ARRAY_AGG(COALESCE(a.attname, '(expr)') ORDER BY ord.n) AS columns
       FROM pg_class t
       JOIN pg_namespace n ON n.oid = t.relnamespace
       JOIN pg_index ix ON ix.indrelid = t.oid
       JOIN pg_class i ON i.oid = ix.indexrelid
       CROSS JOIN LATERAL unnest(ix.indkey) WITH ORDINALITY AS ord(attnum, n)
       LEFT JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ord.attnum
       WHERE n.nspname = $1
         AND t.relname = $2
         AND (ix.indisprimary = true OR ix.indisunique = true)
         AND ix.indisvalid = true
         AND ix.indpred IS NULL
       GROUP BY i.relname, ix.indisunique, ix.indisprimary
       ORDER BY ix.indisprimary DESC, i.relname`,
      [schema, tableName],
    );

    return res.rows.map((row) => ({
      name: row.index_name,
      columns: Array.isArray(row.columns) ? row.columns : [],
      isUnique: Boolean(row.is_unique),
      isPrimary: Boolean(row.is_primary),
    }));
  }

  private async resolveQueryEditability(
    connectionId: string,
    pool: Pool,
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
      const contextSchema = options?.schema?.trim();
      const candidateSchemas = explicitSchema
        ? [explicitSchema]
        : contextSchema && contextSchema.toLowerCase() !== 'public'
          ? [contextSchema, 'public']
          : ['public'];

      const objRes = await metaPool.query<{
        schema_name?: string;
        object_name?: string;
        relkind?: string;
      }>(
        `SELECT
           n.nspname AS schema_name,
           c.relname AS object_name,
           c.relkind::text AS relkind
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE LOWER(n.nspname) = ANY($1::text[])
           AND LOWER(c.relname) = LOWER($2)
           AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
         ORDER BY
           CASE WHEN c.relname = $2 THEN 0 ELSE 1 END,
           array_position($1::text[], LOWER(n.nspname))
         LIMIT 1`,
        [candidateSchemas.map((s) => s.toLowerCase()), parsed.target.table],
      );

      const obj = objRes.rows?.[0];
      const relkind = typeof obj?.relkind === 'string' ? obj.relkind.trim() : '';
      if (obj?.schema_name && obj?.object_name && relkind) {
        const objectKind: GridTableEditabilityContext['objectKind'] =
          relkind === 'r' || relkind === 'p'
            ? 'table'
            : relkind === 'v' || relkind === 'm'
              ? 'view'
              : 'other';

        const resolvedTarget = {
          ...(targetDatabase ? { database: targetDatabase } : {}),
          schema: obj.schema_name,
          table: obj.object_name,
        };

        if (objectKind === 'table') {
          const [tableColumns, indexes] = await Promise.all([
            this.fetchColumns(metaPool, obj.schema_name, obj.object_name),
            this.fetchEditabilityIndexes(metaPool, obj.schema_name, obj.object_name),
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
    pool: Pool,
    schema: string,
    tableName: string,
  ): Promise<TriggerMetadata[]> {
    const res = await pool.query<{
      trigger_name: string;
      action_timing: string;
      events: string;
    }>(
      `SELECT
         trigger_name,
         action_timing,
         STRING_AGG(event_manipulation, ', ' ORDER BY event_manipulation) AS events
       FROM information_schema.triggers
       WHERE event_object_schema = $1 AND event_object_table = $2
       GROUP BY trigger_name, action_timing
       ORDER BY trigger_name`,
      [schema, tableName],
    );

    return res.rows.map((row) => ({
      name: row.trigger_name,
      timing: row.action_timing,
      event: row.events,
    }));
  }

  async testConnection(
    config: ConnectionTestPayload,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<ConnectionTestResult> {
    const startedAt = Date.now();
    const client = new Client({
      host: endpoint.host,
      port: endpoint.port,
      database: config.database || 'postgres',
      user: config.username,
      password: secretPassword,
      connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
      ssl: config.ssl.enabled ? { rejectUnauthorized: config.ssl.rejectUnauthorized } : false,
    });

    try {
      await client.connect();
      const res = await client.query<{ version: string }>('SELECT version() AS version');
      const rawVersion = res.rows[0]?.version ?? '';
      const serverVersion = rawVersion.split(',')[0] || 'PostgreSQL';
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
      await client.end().catch(() => undefined);
    }
  }

  async listDatabases(
    config: ConnectionTestPayload,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<string[]> {
    const candidates = buildPostgresMaintenanceCandidates(config);
    let lastError: unknown = null;

    for (const database of candidates) {
      const client = new Client({
        host: endpoint.host,
        port: endpoint.port,
        database,
        user: config.username,
        password: secretPassword,
        connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
        ssl: config.ssl.enabled ? { rejectUnauthorized: config.ssl.rejectUnauthorized } : false,
      });

      try {
        await client.connect();
        const res = await client.query<{ datname: string }>(POSTGRES_LIST_DATABASES_SQL);
        return parsePostgresDatabases(res.rows);
      } catch (error) {
        const code = String((error as { code?: unknown })?.code ?? '').toUpperCase();
        const message = String((error as { message?: unknown })?.message ?? '').toLowerCase();
        if (code === '3D000' || code === '42501' || message.includes('does not exist')) {
          lastError = error;
          continue;
        }
        throw new Error(sanitizeDatabaseError(error));
      } finally {
        await client.end().catch(() => undefined);
      }
    }

    throw new Error(
      sanitizeDatabaseError(
        lastError ?? new Error('Não foi possível listar os bancos de dados no servidor PostgreSQL.'),
      ),
    );
  }

  async connect(
    config: ConnectionConfig,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<void> {
    await this.disconnect(config.id);

    const defaultDatabase = config.database.trim() || 'postgres';
    const pool = this.poolFactory(
      this.buildPoolOptions(config, endpoint, secretPassword, defaultDatabase, 10),
    );

    try {
      const client = await pool.connect();
      client.release();
      this.pools.set(config.id, pool);
      this.sessions.set(config.id, {
        config,
        endpoint,
        secretPassword,
        defaultDatabase,
      });
    } catch (error) {
      await pool.end().catch(() => undefined);
      throw new Error(sanitizeDatabaseError(error));
    }
  }

  private async finishTabTransaction(
    key: string,
    tx: PostgresTabTransaction,
    action: 'COMMIT' | 'ROLLBACK',
    silent = false,
  ): Promise<void> {
    this.tabTransactions.delete(key);
    let destroyClient = false;
    try {
      await tx.client.query(action);
    } catch (error) {
      destroyClient = true;
      if (!silent) {
        throw new Error(sanitizeDatabaseError(error));
      }
    } finally {
      if (!destroyClient && tx.searchPathApplied) {
        try {
          await tx.client.query('RESET search_path');
        } catch {
          destroyClient = true;
        }
      }
      tx.client.release(destroyClient || undefined);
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
    const client = await pool.connect();

    try {
      const pidResult = await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
      const backendPid = pidResult.rows[0]?.pid;

      const requestedSchema = options?.schema?.trim();
      let searchPathApplied = false;
      if (requestedSchema) {
        const searchPath = formatPostgresSearchPath(requestedSchema);
        await client.query('SELECT set_config($1, $2, false)', ['search_path', searchPath]);
        searchPathApplied = true;
      }

      await client.query(`BEGIN ISOLATION LEVEL ${formatSqlIsolationLevel(isolationLevel)}`);

      this.tabIsolationPreferences.set(key, isolationLevel);
      this.tabTransactions.set(key, {
        connectionId,
        tabId,
        pool,
        client,
        backendPid,
        isolationLevel,
        database: options?.database?.trim() || undefined,
        schema: requestedSchema || undefined,
        searchPathApplied,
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
      client.release(true);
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
    this.tabIsolationPreferences.set(key, isolationLevel);

    const tx = this.tabTransactions.get(key);
    if (tx) {
      try {
        await tx.client.query(
          `SET TRANSACTION ISOLATION LEVEL ${formatSqlIsolationLevel(isolationLevel)}`,
        );
        tx.isolationLevel = isolationLevel;
      } catch (error) {
        throw new Error(sanitizeDatabaseError(error));
      }
    }

    return {
      connectionId,
      tabId,
      inTransaction: Boolean(tx),
      isolationLevel,
      message: 'Nível de isolamento atualizado com sucesso.',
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
    const secondaryMap = this.databasePools.get(connectionId);
    this.pools.delete(connectionId);
    this.databasePools.delete(connectionId);

    const toClose: Pool[] = [];
    if (pool) toClose.push(pool);
    if (secondaryMap) {
      toClose.push(...secondaryMap.values());
    }
    if (toClose.length === 0) return;
    await Promise.allSettled(toClose.map((p) => p.end().catch(() => undefined)));
  }

  async listSessionDatabases(connectionId: string): Promise<string[]> {
    const pool = this.getPool(connectionId);
    try {
      const res = await pool.query<{ datname: string }>(POSTGRES_LIST_DATABASES_SQL);
      return parsePostgresDatabases(res.rows);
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
        const res = await pool.query<{ schema_name: string }>(
          `SELECT schema_name
           FROM information_schema.schemata
           WHERE schema_name NOT IN ('pg_catalog', 'information_schema')
             AND schema_name NOT LIKE 'pg\\_toast%' ESCAPE '\\'
             AND schema_name NOT LIKE 'pg\\_temp\\_%' ESCAPE '\\'
           ORDER BY CASE WHEN schema_name = 'public' THEN 0 ELSE 1 END, schema_name`,
        );

        return res.rows.map((row) => ({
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
          const res = await pool.query<{ table_name: string }>(
            `SELECT table_name
             FROM information_schema.tables
             WHERE table_schema = $1 AND table_type = 'BASE TABLE'
             ORDER BY table_name`,
            [parent.schema],
          );
          return res.rows.map((row) => ({
            id: `table:${parent.schema}:${row.table_name}`,
            name: row.table_name,
            kind: 'table',
            schema: parent.schema,
            hasChildren: true,
          }));
        }

        if (parent.folderCategory === 'views') {
          const res = await pool.query<{ table_name: string }>(
            `SELECT table_name
             FROM information_schema.tables
             WHERE table_schema = $1 AND table_type = 'VIEW'
             ORDER BY table_name`,
            [parent.schema],
          );
          return res.rows.map((row) => ({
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
    const pool = await this.resolvePoolForDatabase(connectionId, request.database);
    const schema = request.schema || 'public';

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
          ddl: buildTableDdl('postgresql', request.name, schema, columns, indexes),
          columns,
          indexes,
          triggers,
        };
      }

      if (request.kind === 'view') {
        const [columns, defResult] = await Promise.all([
          this.fetchColumns(pool, schema, request.name),
          pool.query<{ definition: string | null }>(
            `SELECT pg_get_viewdef(c.oid, true) AS definition
             FROM pg_class c
             JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = $1 AND c.relname = $2 AND c.relkind = 'v'`,
            [schema, request.name],
          ),
        ]);

        const rawDef = defResult.rows[0]?.definition?.trim() ?? '';
        const qualified = formatQualifiedName('postgresql', request.name, schema);
        const ddl = rawDef
          ? `CREATE OR REPLACE VIEW ${qualified} AS\n${rawDef}`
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
        const res = await pool.query<{ indexdef: string | null }>(
          `SELECT indexdef
           FROM pg_indexes
           WHERE schemaname = $1 AND indexname = $2`,
          [schema, request.name],
        );
        const ddl =
          res.rows[0]?.indexdef?.trim() ||
          `-- Definição não disponível para o índice ${request.name}.`;

        return {
          name: request.name,
          schema,
          kind: 'index',
          ddl: ddl.endsWith(';') ? ddl : `${ddl};`,
          columns: [],
          indexes: [],
          triggers: [],
        };
      }

      const trigRes = await pool.query<{ definition: string | null }>(
        `SELECT pg_get_triggerdef(t.oid) AS definition
         FROM pg_trigger t
         JOIN pg_class c ON c.oid = t.tgrelid
         JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE NOT t.tgisinternal
           AND n.nspname = $1
           AND t.tgname = $2
           AND ($3::text IS NULL OR c.relname = $3)`,
        [schema, request.name, request.parentObject ?? null],
      );
      const trigDef =
        trigRes.rows[0]?.definition?.trim() ||
        `-- Definição não disponível para a trigger ${request.name}.`;

      return {
        name: request.name,
        schema,
        kind: 'trigger',
        ddl: trigDef.endsWith(';') ? trigDef : `${trigDef};`,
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
    const schema = request.schema?.trim() || 'public';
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
    let client: PoolClient | null = activeTx ? activeTx.client : null;
    const ownsClient = !activeTx;
    let aborted = false;
    let searchPathApplied = false;
    let destroyClientOnRelease = false;

    const onAbort = () => {
      aborted = true;
    };

    try {
      let backendPid = activeTx?.backendPid;
      if (ownsClient) {
        client = await pool.connect();
        const pidResult = await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
        backendPid = pidResult.rows[0]?.pid;
      }

      if (!client) {
        throw new Error('Sessão do PostgreSQL não está ativa.');
      }

      const cancelHandler = () => {
        onAbort();
        if (backendPid) {
          void pool.query('SELECT pg_cancel_backend($1)', [backendPid]).catch(() => undefined);
        }
      };

      options?.signal?.addEventListener('abort', cancelHandler, { once: true });

      try {
        if (options?.signal?.aborted) {
          throw new Error('Consulta cancelada pelo usuário.');
        }

        const requestedSchema = options?.schema?.trim();
        if (requestedSchema && (ownsClient || requestedSchema !== activeTx?.schema)) {
          const searchPath = formatPostgresSearchPath(requestedSchema);
          await client.query('SELECT set_config($1, $2, false)', ['search_path', searchPath]);
          if (ownsClient) {
            searchPathApplied = true;
          } else if (activeTx) {
            activeTx.schema = requestedSchema;
            activeTx.searchPathApplied = true;
          }
        }

        const cursorSql = stripTrailingSemicolonIfSingleSelect(sqlText);
        const result = cursorSql
          ? await (async () => {
              if (activeTx) {
                await client.query(`DECLARE _south_cur NO SCROLL CURSOR FOR ${cursorSql}`);
                try {
                  const fetched = await client.query<Record<string, unknown>>(
                    `FETCH ${maxRows + 1} FROM _south_cur`,
                  );
                  await client.query('CLOSE _south_cur').catch(() => undefined);
                  return fetched;
                } catch (cursorErr) {
                  await client.query('CLOSE _south_cur').catch(() => undefined);
                  throw cursorErr;
                }
              }

              await client.query('BEGIN');
              try {
                await client.query(`DECLARE _south_cur NO SCROLL CURSOR FOR ${cursorSql}`);
                const fetched = await client.query<Record<string, unknown>>(
                  `FETCH ${maxRows + 1} FROM _south_cur`,
                );
                await client.query('CLOSE _south_cur').catch(() => undefined);
                await client.query('COMMIT').catch(() => undefined);
                return fetched;
              } catch (cursorErr) {
                await client.query('ROLLBACK').catch(() => undefined);
                throw cursorErr;
              }
            })()
          : await client.query<Record<string, unknown>>(sqlText);
        const executionTimeMs = Date.now() - startedAt;

        const columns: QueryColumn[] = (result.fields ?? []).map((field) => ({
          name: field.name,
          dataType: String(field.dataTypeID ?? ''),
        }));

        const rawRows = Array.isArray(result.rows) ? result.rows : [];
        if (columns.length > 0 || rawRows.length > 0) {
          const { rows, truncated } = normalizeQueryRows(rawRows, maxRows);
          const editability = await this.resolveQueryEditability(
            connectionId,
            pool,
            sqlText,
            columns,
            options,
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

        const affectedRows = typeof result.rowCount === 'number' ? result.rowCount : 0;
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
        options?.signal?.removeEventListener('abort', cancelHandler);
      }
    } catch (error) {
      if (aborted || options?.signal?.aborted) {
        throw new Error('Consulta cancelada pelo usuário.');
      }
      const errCode = String((error as { code?: string })?.code ?? '');
      if (errCode === '57014') {
        throw new Error('Consulta cancelada pelo usuário.');
      }
      throw new Error(sanitizeDatabaseError(error));
    } finally {
      if (ownsClient && client) {
        if (searchPathApplied) {
          try {
            await client.query('RESET search_path');
          } catch {
            destroyClientOnRelease = true;
          }
        }
        client.release(destroyClientOnRelease || undefined);
      }
    }
  }

  async applyGridEdits(
    connectionId: string,
    request: Omit<GridApplyEditsRequest, 'connectionId'>,
  ): Promise<GridApplyEditsResult> {
    const batch = buildParameterizedGridMutationBatch('postgresql', request);
    const { statements, updateCount, insertCount, deleteCount, updatedCells } = batch;
    const startedAt = Date.now();

    const targetDatabase = request.target.database?.trim() || request.database?.trim();
    const targetSchema = request.schema?.trim();
    const tabId = request.tabId?.trim();
    const txKey = tabId ? buildTabTransactionKey(connectionId, tabId) : null;
    let activeTx = txKey ? this.tabTransactions.get(txKey) : undefined;
    let startedNewTabTx = false;

    if (!activeTx && tabId && request.useTransaction) {
      await this.beginTransaction(connectionId, tabId, {
        database: targetDatabase,
        schema: targetSchema,
        isolationLevel: request.isolationLevel,
      });
      activeTx = txKey ? this.tabTransactions.get(txKey) : undefined;
      startedNewTabTx = Boolean(activeTx);
    }

    if (activeTx) {
      const savepoint = '_south_grid_edit';
      try {
        await activeTx.client.query(`SAVEPOINT ${savepoint}`);
        for (const stmt of statements) {
          const res = await activeTx.client.query(stmt.sql, stmt.params);
          const affected = typeof res.rowCount === 'number' ? res.rowCount : 0;
          assertSingleAffectedRowForOperation(affected, stmt.operation, stmt.rowIndex);
        }
        await activeTx.client.query(`RELEASE SAVEPOINT ${savepoint}`);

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
          await activeTx.client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`).catch(() => undefined);
          await activeTx.client.query(`RELEASE SAVEPOINT ${savepoint}`).catch(() => undefined);
        }
        if (error instanceof GridEditValidationError) {
          throw error;
        }
        throw new Error(sanitizeDatabaseError(error));
      }
    }

    const pool = await this.resolvePoolForDatabase(connectionId, targetDatabase);
    const client = await pool.connect();
    let searchPathApplied = false;
    let destroyClient = false;

    try {
      if (targetSchema && !request.target.schema?.trim()) {
        const searchPath = formatPostgresSearchPath(targetSchema);
        await client.query('SELECT set_config($1, $2, false)', ['search_path', searchPath]);
        searchPathApplied = true;
      }

      await client.query('BEGIN');
      for (const stmt of statements) {
        const res = await client.query(stmt.sql, stmt.params);
        const affected = typeof res.rowCount === 'number' ? res.rowCount : 0;
        assertSingleAffectedRowForOperation(affected, stmt.operation, stmt.rowIndex);
      }
      await client.query('COMMIT');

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
      await client.query('ROLLBACK').catch(() => {
        destroyClient = true;
      });
      if (error instanceof GridEditValidationError) {
        throw error;
      }
      throw new Error(sanitizeDatabaseError(error));
    } finally {
      if (!destroyClient && searchPathApplied) {
        try {
          await client.query('RESET search_path');
        } catch {
          destroyClient = true;
        }
      }
      client.release(destroyClient || undefined);
    }
  }
}
