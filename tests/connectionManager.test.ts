import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdapterRegistry } from '../src/main/adapters/adapterRegistry';
import { ConnectionManager } from '../src/main/connections/connectionManager';
import { ConnectionRepository } from '../src/main/connections/connectionRepository';
import { SecretStore, type CipherBackend } from '../src/main/security/secretStore';
import type { ActiveSshTunnel, TunnelOpener } from '../src/main/ssh/sshTunnelManager';
import type { DatabaseAdapter } from '../src/shared/database';

const mockCipher: CipherBackend = {
  isAvailable: () => true,
  encrypt: (plain: string) => Buffer.from(plain, 'utf8').toString('base64'),
  decrypt: (cipher: string) => Buffer.from(cipher, 'base64').toString('utf8'),
};

function createMockAdapter(): DatabaseAdapter {
  return {
    engine: 'postgresql',
    testConnection: vi.fn().mockResolvedValue({
      success: true,
      latencyMs: 12,
      serverVersion: 'PostgreSQL 16.2',
      message: 'Conexão estabelecida com sucesso.',
    }),
    listDatabases: vi.fn().mockResolvedValue(['postgres', 'app_db']),
    connect: vi.fn().mockResolvedValue(undefined),
    disconnect: vi.fn().mockResolvedValue(undefined),
    listObjects: vi.fn().mockResolvedValue([]),
    getObjectDetails: vi.fn().mockResolvedValue({
      name: 'users',
      schema: 'public',
      kind: 'table',
      ddl: 'CREATE TABLE "public"."users" ();',
      columns: [],
      indexes: [],
      triggers: [],
    }),
    executeQuery: vi.fn().mockResolvedValue({
      columns: [],
      rows: [],
      rowCount: 0,
      executionTimeMs: 0,
      truncated: false,
    }),
  };
}

