import type {
  GridApplyEditsRequest,
  GridEditableTableRef,
  GridRowDeletePayload,
  GridRowInsertPayload,
  GridRowUpdatePayload,
} from '../../shared/database';
import type { DatabaseEngine } from '../../shared/ipc';
import { formatQualifiedName, quoteIdentifier } from './ddlBuilder';

export type GridMutationOperation = 'delete' | 'update' | 'insert';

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

export interface BuiltParameterizedMutation {
  operation: GridMutationOperation;
  rowIndex?: number;
  draftId?: string;
  sql: string;
  params: unknown[];
  namedParams: NamedSqlParam[];
  changeCount: number;
}

export interface BuiltParameterizedMutationBatch {
  statements: BuiltParameterizedMutation[];
  deleteCount: number;
  updateCount: number;
  insertCount: number;
  updatedCells: number;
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
 * Constrói uma instrução INSERT 100% parametrizada para uma linha rascunho.
 * Colunas presentes em `omitColumns` são omitidas para respeitar DEFAULT / autoincremento do SGBD.
 */
export function buildParameterizedGridInsert(
  engine: DatabaseEngine,
  target: GridEditableTableRef,
  rowInsert: GridRowInsertPayload,
): BuiltParameterizedMutation {
  if (!rowInsert || typeof rowInsert !== 'object') {
    throw new GridEditValidationError('Registro para inserção inválido.');
  }
  const draftId = typeof rowInsert.draftId === 'string' && rowInsert.draftId.trim()
    ? rowInsert.draftId.trim()
    : 'draft';

  const qualifiedTable = formatEditableTableTarget(engine, target);
  const omitSet = new Set(
    (Array.isArray(rowInsert.omitColumns) ? rowInsert.omitColumns : [])
      .filter((col): col is string => typeof col === 'string' && col.trim().length > 0)
      .map((col) => col.trim().toLowerCase()),
  );

  const rawValues = Array.isArray(rowInsert.values) ? rowInsert.values : [];
  const params: unknown[] = [];
  const namedParams: NamedSqlParam[] = [];
  const columns: string[] = [];
  const placeholders: string[] = [];
  const seenCols = new Set<string>();
  let paramIndex = 1;

  for (const entry of rawValues) {
    const colName = assertValidIdentifier(entry?.column, 'Nome da coluna para inserção');
    const colKey = colName.toLowerCase();
    if (omitSet.has(colKey)) {
      continue;
    }
    if (seenCols.has(colKey)) {
      throw new GridEditValidationError(
        `A coluna "${colName}" foi informada mais de uma vez na mesma inserção.`,
      );
    }
    seenCols.add(colKey);

    const normalized = entry.value === undefined ? null : entry.value;
    const name = `p${paramIndex}`;
    params.push(normalized);
    namedParams.push({ name, value: normalized });

    const placeholder =
      engine === 'postgresql' ? `$${paramIndex}` : engine === 'mysql' ? '?' : `@${name}`;
    paramIndex += 1;

    columns.push(quoteIdentifier(engine, colName));
    placeholders.push(placeholder);
  }

  const sql =
    columns.length === 0
      ? engine === 'mysql'
        ? `INSERT INTO ${qualifiedTable} () VALUES ()`
        : `INSERT INTO ${qualifiedTable} DEFAULT VALUES`
      : `INSERT INTO ${qualifiedTable} (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`;

  return {
    operation: 'insert',
    draftId,
    sql,
    params,
    namedParams,
    changeCount: columns.length,
  };
}

/**
 * Constrói uma instrução DELETE 100% parametrizada para uma linha existente identificada por PK/UNIQUE.
 */
export function buildParameterizedGridDelete(
  engine: DatabaseEngine,
  target: GridEditableTableRef,
  rowDelete: GridRowDeletePayload,
): BuiltParameterizedMutation {
  if (!rowDelete || typeof rowDelete !== 'object') {
    throw new GridEditValidationError('Registro para exclusão inválido.');
  }
  if (!Array.isArray(rowDelete.keys) || rowDelete.keys.length === 0) {
    throw new GridEditValidationError(
      'Não é possível excluir registros sem as colunas de chave identificadora.',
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

  const seenKeyCols = new Set<string>();
  const whereClauses: string[] = [];
  for (const key of rowDelete.keys) {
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
    operation: 'delete',
    rowIndex: rowDelete.rowIndex,
    sql: `DELETE FROM ${qualifiedTable} WHERE ${whereClauses.join(' AND ')}`,
    params,
    namedParams,
    changeCount: 1,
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
 * Valida e gera o lote completo de mutações parametrizadas (DELETE → UPDATE → INSERT).
 * A ordem evita colisões temporárias de índice único quando há remoção/edição seguida de inserção.
 */
export function buildParameterizedGridMutationBatch(
  engine: DatabaseEngine,
  request: Omit<GridApplyEditsRequest, 'connectionId'>,
): BuiltParameterizedMutationBatch {
  if (!request || typeof request !== 'object') {
    throw new GridEditValidationError('Solicitação de alterações inválida.');
  }
  formatEditableTableTarget(engine, request.target);

  const deletes = Array.isArray(request.deletes) ? request.deletes : [];
  const updates = Array.isArray(request.updates) ? request.updates : [];
  const inserts = Array.isArray(request.inserts) ? request.inserts : [];

  if (deletes.length === 0 && updates.length === 0 && inserts.length === 0) {
    throw new GridEditValidationError('Nenhuma alteração pendente para salvar.');
  }

  const statements: BuiltParameterizedMutation[] = [];
  let updatedCells = 0;

  for (const rowDelete of deletes) {
    statements.push(buildParameterizedGridDelete(engine, request.target, rowDelete));
  }

  for (const rowUpdate of updates) {
    const built = buildParameterizedGridUpdate(engine, request.target, rowUpdate);
    updatedCells += built.changeCount;
    statements.push({
      operation: 'update',
      rowIndex: built.rowIndex,
      sql: built.sql,
      params: built.params,
      namedParams: built.namedParams,
      changeCount: built.changeCount,
    });
  }

  for (const rowInsert of inserts) {
    statements.push(buildParameterizedGridInsert(engine, request.target, rowInsert));
  }

  return {
    statements,
    deleteCount: deletes.length,
    updateCount: updates.length,
    insertCount: inserts.length,
    updatedCells,
  };
}

/**
 * Garante que cada instrução UPDATE modificou exatamente 1 registro.
 */
export function assertSingleAffectedRow(affectedRows: number, rowIndex: number): void {
  assertSingleAffectedRowForOperation(affectedRows, 'update', rowIndex);
}

/**
 * Garante que cada operação (DELETE, UPDATE ou INSERT) afetou exatamente 1 registro.
 */
export function assertSingleAffectedRowForOperation(
  affectedRows: number,
  operation: GridMutationOperation,
  rowIndex?: number,
): void {
  if (affectedRows === 1) {
    return;
  }

  const hasRow = typeof rowIndex === 'number' && Number.isInteger(rowIndex) && rowIndex >= 0;
  const rowLabel = hasRow ? ` #${rowIndex + 1}` : '';

  if (operation === 'insert') {
    if (affectedRows === 0) {
      throw new GridEditValidationError(
        'Não foi possível inserir o novo registro. Nenhuma alteração deste lote foi aplicada.',
      );
    }
    if (Number.isFinite(affectedRows) && affectedRows > 1) {
      throw new GridEditValidationError(
        `A inserção afetaria ${affectedRows} linhas em vez de 1. Por segurança, todas as alterações deste lote foram revertidas.`,
      );
    }
    throw new GridEditValidationError(
      'Não foi possível confirmar a inserção exclusiva do registro. Todas as alterações deste lote foram revertidas.',
    );
  }

  if (operation === 'delete') {
    if (affectedRows === 0) {
      throw new GridEditValidationError(
        `Registro${rowLabel} não foi encontrado para exclusão ou já foi removido por outro usuário. Nenhuma alteração deste lote foi aplicada.`,
      );
    }
    if (Number.isFinite(affectedRows) && affectedRows > 1) {
      throw new GridEditValidationError(
        `A exclusão do registro${rowLabel} afetaria ${affectedRows} linhas em vez de 1. Por segurança, todas as alterações deste lote foram revertidas.`,
      );
    }
    throw new GridEditValidationError(
      `Não foi possível confirmar a exclusão exclusiva do registro${rowLabel}. Todas as alterações deste lote foram revertidas.`,
    );
  }

  if (affectedRows === 0) {
    throw new GridEditValidationError(
      `Registro${rowLabel || ' #1'} não foi encontrado ou já foi alterado por outro usuário. Nenhuma alteração deste lote foi aplicada.`,
    );
  }
  if (Number.isFinite(affectedRows) && affectedRows > 1) {
    throw new GridEditValidationError(
      `A atualização do registro${rowLabel || ' #1'} afetaria ${affectedRows} linhas em vez de 1. Por segurança, todas as alterações deste lote foram revertidas.`,
    );
  }
  throw new GridEditValidationError(
    `Não foi possível confirmar a atualização exclusiva do registro${rowLabel || ' #1'}. Todas as alterações deste lote foram revertidas.`,
  );
}

/**
 * Formata a mensagem executiva retornada após aplicar o lote de alterações.
 */
export function formatGridApplyEditsMessage(
  updatedRows: number,
  updatedCells: number,
  inTabTransaction: boolean,
  extra?: { insertedRows?: number; deletedRows?: number },
): string {
  const insertedRows = extra?.insertedRows ?? 0;
  const deletedRows = extra?.deletedRows ?? 0;

  if (insertedRows === 0 && deletedRows === 0) {
    const rowText = updatedRows === 1 ? 'registro atualizado' : 'registros atualizados';
    const cellText = updatedCells === 1 ? 'célula' : 'células';
    if (inTabTransaction) {
      return `${updatedRows} ${rowText} (${updatedCells} ${cellText}) na transação aberta da aba.`;
    }
    return `${updatedRows} ${rowText} (${updatedCells} ${cellText}) com sucesso.`;
  }

  const parts: string[] = [];
  if (insertedRows > 0) {
    parts.push(`${insertedRows} ${insertedRows === 1 ? 'inserido' : 'inseridos'}`);
  }
  if (updatedRows > 0) {
    const cellText = updatedCells === 1 ? 'célula' : 'células';
    parts.push(
      `${updatedRows} ${updatedRows === 1 ? 'atualizado' : 'atualizados'} (${updatedCells} ${cellText})`,
    );
  }
  if (deletedRows > 0) {
    parts.push(`${deletedRows} ${deletedRows === 1 ? 'excluído' : 'excluídos'}`);
  }

  const base = parts.join(', ');
  const suffix = inTabTransaction
    ? 'na transação aberta da aba.'
    : 'com sucesso.';
  const refreshHint =
    insertedRows > 0
      ? ' Re-execute a consulta para visualizar valores gerados automaticamente.'
      : '';

  return `${base} ${suffix}${refreshHint}`;
}
