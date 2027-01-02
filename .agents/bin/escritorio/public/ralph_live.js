/* Observabilidade em Tempo Real do Ralph Loop (Stepper + Console Ao Vivo + Pausa Controlada — Item 4.5.7). */
(function () {
  const PERSONAS = {
    'AGT-001': '🛠️ Alex Builder',
    'AGT-002': '🔍 Sofia Auditore',
    'AGT-003': '📋 Helena Spec',
    'AGT-004': '🏛️ Marcus Arch',
    'AGT-005': '🎨 Maya Design',
    'AGT-006': '📱 Nora Nexus',
    'AGT-007': '🔎 Dante Scout'
  };

  const ETAPAS_STEPPER = [
    { id: 'preparando', label: 'Preparando' },
    { id: 'executando', label: 'Agente Executando' },
    { id: 'verificando', label: 'Verify-and-Heal' },
    { id: 'final', label: 'Concluído / Rollback' }
  ];

  const store = {
    events: [],
    state: {
      status: 'ocioso',
      etapa: 'preparando',
      itemId: null,
      persona: null,
      texto: '',
      indice: 0,
      total: 0,
      tentativa: 0,
      maxRetries: 3,
      tier: null,
      model: null,
      iniciadoEm: null,
      finalizadoEm: null,
      motivo: null,
      progresso: {
        percentual: 0,
        passo: 0,
        total: 0,
        etapaTexto: '',
        origem: 'orquestrador',
        indeterminado: false
      },
      pauseSolicitada: false
    },
    filtro: 'tudo', // 'tudo' | 'marcos' | 'erros'
    pausaOcupada: false,
    handoffAberto: false,
    handoffContexto: null,
    handoffOcupado: false,
    handoffFeedback: null,
    instancias: []
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isAtivo(status) {
    return ['preparando', 'em_execucao', 'verificando'].includes(status);
  }

  function formatarDuracao(inicioIso, fimIso) {
    if (!inicioIso) return '00:00';
    const ini = Date.parse(inicioIso);
    if (!Number.isFinite(ini)) return '00:00';
    const fim = fimIso ? Date.parse(fimIso) : Date.now();
    const segs = Math.max(0, Math.floor(((Number.isFinite(fim) ? fim : Date.now()) - ini) / 1000));
    const mm = String(Math.floor(segs / 60)).padStart(2, '0');
    const ss = String(segs % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function isEventoErro(ev) {
    if (!ev) return false;
    if (ev.tipo === 'stderr') return true;
    if (ev.tipo === 'evento') {
      if (ev.evento === 'rollback_safepoint' || ev.evento === 'circuit_breaker') return true;
      if (ev.evento === 'verificacao' && ev.fase === 'fim' && ev.ok === false) return true;
      if (ev.evento === 'fim_run' && ev.resultado !== 'ok' && ev.resultado !== 'pausado') return true;
      return false;
    }
    return /\b(error|erro|fail|failed|falha|exception)\b|✖|❌/i.test(String(ev.linha || ''));
  }

  function filtrarEventos(lista, filtro) {
    if (filtro === 'marcos') return lista.filter((ev) => ev.tipo === 'evento');
    if (filtro === 'erros') return lista.filter(isEventoErro);
    return lista;
  }

  function descreverEvento(ev) {
    if (!ev) return { cls: 'ralph-line', tag: 'LOG', texto: '' };
    if (ev.tipo !== 'evento') {
      const err = isEventoErro(ev);
      const prefixo = ev.id ? `[${ev.id}#${ev.tentativa || 1}] ` : '';
      return {
        cls: err ? 'ralph-line ralph-line-err' : 'ralph-line',
        tag: ev.tipo === 'stderr' ? 'ERR' : 'OUT',
        texto: `${prefixo}${ev.linha || ''}`
      };
    }

    switch (ev.evento) {
      case 'inicio_run':
        return { cls: 'ralph-line ralph-line-marco', tag: 'INÍCIO', texto: `Execução iniciada (${ev.provider || 'padrão'})` };
      case 'inicio_item':
        return {
          cls: 'ralph-line ralph-line-marco',
          tag: 'ITEM',
          texto: `${ev.id || '—'} (${ev.indice || 1}/${ev.total || 1}) · ${PERSONAS[ev.persona] || ev.persona || 'Equipe'} — ${ev.texto || ''}`
        };
      case 'iteracao':
        return {
          cls: 'ralph-line ralph-line-marco',
          tag: 'EXEC',
          texto: `${ev.id || '—'} · Tentativa ${ev.tentativa || 1}/${ev.maxRetries || 3} · ${ev.tier || 'balanced'}${ev.model ? ` (${ev.model})` : ''}`
        };
      case 'progresso': {
        const etapaParte = Number(ev.total) > 0 ? `Etapa ${ev.passo || 0}/${ev.total}` : 'Progresso';
        const pctParte = Number.isFinite(Number(ev.percentual)) ? `${Math.round(Number(ev.percentual))}%` : '';
        return {
          cls: 'ralph-line ralph-line-prog',
          tag: 'PROG',
          texto: `${ev.id || '—'} · ${etapaParte}${pctParte ? ` (${pctParte})` : ''}${ev.etapa ? ` — ${ev.etapa}` : ''}`
        };
      }
      case 'verificacao':
        if (ev.fase === 'inicio') {
          return { cls: 'ralph-line ralph-line-marco', tag: 'VERIFY', texto: `${ev.id || '—'} · Executando Verify-and-Heal...` };
        }
        if (ev.ok) {
          return { cls: 'ralph-line ralph-line-ok', tag: 'OK', texto: `${ev.id || '—'} · Verificação aprovada` };
        }
        return {
          cls: 'ralph-line ralph-line-err',
          tag: 'FALHA',
          texto: `${ev.id || '—'} · ${(ev.falhas || []).map((f) => `${f.etapa || 'check'}: ${f.erro || ''}`).join(' | ') || 'falha na verificação'}`
        };
      case 'rollback_safepoint':
        return {
          cls: 'ralph-line ralph-line-warn',
          tag: 'ROLLBACK',
          texto: `${ev.id || '—'} · Safe-Point restaurado (${ev.motivo || 'falha'})${ev.erro ? ` — ${ev.erro}` : ''}`
        };
      case 'concluida':
        return {
          cls: 'ralph-line ralph-line-ok',
          tag: 'CONCLUÍDA',
          texto: `${ev.id || '—'} concluída em ${ev.tentativas || 1} tentativa(s)`
        };
      case 'circuit_breaker':
        return {
          cls: 'ralph-line ralph-line-warn',
          tag: 'PARADA',
          texto: `${ev.id || '—'} · Interrupção segura (${ev.motivo || 'circuit_breaker'})`
        };
      case 'fim_run':
        return {
          cls: ev.resultado === 'ok' ? 'ralph-line ralph-line-ok' : 'ralph-line ralph-line-warn',
          tag: 'FIM',
          texto: `Ciclo finalizado (${ev.resultado || 'ok'}) · ${ev.processados || 0} item(ns) processado(s)`
        };
      default:
        return { cls: 'ralph-line ralph-line-marco', tag: 'EVENTO', texto: JSON.stringify(ev) };
    }
  }

  function resolverEstadoPasso(stepId, st) {
    const ativo = isAtivo(st.status);
    if (st.status === 'ocioso' && !st.itemId) return 'idle';
    const ordem = { preparando: 0, executando: 1, verificando: 2, concluido: 3, rollback: 3 };
    const idxAtual = ordem[st.etapa] ?? 0;

    if (stepId === 'final') {
      if (st.etapa === 'concluido' || st.status === 'concluida') return 'done-ok';
      if (st.etapa === 'rollback' || st.status === 'rollback' || st.status === 'bloqueada') return 'done-err';
      if (st.status === 'pausado') return 'done-warn';
      return 'pending';
    }
    const idxPasso = ordem[stepId] ?? 0;
    if (idxPasso < idxAtual) return 'done';
    if (idxPasso === idxAtual) return ativo ? 'active' : 'done';
    return 'pending';
  }

  function labelStatusGeral(st) {
    switch (st.status) {
      case 'preparando': return 'Preparando';
      case 'em_execucao': return 'Executando';
      case 'verificando': return 'Verificando';
      case 'concluida': return 'Concluído';
      case 'rollback': return 'Rollback';
      case 'pausado': return 'Pausado';
      case 'bloqueada': return 'Bloqueado';
      default: return 'Ocioso';
    }
  }

  function montarMarkupEstrutura(scope) {
    return `
      <div class="ralph-panel" data-ralph-scope="${scope}">
        <div class="ralph-stepper-header">
          <div class="ralph-meta-grid">
            <div class="ralph-meta-cell">
              <span class="ralph-meta-lbl">Item</span>
              <strong class="ralph-val-item">—</strong>
            </div>
            <div class="ralph-meta-cell">
              <span class="ralph-meta-lbl">Persona</span>
              <strong class="ralph-val-persona">—</strong>
            </div>
            <div class="ralph-meta-cell">
              <span class="ralph-meta-lbl">Fila</span>
              <strong class="ralph-val-fila">0/0 itens</strong>
            </div>
            <div class="ralph-meta-cell">
              <span class="ralph-meta-lbl">Tentativa</span>
              <strong class="ralph-val-tentativa">0/3</strong>
            </div>
            <div class="ralph-meta-cell">
              <span class="ralph-meta-lbl">Tier / Modelo</span>
              <strong class="ralph-val-modelo">—</strong>
            </div>
            <div class="ralph-meta-cell">
              <span class="ralph-meta-lbl">Tempo</span>
              <strong class="ralph-val-tempo">00:00</strong>
            </div>
          </div>

          <div class="ralph-stepper-track" role="status" aria-label="Etapa atual do Ralph Loop"></div>

          <div class="ralph-progress-wrap" data-ralph-progress-state="idle">
            <div class="ralph-progress-meta">
              <span class="ralph-progress-etapa">Aguardando execução</span>
              <span class="ralph-progress-nums">0%</span>
            </div>
            <div class="ralph-progress-track" role="progressbar" aria-label="Progresso da tarefa atual no Ralph Loop" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
              <div class="ralph-progress-fill" style="width: 0%"></div>
            </div>
          </div>
        </div>

        <div class="ralph-toolbar">
          <div class="ralph-filters" role="group" aria-label="Filtrar saída do Ralph Loop">
            <button type="button" class="ralph-filter-btn ativo" data-ralph-filter="tudo">Tudo</button>
            <button type="button" class="ralph-filter-btn" data-ralph-filter="marcos">Marcos</button>
            <button type="button" class="ralph-filter-btn" data-ralph-filter="erros">Erros</button>
          </div>
          <div class="ralph-toolbar-actions">
            <button type="button" class="ops-mini-btn ralph-open-prompt" title="Abrir prompt atual na IDE">📄 Prompt</button>
            <button type="button" class="ops-mini-btn ralph-open-handoff" title="Abrir Handoff Interativo e controles de destravamento">📋 Handoff</button>
            <button type="button" class="ops-mini-btn ralph-copy-btn" title="Copiar log exibido">📋 Copiar log</button>
            <button type="button" class="ops-mini-btn ralph-resume-scroll hidden" title="Retomar rolagem automática">⬇ Fim</button>
            <button type="button" class="ralph-pause-btn" title="Pausar com segurança antes de iniciar o próximo item">⏸️ Pausar após item atual</button>
          </div>
        </div>

        <div class="ralph-console-output" aria-live="polite"></div>
      </div>
    `;
  }

  function inicializarContainer(container, scope) {
    if (!container) return null;
    container.innerHTML = montarMarkupEstrutura(scope);
    const consoleEl = container.querySelector('.ralph-console-output');
    const resumeBtn = container.querySelector('.ralph-resume-scroll');
    const inst = {
      scope,
      container,
      consoleEl,
      resumeBtn,
      autoScroll: true
    };

    consoleEl?.addEventListener('scroll', () => {
      const dist = consoleEl.scrollHeight - consoleEl.scrollTop - consoleEl.clientHeight;
      inst.autoScroll = dist <= 28;
      resumeBtn?.classList.toggle('hidden', inst.autoScroll);
    });

    resumeBtn?.addEventListener('click', () => {
      inst.autoScroll = true;
      resumeBtn.classList.add('hidden');
      if (consoleEl) consoleEl.scrollTop = consoleEl.scrollHeight;
    });

    container.querySelectorAll('.ralph-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.filtro = btn.getAttribute('data-ralph-filter') || 'tudo';
        renderizarTodas();
        window.AudioGBA?.playSelect?.();
      });
    });

    container.querySelector('.ralph-open-prompt')?.addEventListener('click', () => {
      window.GruppeLiveChat?.abrirArquivoNoEditor?.('.agents/ralph_prompt.md', 1, 1);
    });
    container.querySelector('.ralph-open-handoff')?.addEventListener('click', () => {
      abrirModalHandoff();
    });
    container.querySelector('.ralph-copy-btn')?.addEventListener('click', (e) => {
      copiarLog(e.currentTarget);
    });
    container.querySelector('.ralph-pause-btn')?.addEventListener('click', () => {
      alternarPausaControlada();
    });

    return inst;
  }

  async function copiarTextoAreaTransferenciaSeguro(texto) {
    const conteudo = String(texto ?? '');
    if (!conteudo) return false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(conteudo);
        return true;
      } catch {}
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = conteudo;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '-9999px';
      ta.style.opacity = '0';
      const modal = document.getElementById('ralphHandoffModal');
      const host = modal && !modal.classList.contains('hidden') ? modal : document.body;
      host.appendChild(ta);
      ta.focus({ preventScroll: true });
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      const ok = Boolean(document.execCommand('copy'));
      host.removeChild(ta);
      if (ok) return true;
    } catch {}
    return false;
  }

  async function copiarLog(btn) {
    const filtrados = filtrarEventos(store.events, store.filtro);
    const linhas = filtrados.map((ev) => {
      const hora = ev.ts ? new Date(ev.ts).toLocaleTimeString('pt-BR', { hour12: false }) : '--:--:--';
      const d = descreverEvento(ev);
      return `[${hora}] [${d.tag}] ${d.texto}`;
    });
    const texto = linhas.join('\n') || 'Sem registros no momento.';
    const ok = await copiarTextoAreaTransferenciaSeguro(texto);
    if (ok) {
      if (btn) {
        const orig = btn.dataset.origLabel || btn.textContent;
        btn.dataset.origLabel = orig;
        btn.textContent = '✓ Copiado';
        setTimeout(() => { btn.textContent = orig; }, 1600);
      }
      window.AudioGBA?.playSelect?.();
    } else {
      window.AudioGBA?.playErrorBuzz?.();
    }
  }

  async function alternarPausaControlada() {
    if (store.pausaOcupada) return;
    store.pausaOcupada = true;
    renderizarCabecalhos();
    try {
      const cancelar = Boolean(store.state.pauseSolicitada);
      const res = await fetch('/api/ralph/pause', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cancelar })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.state) {
        receberStream({ kind: 'snapshot', events: data.events, state: data.state }, { silencioso: true });
      }
      window.AudioGBA?.playSelect?.();
    } catch {
      window.AudioGBA?.playErrorBuzz?.();
    } finally {
      store.pausaOcupada = false;
      renderizarCabecalhos();
    }
  }

  function renderizarCabecalhos() {
    const st = store.state;
    const duracao = formatarDuracao(st.iniciadoEm, isAtivo(st.status) ? null : st.finalizadoEm);
    const personaLabel = st.persona ? (PERSONAS[st.persona] || st.persona) : '—';
    const modeloLabel = st.tier
      ? (st.model ? `${st.tier} · ${st.model}` : st.tier)
      : '—';
    const filaLabel = `${st.indice || 0}/${st.total || 0} itens`;
    const tentativaLabel = `${st.tentativa || 0}/${st.maxRetries || 3}`;

    const stepsHtml = ETAPAS_STEPPER.map((step, i) => {
      const cls = resolverEstadoPasso(step.id, st);
      const sep = i < ETAPAS_STEPPER.length - 1 ? '<span class="ralph-step-arrow" aria-hidden="true">→</span>' : '';
      const label = step.id === 'final'
        ? (st.etapa === 'rollback' || st.status === 'rollback' || st.status === 'bloqueada'
            ? 'Rollback'
            : (st.status === 'pausado' ? 'Pausado' : 'Concluído'))
        : step.label;
      return `<span class="ralph-step step-${cls}"><span class="ralph-step-dot"></span>${esc(label)}</span>${sep}`;
    }).join('');

    const badgeText = `<span class="ralph-status-pill status-${esc(st.status)}">${esc(labelStatusGeral(st))}</span>`;
    const ativo = isAtivo(st.status);
    const prog = st.progresso || {};
    const isIdle = st.status === 'ocioso' && !st.itemId;
    const pct = isIdle ? 0 : Math.max(0, Math.min(100, Math.round(Number(prog.percentual) || 0)));
    const progressState = isIdle
      ? 'idle'
      : (st.status === 'rollback' || st.status === 'bloqueada'
          ? 'err'
          : (st.status === 'pausado'
              ? 'warn'
              : (st.status === 'concluida'
                  ? 'done'
                  : (st.status === 'em_execucao' && prog.indeterminado ? 'indeterminate' : 'active'))));
    const etapaLabel = isIdle ? 'Aguardando execução' : (prog.etapaTexto || labelStatusGeral(st));
    const numsLabel = isIdle
      ? '0%'
      : (Number(prog.total) > 0
          ? `Etapa ${prog.passo || 0}/${prog.total} · ${pct}%`
          : (progressState === 'indeterminate' ? `~${pct}% · em andamento` : `${pct}%`));

    for (const inst of store.instancias) {
      const c = inst.container;
      c.querySelector('.ralph-val-item').textContent = st.itemId || 'Ocioso';
      c.querySelector('.ralph-val-item').title = st.texto || '';
      c.querySelector('.ralph-val-persona').textContent = personaLabel;
      c.querySelector('.ralph-val-fila').textContent = filaLabel;
      c.querySelector('.ralph-val-tentativa').textContent = tentativaLabel;
      c.querySelector('.ralph-val-modelo').textContent = modeloLabel;
      c.querySelector('.ralph-val-tempo').textContent = duracao;
      c.querySelector('.ralph-stepper-track').innerHTML = `${stepsHtml}${badgeText}`;

      const progWrap = c.querySelector('.ralph-progress-wrap');
      if (progWrap) {
        progWrap.setAttribute('data-ralph-progress-state', progressState);
        const etapaEl = progWrap.querySelector('.ralph-progress-etapa');
        const numsEl = progWrap.querySelector('.ralph-progress-nums');
        const trackEl = progWrap.querySelector('.ralph-progress-track');
        const fillEl = progWrap.querySelector('.ralph-progress-fill');
        if (etapaEl) {
          etapaEl.textContent = etapaLabel;
          etapaEl.title = etapaLabel;
        }
        if (numsEl) numsEl.textContent = numsLabel;
        if (trackEl) trackEl.setAttribute('aria-valuenow', String(pct));
        if (fillEl) fillEl.style.width = `${pct}%`;
      }

      c.querySelectorAll('.ralph-filter-btn').forEach((btn) => {
        btn.classList.toggle('ativo', btn.getAttribute('data-ralph-filter') === store.filtro);
      });

      const pauseBtn = c.querySelector('.ralph-pause-btn');
      if (pauseBtn) {
        pauseBtn.disabled = store.pausaOcupada;
        pauseBtn.classList.toggle('pausa-ativa', Boolean(st.pauseSolicitada));
        pauseBtn.textContent = st.pauseSolicitada
          ? '⏸️ Pausa agendada (Cancelar)'
          : '⏸️ Pausar após item atual';
      }

      const handoffBtn = c.querySelector('.ralph-open-handoff');
      if (handoffBtn) {
        const travado = Boolean(
          (store.handoffContexto?.itensTravados?.length || 0) > 0 ||
          ['aguardando_humano', 'bloqueada'].includes(store.handoffContexto?.estadoEfetivo) ||
          st.status === 'bloqueada'
        );
        handoffBtn.classList.toggle('handoff-alerta', travado);
        handoffBtn.textContent = travado ? '📋 Handoff ⚠️' : '📋 Handoff';
      }
    }

    document.getElementById('pcLedLoop')?.classList.toggle('busy', ativo);
    const dotDock = document.getElementById('dockRalphLiveDot');
    if (dotDock) dotDock.classList.toggle('hidden', !ativo);

    const mostrarBadgeAba = ativo || (Boolean(st.itemId) && st.status === 'concluida');
    const textoBadgeAba = progressState === 'indeterminate' ? `~${pct}%` : `${pct}%`;
    const titleBadgeAba = Number(prog.total) > 0
      ? `${etapaLabel} (Etapa ${prog.passo || 0}/${prog.total})`
      : etapaLabel;
    ['dockRalphProgressBadge', 'pcRalphProgressBadge'].forEach((badgeId) => {
      const el = document.getElementById(badgeId);
      if (!el) return;
      el.classList.toggle('hidden', !mostrarBadgeAba);
      el.classList.toggle('is-indeterminate', progressState === 'indeterminate');
      el.classList.toggle('is-done', progressState === 'done');
      el.textContent = textoBadgeAba;
      el.title = titleBadgeAba;
    });
  }

  function renderizarConsole() {
    const filtrados = filtrarEventos(store.events, store.filtro);
    const html = filtrados.length === 0
      ? '<div class="ralph-empty">Aguardando execução do Ralph Loop (<code>npm run nexus:ralph</code>).</div>'
      : filtrados.slice(-500).map((ev) => {
          const hora = ev.ts ? new Date(ev.ts).toLocaleTimeString('pt-BR', { hour12: false }) : '--:--:--';
          const info = descreverEvento(ev);
          return `<div class="${info.cls}"><span class="ralph-ts">${esc(hora)}</span><span class="ralph-tag">${esc(info.tag)}</span><span class="ralph-msg">${esc(info.texto)}</span></div>`;
        }).join('');

    for (const inst of store.instancias) {
      if (!inst.consoleEl) continue;
      inst.consoleEl.innerHTML = html;
      if (inst.autoScroll) {
        inst.consoleEl.scrollTop = inst.consoleEl.scrollHeight;
      }
      inst.resumeBtn?.classList.toggle('hidden', inst.autoScroll);
    }
  }

  function renderizarTodas() {
    renderizarCabecalhos();
    renderizarConsole();
  }

  function notificarFeedbackAoVivo(ev) {
    if (!ev || ev.tipo !== 'evento') return;
    const persona = ev.persona || store.state.persona || 'AGT-001';
    if (ev.evento === 'concluida') {
      window.AudioGBA?.playSuccessFanfare?.();
      window.GruppeEngineAPI?.dispararEmoteAgente?.(persona, '✅');
      window.GruppeMicroInteracoes?.dispararCelebracao?.(600, 220, `Ralph concluiu ${ev.id || 'entrega'}!`);
      window.GruppeNotificacoes?.notificar?.(`ralph_ok_${ev.id || 'item'}`, `Ralph concluiu ${ev.id || 'entrega'}`, `Finalizado em ${ev.tentativas || 1} tentativa(s).`);
      window.GruppeNexusUI?.notificarEventoDock?.({
        icone: '⚡',
        autor: `Ralph (${ev.id || 'Item'})`,
        texto: `Entrega concluída em ${ev.tentativas || 1} tentativa(s)`
      });
    } else if (ev.evento === 'rollback_safepoint' || ev.evento === 'circuit_breaker') {
      window.AudioGBA?.playErrorBuzz?.();
      window.GruppeEngineAPI?.dispararEmoteAgente?.(persona, '⚠️');
      window.GruppeNotificacoes?.notificar?.(`ralph_alerta_${ev.id || 'item'}`, `Ralph pausou/bloqueou (${ev.id || 'Item'})`, ev.motivo || 'Verifique o Handoff Interativo.');
      window.GruppeNexusUI?.notificarEventoDock?.({
        icone: '⚠️',
        autor: `Ralph (${ev.id || 'Item'})`,
        texto: ev.evento === 'rollback_safepoint'
          ? `Rollback executado (${ev.motivo || 'verificação'})`
          : `Pausa/bloqueio (${ev.motivo || 'circuit_breaker'})`
      });
    }
  }

  function receberStream(payload, { silencioso = false } = {}) {
    if (!payload || typeof payload !== 'object') return;
    if (payload.kind === 'snapshot') {
      if (Array.isArray(payload.events)) {
        store.events = payload.events.slice(-500);
      }
      if (payload.state) {
        store.state = { ...store.state, ...payload.state };
      }
      window.GruppeClima?.atualizarSaudeAmbiente?.({
        ralphBloqueado: ['bloqueada', 'pausado', 'aguardando_humano'].includes(store.state.status)
      });
      renderizarTodas();
      return;
    }

    if (payload.kind === 'event' && payload.event) {
      store.events.push(payload.event);
      if (store.events.length > 500) {
        store.events.splice(0, store.events.length - 500);
      }
      if (payload.state) {
        store.state = { ...store.state, ...payload.state };
      }
      window.GruppeClima?.atualizarSaudeAmbiente?.({
        ralphBloqueado: ['bloqueada', 'pausado', 'aguardando_humano'].includes(store.state.status)
      });
      renderizarTodas();
      if (!silencioso) {
        notificarFeedbackAoVivo(payload.event);
      }
    }
  }

  async function carregarInicial() {
    try {
      const res = await fetch('/api/ralph/live?t=' + Date.now(), { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        receberStream({ kind: 'snapshot', events: data.events, state: data.state }, { silencioso: true });
      }
    } catch {}
  }

  function labelEstadoHandoff(estado) {
    switch (estado) {
      case 'aguardando_humano': return 'Aguardando Aprovação Humana';
      case 'bloqueada': return 'Bloqueada (Limite de Tentativas)';
      case 'em_execucao': return 'Em Execução';
      case 'concluido':
      case 'concluida': return 'Concluído';
      default: return 'Ocioso / Livre';
    }
  }

  function renderizarModalHandoff() {
    const body = document.getElementById('ralphHandoffBody');
    if (!body) return;
    const ctx = store.handoffContexto;
    if (!ctx) {
      body.innerHTML = '<div class="ralph-empty">Carregando dados do handoff…</div>';
      return;
    }

    const h = ctx.handoff || {};
    const item = ctx.itemInbox || null;
    const estadoEf = ctx.estadoEfetivo || h.estado || 'ocioso';
    const tarefaId = h.tarefa_id || item?.id || '—';
    const persona = h.persona || item?.personaSugerida || null;
    const personaLabel = persona ? (PERSONAS[persona] || persona) : '—';
    const subtarefas = Array.isArray(h.subtarefas_concluidas) ? h.subtarefas_concluidas : [];
    const arquivos = Array.isArray(h.arquivos_modificados) ? h.arquivos_modificados : [];
    const decisoes = Array.isArray(h.decisoes_tomadas) ? h.decisoes_tomadas : [];
    const falhas = Array.isArray(h.failed_attempts) ? h.failed_attempts : [];
    const isConcluidoEstado = ['concluido', 'concluida'].includes(estadoEf) || item?.status === 'concluida';
    const temPendenciaTravada = Boolean(
      ['aguardando_humano', 'bloqueada', 'em_execucao'].includes(estadoEf) ||
      (ctx.itensTravados && ctx.itensTravados.length > 0)
    );
    const podeConcluir = Boolean(
      tarefaId !== '—' &&
      ((!isConcluidoEstado && (temPendenciaTravada || Boolean(item))) || ctx.safePointAtivo)
    );
    const podeReenfileirar = Boolean(
      tarefaId !== '—' &&
      (temPendenciaTravada || isConcluidoEstado || Boolean(item))
    );
    const notaEstadoDestravamento = isConcluidoEstado
      ? 'Este item já está concluído; caso precise reabri-lo, registre a decisão abaixo para retorná-lo a pendente.'
      : (!podeConcluir && !podeReenfileirar ? 'Nenhuma tarefa ativa ou travada no momento.' : '');

    const feedbackHtml = store.handoffFeedback
      ? `<div class="ralph-handoff-feedback tipo-${esc(store.handoffFeedback.tipo)}">${esc(store.handoffFeedback.texto)}</div>`
      : '';

    const itensTravadosHtml = (ctx.itensTravados || []).length > 1
      ? `<div class="ralph-handoff-section">
          <div class="ralph-handoff-section-title">⚠️ Itens aguardando intervenção (${ctx.itensTravados.length})</div>
          <ul class="ralph-handoff-list">${ctx.itensTravados.map((it) => `<li><strong>${esc(it.id)}</strong> (${esc(labelEstadoHandoff(it.status))}) — ${esc(it.texto)}</li>`).join('')}</ul>
        </div>`
      : '';

    const subtarefasHtml = subtarefas.length > 0
      ? `<ul class="ralph-handoff-checklist">${subtarefas.map((s) => `<li>✅ ${esc(s)}</li>`).join('')}</ul>`
      : '<div class="ralph-handoff-muted">Nenhuma subtarefa concluída registrada ainda.</div>';

    const arquivosHtml = arquivos.length > 0
      ? `<div class="ralph-handoff-files">${arquivos.map((arq) => `<button type="button" class="live-file-link" data-file-path="${esc(arq)}" data-file-line="1" title="Abrir arquivo na IDE">📄 ${esc(arq)}</button>`).join('')}</div>`
      : '<div class="ralph-handoff-muted">Nenhum arquivo modificado listado no handoff.</div>';

    const falhasHtml = falhas.length > 0
      ? `<div class="ralph-handoff-failures">${falhas.map((f) => `
          <div class="ralph-handoff-failure-item">
            <div class="ralph-handoff-failure-head"><strong>Tentativa #${esc(f.attempt)}</strong> · ${esc(f.approach || 'Abordagem anterior')}</div>
            <div class="ralph-handoff-failure-err">${esc(f.error_signature || 'Falha sem assinatura')}</div>
            ${f.why_it_failed ? `<div class="ralph-handoff-failure-why">${esc(f.why_it_failed)}</div>` : ''}
          </div>
        `).join('')}</div>`
      : '<div class="ralph-handoff-muted">Nenhuma tentativa com falha registrada.</div>';

    const decisoesHtml = decisoes.length > 0
      ? `<ul class="ralph-handoff-list">${decisoes.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>`
      : '';

    body.innerHTML = `
      ${feedbackHtml}
      <div class="ralph-handoff-summary">
        <div class="ralph-handoff-badges">
          <span class="ralph-handoff-badge estado-${esc(estadoEf)}">${esc(labelEstadoHandoff(estadoEf))}</span>
          <span class="ralph-handoff-pill">Tarefa: <strong>${esc(tarefaId)}</strong></span>
          <span class="ralph-handoff-pill">Persona: <strong>${esc(personaLabel)}</strong></span>
          <span class="ralph-handoff-pill">Iteração: <strong>${esc(h.iteracao ?? 0)}</strong></span>
          <span class="ralph-handoff-pill ${ctx.safePointAtivo ? 'sp-ativo' : ''}">Ponto de Segurança: <strong>${ctx.safePointAtivo ? 'Ativo' : 'Nenhum'}</strong></span>
        </div>
        ${item?.texto ? `<div class="ralph-handoff-demanda"><strong>Demanda:</strong> ${esc(item.texto)}</div>` : ''}
        <div class="ralph-handoff-motivo ${['aguardando_humano', 'bloqueada'].includes(estadoEf) ? 'alerta' : ''}">
          <div class="ralph-handoff-section-title">📌 Motivo / Próximo Passo Exato</div>
          <div>${esc(h.proximo_passo_exato || 'Nenhum bloqueio ou próximo passo pendente no momento.')}</div>
        </div>
      </div>

      ${itensTravadosHtml}

      <div class="ralph-handoff-grid">
        <div class="ralph-handoff-section">
          <div class="ralph-handoff-section-title">✅ Subtarefas Concluídas (${subtarefas.length})</div>
          ${subtarefasHtml}
        </div>
        <div class="ralph-handoff-section">
          <div class="ralph-handoff-section-title">📁 Arquivos Modificados (${arquivos.length})</div>
          ${arquivosHtml}
        </div>
      </div>

      <div class="ralph-handoff-section">
        <div class="ralph-handoff-section-title">⚠️ Histórico de Tentativas com Falha (${falhas.length})</div>
        ${falhasHtml}
      </div>

      ${decisoesHtml ? `<div class="ralph-handoff-section"><div class="ralph-handoff-section-title">🧭 Decisões Registradas</div>${decisoesHtml}</div>` : ''}

      <div class="ralph-handoff-section">
        <div class="ralph-handoff-prompt-head">
          <span class="ralph-handoff-section-title">🤖 Sugestão de Prompt para Resolução via LLM</span>
          <div class="ralph-handoff-prompt-actions">
            <button type="button" id="btnHandoffCopyPrompt" class="ops-mini-btn">📋 Copiar prompt de resolução</button>
            <button type="button" id="btnHandoffSendPrompt" class="ops-mini-btn">💬 Enviar para IDE</button>
          </div>
        </div>
        <pre id="ralphHandoffPromptPreview" class="ralph-handoff-prompt-box">${esc(ctx.promptSugerido || '')}</pre>
      </div>

      <div class="ralph-handoff-section ralph-handoff-unlock-box">
        <div class="ralph-handoff-section-title">🔓 Controles Diretos de Destravamento</div>
        ${notaEstadoDestravamento ? `<div class="ralph-handoff-unlock-hint">${esc(notaEstadoDestravamento)}</div>` : ''}
        <label class="ralph-handoff-label" for="ralphHandoffDecisaoInput">Decisão ou orientação humana (opcional ao concluir; recomendada ao retornar para pendente):</label>
        <textarea id="ralphHandoffDecisaoInput" class="ralph-handoff-textarea" rows="2" placeholder="Ex.: Aprovo a alteração no fluxo de CI; prossiga com a validação final..." ${store.handoffOcupado || (!podeConcluir && !podeReenfileirar) ? 'disabled' : ''}></textarea>
        <div class="ralph-handoff-unlock-actions">
          <button type="button" id="btnHandoffReenfileirar" class="pixel-btn ralph-handoff-btn-warn" ${!podeReenfileirar || store.handoffOcupado ? 'disabled' : ''}>🔄 Registrar decisão e retornar para pendente</button>
          <button type="button" id="btnHandoffConcluir" class="pixel-btn ralph-handoff-btn-ok" ${!podeConcluir || store.handoffOcupado ? 'disabled' : ''}>✅ Concluir item${ctx.safePointAtivo ? ' e confirmar ponto de segurança' : ''}</button>
        </div>
      </div>
    `;

    body.querySelector('#btnHandoffCopyPrompt')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const textoPrompt = ctx.promptSugerido || body.querySelector('#ralphHandoffPromptPreview')?.textContent || '';
      const ok = await copiarTextoAreaTransferenciaSeguro(textoPrompt);
      if (ok) {
        const orig = btn.dataset.origLabel || btn.textContent;
        btn.dataset.origLabel = orig;
        btn.textContent = '✓ Prompt copiado!';
        store.handoffFeedback = { tipo: 'ok', texto: 'Prompt de resolução copiado para a área de transferência.' };
        let fb = body.querySelector('.ralph-handoff-feedback');
        if (!fb) {
          fb = document.createElement('div');
          body.prepend(fb);
        }
        fb.className = 'ralph-handoff-feedback tipo-ok';
        fb.textContent = store.handoffFeedback.texto;
        setTimeout(() => { btn.textContent = orig; }, 1800);
        window.AudioGBA?.playSelect?.();
      } else {
        const preview = body.querySelector('#ralphHandoffPromptPreview');
        if (preview && window.getSelection) {
          try {
            const range = document.createRange();
            range.selectNodeContents(preview);
            const sel = window.getSelection();
            sel?.removeAllRanges();
            sel?.addRange(range);
          } catch {}
        }
        store.handoffFeedback = { tipo: 'erro', texto: 'Não foi possível copiar automaticamente; o prompt foi selecionado para cópia manual (Ctrl+C).' };
        window.AudioGBA?.playErrorBuzz?.();
        renderizarModalHandoff();
      }
    });

    body.querySelector('#btnHandoffSendPrompt')?.addEventListener('click', async () => {
      if (!ctx.promptSugerido) return;
      await window.GruppeLiveChat?.enviarMensagemChatAoVivo?.(null, {
        texto: ctx.promptSugerido,
        personaId: persona || 'AGT-001'
      });
      store.handoffFeedback = { tipo: 'ok', texto: 'Prompt enviado para o chat da IDE.' };
      renderizarModalHandoff();
    });

    body.querySelector('#btnHandoffReenfileirar')?.addEventListener('click', () => {
      const decisao = body.querySelector('#ralphHandoffDecisaoInput')?.value || '';
      executarDestravamentoHandoff('reenfileirar', tarefaId, decisao);
    });

    body.querySelector('#btnHandoffConcluir')?.addEventListener('click', () => {
      const decisao = body.querySelector('#ralphHandoffDecisaoInput')?.value || '';
      executarDestravamentoHandoff('concluir', tarefaId, decisao);
    });
  }

  async function carregarContextoHandoff() {
    try {
      const res = await fetch('/api/ralph/handoff?t=' + Date.now(), { cache: 'no-store' });
      if (res.ok) {
        store.handoffContexto = await res.json();
        renderizarCabecalhos();
        if (store.handoffAberto) renderizarModalHandoff();
      }
    } catch {}
  }

  async function executarDestravamentoHandoff(acao, tarefaId, decisao) {
    if (store.handoffOcupado) return;
    store.handoffOcupado = true;
    store.handoffFeedback = null;
    renderizarModalHandoff();
    try {
      const res = await fetch('/api/ralph/destravar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acao, tarefaId, decisao, confirmarSafePoint: true })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        store.handoffFeedback = { tipo: 'erro', texto: data.erro || 'Não foi possível destravar o item.' };
        window.AudioGBA?.playErrorBuzz?.();
      } else {
        store.handoffContexto = data.contexto || store.handoffContexto;
        const msgOk = acao === 'concluir'
          ? `Item ${data.tarefaId} concluído com sucesso${data.safePointConfirmado ? ' e ponto de segurança confirmado' : ''}.`
          : `Decisão registrada e item ${data.tarefaId} retornado para pendente. Você já pode retomar a execução.`;
        store.handoffFeedback = { tipo: 'ok', texto: msgOk };
        window.AudioGBA?.playSuccessFanfare?.();
        window.GruppeHarnessHud?.atualizar?.();
      }
    } catch {
      store.handoffFeedback = { tipo: 'erro', texto: 'Falha de comunicação ao destravar o item.' };
      window.AudioGBA?.playErrorBuzz?.();
    } finally {
      store.handoffOcupado = false;
      renderizarCabecalhos();
      renderizarModalHandoff();
    }
  }

  async function abrirModalHandoff() {
    const modal = document.getElementById('ralphHandoffModal');
    if (!modal) return;
    store.handoffAberto = true;
    store.handoffFeedback = null;
    modal.classList.remove('hidden');
    window.AudioGBA?.playSelect?.();
    await carregarContextoHandoff();
    renderizarModalHandoff();
  }

  function fecharModalHandoff() {
    const modal = document.getElementById('ralphHandoffModal');
    if (!modal || !store.handoffAberto) return;
    store.handoffAberto = false;
    modal.classList.add('hidden');
    window.AudioGBA?.playKeyClick?.();
  }

  function inicializar() {
    const dockPane = document.getElementById('dockPaneRalph');
    const pcPane = document.getElementById('pcPaneRalph');
    store.instancias = [
      inicializarContainer(dockPane, 'dock'),
      inicializarContainer(pcPane, 'pc')
    ].filter(Boolean);

    document.getElementById('btnHandoffClose')?.addEventListener('click', fecharModalHandoff);
    document.getElementById('btnHandoffRefresh')?.addEventListener('click', () => carregarContextoHandoff());
    document.getElementById('btnHandoffOpenIde')?.addEventListener('click', () => {
      window.GruppeLiveChat?.abrirArquivoNoEditor?.('.agents/handoff.json', 1, 1);
    });
    document.getElementById('ralphHandoffModal')?.addEventListener('click', (e) => {
      if (e.target && e.target.id === 'ralphHandoffModal') fecharModalHandoff();
    });

    renderizarTodas();
    carregarInicial();
    carregarContextoHandoff();

    setInterval(() => {
      if (isAtivo(store.state.status)) {
        renderizarCabecalhos();
      }
    }, 1000);
  }

  window.GruppeRalphLive = {
    receberStream,
    carregarInicial,
    carregarContextoHandoff,
    abrirModalHandoff,
    fecharModalHandoff,
    isModalHandoffAberto: () => store.handoffAberto,
    alternarPausaControlada,
    renderizarTodas,
    isBloqueado: () => ['bloqueada', 'pausado', 'aguardando_humano'].includes(store.state.status),
    obterEstado: () => ({ ...store.state }),
    descreverEvento,
    filtrarEventos
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializar);
  } else {
    inicializar();
  }
})();
