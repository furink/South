import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  Ban,
  Braces,
  Calculator,
  CheckCircle2,
  Clock,
  Code2,
  Columns2,
  Copy,
  CopyPlus,
  CornerDownRight,
  Eraser,
  ExternalLink,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Filter,
  GitCompareArrows,
  Hand,
  Info,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  MousePointer2,
  PanelBottomClose,
  PanelLeftClose,
  PanelRightClose,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Rows2,
  Save,
  Search,
  SkipForward,
  Sparkles,
  Star,
  Table2,
  Trash2,
  Undo2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  DestructiveActionPolicy,
  QueryExecutionResult,
  ScriptExecutionState,
  ScriptStepState,
  TransactionMode,
} from '../../shared/database';
import type {
  CalcInterpretMode,
  CalcMetricId,
  CalcWidgetSnapshot,
  ConnectionEnvironment,
  DatabaseEngine,
  ValueWidgetSnapshot,
} from '../../shared/ipc';
import type { LayoutPresetKey, SqlWorkspaceLayoutMode } from '../utils/panelLayout';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useThemeStore } from '../stores/useThemeStore';
import {
  getLiveDiffEffectLabel,
  getMatchHighlightEffectLabel,
  getNextLiveDiffEffectMode,
  getNextMatchHighlightEffectMode,
  resolveMatchHighlightEffectMode,
} from '../utils/liveDiffEffect';
import {
  formatDiffCellTooltip,
  formatDiffChangesLabel,
  formatRelativeUpdateAge,
  resolveDiffFlashDurationMs,
  type ResultsDiffSummary,
} from '../utils/resultsDiff';
import {
  computeStickySafeScrollOffset,
  countMatchingCells,
  extendGridSelection,
  findMatchingCellCoord,
  getCellKey,
  getColumnCellKeys,
  getRangeCellKeys,
  getRowCellKeys,
  getSelectedMatrix,
  isCellValueMatch,
  loadGridCursorMode,
  moveGridCell,
  normalizeMatchValue,
  saveGridCursorMode,
  toggleCellSelection,
  type GridCellCoord,
  type GridCursorMode,
  type GridMoveDirection,
} from '../utils/gridSelection';
import {
  buildGridClipboardPayload,
  formatCellPlainText,
  getGridCopyFormatLabel,
  GRID_COPY_FORMAT_OPTIONS,
  type GridCopyFormat,
} from '../utils/gridCopy';
import {
  calculateGridMetrics,
  DEFAULT_VISIBLE_CALC_METRICS,
  loadCalcPanelPrefs,
  saveCalcPanelPrefs,
  type CalcPanelPreferences,
} from '../utils/gridCalculations';
import {
  buildGridEditsPreviewSql,
  buildStagingCellKey,
  coerceInlineInputValue,
  evaluateCellEditability,
  formatGridStagingSummaryText,
  formatOriginalValueTooltip,
  formatValueForInlineEditor,
  getColumnEditabilityBinding,
  getEffectiveCellValue,
  getGridStagingStats,
  resolveGridSaveSecurityPolicy,
  type GridStagedCellEdit,
  type GridStagedInsertedRow,
  type TabGridStagingState,
} from '../utils/gridInlineEdit';
import {
  addOrToggleGridMatchFilter,
  applyGridMatchFilters,
  buildMatchFiltersWhereClause,
  createGridMatchFilter,
  findMatchingFilterIndex,
  formatMatchFilterValuePreview,
  getMatchFilterOperatorSymbol,
  getMatchFilterScopeLabel,
  removeGridMatchFilter,
  shouldResetMatchFilters,
  toggleGridMatchFilterOperator,
  toggleGridMatchFilterScope,
  type GridMatchFilter,
  type MatchFilterLifecycleSnapshot,
} from '../utils/gridMatchFilter';
import { computeTooltipPosition, type TooltipCoordinates } from '../utils/tooltipPosition';
import {
  clampAuxPanelWidth,
  DEFAULT_AUX_PANEL_WIDTHS,
  loadAuxPanelWidths,
  ResultsAuxPanel,
  saveAuxPanelWidths,
  toggleVisibleMetricId,
  type AuxPanelTabKey,
  type AuxPanelWidths,
} from './ResultsAuxPanel';
import { CellValuePanel } from './CellValuePanel';
import { GridMatchFilterModal } from './GridMatchFilterModal';
import {
  GridSqlPreviewModal,
  type GridSqlPreviewModalMode,
} from './GridSqlPreviewModal';
import { PanelResizer } from './PanelResizer';
import { Tooltip } from './Tooltip';

const CELL_TOOLTIP_DELAY_MS = 280;

function hashMatchKey(key: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

interface ActiveCellTooltip {
  content: string;
  coords: TooltipCoordinates;
}

interface GridContextMenuState {
  x: number;
  y: number;
}

interface PanDragState {
  startX: number;
  startY: number;
  scrollLeft: number;
  scrollTop: number;
}

const CURSOR_MODE_OPTIONS: ReadonlyArray<{
  key: GridCursorMode;
  label: string;
  tip: string;
}> = [
  {
    key: 'default',
    label: 'Modo Padrão',
    tip: 'Padrão — selecionar texto nas células e clicar para destacar valores iguais',
  },
  {
    key: 'pan',
    label: 'Modo Pan',
    tip: 'Pan — arrastar a grade para rolar (ou segure Espaço / botão do meio nos outros modos)',
  },
  {
    key: 'select',
    label: 'Modo Seleção',
    tip: 'Seleção — célula, faixa (arraste ou Shift+Clique), alternada (Ctrl+Clique) e coluna inteira',
  },
];

function renderCopyFormatIcon(format: GridCopyFormat) {
  switch (format) {
    case 'table':
    case 'table-headers':
      return <Table2 size={12} />;
    case 'csv':
    case 'tsv':
      return <FileSpreadsheet size={12} />;
    case 'json':
      return <Braces size={12} />;
    case 'markdown':
      return <FileText size={12} />;
    default:
      return <Copy size={12} />;
  }
}

function getNativeSelectedCellKeys(tableBody: HTMLTableSectionElement | null): Set<string> {
  const keys = new Set<string>();
  if (!tableBody) return keys;
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return keys;
  const range = selection.getRangeAt(0);
  const cells = tableBody.querySelectorAll('td[data-row-idx][data-col-idx]');
  cells.forEach((cell) => {
    if (cell instanceof HTMLTableCellElement && range.intersectsNode(cell)) {
      const r = Number(cell.dataset.rowIdx);
      const c = Number(cell.dataset.colIdx);
      if (Number.isInteger(r) && Number.isInteger(c)) {
        keys.add(getCellKey(r, c));
      }
    }
  });
  return keys;
}

async function writeGridClipboard(text: string, html?: string): Promise<void> {
  if (html && typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard.write === 'function') {
    try {
      const item = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      });
      await navigator.clipboard.write([item]);
      return;
    } catch {
      // Fallback para texto simples se ClipboardItem não for aceito pelo ambiente
    }
  }
  await navigator.clipboard.writeText(text);
}

function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('.cm-editor'));
}

function getCellTooltipTarget(target: EventTarget | null): HTMLTableCellElement | null {
  if (!(target instanceof Element)) return null;
  const cell = target.closest('td[data-cell-empty], td[data-cell-has-tooltip]');
  return cell instanceof HTMLTableCellElement ? cell : null;
}

function readCellTooltipContent(cell: HTMLTableCellElement): string {
  if (cell.dataset.cellPrev) {
    return cell.dataset.cellPrev;
  }
  if (cell.dataset.cellEmpty === 'true') {
    return 'Valor NULL (ausente)';
  }
  if (cell.dataset.cellEmptyString === 'true') {
    return 'Texto vazio ("") — diferente de NULL';
  }
  return cell.textContent ?? '';
}

interface ResultsGridProps {
  tabId?: string;
  result: QueryExecutionResult | null;
  isRunning: boolean;
  error: string | null;
  scriptExecution?: ScriptExecutionState | null;
  resultsDiff?: ResultsDiffSummary | null;
  autoRefreshIntervalSeconds?: number | null;
  hasPendingTransaction?: boolean;
  isDev?: boolean;
  engine?: DatabaseEngine;
  connectionEnvironment?: ConnectionEnvironment;
  connectionPolicyOverride?: DestructiveActionPolicy;
  connectionName?: string;
  transactionMode?: TransactionMode;
  inTransaction?: boolean;
  gridStaging?: TabGridStagingState | null;
  activePreset?: LayoutPresetKey | null;
  isMaximized?: boolean;
  workspaceLayoutMode?: SqlWorkspaceLayoutMode;
  effectiveLayoutMode?: SqlWorkspaceLayoutMode;
  isAutoStacked?: boolean;
  onClearResults?: () => void;
  onCollapseResults?: () => void;
  onApplyPreset?: (preset: LayoutPresetKey) => void;
  onToggleMaximize?: () => void;
  onToggleOrientation?: () => void;
  onInvertHorizontalSides?: () => void;
  onSelectScriptStep?: (stepIndex: number) => void;
  onJumpToScriptStep?: (step: ScriptStepState) => void;
  onResumeScriptFromStep?: (stepIndex: number) => void;
  onCommitDryRun?: () => void;
  onRollbackDryRun?: () => void;
  onStageCellEdit?: (rowIndex: number, columnName: string, newValue: unknown) => boolean;
  onRevertCellEdit?: (rowIndex: number, columnName: string) => void;
  onInsertRow?: (insertAfterRowIndex?: number | null) => string | null;
  onDuplicateRow?: (sourceRowIndex: number) => string | null;
  onStageInsertedRowCellEdit?: (
    draftId: string,
    columnName: string,
    value: unknown,
    options?: { useDefault?: boolean },
  ) => boolean;
  onRevertInsertedRow?: (draftId: string) => void;
  onToggleDeleteRow?: (rowIndex: number) => void;
  onMarkRowsForDelete?: (rowIndices: readonly number[]) => void;
  onUnmarkRowsForDelete?: (rowIndices: readonly number[]) => void;
  onDiscardGridEdits?: () => void;
  onClearGridStagingFeedback?: () => void;
  onSaveGridEdits?: () => Promise<{ ok: boolean; message?: string; error?: string }>;
  onOpenResultsDiff?: () => void;
  comparableTabsCount?: number;
}

const PRESET_OPTIONS: ReadonlyArray<{ key: LayoutPresetKey; label: string; tip: string }> = [
  { key: 'editor-focus', label: '80/20', tip: 'Foco Editor (80% editor / 20% resultados)' },
  { key: 'balanced', label: '50/50', tip: 'Equilibrado (50% editor / 50% resultados)' },
  { key: 'results-focus', label: '20/80', tip: 'Foco Resultados (20% editor / 80% resultados)' },
];

function formatCellValue(value: unknown): {
  text: string;
  isNull: boolean;
  isEmptyString: boolean;
} {
  if (value === null || value === undefined) {
    return { text: 'NULL', isNull: true, isEmptyString: false };
  }
  if (value === '') {
    return { text: '""', isNull: false, isEmptyString: true };
  }
  if (typeof value === 'boolean') {
    return { text: value ? 'Verdadeiro' : 'Falso', isNull: false, isEmptyString: false };
  }
  if (typeof value === 'object') {
    try {
      return { text: JSON.stringify(value), isNull: false, isEmptyString: false };
    } catch {
      return { text: String(value), isNull: false, isEmptyString: false };
    }
  }
  return { text: String(value), isNull: false, isEmptyString: false };
}

function getStepStatusMeta(step: ScriptStepState): { label: string; className: string } {
  switch (step.status) {
    case 'running':
      return { label: 'Executando', className: 'is-running' };
    case 'success':
      return { label: 'Concluída', className: 'is-success' };
    case 'error':
      return { label: 'Falhou', className: 'is-error' };
    case 'skipped':
      return { label: 'Ignorada', className: 'is-skipped' };
    case 'cancelled':
      return { label: 'Cancelada', className: 'is-cancelled' };
    default:
      return { label: 'Aguardando', className: 'is-pending' };
  }
}

function renderStepStatusIcon(status: ScriptStepState['status']) {
  switch (status) {
    case 'running':
      return <Loader2 size={12} className="south-spin" />;
    case 'success':
      return <CheckCircle2 size={12} />;
    case 'error':
      return <AlertTriangle size={12} />;
    case 'skipped':
      return <SkipForward size={12} />;
    case 'cancelled':
      return <XCircle size={12} />;
    default:
      return <Clock size={12} />;
  }
}

function formatStepSummaryMetric(step: ScriptStepState): string {
  if (step.status === 'error') return 'Erro';
  if (step.status === 'skipped') return 'Ignorada';
  if (step.status === 'cancelled') return 'Cancelada';
  if (step.status === 'running') return 'Executando...';
  if (step.status === 'pending') return 'Aguardando';
  if (step.result && step.result.columns.length > 0) {
    const count = step.rowCount ?? step.result.rowCount;
    return `${count.toLocaleString('pt-BR')} ${count === 1 ? 'linha' : 'linhas'}`;
  }
  if (step.affectedRows !== undefined) {
    return `${step.affectedRows.toLocaleString('pt-BR')} ${step.affectedRows === 1 ? 'afetada' : 'afetadas'}`;
  }
  return step.message || 'Concluída';
}

interface GridColumnRenderMeta {
  name: string;
  dataType?: string;
  editable: boolean;
  isReadOnlyCol: boolean;
  readOnlyReason?: string;
  hasDefault?: boolean;
  isAutoIncrement?: boolean;
}

interface InlineCellEditorProps {
  rowIdx: number;
  colIdx: number;
  colName: string;
  initialValue: string;
  onCommit: (rowIdx: number, colIdx: number, draft: string) => void;
  onCancel: () => void;
  onSetNull: (rowIdx: number, colIdx: number) => void;
  onSetDefault?: (rowIdx: number, colIdx: number) => void;
  onTab: (rowIdx: number, colIdx: number, draft: string, shiftKey: boolean) => void;
}

const InlineCellEditor = memo(function InlineCellEditor({
  rowIdx,
  colIdx,
  colName,
  initialValue,
  onCommit,
  onCancel,
  onSetNull,
  onSetDefault,
  onTab,
}: InlineCellEditorProps) {
  const [draft, setDraft] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const finalizedRef = useRef(false);

  useEffect(() => {
    const input = inputRef.current;
    if (input) {
      input.focus();
      input.select();
    }
  }, []);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key === 'Delete') {
      event.preventDefault();
      event.stopPropagation();
      finalizedRef.current = true;
      onSetNull(rowIdx, colIdx);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      finalizedRef.current = true;
      onCancel();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      finalizedRef.current = true;
      onCommit(rowIdx, colIdx, draft);
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      finalizedRef.current = true;
      onTab(rowIdx, colIdx, draft, event.shiftKey);
    }
  };

  return (
    <div
      className="south-cell-inline-editor"
      onMouseDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <input
        ref={inputRef}
        type="text"
        className="south-cell-inline-input"
        value={draft}
        aria-label={`Editar ${colName} na linha ${rowIdx + 1}`}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          if (finalizedRef.current) return;
          finalizedRef.current = true;
          onCommit(rowIdx, colIdx, draft);
        }}
      />
      {onSetDefault && (
        <Tooltip content="Usar valor padrão do banco (DEFAULT / autoincremento)" placement="top">
          <button
            type="button"
            className="south-cell-inline-null-btn south-inline-editor-action is-default"
            aria-label="Usar valor padrão do banco"
            onMouseDown={(e) => {
              e.preventDefault();
              finalizedRef.current = true;
              onSetDefault(rowIdx, colIdx);
            }}
          >
            DEF
          </button>
        </Tooltip>
      )}
      <Tooltip content="Definir como NULL (Ctrl+Shift+Delete)" placement="top">
        <button
          type="button"
          className="south-cell-inline-null-btn"
          aria-label="Definir valor como NULL"
          onMouseDown={(e) => {
            e.preventDefault();
            finalizedRef.current = true;
            onSetNull(rowIdx, colIdx);
          }}
        >
          NULL
        </button>
      </Tooltip>
    </div>
  );
});

interface ResultGridRowProps {
  row: Record<string, unknown>;
  rowIdx: number;
  originalRowIndex: number;
  columnsMeta: readonly GridColumnRenderMeta[];
  isAddedRow: boolean;
  isStagedRow: boolean;
  isDeletedRow: boolean;
  rowStagedEdits?: Readonly<Record<string, GridStagedCellEdit>>;
  activeColIdx: number;
  editingColIdx: number;
  editingInitialValue: string;
  rowSelectedCols?: ReadonlySet<number>;
  activeMatchKey: string | null;
  hasMatchOccurrences: boolean;
  isMatchFlashMode: boolean;
  matchFlashToken: string;
  isDiffFlashActive: boolean;
  diffChangedCells?: ReadonlySet<string>;
  diffPreviousValues?: ReadonlyMap<string, unknown>;
  diffUpdatedAtMs?: number;
  isSavingEdits: boolean;
  canRevert: boolean;
  canToggleDelete: boolean;
  onRevertCellEdit?: (rowIndex: number, columnName: string) => void;
  onToggleDeleteRow?: (rowIndex: number) => void;
  onCommitEdit: (rowIdx: number, colIdx: number, draft: string) => void;
  onCancelEdit: () => void;
  onSetNull: (rowIdx: number, colIdx: number) => void;
  onTabEdit: (rowIdx: number, colIdx: number, draft: string, shiftKey: boolean) => void;
}

