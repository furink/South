import { memo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Columns3,
  Database,
  Eye,
  Folder,
  KeyRound,
  Layers,
  ListTree,
  Loader2,
  PanelRightClose,
  RefreshCw,
  Search,
  Table2,
  Zap,
} from 'lucide-react';
import type { DatabaseObjectNode } from '../../shared/database';
import {
  filterTreeNodes,
  isInspectableKind,
  type ConnectionExplorerState,
} from '../stores/useObjectExplorerStore';
import { Tooltip } from './Tooltip';

interface ObjectExplorerProps {
  explorer: ConnectionExplorerState;
  isCollapsed?: boolean;
  width?: number;
  onRefresh: () => void;
  onSearchChange: (query: string) => void;
  onToggleNode: (node: DatabaseObjectNode) => void;
  onSelectObject: (node: DatabaseObjectNode) => void;
  onToggleCollapse?: () => void;
}

function renderNodeIcon(node: DatabaseObjectNode) {
  switch (node.kind) {
    case 'database':
      return <Database size={14} className="south-tree-icon" />;
    case 'schema':
      return <Layers size={14} className="south-tree-icon south-tree-icon-schema" />;
    case 'folder':
      return <Folder size={14} className="south-tree-icon south-tree-icon-folder" />;
    case 'table':
      return <Table2 size={14} className="south-tree-icon south-tree-icon-table" />;
    case 'view':
      return <Eye size={14} className="south-tree-icon south-tree-icon-view" />;
    case 'column':
      return node.isPrimaryKey ? (
        <KeyRound size={13} className="south-tree-icon south-tree-icon-pk" />
      ) : (
        <Columns3 size={13} className="south-tree-icon" />
      );
    case 'index':
      return <ListTree size={13} className="south-tree-icon south-tree-icon-index" />;
    case 'trigger':
      return <Zap size={13} className="south-tree-icon south-tree-icon-trigger" />;
  }
}

interface TreeBranchProps {
  nodes: DatabaseObjectNode[];
  depth: number;
  explorer: ConnectionExplorerState;
  branchLimits: Record<string, number>;
  parentNodeId: string;
  onShowMore: (branchId: string) => void;
  onToggleNode: (node: DatabaseObjectNode) => void;
  onSelectObject: (node: DatabaseObjectNode) => void;
}

const DEFAULT_BRANCH_LIMIT = 200;

function TreeBranch({
  nodes,
  depth,
  explorer,
  branchLimits,
  parentNodeId,
  onShowMore,
  onToggleNode,
  onSelectObject,
}: TreeBranchProps) {
  const visibleNodes = filterTreeNodes(nodes, explorer.childrenByNodeId, explorer.searchQuery);
  const limit = branchLimits[parentNodeId] ?? DEFAULT_BRANCH_LIMIT;
  const renderedNodes = visibleNodes.slice(0, limit);
  const remainingCount = visibleNodes.length - renderedNodes.length;

  return (
    <>
      {renderedNodes.map((node) => {
        const isExpanded = explorer.expandedIds.includes(node.id);
        const isLoading = explorer.loadingIds.includes(node.id);
        const isSelected = explorer.selectedNodeId === node.id;
        const children = explorer.childrenByNodeId[node.id] ?? [];
        const hasLoadedChildren = Object.prototype.hasOwnProperty.call(
          explorer.childrenByNodeId,
          node.id,
        );
        const inspectable = isInspectableKind(node.kind);

        const handleRowClick = () => {
          if (inspectable) {
            onSelectObject(node);
          } else if (node.hasChildren) {
            onToggleNode(node);
          }
        };

        return (
          <div key={node.id}>
            <div
              className={`south-tree-row ${isSelected ? 'is-selected' : ''}`}
              style={{ paddingLeft: `${8 + depth * 14}px` }}
              onClick={handleRowClick}
              onDoubleClick={() => {
                if (node.hasChildren) {
                  onToggleNode(node);
                }
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleRowClick();
                } else if (e.key === 'ArrowRight' && node.hasChildren && !isExpanded) {
                  e.preventDefault();
                  onToggleNode(node);
                } else if (e.key === 'ArrowLeft' && node.hasChildren && isExpanded) {
                  e.preventDefault();
                  onToggleNode(node);
                }
              }}
            >
              {node.hasChildren ? (
                <button
                  type="button"
                  className="south-tree-toggle"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleNode(node);
                  }}
                  aria-label={isExpanded ? `Recolher ${node.name}` : `Expandir ${node.name}`}
                >
                  {isLoading ? (
                    <Loader2 size={12} className="south-spin" />
                  ) : isExpanded ? (
                    <ChevronDown size={13} />
                  ) : (
                    <ChevronRight size={13} />
                  )}
                </button>
              ) : (
                <span className="south-tree-toggle-spacer" aria-hidden="true" />
              )}

              {renderNodeIcon(node)}

              <Tooltip content={node.name}>
                <span className="south-tree-label">{node.name}</span>
              </Tooltip>

              {node.isPrimaryKey && <span className="south-tree-badge">PK</span>}
              {!node.isPrimaryKey && node.isForeignKey && (
                <span className="south-tree-badge south-tree-badge-fk">FK</span>
              )}
              {node.detail && (
                <Tooltip content={node.detail}>
                  <span className="south-tree-detail">{node.detail}</span>
                </Tooltip>
              )}
            </div>

            {isExpanded && hasLoadedChildren && (
              <div className="south-tree-children">
                {children.length === 0 ? (
                  <div
                    className="south-tree-empty-branch"
                    style={{ paddingLeft: `${26 + (depth + 1) * 14}px` }}
                  >
                    Nenhum item encontrado
                  </div>
                ) : (
                  <TreeBranch
                    nodes={children}
                    depth={depth + 1}
                    explorer={explorer}
                    branchLimits={branchLimits}
                    parentNodeId={node.id}
                    onShowMore={onShowMore}
                    onToggleNode={onToggleNode}
                    onSelectObject={onSelectObject}
                  />
                )}
              </div>
            )}
          </div>
        );
      })}
      {remainingCount > 0 && (
        <button
          type="button"
          className="south-tree-show-more"
          style={{ paddingLeft: `${26 + depth * 14}px` }}
          onClick={() => onShowMore(parentNodeId)}
        >
          Mostrar mais ({Math.min(remainingCount, DEFAULT_BRANCH_LIMIT)} de {remainingCount} restantes)
        </button>
      )}
    </>
  );
}

