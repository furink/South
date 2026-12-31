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

interface DbeaverSshProperties {
  host?: unknown;
  port?: unknown;
  user?: unknown;
  userName?: unknown;
  username?: unknown;
  authType?: unknown;
  keyPath?: unknown;
}

interface DbeaverHandlerConfig {
  enabled?: unknown;
  properties?: Record<string, unknown>;
}

interface DbeaverConnectionConfig {
  host?: unknown;
  port?: unknown;
  database?: unknown;
  user?: unknown;
  username?: unknown;
  url?: unknown;
  properties?: Record<string, unknown>;
  'auth-properties'?: Record<string, unknown>;
  handlers?: {
    ssh_tunnel?: DbeaverHandlerConfig;
    ssl?: DbeaverHandlerConfig;
  };
}

interface DbeaverConnectionEntry {
  provider?: unknown;
  driver?: unknown;
  name?: unknown;
  folder?: unknown;
  configuration?: DbeaverConnectionConfig;
}

interface DbeaverDataSourcesFile {
  connections?: Record<string, DbeaverConnectionEntry>;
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

function mapDbeaverEngine(providerRaw: string, driverRaw: string): {
  engine: DatabaseEngine | null;
  engineName: string;
} {
  const provider = providerRaw.trim().toLowerCase();
  const driver = driverRaw.trim().toLowerCase();
  const combined = `${provider} ${driver}`;

  if (
    provider === 'postgresql' ||
    provider === 'postgres' ||
    driver.includes('postgres') ||
    driver.includes('redshift') ||
    driver.includes('cockroach') ||
    driver.includes('timescale')
  ) {
    if (driver.includes('redshift')) {
      return { engine: null, engineName: 'Redshift' };
    }
    return { engine: 'postgresql', engineName: 'PostgreSQL' };
  }

  if (
    provider === 'mysql' ||
    provider === 'mariadb' ||
    driver.includes('mysql') ||
    driver.includes('mariadb')
  ) {
    return { engine: 'mysql', engineName: driver.includes('mariadb') || provider === 'mariadb' ? 'MariaDB' : 'MySQL' };
  }

  if (
    provider === 'sqlserver' ||
    provider === 'mssql' ||
    driver.includes('sqlserver') ||
    driver.includes('mssql') ||
    driver.includes('jtds')
  ) {
    return { engine: 'mssql', engineName: 'SQL Server' };
  }

  if (combined.includes('sqlite')) return { engine: null, engineName: 'SQLite' };
  if (combined.includes('oracle')) return { engine: null, engineName: 'Oracle' };
  if (combined.includes('mongo')) return { engine: null, engineName: 'MongoDB' };
  if (combined.includes('redis')) return { engine: null, engineName: 'Redis' };
  if (combined.includes('clickhouse')) return { engine: null, engineName: 'ClickHouse' };
  if (combined.includes('snowflake')) return { engine: null, engineName: 'Snowflake' };
  if (combined.includes('bigquery')) return { engine: null, engineName: 'BigQuery' };
  if (combined.includes('db2')) return { engine: null, engineName: 'IBM DB2' };
  if (combined.includes('firebird')) return { engine: null, engineName: 'Firebird' };
  if (combined.includes('duckdb')) return { engine: null, engineName: 'DuckDB' };

  const fallbackLabel = asNonEmptyString(driverRaw) ?? asNonEmptyString(providerRaw) ?? 'Desconhecido';
  return { engine: null, engineName: fallbackLabel };
}

function parseDbeaverSsh(handler?: DbeaverHandlerConfig): SshConfig {
  const disabled: SshConfig = {
    enabled: false,
    host: '',
    port: 22,
    username: '',
    authMethod: 'password',
  };

  if (!handler || handler.enabled !== true) {
    return disabled;
  }

  const props = (handler.properties ?? {}) as DbeaverSshProperties;
  const host = asNonEmptyString(props.host) ?? '';
  const username =
    asNonEmptyString(props.user) ??
    asNonEmptyString(props.userName) ??
    asNonEmptyString(props.username) ??
    '';
  const port = parsePort(props.port, 22);
  const authTypeRaw = (asNonEmptyString(props.authType) ?? '').toUpperCase();
  const keyPath = asNonEmptyString(props.keyPath);
  const usesKey = authTypeRaw === 'PUBLIC_KEY' || authTypeRaw === 'KEY' || Boolean(keyPath);

  if (!host || !username) {
    return disabled;
  }

  return {
    enabled: true,
    host,
    port,
    username,
    authMethod: usesKey ? 'privateKey' : 'password',
    ...(usesKey && keyPath ? { privateKeyPath: keyPath } : {}),
  };
}

function parseDbeaverSsl(handler?: DbeaverHandlerConfig): SslConfig {
  if (!handler || handler.enabled !== true) {
    return { enabled: false, rejectUnauthorized: true };
  }

  const props = handler.properties ?? {};
  const sslMode = (asNonEmptyString(props['ssl.mode']) ?? asNonEmptyString(props.sslMode) ?? '').toLowerCase();
  if (sslMode === 'disable' || sslMode === 'none') {
    return { enabled: false, rejectUnauthorized: true };
  }

  const rejectUnauthorized =
    sslMode === 'verify-ca' || sslMode === 'verify-full' || sslMode === 'verify_full';

  return {
    enabled: true,
    rejectUnauthorized,
  };
}

function tryExtractFromJdbcUrl(rawUrl: string | undefined): {
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  ssl?: SslConfig;
} {
  if (!rawUrl) return {};
  const cleaned = rawUrl.trim().replace(/^jdbc:/i, '');
  const parsed = parseConnectionString(cleaned);
  if (!parsed.ok) return {};
  return {
    host: parsed.value.host,
    port: parsed.value.port,
    database: parsed.value.database,
    username: parsed.value.username,
    ssl: parsed.value.ssl,
  };
}

/**
 * Faz o parse puro do arquivo `data-sources.json` do DBeaver.
 * Por segurança, nunca lê nem descriptografa `credentials-config.json`.
 */
export function parseDbeaverDataSources(content: string, sourcePath?: string): ImportScanResult {
  const candidates: ImportedConnectionCandidate[] = [];
  const unsupportedCounts = new Map<string, number>();
  const warnings: string[] = [];

  let parsed: DbeaverDataSourcesFile;
  try {
    const raw: unknown = JSON.parse(content.replace(/^\uFEFF/, ''));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return {
        candidates,
        unsupported: [],
        scannedSources: sourcePath ? [sourcePath] : ['DBeaver'],
        warnings: ['O arquivo do DBeaver não possui uma estrutura JSON válida.'],
      };
    }
    parsed = raw as DbeaverDataSourcesFile;
  } catch {
    return {
      candidates,
      unsupported: [],
      scannedSources: sourcePath ? [sourcePath] : ['DBeaver'],
      warnings: ['Não foi possível interpretar o JSON do arquivo de conexões do DBeaver.'],
    };
  }

