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

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function getXmlAttribute(attrs: string, name: string): string | undefined {
  const regex = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const match = attrs.match(regex);
  if (!match) return undefined;
  const raw = match[1] ?? match[2] ?? '';
  const decoded = decodeXmlEntities(raw).trim();
  return decoded.length > 0 ? decoded : undefined;
}

function extractXmlTagText(xml: string, tagName: string): string | undefined {
  const regex = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = xml.match(regex);
  if (!match) return undefined;
  const decoded = decodeXmlEntities(match[1]).trim();
  return decoded.length > 0 ? decoded : undefined;
}

function extractXmlTagBlock(xml: string, tagName: string): { attrs: string; body: string } | null {
  const pairedRegex = new RegExp(`<${tagName}\\b([^>]*)>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const pairedMatch = xml.match(pairedRegex);
  if (pairedMatch) {
    return { attrs: pairedMatch[1] ?? '', body: pairedMatch[2] ?? '' };
  }

  const selfClosingRegex = new RegExp(`<${tagName}\\b([^>]*)\\/>`, 'i');
  const selfMatch = xml.match(selfClosingRegex);
  if (selfMatch) {
    return { attrs: selfMatch[1] ?? '', body: '' };
  }

  return null;
}

function parsePort(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) {
    return fallback;
  }
  return parsed;
}

function classifyUnsupportedJdbc(jdbcUrl: string, jdbcDriver: string): string {
  const urlMatch = jdbcUrl.match(/^jdbc:([^:;]+)/i);
  if (urlMatch?.[1]) {
    const scheme = urlMatch[1].toLowerCase();
    if (scheme === 'sqlite') return 'SQLite';
    if (scheme === 'oracle') return 'Oracle';
    if (scheme === 'mongodb') return 'MongoDB';
    if (scheme === 'clickhouse') return 'ClickHouse';
    if (scheme === 'snowflake') return 'Snowflake';
    if (scheme === 'db2') return 'IBM DB2';
    if (scheme === 'h2') return 'H2';
    if (scheme === 'duckdb') return 'DuckDB';
    if (scheme === 'redshift') return 'Redshift';
    return urlMatch[1];
  }
  return jdbcDriver || 'JDBC desconhecido';
}

function parseJdbcUrl(jdbcUrl: string): {
  supported: boolean;
  engine?: DatabaseEngine;
  engineName?: string;
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  ssl?: SslConfig;
} {
  const trimmed = jdbcUrl.trim();
  const lower = trimmed.toLowerCase();

  const isSupportedScheme =
    lower.startsWith('jdbc:postgresql:') ||
    lower.startsWith('jdbc:mysql:') ||
    lower.startsWith('jdbc:mariadb:') ||
    lower.startsWith('jdbc:sqlserver:');

  if (!isSupportedScheme) {
    return { supported: false, engineName: classifyUnsupportedJdbc(trimmed, '') };
  }

  const normalized = trimmed.replace(/^jdbc:/i, '');
  const parsed = parseConnectionString(normalized);
  if (!parsed.ok) {
    return { supported: true };
  }

  return {
    supported: true,
    engine: parsed.value.engine,
    host: parsed.value.host,
    port: parsed.value.port,
    database: parsed.value.database,
    username: parsed.value.username,
    ssl: parsed.value.ssl,
  };
}

function parseDataGripSsh(body: string): SshConfig {
  const disabled: SshConfig = {
    enabled: false,
    host: '',
    port: 22,
    username: '',
    authMethod: 'password',
  };

  const sshBlock = extractXmlTagBlock(body, 'ssh-properties');
  if (!sshBlock) return disabled;

  const enabledFlag =
    extractXmlTagText(sshBlock.body, 'enabled') ?? getXmlAttribute(sshBlock.attrs, 'enabled');
  if (enabledFlag && enabledFlag.toLowerCase() === 'false') {
    return disabled;
  }

  const host =
    extractXmlTagText(sshBlock.body, 'host') ??
    getXmlAttribute(sshBlock.attrs, 'host') ??
    '';
  const username =
    extractXmlTagText(sshBlock.body, 'username') ??
    extractXmlTagText(sshBlock.body, 'user') ??
    getXmlAttribute(sshBlock.attrs, 'username') ??
    getXmlAttribute(sshBlock.attrs, 'user') ??
    '';

  if (!host || !username) {
    return disabled;
  }

  const port = parsePort(
    extractXmlTagText(sshBlock.body, 'port') ?? getXmlAttribute(sshBlock.attrs, 'port'),
    22,
  );
  const authType = (
    extractXmlTagText(sshBlock.body, 'auth-type') ??
    getXmlAttribute(sshBlock.attrs, 'auth-type') ??
    ''
  ).toLowerCase();
  const keyFile =
    extractXmlTagText(sshBlock.body, 'key-file') ??
    extractXmlTagText(sshBlock.body, 'private-key') ??
    getXmlAttribute(sshBlock.attrs, 'key-file');
  const usesKey = authType.includes('key') || Boolean(keyFile);

  return {
    enabled: true,
    host,
    port,
    username,
    authMethod: usesKey ? 'privateKey' : 'password',
    ...(usesKey && keyFile ? { privateKeyPath: keyFile } : {}),
  };
}

/**
 * Faz o parse puro do arquivo `dataSources.xml` do DataGrip/JetBrains sem dependências externas.
 */
export function parseDataGripXml(content: string, sourcePath?: string): ImportScanResult {
  const candidates: ImportedConnectionCandidate[] = [];
  const unsupportedCounts = new Map<string, number>();
  const warnings: string[] = [];

  const sanitized = content.replace(/^\uFEFF/, '');
  const dataSourceRegex = /<data-source\b([^>]*)>([\s\S]*?)<\/data-source>/gi;
  let match: RegExpExecArray | null;
  let foundAny = false;

  while ((match = dataSourceRegex.exec(sanitized)) !== null) {
    foundAny = true;
    const attrs = match[1] ?? '';
    const body = match[2] ?? '';

    const name = getXmlAttribute(attrs, 'name') ?? extractXmlTagText(body, 'name') ?? 'DataGrip';
    const group = getXmlAttribute(attrs, 'group') ?? extractXmlTagText(body, 'group');
    const jdbcUrl = extractXmlTagText(body, 'jdbc-url') ?? '';
    const jdbcDriver = extractXmlTagText(body, 'jdbc-driver') ?? '';
    const xmlUsername = extractXmlTagText(body, 'user-name') ?? extractXmlTagText(body, 'username') ?? '';

    if (!jdbcUrl) {
      warnings.push(`Fonte DataGrip "${name}" ignorada por não possuir URL JDBC.`);
      continue;
    }

    const parsedUrl = parseJdbcUrl(jdbcUrl);
    if (!parsedUrl.supported) {
      const engineName = parsedUrl.engineName ?? classifyUnsupportedJdbc(jdbcUrl, jdbcDriver);
      unsupportedCounts.set(engineName, (unsupportedCounts.get(engineName) ?? 0) + 1);
      continue;
    }

    if (!parsedUrl.engine || !parsedUrl.host) {
      warnings.push(`Fonte DataGrip "${name}" ignorada por não possuir servidor válido na URL JDBC.`);
      continue;
    }

    const username = xmlUsername || parsedUrl.username || '';
    const database = parsedUrl.database ?? '';
    const port = parsedUrl.port ?? DEFAULT_PORTS[parsedUrl.engine];
    const ssl = parsedUrl.ssl ?? { enabled: false, rejectUnauthorized: true };
    const ssh = parseDataGripSsh(body);
    const inferred = inferConnectionEnvironment({
      name,
      group,
      host: parsedUrl.host,
      database,
    });

    candidates.push({
      candidateId: `datagrip:${crypto.randomUUID()}`,
      source: 'datagrip',
      sourceLabel: 'DataGrip',
      ...(sourcePath ? { sourcePath } : {}),
      name,
      engine: parsedUrl.engine,
      environment: inferred.environment,
      ...(inferred.destructivePolicy ? { destructivePolicy: inferred.destructivePolicy } : {}),
      ...(group ? { group } : {}),
      host: parsedUrl.host,
      port,
      database,
      username,
      ssl,
      ssh,
    });
  }

  if (!foundAny) {
    warnings.push('Nenhuma fonte de dados foi encontrada no arquivo XML do DataGrip.');
  }

  const unsupported: ImportUnsupportedSummary[] = Array.from(unsupportedCounts.entries()).map(
    ([engineName, count]) => ({
      engineName,
      count,
      source: 'datagrip',
    }),
  );

  return {
    candidates,
    unsupported,
    scannedSources: sourcePath ? [sourcePath] : ['DataGrip'],
    warnings,
  };
}
