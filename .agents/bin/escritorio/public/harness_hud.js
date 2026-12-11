/* Painel de Saúde do Ambiente — acionado pelo botão #btnSaudeHarness no cabeçalho, alimentado por GET /api/harness. */
(function () {
  const btn = document.getElementById('btnSaudeHarness');
  const panel = document.getElementById('harnessHudPanel');
  const body = document.getElementById('harnessHudBody');
  const btnClose = document.getElementById('btnHarnessClose');
  const btnRefresh = document.getElementById('btnHarnessRefresh');
  if (!btn || !panel || !body) return;

  let dados = null;
  let erroHttp = null;

  const esc = (s) => String(s ?? '—').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '—');

  function render() {
    if (erroHttp) {
      btn.innerHTML = '🛡️ Saúde: ⚠️';
      btn.classList.remove('ia-ativa');
      body.innerHTML = `<div class="harness-hud-erro">Não foi possível consultar os indicadores (${esc(erroHttp)}).<br>Se acabou de atualizar, reinicie o servidor do escritório.</div>`;
      return;
    }
    if (!dados) {
      btn.innerHTML = '🛡️ Saúde: …';
      body.textContent = 'Carregando indicadores…';
      return;
    }

    const ev = dados.evals.status === 'passing' ? '🟢' : dados.evals.status === 'failing' ? '🔴' : '⚪';
    const r = dados.ralph;
    const estadoLabel = r.estado === 'ocioso' ? 'Pronto' : esc(r.estado);
    btn.innerHTML = `🛡️ ${ev} Saúde · ${estadoLabel}`;
    btn.classList.toggle('ia-ativa', r.estado === 'em_execucao');

    const linhas = [
      ['Verificações', `${ev} ${dados.evals.status === 'passing' ? 'Aprovadas' : dados.evals.status === 'failing' ? 'Com falhas' : 'Sem registro'}`],
      ['Orçamento de instruções', `${dados.orcamento.usado} / ${esc(dados.orcamento.teto)} (${pct(dados.orcamento.usado, dados.orcamento.teto)})`],
      ['Lições aprendidas', `${dados.orcamento.pitfalls} / ${esc(dados.orcamento.pitfallsTeto)}`],
      ['Ramo atual', `${esc(dados.blast_radius.branch)} ${dados.blast_radius.branch_protegida_bloqueada ? '🔒 protegida' : '✅ liberada'}`],
      ['Autocura automática', `${dados.autocura.sincronizacoes_ok} ajustes em ${dados.autocura.execucoes} execuções`],
      ['Execução autônoma', `${esc(r.tarefa_id)} · iteração ${r.iteracao} · ${r.safe_points_confirmados} salvamentos${r.safe_point_ativo ? ' (ativo)' : ''}`],
      ['Fila de demandas', `${r.inbox.pendente} pendentes · ${r.inbox.em_execucao} em andamento · ${r.inbox.aguardando_humano} aguardando você · ${r.inbox.bloqueada} bloqueadas`],
    ];

    if (dados.ide) {
      const ideNome = dados.ide.connected ? (dados.ide.ide || 'conectada') : 'offline';
      const diag = dados.ide.telemetry?.diagnostics || { errors: 0, warnings: 0 };
      const arq = dados.ide.telemetry?.activeFile || 'nenhum';
      linhas.push(['Ponte do Editor', `${dados.ide.connected ? '🟢' : '⚪'} ${esc(ideNome)} · ${diag.errors} erro(s) · ${esc(arq)}`]);
    }

    let html = linhas
      .map(([k, v]) => `<div class="harness-hud-row"><span class="harness-hud-key">${k}</span><span class="harness-hud-val">${v}</span></div>`)
      .join('');

    if (r.tentativas_falhas && r.tentativas_falhas.length) {
      html += `<div class="harness-hud-alerta">Tentativas anteriores registradas: ${r.tentativas_falhas.map((t) => esc(t.error_signature)).join(' | ')}</div>`;
    }
    const temTrava = (r.inbox?.aguardando_humano || 0) > 0 || (r.inbox?.bloqueada || 0) > 0 || ['aguardando_humano', 'bloqueada'].includes(r.estado);
    html += `
      <div class="harness-hud-footer-actions">
        <button type="button" id="btnHudAbrirHandoff" class="harness-hud-handoff-btn ${temTrava ? 'destaque' : ''}">
          ${temTrava ? '⚠️ Abrir Handoff Interativo (Destravar)' : '📋 Abrir Handoff Interativo'}
        </button>
      </div>
    `;
    body.innerHTML = html;
    body.querySelector('#btnHudAbrirHandoff')?.addEventListener('click', () => {
      alternar(false);
      window.GruppeRalphLive?.abrirModalHandoff?.();
    });
  }

  function alternar(forcar) {
    const abrir = typeof forcar === 'boolean' ? forcar : panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !abrir);
    btn.setAttribute('aria-expanded', String(abrir));
    if (abrir) atualizar();
  }

  async function atualizar() {
    try {
      const res = await fetch('/api/harness', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      dados = await res.json();
      erroHttp = null;
    } catch (e) {
      erroHttp = e?.message || 'erro de rede';
    }
    render();
  }

  btn.addEventListener('click', (e) => { e.stopPropagation(); alternar(); });
  btnClose?.addEventListener('click', () => alternar(false));
  btnRefresh?.addEventListener('click', () => atualizar());
  document.addEventListener('click', (e) => {
    if (!panel.classList.contains('hidden') && !panel.contains(e.target) && e.target !== btn) {
      alternar(false);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.classList.contains('hidden')) alternar(false);
  });

  window.GruppeHarnessHud = { atualizar, alternar };

  atualizar();
  setInterval(() => {
    if (!document.hidden) atualizar();
  }, 15000);
})();
