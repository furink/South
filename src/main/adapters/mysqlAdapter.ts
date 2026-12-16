import mysql, { type Pool, type RowDataPacket } from 'mysql2/promise';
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

interface VersionRow extends RowDataPacket {
  version: string;
}

export class MysqlAdapter implements DatabaseAdapter {
  readonly engine = 'mysql' as const;
  private readonly pools = new Map<string, Pool>();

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

  async connect(
    config: ConnectionConfig,
    endpoint: ResolvedEndpoint,
    secretPassword: string,
  ): Promise<void> {
    await this.disconnect(config.id);

    const pool = mysql.createPool({
      host: endpoint.host,
      port: endpoint.port,
      database: config.database || undefined,
      user: config.username,
      password: secretPassword,
      connectionLimit: 5,
      connectTimeout: CONNECT_TIMEOUT_MS,
      ssl: config.ssl.enabled ? { rejectUnauthorized: config.ssl.rejectUnauthorized } : undefined,
    });

    try {
      const conn = await pool.getConnection();
      conn.release();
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
