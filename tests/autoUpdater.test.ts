import { EventEmitter } from 'events';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AutoUpdaterService,
  compareSemVer,
  isNewerStableVersion,
  isRunningFromMacReadOnlyVolume,
  parseLatestMacYaml,
  parseSemVer,
  toFriendlyUpdateErrorMessage,
  type ElectronUpdaterInfo,
  type ElectronUpdaterLike,
  type ElectronUpdaterProgress,
} from '../src/main/autoUpdater';

class FakeElectronUpdater extends EventEmitter implements ElectronUpdaterLike {
  autoDownload = true;
  autoInstallOnAppQuit = true;
  allowDowngrade = true;
  allowPrerelease = true;

  checkForUpdatesImpl: () => Promise<unknown> = async () => null;
  downloadUpdateImpl: () => Promise<unknown> = async () => null;
  quitAndInstallCalls: Array<{ isSilent?: boolean; isForceRunAfter?: boolean }> = [];

  checkForUpdates(): Promise<unknown> {
    this.emit('checking-for-update');
    return this.checkForUpdatesImpl();
  }

  downloadUpdate(): Promise<unknown> {
    return this.downloadUpdateImpl();
  }

  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void {
    this.quitAndInstallCalls.push({ isSilent, isForceRunAfter });
  }

  emitAvailable(info: ElectronUpdaterInfo): void {
    this.emit('update-available', info);
  }

  emitNotAvailable(info: ElectronUpdaterInfo): void {
    this.emit('update-not-available', info);
  }

  emitProgress(progress: ElectronUpdaterProgress): void {
    this.emit('download-progress', progress);
  }

  emitDownloaded(info: ElectronUpdaterInfo): void {
    this.emit('update-downloaded', info);
  }
}

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'south-updater-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('REC-010: Utilitários de versão SemVer', () => {
  it('faz parsing de versões com ou sem prefixo v e pré-lançamento', () => {
    expect(parseSemVer('1.2.3')).toEqual({ major: 1, minor: 2, patch: 3, prerelease: null });
    expect(parseSemVer('v2.0.10-beta.1')).toEqual({
      major: 2,
      minor: 0,
      patch: 10,
      prerelease: 'beta.1',
    });
    expect(parseSemVer('invalida')).toBeNull();
  });

  it('compara versões corretamente', () => {
    expect(compareSemVer('1.0.0', '1.0.1')).toBe(-1);
    expect(compareSemVer('1.2.0', '1.1.9')).toBe(1);
    expect(compareSemVer('v1.0.0', '1.0.0')).toBe(0);
    expect(compareSemVer('1.2.0-rc.1', '1.2.0')).toBe(-1);
  });

  it('aceita apenas versões estáveis estritamente mais recentes', () => {
    expect(isNewerStableVersion('1.0.0', '1.0.1')).toBe(true);
    expect(isNewerStableVersion('1.0.0', 'v1.1.0')).toBe(true);
    expect(isNewerStableVersion('1.0.0', '1.0.0')).toBe(false);
    expect(isNewerStableVersion('1.2.0', '1.1.9')).toBe(false);
    expect(isNewerStableVersion('1.0.0', '1.1.0-alpha.1')).toBe(false);
    expect(isNewerStableVersion('1.0.0', 'invalid')).toBe(false);
  });
});

