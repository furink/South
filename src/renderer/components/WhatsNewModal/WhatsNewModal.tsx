import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bug, Check, Megaphone, Sparkles, Wrench, X } from 'lucide-react';
import type { TipoItemRelease } from '../../../shared/releases';
import {
  countReleaseItemsByCategory,
  filterReleaseItems,
  resolveInitialReleaseVersion,
  writeLastSeenVersion,
  type FiltroCategoriaRelease,
} from '../../utils/whatsNewUtils';
import { Tooltip } from '../Tooltip';
import { RELEASES_DATA, VERSAO_ATUAL } from './releasesData';

interface WhatsNewModalProps {
  isOpen: boolean;
  initialVersion?: string;
  onClose: () => void;
}

const ITEM_TYPE_META: Record<
  TipoItemRelease,
  { label: string; className: string; Icon: typeof Sparkles }
> = {
  recurso: {
    label: 'Novo Recurso',
    className: 'is-recurso',
    Icon: Sparkles,
  },
  melhoria: {
    label: 'Melhoria',
    className: 'is-melhoria',
    Icon: Wrench,
  },
  correcao: {
    label: 'Correção',
    className: 'is-correcao',
    Icon: Bug,
  },
};

export function WhatsNewModal({
  isOpen,
  initialVersion,
  onClose,
}: WhatsNewModalProps) {
  const [selectedVersion, setSelectedVersion] = useState<string>(() =>
    resolveInitialReleaseVersion(RELEASES_DATA, initialVersion, VERSAO_ATUAL),
  );
  const [activeFilter, setActiveFilter] = useState<FiltroCategoriaRelease>('todos');

  useEffect(() => {
    if (!isOpen) return;
    setSelectedVersion(resolveInitialReleaseVersion(RELEASES_DATA, initialVersion, VERSAO_ATUAL));
    setActiveFilter('todos');
  }, [isOpen, initialVersion]);

  const handleDismiss = useCallback(() => {
    writeLastSeenVersion(VERSAO_ATUAL);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleDismiss();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleDismiss]);

  const currentRelease = useMemo(() => {
    return (
      RELEASES_DATA.find((rel) => rel.versao === selectedVersion) ?? RELEASES_DATA[0] ?? null
    );
  }, [selectedVersion]);

  const counts = useMemo(
    () => countReleaseItemsByCategory(currentRelease?.itens ?? []),
    [currentRelease],
  );

  const visibleItems = useMemo(
    () => filterReleaseItems(currentRelease?.itens ?? [], activeFilter),
    [currentRelease, activeFilter],
  );

  if (!isOpen || !currentRelease || typeof document === 'undefined') {
    return null;
  }

  const handleSelectVersion = (version: string) => {
    setSelectedVersion(version);
    setActiveFilter('todos');
  };

  return createPortal(
    <div
      className="south-modal-backdrop south-whats-new-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          handleDismiss();
        }
      }}
    >
      <div className="south-modal south-whats-new-modal">
        <div className="south-modal-header">
          <div className="south-whats-new-header-info">
            <span className="south-whats-new-header-icon" aria-hidden="true">
              <Megaphone size={18} />
            </span>
            <div>
              <h2 id="whats-new-modal-title">Novidades da Versão</h2>
              <p className="south-modal-subtitle">
                Acompanhe os novos recursos, melhorias e correções entregues no South.
              </p>
            </div>
          </div>

          <Tooltip content="Fechar novidades" placement="left">
            <button
              type="button"
              className="south-icon-btn"
              onClick={handleDismiss}
              aria-label="Fechar janela de novidades"
            >
              <X size={16} />
            </button>
          </Tooltip>
        </div>

        <div className="south-whats-new-versions" role="tablist" aria-label="Versões disponíveis">
          {RELEASES_DATA.map((rel) => {
            const isSelected = rel.versao === currentRelease.versao;
            const isCurrent = rel.versao === VERSAO_ATUAL;
            return (
              <button
                key={rel.versao}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`south-whats-new-version-tab ${isSelected ? 'is-active' : ''}`}
                onClick={() => handleSelectVersion(rel.versao)}
              >
                <span>v{rel.versao}</span>
                {isCurrent && <span className="south-whats-new-current-tag">Atual</span>}
              </button>
            );
          })}
        </div>

        <div className="south-modal-body south-whats-new-body">
          <section className="south-whats-new-highlight">
            <div className="south-whats-new-highlight-top">
              <strong>{currentRelease.titulo}</strong>
              <span className="south-whats-new-date">{currentRelease.data}</span>
            </div>
            <p>{currentRelease.destaque}</p>
          </section>

          <div className="south-whats-new-filters" role="group" aria-label="Filtrar novidades por categoria">
            <button
              type="button"
              className={`south-whats-new-filter-btn ${activeFilter === 'todos' ? 'is-active' : ''}`}
              onClick={() => setActiveFilter('todos')}
              aria-pressed={activeFilter === 'todos'}
            >
              <span>Todos</span>
              <span className="south-whats-new-filter-count">{counts.todos}</span>
            </button>

            <button
              type="button"
              className={`south-whats-new-filter-btn ${activeFilter === 'recurso' ? 'is-active' : ''}`}
              onClick={() => setActiveFilter('recurso')}
              aria-pressed={activeFilter === 'recurso'}
            >
              <span>Recursos</span>
              <span className="south-whats-new-filter-count">{counts.recurso}</span>
            </button>

            <button
              type="button"
              className={`south-whats-new-filter-btn ${activeFilter === 'melhoria' ? 'is-active' : ''}`}
              onClick={() => setActiveFilter('melhoria')}
              aria-pressed={activeFilter === 'melhoria'}
            >
              <span>Melhorias</span>
              <span className="south-whats-new-filter-count">{counts.melhoria}</span>
            </button>

            {counts.correcao > 0 && (
              <button
                type="button"
                className={`south-whats-new-filter-btn ${activeFilter === 'correcao' ? 'is-active' : ''}`}
                onClick={() => setActiveFilter('correcao')}
                aria-pressed={activeFilter === 'correcao'}
              >
                <span>Correções</span>
                <span className="south-whats-new-filter-count">{counts.correcao}</span>
              </button>
            )}
          </div>

          {visibleItems.length === 0 ? (
            <div className="south-whats-new-empty">
              Nenhum item nesta categoria para esta versão.
            </div>
          ) : (
            <div className="south-whats-new-list">
              {visibleItems.map((item, idx) => {
                const meta = ITEM_TYPE_META[item.tipo];
                const Icon = meta.Icon;
                return (
                  <article key={`${item.tipo}-${item.titulo}-${idx}`} className="south-whats-new-card">
                    <div className="south-whats-new-card-header">
                      <span className={`south-whats-new-badge ${meta.className}`}>
                        <Icon size={12} />
                        <span>{meta.label}</span>
                      </span>
                      <h3>{item.titulo}</h3>
                    </div>
                    <p className="south-whats-new-card-desc">{item.descricao}</p>
                    {item.detalhe && <p className="south-whats-new-card-detail">{item.detalhe}</p>}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <div className="south-modal-footer south-whats-new-footer">
          <span className="south-whats-new-installed">Versão instalada: v{VERSAO_ATUAL}</span>
          <div className="south-modal-footer-right">
            <button type="button" className="south-btn" onClick={handleDismiss}>
              Fechar
            </button>
            <button
              type="button"
              className="south-btn south-btn-primary"
              onClick={handleDismiss}
            >
              <Check size={14} />
              <span>Entendido</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
