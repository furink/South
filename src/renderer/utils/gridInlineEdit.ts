import type {
  DestructiveActionPolicy,
  GridEditableColumnBinding,
  GridEditableTableRef,
  GridRowDeletePayload,
  GridRowInsertPayload,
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

export interface GridStagedInsertedRow {
  draftId: string;
  /** Valores efetivos por nome de coluna do resultado. */
  values: Record<string, unknown>;
  /** Colunas marcadas para omitir no INSERT (DEFAULT / autoincremento nativo do SGBD). */
  useDefaultColumns: Record<string, boolean>;
  /** Índice da linha original quando criada por duplicação. */
  sourceRowIndex?: number;
  /** Índice após o qual a linha rascunho foi criada (referência visual). */
  insertAfterRowIndex?: number | null;
}

export interface TabGridStagingState {
  editsByCellKey: Record<string, GridStagedCellEdit>;
  insertedRows?: GridStagedInsertedRow[];
  deletedRowIndices?: Record<number, true>;
  isSaving: boolean;
  lastError: string | null;
  lastSuccessMessage: string | null;
}

export interface GridStagingStats {
  editedCellCount: number;
  editedRowCount: number;
  insertedRowCount: number;
  deletedRowCount: number;
  totalPendingCount: number;
  editedRowIndices: Set<number>;
  deletedRowIndices: Set<number>;
}

export interface GridEditsSqlPreview {
  statements: string[];
  fullSql: string;
  rowCount: number;
  cellCount: number;
  insertCount: number;
  updateCount: number;
  deleteCount: number;
}

export interface GridSaveSecurityEvaluation {
  effectivePolicy: DestructiveActionPolicy;
  isBlocked: boolean;
  requiresConfirmation: boolean;
  requiresStrictConfirmation: boolean;
  hasDeletes: boolean;
  reason?: string;
}

let draftSeq = 0;

export function createGridDraftRowId(): string {
  draftSeq += 1;
  return `draft-${Date.now().toString(36)}-${draftSeq}`;
}

export function createInitialGridStagingState(): TabGridStagingState {
  return {
    editsByCellKey: {},
    insertedRows: [],
    deletedRowIndices: {},
    isSaving: false,
    lastError: null,
    lastSuccessMessage: null,
  };
}

export function buildStagingCellKey(rowIndex: number, columnName: string): string {
  return `${rowIndex}:${columnName}`;
}

function getInsertedRows(state: TabGridStagingState | undefined): GridStagedInsertedRow[] {
  return Array.isArray(state?.insertedRows) ? state!.insertedRows! : [];
}

function getDeletedMap(state: TabGridStagingState | undefined): Record<number, true> {
  return state?.deletedRowIndices && typeof state.deletedRowIndices === 'object'
    ? state.deletedRowIndices
    : {};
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
    insertedRows: getInsertedRows(base),
    deletedRowIndices: getDeletedMap(base),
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
    insertedRows: getInsertedRows(base),
    deletedRowIndices: getDeletedMap(base),
    lastError: null,
  };
}

/**
 * Cria uma nova linha rascunho em staging respeitando colunas com DEFAULT / autoincremento.
 */
export function insertGridDraftRow(
  state: TabGridStagingState | undefined,
  editability: QueryEditabilityMetadata,
  options?: { draftId?: string; insertAfterRowIndex?: number | null },
): { state: TabGridStagingState; draftRow: GridStagedInsertedRow } {
  const base = state ?? createInitialGridStagingState();
  const values: Record<string, unknown> = {};
  const useDefaultColumns: Record<string, boolean> = {};

  for (const col of editability.columns) {
    if (!col.editable) continue;
    values[col.resultColumnName] = null;
    if (col.isAutoIncrement || col.hasDefault) {
      useDefaultColumns[col.resultColumnName] = true;
    }
  }

  const draftRow: GridStagedInsertedRow = {
    draftId: options?.draftId ?? createGridDraftRowId(),
    values,
    useDefaultColumns,
    insertAfterRowIndex: options?.insertAfterRowIndex ?? null,
  };

  return {
    draftRow,
    state: {
      ...base,
      insertedRows: [...getInsertedRows(base), draftRow],
      deletedRowIndices: getDeletedMap(base),
      lastError: null,
      lastSuccessMessage: null,
    },
  };
}

