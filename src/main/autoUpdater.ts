import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import type { UpdateInstallMode, UpdateStatusSnapshot } from '../shared/ipc';

const execFileAsync = promisify(execFile);

export const UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000; // 4 horas
export const INITIAL_CHECK_DELAY_MS = 8_000;
export const CHECK_TIMEOUT_MS = 20_000;
export const DOWNLOAD_TIMEOUT_MS = 120_000;
export const GITHUB_RELEASES_BASE_URL =
  'https://github.com/furink/South/releases/latest/download';

export interface SemVerParts {
  major: number;
  minor: number;
  patch: number;
  prerelease: string | null;
}

export interface LatestMacReleaseInfo {
  version: string;
  dmgFileName: string;
  sha512?: string;
  releaseDate?: string;
}

export interface ElectronUpdaterInfo {
  version: string;
}

export interface ElectronUpdaterProgress {
  percent: number;
}

export interface ElectronUpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  allowDowngrade: boolean;
  allowPrerelease: boolean;
  on(event: 'checking-for-update', listener: () => void): unknown;
  on(event: 'update-available', listener: (info: ElectronUpdaterInfo) => void): unknown;
  on(event: 'update-not-available', listener: (info: ElectronUpdaterInfo) => void): unknown;
  on(event: 'download-progress', listener: (progress: ElectronUpdaterProgress) => void): unknown;
  on(event: 'update-downloaded', listener: (info: ElectronUpdaterInfo) => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
  checkForUpdates(): Promise<unknown>;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
}

export interface AutoUpdaterServiceOptions {
  currentVersion: string;
  isPackaged: boolean;
  platform?: NodeJS.Platform;
  arch?: string;
  execPath?: string;
  downloadsDir?: string;
  fetchImpl?: typeof fetch;
  openPath?: (targetPath: string) => Promise<string>;
  showItemInFolder?: (targetPath: string) => void;
  removeQuarantine?: (targetPath: string) => Promise<void>;
  electronUpdaterFactory?: () => Promise<ElectronUpdaterLike>;
  checkIntervalMs?: number;
  initialCheckDelayMs?: number;
  checkTimeoutMs?: number;
  downloadTimeoutMs?: number;
}

const SEMVER_REGEX = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * Faz o parsing estrito de uma string SemVer (com ou sem prefixo 'v').
 */
export function parseSemVer(raw: string): SemVerParts | null {
  const trimmed = raw.trim();
  const match = SEMVER_REGEX.exec(trimmed);
  if (!match) return null;

  return {
    major: Number.parseInt(match[1], 10),
    minor: Number.parseInt(match[2], 10),
    patch: Number.parseInt(match[3], 10),
    prerelease: match[4] ?? null,
  };
}

/**
 * Compara duas versões SemVer numéricas (-1 se a < b, 0 se iguais, 1 se a > b).
 */
export function compareSemVer(a: string, b: string): number {
  const parsedA = parseSemVer(a);
  const parsedB = parseSemVer(b);
  if (!parsedA || !parsedB) {
    throw new Error('Versão inválida para comparação SemVer.');
  }

  if (parsedA.major !== parsedB.major) {
    return parsedA.major > parsedB.major ? 1 : -1;
  }
  if (parsedA.minor !== parsedB.minor) {
    return parsedA.minor > parsedB.minor ? 1 : -1;
  }
  if (parsedA.patch !== parsedB.patch) {
    return parsedA.patch > parsedB.patch ? 1 : -1;
  }
  if (parsedA.prerelease === parsedB.prerelease) {
    return 0;
  }
  if (parsedA.prerelease === null) return 1;
  if (parsedB.prerelease === null) return -1;
  return parsedA.prerelease.localeCompare(parsedB.prerelease);
}

/**
 * Garante que a versão candidata seja estável (sem pré-lançamento) e estritamente superior à atual.
 */
export function isNewerStableVersion(currentVersion: string, candidateVersion: string): boolean {
  const current = parseSemVer(currentVersion);
  const candidate = parseSemVer(candidateVersion);
  if (!current || !candidate) return false;
  if (candidate.prerelease !== null) return false;
  return compareSemVer(candidateVersion, currentVersion) > 0;
}