const ResultGridRow = memo(function ResultGridRow({
  row,
  rowIdx,
  originalRowIndex,
  columnsMeta,
  isAddedRow,
  isStagedRow,
  isDeletedRow,
  rowStagedEdits,
  activeColIdx,
  editingColIdx,
  editingInitialValue,
  rowSelectedCols,
  activeMatchKey,
  hasMatchOccurrences,
  isMatchFlashMode,
  matchFlashToken,
  isDiffFlashActive,
  diffChangedCells,
  diffPreviousValues,
  diffUpdatedAtMs,
  isSavingEdits,
  canRevert,
  canToggleDelete,
  onRevertCellEdit,
  onToggleDeleteRow,
  onCommitEdit,
  onCancelEdit,
  onSetNull,
  onTabEdit,
}: ResultGridRowProps) {
  const rowClass = [
    isAddedRow ? 'is-diff-added' : '',
    isDeletedRow ? 'is-staged-delete' : isStagedRow ? 'is-staged-row' : '',
  ]
    .filter(Boolean)
    .join(' ') || undefined;

  return (
    <tr className={rowClass}>
      <td className="south-results-row-index">
        {isDeletedRow ? (
          <span className="south-results-row-index-wrap">
            <span className="south-grid-row-state-pill is-delete">EXCL</span>
            {canToggleDelete && onToggleDeleteRow && (
              <Tooltip content={`Desmarcar exclusão da linha #${originalRowIndex + 1}`} placement="right">
                <button
                  type="button"
                  className="south-grid-row-mini-action"
                  disabled={isSavingEdits}
                  aria-label={`Desmarcar exclusão da linha ${originalRowIndex + 1}`}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleDeleteRow(originalRowIndex);
                  }}
                >
                  <Undo2 size={10} />
                </button>
              </Tooltip>
            )}
          </span>
        ) : (
          originalRowIndex + 1
        )}
      </td>
      {columnsMeta.map((col, colIdx) => {
        const colName = col.name;
        const stagedEdit = rowStagedEdits ? rowStagedEdits[colName] : undefined;
        const effectiveVal = stagedEdit ? stagedEdit.newValue : row[colName];
        const formatted = formatCellValue(effectiveVal);

        const isEditableCell = col.editable && !isSavingEdits;
        const isEditing = editingColIdx === colIdx;
        const isActiveCell = activeColIdx === colIdx;
        const isSelectedCell =
          !isActiveCell && rowSelectedCols !== undefined && rowSelectedCols.has(colIdx);
        const isMatchCell =
          !isEditing &&
          !isActiveCell &&
          !isSelectedCell &&
          activeMatchKey !== null &&
          isCellValueMatch(effectiveVal, activeMatchKey);
        const isMatchAnchor = isActiveCell && hasMatchOccurrences;

        let stageKey: string | undefined;
        const isChangedCell =
          !stagedEdit &&
          isDiffFlashActive &&
          !isAddedRow &&
          diffChangedCells !== undefined &&
          diffChangedCells.size > 0 &&
          diffChangedCells.has((stageKey = buildStagingCellKey(originalRowIndex, colName)));

        const prevValueTooltip = stagedEdit
          ? formatOriginalValueTooltip(stagedEdit.originalValue, stagedEdit.newValue)
          : isChangedCell && stageKey && diffPreviousValues?.has(stageKey)
            ? formatDiffCellTooltip(diffPreviousValues.get(stageKey), effectiveVal)
            : undefined;

        const cellClass = [
          formatted.isNull ? 'south-cell-empty' : '',
          isEditableCell ? 'is-editable-cell' : '',
          stagedEdit ? 'is-staged-edit' : '',
          isEditing ? 'is-editing-cell' : '',
          isChangedCell ? 'is-diff-changed' : '',
          isMatchCell ? 'is-match-cell' : '',
          isMatchAnchor ? 'is-match-anchor' : '',
          isSelectedCell ? 'is-selected-cell' : '',
          isActiveCell ? 'is-active-cell' : '',
        ]
          .filter(Boolean)
          .join(' ');

        return (
          <td
            key={
              isChangedCell
                ? `chg-${diffUpdatedAtMs}-${rowIdx}-${colName}-${colIdx}`
                : isMatchCell && isMatchFlashMode && matchFlashToken
                  ? `match-${matchFlashToken}-${colIdx}`
                  : colIdx
            }
            className={cellClass || undefined}
            data-row-idx={rowIdx}
            data-col-idx={colIdx}
            data-cell-empty={formatted.isNull ? 'true' : undefined}
            data-cell-empty-string={formatted.isEmptyString ? 'true' : undefined}
            data-cell-prev={isEditing ? undefined : prevValueTooltip}
            data-cell-has-tooltip={
              isEditing
                ? undefined
                : formatted.isNull && !prevValueTooltip
                  ? undefined
                  : 'true'
            }
          >
            {isEditing ? (
              <InlineCellEditor
                key={`${rowIdx}:${colIdx}`}
                rowIdx={rowIdx}
                colIdx={colIdx}
                colName={colName}
                initialValue={editingInitialValue}
                onCommit={onCommitEdit}
                onCancel={onCancelEdit}
                onSetNull={onSetNull}
                onTab={onTabEdit}
              />
            ) : stagedEdit && canRevert && onRevertCellEdit ? (
              <div className="south-cell-content-wrap">
                <span className="south-cell-value-text">
                  {formatted.isNull ? (
                    <span className="south-cell-null-tag">NULL</span>
                  ) : formatted.isEmptyString ? (
                    <span className="south-cell-empty-str">""</span>
                  ) : (
                    formatted.text
                  )}
                </span>
                <Tooltip
                  content={`Reverter célula • ${formatOriginalValueTooltip(stagedEdit.originalValue, stagedEdit.newValue)}`}
                  placement="top"
                >
                  <button
                    type="button"
                    className="south-cell-revert-btn"
                    aria-label={`Reverter alteração em ${colName} (linha ${originalRowIndex + 1})`}
                    disabled={isSavingEdits}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onRevertCellEdit(originalRowIndex, colName);
                    }}
                  >
                    <Undo2 size={10} />
                  </button>
                </Tooltip>
              </div>
            ) : formatted.isNull ? (
              <span className="south-cell-null-tag">NULL</span>
            ) : formatted.isEmptyString ? (
              <span className="south-cell-empty-str">""</span>
            ) : (
              formatted.text
            )}
          </td>
        );
      })}
    </tr>
  );
});

interface InsertedDraftGridRowProps {
  draftRow: GridStagedInsertedRow;
  displayNumber: number;
  columnsMeta: readonly GridColumnRenderMeta[];
  editingColIdx: number;
  editingInitialValue: string;
  isSavingEdits: boolean;
  onStartEdit: (draftId: string, colIdx: number) => void;
  onCommitEdit: (draftId: string, colIdx: number, draft: string) => void;
  onCancelEdit: () => void;
  onSetNull: (draftId: string, colIdx: number) => void;
  onSetDefault: (draftId: string, colIdx: number) => void;
  onTabEdit: (draftId: string, colIdx: number, draft: string, shiftKey: boolean) => void;
  onDiscardDraft: (draftId: string) => void;
}

const InsertedDraftGridRow = memo(function InsertedDraftGridRow({
  draftRow,
  displayNumber,
  columnsMeta,
  editingColIdx,
  editingInitialValue,
  isSavingEdits,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
  onSetNull,
  onSetDefault,
  onTabEdit,
  onDiscardDraft,
}: InsertedDraftGridRowProps) {
  const isDuplicate = draftRow.sourceRowIndex !== undefined;
  const pillLabel = isDuplicate ? 'DUP' : 'NOVA';

  return (
    <tr className="is-staged-insert" data-draft-id={draftRow.draftId}>
      <td className="south-results-row-index">
        <span className="south-results-row-index-wrap">
          <Tooltip
            content={
              isDuplicate
                ? `Linha duplicada a partir do registro #${(draftRow.sourceRowIndex ?? 0) + 1} (chaves e colunas únicas limpas automaticamente)`
                : `Nova linha rascunho #${displayNumber} aguardando salvamento`
            }
            placement="right"
          >
            <span className="south-grid-row-state-pill is-insert">{pillLabel}</span>
          </Tooltip>
          <Tooltip content="Descartar esta nova linha" placement="right">
            <button
              type="button"
              className="south-grid-row-mini-action"
              disabled={isSavingEdits}
              aria-label={`Descartar nova linha ${displayNumber}`}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onDiscardDraft(draftRow.draftId);
              }}
            >
              <Trash2 size={10} />
            </button>
          </Tooltip>
        </span>
      </td>
      {columnsMeta.map((col, colIdx) => {
        const isUseDefault = Boolean(draftRow.useDefaultColumns[col.name]);
        const value = draftRow.values[col.name];
        const formatted = formatCellValue(value);
        const isEditing = editingColIdx === colIdx;
        const canEdit = col.editable && !isSavingEdits;
        const allowDefault = Boolean(col.hasDefault || col.isAutoIncrement);

        return (
          <td
            key={`${draftRow.draftId}-${colIdx}`}
            className={[
              canEdit ? 'is-editable-cell' : '',
              isEditing ? 'is-editing-cell' : '',
              !isUseDefault && formatted.isNull ? 'south-cell-empty' : '',
            ]
              .filter(Boolean)
              .join(' ') || undefined}
            data-draft-cell="true"
            onDoubleClick={(e) => {
              if (!canEdit) return;
              e.stopPropagation();
              onStartEdit(draftRow.draftId, colIdx);
            }}
          >
            {isEditing ? (
              <InlineCellEditor
                key={`${draftRow.draftId}:${colIdx}`}
                rowIdx={displayNumber - 1}
                colIdx={colIdx}
                colName={col.name}
                initialValue={editingInitialValue}
                onCommit={(_r, c, draftText) => onCommitEdit(draftRow.draftId, c, draftText)}
                onCancel={onCancelEdit}
                onSetNull={(_r, c) => onSetNull(draftRow.draftId, c)}
                onSetDefault={allowDefault ? (_r, c) => onSetDefault(draftRow.draftId, c) : undefined}
                onTab={(_r, c, draftText, shift) => onTabEdit(draftRow.draftId, c, draftText, shift)}
              />
            ) : !col.editable ? (
              <span className="south-cell-null-tag">SOMENTE LEITURA</span>
            ) : isUseDefault ? (
              <Tooltip
                content={
                  col.isAutoIncrement
                    ? 'Valor gerado automaticamente pelo banco ao salvar (clique duas vezes para informar manualmente)'
                    : 'Valor padrão do banco omitido ao salvar (clique duas vezes para informar manualmente)'
                }
                placement="top"
              >
                <span className="south-cell-default-tag">DEFAULT</span>
              </Tooltip>
            ) : formatted.isNull ? (
              <span className="south-cell-null-tag">NULL</span>
            ) : formatted.isEmptyString ? (
              <span className="south-cell-empty-str">""</span>
            ) : (
              formatted.text
            )}
          </td>
        );
      })}
    </tr>
  );
});

