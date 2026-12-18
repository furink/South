import type { SshAuthMethod } from '../../shared/database';
import type { DatabaseEngine } from '../../shared/ipc';

/**
 * Filtra opções do combobox de forma case-insensitive por substring.
 */
export function filterComboboxOptions(options: readonly string[], query: string): string[] {
  const term = query.trim().toLowerCase();
  if (!term) return [...options];
  return options.filter((option) => option.toLowerCase().includes(term));
}

export interface DatabaseCacheKeyParams {
  connectionId?: string;
  engine: DatabaseEngine;
  host: string;
  port: string;
  username: string;
  password: string;
  sslEnabled: boolean;
  sslRejectUnauthorized: boolean;
  sshEnabled: boolean;
  sshHost: string;
  sshPort: string;
  sshUsername: string;
  sshAuthMethod: SshAuthMethod;
  sshPrivateKeyPath: string;
  sshPassword: string;
  sshPassphrase: string;
}

/**
 * Gera uma chave determinística para invalidar a lista em cache de bancos de dados
 * quando parâmetros de conexão ou túnel SSH forem alterados.
 */
export function buildDatabaseCacheKey(params: DatabaseCacheKeyParams): string {
  return JSON.stringify([
    params.connectionId ?? '',
    params.engine,
    params.host.trim(),
    params.port.trim(),
    params.username.trim(),
    params.password,
    params.sslEnabled,
    params.sslRejectUnauthorized,
    params.sshEnabled,
    params.sshEnabled ? params.sshHost.trim() : '',
    params.sshEnabled ? params.sshPort.trim() : '',
    params.sshEnabled ? params.sshUsername.trim() : '',
    params.sshEnabled ? params.sshAuthMethod : '',
    params.sshEnabled ? params.sshPrivateKeyPath.trim() : '',
    params.sshEnabled ? params.sshPassword : '',
    params.sshEnabled ? params.sshPassphrase : '',
  ]);
}
