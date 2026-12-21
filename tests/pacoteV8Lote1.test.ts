import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type sql from 'mssql';
import type { ConnectionConfig, ConnectionTestPayload } from '../src/shared/database';
import { sanitizeDatabaseError } from '../src/main/adapters/adapterRegistry';
import { MssqlAdapter } from '../src/main/adapters/mssqlAdapter';
import { groupConnections } from '../src/renderer/stores/useConnectionsStore';
import { getDatabasePlaceholder } from '../src/renderer/utils/databasePlaceholder';

const MSG_BANCO = 'O banco de dados informado não foi encontrado no servidor.';

describe('BUG-003 — banco inexistente antes de falha de login', () => {
  it('mssql: ELOGIN com "Cannot open database" retorna mensagem de banco inexistente', () => {
    const err = { code: 'ELOGIN', message: "Cannot open database \"x\" requested by the login. Login failed." };
    expect(sanitizeDatabaseError(err)).toBe(MSG_BANCO);
  });
  it.each([
    [{ code: '3D000', message: 'x' }],
    [{ code: 'ER_BAD_DB_ERROR', message: 'x' }],
    [{ message: 'Unknown database foo' }],
    [{ message: 'database "foo" does not exist' }],
  ])('reconhece %j', (err) => {
    expect(sanitizeDatabaseError(err)).toBe(MSG_BANCO);
  });
  it('mssql: erro 4060 aninhado com login failed no topo', () => {
    const err = { code: 'ELOGIN', message: "Login failed for user 'sa'.", precedingErrors: [{ number: 4060, message: 'x' }] };
    expect(sanitizeDatabaseError(err)).toBe(MSG_BANCO);
    const err2 = { code: 'ELOGIN', message: "Login failed for user 'sa'.", originalError: { info: { number: 4060 } } };
    expect(sanitizeDatabaseError(err2)).toBe(MSG_BANCO);
  });
  it('mantém erro de credenciais inválidas', () => {
    expect(sanitizeDatabaseError({ code: 'ELOGIN', message: 'Login failed for user sa' })).toContain('Usuário ou senha');
  });
});

describe('BUG-003 — diagnóstico via sys.databases quando tedious descarta erro 4060', () => {
  const basePayload: ConnectionTestPayload = {
    engine: 'mssql',
    host: 'localhost',
    port: 1433,
    database: 'psg',
    username: 'sa',
    password: 'secret',
    ssl: { enabled: true, rejectUnauthorized: false },
    ssh: { enabled: false, host: '', port: 22, username: '', authMethod: 'password' },
  };
  const endpoint = { host: 'localhost', port: 1433 };

  function makeAdapter(probeBehavior: () => Promise<{ recordset: Array<{ state: number }> }>) {
    const loginErr = Object.assign(new Error("Login failed for user 'sa'."), { code: 'ELOGIN' });
    const configs: sql.config[] = [];
    const adapter = new MssqlAdapter((cfg) => {
      configs.push(cfg);
      if (cfg.database) {
        return {
          connect: vi.fn().mockRejectedValue(loginErr),
          close: vi.fn().mockResolvedValue(undefined),
        } as unknown as sql.ConnectionPool;
      }
      return {
        connect: vi.fn().mockResolvedValue(undefined),
        request: () => ({
          input: function () {
            return this;
          },
          query: vi.fn().mockImplementation(probeBehavior),
        }),
        close: vi.fn().mockResolvedValue(undefined),
      } as unknown as sql.ConnectionPool;
    });
    return { adapter, configs };
  }

  it('retorna banco não encontrado quando probe sem banco conecta e sys.databases não retorna o banco', async () => {
    const { adapter, configs } = makeAdapter(async () => ({ recordset: [] }));
    const res = await adapter.testConnection(basePayload, endpoint, 'secret');
    expect(res.success).toBe(false);
    expect(res.message).toBe(MSG_BANCO);
    expect(configs[1]?.database).toBeUndefined();
  });

  it('retorna banco indisponível/offline quando state !== 0', async () => {
    const { adapter } = makeAdapter(async () => ({ recordset: [{ state: 6 }] }));
    const res = await adapter.testConnection(basePayload, endpoint, 'secret');
    expect(res.success).toBe(false);
    expect(res.message).toBe('O banco de dados informado está indisponível ou offline no servidor.');
  });

  it('retorna falta de permissão quando banco existe e está online (state === 0)', async () => {
    const { adapter } = makeAdapter(async () => ({ recordset: [{ state: 0 }] }));
    const res = await adapter.testConnection(basePayload, endpoint, 'secret');
    expect(res.success).toBe(false);
    expect(res.message).toBe('O usuário informado não possui permissão para acessar este banco de dados.');
  });

  it('mantém erro de usuário ou senha inválidos quando o probe sem banco também falha', async () => {
    const loginErr = Object.assign(new Error("Login failed for user 'sa'."), { code: 'ELOGIN' });
    const adapter = new MssqlAdapter(() => ({
      connect: vi.fn().mockRejectedValue(loginErr),
      close: vi.fn().mockResolvedValue(undefined),
    }) as unknown as sql.ConnectionPool);
    const res = await adapter.testConnection(basePayload, endpoint, 'secret');
    expect(res.success).toBe(false);
    expect(res.message).toBe('Usuário ou senha inválidos para o servidor de banco de dados.');
  });
});

function conn(id: string, group?: string): ConnectionConfig {
  return { id, name: id, group } as ConnectionConfig;
}

describe('BUG-004 — ordem do rail recolhido', () => {
  it('flatMap de groupConnections segue a ordem do modo expandido', () => {
    const list = [conn('a', 'Zeta'), conn('b'), conn('c', 'Alfa'), conn('d', 'Zeta')];
    const expanded = groupConnections(list).flatMap(({ items }) => items.map((c) => c.id));
    expect(expanded).toEqual(['b', 'c', 'a', 'd']);
    const source = readFileSync('src/renderer/components/ConnectionsSidebar.tsx', 'utf8');
    expect(source).toContain('groupConnections(connections).flatMap(({ items }) => items)');
  });
});

describe('IDEIA-041 — banco de dados em branco por padrão', () => {
  it('placeholder por motor', () => {
    expect(getDatabasePlaceholder('postgresql')).toContain('postgres');
    expect(getDatabasePlaceholder('mysql')).toContain('mysql');
    expect(getDatabasePlaceholder('mssql')).toContain('master');
  });
  it('modal não pré-preenche banco', () => {
    const source = readFileSync('src/renderer/components/ConnectionModal.tsx', 'utf8');
    expect(source).not.toContain("database: 'postgres'");
    expect(source).toContain('getDatabasePlaceholder(form.engine)');
  });
});

