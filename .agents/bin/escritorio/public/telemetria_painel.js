// ═══════════════════════════════════════════════════════════════════════════
// Central de Telemetria & Timeline da Sessão (Aba no Nexus PC)
// Rastreia tempo ativo vs ocioso por colaborador e últimos 40 eventos.
// ═══════════════════════════════════════════════════════════════════════════

(function (root) {
  const STORAGE_KEY_TELEMETRIA = 'gruppenexus_telemetria_diaria';
  const MAX_TIMELINE = 40;
  const STATUS_OCIOSO = new Set(['ocioso', 'dormindo', 'pausa', 'cafe', 'lazer', 'fliperama', 'pingpong', '']);
  const NOMES_PADRAO = {
    'AGT-001': 'Alex',
    'AGT-002': 'Sofia',
    'AGT-003': 'Helena',
    'AGT-004': 'Marcus',
    'AGT-005': 'Maya',
    'AGT-006': 'Nora',
    'AGT-007': 'Dante'
  };

  function obterDataISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  let dataAtualISO = obterDataISO();
  let inicioSessaoMs = Date.now();
  let ultimoTickMs = Date.now();
  let agentes = {};
  let timeline = [];
  let totalTransicoes = 0;
  let copiadoTimer = null;
  let copiadoAviso = false;

  function salvarPersistente() {
    try {
      if (typeof localStorage === 'undefined') return;
      const hoje = obterDataISO();
      if (hoje !== dataAtualISO) {
        dataAtualISO = hoje;
        inicioSessaoMs = Date.now();
        ultimoTickMs = inicioSessaoMs;
        agentes = {};
        timeline = [];
        totalTransicoes = 0;
      }
      localStorage.setItem(
        STORAGE_KEY_TELEMETRIA,
        JSON.stringify({
          dataISO: dataAtualISO,
          inicioSessaoMs,
          agentes,
          timeline,
          totalTransicoes
        })
      );
    } catch {}
  }

  function carregarPersistente() {
    try {
      if (typeof localStorage === 'undefined') return false;
      const bruto = localStorage.getItem(STORAGE_KEY_TELEMETRIA);
      if (!bruto) return false;
      const parsed = JSON.parse(bruto);
      if (!parsed || parsed.dataISO !== obterDataISO()) return false;
      dataAtualISO = parsed.dataISO;
      inicioSessaoMs = Number(parsed.inicioSessaoMs) || Date.now();
      ultimoTickMs = Date.now();
      agentes = parsed.agentes && typeof parsed.agentes === 'object' ? parsed.agentes : {};
      timeline = Array.isArray(parsed.timeline) ? parsed.timeline.slice(0, MAX_TIMELINE) : [];
      totalTransicoes = Number(parsed.totalTransicoes) || 0;
      return true;
    } catch {
      return false;
    }
  }

  carregarPersistente();

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatarDuracao(segTotal) {
    const s = Math.max(0, Math.floor(segTotal));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
    if (m > 0) return `${m}m ${String(r).padStart(2, '0')}s`;
    return `${r}s`;
  }

  function formatarHora(ts) {
    try {
      const d = new Date(ts);
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    } catch {
      return '--:--:--';
    }
  }

  function ehAtivo(status) {
    return !STATUS_OCIOSO.has(String(status || '').toLowerCase());
  }

  function garantirAgente(id, nome) {
    if (!agentes[id]) {
      agentes[id] = {
        id,
        nome: nome || NOMES_PADRAO[id] || id,
        status: 'ocioso',
        ativoSeg: 0,
        ociosoSeg: 0,
        transicoes: 0
      };
    } else if (nome) {
      agentes[id].nome = nome;
    }
    return agentes[id];
  }

  function acumularTempo() {
    const agora = Date.now();
    const deltaSeg = Math.max(0, Math.min(30, (agora - ultimoTickMs) / 1000));
    ultimoTickMs = agora;
    for (const ag of Object.values(agentes)) {
      if (ehAtivo(ag.status)) ag.ativoSeg += deltaSeg;
      else ag.ociosoSeg += deltaSeg;
    }
  }

  function registrarSnapshot(estado) {
    if (!estado || typeof estado.colaboradores !== 'object' || !estado.colaboradores) return;
    acumularTempo();
    const agora = Date.now();

    for (const [id, colab] of Object.entries(estado.colaboradores)) {
      if (!colab) continue;
      const reg = garantirAgente(id, colab.nome);
      const novoStatus = String(colab.status || 'ocioso').toLowerCase();
      if (reg.status !== novoStatus) {
        const anterior = reg.status;
        reg.status = novoStatus;
        reg.transicoes += 1;
        totalTransicoes += 1;
        timeline.unshift({
          timestamp: agora,
          agenteId: id,
          agenteNome: reg.nome,
          de: anterior,
          para: novoStatus,
          tarefa: String(colab.tarefa_atual || '').trim()
        });
        if (timeline.length > MAX_TIMELINE) {
          timeline.length = MAX_TIMELINE;
        }
      }
    }

    salvarPersistente();
    const pane = typeof document !== 'undefined' ? document.getElementById('pcPaneTelemetria') : null;
    if (pane && !pane.classList.contains('hidden')) {
      renderizar();
    }
  }

  function gerarResumoMarkdown() {
    acumularTempo();
    const lista = Object.values(agentes).sort((a, b) => a.id.localeCompare(b.id));
    const totalAtivo = lista.reduce((acc, ag) => acc + ag.ativoSeg, 0);
    const linhas = [
      `## Resumo da Sessão (${dataAtualISO})`,
      `- **Tempo total em foco:** ${formatarDuracao(totalAtivo)}`,
      `- **Transições registradas:** ${totalTransicoes}`,
      '',
      '### Colaboradores'
    ];
    for (const ag of lista) {
      const total = Math.max(1, ag.ativoSeg + ag.ociosoSeg);
      const pct = Math.round((ag.ativoSeg / total) * 100);
      linhas.push(`- **${ag.nome}:** ${formatarDuracao(ag.ativoSeg)} ativo (${pct}%)`);
    }
    if (timeline.length > 0) {
      linhas.push('', '### Últimas Transições');
      for (const ev of timeline.slice(0, 10)) {
        const extra = ev.tarefa ? ` — ${ev.tarefa}` : '';
        linhas.push(`- \`${formatarHora(ev.timestamp)}\` **${ev.agenteNome}**: ${ev.de} → ${ev.para}${extra}`);
      }
    }
    return linhas.join('\n');
  }

  async function copiarResumo() {
    const md = gerarResumoMarkdown();
    try {
      await root.navigator?.clipboard?.writeText?.(md);
    } catch {}
    copiadoAviso = true;
    clearTimeout(copiadoTimer);
    renderizar();
    copiadoTimer = setTimeout(() => {
      copiadoAviso = false;
      renderizar();
    }, 2200);
    return md;
  }

  function resetar() {
    dataAtualISO = obterDataISO();
    inicioSessaoMs = Date.now();
    ultimoTickMs = inicioSessaoMs;
    totalTransicoes = 0;
    timeline = [];
    for (const ag of Object.values(agentes)) {
      ag.ativoSeg = 0;
      ag.ociosoSeg = 0;
      ag.transicoes = 0;
    }
    salvarPersistente();
    renderizar();
  }

  function renderizar() {
    if (typeof document === 'undefined') return;
    const container = document.getElementById('pcPaneTelemetria');
    if (!container) return;

    acumularTempo();
    const lista = Object.values(agentes).sort((a, b) => a.id.localeCompare(b.id));
    const totalAtivo = lista.reduce((acc, ag) => acc + ag.ativoSeg, 0);
    const maisAtivo = lista.reduce(
      (best, ag) => (!best || ag.ativoSeg > best.ativoSeg ? ag : best),
      null
    );
    const tempoSessao = (Date.now() - inicioSessaoMs) / 1000;

    const barrasHtml = lista.length
      ? lista
          .map((ag) => {
            const total = Math.max(1, ag.ativoSeg + ag.ociosoSeg);
            const pctAtivo = Math.round((ag.ativoSeg / total) * 100);
            const ativoAgora = ehAtivo(ag.status);
            return `
              <div class="telemetria-row">
                <div class="telemetria-row-head">
                  <span class="telemetria-agent-name">${esc(ag.nome)} <small class="telemetria-status ${ativoAgora ? 'ativo' : ''}">${esc(ag.status)}</small></span>
                  <span class="telemetria-agent-time">${formatarDuracao(ag.ativoSeg)} ativo · ${pctAtivo}%</span>
                </div>
                <div class="telemetria-bar-track" aria-label="${esc(ag.nome)} ${pctAtivo}% em foco">
                  <div class="telemetria-bar-fill" style="width:${pctAtivo}%"></div>
                </div>
              </div>
            `;
          })
          .join('')
      : `<div class="kanban-empty">Aguardando primeira leitura de atividade da equipe…</div>`;

    const timelineHtml = timeline.length
      ? timeline
          .map(
            (ev) => `
              <div class="telemetria-event">
                <span class="telemetria-ev-time">${formatarHora(ev.timestamp)}</span>
                <span class="telemetria-ev-body">
                  <strong>${esc(ev.agenteNome)}</strong>: ${esc(ev.de)} → <strong>${esc(ev.para)}</strong>
                  ${ev.tarefa ? `<span class="telemetria-ev-task">· ${esc(ev.tarefa)}</span>` : ''}
                </span>
              </div>
            `
          )
          .join('')
      : `<div class="kanban-empty">Nenhuma transição registrada nesta sessão ainda.</div>`;

    container.innerHTML = `
      <div class="telemetria-header">
        <span class="panel-hint">Sessão de <strong>${esc(dataAtualISO)}</strong> ativa há <strong>${formatarDuracao(tempoSessao)}</strong></span>
        <div class="pacotes-toolbar-actions">
          <button id="btnTelemetriaCopiar" type="button" class="pc-mini-btn" title="Copiar resumo do expediente em Markdown">${copiadoAviso ? '✅ Copiado!' : '📋 Copiar Resumo'}</button>
          <button id="btnTelemetriaReset" type="button" class="pc-mini-btn" title="Zerar contadores da sessão">↺ Zerar</button>
        </div>
      </div>
      <div class="telemetria-kpis">
        <div class="telemetria-kpi">
          <div class="kpi-label">Tempo Total em Foco</div>
          <div class="kpi-val">${formatarDuracao(totalAtivo)}</div>
        </div>
        <div class="telemetria-kpi">
          <div class="kpi-label">Mais Ativo</div>
          <div class="kpi-val">${esc(maisAtivo && maisAtivo.ativoSeg > 0 ? maisAtivo.nome : '—')}</div>
        </div>
        <div class="telemetria-kpi">
          <div class="kpi-label">Transições</div>
          <div class="kpi-val">${totalTransicoes}</div>
        </div>
      </div>
      <div class="telemetria-section">
        <div class="telemetria-sec-title">DISTRIBUIÇÃO POR COLABORADOR</div>
        <div class="telemetria-bars">${barrasHtml}</div>
      </div>
      <div class="telemetria-section">
        <div class="telemetria-sec-title">TIMELINE DA SESSÃO</div>
        <div class="telemetria-timeline">${timelineHtml}</div>
      </div>
    `;

    document.getElementById('btnTelemetriaReset')?.addEventListener('click', resetar);
    document.getElementById('btnTelemetriaCopiar')?.addEventListener('click', copiarResumo);
  }

  if (typeof window !== 'undefined') {
    const timer = setInterval(() => {
      acumularTempo();
      salvarPersistente();
      const pane = document.getElementById('pcPaneTelemetria');
      if (pane && !pane.classList.contains('hidden')) {
        renderizar();
      }
    }, 5000);
    if (typeof timer.unref === 'function') timer.unref();
  }

  const api = {
    registrarSnapshot,
    renderizar,
    resetar,
    gerarResumoMarkdown,
    copiarResumo
  };

  root.GruppeTelemetria = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
