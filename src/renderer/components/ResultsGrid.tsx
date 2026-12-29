import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  Braces,
  Calculator,
  CheckCircle2,
  Clock,
  Columns2,
  Copy,
  CornerDownRight,
  Eraser,
  FileSpreadsheet,
  FileText,
  Hand,
  Info,
  Loader2,
  Maximize2,
  Minimize2,
  MousePointer2,
  PanelBottomClose,
  PanelLeftClose,
  PanelRightClose,
  Play,
  Plus,
  RotateCcw,
  Rows2,
  SkipForward,
  Table2,
  XCircle,
} from 'lucide-react';
import type {
  QueryExecutionResult,
  ScriptExecutionState,
  ScriptStepState,
} from '../../shared/database';
import type {
  CalcInterpretMode,
  CalcMetricId,
  CalcWidgetSnapshot,
  ValueWidgetSnapshot,
} from '../../shared/ipc';
import type { LayoutPresetKey, SqlWorkspaceLayoutMode } from '../utils/panelLayout';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useThemeStore } from '../stores/useThemeStore';
import {
  getLiveDiffEffectLabel,
  getNextLiveDiffEffectMode,
} from '../utils/liveDiffEffect';
import {
  formatDiffCellTooltip,
  formatDiffChangesLabel,
  formatRelativeUpdateAge,
  resolveDiffFlashDurationMs,
  type ResultsDiffSummary,
} from '../utils/resultsDiff';
import {
  countMatchingCells,
  getCellKey,
  getColumnCellKeys,
  getRangeCellKeys,
  getSelectedMatrix,
  isCellValueMatch,
  loadGridCursorMode,
  normalizeMatchValue,
  saveGridCursorMode,
  toggleCellSelection,
  type GridCellCoord,
  type GridCursorMode,
} from '../utils/gridSelection';
import {
  buildGridClipboardPayload,
  formatCellPlainText,
  type GridCopyFormat,
} from '../utils/gridCopy';
import {
  calculateGridMetrics,
  DEFAULT_VISIBLE_CALC_METRICS,
  loadCalcPanelPrefs,
  saveCalcPanelPrefs,
  type CalcPanelPreferences,
} from '../utils/gridCalculations';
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
import { PanelResizer } from './PanelResizer';
import { Tooltip } from './Tooltip';

const CELL_TOOLTIP_DELAY_MS = 280;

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

const COPY_FORMAT_LABELS: Record<GridCopyFormat, string> = {
  table: 'Tabela',
  'table-headers': 'Tabela (com cabeçalho)',
  in: 'Cláusula IN (...)',
  csv: 'CSV',
  tsv: 'Tabulação (TSV)',
  json: 'JSON',
  markdown: 'Tabela Markdown',
  insert: 'Comandos INSERT',
};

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
    return 'Valor vazio';
  }
  return cell.textContent ?? '';
}

interface ResultsGridProps {
  result: QueryExecutionResult | null;
  isRunning: boolean;
  error: string | null;
  scriptExecution?: ScriptExecutionState | null;
  resultsDiff?: ResultsDiffSummary | null;
  autoRefreshIntervalSeconds?: number | null;
  hasPendingTransaction?: boolean;
  isDev?: boolean;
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
}

const PRESET_OPTIONS: ReadonlyArray<{ key: LayoutPresetKey; label: string; tip: string }> = [
  { key: 'editor-focus', label: '80/20', tip: 'Foco Editor (80% editor / 20% resultados)' },
  { key: 'balanced', label: '50/50', tip: 'Equilibrado (50% editor / 50% resultados)' },
  { key: 'results-focus', label: '20/80', tip: 'Foco Resultados (20% editor / 80% resultados)' },
];

