import { describe, expect, it } from 'vitest';
import type { ConnectionConfig } from '../src/shared/database';
import {
  buildConnectionMonogram,
  buildConnectionTooltipData,
  getConnectionStatusLabel,
} from '../src/renderer/utils/connectionRail';

function makeConnection(overrides: Partial<ConnectionConfig> = {}): ConnectionConfig {
  return {
    id: 'conn-1',
    name: 'Gruppe Principal',
    group: 'Gruppe',
    engine: 'postgresql',
    environment: 'production',
    host: 'db.exemplo.com',
    port: 5432,
    database: 'south_prod',
    username: 'app_user',
    hasPassword: true,
    hasSshSecret: false,
    ssl: { enabled: true, rejectUnauthorized: true },
    ssh: { enabled: false, host: '', port: 22, username: '', authMethod: 'password' },
    createdAt: '2026-12-21T10:00:00.000Z',
    updatedAt: '2026-12-21T10:00:00.000Z',
    ...overrides,
  };
}

describe('connectionRail (REC-024)', () => {
  it('gera monograma com iniciais de palavras compostas', () => {
    expect(buildConnectionMonogram('Gruppe Principal')).toBe('GP');
    expect(buildConnectionMonogram('API-Vendas')).toBe('AV');
  });

  it('gera monograma de duas letras para palavra única', () => {
    expect(buildConnectionMonogram('Poly')).toBe('Po');
    expect(buildConnectionMonogram('Gruppe')).toBe('Gr');
  });

  it('usa o grupo quando o nome da conexão é genérico (ex.: Dev, Prod)', () => {
    expect(buildConnectionMonogram('Dev', 'Poly')).toBe('Po');
    expect(buildConnectionMonogram('Prod', 'Gruppe')).toBe('Gr');
    expect(buildConnectionMonogram('Homol', 'Cliente Alpha')).toBe('CA');
  });

  it('retorna rótulos amigáveis de status', () => {
    expect(getConnectionStatusLabel('connected')).toBe('Conectado');
    expect(getConnectionStatusLabel('connecting')).toBe('Conectando...');
    expect(getConnectionStatusLabel('error')).toBe('Erro ao conectar');
    expect(getConnectionStatusLabel('disconnected')).toBe('Desconectado');
  });

  it('monta os dados da tooltip enriquecida com SSL e SSH quando ativos', () => {
    const conn = makeConnection({
      ssl: { enabled: true, rejectUnauthorized: true },
      ssh: { enabled: true, host: 'bastion.exemplo.com', port: 22, username: 'ops', authMethod: 'password' },
    });

    const data = buildConnectionTooltipData(conn, 'connected');

    expect(data).toEqual({
      group: 'Gruppe',
      name: 'Gruppe Principal',
      environment: 'production',
      environmentLabel: 'Produção',
      status: 'connected',
      statusLabel: 'Conectado',
      engineLabel: 'PostgreSQL',
      hostPort: 'db.exemplo.com:5432',
      database: 'south_prod',
      securityFlags: ['SSL', 'SSH'],
    });
  });

  it('omite grupo, banco e flags de segurança quando não configurados', () => {
    const conn = makeConnection({
      group: undefined,
      database: '   ',
      ssl: { enabled: false, rejectUnauthorized: false },
      ssh: { enabled: false, host: '', port: 22, username: '', authMethod: 'password' },
    });

    const data = buildConnectionTooltipData(conn, 'disconnected');

    expect(data.group).toBeNull();
    expect(data.database).toBeNull();
    expect(data.securityFlags).toEqual([]);
    expect(data.statusLabel).toBe('Desconectado');
  });
});
