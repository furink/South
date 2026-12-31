import type {
  ColumnMetadata,
  ConnectDatabaseOptions,
  ConnectionConfig,
  ConnectionSavePayload,
  ConnectionSessionResult,
  ConnectionTestPayload,
  ConnectionTestResult,
  DatabaseObjectNode,
  GridApplyEditsRequest,
  GridApplyEditsResult,
  ListObjectsRequest,
  ObjectDetailsRequest,
  ObjectDetailsResult,
  QueryExecutionRequest,
  QueryExecutionResult,
  ResolvedEndpoint,
  TableColumnsRequest,
  TransactionActionResult,
  TransactionIsolationRequest,
  TransactionTabRequest,
} from '../../shared/database';
import type { DatabaseEngine } from '../../shared/ipc';
import type { AdapterRegistry } from '../adapters/adapterRegistry';
import { buildTabTransactionKey } from '../adapters/transactionUtils';
import type { ActiveSshTunnel, TunnelOpener } from '../ssh/sshTunnelManager';
import {
  filterPendingTransactions,
  type OpenTabTransactionMeta,
} from '../transactionAlerts';
import type { ConnectionRepository } from './connectionRepository';

export type { OpenTabTransactionMeta };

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
  private readonly openTabTransactions = new Map<string, OpenTabTransactionMeta>();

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

  hasOpenTransactions(connectionId?: string): boolean {
    if (!connectionId) {
      return this.openTabTransactions.size > 0;
    }
    const prefix = `${connectionId}::`;
    for (const key of this.openTabTransactions.keys()) {
      if (key.startsWith(prefix)) return true;
    }
    return false;
  }

  getOpenTransactions(): OpenTabTransactionMeta[] {
    return Array.from(this.openTabTransactions.values());
  }

  getPendingTransactions(): OpenTabTransactionMeta[] {
    return filterPendingTransactions(this.getOpenTransactions());
  }

  private recordTabTransaction(
    connectionId: string,
    tabId: string,
    hasPendingChanges: boolean,
  ): void {
    const key = buildTabTransactionKey(connectionId, tabId);
    const existing = this.openTabTransactions.get(key);
    if (existing) {
      if (hasPendingChanges && !existing.hasPendingChanges) {
        this.openTabTransactions.set(key, {
          ...existing,
          hasPendingChanges: true,
        });
      }
      return;
    }

    const config = this.repository.getById(connectionId);
    this.openTabTransactions.set(key, {
      key,
      connectionId,
      tabId,
      connectionName: config?.name ?? 'Conexão ativa',
      environment: config?.environment ?? 'development',
      startedAt: Date.now(),
      hasPendingChanges,
    });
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

  async connect(
    connectionId: string,
    options?: ConnectDatabaseOptions,
  ): Promise<ConnectionSessionResult> {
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
    const password =
      options?.transientPassword !== undefined
        ? options.transientPassword
        : this.repository.getDatabasePassword(connectionId);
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
    const txPrefix = `${connectionId}::`;
    for (const key of Array.from(this.openTabTransactions.keys())) {
      if (key.startsWith(txPrefix)) {
        this.openTabTransactions.delete(key);
      }
    }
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

  async getTableColumns(request: TableColumnsRequest): Promise<ColumnMetadata[]> {
    const session = this.activeSessions.get(request.connectionId);
    if (!session) {
      throw new Error('Conecte-se ao servidor antes de consultar colunas das tabelas.');
    }
    const tableName = request.table.trim();
    if (!tableName) return [];

    const adapter = this.registry.get(session.engine);
    const normalized = {
      table: tableName,
      ...(request.schema?.trim() ? { schema: request.schema.trim() } : {}),
      ...(request.database?.trim() ? { database: request.database.trim() } : {}),
    };

    if (typeof adapter.getTableColumns === 'function') {
      return adapter.getTableColumns(request.connectionId, normalized);
    }

    const details = await adapter.getObjectDetails(request.connectionId, {
      kind: 'table',
      name: normalized.table,
      schema: normalized.schema,
      database: normalized.database,
    });
    return details.columns;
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
      const targetTabId = request.tabId?.trim();
      if (targetTabId && request.useTransaction) {
        this.recordTabTransaction(request.connectionId, targetTabId, true);
      } else if (
        targetTabId &&
        this.openTabTransactions.has(buildTabTransactionKey(request.connectionId, targetTabId))
      ) {
        this.recordTabTransaction(request.connectionId, targetTabId, true);
      }
      return await adapter.executeQuery(request.connectionId, sqlText, {
        maxRows: request.maxRows,
        signal: controller.signal,
        ...(targetTabId ? { tabId: targetTabId } : {}),
        ...(request.useTransaction !== undefined ? { useTransaction: request.useTransaction } : {}),
        ...(request.isolationLevel ? { isolationLevel: request.isolationLevel } : {}),
        ...(targetDatabase ? { database: targetDatabase } : {}),
        ...(targetSchema ? { schema: targetSchema } : {}),
      });
    } finally {
      this.runningQueries.delete(request.queryId);
    }
  }

  async applyGridEdits(request: GridApplyEditsRequest): Promise<GridApplyEditsResult> {
    const session = this.activeSessions.get(request.connectionId);
    if (!session) {
      throw new Error('Conecte-se ao servidor antes de salvar alterações na grade.');
    }
    const adapter = this.registry.get(session.engine);
    if (typeof adapter.applyGridEdits !== 'function') {
      throw new Error('Edição inline na grade não é suportada por este motor.');
    }

    const targetTabId = request.tabId?.trim();
    const targetDatabase = request.database?.trim();
    const targetSchema = request.schema?.trim();

    const result = await adapter.applyGridEdits(request.connectionId, {
      target: request.target,
      updates: Array.isArray(request.updates) ? request.updates : [],
      ...(Array.isArray(request.inserts) && request.inserts.length > 0
        ? { inserts: request.inserts }
        : {}),
      ...(Array.isArray(request.deletes) && request.deletes.length > 0
        ? { deletes: request.deletes }
        : {}),
      ...(targetTabId ? { tabId: targetTabId } : {}),
      ...(request.useTransaction !== undefined ? { useTransaction: request.useTransaction } : {}),
      ...(request.isolationLevel ? { isolationLevel: request.isolationLevel } : {}),
      ...(targetDatabase ? { database: targetDatabase } : {}),
      ...(targetSchema ? { schema: targetSchema } : {}),
    });

    if (targetTabId && result.inTabTransaction) {
      this.recordTabTransaction(request.connectionId, targetTabId, true);
    }

    return result;
  }

  async beginTransaction(request: TransactionTabRequest): Promise<TransactionActionResult> {
    const session = this.activeSessions.get(request.connectionId);
    if (!session) {
      throw new Error('Conecte-se ao servidor antes de iniciar uma transação.');
    }
    const adapter = this.registry.get(session.engine);
    if (typeof adapter.beginTransaction !== 'function') {
      throw new Error('Controle explícito de transações não é suportado por este motor.');
    }
    const result = await adapter.beginTransaction(request.connectionId, request.tabId, {
      ...(request.database?.trim() ? { database: request.database.trim() } : {}),
      ...(request.schema?.trim() ? { schema: request.schema.trim() } : {}),
      ...(request.isolationLevel ? { isolationLevel: request.isolationLevel } : {}),
    });
    if (result.inTransaction) {
      this.recordTabTransaction(request.connectionId, request.tabId, false);
    }
    return result;
  }

  async commitTransaction(request: TransactionTabRequest): Promise<TransactionActionResult> {
    const session = this.activeSessions.get(request.connectionId);
    if (!session) {
      throw new Error('Conecte-se ao servidor antes de confirmar uma transação.');
    }
    const adapter = this.registry.get(session.engine);
    if (typeof adapter.commitTransaction !== 'function') {
      throw new Error('Controle explícito de transações não é suportado por este motor.');
    }
    const key = buildTabTransactionKey(request.connectionId, request.tabId);
    try {
      return await adapter.commitTransaction(request.connectionId, request.tabId);
    } finally {
      this.openTabTransactions.delete(key);
    }
  }

  async rollbackTransaction(request: TransactionTabRequest): Promise<TransactionActionResult> {
    const session = this.activeSessions.get(request.connectionId);
    if (!session) {
      throw new Error('Conecte-se ao servidor antes de reverter uma transação.');
    }
    const adapter = this.registry.get(session.engine);
    if (typeof adapter.rollbackTransaction !== 'function') {
      throw new Error('Controle explícito de transações não é suportado por este motor.');
    }
    const key = buildTabTransactionKey(request.connectionId, request.tabId);
    try {
      return await adapter.rollbackTransaction(request.connectionId, request.tabId);
    } finally {
      this.openTabTransactions.delete(key);
    }
  }

  async setTransactionIsolation(
    request: TransactionIsolationRequest,
  ): Promise<TransactionActionResult> {
    const session = this.activeSessions.get(request.connectionId);
    if (!session) {
      throw new Error('Conecte-se ao servidor antes de configurar o nível de isolamento.');
    }
    const adapter = this.registry.get(session.engine);
    if (typeof adapter.setTransactionIsolation !== 'function') {
      throw new Error('Configuração de nível de isolamento não é suportada por este motor.');
    }
    return adapter.setTransactionIsolation(
      request.connectionId,
      request.tabId,
      request.isolationLevel,
    );
  }

  async releaseTabSession(connectionId: string, tabId: string): Promise<void> {
    this.openTabTransactions.delete(buildTabTransactionKey(connectionId, tabId));
    const session = this.activeSessions.get(connectionId);
    if (!session) return;
    const adapter = this.registry.get(session.engine);
    if (typeof adapter.releaseTabSession === 'function') {
      await adapter.releaseTabSession(connectionId, tabId).catch(() => undefined);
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
