import type {
  GridApplyEditsRequest,
  GridEditableTableRef,
  GridRowUpdatePayload,
} from '../../shared/database';
import type { DatabaseEngine } from '../../shared/ipc';
import { formatQualifiedName, quoteIdentifier } from './ddlBuilder';

export interface NamedSqlParam {
  name: string;
  value: unknown;
}

export interface BuiltParameterizedUpdate {
  rowIndex: number;
  sql: string;
  params: unknown[];
  namedParams: NamedSqlParam[];
  changeCount: number;
}

/**
 * Erro funcional de validação ou integridade de edição inline na grade.
 * Mantido intacto sem sanitização genérica para preservar mensagens claras ao usuário.
 */
export class GridEditValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GridEditValidationError';
  }
}

function assertValidIdentifier(value: unknown, label: string): string {
  if (typeof value !== 'string') {
    throw new GridEditValidationError(`${label} inválido para a atualização.`);
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes('\0')) {
    throw new GridEditValidationError(`${label} inválido para a atualização.`);
  }
  return trimmed;
}

function assertOptionalIdentifier(value: unknown, label: string): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new GridEditValidationError(`${label} inválido para a atualização.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  if (trimmed.includes('\0')) {
    throw new GridEditValidationError(`${label} inválido para a atualização.`);
  }
  return trimmed;
}

/**
 * Formata a referência completa da tabela alvo conforme o dialeto do SGBD.
 */
export function formatEditableTableTarget(
  engine: DatabaseEngine,
  target: GridEditableTableRef,
): string {
  const table = assertValidIdentifier(target?.table, 'Nome da tabela');
  const schema = assertOptionalIdentifier(target?.schema, 'Nome do esquema');
  const database = assertOptionalIdentifier(target?.database, 'Nome da base de dados');

  if (engine === 'postgresql') {
    return formatQualifiedName('postgresql', table, schema);
  }

  if (engine === 'mysql') {
    return formatQualifiedName('mysql', table, schema ?? database);
  }

  // MSSQL suporta qualificação de 1, 2 ou 3 partes (incluindo [db]..[tabela]).
  if (database && schema) {
    return `${quoteIdentifier('mssql', database)}.${quoteIdentifier('mssql', schema)}.${quoteIdentifier('mssql', table)}`;
  }
  if (database) {
    return `${quoteIdentifier('mssql', database)}..${quoteIdentifier('mssql', table)}`;
  }
  return formatQualifiedName('mssql', table, schema);
}

/**
 * Constrói uma instrução UPDATE 100% parametrizada para uma linha modificada.
 * Placeholders por motor: PostgreSQL ($1), MySQL/MariaDB (?), MSSQL (@p1).
 */
export function buildParameterizedGridUpdate(
  engine: DatabaseEngine,
  target: GridEditableTableRef,
  rowUpdate: GridRowUpdatePayload,
): BuiltParameterizedUpdate {
  if (!rowUpdate || typeof rowUpdate !== 'object') {
    throw new GridEditValidationError('Registro de alteração inválido.');
  }
  if (!Array.isArray(rowUpdate.changes) || rowUpdate.changes.length === 0) {
    throw new GridEditValidationError('Nenhuma coluna alterada foi informada para o registro.');
  }
  if (!Array.isArray(rowUpdate.keys) || rowUpdate.keys.length === 0) {
    throw new GridEditValidationError(
      'Não é possível salvar alterações sem as colunas de chave identificadora.',
    );
  }

  const qualifiedTable = formatEditableTableTarget(engine, target);
  const params: unknown[] = [];
  const namedParams: NamedSqlParam[] = [];
  let paramIndex = 1;

  const pushParam = (rawValue: unknown): string => {
    const normalized = rawValue === undefined ? null : rawValue;
    const name = `p${paramIndex}`;
    params.push(normalized);
    namedParams.push({ name, value: normalized });

    const placeholder =
      engine === 'postgresql' ? `$${paramIndex}` : engine === 'mysql' ? '?' : `@${name}`;
    paramIndex += 1;
    return placeholder;
  };

  const seenChangeCols = new Set<string>();
  const setClauses: string[] = [];
  for (const change of rowUpdate.changes) {
    const colName = assertValidIdentifier(change?.column, 'Nome da coluna alterada');
    const colKey = colName.toLowerCase();
    if (seenChangeCols.has(colKey)) {
      throw new GridEditValidationError(
        `A coluna "${colName}" foi informada mais de uma vez na mesma alteração.`,
      );
    }
    seenChangeCols.add(colKey);
    const placeholder = pushParam(change.value);
    setClauses.push(`${quoteIdentifier(engine, colName)} = ${placeholder}`);
  }

  const seenKeyCols = new Set<string>();
  const whereClauses: string[] = [];
  for (const key of rowUpdate.keys) {
    const colName = assertValidIdentifier(key?.column, 'Nome da coluna de chave');
    const colKey = colName.toLowerCase();
    if (seenKeyCols.has(colKey)) {
      throw new GridEditValidationError(
        `A coluna de chave "${colName}" foi informada mais de uma vez para o mesmo registro.`,
      );
    }
    seenKeyCols.add(colKey);

    if (key.value === null || key.value === undefined) {
      whereClauses.push(`${quoteIdentifier(engine, colName)} IS NULL`);
    } else {
      const placeholder = pushParam(key.value);
      whereClauses.push(`${quoteIdentifier(engine, colName)} = ${placeholder}`);
    }
  }

  return {
    rowIndex: rowUpdate.rowIndex,
    sql: `UPDATE ${qualifiedTable} SET ${setClauses.join(', ')} WHERE ${whereClauses.join(' AND ')}`,
    params,
    namedParams,
    changeCount: rowUpdate.changes.length,
  };
}

/**
 * Valida e gera todo o lote de comandos UPDATE parametrizados antes de tocar no banco.
 */
export function buildParameterizedGridUpdateBatch(
  engine: DatabaseEngine,
  request: Omit<GridApplyEditsRequest, 'connectionId'>,
): BuiltParameterizedUpdate[] {
  if (!request || typeof request !== 'object') {
    throw new GridEditValidationError('Solicitação de atualização inválida.');
  }
  // Valida o alvo mesmo antes de iterar nas linhas.
  formatEditableTableTarget(engine, request.target);

  if (!Array.isArray(request.updates) || request.updates.length === 0) {
    throw new GridEditValidationError('Nenhuma alteração pendente para salvar.');
  }

  return request.updates.map((rowUpdate) =>
    buildParameterizedGridUpdate(engine, request.target, rowUpdate),
  );
}

/**
 * Garante que cada instrução UPDATE modificou exatamente 1 registro.
 */
export function assertSingleAffectedRow(affectedRows: number, rowIndex: number): void {
  if (affectedRows === 1) {
    return;
  }
  const rowLabel = Number.isInteger(rowIndex) && rowIndex >= 0 ? rowIndex + 1 : 1;
  if (affectedRows === 0) {
    throw new GridEditValidationError(
      `Registro #${rowLabel} não foi encontrado ou já foi alterado por outro usuário. Nenhuma alteração deste lote foi aplicada.`,
    );
  }
  if (Number.isFinite(affectedRows) && affectedRows > 1) {
    throw new GridEditValidationError(
      `A atualização do registro #${rowLabel} afetaria ${affectedRows} linhas em vez de 1. Por segurança, todas as alterações deste lote foram revertidas.`,
    );
  }
  throw new GridEditValidationError(
    `Não foi possível confirmar a atualização exclusiva do registro #${rowLabel}. Todas as alterações deste lote foram revertidas.`,
  );
}

/**
 * Formata a mensagem executiva retornada após aplicar o lote de alterações.
 */
export function formatGridApplyEditsMessage(
  updatedRows: number,
  updatedCells: number,
  inTabTransaction: boolean,
): string {
  const rowText = updatedRows === 1 ? 'registro atualizado' : 'registros atualizados';
  const cellText = updatedCells === 1 ? 'célula' : 'células';
  if (inTabTransaction) {
    return `${updatedRows} ${rowText} (${updatedCells} ${cellText}) na transação aberta da aba.`;
  }
  return `${updatedRows} ${rowText} (${updatedCells} ${cellText}) com sucesso.`;
}
