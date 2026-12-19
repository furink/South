import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConnectionRepository } from '../src/main/connections/connectionRepository';
import { SecretStore, type CipherBackend } from '../src/main/security/secretStore';
import type { ConnectionSavePayload } from '../src/shared/database';

const mockCipher: CipherBackend = {
  isAvailable: () => true,
  encrypt: (plain: string) => Buffer.from(`cipher:${plain}`, 'utf8').toString('base64'),
  decrypt: (cipher: string) => Buffer.from(cipher, 'base64').toString('utf8').replace(/^cipher:/, ''),
};

function makePayload(overrides: Partial<ConnectionSavePayload> = {}): ConnectionSavePayload {
  return {
    name: 'Banco Local',
    engine: 'postgresql',
    environment: 'development',
    group: 'Local',
    host: 'localhost',
    port: 5432,
    database: 'south_db',
    username: 'postgres',
    password: 'SecretDbPassword123',
    ssl: { enabled: false, rejectUnauthorized: true },
    ssh: {
      enabled: false,
      host: '',
      port: 22,
      username: '',
      authMethod: 'password',
    },
    ...overrides,
  };
}

describe('ConnectionRepository', () => {
  let tempDir: string;
  let secretStore: SecretStore;
  let repository: ConnectionRepository;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'south-repo-test-'));
    secretStore = new SecretStore(tempDir, mockCipher);
    repository = new ConnectionRepository(tempDir, secretStore);
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('salva conexão sem vazar senha no arquivo JSON de conexões', () => {
    const saved = repository.save(makePayload());

    expect(saved.id).toBeTruthy();
    expect(saved.hasPassword).toBe(true);
    expect(repository.getDatabasePassword(saved.id)).toBe('SecretDbPassword123');

    const rawConnections = fs.readFileSync(path.join(tempDir, 'south-connections.json'), 'utf8');
    expect(rawConnections).not.toContain('SecretDbPassword123');
    expect(rawConnections).not.toContain('"password":');
    expect(rawConnections).not.toContain('"sshPassword":');
    expect(rawConnections).not.toContain('"sshPassphrase":');
  });

  it('preserva a senha existente ao editar conexão sem enviar nova senha', () => {
    const created = repository.save(makePayload());
    const updated = repository.save(
      makePayload({
        id: created.id,
        name: 'Banco Local Renomeado',
        password: '',
      }),
    );

    expect(updated.name).toBe('Banco Local Renomeado');
    expect(updated.hasPassword).toBe(true);
    expect(repository.getDatabasePassword(created.id)).toBe('SecretDbPassword123');
  });

  it('duplica conexão copiando os segredos de forma isolada', () => {
    const created = repository.save(
      makePayload({
        ssh: {
          enabled: true,
          host: 'bastion.local',
          port: 22,
          username: 'deploy',
          authMethod: 'password',
        },
        sshPassword: 'SshPassword!',
      }),
    );

    const copy = repository.duplicate(created.id);

    expect(copy.id).not.toBe(created.id);
    expect(copy.name).toBe('Banco Local (Cópia)');
    expect(copy.hasPassword).toBe(true);
    expect(copy.hasSshSecret).toBe(true);
    expect(repository.getDatabasePassword(copy.id)).toBe('SecretDbPassword123');
    expect(repository.getSshSecret(copy.id)).toBe('SshPassword!');
  });

  it('remove conexão e limpa todos os segredos associados', () => {
    const created = repository.save(makePayload());
    repository.delete(created.id);

    expect(repository.list()).toHaveLength(0);
    expect(secretStore.hasSecret(`conn:${created.id}:password`)).toBe(false);
  });

  it('persiste, duplica e remove sobrescrita de política destrutiva por conexão', () => {
    const created = repository.save(
      makePayload({
        destructivePolicy: 'block',
      }),
    );
    expect(created.destructivePolicy).toBe('block');

    const duplicated = repository.duplicate(created.id);
    expect(duplicated.destructivePolicy).toBe('block');

    const reverted = repository.save(
      makePayload({
        id: created.id,
        destructivePolicy: undefined,
      }),
    );
    expect(reverted.destructivePolicy).toBeUndefined();
  });
});