export const ObjectExplorer = memo(function ObjectExplorer({
  explorer,
  isCollapsed = false,
  width,
  onRefresh,
  onSearchChange,
  onToggleNode,
  onSelectObject,
  onToggleCollapse,
}: ObjectExplorerProps) {
  const [branchLimits, setBranchLimits] = useState<Record<string, number>>({});

  const handleShowMore = (branchId: string) => {
    setBranchLimits((prev) => ({
      ...prev,
      [branchId]: (prev[branchId] ?? DEFAULT_BRANCH_LIMIT) + DEFAULT_BRANCH_LIMIT,
    }));
  };

  const filteredRoots = filterTreeNodes(
    explorer.rootNodes,
    explorer.childrenByNodeId,
    explorer.searchQuery,
  );

  return (
    <section
      className={`south-explorer-panel ${isCollapsed ? 'is-collapsed' : ''}`}
      style={!isCollapsed && width ? { width: `${width}px` } : undefined}
      aria-label="Navegador de objetos do banco"
      aria-hidden={isCollapsed || undefined}
    >
      <div className="south-explorer-header">
        <span className="south-section-title">Objetos</span>
        <div className="south-explorer-header-actions">
          <Tooltip content="Atualizar objetos">
            <button
              type="button"
              className="south-icon-btn south-icon-btn-sm"
              onClick={onRefresh}
              disabled={explorer.isLoadingRoot}
              aria-label="Atualizar objetos"
            >
              <RefreshCw size={13} className={explorer.isLoadingRoot ? 'south-spin' : ''} />
            </button>
          </Tooltip>
          {onToggleCollapse && (
            <Tooltip content="Ocultar explorador de objetos (Ctrl+Shift+O)">
              <button
                type="button"
                className="south-icon-btn south-icon-btn-sm"
                onClick={onToggleCollapse}
                aria-label="Ocultar explorador de objetos"
              >
                <PanelRightClose size={13} />
              </button>
            </Tooltip>
          )}
        </div>
      </div>

      <div className="south-search-box">
        <Search size={13} className="south-search-icon" />
        <input
          type="search"
          value={explorer.searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Filtrar objetos carregados..."
          aria-label="Filtrar objetos"
        />
      </div>

      {explorer.error && (
        <div className="south-feedback south-feedback-error" role="alert">
          <span>{explorer.error}</span>
        </div>
      )}

      <div className="south-tree-scroll">
        {explorer.isLoadingRoot && explorer.rootNodes.length === 0 ? (
          <div className="south-tree-state">
            <Loader2 size={16} className="south-spin" />
            <span>Carregando estrutura do banco...</span>
          </div>
        ) : explorer.rootNodes.length === 0 ? (
          <div className="south-tree-state">
            <span>Nenhum schema ou objeto disponível nesta conexão.</span>
          </div>
        ) : filteredRoots.length === 0 ? (
          <div className="south-tree-state">
            <span>Nenhum objeto carregado corresponde ao filtro.</span>
          </div>
        ) : (
          <TreeBranch
            nodes={explorer.rootNodes}
            depth={0}
            explorer={explorer}
            branchLimits={branchLimits}
            parentNodeId="root"
            onShowMore={handleShowMore}
            onToggleNode={onToggleNode}
            onSelectObject={onSelectObject}
          />
        )}
      </div>
    </section>
  );
});
