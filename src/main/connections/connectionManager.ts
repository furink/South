import type {
  ConnectionConfig,
  ConnectionSavePayload,
  ConnectionSessionResult,
  ConnectionTestPayload,
  ConnectionTestResult,
  DatabaseObjectNode,
  ListObjectsRequest,
  ObjectDetailsRequest,
  ObjectDetailsResult,
  QueryExecutionRequest,
  QueryExecutionResult,
  ResolvedEndpoint,
} from '../../shared/database';
import type { DatabaseEngine } from '../../shared/ipc';
import type { AdapterRegistry } from '../adapters/adapterRegistry';
import type { ActiveSshTunnel, TunnelOpener } from '../ssh/sshTunnelManager';
import type { ConnectionRepository } from './connectionRepository';

interface ActiveSession {
  engine: DatabaseEngine;
  endpoint: ResolvedEndpoint;
  tunnel: ActiveSshTunnel | null;
}

/**
 * Orquestra conexões salvas, resolução de segredos, túneis SSH e sessões ativas.
 */
export class ConnectionManager {
  private readonly repository: ConnectionRepository;
  private readonly registry: AdapterRegistry;
  private readonly tunnelOpener: TunnelOpener;
  private readonly activeSessions = new Map<string, ActiveSession>();
  private readonly runningQueries = new Map<
    string,
    { connectionId: string; controller: AbortController }
  >();

  constructor(
    repository: ConnectionRepository,
    registry: AdapterRegistry,
    tunnelOpener: TunnelOpener,
  ) {
    this.repository = repository;
    this.registry = registry;
    this.tunnelOpener = tunnelOpener;
  }

  listConnections(): ConnectionConfig[] {
    return this.repository.list();
  }

  saveConnection(payload: ConnectionSavePayload): ConnectionConfig {
    return this.repository.save(payload);
  }

  async deleteConnection(id: string): Promise<void> {
    if (this.activeSessions.has(id)) {
      await this.disconnect(id);
    }
    this.repository.delete(id);
  }

  duplicateConnection(id: string): ConnectionConfig {
    return this.repository.duplicate(id);
  }

  isConnected(id: string): boolean {
    return this.activeSessions.has(id);
  }

  private resolvePayloadSecrets(payload: ConnectionTestPayload): {
    password: string;
    sshSecret: string;
  } {
    const password =
      payload.password !== undefined && payload.password !== ''
        ? payload.password
        : payload.id
          ? this.repository.getDatabasePassword(payload.id)
          : '';

    const inputSshSecret =
      payload.ssh.authMethod === 'privateKey' ? payload.sshPassphrase : payload.sshPassword;
    const sshSecret =
      inputSshSecret !== undefined && inputSshSecret !== ''
        ? inputSshSecret
        : payload.id
          ? this.repository.getSshSecret(payload.id)
          : '';

    return { password, sshSecret };
  }

  async testConnection(payload: ConnectionTestPayload): Promise<ConnectionTestResult> {
    const adapter = this.registry.get(payload.engine);
    const { password, sshSecret } = this.resolvePayloadSecrets(payload);

    let tunnel: ActiveSshTunnel | null = null;
    try {
      const endpoint: ResolvedEndpoint = payload.ssh.enabled
        ? (
            tunnel = await this.tunnelOpener.openTunnel(
              payload.ssh,
              sshSecret,
              payload.host,
              payload.port,
            )
          ).localEndpoint
        : { host: payload.host, port: payload.port };

      return await adapter.testConnection(payload, endpoint, password);
    } catch (error) {
      return {
        success: false,
        latencyMs: 0,
        message:
          error instanceof Error
            ? error.message
            : 'Não foi possível testar a conexão com o servidor.',
      };
    } finally {
      if (tunnel) {
        await tunnel.close().catch(() => undefined);
      }
    }
  }

  async listDatabases(payload: ConnectionTestPayload): Promise<string[]> {
    if (!payload.host.trim() || !payload.username.trim()) {
      throw new Error('Informe o servidor e o usuário para buscar os bancos de dados.');
    }

    const adapter = this.registry.get(payload.engine);
    const { password, sshSecret } = this.resolvePayloadSecrets(payload);

    let tunnel: ActiveSshTunnel | null = null;
    try {
      const endpoint: ResolvedEndpoint = payload.ssh.enabled
        ? (
            tunnel = await this.tunnelOpener.openTunnel(
              payload.ssh,
              sshSecret,
              payload.host,
              payload.port,
            )
          ).localEndpoint
        : { host: payload.host, port: payload.port };

      return await adapter.listDatabases(payload, endpoint, password);
    } catch (error) {
      throw error instanceof Error
        ? error
        : new Error('Não foi possível listar os bancos de dados do servidor.');
    } finally {
      if (tunnel) {
        await tunnel.close().catch(() => undefined);
      }
    }
  }

