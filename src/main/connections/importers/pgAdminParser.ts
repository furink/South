import crypto from 'crypto';
import { inferConnectionEnvironment } from '../../../shared/connectionStringParser';
import {
  DEFAULT_PORTS,
  type ImportScanResult,
  type ImportedConnectionCandidate,
  type SshConfig,
  type SslConfig,
} from '../../../shared/database';

interface PgAdminServerEntry {
  Name?: unknown;
  Group?: unknown;
  Host?: unknown;
  Port?: unknown;
  MaintenanceDB?: unknown;
  Username?: unknown;
  SSLMode?: unknown;
  ConnectionParameters?: Record<string, unknown>;
  UseSSHTunnel?: unknown;
  TunnelHost?: unknown;
  TunnelPort?: unknown;
  TunnelUsername?: unknown;
  TunnelAuthentication?: unknown;
  TunnelIdentityFile?: unknown;
}

interface PgAdminServersFile {
  Servers?: Record<string, PgAdminServerEntry>;
}

function asNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parsePort(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 65535) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Number.parseInt(value.trim(), 10);
    if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
      return parsed;
    }
  }
  return fallback;
}

function parsePgAdminSsl(entry: PgAdminServerEntry): SslConfig {
  const paramSslMode = asNonEmptyString(entry.ConnectionParameters?.sslmode);
  const sslMode = (asNonEmptyString(entry.SSLMode) ?? paramSslMode ?? '').toLowerCase();

  if (!sslMode || sslMode === 'disable' || sslMode === 'allow') {
    return { enabled: false, rejectUnauthorized: true };
  }

  if (sslMode === 'verify-ca' || sslMode === 'verify-full') {
    return { enabled: true, rejectUnauthorized: true };
  }

  if (sslMode === 'require' || sslMode === 'prefer') {
    return { enabled: true, rejectUnauthorized: false };
  }

  return { enabled: false, rejectUnauthorized: true };
}

function isTruthyFlag(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === '1' || normalized === 'true' || normalized === 'yes';
  }
  return false;
}

function parsePgAdminSsh(entry: PgAdminServerEntry): SshConfig {
  const disabled: SshConfig = {
    enabled: false,
    host: '',
    port: 22,
    username: '',
    authMethod: 'password',
  };

  if (!isTruthyFlag(entry.UseSSHTunnel)) {
    return disabled;
  }

  const host = asNonEmptyString(entry.TunnelHost) ?? '';
  const username = asNonEmptyString(entry.TunnelUsername) ?? '';
  if (!host || !username) {
    return disabled;
  }

  const port = parsePort(entry.TunnelPort, 22);
  const identityFile = asNonEmptyString(entry.TunnelIdentityFile);
  const usesPrivateKey = Boolean(identityFile) || entry.TunnelAuthentication === 1;

  return {
    enabled: true,
    host,
    port,
    username,
    authMethod: usesPrivateKey ? 'privateKey' : 'password',
    ...(usesPrivateKey && identityFile ? { privateKeyPath: identityFile } : {}),
  };
}

/**
 * Faz o parse puro do arquivo `servers.json` exportado pelo pgAdmin 4.
 * Não utiliza dependência SQLite.
 */
export function parsePgAdminServers(content: string, sourcePath?: string): ImportScanResult {
  const candidates: ImportedConnectionCandidate[] = [];
  const warnings: string[] = [];

  let parsed: PgAdminServersFile;
  try {
    const raw: unknown = JSON.parse(content.replace(/^\uFEFF/, ''));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return {
        candidates,
        unsupported: [],
        scannedSources: sourcePath ? [sourcePath] : ['pgAdmin'],
        warnings: ['O arquivo do pgAdmin não possui uma estrutura JSON válida.'],
      };
    }
    parsed = raw as PgAdminServersFile;
  } catch {
    return {
      candidates,
      unsupported: [],
      scannedSources: sourcePath ? [sourcePath] : ['pgAdmin'],
      warnings: ['Não foi possível interpretar o JSON do arquivo de servidores do pgAdmin.'],
    };
  }

  const serversMap = parsed.Servers;
  if (!serversMap || typeof serversMap !== 'object') {
    return {
      candidates,
      unsupported: [],
      scannedSources: sourcePath ? [sourcePath] : ['pgAdmin'],
      warnings: ['Nenhum servidor encontrado no arquivo do pgAdmin.'],
    };
  }

  for (const [serverKey, entry] of Object.entries(serversMap)) {
    if (!entry || typeof entry !== 'object') continue;

    const host = asNonEmptyString(entry.Host) ?? '';
    const name = asNonEmptyString(entry.Name) ?? `Servidor ${serverKey}`;

    if (!host) {
      warnings.push(`Servidor pgAdmin "${name}" ignorado por não informar o endereço do servidor.`);
      continue;
    }

    const port = parsePort(entry.Port, DEFAULT_PORTS.postgresql);
    const database = asNonEmptyString(entry.MaintenanceDB) ?? 'postgres';
    const username = asNonEmptyString(entry.Username) ?? '';
    const group = asNonEmptyString(entry.Group);
    const ssl = parsePgAdminSsl(entry);
    const ssh = parsePgAdminSsh(entry);
    const inferred = inferConnectionEnvironment({ name, group, host, database });

    candidates.push({
      candidateId: `pgadmin:${crypto.randomUUID()}`,
      source: 'pgadmin',
      sourceLabel: 'pgAdmin',
      ...(sourcePath ? { sourcePath } : {}),
      name,
      engine: 'postgresql',
      environment: inferred.environment,
      ...(inferred.destructivePolicy ? { destructivePolicy: inferred.destructivePolicy } : {}),
      ...(group ? { group } : {}),
      host,
      port,
      database,
      username,
      ssl,
      ssh,
    });
  }

  return {
    candidates,
    unsupported: [],
    scannedSources: sourcePath ? [sourcePath] : ['pgAdmin'],
    warnings,
  };
}
