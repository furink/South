import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { parseMultipleConnectionStrings } from '../../../shared/connectionStringParser';
import type {
  ConnectionSavePayload,
  ImportCommitItem,
  ImportCommitResult,
  ImportScanResult,
  ImportSourceKind,
  ImportUnsupportedSummary,
  ImportedConnectionCandidate,
  TcpProbeResult,
  TcpProbeTarget,
} from '../../../shared/database';
import type { ConnectionManager } from '../connectionManager';
import { parseDataGripXml } from './dataGripParser';
import { parseDbeaverDataSources } from './dbeaverParser';
import { parseDockerCompose } from './dockerComposeParser';
import { parseEnvFile } from './envParser';
import { parseHeidiSqlExport } from './heidiSqlParser';
import { detectLocalClientSources, type LocalDetectorOptions } from './localDetector';
import { parseMySqlWorkbenchXml } from './mysqlWorkbenchParser';
import { parsePgAdminServers } from './pgAdminParser';
import { probeTcpTargets } from './tcpProbe';

const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  '.git',
  'dist',
  'dist-electron',
  'release',
  'build',
  'coverage',
]);

const MAX_DIRECTORY_DEPTH = 6;
const MAX_SCANNED_FILES = 60;

function mergeScanResults(results: ImportScanResult[], extraWarnings: string[] = []): ImportScanResult {
  const candidates: ImportedConnectionCandidate[] = [];
  const scannedSourcesSet = new Set<string>();
  const warnings: string[] = [...extraWarnings];
  const unsupportedMap = new Map<string, ImportUnsupportedSummary>();

  for (const res of results) {
    candidates.push(...res.candidates);
    for (const src of res.scannedSources) {
      scannedSourcesSet.add(src);
    }
    warnings.push(...res.warnings);
    for (const item of res.unsupported) {
      const key = `${item.source}:${item.engineName.toLowerCase()}`;
      const existing = unsupportedMap.get(key);
      if (existing) {
        existing.count += item.count;
      } else {
        unsupportedMap.set(key, { ...item });
      }
    }
  }

  return {
    candidates,
    unsupported: Array.from(unsupportedMap.values()),
    scannedSources: Array.from(scannedSourcesSet),
    warnings,
  };
}

function classifyFileName(filePath: string): ImportSourceKind | null {
  const base = path.basename(filePath).toLowerCase();

  if (base === 'data-sources.json') return 'dbeaver';
  if (base === 'connections.xml') return 'mysql-workbench';
  if (base === 'servers.json') return 'pgadmin';
  if (base === 'datasources.xml') return 'datagrip';
  if (base === '.env' || base.startsWith('.env.')) return 'env';
  if (
    /^docker-compose(\.[^.]+)?\.ya?ml$/.test(base) ||
    /^compose(\.[^.]+)?\.ya?ml$/.test(base)
  ) {
    return 'docker-compose';
  }
  if (base.endsWith('.txt')) return 'heidisql';

  return null;
}

function looksLikeHeidiSqlExport(content: string): boolean {
  return content.includes('<|||>') && /servers\\/i.test(content);
}

function detectSourceKindFromContent(content: string, fileName?: string): ImportSourceKind {
  if (fileName) {
    const byName = classifyFileName(fileName);
    if (byName && (byName !== 'heidisql' || looksLikeHeidiSqlExport(content))) {
      return byName;
    }
  }

  const trimmed = content.replace(/^\uFEFF/, '').trim();
  if (looksLikeHeidiSqlExport(trimmed)) return 'heidisql';
  if (trimmed.includes('db.mgmt.Connection') || trimmed.includes('grt_format=')) {
    return 'mysql-workbench';
  }
  if (trimmed.includes('<data-source') || trimmed.includes('<jdbc-url')) return 'datagrip';

  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        if ('connections' in obj) return 'dbeaver';
        if ('Servers' in obj) return 'pgadmin';
      }
    } catch {
      // Fallback para heurísticas textuais abaixo.
    }
  }

  if (/^services\s*:/m.test(trimmed)) return 'docker-compose';
  if (
    /^(export\s+)?(DATABASE_URL|DB_URL|POSTGRES_URL|MYSQL_URL|MARIADB_URL|MSSQL_URL|DB_HOST|PGHOST|MYSQL_HOST)\s*=/m.test(
      trimmed,
    )
  ) {
    return 'env';
  }

  return 'connection-string';
}

function parseConnectionStringsAsScan(content: string, sourcePath?: string): ImportScanResult {
  const parsed = parseMultipleConnectionStrings(content);
  const candidates: ImportedConnectionCandidate[] = parsed.items.map((item) => ({
    candidateId: `connstr:${crypto.randomUUID()}`,
    source: 'connection-string',
    sourceLabel: 'Cadeia de conexão',
    ...(sourcePath ? { sourcePath } : {}),
    name: item.name,
    engine: item.engine,
    environment: item.environment,
    ...(item.destructivePolicy ? { destructivePolicy: item.destructivePolicy } : {}),
    host: item.host,
    port: item.port,
    database: item.database,
    username: item.username,
    ssl: item.ssl,
    ssh: {
      enabled: false,
      host: '',
      port: 22,
      username: '',
      authMethod: 'password',
    },
  }));

  const warnings = parsed.errors.map((err) => `Linha ${err.line}: ${err.message}`);

  return {
    candidates,
    unsupported: [],
    scannedSources: sourcePath ? [sourcePath] : ['Cadeia de conexão'],
    warnings,
  };
}

