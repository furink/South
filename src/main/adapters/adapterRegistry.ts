import type { DatabaseAdapter } from '../../shared/database';
import type { DatabaseEngine } from '../../shared/ipc';

interface ErrorWithCode {
  code?: string;
  message?: string;
}

/**
 * Converte erros técnicos de drivers em mensagens claras e amigáveis para o usuário final.
 */
/** Reúne mensagens e números de erro do SQL Server em erros aninhados (originalError, precedingErrors). */
function collectNestedErrors(root: unknown): { messages: string[]; numbers: number[] } {
  const messages: string[] = [];
  const numbers: number[] = [];
  const seen = new Set<unknown>();
  const visit = (node: unknown, depth: number): void => {
    if (!node || typeof node !== 'object' || seen.has(node) || depth > 4) return;
    seen.add(node);
    const n = node as Record<string, unknown>;
    if (typeof n.message === 'string') messages.push(n.message);
    if (typeof n.number === 'number') numbers.push(n.number);
    visit(n.originalError, depth + 1);
    visit(n.info, depth + 1);
    if (Array.isArray(n.precedingErrors)) n.precedingErrors.forEach((e) => visit(e, depth + 1));
  };
  visit(root, 0);
  return { messages, numbers };
}

export function sanitizeDatabaseError(error: unknown): string {
  const err = (error ?? {}) as ErrorWithCode;
  const code = String(err.code ?? '').toUpperCase();
  const nested = collectNestedErrors(err);
  const message = nested.messages.join(' | ').toLowerCase();
  const isMissingDatabase = nested.numbers.includes(4060);

  if (code === 'ECONNREFUSED' || message.includes('econnrefused')) {
    return 'Não foi possível alcançar o servidor na porta informada. Verifique se o serviço está ativo e acessível.';
  }
  if (code === 'ETIMEDOUT' || message.includes('timeout') || message.includes('timed out')) {
    return 'Tempo esgotado ao aguardar resposta do servidor. Verifique endereço, porta e regras de rede.';
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || message.includes('getaddrinfo')) {
    return 'Endereço do servidor não encontrado. Verifique o nome ou IP configurado.';
  }
  if (
    isMissingDatabase ||
    code === '3D000' ||
    code === 'ER_BAD_DB_ERROR' ||
    message.includes('does not exist') ||
    message.includes('unknown database') ||
    message.includes('cannot open database')
  ) {
    return 'O banco de dados informado não foi encontrado no servidor.';
  }
  if (
    code === '28P01' ||
    code === '28000' ||
    code === 'ER_ACCESS_DENIED_ERROR' ||
    code === 'ELOGIN' ||
    message.includes('password authentication failed') ||
    message.includes('access denied') ||
    message.includes('login failed')
  ) {
    return 'Usuário ou senha inválidos para o servidor de banco de dados.';
  }
  if (
    message.includes('certificate') ||
    message.includes('self-signed') ||
    message.includes('ssl') ||
    message.includes('tls')
  ) {
    return 'Falha na negociação SSL/TLS. Verifique as opções de certificado seguro da conexão.';
  }
  if (err.message) {
    const normalized = err.message
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('at '))
      .join(' ')
      .trim();
    if (normalized) {
      return normalized.length <= 320 ? normalized : `${normalized.slice(0, 319)}…`;
    }
  }
  return 'Não foi possível concluir a operação no servidor de banco de dados.';
}

export class AdapterRegistry {
  private readonly adapters: Map<DatabaseEngine, DatabaseAdapter>;

  constructor(adapterList: DatabaseAdapter[]) {
    this.adapters = new Map(adapterList.map((adapter) => [adapter.engine, adapter]));
  }

  get(engine: DatabaseEngine): DatabaseAdapter {
    const adapter = this.adapters.get(engine);
    if (!adapter) {
      throw new Error(`Motor de banco de dados não suportado: ${engine}.`);
    }
    return adapter;
  }
}
