import type {
  ConnectionConfig,
  ImportCommitItem,
  ImportDuplicateResolution,
  ImportUnsupportedSummary,
  ImportedConnectionCandidate,
} from '../../shared/database';
import type { ParsedConnectionString } from '../../shared/connectionStringParser';

export type ImportTcpStatus = 'idle' | 'checking' | 'reachable' | 'unreachable';

export interface ImportPreviewRow extends ImportedConnectionCandidate {
  selected: boolean;
  isDuplicate: boolean;
  existingConnectionId?: string;
  existingConnectionName?: string;
  duplicateResolution: ImportDuplicateResolution;
  tcpStatus?: ImportTcpStatus;
  tcpLatencyMs?: number;
  tcpMessage?: string;
}

const COPY_SUFFIX = ' (Cópia)';

function normalizeKeyPart(value: string | number | undefined): string {
  return String(value ?? '').trim().toLowerCase();
}

/**
 * Monta chave normalizada para detectar conexões equivalentes já cadastradas.
 */
export function buildConnectionDuplicateKey(item: {
  engine: string;
  host: string;
  port: number;
  database: string;
  username: string;
}): string {
  return [
    normalizeKeyPart(item.engine),
    normalizeKeyPart(item.host),
    normalizeKeyPart(item.port),
    normalizeKeyPart(item.database),
    normalizeKeyPart(item.username),
  ].join('|');
}

/**
 * Converte candidatos de importação em linhas de prévia marcando duplicidades.
 * Duplicadas iniciam desmarcadas com resolução `skip`; novas iniciam selecionadas.
 */
export function prepareImportPreviewRows(
  candidates: ImportedConnectionCandidate[],
  existingConnections: ConnectionConfig[],
): ImportPreviewRow[] {
  const existingByKey = new Map<string, ConnectionConfig>();
  for (const conn of existingConnections) {
    const key = buildConnectionDuplicateKey(conn);
    if (!existingByKey.has(key)) {
      existingByKey.set(key, conn);
    }
  }

  return candidates.map((candidate) => {
    const match = existingByKey.get(buildConnectionDuplicateKey(candidate));
    if (match) {
      return {
        ...candidate,
        selected: false,
        isDuplicate: true,
        existingConnectionId: match.id,
        existingConnectionName: match.name,
        duplicateResolution: 'skip',
        tcpStatus: 'idle',
      };
    }

    return {
      ...candidate,
      selected: true,
      isDuplicate: false,
      duplicateResolution: 'skip',
      tcpStatus: 'idle',
    };
  });
}

/**
 * Aplica em lote a mesma ação de resolução para todas as linhas duplicadas.
 */
export function applyBatchDuplicateResolution(
  rows: ImportPreviewRow[],
  resolution: ImportDuplicateResolution,
): ImportPreviewRow[] {
  return rows.map((row) => {
    if (!row.isDuplicate) {
      return row;
    }
    return {
      ...row,
      duplicateResolution: resolution,
      selected: resolution !== 'skip',
    };
  });
}

function ensureCopySuffix(name: string): string {
  const trimmed = name.trim();
  if (trimmed.toLowerCase().endsWith(COPY_SUFFIX.trim().toLowerCase())) {
    return trimmed;
  }
  return `${trimmed}${COPY_SUFFIX}`;
}

/**
 * Monta o pacote final de itens a confirmar no serviço de importação.
 */
