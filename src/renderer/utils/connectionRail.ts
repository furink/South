import type { ConnectionConfig, ConnectionStatus } from '../../shared/database';
import type { ConnectionEnvironment, DatabaseEngine } from '../../shared/ipc';

export const ENGINE_FULL_NAMES: Record<DatabaseEngine, string> = {
  postgresql: 'PostgreSQL',
  mysql: 'MySQL / MariaDB',
  mssql: 'MSSQL',
};

export const ENVIRONMENT_FULL_NAMES: Record<ConnectionEnvironment, string> = {
  development: 'Desenvolvimento',
  staging: 'Homologação',
  production: 'Produção',
};

const GENERIC_CONNECTION_NAMES = new Set([
  'dev',
  'desenvolvimento',
  'prod',
  'producao',
  'produção',
  'homol',
  'homolog',
  'homologacao',
  'homologação',
  'staging',
  'stage',
  'local',
  'localhost',
  'test',
  'teste',
  'db',
  'banco',
  'principal',
]);

/**
 * Extrai um monograma de 2 caracteres de um rótulo de texto.
 */
function extractTwoLetterMonogram(value: string): string {
  const tokens = value
    .trim()
    .split(/[\s\-_/]+/)
    .map((part) => part.replace(/[^a-zA-ZÀ-ÿ0-9]/g, ''))
    .filter(Boolean);

  if (tokens.length === 0) return 'DB';
  if (tokens.length >= 2) {
    return `${tokens[0][0].toUpperCase()}${tokens[1][0].toUpperCase()}`;
  }

  const single = tokens[0];
  if (single.length === 1) return single[0].toUpperCase();
  return `${single[0].toUpperCase()}${single[1].toLowerCase()}`;
}

/**
 * Gera o monograma inteligente para o botão compacto da barra lateral recolhida.
 * Quando o nome da conexão é genérico (ex.: "Dev", "Prod") e existe um grupo/pasta,
 * prioriza o grupo para evitar ambiguidade visual entre ambientes semelhantes.
 */
export function buildConnectionMonogram(name: string, group?: string): string {
  const normalizedName = name.trim().toLowerCase();
  const trimmedGroup = group?.trim() ?? '';

  if (trimmedGroup && GENERIC_CONNECTION_NAMES.has(normalizedName)) {
    return extractTwoLetterMonogram(trimmedGroup);
  }

  return extractTwoLetterMonogram(name || trimmedGroup || 'DB');
}

/**
 * Retorna o rótulo amigável de status da conexão para exibição na tooltip e acessibilidade.
 */
export function getConnectionStatusLabel(status: ConnectionStatus): string {
  if (status === 'connected') return 'Conectado';
  if (status === 'connecting') return 'Conectando...';
  if (status === 'error') return 'Erro ao conectar';
  return 'Desconectado';
}

export interface ConnectionTooltipData {
  group: string | null;
  name: string;
  environment: ConnectionEnvironment;
  environmentLabel: string;
  status: ConnectionStatus;
  statusLabel: string;
  engineLabel: string;
  hostPort: string;
  database: string | null;
  securityFlags: string[];
}

/**
 * Monta os dados estruturados da tooltip enriquecida exibida no modo recolhido da barra lateral.
 */
export function buildConnectionTooltipData(
  connection: ConnectionConfig,
  status: ConnectionStatus,
): ConnectionTooltipData {
  const group = connection.group?.trim() || null;
  const database = connection.database?.trim() || null;
  const securityFlags: string[] = [];

  if (connection.ssl?.enabled) {
    securityFlags.push('SSL');
  }
  if (connection.ssh?.enabled) {
    securityFlags.push('SSH');
  }

  return {
    group,
    name: connection.name,
    environment: connection.environment,
    environmentLabel: ENVIRONMENT_FULL_NAMES[connection.environment],
    status,
    statusLabel: getConnectionStatusLabel(status),
    engineLabel: ENGINE_FULL_NAMES[connection.engine],
    hostPort: `${connection.host}:${connection.port}`,
    database,
    securityFlags,
  };
}
