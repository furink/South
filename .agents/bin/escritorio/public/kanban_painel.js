// ═══════════════════════════════════════════════════════════════════════════
// Quadro Kanban Interativo — Modal de Recursos, Ideias e Correções
// Acionável via quadro na parede da Engenharia, botão na Topbar ou tecla K.
// ═══════════════════════════════════════════════════════════════════════════

(function (root) {
  const estado = {
    aberto: false,
    carregando: false,
    busca: '',
    dados: null,
    toast: '',
    toastTipo: 'ok',
    toastTimer: null
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function exibirToast(msg, tipo = 'ok') {
    estado.toast = msg;
    estado.toastTipo = tipo;
    clearTimeout(estado.toastTimer);
    renderizar();
    estado.toastTimer = setTimeout(() => {
      estado.toast = '';
      renderizar();
    }, 3200);
  }

  function filtrarLista(lista) {
    const q = estado.busca.trim().toLowerCase();
    if (!q) return lista;
    return lista.filter((item) =>
      `${item.id} ${item.titulo} ${item.status} ${item.branch || ''} ${item.recursoAfetado || ''}`
        .toLowerCase()
        .includes(q)
    );
  }

  function renderizarColuna(titulo, icone, corClasse, itens) {
    const filtrados = filtrarLista(itens || []);
    const cardsHtml = filtrados.length
      ? filtrados
          .map((item) => {
            const payloadAttr = esc(JSON.stringify({
              id: item.id,
              titulo: item.titulo,
              coluna: item.coluna,
              personaSugerida: item.personaSugerida || 'AGT-001'
            }));
            const tagEsforco = item.esforco
              ? `<span class="kanban-chip ${item.esforco === 'High' ? 'chip-high' : 'chip-low'}">${item.esforco === 'High' ? '🧠 Alto' : '⚡ Baixo'}</span>`
              : '';
            const tagSev = item.severidade
              ? `<span class="kanban-chip chip-sev">${esc(item.severidade)}</span>`
              : '';
            const tagStatus = `<span class="kanban-chip">${esc(item.statusEmoji || '')} ${esc(item.status || '')}</span>`;
            const extraBranch = item.branch
              ? `<button type="button" class="kanban-branch-link" data-kanban-open-pacote="${esc(item.branch)}" title="Abrir pacote ${esc(item.branch)} no Nexus PC">🌿 ${esc(item.branch)}</button>`
              : '';
            const extraRec = item.recursoAfetado
              ? `<div class="kanban-card-meta">🔗 ${esc(item.recursoAfetado)}</div>`
              : '';

            return `
              <article class="kanban-card">
                <div class="kanban-card-top">
                  <span class="kanban-card-id">${esc(item.id)}</span>
                  ${tagEsforco}${tagSev}
                </div>
                <div class="kanban-card-title">${esc(item.titulo)}</div>
                ${extraBranch}${extraRec}
                <div class="kanban-card-footer">
                  ${tagStatus}
                  <button type="button" class="kanban-inbox-btn" data-kanban-enqueue="${payloadAttr}" title="Enviar para o chat da IDE ou fila da Inbox">🚀 Enviar</button>
                </div>
              </article>
            `;
          })
          .join('')
      : `<div class="kanban-empty">Nenhum item encontrado</div>`;

    return `
      <div class="kanban-col ${corClasse}">
        <div class="kanban-col-head">
          <span>${icone} ${esc(titulo)}</span>
          <span class="kanban-col-count">${filtrados.length}</span>
        </div>
        <div class="kanban-col-body">${cardsHtml}</div>
      </div>
    `;
  }

  function renderizar() {
    const body = document.getElementById('kanbanBody');
    if (!body) return;

    if (estado.carregando && !estado.dados) {
      body.innerHTML = `<div class="kanban-loading">Carregando Quadro Kanban…</div>`;
      return;
    }

    const dados = estado.dados;
    if (!dados || !dados.habilitado) {
      body.innerHTML = `<div class="kanban-empty">Documentação do projeto não encontrada para montar o Quadro Kanban.</div>`;
      return;
    }

    const colunas = dados.colunas || {};
    const resumo = dados.resumo || {};
    const toastHtml = estado.toast
      ? `<div class="qa-toast ${estado.toastTipo === 'erro' ? 'erro' : ''}" role="status">${esc(estado.toast)}</div>`
      : '';

    body.innerHTML = `
      <div class="kanban-toolbar">
        <input
          id="kanbanSearchInput"
          type="search"
          class="ops-input kanban-search"
          placeholder="Buscar por código, título ou assunto…"
          value="${esc(estado.busca)}"
          aria-label="Filtrar itens do Quadro Kanban"
        />
        <div class="kanban-summary-pills">
          <span class="kanban-pill">💡 ${resumo.ideias ?? 0}</span>
          <span class="kanban-pill">🚧 ${resumo.emDesenvolvimento ?? 0}</span>
          <span class="kanban-pill">🧪 ${resumo.emTestes ?? 0}</span>
          <span class="kanban-pill">🐛 ${resumo.correcoes ?? 0}</span>
        </div>
        <button id="btnKanbanRefresh" type="button" class="pc-mini-btn" title="Atualizar agora">↻ Atualizar</button>
      </div>
      ${toastHtml}
      <div class="kanban-grid">
        ${renderizarColuna('Ideias', '💡', 'col-ideias', colunas.ideias)}
        ${renderizarColuna('Em Desenvolvimento', '🚧', 'col-dev', colunas.em_desenvolvimento)}
        ${renderizarColuna('Em Testes', '🧪', 'col-testes', colunas.em_testes)}
        ${renderizarColuna('Correções', '🐛', 'col-bugs', colunas.correcoes)}
      </div>
    `;

    const searchInput = document.getElementById('kanbanSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        const pos = e.target.selectionStart;
        estado.busca = e.target.value;
        renderizar();
        const novoInput = document.getElementById('kanbanSearchInput');
        if (novoInput) {
          novoInput.focus();
          try { novoInput.setSelectionRange(pos, pos); } catch {}
        }
      });
    }

    document.getElementById('btnKanbanRefresh')?.addEventListener('click', () => {
      atualizar(true);
    });

    body.querySelectorAll('[data-kanban-enqueue]').forEach((btn) => {
      btn.addEventListener('click', () => {
        try {
          const item = JSON.parse(btn.getAttribute('data-kanban-enqueue') || '{}');
          enfileirarItem(item);
        } catch {
          exibirToast('Não foi possível preparar o item para envio.', 'erro');
        }
      });
    });

    body.querySelectorAll('[data-kanban-open-pacote]').forEach((btn) => {
      btn.addEventListener('click', () => {
        fechar();
        root.GruppeNexusUI?.abrirNexusPC?.('pacotes');
      });
    });
  }

  async function atualizar(forcar = false, { silencioso = false } = {}) {
    if (!silencioso) {
      estado.carregando = true;
      renderizar();
    }
    try {
      const url = forcar ? '/api/kanban?forcar=1' : '/api/kanban';
      const resp = await fetch(url, { cache: 'no-store' });
      if (!resp.ok) throw new Error('Falha ao carregar o Quadro Kanban');
      estado.dados = await resp.json();
    } catch {
      if (!silencioso) {
        exibirToast('Falha ao atualizar os dados do Quadro Kanban.', 'erro');
      }
    } finally {
      if (!silencioso) {
        estado.carregando = false;
        renderizar();
      }
    }
  }

  async function enfileirarItem(item) {
    if (!item || !item.id) return;
    const prefixo = {
      ideias: 'Analisar e planejar',
      em_desenvolvimento: 'Continuar desenvolvimento de',
      em_testes: 'Validar testes e homologação de',
      correcoes: 'Investigar e corrigir'
    }[item.coluna] || 'Trabalhar em';

    const texto = `${prefixo} ${item.id}: ${item.titulo}`;
    const persona = item.personaSugerida || 'AGT-001';

    if (typeof root.GruppeNexusUI?.despacharParaIdeOuInbox === 'function') {
      const res = await root.GruppeNexusUI.despacharParaIdeOuInbox({
        texto,
        persona,
        source: 'kanban_painel',
        rotulo: item.id
      });
      exibirToast(res.mensagem, res.ok ? 'ok' : 'erro');
      return;
    }

    try {
      const resp = await fetch('/api/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto, persona })
      });
      if (!resp.ok) throw new Error('Erro ao enfileirar');
      root.AudioGBA?.playSelect?.();
      exibirToast(`📥 ${item.id} adicionado à Inbox!`);
    } catch {
      exibirToast(`Não foi possível enviar ${item.id} para a Inbox.`, 'erro');
    }
  }

  function abrir() {
    const modal = document.getElementById('kanbanModal');
    if (!modal) return;
    estado.aberto = true;
    modal.classList.remove('hidden');
    root.AudioGBA?.playSelect?.();
    atualizar(false);
  }

  function abrirComFiltro(termo = '') {
    estado.busca = String(termo || '');
    abrir();
  }

  function obterResumoVisual() {
    return estado.dados?.resumo || null;
  }

  function invalidarEAtualizar() {
    if (estado.aberto) atualizar(true);
    else atualizar(true, { silencioso: true });
  }

  function fechar() {
    const modal = document.getElementById('kanbanModal');
    if (!modal) return;
    estado.aberto = false;
    modal.classList.add('hidden');
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
      document.getElementById('btnKanbanClose')?.addEventListener('click', fechar);
      document.getElementById('kanbanModal')?.addEventListener('click', (e) => {
        if (e.target && e.target.id === 'kanbanModal') fechar();
      });
      document.addEventListener('keydown', (e) => {
        const tag = (e.target?.tagName || '').toLowerCase();
        const emCampo = tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(e.target?.isContentEditable);
        if (e.key === 'Escape' && estado.aberto) {
          fechar();
          return;
        }
        if (!emCampo && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'k') {
          if (estado.aberto) fechar();
          else abrir();
        }
      });
      atualizar(false, { silencioso: true });
    });
  }

  const api = {
    abrir,
    abrirComFiltro,
    fechar,
    atualizar,
    invalidarEAtualizar,
    obterResumoVisual,
    enfileirarItem,
    isAberto: () => estado.aberto
  };

  root.GruppeKanban = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
