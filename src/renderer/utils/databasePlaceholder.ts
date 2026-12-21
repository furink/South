import type { DatabaseEngine } from '../../shared/ipc';

/** Placeholder orientativo do campo Banco de dados, conforme o motor selecionado. */
export function getDatabasePlaceholder(engine: DatabaseEngine): string {
  switch (engine) {
    case 'postgresql':
      return 'Opcional. Ex.: postgres';
    case 'mysql':
      return 'Opcional. Ex.: mysql';
    case 'mssql':
      return 'Opcional. Ex.: master';
    default:
      return 'Opcional. Informe o nome do banco';
  }
}