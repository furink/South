/* Painel de Lotes: acompanhamento e disparo dos lotes planejados. */
(function () {
  const estado = {
    habilitado: false,
    branchAtual: '',
    planos: [],
    modalAberto: false,
    ocupado: false,
    confirmando: null,
    promptsAbertos: new Set(),
    toast: null,
    toastTimer: null
  };
  const ROTULO_ACAO = { executar: '▶️ Executar', retomar: '⏯️ Retomar', reexecutar: '🔁 Reexecutar' };
  const ICONE_ITEM = {
    pendente: '⬜', em_andamento: '🔄', em_testes: '🧪', concluido: '✅', pausado: '⏸', cancelado: '❌'
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function atualizarBotaoTopo() {
    const btn = document.getElementById('btnLotesTopbar');
    const count = document.getElementById('lotesTopbarCount');
    btn?.classList.toggle('hidden', !estado.habilitado || estado.planos.length === 0);
    const soma = (campo) => estado.planos.reduce((acc, p) => acc + p.resumo[campo], 0);
    if (count) count.textContent = `${soma('executados')}/${soma('total')}`;
  }

  function exibirToast(texto, tipo = 'ok') {
    estado.toast = { texto, tipo };
    clearTimeout(estado.toastTimer);
    estado.toastTimer = setTimeout(() => {
      estado.toast = null;
      renderizar();
    }, 7000);
    renderizar();
  }

  function htmlLote(plano, lote) {
    const chave = `${plano.arquivo}#${lote.numero}`;
    const dados = `data-arquivo="${esc(plano.arquivo)}" data-lote="${lote.numero}"`;
    const avisos = [];
    if (lote.homologacaoPendente.length) avisos.push(`🧪 Homologação pendente no Lote ${lote.homologacaoPendente.join(', ')}`);
    if (lote.impedimento) avisos.push(`🔒 ${lote.impedimento}`);
    if (lote.disparado) avisos.push('📨 Enviado ao chat. Aguardando o início do trabalho.');

    let botoes = '';
    if (lote.acao) {
      const travado = estado.ocupado || lote.impedimento || lote.disparado ? 'disabled' : '';
      botoes = estado.confirmando === chave && !travado
        ? `<span class="lote-confirma">Este lote já foi executado. Repetir?</span>
           <button type="button" class="ops-mini-btn lote-btn-alerta" data-lote-acao="reexecutar" data-confirmado="1" ${dados}>Confirmar reexecução</button>
           <button type="button" class="ops-mini-btn" data-lote-cancelar="1">Cancelar</button>`
        : `<button type="button" class="ops-mini-btn ${lote.acao === 'reexecutar' ? '' : 'qa-btn-homologar'}" data-lote-acao="${esc(lote.acao)}" ${dados} ${travado}>${ROTULO_ACAO[lote.acao]}</button>`;
    }

    return `
      <article class="lote-card lote-${esc(lote.status)} ${plano.proximo === lote.numero ? 'lote-proximo' : ''}">
        <div class="lote-topo">
          <strong>Lote ${lote.numero} — ${esc(lote.titulo)}</strong>
          <span class="lote-badge">${esc(lote.statusLabel)}</span>
        </div>
        <div class="lote-itens">
          ${lote.itens.map((i) => `<span class="lote-item">${ICONE_ITEM[i.status] || '⬜'} ${esc(i.id)}</span>`).join('')}
          ${lote.iniciadoEm ? `<span class="lote-data">Iniciado em ${esc(lote.iniciadoEm)}</span>` : ''}
        </div>
        ${avisos.map((a) => `<div class="lote-aviso">${esc(a)}</div>`).join('')}
        <details data-prompt="${esc(chave)}" ${estado.promptsAbertos.has(chave) ? 'open' : ''}>
          <summary>Ver prompt completo</summary>
          <pre class="lote-prompt">${esc(lote.prompt)}</pre>
        </details>
        <div class="lote-acoes">
          ${botoes}
          <button type="button" class="ops-mini-btn" data-lote-copiar="1" ${dados}>📋 Copiar prompt</button>
        </div>
      </article>`;
  }

  function htmlPlano(plano) {
    const { total, executados, concluidos } = plano.resumo;
    const pct = total ? Math.round((executados / total) * 100) : 0;
    return `
      <section class="lote-plano">
        <div class="lote-topo">
          <h3 class="qa-rec-title">${esc(plano.meta.titulo || plano.arquivo)}</h3>
          <button type="button" class="ops-mini-btn" data-lote-abrir="${esc(plano.caminho)}">📄 Abrir plano</button>
        </div>
        <div class="qa-progress-meta">
          <span>${executados} de ${total} lotes executados · ${concluidos} homologados</span>
          <span>${pct}%</span>
        </div>
        <div class="qa-progress-track"><div class="qa-progress-fill ${pct === 100 ? 'completo' : ''}" style="width:${pct}%"></div></div>
        ${plano.erros.length ? `<div class="qa-toast qa-toast-erro"><strong>Este plano precisa de correção:</strong><ul class="lote-erros">${plano.erros.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}
        ${plano.lotes.map((l) => htmlLote(plano, l)).join('')}
      </section>`;
  }

  function renderizar() {
    const body = document.getElementById('lotesBody');
    if (!body || !estado.modalAberto) return;
    const toast = estado.toast
      ? `<div class="qa-toast qa-toast-${estado.toast.tipo}" role="status">${esc(estado.toast.texto)}</div>`
      : '';
    body.innerHTML = toast + (estado.planos.length
      ? estado.planos.map(htmlPlano).join('')
      : '<div class="qa-empty"><div class="qa-empty-ico">📦</div><strong>Nenhum plano de lotes ativo.</strong><p>Os planos criados com /planejar-goal aparecem aqui automaticamente.</p></div>');
  }

  function receberEstado(payload) {
    if (!payload || !Array.isArray(payload.planos)) return;
    estado.habilitado = Boolean(payload.habilitado);
    estado.branchAtual = payload.branchAtual || '';
    estado.planos = payload.planos;
    atualizarBotaoTopo();
    renderizar();
  }

  async function carregar() {
    try {
      const res = await fetch('/api/lotes', { cache: 'no-store' });
      if (res.ok) receberEstado(await res.json());
    } catch {}
  }

  async function copiar(texto) {
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = texto;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.getElementById('lotesModal').appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    }
  }

  async function executar({ arquivo, lote, acao, confirmado }) {
    if (estado.ocupado) return;
    estado.ocupado = true;
    estado.confirmando = null;
    renderizar();
    try {
      const res = await fetch('/api/lotes/executar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ arquivo, lote, acao, confirmado })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.AudioGBA?.playErrorBuzz?.();
        exibirToast(data.erro || 'Não foi possível executar o lote.', 'erro');
        await carregar();
      } else if (data.enviado) {
        if (data.message) window.GruppeLiveChat?.receberMensagem?.(data.message);
        window.AudioGBA?.playSuccessFanfare?.();
        exibirToast(`Lote ${lote} enviado ao chat do editor.`);
      } else if (await copiar(data.prompt)) {
        exibirToast('Editor desconectado: o prompt foi copiado. Cole no chat do agente para iniciar.', 'aviso');
      } else {
        exibirToast('Editor desconectado e não foi possível copiar o prompt. Use "Copiar prompt".', 'erro');
      }
    } catch {
      window.AudioGBA?.playErrorBuzz?.();
      exibirToast('Falha de comunicação ao executar o lote.', 'erro');
    } finally {
      estado.ocupado = false;
      renderizar();
    }
  }

  function abrirModal() {
    if (!estado.habilitado) return;
    window.GruppeNexusUI?.fecharPopovers?.();
    window.GruppeQA?.fecharModal?.();
    estado.modalAberto = true;
    document.getElementById('lotesModal')?.classList.remove('hidden');
    renderizar();
    document.getElementById('btnLotesClose')?.focus();
    window.AudioGBA?.playSelect?.();
    // A troca de branch não gera aviso do servidor: busca o estado atual ao abrir.
    carregar();
  }

  function fecharModal() {
    if (!estado.modalAberto) return;
    estado.modalAberto = false;
    estado.confirmando = null;
    document.getElementById('lotesModal')?.classList.add('hidden');
  }

  async function aoClicar(e) {
    const btn = e.target?.closest?.('button');
    if (!btn) return;
    const { arquivo, loteAcao, loteAbrir, loteCopiar, loteCancelar, confirmado } = btn.dataset;
    const numero = Number(btn.dataset.lote);
    if (loteAbrir) {
      window.GruppeLiveChat?.abrirArquivoNoEditor?.(loteAbrir, 1, 1);
    } else if (loteCancelar) {
      estado.confirmando = null;
      renderizar();
    } else if (loteCopiar) {
      const lote = estado.planos.find((p) => p.arquivo === arquivo)?.lotes.find((l) => l.numero === numero);
      const ok = lote && await copiar(lote.instrucao);
      exibirToast(ok ? `Prompt do Lote ${numero} copiado.` : 'Não foi possível copiar o prompt.', ok ? 'ok' : 'erro');
    } else if (loteAcao === 'reexecutar' && !confirmado) {
      estado.confirmando = `${arquivo}#${numero}`;
      renderizar();
    } else if (loteAcao) {
      executar({ arquivo, lote: numero, acao: loteAcao, confirmado: Boolean(confirmado) });
    }
  }

  function inicializar() {
    const modal = document.getElementById('lotesModal');
    const body = document.getElementById('lotesBody');
    document.getElementById('btnLotesTopbar')?.addEventListener('click', abrirModal);
    document.getElementById('btnLotesClose')?.addEventListener('click', fecharModal);
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) fecharModal();
    });
    body?.addEventListener('click', aoClicar);
    body?.addEventListener('toggle', (e) => {
      const chave = e.target?.dataset?.prompt;
      if (chave) estado.promptsAbertos[e.target.open ? 'add' : 'delete'](chave);
    }, true);
    carregar();
  }

  window.GruppeLotes = {
    abrirModal,
    fecharModal,
    receberEstado,
    isHabilitado: () => estado.habilitado,
    isModalAberto: () => estado.modalAberto
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inicializar);
  else inicializar();
})();
