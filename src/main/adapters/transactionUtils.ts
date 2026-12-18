import type { TransactionIsolationLevel } from '../../shared/database';

export const DEFAULT_ISOLATION_LEVEL: TransactionIsolationLevel = 'read_committed';

export function buildTabTransactionKey(connectionId: string, tabId: string): string {
  return `${connectionId}::${tabId}`;
}

export function formatSqlIsolationLevel(level: TransactionIsolationLevel): string {
  switch (level) {
    case 'read_uncommitted':
      return 'READ UNCOMMITTED';
    case 'read_committed':
      return 'READ COMMITTED';
    case 'repeatable_read':
      return 'REPEATABLE READ';
    case 'serializable':
      return 'SERIALIZABLE';
  }
}
