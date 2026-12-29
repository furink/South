import type {
  DestructiveActionPolicy,
  GridEditableColumnBinding,
  GridEditableTableRef,
  GridRowUpdatePayload,
  QueryEditabilityMetadata,
  QueryExecutionResult,
} from '../../shared/database';
import type { ConnectionEnvironment, DatabaseEngine } from '../../shared/ipc';

export interface GridStagedCellEdit {
  rowIndex: number;
  columnName: string;
  sourceColumnName: string;
  originalValue: unknown;
  newValue: unknown;
}

export interface TabGridStagingState {
  editsByCellKey: Record<string, GridStagedCellEdit>;
  isSaving: boolean;
  lastError: string | null;
  lastSuccessMessage: string | null;
}

export interface GridStagingStats {
  editedCellCount: number;
  editedRowCount: number;
  editedRowIndices: Set<number>;
}

export interface GridEditsSqlPreview {
  statements: string[];
  fullSql: string;
  rowCount: number;
  cellCount: number;
}

export interface GridSaveSecurityEvaluation {
  effectivePolicy: DestructiveActionPolicy;
  isBlocked: boolean;
  requiresConfirmation: boolean;
  requiresStrictConfirmation: boolean;
  reason?: string;
}

export function createInitialGridStagingState(): TabGridStagingState {
  return {
    editsByCellKey: {},
    isSaving: false,
    lastError: null,
    lastSuccessMessage: null,
  };
}

export function buildStagingCellKey(rowIndex: number, columnName: string): string {
  return `${rowIndex}:${columnName}`;
}

function isNullish(value: unknown): value is null | undefined {
  return value === null || value === undefined;
}

function normalizeComparableValue(value: unknown): unknown {
  if (isNullish(value)) {
    return null;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? String(value) : value.toISOString();
  }
  return value;
}

/**
 * Compara dois valores de célula preservando a distinção explícita entre NULL e string vazia ("").
 */
export function areGridCellValuesEqual(original: unknown, candidate: unknown): boolean {
  const a = normalizeComparableValue(original);
  const b = normalizeComparableValue(candidate);

  if (a === null && b === null) {
    return true;
  }
  if (a === null || b === null) {
    // NULL !== "" e NULL !== qualquer valor preenchido
    return false;
  }
  if (Object.is(a, b)) {
    return true;
  }
  if (typeof a === 'object' && typeof b === 'object') {
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  }
  return false;
}

const NUMERIC_DATA_TYPE_RE =
  /\b(int|integer|smallint|bigint|tinyint|mediumint|numeric|decimal|dec|float|double|real|money|smallmoney|serial|bigserial|smallserial|number)\b/i;

const BOOLEAN_DATA_TYPE_RE = /\b(bool|boolean|bit)\b/i;

const JSON_DATA_TYPE_RE = /\b(json|jsonb)\b/i;

/**
 * Converte o texto digitado no editor inline preservando tipos numéricos/booleanos quando aplicável.
 * Nunca converte string vazia ("") para NULL; NULL só é definido via ação explícita.
 */
export function coerceInlineInputValue(
  rawText: string,
  originalValue: unknown,
  dataType?: string,
): unknown {
  if (rawText === '') {
    return '';
  }

  const trimmed = rawText.trim();
  const isBooleanHint =
    typeof originalValue === 'boolean' || (Boolean(dataType) && BOOLEAN_DATA_TYPE_RE.test(dataType!));

  if (isBooleanHint) {
    const lower = trimmed.toLowerCase();
    if (lower === 'true' || lower === 'verdadeiro' || lower === '1') {
      return true;
    }
    if (lower === 'false' || lower === 'falso' || lower === '0') {
      return false;
    }
  }

  const isNumericHint =
    typeof originalValue === 'number' || (Boolean(dataType) && NUMERIC_DATA_TYPE_RE.test(dataType!));

  if (isNumericHint && /^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) {
      const isIntegerLiteral = !trimmed.includes('.');
      if (!isIntegerLiteral || Number.isSafeInteger(parsed)) {
        return parsed;
      }
    }
  }

  const isJsonObjectOriginal =
    originalValue !== null &&
    typeof originalValue === 'object' &&
    !(originalValue instanceof Date);
  const isJsonHint = isJsonObjectOriginal || (Boolean(dataType) && JSON_DATA_TYPE_RE.test(dataType!));

  if (isJsonHint && isJsonObjectOriginal) {
    try {
      const parsed = JSON.parse(rawText);
      if (parsed !== null && typeof parsed === 'object') {
        return parsed;
      }
    } catch {
      // Mantém texto bruto caso o usuário esteja editando ou prefira enviar como string
    }
  }

  return rawText;
}

/**
 * Converte um valor de célula para representação textual editável no input inline ou painel de valor.
 */
