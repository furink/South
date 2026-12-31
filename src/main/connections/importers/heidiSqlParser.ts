import crypto from 'crypto';
import { inferConnectionEnvironment } from '../../../shared/connectionStringParser';
import {
  DEFAULT_PORTS,
  type ImportScanResult,
  type ImportUnsupportedSummary,
  type ImportedConnectionCandidate,
  type SshConfig,
  type SslConfig,
} from '../../../shared/database';
import type { DatabaseEngine } from '../../../shared/ipc';

interface HeidiSessionBucket {
  name: string;
  group?: string;
  values: Map<string, string>;
}

const HEIDI_DELIMITER = '<|||>';

function mapHeidiNetType(rawNetType: string | undefined): {
  engine: DatabaseEngine | null;
  engineName: string;
} {
  if (rawNetType === undefined || rawNetType.trim() === '') {
    return { engine: 'mysql', engineName: 'MySQL' };
  }
  const code = Number.parseInt(rawNetType.trim(), 10);
  if (code >= 0 && code <= 4) {
    return { engine: 'mysql', engineName: 'MySQL' };
  }
  if (code >= 5 && code <= 7) {
    return { engine: 'mssql', engineName: 'SQL Server' };
  }
  if (code >= 8 && code <= 10) {
    return { engine: 'postgresql', engineName: 'PostgreSQL' };
  }
  if (code === 11 || code === 12) {
    return { engine: null, engineName: 'SQLite' };
  }
  if (code === 13 || code === 14) {
    return { engine: null, engineName: 'Redshift' };
  }
  return { engine: null, engineName: `HeidiSQL NetType ${Number.isNaN(code) ? rawNetType : code}` };
}

function parsePort(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) {
    return fallback;
  }
  return parsed;
}

function isHeidiTruthy(raw: string | undefined): boolean {
  if (!raw) return false;
  const normalized = raw.trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes';
}

function parseHeidiSsl(values: Map<string, string>): SslConfig {
  const enabled = isHeidiTruthy(values.get('ssl_active'));
  return {
    enabled,
    rejectUnauthorized: false,
  };
}

function parseHeidiSsh(values: Map<string, string>): SshConfig {
  const disabled: SshConfig = {
    enabled: false,
    host: '',
    port: 22,
    username: '',
    authMethod: 'password',
  };

  const tunnelHost = (values.get('sshtunnelhost') ?? '').trim();
  const tunnelUser = (values.get('sshtunneluser') ?? '').trim();
  const tunnelActive =
    isHeidiTruthy(values.get('sshtunnel')) ||
    isHeidiTruthy(values.get('sshtunnelactive')) ||
    Boolean(tunnelHost && values.get('sshtunnel') === undefined && values.get('sshtunnelactive') === undefined);

  if (!tunnelActive || !tunnelHost || !tunnelUser) {
    return disabled;
  }

  const tunnelPort = parsePort(values.get('sshtunnelport'), 22);
  const privateKeyPath = (values.get('sshtunnelprivatekey') ?? '').trim();
  const usesKey = privateKeyPath.length > 0;

  return {
    enabled: true,
    host: tunnelHost,
    port: tunnelPort,
    username: tunnelUser,
    authMethod: usesKey ? 'privateKey' : 'password',
    ...(usesKey ? { privateKeyPath } : {}),
  };
}

/**
 * Faz o parse puro do arquivo `.txt` exportado pelo HeidiSQL.
 * Formato esperado: `Servers\<pasta opcional>\<nome>\<chave><|||><tipo><|||><valor>`.
 * Por política do projeto, nunca acessa o Registro do Windows nem executa `reg.exe`.
 */
export function parseHeidiSqlExport(content: string, sourcePath?: string): ImportScanResult {
  const candidates: ImportedConnectionCandidate[] = [];
  const unsupportedCounts = new Map<string, number>();
  const warnings: string[] = [];
  const sessions = new Map<string, HeidiSessionBucket>();

  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || !line.includes(HEIDI_DELIMITER)) continue;

    const parts = line.split(HEIDI_DELIMITER);
    if (parts.length < 3) continue;

    const fullPath = parts[0].trim();
    const value = parts.slice(2).join(HEIDI_DELIMITER).trim();

    const segments = fullPath.split('\\').filter(Boolean);
    if (segments.length < 3) continue;

    const rootIdx = segments.findIndex((seg) => seg.toLowerCase() === 'servers');
    if (rootIdx === -1) continue;

    const afterRoot = segments.slice(rootIdx + 1);
    if (afterRoot.length < 2) continue;

    const key = afterRoot[afterRoot.length - 1];
    const name = afterRoot[afterRoot.length - 2];
    const folderSegments = afterRoot.slice(0, afterRoot.length - 2);
    const group = folderSegments.length > 0 ? folderSegments.join(' / ') : undefined;

    const bucketKey = `${group ?? ''}::${name}`;
    let bucket = sessions.get(bucketKey);
    if (!bucket) {
      bucket = { name, group, values: new Map<string, string>() };
      sessions.set(bucketKey, bucket);
    }

    bucket.values.set(key.toLowerCase(), value);
  }

  for (const bucket of sessions.values()) {
    const isFolder = isHeidiTruthy(bucket.values.get('folder'));
    if (isFolder) continue;

    const host = (bucket.values.get('host') ?? '').trim();
    if (!host) continue;

    const netType = bucket.values.get('nettype');
    const mapped = mapHeidiNetType(netType);

    if (!mapped.engine) {
      unsupportedCounts.set(mapped.engineName, (unsupportedCounts.get(mapped.engineName) ?? 0) + 1);
      continue;
    }

    const port = parsePort(bucket.values.get('port'), DEFAULT_PORTS[mapped.engine]);
    const rawDatabases = (bucket.values.get('databases') ?? '').trim();
    const database = rawDatabases ? rawDatabases.split(';').map((d) => d.trim()).find(Boolean) ?? '' : '';
    const username = (bucket.values.get('user') ?? '').trim();
    const ssl = parseHeidiSsl(bucket.values);
    const ssh = parseHeidiSsh(bucket.values);
    const inferred = inferConnectionEnvironment({
      name: bucket.name,
      group: bucket.group,
      host,
      database,
    });

    candidates.push({
      candidateId: `heidisql:${crypto.randomUUID()}`,
      source: 'heidisql',
      sourceLabel: 'HeidiSQL',
      ...(sourcePath ? { sourcePath } : {}),
      name: bucket.name,
      engine: mapped.engine,
      environment: inferred.environment,
      ...(inferred.destructivePolicy ? { destructivePolicy: inferred.destructivePolicy } : {}),
      ...(bucket.group ? { group: bucket.group } : {}),
      host,
      port,
      database,
      username,
      ssl,
      ssh,
    });
  }

  if (candidates.length === 0 && unsupportedCounts.size === 0) {
    warnings.push('Nenhuma sessão válida do HeidiSQL foi encontrada no arquivo informado.');
  }

  const unsupported: ImportUnsupportedSummary[] = Array.from(unsupportedCounts.entries()).map(
    ([engineName, count]) => ({
      engineName,
      count,
      source: 'heidisql',
    }),
  );

  return {
    candidates,
    unsupported,
    scannedSources: sourcePath ? [sourcePath] : ['HeidiSQL'],
    warnings,
  };
}