function shouldClearColumnOnDuplicate(col: GridEditableColumnBinding): boolean {
  if (col.isAutoIncrement || col.isKeyColumn || col.isUnique) {
    return true;
  }
  // Fallback defensivo para chave corporativa R_E_C_N_O_
  return col.sourceColumnName.toLowerCase() === 'r_e_c_n_o_';
}

function cloneCellValue(value: unknown): unknown {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return new Date(value.getTime());
  }
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

/**
 * Clona os valores efetivos de uma linha existente em uma nova linha rascunho,
 * limpando automaticamente colunas autoincrementais, PK e índices únicos.
 */
export function duplicateGridRow(
  state: TabGridStagingState | undefined,
  params: {
    editability: QueryEditabilityMetadata;
    sourceRow: Record<string, unknown>;
    sourceRowIndex: number;
    draftId?: string;
  },
): { state: TabGridStagingState; draftRow: GridStagedInsertedRow } {
  const base = state ?? createInitialGridStagingState();
  const values: Record<string, unknown> = {};
  const useDefaultColumns: Record<string, boolean> = {};

  for (const col of params.editability.columns) {
    if (!col.editable) continue;
    const colName = col.resultColumnName;

    if (shouldClearColumnOnDuplicate(col)) {
      values[colName] = null;
      if (col.isAutoIncrement || col.hasDefault) {
        useDefaultColumns[colName] = true;
      }
      continue;
    }

    const stageKey = buildStagingCellKey(params.sourceRowIndex, colName);
    const stagedEdit = base.editsByCellKey[stageKey];
    const effective = stagedEdit ? stagedEdit.newValue : params.sourceRow[colName];
    values[colName] = effective === undefined ? null : cloneCellValue(effective);
  }

  const draftRow: GridStagedInsertedRow = {
    draftId: params.draftId ?? createGridDraftRowId(),
    values,
    useDefaultColumns,
    sourceRowIndex: params.sourceRowIndex,
    insertAfterRowIndex: params.sourceRowIndex,
  };

  return {
    draftRow,
    state: {
      ...base,
      insertedRows: [...getInsertedRows(base), draftRow],
      deletedRowIndices: getDeletedMap(base),
      lastError: null,
      lastSuccessMessage: null,
    },
  };
}

/**
 * Atualiza uma célula de uma linha rascunho (valor explícito, NULL explícito ou DEFAULT omitido).
 */
export function stageInsertedRowCellEdit(
  state: TabGridStagingState | undefined,
  params: {
    draftId: string;
    columnName: string;
    value: unknown;
    useDefault?: boolean;
  },
): TabGridStagingState {
  const base = state ?? createInitialGridStagingState();
  const currentRows = getInsertedRows(base);
  const idx = currentRows.findIndex((r) => r.draftId === params.draftId);
  if (idx === -1) {
    return base;
  }

  const target = currentRows[idx];
  const nextDefaults = { ...target.useDefaultColumns };
  const nextValues = { ...target.values };

  if (params.useDefault) {
    nextDefaults[params.columnName] = true;
    nextValues[params.columnName] = null;
  } else {
    delete nextDefaults[params.columnName];
    nextValues[params.columnName] = params.value === undefined ? null : params.value;
  }

  const nextRows = [...currentRows];
  nextRows[idx] = {
    ...target,
    values: nextValues,
    useDefaultColumns: nextDefaults,
  };

  return {
    ...base,
    insertedRows: nextRows,
    deletedRowIndices: getDeletedMap(base),
    lastError: null,
    lastSuccessMessage: null,
  };
}

