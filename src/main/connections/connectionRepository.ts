import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  isDestructiveActionPolicy,
  type ConnectionConfig,
  type ConnectionSavePayload,
  type DestructiveActionPolicy,
  type SshConfig,
  type SslConfig,
} from '../../shared/database';
import type { ConnectionEnvironment, DatabaseEngine } from '../../shared/ipc';
import type { SecretStore } from '../security/secretStore';

interface StoredConnectionRecord {
  id: string;
  name: string;
  engine: DatabaseEngine;
  environment: ConnectionEnvironment;
  destructivePolicy?: DestructiveActionPolicy;
  group?: string;
  host: string;
  port: number;
  database: string;
  username: string;
  ssl: SslConfig;
  ssh: SshConfig;
  createdAt: string;
  updatedAt: string;
}

function passwordSecretKey(connectionId: string): string {
  return `conn:${connectionId}:password`;
}

function sshSecretKey(connectionId: string): string {
  return `conn:${connectionId}:sshSecret`;
}

function writeFileAtomically(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, content, 'utf8');
  fs.renameSync(tempPath, filePath);
}

function validatePayload(payload: ConnectionSavePayload): void {
  if (!payload.name.trim()) {
    throw new Error('Informe um nome para identificar a conexão.');
  }
  if (!payload.host.trim()) {
    throw new Error('Informe o endereço do servidor.');
  }
  if (!Number.isInteger(payload.port) || payload.port <= 0 || payload.port > 65535) {
    throw new Error('Informe uma porta válida entre 1 e 65535.');
  }
  if (!payload.username.trim()) {
    throw new Error('Informe o usuário de acesso ao banco.');
  }
  if (payload.ssh.enabled) {
    if (!payload.ssh.host.trim()) {
      throw new Error('Informe o servidor do túnel SSH.');
    }
    if (!Number.isInteger(payload.ssh.port) || payload.ssh.port <= 0 || payload.ssh.port > 65535) {
      throw new Error('Informe uma porta SSH válida entre 1 e 65535.');
    }
    if (!payload.ssh.username.trim()) {
      throw new Error('Informe o usuário do túnel SSH.');
    }
    if (payload.ssh.authMethod === 'privateKey' && !payload.ssh.privateKeyPath?.trim()) {
      throw new Error('Informe o caminho da chave privada SSH.');
    }
  }
}

/**
 * Repositório local de conexões salvas (apenas metadados não sensíveis em disco).
 */
export class ConnectionRepository {
  private readonly filePath: string;
  private readonly secretStore: SecretStore;

  constructor(storageDir: string, secretStore: SecretStore) {
    this.filePath = path.join(storageDir, 'south-connections.json');
    this.secretStore = secretStore;
  }

  list(): ConnectionConfig[] {
    return this.readRecords().map((record) => this.hydrate(record));
  }

  getById(id: string): ConnectionConfig | null {
    const record = this.readRecords().find((item) => item.id === id);
    return record ? this.hydrate(record) : null;
  }

  getDatabasePassword(id: string): string {
    return this.secretStore.getSecret(passwordSecretKey(id)) ?? '';
  }

  getSshSecret(id: string): string {
    return this.secretStore.getSecret(sshSecretKey(id)) ?? '';
  }

