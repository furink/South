import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createElectronCipherBackend,
  SecretStore,
  type CipherBackend,
  type SafeStorageLike,
} from '../src/main/security/secretStore';

function createMockCipher(available = true): CipherBackend {
  return {
    isAvailable: () => available,
    encrypt: (plain: string) => Buffer.from(`enc:${plain}`, 'utf8').toString('base64'),
    decrypt: (cipher: string) => {
      const decoded = Buffer.from(cipher, 'base64').toString('utf8');
      return decoded.startsWith('enc:') ? decoded.slice(4) : decoded;
    },
  };
}

describe('SecretStore', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'south-secret-test-'));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('cifra e recupera segredos sem gravar texto puro em disco', () => {
    const store = new SecretStore(tempDir, createMockCipher(true));
    store.setSecret('conn:1:password', 'MinhaSenhaSuperSecreta!');

    expect(store.hasSecret('conn:1:password')).toBe(true);
    expect(store.getSecret('conn:1:password')).toBe('MinhaSenhaSuperSecreta!');

    const rawFile = fs.readFileSync(path.join(tempDir, 'south-secrets.json'), 'utf8');
    expect(rawFile).not.toContain('MinhaSenhaSuperSecreta!');
  });

  it('remove segredos por chave exata e por prefixo', () => {
    const store = new SecretStore(tempDir, createMockCipher(true));
    store.setSecret('conn:abc:password', 'p1');
    store.setSecret('conn:abc:sshSecret', 's1');
    store.setSecret('conn:xyz:password', 'p2');

    store.deleteByPrefix('conn:abc:');

    expect(store.hasSecret('conn:abc:password')).toBe(false);
    expect(store.hasSecret('conn:abc:sshSecret')).toBe(false);
    expect(store.getSecret('conn:xyz:password')).toBe('p2');
  });

  it('bloqueia gravação quando a criptografia do sistema não está disponível', () => {
    const store = new SecretStore(tempDir, createMockCipher(false));

    expect(() => store.setSecret('conn:1:password', 'segredo')).toThrow(
      /cofre seguro do sistema operacional/i,
    );
    expect(fs.existsSync(path.join(tempDir, 'south-secrets.json'))).toBe(false);
  });

  it('delega corretamente para SafeStorageLike via createElectronCipherBackend com base64', () => {
    const fakeStorage: SafeStorageLike = {
      isEncryptionAvailable: () => true,
      encryptString: (plainText: string) => Buffer.from(`safe:${plainText}`, 'utf8'),
      decryptString: (encrypted: Buffer) => {
        const raw = encrypted.toString('utf8');
        return raw.startsWith('safe:') ? raw.slice(5) : raw;
      },
    };
    const backend = createElectronCipherBackend(fakeStorage);

    expect(backend.isAvailable()).toBe(true);
    const cipherText = backend.encrypt('segredo-electron');
    expect(cipherText).toBe(Buffer.from('safe:segredo-electron', 'utf8').toString('base64'));
    expect(backend.decrypt(cipherText)).toBe('segredo-electron');
  });
});