function formatCellValue(value: unknown): { text: string; isEmpty: boolean } {
  if (value === null || value === undefined) {
    return { text: '—', isEmpty: true };
  }
  if (typeof value === 'boolean') {
    return { text: value ? 'Verdadeiro' : 'Falso', isEmpty: false };
  }
  return { text: String(value), isEmpty: false };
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

export const ResultsGrid = memo(function ResultsGrid({
  result,
  isRunning,
  error,
  scriptExecution = null,
  resultsDiff = null,
  autoRefreshIntervalSeconds = null,
  hasPendingTransaction = false,
  isDev = false,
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
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  // Painel auxiliar de cálculo/valor acoplado e widgets destacáveis (REC-048 / REC-049)
  const [calcPrefs, setCalcPrefs] = useState<CalcPanelPreferences>(() => loadCalcPanelPrefs());
  const [auxPanelTab, setAuxPanelTab] = useState<AuxPanelTabKey>('calc');
  const [auxPanelWidths, setAuxPanelWidths] = useState<AuxPanelWidths>(() => loadAuxPanelWidths());
  const [isWidgetDetached, setIsWidgetDetached] = useState(false);
  const [isValueWidgetDetached, setIsValueWidgetDetached] = useState(false);
  const [valueWidgetAlwaysOnTop, setValueWidgetAlwaysOnTop] = useState(true);

  const liveDiffEffectMode = useSettingsStore((s) => s.settings.editor.liveDiffEffectMode);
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

  const isTempPanActive = isSpacePressed && cursorMode !== 'pan';
  const isPanCursorActive = cursorMode === 'pan' || isTempPanActive;

  const closeContextMenu = useCallback(() => {
    contextMenuTargetKeysRef.current = null;
    setContextMenu(null);
    setContextMenuCellCount(0);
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

  // Limpa seleção ao trocar resultado ou etapa do script
  useEffect(() => {
    setActiveCell(null);
    setSelectionAnchor(null);
    setSelectedCells(new Set());
    setSelectedColumnIdx(null);
    closeContextMenu();
  }, [effectiveResult, closeContextMenu]);

  // Suporte global a Espaço para Pan temporário e encerramento de arrastes
  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.code === 'Space' && !event.repeat && !isEditableKeyboardTarget(event.target)) {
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
    const row = activeRows[activeCell.rowIdx];
    const col = activeColumns[activeCell.colIdx];
    if (!row || !col) return null;
    return normalizeMatchValue(row[col.name]);
  }, [activeCell, selectedCells.size, activeRows, activeColumns]);

  const matchCount = useMemo<number>(() => {
    if (activeMatchKey === null) return 0;
    return countMatchingCells(activeRows, activeColumns, activeMatchKey);
  }, [activeRows, activeColumns, activeMatchKey]);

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
    if ((!calcPrefs.isOpen && !isWidgetDetached) || activeRows.length === 0 || activeColumns.length === 0) {
      return null;
    }
    const keys =
      selectedCells.size > 0
        ? selectedCells
        : activeCell
          ? new Set([getCellKey(activeCell.rowIdx, activeCell.colIdx)])
          : new Set<string>();
    if (keys.size === 0) return null;
    return getSelectedMatrix(activeRows, activeColumns, keys);
  }, [calcPrefs.isOpen, isWidgetDetached, activeRows, activeColumns, selectedCells, activeCell]);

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
        columnName: undefined as string | undefined,
        rowNumber: undefined as number | undefined,
      };
    }
    const row = activeRows[activeCell.rowIdx];
    const col = activeColumns[activeCell.colIdx];
    if (!row || !col) {
      return {
        hasSelection: false,
        value: null as unknown,
        columnName: undefined as string | undefined,
        rowNumber: undefined as number | undefined,
      };
    }
    return {
      hasSelection: true,
      value: row[col.name],
      columnName: col.name,
      rowNumber: activeCell.rowIdx + 1,
    };
  }, [activeCell, activeRows, activeColumns]);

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
      if (activeColumns.length === 0 || activeRows.length === 0) return;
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

      const matrix = getSelectedMatrix(activeRows, activeColumns, targetKeys);
      if (matrix.cellCount === 0) return;

      try {
        if (matrix.cellCount === 1 && (format === 'table' || format === 'tsv')) {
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
          showCopyFeedback(`Copiado: ${COPY_FORMAT_LABELS[format]}`);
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
    [activeColumns, activeRows, selectedCells, activeCell, closeContextMenu, cursorMode, showCopyFeedback],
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
    (event: MouseEvent<HTMLTableCellElement>, rowIdx: number, colIdx: number) => {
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
      if (cursorMode !== 'select' || isPanCursorActive || activeRows.length === 0) return;
      resultsPaneRef.current?.focus({ preventScroll: true });
      setSelectedColumnIdx(colIdx);
      setSelectedCells(getColumnCellKeys(colIdx, activeRows.length));
      setSelectionAnchor({ rowIdx: 0, colIdx });
      setActiveCell({ rowIdx: 0, colIdx });
    },
    [cursorMode, isPanCursorActive, activeRows.length],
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

      const maxX = window.innerWidth - 260;
      const maxY = window.innerHeight - 360;
      setContextMenu({
        x: Math.max(8, Math.min(event.clientX, maxX)),
        y: Math.max(8, Math.min(event.clientY, maxY)),
      });
    },
    [cursorMode, selectedCells],
  );

  const handleGridKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c') {
        if (cursorMode === 'select' && selectedCells.size > 0) {
          event.preventDefault();
          void handleCopySelection('table', selectedCells);
        }
      }
    },
    [cursorMode, selectedCells, handleCopySelection],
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

  const handleTableBodyMouseOver = useCallback(
    (event: MouseEvent<HTMLTableSectionElement>) => {
      const cell = getCellTooltipTarget(event.target);
      if (!cell) {
        hideCellTooltip();
        return;
      }
      scheduleCellTooltip(cell);
    },
    [hideCellTooltip, scheduleCellTooltip],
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

  const contextMenuPortal = contextMenu
    ? createPortal(
        <div
          className="south-grid-context-menu"
          role="menu"
          aria-label="Ações de cópia da seleção"
          style={{ top: `${contextMenu.y}px`, left: `${contextMenu.x}px` }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="south-grid-context-menu-header">
            {contextMenuCellCount <= 1
              ? 'Copiar célula selecionada'
              : `Copiar ${contextMenuCellCount.toLocaleString('pt-BR')} células`}
          </div>
          <button
            type="button"
            className="south-grid-context-menu-item"
            role="menuitem"
            onClick={() => void handleCopySelection('table')}
          >
            <span className="south-grid-context-menu-item-label">
              <Table2 size={12} />
              <span>Copiar como Tabela</span>
            </span>
            <span className="south-grid-context-menu-hint">Ctrl+C</span>
          </button>
          <button
            type="button"
            className="south-grid-context-menu-item"
            role="menuitem"
            onClick={() => void handleCopySelection('table-headers')}
          >
            <span className="south-grid-context-menu-item-label">
              <Table2 size={12} />
              <span>Tabela com cabeçalho</span>
            </span>
          </button>
          <div className="south-grid-context-menu-sep" />
          <button
            type="button"
            className="south-grid-context-menu-item"
            role="menuitem"
            onClick={() => void handleCopySelection('in')}
          >
            <span className="south-grid-context-menu-item-label">
              <Copy size={12} />
              <span>Copiar como IN (...)</span>
            </span>
          </button>
          <button
            type="button"
            className="south-grid-context-menu-item"
            role="menuitem"
            onClick={() => void handleCopySelection('csv')}
          >
            <span className="south-grid-context-menu-item-label">
              <FileSpreadsheet size={12} />
              <span>Copiar como CSV</span>
            </span>
          </button>
          <button
            type="button"
            className="south-grid-context-menu-item"
            role="menuitem"
            onClick={() => void handleCopySelection('json')}
          >
            <span className="south-grid-context-menu-item-label">
              <Braces size={12} />
              <span>Copiar como JSON</span>
            </span>
          </button>
          <button
            type="button"
            className="south-grid-context-menu-item"
            role="menuitem"
            onClick={() => void handleCopySelection('markdown')}
          >
            <span className="south-grid-context-menu-item-label">
              <FileText size={12} />
              <span>Copiar como Markdown</span>
            </span>
          </button>
          <div className="south-grid-context-menu-sep" />
          <button
            type="button"
            className="south-grid-context-menu-item"
            role="menuitem"
            onClick={() => void handleCopySelection('insert')}
          >
            <span className="south-grid-context-menu-item-label">
              <Copy size={12} />
              <span>Copiar como INSERT</span>
            </span>
          </button>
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
  );

  const valueTabContent = useMemo(
    () => (
      <CellValuePanel
        hasSelection={activeCellValueInfo.hasSelection}
        value={activeCellValueInfo.value}
        columnName={activeCellValueInfo.columnName}
        rowNumber={activeCellValueInfo.rowNumber}
      />
    ),
    [activeCellValueInfo],
  );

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
        <Tooltip content="Ocorrências com exatamente o mesmo valor na grade visível (independente da coluna)" placement="top">
          <span className="south-grid-match-badge">
            {matchCount.toLocaleString('pt-BR')} iguais
          </span>
        </Tooltip>
      )}
      {copyFeedback && (
        <span className="south-grid-copy-feedback" role="status">
          <CheckCircle2 size={11} />
          <span>{copyFeedback}</span>
        </span>
      )}
    </>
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
        tabIndex={-1}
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
            {hasTabularData && selectionAndMatchBadges}
            {hasTabularData && cursorModeControl}
            {hasTabularData && auxPanelToggleControl}
            {layoutControls}
          </div>
        </div>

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
              onMouseDown={handleTableWrapMouseDown}
              onMouseMove={handleTableWrapMouseMove}
            >
              <table className="south-results-table">
                <thead>
                  <tr>
                    <th className="south-results-row-index">#</th>
                    {displayResult.columns.map((col, colIdx) => (
                      <th
                        key={`${col.name}-${colIdx}`}
                        className={[
                          cursorMode === 'select' ? 'is-selectable-col' : '',
                          selectedColumnIdx === colIdx ? 'is-selected-col' : '',
                        ]
                          .filter(Boolean)
                          .join(' ') || undefined}
                        onClick={() => handleHeaderClick(colIdx)}
                      >
                        {col.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody
                  ref={tableBodyRef}
                  onMouseOver={handleTableBodyMouseOver}
                  onMouseOut={handleTableBodyMouseOut}
                  onFocus={handleTableBodyFocus}
                  onBlur={handleTableBodyBlur}
                  onContextMenu={handleTableContextMenu}
                >
                  {displayResult.rows.length === 0 ? (
                    <tr>
                      <td colSpan={displayResult.columns.length + 1} className="south-meta-empty">
                        A consulta foi executada com sucesso, mas não retornou registros.
                      </td>
                    </tr>
                  ) : (
                    displayResult.rows.map((row, rowIdx) => (
                      <tr key={rowIdx}>
                        <td className="south-results-row-index">{rowIdx + 1}</td>
                        {displayResult.columns.map((col, colIdx) => {
                          const rawVal = row[col.name];
                          const formatted = formatCellValue(rawVal);
                          const selKey = getCellKey(rowIdx, colIdx);
                          const isActiveCell =
                            activeCell?.rowIdx === rowIdx && activeCell?.colIdx === colIdx;
                          const isSelectedCell = !isActiveCell && selectedCells.has(selKey);
                          const isMatchCell =
                            !isActiveCell &&
                            !isSelectedCell &&
                            isCellValueMatch(rawVal, activeMatchKey);
                          const cellClass = [
                            formatted.isEmpty ? 'south-cell-empty' : '',
                            isMatchCell ? 'is-match-cell' : '',
                            isSelectedCell ? 'is-selected-cell' : '',
                            isActiveCell ? 'is-active-cell' : '',
                          ]
                            .filter(Boolean)
                            .join(' ');
                          return (
                            <td
                              key={`${rowIdx}-${col.name}-${colIdx}`}
                              className={cellClass || undefined}
                              data-row-idx={rowIdx}
                              data-col-idx={colIdx}
                              data-cell-empty={formatted.isEmpty ? 'true' : undefined}
                              data-cell-has-tooltip={formatted.isEmpty ? undefined : 'true'}
                              onMouseDown={(e) => handleCellMouseDown(e, rowIdx, colIdx)}
                              onMouseEnter={() => handleCellMouseEnter(rowIdx, colIdx)}
                            >
                              {formatted.text}
                            </td>
                          );
                        })}
                      </tr>
                    ))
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
        {cellTooltipPortal}
        {contextMenuPortal}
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
      tabIndex={-1}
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
          {hasTabularData && selectionAndMatchBadges}
          {hasTabularData && cursorModeControl}
          {hasTabularData && auxPanelToggleControl}
          {layoutControls}
        </div>
      </div>

      {hasTabularData ? (
        <div className="south-results-body" ref={resultsBodyRef}>
          <div
            ref={tableWrapRef}
            className={`south-results-table-wrap ${isPersistentDiffFlash ? 'is-diff-persistent' : ''} ${tableWrapModeClass}`}
            data-live-diff-effect={liveDiffEffectMode}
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
                  {result.columns.map((col, colIdx) => (
                    <th
                      key={`${col.name}-${colIdx}`}
                      className={[
                        cursorMode === 'select' ? 'is-selectable-col' : '',
                        selectedColumnIdx === colIdx ? 'is-selected-col' : '',
                      ]
                        .filter(Boolean)
                        .join(' ') || undefined}
                      onClick={() => handleHeaderClick(colIdx)}
                    >
                      {col.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody
                ref={tableBodyRef}
                onMouseOver={handleTableBodyMouseOver}
                onMouseOut={handleTableBodyMouseOut}
                onFocus={handleTableBodyFocus}
                onBlur={handleTableBodyBlur}
                onContextMenu={handleTableContextMenu}
              >
                {result.rows.length === 0 ? (
                  <tr>
                    <td colSpan={result.columns.length + 1} className="south-meta-empty">
                      A consulta foi executada com sucesso, mas não retornou registros.
                    </td>
                  </tr>
                ) : (
                  result.rows.map((row, rowIdx) => {
                    const isAddedRow =
                      isDiffFlashActive && Boolean(resultsDiff?.addedRows.has(rowIdx));
                    return (
                      <tr
                        key={isAddedRow ? `added-${resultsDiff?.updatedAtMs}-${rowIdx}` : rowIdx}
                        className={isAddedRow ? 'is-diff-added' : undefined}
                      >
                        <td className="south-results-row-index">{rowIdx + 1}</td>
                        {result.columns.map((col, colIdx) => {
                          const rawVal = row[col.name];
                          const formatted = formatCellValue(rawVal);
                          const cellKey = `${rowIdx}:${col.name}`;
                          const selKey = getCellKey(rowIdx, colIdx);
                          const isChangedCell =
                            isDiffFlashActive &&
                            !isAddedRow &&
                            Boolean(resultsDiff?.changedCells.has(cellKey));
                          const isActiveCell =
                            activeCell?.rowIdx === rowIdx && activeCell?.colIdx === colIdx;
                          const isSelectedCell = !isActiveCell && selectedCells.has(selKey);
                          const isMatchCell =
                            !isActiveCell &&
                            !isSelectedCell &&
                            isCellValueMatch(rawVal, activeMatchKey);
                          const prevValueTooltip =
                            isChangedCell && resultsDiff?.previousValues?.has(cellKey)
                              ? formatDiffCellTooltip(
                                  resultsDiff.previousValues.get(cellKey),
                                  rawVal,
                                )
                              : undefined;
                          const cellClass = [
                            formatted.isEmpty ? 'south-cell-empty' : '',
                            isChangedCell ? 'is-diff-changed' : '',
                            isMatchCell ? 'is-match-cell' : '',
                            isSelectedCell ? 'is-selected-cell' : '',
                            isActiveCell ? 'is-active-cell' : '',
                          ]
                            .filter(Boolean)
                            .join(' ');
                          return (
                            <td
                              key={
                                isChangedCell
                                  ? `chg-${resultsDiff?.updatedAtMs}-${rowIdx}-${col.name}-${colIdx}`
                                  : `${rowIdx}-${col.name}-${colIdx}`
                              }
                              className={cellClass || undefined}
                              data-row-idx={rowIdx}
                              data-col-idx={colIdx}
                              data-cell-empty={formatted.isEmpty ? 'true' : undefined}
                              data-cell-prev={prevValueTooltip}
                              data-cell-has-tooltip={
                                formatted.isEmpty && !prevValueTooltip ? undefined : 'true'
                              }
                              onMouseDown={(e) => handleCellMouseDown(e, rowIdx, colIdx)}
                              onMouseEnter={() => handleCellMouseEnter(rowIdx, colIdx)}
                            >
                              {formatted.text}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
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
      {cellTooltipPortal}
      {contextMenuPortal}
    </section>
  );
});