describe('REC-010: Parsing de latest-mac.yml e guardas de ambiente', () => {
  const sampleYaml = [
    'version: 1.3.0',
    'files:',
    '  - url: South-1.3.0-arm64.dmg',
    '    sha512: aaa111',
    '    size: 1024',
    '  - url: South-1.3.0.dmg',
    '    sha512: bbb222',
    '    size: 1024',
    '  - url: South-1.3.0-mac.zip',
    '    sha512: ccc333',
    'path: South-1.3.0-mac.zip',
    "releaseDate: '2026-12-17T10:00:00.000Z'",
  ].join('\n');

  it('seleciona o instalador .dmg compatível com arm64 e x64', () => {
    const arm = parseLatestMacYaml(sampleYaml, 'arm64');
    expect(arm).toEqual({
      version: '1.3.0',
      dmgFileName: 'South-1.3.0-arm64.dmg',
      sha512: 'aaa111',
      releaseDate: '2026-12-17T10:00:00.000Z',
    });

    const intel = parseLatestMacYaml(sampleYaml, 'x64');
    expect(intel).toEqual({
      version: '1.3.0',
      dmgFileName: 'South-1.3.0.dmg',
      sha512: 'bbb222',
      releaseDate: '2026-12-17T10:00:00.000Z',
    });
  });

  it('rejeita nomes de arquivo inseguros ou sem extensão .dmg', () => {
    const unsafeYaml = [
      'version: 1.3.0',
      'files:',
      '  - url: ../South-1.3.0.dmg',
      '  - url: South-1.3.0.zip',
    ].join('\n');

    expect(parseLatestMacYaml(unsafeYaml, 'arm64')).toBeNull();
    expect(parseLatestMacYaml('version: invalid\npath: South.dmg')).toBeNull();
  });

  it('detecta execução em volume somente leitura no macOS (/Volumes/)', () => {
    expect(
      isRunningFromMacReadOnlyVolume('darwin', '/Volumes/South 1.0.0/South.app/Contents/MacOS/South'),
    ).toBe(true);
    expect(
      isRunningFromMacReadOnlyVolume('darwin', '/Applications/South.app/Contents/MacOS/South'),
    ).toBe(false);
    expect(
      isRunningFromMacReadOnlyVolume('win32', '/Volumes/South/South.exe'),
    ).toBe(false);
  });

  it('traduz erros internos para mensagens amigáveis sem termos técnicos', () => {
    const timeoutMsg = toFriendlyUpdateErrorMessage(new Error('The operation was aborted due to timeout'));
    expect(timeoutMsg).not.toMatch(/http|abort|exception|stack/i);

    const networkMsg = toFriendlyUpdateErrorMessage(new Error('getaddrinfo ENOTFOUND github.com'));
    expect(networkMsg).not.toMatch(/ENOTFOUND|github\.com|http/i);
  });
});