  const connectionsMap = parsed.connections;
  if (!connectionsMap || typeof connectionsMap !== 'object') {
    return {
      candidates,
      unsupported: [],
      scannedSources: sourcePath ? [sourcePath] : ['DBeaver'],
      warnings: ['Nenhuma conexão encontrada no arquivo do DBeaver.'],
    };
  }

  let hasMissingUsername = false;

  for (const [entryKey, entry] of Object.entries(connectionsMap)) {
    if (!entry || typeof entry !== 'object') continue;

    const provider = asNonEmptyString(entry.provider) ?? '';
    const driver = asNonEmptyString(entry.driver) ?? '';
    const mapped = mapDbeaverEngine(provider, driver);

    if (!mapped.engine) {
      unsupportedCounts.set(mapped.engineName, (unsupportedCounts.get(mapped.engineName) ?? 0) + 1);
      continue;
    }

    const config = entry.configuration ?? {};
    const urlFallback = tryExtractFromJdbcUrl(asNonEmptyString(config.url));
    const host = asNonEmptyString(config.host) ?? urlFallback.host ?? '';
    const name = asNonEmptyString(entry.name) ?? entryKey;

    if (!host) {
      warnings.push(`Conexão DBeaver "${name}" ignorada por não informar o endereço do servidor.`);
      continue;
    }

    const port = parsePort(config.port, urlFallback.port ?? DEFAULT_PORTS[mapped.engine]);
    const database = asNonEmptyString(config.database) ?? urlFallback.database ?? '';
    const username =
      asNonEmptyString(config.user) ??
      asNonEmptyString(config.username) ??
      asNonEmptyString(config.properties?.user) ??
      asNonEmptyString(config.properties?.username) ??
      asNonEmptyString(config['auth-properties']?.user) ??
      asNonEmptyString(config['auth-properties']?.username) ??
      urlFallback.username ??
      '';
    if (!username) {
      hasMissingUsername = true;
    }
    const group = asNonEmptyString(entry.folder);
    const ssl = config.handlers?.ssl ? parseDbeaverSsl(config.handlers.ssl) : urlFallback.ssl ?? { enabled: false, rejectUnauthorized: true };
    const ssh = parseDbeaverSsh(config.handlers?.ssh_tunnel);
    const inferred = inferConnectionEnvironment({ name, group, host, database });

    candidates.push({
      candidateId: `dbeaver:${crypto.randomUUID()}`,
      source: 'dbeaver',
      sourceLabel: 'DBeaver',
      ...(sourcePath ? { sourcePath } : {}),
      name,
      engine: mapped.engine,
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

  if (hasMissingUsername) {
    warnings.push(
      'Algumas conexões do DBeaver não trazem o usuário porque ele fica protegido no cofre local do aplicativo. Preencha a coluna Usuário na prévia antes de importar.',
    );
  }

  const unsupported: ImportUnsupportedSummary[] = Array.from(unsupportedCounts.entries()).map(
    ([engineName, count]) => ({
      engineName,
      count,
      source: 'dbeaver',
    }),
  );

  return {
    candidates,
    unsupported,
    scannedSources: sourcePath ? [sourcePath] : ['DBeaver'],
    warnings,
  };
}
