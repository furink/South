import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  Folder,
  KeyRound,
  Loader2,
  PanelBottomOpen,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Plug,
  PlugZap,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Terminal,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type {
  ConnectionConfig,
  ScriptStepState,
  TransactionIsolationLevel,
  TransactionMode,
} from '../shared/database';
import type {
  AppInfo,
  DatabaseEngine,
  UpdateStatusSnapshot,
  WindowPreferences,
  WindowPreferencesPatch,
} from '../shared/ipc';
import {
  ZOOM_FACTOR_DEFAULT,
  formatZoomPercent,
  resolveZoomShortcutAction,
  stepZoomFactor,
} from '../shared/zoom';
import { ConnectionModal } from './components/ConnectionModal';
import { ConnectionsSidebar, readInitialSidebarCollapsed } from './components/ConnectionsSidebar';
import {
  GridPendingEditsModal,
  type GridPendingEditsDialogState,
  type GridPendingEditsReason,
} from './components/GridPendingEditsModal';
import { ImportConnectionsModal } from './components/ImportConnectionsModal';
import { ObjectExplorer } from './components/ObjectExplorer';
import { ObjectInspector } from './components/ObjectInspector';
import { PanelResizer } from './components/PanelResizer';
import {
  PendingTransactionModal,
  type PendingTransactionDialogState,
  type PendingTransactionItem,
} from './components/PendingTransactionModal';
import { ResultsDiffModal, type DiffTabOption } from './components/ResultsDiffModal';
import { ResultsGrid } from './components/ResultsGrid';
import { SettingsModal } from './components/SettingsModal';
import { SplashScreen } from './components/SplashScreen/SplashScreen';
import { SqlEditorPane } from './components/SqlEditorPane';
import { TitleBar } from './components/TitleBar';
import { Tooltip } from './components/Tooltip';
import { VERSAO_ATUAL } from './components/WhatsNewModal/releasesData';
import { WhatsNewModal } from './components/WhatsNewModal/WhatsNewModal';
import { useConnectionsStore } from './stores/useConnectionsStore';
import {
  createInitialExplorerState,
  useObjectExplorerStore,
} from './stores/useObjectExplorerStore';
import {
  buildDatabaseScopeKey,
  buildObjectScopeKey,
  buildTabAutocompleteItems,
  hasTabPendingTransaction,
  resolveIntrospectionSchema,
  useQueryTabsStore,
} from './stores/useQueryTabsStore';
import { useSettingsStore } from './stores/useSettingsStore';
import { AUTO_THEME_CHECK_INTERVAL_MS, useThemeStore } from './stores/useThemeStore';
import {
  isToggleExplorerShortcut,
  readInitialExplorerCollapsed,
  writeExplorerCollapsed,
} from './utils/explorerLayout';
import {
  AUTO_STACK_MIN_WIDTH,
  DEFAULT_EXPLORER_WIDTH,
  DEFAULT_HORIZONTAL_RATIO,
  DEFAULT_SIDEBAR_WIDTH,
  applyLayoutPresetForMode,
  clampExplorerWidth,
  clampSidebarWidth,
  collapseResultsForMode,
  expandResultsForMode,
  getLayoutOrientation,
  getOrientationRatio,
  invertHorizontalWorkspaceLayout,
  isClearResultsShortcut,
  isToggleWorkspaceLayoutShortcut,
  readPanelLayout,
  resolveEffectiveWorkspaceLayout,
  setOrientationRatio,
  toggleCollapseResultsForMode,
  toggleMaximizeResultsForMode,
  toggleWorkspaceOrientation,
  writePanelLayout,
  type LayoutPresetKey,
  type PanelLayoutState,
  type SqlWorkspaceLayoutMode,
} from './utils/panelLayout';
import {
  canRedoSqlHistory,
  canUndoSqlHistory,
  getRedoTooltip,
  getUndoTooltip,
} from './utils/sqlEditorHistory';
import { buildSelectPreviewSql, type AutocompleteItem } from './utils/sqlTools';
import { getGridStagingStats, hasPendingGridEdits } from './utils/gridInlineEdit';
import { readSplashEnabled } from './utils/splashUtils';
import { readLastSeenVersion, shouldAutoOpenWhatsNew } from './utils/whatsNewUtils';
import {
  buildConnectionTestPayload,
  buildCopyableMetadataItems,
  copyTextToClipboard,
  formatConnectionTestFeedback,
  getConnectionEnvironmentBadge,
  getGroupConnections,
  getSiblingConnections,
  normalizeConnectionGroup,
  type ConnectionMetadataField,
} from './utils/connectionDetails';
import { cleanErrorMessage } from './utils/errorMessage';

const MVP_ENGINES = [
  {
    name: 'PostgreSQL',
    description: 'Schemas, tabelas, views, índices e inspeção de estrutura',
  },
  {
    name: 'MySQL / MariaDB',
    description: 'Bancos relacionais com suporte a conexão segura e túnel SSH',
  },
  {
    name: 'SQL Server (MSSQL)',
    description: 'Consultas corporativas com execução assíncrona e ágil',
  },
] as const;

const ENGINE_NAMES: Record<DatabaseEngine, string> = {
  postgresql: 'PostgreSQL',
  mysql: 'MySQL / MariaDB',
  mssql: 'SQL Server (MSSQL)',
};

