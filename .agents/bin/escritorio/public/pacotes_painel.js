// ═══════════════════════════════════════════════════════════════════════════
// Painel de Andamento dos Pacotes de Atualização (Aba no Nexus PC)
// Exibe pacotes planejados, progresso de promoção e ideias restantes por branch.
// ═══════════════════════════════════════════════════════════════════════════

(function (root) {
  let estado = null;
  let carregando = false;
  let toastMsg = '';
  let toastTipo = 'ok';
  let toastTimer = null;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function mostrarToast(msg, tipo = 'ok') {
    toastMsg = msg;
    toastTipo = tipo;
    clearTimeout(toastTimer);
    renderizar();
    toastTimer = setTimeout(() => {
      toastMsg = '';
      renderizar();
    }, 3400);
  }

  async function enviarParaIdeOuInbox(texto, persona = 'AGT-003', rotulo = 'Ação') {
    if (typeof root.GruppeNexusUI?.despacharParaIdeOuInbox === 'function') {
      const res = await root.GruppeNexusUI.despacharParaIdeOuInbox({
        texto,
        persona,
        source: 'pacotes_painel',
        rotulo
      });
      mostrarToast(res.mensagem, res.ok ? 'ok' : 'erro');
      return;
    }

    try {
      const statusResp = await fetch('/api/ide/status', { cache: 'no-store' });
      const ideStatus = statusResp.ok ? await statusResp.json() : { connected: false };

      if (ideStatus && ideStatus.connected) {
        const resp = await fetch('/api/chat/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: texto, personaId: persona, source: 'pacotes_painel' })
        });
        if (!resp.ok) throw new Error('Falha ao enviar para a IDE');
        root.AudioGBA?.playSelect?.();
        mostrarToast(`🚀 ${rotulo} enviado para o chat da IDE!`);
        return;
      }

      const inboxResp = await fetch('/api/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto, persona })
      });
      if (!inboxResp.ok) throw new Error('Falha ao enviar para a Inbox');
      root.AudioGBA?.playSelect?.();
      mostrarToast(`📥 ${rotulo} adicionado à Inbox (IDE desconectada).`);
    } catch {
      mostrarToast(`Não foi possível enviar ${rotulo}.`, 'erro');
    }
  }

  function renderizarCardPacote(pacote) {
    const badgeBranch = pacote.ehBranchAtual
      ? `<span class="pacote-badge-ativa">🟢 Branch Atual</span>`
      : `<span class="pacote-badge-outra">🟡 Outra Branch</span>`;

    const ideiasHtml = pacote.ideiasRestantes && pacote.ideiasRestantes.length
      ? pacote.ideiasRestantes
          .map((ideia) => {
            const tagEsforco = ideia.esforco
              ? `<span class="kanban-chip ${ideia.esforco === 'High' ? 'chip-high' : 'chip-low'}">${ideia.esforco === 'High' ? '🧠 Alto' : '⚡ Baixo'}</span>`
              : '';
            const titlePromover = pacote.ehBranchAtual
              ? `Promover ${ideia.id} para desenvolvimento`
              : `Troque para a branch ${pacote.branch} antes de promover ${ideia.id}`;

            return `
              <div class="pacote-ideia-row">
                <div class="pacote-ideia-info">
                  <span class="kanban-card-id">${esc(ideia.id)}</span>
                  <span class="pacote-ideia-titulo">${esc(ideia.titulo)}</span>
                  ${tagEsforco}
                </div>
                <div class="pacote-ideia-actions">
                  <button
                    type="button"
                    class="kanban-inbox-btn"
                    data-pacote-inbox="${esc(ideia.id)}"
                    data-pacote-titulo="${esc(ideia.titulo)}"
                    data-pacote-branch="${esc(pacote.branch)}"
                    title="Enviar ${esc(ideia.id)} para a Inbox"
                  >📥 Inbox</button>
                  <button
                    type="button"
                    class="pacote-promover-btn"
                    data-pacote-promover="${esc(ideia.id)}"
                    data-pacote-titulo="${esc(ideia.titulo)}"
                    ${pacote.ehBranchAtual ? '' : 'disabled'}
                    title="${esc(titlePromover)}"
                  >🚀 Promover</button>
                </div>
              </div>
            `;
          })
          .join('')
      : `<div class="kanban-empty">Todas as ideias deste pacote já foram promovidas! 🎉</div>`;

    return `
      <article class="pacote-card ${pacote.ehBranchAtual ? 'pacote-card-atual' : ''}">
        <div class="pacote-card-head">
          <div class="pacote-card-title">
            <span class="pacote-branch-name">🌿 ${esc(pacote.branch)}</span>
            ${badgeBranch}
          </div>
          <div class="pacotes-toolbar-actions">
            <span class="pacote-card-stats">${pacote.promovidas}/${pacote.total} promovida(s) · <strong>${pacote.percentual}%</strong></span>
            <button type="button" class="pc-mini-btn" data-pacote-kanban="${esc(pacote.branch)}" title="Filtrar este pacote no Quadro Kanban">📋 Kanban</button>
          </div>
        </div>
        <div class="pacote-progress-track" aria-label="Progresso do pacote ${esc(pacote.branch)}: ${pacote.percentual}%">
          <div class="pacote-progress-fill" style="width:${pacote.percentual}%"></div>
        </div>
        <div class="pacote-meta-line">
          <span>Restante(s): <strong>${pacote.restantes}</strong> ideia(s)</span>
        </div>
        <div class="pacote-ideias-list">
          ${ideiasHtml}
        </div>
      </article>
    `;
  }

  function renderizar() {
    if (typeof document === 'undefined') return;
    const container = document.getElementById('pcPanePacotes');
    if (!container) return;

    if (carregando && !estado) {
      container.innerHTML = `<div class="kanban-loading">Carregando pacotes planejados…</div>`;
      return;
    }

    if (!estado || !estado.disponivel) {
      container.innerHTML = `<div class="kanban-empty">Planejamento de pacotes indisponível neste ambiente.</div>`;
      return;
    }

    const toastHtml = toastMsg
      ? `<div class="qa-toast ${toastTipo === 'erro' ? 'erro' : ''}" role="status">${esc(toastMsg)}</div>`
      : '';

    const branchBadge = estado.branchAtual
      ? `<span class="git-badge git-badge-branch">🌿 ${esc(estado.branchAtual)}</span>`
      : '';

    const corpoHtml = estado.pacotes && estado.pacotes.length
      ? `<div class="pacotes-list">${estado.pacotes.map(renderizarCardPacote).join('')}</div>`
      : `
        <div class="pacote-empty-state">
          <div class="pacote-empty-icon">📦</div>
          <div class="pacote-empty-title">Nenhum pacote planejado no momento</div>
          <div class="pacote-empty-desc">
            Há <strong>${estado.ideiasNovasDisponiveis ?? 0}</strong> ideia(s) nova(s) disponível(is) para agrupar no próximo pacote de atualização.
          </div>
          <button id="btnPacotesPlanejarEmpty" type="button" class="pixel-btn ops-btn-send pacote-empty-cta">
            🗺️ Planejar próximo pacote
          </button>
        </div>
      `;

    container.innerHTML = `
      <div class="git-header-bar">
        <div class="git-badges">
          ${branchBadge}
          <span class="git-badge">📦 ${estado.totalPacotes ?? 0} pacote(s)</span>
          <span class="git-badge">📋 ${estado.totalIdeiasRestantes ?? 0} restante(s)</span>
          <span class="git-badge">💡 ${estado.ideiasNovasDisponiveis ?? 0} nova(s)</span>
        </div>
        <div class="pacotes-toolbar-actions">
          <button id="btnPacotesPlanejarTop" type="button" class="ops-chip" title="Sugerir e planejar próximo pacote de atualização">🗺️ /planejar-pacote</button>
          <button id="btnPacotesRefresh" type="button" class="pc-mini-btn" title="Atualizar pacotes planejados">↻ Atualizar</button>
        </div>
      </div>
      ${toastHtml}
      ${corpoHtml}
    `;

    document.getElementById('btnPacotesRefresh')?.addEventListener('click', () => carregar(true));
    document.getElementById('btnPacotesPlanejarTop')?.addEventListener('click', () => {
      enviarParaIdeOuInbox('/planejar-pacote', 'AGT-003', 'Planejamento de pacote');
    });
    document.getElementById('btnPacotesPlanejarEmpty')?.addEventListener('click', () => {
      enviarParaIdeOuInbox('/planejar-pacote', 'AGT-003', 'Planejamento de pacote');
    });

    container.querySelectorAll('[data-pacote-inbox]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-pacote-inbox');
        const titulo = btn.getAttribute('data-pacote-titulo');
        const branch = btn.getAttribute('data-pacote-branch');
        enviarParaIdeOuInbox(`Trabalhar em ${id} (${titulo}) do pacote ${branch}`, 'AGT-003', id);
      });
    });

    container.querySelectorAll('[data-pacote-promover]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-pacote-promover');
        const titulo = btn.getAttribute('data-pacote-titulo');
        enviarParaIdeOuInbox(`Promover ${id} (${titulo}) a recurso`, 'AGT-003', `Promoção de ${id}`);
      });
    });

    container.querySelectorAll('[data-pacote-kanban]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const branch = btn.getAttribute('data-pacote-kanban') || '';
        root.GruppeNexusUI?.fecharNexusPC?.();
        root.GruppeKanban?.abrirComFiltro?.(branch);
      });
    });
  }

  function receberEstado(dados) {
    if (!dados || typeof dados !== 'object') return;
    estado = dados;
    const pane = typeof document !== 'undefined' ? document.getElementById('pcPanePacotes') : null;
    if (pane && !pane.classList.contains('hidden')) {
      renderizar();
    }
  }

  function obterResumoAtivo() {
    if (!estado || !Array.isArray(estado.pacotes)) return null;
    const ativo = estado.pacotes.find((p) => p.ehBranchAtual) || estado.pacotes[0] || null;
    if (!ativo) return null;
    return { branch: ativo.branch, restantes: ativo.restantes, percentual: ativo.percentual };
  }

  async function carregar(forcar = false, { silencioso = false } = {}) {
    if (!silencioso) {
      carregando = true;
      renderizar();
    }
    try {
      const url = forcar ? '/api/pacotes?forcar=1' : '/api/pacotes';
      const resp = await fetch(url, { cache: 'no-store' });
      if (!resp.ok) throw new Error('Falha ao carregar pacotes');
      estado = await resp.json();
    } catch {
      if (!silencioso) {
        mostrarToast('Não foi possível consultar os pacotes planejados.', 'erro');
      }
    } finally {
      if (!silencioso) {
        carregando = false;
        renderizar();
      }
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
      carregar(false, { silencioso: true });
    });
  }

  const api = {
    carregar,
    receberEstado,
    obterResumoAtivo,
    renderizar,
    enviarParaIdeOuInbox
  };

  root.GruppePacotesPainel = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
