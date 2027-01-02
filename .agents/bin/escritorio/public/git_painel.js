// ═══════════════════════════════════════════════════════════════════════════
// Central Git & Releases (Nova Aba no Nexus PC)
// Exibe branch, versão, tag, ahead/behind, working tree e últimos 10 commits.
// Ações rápidas disparam via chat da IDE (ou Inbox como fallback seguro).
// ═══════════════════════════════════════════════════════════════════════════

(function (root) {
  let ultimoStatus = null;
  let toastMsg = '';
  let toastTipo = 'ok';
  let toastTimer = null;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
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

  async function executarAcaoRapida(comando, rotulo) {
    if (typeof root.GruppeNexusUI?.despacharParaIdeOuInbox === 'function') {
      const res = await root.GruppeNexusUI.despacharParaIdeOuInbox({
        texto: comando,
        persona: 'AGT-007',
        source: 'git_painel',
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
          body: JSON.stringify({ text: comando, personaId: 'AGT-007', source: 'git_painel' })
        });
        if (!resp.ok) throw new Error('Falha ao enviar comando à IDE');
        root.AudioGBA?.playSelect?.();
        mostrarToast(`🚀 ${rotulo} enviado para o chat da IDE!`);
        return;
      }

      const inboxResp = await fetch('/api/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto: `Executar ${comando} (${rotulo})`, persona: 'AGT-007' })
      });
      if (!inboxResp.ok) throw new Error('Falha ao enfileirar comando');
      root.AudioGBA?.playSelect?.();
      mostrarToast(`📥 ${rotulo} adicionado à Inbox (IDE desconectada).`);
    } catch {
      mostrarToast(`Não foi possível disparar ${rotulo}.`, 'erro');
    }
  }

  function renderizar() {
    if (typeof document === 'undefined') return;
    const container = document.getElementById('pcPaneGit');
    if (!container) return;

    if (!ultimoStatus) {
      container.innerHTML = `<div class="kanban-loading">Consultando status do repositório…</div>`;
      return;
    }

    if (!ultimoStatus.disponivel) {
      container.innerHTML = `<div class="kanban-empty">Repositório Git indisponível neste ambiente.</div>`;
      return;
    }

    const wt = ultimoStatus.workingTree || { staged: 0, modified: 0, untracked: 0, total: 0, arquivos: [] };
    const commits = ultimoStatus.commitsRecentes || [];
    const toastHtml = toastMsg
      ? `<div class="qa-toast ${toastTipo === 'erro' ? 'erro' : ''}" role="status">${esc(toastMsg)}</div>`
      : '';

    const arquivosHtml = wt.arquivos && wt.arquivos.length
      ? wt.arquivos
          .map(
            (a) => `
              <div class="git-file-row">
                <span class="git-file-code git-tipo-${esc(a.tipo)}">${esc(a.codigo)}</span>
                <span class="git-file-path">${esc(a.caminho)}</span>
              </div>
            `
          )
          .join('')
      : `<div class="kanban-empty">Árvore de trabalho limpa ✨</div>`;

    const commitsHtml = commits.length
      ? commits
          .map(
            (c) => `
              <div class="git-commit-row">
                <span class="git-commit-hash">${esc(c.hash)}</span>
                <span class="git-commit-msg">${esc(c.mensagem)}</span>
                <span class="git-commit-time">${esc(c.tempoRelativo)}</span>
              </div>
            `
          )
          .join('')
      : `<div class="kanban-empty">Nenhum commit recente encontrado.</div>`;

    container.innerHTML = `
      <div class="git-header-bar">
        <div class="git-badges">
          <span class="git-badge git-badge-branch">🌿 ${esc(ultimoStatus.branch)}</span>
          ${ultimoStatus.versaoPackage ? `<span class="git-badge">v${esc(ultimoStatus.versaoPackage)}</span>` : ''}
          ${ultimoStatus.ultimaTag ? `<span class="git-badge">🏷️ ${esc(ultimoStatus.ultimaTag)} (+${ultimoStatus.commitsDesdeTag})</span>` : ''}
          <span class="git-badge ${ultimoStatus.ahead > 0 ? 'git-badge-ahead' : ''}">↑ ${ultimoStatus.ahead}</span>
          <span class="git-badge ${ultimoStatus.behind > 0 ? 'git-badge-behind' : ''}">↓ ${ultimoStatus.behind}</span>
        </div>
        <button id="btnGitRefresh" type="button" class="pc-mini-btn" title="Atualizar informações do Git">↻ Atualizar</button>
      </div>
      ${toastHtml}
      <div class="git-quick-actions">
        <button type="button" class="ops-chip" data-git-cmd="/sugerir-versao" data-git-lbl="Sugerir versão">🏷️ /sugerir-versao</button>
        <button type="button" class="ops-chip" data-git-cmd="/gerar-changelog" data-git-lbl="Gerar changelog">📝 /gerar-changelog</button>
        <button type="button" class="ops-chip" data-git-cmd="/commit-completo" data-git-lbl="Commit completo">✅ /commit-completo</button>
        <button type="button" class="ops-chip" data-git-cmd="/atualiza-repositorio" data-git-lbl="Atualizar remoto">⬆️ /atualiza-repositorio</button>
      </div>
      <div class="git-split">
        <div class="git-box">
          <div class="telemetria-sec-title">ALTERAÇÕES LOCAIS (${wt.total}) · S:${wt.staged} M:${wt.modified} N:${wt.untracked}</div>
          <div class="git-list">${arquivosHtml}</div>
        </div>
        <div class="git-box">
          <div class="telemetria-sec-title">ÚLTIMOS COMMITS (${commits.length})</div>
          <div class="git-list">${commitsHtml}</div>
        </div>
      </div>
    `;

    document.getElementById('btnGitRefresh')?.addEventListener('click', carregar);
    container.querySelectorAll('[data-git-cmd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        executarAcaoRapida(btn.getAttribute('data-git-cmd'), btn.getAttribute('data-git-lbl'));
      });
    });
  }

  async function sincronizarSaude() {
    if (typeof fetch !== 'function') return false;
    try {
      const resp = await fetch('/api/git/status', { cache: 'no-store' });
      if (!resp.ok) return false;
      ultimoStatus = await resp.json();
      root.GruppeClima?.atualizarSaudeAmbiente?.({
        arquivosModificados: ultimoStatus?.workingTree?.total || 0
      });
      return true;
    } catch {
      return false;
    }
  }

  async function carregar() {
    const ok = await sincronizarSaude();
    if (!ok) {
      mostrarToast('Não foi possível consultar o repositório Git.', 'erro');
    }
    renderizar();
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const iniciarPollingSaude = () => {
      sincronizarSaude();
      if (typeof setInterval === 'function') {
        setInterval(() => {
          if (!document.hidden) sincronizarSaude();
        }, 30000);
      }
      document.addEventListener?.('visibilitychange', () => {
        if (!document.hidden) sincronizarSaude();
      });
    };

    if (document.readyState === 'loading') {
      window.addEventListener?.('DOMContentLoaded', iniciarPollingSaude);
    } else {
      iniciarPollingSaude();
    }
  }

  const api = {
    carregar,
    sincronizarSaude,
    executarAcaoRapida,
    renderizar
  };

  root.GruppeGitPainel = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
