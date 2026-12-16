import { Client, Pool } from 'pg';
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

export class PostgresAdapter implements DatabaseAdapter {
  readonly engine = 'postgresql' as const;
  private readonly pools = new Map<string, Pool>();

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

  async connect(
    config: ConnectionConfig,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<void> {
    await this.disconnect(config.id);

    const pool = new Pool({
      host: endpoint.host,
      port: endpoint.port,
      database: config.database || 'postgres',
      user: config.username,
      password: secretPassword,
      max: 5,
      connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
      ssl: config.ssl.enabled ? { rejectUnauthorized: config.ssl.rejectUnauthorized } : false,
    });

    try {
      const client = await pool.connect();
      client.release();
      this.pools.set(config.id, pool);
    } catch (error) {
      await pool.end().catch(() => undefined);
      throw new Error(sanitizeDatabaseError(error));
    }
  }

  async disconnect(connectionId: string): Promise<void> {
    const pool = this.pools.get(connectionId);
    if (!pool) return;
    this.pools.delete(connectionId);
    await pool.end().catch(() => undefined);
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
