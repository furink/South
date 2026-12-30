import {
  DEFAULT_PORTS,
  type DestructiveActionPolicy,
  type SslConfig,
} from './database';
import type { ConnectionEnvironment, DatabaseEngine } from './ipc';

export interface ConnectionEnvironmentHints {
  name?: string;
  group?: string;
  host?: string;
  database?: string;
}

export interface InferredEnvironmentResult {
  environment: ConnectionEnvironment;
  destructivePolicy?: DestructiveActionPolicy;
}

export interface ParsedConnectionString {
  name: string;
  engine: DatabaseEngine;
  host: string;
  port: number;
  database: string;
  username: string;
  password?: string;
  ssl: SslConfig;
  environment: ConnectionEnvironment;
  destructivePolicy?: DestructiveActionPolicy;
}

export type ParsedConnectionStringResult =
  | { ok: true; value: ParsedConnectionString }
  | { ok: false; error: string };

export interface ParsedMultipleConnectionStringsResult {
  items: ParsedConnectionString[];
  errors: Array<{ line: number; message: string }>;
}

const PRODUCTION_TOKENS = new Set([
  'prod',
  'prd',
  'live',
  'producao',
  'production',
]);

const STAGING_TOKENS = new Set([
  'hml',
  'homol',
  'homolog',
  'homologacao',
  'stg',
  'stage',
  'staging',
  'uat',
  'qa',
]);

function normalizeForTokenMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function extractTokens(hints: ConnectionEnvironmentHints): string[] {
  const combined = [hints.name, hints.group, hints.host, hints.database]
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map(normalizeForTokenMatch)
    .join(' ');

  if (!combined) return [];
  return combined.split(/[^a-z0-9]+/).filter(Boolean);
}

/**
 * Infere o ambiente e a política de proteção destrutiva a partir de pistas nominais.
 */
export function inferConnectionEnvironment(
  hints: ConnectionEnvironmentHints,
): InferredEnvironmentResult {
  const tokens = extractTokens(hints);

  if (tokens.some((token) => PRODUCTION_TOKENS.has(token))) {
    return {
      environment: 'production',
      destructivePolicy: 'strict_confirm',
    };
  }

  if (tokens.some((token) => STAGING_TOKENS.has(token))) {
    return {
      environment: 'staging',
      destructivePolicy: 'confirm',
    };
  }

  return {
    environment: 'development',
  };
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function parseBooleanToken(raw: string | undefined): boolean | undefined {
  if (raw === undefined) return undefined;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes' || normalized === 'on') {
    return true;
  }
  if (normalized === 'false' || normalized === '0' || normalized === 'no' || normalized === 'off') {
    return false;
  }
  return undefined;
}

function parseValidPort(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) {
    return fallback;
  }
  return parsed;
}

function resolveSslFromParams(params: Record<string, string>, engine: DatabaseEngine): SslConfig {
  const sslMode = (params.sslmode ?? params['ssl mode'] ?? '').trim().toLowerCase();
  const sslRaw = params.ssl ?? params.usessl;
  const encryptRaw = params.encrypt;
  const trustCertRaw =
    params.trustservercertificate ?? params['trust server certificate'];
  const rejectUnauthRaw = params.rejectunauthorized;

  let enabled = false;
  let rejectUnauthorized = true;

  if (sslMode) {
    if (sslMode === 'disable' || sslMode === 'none' || sslMode === 'false' || sslMode === '0') {
      enabled = false;
    } else if (
      sslMode === 'require' ||
      sslMode === 'required' ||
      sslMode === 'prefer' ||
      sslMode === 'allow'
    ) {
      enabled = true;
      rejectUnauthorized = false;
    } else if (sslMode === 'verify-ca' || sslMode === 'verify-full' || sslMode === 'verify_full') {
      enabled = true;
      rejectUnauthorized = true;
    }
  } else {
    const sslBool = parseBooleanToken(sslRaw);
    const encryptBool = parseBooleanToken(encryptRaw);
    if (sslBool !== undefined) {
      enabled = sslBool;
    } else if (encryptBool !== undefined) {
      enabled = encryptBool;
    } else if (engine === 'mssql' && trustCertRaw !== undefined) {
      enabled = true;
    }
  }

  const trustCertBool = parseBooleanToken(trustCertRaw);
  if (trustCertBool === true) {
    rejectUnauthorized = false;
  } else if (trustCertBool === false) {
    rejectUnauthorized = true;
  }

  const rejectUnauthBool = parseBooleanToken(rejectUnauthRaw);
  if (rejectUnauthBool !== undefined) {
    rejectUnauthorized = rejectUnauthBool;
  }

  return { enabled, rejectUnauthorized };
}

