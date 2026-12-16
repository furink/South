import sql from 'mssql';
import type {
  ConnectionConfig,
  ConnectionTestPayload,
  ConnectionTestResult,
  DatabaseAdapter,
  DatabaseObjectSummary,
  QueryExecutionResult,
  ResolvedEndpoint,
} from '../../shared/database';
import { sanitizeDatabaseError } from './adapterRegistry';

const CONNECT_TIMEOUT_MS = 10_000;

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
    requestTimeout: CONNECT_TIMEOUT_MS,
    pool: {
      max: 5,
      min: 0,
      idleTimeoutMillis: 30_000,
    },
    options: {
      encrypt: config.ssl.enabled,
      trustServerCertificate: !config.ssl.rejectUnauthorized,
    },
  };
}

export class MssqlAdapter implements DatabaseAdapter {
  readonly engine = 'mssql' as const;
  private readonly pools = new Map<string, sql.ConnectionPool>();

  async testConnection(
    config: ConnectionTestPayload,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<ConnectionTestResult> {
    const startedAt = Date.now();
    const pool = new sql.ConnectionPool(buildMssqlConfig(config, endpoint, secretPassword));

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
      return {
        success: false,
        latencyMs: Date.now() - startedAt,
        message: sanitizeDatabaseError(error),
      };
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

    const pool = new sql.ConnectionPool(buildMssqlConfig(config, endpoint, secretPassword));
    try {
      await pool.connect();
      this.pools.set(config.id, pool);
    } catch (error) {
      await pool.close().catch(() => undefined);
      throw new Error(sanitizeDatabaseError(error));
    }
  }

  async disconnect(connectionId: string): Promise<void> {
    const pool = this.pools.get(connectionId);
    if (!pool) return;
    this.pools.delete(connectionId);
    await pool.close().catch(() => undefined);
  }

  async listObjects(_connectionId: string, _parentPath?: string): Promise<DatabaseObjectSummary[]> {
    throw new Error('Navegador de objetos será implementado na próxima etapa.');
  }

  async getObjectDdl(_connectionId: string, _objectName: string, _schema?: string): Promise<string> {
    throw new Error('Inspeção de estrutura será implementada na próxima etapa.');
  }

  async executeQuery(
    _connectionId: string,
    _sql: string,
    _options?: { maxRows?: number; signal?: AbortSignal },
  ): Promise<QueryExecutionResult> {
    throw new Error('Execução de consultas será implementada na próxima etapa.');
  }
}
