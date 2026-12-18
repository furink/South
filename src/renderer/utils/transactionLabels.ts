import type {
  TransactionIsolationLevel,
  TransactionLogEntryType,
  TransactionMode,
} from '../../shared/database';

export const TRANSACTION_MODE_OPTIONS: ReadonlyArray<{
  value: TransactionMode;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    value: 'auto',
    label: 'Auto-commit',
    shortLabel: 'Auto',
    description: 'Confirma cada comando imediatamente após a execução.',
  },
  {
    value: 'manual',
    label: 'Commit manual',
    shortLabel: 'Manual',
    description: 'Mantém a transação aberta até confirmar ou reverter manualmente.',
  },
  {
    value: 'smart',
    label: 'Commit inteligente',
    shortLabel: 'Inteligente',
    description:
      'Executa leituras livremente e abre transação automaticamente ao alterar dados ou estrutura.',
  },
];

export const TRANSACTION_ISOLATION_OPTIONS: ReadonlyArray<{
  value: TransactionIsolationLevel;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    value: 'read_uncommitted',
    label: 'Read Uncommitted',
    shortLabel: 'Read Uncommitted',
    description: 'Permite leitura de dados ainda não confirmados por outras sessões.',
  },
  {
    value: 'read_committed',
    label: 'Read Committed',
    shortLabel: 'Read Committed',
    description: 'Lê apenas dados já confirmados (padrão recomendado).',
  },
  {
    value: 'repeatable_read',
    label: 'Repeatable Read',
    shortLabel: 'Repeatable Read',
    description: 'Garante leituras consistentes dos mesmos registros durante toda a transação.',
  },
  {
    value: 'serializable',
    label: 'Serializable',
    shortLabel: 'Serializable',
    description: 'Isolamento máximo, como se as transações ocorressem em sequência estrita.',
  },
];

export function getTransactionModeLabel(mode: TransactionMode): string {
  return TRANSACTION_MODE_OPTIONS.find((opt) => opt.value === mode)?.label ?? 'Auto-commit';
}

export function getTransactionModeShortLabel(mode: TransactionMode): string {
  return TRANSACTION_MODE_OPTIONS.find((opt) => opt.value === mode)?.shortLabel ?? 'Auto';
}

export function getIsolationLevelLabel(level: TransactionIsolationLevel): string {
  return (
    TRANSACTION_ISOLATION_OPTIONS.find((opt) => opt.value === level)?.label ?? 'Read Committed'
  );
}

export const TRANSACTION_LOG_TYPE_LABELS: Record<TransactionLogEntryType, string> = {
  SELECT: 'Consulta',
  INSERT: 'Inserção',
  UPDATE: 'Atualização',
  DELETE: 'Exclusão',
  DDL: 'Estrutura',
  BEGIN: 'Início',
  COMMIT: 'Commit',
  ROLLBACK: 'Rollback',
  ISOLATION: 'Isolamento',
  OTHER: 'Comando',
};

export function formatTransactionTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  return date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatTransactionDuration(durationMs: number): string {
  if (!Number.isFinite(durationMs) || durationMs < 0) return '—';
  if (durationMs < 1000) return `${Math.round(durationMs)} ms`;
  return `${(durationMs / 1000).toFixed(2).replace('.', ',')} s`;
}
