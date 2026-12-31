/* Painel de Lotes: acompanhamento e disparo dos lotes planejados. */
(function () {
  const STORAGE_FILTRO = 'gruppenexus.lotes.filtro';
  const STORAGE_COLAPSADOS = 'gruppenexus.lotes.colapsados';
  const FILTROS_VALIDOS = ['todos', 'pendentes', 'concluidos'];

  function lerFiltroSalvo() {
    try {
      const valor = window.localStorage?.getItem(STORAGE_FILTRO);
      return FILTROS_VALIDOS.includes(valor) ? valor : 'todos';
    } catch {
      return 'todos';
    }
  }

  function salvarFiltro(filtro) {
    try {
      window.localStorage?.setItem(STORAGE_FILTRO, filtro);
    } catch {}
  }

  function lerColapsadosSalvos() {
    try {
      const bruto = window.localStorage?.getItem(STORAGE_COLAPSADOS);
      if (!bruto) return {};
      const parsed = JSON.parse(bruto);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      const limpo = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'boolean') limpo[k] = v;
      }
      return limpo;
    } catch {
      return {};
    }
  }

  function salvarColapsados(mapa) {
    try {
      window.localStorage?.setItem(STORAGE_COLAPSADOS, JSON.stringify(mapa));
    } catch {}
  }

  const estado = {
    habilitado: false,
    branchAtual: '',
    planos: [],
    modalAberto: false,
    ocupado: false,
    confirmando: null,
    promptsAbertos: new Set(),
    filtroStatus: lerFiltroSalvo(),
    planosColapsados: lerColapsadosSalvos(),
    filtroOverrideColapso: new Map(),
    toast: null,
    toastTimer: null,
    destaqueTimer: null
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

  function isPlanoConcluido(plano) {
    return Boolean(plano.resumo && plano.resumo.total > 0 && plano.resumo.concluidos === plano.resumo.total);
  }

  function isPlanoBranchAtual(plano) {
    return Boolean(estado.branchAtual && plano.meta?.branch && plano.meta.branch === estado.branchAtual);
  }

  function isPlanoOutraBranch(plano) {
    return Boolean(estado.branchAtual && plano.meta?.branch && plano.meta.branch !== estado.branchAtual);
  }

  function ordenarPlanos(planos) {
    return [...planos].sort((a, b) => {
      const aAtual = isPlanoBranchAtual(a) ? 0 : 1;
      const bAtual = isPlanoBranchAtual(b) ? 0 : 1;
      return aAtual - bAtual;
    });
  }

  function loteCorrespondeFiltro(lote, filtro) {
    if (filtro === 'todos') return true;
    if (filtro === 'pendentes') return lote.status !== 'concluido' && lote.status !== 'cancelado';
    if (filtro === 'concluidos') return lote.status === 'concluido';
    return true;
  }

  function contarLotes(planos) {
    const cont = { todos: 0, pendentes: 0, concluidos: 0 };
    for (const plano of planos) {
      for (const lote of plano.lotes) {
        cont.todos += 1;
        if (loteCorrespondeFiltro(lote, 'pendentes')) cont.pendentes += 1;
        if (loteCorrespondeFiltro(lote, 'concluidos')) cont.concluidos += 1;
      }
    }
    return cont;
  }

  function obterImpedimentoComumBranch(plano) {
    if (!Array.isArray(plano.lotes) || plano.lotes.length === 0) return null;
    const primeiro = plano.lotes[0].impedimento;
    if (!primeiro || !primeiro.startsWith('Branch incorreta:')) return null;
    return plano.lotes.every((l) => l.impedimento === primeiro) ? primeiro : null;
  }

  function planoEstaColapsado(plano) {
    if (estado.filtroStatus !== 'todos') {
      return estado.filtroOverrideColapso.has(plano.arquivo)
        ? Boolean(estado.filtroOverrideColapso.get(plano.arquivo))
        : false;
    }
    if (Object.prototype.hasOwnProperty.call(estado.planosColapsados, plano.arquivo)) {
      return Boolean(estado.planosColapsados[plano.arquivo]);
    }
    return isPlanoConcluido(plano) || isPlanoOutraBranch(plano);
  }

  function obterProximoLoteAcionavel(planosOrdenados) {
    const candidatos = estado.branchAtual
      ? planosOrdenados.filter(isPlanoBranchAtual)
      : planosOrdenados;
    for (const plano of candidatos) {
      const loteProximo = plano.proximo != null
        ? plano.lotes.find((l) => l.numero === plano.proximo && l.acao && !l.impedimento)
        : null;
      if (loteProximo) return { plano, lote: loteProximo };
      const fallback = plano.lotes.find((l) => l.acao && l.acao !== 'reexecutar' && !l.impedimento);
      if (fallback) return { plano, lote: fallback };
    }
    return null;
  }

  function obterPlanosVisiveis(planosOrdenados) {
    const entradas = [];
    for (const plano of planosOrdenados) {
      const lotesFiltrados = plano.lotes.filter((l) => loteCorrespondeFiltro(l, estado.filtroStatus));
      if (estado.filtroStatus === 'todos' || lotesFiltrados.length > 0) {
        entradas.push({ plano, lotesFiltrados });
      }
    }
    return entradas;
  }

  function atualizarBotaoColapsarTodos() {
    const btn = document.getElementById('btnLotesColapsarTodos');
    if (!btn) return;
    const planosVisiveis = obterPlanosVisiveis(ordenarPlanos(estado.planos));
    const algumAberto = planosVisiveis.some(({ plano }) => !planoEstaColapsado(plano));
    btn.dataset.loteColapsarTodos = algumAberto ? 'recolher' : 'expandir';
    btn.textContent = algumAberto ? '▴ Recolher todos' : '▾ Expandir todos';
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

  function htmlProximoLote(proximo) {
    if (!proximo) return '';
    const { plano, lote } = proximo;
    const dados = `data-arquivo="${esc(plano.arquivo)}" data-lote="${lote.numero}"`;
    const travado = estado.ocupado || lote.disparado ? 'disabled' : '';
    const rotulo = ROTULO_ACAO[lote.acao] || '▶️ Executar';
    return `
      <div class="lote-proximo-banner" role="region" aria-label="Próximo lote na branch atual">
        <div class="lote-proximo-info">
          <div class="lote-proximo-eyebrow">🎯 Próximo na branch atual</div>
          <div class="lote-proximo-titulo">Lote ${lote.numero} — ${esc(lote.titulo)}</div>
          <div class="lote-proximo-plano">${esc(plano.meta?.titulo || plano.arquivo)}</div>
        </div>
        <div class="lote-proximo-acoes">
          <button type="button" class="ops-mini-btn qa-btn-homologar" data-lote-acao="${esc(lote.acao)}" ${dados} ${travado}>${rotulo}</button>
          <button type="button" class="ops-mini-btn" data-lote-ir="1" ${dados}>↓ Ver lote</button>
        </div>
      </div>`;
  }

  function htmlBarraFiltros(contagens, planosVisiveis) {
    const opcoes = [
      { id: 'todos', rotulo: 'Todos', count: contagens.todos },
      { id: 'pendentes', rotulo: 'Pendentes', count: contagens.pendentes },
      { id: 'concluidos', rotulo: 'Concluídos', count: contagens.concluidos }
    ];
    const algumAberto = planosVisiveis.some(({ plano }) => !planoEstaColapsado(plano));
    const botoesFiltro = opcoes.map((op) => {
      const ativo = estado.filtroStatus === op.id;
      return `<button type="button" class="lote-filtro-btn${ativo ? ' ativo' : ''}" data-lote-filtro="${op.id}" aria-pressed="${ativo}">${op.rotulo} <span class="lote-filtro-count">${op.count}</span></button>`;
    }).join('');
    const botaoTodos = planosVisiveis.length > 0
      ? `<button type="button" id="btnLotesColapsarTodos" class="ops-mini-btn" data-lote-colapsar-todos="${algumAberto ? 'recolher' : 'expandir'}">${algumAberto ? '▴ Recolher todos' : '▾ Expandir todos'}</button>`
      : '';
    return `
      <div class="lote-toolbar">
        <div class="lote-filtros" role="group" aria-label="Filtrar lotes por situação">${botoesFiltro}</div>
        ${botaoTodos}
      </div>`;
  }

  function htmlLote(plano, lote, impedimentoComum) {
    const chave = `${plano.arquivo}#${lote.numero}`;
    const dados = `data-arquivo="${esc(plano.arquivo)}" data-lote="${lote.numero}"`;
    const avisos = [];
    if (lote.homologacaoPendente.length) avisos.push(`🧪 Homologação pendente no Lote ${lote.homologacaoPendente.join(', ')}`);
    if (lote.impedimento && lote.impedimento !== impedimentoComum) avisos.push(`🔒 ${lote.impedimento}`);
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
      <article class="lote-card lote-${esc(lote.status)} ${plano.proximo === lote.numero ? 'lote-proximo' : ''}" data-lote-chave="${esc(chave)}" tabindex="-1">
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

  function htmlPlano(plano, lotesFiltrados) {
    const { total, executados, concluidos } = plano.resumo;
    const pct = total ? Math.round((executados / total) * 100) : 0;
    const impedimentoComum = obterImpedimentoComumBranch(plano);
    const aberto = !planoEstaColapsado(plano);
    return `
      <details class="lote-plano" data-plano="${esc(plano.arquivo)}" ${aberto ? 'open' : ''}>
        <summary class="lote-plano-summary">
          <div class="lote-topo">
            <div class="lote-plano-titulo-wrap">
              <span class="lote-plano-chevron" aria-hidden="true">▸</span>
              <h3 class="qa-rec-title">${esc(plano.meta.titulo || plano.arquivo)}</h3>
            </div>
            <button type="button" class="ops-mini-btn" data-lote-abrir="${esc(plano.caminho)}">📄 Abrir plano</button>
          </div>
          <div class="qa-progress-meta">
            <span>${executados} de ${total} lotes executados · ${concluidos} homologados</span>
            <span>${pct}%</span>
          </div>
          <div class="qa-progress-track"><div class="qa-progress-fill ${pct === 100 ? 'completo' : ''}" style="width:${pct}%"></div></div>
          ${impedimentoComum ? `<div class="lote-aviso">🔒 ${esc(impedimentoComum)}</div>` : ''}
        </summary>
        <div class="lote-plano-conteudo">
          ${plano.erros.length ? `<div class="qa-toast qa-toast-erro"><strong>Este plano precisa de correção:</strong><ul class="lote-erros">${plano.erros.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}
          ${lotesFiltrados.map((l) => htmlLote(plano, l, impedimentoComum)).join('')}
        </div>
      </details>`;
  }

  function renderizar() {
    const body = document.getElementById('lotesBody');
    if (!body || !estado.modalAberto) return;
    const toast = estado.toast
      ? `<div class="qa-toast qa-toast-${estado.toast.tipo}" role="status">${esc(estado.toast.texto)}</div>`
      : '';
    if (!estado.planos.length) {
      body.innerHTML = toast + '<div class="qa-empty"><div class="qa-empty-ico">📦</div><strong>Nenhum plano de lotes ativo.</strong><p>Os planos criados com /planejar-goal aparecem aqui automaticamente.</p></div>';
      return;
    }
    const planosOrdenados = ordenarPlanos(estado.planos);
    const contagens = contarLotes(planosOrdenados);
    const planosVisiveis = obterPlanosVisiveis(planosOrdenados);
    const proximo = obterProximoLoteAcionavel(planosOrdenados);
    const faixaProximo = htmlProximoLote(proximo);
    const barraFiltros = htmlBarraFiltros(contagens, planosVisiveis);
    if (!planosVisiveis.length) {
      const msgVazio = estado.filtroStatus === 'pendentes'
        ? 'Nenhum lote pendente no momento.'
        : 'Nenhum lote concluído ainda.';
      body.innerHTML = toast + faixaProximo + barraFiltros + `
        <div class="qa-empty">
          <div class="qa-empty-ico">🔍</div>
          <strong>${msgVazio}</strong>
          <p>Ajuste o filtro para visualizar os demais lotes.</p>
          <button type="button" class="ops-mini-btn" data-lote-filtro="todos">Mostrar todos os lotes</button>
        </div>`;
      return;
    }
    body.innerHTML = toast + faixaProximo + barraFiltros + planosVisiveis.map(({ plano, lotesFiltrados }) => htmlPlano(plano, lotesFiltrados)).join('');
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

  function irParaLote(arquivo, numero) {
    const lote = estado.planos.find((p) => p.arquivo === arquivo)?.lotes.find((l) => l.numero === numero);
    if (!lote) return;
    if (!loteCorrespondeFiltro(lote, estado.filtroStatus)) {
      estado.filtroStatus = 'todos';
      salvarFiltro('todos');
      estado.filtroOverrideColapso.clear();
    }
    estado.planosColapsados[arquivo] = false;
    salvarColapsados(estado.planosColapsados);
    if (estado.filtroStatus !== 'todos') {
      estado.filtroOverrideColapso.set(arquivo, false);
    }
    renderizar();

    const body = document.getElementById('lotesBody');
    const chaveAlvo = `${arquivo}#${numero}`;
    const cards = body?.querySelectorAll?.('article[data-lote-chave]') || [];
    let alvo = null;
    for (const el of cards) {
      if (el.dataset?.loteChave === chaveAlvo) {
        alvo = el;
        break;
      }
    }
    if (!alvo) return;
    const reduzido = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    alvo.scrollIntoView?.({ behavior: reduzido ? 'auto' : 'smooth', block: 'center' });
    alvo.focus?.({ preventScroll: true });
    alvo.classList?.add('lote-destaque');
    clearTimeout(estado.destaqueTimer);
    estado.destaqueTimer = setTimeout(() => {
      alvo.classList?.remove('lote-destaque');
    }, 1800);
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
    const {
      arquivo, loteAcao, loteAbrir, loteCopiar, loteCancelar, confirmado,
      loteFiltro, loteColapsarTodos, loteIr
    } = btn.dataset;
    const numero = Number(btn.dataset.lote);
    if (loteAbrir) {
      e.preventDefault();
      e.stopPropagation();
      window.GruppeLiveChat?.abrirArquivoNoEditor?.(loteAbrir, 1, 1);
    } else if (loteFiltro && FILTROS_VALIDOS.includes(loteFiltro)) {
      estado.filtroStatus = loteFiltro;
      salvarFiltro(loteFiltro);
      estado.filtroOverrideColapso.clear();
      renderizar();
    } else if (loteColapsarTodos) {
      const colapsar = loteColapsarTodos === 'recolher';
      const planosVisiveis = obterPlanosVisiveis(ordenarPlanos(estado.planos));
      for (const { plano } of planosVisiveis) {
        if (estado.filtroStatus !== 'todos') {
          estado.filtroOverrideColapso.set(plano.arquivo, colapsar);
        } else {
          estado.planosColapsados[plano.arquivo] = colapsar;
        }
      }
      if (estado.filtroStatus === 'todos') salvarColapsados(estado.planosColapsados);
      renderizar();
    } else if (loteIr) {
      irParaLote(arquivo, numero);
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

  function aoToggle(e) {
    const promptChave = e.target?.dataset?.prompt;
    if (promptChave) {
      estado.promptsAbertos[e.target.open ? 'add' : 'delete'](promptChave);
      return;
    }
    const planoArquivo = e.target?.dataset?.plano;
    if (planoArquivo) {
      const colapsado = !e.target.open;
      if (estado.filtroStatus !== 'todos') {
        estado.filtroOverrideColapso.set(planoArquivo, colapsado);
      } else {
        estado.planosColapsados[planoArquivo] = colapsado;
        salvarColapsados(estado.planosColapsados);
      }
      atualizarBotaoColapsarTodos();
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
    body?.addEventListener('toggle', aoToggle, true);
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