export function formatValueForInlineEditor(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? String(value) : value.toISOString();
  }
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

/**
 * Obtém o binding de editabilidade para uma coluna do resultado.
 */
export function getColumnEditabilityBinding(
  editability: QueryEditabilityMetadata | undefined,
  resultColumnName: string,
): GridEditableColumnBinding | null {
  if (!editability) return null;
  return (
    editability.columns.find((col) => col.resultColumnName === resultColumnName) ??
    editability.columns.find(
      (col) => col.resultColumnName.toLowerCase() === resultColumnName.toLowerCase(),
    ) ??
    null
  );
}

/**
 * Verifica se uma coluna específica do resultado pode ser editada inline.
 */
export function evaluateCellEditability(
  editability: QueryEditabilityMetadata | undefined,
  resultColumnName: string,
): {
  editable: boolean;
  reason?: string;
  binding?: GridEditableColumnBinding;
} {
  if (!editability || !editability.editable) {
    return {
      editable: false,
      reason:
        editability?.reason ??
        'Somente leitura: este resultado não permite edição direta de registros.',
    };
  }

  const binding = getColumnEditabilityBinding(editability, resultColumnName);
  if (!binding) {
    return {
      editable: false,
      reason: 'Somente leitura: não foi possível vincular esta coluna à tabela de origem.',
    };
  }

  if (!binding.editable) {
    return {
      editable: false,
      reason:
        binding.readOnlyReason ??
        'Esta coluna é somente leitura neste resultado e não pode ser editada.',
      binding,
    };
  }

  return { editable: true, binding };
}

/**
 * Aplica ou remove (caso retorne ao valor original) uma alteração no staging local da aba.
 */
export function stageGridCellEdit(
  state: TabGridStagingState | undefined,
  params: {
    rowIndex: number;
    columnName: string;
    sourceColumnName: string;
    originalValue: unknown;
    newValue: unknown;
  },
): TabGridStagingState {
  const base = state ?? createInitialGridStagingState();
  const key = buildStagingCellKey(params.rowIndex, params.columnName);
  const nextEdits = { ...base.editsByCellKey };

  if (areGridCellValuesEqual(params.originalValue, params.newValue)) {
    delete nextEdits[key];
  } else {
    nextEdits[key] = {
      rowIndex: params.rowIndex,
      columnName: params.columnName,
      sourceColumnName: params.sourceColumnName,
      originalValue: params.originalValue,
      newValue: params.newValue,
    };
  }

  return {
    ...base,
    editsByCellKey: nextEdits,
    lastError: null,
    lastSuccessMessage: null,
  };
}

/**
 * Reverte uma única célula alterada de volta ao seu valor original.
 */
export function revertGridCellEdit(
  state: TabGridStagingState | undefined,
  rowIndex: number,
  columnName: string,
): TabGridStagingState {
  const base = state ?? createInitialGridStagingState();
  const key = buildStagingCellKey(rowIndex, columnName);
  if (!(key in base.editsByCellKey)) {
    return base;
  }
  const nextEdits = { ...base.editsByCellKey };
  delete nextEdits[key];
  return {
    ...base,
    editsByCellKey: nextEdits,
    lastError: null,
  };
}

/**
 * Descarta todas as alterações pendentes do staging.
 */
export function revertAllGridEdits(): TabGridStagingState {
  return createInitialGridStagingState();
}

/**
 * Calcula estatísticas de células e linhas pendentes no staging.
 */
export function getGridStagingStats(
  state: TabGridStagingState | undefined,
): GridStagingStats {
  if (!state) {
    return { editedCellCount: 0, editedRowCount: 0, editedRowIndices: new Set() };
  }
  const edits = Object.values(state.editsByCellKey);
  const editedRowIndices = new Set<number>();
  for (const edit of edits) {
    editedRowIndices.add(edit.rowIndex);
  }
  return {
    editedCellCount: edits.length,
    editedRowCount: editedRowIndices.size,
    editedRowIndices,
  };
}

export function hasPendingGridEdits(state: TabGridStagingState | undefined): boolean {
  if (!state) return false;
  return Object.keys(state.editsByCellKey).length > 0;
}

/**
 * Retorna o valor efetivo da célula (valor em staging se editado, senão o valor original da linha).
 */
export function getEffectiveCellValue(
  rows: readonly Record<string, unknown>[],
  state: TabGridStagingState | undefined,
  rowIndex: number,
  columnName: string,
): unknown {
  const key = buildStagingCellKey(rowIndex, columnName);
  if (state && key in state.editsByCellKey) {
    return state.editsByCellKey[key].newValue;
  }
  return rows[rowIndex]?.[columnName];
}

