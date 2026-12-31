import { describe, expect, it } from 'vitest';
import type { ConnectionConfig } from '../src/shared/database';
import {
  buildConnectionTestPayload,
  buildCopyableMetadataItems,
  formatConnectionTestFeedback,
  getConnectionEnvironmentBadge,
  getConnectionMetadataCopyValue,
  getGroupConnections,
  getSiblingConnections,
  normalizeConnectionGroup,
} from '../src/renderer/utils/connectionDetails';

function makeConnection(overrides: Partial<ConnectionConfig> = {}): ConnectionConfig {
  return {
    id: 'conn-1',
    name: 'Alpha Principal',
    group: 'Cliente Alpha',
    engine: 'postgresql',
    environment: 'development',
    host: 'db.exemplo.com',
    port: 5432,
    database: 'alpha_dev',
    username: 'app_user',
    hasPassword: true,
    hasSshSecret: false,
    ssl: { enabled: true, rejectUnauthorized: true },
    ssh: { enabled: false, host: '', port: 22, username: '', authMethod: 'password' },
    createdAt: '2026-12-30T10:00:00.000Z',
    updatedAt: '2026-12-30T10:00:00.000Z',
    ...overrides,
  };
}

describe('connectionDetails (REC-054 / IDEIA-073)', () => {
  describe('normalizeConnectionGroup', () => {
    it('normaliza espaços ao redor de nomes válidos', () => {
      expect(normalizeConnectionGroup('  Cliente Alpha  ')).toBe('Cliente Alpha');
      expect(normalizeConnectionGroup('Financeiro')).toBe('Financeiro');
    });

    it('retorna null para valores vazios, espaços em branco ou ausentes', () => {
      expect(normalizeConnectionGroup('')).toBeNull();
      expect(normalizeConnectionGroup('   \t  ')).toBeNull();
      expect(normalizeConnectionGroup(undefined)).toBeNull();
      expect(normalizeConnectionGroup(null)).toBeNull();
    });
  });

  describe('getConnectionEnvironmentBadge', () => {
    it('retorna rótulos curtos, completos e classes semânticas (REC-024)', () => {
      expect(getConnectionEnvironmentBadge('development')).toEqual({
        shortLabel: 'Dev',
        fullLabel: 'Desenvolvimento',
        className: 'south-env-tag south-env-development',
      });
      expect(getConnectionEnvironmentBadge('staging')).toEqual({
        shortLabel: 'Homol',
        fullLabel: 'Homologação',
        className: 'south-env-tag south-env-staging',
      });
      expect(getConnectionEnvironmentBadge('production')).toEqual({
        shortLabel: 'Prod',
        fullLabel: 'Produção',
        className: 'south-env-tag south-env-production',
      });
    });
  });

  describe('getGroupConnections e getSiblingConnections', () => {
    it('retorna lista vazia quando a conexão atual é nula ou não possui grupo', () => {
      const connections = [makeConnection({ id: 'a', group: 'Grupo A' })];
      expect(getGroupConnections(connections, null)).toEqual([]);
      expect(getSiblingConnections(connections, null)).toEqual([]);

      const semGrupo = makeConnection({ id: 'b', group: '   ' });
      expect(getGroupConnections([...connections, semGrupo], semGrupo)).toEqual([]);
      expect(getSiblingConnections([...connections, semGrupo], semGrupo)).toEqual([]);
    });

    it('retorna apenas a conexão atual em getGroupConnections e lista vazia em getSiblingConnections quando é única no grupo', () => {
      const unica = makeConnection({ id: 'unica', group: 'Exclusivo' });
      const outra = makeConnection({ id: 'outra', group: 'Outro Grupo' });
      expect(getGroupConnections([unica, outra], unica).map((c) => c.id)).toEqual(['unica']);
      expect(getSiblingConnections([unica, outra], unica)).toEqual([]);
    });

    it('agrupa de forma case-insensitive e ordena por ambiente (Dev → Homol → Prod) e nome pt-BR', () => {
      const prodB = makeConnection({
        id: 'prod-b',
        name: 'Zeta Prod',
        group: 'cliente alpha',
        environment: 'production',
      });
      const prodA = makeConnection({
        id: 'prod-a',
        name: 'Alfa Prod',
        group: '  CLIENTE ALPHA  ',
        environment: 'production',
      });
      const devB = makeConnection({
        id: 'dev-b',
        name: 'Água Dev',
        group: 'Cliente Alpha',
        environment: 'development',
      });
      const devA = makeConnection({
        id: 'dev-a',
        name: 'Abaco Dev',
        group: 'Cliente Alpha',
        environment: 'development',
      });
      const homol = makeConnection({
        id: 'homol',
        name: 'Homol',
        group: 'Cliente Alpha',
        environment: 'staging',
      });
      const outroGrupo = makeConnection({
        id: 'outro',
        name: 'Outro',
        group: 'Cliente Beta',
        environment: 'development',
      });

      const list = [prodB, outroGrupo, homol, devB, prodA, devA];

      expect(getGroupConnections(list, homol).map((c) => c.id)).toEqual([
        'dev-a',
        'dev-b',
        'homol',
        'prod-a',
        'prod-b',
      ]);

      expect(getSiblingConnections(list, homol).map((c) => c.id)).toEqual([
        'dev-a',
        'dev-b',
        'prod-a',
        'prod-b',
      ]);
    });
  });

  describe('getConnectionMetadataCopyValue e buildCopyableMetadataItems', () => {
    it('retorna valores formatados para cópia quando preenchidos', () => {
      const conn = makeConnection({
        host: '  db.interno.local  ',
        port: 5433,
        database: '  erp_prod  ',
        username: '  analista  ',
      });

      expect(getConnectionMetadataCopyValue(conn, 'server')).toBe('db.interno.local:5433');
      expect(getConnectionMetadataCopyValue(conn, 'database')).toBe('erp_prod');
      expect(getConnectionMetadataCopyValue(conn, 'username')).toBe('analista');

      const items = buildCopyableMetadataItems(conn);
      expect(items.server.displayValue).toBe('db.interno.local:5433');
      expect(items.database.displayValue).toBe('erp_prod');
      expect(items.username.displayValue).toBe('analista');

      for (const item of Object.values(items)) {
        expect(item.tooltip).not.toMatch(/host|database|username|null|undefined|json|ipc/i);
      }
    });

    it('retorna null para cópia quando campos estão vazios e preserva placeholder amigável', () => {
      const conn = makeConnection({
        host: '   ',
        database: '   ',
        username: '',
      });

      expect(getConnectionMetadataCopyValue(conn, 'server')).toBeNull();
      expect(getConnectionMetadataCopyValue(conn, 'database')).toBeNull();
      expect(getConnectionMetadataCopyValue(conn, 'username')).toBeNull();

      const items = buildCopyableMetadataItems(conn);
      expect(items.server.displayValue).toBe('Não informado');
      expect(items.server.copyValue).toBeNull();
      expect(items.database.displayValue).toBe('Padrão do servidor');
      expect(items.database.copyValue).toBeNull();
      expect(items.username.displayValue).toBe('Não informado');
      expect(items.username.copyValue).toBeNull();
    });
  });

  describe('buildConnectionTestPayload', () => {
    it('preserva id e clona ssl/ssh sem expor credenciais', () => {
      const conn = makeConnection({
        id: 'conn-safe',
        ssl: { enabled: true, rejectUnauthorized: false },
        ssh: {
          enabled: true,
          host: 'bastion.exemplo.com',
          port: 2222,
          username: 'ops',
          authMethod: 'privateKey',
          privateKeyPath: '/home/ops/.ssh/id_rsa',
        },
      });

      const payload = buildConnectionTestPayload(conn);
      expect(payload.id).toBe('conn-safe');
      expect(payload.ssl).toEqual(conn.ssl);
      expect(payload.ssl).not.toBe(conn.ssl);
      expect(payload.ssh).toEqual(conn.ssh);
      expect(payload.ssh).not.toBe(conn.ssh);
      expect(payload.password).toBeUndefined();
      expect(payload.sshPassword).toBeUndefined();
      expect(payload.sshPassphrase).toBeUndefined();
    });
  });

  describe('formatConnectionTestFeedback', () => {
    it('formata sucesso com latência arredondada e versão quando disponível', () => {
      expect(
        formatConnectionTestFeedback({
          success: true,
          latencyMs: 42.7,
          message: 'OK',
        }),
      ).toEqual({
        kind: 'success',
        message: 'Conexão validada com sucesso (43 ms).',
      });

      expect(
        formatConnectionTestFeedback({
          success: true,
          latencyMs: 18.2,
          serverVersion: 'PostgreSQL 16.4',
          message: 'OK',
        }),
      ).toEqual({
        kind: 'success',
        message: 'Conexão validada com sucesso (18 ms) • PostgreSQL 16.4',
      });
    });

    it('limpa prefixos técnicos do Electron IPC em falhas e usa fallback amigável quando vazio', () => {
      expect(
        formatConnectionTestFeedback({
          success: false,
          latencyMs: 0,
          message: "Error invoking remote method 'south:test-connection': Error: Tempo esgotado ao conectar.",
        }),
      ).toEqual({
        kind: 'error',
        message: 'Tempo esgotado ao conectar.',
      });

      expect(
        formatConnectionTestFeedback({
          success: false,
          latencyMs: 0,
          message: '   ',
        }),
      ).toEqual({
        kind: 'error',
        message: 'Não foi possível conectar ao servidor. Verifique os dados de acesso ou a rede.',
      });
    });
  });
});
