import crypto from 'crypto';
import { inferConnectionEnvironment } from '../../../shared/connectionStringParser';
import {
  DEFAULT_PORTS,
  type ImportScanResult,
  type ImportedConnectionCandidate,
  type SshConfig,
  type SslConfig,
} from '../../../shared/database';

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_match, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_match, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10)),
    )
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function extractAttr(attrs: string, name: string): string | undefined {
  const regex = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const match = regex.exec(attrs);
  if (!match) return undefined;
  return decodeXmlEntities(match[1] ?? match[2] ?? '').trim();
}

function parsePort(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) {
    return fallback;
  }
  return parsed;
}

/**
 * Extrai blocos `<value ... struct-name="db.mgmt.Connection">...</value>`
 * contando profundidade para preservar `<value>` aninhados em `parameterValues`.
 */
function extractConnectionBlocks(xml: string): string[] {
  const blocks: string[] = [];
  const tagRegex = /<\/?value\b[^>]*>/gi;
  const openTargetRegex = /(?:^|\s)struct-name\s*=\s*(?:"db\.mgmt\.Connection"|'db\.mgmt\.Connection')/i;

  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(xml)) !== null) {
    const tag = match[0];
    if (tag.startsWith('</') || tag.endsWith('/>')) continue;
    if (!openTargetRegex.test(tag)) continue;

    const startIndex = match.index;
    let depth = 1;
    while (depth > 0 && (match = tagRegex.exec(xml)) !== null) {
      const innerTag = match[0];
      if (innerTag.endsWith('/>')) {
        continue;
      }
      if (innerTag.startsWith('</')) {
        depth -= 1;
      } else {
        depth += 1;
      }
    }

    if (depth === 0 && match) {
      const endIndex = match.index + match[0].length;
      blocks.push(xml.slice(startIndex, endIndex));
    }
  }

  return blocks;
}

function extractKeyValues(block: string): Record<string, string> {
  const map: Record<string, string> = {};
  const valueRegex = /<value\b([^>]*?)(?:\/>|>([\s\S]*?)<\/value>)/gi;

  // Só lemos os nós folha com atributo `key` e sem `<value` aninhado (ex.: `parameterValues`).
  let match: RegExpExecArray | null;
  while ((match = valueRegex.exec(block)) !== null) {
    const attrs = match[1] ?? '';
    const key = extractAttr(attrs, 'key');
    if (!key) continue;
    if (extractAttr(attrs, 'type') === 'dict' || extractAttr(attrs, 'type') === 'list') {
      continue;
    }
    const rawInner = match[2] ?? '';
    if (/<value\b/i.test(rawInner)) continue;
    map[key] = decodeXmlEntities(rawInner).trim();
  }

  return map;
}

function extractParameterValues(block: string): Record<string, string> {
  const startMatch = /<value\b[^>]*key\s*=\s*(?:"parameterValues"|'parameterValues')[^>]*>/i.exec(
    block,
  );
  if (!startMatch) return {};

  const tagRegex = /<\/?value\b[^>]*>/gi;
  tagRegex.lastIndex = startMatch.index + startMatch[0].length;

  let depth = 1;
  let endIndex = -1;
  let match: RegExpExecArray | null;
  while (depth > 0 && (match = tagRegex.exec(block)) !== null) {
    const tag = match[0];
    if (tag.endsWith('/>')) continue;
    if (tag.startsWith('</')) {
      depth -= 1;
      if (depth === 0) {
        endIndex = match.index;
      }
    } else {
      depth += 1;
    }
  }

  if (endIndex === -1) return {};
  const inner = block.slice(startMatch.index + startMatch[0].length, endIndex);
  return extractKeyValues(inner);
}

function extractDirectName(block: string): string | undefined {
  const nameMatch = /<value\b[^>]*key\s*=\s*(?:"name"|'name')[^>]*>([\s\S]*?)<\/value>/i.exec(
    block,
  );
  if (!nameMatch) return undefined;
  const decoded = decodeXmlEntities(nameMatch[1] ?? '').trim();
  return decoded || undefined;
}

function extractDriverText(block: string): string {
  const driverMatch = /<link\b[^>]*key\s*=\s*(?:"driver"|'driver')[^>]*>([\s\S]*?)<\/link>/i.exec(
    block,
  );
  return driverMatch ? decodeXmlEntities(driverMatch[1] ?? '').trim().toLowerCase() : '';
}