/**
 * Remove uma linha rascunho ainda não salva no banco de dados.
 */
export function revertInsertedRow(
  state: TabGridStagingState | undefined,
  draftId: string,
): TabGridStagingState {
  const base = state ?? createInitialGridStagingState();
  const currentRows = getInsertedRows(base);
  const nextRows = currentRows.filter((r) => r.draftId !== draftId);
  if (nextRows.length === currentRows.length) {
    return base;
  }
  return {
    ...base,
    insertedRows: nextRows,
    deletedRowIndices: getDeletedMap(base),
    lastError: null,
  };
}

/**
 * Marca uma ou mais linhas existentes para exclusão em staging.
 */
export function markGridRowsForDelete(
  state: TabGridStagingState | undefined,
  rowIndices: readonly number[],
  totalRows?: number,
): TabGridStagingState {
  const base = state ?? createInitialGridStagingState();
  const nextDeleted = { ...getDeletedMap(base) };
  let changed = false;

  for (const rowIndex of rowIndices) {
    if (!Number.isInteger(rowIndex) || rowIndex < 0) continue;
    if (typeof totalRows === 'number' && rowIndex >= totalRows) continue;
    if (!nextDeleted[rowIndex]) {
      nextDeleted[rowIndex] = true;
      changed = true;
    }
  }

  if (!changed) {
    return base;
  }

  return {
    ...base,
    insertedRows: getInsertedRows(base),
    deletedRowIndices: nextDeleted,
    lastError: null,
    lastSuccessMessage: null,
  };
}

/**
 * Desmarca uma ou mais linhas existentes previamente marcadas para exclusão.
 */
export function unmarkGridRowsForDelete(
  state: TabGridStagingState | undefined,
  rowIndices: readonly number[],
): TabGridStagingState {
  const base = state ?? createInitialGridStagingState();
  const nextDeleted = { ...getDeletedMap(base) };
  let changed = false;

  for (const rowIndex of rowIndices) {
    if (nextDeleted[rowIndex]) {
      delete nextDeleted[rowIndex];
      changed = true;
    }
  }

  if (!changed) {
    return base;
  }

  return {
    ...base,
    insertedRows: getInsertedRows(base),
    deletedRowIndices: nextDeleted,
    lastError: null,
  };
}

/**
 * Alterna a marcação de exclusão de uma linha existente.
 */
export function toggleDeleteGridRow(
  state: TabGridStagingState | undefined,
  rowIndex: number,
  totalRows?: number,
): TabGridStagingState {
  const deleted = getDeletedMap(state);
  if (deleted[rowIndex]) {
    return unmarkGridRowsForDelete(state, [rowIndex]);
  }
  return markGridRowsForDelete(state, [rowIndex], totalRows);
}

/**
 * Descarta todas as alterações, inserções e exclusões pendentes do staging.
 */
export function revertAllGridEdits(): TabGridStagingState {
  return createInitialGridStagingState();
}

/**
 * Calcula estatísticas de células editadas, linhas inseridas e linhas marcadas para exclusão.
 */
export function getGridStagingStats(
  state: TabGridStagingState | undefined,
): GridStagingStats {
  if (!state) {
    return {
      editedCellCount: 0,
      editedRowCount: 0,
      insertedRowCount: 0,
      deletedRowCount: 0,
      totalPendingCount: 0,
      editedRowIndices: new Set(),
      deletedRowIndices: new Set(),
    };
  }

  const deletedRowIndices = new Set<number>();
  for (const key of Object.keys(getDeletedMap(state))) {
    const idx = Number(key);
    if (Number.isInteger(idx) && idx >= 0) {
      deletedRowIndices.add(idx);
    }
  }

  // Edições de células em linhas marcadas para exclusão não entram como UPDATE efetivo.
  const activeEdits = Object.values(state.editsByCellKey).filter(
    (edit) => !deletedRowIndices.has(edit.rowIndex),
  );
  const editedRowIndices = new Set<number>();
  for (const edit of activeEdits) {
    editedRowIndices.add(edit.rowIndex);
  }

  const insertedRowCount = getInsertedRows(state).length;
  const deletedRowCount = deletedRowIndices.size;
  const editedCellCount = activeEdits.length;

  return {
    editedCellCount,
    editedRowCount: editedRowIndices.size,
    insertedRowCount,
    deletedRowCount,
    totalPendingCount: editedCellCount + insertedRowCount + deletedRowCount,
    editedRowIndices,
    deletedRowIndices,
  };
}

