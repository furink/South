/* Prancheta Interativa "Quest Log" de Homologação & QA Diegético (Onda 7 — Nível 0). */
(function () {
  const qaEstado = {
    habilitado: false,
    perfil: 'enterprise',
    roteiros: [],
    resumo: { totalRecursos: 0, totalCts: 0, aprovados: 0, pendentes: 0, reprovados: 0 },
    recSelecionado: null,
    modalAberto: false,
    ocupado: false,
    ctObsAberto: null, // ex: "REC-180:CT-02"
    rascunhosObs: new Map(),
    toastInfo: null,
    toastTimer: null,
    ultimoHashEstado: ''
  };

  function calcularAssinaturaEstado(payload) {
    if (!payload || !Array.isArray(payload.roteiros)) return '';
    return JSON.stringify(
      payload.roteiros.map((r) => [
        r.rec,
        r.statusHomologacao,
        r.resumo?.aprovados,
        r.resumo?.reprovados,
        r.registros?.length || 0,
        (r.cts || []).map((c) => `${c.id}:${c.status}`)
      ])
    );
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function obterRoteiroAtivo() {
    if (!qaEstado.roteiros.length) return null;
    if (qaEstado.recSelecionado) {
      const achado = qaEstado.roteiros.find((r) => r.rec === qaEstado.recSelecionado);
      if (achado) return achado;
    }
    qaEstado.recSelecionado = qaEstado.roteiros[0].rec;
    return qaEstado.roteiros[0];
  }

  function atualizarGatilhosUI() {
    const btnTopbar = document.getElementById('btnQaTopbar');
    const countTopbar = document.getElementById('qaTopbarCount');
    const btnPc = document.getElementById('btnPcMacroQa');
    const countPc = document.getElementById('qaPcBadgeCount');

    const total = qaEstado.roteiros.length;
    const visivelTopbar = qaEstado.habilitado && total > 0;

    if (btnTopbar) {
      btnTopbar.classList.toggle('hidden', !visivelTopbar);
      btnTopbar.classList.toggle('qa-pending-pulse', visivelTopbar && qaEstado.roteiros.some((r) => r.statusHomologacao !== 'homologado'));
    }
    if (countTopbar) {
      countTopbar.textContent = String(total);
    }
    if (btnPc) {
      btnPc.classList.toggle('hidden', !qaEstado.habilitado);
    }
    if (countPc) {
      countPc.textContent = total > 0 ? String(total) : '0';
      countPc.classList.toggle('hidden', total === 0);
    }
  }

  function exibirToast(texto, tipo = 'ok') {
    qaEstado.toastInfo = { texto, tipo };
    clearTimeout(qaEstado.toastTimer);
    qaEstado.toastTimer = setTimeout(() => {
      qaEstado.toastInfo = null;
      if (qaEstado.modalAberto) renderizarModal();
    }, 6500);
    if (qaEstado.modalAberto) renderizarModal();
    window.GruppeNexusUI?.notificarEventoDock?.({
      icone: tipo === 'erro' ? '⚠️' : '🧪',
      autor: 'Prancheta QA',
      texto
    });
  }

  function renderizarModal() {
    const body = document.getElementById('qaQuestBody');
    if (!body) return;

    if (!qaEstado.habilitado) {
      body.innerHTML = '<div class="qa-empty">Homologação interativa disponível apenas em projetos com governança completa.</div>';
      return;
    }

    if (qaEstado.roteiros.length === 0) {
      body.innerHTML = `
        <div class="qa-empty">
          <div class="qa-empty-ico">🧪</div>
          <strong>Nenhum recurso em fase de testes no momento.</strong>
          <p>Quando uma entrega avançar para testes, ela aparecerá automaticamente aqui na Prancheta Quest Log.</p>
        </div>
      `;
      return;
    }

    const rec = obterRoteiroAtivo();
    if (!rec) return;

    const seletorHtml = qaEstado.roteiros.length > 1
      ? `
        <div class="qa-rec-tabs" role="tablist" aria-label="Recursos em testes">
          ${qaEstado.roteiros.map((r) => {
            const ativo = r.rec === rec.rec ? 'ativo' : '';
            const badge = r.statusHomologacao === 'homologado' ? '🏆' : `${r.resumo.aprovados}/${r.resumo.total}`;
            return `<button type="button" class="qa-rec-tab ${ativo}" data-qa-rec="${esc(r.rec)}"><strong>${esc(r.rec)}</strong> <span>${esc(badge)}</span></button>`;
          }).join('')}
        </div>
      `
      : '';

    const pct = rec.resumo.percentualAprovado || 0;
    const isHomologado = rec.statusHomologacao === 'homologado';
    const statusBadge = isHomologado
      ? '<span class="qa-status-badge homologado">🏆 Homologado</span>'
      : '<span class="qa-status-badge em-testes">🧪 Em Testes</span>';

    const toastHtml = qaEstado.toastInfo
      ? `<div class="qa-toast qa-toast-${esc(qaEstado.toastInfo.tipo)}">${esc(qaEstado.toastInfo.texto)}</div>`
      : '';

    const ctsHtml = rec.cts.length === 0
      ? '<div class="qa-empty-cts">Nenhum cenário cadastrado na tabela do roteiro de testes.</div>'
      : rec.cts.map((ct) => {
          const obsChave = `${rec.rec}:${ct.id}`;
          const obsAberta = qaEstado.ctObsAberto === obsChave;
          const rascunho = qaEstado.rascunhosObs.get(obsChave) || '';
          const procHtml = ct.procedimento
            ? `<div class="qa-ct-proc"><strong>Passos:</strong> ${esc(ct.procedimento)}</div>`
            : '';

          return `
            <article class="qa-ct-card status-${esc(ct.status)}" data-ct-id="${esc(ct.id)}">
              <div class="qa-ct-top">
                <div class="qa-ct-title-group">
                  <span class="qa-ct-id">${esc(ct.id)}</span>
                  <span class="qa-ct-cenario">${esc(ct.cenario)}</span>
                </div>
                <div class="qa-ct-controls" role="group" aria-label="Estado de ${esc(ct.id)}">
                  <button type="button" class="qa-ct-btn ${ct.status === 'pendente' ? 'ativo pendente' : ''}" data-qa-action="status" data-ct="${esc(ct.id)}" data-status="pendente" ${qaEstado.ocupado ? 'disabled' : ''} title="Marcar como Pendente">⏳ Pendente</button>
                  <button type="button" class="qa-ct-btn ${ct.status === 'aprovado' ? 'ativo aprovado' : ''}" data-qa-action="status" data-ct="${esc(ct.id)}" data-status="aprovado" ${qaEstado.ocupado ? 'disabled' : ''} title="Marcar como Aprovado">✅ Aprovado</button>
                  <button type="button" class="qa-ct-btn ${ct.status === 'reprovado' ? 'ativo reprovado' : ''}" data-qa-action="status" data-ct="${esc(ct.id)}" data-status="reprovado" ${qaEstado.ocupado ? 'disabled' : ''} title="Marcar como Reprovado e registrar apontamento">❌ Reprovado</button>
                </div>
              </div>
              ${procHtml}
              <div class="qa-ct-expected"><strong>Esperado:</strong> ${esc(ct.resultadoEsperado)}</div>
              ${obsAberta ? `
                <div class="qa-obs-drawer" data-obs-for="${esc(ct.id)}">
                  <label class="qa-obs-label">Apontamento rápido da falha (será registrado com data no roteiro de testes):</label>
                  <textarea class="qa-obs-input" rows="2" placeholder="Descreva o comportamento encontrado em ${esc(ct.id)}...">${esc(rascunho)}</textarea>
                  <div class="qa-obs-actions">
                    <label class="qa-obs-inbox-opt">
                      <input type="checkbox" class="qa-obs-inbox-check" checked />
                      <span>Enviar ajuste para fila de demandas para</span>
                      <select class="qa-obs-persona" aria-label="Responsável pelo ajuste">
                        <option value="AGT-001">🛠️ Alex (Dev)</option>
                        <option value="AGT-002">🔍 Sofia (QA)</option>
                      </select>
                    </label>
                    <div class="qa-obs-btns">
                      <button type="button" class="ops-mini-btn qa-obs-cancel" data-ct="${esc(ct.id)}">Fechar</button>
                      <button type="button" class="pixel-btn qa-obs-save" data-ct="${esc(ct.id)}" ${qaEstado.ocupado ? 'disabled' : ''}>💾 Registrar Apontamento</button>
                    </div>
                  </div>
                </div>
              ` : ''}
            </article>
          `;
        }).join('');

    const registrosHtml = rec.registros && rec.registros.length > 0
      ? `
        <details class="qa-history-box">
          <summary>📜 Histórico de Execução e Apontamentos (${rec.registros.length})</summary>
          <div class="qa-history-list">
            ${rec.registros.slice().reverse().slice(0, 8).map((reg) => `
              <div class="qa-history-row">
                <span class="qa-hist-date">${esc(reg.data)}</span>
                <span class="qa-hist-text">${esc(reg.apontamento)}</span>
                <span class="qa-hist-status">${esc(reg.status)}</span>
              </div>
            `).join('')}
          </div>
        </details>
      `
      : '';

    const btnHomologarDisabled = !rec.resumo.prontoParaHomologar || qaEstado.ocupado;
    const motivoTrava = isHomologado
      ? 'Recurso já homologado'
      : (rec.resumo.total === 0
          ? 'Nenhum cenário encontrado para homologação'
          : `Aprove todos os ${rec.resumo.total} cenários (${rec.resumo.aprovados}/${rec.resumo.total}) para liberar`);

    body.innerHTML = `
      ${seletorHtml}
      ${toastHtml}
      <div class="qa-summary-card">
        <div class="qa-summary-head">
          <div>
            <div class="qa-rec-title-row">
              <span class="qa-rec-code">${esc(rec.rec)}</span>
              ${statusBadge}
            </div>
            <h3 class="qa-rec-title">${esc(rec.titulo)}</h3>
          </div>
          <div class="qa-deeplinks">
            <button type="button" class="ops-mini-btn qa-open-file" data-file="${esc(rec.testesPathRel)}" title="Abrir roteiro de testes no editor">📄 Roteiro</button>
            ${rec.especificacaoPathRel ? `<button type="button" class="ops-mini-btn qa-open-file" data-file="${esc(rec.especificacaoPathRel)}" title="Abrir especificação no editor">📋 Especificação</button>` : ''}
          </div>
        </div>

        <div class="qa-progress-wrap">
          <div class="qa-progress-meta">
            <span>Progresso da Homologação</span>
            <strong>${rec.resumo.aprovados}/${rec.resumo.total} cenários aprovados (${pct}%)</strong>
          </div>
          <div class="qa-progress-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
            <div class="qa-progress-fill ${pct === 100 ? 'completo' : ''}" style="width: ${pct}%"></div>
          </div>
        </div>
      </div>

      <div class="qa-ct-list">
        ${ctsHtml}
      </div>

      ${registrosHtml}

      <div class="qa-footer-actions">
        ${isHomologado ? `
          <div class="qa-homologado-banner">
            <span>✅ Homologação formal registrada com sucesso.</span>
            <button type="button" id="btnQaConcluirFase3" class="pixel-btn qa-btn-fase3" ${qaEstado.ocupado ? 'disabled' : ''}>🚀 Concluir Recurso (Fase 3)</button>
          </div>
        ` : `
          <span class="qa-lock-hint">${rec.resumo.prontoParaHomologar ? '🟢 Todos os cenários aprovados — pronto para homologação formal!' : `🔒 ${esc(motivoTrava)}`}</span>
          <button type="button" id="btnQaHomologar" class="pixel-btn qa-btn-homologar" ${btnHomologarDisabled ? 'disabled' : ''} title="${esc(motivoTrava)}">🏆 Homologar Recurso</button>
        `}
      </div>
    `;
  }

  async function atualizarStatusCt(recId, ctId, status, opcoes = {}) {
    if (qaEstado.ocupado) return;
    qaEstado.ocupado = true;

    // Atualização otimista imediata para resposta instantânea ao clique
    const recLocal = qaEstado.roteiros.find((r) => r.rec === recId);
    const ctLocal = recLocal?.cts?.find((c) => c.id === ctId);
    const statusAnterior = ctLocal?.status || null;
    if (ctLocal && recLocal) {
      ctLocal.status = status;
      const aprovados = recLocal.cts.filter((c) => c.status === 'aprovado').length;
      const reprovados = recLocal.cts.filter((c) => c.status === 'reprovado').length;
      const total = recLocal.cts.length;
      recLocal.resumo = {
        ...recLocal.resumo,
        total,
        aprovados,
        reprovados,
        pendentes: total - aprovados - reprovados,
        percentualAprovado: total > 0 ? Math.round((aprovados / total) * 100) : 0,
        prontoParaHomologar: total > 0 && aprovados === total && recLocal.statusHomologacao !== 'homologado'
      };
      if (status === 'reprovado' && !opcoes.observacao) {
        qaEstado.ctObsAberto = `${recId}:${ctId}`;
      }
    }
    renderizarModal();

    let precisaRenderFinal = true;
    try {
      const res = await fetch('/api/qa/ct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rec: recId,
          ctId,
          status,
          observacao: opcoes.observacao || '',
          criarInbox: Boolean(opcoes.criarInbox),
          personaSugerida: opcoes.personaSugerida || 'AGT-001'
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (ctLocal && statusAnterior) ctLocal.status = statusAnterior;
        window.AudioGBA?.playErrorBuzz?.();
        exibirToast(data.erro || 'Não foi possível atualizar o cenário.', 'erro');
        return;
      }

      if (status === 'aprovado') {
        const resumo = data.roteiro?.resumo;
        if (resumo && resumo.total > 0 && resumo.aprovados === resumo.total) {
          window.AudioGBA?.playSuccessFanfare?.();
          window.GruppeEngineAPI?.dispararEmoteAgente?.('AGT-002', '🏆');
        } else {
          window.AudioGBA?.playSelect?.();
          window.GruppeEngineAPI?.dispararEmoteAgente?.('AGT-002', '✅');
        }
      } else if (status === 'reprovado') {
        window.AudioGBA?.playErrorBuzz?.();
        window.GruppeEngineAPI?.dispararEmoteAgente?.('AGT-002', '⚠️');
        if (!opcoes.observacao) {
          qaEstado.ctObsAberto = `${recId}:${ctId}`;
        } else {
          qaEstado.ctObsAberto = null;
          qaEstado.rascunhosObs.delete(`${recId}:${ctId}`);
        }
      } else {
        window.AudioGBA?.playKeyClick?.();
      }

      qaEstado.ocupado = false;
      if (data.estado) {
        receberEstado(data.estado, { forcarRender: true });
        precisaRenderFinal = false;
      }

      if (data.inboxItem) {
        exibirToast(`Apontamento salvo e enviado para a fila (${data.inboxItem.id}).`, 'ok');
      } else if (opcoes.observacao) {
        exibirToast(`Apontamento registrado em ${ctId}.`, 'ok');
      }
    } catch {
      if (ctLocal && statusAnterior) ctLocal.status = statusAnterior;
      window.AudioGBA?.playErrorBuzz?.();
      exibirToast('Falha de comunicação ao salvar cenário.', 'erro');
    } finally {
      qaEstado.ocupado = false;
      if (precisaRenderFinal) {
        renderizarModal();
      }
    }
  }

  async function homologarRecursoAtivo() {
    const rec = obterRoteiroAtivo();
    if (!rec || qaEstado.ocupado) return;
    qaEstado.ocupado = true;
    renderizarModal();

    try {
      const res = await fetch('/api/qa/homologar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rec: rec.rec })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.AudioGBA?.playErrorBuzz?.();
        exibirToast(data.erro || 'Não foi possível homologar o recurso.', 'erro');
        return;
      }
      if (data.estado) {
        receberEstado(data.estado, { silencioso: true });
      }
      window.AudioGBA?.playSuccessFanfare?.();
      window.GruppeEngineAPI?.dispararEmoteAgente?.('AGT-002', '🏆');
      window.GruppeMicroInteracoes?.dispararCelebracao?.(410, 150, 'QA Homologado!');
      window.GruppeNotificacoes?.notificar?.(`qa_homologado_${rec.rec}`, `${rec.rec} homologado!`, 'Pronto para conclusão na Fase 3.');
      exibirToast(`${rec.rec} homologado! Você já pode concluir a entrega na Fase 3.`, 'ok');
    } catch {
      window.AudioGBA?.playErrorBuzz?.();
      exibirToast('Falha ao registrar homologação.', 'erro');
    } finally {
      qaEstado.ocupado = false;
      renderizarModal();
    }
  }

  async function concluirFase3Ativo() {
    const rec = obterRoteiroAtivo();
    if (!rec || qaEstado.ocupado) return;
    qaEstado.ocupado = true;
    renderizarModal();

    try {
      const res = await fetch('/api/qa/concluir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rec: rec.rec })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.AudioGBA?.playErrorBuzz?.();
        exibirToast(data.erro || 'Não foi possível disparar a conclusão.', 'erro');
        return;
      }

      if (data.canal === 'chat_ide') {
        if (data.message) {
          window.GruppeLiveChat?.receberMensagem?.(data.message);
        }
        window.AudioGBA?.playSuccessFanfare?.();
        window.GruppeEngineAPI?.dispararEmoteAgente?.('AGT-002', '🚀');
        exibirToast(`Solicitação enviada ao Chat Ao Vivo da IDE: "${data.prompt}"`, 'ok');
      } else {
        window.AudioGBA?.playSelect?.();
        window.GruppeEngineAPI?.dispararEmoteAgente?.('AGT-002', '📥');
        exibirToast(`Ponte IDE offline — demanda registrada na Fila de Demandas (${data.item?.id || 'Inbox'}) para Sofia.`, 'ok');
      }
    } catch {
      window.AudioGBA?.playErrorBuzz?.();
      exibirToast('Falha ao disparar conclusão do recurso.', 'erro');
    } finally {
      qaEstado.ocupado = false;
      renderizarModal();
    }
  }

  function abrirModal(recPreferido = null) {
    if (!qaEstado.habilitado) return;
    window.GruppeNexusUI?.fecharPopovers?.();
    if (recPreferido) {
      qaEstado.recSelecionado = recPreferido;
    }
    const modal = document.getElementById('qaQuestModal');
    if (!modal) return;
    qaEstado.modalAberto = true;
    modal.classList.remove('hidden');
    renderizarModal();
    window.AudioGBA?.playSelect?.();
  }

  function fecharModal() {
    const modal = document.getElementById('qaQuestModal');
    if (!modal || !qaEstado.modalAberto) return;
    qaEstado.modalAberto = false;
    modal.classList.add('hidden');
    window.AudioGBA?.playKeyClick?.();
  }

  function receberEstado(payload, { forcarRender = false } = {}) {
    if (!payload || typeof payload !== 'object') return;
    const cargaInicialFeita = Boolean(qaEstado.ultimoHashEstado);
    const recsAnteriores = new Set(qaEstado.roteiros.map((r) => r.rec));
    const novoHash = calcularAssinaturaEstado(payload);
    const mudou = novoHash !== qaEstado.ultimoHashEstado || Boolean(payload.habilitado) !== qaEstado.habilitado;
    qaEstado.ultimoHashEstado = novoHash;

    qaEstado.habilitado = Boolean(payload.habilitado);
    qaEstado.perfil = payload.perfil || 'enterprise';
    qaEstado.roteiros = Array.isArray(payload.roteiros) ? payload.roteiros : [];
    if (cargaInicialFeita) {
      for (const r of qaEstado.roteiros) {
        if (!recsAnteriores.has(r.rec)) {
          window.GruppeNotificacoes?.notificar?.(`qa_novo_${r.rec}`, `Novo roteiro QA: ${r.rec}`, 'Aguardando validação na Prancheta QA.');
        }
      }
    }
    qaEstado.resumo = payload.resumo || {
      totalRecursos: qaEstado.roteiros.length,
      totalCts: 0,
      aprovados: 0,
      pendentes: 0,
      reprovados: 0
    };
    if (qaEstado.recSelecionado && !qaEstado.roteiros.some((r) => r.rec === qaEstado.recSelecionado)) {
      qaEstado.recSelecionado = qaEstado.roteiros[0]?.rec || null;
    }
    if (mudou || forcarRender) {
      atualizarGatilhosUI();
      if (qaEstado.modalAberto) {
        renderizarModal();
      }
    }
  }

  async function carregarInicial() {
    try {
      const res = await fetch('/api/qa/roteiros?t=' + Date.now(), { cache: 'no-store' });
      if (res.ok) {
        receberEstado(await res.json());
      }
    } catch {}
  }

  function obterResumoVisual() {
    const pendentesHomologacao = qaEstado.roteiros.filter((r) => r.statusHomologacao !== 'homologado').length;
    return {
      habilitado: qaEstado.habilitado,
      totalRecursos: qaEstado.roteiros.length,
      pendentesHomologacao,
      homologados: qaEstado.roteiros.length - pendentesHomologacao
    };
  }

  function inicializar() {
    const modal = document.getElementById('qaQuestModal');
    const body = document.getElementById('qaQuestBody');

    document.getElementById('btnQaTopbar')?.addEventListener('click', () => abrirModal());
    document.getElementById('btnQaClose')?.addEventListener('click', () => fecharModal());
    modal?.addEventListener('click', (e) => {
      if (e.target && e.target.id === 'qaQuestModal') fecharModal();
    });

    body?.addEventListener('input', (e) => {
      if (e.target?.classList?.contains('qa-obs-input')) {
        const drawer = e.target.closest('.qa-obs-drawer');
        const ctId = drawer?.getAttribute('data-obs-for');
        const rec = obterRoteiroAtivo();
        if (rec && ctId) {
          qaEstado.rascunhosObs.set(`${rec.rec}:${ctId}`, e.target.value);
        }
      }
    });

    body?.addEventListener('click', (e) => {
      const recTab = e.target?.closest?.('[data-qa-rec]');
      if (recTab) {
        qaEstado.recSelecionado = recTab.getAttribute('data-qa-rec');
        qaEstado.ctObsAberto = null;
        renderizarModal();
        window.AudioGBA?.playSelect?.();
        return;
      }

      const openFileBtn = e.target?.closest?.('.qa-open-file');
      if (openFileBtn) {
        const fp = openFileBtn.getAttribute('data-file');
        if (fp) window.GruppeLiveChat?.abrirArquivoNoEditor?.(fp, 1, 1);
        return;
      }

      const ctBtn = e.target?.closest?.('[data-qa-action="status"]');
      if (ctBtn) {
        const rec = obterRoteiroAtivo();
        const ctId = ctBtn.getAttribute('data-ct');
        const status = ctBtn.getAttribute('data-status');
        if (rec && ctId && status) {
          if (status !== 'reprovado' && qaEstado.ctObsAberto === `${rec.rec}:${ctId}`) {
            qaEstado.ctObsAberto = null;
          }
          atualizarStatusCt(rec.rec, ctId, status);
        }
        return;
      }

      const obsCancel = e.target?.closest?.('.qa-obs-cancel');
      if (obsCancel) {
        qaEstado.ctObsAberto = null;
        renderizarModal();
        return;
      }

      const obsSave = e.target?.closest?.('.qa-obs-save');
      if (obsSave) {
        const rec = obterRoteiroAtivo();
        const ctId = obsSave.getAttribute('data-ct');
        const drawer = obsSave.closest('.qa-obs-drawer');
        const obsTxt = drawer?.querySelector('.qa-obs-input')?.value?.trim() || '';
        const criarInbox = Boolean(drawer?.querySelector('.qa-obs-inbox-check')?.checked);
        const personaSugerida = drawer?.querySelector('.qa-obs-persona')?.value || 'AGT-001';
        if (!obsTxt) {
          exibirToast('Digite uma breve observação antes de registrar o apontamento.', 'erro');
          return;
        }
        if (rec && ctId) {
          atualizarStatusCt(rec.rec, ctId, 'reprovado', {
            observacao: obsTxt,
            criarInbox,
            personaSugerida
          });
        }
        return;
      }

      if (e.target?.closest?.('#btnQaHomologar')) {
        homologarRecursoAtivo();
        return;
      }

      if (e.target?.closest?.('#btnQaConcluirFase3')) {
        concluirFase3Ativo();
      }
    });

    carregarInicial();
  }

  window.GruppeQA = {
    abrirModal,
    fecharModal,
    receberEstado,
    carregarInicial,
    obterResumoVisual,
    isHabilitado: () => qaEstado.habilitado,
    isModalAberto: () => qaEstado.modalAberto,
    obterEstado: () => ({ ...qaEstado, roteiros: [...qaEstado.roteiros] })
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializar);
  } else {
    inicializar();
  }
})();