function summarizeValueForTooltip(value: unknown): string {
  if (value === null || value === undefined) {
    return 'NULL';
  }
  if (value === '') {
    return '"" (texto vazio)';
  }
  if (typeof value === 'boolean') {
    return value ? 'Verdadeiro' : 'Falso';
  }
  const text =
    typeof value === 'object'
      ? (() => {
          try {
            return JSON.stringify(value);
          } catch {
            return String(value);
          }
        })()
      : String(value);
  const compact = text.replace(/\s+/g, ' ').trim();
  const clipped = compact.length > 120 ? `${compact.slice(0, 117)}…` : compact;
  return `"${clipped}"`;
}

/**
 * Formata o texto de tooltip para célula editada, destacando o valor original antes da alteração.
 */
export function formatOriginalValueTooltip(
  originalValue: unknown,
  currentValue: unknown,
): string {
  return `Alterado • Valor original: ${summarizeValueForTooltip(originalValue)} → Novo: ${summarizeValueForTooltip(currentValue)}`;
}

/**
 * Agrupa as edições do staging por registro e gera o payload pronto para persistência IPC.
 * Utiliza sempre os valores originais das colunas de chave para compor o WHERE com segurança.
 */
export function buildGridRowUpdatesPayload(
  result: QueryExecutionResult,
  staging: TabGridStagingState | undefined,
): GridRowUpdatePayload[] {
  const editability = result.editability;
  if (!editability?.editable || !editability.target || !staging) {
    return [];
  }

  const editsByRow = new Map<number, GridStagedCellEdit[]>();
  for (const edit of Object.values(staging.editsByCellKey)) {
    const list = editsByRow.get(edit.rowIndex) ?? [];
    list.push(edit);
    editsByRow.set(edit.rowIndex, list);
  }

  const sortedRowIndices = Array.from(editsByRow.keys()).sort((a, b) => a - b);
  const payload: GridRowUpdatePayload[] = [];

  for (const rowIndex of sortedRowIndices) {
    const row = result.rows[rowIndex];
    if (!row) continue;

    const rowEdits = editsByRow.get(rowIndex) ?? [];
    if (rowEdits.length === 0) continue;

    const keys = editability.keyColumns.map((sourceKeyCol, idx) => {
      const resultKeyCol = editability.keyResultColumns[idx] ?? sourceKeyCol;
      return {
        column: sourceKeyCol,
        value: row[resultKeyCol] === undefined ? null : row[resultKeyCol],
      };
    });

    const changes = rowEdits.map((edit) => ({
      column: edit.sourceColumnName,
      value: edit.newValue === undefined ? null : edit.newValue,
    }));

    payload.push({
      rowIndex,
      keys,
      changes,
    });
  }

  return payload;
}

export function quotePreviewIdentifier(engine: DatabaseEngine, identifier: string): string {
  if (engine === 'mysql') {
    return `\`${identifier.replace(/`/g, '``')}\``;
  }
  if (engine === 'mssql') {
    return `[${identifier.replace(/\]/g, ']]')}]`;
  }
  return `"${identifier.replace(/"/g, '""')}"`;
}

export function formatPreviewTableTarget(
  engine: DatabaseEngine,
  target: GridEditableTableRef,
): string {
  const table = quotePreviewIdentifier(engine, target.table);
  const schema = target.schema?.trim() ? quotePreviewIdentifier(engine, target.schema.trim()) : null;
  const database = target.database?.trim()
    ? quotePreviewIdentifier(engine, target.database.trim())
    : null;

  if (engine === 'postgresql') {
    return schema ? `${schema}.${table}` : table;
  }

  if (engine === 'mysql') {
    const qualifier = schema ?? database;
    return qualifier ? `${qualifier}.${table}` : table;
  }

  if (database && schema) {
    return `${database}.${schema}.${table}`;
  }
  if (database) {
    return `${database}..${table}`;
  }
  return schema ? `${schema}.${table}` : table;
}

export function formatSqlLiteralForPreview(engine: DatabaseEngine, value: unknown): string {
  if (value === null || value === undefined) {
    return 'NULL';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : `'${String(value)}'`;
  }
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (typeof value === 'boolean') {
    if (engine === 'mssql') {
      return value ? '1' : '0';
    }
    return value ? 'TRUE' : 'FALSE';
  }
  if (value instanceof Date) {
    const iso = Number.isNaN(value.getTime()) ? String(value) : value.toISOString();
    return `'${iso.replace(/'/g, "''")}'`;
  }
  if (typeof value === 'object') {
    try {
      const json = JSON.stringify(value);
      return `'${json.replace(/'/g, "''")}'`;
    } catch {
      return `'${String(value).replace(/'/g, "''")}'`;
    }
  }
  return `'${String(value).replace(/'/g, "''")}'`;
}

/**
 * Gera a prévia legível dos comandos UPDATE para o modal "Ver SQL" e confirmação de Produção.
 * Apenas para inspeção visual e cópia; a persistência real utiliza 100% consultas parametrizadas no main.
 */