describe('REC-010: AutoUpdaterService', () => {
  it('mantém modo dev bloqueado sem disparar rede ou electron-updater quando isPackaged é false', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const updaterFactory = vi.fn(async () => new FakeElectronUpdater());

    const service = new AutoUpdaterService({
      currentVersion: '1.0.0',
      isPackaged: false,
      platform: 'win32',
      fetchImpl: fetchMock,
      electronUpdaterFactory: updaterFactory,
    });

    service.start();
    const statusAfterCheck = await service.checkForUpdates();

    expect(statusAfterCheck.state).toBe('dev-mode');
    expect(statusAfterCheck.lastCheckedAt).not.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(updaterFactory).not.toHaveBeenCalled();
    service.dispose();
  });

  it('executa fluxo completo de atualização automática no Windows/Linux', async () => {
    const fakeUpdater = new FakeElectronUpdater();
    fakeUpdater.checkForUpdatesImpl = async () => {
      fakeUpdater.emitAvailable({ version: '1.1.0' });
    };
    fakeUpdater.downloadUpdateImpl = async () => {
      fakeUpdater.emitProgress({ percent: 45.4 });
      fakeUpdater.emitDownloaded({ version: '1.1.0' });
    };

    const service = new AutoUpdaterService({
      currentVersion: '1.0.0',
      isPackaged: true,
      platform: 'win32',
      electronUpdaterFactory: async () => fakeUpdater,
    });

    const states: string[] = [];
    const unsubscribe = service.onStatusChange((snap) => states.push(snap.state));

    const available = await service.checkForUpdates();
    expect(available.state).toBe('available');
    expect(available.availableVersion).toBe('1.1.0');
    expect(fakeUpdater.autoDownload).toBe(false);
    expect(fakeUpdater.allowDowngrade).toBe(false);
    expect(fakeUpdater.allowPrerelease).toBe(false);

    const downloaded = await service.downloadUpdate();
    expect(downloaded.state).toBe('downloaded');
    expect(downloaded.progressPercent).toBe(100);

    await service.installUpdate();
    expect(fakeUpdater.quitAndInstallCalls).toEqual([{ isSilent: false, isForceRunAfter: true }]);
    expect(states).toContain('checking');
    expect(states).toContain('available');
    expect(states).toContain('downloading');
    expect(states).toContain('downloaded');
    expect(states).toContain('installing');

    unsubscribe();
    service.dispose();
  });

  it('ignora downgrade ou prerelease reportado pelo electron-updater', async () => {
    const fakeUpdater = new FakeElectronUpdater();
    fakeUpdater.checkForUpdatesImpl = async () => {
      fakeUpdater.emitAvailable({ version: '1.1.0-rc.1' });
    };

    const service = new AutoUpdaterService({
      currentVersion: '1.0.0',
      isPackaged: true,
      platform: 'linux',
      electronUpdaterFactory: async () => fakeUpdater,
    });

    const result = await service.checkForUpdates();
    expect(result.state).toBe('not-available');
    expect(result.availableVersion).toBeNull();
    service.dispose();
  });

  it('executa fluxo híbrido no macOS: lê latest-mac.yml, baixa .dmg em stream para Downloads e abre instalador', async () => {
    const downloadsDir = createTempDir();
    const yamlBody = [
      'version: 1.4.0',
      'files:',
      '  - url: South-1.4.0-arm64.dmg',
      '    sha512: xyz',
    ].join('\n');

    const dmgChunks = [new Uint8Array([1, 2, 3, 4]), new Uint8Array([5, 6, 7, 8])];
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith('/latest-mac.yml')) {
        return new Response(yamlBody, { status: 200 });
      }
      if (url.endsWith('/South-1.4.0-arm64.dmg')) {
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            for (const chunk of dmgChunks) {
              controller.enqueue(chunk);
            }
            controller.close();
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { 'content-length': '8' },
        });
      }
      return new Response('Not found', { status: 404 });
    });

    const removeQuarantine = vi.fn(async () => undefined);
    const openPath = vi.fn(async () => '');
    const showItemInFolder = vi.fn();

    const service = new AutoUpdaterService({
      currentVersion: '1.0.0',
      isPackaged: true,
      platform: 'darwin',
      arch: 'arm64',
      execPath: '/Applications/South.app/Contents/MacOS/South',
      downloadsDir,
      fetchImpl: fetchMock,
      removeQuarantine,
      openPath,
      showItemInFolder,
    });

    const check = await service.checkForUpdates();
    expect(check.state).toBe('available');
    expect(check.availableVersion).toBe('1.4.0');
    expect(check.installMode).toBe('manual-dmg');

    const downloaded = await service.downloadUpdate();
    const expectedPath = path.join(downloadsDir, 'South-1.4.0-arm64.dmg');
    expect(downloaded.state).toBe('downloaded');
    expect(downloaded.downloadedFilePath).toBe(expectedPath);
    expect(fs.existsSync(expectedPath)).toBe(true);
    expect(fs.readFileSync(expectedPath)).toEqual(Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]));
    expect(fs.existsSync(`${expectedPath}.part`)).toBe(false);

    await service.installUpdate();
    expect(removeQuarantine).toHaveBeenCalledWith(expectedPath);
    expect(openPath).toHaveBeenCalledWith(expectedPath);
    expect(showItemInFolder).not.toHaveBeenCalled();
    service.dispose();
  });

  it('bloqueia abertura automática do .dmg quando app macOS roda de /Volumes/ e orienta movimentação para Aplicativos', async () => {
    const downloadsDir = createTempDir();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith('/latest-mac.yml')) {
        return new Response('version: 1.5.0\npath: South-1.5.0.dmg', { status: 200 });
      }
      return new Response(new Uint8Array([9, 9]), {
        status: 200,
        headers: { 'content-length': '2' },
      });
    });

    const openPath = vi.fn(async () => '');
    const showItemInFolder = vi.fn();

    const service = new AutoUpdaterService({
      currentVersion: '1.0.0',
      isPackaged: true,
      platform: 'darwin',
      arch: 'x64',
      execPath: '/Volumes/South 1.0.0/South.app/Contents/MacOS/South',
      downloadsDir,
      fetchImpl: fetchMock,
      openPath,
      showItemInFolder,
    });

    const check = await service.checkForUpdates();
    expect(check.runningFromReadOnlyVolume).toBe(true);

    await service.downloadUpdate();
    const installResult = await service.installUpdate();
    expect(openPath).not.toHaveBeenCalled();
    expect(showItemInFolder).toHaveBeenCalledWith(path.join(downloadsDir, 'South-1.5.0.dmg'));
    expect(installResult.message).toContain('Aplicativos');
    service.dispose();
  });
});