export function hasPendingGridEdits(state: TabGridStagingState | undefined): boolean {
  if (!state) return false;
  return (
    Object.keys(state.editsByCellKey).length > 0 ||
    getInsertedRows(state).length > 0 ||
    Object.keys(getDeletedMap(state)).length > 0
  );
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
 * Agrupa as edições de UPDATE do staging por registro (ignorando linhas marcadas para exclusão).
 */
export function buildGridRowUpdatesPayload(
  result: QueryExecutionResult,
  staging: TabGridStagingState | undefined,
): GridRowUpdatePayload[] {
  const editability = result.editability;
  if (!editability?.editable || !editability.target || !staging) {
    return [];
  }

  const deletedMap = getDeletedMap(staging);
  const editsByRow = new Map<number, GridStagedCellEdit[]>();
  for (const edit of Object.values(staging.editsByCellKey)) {
    if (deletedMap[edit.rowIndex]) continue;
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

/**
 * Gera o payload de INSERT para todas as linhas rascunho em staging, omitindo colunas marcadas como DEFAULT.
 */
export function buildGridRowInsertsPayload(
  result: QueryExecutionResult,
  staging: TabGridStagingState | undefined,
): GridRowInsertPayload[] {
  const editability = result.editability;
  if (!editability?.editable || !editability.target || !staging) {
    return [];
  }

  const insertedRows = getInsertedRows(staging);
  if (insertedRows.length === 0) {
    return [];
  }

  return insertedRows.map((draft) => {
    const values: { column: string; value: unknown }[] = [];
    const omitColumns: string[] = [];

    for (const col of editability.columns) {
      if (!col.editable) continue;
      const resultColName = col.resultColumnName;
      if (draft.useDefaultColumns[resultColName]) {
        omitColumns.push(col.sourceColumnName);
        continue;
      }
      const rawVal = draft.values[resultColName];
      values.push({
        column: col.sourceColumnName,
        value: rawVal === undefined ? null : rawVal,
      });
    }

    return {
      draftId: draft.draftId,
      values,
      omitColumns,
    };
  });
}

/**
 * Gera o payload de DELETE para todas as linhas marcadas para exclusão em staging.
 */
export function buildGridRowDeletesPayload(
  result: QueryExecutionResult,
  staging: TabGridStagingState | undefined,
): GridRowDeletePayload[] {
  const editability = result.editability;
  if (!editability?.editable || !editability.target || !staging) {
    return [];
  }

  const deletedIndices = Object.keys(getDeletedMap(staging))
    .map((k) => Number(k))
    .filter((idx) => Number.isInteger(idx) && idx >= 0 && Boolean(result.rows[idx]))
    .sort((a, b) => a - b);

  return deletedIndices.map((rowIndex) => {
    const row = result.rows[rowIndex];
    const keys = editability.keyColumns.map((sourceKeyCol, idx) => {
      const resultKeyCol = editability.keyResultColumns[idx] ?? sourceKeyCol;
      return {
        column: sourceKeyCol,
        value: row[resultKeyCol] === undefined ? null : row[resultKeyCol],
      };
    });
    return { rowIndex, keys };
  });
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
 * Gera a prévia legível dos comandos DELETE, UPDATE e INSERT para o modal "Ver SQL".
 * Apenas para inspeção visual e cópia; a persistência real utiliza 100% consultas parametrizadas no main.
 */
export function buildGridEditsPreviewSql(params: {
  engine: DatabaseEngine;
  result: QueryExecutionResult | null;
  staging: TabGridStagingState | undefined;
}): GridEditsSqlPreview {
  const { engine, result, staging } = params;
  if (!result?.editability?.editable || !result.editability.target || !staging) {
    return {
      statements: [],
      fullSql: '',
      rowCount: 0,
      cellCount: 0,
      insertCount: 0,
      updateCount: 0,
      deleteCount: 0,
    };
  }

  const deletes = buildGridRowDeletesPayload(result, staging);
  const updates = buildGridRowUpdatesPayload(result, staging);
  const inserts = buildGridRowInsertsPayload(result, staging);

  if (deletes.length === 0 && updates.length === 0 && inserts.length === 0) {
    return {
      statements: [],
      fullSql: '',
      rowCount: 0,
      cellCount: 0,
      insertCount: 0,
      updateCount: 0,
      deleteCount: 0,
    };
  }

  const tableTarget = formatPreviewTableTarget(engine, result.editability.target);
  const statements: string[] = [];
  let cellCount = 0;

  for (const rowDelete of deletes) {
    const whereClauses = rowDelete.keys.map((key) => {
      const quoted = quotePreviewIdentifier(engine, key.column);
      if (key.value === null || key.value === undefined) {
        return `${quoted} IS NULL`;
      }
      return `${quoted} = ${formatSqlLiteralForPreview(engine, key.value)}`;
    });
    statements.push(`DELETE FROM ${tableTarget} WHERE ${whereClauses.join(' AND ')};`);
  }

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

  for (const rowInsert of inserts) {
    if (rowInsert.values.length === 0) {
      statements.push(
        engine === 'mysql'
          ? `INSERT INTO ${tableTarget} () VALUES ();`
          : `INSERT INTO ${tableTarget} DEFAULT VALUES;`,
      );
      continue;
    }

    const cols = rowInsert.values.map((entry) => quotePreviewIdentifier(engine, entry.column));
    const vals = rowInsert.values.map((entry) => formatSqlLiteralForPreview(engine, entry.value));
    statements.push(
      `INSERT INTO ${tableTarget} (${cols.join(', ')}) VALUES (${vals.join(', ')});`,
    );
  }

  return {
    statements,
    fullSql: statements.join('\n'),
    rowCount: deletes.length + updates.length + inserts.length,
    cellCount,
    insertCount: inserts.length,
    updateCount: updates.length,
    deleteCount: deletes.length,
  };
}

/**
 * Aplica de forma imutável as edições (UPDATE) e exclusões (DELETE) salvas às linhas em memória.
 * Linhas inseridas não recebem PK fictícia; o usuário é orientado a re-executar para valores gerados.
 */
export function applyStagedEditsToResult(
  result: QueryExecutionResult,
  staging: TabGridStagingState | undefined,
): QueryExecutionResult {
  if (!staging || !hasPendingGridEdits(staging)) {
    return result;
  }

  const deletedMap = getDeletedMap(staging);
  const editsByRow = new Map<number, GridStagedCellEdit[]>();
  for (const edit of Object.values(staging.editsByCellKey)) {
    if (deletedMap[edit.rowIndex]) continue;
    const list = editsByRow.get(edit.rowIndex) ?? [];
    list.push(edit);
    editsByRow.set(edit.rowIndex, list);
  }

  const nextRows: Record<string, unknown>[] = [];
  for (let rowIdx = 0; rowIdx < result.rows.length; rowIdx += 1) {
    if (deletedMap[rowIdx]) {
      continue;
    }
    const row = result.rows[rowIdx];
    const edits = editsByRow.get(rowIdx);
    if (!edits || edits.length === 0) {
      nextRows.push(row);
      continue;
    }
    const nextRow = { ...row };
    for (const edit of edits) {
      nextRow[edit.columnName] = edit.newValue === undefined ? null : edit.newValue;
    }
    nextRows.push(nextRow);
  }

  return {
    ...result,
    rows: nextRows,
    rowCount: nextRows.length,
  };
}

/**
 * Avalia a política de segurança REC-015 aplicável ao salvamento de alterações/inserções/exclusões na grade.
 */
export function resolveGridSaveSecurityPolicy(params: {
  environment: ConnectionEnvironment;
  destructivePolicies: Record<ConnectionEnvironment, DestructiveActionPolicy>;
  connectionPolicyOverride?: DestructiveActionPolicy;
  hasDeletes?: boolean;
}): GridSaveSecurityEvaluation {
  const { environment, destructivePolicies, connectionPolicyOverride, hasDeletes = false } = params;
  const effectivePolicy = connectionPolicyOverride ?? destructivePolicies[environment];

  if (effectivePolicy === 'block') {
    return {
      effectivePolicy,
      isBlocked: true,
      requiresConfirmation: true,
      requiresStrictConfirmation: false,
      hasDeletes,
      reason: hasDeletes
        ? 'A política de segurança ativa para esta conexão bloqueia alterações e exclusões diretas de dados.'
        : 'A política de segurança ativa para esta conexão bloqueia alterações diretas de dados.',
    };
  }

  if (environment === 'production') {
    if (effectivePolicy === 'strict_confirm') {
      return {
        effectivePolicy,
        isBlocked: false,
        requiresConfirmation: true,
        requiresStrictConfirmation: true,
        hasDeletes,
        reason: hasDeletes
          ? 'Conexão marcada como Produção com exclusões pendentes: revise os comandos gerados e digite CONFIRMAR para aplicar.'
          : 'Conexão marcada como Produção: revise os comandos gerados e digite CONFIRMAR para aplicar as alterações.',
      };
    }
    if (effectivePolicy === 'confirm' || hasDeletes) {
      return {
        effectivePolicy,
        isBlocked: false,
        requiresConfirmation: true,
        requiresStrictConfirmation: hasDeletes,
        hasDeletes,
        reason: hasDeletes
          ? 'Conexão marcada como Produção com exclusões pendentes: revise os comandos com atenção e digite CONFIRMAR para excluir permanentemente.'
          : 'Conexão marcada como Produção: revise e confirme os comandos antes de aplicar as alterações.',
      };
    }
  } else if (connectionPolicyOverride === 'strict_confirm') {
    return {
      effectivePolicy,
      isBlocked: false,
      requiresConfirmation: true,
      requiresStrictConfirmation: true,
      hasDeletes,
      reason: hasDeletes
        ? 'Política reforçada ativa com exclusões pendentes: revise os comandos e digite CONFIRMAR para prosseguir.'
        : 'Política reforçada ativa nesta conexão: revise os comandos gerados e digite CONFIRMAR para prosseguir.',
    };
  }

  return {
    effectivePolicy,
    isBlocked: false,
    requiresConfirmation: false,
    requiresStrictConfirmation: false,
    hasDeletes,
  };
}

/**
 * Formata resumo conciso em pt-BR das pendências do staging (ex.: "1 inserido • 2 alterados • 1 excluído").
 */
export function formatGridStagingSummaryText(stats: GridStagingStats): string {
  const parts: string[] = [];
  if (stats.insertedRowCount > 0) {
    parts.push(
      `${stats.insertedRowCount.toLocaleString('pt-BR')} ${
        stats.insertedRowCount === 1 ? 'novo' : 'novos'
      }`,
    );
  }
  if (stats.editedCellCount > 0) {
    parts.push(
      `${stats.editedCellCount.toLocaleString('pt-BR')} ${
        stats.editedCellCount === 1 ? 'célula alterada' : 'células alteradas'
      }`,
    );
  }
  if (stats.deletedRowCount > 0) {
    parts.push(
      `${stats.deletedRowCount.toLocaleString('pt-BR')} ${
        stats.deletedRowCount === 1 ? 'para excluir' : 'para excluir'
      }`,
    );
  }
  return parts.join(' • ');
}
