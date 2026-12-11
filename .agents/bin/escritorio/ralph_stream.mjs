// Espelhamento em tempo real do Ralph Loop via SSE (Nível 0, zero dependências nativas).
import fs from 'node:fs';
import path from 'node:path';
import {
  MAX_RALPH_LIVE_EVENTS,
  RALPH_LIVE_REL,
  RALPH_PAUSE_REL,
  calcularPercentualAgente,
  cancelarPausaRalph,
  isPausaRalphSolicitada,
  normalizarEtapaTexto,
  solicitarPausaRalph
} from '../lib/ralph_live.mjs';

export function progressoRalphInicial() {
  return {
    percentual: 0,
    passo: 0,
    total: 0,
    etapaTexto: '',
    origem: 'orquestrador',
    indeterminado: false
  };
}

export function estadoRalphInicial(pauseSolicitada = false) {
  return {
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
    stack: null,
    iniciadoEm: null,
    atualizadoEm: null,
    finalizadoEm: null,
    motivo: null,
    falhas: [],
    progresso: progressoRalphInicial(),
    pauseSolicitada: Boolean(pauseSolicitada)
  };
}

export function aplicarEventoNoEstadoRalph(estadoAtual, registro) {
  const st = {
    ...(estadoAtual || estadoRalphInicial()),
    progresso: {
      ...progressoRalphInicial(),
      ...(estadoAtual?.progresso || {})
    }
  };
  if (!registro || typeof registro !== 'object') return st;

  const ts = registro.ts || new Date().toISOString();
  st.atualizadoEm = ts;

  if (registro.tipo !== 'evento') {
    return st;
  }

  switch (registro.evento) {
    case 'inicio_run':
      return {
        ...estadoRalphInicial(st.pauseSolicitada),
        status: 'preparando',
        etapa: 'preparando',
        iniciadoEm: ts,
        atualizadoEm: ts,
        progresso: {
          percentual: 2,
          passo: 0,
          total: 0,
          etapaTexto: 'Iniciando ciclo Ralph Loop...',
          origem: 'orquestrador',
          indeterminado: false
        }
      };

    case 'inicio_item':
      st.status = 'preparando';
      st.etapa = 'preparando';
      st.itemId = registro.id || st.itemId;
      st.persona = registro.persona || st.persona;
      st.texto = registro.texto || st.texto;
      st.indice = Number(registro.indice) || st.indice || 1;
      st.total = Number(registro.total) || st.total || st.indice;
      st.maxRetries = Number(registro.maxRetries) || st.maxRetries || 3;
      st.stack = registro.stack || st.stack;
      st.tentativa = 0;
      st.falhas = [];
      st.motivo = null;
      st.finalizadoEm = null;
      st.progresso = {
        percentual: 5,
        passo: 0,
        total: 0,
        etapaTexto: 'Preparando ambiente e Safe-Point...',
        origem: 'orquestrador',
        indeterminado: false
      };
      if (!st.iniciadoEm) st.iniciadoEm = ts;
      return st;

    case 'iteracao':
      st.status = 'em_execucao';
      st.etapa = 'executando';
      st.itemId = registro.id || st.itemId;
      st.persona = registro.persona || st.persona;
      st.tentativa = Number(registro.tentativa) || 1;
      st.maxRetries = Number(registro.maxRetries) || st.maxRetries || 3;
      st.tier = registro.tier || st.tier;
      st.model = registro.model || st.model;
      st.stack = registro.stack || st.stack;
      if (registro.indice) st.indice = Number(registro.indice);
      if (registro.total) st.total = Number(registro.total);
      if (!st.iniciadoEm) st.iniciadoEm = ts;
      st.progresso = {
        percentual: 10,
        passo: 0,
        total: 0,
        etapaTexto: 'Agente em execução (aguardando marco)...',
        origem: 'orquestrador',
        indeterminado: true
      };
      return st;

    case 'progresso': {
      if (registro.id && st.itemId && registro.id !== st.itemId) return st;
      if (registro.tentativa && st.tentativa && Number(registro.tentativa) < st.tentativa) return st;
      const pctCalculado = calcularPercentualAgente({
        passo: registro.passo,
        total: registro.total,
        percentual: registro.percentual
      });
      const anterior = st.progresso || progressoRalphInicial();
      const pctMonotonico = Math.max(anterior.percentual || 10, pctCalculado);
      const totalNovo = Number(registro.total) > 0 ? Number(registro.total) : anterior.total;
      const passoNovo = Number(registro.passo) >= 0 && Number(registro.total) > 0
        ? Math.min(totalNovo, Math.max(anterior.passo || 0, Number(registro.passo)))
        : anterior.passo;
      st.progresso = {
        percentual: Math.min(85, pctMonotonico),
        passo: passoNovo,
        total: totalNovo,
        etapaTexto: normalizarEtapaTexto(registro.etapa) || anterior.etapaTexto || 'Executando tarefa...',
        origem: registro.origem || 'agente',
        indeterminado: false
      };
      return st;
    }

    case 'verificacao':
      st.itemId = registro.id || st.itemId;
      st.persona = registro.persona || st.persona;
      if (registro.fase === 'inicio') {
        st.status = 'verificando';
        st.etapa = 'verificando';
        st.progresso = {
          ...st.progresso,
          percentual: Math.max(st.progresso?.percentual || 0, 88),
          etapaTexto: 'Executando Verify-and-Heal (lint, testes e auditorias)...',
          origem: 'orquestrador',
          indeterminado: false
        };
      } else {
        st.falhas = Array.isArray(registro.falhas) ? registro.falhas : [];
        if (registro.ok) {
          st.status = 'concluida';
          st.etapa = 'concluido';
          st.progresso = {
            ...st.progresso,
            percentual: 100,
            etapaTexto: 'Entrega validada e concluída',
            origem: 'orquestrador',
            indeterminado: false
          };
        } else {
          st.progresso = {
            ...st.progresso,
            etapaTexto: 'Falha na verificação — preparando rollback',
            origem: 'orquestrador',
            indeterminado: false
          };
        }
      }
      return st;

    case 'rollback_safepoint':
      st.status = 'rollback';
      st.etapa = 'rollback';
      st.motivo = registro.motivo || 'rollback';
      if (registro.erro) st.falhas = [{ etapa: registro.motivo || 'rollback', erro: registro.erro }];
      st.progresso = {
        percentual: 0,
        passo: 0,
        total: 0,
        etapaTexto: 'Safe-Point restaurado — preparando nova tentativa',
        origem: 'orquestrador',
        indeterminado: false
      };
      return st;

    case 'concluida':
      st.status = 'concluida';
      st.etapa = 'concluido';
      st.itemId = registro.id || st.itemId;
      st.persona = registro.persona || st.persona;
      st.tentativa = Number(registro.tentativas) || st.tentativa;
      st.tier = registro.tier || st.tier;
      st.model = registro.model || st.model;
      st.falhas = [];
      st.progresso = {
        ...st.progresso,
        percentual: 100,
        etapaTexto: 'Entrega validada e concluída',
        origem: 'orquestrador',
        indeterminado: false
      };
      return st;

    case 'circuit_breaker':
      st.status = registro.motivo === 'pausa_solicitada' || registro.motivo === 'decisao_humana'
        ? 'pausado'
        : 'bloqueada';
      st.etapa = 'rollback';
      st.motivo = registro.motivo || 'circuit_breaker';
      st.finalizadoEm = ts;
      st.progresso = {
        ...st.progresso,
        indeterminado: false,
        etapaTexto: registro.motivo === 'pausa_solicitada'
          ? 'Execução pausada com segurança'
          : (registro.motivo === 'decisao_humana' ? 'Aguardando decisão humana' : 'Execução interrompida')
      };
      return st;

    case 'fim_run':
      st.status = registro.resultado === 'ok'
        ? 'concluida'
        : (registro.resultado === 'pausado' ? 'pausado' : 'bloqueada');
      if (registro.resultado === 'ok') {
        st.etapa = 'concluido';
        st.progresso = {
          ...st.progresso,
          percentual: 100,
          etapaTexto: 'Ciclo concluído com sucesso',
          origem: 'orquestrador',
          indeterminado: false
        };
      } else {
        st.progresso = {
          ...st.progresso,
          indeterminado: false
        };
      }
      st.motivo = registro.motivo || null;
      st.finalizadoEm = ts;
      return st;

    default:
      return st;
  }
}

