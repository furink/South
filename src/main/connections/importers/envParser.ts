import crypto from 'crypto';
import { inferConnectionEnvironment, parseConnectionString } from '../../../shared/connectionStringParser';
import {
  DEFAULT_PORTS,
  type ImportScanResult,
  type ImportUnsupportedSummary,
  type ImportedConnectionCandidate,
  type SshConfig,
  type SslConfig,
} from '../../../shared/database';
import type { DatabaseEngine } from '../../../shared/ipc';

const DISABLED_SSH: SshConfig = {
  enabled: false,
  host: '',
  port: 22,
  username: '',
  authMethod: 'password',
};

const URL_ENV_KEYS = [
  'DATABASE_URL',
  'DB_URL',
  'POSTGRES_URL',
  'POSTGRESQL_URL',
  'MYSQL_URL',
  'MARIADB_URL',
  'MSSQL_URL',
] as const;

function stripQuotesAndComment(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('"') || trimmed.startsWith("'")) {
    const quote = trimmed[0];
    let escaped = false;
    for (let i = 1; i < trimmed.length; i += 1) {
      const ch = trimmed[i];
      if (ch === '\\' && quote === '"' && !escaped) {
        escaped = true;
        continue;
      }
      if (ch === quote && !escaped) {
        return trimmed.slice(1, i);
      }
      escaped = false;
    }
    return trimmed.slice(1);
  }

  const hashIdx = trimmed.indexOf('#');
  if (hashIdx >= 0) {
    return trimmed.slice(0, hashIdx).trim();
  }
  return trimmed;
}

function parseEnvEntries(content: string): Map<string, string> {
  const map = new Map<string, string>();
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const withoutExport = trimmed.startsWith('export ')
      ? trimmed.slice('export '.length).trim()
      : trimmed;

    const eqIdx = withoutExport.indexOf('=');
    if (eqIdx <= 0) continue;

    const key = withoutExport.slice(0, eqIdx).trim().toUpperCase();
    if (!/^[A-Z0-9_]+$/.test(key)) continue;

    const value = stripQuotesAndComment(withoutExport.slice(eqIdx + 1));
    map.set(key, value);
  }

  return map;
}

function parsePort(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) {
    return fallback;
  }
  return parsed;
}

function resolveDbEngine(driverRaw: string | undefined, portRaw: string | undefined): {
  engine: DatabaseEngine | null;
  engineName?: string;
} {
  const driver = (driverRaw ?? '').trim().toLowerCase();
  if (driver) {
    if (driver === 'pgsql' || driver === 'postgres' || driver === 'postgresql' || driver === 'pg') {
      return { engine: 'postgresql' };
    }
    if (driver === 'mysql' || driver === 'mysql2' || driver === 'mariadb') {
      return { engine: 'mysql' };
    }
    if (driver === 'sqlsrv' || driver === 'mssql' || driver === 'sqlserver') {
      return { engine: 'mssql' };
    }
    return { engine: null, engineName: driverRaw };
  }

  const parsedPort = portRaw ? Number.parseInt(portRaw.trim(), 10) : Number.NaN;
  if (parsedPort === DEFAULT_PORTS.postgresql) return { engine: 'postgresql' };
  if (parsedPort === DEFAULT_PORTS.mysql) return { engine: 'mysql' };
  if (parsedPort === DEFAULT_PORTS.mssql) return { engine: 'mssql' };

  return { engine: 'postgresql' };
}

function resolveSslFromMode(rawMode: string | undefined): SslConfig {
  const mode = (rawMode ?? '').trim().toLowerCase();
  if (!mode || mode === 'disable' || mode === 'false' || mode === '0' || mode === 'none') {
    return { enabled: false, rejectUnauthorized: true };
  }
  if (mode === 'verify-ca' || mode === 'verify-full') {
    return { enabled: true, rejectUnauthorized: true };
  }
  return { enabled: true, rejectUnauthorized: false };
}

/**
 * Faz o parse puro de arquivos `.env` / `.env.*` sem dependências externas.
 * Por segurança, senhas nunca são incluídas nos candidatos retornados.
 */