function buildDefaultConnectionName(engine: DatabaseEngine, host: string, database: string): string {
  const engineLabel =
    engine === 'postgresql' ? 'PostgreSQL' : engine === 'mysql' ? 'MySQL' : 'SQL Server';
  if (database.trim()) {
    return `${database.trim()} (${host})`;
  }
  return `${engineLabel} (${host})`;
}

function normalizeParamsMap(entries: Iterable<[string, string]>): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [k, v] of entries) {
    const key = k.trim().toLowerCase();
    if (key) {
      map[key] = v.trim();
    }
  }
  return map;
}

function stripOuterQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseSqlServerSemicolonUri(raw: string): ParsedConnectionStringResult {
  const withoutScheme = raw.slice('sqlserver://'.length);
  const parts = withoutScheme.split(';');
  const hostPortPart = (parts.shift() ?? '').trim();

  const paramEntries: Array<[string, string]> = [];
  for (const segment of parts) {
    const eqIndex = segment.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = segment.slice(0, eqIndex).trim();
    const value = stripOuterQuotes(segment.slice(eqIndex + 1));
    paramEntries.push([key, value]);
  }
  const params = normalizeParamsMap(paramEntries);

  let host = hostPortPart;
  let port = DEFAULT_PORTS.mssql;
  const colonIdx = hostPortPart.lastIndexOf(':');
  if (colonIdx > 0 && !hostPortPart.includes(']')) {
    host = hostPortPart.slice(0, colonIdx).trim();
    port = parseValidPort(hostPortPart.slice(colonIdx + 1), DEFAULT_PORTS.mssql);
  }

  if (!host) {
    host = params.host ?? params.server ?? '';
  }
  if (!host) {
    return { ok: false, error: 'A cadeia de conexão SQL Server não informa o servidor.' };
  }

  const database = params.databasename ?? params.database ?? params['initial catalog'] ?? '';
  const username = params.user ?? params['user id'] ?? params.uid ?? params.username ?? '';
  const password = params.password ?? params.pwd;
  const ssl = resolveSslFromParams(params, 'mssql');
  const name = buildDefaultConnectionName('mssql', host, database);
  const inferred = inferConnectionEnvironment({ name, host, database });

  return {
    ok: true,
    value: {
      name,
      engine: 'mssql',
      host,
      port,
      database,
      username,
      ...(password !== undefined && password !== '' ? { password } : {}),
      ssl,
      environment: inferred.environment,
      ...(inferred.destructivePolicy ? { destructivePolicy: inferred.destructivePolicy } : {}),
    },
  };
}

function parseUriScheme(raw: string): ParsedConnectionStringResult {
  const lower = raw.toLowerCase();

  if (lower.startsWith('sqlserver://') && raw.includes(';')) {
    return parseSqlServerSemicolonUri(raw);
  }

  let engine: DatabaseEngine | null = null;
  if (lower.startsWith('postgres://') || lower.startsWith('postgresql://')) {
    engine = 'postgresql';
  } else if (
    lower.startsWith('mysql://') ||
    lower.startsWith('mysql2://') ||
    lower.startsWith('mariadb://')
  ) {
    engine = 'mysql';
  } else if (lower.startsWith('mssql://') || lower.startsWith('sqlserver://')) {
    engine = 'mssql';
  }

  if (!engine) {
    return {
      ok: false,
      error:
        'Formato não reconhecido. Use postgres://, mysql://, mariadb://, mssql:// ou Server=...;',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, error: 'A cadeia de conexão informada não é uma URL válida.' };
  }

  const host = parsed.hostname.trim();
  if (!host) {
    return { ok: false, error: 'A cadeia de conexão não informa o endereço do servidor.' };
  }

  const port = parseValidPort(parsed.port, DEFAULT_PORTS[engine]);
  const rawPath = parsed.pathname.replace(/^\/+/, '');
  const params = normalizeParamsMap(parsed.searchParams.entries());
  const database = safeDecodeURIComponent(
    rawPath || params.database || params.databasename || '',
  ).trim();
  const username = safeDecodeURIComponent(
    parsed.username || params.user || params.username || '',
  ).trim();
  const password = parsed.password ? safeDecodeURIComponent(parsed.password) : undefined;
  const ssl = resolveSslFromParams(params, engine);
  const name = buildDefaultConnectionName(engine, host, database);
  const inferred = inferConnectionEnvironment({ name, host, database });

  return {
    ok: true,
    value: {
      name,
      engine,
      host,
      port,
      database,
      username,
      ...(password !== undefined && password !== '' ? { password } : {}),
      ssl,
      environment: inferred.environment,
      ...(inferred.destructivePolicy ? { destructivePolicy: inferred.destructivePolicy } : {}),
    },
  };
}