export function buildGridEditsPreviewSql(params: {
  engine: DatabaseEngine;
  result: QueryExecutionResult | null;
  staging: TabGridStagingState | undefined;
}): GridEditsSqlPreview {
  const { engine, result, staging } = params;
  if (!result?.editability?.editable || !result.editability.target || !staging) {
    return { statements: [], fullSql: '', rowCount: 0, cellCount: 0 };
  }

  const updates = buildGridRowUpdatesPayload(result, staging);
  if (updates.length === 0) {
    return { statements: [], fullSql: '', rowCount: 0, cellCount: 0 };
  }

  const tableTarget = formatPreviewTableTarget(engine, result.editability.target);
  const statements: string[] = [];
  let cellCount = 0;

  for (const rowUpdate of updates) {
    cellCount += rowUpdate.changes.length;
    const setClauses = rowUpdate.changes.map(
      (change) =>
        `${quotePreviewIdentifier(engine, change.column)} = ${formatSqlLiteralForPreview(engine, change.value)}`,
    );
    const whereClauses = rowUpdate.keys.map((key) => {
      const quoted = quotePreviewIdentifier(engine, key.column);
      if (key.value === null || key.value === undefined) {
        return `${quoted} IS NULL`;
      }
      return `${quoted} = ${formatSqlLiteralForPreview(engine, key.value)}`;
    });

    statements.push(
      `UPDATE ${tableTarget} SET ${setClauses.join(', ')} WHERE ${whereClauses.join(' AND ')};`,
    );
  }

  return {
    statements,
    fullSql: statements.join('\n'),
    rowCount: updates.length,
    cellCount,
  };
}

/**
 * Aplica de forma imutável as edições salvas às linhas em memória do resultado da aba.
 */
export function applyStagedEditsToResult(
  result: QueryExecutionResult,
  staging: TabGridStagingState | undefined,
): QueryExecutionResult {
  if (!staging || !hasPendingGridEdits(staging)) {
    return result;
  }

  const editsByRow = new Map<number, GridStagedCellEdit[]>();
  for (const edit of Object.values(staging.editsByCellKey)) {
    const list = editsByRow.get(edit.rowIndex) ?? [];
    list.push(edit);
    editsByRow.set(edit.rowIndex, list);
  }

  const nextRows = result.rows.map((row, rowIdx) => {
    const edits = editsByRow.get(rowIdx);
    if (!edits || edits.length === 0) {
      return row;
    }
    const nextRow = { ...row };
    for (const edit of edits) {
      nextRow[edit.columnName] = edit.newValue === undefined ? null : edit.newValue;
    }
    return nextRow;
  });

  return {
    ...result,
    rows: nextRows,
  };
}

/**
 * Avalia a política de segurança REC-015 aplicável ao salvamento de edições inline da grade.
 */
export function resolveGridSaveSecurityPolicy(params: {
  environment: ConnectionEnvironment;
  destructivePolicies: Record<ConnectionEnvironment, DestructiveActionPolicy>;
  connectionPolicyOverride?: DestructiveActionPolicy;
}): GridSaveSecurityEvaluation {
  const { environment, destructivePolicies, connectionPolicyOverride } = params;
  const effectivePolicy = connectionPolicyOverride ?? destructivePolicies[environment];

  if (effectivePolicy === 'block') {
    return {
      effectivePolicy,
      isBlocked: true,
      requiresConfirmation: true,
      requiresStrictConfirmation: false,
      reason:
        'A política de segurança ativa para esta conexão bloqueia alterações diretas de dados.',
    };
  }

  if (environment === 'production') {
    if (effectivePolicy === 'strict_confirm') {
      return {
        effectivePolicy,
        isBlocked: false,
        requiresConfirmation: true,
        requiresStrictConfirmation: true,
        reason:
          'Conexão marcada como Produção: revise os comandos gerados e digite CONFIRMAR para aplicar as alterações.',
      };
    }
    if (effectivePolicy === 'confirm') {
      return {
        effectivePolicy,
        isBlocked: false,
        requiresConfirmation: true,
        requiresStrictConfirmation: false,
        reason:
          'Conexão marcada como Produção: revise e confirme os comandos antes de aplicar as alterações.',
      };
    }
  } else if (connectionPolicyOverride === 'strict_confirm') {
    return {
      effectivePolicy,
      isBlocked: false,
      requiresConfirmation: true,
      requiresStrictConfirmation: true,
      reason:
        'Política reforçada ativa nesta conexão: revise os comandos gerados e digite CONFIRMAR para prosseguir.',
    };
  }

  return {
    effectivePolicy,
    isBlocked: false,
    requiresConfirmation: false,
    requiresStrictConfirmation: false,
  };
}