  async connect(connectionId: string): Promise<ConnectionSessionResult> {
    if (this.activeSessions.has(connectionId)) {
      return {
        connectionId,
        status: 'connected',
        message: 'Conexão já está ativa.',
      };
    }

    const config = this.repository.getById(connectionId);
    if (!config) {
      throw new Error('Conexão não encontrada.');
    }

    const adapter = this.registry.get(config.engine);
    const password = this.repository.getDatabasePassword(connectionId);
    const sshSecret = this.repository.getSshSecret(connectionId);

    let tunnel: ActiveSshTunnel | null = null;
    try {
      const endpoint: ResolvedEndpoint = config.ssh.enabled
        ? (
            tunnel = await this.tunnelOpener.openTunnel(
              config.ssh,
              sshSecret,
              config.host,
              config.port,
            )
          ).localEndpoint
        : { host: config.host, port: config.port };

      await adapter.connect(config, endpoint, password);
      this.activeSessions.set(connectionId, {
        engine: config.engine,
        endpoint,
        tunnel,
      });

      return {
        connectionId,
        status: 'connected',
        message: 'Conexão estabelecida com sucesso.',
      };
    } catch (error) {
      if (tunnel) {
        await tunnel.close().catch(() => undefined);
      }
      throw error instanceof Error
        ? error
        : new Error('Não foi possível conectar ao banco de dados.');
    }
  }

  async disconnect(connectionId: string): Promise<ConnectionSessionResult> {
    const session = this.activeSessions.get(connectionId);
    if (!session) {
      return {
        connectionId,
        status: 'disconnected',
        message: 'Conexão já estava desconectada.',
      };
    }

    this.activeSessions.delete(connectionId);
    for (const [queryId, running] of this.runningQueries.entries()) {
      if (running.connectionId === connectionId) {
        running.controller.abort();
        this.runningQueries.delete(queryId);
      }
    }
    const adapter = this.registry.get(session.engine);
    await adapter.disconnect(connectionId).catch(() => undefined);
    if (session.tunnel) {
      await session.tunnel.close().catch(() => undefined);
    }

    return {
      connectionId,
      status: 'disconnected',
      message: 'Conexão encerrada.',
    };
  }

  async disconnectAll(): Promise<void> {
    const ids = Array.from(this.activeSessions.keys());
    await Promise.allSettled(ids.map((id) => this.disconnect(id)));
  }

  async listSessionDatabases(connectionId: string): Promise<string[]> {
    const session = this.activeSessions.get(connectionId);
    if (!session) {
      throw new Error('Conecte-se ao servidor antes de listar as bases disponíveis.');
    }

    const adapter = this.registry.get(session.engine);
    if (typeof adapter.listSessionDatabases === 'function') {
      return adapter.listSessionDatabases(connectionId);
    }

    const config = this.repository.getById(connectionId);
    if (!config) {
      throw new Error('Conexão não encontrada.');
    }
    const password = this.repository.getDatabasePassword(connectionId);
    return adapter.listDatabases(config, session.endpoint, password);
  }

  async listObjects(request: ListObjectsRequest): Promise<DatabaseObjectNode[]> {
    const session = this.activeSessions.get(request.connectionId);
    if (!session) {
      throw new Error('Conecte-se ao servidor antes de explorar os objetos.');
    }
    const adapter = this.registry.get(session.engine);
    const targetDatabase = request.database?.trim();
    if (targetDatabase) {
      return adapter.listObjects(request.connectionId, request.parent, {
        database: targetDatabase,
      });
    }
    return adapter.listObjects(request.connectionId, request.parent);
  }

  async getObjectDetails(request: ObjectDetailsRequest): Promise<ObjectDetailsResult> {
    const session = this.activeSessions.get(request.connectionId);
    if (!session) {
      throw new Error('Conecte-se ao servidor antes de explorar os objetos.');
    }
    const adapter = this.registry.get(session.engine);
    const { connectionId, ...detailsRequest } = request;
    return adapter.getObjectDetails(connectionId, detailsRequest);
  }

  async executeQuery(request: QueryExecutionRequest): Promise<QueryExecutionResult> {
    const session = this.activeSessions.get(request.connectionId);
    if (!session) {
      throw new Error('Conecte-se ao servidor antes de executar consultas SQL.');
    }
    const sqlText = request.sql.trim();
    if (!sqlText) {
      throw new Error('Digite ou selecione uma consulta SQL para executar.');
    }

    const controller = new AbortController();
    this.runningQueries.set(request.queryId, {
      connectionId: request.connectionId,
      controller,
    });

    try {
      const adapter = this.registry.get(session.engine);
      const targetDatabase = request.database?.trim();
      const targetSchema = request.schema?.trim();
      return await adapter.executeQuery(request.connectionId, sqlText, {
        maxRows: request.maxRows,
        signal: controller.signal,
        ...(targetDatabase ? { database: targetDatabase } : {}),
        ...(targetSchema ? { schema: targetSchema } : {}),
      });
    } finally {
      this.runningQueries.delete(request.queryId);
    }
  }

  cancelQuery(queryId: string): boolean {
    const running = this.runningQueries.get(queryId);
    if (!running) return false;
    this.runningQueries.delete(queryId);
    running.controller.abort();
    return true;
  }
}