function sanitizeDmgFileName(rawName: string): string | null {
  const cleaned = rawName.trim().replace(/^['"]|['"]$/g, '');
  if (!cleaned || cleaned.includes('..') || cleaned.includes('/') || cleaned.includes('\\')) {
    return null;
  }
  const base = path.posix.basename(cleaned);
  if (!base.toLowerCase().endsWith('.dmg')) {
    return null;
  }
  return base;
}

/**
 * Faz o parsing seguro do manifesto `latest-mac.yml` publicado nas GitHub Releases.
 */
export function parseLatestMacYaml(
  yamlContent: string,
  arch: string = process.arch,
): LatestMacReleaseInfo | null {
  const lines = yamlContent.split(/\r?\n/);
  let version = '';
  let releaseDate: string | undefined;
  let fallbackPath: string | undefined;
  let fallbackSha512: string | undefined;

  const files: Array<{ url: string; sha512?: string }> = [];
  let inFilesSection = false;
  let currentFile: { url?: string; sha512?: string } | null = null;

  const flushCurrentFile = () => {
    if (currentFile?.url) {
      files.push({ url: currentFile.url, sha512: currentFile.sha512 });
    }
    currentFile = null;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    if (inFilesSection) {
      if (!rawLine.startsWith(' ') && !rawLine.startsWith('\t') && !trimmed.startsWith('-')) {
        flushCurrentFile();
        inFilesSection = false;
      } else if (trimmed.startsWith('-')) {
        flushCurrentFile();
        currentFile = {};
        const afterDash = trimmed.slice(1).trim();
        const urlMatch = /^url:\s*(.+)$/.exec(afterDash);
        if (urlMatch) {
          currentFile.url = urlMatch[1].trim();
        }
        continue;
      } else if (currentFile) {
        const urlMatch = /^url:\s*(.+)$/.exec(trimmed);
        if (urlMatch) {
          currentFile.url = urlMatch[1].trim();
          continue;
        }
        const shaMatch = /^sha512:\s*(.+)$/.exec(trimmed);
        if (shaMatch) {
          currentFile.sha512 = shaMatch[1].trim().replace(/^['"]|['"]$/g, '');
          continue;
        }
        continue;
      }
    }

    if (trimmed === 'files:') {
      inFilesSection = true;
      continue;
    }

    const versionMatch = /^version:\s*(.+)$/.exec(trimmed);
    if (versionMatch) {
      version = versionMatch[1].trim().replace(/^['"]|['"]$/g, '');
      continue;
    }

    const pathMatch = /^path:\s*(.+)$/.exec(trimmed);
    if (pathMatch) {
      fallbackPath = pathMatch[1].trim();
      continue;
    }

    const shaMatch = /^sha512:\s*(.+)$/.exec(trimmed);
    if (shaMatch) {
      fallbackSha512 = shaMatch[1].trim().replace(/^['"]|['"]$/g, '');
      continue;
    }

    const releaseDateMatch = /^releaseDate:\s*(.+)$/.exec(trimmed);
    if (releaseDateMatch) {
      releaseDate = releaseDateMatch[1].trim().replace(/^['"]|['"]$/g, '');
    }
  }

  flushCurrentFile();

  if (!parseSemVer(version)) {
    return null;
  }

  const dmgCandidates = files
    .map((entry) => ({
      dmgFileName: sanitizeDmgFileName(entry.url),
      sha512: entry.sha512,
    }))
    .filter((entry): entry is { dmgFileName: string; sha512: string | undefined } =>
      Boolean(entry.dmgFileName),
    );

  if (dmgCandidates.length === 0 && fallbackPath) {
    const safeFallback = sanitizeDmgFileName(fallbackPath);
    if (safeFallback) {
      dmgCandidates.push({ dmgFileName: safeFallback, sha512: fallbackSha512 });
    }
  }

  if (dmgCandidates.length === 0) {
    return null;
  }

  const normalizedArch = arch.toLowerCase();
  const preferred =
    dmgCandidates.find((c) => c.dmgFileName.toLowerCase().includes(normalizedArch)) ??
    dmgCandidates.find((c) => !c.dmgFileName.toLowerCase().includes('arm64')) ??
    dmgCandidates[0];

  return {
    version,
    dmgFileName: preferred.dmgFileName,
    sha512: preferred.sha512,
    releaseDate,
  };
}

/**
 * Identifica quando o aplicativo no macOS está sendo executado diretamente de uma imagem montada.
 */
export function isRunningFromMacReadOnlyVolume(
  platform: NodeJS.Platform,
  execPath: string,
): boolean {
  return platform === 'darwin' && execPath.startsWith('/Volumes/');
}

/**
 * Converte erros internos ou de rede em mensagem amigável sem termos técnicos.
 */
export function toFriendlyUpdateErrorMessage(error: unknown): string {
  const rawMessage = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();

  if (
    rawMessage.includes('abort') ||
    rawMessage.includes('timeout') ||
    rawMessage.includes('timed out')
  ) {
    return 'A verificação demorou mais do que o esperado. Tente novamente em instantes.';
  }

  if (
    rawMessage.includes('enotfound') ||
    rawMessage.includes('econnrefused') ||
    rawMessage.includes('eai_again') ||
    rawMessage.includes('network') ||
    rawMessage.includes('fetch failed') ||
    rawMessage.includes('err_internet_disconnected')
  ) {
    return 'Não foi possível conectar para buscar atualizações. Verifique sua internet e tente novamente.';
  }

  return 'Não foi possível concluir a verificação de atualizações agora. Tente novamente mais tarde.';
}

/**
 * Cria o estado inicial do atualizador conforme ambiente e plataforma.
 */
export function createInitialUpdateSnapshot(options: {
  currentVersion: string;
  isPackaged: boolean;
  platform: NodeJS.Platform;
  execPath: string;
}): UpdateStatusSnapshot {
  const installMode: UpdateInstallMode = options.platform === 'darwin' ? 'manual-dmg' : 'auto';
  const runningFromReadOnlyVolume = isRunningFromMacReadOnlyVolume(
    options.platform,
    options.execPath,
  );

  if (!options.isPackaged) {
    return {
      state: 'dev-mode',
      currentVersion: options.currentVersion,
      availableVersion: null,
      progressPercent: null,
      lastCheckedAt: null,
      message:
        'Modo de desenvolvimento ativo. A atualização automática funciona apenas na versão instalada.',
      installMode,
      downloadedFilePath: null,
      runningFromReadOnlyVolume,
    };
  }

  return {
    state: 'idle',
    currentVersion: options.currentVersion,
    availableVersion: null,
    progressPercent: null,
    lastCheckedAt: null,
    message: `Você está usando a versão ${options.currentVersion}.`,
    installMode,
    downloadedFilePath: null,
    runningFromReadOnlyVolume,
  };
}

async function defaultRemoveQuarantine(targetPath: string): Promise<void> {
  await execFileAsync('xattr', ['-cr', targetPath]);
}

async function defaultElectronUpdaterFactory(): Promise<ElectronUpdaterLike> {
  const mod = await import('electron-updater');
  return mod.autoUpdater as unknown as ElectronUpdaterLike;
}

/**
 * Serviço multiplataforma de atualização automática via GitHub Releases.
 */
export class AutoUpdaterService {
  private readonly currentVersion: string;
  private readonly isPackaged: boolean;
  private readonly platform: NodeJS.Platform;
  private readonly arch: string;
  private readonly execPath: string;
  private readonly downloadsDir: string;
  private readonly fetchImpl: typeof fetch;
  private readonly openPath?: (targetPath: string) => Promise<string>;
  private readonly showItemInFolder?: (targetPath: string) => void;
  private readonly removeQuarantine: (targetPath: string) => Promise<void>;
  private readonly electronUpdaterFactory: () => Promise<ElectronUpdaterLike>;
  private readonly checkIntervalMs: number;
  private readonly initialCheckDelayMs: number;
  private readonly checkTimeoutMs: number;
  private readonly downloadTimeoutMs: number;

  private snapshot: UpdateStatusSnapshot;
  private listeners = new Set<(snapshot: UpdateStatusSnapshot) => void>();
  private initialTimer: ReturnType<typeof setTimeout> | null = null;
  private periodicTimer: ReturnType<typeof setInterval> | null = null;
  private electronUpdater: ElectronUpdaterLike | null = null;
  private macPendingDmgFileName: string | null = null;

  constructor(options: AutoUpdaterServiceOptions) {
    this.currentVersion = options.currentVersion;
    this.isPackaged = options.isPackaged;
    this.platform = options.platform ?? process.platform;
    this.arch = options.arch ?? process.arch;
    this.execPath = options.execPath ?? process.execPath;
    this.downloadsDir = options.downloadsDir ?? path.join(os.homedir(), 'Downloads');
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.openPath = options.openPath;
    this.showItemInFolder = options.showItemInFolder;
    this.removeQuarantine = options.removeQuarantine ?? defaultRemoveQuarantine;
    this.electronUpdaterFactory = options.electronUpdaterFactory ?? defaultElectronUpdaterFactory;
    this.checkIntervalMs = options.checkIntervalMs ?? UPDATE_CHECK_INTERVAL_MS;
    this.initialCheckDelayMs = options.initialCheckDelayMs ?? INITIAL_CHECK_DELAY_MS;
    this.checkTimeoutMs = options.checkTimeoutMs ?? CHECK_TIMEOUT_MS;
    this.downloadTimeoutMs = options.downloadTimeoutMs ?? DOWNLOAD_TIMEOUT_MS;

    this.snapshot = createInitialUpdateSnapshot({
      currentVersion: this.currentVersion,
      isPackaged: this.isPackaged,
      platform: this.platform,
      execPath: this.execPath,
    });
  }

  getStatus(): UpdateStatusSnapshot {
    return { ...this.snapshot };
  }

  onStatusChange(listener: (snapshot: UpdateStatusSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  start(): void {
    if (!this.isPackaged) {
      return;
    }

    if (this.platform !== 'darwin') {
      void this.ensureElectronUpdater().catch(() => {
        // Erros de inicialização são tratados sob demanda na próxima verificação
      });
    }

    if (!this.initialTimer) {
      this.initialTimer = setTimeout(() => {
        this.initialTimer = null;
        void this.checkForUpdates();
      }, this.initialCheckDelayMs);
    }

    if (!this.periodicTimer) {
      this.periodicTimer = setInterval(() => {
        void this.checkForUpdates();
      }, this.checkIntervalMs);
    }
  }

  dispose(): void {
    if (this.initialTimer) {
      clearTimeout(this.initialTimer);
      this.initialTimer = null;
    }
    if (this.periodicTimer) {
      clearInterval(this.periodicTimer);
      this.periodicTimer = null;
    }
  }

  private setSnapshot(patch: Partial<UpdateStatusSnapshot>): UpdateStatusSnapshot {
    this.snapshot = { ...this.snapshot, ...patch };
    const copy = { ...this.snapshot };
    for (const listener of this.listeners) {
      listener(copy);
    }
    return copy;
  }

  private async ensureElectronUpdater(): Promise<ElectronUpdaterLike> {
    if (this.electronUpdater) {
      return this.electronUpdater;
    }

    const updater = await this.electronUpdaterFactory();
    updater.autoDownload = false;
    updater.autoInstallOnAppQuit = false;
    updater.allowDowngrade = false;
    updater.allowPrerelease = false;

    updater.on('checking-for-update', () => {
      this.setSnapshot({
        state: 'checking',
        progressPercent: null,
        message: 'Verificando se há novas versões disponíveis...',
      });
    });

    updater.on('update-available', (info) => {
      if (!isNewerStableVersion(this.currentVersion, info.version)) {
        this.setSnapshot({
          state: 'not-available',
          availableVersion: null,
          progressPercent: null,
          lastCheckedAt: new Date().toISOString(),
          message: `Você já está na versão mais recente (${this.currentVersion}).`,
        });
        return;
      }

      this.setSnapshot({
        state: 'available',
        availableVersion: info.version,
        progressPercent: null,
        lastCheckedAt: new Date().toISOString(),
        message: `Nova versão ${info.version} disponível para download.`,
      });
    });

    updater.on('update-not-available', () => {
      this.setSnapshot({
        state: 'not-available',
        availableVersion: null,
        progressPercent: null,
        lastCheckedAt: new Date().toISOString(),
        message: `Você já está na versão mais recente (${this.currentVersion}).`,
      });
    });

    updater.on('download-progress', (progress) => {
      const clamped = Math.max(0, Math.min(100, Math.round(progress.percent)));
      this.setSnapshot({
        state: 'downloading',
        progressPercent: clamped,
        message: `Baixando atualização (${clamped}%)...`,
      });
    });

    updater.on('update-downloaded', (info) => {
      const version = info.version || this.snapshot.availableVersion || this.currentVersion;
      this.setSnapshot({
        state: 'downloaded',
        availableVersion: version,
        progressPercent: 100,
        message: `Versão ${version} pronta para instalar. Reinicie o aplicativo para concluir.`,
      });
    });

    updater.on('error', (error) => {
      this.setSnapshot({
        state: 'error',
        progressPercent: null,
        lastCheckedAt: new Date().toISOString(),
        message: toFriendlyUpdateErrorMessage(error),
      });
    });

    this.electronUpdater = updater;
    return updater;
  }

  async checkForUpdates(): Promise<UpdateStatusSnapshot> {
    if (!this.isPackaged) {
      return this.setSnapshot({
        state: 'dev-mode',
        lastCheckedAt: new Date().toISOString(),
        message:
          'Modo de desenvolvimento ativo. A atualização automática funciona apenas na versão instalada.',
      });
    }

    if (
      this.snapshot.state === 'checking' ||
      this.snapshot.state === 'downloading' ||
      this.snapshot.state === 'installing'
    ) {
      return this.getStatus();
    }

    this.setSnapshot({
      state: 'checking',
      progressPercent: null,
      message: 'Verificando se há novas versões disponíveis...',
    });

    if (this.platform === 'darwin') {
      return this.checkForUpdatesMac();
    }

    try {
      const updater = await this.ensureElectronUpdater();
      await updater.checkForUpdates();
      if (this.getStatus().state === 'checking') {
        return this.setSnapshot({
          state: 'not-available',
          availableVersion: null,
          lastCheckedAt: new Date().toISOString(),
          message: `Você já está na versão mais recente (${this.currentVersion}).`,
        });
      }
      return this.getStatus();
    } catch (error) {
      return this.setSnapshot({
        state: 'error',
        progressPercent: null,
        lastCheckedAt: new Date().toISOString(),
        message: toFriendlyUpdateErrorMessage(error),
      });
    }
  }

  private async checkForUpdatesMac(): Promise<UpdateStatusSnapshot> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.checkTimeoutMs);

    try {
      const response = await this.fetchImpl(`${GITHUB_RELEASES_BASE_URL}/latest-mac.yml`, {
        signal: controller.signal,
        headers: { Accept: 'text/yaml, text/plain, */*' },
      });

      if (!response.ok) {
        throw new Error('Falha ao consultar manifesto de atualização');
      }

      const yamlText = await response.text();
      const parsed = parseLatestMacYaml(yamlText, this.arch);

      if (!parsed || !isNewerStableVersion(this.currentVersion, parsed.version)) {
        this.macPendingDmgFileName = null;
        return this.setSnapshot({
          state: 'not-available',
          availableVersion: null,
          progressPercent: null,
          lastCheckedAt: new Date().toISOString(),
          message: `Você já está na versão mais recente (${this.currentVersion}).`,
        });
      }

      this.macPendingDmgFileName = parsed.dmgFileName;
      return this.setSnapshot({
        state: 'available',
        availableVersion: parsed.version,
        progressPercent: null,
        lastCheckedAt: new Date().toISOString(),
        message: `Nova versão ${parsed.version} disponível para download.`,
      });
    } catch (error) {
      return this.setSnapshot({
        state: 'error',
        progressPercent: null,
        lastCheckedAt: new Date().toISOString(),
        message: toFriendlyUpdateErrorMessage(error),
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async downloadUpdate(): Promise<UpdateStatusSnapshot> {
    if (!this.isPackaged) {
      return this.getStatus();
    }

    if (this.snapshot.state !== 'available' && this.snapshot.state !== 'error') {
      return this.getStatus();
    }

    if (this.platform === 'darwin') {
      return this.downloadUpdateMac();
    }

    this.setSnapshot({
      state: 'downloading',
      progressPercent: 0,
      message: 'Iniciando download da atualização...',
    });

    try {
      const updater = await this.ensureElectronUpdater();
      await updater.downloadUpdate();
      return this.getStatus();
    } catch (error) {
      return this.setSnapshot({
        state: 'error',
        progressPercent: null,
        message: toFriendlyUpdateErrorMessage(error),
      });
    }
  }

  private async downloadUpdateMac(): Promise<UpdateStatusSnapshot> {
    if (!this.macPendingDmgFileName) {
      return this.setSnapshot({
        state: 'error',
        progressPercent: null,
        message: 'Verifique novamente se há uma versão disponível antes de iniciar o download.',
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.downloadTimeoutMs);
    const dmgFileName = this.macPendingDmgFileName;
    const finalPath = path.join(this.downloadsDir, dmgFileName);
    const partPath = `${finalPath}.part`;

    this.setSnapshot({
      state: 'downloading',
      progressPercent: 0,
      downloadedFilePath: null,
      message: 'Baixando instalador para a pasta Downloads...',
    });

    try {
      await fs.promises.mkdir(this.downloadsDir, { recursive: true });
      const downloadUrl = `${GITHUB_RELEASES_BASE_URL}/${encodeURIComponent(dmgFileName)}`;
      const response = await this.fetchImpl(downloadUrl, { signal: controller.signal });

      if (!response.ok || !response.body) {
        throw new Error('Falha ao baixar arquivo de instalação');
      }

      const contentLengthHeader = response.headers.get('content-length');
      const totalBytes = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : 0;
      let receivedBytes = 0;
      let lastReportedPercent = 0;

      const writeStream = fs.createWriteStream(partPath);
      const reader = response.body.getReader();

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value || value.byteLength === 0) continue;

          receivedBytes += value.byteLength;
          await new Promise<void>((resolve, reject) => {
            writeStream.write(value, (err) => {
              if (err) reject(err);
              else resolve();
            });
          });

          if (totalBytes > 0) {
            const pct = Math.max(0, Math.min(99, Math.round((receivedBytes / totalBytes) * 100)));
            if (pct !== lastReportedPercent) {
              lastReportedPercent = pct;
              this.setSnapshot({
                state: 'downloading',
                progressPercent: pct,
                message: `Baixando instalador (${pct}%)...`,
              });
            }
          }
        }

        await new Promise<void>((resolve, reject) => {
          writeStream.end((err?: Error | null) => {
            if (err) reject(err);
            else resolve();
          });
        });
      } catch (streamError) {
        writeStream.destroy();
        await fs.promises.rm(partPath, { force: true }).catch(() => undefined);
        throw streamError;
      }

      await fs.promises.rename(partPath, finalPath);

      const availableVersion = this.snapshot.availableVersion ?? this.currentVersion;
      const message = this.snapshot.runningFromReadOnlyVolume
        ? `Instalador da versão ${availableVersion} salvo em Downloads. Mova o South para Aplicativos antes de atualizar.`
        : `Instalador da versão ${availableVersion} salvo em Downloads. Clique para abrir e concluir a atualização.`;

      return this.setSnapshot({
        state: 'downloaded',
        progressPercent: 100,
        downloadedFilePath: finalPath,
        message,
      });
    } catch (error) {
      await fs.promises.rm(partPath, { force: true }).catch(() => undefined);
      return this.setSnapshot({
        state: 'error',
        progressPercent: null,
        downloadedFilePath: null,
        message: toFriendlyUpdateErrorMessage(error),
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async installUpdate(): Promise<UpdateStatusSnapshot> {
    if (!this.isPackaged || this.snapshot.state !== 'downloaded') {
      return this.getStatus();
    }

    if (this.platform === 'darwin') {
      const filePath = this.snapshot.downloadedFilePath;
      if (!filePath) {
        return this.getStatus();
      }

      if (this.snapshot.runningFromReadOnlyVolume) {
        this.showItemInFolder?.(filePath);
        return this.setSnapshot({
          message:
            'O aplicativo está rodando direto da imagem de instalação. Mova o South para a pasta Aplicativos e abra o novo instalador em Downloads.',
        });
      }

      try {
        await this.removeQuarantine(filePath);
      } catch {
        // Não bloqueia a abertura do instalador caso o atributo não exista
      }

      if (this.openPath) {
        const openError = await this.openPath(filePath);
        if (openError) {
          this.showItemInFolder?.(filePath);
        }
      } else {
        this.showItemInFolder?.(filePath);
      }

      return this.setSnapshot({
        message:
          'Instalador aberto. Arraste a nova versão do South para a pasta Aplicativos para concluir.',
      });
    }

    this.setSnapshot({
      state: 'installing',
      message: 'Reiniciando o aplicativo para concluir a atualização...',
    });

    const updater = await this.ensureElectronUpdater();
    updater.quitAndInstall(false, true);
    return this.getStatus();
  }
}