function parseSslConfig(useSslRaw: string | undefined): SslConfig {
  const code = (useSslRaw ?? '').trim();
  if (code === '1' || code === '2') {
    return { enabled: true, rejectUnauthorized: false };
  }
  if (code === '3' || code === '4') {
    return { enabled: true, rejectUnauthorized: true };
  }
  return { enabled: false, rejectUnauthorized: true };
}

function parseSshConfig(driver: string, params: Record<string, string>): SshConfig {
  const disabled: SshConfig = {
    enabled: false,
    host: '',
    port: 22,
    username: '',
    authMethod: 'password',
  };

  const rawSshHost = (params.sshHost ?? '').trim();
  const sshUser = (params.sshUserName ?? params.sshUser ?? '').trim();
  const isSshDriver = driver.includes('sshtun');

  if (!rawSshHost || !sshUser || (!isSshDriver && !params.sshHost)) {
    return disabled;
  }

  let sshHost = rawSshHost;
  let sshPort = parsePort(params.sshPort, 22);
  const colonIdx = rawSshHost.lastIndexOf(':');
  if (colonIdx > 0 && !rawSshHost.includes(']')) {
    sshHost = rawSshHost.slice(0, colonIdx).trim();
    sshPort = parsePort(rawSshHost.slice(colonIdx + 1), sshPort);
  }

  const keyFile = (params.sshKeyFile ?? '').trim();
  return {
    enabled: true,
    host: sshHost,
    port: sshPort,
    username: sshUser,
    authMethod: keyFile ? 'privateKey' : 'password',
    ...(keyFile ? { privateKeyPath: keyFile } : {}),
  };
}

function splitGroupAndName(rawName: string): { group?: string; name: string } {
  const slashIndex = rawName.indexOf('/');
  if (slashIndex <= 0 || slashIndex === rawName.length - 1) {
    return { name: rawName };
  }
  const group = rawName.slice(0, slashIndex).trim();
  const name = rawName.slice(slashIndex + 1).trim();
  if (!group || !name) {
    return { name: rawName };
  }
  return { group, name };
}

/**
 * Faz o parse puro do arquivo `connections.xml` (`grt_format="2.0"`) do MySQL Workbench.
 * Não lê nem descriptografa cofres de senhas do sistema operacional.
 */
export function parseMySqlWorkbenchXml(content: string, sourcePath?: string): ImportScanResult {
  const cleaned = content.replace(/^\uFEFF/, '');
  const candidates: ImportedConnectionCandidate[] = [];
  const warnings: string[] = [];

  if (!cleaned.trim() || (!cleaned.includes('db.mgmt.Connection') && !cleaned.includes('<data'))) {
    return {
      candidates,
      unsupported: [],
      scannedSources: sourcePath ? [sourcePath] : ['MySQL Workbench'],
      warnings: ['O arquivo informado não parece ser um connections.xml válido do MySQL Workbench.'],
    };
  }

  const blocks = extractConnectionBlocks(cleaned);
  if (blocks.length === 0) {
    return {
      candidates,
      unsupported: [],
      scannedSources: sourcePath ? [sourcePath] : ['MySQL Workbench'],
      warnings: ['Nenhuma conexão encontrada no arquivo do MySQL Workbench.'],
    };
  }

  for (const block of blocks) {
    const params = extractParameterValues(block);
    const driver = extractDriverText(block);
    const host = (params.hostName ?? params.host ?? '').trim();
    const rawName = extractDirectName(block) ?? (host || 'MySQL Workbench');
    const { group, name } = splitGroupAndName(rawName);

    if (!host) {
      warnings.push(
        `Conexão MySQL Workbench "${name}" ignorada por não informar o endereço do servidor.`,
      );
      continue;
    }

    const port = parsePort(params.port, DEFAULT_PORTS.mysql);
    const username = (params.userName ?? params.user ?? '').trim();
    const database = (params.schema ?? params.defaultSchema ?? '').trim();
    const ssl = parseSslConfig(params.useSSL);
    const ssh = parseSshConfig(driver, params);
    const inferred = inferConnectionEnvironment({ name, group, host, database });

    candidates.push({
      candidateId: `workbench:${crypto.randomUUID()}`,
      source: 'mysql-workbench',
      sourceLabel: 'MySQL Workbench',
      ...(sourcePath ? { sourcePath } : {}),
      name,
      engine: 'mysql',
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
    scannedSources: sourcePath ? [sourcePath] : ['MySQL Workbench'],
    warnings,
  };
}