export function buildImportCommitPayload(rows: ImportPreviewRow[]): ImportCommitItem[] {
  const items: ImportCommitItem[] = [];

  for (const row of rows) {
    if (!row.selected) {
      continue;
    }

    const trimmedGroup = row.group?.trim();
    const baseName = row.name.trim() || `${row.host}:${row.port}`;

    if (row.isDuplicate) {
      if (row.duplicateResolution === 'skip') {
        continue;
      }

      if (row.duplicateResolution === 'update' && row.existingConnectionId) {
        items.push({
          candidateId: row.candidateId,
          action: 'update',
          existingConnectionId: row.existingConnectionId,
          payload: {
            id: row.existingConnectionId,
            name: baseName,
            engine: row.engine,
            environment: row.environment,
            destructivePolicy: row.destructivePolicy,
            group: trimmedGroup || undefined,
            host: row.host.trim(),
            port: row.port,
            database: row.database.trim(),
            username: row.username.trim(),
            ssl: { ...row.ssl },
            ssh: { ...row.ssh },
          },
        });
        continue;
      }

      items.push({
        candidateId: row.candidateId,
        action: 'copy',
        payload: {
          name: ensureCopySuffix(baseName),
          engine: row.engine,
          environment: row.environment,
          destructivePolicy: row.destructivePolicy,
          group: trimmedGroup || undefined,
          host: row.host.trim(),
          port: row.port,
          database: row.database.trim(),
          username: row.username.trim(),
          ssl: { ...row.ssl },
          ssh: { ...row.ssh },
        },
      });
      continue;
    }

    items.push({
      candidateId: row.candidateId,
      action: 'create',
      payload: {
        name: baseName,
        engine: row.engine,
        environment: row.environment,
        destructivePolicy: row.destructivePolicy,
        group: trimmedGroup || undefined,
        host: row.host.trim(),
        port: row.port,
        database: row.database.trim(),
        username: row.username.trim(),
        ssl: { ...row.ssl },
        ssh: { ...row.ssh },
      },
    });
  }

  return items;
}

/**
 * Gera resumo legível em português dos motores não suportados ignorados durante a análise.
 */
export function formatUnsupportedEnginesSummary(
  unsupported: ImportUnsupportedSummary[],
): string | null {
  if (!unsupported.length) {
    return null;
  }

  const countsByEngine = new Map<string, number>();
  let total = 0;

  for (const entry of unsupported) {
    const label = entry.engineName.trim() || 'Outro';
    const qty = entry.count > 0 ? entry.count : 0;
    if (qty === 0) continue;
    total += qty;
    countsByEngine.set(label, (countsByEngine.get(label) ?? 0) + qty);
  }

  if (total === 0) {
    return null;
  }

  const breakdown = Array.from(countsByEngine.entries())
    .map(([engine, count]) => `${engine}: ${count}`)
    .join(', ');

  const noun = total === 1 ? 'conexão ignorada' : 'conexões ignoradas';
  return `${total} ${noun} (${breakdown})`;
}

/**
 * Reúne opções de grupo combinando grupos já cadastrados e grupos detectados na prévia,
 * com deduplicação insensível a maiúsculas/minúsculas e ordenação em pt-BR.
 */
export function collectImportGroupOptions(
  existingConnections: ConnectionConfig[],
  rows: ReadonlyArray<{ group?: string }>,
): Array<{ value: string; label: string }> {
  const seen = new Map<string, string>();
  const register = (raw: string | undefined): void => {
    const trimmed = raw?.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (key === 'geral') return;
    if (!seen.has(key)) {
      seen.set(key, trimmed);
    }
  };

  for (const conn of existingConnections) {
    register(conn.group);
  }
  for (const row of rows) {
    register(row.group);
  }

  const sortedGroups = Array.from(seen.values()).sort((a, b) =>
    a.localeCompare(b, 'pt-BR'),
  );

  return [
    { value: '', label: 'Geral' },
    ...sortedGroups.map((group) => ({ value: group, label: group })),
  ];
}

/**
 * Converte resultados do analisador local de cadeias de conexão em candidatos de prévia.
 */
export function mapParsedStringsToCandidates(
  parsedItems: ParsedConnectionString[],
): ImportedConnectionCandidate[] {
  return parsedItems.map((item, index) => ({
    candidateId: `connstr-${Date.now()}-${index}`,
    source: 'connection-string',
    sourceLabel: 'Texto colado',
    name: item.name,
    engine: item.engine,
    environment: item.environment,
    destructivePolicy: item.destructivePolicy,
    host: item.host,
    port: item.port,
    database: item.database,
    username: item.username,
    ssl: { ...item.ssl },
    ssh: {
      enabled: false,
      host: '',
      port: 22,
      username: '',
      authMethod: 'password',
    },
  }));
}
