import crypto from 'crypto';
import { inferConnectionEnvironment } from '../../../shared/connectionStringParser';
import {
  DEFAULT_PORTS,
  type ImportScanResult,
  type ImportedConnectionCandidate,
} from '../../../shared/database';
import type { DatabaseEngine } from '../../../shared/ipc';

interface ParsedComposeService {
  name: string;
  image?: string;
  ports: Array<{ host: string; published?: number; target?: number }>;
  environment: Record<string, string>;
}

function stripYamlComment(line: string): string {
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === quote && line[i - 1] !== '\\') {
        quote = null;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '#' && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i);
    }
  }
  return line;
}

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function resolveEnvInterpolation(value: string): string {
  return value.replace(/\$\{([^}]+)\}/g, (_match, expr: string) => {
    const colonDash = expr.indexOf(':-');
    if (colonDash >= 0) {
      return expr.slice(colonDash + 2);
    }
    const dash = expr.indexOf('-');
    if (dash >= 0) {
      return expr.slice(dash + 1);
    }
    return '';
  });
}

function cleanComposeValue(raw: string): string {
  return resolveEnvInterpolation(stripQuotes(raw)).trim();
}

function normalizeHostBind(rawBind: string | undefined): string {
  if (!rawBind) return 'localhost';
  const cleaned = rawBind.replace(/^\[|\]$/g, '').trim();
  if (!cleaned || cleaned === '0.0.0.0' || cleaned === '::') {
    return 'localhost';
  }
  return cleaned;
}

function parseShortPortMapping(raw: string): { host: string; published?: number; target?: number } | null {
  const cleaned = cleanComposeValue(raw).replace(/\/(tcp|udp)$/i, '');
  if (!cleaned) return null;

  // Trata IPv6 no formato [::]:5433:5432
  const ipv6Match = cleaned.match(/^\[([^\]]+)\]:(\d+):(\d+)$/);
  if (ipv6Match) {
    return {
      host: normalizeHostBind(ipv6Match[1]),
      published: Number.parseInt(ipv6Match[2], 10),
      target: Number.parseInt(ipv6Match[3], 10),
    };
  }

  const parts = cleaned.split(':');
  if (parts.length === 3) {
    const published = Number.parseInt(parts[1], 10);
    const target = Number.parseInt(parts[2], 10);
    return {
      host: normalizeHostBind(parts[0]),
      published: Number.isInteger(published) ? published : undefined,
      target: Number.isInteger(target) ? target : undefined,
    };
  }

  if (parts.length === 2) {
    const published = Number.parseInt(parts[0], 10);
    const target = Number.parseInt(parts[1], 10);
    return {
      host: 'localhost',
      published: Number.isInteger(published) ? published : undefined,
      target: Number.isInteger(target) ? target : undefined,
    };
  }

  if (parts.length === 1) {
    const single = Number.parseInt(parts[0], 10);
    if (Number.isInteger(single) && single > 0 && single <= 65535) {
      return { host: 'localhost', published: single, target: single };
    }
  }

  return null;
}

function parseServicesFromComposeYaml(content: string): ParsedComposeService[] {
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/);
  const services: ParsedComposeService[] = [];

  let inServices = false;
  let servicesIndent = -1;
  let serviceIndent = -1;
  let sectionIndent = -1;
  let currentService: ParsedComposeService | null = null;
  let currentSection: 'ports' | 'environment' | null = null;
  let pendingLongPort: { host: string; published?: number; target?: number } | null = null;

  const flushLongPort = (): void => {
    if (pendingLongPort && currentService) {
      currentService.ports.push(pendingLongPort);
    }
    pendingLongPort = null;
  };

  const flushService = (): void => {
    flushLongPort();
    if (currentService) {
      services.push(currentService);
      currentService = null;
    }
    currentSection = null;
    sectionIndent = -1;
  };

  for (const rawLine of lines) {
    const withoutComment = stripYamlComment(rawLine);
    if (!withoutComment.trim()) continue;

    const indent = withoutComment.search(/\S/);
    const trimmed = withoutComment.trim();

    if (!inServices) {
      if (indent === 0 && /^services\s*:\s*$/.test(trimmed)) {
        inServices = true;
        servicesIndent = indent;
      }
      continue;
    }

    if (indent <= servicesIndent) {
      flushService();
      inServices = false;
      continue;
    }

    if (serviceIndent === -1) {
      serviceIndent = indent;
    }

    if (indent === serviceIndent && trimmed.endsWith(':') && !trimmed.startsWith('-')) {
      flushService();
      const serviceName = stripQuotes(trimmed.slice(0, -1).trim());
      currentService = { name: serviceName, ports: [], environment: {} };
      continue;
    }

    if (!currentService || indent < serviceIndent) continue;

    if (currentSection && indent <= sectionIndent && !trimmed.startsWith('-')) {
      flushLongPort();
      currentSection = null;
      sectionIndent = -1;
    }

    if (!currentSection) {
      const colonIdx = trimmed.indexOf(':');
      if (colonIdx <= 0) continue;
      const key = trimmed.slice(0, colonIdx).trim();
      const rest = trimmed.slice(colonIdx + 1).trim();

      if (key === 'image') {
        currentService.image = cleanComposeValue(rest);
      } else if (key === 'ports' && !rest) {
        currentSection = 'ports';
        sectionIndent = indent;
      } else if (key === 'environment' && !rest) {
        currentSection = 'environment';
        sectionIndent = indent;
      }
      continue;
    }

    if (currentSection === 'ports') {
      if (trimmed.startsWith('-')) {
        flushLongPort();
        const item = trimmed.slice(1).trim();
        const kvMatch = item.match(/^([a-z_]+)\s*:\s*(.*)$/i);
        if (kvMatch) {
          pendingLongPort = { host: 'localhost' };
          const k = kvMatch[1].toLowerCase();
          const v = cleanComposeValue(kvMatch[2]);
          if (k === 'published') pendingLongPort.published = Number.parseInt(v, 10);
          if (k === 'target') pendingLongPort.target = Number.parseInt(v, 10);
          if (k === 'host_ip') pendingLongPort.host = normalizeHostBind(v);
        } else {
          const parsedShort = parseShortPortMapping(item);
          if (parsedShort) currentService.ports.push(parsedShort);
        }
      } else if (pendingLongPort) {
        const kvMatch = trimmed.match(/^([a-z_]+)\s*:\s*(.*)$/i);
        if (kvMatch) {
          const k = kvMatch[1].toLowerCase();
          const v = cleanComposeValue(kvMatch[2]);
          if (k === 'published') pendingLongPort.published = Number.parseInt(v, 10);
          if (k === 'target') pendingLongPort.target = Number.parseInt(v, 10);
          if (k === 'host_ip') pendingLongPort.host = normalizeHostBind(v);
        }
      }
      continue;
    }

    if (currentSection === 'environment') {
      if (trimmed.startsWith('-')) {
        const item = stripQuotes(trimmed.slice(1).trim());
        const eqIdx = item.indexOf('=');
        if (eqIdx > 0) {
          const k = item.slice(0, eqIdx).trim().toUpperCase();
          const v = cleanComposeValue(item.slice(eqIdx + 1));
          currentService.environment[k] = v;
        }
      } else {
        const colonIdx = trimmed.indexOf(':');
        if (colonIdx > 0) {
          const k = trimmed.slice(0, colonIdx).trim().toUpperCase();
          const v = cleanComposeValue(trimmed.slice(colonIdx + 1));
          currentService.environment[k] = v;
        }
      }
    }
  }

  flushService();
  return services;
}