export const ResultsGrid = memo(function ResultsGrid({
  tabId,
  result,
  isRunning,
  error,
  scriptExecution = null,
  resultsDiff = null,
  autoRefreshIntervalSeconds = null,
  hasPendingTransaction = false,
  isDev = false,
  engine = 'postgresql',
  connectionEnvironment = 'development',
  connectionPolicyOverride,
  connectionName,
  transactionMode = 'auto',
  inTransaction = false,
  gridStaging = null,
  activePreset = null,
  isMaximized = false,
  workspaceLayoutMode = 'vertical',
  effectiveLayoutMode = 'vertical',
  isAutoStacked = false,
  onClearResults,
  onCollapseResults,
  onApplyPreset,
  onToggleMaximize,
  onToggleOrientation,
  onInvertHorizontalSides,
  onSelectScriptStep,
  onJumpToScriptStep,
  onResumeScriptFromStep,
  onCommitDryRun,
  onRollbackDryRun,
  onStageCellEdit,
  onRevertCellEdit,
  onInsertRow,
  onDuplicateRow,
  onStageInsertedRowCellEdit,
  onRevertInsertedRow,
  onToggleDeleteRow,
  onMarkRowsForDelete,
  onUnmarkRowsForDelete,
  onDiscardGridEdits,
  onClearGridStagingFeedback,
  onSaveGridEdits,
  onOpenResultsDiff,
  comparableTabsCount = 0,
}: ResultsGridProps) {
  const cellTooltipId = useId();
  const activeCellRef = useRef<HTMLTableCellElement | null>(null);
  const cellTooltipElRef = useRef<HTMLDivElement | null>(null);
  const cellTooltipTimerRef = useRef<number | null>(null);
  const resultsPaneRef = useRef<HTMLElement | null>(null);
  const tableBodyRef = useRef<HTMLTableSectionElement | null>(null);
  const tableWrapRef = useRef<HTMLDivElement | null>(null);
  const resultsBodyRef = useRef<HTMLDivElement | null>(null);
  const panDragRef = useRef<PanDragState | null>(null);
  const isSelectingRangeRef = useRef(false);
  const copyFeedbackTimerRef = useRef<number | null>(null);
  const contextMenuTargetKeysRef = useRef<Set<string> | null>(null);

  const [cellTooltip, setCellTooltip] = useState<ActiveCellTooltip | null>(null);
  const [diffNowMs, setDiffNowMs] = useState(() => Date.now());
  const [isDiffFlashActive, setIsDiffFlashActive] = useState(false);

  // Modos de cursor (REC-046 / IDEIA-013) e destaque de valores iguais (REC-047 / IDEIA-014)
  const [cursorMode, setCursorMode] = useState<GridCursorMode>(() => loadGridCursorMode());
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [activeCell, setActiveCell] = useState<GridCellCoord | null>(null);
  const [selectionAnchor, setSelectionAnchor] = useState<GridCellCoord | null>(null);
  const [selectedCells, setSelectedCells] = useState<Set<string>>(() => new Set());
  const [selectedColumnIdx, setSelectedColumnIdx] = useState<number | null>(null);
  const [contextMenu, setContextMenu] = useState<GridContextMenuState | null>(null);
  const [contextMenuCellCount, setContextMenuCellCount] = useState(0);
  const [contextMenuTargetCoord, setContextMenuTargetCoord] = useState<GridCellCoord | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const [quickJumpValue, setQuickJumpValue] = useState('');
  const quickJumpInputRef = useRef<HTMLInputElement | null>(null);
  const pendingScrollToActiveRef = useRef(false);

  // Filtragem rápida por clique na badge de valores iguais (REC-058 / IDEIA-065)
  const [activeMatchFilters, setActiveMatchFilters] = useState<GridMatchFilter[]>([]);
  const [matchModalFilters, setMatchModalFilters] = useState<GridMatchFilter[] | null>(null);

  // Edição inline e modal Ver SQL / Confirmação Produção (REC-050 / IDEIA-021)
  const [editingCell, setEditingCell] = useState<(GridCellCoord & { initialValue: string }) | null>(null);
  const [editingDraftCell, setEditingDraftCell] = useState<{
    draftId: string;
    colIdx: number;
    initialValue: string;
  } | null>(null);
  const [sqlModalMode, setSqlModalMode] = useState<GridSqlPreviewModalMode | null>(null);
  const lastHoveredDragKeyRef = useRef<string | null>(null);

  // Painel auxiliar de cálculo/valor acoplado e widgets destacáveis (REC-048 / REC-049)
  const [calcPrefs, setCalcPrefs] = useState<CalcPanelPreferences>(() => loadCalcPanelPrefs());
  const [auxPanelTab, setAuxPanelTab] = useState<AuxPanelTabKey>('calc');
  const [auxPanelWidths, setAuxPanelWidths] = useState<AuxPanelWidths>(() => loadAuxPanelWidths());
  const [isWidgetDetached, setIsWidgetDetached] = useState(false);
  const [isValueWidgetDetached, setIsValueWidgetDetached] = useState(false);
  const [valueWidgetAlwaysOnTop, setValueWidgetAlwaysOnTop] = useState(true);

  const liveDiffEffectMode = useSettingsStore((s) => s.settings.editor.liveDiffEffectMode);
  const matchHighlightEffectMode = useSettingsStore(
    (s) => s.settings.editor.matchHighlightEffectMode,
  );
  const effectiveMatchHighlightEffectMode = useMemo(
    () => resolveMatchHighlightEffectMode(matchHighlightEffectMode, liveDiffEffectMode),
    [matchHighlightEffectMode, liveDiffEffectMode],
  );
  const defaultCopyFormat = useSettingsStore((s) => s.settings.editor.defaultCopyFormat);
  const copySingleCellPlainText = useSettingsStore((s) => s.settings.editor.copySingleCellPlainText);
  const destructivePolicies = useSettingsStore((s) => s.settings.security.destructivePolicies);
  const updateEditor = useSettingsStore((s) => s.updateEditor);
  const activeTheme = useThemeStore((s) => s.theme);
  const canDetachWidget = Boolean(
    window.southApi && typeof window.southApi.openCalcWidget === 'function',
  );
  const canDetachValueWidget = Boolean(
    window.southApi && typeof window.southApi.openValueWidget === 'function',
  );

  const effectiveResult = useMemo<QueryExecutionResult | null>(() => {
    if (scriptExecution) {
      const selectedStep =
        scriptExecution.selectedStepIndex !== null
          ? scriptExecution.steps.find((s) => s.index === scriptExecution.selectedStepIndex) ?? null
          : null;
      return selectedStep?.result ?? result;
    }
    return result;
  }, [scriptExecution, result]);

  const activeRows = effectiveResult?.rows ?? [];
  const activeColumns = effectiveResult?.columns ?? [];
  const editability = effectiveResult?.editability;
  const isResultEditable = Boolean(editability?.editable && onStageCellEdit);

  const columnsMeta = useMemo<GridColumnRenderMeta[]>(
    () =>
      activeColumns.map((col) => {
        if (!editability?.editable) {
          return {
            name: col.name,
            dataType: col.dataType,
            editable: false,
            isReadOnlyCol: false,
          };
        }
        const binding = getColumnEditabilityBinding(editability, col.name);
        const cellCheck = isResultEditable
          ? evaluateCellEditability(editability, col.name)
          : { editable: false, reason: binding?.readOnlyReason };
        return {
          name: col.name,
          dataType: binding?.dataType ?? col.dataType,
          editable: cellCheck.editable,
          isReadOnlyCol: Boolean(binding && !binding.editable),
          readOnlyReason: binding?.readOnlyReason ?? cellCheck.reason,
          hasDefault: Boolean(binding?.hasDefault),
          isAutoIncrement: Boolean(binding?.isAutoIncrement),
        };
      }),
    [activeColumns, editability, isResultEditable],
  );

  const stagedEditsByRow = useMemo(() => {
    const map = new Map<number, Record<string, GridStagedCellEdit>>();
    if (!gridStaging) return map;
    for (const edit of Object.values(gridStaging.editsByCellKey)) {
      let rowMap = map.get(edit.rowIndex);
      if (!rowMap) {
        rowMap = {};
        map.set(edit.rowIndex, rowMap);
      }
      rowMap[edit.columnName] = edit;
    }
    return map;
  }, [gridStaging]);

  const selectedColsByRow = useMemo(() => {
    const map = new Map<number, Set<number>>();
    for (const key of selectedCells) {
      const sepIdx = key.indexOf(':');
      if (sepIdx <= 0) continue;
      const r = Number(key.slice(0, sepIdx));
      const c = Number(key.slice(sepIdx + 1));
      if (!Number.isInteger(r) || !Number.isInteger(c)) continue;
      let colSet = map.get(r);
      if (!colSet) {
        colSet = new Set<number>();
        map.set(r, colSet);
      }
      colSet.add(c);
    }
    return map;
  }, [selectedCells]);

  const stagingStats = useMemo(
    () => getGridStagingStats(gridStaging ?? undefined),
    [gridStaging],
  );
  const insertedDraftRows = useMemo(
    () => (Array.isArray(gridStaging?.insertedRows) ? gridStaging!.insertedRows! : []),
    [gridStaging?.insertedRows],
  );
  const hasStagedEdits = stagingStats.totalPendingCount > 0;
  const isSavingEdits = Boolean(gridStaging?.isSaving);

  const effectiveDisplayRows = useMemo(() => {
    if (!hasStagedEdits || !gridStaging) return activeRows;
    return activeRows.map((row, rowIdx) => {
      if (!stagingStats.editedRowIndices.has(rowIdx)) return row;
      const merged = { ...row };
      for (const col of activeColumns) {
        const key = buildStagingCellKey(rowIdx, col.name);
        if (key in gridStaging.editsByCellKey) {
          merged[col.name] = gridStaging.editsByCellKey[key].newValue;
        }
      }
      return merged;
    });
  }, [activeRows, activeColumns, gridStaging, hasStagedEdits, stagingStats.editedRowIndices]);

  // Derivação em memória do funil de filtros ativos (REC-058), preservando o índice original (#).
  const matchFilterResult = useMemo(
    () => applyGridMatchFilters(effectiveDisplayRows, activeColumns, activeMatchFilters),
    [effectiveDisplayRows, activeColumns, activeMatchFilters],
  );
  const displayedRowEntries = matchFilterResult.rows;
  const displayedRows = useMemo(
    () => displayedRowEntries.map((entry) => entry.row),
    [displayedRowEntries],
  );
  const displayedRowEntriesRef = useRef(displayedRowEntries);
  displayedRowEntriesRef.current = displayedRowEntries;
  const resolveOriginalRowIndex = useCallback((visualRowIdx: number): number | null => {
    const entry = displayedRowEntriesRef.current[visualRowIdx];
    return entry ? entry.originalRowIndex : null;
  }, []);

  const selectedRowIndices = useMemo(() => {
    const rows = new Set<number>();
    if (activeCell) {
      const origIdx = displayedRowEntries[activeCell.rowIdx]?.originalRowIndex;
      if (origIdx !== undefined && origIdx >= 0 && origIdx < activeRows.length) {
        rows.add(origIdx);
      }
    }
    for (const key of selectedCells) {
      const sepIdx = key.indexOf(':');
      if (sepIdx <= 0) continue;
      const r = Number(key.slice(0, sepIdx));
      if (!Number.isInteger(r) || r < 0 || r >= displayedRowEntries.length) continue;
      const origIdx = displayedRowEntries[r]?.originalRowIndex;
      if (origIdx !== undefined && origIdx >= 0 && origIdx < activeRows.length) {
        rows.add(origIdx);
      }
    }
    return Array.from(rows).sort((a, b) => a - b);
  }, [activeCell, selectedCells, displayedRowEntries, activeRows.length]);

  const sqlPreview = useMemo(
    () =>
      buildGridEditsPreviewSql({
        engine,
        result: effectiveResult,
        staging: gridStaging ?? undefined,
      }),
    [engine, effectiveResult, gridStaging],
  );

  const saveSecurity = useMemo(
    () =>
      resolveGridSaveSecurityPolicy({
        environment: connectionEnvironment,
        destructivePolicies,
        connectionPolicyOverride,
        hasDeletes: stagingStats.deletedRowCount > 0,
      }),
    [connectionEnvironment, destructivePolicies, connectionPolicyOverride, stagingStats.deletedRowCount],
  );

  const willUseTabTransactionForSave =
    inTransaction || transactionMode === 'manual' || transactionMode === 'smart';

  const isTempPanActive = isSpacePressed && cursorMode !== 'pan';
  const isPanCursorActive = cursorMode === 'pan' || isTempPanActive;

  const closeContextMenu = useCallback(() => {
    contextMenuTargetKeysRef.current = null;
    setContextMenu(null);
    setContextMenuCellCount(0);
    setContextMenuTargetCoord(null);
  }, []);

  const showCopyFeedback = useCallback((label: string) => {
    setCopyFeedback(label);
    if (copyFeedbackTimerRef.current !== null) {
      window.clearTimeout(copyFeedbackTimerRef.current);
    }
    copyFeedbackTimerRef.current = window.setTimeout(() => {
      setCopyFeedback(null);
    }, 2000);
  }, []);

  const handleSetCursorMode = useCallback(
    (mode: GridCursorMode) => {
      setCursorMode(mode);
      saveGridCursorMode(mode);
      closeContextMenu();
      if (mode === 'select') {
        resultsPaneRef.current?.focus({ preventScroll: true });
      }
    },
    [closeContextMenu],
  );

  // Higiene de ciclo de vida dos filtros (REC-058): limpa em troca de aba, nova consulta manual
  // ou troca de etapa do Modo Script (REC-038); preserva e reaplica no Auto-Refresh (REC-042).
  const lifecycleSnapshotRef = useRef<MatchFilterLifecycleSnapshot>({
    tabId: tabId ?? null,
    resultRef: effectiveResult,
    scriptStepIndex: scriptExecution?.selectedStepIndex ?? null,
    isScriptMode: Boolean(scriptExecution),
    resultsDiffRef: resultsDiff ?? null,
  });

  useEffect(() => {
    const nextSnapshot: MatchFilterLifecycleSnapshot = {
      tabId: tabId ?? null,
      resultRef: effectiveResult,
      scriptStepIndex: scriptExecution?.selectedStepIndex ?? null,
      isScriptMode: Boolean(scriptExecution),
      resultsDiffRef: resultsDiff ?? null,
    };
    const shouldReset = shouldResetMatchFilters(lifecycleSnapshotRef.current, nextSnapshot);
    lifecycleSnapshotRef.current = nextSnapshot;
    if (shouldReset) {
      setActiveMatchFilters([]);
      setMatchModalFilters(null);
    }
  }, [tabId, effectiveResult, scriptExecution, scriptExecution?.selectedStepIndex, resultsDiff]);

  // Limpa seleção e edição ativa ao trocar resultado ou etapa do script
  useEffect(() => {
    setActiveCell(null);
    setSelectionAnchor(null);
    setSelectedCells(new Set());
    setSelectedColumnIdx(null);
    setEditingCell(null);
    setEditingDraftCell(null);
    setSqlModalMode(null);
    setQuickJumpOpen(false);
    setQuickJumpValue('');
    closeContextMenu();
  }, [effectiveResult, closeContextMenu]);

  // Limpa aviso de sucesso após alguns segundos
  useEffect(() => {
    if (!gridStaging?.lastSuccessMessage || !onClearGridStagingFeedback) return;
    const timer = window.setTimeout(() => {
      onClearGridStagingFeedback();
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [gridStaging?.lastSuccessMessage, onClearGridStagingFeedback]);

  const activeRowsRef = useRef(activeRows);
  activeRowsRef.current = activeRows;
  const columnsMetaRef = useRef(columnsMeta);
  columnsMetaRef.current = columnsMeta;
  const gridStagingRef = useRef(gridStaging);
  gridStagingRef.current = gridStaging;
  const isResultEditableRef = useRef(isResultEditable);
  isResultEditableRef.current = isResultEditable;
  const isSavingEditsRef = useRef(isSavingEdits);
  isSavingEditsRef.current = isSavingEdits;
  const onStageCellEditRef = useRef(onStageCellEdit);
  onStageCellEditRef.current = onStageCellEdit;

  const startEditingCell = useCallback(
    (rowIdx: number, colIdx: number) => {
      if (!isResultEditableRef.current || isSavingEditsRef.current) return;
      const col = columnsMetaRef.current[colIdx];
      const rows = activeRowsRef.current;
      const origIdx = resolveOriginalRowIndex(rowIdx);
      if (!col || !col.editable || origIdx === null || origIdx < 0 || origIdx >= rows.length) return;

      const currentVal = getEffectiveCellValue(
        rows,
        gridStagingRef.current ?? undefined,
        origIdx,
        col.name,
      );
      setActiveCell({ rowIdx, colIdx });
      setSelectionAnchor({ rowIdx, colIdx });
      setSelectedCells(new Set([getCellKey(rowIdx, colIdx)]));
      setEditingCell({
        rowIdx,
        colIdx,
        initialValue: formatValueForInlineEditor(currentVal),
      });
      closeContextMenu();
    },
    [closeContextMenu, resolveOriginalRowIndex],
  );

  const cancelEditingCell = useCallback(() => {
    setEditingCell(null);
    resultsPaneRef.current?.focus({ preventScroll: true });
  }, []);

  const stageDraftForCell = useCallback(
    (rowIdx: number, colIdx: number, draft: string) => {
      const stageFn = onStageCellEditRef.current;
      if (!stageFn) return;
      const col = columnsMetaRef.current[colIdx];
      const origIdx = resolveOriginalRowIndex(rowIdx);
      if (origIdx === null) return;
      const row = activeRowsRef.current[origIdx];
      if (!col || !row) return;
      const nextValue = coerceInlineInputValue(draft, row[col.name], col.dataType);
      stageFn(origIdx, col.name, nextValue);
    },
    [resolveOriginalRowIndex],
  );

  const commitEditingCell = useCallback(
    (rowIdx: number, colIdx: number, draft: string) => {
      stageDraftForCell(rowIdx, colIdx, draft);
      setEditingCell(null);
      resultsPaneRef.current?.focus({ preventScroll: true });
    },
    [stageDraftForCell],
  );

  const handleSetCellNull = useCallback(
    (rowIdx: number, colIdx: number) => {
      const stageFn = onStageCellEditRef.current;
      if (!isResultEditableRef.current || isSavingEditsRef.current || !stageFn) return;
      const col = columnsMetaRef.current[colIdx];
      const origIdx = resolveOriginalRowIndex(rowIdx);
      if (!col || !col.editable || origIdx === null || origIdx < 0 || origIdx >= activeRowsRef.current.length) return;

      stageFn(origIdx, col.name, null);
      setEditingCell((prev) =>
        prev && prev.rowIdx === rowIdx && prev.colIdx === colIdx ? null : prev,
      );
      closeContextMenu();
      resultsPaneRef.current?.focus({ preventScroll: true });
    },
    [closeContextMenu, resolveOriginalRowIndex],
  );

  const handleInlineTab = useCallback(
    (rowIdx: number, colIdx: number, draft: string, shiftKey: boolean) => {
      stageDraftForCell(rowIdx, colIdx, draft);
      const cols = columnsMetaRef.current;
      const dir = shiftKey ? -1 : 1;
      let nextCol = colIdx + dir;
      while (nextCol >= 0 && nextCol < cols.length) {
        if (cols[nextCol].editable) {
          startEditingCell(rowIdx, nextCol);
          return;
        }
        nextCol += dir;
      }
      setEditingCell(null);
      resultsPaneRef.current?.focus({ preventScroll: true });
    },
    [stageDraftForCell, startEditingCell],
  );

  const onStageInsertedRowCellEditRef = useRef(onStageInsertedRowCellEdit);
  onStageInsertedRowCellEditRef.current = onStageInsertedRowCellEdit;

  const startEditingDraftCell = useCallback(
    (draftId: string, colIdx: number) => {
      if (!isResultEditableRef.current || isSavingEditsRef.current) return;
      const col = columnsMetaRef.current[colIdx];
      const draftRow = (gridStagingRef.current?.insertedRows ?? []).find(
        (r) => r.draftId === draftId,
      );
      if (!col || !col.editable || !draftRow) return;
      setEditingCell(null);
      const currentVal = draftRow.useDefaultColumns[col.name] ? '' : draftRow.values[col.name];
      setEditingDraftCell({
        draftId,
        colIdx,
        initialValue: formatValueForInlineEditor(currentVal),
      });
      closeContextMenu();
    },
    [closeContextMenu],
  );

  const cancelEditingDraftCell = useCallback(() => {
    setEditingDraftCell(null);
    resultsPaneRef.current?.focus({ preventScroll: true });
  }, []);

  const stageDraftRowCell = useCallback(
    (draftId: string, colIdx: number, rawText: string) => {
      const stageFn = onStageInsertedRowCellEditRef.current;
      if (!stageFn) return;
      const col = columnsMetaRef.current[colIdx];
      const draftRow = (gridStagingRef.current?.insertedRows ?? []).find(
        (r) => r.draftId === draftId,
      );
      if (!col || !draftRow) return;
      // Se estava em DEFAULT ou NULL e o usuário não digitou nada, preserva o estado original.
      if (
        rawText === '' &&
        (draftRow.useDefaultColumns[col.name] ||
          draftRow.values[col.name] === null ||
          draftRow.values[col.name] === undefined)
      ) {
        return;
      }
      const nextVal = coerceInlineInputValue(rawText, draftRow.values[col.name], col.dataType);
      stageFn(draftId, col.name, nextVal, { useDefault: false });
    },
    [],
  );

  const commitEditingDraftCell = useCallback(
    (draftId: string, colIdx: number, rawText: string) => {
      stageDraftRowCell(draftId, colIdx, rawText);
      setEditingDraftCell(null);
      resultsPaneRef.current?.focus({ preventScroll: true });
    },
    [stageDraftRowCell],
  );

  const handleSetDraftCellNull = useCallback((draftId: string, colIdx: number) => {
    const stageFn = onStageInsertedRowCellEditRef.current;
    const col = columnsMetaRef.current[colIdx];
    if (!stageFn || !col || !col.editable) return;
    stageFn(draftId, col.name, null, { useDefault: false });
    setEditingDraftCell(null);
    resultsPaneRef.current?.focus({ preventScroll: true });
  }, []);

  const handleSetDraftCellDefault = useCallback((draftId: string, colIdx: number) => {
    const stageFn = onStageInsertedRowCellEditRef.current;
    const col = columnsMetaRef.current[colIdx];
    if (!stageFn || !col || !col.editable) return;
    stageFn(draftId, col.name, null, { useDefault: true });
    setEditingDraftCell(null);
    resultsPaneRef.current?.focus({ preventScroll: true });
  }, []);

  const handleDraftInlineTab = useCallback(
    (draftId: string, colIdx: number, rawText: string, shiftKey: boolean) => {
      stageDraftRowCell(draftId, colIdx, rawText);
      const cols = columnsMetaRef.current;
      const dir = shiftKey ? -1 : 1;
      let nextCol = colIdx + dir;
      while (nextCol >= 0 && nextCol < cols.length) {
        if (cols[nextCol].editable) {
          startEditingDraftCell(draftId, nextCol);
          return;
        }
        nextCol += dir;
      }
      setEditingDraftCell(null);
      resultsPaneRef.current?.focus({ preventScroll: true });
    },
    [stageDraftRowCell, startEditingDraftCell],
  );

  const handleInsertNewRow = useCallback(
    (afterRowIdx?: number | null) => {
      if (!isResultEditable || isSavingEdits || !onInsertRow) return;
      const fallbackOrigIdx = activeCell ? resolveOriginalRowIndex(activeCell.rowIdx) : null;
      const draftId = onInsertRow(afterRowIdx ?? fallbackOrigIdx);
      closeContextMenu();
      if (draftId) {
        const firstEditableCol = columnsMetaRef.current.findIndex(
          (col) => col.editable && !col.isAutoIncrement && !col.hasDefault,
        );
        const fallbackCol = columnsMetaRef.current.findIndex((col) => col.editable);
        const targetCol = firstEditableCol >= 0 ? firstEditableCol : fallbackCol;
        if (targetCol >= 0) {
          window.requestAnimationFrame(() => {
            startEditingDraftCell(draftId, targetCol);
          });
        }
      }
    },
    [isResultEditable, isSavingEdits, onInsertRow, activeCell, resolveOriginalRowIndex, closeContextMenu, startEditingDraftCell],
  );

  const handleDuplicateTargetRow = useCallback(
    (sourceRowIdx: number) => {
      if (!isResultEditable || isSavingEdits || !onDuplicateRow) return;
      const draftId = onDuplicateRow(sourceRowIdx);
      closeContextMenu();
      if (draftId) {
        const firstEditableCol = columnsMetaRef.current.findIndex((col) => col.editable);
        if (firstEditableCol >= 0) {
          window.requestAnimationFrame(() => {
            startEditingDraftCell(draftId, firstEditableCol);
          });
        }
      }
    },
    [isResultEditable, isSavingEdits, onDuplicateRow, closeContextMenu, startEditingDraftCell],
  );

  const handleToggleDeleteSelectedRows = useCallback(() => {
    if (!isResultEditable || isSavingEdits || selectedRowIndices.length === 0) return;
    const allDeleted = selectedRowIndices.every((idx) =>
      stagingStats.deletedRowIndices.has(idx),
    );
    if (allDeleted) {
      onUnmarkRowsForDelete?.(selectedRowIndices);
    } else if (onMarkRowsForDelete) {
      onMarkRowsForDelete(selectedRowIndices);
    } else if (onToggleDeleteRow && selectedRowIndices.length === 1) {
      onToggleDeleteRow(selectedRowIndices[0]);
    }
    closeContextMenu();
  }, [
    isResultEditable,
    isSavingEdits,
    selectedRowIndices,
    stagingStats.deletedRowIndices,
    onMarkRowsForDelete,
    onUnmarkRowsForDelete,
    onToggleDeleteRow,
    closeContextMenu,
  ]);

  const handleRequestSaveEdits = useCallback(() => {
    if (!hasStagedEdits || isSavingEdits || !onSaveGridEdits) return;
    if (saveSecurity.isBlocked || saveSecurity.requiresConfirmation) {
      setSqlModalMode('confirm-save');
      return;
    }
    void onSaveGridEdits();
  }, [hasStagedEdits, isSavingEdits, onSaveGridEdits, saveSecurity]);

  const handleConfirmSaveFromModal = useCallback(async () => {
    if (!onSaveGridEdits || isSavingEdits || saveSecurity.isBlocked) return;
    const outcome = await onSaveGridEdits();
    if (outcome.ok) {
      setSqlModalMode(null);
    }
  }, [onSaveGridEdits, isSavingEdits, saveSecurity.isBlocked]);

  // Suporte global a Espaço para Pan temporário e encerramento de arrastes
  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (
        event.code === 'Space' &&
        !event.repeat &&
        !event.shiftKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !isEditableKeyboardTarget(event.target)
      ) {
        setIsSpacePressed(true);
      }
      if (event.key === 'Escape') {
        closeContextMenu();
      }
    };
    const handleKeyUp = (event: globalThis.KeyboardEvent) => {
      if (event.code === 'Space') {
        setIsSpacePressed(false);
        panDragRef.current = null;
        setIsPanning(false);
      }
    };
    const handleWindowBlur = () => {
      setIsSpacePressed(false);
      panDragRef.current = null;
      setIsPanning(false);
      isSelectingRangeRef.current = false;
    };
    const handleMouseUp = () => {
      panDragRef.current = null;
      setIsPanning(false);
      isSelectingRangeRef.current = false;
    };
    const handleGlobalClick = () => {
      closeContextMenu();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('click', handleGlobalClick);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('click', handleGlobalClick);
    };
  }, [closeContextMenu]);

  useEffect(() => {
    return () => {
      if (copyFeedbackTimerRef.current !== null) {
        window.clearTimeout(copyFeedbackTimerRef.current);
      }
    };
  }, []);

  const activeMatchKey = useMemo<string | null>(() => {
    if (!activeCell || selectedCells.size > 1) return null;
    const row = displayedRows[activeCell.rowIdx];
    const col = activeColumns[activeCell.colIdx];
    if (!row || !col) return null;
    return normalizeMatchValue(row[col.name]);
  }, [activeCell, selectedCells.size, displayedRows, activeColumns]);

  const matchCount = useMemo<number>(() => {
    if (activeMatchKey === null) return 0;
    return countMatchingCells(displayedRows, activeColumns, activeMatchKey);
  }, [displayedRows, activeColumns, activeMatchKey]);

  const matchFlashToken = useMemo<string>(
    () => (activeMatchKey === null ? '' : hashMatchKey(activeMatchKey)),
    [activeMatchKey],
  );

  const activeCellFilterIndex = useMemo<number>(() => {
    if (!activeCell || activeMatchFilters.length === 0) return -1;
    const entry = displayedRowEntries[activeCell.rowIdx];
    const col = activeColumns[activeCell.colIdx];
    if (!entry || !col) return -1;
    return findMatchingFilterIndex(activeMatchFilters, {
      columnName: col.name,
      value: entry.row[col.name],
    });
  }, [activeCell, activeMatchFilters, displayedRowEntries, activeColumns]);

  const applyFiltersWithSelectionPreservation = useCallback(
    (updater: (prev: GridMatchFilter[]) => GridMatchFilter[]) => {
      const currentActiveOrigIdx = activeCell
        ? (displayedRowEntriesRef.current[activeCell.rowIdx]?.originalRowIndex ?? null)
        : null;
      const currentActiveColIdx = activeCell?.colIdx ?? 0;

      const nextFilters = updater(activeMatchFilters);
      const nextResult = applyGridMatchFilters(effectiveDisplayRows, activeColumns, nextFilters);
      setActiveMatchFilters(nextFilters);
      setEditingCell(null);
      setSelectedColumnIdx(null);

      if (currentActiveOrigIdx !== null) {
        const nextVisualIdx = nextResult.rows.findIndex(
          (entry) => entry.originalRowIndex === currentActiveOrigIdx,
        );
        if (nextVisualIdx >= 0) {
          const nextCoord = { rowIdx: nextVisualIdx, colIdx: currentActiveColIdx };
          setActiveCell(nextCoord);
          setSelectionAnchor(nextCoord);
          setSelectedCells(new Set([getCellKey(nextCoord.rowIdx, nextCoord.colIdx)]));
          return;
        }
      }

      setActiveCell(null);
      setSelectionAnchor(null);
      setSelectedCells(new Set());
    },
    [activeCell, activeMatchFilters, effectiveDisplayRows, activeColumns],
  );

  const handleApplyMatchFilterFromActiveCell = useCallback(() => {
    if (!activeCell) return;
    const entry = displayedRowEntries[activeCell.rowIdx];
    const col = activeColumns[activeCell.colIdx];
    if (!entry || !col) return;
    const cellValue = entry.row[col.name];
    applyFiltersWithSelectionPreservation((prev) =>
      addOrToggleGridMatchFilter(prev, {
        columnName: col.name,
        value: cellValue,
        scope: 'same-column',
        operator: 'equals',
      }),
    );
  }, [activeCell, displayedRowEntries, activeColumns, applyFiltersWithSelectionPreservation]);

  const handleOpenMatchModalFromActiveCell = useCallback(() => {
    if (!activeCell) return;
    const entry = displayedRowEntries[activeCell.rowIdx];
    const col = activeColumns[activeCell.colIdx];
    if (!entry || !col) return;
    const cellValue = entry.row[col.name];
    setMatchModalFilters([
      createGridMatchFilter({
        columnName: col.name,
        value: cellValue,
        scope: 'same-column',
        operator: 'equals',
      }),
    ]);
  }, [activeCell, displayedRowEntries, activeColumns]);

  const handleOpenMatchModalFromActiveFilters = useCallback(() => {
    if (activeMatchFilters.length === 0) return;
    setMatchModalFilters(activeMatchFilters.map((filter) => ({ ...filter })));
  }, [activeMatchFilters]);

  const handleToggleFilterScope = useCallback(
    (filterId: string) => {
      applyFiltersWithSelectionPreservation((prev) => toggleGridMatchFilterScope(prev, filterId));
    },
    [applyFiltersWithSelectionPreservation],
  );

  const handleToggleFilterOperator = useCallback(
    (filterId: string) => {
      applyFiltersWithSelectionPreservation((prev) =>
        toggleGridMatchFilterOperator(prev, filterId),
      );
    },
    [applyFiltersWithSelectionPreservation],
  );

  const handleRemoveFilter = useCallback(
    (filterId: string) => {
      applyFiltersWithSelectionPreservation((prev) => removeGridMatchFilter(prev, filterId));
    },
    [applyFiltersWithSelectionPreservation],
  );

  const handleClearAllMatchFilters = useCallback(() => {
    if (activeMatchFilters.length === 0) return;
    applyFiltersWithSelectionPreservation(() => []);
    resultsPaneRef.current?.focus({ preventScroll: true });
  }, [activeMatchFilters.length, applyFiltersWithSelectionPreservation]);

  const handleCopyActiveFiltersWhere = useCallback(async () => {
    const whereClause = buildMatchFiltersWhereClause({
      filters: activeMatchFilters,
      columns: activeColumns,
      engine,
    });
    if (!whereClause) return;
    try {
      await navigator.clipboard.writeText(whereClause);
      showCopyFeedback('Cláusula WHERE copiada');
    } catch {
      showCopyFeedback('Falha ao copiar');
    }
  }, [activeMatchFilters, activeColumns, engine, showCopyFeedback]);

  const updateCalcPrefs = useCallback(
    (updater: (prev: CalcPanelPreferences) => CalcPanelPreferences) => {
      setCalcPrefs((prev) => {
        const next = updater(prev);
        saveCalcPanelPrefs(next);
        return next;
      });
    },
    [],
  );

  const calcSelectionMatrix = useMemo(() => {
    if ((!calcPrefs.isOpen && !isWidgetDetached) || displayedRows.length === 0 || activeColumns.length === 0) {
      return null;
    }
    const keys =
      selectedCells.size > 0
        ? selectedCells
        : activeCell
          ? new Set([getCellKey(activeCell.rowIdx, activeCell.colIdx)])
          : new Set<string>();
    if (keys.size === 0) return null;
    return getSelectedMatrix(displayedRows, activeColumns, keys);
  }, [calcPrefs.isOpen, isWidgetDetached, displayedRows, activeColumns, selectedCells, activeCell]);

  const calcSummary = useMemo(
    () =>
      calculateGridMetrics(calcSelectionMatrix?.flatValues ?? [], {
        interpretMode: calcPrefs.interpretMode,
      }),
    [calcSelectionMatrix, calcPrefs.interpretMode],
  );

  const calcColumnHint = calcSelectionMatrix?.isSingleColumn
    ? calcSelectionMatrix.columns[0]
    : undefined;

  const buildCalcWidgetSnapshot = useCallback((): CalcWidgetSnapshot => {
    return {
      cellCount: calcSummary.cellCount,
      nonNullCount: calcSummary.nonNullCount,
      nullCount: calcSummary.nullCount,
      dataKind: calcSummary.dataKind,
      effectiveKind: calcSummary.effectiveKind,
      interpretMode: calcSummary.interpretMode,
      numericEligibleCount: calcSummary.numericEligibleCount,
      metrics: calcSummary.metrics,
      visibleMetricIds: calcPrefs.visibleMetricIds,
      theme: activeTheme,
      isDev,
      alwaysOnTop: calcPrefs.alwaysOnTop,
      columnHint: calcColumnHint,
    };
  }, [calcSummary, calcPrefs.visibleMetricIds, calcPrefs.alwaysOnTop, activeTheme, isDev, calcColumnHint]);

  // Sincronização em tempo real com o widget flutuante destacável
  useEffect(() => {
    if (!isWidgetDetached || !window.southApi?.pushCalcWidgetState) return;
    void window.southApi.pushCalcWidgetState(buildCalcWidgetSnapshot());
  }, [isWidgetDetached, buildCalcWidgetSnapshot]);

  // Eventos vindos da janela secundária do widget
  useEffect(() => {
    const api = window.southApi;
    if (!api) return undefined;

    const unsubStatus =
      typeof api.onCalcWidgetStatusChanged === 'function'
        ? api.onCalcWidgetStatusChanged((status) => {
            setIsWidgetDetached(status.isOpen);
            updateCalcPrefs((prev) => ({ ...prev, alwaysOnTop: status.alwaysOnTop }));
          })
        : () => undefined;

    const unsubDock =
      typeof api.onCalcWidgetDockRequested === 'function'
        ? api.onCalcWidgetDockRequested(() => {
            setIsWidgetDetached(false);
            setAuxPanelTab('calc');
            updateCalcPrefs((prev) => ({ ...prev, isOpen: true }));
          })
        : () => undefined;

    const unsubOptions =
      typeof api.onCalcWidgetOptionsUpdated === 'function'
        ? api.onCalcWidgetOptionsUpdated((patch) => {
            updateCalcPrefs((prev) => ({
              ...prev,
              interpretMode: patch.interpretMode ?? prev.interpretMode,
              visibleMetricIds: patch.visibleMetricIds ?? prev.visibleMetricIds,
            }));
          })
        : () => undefined;

    return () => {
      unsubStatus();
      unsubDock();
      unsubOptions();
    };
  }, [updateCalcPrefs]);

  const handleToggleAuxPanel = useCallback(() => {
    updateCalcPrefs((prev) => ({ ...prev, isOpen: !prev.isOpen }));
  }, [updateCalcPrefs]);

  const handleChangeCalcInterpretMode = useCallback(
    (interpretMode: CalcInterpretMode) => {
      updateCalcPrefs((prev) => ({ ...prev, interpretMode }));
    },
    [updateCalcPrefs],
  );

  const handleToggleCalcMetric = useCallback(
    (id: CalcMetricId) => {
      updateCalcPrefs((prev) => ({
        ...prev,
        visibleMetricIds: toggleVisibleMetricId(prev.visibleMetricIds, id),
      }));
    },
    [updateCalcPrefs],
  );

  const handleResetCalcMetrics = useCallback(() => {
    updateCalcPrefs((prev) => ({
      ...prev,
      visibleMetricIds: [...DEFAULT_VISIBLE_CALC_METRICS],
    }));
  }, [updateCalcPrefs]);

  const handleDetachCalcWidget = useCallback(() => {
    if (!window.southApi?.openCalcWidget) return;
    setIsWidgetDetached(true);
    void window.southApi.openCalcWidget(buildCalcWidgetSnapshot()).then((status) => {
      setIsWidgetDetached(status.isOpen);
      updateCalcPrefs((prev) => ({ ...prev, alwaysOnTop: status.alwaysOnTop }));
    });
  }, [buildCalcWidgetSnapshot, updateCalcPrefs]);

  const handleDockCalcWidget = useCallback(() => {
    setIsWidgetDetached(false);
    setAuxPanelTab('calc');
    updateCalcPrefs((prev) => ({ ...prev, isOpen: true }));
    void window.southApi?.closeCalcWidget();
  }, [updateCalcPrefs]);

  const activeCellValueInfo = useMemo(() => {
    if (!activeCell) {
      return {
        hasSelection: false,
        value: null as unknown,
        originalValue: null as unknown,
        columnName: undefined as string | undefined,
        columnDataType: undefined as string | undefined,
        rowNumber: undefined as number | undefined,
        rowIdx: -1,
        isEditable: false,
        readOnlyReason: undefined as string | undefined,
        isEdited: false,
      };
    }
    const entry = displayedRowEntries[activeCell.rowIdx];
    const origIdx = entry?.originalRowIndex ?? -1;
    const row = origIdx >= 0 ? activeRows[origIdx] : undefined;
    const col = activeColumns[activeCell.colIdx];
    if (!row || !col) {
      return {
        hasSelection: false,
        value: null as unknown,
        originalValue: null as unknown,
        columnName: undefined as string | undefined,
        columnDataType: undefined as string | undefined,
        rowNumber: undefined as number | undefined,
        rowIdx: -1,
        isEditable: false,
        readOnlyReason: undefined as string | undefined,
        isEdited: false,
      };
    }
    const stageKey = buildStagingCellKey(origIdx, col.name);
    const staged = gridStaging?.editsByCellKey[stageKey];
    const cellCheck = evaluateCellEditability(editability, col.name);
    return {
      hasSelection: true,
      value: staged ? staged.newValue : row[col.name],
      originalValue: row[col.name],
      columnName: col.name,
      columnDataType: cellCheck.binding?.dataType ?? col.dataType,
      rowNumber: origIdx + 1,
      rowIdx: origIdx,
      isEditable: Boolean(isResultEditable && cellCheck.editable && !isSavingEdits),
      readOnlyReason: cellCheck.reason,
      isEdited: Boolean(staged),
    };
  }, [activeCell, displayedRowEntries, activeRows, activeColumns, gridStaging, editability, isResultEditable, isSavingEdits]);

  const buildValueWidgetSnapshot = useCallback((): ValueWidgetSnapshot => {
    return {
      hasSelection: activeCellValueInfo.hasSelection,
      value: activeCellValueInfo.value,
      columnName: activeCellValueInfo.columnName,
      rowNumber: activeCellValueInfo.rowNumber,
      theme: activeTheme,
      isDev,
      alwaysOnTop: valueWidgetAlwaysOnTop,
    };
  }, [activeCellValueInfo, activeTheme, isDev, valueWidgetAlwaysOnTop]);

  // Sincronização em tempo real com o widget flutuante de Valor
  useEffect(() => {
    if (!isValueWidgetDetached || !window.southApi?.pushValueWidgetState) return;
    void window.southApi.pushValueWidgetState(buildValueWidgetSnapshot());
  }, [isValueWidgetDetached, buildValueWidgetSnapshot]);

  // Eventos vindos da janela secundária do widget de Valor
  useEffect(() => {
    const api = window.southApi;
    if (!api) return undefined;

    const unsubStatus =
      typeof api.onValueWidgetStatusChanged === 'function'
        ? api.onValueWidgetStatusChanged((status) => {
            setIsValueWidgetDetached(status.isOpen);
            setValueWidgetAlwaysOnTop(status.alwaysOnTop);
          })
        : () => undefined;

    const unsubDock =
      typeof api.onValueWidgetDockRequested === 'function'
        ? api.onValueWidgetDockRequested(() => {
            setIsValueWidgetDetached(false);
            setAuxPanelTab('value');
            updateCalcPrefs((prev) => ({ ...prev, isOpen: true }));
          })
        : () => undefined;

    return () => {
      unsubStatus();
      unsubDock();
    };
  }, [updateCalcPrefs]);

  const handleDetachValueWidget = useCallback(() => {
    if (!window.southApi?.openValueWidget) return;
    setIsValueWidgetDetached(true);
    void window.southApi.openValueWidget(buildValueWidgetSnapshot()).then((status) => {
      setIsValueWidgetDetached(status.isOpen);
      setValueWidgetAlwaysOnTop(status.alwaysOnTop);
    });
  }, [buildValueWidgetSnapshot]);

  const handleDockValueWidget = useCallback(() => {
    setIsValueWidgetDetached(false);
    setAuxPanelTab('value');
    updateCalcPrefs((prev) => ({ ...prev, isOpen: true }));
    void window.southApi?.closeValueWidget();
  }, [updateCalcPrefs]);

  const updateAuxPanelWidths = useCallback((updater: (prev: AuxPanelWidths) => AuxPanelWidths) => {
    setAuxPanelWidths((prev) => {
      const next = updater(prev);
      saveAuxPanelWidths(next);
      return next;
    });
  }, []);

  const handleAuxPanelResizeDelta = useCallback(
    (delta: number) => {
      const containerWidth = resultsBodyRef.current?.clientWidth ?? 0;
      updateAuxPanelWidths((prev) => {
        const current = prev[auxPanelTab];
        // Divisor fica à esquerda do painel: arrastar à esquerda (delta < 0) aumenta a largura
        const nextWidth = clampAuxPanelWidth(current - delta, containerWidth);
        return { ...prev, [auxPanelTab]: nextWidth };
      });
    },
    [auxPanelTab, updateAuxPanelWidths],
  );

  const handleAuxPanelResizeReset = useCallback(() => {
    const containerWidth = resultsBodyRef.current?.clientWidth ?? 0;
    updateAuxPanelWidths((prev) => ({
      ...prev,
      [auxPanelTab]: clampAuxPanelWidth(DEFAULT_AUX_PANEL_WIDTHS[auxPanelTab], containerWidth),
    }));
  }, [auxPanelTab, updateAuxPanelWidths]);

  const handleCloseAuxPanel = useCallback(() => {
    updateCalcPrefs((prev) => ({ ...prev, isOpen: false }));
  }, [updateCalcPrefs]);

  const handleCopySelection = useCallback(
    async (format: GridCopyFormat, overrideKeys?: ReadonlySet<string> | null) => {
      if (activeColumns.length === 0 || displayedRows.length === 0) return;
      const snapshotKeys = overrideKeys ?? contextMenuTargetKeysRef.current;
      const targetKeys =
        snapshotKeys && snapshotKeys.size > 0
          ? snapshotKeys
          : selectedCells.size > 0
            ? selectedCells
            : activeCell
              ? new Set([getCellKey(activeCell.rowIdx, activeCell.colIdx)])
              : new Set<string>();
      if (targetKeys.size === 0) return;

      const matrix = getSelectedMatrix(displayedRows, activeColumns, targetKeys);
      if (matrix.cellCount === 0) return;

      try {
        if (matrix.cellCount === 1 && (copySingleCellPlainText || format === 'table' || format === 'tsv')) {
          const singleText = formatCellPlainText(matrix.flatValues[0]);
          await writeGridClipboard(singleText);
          showCopyFeedback('Copiado: valor da célula');
        } else {
          const payload = buildGridClipboardPayload(
            format,
            matrix.columns,
            matrix.rows,
            matrix.flatValues,
          );
          if (!payload.text && !payload.html) return;
          await writeGridClipboard(payload.text, payload.html);
          if (format === 'in' && !matrix.isSingleColumn) {
            showCopyFeedback(`Copiado: ${getGridCopyFormatLabel(format)} (múltiplas colunas agrupadas)`);
          } else {
            showCopyFeedback(`Copiado: ${getGridCopyFormatLabel(format)}`);
          }
        }
      } catch {
        showCopyFeedback('Falha ao copiar');
      } finally {
        closeContextMenu();
        if (cursorMode === 'select') {
          resultsPaneRef.current?.focus({ preventScroll: true });
        }
      }
    },
    [
      activeColumns,
      displayedRows,
      selectedCells,
      activeCell,
      copySingleCellPlainText,
      closeContextMenu,
      cursorMode,
      showCopyFeedback,
    ],
  );

  const handleTableWrapMouseDown = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (event.button === 1 || (event.button === 0 && isPanCursorActive)) {
        const wrap = tableWrapRef.current;
        if (!wrap) return;
        event.preventDefault();
        setContextMenu(null);
        panDragRef.current = {
          startX: event.clientX,
          startY: event.clientY,
          scrollLeft: wrap.scrollLeft,
          scrollTop: wrap.scrollTop,
        };
        setIsPanning(true);
      }
    },
    [isPanCursorActive],
  );

  const handleTableWrapMouseMove = useCallback((event: MouseEvent<HTMLDivElement>) => {
    const drag = panDragRef.current;
    const wrap = tableWrapRef.current;
    if (!drag || !wrap) return;
    event.preventDefault();
    wrap.scrollLeft = drag.scrollLeft - (event.clientX - drag.startX);
    wrap.scrollTop = drag.scrollTop - (event.clientY - drag.startY);
  }, []);

  const handleCellMouseDown = useCallback(
    (event: MouseEvent<HTMLTableSectionElement>, rowIdx: number, colIdx: number) => {
      if (isPanCursorActive || event.button === 1) return;
      if (event.button === 2) {
        if (cursorMode === 'default') {
          const nativeKeys = getNativeSelectedCellKeys(tableBodyRef.current);
          if (nativeKeys.size > 0) {
            return;
          }
        }
        const key = getCellKey(rowIdx, colIdx);
        if (!selectedCells.has(key)) {
          const coord = { rowIdx, colIdx };
          setActiveCell(coord);
          setSelectionAnchor(coord);
          setSelectedCells(new Set([key]));
          setSelectedColumnIdx(null);
        }
        return;
      }
      if (event.button !== 0) return;

      const coord: GridCellCoord = { rowIdx, colIdx };
      setSelectedColumnIdx(null);

      if (cursorMode === 'select') {
        event.preventDefault();
        resultsPaneRef.current?.focus({ preventScroll: true });
        if (event.shiftKey && selectionAnchor) {
          setSelectedCells(getRangeCellKeys(selectionAnchor, coord));
          setActiveCell(coord);
        } else if (event.ctrlKey || event.metaKey) {
          setSelectedCells((prev) => toggleCellSelection(prev, coord));
          setActiveCell(coord);
          setSelectionAnchor(coord);
        } else {
          setActiveCell(coord);
          setSelectionAnchor(coord);
          setSelectedCells(new Set([getCellKey(rowIdx, colIdx)]));
          isSelectingRangeRef.current = true;
        }
      } else {
        setActiveCell(coord);
        setSelectionAnchor(coord);
        setSelectedCells(new Set([getCellKey(rowIdx, colIdx)]));
      }
    },
    [cursorMode, isPanCursorActive, selectedCells, selectionAnchor],
  );

  const handleCellMouseEnter = useCallback(
    (rowIdx: number, colIdx: number) => {
      if (!isSelectingRangeRef.current || cursorMode !== 'select' || !selectionAnchor) return;
      const coord: GridCellCoord = { rowIdx, colIdx };
      setActiveCell(coord);
      setSelectedCells(getRangeCellKeys(selectionAnchor, coord));
    },
    [cursorMode, selectionAnchor],
  );

  const handleHeaderClick = useCallback(
    (colIdx: number) => {
      if (cursorMode !== 'select' || isPanCursorActive || displayedRows.length === 0) return;
      resultsPaneRef.current?.focus({ preventScroll: true });
      setSelectedColumnIdx(colIdx);
      setSelectedCells(getColumnCellKeys(colIdx, displayedRows.length));
      setSelectionAnchor({ rowIdx: 0, colIdx });
      setActiveCell({ rowIdx: 0, colIdx });
    },
    [cursorMode, isPanCursorActive, displayedRows.length],
  );

  const handleTableContextMenu = useCallback(
    (event: MouseEvent<HTMLTableSectionElement>) => {
      const target = event.target instanceof Element ? event.target.closest('td[data-row-idx]') : null;
      if (!(target instanceof HTMLTableCellElement)) return;
      event.preventDefault();
      event.stopPropagation();

      let targetKeys: Set<string>;
      if (cursorMode === 'default') {
        const nativeKeys = getNativeSelectedCellKeys(tableBodyRef.current);
        if (nativeKeys.size > 0) {
          targetKeys = nativeKeys;
        } else {
          const r = Number(target.dataset.rowIdx);
          const c = Number(target.dataset.colIdx);
          targetKeys =
            Number.isInteger(r) && Number.isInteger(c)
              ? new Set([getCellKey(r, c)])
              : new Set(selectedCells);
        }
      } else {
        targetKeys = new Set(selectedCells);
        if (targetKeys.size === 0) {
          const r = Number(target.dataset.rowIdx);
          const c = Number(target.dataset.colIdx);
          if (Number.isInteger(r) && Number.isInteger(c)) {
            targetKeys.add(getCellKey(r, c));
          }
        }
      }

      contextMenuTargetKeysRef.current = targetKeys;
      setContextMenuCellCount(targetKeys.size);
      const targetRowIdx = Number(target.dataset.rowIdx);
      const targetColIdx = Number(target.dataset.colIdx);
      setContextMenuTargetCoord(
        Number.isInteger(targetRowIdx) && Number.isInteger(targetColIdx)
          ? { rowIdx: targetRowIdx, colIdx: targetColIdx }
          : null,
      );

      const maxX = window.innerWidth - 260;
      const maxY = window.innerHeight - 440;
      setContextMenu({
        x: Math.max(8, Math.min(event.clientX, maxX)),
        y: Math.max(8, Math.min(event.clientY, maxY)),
      });
    },
    [cursorMode, selectedCells],
  );

  // Mantém a célula ativa visível via rolagem mínima segura (thead sticky e coluna #)
  useEffect(() => {
    if (!pendingScrollToActiveRef.current || !activeCell) return;
    pendingScrollToActiveRef.current = false;
    const wrap = tableWrapRef.current;
    const tbody = tableBodyRef.current;
    if (!wrap || !tbody) return;
    const cellEl = tbody.querySelector(
      `td[data-row-idx="${activeCell.rowIdx}"][data-col-idx="${activeCell.colIdx}"]`,
    );
    if (!(cellEl instanceof HTMLTableCellElement)) return;

    const tableEl = wrap.querySelector('table');
    const theadEl = tableEl?.querySelector('thead');
    const indexHeaderEl = theadEl?.querySelector('th.south-results-row-index');
    const stickyTopHeight = theadEl instanceof HTMLElement ? theadEl.getBoundingClientRect().height : 0;
    const stickyLeftWidth =
      indexHeaderEl instanceof HTMLElement ? indexHeaderEl.getBoundingClientRect().width : 0;

    const next = computeStickySafeScrollOffset(
      wrap.getBoundingClientRect(),
      cellEl.getBoundingClientRect(),
      stickyTopHeight,
      stickyLeftWidth,
      wrap.scrollTop,
      wrap.scrollLeft,
    );
    if (Math.abs(next.scrollTop - wrap.scrollTop) > 0.5) {
      wrap.scrollTop = next.scrollTop;
    }
    if (Math.abs(next.scrollLeft - wrap.scrollLeft) > 0.5) {
      wrap.scrollLeft = next.scrollLeft;
    }
  }, [activeCell]);

  useEffect(() => {
    if (quickJumpOpen) {
      quickJumpInputRef.current?.focus();
      quickJumpInputRef.current?.select();
    }
  }, [quickJumpOpen]);

  const applyKeyboardMove = useCallback(
    (direction: GridMoveDirection, extend: boolean) => {
      const bounds = { rowCount: displayedRows.length, colCount: activeColumns.length };
      if (bounds.rowCount === 0 || bounds.colCount === 0) return;

      const wrap = tableWrapRef.current;
      const theadHeight =
        wrap?.querySelector('thead')?.getBoundingClientRect().height ?? 28;
      const visibleHeight = wrap ? Math.max(28, wrap.clientHeight - theadHeight) : 280;
      const pageStep = Math.max(1, Math.floor(visibleHeight / 28));

      setSelectedColumnIdx(null);
      pendingScrollToActiveRef.current = true;

      if (extend) {
        const res = extendGridSelection(selectionAnchor ?? activeCell, activeCell, direction, bounds, pageStep);
        if (!res) return;
        if (!selectionAnchor) {
          setSelectionAnchor(activeCell ?? res.target);
        }
        setActiveCell(res.target);
        setSelectedCells(res.keys);
      } else {
        const target = moveGridCell(activeCell, direction, bounds, pageStep);
        if (!target) return;
        setActiveCell(target);
        setSelectionAnchor(target);
        setSelectedCells(new Set([getCellKey(target.rowIdx, target.colIdx)]));
      }
    },
    [displayedRows.length, activeColumns.length, selectionAnchor, activeCell],
  );

  const handleJumpToMatch = useCallback(
    (direction: 'next' | 'prev') => {
      if (!activeCell || !activeMatchKey) return;
      const found = findMatchingCellCoord(
        displayedRows,
        activeColumns,
        activeCell,
        activeMatchKey,
        direction,
        'grid',
      );
      if (!found || (found.rowIdx === activeCell.rowIdx && found.colIdx === activeCell.colIdx)) {
        showCopyFeedback('Nenhuma outra ocorrência igual');
        return;
      }
      pendingScrollToActiveRef.current = true;
      setSelectedColumnIdx(null);
      setActiveCell(found);
      setSelectionAnchor(found);
      setSelectedCells(new Set([getCellKey(found.rowIdx, found.colIdx)]));
    },
    [activeCell, activeMatchKey, displayedRows, activeColumns, showCopyFeedback],
  );

  const quickJumpMatches = useMemo(() => {
    const query = quickJumpValue.trim().toLowerCase();
    if (!query || /^\d+$/.test(query)) return [];
    return activeColumns
      .map((col, idx) => ({ name: col.name, idx }))
      .filter((item) => item.name.toLowerCase().includes(query))
      .slice(0, 8);
  }, [quickJumpValue, activeColumns]);

  const executeQuickJump = useCallback(
    (rawValue?: string, explicitColIdx?: number) => {
      const rowCount = displayedRows.length;
      const colCount = activeColumns.length;
      if (rowCount === 0 || colCount === 0) return;

      let target: GridCellCoord | null = null;
      if (typeof explicitColIdx === 'number' && explicitColIdx >= 0 && explicitColIdx < colCount) {
        target = {
          rowIdx: activeCell ? Math.max(0, Math.min(activeCell.rowIdx, rowCount - 1)) : 0,
          colIdx: explicitColIdx,
        };
      } else {
        const trimmed = (rawValue ?? quickJumpValue).trim();
        if (/^\d+$/.test(trimmed)) {
          const parsedRow = Number(trimmed) - 1;
          const mappedVisualIdx = displayedRowEntries.findIndex(
            (entry) => entry.originalRowIndex === parsedRow,
          );
          target = {
            rowIdx:
              mappedVisualIdx >= 0
                ? mappedVisualIdx
                : Math.max(0, Math.min(parsedRow, rowCount - 1)),
            colIdx: activeCell ? Math.max(0, Math.min(activeCell.colIdx, colCount - 1)) : 0,
          };
        } else if (trimmed.length > 0) {
          const lowered = trimmed.toLowerCase();
          const colIdx = activeColumns.findIndex((c) => c.name.toLowerCase().includes(lowered));
          if (colIdx >= 0) {
            target = {
              rowIdx: activeCell ? Math.max(0, Math.min(activeCell.rowIdx, rowCount - 1)) : 0,
              colIdx,
            };
          }
        }
      }

      if (target) {
        pendingScrollToActiveRef.current = true;
        setSelectedColumnIdx(null);
        setActiveCell(target);
        setSelectionAnchor(target);
        setSelectedCells(new Set([getCellKey(target.rowIdx, target.colIdx)]));
        setQuickJumpOpen(false);
        setQuickJumpValue('');
        resultsPaneRef.current?.focus({ preventScroll: true });
      }
    },
    [displayedRows.length, displayedRowEntries, activeColumns, activeCell, quickJumpValue],
  );

  const handleGridKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>) => {
      // Ordem estrita de prioridade para Esc: modal aberto -> edição inline -> salto Ctrl+G -> menu -> limpar filtros.
      if (event.key === 'Escape') {
        if (matchModalFilters !== null) {
          event.preventDefault();
          setMatchModalFilters(null);
          return;
        }
        if (sqlModalMode !== null || editingCell || editingDraftCell || quickJumpOpen) {
          return;
        }
        if (contextMenu) {
          event.preventDefault();
          closeContextMenu();
          return;
        }
        if (activeMatchFilters.length > 0) {
          event.preventDefault();
          handleClearAllMatchFilters();
          return;
        }
        return;
      }

      if (editingCell || editingDraftCell) return;
      if (isEditableKeyboardTarget(event.target)) return;

      const isCtrlOrMeta = event.ctrlKey || event.metaKey;
      const lowerKey = event.key.toLowerCase();

      if (isCtrlOrMeta && lowerKey === 'g') {
        if (displayedRows.length > 0 && activeColumns.length > 0) {
          event.preventDefault();
          setQuickJumpOpen(true);
          setQuickJumpValue('');
        }
        return;
      }

      if (event.key === 'F3' && activeCell && activeMatchKey) {
        event.preventDefault();
        handleJumpToMatch(event.shiftKey ? 'prev' : 'next');
        return;
      }

      if (isCtrlOrMeta && lowerKey === 'c') {
        if (event.shiftKey) {
          if (selectedCells.size > 0 || activeCell) {
            event.preventDefault();
            void handleCopySelection('table-headers', selectedCells.size > 0 ? selectedCells : null);
          }
          return;
        }
        if (cursorMode === 'select' && (selectedCells.size > 0 || activeCell)) {
          event.preventDefault();
          void handleCopySelection(defaultCopyFormat, selectedCells.size > 0 ? selectedCells : null);
          return;
        }
        if (cursorMode === 'default' && activeCell) {
          const nativeSelectionText = window.getSelection()?.toString() ?? '';
          if (!nativeSelectionText) {
            event.preventDefault();
            void handleCopySelection(defaultCopyFormat, selectedCells.size > 0 ? selectedCells : null);
          }
        }
        return;
      }

      if (isCtrlOrMeta && lowerKey === 's' && hasStagedEdits) {
        event.preventDefault();
        handleRequestSaveEdits();
        return;
      }

      if (activeCell && isResultEditable && !isSavingEdits) {
        if (event.key === 'F2') {
          event.preventDefault();
          startEditingCell(activeCell.rowIdx, activeCell.colIdx);
          return;
        }
        if (isCtrlOrMeta && event.shiftKey && event.key === 'Delete') {
          event.preventDefault();
          handleSetCellNull(activeCell.rowIdx, activeCell.colIdx);
          return;
        }
      }

      if (displayedRows.length === 0 || activeColumns.length === 0) return;

      // Seleção de linha (Shift+Espaço) ou coluna (Ctrl+Espaço)
      if (event.code === 'Space' && event.shiftKey && !isCtrlOrMeta && activeCell) {
        event.preventDefault();
        setSelectedColumnIdx(null);
        setSelectedCells(getRowCellKeys(activeCell.rowIdx, activeColumns.length));
        return;
      }
      if (event.code === 'Space' && isCtrlOrMeta && !event.shiftKey && activeCell) {
        event.preventDefault();
        setSelectedColumnIdx(activeCell.colIdx);
        setSelectedCells(getColumnCellKeys(activeCell.colIdx, displayedRows.length));
        return;
      }

      // Navegação por setas, extremos, páginas, Tab e Enter
      switch (event.key) {
        case 'ArrowUp':
          event.preventDefault();
          applyKeyboardMove(isCtrlOrMeta ? 'col-start' : 'up', event.shiftKey);
          return;
        case 'ArrowDown':
          event.preventDefault();
          applyKeyboardMove(isCtrlOrMeta ? 'col-end' : 'down', event.shiftKey);
          return;
        case 'ArrowLeft':
          event.preventDefault();
          applyKeyboardMove(isCtrlOrMeta ? 'row-start' : 'left', event.shiftKey);
          return;
        case 'ArrowRight':
          event.preventDefault();
          applyKeyboardMove(isCtrlOrMeta ? 'row-end' : 'right', event.shiftKey);
          return;
        case 'Home':
          event.preventDefault();
          applyKeyboardMove(isCtrlOrMeta ? 'grid-start' : 'row-start', event.shiftKey);
          return;
        case 'End':
          event.preventDefault();
          applyKeyboardMove(isCtrlOrMeta ? 'grid-end' : 'row-end', event.shiftKey);
          return;
        case 'PageUp':
          event.preventDefault();
          applyKeyboardMove('page-up', event.shiftKey);
          return;
        case 'PageDown':
          event.preventDefault();
          applyKeyboardMove('page-down', event.shiftKey);
          return;
        case 'Tab':
          if (activeCell) {
            event.preventDefault();
            applyKeyboardMove(event.shiftKey ? 'prev-cell' : 'next-cell', false);
          }
          return;
        case 'Enter':
          if (!isCtrlOrMeta) {
            event.preventDefault();
            applyKeyboardMove('next-row', false);
          }
          return;
      }
    },
    [
      matchModalFilters,
      sqlModalMode,
      editingCell,
      editingDraftCell,
      quickJumpOpen,
      contextMenu,
      closeContextMenu,
      activeMatchFilters.length,
      handleClearAllMatchFilters,
      displayedRows.length,
      activeColumns.length,
      activeCell,
      activeMatchKey,
      handleJumpToMatch,
      cursorMode,
      selectedCells,
      defaultCopyFormat,
      handleCopySelection,
      isResultEditable,
      isSavingEdits,
      startEditingCell,
      handleSetCellNull,
      hasStagedEdits,
      handleRequestSaveEdits,
      applyKeyboardMove,
    ],
  );

  const diffFlashDurationMs = resolveDiffFlashDurationMs(autoRefreshIntervalSeconds);
  const isPersistentDiffFlash = diffFlashDurationMs === null;

  useEffect(() => {
    if (!resultsDiff) {
      setIsDiffFlashActive(false);
      return;
    }
    setDiffNowMs(Date.now());
    const hasChanges = resultsDiff.totalChanges > 0;
    setIsDiffFlashActive(hasChanges);

    const flashTimer =
      hasChanges && diffFlashDurationMs !== null
        ? window.setTimeout(() => {
            setIsDiffFlashActive(false);
          }, diffFlashDurationMs)
        : null;
    const ageInterval = window.setInterval(() => {
      setDiffNowMs(Date.now());
    }, 1000);
    return () => {
      if (flashTimer !== null) {
        window.clearTimeout(flashTimer);
      }
      window.clearInterval(ageInterval);
    };
  }, [resultsDiff?.updatedAtMs, resultsDiff?.totalChanges, diffFlashDurationMs]);

  const clearCellTooltipTimer = useCallback(() => {
    if (cellTooltipTimerRef.current !== null) {
      window.clearTimeout(cellTooltipTimerRef.current);
      cellTooltipTimerRef.current = null;
    }
  }, []);

  const hideCellTooltip = useCallback(() => {
    clearCellTooltipTimer();
    if (activeCellRef.current) {
      activeCellRef.current.removeAttribute('aria-describedby');
      activeCellRef.current = null;
    }
    setCellTooltip(null);
  }, [clearCellTooltipTimer]);

  const scheduleCellTooltip = useCallback(
    (cell: HTMLTableCellElement) => {
      if (activeCellRef.current === cell) return;
      clearCellTooltipTimer();
      if (activeCellRef.current) {
        activeCellRef.current.removeAttribute('aria-describedby');
      }
      activeCellRef.current = cell;

      const content = readCellTooltipContent(cell);
      if (!content) {
        setCellTooltip(null);
        return;
      }

      cellTooltipTimerRef.current = window.setTimeout(() => {
        if (activeCellRef.current !== cell || !cell.isConnected) return;
        cell.setAttribute('aria-describedby', cellTooltipId);
        setCellTooltip({
          content,
          coords: { top: -9999, left: -9999, placement: 'top' },
        });
      }, CELL_TOOLTIP_DELAY_MS);
    },
    [clearCellTooltipTimer, cellTooltipId],
  );

  const updateCellTooltipPosition = useCallback(() => {
    const triggerEl = activeCellRef.current;
    const tooltipEl = cellTooltipElRef.current;
    if (!triggerEl || !tooltipEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const tooltipRect = tooltipEl.getBoundingClientRect();
    const next = computeTooltipPosition(
      triggerRect,
      { width: tooltipRect.width, height: tooltipRect.height },
      { width: window.innerWidth, height: window.innerHeight },
      'top',
    );
    setCellTooltip((prev) => (prev ? { ...prev, coords: next } : null));
  }, []);

  useLayoutEffect(() => {
    if (!cellTooltip) return;
    updateCellTooltipPosition();
  }, [cellTooltip?.content, updateCellTooltipPosition]);

  useEffect(() => {
    if (!cellTooltip) return;

    const handleWindowChange = () => updateCellTooltipPosition();
    const handleGlobalKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        hideCellTooltip();
      }
    };

    window.addEventListener('resize', handleWindowChange);
    window.addEventListener('scroll', handleWindowChange, true);
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('resize', handleWindowChange);
      window.removeEventListener('scroll', handleWindowChange, true);
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [Boolean(cellTooltip), updateCellTooltipPosition, hideCellTooltip]);

  useEffect(() => {
    hideCellTooltip();
  }, [result, scriptExecution?.selectedStepIndex, hideCellTooltip]);

  useEffect(() => {
    return () => {
      clearCellTooltipTimer();
      if (activeCellRef.current) {
        activeCellRef.current.removeAttribute('aria-describedby');
        activeCellRef.current = null;
      }
    };
  }, [clearCellTooltipTimer]);

  const handleTableBodyMouseDown = useCallback(
    (event: MouseEvent<HTMLTableSectionElement>) => {
      const target =
        event.target instanceof Element ? event.target.closest('td[data-row-idx][data-col-idx]') : null;
      if (!(target instanceof HTMLTableCellElement)) return;
      if (event.target instanceof Element && event.target.closest('.south-cell-inline-editor')) {
        return;
      }
      const rowIdx = Number(target.dataset.rowIdx);
      const colIdx = Number(target.dataset.colIdx);
      if (!Number.isInteger(rowIdx) || !Number.isInteger(colIdx)) return;
      if (editingCell && editingCell.rowIdx === rowIdx && editingCell.colIdx === colIdx) return;
      lastHoveredDragKeyRef.current = getCellKey(rowIdx, colIdx);
      handleCellMouseDown(event, rowIdx, colIdx);
    },
    [editingCell, handleCellMouseDown],
  );

  const handleTableBodyDoubleClick = useCallback(
    (event: MouseEvent<HTMLTableSectionElement>) => {
      if (isPanCursorActive) return;
      const target =
        event.target instanceof Element ? event.target.closest('td[data-row-idx][data-col-idx]') : null;
      if (!(target instanceof HTMLTableCellElement)) return;
      if (event.target instanceof Element && event.target.closest('.south-cell-inline-editor')) {
        return;
      }
      const rowIdx = Number(target.dataset.rowIdx);
      const colIdx = Number(target.dataset.colIdx);
      if (!Number.isInteger(rowIdx) || !Number.isInteger(colIdx)) return;
      const col = columnsMetaRef.current[colIdx];
      if (!col || !col.editable || isSavingEditsRef.current) return;
      event.stopPropagation();
      startEditingCell(rowIdx, colIdx);
    },
    [isPanCursorActive, startEditingCell],
  );

  const handleTableBodyMouseOver = useCallback(
    (event: MouseEvent<HTMLTableSectionElement>) => {
      if (isSelectingRangeRef.current && cursorMode === 'select' && selectionAnchor) {
        const dragTarget =
          event.target instanceof Element
            ? event.target.closest('td[data-row-idx][data-col-idx]')
            : null;
        if (dragTarget instanceof HTMLTableCellElement) {
          const rowIdx = Number(dragTarget.dataset.rowIdx);
          const colIdx = Number(dragTarget.dataset.colIdx);
          const dragKey = getCellKey(rowIdx, colIdx);
          if (
            Number.isInteger(rowIdx) &&
            Number.isInteger(colIdx) &&
            lastHoveredDragKeyRef.current !== dragKey
          ) {
            lastHoveredDragKeyRef.current = dragKey;
            handleCellMouseEnter(rowIdx, colIdx);
          }
        }
      }
      const cell = getCellTooltipTarget(event.target);
      if (!cell) {
        hideCellTooltip();
        return;
      }
      scheduleCellTooltip(cell);
    },
    [cursorMode, selectionAnchor, handleCellMouseEnter, hideCellTooltip, scheduleCellTooltip],
  );

  const handleTableBodyMouseOut = useCallback(
    (event: MouseEvent<HTMLTableSectionElement>) => {
      const cell = getCellTooltipTarget(event.target);
      if (!cell) return;
      if (event.relatedTarget instanceof Node && cell.contains(event.relatedTarget)) {
        return;
      }
      hideCellTooltip();
    },
    [hideCellTooltip],
  );

  const handleTableBodyFocus = useCallback(
    (event: FocusEvent<HTMLTableSectionElement>) => {
      const cell = getCellTooltipTarget(event.target);
      if (cell) {
        scheduleCellTooltip(cell);
      }
    },
    [scheduleCellTooltip],
  );

  const handleTableBodyBlur = useCallback(() => {
    hideCellTooltip();
  }, [hideCellTooltip]);

  const cellTooltipPortal = cellTooltip
    ? createPortal(
        <div
          ref={cellTooltipElRef}
          id={cellTooltipId}
          role="tooltip"
          data-placement={cellTooltip.coords.placement}
          className="south-tooltip"
          style={{
            top: `${cellTooltip.coords.top}px`,
            left: `${cellTooltip.coords.left}px`,
          }}
        >
          {cellTooltip.content}
        </div>,
        document.body,
      )
    : null;

  const contextMenuEditMeta = useMemo(() => {
    if (!contextMenuTargetCoord || !isResultEditable) {
      return { canEdit: false, isEdited: false, colName: '', originalRowIndex: -1 };
    }
    const origIdx = resolveOriginalRowIndex(contextMenuTargetCoord.rowIdx);
    const col = activeColumns[contextMenuTargetCoord.colIdx];
    if (!col || origIdx === null) {
      return { canEdit: false, isEdited: false, colName: '', originalRowIndex: -1 };
    }
    const check = evaluateCellEditability(editability, col.name);
    const stageKey = buildStagingCellKey(origIdx, col.name);
    return {
      canEdit: check.editable && !isSavingEdits,
      isEdited: Boolean(gridStaging?.editsByCellKey[stageKey]),
      colName: col.name,
      originalRowIndex: origIdx,
    };
  }, [contextMenuTargetCoord, isResultEditable, resolveOriginalRowIndex, activeColumns, editability, isSavingEdits, gridStaging]);

  const contextMenuPortal = contextMenu
    ? createPortal(
        <div
          className="south-grid-context-menu"
          role="menu"
          aria-label="Ações da célula e cópia da seleção"
          style={{ top: `${contextMenu.y}px`, left: `${contextMenu.x}px` }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenuTargetCoord && isResultEditable && !isSavingEdits && (
            <>
              <div className="south-grid-context-menu-header">Edição inline</div>
              {contextMenuEditMeta.canEdit && (
                <>
                  <button
                    type="button"
                    className="south-grid-context-menu-item"
                    role="menuitem"
                    onClick={() =>
                      startEditingCell(contextMenuTargetCoord.rowIdx, contextMenuTargetCoord.colIdx)
                    }
                  >
                    <span className="south-grid-context-menu-item-label">
                      <Pencil size={12} />
                      <span>Editar célula</span>
                    </span>
                    <span className="south-grid-context-menu-hint">F2</span>
                  </button>
                  <button
                    type="button"
                    className="south-grid-context-menu-item"
                    role="menuitem"
                    onClick={() =>
                      handleSetCellNull(contextMenuTargetCoord.rowIdx, contextMenuTargetCoord.colIdx)
                    }
                  >
                    <span className="south-grid-context-menu-item-label">
                      <Ban size={12} />
                      <span>Definir como NULL</span>
                    </span>
                    <span className="south-grid-context-menu-hint">Ctrl+Shift+Del</span>
                  </button>
                  {contextMenuEditMeta.isEdited && onRevertCellEdit && contextMenuEditMeta.originalRowIndex >= 0 && (
                    <button
                      type="button"
                      className="south-grid-context-menu-item"
                      role="menuitem"
                      onClick={() => {
                        onRevertCellEdit(contextMenuEditMeta.originalRowIndex, contextMenuEditMeta.colName);
                        closeContextMenu();
                      }}
                    >
                      <span className="south-grid-context-menu-item-label">
                        <Undo2 size={12} />
                        <span>Reverter valor original</span>
                      </span>
                    </button>
                  )}
                </>
              )}
              {(onInsertRow || onDuplicateRow || onToggleDeleteRow || onMarkRowsForDelete) && (
                <>
                  {contextMenuEditMeta.canEdit && <div className="south-grid-context-menu-sep" />}
                  {onInsertRow && (
                    <button
                      type="button"
                      className="south-grid-context-menu-item"
                      role="menuitem"
                      onClick={() => {
                        const origIdx = resolveOriginalRowIndex(contextMenuTargetCoord.rowIdx);
                        handleInsertNewRow(origIdx);
                      }}
                    >
                      <span className="south-grid-context-menu-item-label">
                        <Plus size={12} />
                        <span>Inserir nova linha</span>
                      </span>
                    </button>
                  )}
                  {onDuplicateRow && (
                    <button
                      type="button"
                      className="south-grid-context-menu-item"
                      role="menuitem"
                      onClick={() => {
                        const origIdx = resolveOriginalRowIndex(contextMenuTargetCoord.rowIdx);
                        if (origIdx !== null) {
                          handleDuplicateTargetRow(origIdx);
                        }
                      }}
                    >
                      <span className="south-grid-context-menu-item-label">
                        <CopyPlus size={12} />
                        <span>Duplicar linha</span>
                      </span>
                    </button>
                  )}
                  {(onToggleDeleteRow || onMarkRowsForDelete) && (
                    <button
                      type="button"
                      className="south-grid-context-menu-item"
                      role="menuitem"
                      onClick={() => {
                        const origIdx = resolveOriginalRowIndex(contextMenuTargetCoord.rowIdx);
                        if (selectedRowIndices.length > 1) {
                          handleToggleDeleteSelectedRows();
                        } else if (onToggleDeleteRow && origIdx !== null) {
                          onToggleDeleteRow(origIdx);
                          closeContextMenu();
                        } else {
                          handleToggleDeleteSelectedRows();
                        }
                      }}
                    >
                      <span className="south-grid-context-menu-item-label">
                        {(() => {
                          const origIdx = resolveOriginalRowIndex(contextMenuTargetCoord.rowIdx);
                          return origIdx !== null && stagingStats.deletedRowIndices.has(origIdx);
                        })() ? (
                          <>
                            <Undo2 size={12} />
                            <span>
                              {selectedRowIndices.length > 1
                                ? `Desmarcar exclusão (${selectedRowIndices.length} linhas)`
                                : 'Desmarcar exclusão da linha'}
                            </span>
                          </>
                        ) : (
                          <>
                            <Trash2 size={12} />
                            <span>
                              {selectedRowIndices.length > 1
                                ? `Excluir linhas selecionadas (${selectedRowIndices.length})`
                                : 'Excluir linha'}
                            </span>
                          </>
                        )}
                      </span>
                    </button>
                  )}
                </>
              )}
              <div className="south-grid-context-menu-sep" />
            </>
          )}
          <div className="south-grid-context-menu-header">
            {contextMenuCellCount <= 1
              ? 'Copiar célula selecionada'
              : `Copiar ${contextMenuCellCount.toLocaleString('pt-BR')} células`}
          </div>
          {GRID_COPY_FORMAT_OPTIONS.map((opt) => {
            const isDefault = opt.value === defaultCopyFormat;
            const shortcutHint = isDefault
              ? 'Ctrl+C'
              : opt.value === 'table-headers'
                ? 'Ctrl+Shift+C'
                : undefined;
            return (
              <div key={opt.value}>
                <div className="south-grid-context-menu-row">
                  <button
                    type="button"
                    className="south-grid-context-menu-item"
                    role="menuitem"
                    onClick={() => void handleCopySelection(opt.value)}
                  >
                    <span className="south-grid-context-menu-item-label">
                      {renderCopyFormatIcon(opt.value)}
                      <span>{opt.menuLabel}</span>
                    </span>
                    {shortcutHint && (
                      <span className="south-grid-context-menu-hint">{shortcutHint}</span>
                    )}
                  </button>
                  <Tooltip
                    content={
                      isDefault
                        ? 'Estilo padrão atual do Ctrl+C'
                        : `Definir "${opt.label}" como padrão do Ctrl+C`
                    }
                    placement="right"
                  >
                    <button
                      type="button"
                      className={`south-grid-context-menu-pin ${isDefault ? 'is-default' : ''}`}
                      aria-label={
                        isDefault
                          ? `${opt.label} já é o padrão do Ctrl+C`
                          : `Definir ${opt.label} como padrão do Ctrl+C`
                      }
                      aria-pressed={isDefault}
                      onClick={(e) => {
                        e.stopPropagation();
                        updateEditor({ defaultCopyFormat: opt.value });
                        showCopyFeedback(`Padrão Ctrl+C: ${opt.label}`);
                      }}
                    >
                      <Star size={12} fill={isDefault ? 'currentColor' : 'none'} />
                    </button>
                  </Tooltip>
                </div>
                {opt.separatorAfter && <div className="south-grid-context-menu-sep" />}
              </div>
            );
          })}
        </div>,
        document.body,
      )
    : null;

  const cursorModeControl = (
    <div className="south-grid-mode-switch" role="group" aria-label="Modo do cursor na grade">
      {CURSOR_MODE_OPTIONS.map((opt) => {
        const isActive = cursorMode === opt.key;
        const icon =
          opt.key === 'default' ? (
            <MousePointer2 size={12} />
          ) : opt.key === 'pan' ? (
            <Hand size={12} />
          ) : (
            <Plus size={12} />
          );
        return (
          <Tooltip key={opt.key} content={opt.tip} placement="top">
            <button
              type="button"
              className={`south-grid-mode-btn ${isActive ? 'is-active' : ''}`}
              aria-label={opt.label}
              aria-pressed={isActive}
              onClick={(e) => {
                e.stopPropagation();
                handleSetCursorMode(opt.key);
              }}
            >
              {icon}
            </button>
          </Tooltip>
        );
      })}
    </div>
  );

  const anyWidgetDetached = isWidgetDetached || isValueWidgetDetached;

  const auxPanelToggleControl = (
    <>
      {onOpenResultsDiff && (
        <Tooltip
          content={
            comparableTabsCount >= 2
              ? 'Comparar resultados com outra aba aberta (lado a lado)'
              : 'Abra e execute uma segunda aba com resultados para comparar lado a lado'
          }
          placement="top"
        >
          <button
            type="button"
            className="south-icon-btn south-icon-btn-sm"
            aria-label="Comparar resultados com outra aba"
            onClick={(e) => {
              e.stopPropagation();
              onOpenResultsDiff();
            }}
          >
            <GitCompareArrows size={12} />
          </button>
        </Tooltip>
      )}
      <Tooltip
        content={
          calcPrefs.isOpen
            ? 'Ocultar painel de cálculo e valor'
            : anyWidgetDetached
              ? 'Widget flutuante ativo — clique para exibir o painel lateral'
              : 'Exibir painel de cálculo e valor das células selecionadas'
        }
        placement="top"
      >
        <button
          type="button"
          className={`south-icon-btn south-icon-btn-sm ${
            calcPrefs.isOpen || anyWidgetDetached ? 'is-active' : ''
          }`}
          aria-label="Alternar painel de cálculo e valor"
          aria-pressed={calcPrefs.isOpen || anyWidgetDetached}
          onClick={(e) => {
            e.stopPropagation();
            handleToggleAuxPanel();
          }}
        >
          <Calculator size={12} />
        </button>
      </Tooltip>
    </>
  );

  const valueTabContent = useMemo(
    () => (
      <CellValuePanel
        hasSelection={activeCellValueInfo.hasSelection}
        value={activeCellValueInfo.value}
        columnName={activeCellValueInfo.columnName}
        rowNumber={activeCellValueInfo.rowNumber}
        isEditable={activeCellValueInfo.isEditable}
        readOnlyReason={activeCellValueInfo.readOnlyReason}
        isEdited={activeCellValueInfo.isEdited}
        originalValue={activeCellValueInfo.originalValue}
        columnDataType={activeCellValueInfo.columnDataType}
        onChangeValue={
          activeCellValueInfo.isEditable &&
          activeCellValueInfo.columnName &&
          onStageCellEdit
            ? (nextVal) => {
                onStageCellEdit(
                  activeCellValueInfo.rowIdx,
                  activeCellValueInfo.columnName!,
                  nextVal,
                );
              }
            : undefined
        }
        onRevertValue={
          activeCellValueInfo.isEdited &&
          activeCellValueInfo.columnName &&
          onRevertCellEdit
            ? () => {
                onRevertCellEdit(
                  activeCellValueInfo.rowIdx,
                  activeCellValueInfo.columnName!,
                );
              }
            : undefined
        }
      />
    ),
    [activeCellValueInfo, onStageCellEdit, onRevertCellEdit],
  );

  const editabilityBadge = useMemo(() => {
    if (!effectiveResult || effectiveResult.columns.length === 0) return null;

    if (editability?.editable) {
      const keyKindLabel =
        editability.keyKind === 'primary_key' ? 'Chave primária' : 'Chave única';
      const targetName = editability.target
        ? [editability.target.schema, editability.target.table].filter(Boolean).join('.')
        : '';
      const tip = targetName
        ? `Editável (${targetName} • ${keyKindLabel}). Dê duplo clique ou pressione F2/Enter na célula para editar.`
        : `Editável (${keyKindLabel}). Dê duplo clique ou pressione F2/Enter na célula para editar.`;

      return (
        <Tooltip content={tip} placement="top">
          <span
            className="south-grid-edit-badge is-editable"
            aria-label="Resultado editável"
          >
            <Pencil size={11} />
            <span>Editável</span>
          </span>
        </Tooltip>
      );
    }

    const readOnlyReason =
      editability?.reason ??
      'Somente leitura: este resultado não permite edição direta de registros.';

    return (
      <Tooltip content={readOnlyReason} placement="top">
        <span
          className="south-grid-edit-badge is-readonly"
          aria-label="Resultado somente leitura"
        >
          <Lock size={11} />
          <span>Somente Leitura</span>
        </span>
      </Tooltip>
    );
  }, [effectiveResult, editability]);

  const stagingActionBar = useMemo(() => {
    if (!hasStagedEdits && !isSavingEdits && !gridStaging?.lastError && !gridStaging?.lastSuccessMessage) {
      return null;
    }

    if (hasStagedEdits || isSavingEdits) {
      const summaryText = formatGridStagingSummaryText(stagingStats);
      const hasDeletes = stagingStats.deletedRowCount > 0;

      return (
        <div className="south-grid-staging-bar" role="region" aria-label="Alterações pendentes na grade">
          <div className="south-grid-staging-summary">
            <Pencil size={13} />
            <span>
              <strong>{summaryText || 'Alterações pendentes'}</strong>
            </span>
            {connectionEnvironment === 'production' && (
              <span className="south-badge south-badge-danger">Produção</span>
            )}
            {gridStaging?.lastError && (
              <span className="south-badge south-badge-danger" role="alert">
                <AlertTriangle size={11} />
                <span>{gridStaging.lastError}</span>
              </span>
            )}
          </div>

          <div className="south-grid-staging-actions">
            <Tooltip content="Visualizar e copiar os comandos SQL pendentes antes de salvar" placement="top">
              <button
                type="button"
                className="south-btn south-btn-compact"
                disabled={isSavingEdits || !sqlPreview.fullSql}
                onClick={() => setSqlModalMode('preview')}
              >
                <Code2 size={12} />
                <span>Ver SQL</span>
              </button>
            </Tooltip>

            <Tooltip content="Descartar todas as inserções, alterações e exclusões pendentes" placement="top">
              <button
                type="button"
                className="south-btn south-btn-compact"
                disabled={isSavingEdits}
                onClick={() => {
                  cancelEditingCell();
                  cancelEditingDraftCell();
                  onDiscardGridEdits?.();
                }}
              >
                <RotateCcw size={12} />
                <span>Cancelar</span>
              </button>
            </Tooltip>

            <Tooltip
              content={
                saveSecurity.isBlocked
                  ? 'Bloqueado pela política de segurança da conexão'
                  : saveSecurity.requiresConfirmation
                    ? 'Revisar e confirmar operações antes de enviar ao banco (Ctrl+S)'
                    : 'Salvar operações pendentes no banco de dados (Ctrl+S)'
              }
              placement="top"
            >
              <button
                type="button"
                className={`south-btn south-btn-compact ${
                  connectionEnvironment === 'production' || hasDeletes
                    ? 'south-btn-danger'
                    : 'south-btn-primary'
                }`}
                disabled={isSavingEdits || !onSaveGridEdits}
                onClick={handleRequestSaveEdits}
              >
                {isSavingEdits ? (
                  <Loader2 size={12} className="south-spin" />
                ) : (
                  <Save size={12} />
                )}
                <span>
                  {isSavingEdits
                    ? 'Salvando...'
                    : `Salvar (${stagingStats.totalPendingCount})`}
                </span>
              </button>
            </Tooltip>
          </div>
        </div>
      );
    }

    if (gridStaging?.lastError) {
      return (
        <div className="south-grid-staging-bar is-error" role="alert">
          <div className="south-grid-staging-summary">
            <AlertTriangle size={13} />
            <span>{gridStaging.lastError}</span>
          </div>
          {onClearGridStagingFeedback && (
            <Tooltip content="Fechar aviso" placement="left">
              <button
                type="button"
                className="south-icon-btn south-icon-btn-sm"
                aria-label="Fechar aviso de erro"
                onClick={onClearGridStagingFeedback}
              >
                <X size={12} />
              </button>
            </Tooltip>
          )}
        </div>
      );
    }

    if (gridStaging?.lastSuccessMessage) {
      return (
        <div className="south-grid-staging-bar is-success" role="status">
          <div className="south-grid-staging-summary">
            <CheckCircle2 size={13} />
            <span>{gridStaging.lastSuccessMessage}</span>
          </div>
          {onClearGridStagingFeedback && (
            <Tooltip content="Fechar aviso" placement="left">
              <button
                type="button"
                className="south-icon-btn south-icon-btn-sm"
                aria-label="Fechar aviso de sucesso"
                onClick={onClearGridStagingFeedback}
              >
                <X size={12} />
              </button>
            </Tooltip>
          )}
        </div>
      );
    }

    return null;
  }, [
    hasStagedEdits,
    isSavingEdits,
    gridStaging?.lastError,
    gridStaging?.lastSuccessMessage,
    stagingStats,
    connectionEnvironment,
    sqlPreview.fullSql,
    saveSecurity.isBlocked,
    saveSecurity.requiresConfirmation,
    cancelEditingCell,
    cancelEditingDraftCell,
    onDiscardGridEdits,
    onSaveGridEdits,
    handleRequestSaveEdits,
    onClearGridStagingFeedback,
  ]);

  const rowCrudControls = useMemo(() => {
    if (!isResultEditable || (!onInsertRow && !onDuplicateRow && !onToggleDeleteRow && !onMarkRowsForDelete)) {
      return null;
    }
    const hasSelectedRow = selectedRowIndices.length > 0;
    const allSelectedDeleted =
      hasSelectedRow &&
      selectedRowIndices.every((idx) => stagingStats.deletedRowIndices.has(idx));

    return (
      <div
        className="south-grid-row-crud-controls"
        role="group"
        aria-label="Ações de linha na grade"
      >
        {onInsertRow && (
          <Tooltip content="Inserir nova linha rascunho na grade" placement="top">
            <button
              type="button"
              className="south-grid-row-crud-btn is-insert"
              disabled={isSavingEdits}
              aria-label="Inserir nova linha"
              onClick={() => handleInsertNewRow(activeCell ? resolveOriginalRowIndex(activeCell.rowIdx) : null)}
            >
              <Plus size={13} />
            </button>
          </Tooltip>
        )}
        {onDuplicateRow && (
          <Tooltip
            content={
              activeCell && displayedRowEntries[activeCell.rowIdx]
                ? `Duplicar registro #${displayedRowEntries[activeCell.rowIdx].originalRowIndex + 1} (limpa chaves e colunas únicas)`
                : 'Selecione uma linha para duplicar'
            }
            placement="top"
          >
            <button
              type="button"
              className="south-grid-row-crud-btn"
              disabled={
                isSavingEdits ||
                !activeCell ||
                !displayedRowEntries[activeCell.rowIdx] ||
                displayedRowEntries[activeCell.rowIdx].originalRowIndex >= activeRows.length
              }
              aria-label="Duplicar linha selecionada"
              onClick={() => {
                const origIdx = activeCell ? resolveOriginalRowIndex(activeCell.rowIdx) : null;
                if (origIdx !== null) {
                  handleDuplicateTargetRow(origIdx);
                }
              }}
            >
              <CopyPlus size={13} />
            </button>
          </Tooltip>
        )}
        {(onToggleDeleteRow || onMarkRowsForDelete) && (
          <Tooltip
            content={
              !hasSelectedRow
                ? 'Selecione uma ou mais linhas para marcar exclusão'
                : allSelectedDeleted
                  ? `Desmarcar exclusão (${selectedRowIndices.length} ${selectedRowIndices.length === 1 ? 'linha' : 'linhas'})`
                  : `Marcar para exclusão (${selectedRowIndices.length} ${selectedRowIndices.length === 1 ? 'linha' : 'linhas'})`
            }
            placement="top"
          >
            <button
              type="button"
              className={`south-grid-row-crud-btn ${allSelectedDeleted ? '' : 'is-delete'}`}
              disabled={isSavingEdits || !hasSelectedRow}
              aria-label={allSelectedDeleted ? 'Desmarcar exclusão' : 'Excluir linhas selecionadas'}
              onClick={handleToggleDeleteSelectedRows}
            >
              {allSelectedDeleted ? <Undo2 size={13} /> : <Trash2 size={13} />}
            </button>
          </Tooltip>
        )}
      </div>
    );
  }, [
    isResultEditable,
    onInsertRow,
    onDuplicateRow,
    onToggleDeleteRow,
    onMarkRowsForDelete,
    selectedRowIndices,
    stagingStats.deletedRowIndices,
    isSavingEdits,
    activeCell,
    displayedRowEntries,
    resolveOriginalRowIndex,
    activeRows.length,
    handleInsertNewRow,
    handleDuplicateTargetRow,
    handleToggleDeleteSelectedRows,
  ]);

  const sqlPreviewModalNode = (
    <GridSqlPreviewModal
      isOpen={sqlModalMode !== null}
      mode={sqlModalMode ?? 'preview'}
      preview={sqlPreview}
      environment={connectionEnvironment}
      connectionName={connectionName}
      security={saveSecurity}
      isSaving={isSavingEdits}
      willUseTabTransaction={willUseTabTransactionForSave}
      errorMessage={gridStaging?.lastError ?? null}
      onClose={() => setSqlModalMode(null)}
      onConfirmSave={() => void handleConfirmSaveFromModal()}
    />
  );

  const renderColumnHeader = (colMeta: GridColumnRenderMeta, colIdx: number) => {
    return (
      <th
        key={`${colMeta.name}-${colIdx}`}
        className={[
          cursorMode === 'select' ? 'is-selectable-col' : '',
          selectedColumnIdx === colIdx ? 'is-selected-col' : '',
        ]
          .filter(Boolean)
          .join(' ') || undefined}
        onClick={() => handleHeaderClick(colIdx)}
      >
        <span className="south-results-th-inner">
          <span>{colMeta.name}</span>
          {colMeta.isReadOnlyCol && (
            <Tooltip
              content={
                colMeta.readOnlyReason ??
                'Esta coluna é somente leitura neste resultado.'
              }
              placement="top"
            >
              <span className="south-results-th-lock" aria-label="Coluna somente leitura">
                <Lock size={10} />
              </span>
            </Tooltip>
          )}
        </span>
      </th>
    );
  };

  const auxPanelNode = calcPrefs.isOpen ? (
    <>
      <PanelResizer
        orientation="vertical"
        ariaLabel="Redimensionar painel auxiliar da grade de resultados"
        className="south-aux-panel-resizer"
        onDragDelta={handleAuxPanelResizeDelta}
        onDoubleClickReset={handleAuxPanelResizeReset}
      />
      <ResultsAuxPanel
        activeTab={auxPanelTab}
        onChangeTab={setAuxPanelTab}
        width={auxPanelWidths[auxPanelTab]}
        summary={calcSummary}
        visibleMetricIds={calcPrefs.visibleMetricIds}
        columnHint={calcColumnHint}
        isWidgetDetached={isWidgetDetached}
        canDetachWidget={canDetachWidget}
        isValueWidgetDetached={isValueWidgetDetached}
        canDetachValueWidget={canDetachValueWidget}
        valueTabContent={valueTabContent}
        onChangeInterpretMode={handleChangeCalcInterpretMode}
        onToggleMetric={handleToggleCalcMetric}
        onResetMetrics={handleResetCalcMetrics}
        onDetachWidget={handleDetachCalcWidget}
        onDockWidget={handleDockCalcWidget}
        onDetachValueWidget={handleDetachValueWidget}
        onDockValueWidget={handleDockValueWidget}
        onClose={handleCloseAuxPanel}
      />
    </>
  ) : null;

  const selectionAndMatchBadges = (
    <>
      {selectedCells.size > 1 && (
        <Tooltip content="Quantidade de células selecionadas. Clique com o botão direito para copiar em múltiplos formatos." placement="top">
          <span className="south-grid-selection-badge">
            {selectedCells.size.toLocaleString('pt-BR')} selecionadas
          </span>
        </Tooltip>
      )}
      {matchCount > 1 && (
        <div
          className={`south-grid-match-badge-group ${
            effectiveMatchHighlightEffectMode === 'off' ? 'is-highlight-off' : ''
          }`}
        >
          <Tooltip
            content={
              activeCellFilterIndex >= 0
                ? 'Clique para remover este filtro da grade. Shift+Clique abre em modal separado.'
                : 'Clique para filtrar registros iguais na grade (Mesma coluna). Shift+Clique abre em modal separado.'
            }
            placement="top"
          >
            <button
              type="button"
              className={`south-grid-match-badge ${activeCellFilterIndex >= 0 ? 'is-filtered' : ''}`}
              aria-pressed={activeCellFilterIndex >= 0}
              aria-label={`${matchCount.toLocaleString('pt-BR')} iguais — ${
                activeCellFilterIndex >= 0 ? 'remover filtro ativo' : 'filtrar registros iguais'
              }`}
              onClick={(e) => {
                e.stopPropagation();
                if (e.shiftKey) {
                  handleOpenMatchModalFromActiveCell();
                } else {
                  handleApplyMatchFilterFromActiveCell();
                }
              }}
            >
              <Filter size={10} />
              <span>{matchCount.toLocaleString('pt-BR')} iguais</span>
            </button>
          </Tooltip>
          <Tooltip
            content={
              matchHighlightEffectMode === 'inherit'
                ? `Destaque visual: ${getLiveDiffEffectLabel(effectiveMatchHighlightEffectMode)} (seguindo Auto-Refresh) — clique para alternar`
                : `Destaque visual: ${getLiveDiffEffectLabel(effectiveMatchHighlightEffectMode)} — clique para alternar`
            }
            placement="top"
          >
            <button
              type="button"
              className="south-grid-match-effect-trigger"
              aria-label={`Alternar efeito visual do destaque de valores iguais (atual: ${getMatchHighlightEffectLabel(
                matchHighlightEffectMode,
                liveDiffEffectMode,
              )})`}
              onClick={(e) => {
                e.stopPropagation();
                updateEditor({
                  matchHighlightEffectMode: getNextMatchHighlightEffectMode(
                    matchHighlightEffectMode,
                    liveDiffEffectMode,
                  ),
                });
              }}
            >
              {effectiveMatchHighlightEffectMode === 'off' ? (
                <EyeOff size={10} />
              ) : (
                <Sparkles size={10} />
              )}
            </button>
          </Tooltip>
          <Tooltip
            content="Abrir registros correspondentes em visualização separada (Shift+Clique)"
            placement="top"
          >
            <button
              type="button"
              className="south-grid-match-modal-trigger"
              aria-label="Abrir registros correspondentes em modal separado"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenMatchModalFromActiveCell();
              }}
            >
              <ExternalLink size={10} />
            </button>
          </Tooltip>
        </div>
      )}
      {copyFeedback && (
        <span className="south-grid-copy-feedback" role="status">
          <CheckCircle2 size={11} />
          <span>{copyFeedback}</span>
        </span>
      )}
    </>
  );

  const matchFilterBar =
    activeMatchFilters.length > 0 ? (
      <div className="south-grid-filter-bar" role="region" aria-label="Filtros rápidos ativos na grade">
        <div className="south-grid-filter-left">
          <span className="south-grid-filter-summary">
            <Filter size={11} />
            <span>
              <strong>{displayedRows.length.toLocaleString('pt-BR')}</strong> de{' '}
              {effectiveDisplayRows.length.toLocaleString('pt-BR')}{' '}
              {effectiveDisplayRows.length === 1 ? 'linha' : 'linhas'}
            </span>
          </span>

          <div className="south-grid-filter-chips">
            {activeMatchFilters.map((filter) => {
              const isInverted = filter.operator === 'not-equals';
              const scopeLabel = getMatchFilterScopeLabel(filter.scope);
              const shortValue = formatMatchFilterValuePreview(filter.value, 24);
              const fullValue = formatMatchFilterValuePreview(filter.value, 200);
              return (
                <div
                  key={filter.id}
                  className={`south-grid-filter-chip ${isInverted ? 'is-inverted' : ''}`}
                >
                  <span className="south-grid-filter-chip-col">
                    {filter.scope === 'any-column' ? 'Qualquer coluna' : filter.columnName}
                  </span>
                  <Tooltip
                    content={
                      isInverted
                        ? 'Excluir iguais — clique para incluir iguais (=)'
                        : 'Incluir iguais — clique para excluir iguais (≠)'
                    }
                    placement="top"
                  >
                    <button
                      type="button"
                      className="south-grid-filter-chip-op"
                      aria-label={
                        isInverted
                          ? `Incluir valores iguais em ${filter.columnName}`
                          : `Excluir valores iguais em ${filter.columnName}`
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleFilterOperator(filter.id);
                      }}
                    >
                      {getMatchFilterOperatorSymbol(filter.operator)}
                    </button>
                  </Tooltip>
                  <Tooltip content={fullValue} placement="top">
                    <span className="south-grid-filter-chip-val">{shortValue}</span>
                  </Tooltip>
                  <Tooltip
                    content={`Escopo atual: ${scopeLabel}. Clique para alternar entre Mesma coluna e Qualquer coluna.`}
                    placement="top"
                  >
                    <button
                      type="button"
                      className="south-grid-filter-chip-scope"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleFilterScope(filter.id);
                      }}
                    >
                      {scopeLabel}
                    </button>
                  </Tooltip>
                  <Tooltip content="Remover este filtro" placement="top">
                    <button
                      type="button"
                      className="south-grid-filter-chip-remove"
                      aria-label={`Remover filtro de ${filter.columnName}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveFilter(filter.id);
                      }}
                    >
                      <X size={11} />
                    </button>
                  </Tooltip>
                </div>
              );
            })}
          </div>
        </div>

        <div className="south-grid-filter-actions">
          <Tooltip content="Abrir registros correspondentes em visualização separada" placement="top">
            <button
              type="button"
              className="south-btn south-btn-compact"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenMatchModalFromActiveFilters();
              }}
            >
              <ExternalLink size={11} />
              <span>Modal</span>
            </button>
          </Tooltip>
          <Tooltip content="Copiar cláusula WHERE equivalente aos filtros ativos" placement="top">
            <button
              type="button"
              className="south-btn south-btn-compact"
              onClick={(e) => {
                e.stopPropagation();
                void handleCopyActiveFiltersWhere();
              }}
            >
              <Code2 size={11} />
              <span>Copiar como WHERE</span>
            </button>
          </Tooltip>
          {activeMatchFilters.length > 1 && (
            <Tooltip content="Limpar todos os filtros ativos (Esc)" placement="top">
              <button
                type="button"
                className="south-btn south-btn-compact"
                onClick={(e) => {
                  e.stopPropagation();
                  handleClearAllMatchFilters();
                }}
              >
                <X size={11} />
                <span>Limpar</span>
              </button>
            </Tooltip>
          )}
        </div>
      </div>
    ) : null;

  const matchFilterModalNode = (
    <GridMatchFilterModal
      isOpen={matchModalFilters !== null}
      initialFilters={matchModalFilters ?? []}
      rows={effectiveDisplayRows}
      columns={activeColumns}
      engine={engine}
      onClose={() => {
        setMatchModalFilters(null);
        resultsPaneRef.current?.focus({ preventScroll: true });
      }}
    />
  );

  const tableWrapModeClass = isPanning
    ? 'is-panning'
    : isPanCursorActive
      ? 'is-mode-pan'
      : cursorMode === 'select'
        ? 'is-mode-select'
        : '';

  const isEffectiveHorizontal = effectiveLayoutMode !== 'vertical';
  const hasClearableResult = Boolean(result || error || scriptExecution);
  const canClearResults = hasClearableResult && !isRunning && !scriptExecution?.isRunning;
  const collapseIcon =
    effectiveLayoutMode === 'horizontal' ? (
      <PanelRightClose size={12} />
    ) : effectiveLayoutMode === 'horizontal-reversed' ? (
      <PanelLeftClose size={12} />
    ) : (
      <PanelBottomClose size={12} />
    );

  const orientationTooltip = isAutoStacked
    ? 'Empilhamento automático ativo por falta de largura (preferência horizontal preservada). Clique para fixar em Vertical (Ctrl+Shift+L)'
    : workspaceLayoutMode === 'vertical'
      ? 'Alternar para layout lado a lado (Horizontal) (Ctrl+Shift+L)'
      : 'Alternar para layout empilhado (Vertical) (Ctrl+Shift+L)';

  const layoutControls =
    onClearResults ||
    onCollapseResults ||
    onApplyPreset ||
    onToggleMaximize ||
    onToggleOrientation ? (
      <div className="south-results-layout-controls" role="group" aria-label="Proporção do painel">
        {onClearResults && (
          <Tooltip
            content={
              isRunning || scriptExecution?.isRunning
                ? 'Aguarde o término da execução para limpar os resultados'
                : !hasClearableResult
                  ? 'Não há resultados exibidos para limpar'
                  : 'Limpar resultados da aba (Ctrl+Shift+K)'
            }
            placement="top"
          >
            <span className="south-inline-tooltip-wrap">
              <button
                type="button"
                className="south-icon-btn south-icon-btn-sm"
                disabled={!canClearResults}
                onClick={(e) => {
                  e.stopPropagation();
                  onClearResults();
                }}
                aria-label="Limpar resultados da aba"
              >
                <Eraser size={12} />
              </button>
            </span>
          </Tooltip>
        )}
        {onToggleOrientation && (
          <Tooltip content={orientationTooltip} placement="top">
            <button
              type="button"
              className={`south-icon-btn south-icon-btn-sm ${
                workspaceLayoutMode !== 'vertical' ? 'is-active' : ''
              } ${isAutoStacked ? 'is-auto-stacked' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleOrientation();
              }}
              aria-label={orientationTooltip}
              aria-pressed={workspaceLayoutMode !== 'vertical'}
            >
              {isEffectiveHorizontal ? <Rows2 size={12} /> : <Columns2 size={12} />}
            </button>
          </Tooltip>
        )}
        {onInvertHorizontalSides && isEffectiveHorizontal && (
          <Tooltip
            content={
              effectiveLayoutMode === 'horizontal-reversed'
                ? 'Inverter lados: colocar Editor SQL à esquerda e Resultados à direita'
                : 'Inverter lados: colocar Resultados à esquerda e Editor SQL à direita'
            }
            placement="top"
          >
            <button
              type="button"
              className={`south-icon-btn south-icon-btn-sm ${
                effectiveLayoutMode === 'horizontal-reversed' ? 'is-active' : ''
              }`}
              onClick={(e) => {
                e.stopPropagation();
                onInvertHorizontalSides();
              }}
              aria-label="Inverter lados do editor e dos resultados"
              aria-pressed={effectiveLayoutMode === 'horizontal-reversed'}
            >
              <ArrowLeftRight size={12} />
            </button>
          </Tooltip>
        )}
        {onApplyPreset &&
          PRESET_OPTIONS.map((opt) => (
            <Tooltip key={opt.key} content={opt.tip} placement="top">
              <button
                type="button"
                className={`south-layout-preset-btn ${activePreset === opt.key ? 'is-active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onApplyPreset(opt.key);
                }}
                aria-pressed={activePreset === opt.key}
                aria-label={opt.tip}
              >
                {opt.label}
              </button>
            </Tooltip>
          ))}
        {onToggleMaximize && (
          <Tooltip
            content={
              isMaximized
                ? 'Restaurar proporção anterior dos resultados (duplo clique na barra)'
                : 'Maximizar grade de resultados (duplo clique na barra)'
            }
            placement="top"
          >
            <button
              type="button"
              className={`south-icon-btn south-icon-btn-sm ${isMaximized ? 'is-active' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleMaximize();
              }}
              aria-label={isMaximized ? 'Restaurar grade de resultados' : 'Maximizar grade de resultados'}
            >
              {isMaximized ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            </button>
          </Tooltip>
        )}
        {onCollapseResults && (
          <Tooltip content="Recolher grade de resultados e expandir o editor" placement="top">
            <button
              type="button"
              className="south-icon-btn south-icon-btn-sm"
              onClick={(e) => {
                e.stopPropagation();
                onCollapseResults();
              }}
              aria-label="Recolher grade de resultados"
            >
              {collapseIcon}
            </button>
          </Tooltip>
        )}
      </div>
    ) : null;

  const statusBarDoubleClick = onToggleMaximize ? () => onToggleMaximize() : undefined;

  const quickJumpNode = quickJumpOpen ? (
    <div
      className="south-grid-quick-jump"
      role="dialog"
      aria-label="Ir para linha ou coluna"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="south-grid-quick-jump-input-row">
        <Search size={12} />
        <input
          ref={quickJumpInputRef}
          type="text"
          className="south-grid-quick-jump-input"
          placeholder="Nº da linha ou nome da coluna..."
          value={quickJumpValue}
          onChange={(e) => setQuickJumpValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setQuickJumpOpen(false);
              setQuickJumpValue('');
              resultsPaneRef.current?.focus({ preventScroll: true });
            } else if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              executeQuickJump();
            }
          }}
        />
        <Tooltip content="Fechar (Esc)" placement="left">
          <button
            type="button"
            className="south-icon-btn south-icon-btn-sm"
            aria-label="Fechar salto rápido"
            onClick={() => {
              setQuickJumpOpen(false);
              setQuickJumpValue('');
              resultsPaneRef.current?.focus({ preventScroll: true });
            }}
          >
            <X size={11} />
          </button>
        </Tooltip>
      </div>
      {quickJumpMatches.length > 0 ? (
        <div className="south-grid-quick-jump-list" role="listbox" aria-label="Colunas encontradas">
          {quickJumpMatches.map((col) => (
            <button
              key={col.idx}
              type="button"
              className="south-grid-quick-jump-item"
              onClick={() => executeQuickJump(col.name, col.idx)}
            >
              <span>{col.name}</span>
              <span className="south-grid-context-menu-hint">Col {col.idx + 1}</span>
            </button>
          ))}
        </div>
      ) : (
        <span className="south-grid-quick-jump-hint">
          Digite um número (1–{effectiveDisplayRows.length}) ou parte do nome da coluna e pressione Enter.
        </span>
      )}
    </div>
  ) : null;

  const activeColName = activeCell ? activeColumns[activeCell.colIdx]?.name : undefined;
  const activeOriginalRowNumber =
    activeCell && displayedRowEntries[activeCell.rowIdx]
      ? displayedRowEntries[activeCell.rowIdx].originalRowIndex + 1
      : null;
  const gridFooterNode = (
    <div className="south-results-footer" aria-label="Coordenada da célula ativa">
      <span className="south-results-coord-indicator">
        {activeCell && activeColName && activeOriginalRowNumber !== null
          ? `L${activeOriginalRowNumber} • Col ${activeCell.colIdx + 1}/${activeColumns.length} (${activeColName})`
          : activeMatchFilters.length > 0
            ? `${displayedRows.length.toLocaleString('pt-BR')} de ${effectiveDisplayRows.length.toLocaleString('pt-BR')} linhas • ${activeColumns.length} colunas`
            : `${effectiveDisplayRows.length.toLocaleString('pt-BR')} linhas • ${activeColumns.length} colunas`}
      </span>
      <span className="south-results-footer-hints">
        <span>Setas: navegar</span>
        <span>Ctrl+G: ir para</span>
        {matchCount > 1 && <span>F3: próximo igual</span>}
        {activeMatchFilters.length > 0 && <span>Esc: limpar filtros</span>}
      </span>
    </div>
  );

  if (scriptExecution) {
    const selectedStep =
      scriptExecution.selectedStepIndex !== null
        ? scriptExecution.steps.find((s) => s.index === scriptExecution.selectedStepIndex) ?? null
        : null;
    const displayResult = selectedStep?.result ?? result;
    const hasTabularData = Boolean(displayResult && displayResult.columns.length > 0);
    const hasError = scriptExecution.failedStepIndex !== null;

    return (
      <section
        ref={resultsPaneRef}
        className="south-results-pane"
        aria-label="Resultados da execução do script"
        tabIndex={0}
        onKeyDown={handleGridKeyDown}
      >
        <div className="south-results-statusbar" onDoubleClick={statusBarDoubleClick}>
          <div className="south-results-metrics">
            <span
              className={`south-badge ${
                scriptExecution.isRunning
                  ? 'south-badge-warning'
                  : hasError || scriptExecution.wasCancelled
                    ? 'south-badge-danger'
                    : 'south-badge-success'
              }`}
            >
              {scriptExecution.isRunning ? (
                <Loader2 size={12} className="south-spin" />
              ) : hasError ? (
                <AlertTriangle size={12} />
              ) : scriptExecution.wasCancelled ? (
                <XCircle size={12} />
              ) : (
                <CheckCircle2 size={12} />
              )}
              <span>
                Script: {scriptExecution.completedSteps}/{scriptExecution.totalSteps}{' '}
                {scriptExecution.totalSteps === 1 ? 'etapa' : 'etapas'}
              </span>
            </span>

            {scriptExecution.rolledBackAutomatically && (
              <span className="south-badge south-badge-warning">
                <RotateCcw size={11} />
                <span>Alterações revertidas automaticamente</span>
              </span>
            )}

            {scriptExecution.dryRunPendingCommit && !scriptExecution.isRunning && (
              <div className="south-script-dryrun-actions">
                <span className="south-badge south-badge-warning">Prévia Segura pendente</span>
                {onCommitDryRun && (
                  <button
                    type="button"
                    className="south-btn south-btn-primary south-btn-compact"
                    onClick={onCommitDryRun}
                  >
                    <CheckCircle2 size={12} />
                    <span>Confirmar Transação</span>
                  </button>
                )}
                {onRollbackDryRun && (
                  <button
                    type="button"
                    className="south-btn south-btn-danger south-btn-compact"
                    onClick={onRollbackDryRun}
                  >
                    <RotateCcw size={12} />
                    <span>Reverter Prévia</span>
                  </button>
                )}
              </div>
            )}

            {hasError &&
              !scriptExecution.isRunning &&
              onResumeScriptFromStep &&
              scriptExecution.failedStepIndex !== null && (
                <Tooltip
                  content={`Reexecutar a partir da etapa ${scriptExecution.failedStepIndex + 1} até o final do script`}
                  placement="top"
                >
                  <button
                    type="button"
                    className="south-btn south-btn-compact"
                    onClick={() => onResumeScriptFromStep(scriptExecution.failedStepIndex!)}
                  >
                    <Play size={11} />
                    <span>Retomar da etapa {scriptExecution.failedStepIndex + 1}</span>
                  </button>
                </Tooltip>
              )}
          </div>

          <div className="south-results-statusbar-right">
            {hasTabularData && editabilityBadge}
            {hasTabularData && rowCrudControls}
            {hasTabularData && selectionAndMatchBadges}
            {hasTabularData && cursorModeControl}
            {hasTabularData && auxPanelToggleControl}
            {layoutControls}
          </div>
        </div>

        {hasTabularData && stagingActionBar}
        {hasTabularData && matchFilterBar}

        <div className="south-script-steps-panel" role="list" aria-label="Resumo das etapas do script">
          {scriptExecution.steps.map((step) => {
            const statusMeta = getStepStatusMeta(step);
            const isSelected = scriptExecution.selectedStepIndex === step.index;
            return (
              <div
                key={step.index}
                role="listitem"
                className={`south-script-step-row ${statusMeta.className} ${isSelected ? 'is-selected' : ''}`}
                onClick={() => {
                  onSelectScriptStep?.(step.index);
                  if (step.status === 'error') {
                    onJumpToScriptStep?.(step);
                  }
                }}
              >
                <span className="south-script-step-index">#{step.index + 1}</span>
                <span className={`south-script-step-status ${statusMeta.className}`}>
                  {renderStepStatusIcon(step.status)}
                </span>
                <Tooltip content={step.error ? `${step.commandPreview} — ${step.error}` : step.commandPreview}>
                  <span className="south-script-step-preview">{step.commandPreview}</span>
                </Tooltip>
                <span className="south-script-step-metric">{formatStepSummaryMetric(step)}</span>
                {step.executionTimeMs !== undefined && (
                  <span className="south-script-step-time">{step.executionTimeMs} ms</span>
                )}
                {onJumpToScriptStep && (
                  <Tooltip content={`Ir para a linha ${step.startLine} no editor`} placement="left">
                    <button
                      type="button"
                      className="south-icon-btn south-icon-btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onJumpToScriptStep(step);
                      }}
                      aria-label={`Ir para a linha ${step.startLine} no editor`}
                    >
                      <CornerDownRight size={12} />
                    </button>
                  </Tooltip>
                )}
              </div>
            );
          })}
        </div>

        {selectedStep?.error ? (
          <div className="south-feedback south-feedback-error" role="alert">
            <AlertTriangle size={16} />
            <span>{selectedStep.error}</span>
          </div>
        ) : hasTabularData && displayResult ? (
          <div className="south-results-body" ref={resultsBodyRef}>
            <div
              ref={tableWrapRef}
              className={`south-results-table-wrap ${tableWrapModeClass}`}
              data-match-highlight-effect={effectiveMatchHighlightEffectMode}
              onMouseDown={handleTableWrapMouseDown}
              onMouseMove={handleTableWrapMouseMove}
            >
              <table className="south-results-table">
                <thead>
                  <tr>
                    <th className="south-results-row-index">#</th>
                    {columnsMeta.map((colMeta, colIdx) =>
                      renderColumnHeader(colMeta, colIdx),
                    )}
                  </tr>
                </thead>
                <tbody
                  ref={tableBodyRef}
                  onMouseDown={handleTableBodyMouseDown}
                  onDoubleClick={handleTableBodyDoubleClick}
                  onMouseOver={handleTableBodyMouseOver}
                  onMouseOut={handleTableBodyMouseOut}
                  onFocus={handleTableBodyFocus}
                  onBlur={handleTableBodyBlur}
                  onContextMenu={handleTableContextMenu}
                >
                  {displayResult.rows.length === 0 && insertedDraftRows.length === 0 ? (
                    <tr>
                      <td colSpan={displayResult.columns.length + 1} className="south-meta-empty">
                        A consulta foi executada com sucesso, mas não retornou registros.
                      </td>
                    </tr>
                  ) : displayedRowEntries.length === 0 && insertedDraftRows.length === 0 ? (
                    <tr>
                      <td colSpan={displayResult.columns.length + 1} className="south-meta-empty">
                        <div className="south-grid-filter-empty-state">
                          <span>Nenhum registro corresponde aos filtros ativos.</span>
                          <button
                            type="button"
                            className="south-btn south-btn-compact"
                            onClick={handleClearAllMatchFilters}
                          >
                            <X size={11} />
                            <span>Limpar filtros</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    <>
                      {displayedRowEntries.map((entry, visualRowIdx) => {
                        const origIdx = entry.originalRowIndex;
                        const baseRow = activeRows[origIdx] ?? entry.row;
                        return (
                          <ResultGridRow
                            key={origIdx}
                            row={baseRow}
                            rowIdx={visualRowIdx}
                            originalRowIndex={origIdx}
                            columnsMeta={columnsMeta}
                            isAddedRow={false}
                            isStagedRow={stagingStats.editedRowIndices.has(origIdx)}
                            isDeletedRow={stagingStats.deletedRowIndices.has(origIdx)}
                            rowStagedEdits={stagedEditsByRow.get(origIdx)}
                            activeColIdx={activeCell?.rowIdx === visualRowIdx ? activeCell.colIdx : -1}
                            editingColIdx={editingCell?.rowIdx === visualRowIdx ? editingCell.colIdx : -1}
                            editingInitialValue={
                              editingCell?.rowIdx === visualRowIdx ? editingCell.initialValue : ''
                            }
                            rowSelectedCols={selectedColsByRow.get(visualRowIdx)}
                            activeMatchKey={activeMatchKey}
                            hasMatchOccurrences={matchCount > 1}
                            isMatchFlashMode={effectiveMatchHighlightEffectMode === 'flash'}
                            matchFlashToken={matchFlashToken}
                            isDiffFlashActive={false}
                            isSavingEdits={isSavingEdits}
                            canRevert={Boolean(onRevertCellEdit)}
                            canToggleDelete={Boolean(isResultEditable && onToggleDeleteRow)}
                            onRevertCellEdit={onRevertCellEdit}
                            onToggleDeleteRow={onToggleDeleteRow}
                            onCommitEdit={commitEditingCell}
                            onCancelEdit={cancelEditingCell}
                            onSetNull={handleSetCellNull}
                            onTabEdit={handleInlineTab}
                          />
                        );
                      })}
                      {insertedDraftRows.map((draftRow, draftIdx) => (
                        <InsertedDraftGridRow
                          key={draftRow.draftId}
                          draftRow={draftRow}
                          displayNumber={draftIdx + 1}
                          columnsMeta={columnsMeta}
                          editingColIdx={
                            editingDraftCell?.draftId === draftRow.draftId
                              ? editingDraftCell.colIdx
                              : -1
                          }
                          editingInitialValue={
                            editingDraftCell?.draftId === draftRow.draftId
                              ? editingDraftCell.initialValue
                              : ''
                          }
                          isSavingEdits={isSavingEdits}
                          onStartEdit={startEditingDraftCell}
                          onCommitEdit={commitEditingDraftCell}
                          onCancelEdit={cancelEditingDraftCell}
                          onSetNull={handleSetDraftCellNull}
                          onSetDefault={handleSetDraftCellDefault}
                          onTabEdit={handleDraftInlineTab}
                          onDiscardDraft={(id) => onRevertInsertedRow?.(id)}
                        />
                      ))}
                    </>
                  )}
                </tbody>
              </table>
            </div>
            {auxPanelNode}
          </div>
        ) : displayResult && displayResult.message ? (
          <div className="south-feedback south-feedback-success">
            <CheckCircle2 size={16} />
            <span>{displayResult.message}</span>
          </div>
        ) : null}
        {hasTabularData && gridFooterNode}
        {quickJumpNode}
        {cellTooltipPortal}
        {contextMenuPortal}
        {sqlPreviewModalNode}
        {matchFilterModalNode}
      </section>
    );
  }

  if (isRunning) {
    return (
      <section className="south-results-pane" aria-label="Resultados da consulta">
        <div
          className="south-results-statusbar south-results-statusbar-compact"
          onDoubleClick={statusBarDoubleClick}
        >
          <span className="south-results-time">Resultados</span>
          {layoutControls}
        </div>
        <div className="south-results-empty">
          <Loader2 size={20} className="south-spin" />
          <strong>Executando consulta...</strong>
          <span>Aguardando resposta do servidor. Você pode cancelar a qualquer momento.</span>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="south-results-pane" aria-label="Resultados da consulta">
        <div
          className="south-results-statusbar south-results-statusbar-compact"
          onDoubleClick={statusBarDoubleClick}
        >
          <span className="south-results-time">Resultados</span>
          {layoutControls}
        </div>
        <div className="south-feedback south-feedback-error" role="alert">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      </section>
    );
  }

  if (!result) {
    return (
      <section className="south-results-pane" aria-label="Resultados da consulta">
        <div
          className="south-results-statusbar south-results-statusbar-compact"
          onDoubleClick={statusBarDoubleClick}
        >
          <span className="south-results-time">Resultados</span>
          {layoutControls}
        </div>
        <div className="south-results-empty">
          <Table2 size={22} />
          <strong>Nenhum resultado exibido ainda</strong>
          <span>Execute uma consulta acima ou selecione um trecho e pressione Ctrl+Enter.</span>
          {hasPendingTransaction && (
            <div className="south-results-empty-tx-warning" role="status">
              <AlertTriangle size={14} />
              <span>
                Esta aba possui uma transação pendente de confirmação ou reversão.
              </span>
            </div>
          )}
        </div>
      </section>
    );
  }

  const hasTabularData = result.columns.length > 0;

  return (
    <section
      ref={resultsPaneRef}
      className="south-results-pane"
      aria-label="Resultados da consulta"
      tabIndex={0}
      onKeyDown={handleGridKeyDown}
    >
      <div className="south-results-statusbar" onDoubleClick={statusBarDoubleClick}>
        <div className="south-results-metrics">
          <span className="south-badge south-badge-success">
            <CheckCircle2 size={12} />
            {hasTabularData
              ? `${result.rowCount.toLocaleString('pt-BR')} ${result.rowCount === 1 ? 'registro' : 'registros'}`
              : `${(result.affectedRows ?? 0).toLocaleString('pt-BR')} ${result.affectedRows === 1 ? 'registro afetado' : 'registros afetados'}`}
          </span>

          <span className="south-results-time">
            <Clock size={12} />
            <span>{result.executionTimeMs} ms</span>
          </span>

          {hasTabularData && editabilityBadge}

          {resultsDiff && (
            <Tooltip
              content={`Efeito visual: ${getLiveDiffEffectLabel(liveDiffEffectMode)} — clique para alternar`}
              placement="top"
            >
              <button
                type="button"
                className={`south-diff-indicator is-clickable ${
                  resultsDiff.totalChanges > 0 ? 'has-changes' : ''
                }`}
                onClick={() =>
                  updateEditor({
                    liveDiffEffectMode: getNextLiveDiffEffectMode(liveDiffEffectMode),
                  })
                }
                aria-label={`Alternar efeito visual do Live Diff (atual: ${getLiveDiffEffectLabel(liveDiffEffectMode)})`}
              >
                <span>
                  {formatRelativeUpdateAge(resultsDiff.updatedAtMs, diffNowMs)} •{' '}
                  {formatDiffChangesLabel(resultsDiff)}
                </span>
              </button>
            </Tooltip>
          )}
        </div>

        <div className="south-results-statusbar-right">
          {result.truncated && (
            <span className="south-results-truncated">
              <Info size={12} />
              <span>Exibição limitada ao teto configurado para manter a fluidez da interface.</span>
            </span>
          )}
          {hasTabularData && rowCrudControls}
          {hasTabularData && selectionAndMatchBadges}
          {hasTabularData && cursorModeControl}
          {hasTabularData && auxPanelToggleControl}
          {layoutControls}
        </div>
      </div>

      {hasTabularData && stagingActionBar}
      {hasTabularData && matchFilterBar}

      {hasTabularData ? (
        <div className="south-results-body" ref={resultsBodyRef}>
          <div
            ref={tableWrapRef}
            className={`south-results-table-wrap ${isPersistentDiffFlash ? 'is-diff-persistent' : ''} ${tableWrapModeClass}`}
            data-live-diff-effect={liveDiffEffectMode}
            data-match-highlight-effect={effectiveMatchHighlightEffectMode}
            onMouseDown={handleTableWrapMouseDown}
            onMouseMove={handleTableWrapMouseMove}
            style={
              diffFlashDurationMs !== null
                ? ({ '--diff-flash-duration': `${diffFlashDurationMs}ms` } as React.CSSProperties)
                : undefined
            }
          >
            <table className="south-results-table">
              <thead>
                <tr>
                  <th className="south-results-row-index">#</th>
                  {columnsMeta.map((colMeta, colIdx) =>
                    renderColumnHeader(colMeta, colIdx),
                  )}
                </tr>
              </thead>
              <tbody
                ref={tableBodyRef}
                onMouseDown={handleTableBodyMouseDown}
                onDoubleClick={handleTableBodyDoubleClick}
                onMouseOver={handleTableBodyMouseOver}
                onMouseOut={handleTableBodyMouseOut}
                onFocus={handleTableBodyFocus}
                onBlur={handleTableBodyBlur}
                onContextMenu={handleTableContextMenu}
              >
                {result.rows.length === 0 && insertedDraftRows.length === 0 ? (
                  <tr>
                    <td colSpan={result.columns.length + 1} className="south-meta-empty">
                      A consulta foi executada com sucesso, mas não retornou registros.
                    </td>
                  </tr>
                ) : displayedRowEntries.length === 0 && insertedDraftRows.length === 0 ? (
                  <tr>
                    <td colSpan={result.columns.length + 1} className="south-meta-empty">
                      <div className="south-grid-filter-empty-state">
                        <span>Nenhum registro corresponde aos filtros ativos.</span>
                        <button
                          type="button"
                          className="south-btn south-btn-compact"
                          onClick={handleClearAllMatchFilters}
                        >
                          <X size={11} />
                          <span>Limpar filtros</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  <>
                    {displayedRowEntries.map((entry, visualRowIdx) => {
                      const origIdx = entry.originalRowIndex;
                      const baseRow = activeRows[origIdx] ?? entry.row;
                      const isAddedRow =
                        isDiffFlashActive && Boolean(resultsDiff?.addedRows.has(origIdx));
                      return (
                        <ResultGridRow
                          key={isAddedRow ? `added-${resultsDiff?.updatedAtMs}-${origIdx}` : origIdx}
                          row={baseRow}
                          rowIdx={visualRowIdx}
                          originalRowIndex={origIdx}
                          columnsMeta={columnsMeta}
                          isAddedRow={isAddedRow}
                          isStagedRow={stagingStats.editedRowIndices.has(origIdx)}
                          isDeletedRow={stagingStats.deletedRowIndices.has(origIdx)}
                          rowStagedEdits={stagedEditsByRow.get(origIdx)}
                          activeColIdx={activeCell?.rowIdx === visualRowIdx ? activeCell.colIdx : -1}
                          editingColIdx={editingCell?.rowIdx === visualRowIdx ? editingCell.colIdx : -1}
                          editingInitialValue={
                            editingCell?.rowIdx === visualRowIdx ? editingCell.initialValue : ''
                          }
                          rowSelectedCols={selectedColsByRow.get(visualRowIdx)}
                          activeMatchKey={activeMatchKey}
                          hasMatchOccurrences={matchCount > 1}
                          isMatchFlashMode={effectiveMatchHighlightEffectMode === 'flash'}
                          matchFlashToken={matchFlashToken}
                          isDiffFlashActive={isDiffFlashActive}
                          diffChangedCells={resultsDiff?.changedCells}
                          diffPreviousValues={resultsDiff?.previousValues}
                          diffUpdatedAtMs={resultsDiff?.updatedAtMs}
                          isSavingEdits={isSavingEdits}
                          canRevert={Boolean(onRevertCellEdit)}
                          canToggleDelete={Boolean(isResultEditable && onToggleDeleteRow)}
                          onRevertCellEdit={onRevertCellEdit}
                          onToggleDeleteRow={onToggleDeleteRow}
                          onCommitEdit={commitEditingCell}
                          onCancelEdit={cancelEditingCell}
                          onSetNull={handleSetCellNull}
                          onTabEdit={handleInlineTab}
                        />
                      );
                    })}
                    {insertedDraftRows.map((draftRow, draftIdx) => (
                      <InsertedDraftGridRow
                        key={draftRow.draftId}
                        draftRow={draftRow}
                        displayNumber={draftIdx + 1}
                        columnsMeta={columnsMeta}
                        editingColIdx={
                          editingDraftCell?.draftId === draftRow.draftId
                            ? editingDraftCell.colIdx
                            : -1
                        }
                        editingInitialValue={
                          editingDraftCell?.draftId === draftRow.draftId
                            ? editingDraftCell.initialValue
                            : ''
                        }
                        isSavingEdits={isSavingEdits}
                        onStartEdit={startEditingDraftCell}
                        onCommitEdit={commitEditingDraftCell}
                        onCancelEdit={cancelEditingDraftCell}
                        onSetNull={handleSetDraftCellNull}
                        onSetDefault={handleSetDraftCellDefault}
                        onTabEdit={handleDraftInlineTab}
                        onDiscardDraft={(id) => onRevertInsertedRow?.(id)}
                      />
                    ))}
                  </>
                )}
              </tbody>
            </table>
          </div>
          {auxPanelNode}
        </div>
      ) : (
        <div className="south-feedback south-feedback-success">
          <CheckCircle2 size={16} />
          <span>{result.message || 'Comando concluído com sucesso.'}</span>
        </div>
      )}
      {hasTabularData && gridFooterNode}
      {quickJumpNode}
      {cellTooltipPortal}
      {contextMenuPortal}
      {sqlPreviewModalNode}
      {matchFilterModalNode}
    </section>
  );
});
