import { memo, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Eye,
  KeyRound,
  ListTree,
  Loader2,
  Play,
  Table2,
  Zap,
} from 'lucide-react';
import type { InspectableObjectKind, ObjectDetailsResult } from '../../shared/database';
import { Tooltip } from './Tooltip';

type InspectorTab = 'columns' | 'indexes' | 'triggers' | 'ddl';

interface ObjectInspectorProps {
  details: ObjectDetailsResult | null;
  isLoading: boolean;
  error: string | null;
  onQueryObject?: (details: ObjectDetailsResult) => void;
}

const KIND_LABELS: Record<InspectableObjectKind, string> = {
  table: 'Tabela',
  view: 'View',
  index: 'Índice',
  trigger: 'Trigger',
};

function getObjectIcon(kind: InspectableObjectKind) {
  switch (kind) {
    case 'table':
      return <Table2 size={16} />;
    case 'view':
      return <Eye size={16} />;
    case 'index':
      return <ListTree size={16} />;
    case 'trigger':
      return <Zap size={16} />;
  }
}

export const ObjectInspector = memo(function ObjectInspector({
  details,
  isLoading,
  error,
  onQueryObject,
}: ObjectInspectorProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('columns');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!details) return;
    if (details.kind === 'index' || details.kind === 'trigger') {
      setActiveTab('ddl');
    } else {
      setActiveTab('columns');
    }
    setCopied(false);
  }, [details]);

  const handleCopyDdl = async () => {
    if (!details?.ddl) return;
    try {
      await navigator.clipboard.writeText(details.ddl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  if (isLoading) {
    return (
      <section className="south-inspector-panel">
        <div className="south-inspector-empty">
          <Loader2 size={20} className="south-spin" />
          <strong>Carregando metadados e DDL...</strong>
          <span>Consultando a estrutura do objeto selecionado no servidor.</span>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="south-inspector-panel">
        <div className="south-feedback south-feedback-error" role="alert">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      </section>
    );
  }

  if (!details) {
    return (
      <section className="south-inspector-panel">
        <div className="south-inspector-empty">
          <Table2 size={24} />
          <strong>Selecione um objeto na árvore</strong>
          <span>
            Expanda um schema ao lado para visualizar colunas, chaves, índices, triggers e gerar o
            DDL de tabelas ou views.
          </span>
        </div>
      </section>
    );
  }

  const showStructureTabs = details.kind === 'table' || details.kind === 'view';
  const showTableExtras = details.kind === 'table';

  return (
    <section className="south-inspector-panel" aria-label="Inspetor de objeto">
      <div className="south-inspector-header">
        <div className="south-inspector-title">
          <span className="south-brand-icon" aria-hidden="true">
            {getObjectIcon(details.kind)}
          </span>
          <div>
            <h2>
              {details.schema ? `${details.schema}.` : ''}
              {details.name}
            </h2>
            <span className="south-detail-subtitle">{KIND_LABELS[details.kind]}</span>
          </div>
        </div>

        <div className="south-detail-actions">
          {(details.kind === 'table' || details.kind === 'view') && onQueryObject && (
            <button
              type="button"
              className="south-btn south-btn-primary south-btn-compact"
              onClick={() => onQueryObject(details)}
            >
              <Play size={13} />
              <span>Consultar</span>
            </button>
          )}

          <button
            type="button"
            className="south-btn south-btn-compact"
            onClick={() => void handleCopyDdl()}
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            <span>{copied ? 'Copiado' : 'Copiar DDL'}</span>
          </button>
        </div>
      </div>

      <div className="south-inspector-tabs" role="tablist">
        {showStructureTabs && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'columns'}
            className={`south-tab-btn ${activeTab === 'columns' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('columns')}
          >
            Estrutura ({details.columns.length})
          </button>
        )}

        {showTableExtras && (
          <>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'indexes'}
              className={`south-tab-btn ${activeTab === 'indexes' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('indexes')}
            >
              Índices ({details.indexes.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'triggers'}
              className={`south-tab-btn ${activeTab === 'triggers' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('triggers')}
            >
              Triggers ({details.triggers.length})
            </button>
          </>
        )}

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ddl'}
          className={`south-tab-btn ${activeTab === 'ddl' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('ddl')}
        >
          <Code2 size={13} />
          <span>DDL</span>
        </button>
      </div>

      <div className="south-inspector-body">
        {activeTab === 'columns' && showStructureTabs && (
          <div className="south-meta-table-wrap">
            {details.columns.length === 0 ? (
              <p className="south-meta-empty">Nenhuma coluna encontrada.</p>
            ) : (
              <table className="south-meta-table">
                <thead>
                  <tr>
                    <th>Coluna</th>
                    <th>Tipo</th>
                    <th>Nulo</th>
                    <th>Padrão</th>
                    <th>Chaves</th>
                  </tr>
                </thead>
                <tbody>
                  {details.columns.map((col) => (
                    <tr key={col.name}>
                      <td className="south-mono">{col.name}</td>
                      <td className="south-mono">{col.dataType}</td>
                      <td>{col.nullable ? 'Sim' : 'Não'}</td>
                      <td className="south-mono">{col.defaultValue ?? '—'}</td>
                      <td>
                        <div className="south-key-badges">
                          {col.isPrimaryKey && (
                            <span className="south-tree-badge">
                              <KeyRound size={10} /> PK
                            </span>
                          )}
                          {col.isForeignKey && (
                            <Tooltip
                              content={
                                col.foreignKeyTarget
                                  ? `Referencia ${col.foreignKeyTarget}`
                                  : 'Chave estrangeira'
                              }
                            >
                              <span className="south-tree-badge south-tree-badge-fk">FK</span>
                            </Tooltip>
                          )}
                          {!col.isPrimaryKey && !col.isForeignKey && '—'}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'indexes' && showTableExtras && (
          <div className="south-meta-table-wrap">
            {details.indexes.length === 0 ? (
              <p className="south-meta-empty">Nenhum índice cadastrado nesta tabela.</p>
            ) : (
              <table className="south-meta-table">
                <thead>
                  <tr>
                    <th>Nome</th>
                    <th>Colunas</th>
                    <th>Tipo</th>
                  </tr>
                </thead>
                <tbody>
                  {details.indexes.map((idx) => (
                    <tr key={idx.name}>
                      <td className="south-mono">{idx.name}</td>
                      <td className="south-mono">{idx.columns.join(', ')}</td>
                      <td>
                        {idx.isPrimary ? (
                          <span className="south-tree-badge">Primário</span>
                        ) : idx.isUnique ? (
                          <span className="south-tree-badge south-tree-badge-fk">Único</span>
                        ) : (
                          'Comum'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'triggers' && showTableExtras && (
          <div className="south-meta-table-wrap">
            {details.triggers.length === 0 ? (
              <p className="south-meta-empty">Nenhuma trigger configurada nesta tabela.</p>
            ) : (
              <table className="south-meta-table">
                <thead>
                  <tr>
                    <th>Nome</th>
                    <th>Momento</th>
                    <th>Evento</th>
                  </tr>
                </thead>
                <tbody>
                  {details.triggers.map((tr) => (
                    <tr key={tr.name}>
                      <td className="south-mono">{tr.name}</td>
                      <td>{tr.timing}</td>
                      <td>{tr.event}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'ddl' && (
          <pre className="south-ddl-viewer">
            <code>{details.ddl}</code>
          </pre>
        )}
      </div>
    </section>
  );
});