export function parseEnvFile(content: string, sourcePath?: string): ImportScanResult {
  const env = parseEnvEntries(content);
  const candidates: ImportedConnectionCandidate[] = [];
  const unsupportedCounts = new Map<string, number>();
  const warnings: string[] = [];
  const seenSignatures = new Set<string>();

  const pushCandidate = (candidate: Omit<ImportedConnectionCandidate, 'candidateId' | 'source' | 'sourceLabel' | 'sourcePath'>): void => {
    const signature = `${candidate.engine}|${candidate.host}|${candidate.port}|${candidate.database}|${candidate.username}`;
    if (seenSignatures.has(signature)) return;
    seenSignatures.add(signature);

    candidates.push({
      candidateId: `env:${crypto.randomUUID()}`,
      source: 'env',
      sourceLabel: 'Arquivo .env',
      ...(sourcePath ? { sourcePath } : {}),
      ...candidate,
    });
  };

  for (const key of URL_ENV_KEYS) {
    const rawUrl = env.get(key);
    if (!rawUrl) continue;

    const parsed = parseConnectionString(rawUrl);
    if (!parsed.ok) {
      warnings.push(`Não foi possível interpretar a variável ${key}: ${parsed.error}`);
      continue;
    }

    const name = `${key} (${parsed.value.database || parsed.value.host})`;
    const inferred = inferConnectionEnvironment({
      name,
      host: parsed.value.host,
      database: parsed.value.database,
    });

    pushCandidate({
      name,
      engine: parsed.value.engine,
      environment: inferred.environment,
      ...(inferred.destructivePolicy ? { destructivePolicy: inferred.destructivePolicy } : {}),
      host: parsed.value.host,
      port: parsed.value.port,
      database: parsed.value.database,
      username: parsed.value.username,
      ssl: parsed.value.ssl,
      ssh: { ...DISABLED_SSH },
    });
  }

  const dbHost = env.get('DB_HOST');
  if (dbHost) {
    const driverRaw = env.get('DB_CONNECTION') ?? env.get('DB_DRIVER');
    const portRaw = env.get('DB_PORT');
    const resolved = resolveDbEngine(driverRaw, portRaw);

    if (!resolved.engine) {
      const label = resolved.engineName ?? 'Desconhecido';
      unsupportedCounts.set(label, (unsupportedCounts.get(label) ?? 0) + 1);
    } else {
      const port = parsePort(portRaw, DEFAULT_PORTS[resolved.engine]);
      const database = env.get('DB_DATABASE') ?? '';
      const username = env.get('DB_USERNAME') ?? env.get('DB_USER') ?? '';
      const ssl = resolveSslFromMode(env.get('DB_SSLMODE') ?? env.get('DB_SSL'));
      const name = database ? `${database} (${dbHost})` : `DB_HOST (${dbHost})`;
      const inferred = inferConnectionEnvironment({ name, host: dbHost, database });

      pushCandidate({
        name,
        engine: resolved.engine,
        environment: inferred.environment,
        ...(inferred.destructivePolicy ? { destructivePolicy: inferred.destructivePolicy } : {}),
        host: dbHost,
        port,
        database,
        username,
        ssl,
        ssh: { ...DISABLED_SSH },
      });
    }
  }

  const pgHost = env.get('PGHOST');
  if (pgHost) {
    const port = parsePort(env.get('PGPORT'), DEFAULT_PORTS.postgresql);
    const database = env.get('PGDATABASE') ?? '';
    const username = env.get('PGUSER') ?? '';
    const ssl = resolveSslFromMode(env.get('PGSSLMODE'));
    const name = database ? `${database} (${pgHost})` : `PostgreSQL (${pgHost})`;
    const inferred = inferConnectionEnvironment({ name, host: pgHost, database });

    pushCandidate({
      name,
      engine: 'postgresql',
      environment: inferred.environment,
      ...(inferred.destructivePolicy ? { destructivePolicy: inferred.destructivePolicy } : {}),
      host: pgHost,
      port,
      database,
      username,
      ssl,
      ssh: { ...DISABLED_SSH },
    });
  }

  const mysqlHost = env.get('MYSQL_HOST');
  if (mysqlHost) {
    const port = parsePort(env.get('MYSQL_PORT'), DEFAULT_PORTS.mysql);
    const database = env.get('MYSQL_DATABASE') ?? '';
    const username = env.get('MYSQL_USER') ?? '';
    const name = database ? `${database} (${mysqlHost})` : `MySQL (${mysqlHost})`;
    const inferred = inferConnectionEnvironment({ name, host: mysqlHost, database });

    pushCandidate({
      name,
      engine: 'mysql',
      environment: inferred.environment,
      ...(inferred.destructivePolicy ? { destructivePolicy: inferred.destructivePolicy } : {}),
      host: mysqlHost,
      port,
      database,
      username,
      ssl: { enabled: false, rejectUnauthorized: true },
      ssh: { ...DISABLED_SSH },
    });
  }

  const unsupported: ImportUnsupportedSummary[] = Array.from(unsupportedCounts.entries()).map(
    ([engineName, count]) => ({
      engineName,
      count,
      source: 'env',
    }),
  );

  return {
    candidates,
    unsupported,
    scannedSources: sourcePath ? [sourcePath] : ['Arquivo .env'],
    warnings,
  };
}