function dispatchParse(
  kind: ImportSourceKind,
  content: string,
  sourcePath?: string,
): ImportScanResult {
  switch (kind) {
    case 'dbeaver':
      return parseDbeaverDataSources(content, sourcePath);
    case 'mysql-workbench':
      return parseMySqlWorkbenchXml(content, sourcePath);
    case 'pgadmin':
      return parsePgAdminServers(content, sourcePath);
    case 'heidisql':
      return parseHeidiSqlExport(content, sourcePath);
    case 'datagrip':
      return parseDataGripXml(content, sourcePath);
    case 'env':
      return parseEnvFile(content, sourcePath);
    case 'docker-compose':
      return parseDockerCompose(content, sourcePath);
    case 'connection-string':
    default:
      return parseConnectionStringsAsScan(content, sourcePath);
  }
}

function collectCandidateFilesInDirectory(
  rootDir: string,
  collected: string[],
  depth: number,
): void {
  if (depth > MAX_DIRECTORY_DEPTH || collected.length >= MAX_SCANNED_FILES) {
    return;
  }

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(rootDir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (collected.length >= MAX_SCANNED_FILES) break;

    const fullPath = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      if (IGNORED_DIRECTORIES.has(entry.name)) continue;
      collectCandidateFilesInDirectory(fullPath, collected, depth + 1);
      continue;
    }

    if (!entry.isFile()) continue;

    // Nunca ler arquivos de credenciais do DBeaver.
    if (entry.name.toLowerCase() === 'credentials-config.json') continue;

    const kind = classifyFileName(fullPath);
    if (!kind) continue;

    if (kind === 'heidisql') {
      try {
        const sample = fs.readFileSync(fullPath, 'utf8');
        if (!looksLikeHeidiSqlExport(sample)) continue;
      } catch {
        continue;
      }
    }

    collected.push(fullPath);
  }
}

/**
 * Orquestra detecção local, leitura de arquivos/conteúdo, sonda TCP e gravação segura de conexões.
 */
export function detectLocalConnections(options?: LocalDetectorOptions): ImportScanResult {
  const detected = detectLocalClientSources(options);
  const results: ImportScanResult[] = [];
  const warnings: string[] = [...detected.warnings];

  for (const entry of detected.sources) {
    try {
      const content = fs.readFileSync(entry.path, 'utf8');
      results.push(dispatchParse(entry.source, content, entry.path));
    } catch {
      warnings.push(`Não foi possível ler o arquivo detectado: ${path.basename(entry.path)}.`);
    }
  }

  return mergeScanResults(results, warnings);
}

export function parseImportPaths(inputPaths: string[]): ImportScanResult {
  const results: ImportScanResult[] = [];
  const warnings: string[] = [];
  const filesToScan: string[] = [];
  const seenFiles = new Set<string>();

  for (const rawPath of inputPaths) {
    const trimmed = rawPath.trim();
    if (!trimmed) continue;

    let stat: fs.Stats;
    try {
      stat = fs.statSync(trimmed);
    } catch {
      warnings.push(`Caminho inacessível ou inexistente: ${path.basename(trimmed)}.`);
      continue;
    }

    if (stat.isDirectory()) {
      collectCandidateFilesInDirectory(trimmed, filesToScan, 0);
    } else if (stat.isFile()) {
      if (path.basename(trimmed).toLowerCase() === 'credentials-config.json') {
        warnings.push('O arquivo de credenciais do DBeaver é ignorado por segurança.');
        continue;
      }
      filesToScan.push(trimmed);
    }
  }

  for (const filePath of filesToScan) {
    if (seenFiles.has(filePath)) continue;
    seenFiles.add(filePath);

    try {
      const content = fs.readFileSync(filePath, 'utf8');
      const kind = detectSourceKindFromContent(content, path.basename(filePath));
      results.push(dispatchParse(kind, content, filePath));
    } catch {
      warnings.push(`Não foi possível ler o arquivo: ${path.basename(filePath)}.`);
    }
  }

  return mergeScanResults(results, warnings);
}

export function parseImportContent(content: string, fileName?: string): ImportScanResult {
  if (!content.trim()) {
    return {
      candidates: [],
      unsupported: [],
      scannedSources: [],
      warnings: ['Informe um conteúdo válido para análise.'],
    };
  }

  const kind = detectSourceKindFromContent(content, fileName);
  return dispatchParse(kind, content, fileName);
}

export async function probeImportTcp(targets: TcpProbeTarget[]): Promise<TcpProbeResult[]> {
  return probeTcpTargets(targets);
}

export interface ConnectionSaverLike {
  saveConnection(payload: ConnectionSavePayload): unknown;
  listConnections(): ImportCommitResult['connections'];
}

export function commitImportedConnections(
  items: ImportCommitItem[],
  connectionManager: Pick<ConnectionManager, 'saveConnection' | 'listConnections'> | ConnectionSaverLike,
): ImportCommitResult {
  let importedCount = 0;
  let updatedCount = 0;
  const failed: ImportCommitResult['failed'] = [];

  for (const item of items) {
    try {
      if (item.action === 'update') {
        const targetId = item.existingConnectionId ?? item.payload.id;
        if (!targetId) {
          throw new Error('Identificador da conexão existente não informado para atualização.');
        }
        connectionManager.saveConnection({
          ...item.payload,
          id: targetId,
        });
        updatedCount += 1;
      } else {
        const { id: _ignoredId, ...createPayload } = item.payload;
        void _ignoredId;
        connectionManager.saveConnection(createPayload);
        importedCount += 1;
      }
    } catch (error) {
      failed.push({
        candidateId: item.candidateId,
        name: item.payload.name,
        message:
          error instanceof Error
            ? error.message
            : 'Não foi possível salvar a conexão importada.',
      });
    }
  }

  return {
    importedCount,
    updatedCount,
    failed,
    connections: connectionManager.listConnections(),
  };
}