describe('ConnectionManager', () => {
  let tempDir: string;
  let manager: ConnectionManager;
  let pgAdapter: DatabaseAdapter;
  let tunnelCloseMock: ReturnType<typeof vi.fn>;
  let tunnelOpener: TunnelOpener;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'south-manager-test-'));
    const secretStore = new SecretStore(tempDir, mockCipher);
    const repository = new ConnectionRepository(tempDir, secretStore);
    pgAdapter = createMockAdapter();
    const registry = new AdapterRegistry([pgAdapter]);

    tunnelCloseMock = vi.fn().mockResolvedValue(undefined);
    const mockTunnel: ActiveSshTunnel = {
      localEndpoint: { host: '127.0.0.1', port: 45123 },
      close: tunnelCloseMock,
    };
    tunnelOpener = {
      openTunnel: vi.fn().mockResolvedValue(mockTunnel),
    };

    manager = new ConnectionManager(repository, registry, tunnelOpener);
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('usa segredo salvo no cofre e fecha o túnel SSH após testConnection', async () => {
    const saved = manager.saveConnection({
      name: 'PG via SSH',
      engine: 'postgresql',
      environment: 'staging',
      host: 'db.internal',
      port: 5432,
      database: 'app',
      username: 'app_user',
      password: 'SavedDbPassword',
      ssl: { enabled: false, rejectUnauthorized: true },
      ssh: {
        enabled: true,
        host: 'bastion.example.com',
        port: 22,
        username: 'ops',
        authMethod: 'password',
      },
      sshPassword: 'SavedSshPassword',
    });

    const result = await manager.testConnection({
      id: saved.id,
      engine: 'postgresql',
      host: 'db.internal',
      port: 5432,
      database: 'app',
      username: 'app_user',
      ssl: { enabled: false, rejectUnauthorized: true },
      ssh: {
        enabled: true,
        host: 'bastion.example.com',
        port: 22,
        username: 'ops',
        authMethod: 'password',
      },
    });

    expect(result.success).toBe(true);
    expect(tunnelOpener.openTunnel).toHaveBeenCalledWith(
      expect.objectContaining({ host: 'bastion.example.com' }),
      'SavedSshPassword',
      'db.internal',
      5432,
    );
    expect(pgAdapter.testConnection).toHaveBeenCalledWith(
      expect.anything(),
      { host: '127.0.0.1', port: 45123 },
      'SavedDbPassword',
    );
    expect(tunnelCloseMock).toHaveBeenCalledTimes(1);
  });

  it('fecha túnel SSH se adapter.connect falhar durante conexão com SSH', async () => {
    const saved = manager.saveConnection({
      name: 'PG Falha',
      engine: 'postgresql',
      environment: 'production',
      host: 'db.internal',
      port: 5432,
      database: 'app',
      username: 'app_user',
      password: 'pw',
      ssl: { enabled: false, rejectUnauthorized: true },
      ssh: {
        enabled: true,
        host: 'bastion.example.com',
        port: 22,
        username: 'ops',
        authMethod: 'password',
      },
      sshPassword: 'ssh',
    });

    vi.mocked(pgAdapter.connect).mockRejectedValueOnce(new Error('Falha simulada'));

    await expect(manager.connect(saved.id)).rejects.toThrow('Falha simulada');
    expect(manager.isConnected(saved.id)).toBe(false);
    expect(tunnelCloseMock).toHaveBeenCalledTimes(1);
  });

  it('gerencia ciclo completo connect, disconnect e disconnectAll', async () => {
    const saved = manager.saveConnection({
      name: 'PG Direto',
      engine: 'postgresql',
      environment: 'development',
      host: 'localhost',
      port: 5432,
      database: 'postgres',
      username: 'postgres',
      password: 'pw',
      ssl: { enabled: false, rejectUnauthorized: true },
      ssh: {
        enabled: false,
        host: '',
        port: 22,
        username: '',
        authMethod: 'password',
      },
    });

    const connected = await manager.connect(saved.id);
    expect(connected.status).toBe('connected');
    expect(manager.isConnected(saved.id)).toBe(true);

    await manager.disconnectAll();
    expect(manager.isConnected(saved.id)).toBe(false);
    expect(pgAdapter.disconnect).toHaveBeenCalledWith(saved.id);
  });

  it('delega listObjects e getObjectDetails apenas quando há sessão ativa', async () => {
    const saved = manager.saveConnection({
      name: 'PG Explorer',
      engine: 'postgresql',
      environment: 'development',
      host: 'localhost',
      port: 5432,
      database: 'postgres',
      username: 'postgres',
      password: 'pw',
      ssl: { enabled: false, rejectUnauthorized: true },
      ssh: {
        enabled: false,
        host: '',
        port: 22,
        username: '',
        authMethod: 'password',
      },
    });

    await expect(manager.listObjects({ connectionId: saved.id })).rejects.toThrow(
      'Conecte-se ao servidor antes de explorar os objetos.',
    );
    await expect(
      manager.getObjectDetails({
        connectionId: saved.id,
        kind: 'table',
        name: 'users',
        schema: 'public',
      }),
    ).rejects.toThrow('Conecte-se ao servidor antes de explorar os objetos.');

    await manager.connect(saved.id);

    vi.mocked(pgAdapter.listObjects).mockResolvedValueOnce([
      { id: 'schema:public', name: 'public', kind: 'schema', schema: 'public', hasChildren: true },
    ]);

    const objects = await manager.listObjects({ connectionId: saved.id });
    expect(objects).toHaveLength(1);
    expect(pgAdapter.listObjects).toHaveBeenCalledWith(saved.id, undefined);

    const details = await manager.getObjectDetails({
      connectionId: saved.id,
      kind: 'table',
      name: 'users',
      schema: 'public',
    });
    expect(details.name).toBe('users');
    expect(pgAdapter.getObjectDetails).toHaveBeenCalledWith(saved.id, {
      kind: 'table',
      name: 'users',
      schema: 'public',
    });
  });

  it('executa e cancela consultas SQL respeitando sessão ativa', async () => {
    const saved = manager.saveConnection({
      name: 'PG Query',
      engine: 'postgresql',
      environment: 'development',
      host: 'localhost',
      port: 5432,
      database: 'postgres',
      username: 'postgres',
      password: 'pw',
      ssl: { enabled: false, rejectUnauthorized: true },
      ssh: {
        enabled: false,
        host: '',
        port: 22,
        username: '',
        authMethod: 'password',
      },
    });

    await expect(
      manager.executeQuery({
        queryId: 'q-1',
        connectionId: saved.id,
        sql: 'SELECT 1',
      }),
    ).rejects.toThrow('Conecte-se ao servidor antes de executar consultas SQL.');

    await manager.connect(saved.id);

    vi.mocked(pgAdapter.executeQuery).mockImplementationOnce(async (_id, _sql, options) => {
      return await new Promise((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => {
          reject(new Error('Consulta cancelada pelo usuário.'));
        });
      });
    });

    const pendingPromise = manager.executeQuery({
      queryId: 'q-cancel',
      connectionId: saved.id,
      sql: 'SELECT pg_sleep(10)',
    });

    expect(manager.cancelQuery('q-cancel')).toBe(true);
    expect(manager.cancelQuery('q-inexistente')).toBe(false);
    await expect(pendingPromise).rejects.toThrow('Consulta cancelada pelo usuário.');
  });

  it('lista bancos usando segredos salvos e fecha o túnel SSH temporário após listDatabases', async () => {
    const saved = manager.saveConnection({
      name: 'PG SSH DB List',
      engine: 'postgresql',
      environment: 'staging',
      host: 'db.internal',
      port: 5432,
      database: 'app',
      username: 'app_user',
      password: 'SavedDbPassword',
      ssl: { enabled: false, rejectUnauthorized: true },
      ssh: {
        enabled: true,
        host: 'bastion.example.com',
        port: 22,
        username: 'ops',
        authMethod: 'password',
      },
      sshPassword: 'SavedSshPassword',
    });

    const dbs = await manager.listDatabases({
      id: saved.id,
      engine: 'postgresql',
      host: 'db.internal',
      port: 5432,
      database: '',
      username: 'app_user',
      ssl: { enabled: false, rejectUnauthorized: true },
      ssh: {
        enabled: true,
        host: 'bastion.example.com',
        port: 22,
        username: 'ops',
        authMethod: 'password',
      },
    });

    expect(dbs).toEqual(['postgres', 'app_db']);
    expect(pgAdapter.listDatabases).toHaveBeenCalledWith(
      expect.objectContaining({ host: 'db.internal', username: 'app_user' }),
      { host: '127.0.0.1', port: 45123 },
      'SavedDbPassword',
    );
    expect(tunnelCloseMock).toHaveBeenCalledTimes(1);
  });

  it('fecha túnel SSH em falha de listDatabases e exige servidor e usuário', async () => {
    await expect(
      manager.listDatabases({
        engine: 'postgresql',
        host: '',
        port: 5432,
        database: '',
        username: 'postgres',
        ssl: { enabled: false, rejectUnauthorized: true },
        ssh: { enabled: false, host: '', port: 22, username: '', authMethod: 'password' },
      }),
    ).rejects.toThrow('Informe o servidor e o usuário para buscar os bancos de dados.');

    vi.mocked(pgAdapter.listDatabases).mockRejectedValueOnce(new Error('Falha de catálogo'));

    await expect(
      manager.listDatabases({
        engine: 'postgresql',
        host: 'db.internal',
        port: 5432,
        database: '',
        username: 'postgres',
        password: 'pw',
        ssl: { enabled: false, rejectUnauthorized: true },
        ssh: {
          enabled: true,
          host: 'bastion.example.com',
          port: 22,
          username: 'ops',
          authMethod: 'password',
        },
        sshPassword: 'ssh',
      }),
    ).rejects.toThrow('Falha de catálogo');

    expect(tunnelCloseMock).toHaveBeenCalledTimes(1);
  });
});