/**
 * Cria gerenciador SSE/watcher para .agents/logs/ralph_live.jsonl e .agents/ralph.pause.
 */
export function criarGerenciadorRalphStream({
  rootDir,
  enableWatchers = true,
  maxEvents = MAX_RALPH_LIVE_EVENTS,
  onRalphEvent = () => {},
  onRalphSnapshot = () => {}
} = {}) {
  const livePath = path.join(rootDir, RALPH_LIVE_REL);
  const pausePath = path.join(rootDir, RALPH_PAUSE_REL);
  const logsDir = path.dirname(livePath);
  const agentsDir = path.dirname(pausePath);

  const events = [];
  let lastOffset = 0;
  let partialLineBuffer = '';
  let state = estadoRalphInicial(isPausaRalphSolicitada(rootDir));
  let lastPauseFlag = state.pauseSolicitada;

  let logsWatcher = null;
  let agentsWatcher = null;
  let debounceTimer = null;
  let watchersAtivos = false;

  function recomputarEstado() {
    let novo = estadoRalphInicial(isPausaRalphSolicitada(rootDir));
    for (const ev of events) {
      novo = aplicarEventoNoEstadoRalph(novo, ev);
    }
    novo.pauseSolicitada = isPausaRalphSolicitada(rootDir);
    state = novo;
  }

  function carregarDelta({ emitirEventos = true } = {}) {
    let mudouPause = false;
    const pauseAtual = isPausaRalphSolicitada(rootDir);
    if (pauseAtual !== lastPauseFlag) {
      lastPauseFlag = pauseAtual;
      state = { ...state, pauseSolicitada: pauseAtual };
      mudouPause = true;
    }

    if (!fs.existsSync(livePath)) {
      if (events.length > 0 || lastOffset > 0) {
        events.length = 0;
        lastOffset = 0;
        partialLineBuffer = '';
        recomputarEstado();
        if (emitirEventos) onRalphSnapshot(obterSnapshot());
      } else if (mudouPause && emitirEventos) {
        onRalphSnapshot(obterSnapshot());
      }
      return 0;
    }

    let stat;
    try {
      stat = fs.statSync(livePath);
    } catch {
      return 0;
    }

    let foiTruncado = false;
    if (stat.size < lastOffset) {
      events.length = 0;
      lastOffset = 0;
      partialLineBuffer = '';
      state = estadoRalphInicial(pauseAtual);
      foiTruncado = true;
    }

    if (stat.size === lastOffset) {
      if ((foiTruncado || mudouPause) && emitirEventos) {
        onRalphSnapshot(obterSnapshot());
      }
      return 0;
    }

    let fd;
    let chunkStr = '';
    try {
      fd = fs.openSync(livePath, 'r');
      const len = stat.size - lastOffset;
      const buf = Buffer.allocUnsafe(len);
      fs.readSync(fd, buf, 0, len, lastOffset);
      lastOffset = stat.size;
      chunkStr = buf.toString('utf8');
    } catch {
      return 0;
    } finally {
      if (fd !== undefined) {
        try { fs.closeSync(fd); } catch {}
      }
    }

    const combined = partialLineBuffer + chunkStr;
    const lines = combined.split(/\r?\n/);
    partialLineBuffer = lines.pop() ?? '';

    const novos = [];
    for (const raw of lines) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      try {
        const obj = JSON.parse(trimmed);
        if (obj && typeof obj === 'object') {
          events.push(obj);
          novos.push(obj);
          state = aplicarEventoNoEstadoRalph(state, obj);
        }
      } catch {
        // Ignora linha malformada
      }
    }

    if (events.length > maxEvents) {
      events.splice(0, events.length - maxEvents);
    }
    state.pauseSolicitada = pauseAtual;

    if (emitirEventos) {
      if (foiTruncado) {
        onRalphSnapshot(obterSnapshot());
      } else if (novos.length > 0) {
        for (const ev of novos) {
          onRalphEvent(ev, state);
        }
      } else if (mudouPause) {
        onRalphSnapshot(obterSnapshot());
      }
    }

    return novos.length;
  }

  function obterSnapshot() {
    const pauseAtual = isPausaRalphSolicitada(rootDir);
    state = { ...state, pauseSolicitada: pauseAtual };
    return {
      events: events.slice(-maxEvents),
      state: { ...state }
    };
  }

  function solicitarPausa(motivo) {
    solicitarPausaRalph(rootDir, { motivo });
    lastPauseFlag = true;
    state = { ...state, pauseSolicitada: true };
    const snap = obterSnapshot();
    onRalphSnapshot(snap);
    return snap;
  }

  function cancelarPausa() {
    cancelarPausaRalph(rootDir);
    lastPauseFlag = false;
    state = { ...state, pauseSolicitada: false };
    const snap = obterSnapshot();
    onRalphSnapshot(snap);
    return snap;
  }

  // Carga inicial silenciosa
  carregarDelta({ emitirEventos: false });

  const agendarLeitura = () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      carregarDelta({ emitirEventos: true });
    }, 45);
  };

  if (enableWatchers) {
    watchersAtivos = true;
    try {
      if (fs.existsSync(logsDir)) {
        logsWatcher = fs.watch(logsDir, (_ev, fname) => {
          if (!fname || String(fname).toLowerCase().includes('ralph_live')) {
            agendarLeitura();
          }
        });
      }
    } catch {
      logsWatcher = null;
    }
    try {
      if (fs.existsSync(agentsDir)) {
        agentsWatcher = fs.watch(agentsDir, (_ev, fname) => {
          const n = fname ? String(fname).toLowerCase() : '';
          if (!n || n.includes('ralph.pause') || n === 'logs') {
            agendarLeitura();
          }
        });
      }
    } catch {
      agentsWatcher = null;
    }

    fs.watchFile(livePath, { interval: logsWatcher ? 1200 : 250 }, () => agendarLeitura());
    fs.watchFile(pausePath, { interval: agentsWatcher ? 1200 : 300 }, () => agendarLeitura());
  }

  function dispose() {
    clearTimeout(debounceTimer);
    if (logsWatcher) {
      try { logsWatcher.close(); } catch {}
      logsWatcher = null;
    }
    if (agentsWatcher) {
      try { agentsWatcher.close(); } catch {}
      agentsWatcher = null;
    }
    if (watchersAtivos) {
      try {
        fs.unwatchFile(livePath);
        fs.unwatchFile(pausePath);
      } catch {}
      watchersAtivos = false;
    }
  }

  return {
    obterSnapshot,
    recarregar: () => carregarDelta({ emitirEventos: true }),
    solicitarPausa,
    cancelarPausa,
    dispose
  };
}
