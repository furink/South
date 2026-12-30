import fs from 'fs';
import os from 'os';
import path from 'path';
import type { ImportSourceKind } from '../../../shared/database';

export interface DetectedLocalSource {
  source: ImportSourceKind;
  path: string;
}

export interface LocalDetectorResult {
  sources: DetectedLocalSource[];
  warnings: string[];
}

export interface LocalDetectorOptions {
  platform?: NodeJS.Platform;
  homeDir?: string;
  env?: NodeJS.ProcessEnv;
  existsSync?: (targetPath: string) => boolean;
  readdirSync?: (dirPath: string) => string[];
}

function getPathModule(platform: NodeJS.Platform): path.PlatformPath {
  return platform === 'win32' ? path.win32 : path.posix;
}

function safeListDir(
  dirPath: string,
  existsSync: (targetPath: string) => boolean,
  readdirSync: (dirPath: string) => string[],
): string[] {
  try {
    if (!existsSync(dirPath)) return [];
    return readdirSync(dirPath);
  } catch {
    return [];
  }
}

function detectDbeaverFiles(
  platform: NodeJS.Platform,
  homeDir: string,
  env: NodeJS.ProcessEnv,
  existsSync: (targetPath: string) => boolean,
  readdirSync: (dirPath: string) => string[],
): string[] {
  const p = getPathModule(platform);
  const roots: string[] = [];

  if (platform === 'win32') {
    const appData = env.APPDATA || p.join(homeDir, 'AppData', 'Roaming');
    roots.push(p.join(appData, 'DBeaverData'));
  } else if (platform === 'darwin') {
    roots.push(p.join(homeDir, 'Library', 'DBeaverData'));
  } else {
    const xdgData = env.XDG_DATA_HOME || p.join(homeDir, '.local', 'share');
    roots.push(p.join(xdgData, 'DBeaverData'));
  }

  const found: string[] = [];
  for (const root of roots) {
    const defaultFile = p.join(root, 'workspace6', 'General', '.dbeaver', 'data-sources.json');
    if (existsSync(defaultFile)) {
      found.push(defaultFile);
      continue;
    }

    const workspaceDir = p.join(root, 'workspace6');
    const entries = safeListDir(workspaceDir, existsSync, readdirSync);
    for (const entry of entries) {
      const candidate = p.join(workspaceDir, entry, '.dbeaver', 'data-sources.json');
      if (existsSync(candidate)) {
        found.push(candidate);
      }
    }
  }

  return found;
}

function detectPgAdminFiles(
  platform: NodeJS.Platform,
  homeDir: string,
  env: NodeJS.ProcessEnv,
  existsSync: (targetPath: string) => boolean,
): { files: string[]; warnings: string[] } {
  const p = getPathModule(platform);
  const dirs: string[] = [];

  if (platform === 'win32') {
    const appData = env.APPDATA || p.join(homeDir, 'AppData', 'Roaming');
    dirs.push(p.join(appData, 'pgAdmin'));
  } else if (platform === 'darwin') {
    dirs.push(p.join(homeDir, '.pgadmin'));
  } else {
    dirs.push(p.join(homeDir, '.pgadmin'));
  }

  const files: string[] = [];
  const warnings: string[] = [];

  for (const dir of dirs) {
    const serversJson = p.join(dir, 'servers.json');
    const sqliteDb = p.join(dir, 'pgadmin4.db');

    if (existsSync(serversJson)) {
      files.push(serversJson);
    } else if (existsSync(sqliteDb)) {
      warnings.push(
        'O pgAdmin foi encontrado apenas com o banco interno (pgadmin4.db). Exporte as conexões em formato JSON (servers.json) pelo menu Tools → Import/Export Servers para importá-las.',
      );
    }
  }

  return { files, warnings };
}

function detectMySqlWorkbenchFiles(
  platform: NodeJS.Platform,
  homeDir: string,
  env: NodeJS.ProcessEnv,
  existsSync: (targetPath: string) => boolean,
): string[] {
  const p = getPathModule(platform);
  const candidates: string[] = [];

  if (platform === 'win32') {
    const appData = env.APPDATA || p.join(homeDir, 'AppData', 'Roaming');
    candidates.push(p.join(appData, 'MySQL', 'Workbench', 'connections.xml'));
  } else if (platform === 'darwin') {
    candidates.push(
      p.join(homeDir, 'Library', 'Application Support', 'MySQL', 'Workbench', 'connections.xml'),
    );
  } else {
    candidates.push(p.join(homeDir, '.mysql', 'workbench', 'connections.xml'));
  }

  return candidates.filter((filePath) => existsSync(filePath));
}

function detectDataGripFiles(
  platform: NodeJS.Platform,
  homeDir: string,
  env: NodeJS.ProcessEnv,
  existsSync: (targetPath: string) => boolean,
  readdirSync: (dirPath: string) => string[],
): string[] {
  const p = getPathModule(platform);
  const roots: string[] = [];

  if (platform === 'win32') {
    const appData = env.APPDATA || p.join(homeDir, 'AppData', 'Roaming');
    roots.push(p.join(appData, 'JetBrains'));
  } else if (platform === 'darwin') {
    roots.push(p.join(homeDir, 'Library', 'Application Support', 'JetBrains'));
  } else {
    const xdgConfig = env.XDG_CONFIG_HOME || p.join(homeDir, '.config');
    roots.push(p.join(xdgConfig, 'JetBrains'));
  }

  const found: string[] = [];
  for (const root of roots) {
    const entries = safeListDir(root, existsSync, readdirSync);
    for (const entry of entries) {
      const candidate = p.join(root, entry, 'options', 'dataSources.xml');
      if (existsSync(candidate)) {
        found.push(candidate);
      }
      const rootCandidate = p.join(root, entry, 'dataSources.xml');
      if (existsSync(rootCandidate)) {
        found.push(rootCandidate);
      }
    }
  }

  return found;
}

/**
 * Detecta arquivos padrão de configuração de clientes SGBD instalados localmente.
 * Por segurança, nunca procura nem referencia `credentials-config.json` do DBeaver.
 */
export function detectLocalClientSources(options: LocalDetectorOptions = {}): LocalDetectorResult {
  const platform = options.platform ?? process.platform;
  const homeDir = options.homeDir ?? os.homedir();
  const env = options.env ?? process.env;
  const existsSync = options.existsSync ?? ((targetPath: string) => fs.existsSync(targetPath));
  const readdirSync = options.readdirSync ?? ((dirPath: string) => fs.readdirSync(dirPath));

  const sources: DetectedLocalSource[] = [];
  const seen = new Set<string>();
  const addSource = (source: ImportSourceKind, targetPath: string): void => {
    const key = `${source}:${targetPath}`;
    if (seen.has(key)) return;
    seen.add(key);
    sources.push({ source, path: targetPath });
  };

  for (const dbeaverPath of detectDbeaverFiles(platform, homeDir, env, existsSync, readdirSync)) {
    addSource('dbeaver', dbeaverPath);
  }

  const pgAdminResult = detectPgAdminFiles(platform, homeDir, env, existsSync);
  for (const pgAdminPath of pgAdminResult.files) {
    addSource('pgadmin', pgAdminPath);
  }

  for (const dataGripPath of detectDataGripFiles(platform, homeDir, env, existsSync, readdirSync)) {
    addSource('datagrip', dataGripPath);
  }

  for (const wbPath of detectMySqlWorkbenchFiles(platform, homeDir, env, existsSync)) {
    addSource('mysql-workbench', wbPath);
  }

  return {
    sources,
    warnings: pgAdminResult.warnings,
  };
}
