import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  FileUp,
  FolderOpen,
  Info,
  Loader2,
  Radar,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { parseMultipleConnectionStrings } from '../../shared/connectionStringParser';
import type {
  ConnectionConfig,
  ImportCommitResult,
  ImportDuplicateResolution,
  ImportScanResult,
  ImportUnsupportedSummary,
} from '../../shared/database';
import type { ConnectionEnvironment, DatabaseEngine } from '../../shared/ipc';
import {
  applyBatchDuplicateResolution,
  buildImportCommitPayload,
  collectImportGroupOptions,
  formatUnsupportedEnginesSummary,
  mapParsedStringsToCandidates,
  prepareImportPreviewRows,
  type ImportPreviewRow,
} from '../utils/connectionImportUtils';
import { cleanErrorMessage } from '../utils/errorMessage';
import { SearchableSelect } from './SearchableSelect';
import { Tooltip } from './Tooltip';

type ImportMode = 'detect' | 'file' | 'paste';

interface ImportConnectionsModalProps {
  isOpen: boolean;
  existingConnections: ConnectionConfig[];
  onClose: () => void;
  onImported: () => Promise<void> | void;
}

const ENGINE_LABELS: Record<DatabaseEngine, string> = {
  postgresql: 'PostgreSQL',
  mysql: 'MySQL',
  mssql: 'SQL Server',
};

const ENVIRONMENT_OPTIONS: ReadonlyArray<{ value: ConnectionEnvironment; label: string }> = [
  { value: 'development', label: 'Desenvolvimento' },
  { value: 'staging', label: 'Homologação' },
  { value: 'production', label: 'Produção' },
];

const DUPLICATE_RESOLUTION_OPTIONS: ReadonlyArray<{
  value: ImportDuplicateResolution;
  label: string;
}> = [
  { value: 'skip', label: 'Ignorar' },
  { value: 'copy', label: 'Importar como cópia' },
  { value: 'update', label: 'Atualizar existente' },
];

interface FileWithOptionalPath extends File {
  path?: string;
}

function getBridge() {
  if (typeof window === 'undefined' || !window.southApi) {
    return null;
  }
  return window.southApi;
}