export function App() {
  const { preference, hydrateTheme, syncAutoTheme } = useThemeStore();
  const { settings, hydrateSettings, updateEditor } = useSettingsStore();
  const {
    connections,
    statuses,
    connectionErrors,
    selectedConnectionId,
    isModalOpen,
    editingConnection,
    searchQuery,
    loadConnections,
    selectConnection,
    setSearchQuery,
    openNewModal,
    openEditModal,
    closeModal,
    saveConnection,
    deleteConnection,
    duplicateConnection,
    testConnection,
    listDatabases,
    connect,
    disconnect,
    markAllDisconnected,
  } = useConnectionsStore();

  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [highlightedTxTabId, setHighlightedTxTabId] = useState<string | null>(null);
  const highlightTxTimerRef = useRef<number | null>(null);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatusSnapshot | null>(null);
  const [windowPreferences, setWindowPreferences] = useState<WindowPreferences>({
    startMaximized: false,
    minimizeToTrayOnClose: false,
    zoomFactor: ZOOM_FACTOR_DEFAULT,
    bounds: null,
  });
  const [zoomToast, setZoomToast] = useState<{ label: string; key: number } | null>(null);
  const zoomToastTimerRef = useRef<number | null>(null);
  const zoomFactorRef = useRef<number>(ZOOM_FACTOR_DEFAULT);
  const [rightViewMode, setRightViewMode] = useState<'inspector' | 'sql'>('sql');
  const [isExplorerCollapsed, setIsExplorerCollapsed] = useState<boolean>(
    readInitialExplorerCollapsed,
  );
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(
    readInitialSidebarCollapsed,
  );
  const [panelLayout, setPanelLayout] = useState<PanelLayoutState>(readPanelLayout);
  const [sqlWorkspaceWidth, setSqlWorkspaceWidth] = useState<number>(0);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const sqlWorkspaceRef = useRef<HTMLDivElement | null>(null);
  const lastHorizontalVariantRef = useRef<'horizontal' | 'horizontal-reversed'>('horizontal');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [passwordPromptConn, setPasswordPromptConn] = useState<ConnectionConfig | null>(null);
  const [promptPassword, setPromptPassword] = useState('');
  const [promptShowPassword, setPromptShowPassword] = useState(false);
  const [promptSaveInVault, setPromptSaveInVault] = useState(true);
  const [promptSubmitting, setPromptSubmitting] = useState(false);
  const [promptError, setPromptError] = useState<string | null>(null);
  const [confirmDisconnectId, setConfirmDisconnectId] = useState<string | null>(null);
  const [siblingMenuOpenAt, setSiblingMenuOpenAt] = useState<'detail' | 'session' | null>(null);
  const siblingMenuDetailRef = useRef<HTMLDivElement | null>(null);
  const siblingMenuSessionRef = useRef<HTMLDivElement | null>(null);
  const [copiedDetailField, setCopiedDetailField] = useState<ConnectionMetadataField | null>(null);
  const copiedDetailTimerRef = useRef<number | null>(null);
  const [isQuickTesting, setIsQuickTesting] = useState(false);
  const [quickTestFeedback, setQuickTestFeedback] = useState<{
    connectionId: string;
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const [pendingTxDialog, setPendingTxDialog] = useState<PendingTransactionDialogState | null>(
    null,
  );
  const [pendingGridEditsDialog, setPendingGridEditsDialog] = useState<{
    dialog: GridPendingEditsDialogState;
    onConfirmDiscard: () => void;
  } | null>(null);
  const [editorJumpTarget, setEditorJumpTarget] = useState<{
    line: number;
    startOffset: number;
    endOffset: number;
    nonce: number;
  } | null>(null);
  const [isWhatsNewOpen, setIsWhatsNewOpen] = useState<boolean>(() =>
    useSettingsStore.getState().settings.general.autoOpenWhatsNew &&
    shouldAutoOpenWhatsNew(readLastSeenVersion(), VERSAO_ATUAL),
  );
  const [isResultsDiffOpen, setIsResultsDiffOpen] = useState(false);
  const [isAppReady, setIsAppReady] = useState(false);
  const [showSplash, setShowSplash] = useState<boolean>(readSplashEnabled);
  const {
    explorers,
    loadRootObjects,
    refreshConnection,
    toggleNode,
    selectObject,
    setSearchQuery: setExplorerSearchQuery,
    clearConnection,
    clearAllCache,
  } = useObjectExplorerStore();
  const {
    tabs,
    activeTabId,
    historyByTabId,
    layoutOverrideByTabId,
    autoRefreshByTabId,
    resultsDiffByTabId,
    gridStagingByTabId,
    databasesByConnection,
    loadingDatabasesByConnection,
    databaseListErrorByConnection,
    schemasByScope,
    loadingSchemasByScope,
    objectsByScope,
    loadingObjectsByScope,
    columnsByTableKey,
    loadingColumnsByTableKey,
    columnLoadRetryAfterByTableKey,
    openNewTab,
    ensureTabForConnection,
    closeTab,
    setActiveTab,
    updateTabSql,
    undoTabSql,
    redoTabSql,
    setTabLayoutMode,
    setTabMaxRows,
    setTabDatabaseContext,
    loadConnectionDatabases,
    loadDatabaseSchemas,
    loadScopeAutocompleteObjects,
    loadTableColumnsForAutocomplete,
    clearAutocompleteColumnsCache,
    formatTabSql,
    executeTabQuery,
    executeTabScript,
    selectScriptStepResult,
    clearTabResults,
    startTabAutoRefresh,
    pauseTabAutoRefresh,
    resumeTabAutoRefresh,
    stopTabAutoRefresh,
    setTabAutoRefreshInterval,
    pauseAllAutoRefreshByVisibility,
    resumeAutoRefreshAfterVisibility,
    pauseAutoRefreshForConnection,
    estimateAffectedRows,
    cancelTabQuery,
    dismissConfirmation,
    closeTabsForConnection,
    setTabTransactionMode,
    setTabIsolationLevel,
    commitTabTransaction,
    rollbackTabTransaction,
    clearTabTransactionLog,
    stageGridCellEdit,
    revertGridCellEdit,
    insertGridRow,
    duplicateGridRow,
    stageInsertedRowCellEdit,
    revertInsertedRow,
    toggleDeleteGridRow,
    markGridRowsForDelete,
    unmarkGridRowsForDelete,
    discardGridEdits,
    clearGridStagingFeedback,
    saveGridEdits,
  } = useQueryTabsStore();

  useEffect(() => {
    let active = true;
    hydrateTheme();
    hydrateSettings();
    const shouldOpenWhatsNew =
      useSettingsStore.getState().settings.general.autoOpenWhatsNew &&
      shouldAutoOpenWhatsNew(readLastSeenVersion(), VERSAO_ATUAL);
    setIsWhatsNewOpen(shouldOpenWhatsNew);

    const bootTasks: Array<Promise<unknown>> = [loadConnections()];
    let unsubscribeUpdates: (() => void) | undefined;
    let unsubscribeBeforeClose: (() => void) | undefined;
    let unsubscribeAllDisconnected: (() => void) | undefined;
    let unsubscribeFocusPending: (() => void) | undefined;
    if (window.southApi) {
      bootTasks.push(
        window.southApi.getAppInfo().then((info) => {
          if (active) setAppInfo(info);
        }),
      );
      bootTasks.push(
        window.southApi.getUpdateStatus().then((status) => {
          if (active) setUpdateStatus(status);
        }),
      );
      if (typeof window.southApi.getWindowPreferences === 'function') {
        bootTasks.push(
          window.southApi.getWindowPreferences().then((prefs) => {
            if (active && prefs) {
              zoomFactorRef.current = prefs.zoomFactor;
              setWindowPreferences(prefs);
            }
          }),
        );
      }
      unsubscribeUpdates = window.southApi.onUpdateStatus((status) => {
        if (active) setUpdateStatus(status);
      });
      if (typeof window.southApi.onAllConnectionsDisconnected === 'function') {
        unsubscribeAllDisconnected = window.southApi.onAllConnectionsDisconnected(() => {
          if (!active) return;
          const prevConns = useConnectionsStore.getState().connections;
          markAllDisconnected();
          for (const conn of prevConns) {
            clearConnection(conn.id);
            closeTabsForConnection(conn.id);
          }
        });
      }
      if (typeof window.southApi.onFocusPendingTransaction === 'function') {
        unsubscribeFocusPending = window.southApi.onFocusPendingTransaction((payload) => {
          if (!active) return;
          const targetTab = useQueryTabsStore
            .getState()
            .tabs.find((t) => t.id === payload.tabId);
          if (targetTab) {
            selectConnection(targetTab.connectionId);
            useQueryTabsStore.getState().setActiveTab(targetTab.id);
            setHighlightedTxTabId(targetTab.id);
            if (highlightTxTimerRef.current !== null) {
              window.clearTimeout(highlightTxTimerRef.current);
            }
            highlightTxTimerRef.current = window.setTimeout(() => {
              highlightTxTimerRef.current = null;
              setHighlightedTxTabId((curr) => (curr === targetTab.id ? null : curr));
            }, 2200);
          }
        });
      }
      if (typeof window.southApi.onBeforeAppClose === 'function') {
        unsubscribeBeforeClose = window.southApi.onBeforeAppClose(() => {
          if (!active) return;
          const storeState = useQueryTabsStore.getState();
          const allTabs = storeState.tabs;
          const allConns = useConnectionsStore.getState().connections;
          const pendingTabs = allTabs.filter((t) => hasTabPendingTransaction(t));
          if (pendingTabs.length > 0) {
            const items: PendingTransactionItem[] = pendingTabs.map((t) => ({
              tabId: t.id,
              tabTitle: t.title,
              connectionId: t.connectionId,
              connectionName:
                allConns.find((c) => c.id === t.connectionId)?.name ?? 'Conexão ativa',
              pendingCount: t.transaction.pendingCount,
            }));
            setPendingTxDialog({
              reason: 'close-app',
              items,
              isProcessing: false,
              errorMessage: null,
            });
            return;
          }

          let totalEditedCells = 0;
          let totalEditedRows = 0;
          let totalInsertedRows = 0;
          let totalDeletedRows = 0;
          let totalPending = 0;
          const editedTabTitles: string[] = [];
          for (const t of allTabs) {
            const staging = storeState.gridStagingByTabId[t.id];
            if (hasPendingGridEdits(staging)) {
              const stats = getGridStagingStats(staging);
              totalEditedCells += stats.editedCellCount;
              totalEditedRows += stats.editedRowCount;
              totalInsertedRows += stats.insertedRowCount;
              totalDeletedRows += stats.deletedRowCount;
              totalPending += stats.totalPendingCount;
              editedTabTitles.push(t.title);
            }
          }
          if (totalPending > 0) {
            setPendingGridEditsDialog({
              dialog: {
                reason: 'close-app',
                tabTitle:
                  editedTabTitles.length === 1
                    ? editedTabTitles[0]
                    : `${editedTabTitles.length} abas com alterações`,
                editedCellCount: totalEditedCells,
                editedRowCount: totalEditedRows,
                insertedRowCount: totalInsertedRows,
                deletedRowCount: totalDeletedRows,
              },
              onConfirmDiscard: () => {
                for (const t of allTabs) {
                  discardGridEdits(t.id);
                }
                void window.southApi?.confirmAppClose();
              },
            });
            return;
          }

          void window.southApi?.confirmAppClose();
        });
      }
    }

    void Promise.allSettled(bootTasks).finally(() => {
      if (active) {
        setIsAppReady(true);
      }
    });

    return () => {
      active = false;
      unsubscribeUpdates?.();
      unsubscribeBeforeClose?.();
      unsubscribeAllDisconnected?.();
      unsubscribeFocusPending?.();
      if (highlightTxTimerRef.current !== null) {
        window.clearTimeout(highlightTxTimerRef.current);
        highlightTxTimerRef.current = null;
      }
    };
  }, [
    hydrateTheme,
    hydrateSettings,
    loadConnections,
    selectConnection,
    markAllDisconnected,
    clearConnection,
    closeTabsForConnection,
  ]);

  const showZoomFeedback = useCallback((label: string) => {
    if (zoomToastTimerRef.current !== null) {
      window.clearTimeout(zoomToastTimerRef.current);
    }
    setZoomToast({ label, key: Date.now() });
    zoomToastTimerRef.current = window.setTimeout(() => {
      setZoomToast(null);
      zoomToastTimerRef.current = null;
    }, 1400);
  }, []);

  useEffect(() => {
    return () => {
      if (zoomToastTimerRef.current !== null) {
        window.clearTimeout(zoomToastTimerRef.current);
      }
    };
  }, []);

  const handleUpdateWindowPreferences = useCallback(
    (patch: WindowPreferencesPatch, showToast = false) => {
      setWindowPreferences((prev) => {
        const next: WindowPreferences = {
          startMaximized: patch.startMaximized ?? prev.startMaximized,
          minimizeToTrayOnClose: patch.minimizeToTrayOnClose ?? prev.minimizeToTrayOnClose,
          zoomFactor: patch.zoomFactor ?? prev.zoomFactor,
          bounds: patch.bounds === undefined ? prev.bounds : patch.bounds,
        };
        zoomFactorRef.current = next.zoomFactor;
        return next;
      });
      if (showToast && patch.zoomFactor !== undefined) {
        showZoomFeedback(`Zoom: ${formatZoomPercent(patch.zoomFactor)}`);
      }
      if (window.southApi && typeof window.southApi.updateWindowPreferences === 'function') {
        void window.southApi
          .updateWindowPreferences(patch)
          .then((persisted) => {
            zoomFactorRef.current = persisted.zoomFactor;
            setWindowPreferences(persisted);
          })
          .catch(() => undefined);
      }
    },
    [showZoomFeedback],
  );

  useEffect(() => {
    const handleZoomShortcut = (event: KeyboardEvent) => {
      const action = resolveZoomShortcutAction(event);
      if (!action) return;
      event.preventDefault();
      const current = zoomFactorRef.current;
      const next =
        action === 'reset' ? ZOOM_FACTOR_DEFAULT : stepZoomFactor(current, action);
      handleUpdateWindowPreferences({ zoomFactor: next }, true);
    };

    window.addEventListener('keydown', handleZoomShortcut);
    return () => window.removeEventListener('keydown', handleZoomShortcut);
  }, [handleUpdateWindowPreferences]);

  const handleEditorFontSizeZoom = useCallback(
    (fontSize: number) => {
      showZoomFeedback(`Fonte do editor: ${fontSize} px`);
    },
    [showZoomFeedback],
  );

  useEffect(() => {
    if (preference !== 'auto') return;

    syncAutoTheme();
    const intervalId = window.setInterval(() => {
      syncAutoTheme();
    }, AUTO_THEME_CHECK_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncAutoTheme();
      }
    };

    const handleFocus = () => {
      syncAutoTheme();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [preference, syncAutoTheme]);

  useEffect(() => {
    const isDevMode = appInfo?.isDev ?? false;
    if (isDevMode) {
      document.documentElement.setAttribute('data-env', 'dev');
      document.title = 'South [Dev]';
    } else {
      document.documentElement.removeAttribute('data-env');
      document.title = 'South';
    }
  }, [appInfo]);

  const selectedConnection = connections.find((c) => c.id === selectedConnectionId) ?? null;
  const selectedStatus = selectedConnection
    ? (statuses[selectedConnection.id] ?? 'disconnected')
    : 'disconnected';
  const selectedError = selectedConnection ? connectionErrors[selectedConnection.id] : '';
  const connectedCount = Object.values(statuses).filter((s) => s === 'connected').length;

  const selectedGroup = useMemo(
    () => normalizeConnectionGroup(selectedConnection?.group),
    [selectedConnection?.group],
  );
  const selectedGroupConnections = useMemo(
    () => getGroupConnections(connections, selectedConnection),
    [connections, selectedConnection],
  );
  const selectedSiblingConnections = useMemo(
    () => getSiblingConnections(connections, selectedConnection),
    [connections, selectedConnection],
  );
  const selectedEnvBadge = useMemo(
    () =>
      selectedConnection
        ? getConnectionEnvironmentBadge(selectedConnection.environment)
        : null,
    [selectedConnection],
  );
  const copyableMetadata = useMemo(
    () => (selectedConnection ? buildCopyableMetadataItems(selectedConnection) : null),
    [selectedConnection],
  );
  const visibleSiblingStripConnections = useMemo(() => {
    const MAX_PILLS = 6;
    if (selectedGroupConnections.length <= MAX_PILLS) {
      return selectedGroupConnections;
    }
    const slice = selectedGroupConnections.slice(0, MAX_PILLS);
    if (selectedConnection && !slice.some((c) => c.id === selectedConnection.id)) {
      slice[MAX_PILLS - 1] = selectedConnection;
    }
    return slice;
  }, [selectedGroupConnections, selectedConnection]);
  const hiddenSiblingStripCount = Math.max(
    0,
    selectedGroupConnections.length - visibleSiblingStripConnections.length,
  );

  useEffect(() => {
    setSiblingMenuOpenAt(null);
    setCopiedDetailField(null);
    setQuickTestFeedback(null);
    setIsQuickTesting(false);
    if (copiedDetailTimerRef.current !== null) {
      window.clearTimeout(copiedDetailTimerRef.current);
      copiedDetailTimerRef.current = null;
    }
  }, [selectedConnectionId]);

  useEffect(() => {
    return () => {
      if (copiedDetailTimerRef.current !== null) {
        window.clearTimeout(copiedDetailTimerRef.current);
        copiedDetailTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!siblingMenuOpenAt) return;

    const handleMouseDown = (event: MouseEvent) => {
      const container =
        siblingMenuOpenAt === 'detail'
          ? siblingMenuDetailRef.current
          : siblingMenuSessionRef.current;
      if (container && event.target instanceof Node && !container.contains(event.target)) {
        setSiblingMenuOpenAt(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSiblingMenuOpenAt(null);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [siblingMenuOpenAt]);

  const handleSelectSiblingConnection = useCallback(
    (id: string) => {
      setSiblingMenuOpenAt(null);
      selectConnection(id);
    },
    [selectConnection],
  );

  const handleCopyMetadataField = useCallback(
    async (field: ConnectionMetadataField) => {
      const item = copyableMetadata?.[field];
      if (!item?.copyValue) return;
      const copied = await copyTextToClipboard(item.copyValue);
      if (!copied) return;
      setCopiedDetailField(field);
      if (copiedDetailTimerRef.current !== null) {
        window.clearTimeout(copiedDetailTimerRef.current);
      }
      copiedDetailTimerRef.current = window.setTimeout(() => {
        copiedDetailTimerRef.current = null;
        setCopiedDetailField((curr) => (curr === field ? null : curr));
      }, 1800);
    },
    [copyableMetadata],
  );

  const handleQuickTestConnection = useCallback(async () => {
    const targetConn = selectedConnectionRef.current;
    if (!targetConn || isQuickTesting) return;
    const targetId = targetConn.id;
    setIsQuickTesting(true);
    setQuickTestFeedback(null);

    try {
      const result = await testConnection(buildConnectionTestPayload(targetConn));
      if (selectedConnectionRef.current?.id !== targetId) return;
      const feedback = formatConnectionTestFeedback(result);
      setQuickTestFeedback({
        connectionId: targetId,
        kind: feedback.kind,
        message: feedback.message,
      });
    } catch (error) {
      if (selectedConnectionRef.current?.id !== targetId) return;
      setQuickTestFeedback({
        connectionId: targetId,
        kind: 'error',
        message: cleanErrorMessage(
          error,
          'Não foi possível testar a conexão com o servidor.',
        ),
      });
    } finally {
      if (selectedConnectionRef.current?.id === targetId) {
        setIsQuickTesting(false);
      }
    }
  }, [isQuickTesting, testConnection]);

  const renderGroupBadge = (placement: 'detail' | 'session') => {
    if (!selectedGroup || !selectedConnection) return null;
    const tooltipPlacement = placement === 'session' ? 'bottom' : 'top';
    const isMenuOpen = siblingMenuOpenAt === placement;

    if (selectedSiblingConnections.length === 0) {
      return (
        <Tooltip content={`Grupo: ${selectedGroup}`} placement={tooltipPlacement}>
          <span className="south-group-badge" tabIndex={0}>
            <Folder size={12} aria-hidden="true" />
            <span className="south-group-badge-text">{selectedGroup}</span>
          </span>
        </Tooltip>
      );
    }

    const switcherRef = placement === 'detail' ? siblingMenuDetailRef : siblingMenuSessionRef;

    return (
      <div className="south-group-switcher" ref={switcherRef}>
        <Tooltip
          content={`Grupo: ${selectedGroup} — clique para alternar entre conexões do grupo`}
          placement={tooltipPlacement}
        >
          <button
            type="button"
            className={`south-group-badge south-group-badge-interactive ${isMenuOpen ? 'is-open' : ''}`}
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            aria-label={`Grupo ${selectedGroup}. Alternar entre conexões do mesmo grupo`}
            onClick={() =>
              setSiblingMenuOpenAt((curr) => (curr === placement ? null : placement))
            }
          >
            <Folder size={12} aria-hidden="true" />
            <span className="south-group-badge-text">{selectedGroup}</span>
            <ChevronDown size={11} className="south-group-badge-caret" aria-hidden="true" />
          </button>
        </Tooltip>

        {isMenuOpen && (
          <div
            className="south-group-popover"
            role="menu"
            aria-label={`Conexões do grupo ${selectedGroup}`}
          >
            <div className="south-group-popover-header">
              <span>{selectedGroup}</span>
              <span>{selectedGroupConnections.length}</span>
            </div>
            {selectedGroupConnections.map((item) => {
              const itemStatus = statuses[item.id] ?? 'disconnected';
              const itemEnv = getConnectionEnvironmentBadge(item.environment);
              const isCurrent = item.id === selectedConnection.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  className={`south-group-popover-item ${isCurrent ? 'is-current' : ''}`}
                  aria-current={isCurrent ? 'true' : undefined}
                  onClick={() => handleSelectSiblingConnection(item.id)}
                >
                  <span className="south-group-popover-item-main">
                    <span className={`south-status-dot south-status-${itemStatus}`} />
                    <span className="south-group-popover-item-name">{item.name}</span>
                  </span>
                  <span className="south-group-popover-item-meta">
                    <span className={itemEnv.className}>{itemEnv.shortLabel}</span>
                    {isCurrent && <Check size={12} aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  useEffect(() => {
    if (selectedConnection && selectedStatus === 'connected') {
      void loadRootObjects(selectedConnection.id);
      ensureTabForConnection(selectedConnection.id);
      void loadConnectionDatabases(selectedConnection.id);
    }
  }, [
    selectedConnection,
    selectedStatus,
    loadRootObjects,
    ensureTabForConnection,
    loadConnectionDatabases,
  ]);

  const toggleExplorerCollapsed = useCallback(() => {
    setIsExplorerCollapsed((prev) => {
      const next = !prev;
      writeExplorerCollapsed(next);
      return next;
    });
  }, []);

  const updatePanelLayout = useCallback((updater: (prev: PanelLayoutState) => PanelLayoutState) => {
    setPanelLayout((prev) => {
      const next = updater(prev);
      writePanelLayout(next);
      return next;
    });
  }, []);

  const handleSidebarResizeDelta = useCallback(
    (delta: number) => {
      const containerWidth = workspaceRef.current?.clientWidth ?? window.innerWidth;
      updatePanelLayout((prev) => ({
        ...prev,
        sidebarWidth: clampSidebarWidth(prev.sidebarWidth + delta, containerWidth),
      }));
    },
    [updatePanelLayout],
  );

  const handleSidebarResizeReset = useCallback(() => {
    const containerWidth = workspaceRef.current?.clientWidth ?? window.innerWidth;
    updatePanelLayout((prev) => ({
      ...prev,
      sidebarWidth: clampSidebarWidth(DEFAULT_SIDEBAR_WIDTH, containerWidth),
    }));
  }, [updatePanelLayout]);

  const handleExplorerResizeDelta = useCallback(
    (delta: number) => {
      const containerWidth = workspaceRef.current?.clientWidth ?? window.innerWidth;
      updatePanelLayout((prev) => ({
        ...prev,
        explorerWidth: clampExplorerWidth(prev.explorerWidth - delta, containerWidth),
      }));
    },
    [updatePanelLayout],
  );

  const handleExplorerResizeReset = useCallback(() => {
    const containerWidth = workspaceRef.current?.clientWidth ?? window.innerWidth;
    updatePanelLayout((prev) => ({
      ...prev,
      explorerWidth: clampExplorerWidth(DEFAULT_EXPLORER_WIDTH, containerWidth),
    }));
  }, [updatePanelLayout]);

  const currentPreferredLayout: SqlWorkspaceLayoutMode = useMemo(() => {
    const activeConnTab =
      tabs.find((t) => t.id === activeTabId) ?? null;
    if (activeConnTab && layoutOverrideByTabId[activeConnTab.id]) {
      return layoutOverrideByTabId[activeConnTab.id];
    }
    return settings.editor.workspaceLayoutMode;
  }, [tabs, activeTabId, layoutOverrideByTabId, settings.editor.workspaceLayoutMode]);

  useEffect(() => {
    if (
      currentPreferredLayout === 'horizontal' ||
      currentPreferredLayout === 'horizontal-reversed'
    ) {
      lastHorizontalVariantRef.current = currentPreferredLayout;
    }
  }, [currentPreferredLayout]);

  const effectiveWorkspaceLayout = useMemo(
    () =>
      resolveEffectiveWorkspaceLayout(
        currentPreferredLayout,
        sqlWorkspaceWidth,
        AUTO_STACK_MIN_WIDTH,
      ),
    [currentPreferredLayout, sqlWorkspaceWidth],
  );

  const effectiveOrientation = getLayoutOrientation(effectiveWorkspaceLayout.mode);
  const activeEditorRatio = useMemo(
    () => getOrientationRatio(panelLayout, effectiveWorkspaceLayout.mode),
    [panelLayout, effectiveWorkspaceLayout.mode],
  );

  const handleSqlWorkspaceRef = useCallback((node: HTMLDivElement | null) => {
    sqlWorkspaceRef.current = node;
    if (node) {
      setSqlWorkspaceWidth(node.clientWidth);
    }
  }, []);

  useEffect(() => {
    const node = sqlWorkspaceRef.current;
    if (!node) return;
    setSqlWorkspaceWidth(node.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? node.clientWidth;
      setSqlWorkspaceWidth(width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [rightViewMode, selectedConnectionId, isExplorerCollapsed, isSidebarCollapsed]);

  const handleToggleWorkspaceOrientation = useCallback(() => {
    const activeConnTab = useQueryTabsStore.getState().tabs.find((t) => t.id === activeTabId);
    const current =
      (activeConnTab && useQueryTabsStore.getState().layoutOverrideByTabId[activeConnTab.id]) ||
      useSettingsStore.getState().settings.editor.workspaceLayoutMode;
    const next = toggleWorkspaceOrientation(current, lastHorizontalVariantRef.current);
    if (activeConnTab) {
      setTabLayoutMode(activeConnTab.id, next);
    } else {
      updateEditor({ workspaceLayoutMode: next });
    }
  }, [activeTabId, setTabLayoutMode, updateEditor]);

  const handleInvertHorizontalSides = useCallback(() => {
    const activeConnTab = useQueryTabsStore.getState().tabs.find((t) => t.id === activeTabId);
    const current =
      (activeConnTab && useQueryTabsStore.getState().layoutOverrideByTabId[activeConnTab.id]) ||
      useSettingsStore.getState().settings.editor.workspaceLayoutMode;
    const next = invertHorizontalWorkspaceLayout(current);
    if (next === 'horizontal' || next === 'horizontal-reversed') {
      lastHorizontalVariantRef.current = next;
    }
    if (activeConnTab) {
      setTabLayoutMode(activeConnTab.id, next);
    } else {
      updateEditor({ workspaceLayoutMode: next });
    }
  }, [activeTabId, setTabLayoutMode, updateEditor]);

  const handleSqlSplitDelta = useCallback(
    (delta: number) => {
      const node = sqlWorkspaceRef.current;
      if (!node) return;
      const effectiveMode = effectiveWorkspaceLayout.mode;
      const isHorizontal = getLayoutOrientation(effectiveMode) === 'horizontal';
      const containerSize = isHorizontal ? node.clientWidth : node.clientHeight;
      if (containerSize <= 0) return;

      // No modo horizontal invertido (Grade | Editor), arrastar para a direita aumenta a Grade e diminui o Editor.
      const signedDelta = effectiveMode === 'horizontal-reversed' ? -delta : delta;
      const ratioDelta = signedDelta / containerSize;

      updatePanelLayout((prev) => {
        const currentRatio = getOrientationRatio(prev, effectiveMode);
        return setOrientationRatio(prev, effectiveMode, currentRatio + ratioDelta);
      });
    },
    [effectiveWorkspaceLayout.mode, updatePanelLayout],
  );

  const handleSqlSplitReset = useCallback(() => {
    const effectiveMode = effectiveWorkspaceLayout.mode;
    updatePanelLayout((prev) => setOrientationRatio(prev, effectiveMode, DEFAULT_HORIZONTAL_RATIO));
  }, [effectiveWorkspaceLayout.mode, updatePanelLayout]);

  const handleApplyLayoutPreset = useCallback(
    (preset: LayoutPresetKey) => {
      updatePanelLayout((prev) =>
        applyLayoutPresetForMode(prev, preset, effectiveWorkspaceLayout.mode),
      );
    },
    [effectiveWorkspaceLayout.mode, updatePanelLayout],
  );

  const handleToggleMaximizeResults = useCallback(() => {
    updatePanelLayout((prev) =>
      toggleMaximizeResultsForMode(prev, effectiveWorkspaceLayout.mode),
    );
  }, [effectiveWorkspaceLayout.mode, updatePanelLayout]);

  const handleToggleCollapseResults = useCallback(() => {
    updatePanelLayout((prev) =>
      toggleCollapseResultsForMode(prev, effectiveWorkspaceLayout.mode),
    );
  }, [effectiveWorkspaceLayout.mode, updatePanelLayout]);

  const handleCollapseResults = useCallback(() => {
    updatePanelLayout((prev) =>
      collapseResultsForMode(prev, effectiveWorkspaceLayout.mode),
    );
  }, [effectiveWorkspaceLayout.mode, updatePanelLayout]);

  const handleExpandResults = useCallback(() => {
    updatePanelLayout((prev) =>
      expandResultsForMode(prev, effectiveWorkspaceLayout.mode),
    );
  }, [effectiveWorkspaceLayout.mode, updatePanelLayout]);

  const guardPendingGridEdits = useCallback(
    (tabId: string, reason: GridPendingEditsReason, proceed: () => void) => {
      const storeState = useQueryTabsStore.getState();
      const staging = storeState.gridStagingByTabId[tabId];
      if (!hasPendingGridEdits(staging)) {
        proceed();
        return;
      }
      const tab = storeState.tabs.find((t) => t.id === tabId);
      const stats = getGridStagingStats(staging);
      setPendingGridEditsDialog({
        dialog: {
          reason,
          tabTitle: tab?.title,
          editedCellCount: stats.editedCellCount,
          editedRowCount: stats.editedRowCount,
          insertedRowCount: stats.insertedRowCount,
          deletedRowCount: stats.deletedRowCount,
        },
        onConfirmDiscard: () => {
          discardGridEdits(tabId);
          proceed();
        },
      });
    },
    [discardGridEdits],
  );

  const handleClearTabResults = useCallback(
    (tabId?: string) => {
      const targetId = tabId ?? activeQueryTabRef.current?.id;
      if (!targetId) return;
      guardPendingGridEdits(targetId, 'clear-results', () => {
        const cleared = clearTabResults(targetId);
        if (cleared && settings.editor.autoFocusEditorWhenResultsEmpty) {
          handleCollapseResults();
        }
      });
    },
    [
      guardPendingGridEdits,
      clearTabResults,
      settings.editor.autoFocusEditorWhenResultsEmpty,
      handleCollapseResults,
    ],
  );

  useEffect(() => {
    const hasActiveAutoRefresh = Object.values(autoRefreshByTabId).some(
      (entry) => entry.status === 'active',
    );
    if (!hasActiveAutoRefresh) return;

    const timerId = window.setInterval(() => {
      const state = useQueryTabsStore.getState();
      const connections = useConnectionsStore.getState().connections;
      const connStatuses = useConnectionsStore.getState().statuses;

      for (const [tabId, entry] of Object.entries(state.autoRefreshByTabId)) {
        if (entry.status !== 'active') continue;
        const tab = state.tabs.find((t) => t.id === tabId);
        if (!tab) continue;
        if (connStatuses[tab.connectionId] !== 'connected') {
          state.pauseAutoRefreshForConnection(tab.connectionId, 'disconnected');
          continue;
        }
        const conn = connections.find((c) => c.id === tab.connectionId);
        void state.tickTabAutoRefresh(tabId, {
          environment: conn?.environment ?? 'development',
          connectionPolicyOverride: conn?.destructivePolicy,
          connectionName: conn?.name,
        });
      }
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [autoRefreshByTabId]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        pauseAllAutoRefreshByVisibility();
      } else {
        resumeAutoRefreshAfterVisibility();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [pauseAllAutoRefreshByVisibility, resumeAutoRefreshAfterVisibility]);

  useEffect(() => {
    if (selectedConnectionId && selectedStatus !== 'connected') {
      pauseAutoRefreshForConnection(selectedConnectionId, 'disconnected');
    }
  }, [selectedConnectionId, selectedStatus, pauseAutoRefreshForConnection]);

  useEffect(() => {
    const handleWindowResize = () => {
      const containerWidth = workspaceRef.current?.clientWidth ?? window.innerWidth;
      if (sqlWorkspaceRef.current) {
        setSqlWorkspaceWidth(sqlWorkspaceRef.current.clientWidth);
      }
      setPanelLayout((prev) => {
        const nextSidebar = clampSidebarWidth(prev.sidebarWidth, containerWidth);
        const nextExplorer = clampExplorerWidth(prev.explorerWidth, containerWidth);
        if (nextSidebar === prev.sidebarWidth && nextExplorer === prev.explorerWidth) {
          return prev;
        }
        return { ...prev, sidebarWidth: nextSidebar, explorerWidth: nextExplorer };
      });
    };

    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, []);

  const activeLayoutPreset: LayoutPresetKey | null = useMemo(() => {
    if (Math.abs(activeEditorRatio - 0.8) < 0.015) return 'editor-focus';
    if (Math.abs(activeEditorRatio - 0.5) < 0.015) return 'balanced';
    if (Math.abs(activeEditorRatio - 0.2) < 0.015) return 'results-focus';
    return null;
  }, [activeEditorRatio]);

  useEffect(() => {
    setConfirmDisconnectId(null);
  }, [selectedConnectionId]);

  useEffect(() => {
    const handleSettingsShortcut = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key === ','
      ) {
        event.preventDefault();
        setIsSettingsOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleSettingsShortcut);
    return () => window.removeEventListener('keydown', handleSettingsShortcut);
  }, []);

  useEffect(() => {
    if (!selectedConnection || selectedStatus !== 'connected') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isToggleExplorerShortcut(event)) {
        event.preventDefault();
        toggleExplorerCollapsed();
        return;
      }
      if (isToggleWorkspaceLayoutShortcut(event)) {
        event.preventDefault();
        handleToggleWorkspaceOrientation();
        return;
      }
      if (isClearResultsShortcut(event) && rightViewMode === 'sql') {
        event.preventDefault();
        handleClearTabResults();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    selectedConnection,
    selectedStatus,
    rightViewMode,
    toggleExplorerCollapsed,
    handleToggleWorkspaceOrientation,
    handleClearTabResults,
  ]);

  const executeDisconnectNow = useCallback(
    async (id: string) => {
      setConfirmDisconnectId(null);
      await disconnect(id);
      clearConnection(id);
      closeTabsForConnection(id);
    },
    [disconnect, clearConnection, closeTabsForConnection],
  );

  const handleDisconnect = useCallback(
    async (id: string) => {
      const storeState = useQueryTabsStore.getState();
      const connTabs = storeState.tabs.filter((t) => t.connectionId === id);
      const pendingTabs = connTabs.filter((t) => hasTabPendingTransaction(t));
      if (pendingTabs.length > 0) {
        const connName =
          useConnectionsStore.getState().connections.find((c) => c.id === id)?.name ??
          'Conexão ativa';
        setPendingTxDialog({
          reason: 'disconnect',
          items: pendingTabs.map((t) => ({
            tabId: t.id,
            tabTitle: t.title,
            connectionId: t.connectionId,
            connectionName: connName,
            pendingCount: t.transaction.pendingCount,
          })),
          isProcessing: false,
          errorMessage: null,
        });
        return;
      }

      let editedCells = 0;
      let editedRows = 0;
      let insertedRows = 0;
      let deletedRows = 0;
      let pendingTotal = 0;
      for (const tab of connTabs) {
        const staging = storeState.gridStagingByTabId[tab.id];
        if (hasPendingGridEdits(staging)) {
          const stats = getGridStagingStats(staging);
          editedCells += stats.editedCellCount;
          editedRows += stats.editedRowCount;
          insertedRows += stats.insertedRowCount;
          deletedRows += stats.deletedRowCount;
          pendingTotal += stats.totalPendingCount;
        }
      }
      if (pendingTotal > 0) {
        const connName =
          useConnectionsStore.getState().connections.find((c) => c.id === id)?.name ??
          'Conexão ativa';
        setPendingGridEditsDialog({
          dialog: {
            reason: 'disconnect',
            tabTitle: connName,
            editedCellCount: editedCells,
            editedRowCount: editedRows,
            insertedRowCount: insertedRows,
            deletedRowCount: deletedRows,
          },
          onConfirmDiscard: () => {
            for (const tab of connTabs) {
              discardGridEdits(tab.id);
            }
            void executeDisconnectNow(id);
          },
        });
        return;
      }

      await executeDisconnectNow(id);
    },
    [executeDisconnectNow, discardGridEdits],
  );

  const requestCloseTab = useCallback(
    (tabId: string) => {
      const storeState = useQueryTabsStore.getState();
      const tab = storeState.tabs.find((t) => t.id === tabId);
      const proceedAfterGridCheck = () => {
        if (tab && hasTabPendingTransaction(tab)) {
          const connName =
            useConnectionsStore.getState().connections.find((c) => c.id === tab.connectionId)
              ?.name ?? 'Conexão ativa';
          setPendingTxDialog({
            reason: 'close-tab',
            items: [
              {
                tabId: tab.id,
                tabTitle: tab.title,
                connectionId: tab.connectionId,
                connectionName: connName,
                pendingCount: tab.transaction.pendingCount,
              },
            ],
            isProcessing: false,
            errorMessage: null,
          });
          return;
        }
        closeTab(tabId);
      };

      guardPendingGridEdits(tabId, 'close-tab', proceedAfterGridCheck);
    },
    [closeTab, guardPendingGridEdits],
  );

  const requestTransactionModeChange = useCallback(
    (tabId: string, mode: TransactionMode) => {
      const tab = useQueryTabsStore.getState().tabs.find((t) => t.id === tabId);
      if (mode === 'auto' && tab && hasTabPendingTransaction(tab)) {
        const connName =
          useConnectionsStore.getState().connections.find((c) => c.id === tab.connectionId)
            ?.name ?? 'Conexão ativa';
        setPendingTxDialog({
          reason: 'switch-auto',
          items: [
            {
              tabId: tab.id,
              tabTitle: tab.title,
              connectionId: tab.connectionId,
              connectionName: connName,
              pendingCount: tab.transaction.pendingCount,
            },
          ],
          isProcessing: false,
          errorMessage: null,
        });
        return;
      }
      void setTabTransactionMode(tabId, mode);
    },
    [setTabTransactionMode],
  );

  const resolvePendingTransactionDialog = useCallback(
    async (resolution: 'commit' | 'rollback') => {
      if (!pendingTxDialog || pendingTxDialog.isProcessing) return;
      const snapshot = pendingTxDialog;
      setPendingTxDialog({ ...snapshot, isProcessing: true, errorMessage: null });

      for (const item of snapshot.items) {
        const ok =
          resolution === 'commit'
            ? await commitTabTransaction(item.tabId)
            : await rollbackTabTransaction(item.tabId);
        if (!ok) {
          const failedTab = useQueryTabsStore.getState().tabs.find((t) => t.id === item.tabId);
          setPendingTxDialog({
            ...snapshot,
            isProcessing: false,
            errorMessage:
              failedTab?.error ??
              `Não foi possível ${resolution === 'commit' ? 'confirmar' : 'reverter'} a transação em ${item.tabTitle}.`,
          });
          return;
        }
      }

      setPendingTxDialog(null);

      if (snapshot.reason === 'close-tab' && snapshot.items[0]) {
        closeTab(snapshot.items[0].tabId);
      } else if (snapshot.reason === 'switch-auto' && snapshot.items[0]) {
        await setTabTransactionMode(snapshot.items[0].tabId, 'auto');
      } else if (snapshot.reason === 'disconnect' && snapshot.items[0]) {
        await executeDisconnectNow(snapshot.items[0].connectionId);
      } else if (snapshot.reason === 'close-app') {
        await window.southApi?.confirmAppClose();
      }
    },
    [
      pendingTxDialog,
      commitTabTransaction,
      rollbackTabTransaction,
      closeTab,
      setTabTransactionMode,
      executeDisconnectNow,
    ],
  );

  const requestDisconnect = useCallback(
    (id: string) => {
      const hasPendingTx = useQueryTabsStore
        .getState()
        .tabs.some((t) => t.connectionId === id && hasTabPendingTransaction(t));
      if (hasPendingTx) {
        void handleDisconnect(id);
        return;
      }
      if (settings.security.confirmBeforeDisconnect && confirmDisconnectId !== id) {
        setConfirmDisconnectId(id);
        return;
      }
      void handleDisconnect(id);
    },
    [settings.security.confirmBeforeDisconnect, confirmDisconnectId, handleDisconnect],
  );

  const handleDuplicate = useCallback(
    (id: string) => {
      void duplicateConnection(id);
    },
    [duplicateConnection],
  );

  const handleDelete = useCallback(
    (id: string) => {
      void deleteConnection(id);
    },
    [deleteConnection],
  );

  const requestConnect = useCallback(
    (id: string) => {
      const state = useConnectionsStore.getState();
      const conn = state.connections.find((c) => c.id === id);
      const status = state.statuses[id] ?? 'disconnected';
      if (conn && !conn.hasPassword && status !== 'connected') {
        setPasswordPromptConn(conn);
        setPromptPassword('');
        setPromptShowPassword(false);
        setPromptSaveInVault(true);
        setPromptSubmitting(false);
        setPromptError(null);
        return;
      }
      void connect(id);
    },
    [connect],
  );

  const closePasswordPrompt = useCallback(() => {
    if (promptSubmitting) return;
    setPasswordPromptConn(null);
    setPromptPassword('');
    setPromptShowPassword(false);
    setPromptError(null);
  }, [promptSubmitting]);

  useEffect(() => {
    if (!passwordPromptConn) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePasswordPrompt();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [passwordPromptConn, closePasswordPrompt]);

  const handlePasswordPromptSubmit = useCallback(
    async (mode: 'with-password' | 'without-password') => {
      const target = passwordPromptConn;
      if (!target || promptSubmitting) return;

      if (mode === 'without-password') {
        setPasswordPromptConn(null);
        setPromptPassword('');
        setPromptError(null);
        void connect(target.id, { transientPassword: '' });
        return;
      }

      if (promptSaveInVault && promptPassword.length > 0) {
        setPromptSubmitting(true);
        setPromptError(null);
        try {
          await saveConnection({
            id: target.id,
            name: target.name,
            engine: target.engine,
            environment: target.environment,
            destructivePolicy: target.destructivePolicy,
            group: target.group,
            host: target.host,
            port: target.port,
            database: target.database,
            username: target.username,
            password: promptPassword,
            ssl: { ...target.ssl },
            ssh: { ...target.ssh },
          });
          setPasswordPromptConn(null);
          setPromptPassword('');
          setPromptSubmitting(false);
          void connect(target.id);
        } catch (error) {
          setPromptSubmitting(false);
          setPromptError(
            error instanceof Error
              ? error.message
              : 'Não foi possível salvar a senha no cofre seguro.',
          );
        }
        return;
      }

      const transientPassword = promptPassword;
      setPasswordPromptConn(null);
      setPromptPassword('');
      setPromptError(null);
      void connect(target.id, { transientPassword });
    },
    [passwordPromptConn, promptSubmitting, promptSaveInVault, promptPassword, saveConnection, connect],
  );

  const handleConnect = useCallback(
    (id: string) => {
      requestConnect(id);
    },
    [requestConnect],
  );

  const handleCheckForUpdates = useCallback(() => {
    if (!window.southApi) return;
    void window.southApi.checkForUpdates().then(setUpdateStatus).catch(() => undefined);
  }, []);

  const handleDownloadUpdate = useCallback(() => {
    if (!window.southApi) return;
    void window.southApi.downloadUpdate().then(setUpdateStatus).catch(() => undefined);
  }, []);

  const handleInstallUpdate = useCallback(() => {
    if (!window.southApi) return;
    void window.southApi.installUpdate().then(setUpdateStatus).catch(() => undefined);
  }, []);

  const handleSidebarDisconnect = useCallback(
    (id: string) => {
      void handleDisconnect(id);
    },
    [handleDisconnect],
  );

  const handleRefreshExplorer = useCallback(() => {
    if (selectedConnectionId) {
      clearAutocompleteColumnsCache(selectedConnectionId);
      void refreshConnection(selectedConnectionId);
    }
  }, [selectedConnectionId, refreshConnection, clearAutocompleteColumnsCache]);

  const handleClearMetadataCache = useCallback(() => {
    clearAllCache();
    clearAutocompleteColumnsCache();
  }, [clearAllCache, clearAutocompleteColumnsCache]);

  const handleExplorerSearch = useCallback(
    (query: string) => {
      if (selectedConnectionId) {
        setExplorerSearchQuery(selectedConnectionId, query);
      }
    },
    [selectedConnectionId, setExplorerSearchQuery],
  );

  const handleToggleNode = useCallback(
    (node: Parameters<typeof toggleNode>[1]) => {
      if (selectedConnectionId) {
        void toggleNode(selectedConnectionId, node);
      }
    },
    [selectedConnectionId, toggleNode],
  );

  const handleSelectObject = useCallback(
    (node: Parameters<typeof selectObject>[1]) => {
      if (selectedConnectionId) {
        setRightViewMode('inspector');
        void selectObject(selectedConnectionId, node);
      }
    },
    [selectedConnectionId, selectObject],
  );

  const handleQueryObject = useCallback(
    (details: Parameters<typeof ObjectInspector>[0]['details']) => {
      if (!selectedConnection || !details) return;
      const sql = buildSelectPreviewSql(
        selectedConnection.engine,
        details.name,
        details.schema,
      );
      const tabContext =
        selectedConnection.engine === 'mysql'
          ? { database: details.schema || selectedConnection.database || undefined }
          : selectedConnection.engine === 'postgresql'
            ? {
                database: selectedConnection.database || 'postgres',
                schema: details.schema || 'public',
              }
            : {
                database: selectedConnection.database || undefined,
              };
      openNewTab(selectedConnection.id, sql, details.name, tabContext);
      setRightViewMode('sql');
    },
    [selectedConnection, openNewTab],
  );

  const activeExplorer = selectedConnection
    ? (explorers[selectedConnection.id] ?? createInitialExplorerState())
    : null;

  const connectionTabs = useMemo(
    () => (selectedConnection ? tabs.filter((t) => t.connectionId === selectedConnection.id) : []),
    [tabs, selectedConnection],
  );

  const activeQueryTab = useMemo(() => {
    if (connectionTabs.length === 0) return null;
    return connectionTabs.find((t) => t.id === activeTabId) ?? connectionTabs[0];
  }, [connectionTabs, activeTabId]);

  const diffTabOptions = useMemo<DiffTabOption[]>(() => {
    const connById = new Map(connections.map((c) => [c.id, c]));
    return tabs
      .filter((t) => t.result !== null && t.result.columns.length > 0)
      .map((t) => {
        const conn = connById.get(t.connectionId);
        const connectionName = conn?.name ?? 'Conexão';
        const databaseName = t.database ?? conn?.database ?? null;
        const rowLabel = `${t.result!.rows.length.toLocaleString('pt-BR')} ${
          t.result!.rows.length === 1 ? 'linha' : 'linhas'
        }`;
        const contextParts = [connectionName, databaseName, rowLabel].filter(Boolean);
        return {
          id: t.id,
          label: `${t.title} — ${connectionName}`,
          description: contextParts.join(' • '),
          connectionName,
          databaseName,
          result: t.result!,
        };
      });
  }, [tabs, connections]);

  const activeQueryTabRef = useRef(activeQueryTab);
  activeQueryTabRef.current = activeQueryTab;
  const selectedConnectionRef = useRef(selectedConnection);
  selectedConnectionRef.current = selectedConnection;

  const handleSelectScriptStep = useCallback(
    (stepIndex: number) => {
      const tab = activeQueryTabRef.current;
      if (tab) {
        selectScriptStepResult(tab.id, stepIndex);
      }
    },
    [selectScriptStepResult],
  );

  const handleJumpToScriptStep = useCallback((step: ScriptStepState) => {
    setEditorJumpTarget({
      line: step.startLine,
      startOffset: step.startOffset,
      endOffset: step.endOffset,
      nonce: Date.now(),
    });
  }, []);

  const handleResumeScriptFromStep = useCallback(
    (stepIndex: number) => {
      const tab = activeQueryTabRef.current;
      const conn = selectedConnectionRef.current;
      if (tab && conn) {
        void executeTabScript(tab.id, {
          engine: conn.engine,
          startFromStepIndex: stepIndex,
          errorMode: tab.scriptExecution?.errorMode ?? 'stop-on-error',
          transactionPolicy: tab.scriptExecution?.transactionPolicy ?? 'default',
          environment: conn.environment,
          connectionPolicyOverride: conn.destructivePolicy,
          connectionName: conn.name,
        });
      }
    },
    [executeTabScript],
  );

  const handleCommitDryRun = useCallback(() => {
    const tab = activeQueryTabRef.current;
    if (tab) {
      void commitTabTransaction(tab.id);
    }
  }, [commitTabTransaction]);

  const handleRollbackDryRun = useCallback(() => {
    const tab = activeQueryTabRef.current;
    if (tab) {
      void rollbackTabTransaction(tab.id);
    }
  }, [rollbackTabTransaction]);

  const handleClearActiveTabResults = useCallback(() => {
    const tab = activeQueryTabRef.current;
    if (tab) {
      handleClearTabResults(tab.id);
    }
  }, [handleClearTabResults]);

  const handleStageGridCellEdit = useCallback(
    (rowIdx: number, colName: string, newVal: unknown) => {
      const tab = activeQueryTabRef.current;
      if (!tab) return false;
      return stageGridCellEdit(tab.id, rowIdx, colName, newVal);
    },
    [stageGridCellEdit],
  );

  const handleRevertGridCellEdit = useCallback(
    (rowIdx: number, colName: string) => {
      const tab = activeQueryTabRef.current;
      if (tab) {
        revertGridCellEdit(tab.id, rowIdx, colName);
      }
    },
    [revertGridCellEdit],
  );

  const handleInsertGridRow = useCallback(
    (insertAfterRowIndex?: number | null) => {
      const tab = activeQueryTabRef.current;
      return tab ? insertGridRow(tab.id, insertAfterRowIndex) : null;
    },
    [insertGridRow],
  );

  const handleDuplicateGridRow = useCallback(
    (sourceRowIndex: number) => {
      const tab = activeQueryTabRef.current;
      return tab ? duplicateGridRow(tab.id, sourceRowIndex) : null;
    },
    [duplicateGridRow],
  );

  const handleStageInsertedRowCellEdit = useCallback(
    (draftId: string, colName: string, value: unknown, options?: { useDefault?: boolean }) => {
      const tab = activeQueryTabRef.current;
      return tab ? stageInsertedRowCellEdit(tab.id, draftId, colName, value, options) : false;
    },
    [stageInsertedRowCellEdit],
  );

  const handleRevertInsertedRow = useCallback(
    (draftId: string) => {
      const tab = activeQueryTabRef.current;
      if (tab) {
        revertInsertedRow(tab.id, draftId);
      }
    },
    [revertInsertedRow],
  );

  const handleToggleDeleteGridRow = useCallback(
    (rowIndex: number) => {
      const tab = activeQueryTabRef.current;
      if (tab) {
        toggleDeleteGridRow(tab.id, rowIndex);
      }
    },
    [toggleDeleteGridRow],
  );

  const handleMarkGridRowsForDelete = useCallback(
    (rowIndices: readonly number[]) => {
      const tab = activeQueryTabRef.current;
      if (tab) {
        markGridRowsForDelete(tab.id, rowIndices);
      }
    },
    [markGridRowsForDelete],
  );

  const handleUnmarkGridRowsForDelete = useCallback(
    (rowIndices: readonly number[]) => {
      const tab = activeQueryTabRef.current;
      if (tab) {
        unmarkGridRowsForDelete(tab.id, rowIndices);
      }
    },
    [unmarkGridRowsForDelete],
  );

  const handleDiscardGridEdits = useCallback(() => {
    const tab = activeQueryTabRef.current;
    if (tab) {
      discardGridEdits(tab.id);
    }
  }, [discardGridEdits]);

  const handleClearGridStagingFeedback = useCallback(() => {
    const tab = activeQueryTabRef.current;
    if (tab) {
      clearGridStagingFeedback(tab.id);
    }
  }, [clearGridStagingFeedback]);

  const handleSaveGridEdits = useCallback(() => {
    const tab = activeQueryTabRef.current;
    const conn = selectedConnectionRef.current;
    if (!tab || !conn) {
      return Promise.resolve({ ok: false, error: 'Nenhuma conexão ativa.' });
    }
    return saveGridEdits(tab.id, { engine: conn.engine });
  }, [saveGridEdits]);

  const activeTabDatabase = useMemo(() => {
    if (!selectedConnection) return '';
    return (
      activeQueryTab?.database?.trim() ||
      selectedConnection.database.trim() ||
      (selectedConnection.engine === 'postgresql' ? 'postgres' : '')
    );
  }, [selectedConnection, activeQueryTab?.database]);

  const activeTabSchema = useMemo(() => {
    if (!selectedConnection) return '';
    return resolveIntrospectionSchema(
      selectedConnection.engine,
      activeTabDatabase,
      activeQueryTab?.schema,
    );
  }, [selectedConnection, activeTabDatabase, activeQueryTab?.schema]);

  useEffect(() => {
    if (!selectedConnection || selectedStatus !== 'connected' || !activeQueryTab) return;
    if (selectedConnection.engine === 'postgresql') {
      void loadDatabaseSchemas(selectedConnection.id, activeTabDatabase);
    }
    if (activeTabSchema) {
      void loadScopeAutocompleteObjects(
        selectedConnection.id,
        selectedConnection.engine,
        activeTabDatabase,
        activeTabSchema,
      );
    }
  }, [
    selectedConnection,
    selectedStatus,
    activeQueryTab,
    activeTabDatabase,
    activeTabSchema,
    loadDatabaseSchemas,
    loadScopeAutocompleteObjects,
  ]);

  const availableDatabases = useMemo(
    () => (selectedConnection ? (databasesByConnection[selectedConnection.id] ?? []) : []),
    [selectedConnection, databasesByConnection],
  );

  const schemaScopeKey = selectedConnection
    ? buildDatabaseScopeKey(selectedConnection.id, activeTabDatabase)
    : '';

  const availableSchemas = useMemo(() => {
    if (!selectedConnection) return [];
    const cached = schemaScopeKey ? schemasByScope[schemaScopeKey] : undefined;
    if (cached && cached.length > 0) return cached;
    const defaultConnDb =
      selectedConnection.database.trim() ||
      (selectedConnection.engine === 'postgresql' ? 'postgres' : '');
    if (
      activeExplorer &&
      (!activeTabDatabase ||
        !defaultConnDb ||
        activeTabDatabase.toLowerCase() === defaultConnDb.toLowerCase())
    ) {
      return activeExplorer.rootNodes
        .filter((node) => node.kind === 'schema')
        .map((node) => node.name);
    }
    return [];
  }, [selectedConnection, schemaScopeKey, schemasByScope, activeExplorer, activeTabDatabase]);

  const objectScopeKey = selectedConnection
    ? buildObjectScopeKey(
        selectedConnection.id,
        selectedConnection.engine === 'mysql' ? activeTabSchema : activeTabDatabase,
        activeTabSchema,
      )
    : '';

  const scopedObjects = useMemo(() => {
    if (!selectedConnection) return [];
    const primary = objectScopeKey ? (objectsByScope[objectScopeKey] ?? []) : [];
    const prefix = `${selectedConnection.id}::`;
    const merged: AutocompleteItem[] = [...primary];
    for (const [key, items] of Object.entries(objectsByScope)) {
      if (key === objectScopeKey || !key.startsWith(prefix)) continue;
      merged.push(...items);
    }
    return merged;
  }, [selectedConnection, objectScopeKey, objectsByScope]);

  const isLoadingDatabaseObjects = useMemo(() => {
    if (!selectedConnection) return false;
    const prefix = `${selectedConnection.id}::`;
    return Object.entries(loadingObjectsByScope).some(
      ([key, loading]) => key.startsWith(prefix) && loading,
    );
  }, [selectedConnection, loadingObjectsByScope]);

  const autocompleteItems = useMemo<AutocompleteItem[]>(
    () =>
      buildTabAutocompleteItems({
        connection: selectedConnection,
        activeTab: activeQueryTab,
        explorer: activeExplorer,
        availableDatabases,
        availableSchemas,
        scopedObjects,
      }),
    [
      selectedConnection,
      activeQueryTab,
      activeExplorer,
      availableDatabases,
      availableSchemas,
      scopedObjects,
    ],
  );

  return (
    <div className="south-shell">
      <TitleBar isDev={appInfo?.isDev ?? false} />

      <div className="south-workspace" ref={workspaceRef}>
        <ConnectionsSidebar
          connections={connections}
          statuses={statuses}
          selectedConnectionId={selectedConnectionId}
          searchQuery={searchQuery}
          appVersion={appInfo?.version ?? '1.0.0'}
          isCollapsed={isSidebarCollapsed}
          onCollapsedChange={setIsSidebarCollapsed}
          width={panelLayout.sidebarWidth}
          onSearchChange={setSearchQuery}
          onSelect={selectConnection}
          onNewConnection={openNewModal}
          onEdit={openEditModal}
          onDuplicate={handleDuplicate}
          onDelete={handleDelete}
          onConnect={handleConnect}
          onDisconnect={handleSidebarDisconnect}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenWhatsNew={() => setIsWhatsNewOpen(true)}
          onImportConnections={() => setIsImportModalOpen(true)}
        />
        {!isSidebarCollapsed && (
          <PanelResizer
            orientation="vertical"
            ariaLabel="Redimensionar menu lateral de conexões"
            onDragDelta={handleSidebarResizeDelta}
            onDoubleClickReset={handleSidebarResizeReset}
          />
        )}

        <main className={`south-main ${selectedConnection && selectedStatus === 'connected' ? 'south-main-explorer' : ''}`}>
          {selectedConnection && selectedStatus === 'connected' && activeExplorer ? (
            <div className="south-connected-workspace">
              <header className="south-session-bar">
                <div className="south-session-meta">
                  <span className="south-status-dot south-status-connected" />
                  <strong>{selectedConnection.name}</strong>
                  {renderGroupBadge('session')}
                  {selectedEnvBadge && (
                    <Tooltip
                      content={`Ambiente: ${selectedEnvBadge.fullLabel}`}
                      placement="bottom"
                    >
                      <span className={selectedEnvBadge.className} tabIndex={0}>
                        {selectedEnvBadge.shortLabel}
                      </span>
                    </Tooltip>
                  )}
                  <span className="south-detail-subtitle">
                    {ENGINE_NAMES[selectedConnection.engine]} •{' '}
                    {selectedConnection.database || 'Padrão do servidor'}
                  </span>
                </div>

                <div className="south-detail-actions">
                  <div className="south-view-switch" role="group" aria-label="Alternar área de trabalho">
                    <button
                      type="button"
                      className={`south-btn south-btn-compact ${rightViewMode === 'sql' ? 'south-btn-primary' : ''}`}
                      onClick={() => {
                        ensureTabForConnection(selectedConnection.id);
                        setRightViewMode('sql');
                      }}
                    >
                      <Code2 size={13} />
                      <span>Editor SQL</span>
                    </button>
                    <button
                      type="button"
                      className={`south-btn south-btn-compact ${rightViewMode === 'inspector' ? 'south-btn-primary' : ''}`}
                      onClick={() => setRightViewMode('inspector')}
                    >
                      <FileCode2 size={13} />
                      <span>Inspetor</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    className="south-btn south-btn-compact"
                    onClick={() => {
                      openNewTab(selectedConnection.id);
                      setRightViewMode('sql');
                    }}
                  >
                    <Plus size={13} />
                    <span>Nova Consulta</span>
                  </button>

                  <button
                    type="button"
                    className="south-btn south-btn-compact"
                    onClick={() => openEditModal(selectedConnection)}
                  >
                    <Pencil size={13} />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    className={`south-btn south-btn-compact ${confirmDisconnectId === selectedConnection.id ? 'south-btn-danger' : ''}`}
                    onClick={() => requestDisconnect(selectedConnection.id)}
                  >
                    <PlugZap size={13} />
                    <span>
                      {confirmDisconnectId === selectedConnection.id
                        ? 'Confirmar Desconexão'
                        : 'Desconectar'}
                    </span>
                  </button>

                  <Tooltip
                    content={
                      isExplorerCollapsed
                        ? 'Exibir explorador de objetos (Ctrl+Shift+O)'
                        : 'Ocultar explorador de objetos (Ctrl+Shift+O)'
                    }
                    placement="bottom"
                  >
                    <button
                      type="button"
                      className="south-icon-btn south-icon-btn-sm"
                      onClick={toggleExplorerCollapsed}
                      aria-label={
                        isExplorerCollapsed
                          ? 'Exibir explorador de objetos'
                          : 'Ocultar explorador de objetos'
                      }
                      aria-pressed={!isExplorerCollapsed}
                    >
                      {isExplorerCollapsed ? (
                        <PanelRightOpen size={14} />
                      ) : (
                        <PanelRightClose size={14} />
                      )}
                    </button>
                  </Tooltip>
                </div>
              </header>

              {selectedConnection.environment === 'production' &&
                settings.security.showProductionBanner && (
                <div className="south-prod-banner">
                  <AlertTriangle size={15} />
                  <span>
                    Conexão marcada como <strong>Produção</strong>. Tenha atenção redobrada ao
                    executar alterações de dados ou estrutura.
                  </span>
                </div>
              )}

              <div className="south-explorer-body">
                {rightViewMode === 'sql' ? (
                  <div
                    className={`south-sql-workspace is-layout-${effectiveWorkspaceLayout.mode} ${
                      panelLayout.resultsCollapsed ? 'is-results-collapsed' : ''
                    }`}
                    ref={handleSqlWorkspaceRef}
                    style={{
                      ['--south-editor-ratio' as string]: `${Math.round(activeEditorRatio * 1000) / 10}%`,
                      ['--south-results-ratio' as string]: `${Math.round((1 - activeEditorRatio) * 1000) / 10}%`,
                    }}
                  >
                    <SqlEditorPane
                      tabs={connectionTabs}
                      activeTab={activeQueryTab}
                      connectionId={selectedConnection.id}
                      connectionEngine={selectedConnection.engine}
                      defaultDatabase={selectedConnection.database}
                      availableDatabases={availableDatabases}
                      availableSchemas={availableSchemas}
                      isLoadingDatabases={
                        loadingDatabasesByConnection[selectedConnection.id] ?? false
                      }
                      isLoadingSchemas={
                        schemaScopeKey ? (loadingSchemasByScope[schemaScopeKey] ?? false) : false
                      }
                      databaseListError={databaseListErrorByConnection[selectedConnection.id] ?? null}
                      connectionEnvironment={selectedConnection.environment}
                      connectionPolicyOverride={selectedConnection.destructivePolicy}
                      connectionName={selectedConnection.name}
                      autocompleteItems={autocompleteItems}
                      columnsByTableKey={columnsByTableKey}
                      loadingColumnsByTableKey={loadingColumnsByTableKey}
                      columnLoadRetryAfterByTableKey={columnLoadRetryAfterByTableKey}
                      isLoadingDatabaseObjects={isLoadingDatabaseObjects}
                      onRequestDatabaseObjects={(dbName) => {
                        if (selectedConnection.engine === 'postgresql') {
                          void loadDatabaseSchemas(selectedConnection.id, dbName);
                          void loadScopeAutocompleteObjects(
                            selectedConnection.id,
                            selectedConnection.engine,
                            dbName,
                            'public',
                          );
                        } else if (selectedConnection.engine === 'mysql') {
                          void loadScopeAutocompleteObjects(
                            selectedConnection.id,
                            selectedConnection.engine,
                            dbName,
                            dbName,
                          );
                        } else {
                          void loadScopeAutocompleteObjects(
                            selectedConnection.id,
                            selectedConnection.engine,
                            dbName,
                            'dbo',
                          );
                        }
                      }}
                      onRequestTableColumns={(tables) => {
                        void Promise.all(
                          tables.map((t) =>
                            loadTableColumnsForAutocomplete({
                              connectionId: selectedConnection.id,
                              engine: selectedConnection.engine,
                              database: t.database || activeTabDatabase,
                              schema: t.schema || activeTabSchema,
                              table: t.table,
                            }),
                          ),
                        );
                      }}
                      formatterStyle={settings.editor.formatterStyle}
                      onSelectTab={setActiveTab}
                      onNewTab={() => openNewTab(selectedConnection.id)}
                      onCloseTab={requestCloseTab}
                      onSqlChange={updateTabSql}
                      canUndo={canUndoSqlHistory(
                        activeQueryTab ? historyByTabId[activeQueryTab.id] : undefined,
                      )}
                      canRedo={canRedoSqlHistory(
                        activeQueryTab ? historyByTabId[activeQueryTab.id] : undefined,
                      )}
                      undoTooltip={getUndoTooltip(
                        activeQueryTab ? historyByTabId[activeQueryTab.id] : undefined,
                      )}
                      redoTooltip={getRedoTooltip(
                        activeQueryTab ? historyByTabId[activeQueryTab.id] : undefined,
                      )}
                      onUndo={undoTabSql}
                      onRedo={redoTabSql}
                      onMaxRowsChange={setTabMaxRows}
                      onDatabaseContextChange={(tabId, context) => {
                        const target = useQueryTabsStore
                          .getState()
                          .tabs.find((t) => t.id === tabId);
                        const dbChanged =
                          Object.prototype.hasOwnProperty.call(context, 'database') &&
                          (context.database?.trim() || undefined) !== target?.database;
                        const schemaChanged =
                          Object.prototype.hasOwnProperty.call(context, 'schema') &&
                          (context.schema?.trim() || undefined) !== target?.schema;
                        if (dbChanged || schemaChanged) {
                          guardPendingGridEdits(tabId, 'change-database', () => {
                            setTabDatabaseContext(tabId, context);
                          });
                        } else {
                          setTabDatabaseContext(tabId, context);
                        }
                      }}
                      onRefreshDatabases={() => {
                        void loadConnectionDatabases(selectedConnection.id, true);
                      }}
                      onRefreshSchemas={() => {
                        void loadDatabaseSchemas(selectedConnection.id, activeTabDatabase, true);
                      }}
                      onOpenDatabaseSelector={() => {
                        void loadConnectionDatabases(selectedConnection.id);
                        if (selectedConnection.engine === 'postgresql') {
                          void loadDatabaseSchemas(selectedConnection.id, activeTabDatabase);
                        }
                      }}
                      onFormat={formatTabSql}
                      onFormatterStyleChange={(formatterStyle) => updateEditor({ formatterStyle })}
                      onExecute={(tabId, opts) => {
                        guardPendingGridEdits(tabId, 're-execute', () => {
                          if (panelLayout.resultsCollapsed) {
                            handleExpandResults();
                          }
                          void executeTabQuery(tabId, opts);
                        });
                      }}
                      onExecuteScript={(tabId, opts) => {
                        guardPendingGridEdits(tabId, 're-execute', () => {
                          if (panelLayout.resultsCollapsed) {
                            handleExpandResults();
                          }
                          void executeTabScript(tabId, opts);
                        });
                      }}
                      jumpToTarget={editorJumpTarget}
                      onEstimateAffectedRows={(tabId) => {
                        void estimateAffectedRows(tabId);
                      }}
                      onCancel={(tabId) => {
                        void cancelTabQuery(tabId);
                      }}
                      onDismissConfirmation={dismissConfirmation}
                      onTransactionModeChange={requestTransactionModeChange}
                      onIsolationLevelChange={(tabId, level: TransactionIsolationLevel) => {
                        void setTabIsolationLevel(tabId, level);
                      }}
                      onCommitTransaction={(tabId) => {
                        void commitTabTransaction(tabId);
                      }}
                      onRollbackTransaction={(tabId) => {
                        void rollbackTabTransaction(tabId);
                      }}
                      onClearTransactionLog={clearTabTransactionLog}
                      highlightTxActions={
                        activeQueryTab ? highlightedTxTabId === activeQueryTab.id : false
                      }
                      onEditorFontSizeZoom={handleEditorFontSizeZoom}
                      autoRefreshState={
                        activeQueryTab ? (autoRefreshByTabId[activeQueryTab.id] ?? null) : null
                      }
                      onStartAutoRefresh={(tabId, opts) => startTabAutoRefresh(tabId, opts)}
                      onPauseAutoRefresh={(tabId) => pauseTabAutoRefresh(tabId, 'manual')}
                      onResumeAutoRefresh={(tabId) => resumeTabAutoRefresh(tabId)}
                      onStopAutoRefresh={(tabId) => stopTabAutoRefresh(tabId)}
                      onChangeAutoRefreshInterval={setTabAutoRefreshInterval}
                    />

                    {panelLayout.resultsCollapsed ? (
                      <div className="south-results-collapsed-bar">
                        <div className="south-results-collapsed-meta">
                          <Tooltip content="Exibir grade de resultados novamente" placement="top">
                            <button
                              type="button"
                              className="south-btn south-btn-compact"
                              onClick={handleToggleCollapseResults}
                            >
                              {effectiveWorkspaceLayout.mode === 'horizontal' ? (
                                <PanelLeftOpen size={12} />
                              ) : effectiveWorkspaceLayout.mode === 'horizontal-reversed' ? (
                                <PanelRightOpen size={12} />
                              ) : (
                                <PanelBottomOpen size={12} />
                              )}
                              <span>Exibir resultados</span>
                            </button>
                          </Tooltip>
                          {hasTabPendingTransaction(activeQueryTab) && (
                            <span className="south-badge south-badge-warning">
                              <AlertTriangle size={11} />
                              <span>Transação pendente</span>
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <>
                        <PanelResizer
                          orientation={
                            effectiveOrientation === 'horizontal' ? 'vertical' : 'horizontal'
                          }
                          ariaLabel="Redimensionar editor SQL e grade de resultados"
                          onDragDelta={handleSqlSplitDelta}
                          onDoubleClickReset={handleSqlSplitReset}
                        />

                        <ResultsGrid
                          tabId={activeQueryTab?.id}
                          result={activeQueryTab?.result ?? null}
                          isRunning={activeQueryTab?.isRunning ?? false}
                          error={activeQueryTab?.error ?? null}
                          scriptExecution={activeQueryTab?.scriptExecution ?? null}
                          isDev={appInfo?.isDev ?? false}
                          engine={selectedConnection.engine}
                          connectionEnvironment={selectedConnection.environment}
                          connectionPolicyOverride={selectedConnection.destructivePolicy}
                          connectionName={selectedConnection.name}
                          transactionMode={activeQueryTab?.transaction.mode ?? 'auto'}
                          inTransaction={activeQueryTab?.transaction.inTransaction ?? false}
                          gridStaging={
                            activeQueryTab
                              ? (gridStagingByTabId[activeQueryTab.id] ?? null)
                              : null
                          }
                          resultsDiff={
                            activeQueryTab
                              ? (resultsDiffByTabId[activeQueryTab.id] ?? null)
                              : null
                          }
                          autoRefreshIntervalSeconds={
                            activeQueryTab
                              ? (autoRefreshByTabId[activeQueryTab.id]?.intervalSeconds ?? null)
                              : null
                          }
                          hasPendingTransaction={hasTabPendingTransaction(activeQueryTab)}
                          activePreset={activeLayoutPreset}
                          isMaximized={panelLayout.resultsMaximized}
                          workspaceLayoutMode={currentPreferredLayout}
                          effectiveLayoutMode={effectiveWorkspaceLayout.mode}
                          isAutoStacked={effectiveWorkspaceLayout.isAutoStacked}
                          onClearResults={activeQueryTab ? handleClearActiveTabResults : undefined}
                          onCollapseResults={handleCollapseResults}
                          onApplyPreset={handleApplyLayoutPreset}
                          onToggleMaximize={handleToggleMaximizeResults}
                          onToggleOrientation={handleToggleWorkspaceOrientation}
                          onInvertHorizontalSides={handleInvertHorizontalSides}
                          onSelectScriptStep={handleSelectScriptStep}
                          onJumpToScriptStep={handleJumpToScriptStep}
                          onResumeScriptFromStep={handleResumeScriptFromStep}
                          onCommitDryRun={handleCommitDryRun}
                          onRollbackDryRun={handleRollbackDryRun}
                          onStageCellEdit={activeQueryTab ? handleStageGridCellEdit : undefined}
                          onRevertCellEdit={activeQueryTab ? handleRevertGridCellEdit : undefined}
                          onInsertRow={activeQueryTab ? handleInsertGridRow : undefined}
                          onDuplicateRow={activeQueryTab ? handleDuplicateGridRow : undefined}
                          onStageInsertedRowCellEdit={
                            activeQueryTab ? handleStageInsertedRowCellEdit : undefined
                          }
                          onRevertInsertedRow={activeQueryTab ? handleRevertInsertedRow : undefined}
                          onToggleDeleteRow={activeQueryTab ? handleToggleDeleteGridRow : undefined}
                          onMarkRowsForDelete={activeQueryTab ? handleMarkGridRowsForDelete : undefined}
                          onUnmarkRowsForDelete={
                            activeQueryTab ? handleUnmarkGridRowsForDelete : undefined
                          }
                          onDiscardGridEdits={activeQueryTab ? handleDiscardGridEdits : undefined}
                          onClearGridStagingFeedback={
                            activeQueryTab ? handleClearGridStagingFeedback : undefined
                          }
                          onSaveGridEdits={activeQueryTab ? handleSaveGridEdits : undefined}
                          onOpenResultsDiff={
                            activeQueryTab ? () => setIsResultsDiffOpen(true) : undefined
                          }
                          comparableTabsCount={diffTabOptions.length}
                        />
                      </>
                    )}
                  </div>
                ) : (
                  <ObjectInspector
                    details={activeExplorer.selectedDetails}
                    isLoading={activeExplorer.isLoadingDetails}
                    error={activeExplorer.detailsError}
                    onQueryObject={handleQueryObject}
                  />
                )}

                {!isExplorerCollapsed && (
                  <PanelResizer
                    orientation="vertical"
                    ariaLabel="Redimensionar explorador de objetos"
                    onDragDelta={handleExplorerResizeDelta}
                    onDoubleClickReset={handleExplorerResizeReset}
                  />
                )}

                <ObjectExplorer
                  explorer={activeExplorer}
                  isCollapsed={isExplorerCollapsed}
                  width={panelLayout.explorerWidth}
                  onRefresh={handleRefreshExplorer}
                  onSearchChange={handleExplorerSearch}
                  onToggleNode={handleToggleNode}
                  onSelectObject={handleSelectObject}
                  onToggleCollapse={toggleExplorerCollapsed}
                />
              </div>
            </div>
          ) : selectedConnection ? (
            <section className="south-welcome-card">
              <div className="south-detail-header">
                <div className="south-detail-title">
                  <span className="south-brand-icon" aria-hidden="true">
                    <Database size={16} />
                  </span>
                  <div className="south-detail-title-content">
                    <div className="south-detail-heading-row">
                      <h1>{selectedConnection.name}</h1>
                      {renderGroupBadge('detail')}
                      {selectedEnvBadge && (
                        <Tooltip
                          content={`Ambiente: ${selectedEnvBadge.fullLabel}`}
                          placement="top"
                        >
                          <span className={selectedEnvBadge.className} tabIndex={0}>
                            {selectedEnvBadge.shortLabel}
                          </span>
                        </Tooltip>
                      )}
                    </div>
                    <span className="south-detail-subtitle">
                      {ENGINE_NAMES[selectedConnection.engine]}
                      {selectedEnvBadge ? ` • ${selectedEnvBadge.fullLabel}` : ''}
                    </span>
                  </div>
                </div>

                <div className="south-detail-actions">
                  <Tooltip
                    content="Testar conectividade sem abrir a sessão"
                    placement="top"
                  >
                    <button
                      type="button"
                      className="south-btn"
                      disabled={isQuickTesting || selectedStatus === 'connecting'}
                      onClick={() => void handleQuickTestConnection()}
                    >
                      {isQuickTesting ? (
                        <Loader2 size={14} className="south-spin" />
                      ) : (
                        <Activity size={14} />
                      )}
                      <span>{isQuickTesting ? 'Testando...' : 'Testar'}</span>
                    </button>
                  </Tooltip>

                  <button
                    type="button"
                    className="south-btn"
                    onClick={() => openEditModal(selectedConnection)}
                  >
                    <Pencil size={14} />
                    <span>Editar</span>
                  </button>

                  <button
                    type="button"
                    className="south-btn south-btn-primary"
                    disabled={selectedStatus === 'connecting'}
                    onClick={() => requestConnect(selectedConnection.id)}
                  >
                    <Plug size={14} />
                    <span>
                      {selectedStatus === 'connecting' ? 'Conectando...' : 'Conectar'}
                    </span>
                  </button>
                </div>
              </div>

              {selectedSiblingConnections.length > 0 && (
                <nav
                  className="south-sibling-strip"
                  aria-label="Conexões do mesmo grupo"
                >
                  <span className="south-sibling-strip-label">Mesmo grupo:</span>
                  <div className="south-sibling-pills">
                    {visibleSiblingStripConnections.map((item) => {
                      const itemStatus = statuses[item.id] ?? 'disconnected';
                      const itemEnv = getConnectionEnvironmentBadge(item.environment);
                      const isCurrent = item.id === selectedConnection.id;
                      return (
                        <Tooltip
                          key={item.id}
                          content={
                            isCurrent
                              ? `Conexão selecionada • ${itemEnv.fullLabel}`
                              : `Alternar para ${item.name} (${itemEnv.fullLabel})`
                          }
                          placement="top"
                        >
                          <button
                            type="button"
                            className={`south-sibling-pill ${isCurrent ? 'is-current' : ''}`}
                            aria-current={isCurrent ? 'true' : undefined}
                            onClick={() => handleSelectSiblingConnection(item.id)}
                          >
                            <span className={`south-status-dot south-status-${itemStatus}`} />
                            <span className="south-sibling-pill-name">{item.name}</span>
                            <span className={itemEnv.className}>{itemEnv.shortLabel}</span>
                          </button>
                        </Tooltip>
                      );
                    })}
                    {hiddenSiblingStripCount > 0 && (
                      <Tooltip
                        content={`Ver todas as ${selectedGroupConnections.length} conexões deste grupo`}
                        placement="top"
                      >
                        <button
                          type="button"
                          className="south-sibling-pill"
                          onClick={() => setSiblingMenuOpenAt('detail')}
                        >
                          <span>+{hiddenSiblingStripCount}</span>
                        </button>
                      </Tooltip>
                    )}
                  </div>
                </nav>
              )}

              {selectedConnection.environment === 'production' &&
                settings.security.showProductionBanner && (
                <div className="south-prod-banner">
                  <AlertTriangle size={16} />
                  <span>
                    Conexão marcada como <strong>Produção</strong>. Tenha atenção redobrada ao
                    executar alterações de dados ou estrutura.
                  </span>
                </div>
              )}

              {selectedError && (
                <div className="south-feedback south-feedback-error" role="alert">
                  <AlertTriangle size={16} />
                  <span>{selectedError}</span>
                </div>
              )}

              {quickTestFeedback && quickTestFeedback.connectionId === selectedConnection.id && (
                <div
                  className={`south-feedback ${
                    quickTestFeedback.kind === 'success'
                      ? 'south-feedback-success'
                      : 'south-feedback-error'
                  }`}
                  role={quickTestFeedback.kind === 'error' ? 'alert' : 'status'}
                >
                  {quickTestFeedback.kind === 'success' ? (
                    <CheckCircle2 size={16} />
                  ) : (
                    <XCircle size={16} />
                  )}
                  <span>{quickTestFeedback.message}</span>
                </div>
              )}

              <div className="south-detail-grid">
                {(['server', 'database', 'username'] as const).map((field) => {
                  const item = copyableMetadata?.[field];
                  if (!item) return null;
                  const isCopied = copiedDetailField === field;
                  if (item.copyValue === null) {
                    return (
                      <Tooltip key={field} content={item.tooltip} placement="top">
                        <div className="south-engine-item">
                          <span className="south-detail-card-head">
                            <span>{item.label}</span>
                          </span>
                          <strong className="south-detail-card-value">{item.displayValue}</strong>
                        </div>
                      </Tooltip>
                    );
                  }
                  return (
                    <Tooltip
                      key={field}
                      content={isCopied ? 'Copiado para a área de transferência' : item.tooltip}
                      placement="top"
                    >
                      <button
                        type="button"
                        className={`south-engine-item south-detail-copy-card ${isCopied ? 'is-copied' : ''}`}
                        aria-label={`Copiar ${item.label}: ${item.copyValue}`}
                        onClick={() => void handleCopyMetadataField(field)}
                      >
                        <span className="south-detail-card-head">
                          <span>{item.label}</span>
                          <span className="south-detail-copy-indicator" aria-hidden="true">
                            {isCopied ? (
                              <>
                                <Check size={11} />
                                <span>Copiado</span>
                              </>
                            ) : (
                              <Copy size={11} />
                            )}
                          </span>
                        </span>
                        <strong className="south-detail-card-value">{item.displayValue}</strong>
                      </button>
                    </Tooltip>
                  );
                })}
                <div className="south-engine-item">
                  <span>Segurança</span>
                  <strong className="south-security-summary">
                    {selectedConnection.ssl.enabled && <Shield size={13} />}
                    {selectedConnection.ssh.enabled && <Terminal size={13} />}
                    <span>
                      {selectedConnection.ssl.enabled ? 'SSL ativo' : 'Sem SSL'}
                      {' • '}
                      {selectedConnection.ssh.enabled ? 'Túnel SSH' : 'Conexão direta'}
                    </span>
                  </strong>
                </div>
              </div>

              <div className="south-status-callout">
                <strong>
                  Conexão salva no perfil local. Clique em Conectar para abrir a sessão.
                </strong>
                <p>
                  {selectedConnection.hasPassword
                    ? 'A senha está protegida no cofre seguro do sistema operacional.'
                    : 'Nenhuma senha salva para esta conexão.'}
                </p>
              </div>
            </section>
          ) : (
            <section className="south-welcome-card">
              <h1>Bem-vindo ao South</h1>
              <p>
                Gerencie suas conexões com segurança e rapidez. Escolha um dos motores abaixo ou
                crie sua primeira conexão para começar.
              </p>

              <div className="south-engine-grid">
                {MVP_ENGINES.map((engine) => (
                  <div key={engine.name} className="south-engine-item">
                    <strong>{engine.name}</strong>
                    <span>{engine.description}</span>
                  </div>
                ))}
              </div>

              <div className="south-welcome-actions">
                <button
                  type="button"
                  className="south-btn south-btn-primary"
                  onClick={openNewModal}
                >
                  <Plus size={15} />
                  <span>Criar Primeira Conexão</span>
                </button>
                <button
                  type="button"
                  className="south-btn"
                  onClick={() => setIsImportModalOpen(true)}
                >
                  <Upload size={15} />
                  <span>Importar conexões</span>
                </button>
              </div>
            </section>
          )}
        </main>
      </div>

      <footer className="south-statusbar">
        <span>
          South {appInfo ? `v${appInfo.version}` : 'v1.0.0'} — {connectedCount}{' '}
          {connectedCount === 1 ? 'conexão ativa' : 'conexões ativas'}
        </span>
        <div className="south-statusbar-right">
          {updateStatus?.state === 'available' && updateStatus.availableVersion && (
            <Tooltip
              content={`Nova versão ${updateStatus.availableVersion} disponível. Clique para ver detalhes.`}
              placement="top"
            >
              <button
                type="button"
                className="south-update-pill south-update-pill-info"
                onClick={() => setIsSettingsOpen(true)}
              >
                <ArrowUpCircle size={13} />
                <span>Nova versão v{updateStatus.availableVersion}</span>
              </button>
            </Tooltip>
          )}
          {updateStatus?.state === 'downloading' && (
            <Tooltip content="Baixando atualização do aplicativo em segundo plano" placement="top">
              <button
                type="button"
                className="south-update-pill south-update-pill-info"
                onClick={() => setIsSettingsOpen(true)}
              >
                <RefreshCw size={12} className="south-spin" />
                <span>
                  Baixando atualização
                  {updateStatus.progressPercent !== null
                    ? ` (${updateStatus.progressPercent}%)`
                    : '...'}
                </span>
              </button>
            </Tooltip>
          )}
          {updateStatus?.state === 'downloaded' && updateStatus.availableVersion && (
            <Tooltip
              content={
                updateStatus.installMode === 'manual-dmg'
                  ? 'Instalador salvo em Downloads. Clique para abrir e atualizar.'
                  : 'Atualização pronta. Clique para abrir e reiniciar o aplicativo.'
              }
              placement="top"
            >
              <button
                type="button"
                className="south-update-pill south-update-pill-ready"
                onClick={() => setIsSettingsOpen(true)}
              >
                <Download size={13} />
                <span>Atualização v{updateStatus.availableVersion} pronta</span>
              </button>
            </Tooltip>
          )}
          {appInfo?.secureStorageAvailable && (
            <span className="south-badge south-badge-success">
              <ShieldCheck size={13} />
              Cofre de credenciais ativo
            </span>
          )}
        </div>
      </footer>

      <ResultsDiffModal
        isOpen={isResultsDiffOpen}
        tabs={diffTabOptions}
        initialLeftTabId={activeQueryTab?.id ?? null}
        onClose={() => setIsResultsDiffOpen(false)}
      />

      <ConnectionModal
        isOpen={isModalOpen}
        editingConnection={editingConnection}
        onClose={closeModal}
        onSave={saveConnection}
        onTest={testConnection}
        onListDatabases={listDatabases}
        onOpenImport={() => setIsImportModalOpen(true)}
      />

      <ImportConnectionsModal
        isOpen={isImportModalOpen}
        existingConnections={connections}
        onClose={() => setIsImportModalOpen(false)}
        onImported={async () => {
          await loadConnections();
        }}
      />

      <WhatsNewModal
        isOpen={isWhatsNewOpen && !showSplash}
        onClose={() => setIsWhatsNewOpen(false)}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        appVersion={appInfo?.version ?? VERSAO_ATUAL}
        onClose={() => setIsSettingsOpen(false)}
        onClearMetadataCache={handleClearMetadataCache}
        updateStatus={updateStatus}
        onCheckForUpdates={handleCheckForUpdates}
        onDownloadUpdate={handleDownloadUpdate}
        onInstallUpdate={handleInstallUpdate}
        windowPreferences={windowPreferences}
        onUpdateWindowPreferences={(patch) => handleUpdateWindowPreferences(patch, false)}
        onOpenImportConnections={() => setIsImportModalOpen(true)}
      />

      {passwordPromptConn && (
        <div
          className="south-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwd-prompt-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closePasswordPrompt();
            }
          }}
        >
          <div className="south-modal south-pwd-prompt-modal">
            <div className="south-modal-header">
              <div className="south-pwd-prompt-header">
                <span className="south-pwd-prompt-icon" aria-hidden="true">
                  <KeyRound size={16} />
                </span>
                <div>
                  <h2 id="pwd-prompt-title">Informar senha para conectar</h2>
                  <p className="south-modal-subtitle">
                    {passwordPromptConn.name} • {passwordPromptConn.host}:{passwordPromptConn.port}
                    {passwordPromptConn.database ? ` / ${passwordPromptConn.database}` : ''}
                  </p>
                </div>
              </div>
              <Tooltip content="Cancelar (Esc)" placement="left">
                <button
                  type="button"
                  className="south-icon-btn"
                  onClick={closePasswordPrompt}
                  disabled={promptSubmitting}
                  aria-label="Fechar solicitação de senha"
                >
                  <X size={16} />
                </button>
              </Tooltip>
            </div>

            <form
              className="south-modal-body"
              onSubmit={(event) => {
                event.preventDefault();
                void handlePasswordPromptSubmit('with-password');
              }}
            >
              <label className="south-field">
                <span>Senha do usuário {passwordPromptConn.username || 'do banco'}</span>
                <div className="south-input-with-action">
                  <input
                    type={promptShowPassword ? 'text' : 'password'}
                    value={promptPassword}
                    onChange={(event) => {
                      setPromptPassword(event.target.value);
                      setPromptError(null);
                    }}
                    placeholder="Digite a senha para abrir a sessão"
                    autoFocus
                  />
                  <button
                    type="button"
                    className="south-input-eye-btn"
                    onClick={() => setPromptShowPassword((prev) => !prev)}
                    aria-label={promptShowPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {promptShowPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </label>

              <label className="south-checkbox-row">
                <input
                  type="checkbox"
                  checked={promptSaveInVault}
                  onChange={(event) => setPromptSaveInVault(event.target.checked)}
                />
                <Shield size={14} />
                <span>Salvar no cofre seguro</span>
              </label>

              {promptError && (
                <div className="south-feedback south-feedback-error" role="alert">
                  <XCircle size={15} />
                  <span>{promptError}</span>
                </div>
              )}

              <div className="south-modal-footer south-pwd-prompt-footer">
                <button
                  type="button"
                  className="south-btn south-btn-compact"
                  onClick={() => void handlePasswordPromptSubmit('without-password')}
                  disabled={promptSubmitting}
                >
                  Conectar sem senha
                </button>

                <div className="south-modal-footer-right">
                  <button
                    type="button"
                    className="south-btn"
                    onClick={closePasswordPrompt}
                    disabled={promptSubmitting}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="south-btn south-btn-primary"
                    disabled={promptSubmitting}
                  >
                    {promptSubmitting && <Loader2 size={14} className="south-spin" />}
                    <span>{promptSubmitting ? 'Conectando...' : 'Conectar'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <PendingTransactionModal
        dialog={pendingTxDialog}
        onCancel={() => {
          if (!pendingTxDialog?.isProcessing) {
            setPendingTxDialog(null);
          }
        }}
        onCommitAndProceed={() => {
          void resolvePendingTransactionDialog('commit');
        }}
        onRollbackAndProceed={() => {
          void resolvePendingTransactionDialog('rollback');
        }}
      />

      <GridPendingEditsModal
        dialog={pendingGridEditsDialog?.dialog ?? null}
        onCancel={() => setPendingGridEditsDialog(null)}
        onDiscardAndProceed={() => {
          const action = pendingGridEditsDialog?.onConfirmDiscard;
          setPendingGridEditsDialog(null);
          action?.();
        }}
      />

      {zoomToast && (
        <div
          key={zoomToast.key}
          className="south-zoom-toast"
          role="status"
          aria-live="polite"
        >
          {zoomToast.label}
        </div>
      )}

      {showSplash && (
        <SplashScreen
          ready={isAppReady}
          isDev={appInfo?.isDev ?? false}
          onComplete={() => setShowSplash(false)}
        />
      )}
    </div>
  );
}