  save(payload: ConnectionSavePayload): ConnectionConfig {
    validatePayload(payload);

    const records = this.readRecords();
    const now = new Date().toISOString();
    const existingIndex = payload.id
      ? records.findIndex((item) => item.id === payload.id)
      : -1;

    if (payload.id && existingIndex === -1) {
      throw new Error('Conexão não encontrada para atualização.');
    }

    const id = payload.id ?? crypto.randomUUID();
    const createdAt = existingIndex >= 0 ? records[existingIndex].createdAt : now;

    const cleanGroup = payload.group?.trim() ? payload.group.trim() : undefined;
    const cleanPrivateKeyPath = payload.ssh.privateKeyPath?.trim()
      ? payload.ssh.privateKeyPath.trim()
      : undefined;

    const record: StoredConnectionRecord = {
      id,
      name: payload.name.trim(),
      engine: payload.engine,
      environment: payload.environment,
      ...(isDestructiveActionPolicy(payload.destructivePolicy)
        ? { destructivePolicy: payload.destructivePolicy }
        : {}),
      ...(cleanGroup ? { group: cleanGroup } : {}),
      host: payload.host.trim(),
      port: payload.port,
      database: payload.database.trim(),
      username: payload.username.trim(),
      ssl: {
        enabled: payload.ssl.enabled,
        rejectUnauthorized: payload.ssl.rejectUnauthorized,
      },
      ssh: {
        enabled: payload.ssh.enabled,
        host: payload.ssh.host.trim(),
        port: payload.ssh.port,
        username: payload.ssh.username.trim(),
        authMethod: payload.ssh.authMethod,
        ...(cleanPrivateKeyPath ? { privateKeyPath: cleanPrivateKeyPath } : {}),
      },
      createdAt,
      updatedAt: now,
    };

    if (payload.clearPassword) {
      this.secretStore.deleteSecret(passwordSecretKey(id));
    } else if (payload.password !== undefined && payload.password !== '') {
      this.secretStore.setSecret(passwordSecretKey(id), payload.password);
    }

    const sshInputSecret =
      payload.ssh.authMethod === 'privateKey' ? payload.sshPassphrase : payload.sshPassword;

    if (payload.clearSshSecret || !payload.ssh.enabled) {
      if (payload.clearSshSecret) {
        this.secretStore.deleteSecret(sshSecretKey(id));
      }
    } else if (sshInputSecret !== undefined && sshInputSecret !== '') {
      this.secretStore.setSecret(sshSecretKey(id), sshInputSecret);
    }

    if (existingIndex >= 0) {
      records[existingIndex] = record;
    } else {
      records.push(record);
    }

    writeFileAtomically(this.filePath, JSON.stringify(records, null, 2));
    return this.hydrate(record);
  }

  delete(id: string): void {
    const records = this.readRecords();
    const filtered = records.filter((item) => item.id !== id);
    if (filtered.length !== records.length) {
      writeFileAtomically(this.filePath, JSON.stringify(filtered, null, 2));
    }
    this.secretStore.deleteByPrefix(`conn:${id}:`);
  }

  duplicate(id: string): ConnectionConfig {
    const records = this.readRecords();
    const source = records.find((item) => item.id === id);
    if (!source) {
      throw new Error('Conexão de origem não encontrada para duplicação.');
    }

    const newId = crypto.randomUUID();
    const now = new Date().toISOString();

    const copy: StoredConnectionRecord = {
      ...source,
      id: newId,
      name: `${source.name} (Cópia)`,
      ssl: { ...source.ssl },
      ssh: { ...source.ssh },
      createdAt: now,
      updatedAt: now,
    };

    const existingPassword = this.secretStore.getSecret(passwordSecretKey(id));
    if (existingPassword !== null) {
      this.secretStore.setSecret(passwordSecretKey(newId), existingPassword);
    }

    const existingSshSecret = this.secretStore.getSecret(sshSecretKey(id));
    if (existingSshSecret !== null) {
      this.secretStore.setSecret(sshSecretKey(newId), existingSshSecret);
    }

    records.push(copy);
    writeFileAtomically(this.filePath, JSON.stringify(records, null, 2));
    return this.hydrate(copy);
  }

  private hydrate(record: StoredConnectionRecord): ConnectionConfig {
    const { destructivePolicy, ...rest } = record;
    return {
      ...rest,
      ...(isDestructiveActionPolicy(destructivePolicy) ? { destructivePolicy } : {}),
      hasPassword: this.secretStore.hasSecret(passwordSecretKey(record.id)),
      hasSshSecret: this.secretStore.hasSecret(sshSecretKey(record.id)),
    };
  }

  private readRecords(): StoredConnectionRecord[] {
    if (!fs.existsSync(this.filePath)) {
      return [];
    }
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as StoredConnectionRecord[]) : [];
    } catch {
      return [];
    }
  }
}