function detectEngineFromImage(image: string | undefined): DatabaseEngine | null {
  if (!image) return null;
  const lower = image.toLowerCase();

  if (lower.includes('postgres') || lower.includes('postgis') || lower.includes('timescaledb')) {
    return 'postgresql';
  }
  if (lower.includes('mariadb') || lower.includes('mysql') || lower.includes('percona')) {
    return 'mysql';
  }
  if (lower.includes('mcr.microsoft.com/mssql/server') || lower.includes('mssql')) {
    return 'mssql';
  }
  return null;
}

function resolveServiceDetails(service: ParsedComposeService, engine: DatabaseEngine): {
  host: string;
  port: number;
  database: string;
  username: string;
} {
  const defaultPort = DEFAULT_PORTS[engine];
  const matchingPort =
    service.ports.find((p) => p.target === defaultPort && p.published && p.published > 0) ??
    service.ports.find((p) => p.published && p.published > 0);

  const host = matchingPort?.host ?? 'localhost';
  const port =
    matchingPort?.published && matchingPort.published > 0 && matchingPort.published <= 65535
      ? matchingPort.published
      : defaultPort;

  const env = service.environment;
  if (engine === 'postgresql') {
    return {
      host,
      port,
      database: env.POSTGRES_DB || 'postgres',
      username: env.POSTGRES_USER || 'postgres',
    };
  }

  if (engine === 'mysql') {
    const isMaria = (service.image ?? '').toLowerCase().includes('mariadb');
    const database = isMaria
      ? env.MARIADB_DATABASE || env.MYSQL_DATABASE || ''
      : env.MYSQL_DATABASE || env.MARIADB_DATABASE || '';
    const username = isMaria
      ? env.MARIADB_USER || env.MYSQL_USER || 'root'
      : env.MYSQL_USER || env.MARIADB_USER || 'root';
    return { host, port, database, username };
  }

  return {
    host,
    port,
    database: env.MSSQL_DATABASE || '',
    username: env.SA_PASSWORD || env.MSSQL_SA_PASSWORD ? 'sa' : env.MSSQL_USER || 'sa',
  };
}

/**
 * Faz o parse puro de arquivos `docker-compose.yml` / `compose.yml` / `compose.yaml` sem dependências externas.
 */
export function parseDockerCompose(content: string, sourcePath?: string): ImportScanResult {
  const services = parseServicesFromComposeYaml(content);
  const candidates: ImportedConnectionCandidate[] = [];
  const warnings: string[] = [];

  for (const service of services) {
    const engine = detectEngineFromImage(service.image);
    if (!engine) continue;

    const details = resolveServiceDetails(service, engine);
    const inferred = inferConnectionEnvironment({
      name: service.name,
      host: details.host,
      database: details.database,
    });

    candidates.push({
      candidateId: `docker-compose:${crypto.randomUUID()}`,
      source: 'docker-compose',
      sourceLabel: 'Docker Compose',
      ...(sourcePath ? { sourcePath } : {}),
      name: service.name,
      engine,
      environment: inferred.environment,
      ...(inferred.destructivePolicy ? { destructivePolicy: inferred.destructivePolicy } : {}),
      host: details.host,
      port: details.port,
      database: details.database,
      username: details.username,
      ssl: { enabled: false, rejectUnauthorized: true },
      ssh: {
        enabled: false,
        host: '',
        port: 22,
        username: '',
        authMethod: 'password',
      },
    });
  }

  if (candidates.length === 0) {
    warnings.push('Nenhum serviço de banco de dados suportado foi encontrado no arquivo Compose.');
  }

  return {
    candidates,
    unsupported: [],
    scannedSources: sourcePath ? [sourcePath] : ['Docker Compose'],
    warnings,
  };
}