function parseKeyValueConnectionString(raw: string): ParsedConnectionStringResult {
  const entries: Array<[string, string]> = [];
  for (const segment of raw.split(';')) {
    const trimmed = segment.trim();
    if (!trimmed) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const value = stripOuterQuotes(trimmed.slice(eqIndex + 1));
    entries.push([key, value]);
  }

  const params = normalizeParamsMap(entries);
  const rawServer =
    params.server ?? params['data source'] ?? params.host ?? params.address ?? params.addr ?? '';

  if (!rawServer) {
    return {
      ok: false,
      error:
        'Não foi possível identificar o servidor na cadeia de conexão. Informe Server= ou uma URL postgres:// / mysql://.',
    };
  }

  const serverCleaned = rawServer.replace(/^tcp:/i, '').trim();
  let explicitPortStr = params.port;
  let host = serverCleaned;

  const commaIdx = serverCleaned.lastIndexOf(',');
  if (commaIdx > 0) {
    host = serverCleaned.slice(0, commaIdx).trim();
    explicitPortStr = serverCleaned.slice(commaIdx + 1).trim();
  } else {
    const colonIdx = serverCleaned.lastIndexOf(':');
    if (colonIdx > 0 && !serverCleaned.includes(']')) {
      host = serverCleaned.slice(0, colonIdx).trim();
      explicitPortStr = serverCleaned.slice(colonIdx + 1).trim();
    }
  }

  if (!host) {
    return { ok: false, error: 'Endereço do servidor inválido na cadeia de conexão.' };
  }

  const parsedExplicitPort = explicitPortStr
    ? Number.parseInt(explicitPortStr, 10)
    : Number.NaN;

  let engine: DatabaseEngine = 'mssql';
  if (parsedExplicitPort === DEFAULT_PORTS.postgresql) {
    engine = 'postgresql';
  } else if (parsedExplicitPort === DEFAULT_PORTS.mysql) {
    engine = 'mysql';
  } else if (
    params['initial catalog'] !== undefined ||
    params['data source'] !== undefined ||
    params['trust server certificate'] !== undefined ||
    params.trustservercertificate !== undefined ||
    params.encrypt !== undefined
  ) {
    engine = 'mssql';
  } else if (params.sslmode !== undefined && params['user id'] === undefined) {
    engine = 'postgresql';
  }

  const port = parseValidPort(explicitPortStr, DEFAULT_PORTS[engine]);
  const database =
    params.database ?? params['initial catalog'] ?? params.dbname ?? params.db ?? '';
  const username =
    params['user id'] ?? params.uid ?? params.user ?? params.username ?? '';
  const password = params.password ?? params.pwd;
  const ssl = resolveSslFromParams(params, engine);
  const name = buildDefaultConnectionName(engine, host, database);
  const inferred = inferConnectionEnvironment({ name, host, database });

  return {
    ok: true,
    value: {
      name,
      engine,
      host,
      port,
      database,
      username,
      ...(password !== undefined && password !== '' ? { password } : {}),
      ssl,
      environment: inferred.environment,
      ...(inferred.destructivePolicy ? { destructivePolicy: inferred.destructivePolicy } : {}),
    },
  };
}

/**
 * Analisa uma cadeia de conexão (URI ou formato chave=valor ADO.NET) sem usar APIs Node.
 */
export function parseConnectionString(raw: string): ParsedConnectionStringResult {
  const cleaned = stripOuterQuotes(raw.trim());
  if (!cleaned) {
    return { ok: false, error: 'Cole uma cadeia de conexão válida para importar.' };
  }

  if (cleaned.includes('://')) {
    return parseUriScheme(cleaned);
  }

  if (cleaned.includes('=')) {
    return parseKeyValueConnectionString(cleaned);
  }

  return {
    ok: false,
    error:
      'Formato não reconhecido. Use postgres://, mysql://, mariadb://, mssql:// ou Server=...;',
  };
}

/**
 * Analisa múltiplas cadeias de conexão (uma por linha), ignorando linhas vazias e comentários `#`.
 */
export function parseMultipleConnectionStrings(
  raw: string,
): ParsedMultipleConnectionStringsResult {
  const items: ParsedConnectionString[] = [];
  const errors: Array<{ line: number; message: string }> = [];

  const lines = raw.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const trimmed = lines[index].trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const result = parseConnectionString(trimmed);
    if (result.ok) {
      items.push(result.value);
    } else {
      errors.push({ line: index + 1, message: result.error });
    }
  }

  return { items, errors };
}
