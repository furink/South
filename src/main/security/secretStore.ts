import fs from 'fs';
import path from 'path';

export interface CipherBackend {
  isAvailable(): boolean;
  encrypt(plainText: string): string;
  decrypt(cipherText: string): string;
}

export interface SafeStorageLike {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

export function createElectronCipherBackend(storage: SafeStorageLike): CipherBackend {
  return {
    isAvailable: (): boolean => storage.isEncryptionAvailable(),
    encrypt: (plainText: string): string =>
      storage.encryptString(plainText).toString('base64'),
    decrypt: (cipherText: string): string =>
      storage.decryptString(Buffer.from(cipherText, 'base64')),
  };
}

type SecretsMap = Record<string, string>;

function writeFileAtomically(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, content, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tempPath, filePath);
}

/**
 * Cofre de credenciais cifradas em repouso via safeStorage do sistema operacional.
 */
export class SecretStore {
  private readonly filePath: string;
  private readonly cipher: CipherBackend;

  constructor(storageDir: string, cipher: CipherBackend) {
    this.filePath = path.join(storageDir, 'south-secrets.json');
    this.cipher = cipher;
  }

  isAvailable(): boolean {
    return this.cipher.isAvailable();
  }

  setSecret(key: string, value: string): void {
    if (!this.isAvailable()) {
      throw new Error(
        'O cofre seguro do sistema operacional não está disponível para proteger suas credenciais.',
      );
    }
    const secrets = this.readAll();
    secrets[key] = this.cipher.encrypt(value);
    writeFileAtomically(this.filePath, JSON.stringify(secrets, null, 2));
  }

  getSecret(key: string): string | null {
    const secrets = this.readAll();
    const cipherText = secrets[key];
    if (cipherText === undefined) {
      return null;
    }
    if (!this.isAvailable()) {
      throw new Error(
        'O cofre seguro do sistema operacional não está disponível para ler as credenciais salvas.',
      );
    }
    return this.cipher.decrypt(cipherText);
  }

  hasSecret(key: string): boolean {
    const secrets = this.readAll();
    return Object.prototype.hasOwnProperty.call(secrets, key);
  }

  deleteSecret(key: string): void {
    const secrets = this.readAll();
    if (!Object.prototype.hasOwnProperty.call(secrets, key)) {
      return;
    }
    delete secrets[key];
    writeFileAtomically(this.filePath, JSON.stringify(secrets, null, 2));
  }

  deleteByPrefix(prefix: string): void {
    const secrets = this.readAll();
    let changed = false;
    for (const key of Object.keys(secrets)) {
      if (key.startsWith(prefix)) {
        delete secrets[key];
        changed = true;
      }
    }
    if (changed) {
      writeFileAtomically(this.filePath, JSON.stringify(secrets, null, 2));
    }
  }

  private readAll(): SecretsMap {
    if (!fs.existsSync(this.filePath)) {
      return {};
    }
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return {};
      }
      const result: SecretsMap = {};
      for (const [key, val] of Object.entries(parsed)) {
        if (typeof val === 'string') {
          result[key] = val;
        }
      }
      return result;
    } catch {
      return {};
    }
  }
}
