import type {
  ConnectionConfig,
  ConnectionTestPayload,
  ConnectionTestResult,
} from '../../shared/database';
import type { ConnectionEnvironment } from '../../shared/ipc';
import { cleanErrorMessage } from './errorMessage';

export const ENVIRONMENT_SHORT_LABELS: Record<ConnectionEnvironment, string> = {
  development: 'Dev',
  staging: 'Homol',
  production: 'Prod',
};

export const ENVIRONMENT_FULL_LABELS: Record<ConnectionEnvironment, string> = {
  development: 'Desenvolvimento',
  staging: 'Homologação',
  production: 'Produção',
};

const ENVIRONMENT_ORDER: Record<ConnectionEnvironment, number> = {
  development: 0,
  staging: 1,
  production: 2,
};

/**
 * Normaliza o nome do grupo da conexão, retornando null quando vazio ou apenas espaços.
 */
export function normalizeConnectionGroup(group?: string | null): string | null {
  if (typeof group !== 'string') return null;
  const trimmed = group.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export interface ConnectionEnvironmentBadge {
  shortLabel: string;
  fullLabel: string;
  className: string;
}

/**
 * Retorna os rótulos e classes CSS semânticas do selo de ambiente (REC-024).
 */
export function getConnectionEnvironmentBadge(
  environment: ConnectionEnvironment,
): ConnectionEnvironmentBadge {
  return {
    shortLabel: ENVIRONMENT_SHORT_LABELS[environment],
    fullLabel: ENVIRONMENT_FULL_LABELS[environment],
    className: `south-env-tag south-env-${environment}`,
  };
}

/**
 * Lista todas as conexões pertencentes ao mesmo grupo da conexão atual,
 * ordenadas por ambiente (Dev → Homol → Prod) e depois alfabeticamente (pt-BR).
 */
export function getGroupConnections(
  connections: readonly ConnectionConfig[],
  current: ConnectionConfig | null,
): ConnectionConfig[] {
  if (!current) return [];
  const currentGroup = normalizeConnectionGroup(current.group);
  if (!currentGroup) return [];
  const normalizedTarget = currentGroup.toLocaleLowerCase('pt-BR');

  return connections
    .filter((conn) => {
      const connGroup = normalizeConnectionGroup(conn.group);
      return connGroup !== null && connGroup.toLocaleLowerCase('pt-BR') === normalizedTarget;
    })
    .slice()
    .sort((a, b) => {
      const envDiff = ENVIRONMENT_ORDER[a.environment] - ENVIRONMENT_ORDER[b.environment];
      if (envDiff !== 0) return envDiff;
      return a.name.localeCompare(b.name, 'pt-BR');
    });
}

/**
 * Lista as conexões irmãs do mesmo grupo, excluindo a conexão atualmente selecionada.
 */
export function getSiblingConnections(
  connections: readonly ConnectionConfig[],
  current: ConnectionConfig | null,
): ConnectionConfig[] {
  if (!current) return [];
  return getGroupConnections(connections, current).filter((conn) => conn.id !== current.id);
}

export type ConnectionMetadataField = 'server' | 'database' | 'username';

export interface CopyableMetadataItem {
  field: ConnectionMetadataField;
  label: string;
  displayValue: string;
  copyValue: string | null;
  tooltip: string;
}

/**
 * Obtém o valor copiável de um metadado da conexão.
 * Retorna null quando ausente ou quando for apenas placeholder (ex.: banco padrão do servidor).
 */
export function getConnectionMetadataCopyValue(
  connection: ConnectionConfig,
  field: ConnectionMetadataField,
): string | null {
  if (field === 'server') {
    const host = connection.host.trim();
    return host.length > 0 ? `${host}:${connection.port}` : null;
  }
  if (field === 'database') {
    const database = connection.database.trim();
    return database.length > 0 ? database : null;
  }
  const username = connection.username.trim();
  return username.length > 0 ? username : null;
}

/**
 * Monta os metadados exibíveis e copiáveis dos cards de resumo da conexão.
 */
export function buildCopyableMetadataItems(
  connection: ConnectionConfig,
): Record<ConnectionMetadataField, CopyableMetadataItem> {
  const serverCopy = getConnectionMetadataCopyValue(connection, 'server');
  const databaseCopy = getConnectionMetadataCopyValue(connection, 'database');
  const usernameCopy = getConnectionMetadataCopyValue(connection, 'username');

  return {
    server: {
      field: 'server',
      label: 'Servidor',
      displayValue: serverCopy ?? 'Não informado',
      copyValue: serverCopy,
      tooltip: serverCopy
        ? 'Clique para copiar o endereço do servidor'
        : 'Servidor não informado',
    },
    database: {
      field: 'database',
      label: 'Banco de dados',
      displayValue: databaseCopy ?? 'Padrão do servidor',
      copyValue: databaseCopy,
      tooltip: databaseCopy
        ? 'Clique para copiar o nome do banco de dados'
        : 'Usando banco padrão do servidor',
    },
    username: {
      field: 'username',
      label: 'Usuário',
      displayValue: usernameCopy ?? 'Não informado',
      copyValue: usernameCopy,
      tooltip: usernameCopy
        ? 'Clique para copiar o usuário'
        : 'Usuário não informado',
    },
  };
}

/**
 * Monta o payload de teste rápido reaproveitando as credenciais protegidas no processo principal.
 */
export function buildConnectionTestPayload(
  connection: ConnectionConfig,
): ConnectionTestPayload {
  return {
    id: connection.id,
    engine: connection.engine,
    host: connection.host,
    port: connection.port,
    database: connection.database,
    username: connection.username,
    ssl: { ...connection.ssl },
    ssh: { ...connection.ssh },
  };
}

/**
 * Formata o resultado do teste de conexão em mensagem amigável para a interface.
 */
export function formatConnectionTestFeedback(result: ConnectionTestResult): {
  kind: 'success' | 'error';
  message: string;
} {
  if (result.success) {
    const latencyMs = Math.max(0, Math.round(result.latencyMs));
    const version = result.serverVersion?.trim();
    const message = version
      ? `Conexão validada com sucesso (${latencyMs} ms) • ${version}`
      : `Conexão validada com sucesso (${latencyMs} ms).`;
    return {
      kind: 'success',
      message,
    };
  }

  return {
    kind: 'error',
    message: cleanErrorMessage(
      result.message,
      'Não foi possível conectar ao servidor. Verifique os dados de acesso ou a rede.',
    ),
  };
}

/**
 * Copia texto para a área de transferência com fallback defensivo.
 * Retorna true apenas quando a cópia é confirmada.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Tenta fallback via elemento temporário quando a Clipboard API não estiver disponível.
  }

  if (typeof document === 'undefined') return false;

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const copied =
      typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}