export function ImportConnectionsModal({
  isOpen,
  existingConnections,
  onClose,
  onImported,
}: ImportConnectionsModalProps) {
  const [mode, setMode] = useState<ImportMode>('detect');
  const [rows, setRows] = useState<ImportPreviewRow[]>([]);
  const [unsupported, setUnsupported] = useState<ImportUnsupportedSummary[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [scannedSources, setScannedSources] = useState<string[]>([]);
  const [pasteText, setPasteText] = useState('');
  const [pasteErrors, setPasteErrors] = useState<Array<{ line: number; message: string }>>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [isProbing, setIsProbing] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'error' | 'warning' | 'info';
    message: string;
  } | null>(null);
  const [commitResult, setCommitResult] = useState<ImportCommitResult | null>(null);
  const [batchResolution, setBatchResolution] = useState<ImportDuplicateResolution>('skip');
  const [batchUsername, setBatchUsername] = useState('');

  const masterCheckboxRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode('detect');
    setRows([]);
    setUnsupported([]);
    setWarnings([]);
    setScannedSources([]);
    setPasteText('');
    setPasteErrors([]);
    setIsScanning(false);
    setIsProbing(false);
    setIsCommitting(false);
    setIsDragging(false);
    setFeedback(null);
    setCommitResult(null);
    setBatchResolution('skip');
    setBatchUsername('');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isCommitting) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isCommitting, onClose]);

  const applyScanResult = useCallback(
    (result: ImportScanResult, emptyMessage: string) => {
      setCommitResult(null);
      setPasteErrors([]);
      setUnsupported(result.unsupported);
      setWarnings(result.warnings);
      setScannedSources(result.scannedSources);

      const prepared = prepareImportPreviewRows(result.candidates, existingConnections);
      setRows(prepared);

      if (prepared.length === 0) {
        setFeedback({ tone: 'info', message: emptyMessage });
      } else {
        const duplicateCount = prepared.filter((row) => row.isDuplicate).length;
        const suffix =
          duplicateCount > 0
            ? ` (${duplicateCount} ${duplicateCount === 1 ? 'já existe' : 'já existem'} no aplicativo).`
            : '.';
        setFeedback({
          tone: 'success',
          message: `${prepared.length} ${prepared.length === 1 ? 'conexão encontrada' : 'conexões encontradas'}${suffix}`,
        });
      }
    },
    [existingConnections],
  );

  const duplicateCount = useMemo(() => rows.filter((r) => r.isDuplicate).length, [rows]);
  const missingUsernameCount = useMemo(
    () => rows.filter((r) => !r.username.trim()).length,
    [rows],
  );
  const selectedRowsCount = useMemo(
    () => buildImportCommitPayload(rows).length,
    [rows],
  );
  const allChecked = rows.length > 0 && rows.every((r) => r.selected);
  const someChecked = rows.some((r) => r.selected) && !allChecked;

  useEffect(() => {
    if (masterCheckboxRef.current) {
      masterCheckboxRef.current.indeterminate = someChecked;
    }
  }, [someChecked]);

  const unsupportedSummary = useMemo(
    () => formatUnsupportedEnginesSummary(unsupported),
    [unsupported],
  );
  const groupOptions = useMemo(
    () => collectImportGroupOptions(existingConnections, rows),
    [existingConnections, rows],
  );

  const handleDetectLocal = async () => {
    const api = getBridge();
    if (!api) {
      setFeedback({
        tone: 'error',
        message: 'A busca automática está disponível apenas no aplicativo desktop.',
      });
      return;
    }

    setIsScanning(true);
    setFeedback(null);
    try {
      const result = await api.detectLocalConnections();
      applyScanResult(
        result,
        'Nenhuma conexão compatível foi encontrada automaticamente neste computador.',
      );
    } catch (error) {
      setFeedback({
        tone: 'error',
        message: cleanErrorMessage(
          error,
          'Não foi possível concluir a busca automática de conexões.',
        ),
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handlePickSource = async (pickMode: 'file' | 'directory') => {
    const api = getBridge();
    if (!api) {
      setFeedback({
        tone: 'error',
        message: 'A seleção de arquivos está disponível apenas no aplicativo desktop.',
      });
      return;
    }

    setIsScanning(true);
    setFeedback(null);
    try {
      const result = await api.pickImportSource({ mode: pickMode });
      if (!result) {
        return;
      }
      applyScanResult(
        result,
        'Nenhuma conexão compatível foi encontrada no local selecionado.',
      );
    } catch (error) {
      setFeedback({
        tone: 'error',
        message: cleanErrorMessage(
          error,
          'Não foi possível ler as conexões do local selecionado.',
        ),
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleDropFiles = async (fileList: FileList) => {
    const api = getBridge();
    if (!api) {
      setFeedback({
        tone: 'error',
        message: 'A leitura de arquivos está disponível apenas no aplicativo desktop.',
      });
      return;
    }

    const files = Array.from(fileList) as FileWithOptionalPath[];
    if (files.length === 0) return;

    setIsScanning(true);
    setFeedback(null);
    try {
      const nativePaths = files
        .map((file) => file.path)
        .filter((filePath): filePath is string => Boolean(filePath && filePath.trim()));

      if (nativePaths.length === files.length) {
        const result = await api.parseImportPaths(nativePaths);
        applyScanResult(
          result,
          'Nenhuma conexão compatível foi encontrada nos arquivos soltos.',
        );
        return;
      }

      const mergedCandidates = [];
      const mergedUnsupported: ImportUnsupportedSummary[] = [];
      const mergedWarnings: string[] = [];
      const mergedSources: string[] = [];

      for (const file of files) {
        const content = await file.text();
        const result = await api.parseImportContent({
          content,
          fileName: file.name,
        });
        mergedCandidates.push(...result.candidates);
        mergedUnsupported.push(...result.unsupported);
        mergedWarnings.push(...result.warnings);
        mergedSources.push(...result.scannedSources);
      }

      applyScanResult(
        {
          candidates: mergedCandidates,
          unsupported: mergedUnsupported,
          warnings: mergedWarnings,
          scannedSources: mergedSources,
        },
        'Nenhuma conexão compatível foi encontrada nos arquivos enviados.',
      );
    } catch (error) {
      setFeedback({
        tone: 'error',
        message: cleanErrorMessage(
          error,
          'Não foi possível analisar os arquivos arrastados.',
        ),
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleAnalyzePaste = () => {
    setCommitResult(null);
    setUnsupported([]);
    setWarnings([]);
    setScannedSources(['Texto colado']);

    const parsed = parseMultipleConnectionStrings(pasteText);
    setPasteErrors(parsed.errors);

    const candidates = mapParsedStringsToCandidates(parsed.items);
    const prepared = prepareImportPreviewRows(candidates, existingConnections);
    setRows(prepared);

    if (prepared.length === 0 && parsed.errors.length === 0) {
      setFeedback({
        tone: 'info',
        message: 'Cole ao menos uma cadeia de conexão antes de analisar.',
      });
    } else if (prepared.length === 0 && parsed.errors.length > 0) {
      setFeedback({
        tone: 'warning',
        message: 'Nenhuma conexão válida foi reconhecida no texto informado.',
      });
    } else if (parsed.errors.length > 0) {
      setFeedback({
        tone: 'warning',
        message: `${prepared.length} ${prepared.length === 1 ? 'conexão pronta' : 'conexões prontas'} para revisão e ${parsed.errors.length} ${parsed.errors.length === 1 ? 'linha com erro' : 'linhas com erro'}.`,
      });
    } else {
      setFeedback({
        tone: 'success',
        message: `${prepared.length} ${prepared.length === 1 ? 'conexão reconhecida' : 'conexões reconhecidas'} com sucesso.`,
      });
    }
  };

  const handleToggleAll = (checked: boolean) => {
    setRows((prev) =>
      prev.map((row) => {
        if (!checked) {
          return { ...row, selected: false };
        }
        if (row.isDuplicate && row.duplicateResolution === 'skip') {
          return { ...row, selected: true, duplicateResolution: 'copy' };
        }
        return { ...row, selected: true };
      }),
    );
  };

  const handleToggleRow = (candidateId: string, checked: boolean) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.candidateId !== candidateId) return row;
        if (checked && row.isDuplicate && row.duplicateResolution === 'skip') {
          return { ...row, selected: true, duplicateResolution: 'copy' };
        }
        return { ...row, selected: checked };
      }),
    );
  };

  const handleUpdateRowField = (
    candidateId: string,
    patch: Partial<Pick<ImportPreviewRow, 'name' | 'group' | 'username' | 'environment'>>,
  ) => {
    setRows((prev) =>
      prev.map((row) => (row.candidateId === candidateId ? { ...row, ...patch } : row)),
    );
  };

  const handleRowDuplicateResolution = (
    candidateId: string,
    resolution: ImportDuplicateResolution,
  ) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.candidateId !== candidateId) return row;
        return {
          ...row,
          duplicateResolution: resolution,
          selected: resolution !== 'skip',
        };
      }),
    );
  };

  const handleApplyBatchResolution = (resolution: ImportDuplicateResolution) => {
    setBatchResolution(resolution);
    setRows((prev) => applyBatchDuplicateResolution(prev, resolution));
  };

  const handleProbeTcp = async () => {
    const api = getBridge();
    if (!api || rows.length === 0) return;

    setIsProbing(true);
    setRows((prev) =>
      prev.map((row) => ({
        ...row,
        tcpStatus: 'checking',
        tcpLatencyMs: undefined,
        tcpMessage: undefined,
      })),
    );

    try {
      const targets = rows.map((row) => ({
        candidateId: row.candidateId,
        host: row.host,
        port: row.port,
      }));
      const results = await api.probeImportTcp(targets);
      const byId = new Map(results.map((res) => [res.candidateId, res]));

      setRows((prev) =>
        prev.map((row) => {
          const res = byId.get(row.candidateId);
          if (!res) {
            return { ...row, tcpStatus: 'idle' };
          }
          return {
            ...row,
            tcpStatus: res.reachable ? 'reachable' : 'unreachable',
            tcpLatencyMs: res.latencyMs,
            tcpMessage: res.message,
          };
        }),
      );
    } catch (error) {
      setRows((prev) => prev.map((row) => ({ ...row, tcpStatus: 'idle' })));
      setFeedback({
        tone: 'error',
        message: cleanErrorMessage(
          error,
          'Não foi possível verificar a disponibilidade dos servidores.',
        ),
      });
    } finally {
      setIsProbing(false);
    }
  };

  const handleApplyBatchUsername = () => {
    const clean = batchUsername.trim();
    if (!clean) return;
    setRows((prev) =>
      prev.map((row) => (row.username.trim() ? row : { ...row, username: clean })),
    );
    setBatchUsername('');
  };

  const handleCommit = async () => {
    const api = getBridge();
    if (!api) return;

    const items = buildImportCommitPayload(rows);
    if (items.length === 0) {
      setFeedback({
        tone: 'warning',
        message: 'Selecione ao menos uma conexão para concluir a importação.',
      });
      return;
    }

    const missingUserCount = items.filter((item) => !item.payload.username.trim()).length;
    if (missingUserCount > 0) {
      setFeedback({
        tone: 'warning',
        message:
          missingUserCount === 1
            ? 'Preencha o campo Usuário na conexão selecionada antes de importar.'
            : `Preencha o campo Usuário em ${missingUserCount} conexões selecionadas antes de importar.`,
      });
      return;
    }

    setIsCommitting(true);
    setFeedback(null);
    try {
      const result = await api.commitImportedConnections(items);
      setCommitResult(result);
      await onImported();

      const parts: string[] = [];
      if (result.importedCount > 0) {
        parts.push(
          `${result.importedCount} ${result.importedCount === 1 ? 'criada' : 'criadas'}`,
        );
      }
      if (result.updatedCount > 0) {
        parts.push(
          `${result.updatedCount} ${result.updatedCount === 1 ? 'atualizada' : 'atualizadas'}`,
        );
      }
      if (result.failed.length > 0) {
        parts.push(
          `${result.failed.length} com falha`,
        );
      }

      setFeedback({
        tone: result.failed.length > 0 ? 'warning' : 'success',
        message:
          parts.length > 0
            ? `Importação concluída: ${parts.join(', ')}. As senhas serão solicitadas ao conectar pela primeira vez.`
            : 'Nenhuma conexão foi alterada.',
      });
    } catch (error) {
      setFeedback({
        tone: 'error',
        message: cleanErrorMessage(
          error,
          'Não foi possível salvar as conexões selecionadas.',
        ),
      });
    } finally {
      setIsCommitting(false);
    }
  };

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="south-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isCommitting) {
          onClose();
        }
      }}
    >
      <div className="south-modal south-import-modal">
        <div className="south-modal-header">
          <div>
            <h2 id="import-modal-title">Importar Conexões</h2>
            <p className="south-modal-subtitle">
              Traga conexões de DBeaver, MySQL Workbench, pgAdmin, HeidiSQL, DataGrip, arquivos de ambiente ou texto colado.
              Nenhuma senha é copiada automaticamente.
            </p>
          </div>
          <Tooltip content="Fechar importação (Esc)" placement="left">
            <button
              type="button"
              className="south-icon-btn"
              onClick={onClose}
              disabled={isCommitting}
              aria-label="Fechar importação de conexões"
            >
              <X size={16} />
            </button>
          </Tooltip>
        </div>

        <div className="south-modal-body south-import-body">
          <div className="south-import-tabs" role="tablist" aria-label="Origem da importação">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'detect'}
              className={`south-import-tab ${mode === 'detect' ? 'is-active' : ''}`}
              onClick={() => setMode('detect')}
            >
              <Radar size={14} />
              <span>Detectar no computador</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'file'}
              className={`south-import-tab ${mode === 'file' ? 'is-active' : ''}`}
              onClick={() => setMode('file')}
            >
              <FileUp size={14} />
              <span>Arquivo ou pasta</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'paste'}
              className={`south-import-tab ${mode === 'paste' ? 'is-active' : ''}`}
              onClick={() => setMode('paste')}
            >
              <ClipboardPaste size={14} />
              <span>Colar string de conexão</span>
            </button>
          </div>

          {mode === 'detect' && (
            <div className="south-import-source-panel">
              <div className="south-import-source-copy">
                <strong>Busca automática local</strong>
                <p>
                  Procura conexões salvas em aplicativos instalados neste computador em modo
                  somente leitura. Seus arquivos originais nunca são alterados.
                </p>
              </div>
              <button
                type="button"
                className="south-btn south-btn-primary"
                onClick={() => void handleDetectLocal()}
                disabled={isScanning || isCommitting}
              >
                {isScanning ? (
                  <Loader2 size={14} className="south-spin" />
                ) : (
                  <Radar size={14} />
                )}
                <span>
                  {isScanning ? 'Buscando conexões...' : 'Buscar conexões neste computador'}
                </span>
              </button>
            </div>
          )}

          {mode === 'file' && (
            <div
              className={`south-import-dropzone ${isDragging ? 'is-dragging' : ''}`}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(event) => {
                event.preventDefault();
                setIsDragging(false);
              }}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragging(false);
                if (event.dataTransfer.files?.length) {
                  void handleDropFiles(event.dataTransfer.files);
                }
              }}
            >
              <Upload size={22} className="south-import-dropzone-icon" />
              <strong>Arraste um arquivo de conexões ou selecione abaixo</strong>
              <p>
                Aceita exportações de clientes de banco, arquivos de variáveis de ambiente e
                arquivos de composição de contêineres.
              </p>
              <div className="south-import-dropzone-actions">
                <button
                  type="button"
                  className="south-btn south-btn-primary south-btn-compact"
                  onClick={() => void handlePickSource('file')}
                  disabled={isScanning || isCommitting}
                >
                  <FileUp size={14} />
                  <span>Selecionar arquivo</span>
                </button>
                <button
                  type="button"
                  className="south-btn south-btn-compact"
                  onClick={() => void handlePickSource('directory')}
                  disabled={isScanning || isCommitting}
                >
                  <FolderOpen size={14} />
                  <span>Selecionar pasta</span>
                </button>
              </div>
            </div>
          )}

          {mode === 'paste' && (
            <div className="south-import-paste-panel">
              <label className="south-field">
                <span>Cole uma ou mais cadeias de conexão (uma por linha)</span>
                <textarea
                  className="south-import-textarea"
                  rows={4}
                  value={pasteText}
                  onChange={(event) => setPasteText(event.target.value)}
                  placeholder={
                    'Ex.: postgres://usuario@servidor:5432/meu_banco\nmysql://usuario@localhost:3306/vendas\nServer=servidor,1433;Database=erp;User Id=sa;'
                  }
                />
              </label>
              <div className="south-import-paste-actions">
                <span className="south-import-hint">
                  Linhas em branco e comentários iniciados com # são ignorados.
                </span>
                <button
                  type="button"
                  className="south-btn south-btn-primary south-btn-compact"
                  onClick={handleAnalyzePaste}
                  disabled={!pasteText.trim() || isCommitting}
                >
                  <ClipboardPaste size={14} />
                  <span>Analisar texto</span>
                </button>
              </div>
              {pasteErrors.length > 0 && (
                <div className="south-import-warnings" role="alert">
                  <strong>Linhas não reconhecidas:</strong>
                  <ul>
                    {pasteErrors.map((err) => (
                      <li key={`${err.line}-${err.message}`}>
                        Linha {err.line}: {err.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {feedback && (
            <div
              className={`south-feedback ${
                feedback.tone === 'success'
                  ? 'south-feedback-success'
                  : feedback.tone === 'error'
                    ? 'south-feedback-error'
                    : 'south-import-feedback-info'
              }`}
              role="status"
            >
              {feedback.tone === 'success' ? (
                <CheckCircle2 size={16} />
              ) : feedback.tone === 'error' ? (
                <XCircle size={16} />
              ) : feedback.tone === 'warning' ? (
                <AlertTriangle size={16} />
              ) : (
                <Info size={16} />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {commitResult && commitResult.failed.length > 0 && (
            <div className="south-import-warnings" role="alert">
              <strong>Algumas conexões não puderam ser salvas:</strong>
              <ul>
                {commitResult.failed.map((fail) => (
                  <li key={fail.candidateId}>
                    <strong>{fail.name}:</strong> {fail.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(unsupportedSummary || warnings.length > 0) && (
            <div className="south-import-notes">
              {unsupportedSummary && (
                <span className="south-import-note-pill">
                  <Info size={12} />
                  <span>{unsupportedSummary}</span>
                </span>
              )}
              {warnings.map((warning, idx) => (
                <span key={idx} className="south-import-note-pill is-warning">
                  <AlertTriangle size={12} />
                  <span>{warning}</span>
                </span>
              ))}
            </div>
          )}

          {rows.length > 0 && (
            <div className="south-import-preview">
              <div className="south-import-preview-toolbar">
                <div className="south-import-preview-meta">
                  <label className="south-import-check-label">
                    <input
                      ref={masterCheckboxRef}
                      type="checkbox"
                      checked={allChecked}
                      onChange={(event) => handleToggleAll(event.target.checked)}
                      aria-label="Selecionar todas as conexões"
                    />
                    <span>
                      Selecionar todas ({rows.filter((r) => r.selected).length}/{rows.length})
                    </span>
                  </label>
                  {scannedSources.length > 0 && (
                    <span className="south-import-hint">
                      Origem: {scannedSources.slice(0, 2).join(', ')}
                      {scannedSources.length > 2 ? ` +${scannedSources.length - 2}` : ''}
                    </span>
                  )}
                </div>

                <div className="south-import-preview-actions">
                  {missingUsernameCount >= 2 && (
                    <div className="south-import-batch-user">
                      <input
                        type="text"
                        className="south-import-inline-input"
                        value={batchUsername}
                        placeholder="Preencher usuário vazio"
                        onChange={(event) => setBatchUsername(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            handleApplyBatchUsername();
                          }
                        }}
                        aria-label="Preencher usuário em todas as conexões sem usuário"
                      />
                      <button
                        type="button"
                        className="south-btn south-btn-compact"
                        onClick={handleApplyBatchUsername}
                        disabled={!batchUsername.trim() || isCommitting}
                      >
                        Aplicar
                      </button>
                    </div>
                  )}

                  {duplicateCount > 0 && (
                    <div className="south-import-batch-dup">
                      <span>Duplicadas ({duplicateCount}):</span>
                      <SearchableSelect<ImportDuplicateResolution>
                        variant="compact"
                        ariaLabel="Ação em lote para conexões duplicadas"
                        value={batchResolution}
                        options={DUPLICATE_RESOLUTION_OPTIONS}
                        onChange={handleApplyBatchResolution}
                        dropdownMinWidth={190}
                      />
                    </div>
                  )}

                  <Tooltip content="Testa apenas se o endereço e a porta respondem na rede" placement="top">
                    <button
                      type="button"
                      className="south-btn south-btn-compact"
                      onClick={() => void handleProbeTcp()}
                      disabled={isProbing || isCommitting}
                    >
                      {isProbing ? (
                        <Loader2 size={13} className="south-spin" />
                      ) : (
                        <Activity size={13} />
                      )}
                      <span>{isProbing ? 'Verificando...' : 'Verificar disponibilidade'}</span>
                    </button>
                  </Tooltip>
                </div>
              </div>

              <div className="south-import-table-wrap">
                <table className="south-import-table">
                  <thead>
                    <tr>
                      <th className="south-import-col-check" aria-label="Seleção" />
                      <th>Nome</th>
                      <th>Grupo</th>
                      <th>Usuário</th>
                      <th>Motor / Servidor</th>
                      <th>Ambiente</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr
                        key={row.candidateId}
                        className={`south-import-row ${row.isDuplicate ? 'is-duplicate' : ''} ${
                          row.selected ? 'is-selected' : ''
                        }`}
                      >
                        <td className="south-import-col-check">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(event) =>
                              handleToggleRow(row.candidateId, event.target.checked)
                            }
                            aria-label={`Selecionar conexão ${row.name}`}
                          />
                        </td>

                        <td>
                          <div className="south-import-name-cell">
                            <input
                              type="text"
                              className="south-import-inline-input"
                              value={row.name}
                              onChange={(event) =>
                                handleUpdateRowField(row.candidateId, { name: event.target.value })
                              }
                              aria-label={`Nome da conexão ${row.name}`}
                            />
                            <div className="south-import-subline">
                              <span className="south-import-source-badge">{row.sourceLabel}</span>
                              {row.isDuplicate && (
                                <Tooltip
                                  content={`Já existe uma conexão equivalente cadastrada: ${
                                    row.existingConnectionName ?? 'conexão existente'
                                  }`}
                                  placement="top"
                                >
                                  <span className="south-import-dup-badge">Duplicada</span>
                                </Tooltip>
                              )}
                            </div>
                          </div>
                        </td>

                        <td>
                          <SearchableSelect<string>
                            variant="compact"
                            ariaLabel={`Grupo da conexão ${row.name}`}
                            value={
                              groupOptions.find(
                                (opt) =>
                                  opt.value.toLowerCase() ===
                                  (row.group?.trim().toLowerCase() ?? ''),
                              )?.value ?? ''
                            }
                            options={groupOptions}
                            onChange={(group) =>
                              handleUpdateRowField(row.candidateId, { group })
                            }
                            dropdownMinWidth={185}
                          />
                        </td>

                        <td className="south-import-user-cell">
                          {row.selected && !row.username.trim() ? (
                            <Tooltip
                              content="Informe o usuário de acesso ao banco para importar esta conexão"
                              placement="top"
                            >
                              <input
                                type="text"
                                className="south-import-inline-input is-missing-required"
                                value={row.username}
                                placeholder="Usuário obrigatório"
                                onChange={(event) =>
                                  handleUpdateRowField(row.candidateId, {
                                    username: event.target.value,
                                  })
                                }
                                aria-label={`Usuário da conexão ${row.name}`}
                              />
                            </Tooltip>
                          ) : (
                            <input
                              type="text"
                              className="south-import-inline-input"
                              value={row.username}
                              placeholder="Usuário obrigatório"
                              onChange={(event) =>
                                handleUpdateRowField(row.candidateId, {
                                  username: event.target.value,
                                })
                              }
                              aria-label={`Usuário da conexão ${row.name}`}
                            />
                          )}
                        </td>

                        <td>
                          <div className="south-import-server-cell">
                            <span className="south-engine-pill">{ENGINE_LABELS[row.engine]}</span>
                            <span className="south-import-server-host">
                              {row.host}:{row.port}
                            </span>
                            {row.database && (
                              <span className="south-import-server-db">{row.database}</span>
                            )}
                          </div>
                        </td>

                        <td>
                          <SearchableSelect<ConnectionEnvironment>
                            variant="compact"
                            ariaLabel={`Ambiente da conexão ${row.name}`}
                            value={row.environment}
                            options={ENVIRONMENT_OPTIONS}
                            onChange={(environment) =>
                              handleUpdateRowField(row.candidateId, { environment })
                            }
                            dropdownMinWidth={165}
                          />
                        </td>

                        <td>
                          <div className="south-import-status-cell">
                            {row.isDuplicate && (
                              <SearchableSelect<ImportDuplicateResolution>
                                variant="compact"
                                ariaLabel={`Resolução de duplicidade para ${row.name}`}
                                value={row.duplicateResolution}
                                options={DUPLICATE_RESOLUTION_OPTIONS}
                                onChange={(resolution) =>
                                  handleRowDuplicateResolution(row.candidateId, resolution)
                                }
                                dropdownMinWidth={185}
                              />
                            )}

                            {row.tcpStatus === 'checking' && (
                              <span className="south-import-tcp-badge is-checking">
                                <Loader2 size={11} className="south-spin" />
                                <span>Testando...</span>
                              </span>
                            )}

                            {row.tcpStatus === 'reachable' && (
                              <Tooltip
                                content={row.tcpMessage || 'Servidor respondeu na rede.'}
                                placement="left"
                              >
                                <span className="south-import-tcp-badge is-reachable">
                                  <CheckCircle2 size={11} />
                                  <span>Acessível · {row.tcpLatencyMs ?? 0} ms</span>
                                </span>
                              </Tooltip>
                            )}

                            {row.tcpStatus === 'unreachable' && (
                              <Tooltip
                                content={
                                  row.tcpMessage ||
                                  'Não houve resposta na porta informada. Verifique rede ou VPN.'
                                }
                                placement="left"
                              >
                                <span className="south-import-tcp-badge is-unreachable">
                                  <AlertTriangle size={11} />
                                  <span>Inacessível ou requer VPN</span>
                                </span>
                              </Tooltip>
                            )}

                            {!row.isDuplicate &&
                              (!row.tcpStatus || row.tcpStatus === 'idle') && (
                                <span className="south-import-hint">Nova</span>
                              )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="south-modal-footer">
          <span className="south-import-hint">
            As senhas não são importadas por segurança e serão solicitadas ao conectar.
          </span>
          <div className="south-modal-footer-right">
            <button
              type="button"
              className="south-btn"
              onClick={onClose}
              disabled={isCommitting}
            >
              {commitResult ? 'Fechar' : 'Cancelar'}
            </button>
            <button
              type="button"
              className="south-btn south-btn-primary"
              onClick={() => void handleCommit()}
              disabled={selectedRowsCount === 0 || isCommitting}
            >
              {isCommitting && <Loader2 size={14} className="south-spin" />}
              <span>
                {isCommitting
                  ? 'Importando...'
                  : `Importar selecionadas (${selectedRowsCount})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
