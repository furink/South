// ═══════════════════════════════════════════════════════════════════════════
// Engine Gráfica 2.5D & GBA 16-Bit — Escritório Virtual GruppeNexus (Fase 2)
// Estética: Pokémon Ruby/Sapphire (Devon Corp Clean) + Universo SplashAbertura
// ═══════════════════════════════════════════════════════════════════════════

const canvas = document.getElementById('officeCanvas');
let ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const {
  VIEWPORT_WIDTH,
  VIEWPORT_HEIGHT,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  FOCOS_COMODOS,
  CAMAS_DORMITORIO,
  OBSTACULOS_DORMITORIO,
  clampCamera,
  estaNaJanelaSonoMinutos,
  obterHorarioEfetivoSono,
  deveExibirControleHorarioSimulado,
  obterTextoJanelaSono
} = window.GruppeDormitorio;

let estadoAtual = {
  ia_ativa: false,
  ia_origem: null,
  ia_atualizado_em: null,
  colaboradores: {},
  historico_atividades: []
};

let globalTick = 0;
let agenteSelecionadoId = null;
let horaSimuladaSono = 'real';

// ── Seletor de Estilo Visual em Tempo Real (16-Bit GBA vs Quadrinhos HQ — REC-178) ─
const STORAGE_KEY_ESTILO_VISUAL = 'gruppenexus_estilo_visual';
const ESTILOS_VISUAIS_ORDEM = ['gba', 'quadrinhos', 'cyberpunk'];
let estiloVisualAtual = (() => {
  try {
    const salvo = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY_ESTILO_VISUAL) : null;
    return ESTILOS_VISUAIS_ORDEM.includes(salvo) ? salvo : 'gba';
  } catch {
    return 'gba';
  }
})();

function isModoQuadrinhosHQ() {
  return estiloVisualAtual === 'quadrinhos' && Boolean(window.GruppeQuadrinhosHQ);
}

function isModoCyberpunk() {
  return estiloVisualAtual === 'cyberpunk';
}

function isModoAnimeCyber() {
  return estiloVisualAtual === 'cyberpunk' && Boolean(window.GruppeAnimeCyber);
}

function sincronizarEstiloVisualUI() {
  const isHQ = isModoQuadrinhosHQ();
  const isCyber = isModoCyberpunk();
  ctx.imageSmoothingEnabled = isHQ || isCyber;
  if (document.body) {
    document.body.dataset.estilo = isHQ ? 'quadrinhos' : (isCyber ? 'cyberpunk' : 'gba');
  }
  const btn = document.getElementById('btnEstiloVisual');
  if (btn) {
    btn.textContent = isHQ
      ? '💥 Estilo: Quadrinhos HQ'
      : (isCyber ? '🌆 Estilo: Anime Cyberpunk' : '🕹️ Estilo: 16-Bit');
  }
  const badge = document.getElementById('editionBadge');
  if (badge) {
    badge.textContent = isHQ ? 'GRAPHIC NOVEL HQ' : (isCyber ? 'ANIME CYBERPUNK' : 'HOENN 16-BIT');
  }
  const splashStatus = document.getElementById('splashSaudacao');
  if (splashStatus && splashStatus.textContent.includes('Escritório Virtual')) {
    splashStatus.textContent = isHQ
      ? 'Escritório Virtual Graphic Novel HQ'
      : (isCyber ? 'Escritório Virtual Anime Cyberpunk' : 'Escritório Virtual 16-Bit');
  }
  if (typeof MODOS_CICLO !== 'undefined' && typeof sincronizarBotaoCicloDia === 'function') {
    sincronizarBotaoCicloDia();
  }
}

function alternarEstiloVisual() {
  AudioGBA.playSelect();
  const idx = ESTILOS_VISUAIS_ORDEM.indexOf(estiloVisualAtual);
  estiloVisualAtual = ESTILOS_VISUAIS_ORDEM[(idx + 1) % ESTILOS_VISUAIS_ORDEM.length];
  if (typeof limparCachesSpritesInativos === 'function') {
    limparCachesSpritesInativos(estiloVisualAtual);
  }
  if (!isModoAnimeCyber()) {
    window.GruppeAnimeCyber?.limparCutInAnime?.();
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_ESTILO_VISUAL, estiloVisualAtual);
    }
  } catch {}
  sincronizarEstiloVisualUI();
  window.GruppeMusicaAmbiente?.sugerirEstiloPorVisual?.(estiloVisualAtual);
}

// ── Seletor de Perfil de Desempenho (Econômico 30 FPS vs Fluido 60 FPS — REC-179) ─
const STORAGE_KEY_DESEMPENHO = 'gruppenexus_modo_desempenho';
let modoDesempenhoAtual = (() => {
  try {
    const salvo = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY_DESEMPENHO) : null;
    return salvo === 'fluido' ? 'fluido' : 'economico';
  } catch {
    return 'economico';
  }
})();

function sincronizarModoDesempenhoUI() {
  const isEconomico = modoDesempenhoAtual !== 'fluido';
  if (document.body) {
    document.body.dataset.desempenho = isEconomico ? 'economico' : 'fluido';
  }
  const btn = document.getElementById('btnModoDesempenho');
  if (btn) {
    btn.textContent = isEconomico ? '⚡ Modo: Econômico' : '⚡ Modo: Fluido';
    btn.title = isEconomico
      ? 'Reduz o consumo de recursos do computador mantendo o escritório fluido'
      : 'Prioriza máxima fluidez visual nas animações do escritório';
    btn.classList.toggle('ia-ativa', !isEconomico);
  }
}

function alternarModoDesempenho() {
  AudioGBA.playSelect();
  modoDesempenhoAtual = modoDesempenhoAtual === 'economico' ? 'fluido' : 'economico';
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_DESEMPENHO, modoDesempenhoAtual);
    }
  } catch {}
  sincronizarModoDesempenhoUI();
}

window.addEventListener('DOMContentLoaded', () => {
  sincronizarEstiloVisualUI();
  sincronizarModoDesempenhoUI();
});

const camera = {
  x: 0,
  y: 0,
  targetX: 0,
  targetY: 0,
  zoom: 1,
  targetZoom: 1
};
const ZOOM_MIN = 0.75;
const ZOOM_MAX = 1.75;

let hoveredAgentId = null;
let sidebarHoveredAgentId = null;
let hoveredTerminal = false;
let hoveredQuadroQa = false;
let hoveredQuadroKanban = false;
const emotesContextuais = new Map();

function dispararEmoteAgente(agentId, icone = '💡', duracaoMs = 4200) {
  if (!agentId) return;
  emotesContextuais.set(agentId, { icone, expiresAt: Date.now() + duracaoMs });
}

function ajustarZoom(novoZoom, pivotClientX = null, pivotClientY = null) {
  const zClamped = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(novoZoom * 100) / 100));
  const zoomAnterior = camera.targetZoom || 1;
  if (Math.abs(zClamped - zoomAnterior) < 0.001) return zClamped;

  // Mantém foco no centro da tela (ou cursor) ao alterar o zoom
  const effWAntes = VIEWPORT_WIDTH / zoomAnterior;
  const effHAntes = VIEWPORT_HEIGHT / zoomAnterior;
  const effWDepois = VIEWPORT_WIDTH / zClamped;
  const effHDepois = VIEWPORT_HEIGHT / zClamped;
  let relX = 0.5;
  let relY = 0.5;
  if (pivotClientX !== null && pivotClientY !== null) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      relX = Math.max(0, Math.min(1, (pivotClientX - rect.left) / rect.width));
      relY = Math.max(0, Math.min(1, (pivotClientY - rect.top) / rect.height));
    }
  }
  const worldFocusX = camera.targetX + effWAntes * relX;
  const worldFocusY = camera.targetY + effHAntes * relY;
  camera.targetZoom = zClamped;
  const clamped = clampCamera(
    worldFocusX - effWDepois * relX,
    worldFocusY - effHDepois * relY,
    WORLD_WIDTH,
    WORLD_HEIGHT,
    VIEWPORT_WIDTH,
    VIEWPORT_HEIGHT,
    zClamped
  );
  camera.targetX = clamped.x;
  camera.targetY = clamped.y;
  if (prefereMovimentoReduzido()) {
    camera.zoom = zClamped;
    camera.x = clamped.x;
    camera.y = clamped.y;
  }
  atualizarBotaoVisaoInicial();
  window.GruppeNexusUI?.atualizarZoomIndicador?.(zClamped);
  return zClamped;
}

function centralizarCameraEmAgente(agentId) {
  const ag = agentesRender[agentId];
  if (!ag) return;
  const ax = ag.renderX ?? ag.x ?? 320;
  const ay = ag.renderY ?? ag.y ?? 260;
  const z = camera.targetZoom || 1;
  const effW = VIEWPORT_WIDTH / z;
  const effH = VIEWPORT_HEIGHT / z;
  const clamped = clampCamera(ax - effW / 2, ay - effH / 2, WORLD_WIDTH, WORLD_HEIGHT, VIEWPORT_WIDTH, VIEWPORT_HEIGHT, z);
  camera.targetX = clamped.x;
  camera.targetY = clamped.y;
  if (prefereMovimentoReduzido()) {
    camera.x = clamped.x;
    camera.y = clamped.y;
  }
  dispensarDicaArraste();
  atualizarBotaoVisaoInicial();
}

const panDragState = {
  active: false,
  pointerId: null,
  startClientX: 0,
  startClientY: 0,
  startCamX: 0,
  startCamY: 0,
  movedDist: 0,
  suppressClick: false
};

let prefersReducedMotionCache = (() => {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
  mql.addEventListener?.('change', (e) => {
    prefersReducedMotionCache = Boolean(e.matches);
  });
  return Boolean(mql.matches);
})();

function prefereMovimentoReduzido() {
  return prefersReducedMotionCache;
}

function dispensarDicaArraste() {
  const hint = document.getElementById('mapDragHint');
  if (hint) hint.classList.add('hidden');
}

let ultimoEstadoBotaoVisaoInicial = null;

function atualizarBotaoVisaoInicial() {
  const naOrigem = Math.round(camera.x) === 0 && Math.round(camera.y) === 0 && Math.abs((camera.zoom || 1) - 1) < 0.02;
  if (naOrigem === ultimoEstadoBotaoVisaoInicial) return;
  ultimoEstadoBotaoVisaoInicial = naOrigem;
  const btn = document.getElementById('btnVisaoInicial');
  if (btn) btn.classList.toggle('hidden', naOrigem);
  const btnBarra = document.getElementById('btnVisaoInicialBarra');
  if (btnBarra) btnBarra.classList.toggle('visao-ativa', naOrigem);
}

function focarComodo(sala) {
  const destino = FOCOS_COMODOS[sala] || FOCOS_COMODOS.engenharia;
  const z = camera.targetZoom || 1;
  let alvoX = destino.x;
  let alvoY = destino.y;
  if (z > 1.02 && Number.isFinite(destino.cx) && Number.isFinite(destino.cy)) {
    alvoX = destino.cx - (VIEWPORT_WIDTH / z) / 2;
    alvoY = destino.cy - (VIEWPORT_HEIGHT / z) / 2;
  }
  const clamped = clampCamera(alvoX, alvoY, WORLD_WIDTH, WORLD_HEIGHT, VIEWPORT_WIDTH, VIEWPORT_HEIGHT, z);
  camera.targetX = clamped.x;
  camera.targetY = clamped.y;
  if (prefereMovimentoReduzido()) {
    camera.x = clamped.x;
    camera.y = clamped.y;
  }
  dispensarDicaArraste();
  atualizarBotaoVisaoInicial();
  AudioGBA.playSelect();
}

function voltarVisaoInicial() {
  camera.targetZoom = 1;
  camera.targetX = 0;
  camera.targetY = 0;
  if (prefereMovimentoReduzido()) {
    camera.zoom = 1;
    camera.x = 0;
    camera.y = 0;
  }
  dispensarDicaArraste();
  atualizarBotaoVisaoInicial();
  window.GruppeNexusUI?.atualizarZoomIndicador?.(1);
  AudioGBA.playSelect();
}

function alterarHorarioSimulado(valor) {
  horaSimuladaSono = valor || 'real';
  AudioGBA.playSelect();
  atualizarRotinaOciosa();
  renderizarCards(estadoAtual.colaboradores || {});
  if (agenteSelecionadoId) preencherTrainerCard(agenteSelecionadoId);
}

// ── Projetor Holográfico de Atividade da IA (Sala de Reunião) ───────────────
const IA_ATIVIDADE_TTL_MS = 15 * 60 * 1000;
const PROJETOR_IA_POS = { x: 598, y: 720 };
let intensidadeHoloIA = 0;
let anguloDiamanteIA = 0;
let ultimoStatusHeaderIA = null;

function isProjetorIAAtivo() {
  if (!estadoAtual || !estadoAtual.ia_ativa) return false;
  if (estadoAtual.ia_atualizado_em) {
    const updatedMs = Date.parse(estadoAtual.ia_atualizado_em);
    if (Number.isFinite(updatedMs) && (Date.now() - updatedMs) > IA_ATIVIDADE_TTL_MS) {
      return false;
    }
  }
  return true;
}

function obterRotuloOrigemIA(origem) {
  const mapa = {
    antigravity: 'Antigravity',
    claude: 'Claude Code',
    cursor: 'Cursor',
    manual: 'Manual'
  };
  const key = String(origem || '').toLowerCase();
  return mapa[key] || (key ? key.toUpperCase() : 'IA');
}

function atualizarIndicadorProjetorHeader() {
  const btn = document.getElementById('btnProjetorIA');
  if (!btn) return;
  const ativo = isProjetorIAAtivo();
  const origem = ativo ? obterRotuloOrigemIA(estadoAtual?.ia_origem) : 'standby';
  const chave = `${ativo}_${origem}`;
  if (chave === ultimoStatusHeaderIA) return;
  ultimoStatusHeaderIA = chave;

  if (ativo) {
    btn.textContent = `💎 IA: Ativa (${origem})`;
    btn.classList.add('ia-ativa');
  } else {
    btn.textContent = '💎 IA: Standby';
    btn.classList.remove('ia-ativa');
  }
}

async function alternarSimulacaoProjetorIA() {
  AudioGBA.playSelect();
  const proximo = !isProjetorIAAtivo();
  const agora = new Date().toISOString();
  const novoEstado = {
    ...estadoAtual,
    ultima_atualizacao: agora,
    ia_ativa: proximo,
    ia_origem: 'manual',
    ia_atualizado_em: agora
  };
  atualizarEstado(novoEstado);
  try {
    await fetch('/api/estado', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(novoEstado)
    });
  } catch {}
}

// ── 1. Sintetizador de Áudio GBA 16-Bit (Web Audio API) ─────────────────────
const STORAGE_KEY_AUDIO_VOL = 'gruppenexus_audio_volume';
const AudioGBA = {
  ctx: null,
  enabled: true,
  masterVolume: (() => {
    try {
      const salvo = typeof localStorage !== 'undefined' ? Number(localStorage.getItem(STORAGE_KEY_AUDIO_VOL)) : NaN;
      return Number.isFinite(salvo) ? Math.max(0, Math.min(1, salvo / 100)) : 0.7;
    } catch {
      return 0.7;
    }
  })(),

  setVolumePercent(pct) {
    const clean = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    this.masterVolume = clean / 100;
    if (clean === 0) {
      this.enabled = false;
    } else if (!this.enabled) {
      this.enabled = true;
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY_AUDIO_VOL, String(clean));
      }
    } catch {}
    const btn = document.getElementById('btnToggleAudio');
    if (btn) {
      btn.textContent = this.enabled && this.masterVolume > 0 ? '🔊 Som GBA' : '🔇 Mudo';
      btn.classList.toggle('muted', !this.enabled || this.masterVolume === 0);
    }
    return clean;
  },

  init() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  },

  tone(freq, type, duration, vol = 0.08, delay = 0, slideTo = null) {
    if (!this.enabled || this.masterVolume <= 0) return;
    this.init();
    if (!this.ctx || this.ctx.state !== 'running') return;

    const scaledVol = Math.max(0.001, vol * this.masterVolume);
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(scaledVol, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  },

  // Clássico efeito [ ! ] de Pokémon Ruby/Sapphire
  playEmote() {
    this.tone(784, 'square', 0.07, 0.07, 0);
    this.tone(1568, 'square', 0.16, 0.08, 0.07, 1760);
  },

  // Bip clássico de confirmação GBA (Botão A)
  playSelect() {
    this.tone(1046.5, 'square', 0.05, 0.06, 0);
    this.tone(1318.5, 'square', 0.09, 0.06, 0.045);
  },

  // Boot retrô ao ligar o Modal Nexus PC (Onda 4.5)
  playPcBoot() {
    this.tone(523.25, 'square', 0.06, 0.06, 0);
    this.tone(659.25, 'square', 0.06, 0.06, 0.055);
    this.tone(1046.5, 'triangle', 0.14, 0.07, 0.11);
  },

  // Clique tátil nas teclas físicas do Nexus PC (Onda 4.5)
  playKeyClick() {
    this.tone(920, 'triangle', 0.028, 0.055, 0, 520);
  },

  // Blip suave de diálogo RPG no Comms Ao Vivo (Onda 4.5)
  playChatBlip() {
    this.tone(698.46, 'triangle', 0.045, 0.05, 0, 880);
  },

  // Mini-fanfarra (3 notas) para sucesso de loop/eval (Onda 4.5)
  playSuccessFanfare() {
    this.tone(523.25, 'square', 0.07, 0.06, 0);
    this.tone(659.25, 'square', 0.07, 0.06, 0.075);
    this.tone(1046.5, 'square', 0.18, 0.07, 0.15);
  },

  // Buzz discreto para falha de comando/eval (Onda 4.5)
  playErrorBuzz() {
    this.tone(210, 'sawtooth', 0.1, 0.06, 0, 175);
    this.tone(155, 'sawtooth', 0.16, 0.06, 0.1, 130);
  },

  // Quique da bolinha de Ping-Pong
  playPing(isLeft) {
    const f = isLeft ? 587.33 : 659.25;
    this.tone(f, 'triangle', 0.055, 0.06, 0, f * 1.15);
  },

  // Impacto de golpe no Ringue de Boxe (Tackle / Mach Punch)
  playHit() {
    this.tone(190, 'sawtooth', 0.12, 0.09, 0, 48);
    this.tone(110, 'square', 0.09, 0.07, 0.02, 40);
  },

  // Acorde cristalino da abertura Gruppe
  playSplashChime() {
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
    notes.forEach((n, i) => {
      this.tone(n, 'triangle', 0.28, 0.06, i * 0.07);
    });
  },

  // Efeito clássico 8-bit de ficha / 1UP no Fliperama Gruppe Arcade
  playArcadeCoin() {
    this.tone(987.77, 'square', 0.07, 0.06, 0);
    this.tone(1318.51, 'square', 0.18, 0.07, 0.07);
  },

  // Blip retrô de combo / ponto no Fliperama
  playArcadeBlip(combo = false) {
    const base = combo ? 880 : 660;
    this.tone(base, 'square', 0.05, 0.045, 0, base * 1.25);
  },

  // Trovão grave para o clima Tempestade
  playThunder() {
    if (!this.enabled) return;
    if (window.GruppeMusicaAmbiente?.tocarTrovao?.()) return;
    this.tone(92, 'sawtooth', 0.28, 0.06, 0, 42);
    this.tone(68, 'triangle', 0.45, 0.07, 0.14, 34);
  }
};
if (typeof window !== 'undefined') {
  window.AudioGBA = AudioGBA;
}

function alternarAudio() {
  AudioGBA.init();
  AudioGBA.enabled = !AudioGBA.enabled;
  const btn = document.getElementById('btnToggleAudio');
  if (btn) {
    btn.textContent = AudioGBA.enabled ? '🔊 Som GBA' : '🔇 Mudo';
    btn.classList.toggle('muted', !AudioGBA.enabled);
  }
  if (AudioGBA.enabled) {
    AudioGBA.playSelect();
  }
}

// Desbloqueia AudioContext na primeira interação
window.addEventListener('pointerdown', () => AudioGBA.init(), { once: true });

// ── 2. Vinheta SplashAbertura, Relógio Corporativo & Ciclo Dia/Noite ────────
let splashTimeout = null;

const MODOS_CICLO = ['auto', 'amanhecer', 'dia', 'entardecer', 'anoitecer'];
let indiceModoCiclo = 0; // Começa em 'auto'

const META_FASE_DIA = {
  amanhecer:  { icone: '🌅', rotulo: 'Amanhecer' },
  dia:        { icone: '☀️', rotulo: 'Dia' },
  entardecer: { icone: '🌇', rotulo: 'Entardecer' },
  anoitecer:  { icone: '🌙', rotulo: 'Anoitecer' }
};

function calcularFasePorHora(h) {
  if (h >= 5 && h < 8) return 'amanhecer';
  if (h >= 8 && h < 17) return 'dia';
  if (h >= 17 && h < 19) return 'entardecer';
  return 'anoitecer';
}

function obterFaseDiaAtual() {
  const modo = MODOS_CICLO[indiceModoCiclo];
  if (modo === 'auto') {
    return calcularFasePorHora(new Date().getHours());
  }
  return modo;
}

let ultimaChaveCicloDiaUI = '';

function sincronizarBotaoCicloDia() {
  const modo = MODOS_CICLO[indiceModoCiclo];
  const fase = obterFaseDiaAtual();
  const mostrarControleHora = deveExibirControleHorarioSimulado(fase);
  const isCyber = isModoCyberpunk();
  const chaveUI = `${modo}|${fase}|${mostrarControleHora ? 1 : 0}|${isCyber ? 1 : 0}`;
  if (chaveUI === ultimaChaveCicloDiaUI) return;
  ultimaChaveCicloDiaUI = chaveUI;

  const meta = META_FASE_DIA[fase] || META_FASE_DIA.dia;
  const temaEscuro = isCyber || fase === 'entardecer' || fase === 'anoitecer';
  if (document.body) {
    document.body.dataset.ciclo = fase;
    document.body.dataset.theme = temaEscuro ? 'dark' : 'light';
  }
  if (document.documentElement) {
    document.documentElement.dataset.theme = temaEscuro ? 'dark' : 'light';
  }
  const btn = document.getElementById('btnCicloDia');
  if (btn) {
    btn.textContent = modo === 'auto'
      ? `${meta.icone} Ciclo: Auto (${meta.rotulo})`
      : `${meta.icone} Ciclo: ${meta.rotulo}`;
  }

  const timeControl = document.getElementById('simHoraControl');
  const timeSelect = document.getElementById('simHoraSelect');
  if (timeControl) {
    timeControl.classList.toggle('hidden', !mostrarControleHora);
  }
  if (!mostrarControleHora && horaSimuladaSono !== 'real') {
    horaSimuladaSono = 'real';
    if (timeSelect) timeSelect.value = 'real';
  }
}

function alternarModoCicloDia() {
  AudioGBA.playSelect();
  indiceModoCiclo = (indiceModoCiclo + 1) % MODOS_CICLO.length;
  sincronizarBotaoCicloDia();
}

function saudacaoPorHora(h) {
  if (h >= 5 && h < 12) return 'Bom dia';
  if (h >= 12 && h < 18) return 'Boa tarde';
  return 'Boa noite';
}

function atualizarRelogioHeader() {
  const agora = new Date();
  const dd = String(agora.getDate()).padStart(2, '0');
  const mm = String(agora.getMonth() + 1).padStart(2, '0');
  const yyyy = agora.getFullYear();
  const hh = String(agora.getHours()).padStart(2, '0');
  const min = String(agora.getMinutes()).padStart(2, '0');
  const ss = String(agora.getSeconds()).padStart(2, '0');

  const saudacao = `${saudacaoPorHora(agora.getHours())} · ${dd}-${mm}-${yyyy} · ${hh}:${min}`;
  const elSplash = document.getElementById('splashSaudacao');
  if (elSplash) elSplash.textContent = saudacao;

  const elClock = document.getElementById('headerClock');
  if (elClock) elClock.textContent = `${saudacaoPorHora(agora.getHours())} · ${hh}:${min}:${ss}`;

  sincronizarBotaoCicloDia();
}

setInterval(atualizarRelogioHeader, 1000);
atualizarRelogioHeader();

function encerrarSplash() {
  const overlay = document.getElementById('splashOverlay');
  if (!overlay || !overlay.classList.contains('ativo')) return;
  clearTimeout(splashTimeout);
  overlay.classList.add('saindo');
  setTimeout(() => {
    overlay.classList.remove('ativo', 'saindo');
  }, 600);
}

function reproduzirSplash() {
  const overlay = document.getElementById('splashOverlay');
  if (!overlay) return;
  clearTimeout(splashTimeout);
  overlay.classList.remove('ativo', 'saindo');
  void overlay.offsetWidth; // força reflow da animação
  overlay.classList.add('ativo');
  AudioGBA.playSplashChime();
  splashTimeout = setTimeout(encerrarSplash, 2500);
}

document.getElementById('splashOverlay')?.addEventListener('click', encerrarSplash);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
    encerrarSplash();
  }
});

// Executa abertura suave na carga inicial
window.addEventListener('DOMContentLoaded', () => {
  const overlay = document.getElementById('splashOverlay');
  if (overlay) {
    overlay.classList.add('ativo');
    splashTimeout = setTimeout(encerrarSplash, 2300);
  }
  setTimeout(dispensarDicaArraste, 6000);
});

// ── 3. Zonas Lógicas e Grafo de Portas (Pathfinding 2.5D — Mundo 1760x760) ─
const ZONAS = {
  mesa_trabalho_1:   { x: 107, y: 196, label: 'Bancada Alex', tipo: 'mesa', sala: 'engenharia' },
  mesa_trabalho_2:   { x: 307, y: 196, label: 'Bancada Sofia', tipo: 'mesa', sala: 'engenharia' },
  mesa_trabalho_3:   { x: 507, y: 196, label: 'Bancada Helena', tipo: 'mesa', sala: 'engenharia' },
  mesa_trabalho_4:   { x: 107, y: 344, label: 'Bancada Marcus', tipo: 'mesa', sala: 'engenharia' },
  mesa_trabalho_5:   { x: 307, y: 344, label: 'Bancada Maya', tipo: 'mesa', sala: 'engenharia' },
  mesa_trabalho_6:   { x: 507, y: 344, label: 'Bancada Dante', tipo: 'mesa', sala: 'engenharia' },
  atendimento_movel: { x: 594, y: 236, label: 'Atendimento Móvel', tipo: 'movel', sala: 'engenharia' },
  mesa_reuniao:      { x: 318, y: 600, label: 'Sala de Reunião', tipo: 'reuniao', sala: 'reuniao' },
  area_lazer:        { x: 965, y: 240, label: 'Lounge & Arcade', tipo: 'lazer', sala: 'lounge' },
  ringue_boxe:       { x: 935, y: 602, label: 'PR Clash Arena', tipo: 'boxe', sala: 'boxe' },
  dormitorio:        { x: 1464, y: 340, label: 'Dormitório', tipo: 'dormitorio', sala: 'dormitorio' }
};

// Coordenadas das Portas nas Divisórias (Divisória Vertical x=640 e x=1200, Horizontal y=430)
const PORTAS = {
  eng_reuniao:       { x: 320, y: 430 },
  eng_lounge:        { x: 640, y: 245 },
  lounge_boxe:       { x: 750, y: 430 },
  reuniao_boxe:      { x: 640, y: 595 },
  lounge_dormitorio: { x: 1200, y: 250 }
};

// ── Mapa de Colisão (Paredes, Bancadas, Mesa de Reunião, Ping-Pong, Dormitório) ─
const NAV_GRID_STEP = 12;
const NAV_COLS = Math.ceil(WORLD_WIDTH / NAV_GRID_STEP);
const NAV_ROWS = Math.ceil(WORLD_HEIGHT / NAV_GRID_STEP);

const OBSTACULOS_RETANGULARES = [
  // Divisória Vertical Central (x = 634..646) — vãos livres em y=213..277 e y=563..627
  { x1: 634, y1: 84,  x2: 646, y2: 212 },
  { x1: 634, y1: 278, x2: 646, y2: 562 },
  { x1: 634, y1: 628, x2: 646, y2: 760 },
  // Divisória Horizontal Central (y = 424..436) — vãos livres em x=287..353 e x=717..783
  { x1: 0,   y1: 424, x2: 286, y2: 436 },
  { x1: 354, y1: 424, x2: 716, y2: 436 },
  { x1: 784, y1: 424, x2: 1200,y2: 436 },
  // 6 Estações de Trabalho (Engenharia em grade simétrica 3x2) — assentos abaixo de y2 preservados livres
  { x1: 42,  y1: 118, x2: 172, y2: 184 }, // Bancada 1 (Alex: assento 107, 196)
  { x1: 242, y1: 118, x2: 372, y2: 184 }, // Bancada 2 (Sofia: assento 307, 196)
  { x1: 380, y1: 118, x2: 434, y2: 174 }, // Quadro de QA Diegético (ao lado da bancada da Sofia)
  { x1: 442, y1: 118, x2: 572, y2: 184 }, // Bancada 3 (Helena: assento 507, 196)
  { x1: 42,  y1: 266, x2: 172, y2: 332 }, // Bancada 4 (Marcus: assento 107, 344)
  { x1: 242, y1: 266, x2: 372, y2: 332 }, // Bancada 5 (Maya: assento 307, 344)
  { x1: 442, y1: 266, x2: 572, y2: 332 }, // Bancada 6 (Dante: assento 507, 344)
  // Flipchart na Sala de Reunião
  { x1: 72,  y1: 480, x2: 112, y2: 522 },
  // Projetor Holográfico de Atividade da IA (Canto Inferior Direito da Sala de Reunião)
  { x1: 576, y1: 698, x2: 620, y2: 742 },
  // Mobiliário do Lounge, Ping-Pong & Fliperama
  { x1: 672, y1: 102, x2: 764, y2: 150 }, // Balcão de Café Espresso
  { x1: 784, y1: 120, x2: 826, y2: 144 }, // Mesa Bistrô Redonda
  { x1: 692, y1: 308, x2: 764, y2: 338 }, // Mesa de Centro do Lounge
  { x1: 848, y1: 186, x2: 1082,y2: 296 }, // Mesa Oficial de Ping-Pong (cabeceiras 835 e 1095 livres)
  { x1: 960, y1: 316, x2: 1040,y2: 364 }, // Fliperama 16-Bit Gruppe Arcade (postos frontais y=380 livres)
  ...OBSTACULOS_DORMITORIO
];

// Mesa Oval Executiva da Sala de Reunião (cx=318, cy=600) — assentos ao redor livres
const OBSTACULOS_ELIPTICOS = [
  { cx: 318, cy: 600, rx: 114, ry: 48 }
];

function isPontoNavegavel(x, y) {
  if (x < 18 || x > WORLD_WIDTH - 18 || y < 96 || y > WORLD_HEIGHT - 16) return false;
  for (let i = 0; i < OBSTACULOS_RETANGULARES.length; i++) {
    const r = OBSTACULOS_RETANGULARES[i];
    if (x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2) return false;
  }
  for (let i = 0; i < OBSTACULOS_ELIPTICOS.length; i++) {
    const e = OBSTACULOS_ELIPTICOS[i];
    const nx = (x - e.cx) / e.rx;
    const ny = (y - e.cy) / e.ry;
    if (nx * nx + ny * ny <= 1) return false;
  }
  return true;
}

const NAV_GRID = (() => {
  const grid = new Uint8Array(NAV_COLS * NAV_ROWS);
  for (let gy = 0; gy < NAV_ROWS; gy++) {
    const cy = gy * NAV_GRID_STEP + NAV_GRID_STEP / 2;
    for (let gx = 0; gx < NAV_COLS; gx++) {
      const cx = gx * NAV_GRID_STEP + NAV_GRID_STEP / 2;
      grid[gy * NAV_COLS + gx] = isPontoNavegavel(cx, cy) ? 1 : 0;
    }
  }
  return grid;
})();

function isCelulaLivre(gx, gy) {
  if (gx < 0 || gx >= NAV_COLS || gy < 0 || gy >= NAV_ROWS) return false;
  return NAV_GRID[gy * NAV_COLS + gx] === 1;
}

function encontrarCelulaLivreMaisProxima(px, py) {
  const gx0 = Math.max(0, Math.min(NAV_COLS - 1, Math.floor(px / NAV_GRID_STEP)));
  const gy0 = Math.max(0, Math.min(NAV_ROWS - 1, Math.floor(py / NAV_GRID_STEP)));
  if (isCelulaLivre(gx0, gy0)) return { gx: gx0, gy: gy0 };

  for (let raio = 1; raio <= 14; raio++) {
    let melhor = null;
    let melhorDist = Infinity;
    for (let dy = -raio; dy <= raio; dy++) {
      for (let dx = -raio; dx <= raio; dx++) {
        if (Math.abs(dx) !== raio && Math.abs(dy) !== raio) continue;
        const nx = gx0 + dx;
        const ny = gy0 + dy;
        if (!isCelulaLivre(nx, ny)) continue;
        const cx = nx * NAV_GRID_STEP + NAV_GRID_STEP / 2;
        const cy = ny * NAV_GRID_STEP + NAV_GRID_STEP / 2;
        const d = Math.hypot(cx - px, cy - py);
        if (d < melhorDist) {
          melhorDist = d;
          melhor = { gx: nx, gy: ny };
        }
      }
    }
    if (melhor) return melhor;
  }
  return { gx: gx0, gy: gy0 };
}

function temLinhaDeVisaoLivre(x1, y1, x2, y2) {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  if (dist < 1) return isPontoNavegavel(x2, y2);
  const passos = Math.max(2, Math.ceil(dist / 4));
  for (let i = 1; i <= passos; i++) {
    const t = i / passos;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    if (!isPontoNavegavel(px, py)) return false;
  }
  return true;
}

function suavizarWaypoints(origX, origY, pontosBrutos) {
  if (pontosBrutos.length <= 1) return pontosBrutos;
  const resultado = [];
  let atual = { x: origX, y: origY };
  let idx = 0;

  while (idx < pontosBrutos.length) {
    let maisDistante = idx;
    for (let j = pontosBrutos.length - 1; j > idx; j--) {
      if (temLinhaDeVisaoLivre(atual.x, atual.y, pontosBrutos[j].x, pontosBrutos[j].y)) {
        maisDistante = j;
        break;
      }
    }
    const proximo = pontosBrutos[maisDistante];
    resultado.push(proximo);
    atual = proximo;
    idx = maisDistante + 1;
  }
  return resultado;
}

function determinarSalaPorPonto(x, y) {
  if (x >= 1200) return 'dormitorio';
  if (x < 640 && y < 430) return 'engenharia';
  if (x < 640 && y >= 430) return 'reuniao';
  if (x >= 640 && y < 430) return 'lounge';
  return 'boxe';
}

function calcularWaypoints(origX, origY, destX, destY) {
  if (isPontoNavegavel(origX, origY) && isPontoNavegavel(destX, destY) && temLinhaDeVisaoLivre(origX, origY, destX, destY)) {
    return [{ x: destX, y: destY }];
  }

  const start = encontrarCelulaLivreMaisProxima(origX, origY);
  const goal = encontrarCelulaLivreMaisProxima(destX, destY);
  const startIdx = start.gy * NAV_COLS + start.gx;
  const goalIdx = goal.gy * NAV_COLS + goal.gx;

  if (startIdx === goalIdx) {
    return [{ x: destX, y: destY }];
  }

  const totalNos = NAV_COLS * NAV_ROWS;
  const gScore = new Float32Array(totalNos);
  gScore.fill(Infinity);
  const cameFrom = new Int32Array(totalNos);
  cameFrom.fill(-1);
  const closed = new Uint8Array(totalNos);

  const heapIdx = [];
  const heapF = [];

  function pushHeap(idx, f) {
    heapIdx.push(idx);
    heapF.push(f);
    let i = heapIdx.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapF[p] <= heapF[i]) break;
      [heapIdx[p], heapIdx[i]] = [heapIdx[i], heapIdx[p]];
      [heapF[p], heapF[i]] = [heapF[i], heapF[p]];
      i = p;
    }
  }

  function popHeap() {
    const top = heapIdx[0];
    const lastIdx = heapIdx.pop();
    const lastF = heapF.pop();
    if (heapIdx.length > 0) {
      heapIdx[0] = lastIdx;
      heapF[0] = lastF;
      let i = 0;
      const n = heapIdx.length;
      while (true) {
        let menor = i;
        const l = i * 2 + 1;
        const r = l + 1;
        if (l < n && heapF[l] < heapF[menor]) menor = l;
        if (r < n && heapF[r] < heapF[menor]) menor = r;
        if (menor === i) break;
        [heapIdx[i], heapIdx[menor]] = [heapIdx[menor], heapIdx[i]];
        [heapF[i], heapF[menor]] = [heapF[menor], heapF[i]];
        i = menor;
      }
    }
    return top;
  }

  function heuristica(gx, gy) {
    const dx = Math.abs(gx - goal.gx);
    const dy = Math.abs(gy - goal.gy);
    return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
  }

  const dirs = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]
  ];

  gScore[startIdx] = 0;
  pushHeap(startIdx, heuristica(start.gx, start.gy));

  let encontrou = false;
  while (heapIdx.length > 0) {
    const currIdx = popHeap();
    if (currIdx === goalIdx) {
      encontrou = true;
      break;
    }
    if (closed[currIdx]) continue;
    closed[currIdx] = 1;

    const cx = currIdx % NAV_COLS;
    const cy = Math.floor(currIdx / NAV_COLS);

    for (let d = 0; d < dirs.length; d++) {
      const [dx, dy, custo] = dirs[d];
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isCelulaLivre(nx, ny)) continue;
      // Impede corte de quina em mesas e paredes
      if (dx !== 0 && dy !== 0) {
        if (!isCelulaLivre(cx + dx, cy) || !isCelulaLivre(cx, cy + dy)) continue;
      }
      const nIdx = ny * NAV_COLS + nx;
      if (closed[nIdx]) continue;

      const tentG = gScore[currIdx] + custo;
      if (tentG < gScore[nIdx]) {
        cameFrom[nIdx] = currIdx;
        gScore[nIdx] = tentG;
        pushHeap(nIdx, tentG + heuristica(nx, ny));
      }
    }
  }

  if (!encontrou) {
    return [{ x: destX, y: destY }];
  }

  const caminhoNos = [];
  let cursor = goalIdx;
  while (cursor !== -1 && cursor !== startIdx) {
    const gx = cursor % NAV_COLS;
    const gy = Math.floor(cursor / NAV_COLS);
    caminhoNos.push({
      x: gx * NAV_GRID_STEP + NAV_GRID_STEP / 2,
      y: gy * NAV_GRID_STEP + NAV_GRID_STEP / 2
    });
    cursor = cameFrom[cursor];
  }
  caminhoNos.reverse();

  // Substitui o último nó pela coordenada exata de destino (se navegável ou destino nominal)
  if (caminhoNos.length > 0) {
    caminhoNos[caminhoNos.length - 1] = { x: destX, y: destY };
  } else {
    caminhoNos.push({ x: destX, y: destY });
  }

  return suavizarWaypoints(origX, origY, caminhoNos);
}

// ── 4. Gerador Procedural de Sprites Overworld Hi-Bit (32x48 em Offscreen) ──
const SPRITE_CACHE = {};

function criarSpriteGBA(id, dir, frame, blink = false) {
  const key = `${id}_${dir}_${frame}_${blink ? 1 : 0}`;
  if (SPRITE_CACHE[key]) return SPRITE_CACHE[key];

  const off = document.createElement('canvas');
  off.width = 32;
  off.height = 48;
  const c = off.getContext('2d');

  const isAlex = id === 'AGT-001';
  const isSofia = id === 'AGT-002';
  const isHelena = id === 'AGT-003';
  const isMarcus = id === 'AGT-004';
  const isMaya = id === 'AGT-005';
  const isNora = id === 'AGT-006';
  const isDante = id === 'AGT-007';

  const PERFIS_PALETA = {
    'AGT-001': { // Alex: Azul Gruppe / Tech / Headset Ciano
      I: '#0284C7',
      H: '#3B2110', h: '#5C361E', k: '#8A5636',
      C: '#2563EB', c: '#1E40AF', L: '#60A5FA',
      P: '#1E293B', p: '#0F172A',
      A: '#38BDF8', a: '#0284C7',
      B: '#DC2626', b: '#991B1B'
    },
    'AGT-002': { // Sofia: Esmeralda Executivo / Governança / Óculos & Tiara
      I: '#059669',
      H: '#7C2D12', h: '#B45309', k: '#F59E0B',
      C: '#10B981', c: '#047857', L: '#6EE7B7',
      P: '#1E293B', p: '#0F172A',
      A: '#FBBF24', a: '#D97706',
      B: '#1E293B', b: '#0F172A'
    },
    'AGT-003': { // Helena: Violeta Royal / Requisitos & PO / Chanel & Pingente
      I: '#8B5CF6',
      H: '#1F1612', h: '#38251B', k: '#593C2E',
      C: '#7C3AED', c: '#5B21B6', L: '#A78BFA',
      P: '#1E293B', p: '#0F172A',
      A: '#C084FC', a: '#7E22CE',
      B: '#2E1065', b: '#1E1B4B'
    },
    'AGT-004': { // Marcus: Âmbar Bronze / Arquitetura & Dados / Clássico & Oxford
      I: '#D97706',
      H: '#451A03', h: '#78350F', k: '#B45309',
      C: '#B45309', c: '#78350F', L: '#F59E0B',
      P: '#1E293B', p: '#0F172A',
      A: '#FCD34D', a: '#D97706',
      B: '#451A03', b: '#290E02'
    },
    'AGT-005': { // Maya: Magenta Pink / UX & Design / Pixie & Headphone Retrô
      I: '#EC4899',
      H: '#18181B', h: '#27272A', k: '#F472B6',
      C: '#DB2777', c: '#9D174D', L: '#F472B6',
      P: '#1E293B', p: '#0F172A',
      A: '#F472B6', a: '#BE185D',
      B: '#F43F5E', b: '#9F1239'
    },
    'AGT-006': { // Nora: Ciano / Turquesa Neon / Liaison Executiva & Earpiece Holo
      I: '#0891B2',
      H: '#0F172A', h: '#1E293B', k: '#22D3EE',
      C: '#0891B2', c: '#0E7490', L: '#67E8F9',
      P: '#1E293B', p: '#0F172A',
      A: '#22D3EE', a: '#06B6D4',
      B: '#0891B2', b: '#155E75'
    },
    'AGT-007': { // Dante Scout: Laranja Coral / Git Flame / Explorador de Fontes & Visor Tático
      I: '#EA580C',
      H: '#271912', h: '#4A2C1D', k: '#FB923C',
      C: '#EA580C', c: '#C2410C', L: '#FB923C',
      P: '#1E293B', p: '#0F172A',
      A: '#FDBA74', a: '#F97316',
      B: '#451A03', b: '#290E02'
    }
  };

  const perfil = PERFIS_PALETA[id] || PERFIS_PALETA['AGT-001'];

  // Paleta Hi-Bit 32x48 (4x densidade de pixels) com sombreamento em 3 tons
  const pal = {
    O: '#181820', // Contorno escuro profundo
    S: '#FFE4C4', // Pele base clara
    s: '#F3B982', // Pele tom médio / sombra suave
    d: '#D9955A', // Pele sombra profunda (pescoço/orelha)
    r: '#FDA4AF', // Rubor facial suave
    W: '#FFFFFF', // Branco puro
    G: '#CBD5E1', // Cinza claro metálico (zíper / detalhes)
    E: '#0F172A', // Pupila / contorno dos olhos
    F: '#334155', // Armação dos óculos / haste do microfone
    ...perfil
  };

  function px(x, y, w, h, colorKey) {
    c.fillStyle = pal[colorKey] || colorKey;
    c.fillRect(x, y, w, h);
  }

  const walkOffset = frame === 1 ? -1 : (frame === 2 ? 1 : 0);
  const headBob = frame !== 0 ? 1 : 0;
  const hy = 2 + headBob;

  // --- 1. CABEÇA HI-BIT 32x48 (x: 6..25, y: hy..hy+20) ---
  // Silhueta arredondada do contorno da cabeça
  px(8, hy, 16, 1, 'O');
  px(6, hy + 1, 20, 2, 'O');
  px(5, hy + 3, 22, 15, 'O');
  px(6, hy + 18, 20, 2, 'O');
  px(8, hy + 20, 16, 1, 'O');

  if (dir === 'up') {
    // Costas da cabeça: cabelo em camadas com volume e brilho especular
    px(6, hy + 2, 20, 17, 'H');
    px(7, hy + 3, 18, 12, 'h');
    px(9, hy + 4, 14, 4, 'k');
    px(11, hy + 9, 10, 2, 'k');

    if (isAlex) {
      // Pontas espetadas na nuca (Alex) + Conchas do Headset nas laterais
      px(7, hy + 17, 3, 3, 'H');
      px(12, hy + 18, 4, 3, 'H');
      px(18, hy + 17, 3, 3, 'H');
      // Arco e conchas do headset
      px(6, hy + 2, 20, 2, 'F');
      px(4, hy + 8, 3, 7, 'O');
      px(25, hy + 8, 3, 7, 'O');
      px(5, hy + 9, 2, 5, 'A');
      px(25, hy + 9, 2, 5, 'A');
    } else if (isSofia) {
      // Cabelo longo ondulado da Sofia caindo pelas costas
      px(5, hy + 15, 22, 11, 'O');
      px(6, hy + 14, 20, 11, 'H');
      px(7, hy + 15, 18, 8, 'h');
      px(9, hy + 17, 4, 5, 'k');
      px(19, hy + 17, 4, 5, 'k');
      // Tiara dourada vista por trás
      px(7, hy + 3, 18, 2, 'A');
    } else if (isHelena) {
      // Corte bob chanel sofisticado com pontas simétricas
      px(5, hy + 14, 22, 7, 'O');
      px(6, hy + 13, 20, 6, 'H');
      px(8, hy + 14, 16, 4, 'h');
      px(10, hy + 15, 12, 2, 'k');
    } else if (isMarcus) {
      // Corte clássico curto corporativo com nuca alinhada
      px(8, hy + 16, 16, 2, 'd');
      px(9, hy + 15, 14, 2, 'H');
    } else if (isMaya) {
      // Pixie moderno com mechas rosa na base e headphones no pescoço
      px(6, hy + 13, 20, 5, 'H');
      px(8, hy + 14, 16, 3, 'k');
      px(6, hy + 18, 4, 3, 'A');
      px(22, hy + 18, 4, 3, 'A');
      px(10, hy + 19, 12, 2, 'F');
    } else if (isNora) {
      // Corte executivo longo azul-noite com reflexos ciano e comunicador bluetooth
      px(6, hy + 13, 20, 8, 'H');
      px(9, hy + 14, 14, 4, 'h');
      px(11, hy + 15, 10, 2, 'k');
      px(24, hy + 11, 3, 3, 'A');
    } else if (isDante) {
      // Cabelo desalinhado de explorador + faixa traseira dos óculos de aviador
      px(7, hy + 16, 4, 3, 'H');
      px(14, hy + 17, 4, 2, 'H');
      px(21, hy + 16, 4, 3, 'H');
      px(6, hy + 5, 20, 2, 'F');
      px(14, hy + 5, 4, 2, 'A');
    }
  } else if (dir === 'down') {
    // Orelhas laterais com sombra interna
    px(4, hy + 10, 2, 5, 'O');
    px(26, hy + 10, 2, 5, 'O');
    px(5, hy + 11, 1, 3, 's');
    px(26, hy + 11, 1, 3, 's');

    // Base do rosto com sombreamento no queixo e têmporas
    px(6, hy + 6, 20, 13, 'S');
    px(6, hy + 17, 20, 2, 's');
    px(8, hy + 19, 16, 1, 'd');
    px(6, hy + 8, 1, 9, 's');
    px(25, hy + 8, 1, 9, 's');

    // Topo do cabelo e franja em 3 tons
    px(7, hy + 1, 18, 6, 'H');
    px(8, hy + 2, 16, 4, 'h');
    px(10, hy + 2, 12, 2, 'k');

    // Costeletas / mechas laterais emoldurando o rosto
    px(6, hy + 6, 2, 6, 'H');
    px(24, hy + 6, 2, 6, 'H');

    if (isAlex) {
      // Franja assimétrica estilizada do Alex
      px(8, hy + 6, 4, 3, 'H');
      px(9, hy + 6, 3, 2, 'h');
      px(14, hy + 6, 5, 4, 'H');
      px(15, hy + 6, 3, 2, 'h');
      px(21, hy + 6, 3, 2, 'H');

      // Headset Pro com conchas Ciano e microfone boom
      px(4, hy + 8, 3, 7, 'O');
      px(25, hy + 8, 3, 7, 'O');
      px(4, hy + 9, 2, 5, 'a');
      px(5, hy + 10, 1, 3, 'A');
      px(26, hy + 9, 2, 5, 'a');
      px(26, hy + 10, 1, 3, 'A');
      // Microfone discreto vindo da concha esquerda
      px(5, hy + 15, 3, 1, 'F');
      px(8, hy + 16, 2, 1, 'A');
    } else if (isSofia) {
      // Tiara dourada executiva com reflexo
      px(8, hy + 2, 16, 2, 'a');
      px(10, hy + 2, 12, 1, 'A');
      px(14, hy + 2, 4, 1, 'W');
      // Franja repartida suave e mechas longas sobre os ombros
      px(7, hy + 5, 5, 3, 'h');
      px(20, hy + 5, 5, 3, 'h');
      px(4, hy + 11, 3, 14, 'O');
      px(25, hy + 11, 3, 14, 'O');
      px(5, hy + 10, 2, 14, 'H');
      px(25, hy + 10, 2, 14, 'H');
      px(5, hy + 12, 1, 9, 'h');
      px(26, hy + 12, 1, 9, 'h');
    } else if (isHelena) {
      // Franja lateral elegante e mechas chanel
      px(7, hy + 5, 8, 4, 'H');
      px(8, hy + 6, 6, 2, 'h');
      px(18, hy + 5, 7, 3, 'H');
      px(4, hy + 10, 2, 9, 'O');
      px(26, hy + 10, 2, 9, 'O');
      px(5, hy + 10, 2, 8, 'H');
      px(25, hy + 10, 2, 8, 'H');
    } else if (isMarcus) {
      // Franja clássica repartida
      px(8, hy + 5, 6, 3, 'H');
      px(16, hy + 5, 8, 3, 'H');
      px(10, hy + 5, 4, 2, 'h');
      // Barba / cavanhaque sutil
      px(12, hy + 18, 8, 2, 'h');
      px(13, hy + 17, 6, 1, 'h');
    } else if (isMaya) {
      // Franja moderna com mecha rosa
      px(8, hy + 5, 16, 4, 'H');
      px(13, hy + 5, 5, 3, 'k');
      px(14, hy + 6, 3, 2, 'W');
      // Headphones retrô no pescoço
      px(4, hy + 16, 4, 4, 'A');
      px(24, hy + 16, 4, 4, 'A');
      px(8, hy + 19, 16, 2, 'F');
    } else if (isNora) {
      // Cabelo lateral elegante com mechas ciano + auricular bluetooth luminoso
      px(8, hy + 5, 16, 3, 'H');
      px(18, hy + 5, 5, 2, 'k');
      px(5, hy + 12, 3, 8, 'H');
      px(24, hy + 12, 3, 8, 'H');
      // Earpiece Bluetooth ciano neon na orelha direita
      px(24, hy + 11, 3, 3, 'A');
      px(25, hy + 12, 1, 1, 'W');
    } else if (isDante) {
      // Óculos de aviador / visor tático na testa + franja aventureira
      px(7, hy + 4, 18, 2, 'F');
      px(9, hy + 3, 5, 4, 'O');
      px(18, hy + 3, 5, 4, 'O');
      px(10, hy + 4, 3, 2, 'A');
      px(19, hy + 4, 3, 2, 'A');
      px(10, hy + 4, 1, 1, 'W');
      px(19, hy + 4, 1, 1, 'W');
      px(14, hy + 4, 4, 1, 'G');
      px(8, hy + 7, 4, 2, 'H');
      px(20, hy + 7, 4, 2, 'H');
    }

    // Sobrancelhas expressivas
    px(9, hy + 9, 4, 1, 'H');
    px(19, hy + 9, 4, 1, 'H');

    // Olhos detalhados (com suporte a piscada natural)
    if (blink) {
      px(9, hy + 12, 4, 1, 'O');
      px(19, hy + 12, 4, 1, 'O');
      px(10, hy + 13, 2, 1, 's');
      px(20, hy + 13, 2, 1, 's');
    } else {
      // Esclera branca + Íris colorida + Pupila + Catchlight brilhante
      px(9, hy + 11, 4, 4, 'W');
      px(19, hy + 11, 4, 4, 'W');
      px(10, hy + 11, 3, 4, 'I');
      px(19, hy + 11, 3, 4, 'I');
      px(10, hy + 12, 2, 3, 'E');
      px(20, hy + 12, 2, 3, 'E');
      px(9, hy + 11, 2, 2, 'W');
      px(19, hy + 11, 2, 2, 'W');
    }

    // Óculos de armação fina da Sofia (com reflexo sutil na lente)
    if (isSofia) {
      px(8, hy + 10, 6, 1, 'F');
      px(18, hy + 10, 6, 1, 'F');
      px(14, hy + 11, 4, 1, 'F');
      px(8, hy + 11, 1, 4, 'F');
      px(13, hy + 11, 1, 4, 'F');
      px(18, hy + 11, 1, 4, 'F');
      px(23, hy + 11, 1, 4, 'F');
      px(8, hy + 15, 6, 1, 'F');
      px(18, hy + 15, 6, 1, 'F');
    }

    // Rubor suave nas bochechas e sorriso confiante
    px(7, hy + 14, 2, 2, 'r');
    px(23, hy + 14, 2, 2, 'r');
    px(14, hy + 16, 4, 1, 'd');
    px(15, hy + 15, 2, 1, 's');
  } else {
    // Perfil Lateral (Left ou Right)
    const isRight = dir === 'right';
    px(7, hy + 1, 18, 6, 'H');
    px(8, hy + 2, 15, 4, 'h');
    px(10, hy + 2, 10, 2, 'k');
    px(6, hy + 6, 20, 13, 'S');
    px(7, hy + 17, 18, 2, 's');
    px(8, hy + 19, 16, 1, 'd');

    if (isRight) {
      // Cabelo na nuca (esquerda) e rosto voltado para a direita
      px(6, hy + 5, 9, 13, 'H');
      px(7, hy + 6, 7, 9, 'h');
      px(19, hy + 9, 4, 1, 'H'); // Sobrancelha
      if (blink) {
        px(19, hy + 12, 4, 1, 'O');
      } else {
        px(19, hy + 11, 4, 4, 'W');
        px(20, hy + 11, 3, 4, 'I');
        px(21, hy + 12, 2, 3, 'E');
        px(20, hy + 11, 2, 2, 'W');
      }
      px(18, hy + 14, 2, 2, 'r');
      px(21, hy + 16, 3, 1, 'd');

      if (isAlex) {
        // Concha lateral do Headset + microfone
        px(12, hy + 8, 5, 7, 'O');
        px(13, hy + 9, 3, 5, 'A');
        px(14, hy + 10, 1, 3, 'W');
        px(16, hy + 15, 5, 1, 'F');
      } else if (isSofia) {
        // Tiara, óculos em perfil e cabelo longo
        px(11, hy + 2, 10, 2, 'A');
        px(14, hy + 11, 10, 1, 'F');
        px(18, hy + 10, 6, 5, 'F');
        if (!blink) {
          px(19, hy + 11, 4, 3, 'W');
          px(20, hy + 11, 3, 3, 'I');
          px(21, hy + 12, 2, 2, 'E');
        }
        px(5, hy + 12, 7, 13, 'H');
        px(6, hy + 13, 5, 10, 'h');
      } else if (isHelena) {
        // Bob chanel em perfil
        px(5, hy + 11, 7, 10, 'H');
        px(6, hy + 12, 5, 8, 'h');
      } else if (isMarcus) {
        // Barba perfil
        px(20, hy + 16, 3, 2, 'h');
      } else if (isMaya) {
        // Mecha rosa + headphone no pescoço
        px(12, hy + 5, 4, 3, 'k');
        px(16, hy + 16, 4, 4, 'A');
      } else if (isNora) {
        // Mecha ciano + auricular bluetooth
        px(12, hy + 5, 4, 2, 'k');
        px(16, hy + 11, 3, 3, 'A');
        px(17, hy + 12, 1, 1, 'W');
      } else if (isDante) {
        // Visor tático lateral na testa (perfil direito)
        px(7, hy + 4, 14, 2, 'F');
        px(18, hy + 3, 5, 4, 'O');
        px(19, hy + 4, 3, 2, 'A');
        px(20, hy + 4, 1, 1, 'W');
      }
    } else {
      // Cabelo na nuca (direita) e rosto voltado para a esquerda
      px(17, hy + 5, 9, 13, 'H');
      px(18, hy + 6, 7, 9, 'h');
      px(9, hy + 9, 4, 1, 'H'); // Sobrancelha
      if (blink) {
        px(9, hy + 12, 4, 1, 'O');
      } else {
        px(9, hy + 11, 4, 4, 'W');
        px(9, hy + 11, 3, 4, 'I');
        px(9, hy + 12, 2, 3, 'E');
        px(10, hy + 11, 2, 2, 'W');
      }
      px(12, hy + 14, 2, 2, 'r');
      px(8, hy + 16, 3, 1, 'd');

      if (isAlex) {
        px(15, hy + 8, 5, 7, 'O');
        px(16, hy + 9, 3, 5, 'A');
        px(17, hy + 10, 1, 3, 'W');
        px(11, hy + 15, 5, 1, 'F');
      } else if (isSofia) {
        px(11, hy + 2, 10, 2, 'A');
        px(8, hy + 11, 10, 1, 'F');
        px(8, hy + 10, 6, 5, 'F');
        if (!blink) {
          px(9, hy + 11, 4, 3, 'W');
          px(9, hy + 11, 3, 3, 'I');
          px(9, hy + 12, 2, 2, 'E');
        }
        px(20, hy + 12, 7, 13, 'H');
        px(21, hy + 13, 5, 10, 'h');
      } else if (isHelena) {
        px(20, hy + 11, 7, 10, 'H');
        px(21, hy + 12, 5, 8, 'h');
      } else if (isMarcus) {
        px(9, hy + 16, 3, 2, 'h');
      } else if (isMaya) {
        px(16, hy + 5, 4, 3, 'k');
        px(12, hy + 16, 4, 4, 'A');
      } else if (isNora) {
        px(16, hy + 5, 4, 2, 'k');
        px(13, hy + 11, 3, 3, 'A');
        px(14, hy + 12, 1, 1, 'W');
      } else if (isDante) {
        // Visor tático lateral na testa (perfil esquerdo)
        px(11, hy + 4, 14, 2, 'F');
        px(9, hy + 3, 5, 4, 'O');
        px(10, hy + 4, 3, 2, 'A');
        px(10, hy + 4, 1, 1, 'W');
      }
    }
  }

  // --- 2. PESCOÇO, TRONCO, JAQUETA/BLAZER E CRACHÁ (y: 23..36) ---
  const by = 23;
  // Pescoço sombreado
  px(13, by - 1, 6, 2, 'd');
  px(14, by - 1, 4, 1, 's');

  // Contorno do tronco
  px(7, by, 18, 14, 'O');
  // Preenchimento base da jaqueta/blazer
  px(8, by + 1, 16, 11, 'C');
  px(8, by + 10, 16, 2, 'c');
  px(9, by + 1, 14, 2, 'L'); // Iluminação nos ombros

  if (dir === 'down') {
    // Camisa interna branca + Lapelas estruturadas
    px(13, by + 1, 6, 10, 'W');
    px(12, by + 1, 1, 9, 'c');
    px(19, by + 1, 1, 9, 'c');
    if (isAlex) {
      // Trilho do zíper prateado na jaqueta tech do Alex
      px(12, by + 2, 1, 9, 'G');
      px(19, by + 2, 1, 9, 'G');
    } else if (isHelena) {
      // Botões violeta sofisticados
      px(15, by + 4, 2, 2, 'c');
      px(15, by + 8, 2, 2, 'c');
    } else if (isMarcus) {
      // Lenço de bolso branco / abotoaduras
      px(20, by + 3, 3, 2, 'W');
    } else if (isMaya) {
      // Detalhe criativo magenta
      px(13, by + 3, 6, 2, 'L');
    } else if (isNora) {
      // Lapela executiva ciano + crachá holográfico
      px(13, by + 2, 6, 4, 'W');
      px(19, by + 4, 3, 2, 'A');
    } else if (isDante) {
      // Alça diagonal de mochila/coldre de explorador de campo + fivela dourada
      px(9, by + 2, 3, 2, 'B');
      px(11, by + 4, 3, 2, 'B');
      px(13, by + 6, 3, 2, 'B');
      px(15, by + 8, 3, 2, 'B');
      px(12, by + 5, 2, 2, 'A');
    }
    // Cordão (Lanyard) e Crachá Corporativo Gruppe
    px(13, by + 1, 1, 4, 'a');
    px(18, by + 1, 1, 4, 'a');
    px(14, by + 4, 4, 2, 'a');
    // Porta-crachá branco com topo azul
    px(18, by + 5, 4, 5, 'O');
    px(19, by + 5, 3, 1, 'A');
    px(19, by + 6, 3, 3, 'W');
    px(20, by + 7, 1, 1, 'C');
  } else if (dir === 'up') {
    // Costas do traje com costura central e sombreamento
    px(15, by + 2, 2, 9, 'c');
    if (isAlex) {
      // Capuz dobrado da jaqueta tech do Alex nas costas
      px(10, by, 12, 4, 'c');
      px(11, by + 1, 10, 2, 'C');
    } else if (isDante) {
      // Mochila tática compacta de explorador nas costas do Dante
      px(10, by + 1, 12, 10, 'O');
      px(11, by + 2, 10, 8, 'B');
      px(12, by + 3, 8, 3, 'c');
      px(13, by + 7, 6, 2, 'A');
    }
  } else {
    // Detalhe de costura lateral no perfil
    px(14, by + 2, 4, 9, 'c');
    px(15, by + 2, 2, 8, 'L');
  }

  // --- 3. BRAÇOS ARTICULADOS E MÃOS (y: 24..36) ---
  const leftArmY = by + 1 + (walkOffset > 0 ? 2 : (walkOffset < 0 ? -1 : 0));
  const rightArmY = by + 1 + (walkOffset < 0 ? 2 : (walkOffset > 0 ? -1 : 0));

  // Braço esquerdo
  px(4, leftArmY, 4, 10, 'O');
  px(5, leftArmY + 1, 2, 6, 'C');
  px(5, leftArmY + 6, 2, 1, 'c');
  px(5, leftArmY + 7, 2, 2, 'S');
  px(5, leftArmY + 8, 1, 1, 's');

  // Braço direito
  px(24, rightArmY, 4, 10, 'O');
  px(25, rightArmY + 1, 2, 6, 'C');
  px(25, rightArmY + 6, 2, 1, 'c');
  px(25, rightArmY + 7, 2, 2, 'S');
  px(26, rightArmY + 8, 1, 1, 's');

  // --- 4. PERNAS E CALÇADOS DETALHADOS (y: 37..47) ---
  const ly = 37;
  const leftLegH = frame === 1 ? 8 : 10;
  const rightLegH = frame === 2 ? 8 : 10;

  // Cinto discreto na cintura
  px(9, ly - 1, 14, 1, 'p');
  px(15, ly - 1, 2, 1, 'G');

  // Perna esquerda + Calçado
  px(8, ly, 6, leftLegH, 'O');
  px(9, ly, 4, leftLegH - 3, 'P');
  px(9, ly, 1, leftLegH - 3, 'p');
  // Tênis / Bota esquerda
  px(7, ly + leftLegH - 3, 7, 3, 'O');
  px(8, ly + leftLegH - 3, 5, 2, 'B');
  if (isAlex || isMaya) {
    px(8, ly + leftLegH - 2, 2, 1, 'W'); // Detalhe branco Running Shoes
    px(8, ly + leftLegH - 1, 5, 1, 'G'); // Entressola clara
  } else if (isSofia || isHelena) {
    px(9, ly + leftLegH - 3, 2, 1, 'A'); // Fivela dourada discreta na bota da Sofia / Helena
  }

  // Perna direita + Calçado
  px(18, ly, 6, rightLegH, 'O');
  px(19, ly, 4, rightLegH - 3, 'P');
  px(22, ly, 1, rightLegH - 3, 'p');
  // Tênis / Bota direita
  px(18, ly + rightLegH - 3, 7, 3, 'O');
  px(19, ly + rightLegH - 3, 5, 2, 'B');
  if (isAlex || isMaya) {
    px(22, ly + rightLegH - 2, 2, 1, 'W');
    px(19, ly + rightLegH - 1, 5, 1, 'G');
  } else if (isSofia || isHelena) {
    px(21, ly + rightLegH - 3, 2, 1, 'A');
  }

  SPRITE_CACHE[key] = off;
  return off;
}

// ── 5. Estado Visual dos Agentes, Partículas, Ping-Pong e Batalha GBA ──────
const agentesRender = {
  'AGT-001': {
    x: 107, y: 196, targetX: 107, targetY: 196,
    pathQueue: [],
    dir: 'up',
    dirFixo: null,
    walkFrame: 0,
    cor: '#0047BB',
    corLight: '#38BDF8',
    nome: 'Alex',
    emote: '💡',
    emoteTimer: 90,
    lastStatus: '',
    typedLen: 0,
    lastTaskText: ''
  },
  'AGT-002': {
    x: 307, y: 196, targetX: 307, targetY: 196,
    pathQueue: [],
    dir: 'up',
    dirFixo: null,
    walkFrame: 0,
    cor: '#059669',
    corLight: '#34D399',
    nome: 'Sofia',
    emote: '✓',
    emoteTimer: 90,
    lastStatus: '',
    typedLen: 0,
    lastTaskText: ''
  },
  'AGT-003': {
    x: 507, y: 196, targetX: 507, targetY: 196,
    pathQueue: [],
    dir: 'up',
    dirFixo: null,
    walkFrame: 0,
    cor: '#7C3AED',
    corLight: '#A78BFA',
    nome: 'Helena',
    emote: '📋',
    emoteTimer: 90,
    lastStatus: '',
    typedLen: 0,
    lastTaskText: ''
  },
  'AGT-004': {
    x: 107, y: 344, targetX: 107, targetY: 344,
    pathQueue: [],
    dir: 'up',
    dirFixo: null,
    walkFrame: 0,
    cor: '#D97706',
    corLight: '#FBBF24',
    nome: 'Marcus',
    emote: '🏛️',
    emoteTimer: 90,
    lastStatus: '',
    typedLen: 0,
    lastTaskText: ''
  },
  'AGT-005': {
    x: 307, y: 344, targetX: 307, targetY: 344,
    pathQueue: [],
    dir: 'up',
    dirFixo: null,
    walkFrame: 0,
    cor: '#DB2777',
    corLight: '#F472B6',
    nome: 'Maya',
    emote: '🎨',
    emoteTimer: 90,
    lastStatus: '',
    typedLen: 0,
    lastTaskText: ''
  },
  'AGT-006': {
    x: 594, y: 236, targetX: 594, targetY: 236,
    pathQueue: [],
    dir: 'down',
    dirFixo: null,
    walkFrame: 0,
    cor: '#0891B2',
    corLight: '#22D3EE',
    nome: 'Nora',
    emote: '📱',
    emoteTimer: 90,
    lastStatus: '',
    typedLen: 0,
    lastTaskText: ''
  },
  'AGT-007': {
    x: 507, y: 344, targetX: 507, targetY: 344,
    pathQueue: [],
    dir: 'up',
    dirFixo: null,
    walkFrame: 0,
    cor: '#EA580C',
    corLight: '#FB923C',
    nome: 'Dante',
    emote: '🔎',
    emoteTimer: 90,
    lastStatus: '',
    typedLen: 0,
    lastTaskText: ''
  }
};

const particulas = [];

function adicionarParticula(x, y, vx, vy, tipo, cor, texto = '', vida = 40) {
  if (particulas.length > 80) particulas.shift();
  particulas.push({ x, y, vx, vy, tipo, cor, texto, vida, maxVida: vida });
}

let pingPong = {
  x: 965,
  y: 240,
  dir: 1,
  speed: 3.8,
  alexSwing: 0,
  sofiaSwing: 0,
  scoreAlex: 4,
  scoreSofia: 4,
  trail: []
};

let batalhaGBA = {
  tick: 0,
  hpAlex: 99,
  hpSofia: 99,
  flashAlex: 0,
  flashSofia: 0,
  attacker: 'AGT-001',
  msgIndex: 0,
  mensagensOficiais: [
    'Alex usou IPC STREAM! É super efetivo!',
    'Sofia usou AUDIT V14! Defesa subiu muito!',
    'Alex usou BUNDLE SIZE! Golpe crítico!',
    'Sofia contra-atacou com STRICT LINT!'
  ],
  mensagensSpar: [
    'Spar Amistoso: Treino de REFACTOR JAB!',
    'Spar Amistoso: Esquiva rápida com CLEAN CODE!',
    'Spar Amistoso: Combo técnico ASYNC STREAM!',
    'Spar Amistoso: Defesa sólida com LINT GUARD!'
  ]
};

// ── 5.1 Motor de Comportamentos Naturais Ociosos (Solo, Dupla & Fliperama — 7 Agentes) ─
const FLIPERAMA_POS = {
  x: 960,
  y: 316,
  w: 80,
  h: 48,
  solo: { x: 1000, y: 380, dir: 'up' },
  p1:   { x: 982,  y: 380, dir: 'up' },
  p2:   { x: 1018, y: 380, dir: 'up' }
};

let fliperamaState = {
  highScore: 42800,
  recordista: 'DANTE',
  scoreAtual: 12400,
  passoSimulacao: 0
};

const PARES_ROTACAO_DUPLA = [
  ['AGT-001', 'AGT-002'],
  ['AGT-003', 'AGT-005'],
  ['AGT-004', 'AGT-007'],
  ['AGT-006', 'AGT-001'],
  ['AGT-002', 'AGT-007'],
  ['AGT-004', 'AGT-006'],
  ['AGT-005', 'AGT-007'],
  ['AGT-002', 'AGT-003'],
  ['AGT-001', 'AGT-007'],
  ['AGT-004', 'AGT-005']
];

const vidaOciosa = {
  atividadeDupla: null,    // null | { tipo: 'ping_pong' | 'spar_ringue' | 'cafe_dupla', timer: number, p1: string, p2: string, convidante: string, iniciada: boolean }
  cooldownDupla: 180,      // ~3s iniciais antes do primeiro convite em dupla quando 2+ agentes estão ociosos
  indiceRotacaoDupla: 0,
  atividadeFliperama: null, // null | { tipo: 'fliperama_dupla', timer: number, p1: string, p2: string, convidante: string, iniciada: boolean }
  cooldownFliperama: 240,   // Recreação simultânea independente no Fliperama 16-Bit (1P/2P)
  indiceRotacaoFliperama: 0,
  agentes: {
    'AGT-001': {
      acao: 'tomar_cafe',
      timer: 140,
      destX: 702,
      destY: 162,
      dirParado: 'down',
      texto: 'Passando um café expresso fresquinho ☕',
      zonaLabel: 'Estação de Café',
      indiceSolo: 0
    },
    'AGT-002': {
      acao: 'passear_janela_eng',
      timer: 160,
      destX: 390,
      destY: 106,
      dirParado: 'up',
      texto: 'Observando a vista pela janela panorâmica...',
      zonaLabel: 'Janela Panorâmica',
      indiceSolo: 1
    },
    'AGT-003': {
      acao: 'conferir_kanban',
      timer: 150,
      destX: 118,
      destY: 106,
      dirParado: 'up',
      texto: 'Revisando histórias e critérios no Kanban 📋',
      zonaLabel: 'Quadro Kanban',
      indiceSolo: 3
    },
    'AGT-004': {
      acao: 'checar_telemetria',
      timer: 170,
      destX: 1106,
      destY: 114,
      dirParado: 'up',
      texto: 'Analisando métricas de latência no Lanette PC 📡',
      zonaLabel: 'Painel Lanette PC',
      indiceSolo: 5
    },
    'AGT-005': {
      acao: 'descansar_sofa',
      timer: 180,
      destX: 729,
      destY: 360,
      dirParado: 'down',
      texto: 'Explorando referências de design no sofá 🎨',
      zonaLabel: 'Sofá do Lounge',
      indiceSolo: 2
    },
    'AGT-006': {
      acao: 'passear_mirante',
      timer: 155,
      destX: 982,
      destY: 106,
      dirParado: 'up',
      texto: 'Conferindo mensagens e novidades no smartphone 📱',
      zonaLabel: 'Mirante do Lounge',
      indiceSolo: 4
    },
    'AGT-007': {
      acao: 'jogar_fliperama_solo',
      timer: 260,
      destX: 1000,
      destY: 380,
      dirParado: 'up',
      texto: 'Tentando bater o High Score no Gruppe Arcade 🕹️',
      zonaLabel: 'Fliperama · Gruppe Arcade (1P)',
      indiceSolo: 9
    }
  }
};

const STATUS_TRABALHO_ATIVOS = new Set([
  'codificando',
  'auditando',
  'especificando',
  'arquitetando',
  'desenhando',
  'pesquisando',
  'versionando',
  'atendendo',
  'consultando',
  'holograma',
  'reuniao',
  'disputa_pr'
]);

const ESTACOES_POR_STATUS = {
  codificando: 'mesa_trabalho_1',
  auditando: 'mesa_trabalho_2',
  especificando: 'mesa_trabalho_3',
  arquitetando: 'mesa_trabalho_4',
  desenhando: 'mesa_trabalho_5',
  pesquisando: 'mesa_trabalho_6',
  versionando: 'mesa_trabalho_6'
};

const MESA_TRABALHO_POR_AGENTE = {
  'AGT-001': 'mesa_trabalho_1',
  'AGT-002': 'mesa_trabalho_2',
  'AGT-003': 'mesa_trabalho_3',
  'AGT-004': 'mesa_trabalho_4',
  'AGT-005': 'mesa_trabalho_5',
  'AGT-007': 'mesa_trabalho_6'
};

const STATUS_BANCADA_POR_AGENTE = {
  'AGT-001': ['codificando'],
  'AGT-002': ['auditando'],
  'AGT-003': ['especificando'],
  'AGT-004': ['arquitetando'],
  'AGT-005': ['desenhando'],
  'AGT-007': ['pesquisando', 'versionando']
};

const STATUS_REPOUSO_OU_OCIOSO = new Set(['ocioso', 'descanso', 'dormindo']);

/**
 * Indica se a bancada de um agente deve exibir animação de trabalho ativo.
 * Aceita tanto o status canônico quanto qualquer status ativo quando posicionado na própria mesa.
 */
function bancadaAtivaPorAgente(id) {
  const colab = estadoAtual.colaboradores?.[id];
  if (!colab) return false;
  const statusNorm = typeof colab.status === 'string' ? colab.status.trim().toLowerCase() : '';
  const statusEsperados = STATUS_BANCADA_POR_AGENTE[id] || [];
  if (statusEsperados.includes(statusNorm)) return true;
  const mesaEsperada = MESA_TRABALHO_POR_AGENTE[id];
  return Boolean(mesaEsperada && colab.local === mesaEsperada && statusNorm && !STATUS_REPOUSO_OU_OCIOSO.has(statusNorm));
}

function agenteEmSonoAtivo(id, colab = estadoAtual.colaboradores?.[id]) {
  if (!colab) return false;
  if (STATUS_TRABALHO_ATIVOS.has(colab.status)) return false;
  if (colab.status === 'dormindo') return true;
  if (colab.local === 'dormitorio' && colab.status !== 'ocioso') return true;
  if (colab.status === 'ocioso' || colab.status === 'descanso') {
    const horaMin = obterHorarioEfetivoSono(obterFaseDiaAtual(), horaSimuladaSono);
    return estaNaJanelaSonoMinutos(id, horaMin);
  }
  return false;
}

function contarAgentesEmDescansoLazer() {
  const colabs = Object.values(estadoAtual.colaboradores || {});
  return colabs.filter(
    c => c.status === 'descanso' || (c.local === 'area_lazer' && !STATUS_TRABALHO_ATIVOS.has(c.status))
  ).length;
}

function agenteDisponivelParaRotinaOciosa(id) {
  const colab = estadoAtual.colaboradores?.[id];
  if (!colab) return false;
  if (agenteEmSonoAtivo(id, colab)) return false;
  if (colab.status === 'ocioso') return true;
  if (STATUS_TRABALHO_ATIVOS.has(colab.status)) return false;
  if ((colab.status === 'descanso' || colab.local === 'area_lazer') && contarAgentesEmDescansoLazer() < 2) {
    return true;
  }
  return false;
}

function agenteUsandoBancada(colab, emOcioso, emMovimento) {
  if (!colab || emOcioso || emMovimento) return false;
  if (colab.local === 'ringue_boxe' || colab.status === 'disputa_pr') return false;
  if (colab.status === 'reuniao' || colab.status === 'holograma' || colab.local === 'mesa_reuniao') return false;
  if (colab.status === 'atendendo' || colab.status === 'consultando' || colab.local === 'atendimento_movel') return false;
  if (colab.local === 'area_lazer' || colab.local === 'dormitorio' || colab.status === 'descanso' || colab.status === 'dormindo' || colab.status === 'ocioso') return false;
  return Boolean(ESTACOES_POR_STATUS[colab.status]) || Boolean(colab.local?.startsWith('mesa_trabalho_'));
}

function agenteUsandoFliperama(ag, colab, emOcioso, stOcioso, emMovimento) {
  if (!ag || emMovimento) return false;
  const noPostoFliperama = (
    Math.hypot(ag.x - FLIPERAMA_POS.solo.x, ag.y - FLIPERAMA_POS.solo.y) <= 28
    && (!ag.pathQueue || ag.pathQueue.length === 0)
  );
  if (!noPostoFliperama) return false;
  if (emOcioso && (stOcioso?.acao === 'jogar_fliperama_solo' || stOcioso?.acao === 'dupla_fliperama')) {
    return true;
  }
  return Boolean(colab && (colab.local === 'area_lazer' || colab.status === 'descanso') && ag.dir === 'up');
}

function ambosEmPingPongCenarioExplicito() {
  const c1 = estadoAtual.colaboradores?.['AGT-001'];
  const c2 = estadoAtual.colaboradores?.['AGT-002'];
  if (!c1 || !c2) return false;
  const a1Lazer = (c1.local === 'area_lazer' || c1.status === 'descanso') && c1.status !== 'ocioso' && !STATUS_TRABALHO_ATIVOS.has(c1.status);
  const a2Lazer = (c2.local === 'area_lazer' || c2.status === 'descanso') && c2.status !== 'ocioso' && !STATUS_TRABALHO_ATIVOS.has(c2.status);
  return a1Lazer && a2Lazer;
}

function obterDuplaPingPongAtiva() {
  if (ambosEmPingPongCenarioExplicito()) {
    return ['AGT-001', 'AGT-002'];
  }
  const du = vidaOciosa.atividadeDupla;
  if (du && du.tipo === 'ping_pong') {
    const p1 = du.p1 || 'AGT-001';
    const p2 = du.p2 || 'AGT-002';
    if (agenteDisponivelParaRotinaOciosa(p1) && agenteDisponivelParaRotinaOciosa(p2)) {
      return [p1, p2];
    }
  }
  return null;
}

function ambosDesignadosParaPingPong() {
  return Boolean(obterDuplaPingPongAtiva());
}

function estaoNaMesaPingPongEmDupla() {
  const dupla = obterDuplaPingPongAtiva();
  if (!dupla) return false;
  const ag1 = agentesRender[dupla[0]];
  const ag2 = agentesRender[dupla[1]];
  if (!ag1 || !ag2) return false;
  const ag1NaMesa = Math.hypot(ag1.x - 835, ag1.y - 240) <= 12 && (!ag1.pathQueue || ag1.pathQueue.length === 0);
  const ag2NaMesa = Math.hypot(ag2.x - 1095, ag2.y - 240) <= 12 && (!ag2.pathQueue || ag2.pathQueue.length === 0);
  return ag1NaMesa && ag2NaMesa;
}

function temLutaOficialNoRingue() {
  return Object.values(estadoAtual.colaboradores || {}).some(
    c => c && (c.local === 'ringue_boxe' || c.status === 'disputa_pr')
  );
}

function obterSlotPlateiaArena(id, colaboradores = estadoAtual.colaboradores || {}) {
  const slotsPlateia = [
    { x: 690, y: 536, dir: 'right' },
    { x: 690, y: 598, dir: 'right' },
    { x: 690, y: 660, dir: 'right' },
    { x: 735, y: 567, dir: 'right' },
    { x: 735, y: 629, dir: 'right' }
  ];
  const duplaAtiva = obterDuplaRingueAtiva() || [];
  const espectadores = Object.keys(colaboradores)
    .filter(cid => !duplaAtiva.includes(cid));
  const idxEspectador = Math.max(0, espectadores.indexOf(id));
  return slotsPlateia[idxEspectador % slotsPlateia.length];
}

function obterDuplaRingueAtiva() {
  const participantesOficiais = Object.entries(estadoAtual.colaboradores || {})
    .filter(([, colab]) => colab && (colab.local === 'ringue_boxe' || colab.status === 'disputa_pr'))
    .map(([id]) => id);

  if (participantesOficiais.length >= 2) {
    return [participantesOficiais[0], participantesOficiais[1]];
  }
  if (participantesOficiais.length === 1) {
    const unico = participantesOficiais[0];
    const parFallback = unico === 'AGT-001' ? 'AGT-002' : 'AGT-001';
    return [unico, parFallback];
  }

  const du = vidaOciosa.atividadeDupla;
  if (du && du.tipo === 'spar_ringue' && !temLutaOficialNoRingue()) {
    const p1 = du.p1 || 'AGT-001';
    const p2 = du.p2 || 'AGT-002';
    if (agenteDisponivelParaRotinaOciosa(p1) && agenteDisponivelParaRotinaOciosa(p2)) {
      return [p1, p2];
    }
  }
  return null;
}

function ambosDesignadosParaRingue() {
  return Boolean(obterDuplaRingueAtiva());
}

function estaoNoRingueProntos() {
  const dupla = obterDuplaRingueAtiva();
  if (!dupla) return false;
  const ag1 = agentesRender[dupla[0]];
  const ag2 = agentesRender[dupla[1]];
  if (!ag1 || !ag2) return false;
  const ag1NoRingue = Math.hypot(ag1.x - 875, ag1.y - 602) <= 14 && (!ag1.pathQueue || ag1.pathQueue.length === 0);
  const ag2NoRingue = Math.hypot(ag2.x - 995, ag2.y - 602) <= 14 && (!ag2.pathQueue || ag2.pathQueue.length === 0);
  return ag1NoRingue && ag2NoRingue;
}

function obterFraseJanelaPorFase() {
  const fase = obterFaseDiaAtual();
  if (fase === 'amanhecer') return 'Admirando as cores do amanhecer na janela 🌅';
  if (fase === 'entardecer') return 'Curtindo o pôr do sol dourado pela janela 🌇';
  if (fase === 'anoitecer') return 'Observando as luzes da cidade à noite 🌙';
  return 'Olhando o movimento do dia pela janela ☀️';
}

function obterCatalogoAtividadesSolo(id) {
  const offsets = {
    'AGT-001': 0,
    'AGT-002': 1,
    'AGT-003': 2,
    'AGT-004': 3,
    'AGT-005': 4,
    'AGT-006': 5,
    'AGT-007': 6
  };
  const idx = offsets[id] !== undefined ? offsets[id] : 0;

  return [
    {
      acao: 'tomar_cafe',
      destX: 690 + (idx % 3) * 32,
      destY: 162,
      dirParado: 'down',
      icone: '☕',
      zonaLabel: 'Estação de Café',
      texto: 'Apreciando um café expresso fresquinho no Lounge ☕',
      duracao: 560
    },
    {
      acao: 'passear_janela_eng',
      destX: 300 + (idx % 3) * 65,
      destY: 105,
      dirParado: 'up',
      icone: '♪',
      zonaLabel: 'Janela Panorâmica',
      texto: obterFraseJanelaPorFase(),
      duracao: 520
    },
    {
      acao: 'descansar_sofa',
      destX: ((window.GruppeRendererShared?.LAYOUT_ESCRITORIO?.sofa?.x ?? 682) + 19 + (idx % 3) * 28),
      destY: ((window.GruppeRendererShared?.LAYOUT_ESCRITORIO?.sofa?.y ?? 342) + 18),
      dirParado: 'down',
      icone: '♪',
      zonaLabel: 'Sofá do Lounge',
      texto: 'Pausa tranquila no sofá do Lounge...',
      duracao: 520
    },
    {
      acao: 'pausa_bistro',
      destX: (() => {
        const mb = window.GruppeRendererShared?.LAYOUT_ESCRITORIO?.mesaBistro || { cx: 805, cy: 134 };
        return [mb.cx - 29, mb.cx, mb.cx + 29][idx % 3];
      })(),
      destY: (() => {
        const mb = window.GruppeRendererShared?.LAYOUT_ESCRITORIO?.mesaBistro || { cx: 805, cy: 134 };
        return [mb.cy, mb.cy + 26, mb.cy][idx % 3];
      })(),
      dirParado: ['right', 'up', 'left'][idx % 3],
      icone: '☕',
      zonaLabel: 'Mesa Bistrô',
      texto: 'Pausa leve na mesa bistrô do Lounge ☕',
      duracao: 460
    },
    {
      acao: 'conferir_kanban',
      destX: 76 + (idx % 3) * 48,
      destY: 106,
      dirParado: 'up',
      icone: '📋',
      zonaLabel: 'Quadro Kanban',
      texto: 'Revisando histórias e post-its no quadro Kanban 📋',
      duracao: 480
    },
    {
      acao: 'passear_sala_reuniao',
      destX: 235 + (idx % 3) * 75,
      destY: 484,
      dirParado: 'up',
      icone: '...',
      zonaLabel: 'Sala de Reunião',
      texto: 'Dando uma olhada no quadro da Sprint 💎',
      duracao: 500
    },
    {
      acao: 'checar_telemetria',
      destX: 1068 + (idx % 2) * 52,
      destY: 114,
      dirParado: 'up',
      icone: '✓',
      zonaLabel: 'Painel Lanette PC',
      texto: 'Conferindo a telemetria no servidor Lanette PC 📡',
      duracao: 480
    },
    {
      acao: 'passear_janela_lounge',
      destX: 810 + (idx % 3) * 65,
      destY: 108,
      dirParado: 'up',
      icone: '♪',
      zonaLabel: 'Mirante do Lounge',
      texto: obterFraseJanelaPorFase(),
      duracao: 500
    },
    {
      acao: 'beber_agua_corredor',
      destX: 590,
      destY: 126,
      dirParado: 'up',
      icone: '💧',
      zonaLabel: 'Purificador de Água',
      texto: 'Pausa rápida para beber água fresca 💧',
      duracao: 420
    },
    {
      acao: 'passear_hall',
      destX: 250 + (idx % 6) * 45,
      destY: 236,
      dirParado: 'down',
      icone: '♪',
      zonaLabel: 'Hall da Engenharia',
      texto: 'Caminhando pelo escritório para esticar as pernas...',
      duracao: 460
    },
    {
      acao: 'jogar_fliperama_solo',
      destX: FLIPERAMA_POS.solo.x,
      destY: FLIPERAMA_POS.solo.y,
      dirParado: FLIPERAMA_POS.solo.dir,
      icone: '🕹️',
      zonaLabel: 'Fliperama · Gruppe Arcade (1P)',
      texto: 'Tentando bater o High Score no Gruppe Arcade 🕹️',
      duracao: 580
    }
  ];
}

function obterJogadoresFliperamaAtivos() {
  const fl = vidaOciosa.atividadeFliperama;
  if (fl && fl.tipo === 'fliperama_dupla') {
    const p1 = fl.p1;
    const p2 = fl.p2;
    if (agenteDisponivelParaRotinaOciosa(p1) && agenteDisponivelParaRotinaOciosa(p2)) {
      const ag1 = agentesRender[p1];
      const ag2 = agentesRender[p2];
      const ag1NoPosto = ag1 && Math.hypot(ag1.x - FLIPERAMA_POS.p1.x, ag1.y - FLIPERAMA_POS.p1.y) <= 14 && (!ag1.pathQueue || ag1.pathQueue.length === 0);
      const ag2NoPosto = ag2 && Math.hypot(ag2.x - FLIPERAMA_POS.p2.x, ag2.y - FLIPERAMA_POS.p2.y) <= 14 && (!ag2.pathQueue || ag2.pathQueue.length === 0);
      return { modo: '2p', jogadores: [p1, p2], prontos: Boolean(ag1NoPosto || ag2NoPosto), ambosProntos: Boolean(ag1NoPosto && ag2NoPosto) };
    }
  }

  for (const [id, st] of Object.entries(vidaOciosa.agentes)) {
    if (st && st.acao === 'jogar_fliperama_solo' && agenteDisponivelParaRotinaOciosa(id)) {
      const ag = agentesRender[id];
      const pronto = ag && Math.hypot(ag.x - FLIPERAMA_POS.solo.x, ag.y - FLIPERAMA_POS.solo.y) <= 14 && (!ag.pathQueue || ag.pathQueue.length === 0);
      return { modo: '1p', jogadores: [id], prontos: Boolean(pronto), ambosProntos: Boolean(pronto) };
    }
  }
  return { modo: 'idle', jogadores: [], prontos: false, ambosProntos: false };
}

function fliperamaOcupadoPorOutro(idIgnorado = null) {
  if (vidaOciosa.atividadeFliperama) return true;
  for (const [id, st] of Object.entries(vidaOciosa.agentes)) {
    if (id !== idIgnorado && st && st.acao === 'jogar_fliperama_solo' && agenteDisponivelParaRotinaOciosa(id)) {
      return true;
    }
  }
  return false;
}

function registrarEventoLocalFeed(idAgente, mensagem) {
  if (!Array.isArray(estadoAtual.historico_atividades)) {
    estadoAtual.historico_atividades = [];
  }
  estadoAtual.historico_atividades.unshift({
    timestamp: new Date().toISOString(),
    agente: idAgente,
    mensagem
  });
  if (estadoAtual.historico_atividades.length > 50) {
    estadoAtual.historico_atividades = estadoAtual.historico_atividades.slice(0, 50);
  }
  renderizarFeed(estadoAtual.historico_atividades);
}

function aplicarDestinoAgenteOcioso(id, destX, destY, texto, icone) {
  const ag = agentesRender[id];
  if (!ag) return;
  ag.dirFixo = null;
  if (Math.hypot(destX - ag.targetX, destY - ag.targetY) > 4) {
    ag.targetX = destX;
    ag.targetY = destY;
    ag.pathQueue = calcularWaypoints(ag.x, ag.y, destX, destY);
  }
  if (texto && ag.lastTaskText !== texto) {
    ag.lastTaskText = texto;
    ag.typedLen = 0;
  }
  if (icone) {
    ag.emote = icone;
    ag.emoteTimer = 95;
  }
}

function sortearProximaAcaoSolo(id) {
  const st = vidaOciosa.agentes[id];
  const catalogo = obterCatalogoAtividadesSolo(id);
  const acoesOcupadas = new Set(
    Object.entries(vidaOciosa.agentes)
      .filter(([outroId]) => outroId !== id && agenteDisponivelParaRotinaOciosa(outroId))
      .map(([, outroSt]) => outroSt.acao)
  );

  let escolhida = null;
  for (let tent = 1; tent <= catalogo.length; tent++) {
    const idxCand = (st.indiceSolo + tent) % catalogo.length;
    const cand = catalogo[idxCand];
    if (cand.acao === 'jogar_fliperama_solo' && fliperamaOcupadoPorOutro(id)) continue;
    if (!acoesOcupadas.has(cand.acao)) {
      st.indiceSolo = idxCand;
      escolhida = cand;
      break;
    }
  }
  if (!escolhida) {
    for (let tent = 1; tent <= catalogo.length; tent++) {
      const idxCand = (st.indiceSolo + tent) % catalogo.length;
      const cand = catalogo[idxCand];
      if (cand.acao === 'jogar_fliperama_solo' && fliperamaOcupadoPorOutro(id)) continue;
      st.indiceSolo = idxCand;
      escolhida = cand;
      break;
    }
  }
  if (!escolhida) {
    st.indiceSolo = (st.indiceSolo + 1) % catalogo.length;
    escolhida = catalogo[st.indiceSolo];
  }

  st.acao = escolhida.acao;
  st.destX = escolhida.destX;
  st.destY = escolhida.destY;
  st.dirParado = escolhida.dirParado;
  st.texto = escolhida.texto;
  st.zonaLabel = escolhida.zonaLabel;
  st.timer = escolhida.duracao;
  aplicarDestinoAgenteOcioso(id, escolhida.destX, escolhida.destY, escolhida.texto, escolhida.icone);
  renderizarCards(estadoAtual.colaboradores || {});
  if (agenteSelecionadoId === id) preencherTrainerCard(id);
}

function selecionarParDisponivelParaDupla(excluirSet = new Set()) {
  for (let i = 0; i < PARES_ROTACAO_DUPLA.length; i++) {
    const par = PARES_ROTACAO_DUPLA[(vidaOciosa.indiceRotacaoDupla + i) % PARES_ROTACAO_DUPLA.length];
    if (
      !excluirSet.has(par[0]) && !excluirSet.has(par[1])
      && agenteDisponivelParaRotinaOciosa(par[0]) && agenteDisponivelParaRotinaOciosa(par[1])
    ) {
      return par;
    }
  }
  const disponiveis = Object.keys(vidaOciosa.agentes)
    .filter(id => !excluirSet.has(id) && agenteDisponivelParaRotinaOciosa(id));
  return disponiveis.length >= 2 ? [disponiveis[0], disponiveis[1]] : null;
}

function iniciarFliperamaDuplaOciosa(parForcado = null) {
  if (temLutaOficialNoRingue()) return false;
  const emOutraDupla = new Set(
    vidaOciosa.atividadeDupla ? [vidaOciosa.atividadeDupla.p1, vidaOciosa.atividadeDupla.p2] : []
  );
  let par = parForcado;
  if (!par) {
    for (let i = 0; i < PARES_ROTACAO_DUPLA.length; i++) {
      const cand = PARES_ROTACAO_DUPLA[(vidaOciosa.indiceRotacaoFliperama + i) % PARES_ROTACAO_DUPLA.length];
      if (
        !emOutraDupla.has(cand[0]) && !emOutraDupla.has(cand[1])
        && agenteDisponivelParaRotinaOciosa(cand[0]) && agenteDisponivelParaRotinaOciosa(cand[1])
      ) {
        par = cand;
        break;
      }
    }
    if (!par) {
      const livres = Object.keys(vidaOciosa.agentes)
        .filter(id => !emOutraDupla.has(id) && agenteDisponivelParaRotinaOciosa(id));
      if (livres.length >= 2) par = [livres[0], livres[1]];
    }
  }
  if (!par) return false;
  vidaOciosa.indiceRotacaoFliperama++;

  const [p1, p2] = par;
  // Se outro agente estava jogando solo no Fliperama, libera-o para outra atividade solo
  for (const [outroId, outroSt] of Object.entries(vidaOciosa.agentes)) {
    if (outroId !== p1 && outroId !== p2 && outroSt?.acao === 'jogar_fliperama_solo' && agenteDisponivelParaRotinaOciosa(outroId)) {
      outroSt.acao = 'tomar_cafe';
      sortearProximaAcaoSolo(outroId);
    }
  }

  const convidante = (vidaOciosa.indiceRotacaoFliperama % 2 === 1) ? p1 : p2;
  const convidado = convidante === p1 ? p2 : p1;
  const nomeP1 = agentesRender[p1]?.nome || p1;
  const nomeP2 = agentesRender[p2]?.nome || p2;
  const nomeConvidante = agentesRender[convidante]?.nome || convidante;
  const nomeConvidado = agentesRender[convidado]?.nome || convidado;

  const s1 = vidaOciosa.agentes[p1];
  const s2 = vidaOciosa.agentes[p2];
  vidaOciosa.atividadeFliperama = { tipo: 'fliperama_dupla', timer: 880, p1, p2, convidante, iniciada: false };

  s1.acao = 'dupla_fliperama';
  s1.destX = FLIPERAMA_POS.p1.x;
  s1.destY = FLIPERAMA_POS.p1.y;
  s1.dirParado = FLIPERAMA_POS.p1.dir;
  s1.zonaLabel = 'Fliperama · Gruppe Arcade (2P)';
  s1.texto = convidante === p1
    ? `${nomeP2}, bora uma partida 2P no Fliperama? 🕹️`
    : `Dentro! Assumindo controle 1P com ${nomeP2} 🕹️`;

  s2.acao = 'dupla_fliperama';
  s2.destX = FLIPERAMA_POS.p2.x;
  s2.destY = FLIPERAMA_POS.p2.y;
  s2.dirParado = FLIPERAMA_POS.p2.dir;
  s2.zonaLabel = 'Fliperama · Gruppe Arcade (2P)';
  s2.texto = convidante === p2
    ? `${nomeP1}, topa um co-op no Gruppe Arcade? 🕹️`
    : `Ficha inserida! Assumindo controle 2P com ${nomeP1} 🕹️`;

  aplicarDestinoAgenteOcioso(p1, s1.destX, s1.destY, s1.texto, '🕹️');
  aplicarDestinoAgenteOcioso(p2, s2.destX, s2.destY, s2.texto, '🕹️');
  AudioGBA.playArcadeCoin();
  registrarEventoLocalFeed(convidante, `[${convidante} ${nomeConvidante}] Convidou ${nomeConvidado} para uma partida 2P no Fliperama Gruppe Arcade 🕹️`);
  renderizarCards(estadoAtual.colaboradores || {});
  if (agenteSelecionadoId) preencherTrainerCard(agenteSelecionadoId);
  return true;
}

function iniciarAtividadeDuplaOciosa(tipoForcado = null) {
  if (temLutaOficialNoRingue()) return;
  const emFliperama = new Set(
    vidaOciosa.atividadeFliperama ? [vidaOciosa.atividadeFliperama.p1, vidaOciosa.atividadeFliperama.p2] : []
  );
  const par = selecionarParDisponivelParaDupla(emFliperama);
  if (!par) return;

  const tipos = ['ping_pong', 'spar_ringue', 'cafe_dupla'];
  const tipo = tipoForcado || tipos[vidaOciosa.indiceRotacaoDupla % tipos.length];
  if (tipo === 'spar_ringue' && temLutaOficialNoRingue()) return;
  vidaOciosa.indiceRotacaoDupla++;

  const [p1, p2] = par;
  const convidante = (vidaOciosa.indiceRotacaoDupla % 2 === 1) ? p1 : p2;
  const convidado = convidante === p1 ? p2 : p1;
  const nomeP1 = agentesRender[p1]?.nome || p1;
  const nomeP2 = agentesRender[p2]?.nome || p2;
  const nomeConvidante = agentesRender[convidante]?.nome || convidante;
  const nomeConvidado = agentesRender[convidado]?.nome || convidado;

  const s1 = vidaOciosa.agentes[p1];
  const s2 = vidaOciosa.agentes[p2];

  if (tipo === 'ping_pong') {
    vidaOciosa.atividadeDupla = { tipo: 'ping_pong', timer: 960, p1, p2, convidante, iniciada: false };
    s1.acao = 'dupla_ping_pong';
    s1.destX = 835;
    s1.destY = 240;
    s1.dirParado = 'right';
    s1.zonaLabel = 'Mesa de Ping-Pong';
    s1.texto = convidante === p1
      ? `${nomeP2}, bora uma partida de Ping-Pong em dupla? 🏓`
      : 'Convite aceito! Indo para a mesa de Ping-Pong 🏓';

    s2.acao = 'dupla_ping_pong';
    s2.destX = 1095;
    s2.destY = 240;
    s2.dirParado = 'left';
    s2.zonaLabel = 'Mesa de Ping-Pong';
    s2.texto = convidante === p2
      ? `${nomeP1}, topa um rally de Ping-Pong agora? 🏓`
      : `Com certeza, ${nomeP1}! Prepare a raquete 🏓`;

    aplicarDestinoAgenteOcioso(p1, s1.destX, s1.destY, s1.texto, '🏓');
    aplicarDestinoAgenteOcioso(p2, s2.destX, s2.destY, s2.texto, '🏓');
    AudioGBA.playEmote();
    registrarEventoLocalFeed(convidante, `[${convidante} ${nomeConvidante}] Convidou ${nomeConvidado} para jogar Ping-Pong em dupla no Lounge 🏓`);
  } else if (tipo === 'spar_ringue') {
    vidaOciosa.atividadeDupla = { tipo: 'spar_ringue', timer: 980, p1, p2, convidante, iniciada: false };
    s1.acao = 'dupla_spar_ringue';
    s1.destX = 875;
    s1.destY = 602;
    s1.dirParado = 'right';
    s1.zonaLabel = 'PR Clash Arena (Spar)';
    s1.texto = convidante === p1
      ? `${nomeP2}, topa um spar amistoso no ringue? 🥊`
      : 'Desafio aceito! Bora treinar no ringue 🥊';

    s2.acao = 'dupla_spar_ringue';
    s2.destX = 995;
    s2.destY = 602;
    s2.dirParado = 'left';
    s2.zonaLabel = 'PR Clash Arena (Spar)';
    s2.texto = convidante === p2
      ? `${nomeP1}, bora um spar amistoso na Arena? 🥊`
      : `Partiu, ${nomeP1}! Aquecendo as luvas para o spar 🥊`;

    aplicarDestinoAgenteOcioso(p1, s1.destX, s1.destY, s1.texto, '🥊');
    aplicarDestinoAgenteOcioso(p2, s2.destX, s2.destY, s2.texto, '🥊');
    AudioGBA.playEmote();
    registrarEventoLocalFeed(convidante, `[${convidante} ${nomeConvidante}] Convidou ${nomeConvidado} para um spar amistoso no ringue 🥊`);
  } else {
    vidaOciosa.atividadeDupla = { tipo: 'cafe_dupla', timer: 640, p1, p2, convidante, iniciada: false };
    s1.acao = 'cafe_dupla';
    s1.destX = 772;
    s1.destY = 152;
    s1.dirParado = 'right';
    s1.zonaLabel = 'Bistrô de Café';
    s1.texto = `Pausa para um café expresso e bate-papo com ${nomeP2} ☕`;

    s2.acao = 'cafe_dupla';
    s2.destX = 838;
    s2.destY = 152;
    s2.dirParado = 'left';
    s2.zonaLabel = 'Bistrô de Café';
    s2.texto = `Tomando café e trocando ideias com ${nomeP1} no Lounge ☕`;

    aplicarDestinoAgenteOcioso(p1, s1.destX, s1.destY, s1.texto, '☕');
    aplicarDestinoAgenteOcioso(p2, s2.destX, s2.destY, s2.texto, '☕');
    AudioGBA.playEmote();
    registrarEventoLocalFeed(convidante, `[${convidante} ${nomeConvidante}] Chamou ${nomeConvidado} para tomar um café no Lounge ☕`);
  }

  renderizarCards(estadoAtual.colaboradores || {});
  if (agenteSelecionadoId) preencherTrainerCard(agenteSelecionadoId);
}

function iniciarRotinaDormir(id, colab = estadoAtual.colaboradores?.[id], emote = '💤') {
  const st = vidaOciosa.agentes[id];
  const ag = agentesRender[id];
  const cama = CAMAS_DORMITORIO[id];
  if (!st || !ag || !cama) return false;

  st.dormindo = true;
  st.acao = 'dormir_noturno';
  st.destX = cama.approachX;
  st.destY = cama.approachY;
  st.dirParado = cama.dirParado;
  st.zonaLabel = cama.rotuloCama;
  st.texto = (colab?.status === 'dormindo' && colab?.tarefa_atual)
    ? colab.tarefa_atual
    : 'Recarregando energias para o próximo expediente 💤';
  aplicarDestinoAgenteOcioso(id, cama.approachX, cama.approachY, st.texto, emote);
  return true;
}

function atualizarRotinaOciosa() {
  // Sincroniza rotina noturna de sono antes das atividades de lazer
  let mudouSono = false;
  Object.keys(vidaOciosa.agentes).forEach((id) => {
    const colab = estadoAtual.colaboradores?.[id];
    const st = vidaOciosa.agentes[id];
    const ag = agentesRender[id];
    const cama = CAMAS_DORMITORIO[id];
    if (!st || !ag || !cama) return;

    const deveDormir = agenteEmSonoAtivo(id, colab);
    if (deveDormir) {
      if (!st.dormindo) {
        if (iniciarRotinaDormir(id, colab, '💤')) mudouSono = true;
      } else if (Math.hypot(cama.approachX - ag.targetX, cama.approachY - ag.targetY) > 6 && (!ag.pathQueue || ag.pathQueue.length === 0)) {
        aplicarDestinoAgenteOcioso(id, cama.approachX, cama.approachY, st.texto, null);
      }
    } else if (st.dormindo) {
      st.dormindo = false;
      mudouSono = true;
      if (colab && !STATUS_TRABALHO_ATIVOS.has(colab.status)) {
        sortearProximaAcaoSolo(id);
      }
    }
  });

  if (vidaOciosa.atividadeDupla) {
    const { p1, p2 } = vidaOciosa.atividadeDupla;
    if (agenteEmSonoAtivo(p1) || agenteEmSonoAtivo(p2)) {
      vidaOciosa.atividadeDupla = null;
    }
  }
  if (vidaOciosa.atividadeFliperama) {
    const { p1, p2 } = vidaOciosa.atividadeFliperama;
    if (agenteEmSonoAtivo(p1) || agenteEmSonoAtivo(p2)) {
      vidaOciosa.atividadeFliperama = null;
    }
  }

  if (mudouSono) {
    renderizarCards(estadoAtual.colaboradores || {});
    if (agenteSelecionadoId) preencherTrainerCard(agenteSelecionadoId);
  }

  const todosDisponiveis = Object.keys(vidaOciosa.agentes).filter(id => agenteDisponivelParaRotinaOciosa(id));
  const lutaOficialAtiva = temLutaOficialNoRingue();

  if (lutaOficialAtiva) {
    if (vidaOciosa.atividadeDupla) {
      vidaOciosa.atividadeDupla = null;
      vidaOciosa.cooldownDupla = 300;
    }
    if (vidaOciosa.atividadeFliperama) {
      vidaOciosa.atividadeFliperama = null;
      vidaOciosa.cooldownFliperama = 320;
    }
    todosDisponiveis.forEach((id) => {
      const st = vidaOciosa.agentes[id];
      const ag = agentesRender[id];
      if (!st || !ag) return;
      const slot = obterSlotPlateiaArena(id);
      if (st.acao !== 'assistir_pr_clash' || Math.hypot(slot.x - st.destX, slot.y - st.destY) > 4) {
        st.acao = 'assistir_pr_clash';
        st.destX = slot.x;
        st.destY = slot.y;
        st.dirParado = slot.dir;
        st.zonaLabel = 'Plateia · PR Clash Arena';
        st.texto = 'Assistindo ao PR Clash na Arena! 🥊';
        st.timer = 120;
        aplicarDestinoAgenteOcioso(id, slot.x, slot.y, st.texto, '🥊');
      }
    });
    return;
  }

  Object.keys(vidaOciosa.agentes).forEach((id) => {
    const st = vidaOciosa.agentes[id];
    if (st && st.acao === 'assistir_pr_clash' && agenteDisponivelParaRotinaOciosa(id)) {
      sortearProximaAcaoSolo(id);
    }
  });

  const du = vidaOciosa.atividadeDupla;

  if (du) {
    const p1 = du.p1 || 'AGT-001';
    const p2 = du.p2 || 'AGT-002';
    const parAindaDisponivel = agenteDisponivelParaRotinaOciosa(p1) && agenteDisponivelParaRotinaOciosa(p2);

    if (!parAindaDisponivel) {
      vidaOciosa.atividadeDupla = null;
      vidaOciosa.cooldownDupla = 420;
      if (agenteDisponivelParaRotinaOciosa(p1)) sortearProximaAcaoSolo(p1);
      if (agenteDisponivelParaRotinaOciosa(p2)) sortearProximaAcaoSolo(p2);
    } else {
      const ag1 = agentesRender[p1];
      const ag2 = agentesRender[p2];
      const nome1 = ag1?.nome || p1;
      const nome2 = ag2?.nome || p2;
      const ag1Chegou = ag1 && (!ag1.pathQueue || ag1.pathQueue.length === 0);
      const ag2Chegou = ag2 && (!ag2.pathQueue || ag2.pathQueue.length === 0);

      if (ag1Chegou && ag2Chegou) {
        if (!du.iniciada) {
          du.iniciada = true;
          if (du.tipo === 'ping_pong') {
            vidaOciosa.agentes[p1].texto = `Jogando Ping-Pong em dupla com ${nome2}! 🏓`;
            vidaOciosa.agentes[p2].texto = `Rally de Ping-Pong em dupla com ${nome1}! 🏓`;
            ag1.lastTaskText = vidaOciosa.agentes[p1].texto;
            ag1.typedLen = 0;
            ag2.lastTaskText = vidaOciosa.agentes[p2].texto;
            ag2.typedLen = 0;
          } else if (du.tipo === 'spar_ringue') {
            vidaOciosa.agentes[p1].texto = `Spar amistoso no ringue com ${nome2} 🥊`;
            vidaOciosa.agentes[p2].texto = `Spar amistoso no ringue com ${nome1} 🥊`;
          }
          renderizarCards(estadoAtual.colaboradores || {});
        }
        du.timer--;
        if (du.timer <= 0) {
          vidaOciosa.atividadeDupla = null;
          vidaOciosa.cooldownDupla = 580;
          sortearProximaAcaoSolo(p1);
          sortearProximaAcaoSolo(p2);
        }
      } else if (du.tipo === 'ping_pong') {
        if (ag1Chegou && !ag2Chegou) {
          ag1.lastTaskText = `Aguardando ${nome2} chegar na mesa para começar...`;
        } else if (ag2Chegou && !ag1Chegou) {
          ag2.lastTaskText = `Aguardando ${nome1} chegar na mesa para começar...`;
        }
      }
    }
  } else if (todosDisponiveis.length >= 2) {
    vidaOciosa.cooldownDupla--;
    if (vidaOciosa.cooldownDupla <= 0) {
      iniciarAtividadeDuplaOciosa();
    }
  }

  // Gerencia recreação simultânea independente no Fliperama 16-Bit (2P Dupla)
  const fl = vidaOciosa.atividadeFliperama;
  if (fl) {
    const p1 = fl.p1;
    const p2 = fl.p2;
    const parAindaDisponivel = agenteDisponivelParaRotinaOciosa(p1) && agenteDisponivelParaRotinaOciosa(p2);
    if (!parAindaDisponivel) {
      vidaOciosa.atividadeFliperama = null;
      vidaOciosa.cooldownFliperama = 460;
      if (agenteDisponivelParaRotinaOciosa(p1)) sortearProximaAcaoSolo(p1);
      if (agenteDisponivelParaRotinaOciosa(p2)) sortearProximaAcaoSolo(p2);
    } else {
      const ag1 = agentesRender[p1];
      const ag2 = agentesRender[p2];
      const nome1 = ag1?.nome || p1;
      const nome2 = ag2?.nome || p2;
      const ag1Chegou = ag1 && (!ag1.pathQueue || ag1.pathQueue.length === 0);
      const ag2Chegou = ag2 && (!ag2.pathQueue || ag2.pathQueue.length === 0);
      if (ag1Chegou && ag2Chegou) {
        if (!fl.iniciada) {
          fl.iniciada = true;
          vidaOciosa.agentes[p1].texto = `Jogando Fliperama 2P (Co-op/VS) com ${nome2}! 🕹️`;
          vidaOciosa.agentes[p2].texto = `Mandando combos no Fliperama 2P com ${nome1}! 🕹️`;
          ag1.lastTaskText = vidaOciosa.agentes[p1].texto;
          ag1.typedLen = 0;
          ag2.lastTaskText = vidaOciosa.agentes[p2].texto;
          ag2.typedLen = 0;
          AudioGBA.playArcadeCoin();
          renderizarCards(estadoAtual.colaboradores || {});
        }
        fl.timer--;
        if (fl.timer <= 0) {
          vidaOciosa.atividadeFliperama = null;
          vidaOciosa.cooldownFliperama = 560;
          sortearProximaAcaoSolo(p1);
          sortearProximaAcaoSolo(p2);
        }
      }
    }
  } else {
    const ocupadosPrincipal = new Set(
      vidaOciosa.atividadeDupla ? [vidaOciosa.atividadeDupla.p1, vidaOciosa.atividadeDupla.p2] : []
    );
    const livresParaFliperama = todosDisponiveis.filter(id => !ocupadosPrincipal.has(id));
    if (livresParaFliperama.length >= 2) {
      vidaOciosa.cooldownFliperama--;
      if (vidaOciosa.cooldownFliperama <= 0) {
        iniciarFliperamaDuplaOciosa();
      }
    }
  }

  // Atualiza rotina individual de cada agente disponível que NÃO esteja em nenhuma dupla ativa
  const emDuplaSet = new Set([
    ...(vidaOciosa.atividadeDupla ? [vidaOciosa.atividadeDupla.p1, vidaOciosa.atividadeDupla.p2] : []),
    ...(vidaOciosa.atividadeFliperama ? [vidaOciosa.atividadeFliperama.p1, vidaOciosa.atividadeFliperama.p2] : [])
  ]);

  Object.keys(vidaOciosa.agentes).forEach(id => {
    if (emDuplaSet.has(id)) return;
    if (!agenteDisponivelParaRotinaOciosa(id)) return;
    const ag = agentesRender[id];
    const st = vidaOciosa.agentes[id];
    if (!ag || !st) return;

    if (Math.hypot(st.destX - ag.targetX, st.destY - ag.targetY) > 6 && (!ag.pathQueue || ag.pathQueue.length === 0)) {
      aplicarDestinoAgenteOcioso(id, st.destX, st.destY, st.texto, '♪');
    }

    const chegou = (!ag.pathQueue || ag.pathQueue.length === 0) && Math.hypot(ag.x - st.destX, ag.y - st.destY) <= 8;
    if (chegou) {
      st.timer--;
      if (st.timer <= 0) {
        sortearProximaAcaoSolo(id);
      }
    }
  });
}

// ── 6. Sincronização SSE e Atualização de Estado ────────────────────────────
let sseConectado = false;
let ultimoErroBuildIde = null;

function dispararCutInOverdrive(opcoes = {}) {
  if (!isModoAnimeCyber()) return false;
  const disparou = Boolean(window.GruppeAnimeCyber?.dispararCutInAnime?.(opcoes));
  if (disparou) {
    window.GruppeMusicaAmbiente?.tocarCutInAnime?.({ tipo: opcoes.tipo || 'overdrive' });
  }
  return disparou;
}

function conectarSSE() {
  const evtSource = new EventSource('/events');
  evtSource.onmessage = (event) => {
    sseConectado = true;
    try {
      const data = JSON.parse(event.data);
      atualizarEstado(data);
    } catch (e) {
      console.error('Erro ao processar SSE:', e);
    }
  };
  evtSource.addEventListener('inbox', (event) => {
    try {
      const inbox = JSON.parse(event.data);
      atualizarInboxUI(inbox);
    } catch (e) {
      console.error('Erro ao processar atualização da Inbox:', e);
    }
  });
  evtSource.addEventListener('chat_history', (event) => {
    try {
      window.GruppeLiveChat?.receberHistorico?.(JSON.parse(event.data));
    } catch {}
  });
  evtSource.addEventListener('chat_message', (event) => {
    try {
      window.GruppeLiveChat?.receberMensagem?.(JSON.parse(event.data));
    } catch {}
  });
  evtSource.addEventListener('ide_telemetry', (event) => {
    try {
      const dados = JSON.parse(event.data);
      window.GruppeLiveChat?.receberTelemetriaIde?.(dados);
      window.GruppeClima?.atualizarSaudePorTelemetriaIde?.(dados);

      const brutoErr = dados?.telemetry?.diagnostics?.errors ?? dados?.alertasHarness;
      const errs = Number(brutoErr);
      if (Number.isFinite(errs)) {
        if (ultimoErroBuildIde !== null && ultimoErroBuildIde > 0 && errs === 0) {
          dispararCutInOverdrive({
            personaId: 'AGT-001',
            tipo: 'verde',
            etiqueta: 'TUDO VERDE',
            titulo: 'Verificações Aprovadas',
            subtitulo: 'Ambiente voltou ao estado verde sem erros'
          });
        } else if (errs > 0 && (ultimoErroBuildIde === null || ultimoErroBuildIde === 0)) {
          dispararCutInOverdrive({
            personaId: 'AGT-002',
            tipo: 'alerta',
            etiqueta: 'ALERTA CRÍTICO',
            titulo: 'Atenção na Verificação',
            subtitulo: `${errs} ocorrência(s) aguardando revisão`
          });
        }
        ultimoErroBuildIde = errs;
      }
    } catch {}
  });
  evtSource.addEventListener('ralph_stream', (event) => {
    try {
      const payload = JSON.parse(event.data);
      window.GruppeRalphLive?.receberStream?.(payload);
      if (payload?.kind === 'event' && payload?.event?.tipo === 'evento') {
        const ev = payload.event;
        if (ev.evento === 'concluida' || (ev.evento === 'fim_run' && ev.resultado === 'ok')) {
          dispararCutInOverdrive({
            personaId: ev.persona || 'AGT-001',
            tipo: 'overdrive',
            etiqueta: 'OVERDRIVE',
            titulo: ev.evento === 'fim_run' ? 'Lote Finalizado' : 'Entrega Concluída',
            subtitulo: ev.evento === 'fim_run'
              ? `${ev.processados || 0} item(ns) concluído(s) com sucesso`
              : `${ev.id || 'Item'} finalizado em ${ev.tentativas || 1} tentativa(s)`
          });
        } else if (ev.evento === 'rollback_safepoint' || ev.evento === 'circuit_breaker') {
          dispararCutInOverdrive({
            personaId: ev.persona || 'AGT-001',
            tipo: 'alerta',
            etiqueta: 'ALERTA CRÍTICO',
            titulo: 'Execução Pausada',
            subtitulo: ev.evento === 'rollback_safepoint'
              ? 'Ponto seguro restaurado para revisão'
              : 'Interrupção preventiva acionada'
          });
        }
      }
    } catch {}
  });
  evtSource.addEventListener('pacotes_update', (event) => {
    try {
      const dados = JSON.parse(event.data);
      window.GruppePacotesPainel?.receberEstado?.(dados);
      window.GruppeKanban?.invalidarEAtualizar?.();
    } catch {}
  });
  evtSource.addEventListener('lotes_update', (event) => {
    try {
      window.GruppeLotes?.receberEstado?.(JSON.parse(event.data));
    } catch {}
  });
  evtSource.addEventListener('qa_update', (event) => {
    try {
      window.GruppeQA?.receberEstado?.(JSON.parse(event.data));
    } catch {}
  });
  evtSource.onerror = () => {
    sseConectado = false;
    const el = document.getElementById('liveIndicator');
    if (el) {
      el.innerHTML = '<span class="live-dot" style="background:#DC2626"></span>RECONECTANDO';
    }
  };
  evtSource.onopen = () => {
    const estavaDesconectado = !sseConectado;
    sseConectado = true;
    const el = document.getElementById('liveIndicator');
    if (el) {
      el.innerHTML = '<span class="live-dot"></span>LIVE';
    }
    if (estavaDesconectado && typeof carregarEstadoInicial === 'function') {
      carregarEstadoInicial();
    }
  };
}

function obterEmotePorStatus(status) {
  if (status === 'disputa_pr') return '!';
  if (status === 'reuniao') return '...';
  if (status === 'descanso') return '♪';
  if (status === 'dormindo') return '💤';
  if (status === 'auditando') return '?';
  if (status === 'pesquisando') return '🔎';
  if (status === 'versionando') return '📦';
  if (status === 'atendendo') return '📱';
  if (status === 'consultando') return '📊';
  if (status === 'holograma') return '📡';
  return '!';
}

const CORES_AGENTES = {
  'AGT-001': { cor: '#0047BB', corLight: '#38BDF8' },
  'AGT-002': { cor: '#059669', corLight: '#34D399' },
  'AGT-003': { cor: '#7C3AED', corLight: '#A78BFA' },
  'AGT-004': { cor: '#D97706', corLight: '#FBBF24' },
  'AGT-005': { cor: '#DB2777', corLight: '#F472B6' },
  'AGT-006': { cor: '#0891B2', corLight: '#22D3EE' },
  'AGT-007': { cor: '#EA580C', corLight: '#FB923C' }
};

function obterInfoModoExecucao(colab) {
  const status = String(colab?.status || 'ocioso').toLowerCase();
  const modo = String(colab?.modo_execucao || 'coordenador').toLowerCase();
  const emDescanso = status === 'ocioso' || status === 'descanso' || status === 'dormindo';
  if (emDescanso || (modo !== 'subagente' && modo !== 'swarm')) {
    return { ativo: false, modo: 'coordenador', rotulo: 'Sessão Principal', titulo: 'Atuação na sessão coordenada principal' };
  }
  if (modo === 'swarm') {
    return {
      ativo: true,
      modo: 'swarm',
      rotulo: '⚡ Equipe Paralela',
      titulo: 'Atuação simultânea em frente paralela isolada'
    };
  }
  return {
    ativo: true,
    modo: 'subagente',
    rotulo: '🔹 Agente Dedicado',
    titulo: 'Atuação em instância dedicada independente'
  };
}

function atualizarIndicadorParalelismoHeader(colabs) {
  const badge = document.getElementById('parallelAgentsBadge');
  if (!badge) return;
  const ativosReais = Object.values(colabs || {}).filter((c) => obterInfoModoExecucao(c).ativo).length;
  if (ativosReais <= 0) {
    badge.className = 'parallel-agents-badge hidden';
    badge.textContent = '';
    return;
  }
  if (ativosReais >= 2) {
    badge.className = 'parallel-agents-badge is-parallel';
    badge.textContent = `⚡ ${ativosReais} em atuação paralela`;
    badge.title = `${ativosReais} instâncias independentes operando simultaneamente`;
  } else {
    badge.className = 'parallel-agents-badge';
    badge.textContent = '🔹 1 agente dedicado';
    badge.title = '1 instância dedicada operando de forma independente';
  }
}

function atualizarEstado(data) {
  const estadoAnterior = estadoAtual;
  estadoAtual = data;
  window.GruppeNotificacoes?.processarMudancaEstado?.(estadoAnterior, data);
  window.GruppeTelemetria?.registrarSnapshot?.(data);
  renderizarCards(data.colaboradores || {});
  renderizarFeed(data.historico_atividades || []);
  atualizarIndicadorProjetorHeader();
  atualizarIndicadorParalelismoHeader(data.colaboradores || {});

  const total = Object.keys(data.colaboradores || {}).length;
  document.getElementById('totalAgentes').textContent = total;

  let emBoxe = 0;
  let dispararSomEmote = false;

  for (const [id, colab] of Object.entries(data.colaboradores || {})) {
    if (colab.local === 'ringue_boxe' || colab.status === 'disputa_pr') {
      emBoxe++;
    }

    if (!agentesRender[id]) {
      const z = ZONAS[colab.local] || ZONAS.mesa_trabalho_1;
      const cores = CORES_AGENTES[id] || { cor: '#0047BB', corLight: '#38BDF8' };
      agentesRender[id] = {
        x: z.x, y: z.y, targetX: z.x, targetY: z.y,
        pathQueue: [], dir: 'down', dirFixo: null, walkFrame: 0,
        cor: cores.cor,
        corLight: cores.corLight,
        nome: (colab.nome || id).split(' ')[0],
        emote: '!', emoteTimer: 80, lastStatus: colab.status,
        typedLen: 0, lastTaskText: ''
      };
    }

    const ag = agentesRender[id];
    const emSono = agenteEmSonoAtivo(id, colab);
    const emRotinaOciosa = agenteDisponivelParaRotinaOciosa(id);
    const chaveEstado = `${colab.status}_${colab.local}_${emSono ? 'sono' : 'acordado'}`;
    const mudouEstado = ag.lastStatus !== chaveEstado;

    if (mudouEstado) {
      if (ag.lastStatus !== '') dispararSomEmote = true;
      ag.lastStatus = chaveEstado;
      ag.emote = emSono ? '💤' : obterEmotePorStatus(colab.status);
      ag.emoteTimer = 110;
    }

    if (emSono) {
      const cama = CAMAS_DORMITORIO[id];
      const st = vidaOciosa.agentes[id];
      if (cama && st) {
        st.dormindo = true;
        st.acao = 'dormir_noturno';
        st.destX = cama.approachX;
        st.destY = cama.approachY;
        st.dirParado = cama.dirParado;
        st.zonaLabel = cama.rotuloCama;
        st.texto = (colab.status === 'dormindo' && colab.tarefa_atual)
          ? colab.tarefa_atual
          : 'Recarregando energias para o próximo expediente 💤';
        if (mudouEstado || Math.hypot(cama.approachX - ag.targetX, cama.approachY - ag.targetY) > 6) {
          aplicarDestinoAgenteOcioso(id, cama.approachX, cama.approachY, st.texto, '💤');
        }
      }
      continue;
    }

    if (vidaOciosa.agentes[id]) {
      vidaOciosa.agentes[id].dormindo = false;
    }

    if (emRotinaOciosa) {
      if (mudouEstado && vidaOciosa.agentes[id]) {
        const st = vidaOciosa.agentes[id];
        aplicarDestinoAgenteOcioso(id, st.destX, st.destY, st.texto, '☕');
      }
      continue;
    }

    let destX = ag.targetX;
    let destY = ag.targetY;
    ag.dirFixo = null;

    const estacaoPorStatus = ESTACOES_POR_STATUS[colab.status];
    const emTrabalhoAtivo = colab.status !== 'descanso' && colab.status !== 'ocioso' && colab.status !== 'dormindo';

    if (colab.local === 'ringue_boxe' || colab.status === 'disputa_pr') {
      const duplaOficial = obterDuplaRingueAtiva() || ['AGT-001', 'AGT-002'];
      const ehPrimeiro = id === duplaOficial[0];
      destX = ehPrimeiro ? 875 : 995;
      destY = 602;
      ag.dirFixo = ehPrimeiro ? 'right' : 'left';
    } else if (colab.status === 'reuniao' || colab.status === 'holograma' || (colab.local === 'mesa_reuniao' && emTrabalhoAtivo)) {
      // Cadeiras executivas ao redor da mesa oval (cx: 318, cy: 600) — 7 lugares para toda a equipe (AGT-001 a AGT-007)
      const posReuniao = {
        'AGT-001': { x: 188, y: 600, dir: 'right' },
        'AGT-002': { x: 448, y: 600, dir: 'left' },
        'AGT-003': { x: 248, y: 536, dir: 'down' },
        'AGT-004': { x: 388, y: 536, dir: 'down' },
        'AGT-005': { x: 265, y: 664, dir: 'up' },
        'AGT-006': { x: 371, y: 664, dir: 'up' },
        'AGT-007': { x: 318, y: 530, dir: 'down' }
      };
      destX = posReuniao[id]?.x || 371;
      destY = posReuniao[id]?.y || 664;
      ag.dirFixo = posReuniao[id]?.dir || 'up';
    } else if (colab.status === 'atendendo' || colab.status === 'consultando' || (colab.local === 'atendimento_movel' && emTrabalhoAtivo)) {
      if (colab.status === 'consultando') {
        destX = 206;
        destY = 236;
        ag.dirFixo = 'down';
      } else {
        destX = ZONAS.atendimento_movel.x;
        destY = ZONAS.atendimento_movel.y;
        ag.dirFixo = 'down';
      }
    } else if (estacaoPorStatus || (colab.local?.startsWith('mesa_trabalho_') && emTrabalhoAtivo)) {
      const zonaChave = (colab.local?.startsWith('mesa_trabalho_') ? colab.local : null) || estacaoPorStatus || 'mesa_trabalho_1';
      const z = ZONAS[zonaChave] || ZONAS.mesa_trabalho_1;
      destX = z.x;
      destY = z.y;
      ag.dirFixo = 'up';
    } else if (colab.local === 'area_lazer' || colab.status === 'descanso') {
      if (ambosEmPingPongCenarioExplicito() && (id === 'AGT-001' || id === 'AGT-002')) {
        destX = id === 'AGT-001' ? 835 : 1095;
        destY = 240;
        ag.dirFixo = id === 'AGT-001' ? 'right' : 'left';
      } else {
        // Distribui os demais agentes entre a plateia da Arena (quando em cenário boxe) ou pontos de convivência do Lounge
        const temLutaOficial = temLutaOficialNoRingue();
        if (temLutaOficial) {
          const slot = obterSlotPlateiaArena(id, data.colaboradores || {});
          destX = slot.x;
          destY = slot.y;
          ag.dirFixo = slot.dir;
        } else {
          const posLounge = {
            'AGT-001': { x: 780, y: 358, dir: 'down' },
            'AGT-002': { x: 890, y: 152, dir: 'down' },
            'AGT-003': { x: 734, y: 358, dir: 'down' },
            'AGT-004': { x: 718, y: 162, dir: 'down' },
            'AGT-005': { x: 805, y: 152, dir: 'down' },
            'AGT-006': { x: 982, y: 106, dir: 'up' },
            'AGT-007': { x: 1000, y: 380, dir: 'up' }
          };
          destX = posLounge[id]?.x || 734;
          destY = posLounge[id]?.y || 358;
          ag.dirFixo = posLounge[id]?.dir || 'down';
        }
      }
    } else {
      const z = ZONAS[colab.local] || ZONAS.mesa_trabalho_1;
      destX = z.x;
      destY = z.y;
      ag.dirFixo = 'up';
    }

    const textoTarefa = colab.tarefa_atual || colab.progresso || 'Ativo no escritório';
    if (ag.lastTaskText !== textoTarefa) {
      ag.lastTaskText = textoTarefa;
      ag.typedLen = 0;
    }

    if (Math.hypot(destX - ag.targetX, destY - ag.targetY) > 4) {
      ag.targetX = destX;
      ag.targetY = destY;
      ag.pathQueue = calcularWaypoints(ag.x, ag.y, destX, destY);
    }
  }

  if (vidaOciosa.atividadeDupla && vidaOciosa.atividadeDupla.tipo === 'spar_ringue') {
    emBoxe = 2;
  }

  if (dispararSomEmote) {
    AudioGBA.playEmote();
  }

  document.getElementById('totalBoxe').textContent = emBoxe;
  if (data.ultima_atualizacao) {
    const d = new Date(data.ultima_atualizacao);
    document.getElementById('lastUpdate').textContent = d.toLocaleTimeString('pt-BR');
  }

  if (agenteSelecionadoId && data.colaboradores?.[agenteSelecionadoId]) {
    preencherTrainerCard(agenteSelecionadoId);
  }
}

// ── 7. Renderização da Sidebar e Trainer Card GBA ───────────────────────────
function renderizarCards(colabs) {
  const container = document.getElementById('colaboradoresList');
  if (!container) return;
  container.innerHTML = '';
  for (const [id, colab] of Object.entries(colabs)) {
    const card = document.createElement('div');
    const classeCardAgente = {
      'AGT-001': 'card-alex',
      'AGT-002': 'card-sofia',
      'AGT-003': 'card-helena',
      'AGT-004': 'card-marcus',
      'AGT-005': 'card-maya',
      'AGT-006': 'card-nora',
      'AGT-007': 'card-dante'
    }[id] || '';
    const isSelecionado = agenteSelecionadoId === id;
    card.className = `agent-card ${classeCardAgente} ${isSelecionado ? 'selecionado' : ''}`.trim();
    card.dataset.agentId = id;
    card.onclick = () => {
      centralizarCameraEmAgente(id);
      abrirTrainerCard(id);
    };
    card.onmouseenter = () => { sidebarHoveredAgentId = id; };
    card.onmouseleave = () => { if (sidebarHoveredAgentId === id) sidebarHoveredAgentId = null; };
    const emSono = agenteEmSonoAtivo(id, colab);
    const emOcioso = agenteDisponivelParaRotinaOciosa(id);
    const stOcioso = vidaOciosa.agentes[id];
    const cama = CAMAS_DORMITORIO[id];
    const isBoxe = colab.local === 'ringue_boxe' || colab.status === 'disputa_pr' || (emOcioso && stOcioso?.acao === 'dupla_spar_ringue');
    const primeiroNome = (colab.nome || id).split(' ')[0];
    const statusExibicao = emSono ? 'dormindo' : (colab.status || 'ocioso');
    const statusRotulo = emSono ? 'Dormindo' : statusExibicao.replace('_', ' ');
    const zonaLabel = emSono && cama
      ? cama.rotuloCama
      : ((emOcioso && stOcioso?.zonaLabel) ? stOcioso.zonaLabel : (ZONAS[colab.local]?.label || colab.local));
    const descTarefa = emSono
      ? ((colab.status === 'dormindo' && colab.tarefa_atual) ? colab.tarefa_atual : 'Recarregando energias para o próximo expediente 💤')
      : ((emOcioso && stOcioso?.texto) ? stOcioso.texto : (colab.tarefa_atual || 'Ocioso'));
    const infoModo = obterInfoModoExecucao(colab);
    const badgeModoHtml = infoModo.ativo
      ? `<div class="agent-mode-row"><span class="agent-mode-pill mode-${infoModo.modo}" title="${infoModo.titulo}">${infoModo.rotulo}</span></div>`
      : '';
    card.innerHTML = `
      <div class="agent-card-header">
        <span class="agent-badge-id">${id}</span>
        <span class="agent-status-pill status-${statusExibicao}">${statusRotulo}</span>
      </div>
      <div class="agent-identity">
        <div class="agent-avatar-box" aria-hidden="true">${colab.avatar || '🛠️'}</div>
        <div class="agent-identity-text">
          <div class="agent-name" title="${colab.nome}">${primeiroNome}</div>
          <div class="agent-role" title="${colab.cargo}">${colab.cargo}</div>
        </div>
      </div>
      ${badgeModoHtml}
      <div class="agent-task ${isBoxe ? 'task-boxe' : ''}">
        <strong title="📍 ${zonaLabel}">📍 ${zonaLabel}</strong>
        <div class="agent-task-desc" title="${descTarefa}">${descTarefa}</div>
      </div>
    `;
    container.appendChild(card);
  }
}

function abrirTrainerCard(id) {
  agenteSelecionadoId = id;
  AudioGBA.playSelect();
  preencherTrainerCard(id);
  renderizarCards(estadoAtual.colaboradores || {});
  document.getElementById('trainerCardModal')?.classList.remove('hidden');
}

function fecharTrainerCard() {
  agenteSelecionadoId = null;
  renderizarCards(estadoAtual.colaboradores || {});
  document.getElementById('trainerCardModal')?.classList.add('hidden');
}

function preencherTrainerCard(id) {
  const colab = estadoAtual.colaboradores?.[id];
  if (!colab) return;
  const emSono = agenteEmSonoAtivo(id, colab);
  const emOcioso = agenteDisponivelParaRotinaOciosa(id);
  const stOcioso = vidaOciosa.agentes[id];
  const cama = CAMAS_DORMITORIO[id];
  const statusExibicao = emSono ? 'dormindo' : (colab.status || 'ocioso');
  document.getElementById('tcBadge').textContent = id;
  document.getElementById('tcName').textContent = `${colab.avatar || '👤'} ${colab.nome}`;
  document.getElementById('tcRole').textContent = colab.cargo || 'Especialista GruppeNexus';
  const stEl = document.getElementById('tcStatus');
  stEl.textContent = (emSono ? 'DORMINDO' : statusExibicao.replace('_', ' ').toUpperCase());
  stEl.className = `agent-status-pill status-${statusExibicao}`;
  const modeEl = document.getElementById('tcMode');
  if (modeEl) {
    const infoModo = obterInfoModoExecucao(colab);
    if (infoModo.ativo) {
      modeEl.textContent = infoModo.rotulo;
      modeEl.title = infoModo.titulo;
      modeEl.className = `agent-mode-pill mode-${infoModo.modo}`;
    } else {
      modeEl.textContent = '';
      modeEl.className = 'agent-mode-pill hidden';
    }
  }
  const zonaTexto = emSono && cama
    ? cama.rotuloCama
    : ((emOcioso && stOcioso?.zonaLabel) ? stOcioso.zonaLabel : (ZONAS[colab.local]?.label || colab.local));
  const tarefaTexto = emSono
    ? ((colab.status === 'dormindo' && colab.tarefa_atual) ? colab.tarefa_atual : 'Recarregando energias para o próximo expediente 💤')
    : ((emOcioso && stOcioso?.texto) ? stOcioso.texto : (colab.tarefa_atual || 'Aguardando instruções'));
  const progressoTexto = emSono
    ? obterTextoJanelaSono(id)
    : (emOcioso ? 'Comportamento autônomo em tempo livre' : (colab.progresso || 'Sincronizado em tempo real'));
  document.getElementById('tcZona').textContent = `📍 ${zonaTexto}`;
  document.getElementById('tcTask').textContent = tarefaTexto;
  document.getElementById('tcProgress').textContent = progressoTexto;
  renderizarAcoesTrainerCard(id);
}

function obterCoordenadasMundoNoCanvas(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / (rect.width || 1);
  const scaleY = canvas.height / (rect.height || 1);
  const z = camera.zoom || 1;
  return {
    x: ((clientX - rect.left) * scaleX) / z + camera.x,
    y: ((clientY - rect.top) * scaleY) / z + camera.y,
    scaleX,
    scaleY
  };
}

function pontoSobreTerminalNexusPC(mx, my) {
  // Painel Lanette / Build Monitor no canto direito da parede (x: 1034..1174, y: 12..72)
  return mx >= 1034 && mx <= 1174 && my >= 12 && my <= 72;
}

function pontoSobreQuadroQA(mx, my) {
  if (!window.GruppeQA?.isHabilitado?.()) return false;
  // Quadro de QA Diegético ao lado da bancada da Sofia (x: 380..436, y: 114..176)
  return mx >= 380 && mx <= 436 && my >= 114 && my <= 176;
}

function pontoSobreQuadroKanban(mx, my) {
  // Quadro Kanban na parede superior da Engenharia (x: 28..204, y: 12..72)
  return mx >= 28 && mx <= 204 && my >= 12 && my <= 72;
}

function encontrarAgenteSobPonto(mx, my) {
  const agentesFrenteParaTras = Object.entries(agentesRender).sort(([, a], [, b]) => {
    const ay = a.renderY ?? a.y;
    const by = b.renderY ?? b.y;
    return by - ay;
  });
  for (const [id, ag] of agentesFrenteParaTras) {
    const ax = ag.renderX ?? ag.x;
    const ay = ag.renderY ?? ag.y;
    if (Math.hypot(mx - ax, my - (ay - 12)) < 38) {
      return id;
    }
  }
  return null;
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  panDragState.active = true;
  panDragState.pointerId = e.pointerId;
  panDragState.startClientX = e.clientX;
  panDragState.startClientY = e.clientY;
  panDragState.startCamX = camera.x;
  panDragState.startCamY = camera.y;
  panDragState.movedDist = 0;
  panDragState.suppressClick = false;
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  canvas.style.cursor = 'grabbing';
});

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / (rect.width || 1);
  const scaleY = canvas.height / (rect.height || 1);

  if (panDragState.active && e.pointerId === panDragState.pointerId) {
    const z = camera.zoom || 1;
    const dx = ((e.clientX - panDragState.startClientX) * scaleX) / z;
    const dy = ((e.clientY - panDragState.startClientY) * scaleY) / z;
    panDragState.movedDist = Math.max(panDragState.movedDist, Math.hypot(dx, dy));
    const clamped = clampCamera(
      panDragState.startCamX - dx,
      panDragState.startCamY - dy,
      WORLD_WIDTH,
      WORLD_HEIGHT,
      VIEWPORT_WIDTH,
      VIEWPORT_HEIGHT,
      z
    );
    camera.x = clamped.x;
    camera.y = clamped.y;
    camera.targetX = clamped.x;
    camera.targetY = clamped.y;
    if (panDragState.movedDist > 5) {
      dispensarDicaArraste();
    }
    atualizarBotaoVisaoInicial();
    return;
  }

  const ponto = obterCoordenadasMundoNoCanvas(e.clientX, e.clientY);
  const agenteSobMouse = encontrarAgenteSobPonto(ponto.x, ponto.y);
  hoveredAgentId = agenteSobMouse;
  hoveredTerminal = !agenteSobMouse && pontoSobreTerminalNexusPC(ponto.x, ponto.y);
  hoveredQuadroQa = !agenteSobMouse && !hoveredTerminal && pontoSobreQuadroQA(ponto.x, ponto.y);
  hoveredQuadroKanban = !agenteSobMouse && !hoveredTerminal && !hoveredQuadroQa && pontoSobreQuadroKanban(ponto.x, ponto.y);
  canvas.style.cursor = (agenteSobMouse || hoveredTerminal || hoveredQuadroQa || hoveredQuadroKanban) ? 'pointer' : 'grab';
});

canvas.addEventListener('pointerleave', () => {
  hoveredAgentId = null;
  hoveredTerminal = false;
  hoveredQuadroQa = false;
  hoveredQuadroKanban = false;
});

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) {
    const fator = e.deltaY < 0 ? 0.12 : -0.12;
    ajustarZoom((camera.targetZoom || 1) + fator, e.clientX, e.clientY);
  } else {
    const z = camera.zoom || 1;
    const clamped = clampCamera(
      camera.targetX + (e.deltaX * 0.85) / z,
      camera.targetY + (e.deltaY * 0.85) / z,
      WORLD_WIDTH,
      WORLD_HEIGHT,
      VIEWPORT_WIDTH,
      VIEWPORT_HEIGHT,
      z
    );
    camera.targetX = clamped.x;
    camera.targetY = clamped.y;
    dispensarDicaArraste();
    atualizarBotaoVisaoInicial();
  }
}, { passive: false });

function encerrarArrasteMapa(e) {
  if (!panDragState.active) return;
  if (e && e.pointerId !== undefined && panDragState.pointerId !== null && e.pointerId !== panDragState.pointerId) return;
  const pointerId = (e && e.pointerId !== undefined) ? e.pointerId : panDragState.pointerId;
  panDragState.active = false;
  panDragState.pointerId = null;
  if (panDragState.movedDist > 5) {
    panDragState.suppressClick = true;
  }
  try {
    if (pointerId !== null && pointerId !== undefined && canvas.hasPointerCapture?.(pointerId)) {
      canvas.releasePointerCapture(pointerId);
    }
  } catch {}
  canvas.style.cursor = 'grab';
}

canvas.addEventListener('pointerup', encerrarArrasteMapa);
canvas.addEventListener('pointercancel', encerrarArrasteMapa);
canvas.addEventListener('lostpointercapture', encerrarArrasteMapa);
canvas.addEventListener('blur', encerrarArrasteMapa);
window.addEventListener('blur', encerrarArrasteMapa);

canvas.addEventListener('click', (e) => {
  if (panDragState.suppressClick) {
    panDragState.suppressClick = false;
    return;
  }
  const ponto = obterCoordenadasMundoNoCanvas(e.clientX, e.clientY);
  const agenteId = encontrarAgenteSobPonto(ponto.x, ponto.y);
  if (agenteId) {
    abrirTrainerCard(agenteId);
    return;
  }
  if (window.GruppeMicroInteracoes?.tratarCliquePet?.(ponto.x, ponto.y)) {
    return;
  }
  if (pontoSobreQuadroKanban(ponto.x, ponto.y)) {
    window.GruppeKanban?.abrir?.();
    return;
  }
  if (pontoSobreTerminalNexusPC(ponto.x, ponto.y)) {
    window.GruppeNexusUI?.abrirNexusPC?.('console');
    return;
  }
  if (pontoSobreQuadroQA(ponto.x, ponto.y)) {
    window.GruppeQA?.abrirModal?.();
    return;
  }
  fecharTrainerCard();
});

canvas.addEventListener('keydown', (e) => {
  const passo = 84;
  let dx = 0;
  let dy = 0;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') dx = passo;
  else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') dx = -passo;
  else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') dy = passo;
  else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') dy = -passo;
  else if (e.key === 'Home') {
    e.preventDefault();
    voltarVisaoInicial();
    return;
  } else {
    return;
  }
  e.preventDefault();
  const clamped = clampCamera(camera.targetX + dx, camera.targetY + dy);
  camera.targetX = clamped.x;
  camera.targetY = clamped.y;
  if (prefereMovimentoReduzido()) {
    camera.x = clamped.x;
    camera.y = clamped.y;
  }
  dispensarDicaArraste();
  atualizarBotaoVisaoInicial();
});

let ultimoFeedTimestampNotificado = null;

function renderizarFeed(feed) {
  const container = document.getElementById('feedList');
  const filtroAgente = window.GruppeNexusUI?.obterFiltroFeed?.() || 'todos';
  const listaBruta = Array.isArray(feed) ? feed : [];

  // Notifica Mini-Feed RPG quando chegar evento mais recente que o último visto
  if (listaBruta.length > 0) {
    const topo = listaBruta[0];
    const chaveTopo = `${topo.timestamp || ''}|${topo.mensagem || ''}`;
    if (ultimoFeedTimestampNotificado && ultimoFeedTimestampNotificado !== chaveTopo) {
      window.GruppeNexusUI?.notificarEventoDock?.({
        icone: '📡',
        autor: topo.agente || 'SISTEMA',
        texto: topo.mensagem || ''
      });
    }
    ultimoFeedTimestampNotificado = chaveTopo;
  }

  if (!container) return;
  const estavaNoTopo = container.scrollTop < 40;
  container.innerHTML = '';
  const agora = Date.now();
  const filtrados = filtroAgente === 'todos'
    ? listaBruta
    : listaBruta.filter((it) => String(it.agente || '').toUpperCase() === filtroAgente.toUpperCase());
  const itens = filtrados.slice(0, 50);

  if (itens.length === 0) {
    container.innerHTML = `<div class="feed-empty">Nenhuma atividade registrada para o filtro selecionado.</div>`;
    return;
  }

  itens.forEach((item, index) => {
    const div = document.createElement('div');
    const isBoxe = item.mensagem && (item.mensagem.toLowerCase().includes('boxe') || item.mensagem.toLowerCase().includes('disputa'));
    const itemTime = item.timestamp ? new Date(item.timestamp).getTime() : 0;
    const isRecente = itemTime > 0 && ((agora - itemTime) < 90000 || (index === 0 && (agora - itemTime) < 180000));

    div.className = `feed-item ${isBoxe ? 'feed-boxe' : ''} ${isRecente ? 'feed-item-recent' : ''}`;
    const timeStr = item.timestamp ? new Date(item.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
    const tagRecente = isRecente ? `<span class="badge-novo"><span class="badge-dot"></span> NOVO</span>` : '';

    div.innerHTML = `
      <span class="feed-time-inline">${timeStr}</span>
      <span class="feed-agent-pill">${item.agente || 'SISTEMA'}</span>
      <span class="feed-msg-inline">${item.mensagem}</span>
      ${tagRecente}
    `;
    container.appendChild(div);
  });

  if (estavaNoTopo) {
    container.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

// ── 8. Desenho do Cenário 2.5D Estilo Devon Corp (Pokémon Ruby/Sapphire) ───

function desenharDiamanteGruppeNoPiso(cx, cy, radius, alpha = 0.16) {
  ctx.save();
  ctx.globalAlpha = alpha;

  // Anel externo pontilhado (Time Tracker 360)
  ctx.strokeStyle = '#0047BB';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 4 Facetas do Diamante Gruppe
  const r = radius;
  // Topo-Esq
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx - r, cy);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fill();

  // Topo-Dir
  ctx.fillStyle = '#2563EB';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fill();

  // Base-Esq
  ctx.fillStyle = '#1E40AF';
  ctx.beginPath();
  ctx.moveTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fill();

  // Base-Dir
  ctx.fillStyle = '#0284C7';
  ctx.beginPath();
  ctx.moveTo(cx, cy + r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function desenharPisoCleanGBA() {
  // 1. Ala de Engenharia (Esq Topo: 0..640, 84..430) — Azulejo Solar Devon Corp
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 84, 640, 346);

  // 2. Sala de Reunião (Esq Base: 0..640, 430..760) — Piso Executivo Claro
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(0, 430, 640, 330);

  // 3. Lounge & Ping-Pong (Dir Topo: 640..1200, 84..430) — Piso Solar Hoenn
  ctx.fillStyle = '#F4F9F6';
  ctx.fillRect(640, 84, 560, 346);

  // 4. Arena PR Clash (Dir Base: 640..1200, 430..760) — Piso Esportivo Clean
  ctx.fillStyle = '#EEF2F9';
  ctx.fillRect(640, 430, 560, 330);

  // 5. Dormitório Silencioso (Expansão Direita: 1200..WORLD_WIDTH, 84..760) — Piso Aconchegante em Madeira Clara
  ctx.fillStyle = '#EFE9DF';
  ctx.fillRect(1200, 84, WORLD_WIDTH - 1200, WORLD_HEIGHT - 84);
  ctx.fillStyle = '#E7DFD2';
  for (let py = 84; py < WORLD_HEIGHT; py += 24) {
    ctx.fillRect(1200, py, WORLD_WIDTH - 1200, 2);
  }
  ctx.fillStyle = 'rgba(120, 90, 55, 0.08)';
  for (let px = 1248; px < WORLD_WIDTH; px += 96) {
    for (let py = 96; py < WORLD_HEIGHT; py += 48) {
      ctx.fillRect(px, py, 2, 24);
      ctx.fillRect(px + 48, py + 24, 2, 24);
    }
  }

  // Tapete central aconchegante no corredor do Dormitório
  ctx.fillStyle = 'rgba(15, 23, 42, 0.07)';
  ctx.fillRect(1264, 342, 432, 82);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(1260, 338, 432, 80);
  ctx.fillStyle = '#334155';
  ctx.fillRect(1266, 344, 420, 68);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.strokeRect(1272, 350, 408, 56);

  // Malha de Tiles 32x32 estilo GBA nos primeiros 1200px
  ctx.strokeStyle = 'rgba(0, 71, 187, 0.055)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 1200; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 84);
    ctx.lineTo(x, WORLD_HEIGHT);
    ctx.stroke();
  }
  for (let y = 84; y < WORLD_HEIGHT; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1200, y);
    ctx.stroke();
  }

  // Reflexos diagonais característicos de pisos de laboratório GBA
  ctx.fillStyle = 'rgba(56, 189, 248, 0.07)';
  for (let gx = 0; gx < 1200; gx += 64) {
    for (let gy = 84; gy < WORLD_HEIGHT; gy += 64) {
      ctx.fillRect(gx + 4, gy + 4, 8, 3);
      ctx.fillRect(gx + 4, gy + 7, 3, 5);
    }
  }

  // Emblema do Diamante Gruppe no Hall Central da Engenharia
  desenharDiamanteGruppeNoPiso(307, 250, 28, 0.14);
}

const WINDOW_SKY_CACHE_GBA = {};

function obterCeuJanelaCacheGBA(ww, wh, faseDia) {
  const key = `${ww}x${wh}|${faseDia}`;
  if (WINDOW_SKY_CACHE_GBA[key]) return WINDOW_SKY_CACHE_GBA[key];

  const off = document.createElement('canvas');
  off.width = ww;
  off.height = wh;
  const oCtx = off.getContext('2d');
  const skyGrad = oCtx.createLinearGradient(0, 0, 0, wh);
  if (faseDia === 'amanhecer') {
    skyGrad.addColorStop(0, '#3B0764');
    skyGrad.addColorStop(0.45, '#EC4899');
    skyGrad.addColorStop(0.80, '#FB923C');
    skyGrad.addColorStop(1, '#FEF08A');
  } else if (faseDia === 'entardecer') {
    skyGrad.addColorStop(0, '#1E1B4B');
    skyGrad.addColorStop(0.38, '#7E22CE');
    skyGrad.addColorStop(0.76, '#EA580C');
    skyGrad.addColorStop(1, '#FACC15');
  } else if (faseDia === 'anoitecer') {
    skyGrad.addColorStop(0, '#020617');
    skyGrad.addColorStop(0.55, '#0F172A');
    skyGrad.addColorStop(1, '#1E293B');
  } else {
    skyGrad.addColorStop(0, '#0284C7');
    skyGrad.addColorStop(0.55, '#38BDF8');
    skyGrad.addColorStop(1, '#E0F2FE');
  }
  oCtx.fillStyle = skyGrad;
  oCtx.fillRect(0, 0, ww, wh);
  WINDOW_SKY_CACHE_GBA[key] = off;
  return off;
}

function desenharJanelaPanoramicaGBA(wx, ww, idx, faseDia, corMoldura = '#0047BB') {
  const wh = 50;
  const wy = 16;

  // 1. Céu em cache offscreen conforme a fase do dia (Amanhecer, Dia, Entardecer, Anoitecer)
  const skyCanvas = obterCeuJanelaCacheGBA(ww, wh, faseDia);
  ctx.drawImage(skyCanvas, wx, wy);

  // 2. Astros Celestes (Sol Nascente, Sol do Dia, Sol Poente ou Lua + Estrelas)
  if (faseDia === 'amanhecer') {
    const sx = wx + 202;
    const sy = wy + 30;
    ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
    ctx.beginPath();
    ctx.arc(sx, sy, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.arc(sx, sy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (faseDia === 'dia') {
    const sx = wx + 205;
    const sy = wy + 13;
    ctx.fillStyle = 'rgba(254, 249, 195, 0.38)';
    ctx.beginPath();
    ctx.arc(sx, sy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (faseDia === 'entardecer') {
    const sx = wx + 202;
    const sy = wy + 31;
    ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
    ctx.beginPath();
    ctx.arc(sx, sy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(sx, sy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (faseDia === 'anoitecer') {
    // Estrelas cintilantes no céu noturno
    const estrelas = [
      [22, 7], [52, 12], [84, 6], [118, 11], [152, 8], [188, 14], [228, 9], [68, 17], [140, 16]
    ];
    estrelas.forEach(([ex, ey], sIdx) => {
      const cintila = Math.sin(globalTick * 0.08 + sIdx * 1.7 + idx) > -0.2;
      ctx.fillStyle = cintila ? '#FEF9C3' : 'rgba(148, 163, 184, 0.45)';
      ctx.fillRect(wx + ex, wy + ey, cintila ? 2 : 1, cintila ? 2 : 1);
    });
    // Lua Crescente 16-bit
    const lx = wx + 208;
    const ly = wy + 13;
    ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
    ctx.beginPath();
    ctx.arc(lx, ly, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(lx, ly, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0B132B';
    ctx.beginPath();
    ctx.arc(lx - 2.2, ly - 1.2, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Nuvens GBA flutuando suavemente entrando e saindo atrás das paredes laterais da janela
  const cloudW = 28;
  const cloudTravel = ww + cloudW + 8;
  const cloudOffset = ((globalTick * 0.22 + idx * 75) % cloudTravel) - cloudW - 4;
  ctx.save();
  ctx.beginPath();
  ctx.rect(wx, wy, ww, wh);
  ctx.clip();
  if (faseDia === 'amanhecer') {
    ctx.fillStyle = 'rgba(254, 215, 170, 0.82)';
  } else if (faseDia === 'entardecer') {
    ctx.fillStyle = 'rgba(253, 186, 116, 0.78)';
  } else if (faseDia === 'anoitecer') {
    ctx.fillStyle = 'rgba(51, 65, 85, 0.55)';
  } else {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  }
  ctx.fillRect(wx + cloudOffset, wy + 8, cloudW, 7);
  ctx.fillRect(wx + cloudOffset + 4, wy + 5, 18, 4);
  ctx.restore();

const WINDOW_SKYLINE_CACHE_GBA = {};

function obterSkylineJanelaCacheGBA(ww, wh, idx, faseDia, corMoldura) {
  const key = `${ww}x${wh}|${idx}|${faseDia}|${corMoldura}`;
  if (WINDOW_SKYLINE_CACHE_GBA[key]) return WINDOW_SKYLINE_CACHE_GBA[key];

  const off = document.createElement('canvas');
  off.width = ww;
  off.height = wh;
  const oCtx = off.getContext('2d');

  const predios = [
    { dx: 14, dy: 28, w: 30, h: 22 },
    { dx: 52, dy: 22, w: 36, h: 28 },
    { dx: 96, dy: 30, w: 28, h: 20 },
    { dx: 132, dy: 18, w: 40, h: 32 },
    { dx: 180, dy: 25, w: 32, h: 25 },
    { dx: 218, dy: 22, w: 30, h: 28 }
  ];

  const corPredio = faseDia === 'anoitecer'
    ? '#0F172A'
    : (faseDia === 'entardecer' ? '#334155' : (faseDia === 'amanhecer' ? '#475569' : '#93C5FD'));

  predios.forEach((pr, pIdx) => {
    oCtx.fillStyle = corPredio;
    oCtx.fillRect(pr.dx, pr.dy, pr.w, pr.h);

    if (faseDia !== 'dia') {
      for (let py = pr.dy + 4; py < 47; py += 6) {
        for (let px = pr.dx + 4; px < pr.dx + pr.w - 5; px += 6) {
          const seed = (pIdx * 13 + px * 7 + py * 3 + idx * 5) % 10;
          const acesa = faseDia === 'anoitecer'
            ? seed < 7
            : (faseDia === 'entardecer' ? seed < 5 : seed < 3);
          if (acesa) {
            oCtx.fillStyle = (seed % 3 === 0) ? '#38BDF8' : '#FDE047';
            oCtx.fillRect(px, py, 3, 3);
          }
        }
      }
    }
  });

  oCtx.strokeStyle = corMoldura;
  oCtx.lineWidth = 2;
  oCtx.strokeRect(0, 0, ww, wh);
  oCtx.beginPath();
  oCtx.moveTo(Math.round(ww / 3), 0);
  oCtx.lineTo(Math.round(ww / 3), wh);
  oCtx.moveTo(Math.round((ww * 2) / 3), 0);
  oCtx.lineTo(Math.round((ww * 2) / 3), wh);
  oCtx.stroke();

  WINDOW_SKYLINE_CACHE_GBA[key] = off;
  return off;
}

  // 4 e 5. Skyline + Moldura em cache offscreen por janela/fase
  const skylineCanvas = obterSkylineJanelaCacheGBA(ww, wh, idx, faseDia, corMoldura);
  ctx.drawImage(skylineCanvas, wx, wy);
}

function desenharParedeSuperiorPanoramica() {
  // Corpo da parede 2.5D Clean (WORLD_WIDTH = 1760px)
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(0, 0, WORLD_WIDTH, 84);

  // Friso superior Azul Gruppe (#0047BB) e trecho aconchegante no Dormitório
  ctx.fillStyle = '#0047BB';
  ctx.fillRect(0, 0, 1200, 8);
  ctx.fillStyle = '#334155';
  ctx.fillRect(1200, 0, WORLD_WIDTH - 1200, 8);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(0, 8, 1200, 2);
  ctx.fillStyle = '#818CF8';
  ctx.fillRect(1200, 8, WORLD_WIDTH - 1200, 2);

  // Painel interno claro da parede (Escritório vs Dormitório)
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 10, 1200, 64);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(1200, 10, WORLD_WIDTH - 1200, 64);

  // Rodapé 2.5D com sombra projetada no piso
  ctx.fillStyle = '#0047BB';
  ctx.fillRect(0, 74, 1200, 6);
  ctx.fillStyle = '#475569';
  ctx.fillRect(1200, 74, WORLD_WIDTH - 1200, 6);
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(0, 80, WORLD_WIDTH, 4);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.07)';
  ctx.fillRect(0, 84, WORLD_WIDTH, 8);

  const faseDia = obterFaseDiaAtual();

  // Decoração da parede do Dormitório (x: 1200..1760): janela panorâmica animada com ciclo dia/noite, placa ampla e arandelas
  // Arandelas laterais da ala silenciosa
  [1214, 1716].forEach((ax) => {
    ctx.fillStyle = '#475569';
    ctx.fillRect(ax, 26, 12, 16);
    ctx.fillStyle = '#FDE68A';
    ctx.fillRect(ax + 2, 28, 8, 8);
  });

  // Placa "DORMITÓRIO · SILÊNCIO" redimensionada com folga interna para texto integral
  const pxPlaca = 1236;
  const pyPlaca = 26;
  const pwPlaca = 180;
  const phPlaca = 24;
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(pxPlaca, pyPlaca, pwPlaca, phPlaca);
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 2;
  ctx.strokeRect(pxPlaca, pyPlaca, pwPlaca, phPlaca);
  ctx.fillStyle = '#F1F5F9';
  ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('DORMITÓRIO · SILÊNCIO', pxPlaca + pwPlaca / 2, pyPlaca + 15);
  ctx.textAlign = 'left';

  // Janela panorâmica animada do Dormitório acompanhando Amanhecer, Dia, Entardecer e Anoitecer
  desenharJanelaPanoramicaGBA(1436, 260, 2, faseDia, '#475569');

  // --- FRAGMENTO 1 DA SPLASH: Quadro Kanban / Trello + Post-its (x: 28..204) ---
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(28, 15, 172, 52);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 15, 172, 52);

  // Cabeçalho do Quadro Trello
  ctx.fillStyle = '#0047BB';
  ctx.fillRect(30, 17, 168, 9);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 6.5px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('KANBAN · TRELLO SYNC · 6 AGENTES', 34, 24);

  // 4 Colunas com mini-cards e etiquetas verde (#61BD4F), amarela (#F2D600) e roxa (#A78BFA)
  for (let col = 0; col < 4; col++) {
    const cx = 33 + col * 41;
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(cx, 28, 37, 36);
    // Card 1
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx + 2, 30, 33, 13);
    ctx.fillStyle = col === 2 ? '#A78BFA' : '#61BD4F';
    ctx.fillRect(cx + 4, 32, 10, 3);
    ctx.fillStyle = '#F2D600';
    ctx.fillRect(cx + 16, 32, 7, 3);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(cx + 4, 37, 22, 2);
    // Card 2
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx + 2, 46, 33, 13);
    ctx.fillStyle = col === 1 ? '#38BDF8' : (col === 3 ? '#F472B6' : '#61BD4F');
    ctx.fillRect(cx + 4, 48, 12, 3);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(cx + 4, 53, 18, 2);
  }

  // Post-its Amarelos colados ao lado do Kanban (Fragmento da SplashAbertura)
  ctx.fillStyle = '#FEF08A';
  ctx.fillRect(210, 18, 18, 18);
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1;
  ctx.strokeRect(210, 18, 18, 18);
  ctx.fillStyle = '#FDE047';
  ctx.fillRect(210, 42, 18, 18);
  ctx.strokeRect(210, 42, 18, 18);

  // --- JANELAS PANORÂMICAS DE HOENN COM CICLO DIA & NOITE (x: 254..514 e x: 740..1000) ---
  const janelasX = [254, 740];
  janelasX.forEach((wx, idx) => {
    desenharJanelaPanoramicaGBA(wx, 260, idx, faseDia, '#0047BB');
  });

  // --- FRAGMENTO 2 DA SPLASH: Relógio Analógico Parede (Horário Atual Real) + PRÉ-OS ---
  const rcx = 554;
  const rcy = 40;
  const rr = 20;

  // Sombra e mostrador redondo do relógio analógico
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.beginPath();
  ctx.arc(rcx + 1, rcy + 2, rr, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(rcx, rcy, rr, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0047BB';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Marcações das 12 horas no mostrador analógico
  for (let h = 0; h < 12; h++) {
    const ang = (h / 12) * Math.PI * 2 - Math.PI / 2;
    const isCardeal = h % 3 === 0;
    const rIn = isCardeal ? rr - 5.5 : rr - 4;
    const rOut = rr - 2;
    ctx.strokeStyle = isCardeal ? '#0047BB' : '#94A3B8';
    ctx.lineWidth = isCardeal ? 1.6 : 1;
    ctx.beginPath();
    ctx.moveTo(rcx + Math.cos(ang) * rIn, rcy + Math.sin(ang) * rIn);
    ctx.lineTo(rcx + Math.cos(ang) * rOut, rcy + Math.sin(ang) * rOut);
    ctx.stroke();
  }

  // Ponteiros refletindo o horário atual real do sistema (Horas, Minutos e Segundos)
  const agora = new Date();
  const horasReais = agora.getHours() % 12;
  const minutosReais = agora.getMinutes();
  const segundosReais = agora.getSeconds();

  const angHora = ((horasReais + minutosReais / 60) / 12) * Math.PI * 2 - Math.PI / 2;
  const angMin = ((minutosReais + segundosReais / 60) / 60) * Math.PI * 2 - Math.PI / 2;
  const angSeg = (segundosReais / 60) * Math.PI * 2 - Math.PI / 2;

  // Ponteiro das Horas (curto e firme)
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(rcx, rcy);
  ctx.lineTo(rcx + Math.cos(angHora) * 9, rcy + Math.sin(angHora) * 9);
  ctx.stroke();

  // Ponteiro dos Minutos (médio/longo azul Gruppe)
  ctx.strokeStyle = '#2563EB';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(rcx, rcy);
  ctx.lineTo(rcx + Math.cos(angMin) * 13.5, rcy + Math.sin(angMin) * 13.5);
  ctx.stroke();

  // Ponteiro dos Segundos (fino vermelho)
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(rcx - Math.cos(angSeg) * 2.5, rcy - Math.sin(angSeg) * 2.5);
  ctx.lineTo(rcx + Math.cos(angSeg) * 14.5, rcy + Math.sin(angSeg) * 14.5);
  ctx.stroke();
  ctx.lineCap = 'butt';

  // Pino central do relógio
  ctx.fillStyle = '#0047BB';
  ctx.beginPath();
  ctx.arc(rcx, rcy, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(rcx, rcy, 0.9, 0, Math.PI * 2);
  ctx.fill();

  // Etiquetas PRÉ-OS e Check Verde da SplashAbertura
  ctx.fillStyle = '#E8F0FF';
  ctx.fillRect(580, 20, 48, 16);
  ctx.strokeStyle = '#3B82F6';
  ctx.lineWidth = 1;
  ctx.strokeRect(580, 20, 48, 16);
  ctx.fillStyle = '#0047BB';
  ctx.font = 'bold 8px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PRÉ-OS', 604, 31);

  ctx.fillStyle = '#16A34A';
  ctx.fillRect(580, 42, 48, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('✓ OS ATIVA', 604, 53);

  // --- PAINEL SERVIDOR LANETTE PC (Dir da parede: x: 1036..1172) ---
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(1036, 14, 136, 56);
  ctx.strokeStyle = '#0047BB';
  ctx.lineWidth = 2;
  ctx.strokeRect(1036, 14, 136, 56);
  // Monitor de Telemetria
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(1044, 20, 120, 26);
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(1048, 38);
  ctx.lineTo(1075, 32 + Math.sin(globalTick * 0.08) * 5);
  ctx.lineTo(1105, 35 + Math.cos(globalTick * 0.08) * 5);
  ctx.lineTo(1135, 28 + Math.sin(globalTick * 0.12) * 4);
  ctx.lineTo(1158, 25 + Math.cos(globalTick * 0.1) * 4);
  ctx.stroke();
  // LEDs piscando
  ctx.fillStyle = (Math.floor(globalTick / 15) % 2 === 0) ? '#38BDF8' : '#10B981';
  ctx.fillRect(1046, 52, 8, 6);
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(1060, 52, 8, 6);
  ctx.fillStyle = '#10B981';
  ctx.fillRect(1074, 52, 8, 6);
  ctx.fillStyle = '#A78BFA';
  ctx.fillRect(1088, 52, 8, 6);
}

function desenharFeixesLuzJanelas() {
  const fase = obterFaseDiaAtual();
  const janelasX = [254, 740, 1436];
  const ww = 260;

  ctx.save();
  janelasX.forEach(wx => {
    const grad = ctx.createLinearGradient(wx, 84, wx, 178);
    let skewX = 12;
    if (fase === 'amanhecer') {
      grad.addColorStop(0, 'rgba(251, 146, 60, 0.16)');
      grad.addColorStop(0.5, 'rgba(244, 114, 182, 0.08)');
      grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      skewX = -18;
    } else if (fase === 'entardecer') {
      grad.addColorStop(0, 'rgba(234, 88, 12, 0.20)');
      grad.addColorStop(0.55, 'rgba(250, 204, 21, 0.09)');
      grad.addColorStop(1, 'rgba(234, 88, 12, 0)');
      skewX = 24;
    } else if (fase === 'anoitecer') {
      grad.addColorStop(0, 'rgba(147, 197, 253, 0.10)');
      grad.addColorStop(1, 'rgba(30, 58, 138, 0)');
      skewX = 6;
    } else {
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.11)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      skewX = 8;
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(wx, 84);
    ctx.lineTo(wx + ww, 84);
    ctx.lineTo(wx + ww + skewX, 178);
    ctx.lineTo(wx + skewX, 178);
    ctx.closePath();
    ctx.fill();
  });
  ctx.restore();
}

let lightMaskCanvas = null;
let lightMaskCtx = null;
let staticNightMaskCanvas = null;
let staticNightMaskPronta = false;
let staticGlowCanvas = null;
let staticGlowKey = '';

function obterMascaraIluminacao() {
  if (!lightMaskCanvas) {
    lightMaskCanvas = document.createElement('canvas');
    lightMaskCanvas.width = WORLD_WIDTH;
    lightMaskCanvas.height = WORLD_HEIGHT;
    lightMaskCtx = lightMaskCanvas.getContext('2d');
  }
  return lightMaskCtx;
}

function obterMascaraNoturnaEstatica() {
  if (!staticNightMaskCanvas) {
    staticNightMaskCanvas = document.createElement('canvas');
    staticNightMaskCanvas.width = WORLD_WIDTH;
    staticNightMaskCanvas.height = WORLD_HEIGHT;
  }
  if (!staticNightMaskPronta) {
    const mCtx = staticNightMaskCanvas.getContext('2d');
    mCtx.globalCompositeOperation = 'source-over';
    mCtx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    mCtx.fillStyle = 'rgba(7, 11, 26, 0.56)';
    mCtx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    mCtx.globalCompositeOperation = 'destination-out';
    // Estações de trabalho (6 bancadas em grade 3x2)
    desenharRecorteElipseLuz(mCtx, 107, 152, 115, 82, 0.96);
    desenharRecorteElipseLuz(mCtx, 307, 152, 115, 82, 0.96);
    desenharRecorteElipseLuz(mCtx, 507, 152, 115, 82, 0.96);
    desenharRecorteElipseLuz(mCtx, 107, 300, 115, 82, 0.96);
    desenharRecorteElipseLuz(mCtx, 307, 300, 115, 82, 0.96);
    desenharRecorteElipseLuz(mCtx, 507, 300, 115, 82, 0.96);
    // Mesa de Reunião, Ping-Pong, Fliperama, Coffee Bar, Sofá e Ringue de Boxe
    desenharRecorteElipseLuz(mCtx, 318, 600, 185, 110, 0.98);
    desenharRecorteElipseLuz(mCtx, 965, 240, 175, 98, 0.98);
    desenharRecorteElipseLuz(mCtx, 1000, 348, 92, 66, 0.94);
    desenharRecorteElipseLuz(mCtx, 735, 134, 96, 70, 0.92);
    desenharRecorteElipseLuz(mCtx, 729, 355, 84, 62, 0.78);
    desenharRecorteElipseLuz(mCtx, 935, 598, 238, 165, 0.99);
    // Quadros e painéis de parede iluminados
    desenharRecorteElipseLuz(mCtx, 114, 42, 105, 48, 0.85);
    desenharRecorteElipseLuz(mCtx, 554, 40, 62, 42, 0.85);
    desenharRecorteElipseLuz(mCtx, 1104, 42, 95, 46, 0.90);
    // Abajures aconchegantes e janela panorâmica no Dormitório
    desenharRecorteElipseLuz(mCtx, 1566, 41, 142, 46, 0.72);
    Object.values(CAMAS_DORMITORIO).forEach((cama) => {
      desenharRecorteElipseLuz(mCtx, cama.x + 80, cama.y + 24, 58, 46, 0.72);
    });
    staticNightMaskPronta = true;
  }
  return staticNightMaskCanvas;
}

function desenharRecorteElipseLuz(mCtx, cx, cy, rx, ry, intensidade = 0.94) {
  mCtx.save();
  mCtx.translate(cx, cy);
  mCtx.scale(rx, ry);
  const g = mCtx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
  g.addColorStop(0, `rgba(0, 0, 0, ${intensidade})`);
  g.addColorStop(0.55, `rgba(0, 0, 0, ${intensidade * 0.65})`);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  mCtx.fillStyle = g;
  mCtx.beginPath();
  mCtx.arc(0, 0, 1, 0, Math.PI * 2);
  mCtx.fill();
  mCtx.restore();
}

function desenharFocoElipseBrilho(cx, cy, rx, ry, corNucleo, corMeio, targetCtx = ctx) {
  targetCtx.save();
  targetCtx.translate(cx, cy);
  targetCtx.scale(rx, ry);
  const g = targetCtx.createRadialGradient(0, 0, 0.04, 0, 0, 1);
  g.addColorStop(0, corNucleo);
  g.addColorStop(0.45, corMeio);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  targetCtx.fillStyle = g;
  targetCtx.beginPath();
  targetCtx.arc(0, 0, 1, 0, Math.PI * 2);
  targetCtx.fill();
  targetCtx.restore();
}

function obterCacheFocosBrilho(fase, bancadasStatus) {
  if (!staticGlowCanvas) {
    staticGlowCanvas = document.createElement('canvas');
    staticGlowCanvas.width = WORLD_WIDTH;
    staticGlowCanvas.height = WORLD_HEIGHT;
  }
  const assinatura = fase === 'anoitecer'
    ? `${fase}|${bancadasStatus.map((b) => (b ? '1' : '0')).join('')}`
    : fase;
  if (staticGlowKey === assinatura) return staticGlowCanvas;

  const gCtx = staticGlowCanvas.getContext('2d');
  gCtx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  if (fase === 'entardecer') {
    const focosEntardecer = [
      { x: 107, y: 150, rx: 90,  ry: 65,  nucleo: 'rgba(254, 240, 138, 0.20)', meio: 'rgba(253, 224, 71, 0.08)' },
      { x: 307, y: 150, rx: 90,  ry: 65,  nucleo: 'rgba(254, 240, 138, 0.20)', meio: 'rgba(253, 224, 71, 0.08)' },
      { x: 507, y: 150, rx: 90,  ry: 65,  nucleo: 'rgba(254, 240, 138, 0.20)', meio: 'rgba(253, 224, 71, 0.08)' },
      { x: 107, y: 298, rx: 90,  ry: 65,  nucleo: 'rgba(254, 240, 138, 0.20)', meio: 'rgba(253, 224, 71, 0.08)' },
      { x: 307, y: 298, rx: 90,  ry: 65,  nucleo: 'rgba(254, 240, 138, 0.20)', meio: 'rgba(253, 224, 71, 0.08)' },
      { x: 507, y: 298, rx: 90,  ry: 65,  nucleo: 'rgba(254, 215, 170, 0.22)', meio: 'rgba(251, 146, 60, 0.09)' },
      { x: 728, y: 132, rx: 80,  ry: 58,  nucleo: 'rgba(253, 186, 116, 0.22)', meio: 'rgba(251, 146, 60, 0.08)' },
      { x: 965, y: 240, rx: 135, ry: 72,  nucleo: 'rgba(224, 242, 254, 0.16)', meio: 'rgba(56, 189, 248, 0.06)' },
      { x: 1000, y: 342, rx: 76, ry: 54,  nucleo: 'rgba(167, 139, 250, 0.24)', meio: 'rgba(56, 189, 248, 0.09)' },
      { x: 318, y: 600, rx: 145, ry: 82,  nucleo: 'rgba(254, 249, 195, 0.18)', meio: 'rgba(254, 240, 138, 0.07)' },
      { x: 935, y: 598, rx: 175, ry: 112, nucleo: 'rgba(224, 242, 254, 0.18)', meio: 'rgba(96, 165, 250, 0.07)' }
    ];
    focosEntardecer.forEach((f) => desenharFocoElipseBrilho(f.x, f.y, f.rx, f.ry, f.nucleo, f.meio, gCtx));
  } else if (fase === 'anoitecer') {
    const bancadasLuz = [
      { x: 52,  y: 124, cor: 'rgba(56, 189, 248, 0.24)',  ativo: bancadasStatus[0] },
      { x: 252, y: 124, cor: 'rgba(52, 211, 153, 0.24)',  ativo: bancadasStatus[1] },
      { x: 452, y: 124, cor: 'rgba(167, 139, 250, 0.24)', ativo: bancadasStatus[2] },
      { x: 52,  y: 272, cor: 'rgba(251, 191, 36, 0.24)',  ativo: bancadasStatus[3] },
      { x: 252, y: 272, cor: 'rgba(244, 114, 182, 0.24)', ativo: bancadasStatus[4] },
      { x: 452, y: 272, cor: 'rgba(251, 146, 60, 0.26)',  ativo: bancadasStatus[5] }
    ];
    bancadasLuz.forEach((b) => {
      desenharFocoElipseBrilho(b.x + 88, b.y + 22, 68, 48, 'rgba(255, 250, 205, 0.44)', 'rgba(253, 224, 71, 0.16)', gCtx);
      desenharFocoElipseBrilho(
        b.x + 54, b.y + 30, 82, 56,
        b.ativo ? 'rgba(224, 242, 254, 0.34)' : 'rgba(224, 242, 254, 0.22)',
        b.cor,
        gCtx
      );
    });

    desenharFocoElipseBrilho(318, 600, 165, 92, 'rgba(255, 252, 225, 0.48)', 'rgba(253, 224, 71, 0.18)', gCtx);
    desenharFocoElipseBrilho(965, 240, 158, 84, 'rgba(240, 249, 255, 0.48)', 'rgba(56, 189, 248, 0.20)', gCtx);
    desenharFocoElipseBrilho(1000, 344, 86, 56, 'rgba(251, 146, 60, 0.34)', 'rgba(56, 189, 248, 0.18)', gCtx);
    desenharFocoElipseBrilho(735, 132, 92, 62, 'rgba(254, 240, 138, 0.38)', 'rgba(251, 191, 36, 0.15)', gCtx);

    const rx = 730;
    const ry = 468;
    const rw = 410;
    const rh = 264;
    const centroArenaX = 935;
    const centroArenaY = 598;
    const postesHolofotes = [
      [rx + 9, ry + 11],
      [rx + rw - 9, ry + 11],
      [rx + 9, ry + rh - 21],
      [rx + rw - 9, ry + rh - 21]
    ];
    postesHolofotes.forEach(([hx, hy]) => {
      const beamGrad = gCtx.createLinearGradient(hx, hy, centroArenaX, centroArenaY);
      beamGrad.addColorStop(0, 'rgba(240, 249, 255, 0.30)');
      beamGrad.addColorStop(0.55, 'rgba(147, 197, 253, 0.14)');
      beamGrad.addColorStop(1, 'rgba(96, 165, 250, 0.02)');
      gCtx.fillStyle = beamGrad;
      gCtx.beginPath();
      gCtx.moveTo(hx, hy);
      gCtx.lineTo(centroArenaX - 64, centroArenaY - 36);
      gCtx.lineTo(centroArenaX + 64, centroArenaY + 36);
      gCtx.closePath();
      gCtx.fill();

      desenharFocoElipseBrilho(hx, hy, 20, 20, 'rgba(255, 255, 255, 0.65)', 'rgba(147, 197, 253, 0.25)', gCtx);
    });

    desenharFocoElipseBrilho(centroArenaX, centroArenaY, 198, 126, 'rgba(248, 250, 252, 0.52)', 'rgba(96, 165, 250, 0.26)', gCtx);
    desenharFocoElipseBrilho(114, 42, 95, 36, 'rgba(254, 249, 195, 0.22)', 'rgba(254, 240, 138, 0.08)', gCtx);
    desenharFocoElipseBrilho(554, 40, 48, 34, 'rgba(224, 242, 254, 0.24)', 'rgba(56, 189, 248, 0.08)', gCtx);
    desenharFocoElipseBrilho(1104, 42, 85, 36, 'rgba(52, 211, 153, 0.24)', 'rgba(16, 185, 129, 0.09)', gCtx);
    Object.values(CAMAS_DORMITORIO).forEach((cama) => {
      desenharFocoElipseBrilho(cama.x + 80, cama.y + 24, 44, 34, 'rgba(254, 243, 199, 0.26)', 'rgba(251, 191, 36, 0.09)', gCtx);
    });
  }

  staticGlowKey = assinatura;
  return staticGlowCanvas;
}

function desenharAtmosferaCicloDiaNoite(camX = 0, camY = 0, effViewW = VIEWPORT_WIDTH, effViewH = VIEWPORT_HEIGHT) {
  const fase = obterFaseDiaAtual();
  if (fase === 'dia') return;

  const sx = Math.max(0, Math.round(camX));
  const sy = Math.max(0, Math.round(camY));
  const sw = Math.max(0, Math.min(WORLD_WIDTH - sx, Math.ceil(effViewW - Math.max(0, -camX))));
  const sh = Math.max(0, Math.min(WORLD_HEIGHT - sy, Math.ceil(effViewH - Math.max(0, -camY))));
  if (sw <= 0 || sh <= 0) return;

  ctx.save();
  if (fase === 'amanhecer') {
    ctx.fillStyle = 'rgba(251, 146, 60, 0.075)';
    ctx.fillRect(sx, sy, sw, sh);
  } else if (fase === 'entardecer') {
    ctx.fillStyle = 'rgba(217, 119, 6, 0.14)';
    ctx.fillRect(sx, sy, sw, sh);

    ctx.globalCompositeOperation = 'screen';
    const glowCache = obterCacheFocosBrilho('entardecer', []);
    ctx.drawImage(glowCache, sx, sy, sw, sh, sx, sy, sw, sh);
    if (intensidadeHoloIA > 0.02) {
      desenharFocoElipseBrilho(
        PROJETOR_IA_POS.x, PROJETOR_IA_POS.y - 26, 72, 58,
        `rgba(103, 232, 249, ${(0.24 * intensidadeHoloIA).toFixed(3)})`,
        `rgba(34, 211, 238, ${(0.09 * intensidadeHoloIA).toFixed(3)})`
      );
    }
  } else if (fase === 'anoitecer') {
    const maskBase = obterMascaraNoturnaEstatica();
    if (intensidadeHoloIA > 0.02) {
      const mCtx = obterMascaraIluminacao();
      mCtx.globalCompositeOperation = 'source-over';
      mCtx.clearRect(sx, sy, sw, sh);
      mCtx.drawImage(maskBase, sx, sy, sw, sh, sx, sy, sw, sh);
      mCtx.globalCompositeOperation = 'destination-out';
      desenharRecorteElipseLuz(
        mCtx,
        PROJETOR_IA_POS.x,
        PROJETOR_IA_POS.y - 26,
        36 + 68 * intensidadeHoloIA,
        30 + 56 * intensidadeHoloIA,
        0.96
      );
      ctx.drawImage(lightMaskCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
    } else {
      ctx.drawImage(maskBase, sx, sy, sw, sh, sx, sy, sw, sh);
    }

    ctx.globalCompositeOperation = 'screen';
    const bancadasStatus = [
      bancadaAtivaPorAgente('AGT-001'),
      bancadaAtivaPorAgente('AGT-002'),
      bancadaAtivaPorAgente('AGT-003'),
      bancadaAtivaPorAgente('AGT-004'),
      bancadaAtivaPorAgente('AGT-005'),
      bancadaAtivaPorAgente('AGT-007')
    ];
    const glowCache = obterCacheFocosBrilho('anoitecer', bancadasStatus);
    ctx.drawImage(glowCache, sx, sy, sw, sh, sx, sy, sw, sh);

    if (intensidadeHoloIA > 0.02) {
      desenharFocoElipseBrilho(
        PROJETOR_IA_POS.x,
        PROJETOR_IA_POS.y - 28,
        96,
        78,
        `rgba(165, 243, 252, ${(0.42 * intensidadeHoloIA).toFixed(3)})`,
        `rgba(34, 211, 238, ${(0.20 * intensidadeHoloIA).toFixed(3)})`
      );
    }
  }
  ctx.restore();
}

function desenharDivisoriasEPortas25D() {
  // Divisória Vertical Central (x = 636..644) com 2 portas abertas amplas:
  // Porta 1 (Engenharia <-> Lounge): y = 205..285
  // Porta 2 (Reunião <-> Arena Boxe): y = 555..635
  const segmentosVert = [
    [84, 205],
    [285, 555],
    [635, 760]
  ];
  segmentosVert.forEach(([y1, y2]) => {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
    ctx.fillRect(644, y1, 6, y2 - y1);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(636, y1, 8, y2 - y1);
    ctx.fillStyle = '#0047BB';
    ctx.fillRect(638, y1, 4, y2 - y1);
  });

  // Divisória Horizontal (y = 426..434) com 2 portas abertas amplas:
  // Porta 3 (Engenharia <-> Reunião): x = 280..360
  // Porta 4 (Lounge <-> Arena Boxe): x = 710..790
  const segmentosHoriz = [
    [0, 280],
    [360, 710],
    [790, 1200]
  ];
  segmentosHoriz.forEach(([x1, x2]) => {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
    ctx.fillRect(x1, 434, x2 - x1, 6);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(x1, 426, x2 - x1, 8);
    ctx.fillStyle = '#0047BB';
    ctx.fillRect(x1, 428, x2 - x1, 4);
  });

  // Tapetes de Passagem GBA nas 5 Portas (incluindo passagem Lounge <-> Dormitório)
  const tapetesPortas = [
    { x: 624,  y: 215, w: 32, h: 60 }, // Porta Eng <-> Lounge
    { x: 624,  y: 565, w: 32, h: 60 }, // Porta Reunião <-> Boxe
    { x: 290,  y: 414, w: 60, h: 32 }, // Porta Eng <-> Reunião
    { x: 720,  y: 414, w: 60, h: 32 }, // Porta Lounge <-> Boxe
    { x: 1184, y: 220, w: 32, h: 60 }  // Porta Lounge <-> Dormitório
  ];
  tapetesPortas.forEach(t => {
    ctx.fillStyle = '#DBEAFE';
    ctx.fillRect(t.x, t.y, t.w, t.h);
    ctx.strokeStyle = '#3B82F6';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(t.x, t.y, t.w, t.h);
  });

  // Divisória Vertical Direita (x = 1196..1204) separando Área Principal <-> Dormitório
  // Porta ampla entre Lounge e Dormitório em y = 212..288
  const segmentosDormitorio = [
    [84, 212],
    [288, WORLD_HEIGHT]
  ];
  segmentosDormitorio.forEach(([y1, y2]) => {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
    ctx.fillRect(1204, y1, 6, y2 - y1);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(1196, y1, 8, y2 - y1);
    ctx.fillStyle = '#475569';
    ctx.fillRect(1198, y1, 4, y2 - y1);
  });
}

function desenharMicroAcessorioCriadoMudo(cx, cy, tipo) {
  if (tipo === 'celular') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(cx + 2, cy + 2, 8, 11);
    ctx.fillStyle = '#67E8F9';
    ctx.fillRect(cx + 3, cy + 3, 6, 8);
  } else if (tipo === 'prancheta') {
    ctx.fillStyle = '#451A03';
    ctx.fillRect(cx + 1, cy + 2, 10, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx + 2, cy + 4, 8, 9);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(cx + 4, cy + 1, 4, 2);
  } else if (tipo === 'oculos_lupa') {
    // Lentes claras preenchidas + aro esmeralda brilhante para alto contraste sobre o tampo
    ctx.fillStyle = '#E0F2FE';
    ctx.fillRect(cx + 1, cy + 5, 5, 4);
    ctx.fillRect(cx + 8, cy + 5, 5, 4);
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx + 1, cy + 5, 5, 4);
    ctx.strokeRect(cx + 8, cy + 5, 5, 4);
    ctx.beginPath();
    ctx.moveTo(cx + 6, cy + 7);
    ctx.lineTo(cx + 8, cy + 7);
    ctx.stroke();
  } else if (tipo === 'paleta') {
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(cx + 1, cy + 3, 12, 9);
    ctx.fillStyle = '#EC4899';
    ctx.fillRect(cx + 3, cy + 5, 2, 2);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(cx + 7, cy + 5, 2, 2);
    ctx.fillStyle = '#A855F7';
    ctx.fillRect(cx + 5, cy + 8, 2, 2);
  } else if (tipo === 'livro_xicara') {
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(cx + 1, cy + 3, 8, 10);
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(cx + 2, cy + 4, 6, 8);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx + 10, cy + 7, 4, 5);
  } else if (tipo === 'fone_notebook') {
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(cx + 1, cy + 5, 11, 8);
    ctx.fillStyle = '#7DD3FC';
    ctx.fillRect(cx + 2, cy + 6, 9, 5);
    // Arco claro do fone apoiado sobre o notebook
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx + 6.5, cy + 5, 4, Math.PI, 0);
    ctx.stroke();
  } else if (tipo === 'bussola_lupa') {
    // Bússola tática dourada/coral + mini lupa Git no criado-mudo do Dante Scout
    ctx.fillStyle = '#EA580C';
    ctx.beginPath();
    ctx.arc(cx + 4.5, cy + 7.5, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.arc(cx + 4.5, cy + 7.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
    // Agulha da bússola
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(cx + 4, cy + 5.5, 1.2, 2.2);
    // Mini lupa Git ao lado
    ctx.fillStyle = '#BAE6FD';
    ctx.beginPath();
    ctx.arc(cx + 11, cy + 6, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FB923C';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.strokeStyle = '#78350F';
    ctx.beginPath();
    ctx.moveTo(cx + 12.6, cy + 7.8);
    ctx.lineTo(cx + 14.5, cy + 10.5);
    ctx.stroke();
  }
}

function desenharDormitorioGBA() {
  // Quadro de regras de descanso posicionado sem sobrepor a cama/criado-mudo da Sofia
  ctx.save();
  ctx.fillStyle = '#334155';
  ctx.fillRect(1656, 120, 92, 68);
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(1660, 124, 84, 60);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 8px "JetBrains Mono", monospace';
  ctx.fillText('HORAS DE SONO', 1702, 138);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = '7px "JetBrains Mono", monospace';
  ctx.fillText('Silêncio 22h-06h', 1666, 152);
  ctx.fillText('Mín. 6h / ciclo', 1666, 164);
  ctx.fillText('Acorda ao agir', 1666, 176);
  ctx.restore();

  // Plantas relaxantes livres de colisão nos cantos direitos do dormitório
  desenharPlantaGBA(1714, 206);
  desenharPlantaGBA(1714, 692);

  // 6 camas individuais com cor oficial, criado-mudo, abajur e micro-acessório da persona
  for (const cama of Object.values(CAMAS_DORMITORIO)) {
    const x = cama.x;
    const y = cama.y;
    const w = cama.w;
    const h = cama.h;

    // Sombra projetada
    ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.fillRect(x + 3, y + 6, w + 4, h - 2);

    // Moldura de madeira da cama + cabeceira com detalhe na cor do colaborador
    ctx.fillStyle = '#78350F';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#92400E';
    ctx.fillRect(x + 2, y + 2, w - 4, 14);
    ctx.fillStyle = cama.cor;
    ctx.fillRect(x + 6, y + 5, w - 12, 6);

    // Lençol claro + cobertor colorido dobrado
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(x + 4, y + 16, w - 8, 22);
    // Travesseiro fofo
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(x + 12, y + 19, w - 24, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + 13, y + 20, w - 26, 11);

    // Cobertor oficial da persona
    ctx.fillStyle = cama.cor;
    ctx.fillRect(x + 4, y + 36, w - 8, h - 42);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(x + 4, y + 36, w - 8, 6);
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);

    // Etiqueta de identificação no pé da cama
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(x + 8, y + h - 13, w - 16, 11);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 7.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(cama.nomeCurto.toUpperCase(), x + w / 2, y + h - 5);
    ctx.textAlign = 'left';

    // Criado-mudo lateral alinhado com o obstáculo (30x36) + tampo limpo para abajur e micro-acessório
    const cmX = cama.criadoX;
    const cmY = cama.criadoY;
    const cmW = cama.criadoW;
    const cmH = cama.criadoH;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.fillRect(cmX + 2, cmY + 3, cmW, cmH);
    ctx.fillStyle = '#78350F';
    ctx.fillRect(cmX, cmY, cmW, cmH);
    ctx.fillStyle = '#B45309';
    ctx.fillRect(cmX + 2, cmY + 2, cmW - 4, 20);
    // Gaveta inferior destacada
    ctx.fillStyle = '#92400E';
    ctx.fillRect(cmX + 3, cmY + 24, cmW - 6, 9);
    ctx.fillStyle = '#FDE68A';
    ctx.fillRect(cmX + cmW / 2 - 2, cmY + 28, 4, 2);
    ctx.strokeStyle = '#451A03';
    ctx.lineWidth = 1;
    ctx.strokeRect(cmX, cmY, cmW, cmH);

    // Abajur no canto superior direito do criado-mudo
    ctx.fillStyle = '#FDE68A';
    ctx.fillRect(cmX + 17, cmY - 2, 10, 7);
    ctx.fillStyle = '#78350F';
    ctx.fillRect(cmX + 21, cmY + 5, 2, 4);

    // Micro-acessório posicionado integralmente sobre o tampo claro do criado-mudo
    desenharMicroAcessorioCriadoMudo(cmX + 2, cmY + 6, cama.acessorio);
  }
}

function desenharPlantaGBA(x, y) {
  // Sombra elíptica projetada
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.beginPath();
  ctx.ellipse(x + 12, y + 33, 14, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Vaso cerâmico cilindrado 2.5D com terra vegetal e anel Gruppe
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(x + 3, y + 18, 18, 15);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x + 5, y + 18, 10, 15);
  // Terra escura no topo do vaso
  ctx.fillStyle = '#451A03';
  ctx.fillRect(x + 3, y + 16, 18, 3);
  // Borda superior cerâmica azul
  ctx.fillStyle = '#0047BB';
  ctx.fillRect(x + 1, y + 15, 22, 4);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(x + 3, y + 16, 8, 1.5);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 3, y + 18, 18, 15);

  // Caule lenhoso
  ctx.fillStyle = '#78350F';
  ctx.fillRect(x + 10, y + 10, 4, 6);

  // Folhagem tropical em camadas (Monstera / Ficus Lyrata 4 tons)
  ctx.fillStyle = '#14532D';
  ctx.fillRect(x - 3, y + 4, 30, 11);
  ctx.fillStyle = '#15803D';
  ctx.fillRect(x - 1, y + 1, 26, 12);
  ctx.fillStyle = '#22C55E';
  ctx.fillRect(x + 2, y - 2, 20, 11);
  ctx.fillStyle = '#86EFAC';
  ctx.fillRect(x + 5, y, 7, 4);
  ctx.fillRect(x + 14, y + 2, 5, 3);
}

function desenharBebedouroGBA(x, y) {
  // Sombra
  ctx.fillStyle = 'rgba(15, 23, 42, 0.15)';
  ctx.fillRect(x - 2, y + 28, 24, 6);

  // Corpo metálico branco/prata do purificador de água
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(x, y + 12, 20, 20);
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(x + 15, y + 12, 5, 20);
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y + 12, 20, 20);

  // Nicho dispensador com torneirinhas (azul/vermelha)
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(x + 4, y + 16, 12, 7);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(x + 6, y + 17, 2, 3);
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(x + 12, y + 17, 2, 3);

  // Galão translúcido azul-ciano no topo com bolha de ar animada
  ctx.fillStyle = 'rgba(56, 189, 248, 0.75)';
  ctx.fillRect(x + 3, y, 14, 12);
  ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
  ctx.fillRect(x + 5, y + 2, 4, 8);
  ctx.strokeStyle = '#0284C7';
  ctx.strokeRect(x + 3, y, 14, 12);
  if (Math.floor(globalTick / 25) % 3 === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + 9, y + 4 + (globalTick % 6), 2, 2);
  }
}

function desenharMesaTrabalhoGBA(x, y, titulo, corDestaque, ativo, opcoes = {}) {
  const emitirParticulas = opcoes?.emitirParticulas !== false;
  // Sombra projetada da estação completa
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.fillRect(x - 6, y + 10, 122, 54);

  // Cadeira Gamer/Ergonômica Executiva (encosto alto, apoio de braços e rodízios)
  const chairX = x + 36;
  const chairY = y + 52;
  // Base estrelada e rodízios
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(chairX + 4, chairY + 20, 4, 4);
  ctx.fillRect(chairX + 17, chairY + 21, 4, 4);
  ctx.fillRect(chairX + 30, chairY + 20, 4, 4);
  // Apoios de braço laterais
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(chairX - 3, chairY + 4, 4, 14);
  ctx.fillRect(chairX + 37, chairY + 4, 4, 14);
  // Assento estofado e encosto anatômico com faixa da cor do agente
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(chairX, chairY, 38, 21);
  ctx.fillStyle = '#334155';
  ctx.fillRect(chairX + 3, chairY + 2, 32, 14);
  ctx.fillStyle = corDestaque;
  ctx.fillRect(chairX + 6, chairY + 15, 26, 4);
  ctx.strokeStyle = corDestaque;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(chairX, chairY, 38, 21);

  // Gaveteiro lateral embutido sob a bancada (lado esquerdo)
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(x + 3, y + 48, 26, 12);
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 3, y + 48, 26, 12);
  ctx.fillStyle = '#475569';
  ctx.fillRect(x + 12, y + 51, 8, 2);
  ctx.fillRect(x + 12, y + 56, 8, 2);

  // Tampo da Bancada em Madeira Clara / Carvalho Nórdico com chanfro frontal 2.5D
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(x, y, 110, 50);
  // Veios sutis da superfície da bancada
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(x + 4, y + 6, 102, 2);
  ctx.fillRect(x + 12, y + 18, 86, 2);
  // Borda frontal chanfrada 3D
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(x, y + 41, 110, 9);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, 110, 50);

  // Faixa luminosa frontal de status da estação
  ctx.fillStyle = corDestaque;
  ctx.fillRect(x + 2, y + 43, 106, 5);
  if (ativo) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + 4, y + 44, 30, 1.5);
  }

  // Gabinete Workstation High-End (canto superior esquerdo da mesa) com lateral em vidro e cooler RGB
  const pcX = x + 3;
  const pcY = y + 3;
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(pcX, pcY, 12, 24);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  ctx.strokeRect(pcX, pcY, 12, 24);
  // Janela acrílica com placa-mãe e cooler pulsante
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(pcX + 2, pcY + 3, 8, 14);
  const rgbColor = ativo
    ? ((Math.floor(globalTick / 10) % 2 === 0) ? '#38BDF8' : corDestaque)
    : '#475569';
  ctx.fillStyle = rgbColor;
  ctx.fillRect(pcX + 4, pcY + 6, 4, 4);
  // LED Power
  ctx.fillStyle = ativo ? '#22C55E' : '#F59E0B';
  ctx.fillRect(pcX + 5, pcY + 20, 2, 2);

  // Suporte articulado duplo e Dois Monitores Ultrawide Finos (Dual Screen Setup)
  ctx.fillStyle = '#334155';
  ctx.fillRect(x + 32, y + 26, 46, 3);
  ctx.fillRect(x + 52, y + 23, 6, 5);

  const m1x = x + 17;
  const m2x = x + 57;
  [m1x, m2x].forEach((mx, idx) => {
    // Moldura ultrafina do monitor
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(mx, y + 4, 38, 22);
    ctx.fillStyle = ativo ? '#090D16' : '#1E293B';
    ctx.fillRect(mx + 2, y + 6, 34, 17);

    // Barra lateral (File Tree da IDE)
    ctx.fillStyle = ativo ? '#1E293B' : '#334155';
    ctx.fillRect(mx + 2, y + 6, 6, 17);

    if (ativo) {
      // Syntax Highlighting colorido de código (Azul, Verde, Amarelo, Rosa)
      const coresCodigo = [corDestaque, '#38BDF8', '#FBBF24', '#A78BFA', '#34D399'];
      const lines = (Math.floor(globalTick / 10) + idx) % 4 + 2;
      for (let l = 0; l < lines; l++) {
        ctx.fillStyle = coresCodigo[(l + idx) % coresCodigo.length];
        const indent = (l % 2) * 3;
        const wLine = 10 + ((l * 7 + idx * 5) % 14);
        ctx.fillRect(mx + 10 + indent, y + 8 + l * 3, wLine, 2);
      }
    } else {
      // Protetor de tela / Wallpaper suave em standby
      ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.fillRect(mx + 12, y + 11, 16, 6);
    }
    // LED indicador no bezel inferior
    ctx.fillStyle = ativo ? '#22C55E' : '#64748B';
    ctx.fillRect(mx + 33, y + 24, 2, 1.5);
  });

  // Luminária Articulada de Arquitetura (canto superior direito)
  const faseAtualMesa = obterFaseDiaAtual();
  const luminariaAcesa = ativo || faseAtualMesa === 'entardecer' || faseAtualMesa === 'anoitecer';
  ctx.fillStyle = '#334155';
  ctx.fillRect(x + 98, y + 4, 6, 4);
  ctx.fillRect(x + 100, y + 8, 2, 10);
  ctx.fillStyle = luminariaAcesa ? '#FEF08A' : '#94A3B8';
  ctx.fillRect(x + 95, y + 3, 8, 2);
  if (faseAtualMesa === 'anoitecer') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + 97, y + 3, 4, 2);
  }

  // Deskmat Estendido Dark + Teclado Mecânico 75% com Keycaps Coloridas + Mouse Sem Fio
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(x + 26, y + 29, 58, 11);
  // Teclado Mecânico
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(x + 30, y + 31, 34, 7);
  ctx.fillStyle = '#475569';
  ctx.fillRect(x + 32, y + 32, 28, 2);
  ctx.fillRect(x + 32, y + 35, 20, 2);
  // Tecla ESC e Enter destacadas
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(x + 31, y + 32, 2, 2);
  ctx.fillStyle = corDestaque;
  ctx.fillRect(x + 59, y + 34, 3, 3);
  // Mouse ergonômico
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(x + 71, y + 32, 6, 7);
  ctx.fillStyle = corDestaque;
  ctx.fillRect(x + 73, y + 33, 2, 2);

  // Bloco de Post-its escalonado no canto esquerdo
  ctx.fillStyle = '#FEF08A';
  ctx.fillRect(x + 6, y + 30, 9, 8);
  ctx.fillStyle = '#FDBA74';
  ctx.fillRect(x + 12, y + 32, 8, 7);

  // Mini Suculenta + Caneca Térmica na direita da bancada
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x + 87, y + 31, 7, 7);
  ctx.fillStyle = '#22C55E';
  ctx.fillRect(x + 88, y + 28, 5, 4);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x + 97, y + 30, 8, 9);
  ctx.fillStyle = corDestaque;
  ctx.fillRect(x + 98, y + 33, 6, 4);
  ctx.fillStyle = '#78350F';
  ctx.fillRect(x + 98, y + 31, 6, 2);

  // Partículas de código subindo quando ativo
  if (emitirParticulas && ativo && globalTick % 28 === 0) {
    const simbolos = ['</>', '{ }', '✓', 'IPC', 'TS'];
    const sym = simbolos[Math.floor(Math.random() * simbolos.length)];
    adicionarParticula(x + 55 + (Math.random() * 30 - 15), y + 6, 0, -0.55, 'texto', corDestaque, sym, 45);
  }
}

function desenharMesaTrabalhoAtivaOverlayGBA(x, y, corDestaque) {
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x + 4, y + 44, 30, 1.5);

  const pcX = x + 3;
  const pcY = y + 3;
  ctx.fillStyle = (Math.floor(globalTick / 10) % 2 === 0) ? '#38BDF8' : corDestaque;
  ctx.fillRect(pcX + 4, pcY + 6, 4, 4);
  ctx.fillStyle = '#22C55E';
  ctx.fillRect(pcX + 5, pcY + 20, 2, 2);

  const coresCodigo = [corDestaque, '#38BDF8', '#FBBF24', '#A78BFA', '#34D399'];
  [x + 17, x + 57].forEach((mx, idx) => {
    ctx.fillStyle = '#090D16';
    ctx.fillRect(mx + 2, y + 6, 34, 17);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(mx + 2, y + 6, 6, 17);
    const lines = (Math.floor(globalTick / 10) + idx) % 4 + 2;
    for (let l = 0; l < lines; l++) {
      ctx.fillStyle = coresCodigo[(l + idx) % coresCodigo.length];
      const indent = (l % 2) * 3;
      const wLine = 10 + ((l * 7 + idx * 5) % 14);
      ctx.fillRect(mx + 10 + indent, y + 8 + l * 3, wLine, 2);
    }
    ctx.fillStyle = '#22C55E';
    ctx.fillRect(mx + 33, y + 24, 2, 1.5);
  });

  // Luminária acesa quando ativo durante o dia
  ctx.fillStyle = '#FEF08A';
  ctx.fillRect(x + 95, y + 3, 8, 2);
}

function desenharSalaReuniaoGBA() {
  const rx = 56;
  const ry = 468;
  const rw = 524;
  const rh = 264;

  // Tapete Executivo Azul Royal Gruppe com textura geométrica sutil e borda dupla
  ctx.fillStyle = '#DBEAFE';
  ctx.fillRect(rx, ry, rw, rh);
  ctx.fillStyle = '#EFF6FF';
  ctx.fillRect(rx + 8, ry + 8, rw - 16, rh - 16);
  // Moldura interna decorativa do tapete
  ctx.strokeStyle = 'rgba(59, 130, 246, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 18, ry + 18, rw - 36, rh - 36);
  ctx.strokeStyle = '#0047BB';
  ctx.lineWidth = 3;
  ctx.strokeRect(rx, ry, rw, rh);
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(rx + 6, ry + 6, rw - 12, rh - 12);

  // Smart Board 85" Interativa na parede da sala (y: 436) com Gráfico Burndown e Fluxo
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(180, 434, 276, 30);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(183, 437, 270, 24);
  ctx.strokeStyle = '#0047BB';
  ctx.lineWidth = 2;
  ctx.strokeRect(180, 434, 276, 30);

  // Mini gráfico de barras no canto esquerdo da Smart Board
  ctx.fillStyle = '#3B82F6';
  ctx.fillRect(190, 450, 4, 8);
  ctx.fillStyle = '#10B981';
  ctx.fillRect(196, 446, 4, 12);
  ctx.fillStyle = '#0047BB';
  ctx.fillRect(202, 442, 4, 16);

  ctx.fillStyle = '#0047BB';
  ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('💎 SPRINT HANDOFF · ESPECIFICAÇÃO & TESTES', 322, 448);
  ctx.fillStyle = '#16A34A';
  ctx.fillRect(222, 453, 92, 4);
  ctx.fillStyle = '#2563EB';
  ctx.fillRect(322, 453, 114, 4);

  // Flipchart em Cavalete no canto superior esquerdo da Sala de Reunião
  ctx.fillStyle = '#475569';
  ctx.fillRect(80, 492, 3, 28);
  ctx.fillRect(101, 492, 3, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(76, 484, 32, 24);
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(76, 484, 32, 24);
  ctx.fillStyle = '#0047BB';
  ctx.fillRect(78, 486, 28, 4);
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(81, 494, 14, 2);
  ctx.fillStyle = '#10B981';
  ctx.fillRect(81, 499, 20, 2);

  const cx = 318;
  const cy = 600;

  // Poltronas Executivas Estofadas ao redor da mesa oval ampla (7 lugares — AGT-001 a AGT-007)
  const cadeiras = [
    [cx - 130, cy],      // Cabeceira Esquerda (Alex: 188, 600)
    [cx + 130, cy],      // Cabeceira Direita (Sofia: 448, 600)
    [cx - 70,  cy - 64], // Topo Esquerda (Helena: 248, 536)
    [cx,       cy - 70], // Topo Centro (Dante: 318, 530)
    [cx + 70,  cy - 64], // Topo Direita (Marcus: 388, 536)
    [cx - 53,  cy + 64], // Base Esquerda (Maya: 265, 664)
    [cx + 53,  cy + 64]  // Base Direita (Nora: 371, 664)
  ];
  cadeiras.forEach(([kx, ky]) => {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.15)';
    ctx.fillRect(kx - 14, ky - 10, 28, 28);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(kx - 14, ky - 14, 28, 26);
    ctx.fillStyle = '#334155';
    ctx.fillRect(kx - 11, ky - 11, 22, 20);
    ctx.strokeStyle = '#3B82F6';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(kx - 14, ky - 14, 28, 26);
  });

  // Base pedestal dupla sob a mesa oval
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(cx - 58, cy + 34, 22, 14);
  ctx.fillRect(cx + 36, cy + 34, 22, 14);

  // Sombra projetada da Mesa Oval Executiva
  ctx.fillStyle = 'rgba(0, 71, 187, 0.16)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 9, 114, 50, 0, 0, Math.PI * 2);
  ctx.fill();

  // Borda chanfrada 3D inferior da Mesa Oval
  ctx.fillStyle = '#1E3A8A';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 5, 110, 46, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tampo da Mesa Oval Branca/Azul Executiva Gruppe
  ctx.fillStyle = '#0047BB';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 108, 44, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 99, 37, 0, 0, Math.PI * 2);
  ctx.fill();

  // Anel interno sutil e Diamante Gruppe gravado ao centro
  ctx.strokeStyle = '#DBEAFE';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 76, 26, 0, 0, Math.PI * 2);
  ctx.stroke();

  desenharDiamanteGruppeNoPiso(cx, cy, 18, 0.35);

  // Hub Central de Áudio/Conferência (Speakerphone com LED verde)
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#22C55E';
  ctx.fillRect(cx - 1, cy - 1, 2, 2);

  // Laptop aberto do Alex (Cabeceira Esquerda)
  ctx.fillStyle = '#334155';
  ctx.fillRect(cx - 82, cy - 9, 16, 14);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(cx - 80, cy - 7, 6, 10);
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(cx - 73, cy - 7, 6, 10);

  // Laptop aberto da Sofia (Cabeceira Direita)
  ctx.fillStyle = '#334155';
  ctx.fillRect(cx + 66, cy - 9, 16, 14);
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(cx + 68, cy - 7, 6, 10);
  ctx.fillStyle = '#34D399';
  ctx.fillRect(cx + 75, cy - 7, 6, 10);

  // Pastas e Tablets dos demais lugares (Helena, Marcus, Maya e Nora)
  ctx.fillStyle = '#EDE9FE';
  ctx.fillRect(cx - 56, cy - 30, 15, 10);
  ctx.fillStyle = '#7C3AED';
  ctx.fillRect(cx - 54, cy - 28, 11, 3);

  ctx.fillStyle = '#FEF3C7';
  ctx.fillRect(cx + 41, cy - 30, 15, 10);
  ctx.fillStyle = '#D97706';
  ctx.fillRect(cx + 43, cy - 28, 11, 3);

  ctx.fillStyle = '#FCE7F3';
  ctx.fillRect(cx - 56, cy + 20, 15, 10);
  ctx.fillStyle = '#DB2777';
  ctx.fillRect(cx - 54, cy + 22, 11, 3);

  // Dock e Tablet Holo-Liaison da Nora Nexus (6º assento — inferior direito)
  ctx.fillStyle = '#ECFEFF';
  ctx.fillRect(cx + 41, cy + 20, 16, 10);
  ctx.fillStyle = '#0891B2';
  ctx.fillRect(cx + 43, cy + 22, 12, 6);
  ctx.fillStyle = '#67E8F9';
  ctx.fillRect(cx + 45, cy + 23, 8, 2);

  // ── Projeção de Holograma 3D do Usuário no Centro da Mesa (Nora Nexus) ──
  const noraColab = estadoAtual.colaboradores?.['AGT-006'];
  const algumEmHolograma = Object.values(estadoAtual.colaboradores || {}).some(c => c && c.status === 'holograma');
  const hologramaAtivo = algumEmHolograma || (noraColab && noraColab.local === 'mesa_reuniao' && noraColab.status === 'reuniao');

  if (hologramaAtivo) {
    const pulse = (Math.sin(globalTick * 0.12) + 1) * 0.5;
    const floatY = Math.sin(globalTick * 0.08) * 3;

    ctx.save();
    // 1. Emissor central ativo (brilho ciano neon)
    ctx.fillStyle = '#22D3EE';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 18 + pulse * 4, 9 + pulse * 2, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Feixe cônico translúcido subindo do projetor
    const beamGrad = ctx.createLinearGradient(cx, cy, cx, cy - 58);
    beamGrad.addColorStop(0, 'rgba(34, 211, 238, 0.48)');
    beamGrad.addColorStop(0.6, 'rgba(6, 182, 212, 0.22)');
    beamGrad.addColorStop(1, 'rgba(34, 211, 238, 0.02)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy);
    ctx.lineTo(cx - 34, cy - 56);
    ctx.lineTo(cx + 34, cy - 56);
    ctx.lineTo(cx + 12, cy);
    ctx.closePath();
    ctx.fill();

    // 3. Anéis de varredura holográfica (scanlines 3D)
    ctx.strokeStyle = `rgba(103, 232, 249, ${0.45 + pulse * 0.35})`;
    ctx.lineWidth = 1.2;
    for (let r = 0; r < 3; r++) {
      const ry = cy - 12 - ((globalTick * 0.6 + r * 14) % 42);
      const rw = 14 + ((cy - ry) * 0.35);
      ctx.beginPath();
      ctx.ellipse(cx, ry, rw, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 4. Avatar Holográfico 3D do Usuário flutuando no centro
    const hx = Math.round(cx);
    const hy = Math.round(cy - 32 + floatY);

    // Aura externa do avatar
    ctx.fillStyle = `rgba(34, 211, 238, ${0.22 + pulse * 0.18})`;
    ctx.beginPath();
    ctx.arc(hx, hy - 4, 18, 0, Math.PI * 2);
    ctx.fill();

    // Busto/ombros holográficos em pixel art
    ctx.fillStyle = 'rgba(6, 182, 212, 0.78)';
    ctx.fillRect(hx - 11, hy + 2, 22, 10);
    ctx.fillStyle = '#67E8F9';
    ctx.fillRect(hx - 9, hy + 3, 18, 2);
    ctx.fillRect(hx - 3, hy + 5, 6, 5);

    // Cabeça holográfica + visor
    ctx.fillStyle = '#22D3EE';
    ctx.fillRect(hx - 7, hy - 11, 14, 12);
    ctx.fillStyle = '#ECFEFF';
    ctx.fillRect(hx - 5, hy - 9, 10, 8);
    // Olhos digitais ciano escuro
    ctx.fillStyle = '#083344';
    ctx.fillRect(hx - 3, hy - 6, 2, 2);
    ctx.fillRect(hx + 1, hy - 6, 2, 2);

    // Ondas de áudio / telepresença ao redor do holograma
    ctx.fillStyle = '#A5F3FC';
    for (let b = -2; b <= 2; b++) {
      const barH = 3 + Math.abs(Math.sin(globalTick * 0.22 + b * 1.1)) * 6;
      ctx.fillRect(hx + b * 5 - 1, hy + 15 - barH, 2, barH);
    }

    // 5. Badge flutuante "HOLO-CALL: VOCÊ"
    const tagText = '📡 HOLO-CALL: VOCÊ';
    ctx.font = 'bold 9px "Courier New", monospace';
    const tw = ctx.measureText(tagText).width + 12;
    const tx = Math.round(hx - tw / 2);
    const ty = hy - 28;
    ctx.fillStyle = 'rgba(8, 51, 68, 0.88)';
    ctx.fillRect(tx, ty, tw, 13);
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 1;
    ctx.strokeRect(tx, ty, tw, 13);
    ctx.fillStyle = '#67E8F9';
    ctx.textAlign = 'center';
    ctx.fillText(tagText, hx, ty + 9.5);
    ctx.textAlign = 'left';

    ctx.restore();
  }
}

function desenharBaseProjetorIAAoPiso() {
  const { x: px, y: py } = PROJETOR_IA_POS;
  const ativo = intensidadeHoloIA > 0.02;

  ctx.save();
  // Sombra de contato no piso
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.beginPath();
  ctx.ellipse(px, py + 7, 20, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Corpo externo chanfrado 2.5D estilo Devon Corp
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.ellipse(px, py + 4, 18, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tampo superior metálico
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.ellipse(px, py, 17, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ativo ? '#38BDF8' : '#64748B';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Anel interno da lente emissora
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.ellipse(px, py - 0.5, 11.5, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();

  if (ativo) {
    const pulsoLente = 0.72 + Math.sin(globalTick * 0.22) * 0.24;
    ctx.fillStyle = `rgba(34, 211, 238, ${(pulsoLente * intensidadeHoloIA).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(px, py - 0.5, 9.5, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(224, 242, 254, ${(0.9 * intensidadeHoloIA).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(px, py - 0.8, 5, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Lente escura em standby com micro LED âmbar/verde respirando
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.ellipse(px, py - 0.5, 8.5, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();

    const ledStandby = 0.45 + (Math.sin(globalTick * 0.06) + 1) * 0.25;
    ctx.fillStyle = `rgba(52, 211, 153, ${ledStandby.toFixed(3)})`;
    ctx.fillRect(px - 1.5, py - 1.5, 3, 2);
  }

  // LEDs laterais de diagnóstico do hardware
  const ledEsqCor = ativo ? '#22D3EE' : '#475569';
  const ledDirCor = ativo ? '#67E8F9' : '#34D399';
  ctx.fillStyle = ledEsqCor;
  ctx.fillRect(px - 13, py + 1.5, 2.5, 2);
  ctx.fillStyle = ledDirCor;
  ctx.fillRect(px + 10.5, py + 1.5, 2.5, 2);
  ctx.restore();
}

/** Interpola cor RGB linear entre duas trincas `[r, g, b]` e retorna string `rgba(...)`. */
function interpolarRgba(rgbA, rgbB, t, alpha) {
  const f = Math.max(0, Math.min(1, t));
  const r = Math.round(rgbA[0] + (rgbB[0] - rgbA[0]) * f);
  const g = Math.round(rgbA[1] + (rgbB[1] - rgbA[1]) * f);
  const b = Math.round(rgbA[2] + (rgbB[2] - rgbA[2]) * f);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Desenha o diamante 3D de 4 lados (octaedro GruppeNexus) girando no eixo vertical (estilo pião). */
function desenharDiamanteNexusGiratorio(cx, cy, raio, angulo, alpha = 1) {
  const tilt = 0.36; // Inclinação 2.5D (~20,6°) revelando cintura tridimensional
  const cosTilt = Math.cos(tilt);
  const sinTilt = Math.sin(tilt);
  const distCam = raio * 4.5;

  const rotacionarEProjetar = (p) => {
    const yRot = p.y * cosTilt + p.z * sinTilt;
    const zRot = -p.y * sinTilt + p.z * cosTilt;
    const persp = distCam / (distCam - zRot);
    return {
      x: p.x,
      y: yRot,
      z: zRot,
      sx: cx + p.x * persp,
      sy: cy + yRot * persp
    };
  };

  const vTopo = rotacionarEProjetar({ x: 0, y: -raio * 1.12, z: 0 });
  const vBase = rotacionarEProjetar({ x: 0, y: raio * 1.28, z: 0 });
  const vCinto = [];
  for (let i = 0; i < 4; i++) {
    const theta = angulo + i * (Math.PI / 2);
    vCinto.push(
      rotacionarEProjetar({
        x: Math.cos(theta) * raio,
        y: 0,
        z: Math.sin(theta) * raio
      })
    );
  }

  // Luz direcional superior-esquerda-frontal para alto contraste entre os 4 lados
  const lx = -0.60;
  const ly = -0.46;
  const lz = 0.65;

  const faces = [];
  const registrarFace = (a, b, c, superior) => {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const acx = c.x - a.x;
    const acy = c.y - a.y;
    const acz = c.z - a.z;

    // Normal externa 3D (sistema com +x direita, +y baixo, +z observador)
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const mag = Math.hypot(nx, ny, nz) || 1;
    const unx = nx / mag;
    const uny = ny / mag;
    const unz = nz / mag;

    const area2D = (b.sx - a.sx) * (c.sy - a.sy) - (b.sy - a.sy) * (c.sx - a.sx);
    const difusa = Math.max(0, unx * lx + uny * ly + unz * lz);
    const avgZ = (a.z + b.z + c.z) / 3;

    faces.push({
      pts: [a, b, c],
      frente: area2D > 0,
      superior,
      difusa,
      avgZ
    });
  };

  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    registrarFace(vTopo, vCinto[i], vCinto[j], true);
    registrarFace(vBase, vCinto[j], vCinto[i], false);
  }

  const backFaces = faces.filter((f) => !f.frente).sort((f1, f2) => f1.avgZ - f2.avgZ);
  const frontFaces = faces.filter((f) => f.frente).sort((f1, f2) => f1.avgZ - f2.avgZ);

  ctx.save();
  ctx.globalAlpha = alpha;

  // Aura volumétrica envolvendo o cristal 3D
  const aura = ctx.createRadialGradient(cx, cy, 2, cx, cy, raio * 1.55);
  aura.addColorStop(0, 'rgba(103, 232, 249, 0.36)');
  aura.addColorStop(0.58, 'rgba(56, 189, 248, 0.14)');
  aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, raio * 1.55, 0, Math.PI * 2);
  ctx.fill();

  // 1. Faces traseiras semitransparentes (efeito cristal holográfico 3D translúcido)
  for (const f of backFaces) {
    const [p0, p1, p2] = f.pts;
    ctx.beginPath();
    ctx.moveTo(p0.sx, p0.sy);
    ctx.lineTo(p1.sx, p1.sy);
    ctx.lineTo(p2.sx, p2.sy);
    ctx.closePath();
    ctx.fillStyle = f.superior ? 'rgba(14, 116, 144, 0.24)' : 'rgba(30, 58, 138, 0.24)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.32)';
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }

  // 2. Faces frontais ordenadas por profundidade Z com sombreamento individual por face
  const sombraSup = [29, 78, 216];   // #1D4ED8
  const luzSup = [186, 230, 253];    // #BAE6FD
  const sombraInf = [23, 37, 84];    // #172554
  const luzInf = [56, 189, 248];     // #38BDF8

  for (const f of frontFaces) {
    const [p0, p1, p2] = f.pts;
    ctx.beginPath();
    ctx.moveTo(p0.sx, p0.sy);
    ctx.lineTo(p1.sx, p1.sy);
    ctx.lineTo(p2.sx, p2.sy);
    ctx.closePath();

    const tonalidade = Math.pow(f.difusa, 0.85);
    ctx.fillStyle = f.superior
      ? interpolarRgba(sombraSup, luzSup, tonalidade, 0.90)
      : interpolarRgba(sombraInf, luzInf, tonalidade, 0.90);
    ctx.fill();

    // Brilho especular adicional quando a face encara diretamente o holofote frontal
    if (f.superior && f.difusa > 0.78) {
      const specAlpha = ((f.difusa - 0.78) / 0.22) * 0.38;
      ctx.fillStyle = `rgba(255, 255, 255, ${specAlpha.toFixed(3)})`;
      ctx.fill();
    }

    // Arestas luminosas nítidas destacando a divisão entre os 4 lados
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.92)';
    ctx.lineWidth = 1.15;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  // 3. Núcleo luminoso interno e ponta de equilíbrio do pião
  const glowEixo = ctx.createLinearGradient(vTopo.sx, vTopo.sy, vBase.sx, vBase.sy);
  glowEixo.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  glowEixo.addColorStop(0.5, 'rgba(103, 232, 249, 0.35)');
  glowEixo.addColorStop(1, 'rgba(186, 230, 253, 0.9)');
  ctx.strokeStyle = glowEixo;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(vTopo.sx, vTopo.sy);
  ctx.lineTo(vBase.sx, vBase.sy);
  ctx.stroke();

  ctx.fillStyle = 'rgba(224, 242, 254, 0.95)';
  ctx.beginPath();
  ctx.moveTo(vBase.sx - 1.8, vBase.sy);
  ctx.lineTo(vBase.sx + 1.8, vBase.sy);
  ctx.lineTo(vBase.sx, vBase.sy + 4.5);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function atualizarProjetorIATick() {
  const ativo = isProjetorIAAtivo();
  if (ativo) {
    intensidadeHoloIA = Math.min(1, intensidadeHoloIA + 0.08);
  } else {
    intensidadeHoloIA = Math.max(0, intensidadeHoloIA - 0.05);
  }
  if (intensidadeHoloIA > 0.01) {
    anguloDiamanteIA += 0.032 + 0.052 * intensidadeHoloIA;
  }
}

function desenharFeixeEDiamanteProjetorIA() {
  if (intensidadeHoloIA <= 0.01) return;

  const { x: hx, y: hy } = PROJETOR_IA_POS;
  const bob = Math.sin(globalTick * 0.1) * 3.5;
  const cy = hy - 44 + bob;
  const alpha = intensidadeHoloIA;
  const flicker = (Math.sin(globalTick * 0.31) > 0.94) ? 0.86 : 1;

  ctx.save();
  ctx.globalAlpha = alpha * flicker;

  // 1. Cone de luz volumétrica saindo da lente até acima do diamante
  const coneGrad = ctx.createLinearGradient(hx, hy - 2, hx, cy - 22);
  coneGrad.addColorStop(0, 'rgba(34, 211, 238, 0.44)');
  coneGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.18)');
  coneGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(hx - 10, hy - 2);
  ctx.lineTo(hx + 10, hy - 2);
  ctx.lineTo(hx + 27, cy - 18);
  ctx.lineTo(hx - 27, cy - 18);
  ctx.closePath();
  ctx.fill();

  // 2. Anéis ascendentes de varredura holográfica dentro do feixe
  for (let i = 0; i < 3; i++) {
    const fase = ((globalTick * 0.025) + i * 0.33) % 1;
    const ryPos = (hy - 4) - fase * 62;
    const rxAnel = 10 + fase * 16;
    ctx.strokeStyle = `rgba(103, 232, 249, ${((1 - fase) * 0.55).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(hx, ryPos, rxAnel, 3.2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3. Diamante GruppeNexus 3D (octaedro 4 lados) girando estilo pião
  desenharDiamanteNexusGiratorio(hx, cy, 18, anguloDiamanteIA, alpha * flicker);

  // 4. Micro-faíscas orbitando o pião
  for (let i = 0; i < 3; i++) {
    const orbAng = anguloDiamanteIA * 0.85 + (i * Math.PI * 2) / 3;
    const ox = hx + Math.cos(orbAng) * 23;
    const oy = cy + 3 + Math.sin(orbAng * 2) * 5;
    ctx.fillStyle = i % 2 === 0 ? '#E0F2FE' : '#67E8F9';
    ctx.fillRect(Math.round(ox), Math.round(oy), 2, 2);
  }

  // 5. Etiqueta holográfica compacta acima do diamante (mostra plataforma de origem)
  const origemLabel = obterRotuloOrigemIA(estadoAtual?.ia_origem).toUpperCase();
  const tagTexto = `IA ATIVA · ${origemLabel}`;
  ctx.font = '700 8px "JetBrains Mono", monospace';
  const tw = ctx.measureText(tagTexto).width;
  const tagX = Math.min(hx - (tw + 12) / 2, 628 - (tw + 12));
  const tagY = cy - 37;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
  ctx.fillRect(tagX, tagY, tw + 12, 13);
  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 1;
  ctx.strokeRect(tagX, tagY, tw + 12, 13);

  ctx.fillStyle = '#A5F3FC';
  ctx.textAlign = 'center';
  ctx.fillText(tagTexto, tagX + (tw + 12) / 2, tagY + 9);
  ctx.textAlign = 'left';

  ctx.restore();
}

function desenharLoungePingPongGBA(opcoes = {}) {
  const atualizarLogica = opcoes?.atualizarLogica !== false;
  const lx = 664;
  const ly = 100;
  const lw = 516;
  const lh = 308;

  // Tapete Verde Esmeralda Clean estilo Hoenn PokéCenter com padrão quadriculado sutil
  ctx.fillStyle = '#D1FAE5';
  ctx.fillRect(lx, ly, lw, lh);
  ctx.fillStyle = '#ECFDF5';
  ctx.fillRect(lx + 8, ryOffsetLounge(ly), lw - 16, lh - 16);
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(lx, ly, lw, lh);

  // --- COFFEE BAR GOURMET COMPLETO (x: 678..762, y: 106..148) ---
  // Sombra do balcão
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.fillRect(678, 112, 86, 40);
  // Balcão em madeira nogueira e tampo de mármore claro
  ctx.fillStyle = '#78350F';
  ctx.fillRect(678, 132, 82, 16);
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(678, 108, 82, 25);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(678, 108, 82, 40);

  // Máquina de Espresso Italiana Cromada (2 grupos, manômetro e bico vaporizador)
  ctx.fillStyle = '#991B1B';
  ctx.fillRect(683, 110, 24, 18);
  ctx.fillStyle = '#DC2626';
  ctx.fillRect(684, 111, 22, 12);
  // Bandeja e grupos cromados
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(685, 123, 20, 4);
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(688, 120, 3, 4);
  ctx.fillRect(699, 120, 3, 4);
  // Manômetro dourado
  ctx.fillStyle = '#FBBF24';
  ctx.fillRect(693, 113, 4, 4);

  // Moedor de Grãos (Grinder) com cúpula de grãos torrados
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(712, 116, 10, 12);
  ctx.fillStyle = '#92400E';
  ctx.fillRect(713, 110, 8, 6);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.strokeRect(713, 110, 8, 6);

  // Pilha de xícaras de porcelana + Pote de Cookies
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(728, 114, 7, 12);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(728, 117, 7, 2);
  ctx.fillRect(728, 122, 7, 2);
  // Frigobar vitrine lateral com latinhas coloridas
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(740, 110, 15, 20);
  ctx.fillStyle = '#BAE6FD';
  ctx.fillRect(742, 112, 11, 16);
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(743, 114, 3, 4);
  ctx.fillStyle = '#22C55E';
  ctx.fillRect(748, 114, 3, 4);
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(743, 121, 3, 4);

  if (atualizarLogica && globalTick % 32 === 0) {
    adicionarParticula(695, 108, 0.08, -0.42, 'vapor', 'rgba(100, 116, 139, 0.50)', '☁', 38);
  }

  // Mesa Bistrô Redonda Alta ao lado do Coffee Bar (x: 805, y: 136)
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.beginPath();
  ctx.ellipse(805, 148, 16, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.fillRect(803, 136, 4, 12);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(805, 134, 16, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // --- SOFÁ LOUNGE DE 3 LUGARES + MESA DE CENTRO (Canto inferior esquerdo do lounge) ---
  // Tapete sob o sofá
  ctx.fillStyle = 'rgba(16, 185, 129, 0.15)';
  ctx.fillRect(676, 310, 106, 84);

  // Mesa de centro baixa com bonsai e revista técnica
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(696, 314, 64, 20);
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(696, 314, 64, 20);
  ctx.fillStyle = '#3B82F6';
  ctx.fillRect(704, 318, 14, 10);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(706, 320, 10, 2);
  ctx.fillStyle = '#15803D';
  ctx.fillRect(738, 317, 12, 11);
  ctx.fillStyle = '#4ADE80';
  ctx.fillRect(740, 318, 8, 7);

  // Sombra e Estrutura do Sofá 3 Lugares com braços e almofadas
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.fillRect(682, 348, 96, 42);
  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(682, 342, 94, 44);
  // Três almofadas de assento amplas
  ctx.fillStyle = '#3B82F6';
  ctx.fillRect(689, 346, 25, 28);
  ctx.fillRect(717, 346, 25, 28);
  ctx.fillRect(745, 346, 24, 28);
  // Encosto traseiro acolchoado e almofadas decorativas
  ctx.fillStyle = '#2563EB';
  ctx.fillRect(686, 372, 86, 10);
  ctx.fillStyle = '#FBBF24';
  ctx.fillRect(691, 350, 10, 10);
  ctx.fillStyle = '#34D399';
  ctx.fillRect(756, 350, 10, 10);
  ctx.strokeStyle = '#1E3A8A';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(682, 342, 94, 44);

  // Placar Eletrônico Digital do Ping-Pong na parede do Lounge (mostra a dupla ativa)
  const [ppId1, ppId2] = obterDuplaPingPongAtiva() || ['AGT-001', 'AGT-002'];
  const ppNome1 = (agentesRender[ppId1]?.nome || 'ALEX').toUpperCase();
  const ppNome2 = (agentesRender[ppId2]?.nome || 'SOFIA').toUpperCase();
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(888, 106, 154, 26);
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2;
  ctx.strokeRect(888, 106, 154, 26);
  ctx.fillStyle = '#38BDF8';
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`🏓 ${ppNome1} ${pingPong.scoreAlex} x ${pingPong.scoreSofia} ${ppNome2}`, 965, 123);

  // --- MESA OFICIAL DE PING-PONG GRUPPENEXUS 2.5D (x: 860..1070, y: 195..285) ---
  const px = 860;
  const py = 195;
  const pw = 210;
  const ph = 90;

  // Sombra projetada da mesa no piso
  ctx.fillStyle = 'rgba(15, 23, 42, 0.20)';
  ctx.fillRect(px + 4, py + ph + 2, pw - 8, 13);

  // Estrutura metálica dobrável e pés com rodízios sob a mesa
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(px + 18, py + ph, 8, 14);
  ctx.fillRect(px + pw - 26, py + ph, 8, 14);
  ctx.fillStyle = '#475569';
  ctx.fillRect(px + 64, py + ph, 6, 11);
  ctx.fillRect(px + pw - 70, py + ph, 6, 11);

  // Borda lateral 3D do tampo (espessura da mesa)
  ctx.fillStyle = '#0C4A6E';
  ctx.fillRect(px, py + ph - 3, pw, 6);

  // Tampo Azul Olímpico Oficial com reflexo diagonal de verniz
  ctx.fillStyle = '#0284C7';
  ctx.fillRect(px, py, pw, ph);
  ctx.fillStyle = '#0369A1';
  ctx.fillRect(px + 4, py + 4, pw - 8, ph - 8);
  // Reflexo especular diagonal no tampo
  ctx.fillStyle = 'rgba(224, 242, 254, 0.12)';
  ctx.beginPath();
  ctx.moveTo(px + 30, py + 4);
  ctx.lineTo(px + 78, py + 4);
  ctx.lineTo(px + 42, py + ph - 4);
  ctx.lineTo(px + 6, py + ph - 4);
  ctx.closePath();
  ctx.fill();

  // Linhas brancas de demarcação oficial
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(px, py, pw, ph);

  // Linha divisória central de duplas
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px, py + ph / 2);
  ctx.lineTo(px + pw, py + ph / 2);
  ctx.stroke();

  // Rede Central 2.5D com suportes laterais e trama quadriculada
  const netX = px + pw / 2; // 965
  // Sombra da rede sobre a mesa
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.fillRect(netX + 2, py, 4, ph);
  // Suportes metálicos de fixação da rede
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(netX - 3, py - 6, 6, 6);
  ctx.fillRect(netX - 3, py + ph, 6, 6);
  // Corpo da rede com fita superior branca
  ctx.fillStyle = '#334155';
  ctx.fillRect(netX - 2, py - 4, 4, ph + 8);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(netX - 1, py - 4, 2, ph + 8);
  for (let ny = py; ny < py + ph; ny += 6) {
    ctx.fillStyle = '#64748B';
    ctx.fillRect(netX - 1, ny, 2, 2);
  }

  // REGRA INVIOLÁVEL: O Ping-Pong SÓ acontece quando AMBOS os agentes estão na mesa em dupla!
  const jogandoEmDupla = estaoNaMesaPingPongEmDupla();

  if (jogandoEmDupla) {
    const leftContact = 846;
    const rightContact = 1084;

    if (atualizarLogica) {
      pingPong.x += pingPong.dir * pingPong.speed;
      if (pingPong.dir === 1 && pingPong.x >= rightContact) {
        pingPong.x = rightContact;
        pingPong.dir = -1;
        pingPong.sofiaSwing = 10;
        AudioGBA.playPing(false);
        adicionarParticula(rightContact, 236, -0.5, -0.5, 'spark', '#FBBF24', '', 14);
        if (Math.random() < 0.25) pingPong.scoreSofia = (pingPong.scoreSofia + 1) % 10;
      } else if (pingPong.dir === -1 && pingPong.x <= leftContact) {
        pingPong.x = leftContact;
        pingPong.dir = 1;
        pingPong.alexSwing = 10;
        AudioGBA.playPing(true);
        adicionarParticula(leftContact, 236, 0.5, -0.5, 'spark', '#38BDF8', '', 14);
        if (Math.random() < 0.25) pingPong.scoreAlex = (pingPong.scoreAlex + 1) % 10;
      }

      if (pingPong.alexSwing > 0) pingPong.alexSwing--;
      if (pingPong.sofiaSwing > 0) pingPong.sofiaSwing--;
    }

    const t = Math.max(0, Math.min(1, (pingPong.x - leftContact) / (rightContact - leftContact)));
    const bounceHeight = 18;
    const ballY = 240 - Math.abs(Math.cos(t * Math.PI * 2)) * bounceHeight;

    if (atualizarLogica) {
      pingPong.trail.push({ x: pingPong.x, y: ballY });
      if (pingPong.trail.length > 6) pingPong.trail.shift();
    }

    // Sombra da bolinha na mesa
    if (pingPong.x >= px && pingPong.x <= px + pw) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.beginPath();
      ctx.ellipse(pingPong.x, 240, 4, 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rastro da bolinha
    pingPong.trail.forEach((pt, idx) => {
      ctx.fillStyle = `rgba(251, 146, 60, ${(idx + 1) / 10})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Bolinha Laranja Oficial em movimento
    ctx.fillStyle = '#FB923C';
    ctx.beginPath();
    ctx.arc(pingPong.x, ballY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(pingPong.x - 1.5, ballY - 1.5, 2, 2);
  } else {
    // Mesa em repouso: raquetes com cabo de madeira pousadas sobre a mesa e bolinha parada junto à rede
    pingPong.trail = [];
    pingPong.alexSwing = 0;
    pingPong.sofiaSwing = 0;

    // Raquete esquerda pousada (borracha vermelha + cabo de madeira)
    ctx.fillStyle = '#78350F';
    ctx.fillRect(px + 9, py + 21, 5, 3);
    ctx.fillStyle = '#181820';
    ctx.fillRect(px + 12, py + 13, 10, 10);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(px + 13, py + 14, 8, 8);

    // Raquete direita pousada (borracha azul + cabo de madeira)
    ctx.fillStyle = '#78350F';
    ctx.fillRect(px + pw - 14, py + ph - 16, 5, 3);
    ctx.fillStyle = '#181820';
    ctx.fillRect(px + pw - 22, py + ph - 24, 10, 10);
    ctx.fillStyle = '#0047BB';
    ctx.fillRect(px + pw - 21, py + ph - 23, 8, 8);

    // Bolinha 3 estrelas parada ao centro
    ctx.fillStyle = '#FB923C';
    ctx.beginPath();
    ctx.arc(netX + 10, py + ph / 2 - 6, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(netX + 9, py + ph / 2 - 7, 1.5, 1.5);
  }

  // --- FLIPERAMA 16-BIT GRUPPE ARCADE (1P Solo & 2P Dupla — x: 960..1040, y: 316..364) ---
  desenharFliperamaGBA({ atualizarLogica });
}

function desenharFliperamaGBA(opcoes = {}) {
  const atualizarLogica = opcoes?.atualizarLogica !== false;
  const fx = FLIPERAMA_POS.x;
  const fy = FLIPERAMA_POS.y;
  const fw = FLIPERAMA_POS.w;
  const fh = FLIPERAMA_POS.h;
  const info = obterJogadoresFliperamaAtivos();
  const jogando = info.prontos && info.jogadores.length > 0;
  const modo2P = info.modo === '2p' && info.jogadores.length === 2;

  ctx.save();
  // Tapete neon retrô sob o gabinete
  ctx.fillStyle = jogando ? 'rgba(124, 58, 237, 0.14)' : 'rgba(15, 23, 42, 0.08)';
  ctx.fillRect(fx - 8, fy + 2, fw + 16, fh + 26);
  ctx.strokeStyle = jogando ? 'rgba(234, 88, 12, 0.45)' : 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(fx - 8, fy + 2, fw + 16, fh + 26);

  // Sombra projetada 2.5D do gabinete
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.fillRect(fx + 3, fy + 6, fw + 2, fh);

  // Corpo externo do gabinete Arcade (Azul Royal Escuro + Laterais Laranja Coral/Ciano)
  ctx.fillStyle = '#1E1B4B';
  ctx.fillRect(fx, fy, fw, fh);
  ctx.fillStyle = '#312E81';
  ctx.fillRect(fx + 3, fy + 2, fw - 6, fh - 4);
  // Faixas laterais neon estilo Devon Arcade
  ctx.fillStyle = '#EA580C';
  ctx.fillRect(fx + 1, fy + 2, 3, fh - 4);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(fx + fw - 4, fy + 2, 3, fh - 4);
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(fx, fy, fw, fh);

  // Letreiro superior iluminado (Marquee "GRUPPE ARCADE")
  const pulseMarquee = jogando ? (Math.floor(globalTick / 12) % 2 === 0) : false;
  ctx.fillStyle = pulseMarquee ? '#F97316' : '#0047BB';
  ctx.fillRect(fx + 5, fy + 2, fw - 10, 9);
  ctx.fillStyle = '#FEF08A';
  ctx.font = 'bold 6.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('GRUPPE ARCADE', fx + fw / 2, fy + 9);
  ctx.textAlign = 'left';

  // Moldura e Tela de Tubo Retrô (y: fy+12 .. fy+30)
  const sx = fx + 8;
  const sy = fy + 12;
  const sw = fw - 16;
  const sh = 18;
  ctx.fillStyle = '#090D16';
  ctx.fillRect(sx, sy, sw, sh);
  ctx.strokeStyle = jogando ? '#38BDF8' : '#475569';
  ctx.lineWidth = 1;
  ctx.strokeRect(sx, sy, sw, sh);

  if (jogando) {
    // Gameplay pixel art ativo na telinha (nave 1P + nave 2P atirando em blocos/bugs)
    if (atualizarLogica) {
      fliperamaState.scoreAtual = (fliperamaState.scoreAtual + (modo2P ? 7 : 4)) % 99900;
    }
    const ship1X = sx + 8 + Math.round((Math.sin(globalTick * 0.14) + 1) * (modo2P ? 10 : 22));
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(ship1X, sy + 13, 6, 3);
    ctx.fillRect(ship1X + 2, sy + 11, 2, 2);
    // Tiro laser 1P
    const laserY1 = sy + 10 - (globalTick % 9);
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(ship1X + 2, laserY1, 2, 3);

    if (modo2P) {
      const ship2X = sx + 34 + Math.round((Math.cos(globalTick * 0.16) + 1) * 10);
      ctx.fillStyle = '#FB923C';
      ctx.fillRect(ship2X, sy + 13, 6, 3);
      ctx.fillRect(ship2X + 2, sy + 11, 2, 2);
      const laserY2 = sy + 10 - ((globalTick + 4) % 9);
      ctx.fillStyle = '#4ADE80';
      ctx.fillRect(ship2X + 2, laserY2, 2, 3);
    }

    // Inimigos/blocos pixel descendo no topo da tela
    const enemyColors = ['#EF4444', '#A855F7', '#22C55E', '#F59E0B'];
    for (let e = 0; e < 5; e++) {
      const ex = sx + 6 + e * 11 + Math.round(Math.sin(globalTick * 0.08 + e) * 2);
      const ey = sy + 2 + ((Math.floor(globalTick / 20) + e) % 3) * 2;
      ctx.fillStyle = enemyColors[e % enemyColors.length];
      ctx.fillRect(ex, ey, 5, 3);
    }

    // Partículas flutuantes e efeitos sonoros ocasionais durante a partida
    if (atualizarLogica && globalTick % 42 === 0) {
      const textos = modo2P ? ['🕹️', 'COMBO!', '2P CO-OP!', '1UP!'] : ['🕹️', 'HIGH SCORE!', '1UP!', 'COMBO!'];
      const txt = textos[Math.floor(Math.random() * textos.length)];
      const corP = modo2P ? '#FB923C' : '#38BDF8';
      adicionarParticula(fx + fw / 2 + (Math.random() * 34 - 17), fy + 4, 0, -0.6, 'texto', corP, txt, 46);
    }
    if (atualizarLogica && globalTick % 120 === 0) {
      AudioGBA.playArcadeBlip(modo2P);
    }
  } else {
    // Attract Mode em standby (estrelas suaves + tag 1P / 2P)
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    for (let i = 0; i < 6; i++) {
      const stX = sx + 4 + ((i * 11 + Math.floor(globalTick / 6)) % (sw - 8));
      const stY = sy + 3 + (i * 3) % (sh - 5);
      ctx.fillRect(stX, stY, 2, 2);
    }
    if (Math.floor(globalTick / 28) % 2 === 0) {
      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 6px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('1P / 2P READY', fx + fw / 2, sy + 12);
      ctx.textAlign = 'left';
    }
  }

  // Bancada de Controle Dupla (2 Joysticks + 6 Botões Coloridos)
  const deckY = fy + 31;
  ctx.fillStyle = '#334155';
  ctx.fillRect(fx + 4, deckY, fw - 8, 11);
  ctx.fillStyle = '#475569';
  ctx.fillRect(fx + 5, deckY + 1, fw - 10, 4);

  const stick1Dx = jogando ? Math.round(Math.sin(globalTick * 0.45) * 1.5) : 0;
  const stick2Dx = modo2P ? Math.round(Math.cos(globalTick * 0.48) * 1.5) : 0;

  // Controle 1P (Esquerda — Azul/Ciano)
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(fx + 14, deckY + 4, 4, 4);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(fx + 14 + stick1Dx, deckY + 2, 4, 3);
  ctx.fillStyle = '#22C55E';
  ctx.fillRect(fx + 23, deckY + 4, 3, 2);
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(fx + 27, deckY + 6, 3, 2);
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(fx + 31, deckY + 4, 3, 2);

  // Controle 2P (Direita — Laranja Coral)
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(fx + 46, deckY + 4, 4, 4);
  ctx.fillStyle = '#FB923C';
  ctx.fillRect(fx + 46 + stick2Dx, deckY + 2, 4, 3);
  ctx.fillStyle = '#A855F7';
  ctx.fillRect(fx + 55, deckY + 4, 3, 2);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(fx + 59, deckY + 6, 3, 2);
  ctx.fillStyle = '#F97316';
  ctx.fillRect(fx + 63, deckY + 4, 3, 2);

  // Base frontal / Moedeiro com LEDs
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(fx + 28, fy + 43, 24, 4);
  ctx.fillStyle = jogando ? '#22C55E' : '#EF4444';
  ctx.fillRect(fx + 32, fy + 44, 5, 2);
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(fx + 43, fy + 44, 5, 2);

  ctx.restore();
}

function ryOffsetLounge(ly) {
  return ly + 8;
}

function desenharRingueBoxeBaseGBA() {
  const rx = 730;
  const ry = 468;
  const rw = 410;
  const rh = 264;

  // Escada metálica de acesso ao ringue (canto esquerdo)
  ctx.fillStyle = '#475569';
  ctx.fillRect(rx - 14, ry + rh - 48, 14, 26);
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(rx - 12, ry + rh - 45, 10, 5);
  ctx.fillRect(rx - 12, ry + rh - 37, 10, 5);
  ctx.fillRect(rx - 12, ry + rh - 29, 10, 5);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 1;
  ctx.strokeRect(rx - 14, ry + rh - 48, 14, 26);

  // Sombra 2.5D da Plataforma do Ringue
  ctx.fillStyle = 'rgba(15, 23, 42, 0.20)';
  ctx.fillRect(rx - 6, ry + 10, rw + 12, rh + 8);

  // Saia lateral plissada da plataforma elevada (Azul Escuro Gruppe com friso dourado)
  ctx.fillStyle = '#1E3A8A';
  ctx.fillRect(rx, ry + rh - 12, rw, 16);
  ctx.fillStyle = '#FBBF24';
  ctx.fillRect(rx, ry + rh - 12, rw, 2);
  for (let sx = rx + 20; sx < rx + rw; sx += 24) {
    ctx.fillStyle = '#172554';
    ctx.fillRect(sx, ry + rh - 10, 2, 14);
  }

  // Lona Principal do Ringue (Clean Arena estilo Pokémon Stadium / Gym)
  ctx.fillStyle = '#E0E7FF';
  ctx.fillRect(rx, ry, rw, rh - 10);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(rx + 14, ry + 14, rw - 28, rh - 38);

  // Sombra projetada das cordas sobre a lona branca
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
  ctx.lineWidth = 4;
  ctx.strokeRect(rx + 16, ry + 16, rw - 32, rh - 42);

  // Borda interna vermelha/azul de competição
  ctx.strokeStyle = '#EF4444';
  ctx.lineWidth = 3;
  ctx.strokeRect(rx + 20, ry + 20, rw - 40, rh - 50);

  // Emblema Diamante Gruppe no centro da lona
  desenharDiamanteGruppeNoPiso(rx + rw / 2, ry + (rh - 10) / 2 + 12, 40, 0.24);

  // Cordas Traseiras e Laterais com esticadores (Turnbuckles) nos cantos
  const cordasCores = ['#0047BB', '#FFFFFF', '#DC2626'];
  for (let c = 0; c < 3; c++) {
    const off = 8 + c * 4;
    ctx.strokeStyle = cordasCores[c];
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(rx + off, ry + rh - 16 - off);
    ctx.lineTo(rx + off, ry + off);
    ctx.lineTo(rx + rw - off, ry + off);
    ctx.lineTo(rx + rw - off, ry + rh - 16 - off);
    ctx.stroke();
  }

  // Postes Superiores Acolchoados (Cantos de cima)
  [[rx, ry, '#0047BB', '#60A5FA'], [rx + rw - 18, ry, '#DC2626', '#F87171']].forEach(([px, py, cor, luz]) => {
    ctx.fillStyle = cor;
    ctx.fillRect(px, py, 18, 22);
    ctx.fillStyle = luz;
    ctx.fillRect(px + 3, py + 3, 5, 16);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px, py, 18, 22);
  });
}

function desenharRingueBoxeFrenteEHUDBatalha(opcoes = {}) {
  const atualizarLogica = opcoes?.atualizarLogica !== false;
  const rx = 730;
  const ry = 468;
  const rw = 410;
  const rh = 264;

  // Cordas Frontais (desenhadas na frente dos lutadores para profundidade 2.5D!)
  const cordasCores = ['#0047BB', '#FFFFFF', '#DC2626'];
  for (let c = 0; c < 3; c++) {
    const off = 8 + c * 4;
    ctx.strokeStyle = cordasCores[c];
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(rx + off, ry + rh - 18 - c * 4);
    ctx.lineTo(rx + rw - off, ry + rh - 18 - c * 4);
    ctx.stroke();
  }

  // Postes Inferiores Acolchoados + Gongo Dourado no Poste Direito
  [[rx, ry + rh - 32, '#DC2626', '#F87171'], [rx + rw - 18, ry + rh - 32, '#0047BB', '#60A5FA']].forEach(([px, py, cor, luz]) => {
    ctx.fillStyle = cor;
    ctx.fillRect(px, py, 18, 22);
    ctx.fillStyle = luz;
    ctx.fillRect(px + 3, py + 3, 5, 16);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px, py, 18, 22);
  });

  // Sino/Gongo dourado de competição fixado ao lado do poste inferior direito
  ctx.fillStyle = '#B45309';
  ctx.beginPath();
  ctx.arc(rx + rw + 6, ry + rh - 20, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FBBF24';
  ctx.beginPath();
  ctx.arc(rx + rw + 6, ry + rh - 21, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Verifica se há disputa de PR oficial ou Spar Amistoso ativo com ambos no ringue
  const emLuta = estaoNoRingueProntos();
  const isSparAmistoso = Boolean(vidaOciosa.atividadeDupla && vidaOciosa.atividadeDupla.tipo === 'spar_ringue');
  const [lutador1, lutador2] = obterDuplaRingueAtiva() || ['AGT-001', 'AGT-002'];
  const nomeLutador1 = (agentesRender[lutador1]?.nome || 'ALEX').toUpperCase();
  const nomeLutador2 = (agentesRender[lutador2]?.nome || 'SOFIA').toUpperCase();

  if (!emLuta) {
    // Placa discreta quando o ringue está livre (ou aguardando chegada para spar)
    ctx.fillStyle = 'rgba(0, 71, 187, 0.75)';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    const labelRingue = isSparAmistoso
      ? '🥊 CONVITE DE SPAR · INDO PARA O RINGUE...'
      : '🥊 PR CLASH ARENA · LIVRE';
    ctx.fillText(labelRingue, rx + rw / 2, ry + 36);
    return;
  }

  const colab1 = estadoAtual.colaboradores?.[lutador1];
  const colab2 = estadoAtual.colaboradores?.[lutador2];
  const mensagensDinamicasOficiais = [];
  if (colab1?.tarefa_atual) {
    mensagensDinamicasOficiais.push(`${nomeLutador1} vs ${nomeLutador2}: ${colab1.tarefa_atual}`.slice(0, 62));
  }
  if (colab1?.progresso) {
    mensagensDinamicasOficiais.push(`${nomeLutador1}: ${colab1.progresso}`.slice(0, 62));
  }
  if (colab2?.progresso) {
    mensagensDinamicasOficiais.push(`${nomeLutador2}: ${colab2.progresso}`.slice(0, 62));
  }
  const listaMensagens = isSparAmistoso
    ? batalhaGBA.mensagensSpar
    : (mensagensDinamicasOficiais.length > 0 ? mensagensDinamicasOficiais : batalhaGBA.mensagensOficiais);

  if (atualizarLogica) {
    // Atualiza lógica da Batalha GBA
    batalhaGBA.tick++;
    if (batalhaGBA.flashAlex > 0) batalhaGBA.flashAlex--;
    if (batalhaGBA.flashSofia > 0) batalhaGBA.flashSofia--;

    if (batalhaGBA.tick % 95 === 0) {
      const vezPrimeiro = (Math.floor(batalhaGBA.tick / 95) % 2 === 0);
      batalhaGBA.attacker = vezPrimeiro ? lutador1 : lutador2;
      batalhaGBA.msgIndex = (batalhaGBA.msgIndex + 1) % listaMensagens.length;
      AudioGBA.playHit();

      if (vezPrimeiro) {
        batalhaGBA.flashSofia = 14;
        batalhaGBA.hpSofia = batalhaGBA.hpSofia <= 28 ? 99 : batalhaGBA.hpSofia - 18;
        for (let i = 0; i < 6; i++) {
          adicionarParticula(995, 584, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, 'star', '#F59E0B', '★', 24);
        }
      } else {
        batalhaGBA.flashAlex = 14;
        batalhaGBA.hpAlex = batalhaGBA.hpAlex <= 28 ? 99 : batalhaGBA.hpAlex - 16;
        for (let i = 0; i < 6; i++) {
          adicionarParticula(875, 584, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, 'star', '#38BDF8', '★', 24);
        }
      }
    }
  }

  // --- HUD DE BATALHA POKÉMON RUBY/SAPPHIRE (Topo do Ringue) ---
  desenharHudPokemonGBA(rx + 22, ry + 18, nomeLutador1, 99, batalhaGBA.hpAlex, 99);
  desenharHudPokemonGBA(rx + rw - 168, ry + 18, nomeLutador2, 99, batalhaGBA.hpSofia, 99);

  // --- CAIXA DE DIÁLOGO DE BATALHA GBA (Base do Ringue) ---
  const bx = rx + 24;
  const by = ry + rh - 58;
  const bw = rw - 48;
  const bh = 34;

  ctx.fillStyle = '#1E293B';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = isSparAmistoso ? '#38BDF8' : '#FBBF24';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(bx, by, bw, bh);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 3, by + 3, bw - 6, bh - 6);

  const msg = listaMensagens[batalhaGBA.msgIndex % listaMensagens.length];
  const chars = Math.min(msg.length, Math.floor((batalhaGBA.tick % 95) * 0.85));
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 9.5px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(msg.slice(0, chars), bx + 12, by + 21);

  // Setinha vermelha clássica do GBA piscando
  if (Math.floor(globalTick / 15) % 2 === 0) {
    ctx.fillStyle = '#EF4444';
    ctx.fillText('▼', bx + bw - 18, by + 22);
  }
}

function desenharHudPokemonGBA(x, y, nome, level, hp, maxHp) {
  const w = 146;
  const h = 38;

  // Caixa creme chanfrada estilo Pokémon Ruby/Sapphire
  ctx.fillStyle = '#FFFBEB';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);

  // Nome + Level
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(nome, x + 6, y + 13);
  ctx.textAlign = 'right';
  ctx.fillText(`Lv${level}`, x + w - 6, y + 13);

  // Barra HP estilo GBA
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(x + 6, y + 18, w - 12, 11);
  ctx.fillStyle = '#F59E0B';
  ctx.font = 'bold 7.5px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('HP', x + 9, y + 26);

  const barW = w - 38;
  const pct = Math.max(0, Math.min(1, hp / maxHp));
  ctx.fillStyle = '#334155';
  ctx.fillRect(x + 26, y + 21, barW, 5);

  ctx.fillStyle = pct > 0.5 ? '#22C55E' : (pct > 0.25 ? '#F59E0B' : '#EF4444');
  ctx.fillRect(x + 26, y + 21, Math.round(barW * pct), 5);
}

// ── 9. Desenho dos Agentes (Sprites Hi-Bit 32x48, Emotes e Text Boxes) ──────

function desenharEmoteBubbleGBA(x, y, icone, opcoes = false) {
  const opts = typeof opcoes === 'object' && opcoes !== null ? opcoes : { abaixo: Boolean(opcoes), dx: 0 };
  const abaixo = Boolean(opts.abaixo);
  const dx = Math.round((Number(opts.dx) || 0) * 0.35);
  const bounce = Math.sin(globalTick * 0.25) * 3;
  const bx = Math.round(x - 13 + dx);
  const by = abaixo
    ? Math.round(y + (opts.offsetAbaixo || 26) + bounce)
    : Math.round(y - 72 + bounce);

  // Sombra e Caixa Branca com Contorno Preto GBA
  ctx.fillStyle = '#181820';
  ctx.fillRect(bx - 2, by - 2, 28, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(bx, by, 24, 20);

  // Rabicho do balão (aponta para cima quando abaixo do agente, ou para baixo quando acima)
  const tailX = Math.max(bx + 4, Math.min(bx + 20, x));
  if (abaixo) {
    ctx.fillStyle = '#181820';
    ctx.fillRect(tailX - 3, by - 4, 6, 4);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(tailX - 2, by - 2, 4, 3);
  } else {
    ctx.fillStyle = '#181820';
    ctx.fillRect(tailX - 3, by + 20, 6, 4);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(tailX - 2, by + 19, 4, 3);
  }

  // Ícone do Emote
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = icone === '!' ? '#DC2626' : (icone === '?' ? '#0047BB' : '#0F172A');
  ctx.fillText(icone, bx + 11, by + 15);
}

function desenharTextBoxAgenteGBA(x, y, id, nome, corBorda, textoCompleto, typedLen, opcoes = false) {
  const opts = typeof opcoes === 'object' && opcoes !== null ? opcoes : { abaixo: Boolean(opcoes), dx: 0 };
  const abaixo = Boolean(opts.abaixo);
  const dx = Number(opts.dx) || 0;
  const maxChars = 28;
  const txtVisivel = textoCompleto.slice(0, typedLen);
  const linha1 = txtVisivel.slice(0, maxChars);
  const linha2 = txtVisivel.slice(maxChars, maxChars * 2);

  const bw = 168;
  const bh = linha2 ? 34 : 24;
  const bx = Math.max(12, Math.min(WORLD_WIDTH - bw - 12, Math.round(x - bw / 2 + dx)));
  const by = abaixo
    ? Math.round(y + (opts.offsetAbaixo || 23))
    : Math.round(y - 66 - (linha2 ? 8 : 0));

  // Moldura GBA Clean com Borda Dupla
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = corBorda;
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);
  ctx.strokeStyle = '#DBEAFE';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 2, by + 2, bw - 4, bh - 4);

  ctx.fillStyle = '#0F172A';
  ctx.font = '600 8.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(linha1, bx + 6, by + 13);
  if (linha2) {
    ctx.fillText(linha2, bx + 6, by + 25);
  }

  // Seta vermelha piscante no canto direito
  if (Math.floor(globalTick / 16) % 2 === 0) {
    ctx.fillStyle = '#DC2626';
    ctx.font = '8px monospace';
    ctx.fillText('▾', bx + bw - 10, by + bh - 5);
  }
}

function desenharCanecaCafeMao(px, py, corDestaque) {
  const mx = px + 13;
  const my = py - 15;
  // Contorno e corpo de porcelana da caneca
  ctx.fillStyle = '#181820';
  ctx.fillRect(mx - 4, my - 5, 9, 10);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(mx - 3, my - 4, 7, 8);
  // Crema do café expresso no topo + faixa colorida do agente
  ctx.fillStyle = '#92400E';
  ctx.fillRect(mx - 3, my - 4, 7, 2);
  ctx.fillStyle = corDestaque;
  ctx.fillRect(mx - 2, my - 1, 5, 3);
  // Alça lateral ergonômica
  ctx.fillStyle = '#181820';
  ctx.fillRect(mx + 5, my - 3, 3, 6);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(mx + 4, my - 2, 2, 4);
}

function atualizarLogicaAgentesTick() {
  const jogandoPingPongDupla = estaoNaMesaPingPongEmDupla();
  const lutandoNoRingue = estaoNoRingueProntos();
  const duplaPingPong = obterDuplaPingPongAtiva() || ['AGT-001', 'AGT-002'];
  const duplaRingue = obterDuplaRingueAtiva() || ['AGT-001', 'AGT-002'];

  for (const [id, ag] of Object.entries(agentesRender)) {
    const colab = estadoAtual.colaboradores?.[id] || {};
    const emOcioso = agenteDisponivelParaRotinaOciosa(id);
    const stOcioso = vidaOciosa.agentes[id];
    const noRingue = lutandoNoRingue && duplaRingue.includes(id);
    const noPingPong = jogandoPingPongDupla && duplaPingPong.includes(id);
    const tomandoCafe = emOcioso && (stOcioso?.acao === 'tomar_cafe' || stOcioso?.acao === 'cafe_dupla');
    const isPrimeiroLutador = id === duplaRingue[0];
    const isPrimeiroMesa = id === duplaPingPong[0];

    let emMovimento = false;
    if (ag.pathQueue && ag.pathQueue.length > 0) {
      const wp = ag.pathQueue[0];
      const dx = wp.x - ag.x;
      const dy = wp.y - ag.y;
      const dist = Math.hypot(dx, dy);
      const speed = 3.8;

      if (dist <= speed) {
        ag.x = wp.x;
        ag.y = wp.y;
        ag.pathQueue.shift();
      } else {
        ag.x += (dx / dist) * speed;
        ag.y += (dy / dist) * speed;
        emMovimento = true;

        if (Math.abs(dx) > Math.abs(dy)) {
          ag.dir = dx > 0 ? 'right' : 'left';
        } else {
          ag.dir = dy > 0 ? 'down' : 'up';
        }

        if (globalTick % 7 === 0) {
          adicionarParticula(ag.x, ag.y + 12, (Math.random() - 0.5) * 0.6, -0.2, 'dust', 'rgba(148, 163, 184, 0.55)', '', 16);
        }
      }
    }

    if (emMovimento) {
      const cycle = Math.floor(globalTick / 6) % 4;
      ag.walkFrame = cycle === 1 ? 1 : (cycle === 3 ? 2 : 0);
    } else {
      ag.walkFrame = 0;
      if (noRingue) {
        ag.dir = isPrimeiroLutador ? 'right' : 'left';
      } else if (noPingPong) {
        ag.dir = isPrimeiroMesa ? 'right' : 'left';
      } else if (emOcioso && stOcioso?.dirParado) {
        ag.dir = stOcioso.dirParado;
      } else if (ag.dirFixo) {
        ag.dir = ag.dirFixo;
      } else {
        ag.dir = 'up';
      }
    }

    const balaoAoVivo = window.GruppeLiveChat?.obterTextoBalaoAtivo?.(id);
    const fullText = balaoAoVivo
      ? balaoAoVivo
      : ((emOcioso && stOcioso?.texto)
        ? stOcioso.texto
        : (colab.tarefa_atual || colab.progresso || 'Pronto'));
    if (ag.lastTaskText !== fullText) {
      ag.lastTaskText = fullText;
      ag.typedLen = 0;
    }
    if (globalTick % 2 === 0 && ag.typedLen < fullText.length) {
      ag.typedLen++;
    }

    const emSono = agenteEmSonoAtivo(id, colab);
    const camaSono = CAMAS_DORMITORIO[id];
    const deitadoNaCama = Boolean(
      emSono &&
      camaSono &&
      !emMovimento &&
      (!ag.pathQueue || ag.pathQueue.length === 0) &&
      Math.hypot(ag.x - camaSono.approachX, ag.y - camaSono.approachY) <= 18
    );

    if (deitadoNaCama) {
      if (!prefereMovimentoReduzido() && globalTick % 55 === 0) {
        adicionarParticula(camaSono.sleepX + 18, camaSono.sleepY - 24, 0.14, -0.35, 'texto', '#64748B', 'Zzz', 52);
      }
      continue;
    }

    if (!emMovimento && tomandoCafe && globalTick % 42 === 0) {
      adicionarParticula(ag.x + 13, ag.y - 24, 0.05, -0.35, 'vapor', 'rgba(148, 163, 184, 0.65)', '☕', 34);
    } else if (colab && colab.status === 'atendendo' && !emMovimento && globalTick % 220 === 0) {
      const pontosMoveis = [
        { x: 565, y: 270 },
        { x: 310, y: 256 },
        { x: 585, y: 186 }
      ];
      const prox = pontosMoveis[Math.floor(globalTick / 220) % pontosMoveis.length];
      if (Math.hypot(prox.x - ag.x, prox.y - ag.y) > 12) {
        ag.targetX = prox.x;
        ag.targetY = prox.y;
        ag.pathQueue = calcularWaypoints(ag.x, ag.y, prox.x, prox.y);
      }
    }

    if (ag.emoteTimer > 0) {
      ag.emoteTimer--;
    }
  }
}

function atualizarEDesenharAgentes(opcoes = {}) {
  const apenasDesenhar = opcoes?.atualizarLogica === false;
  const jogandoPingPongDupla = estaoNaMesaPingPongEmDupla();
  const lutandoNoRingue = estaoNoRingueProntos();
  const duplaPingPong = obterDuplaPingPongAtiva() || ['AGT-001', 'AGT-002'];
  const duplaRingue = obterDuplaRingueAtiva() || ['AGT-001', 'AGT-002'];

  const agentesTrasParaFrente = Object.entries(agentesRender).sort(([, a], [, b]) => a.y - b.y);
  for (const [id, ag] of agentesTrasParaFrente) {
    const colab = estadoAtual.colaboradores?.[id] || {};
    const emOcioso = agenteDisponivelParaRotinaOciosa(id);
    const stOcioso = vidaOciosa.agentes[id];
    const noRingue = lutandoNoRingue && duplaRingue.includes(id);
    const noPingPong = jogandoPingPongDupla && duplaPingPong.includes(id);
    const tomandoCafe = emOcioso && (stOcioso?.acao === 'tomar_cafe' || stOcioso?.acao === 'cafe_dupla');
    const isPrimeiroLutador = id === duplaRingue[0];
    const isPrimeiroMesa = id === duplaPingPong[0];

    // 1. Movimento por Waypoints (Running Shoes GBA) — mantido só se chamado diretamente sem tick fixo
    let emMovimento = Boolean(ag.pathQueue && ag.pathQueue.length > 0);
    if (!apenasDesenhar && emMovimento) {
      const wp = ag.pathQueue[0];
      const dx = wp.x - ag.x;
      const dy = wp.y - ag.y;
      const dist = Math.hypot(dx, dy);
      const speed = 3.8;

      if (dist <= speed) {
        ag.x = wp.x;
        ag.y = wp.y;
        ag.pathQueue.shift();
        emMovimento = Boolean(ag.pathQueue.length > 0);
      } else {
        ag.x += (dx / dist) * speed;
        ag.y += (dy / dist) * speed;
        if (Math.abs(dx) > Math.abs(dy)) {
          ag.dir = dx > 0 ? 'right' : 'left';
        } else {
          ag.dir = dy > 0 ? 'down' : 'up';
        }
        if (globalTick % 7 === 0) {
          adicionarParticula(ag.x, ag.y + 12, (Math.random() - 0.5) * 0.6, -0.2, 'dust', 'rgba(148, 163, 184, 0.55)', '', 16);
        }
      }
    }

    const balaoAoVivo = window.GruppeLiveChat?.obterTextoBalaoAtivo?.(id);
    const fullText = balaoAoVivo
      ? balaoAoVivo
      : ((emOcioso && stOcioso?.texto)
        ? stOcioso.texto
        : (colab.tarefa_atual || colab.progresso || 'Pronto'));

    if (!apenasDesenhar) {
      if (emMovimento) {
        const cycle = Math.floor(globalTick / 6) % 4;
        ag.walkFrame = cycle === 1 ? 1 : (cycle === 3 ? 2 : 0);
      } else {
        ag.walkFrame = 0;
        if (noRingue) ag.dir = isPrimeiroLutador ? 'right' : 'left';
        else if (noPingPong) ag.dir = isPrimeiroMesa ? 'right' : 'left';
        else if (emOcioso && stOcioso?.dirParado) ag.dir = stOcioso.dirParado;
        else if (ag.dirFixo) ag.dir = ag.dirFixo;
        else ag.dir = 'up';
      }
      if (ag.lastTaskText !== fullText) {
        ag.lastTaskText = fullText;
        ag.typedLen = 0;
      }
      if (globalTick % 2 === 0 && ag.typedLen < fullText.length) {
        ag.typedLen++;
      }
    }

    // Bobbing vertical em combate, ping-pong em dupla, tomando café ou respiração suave (idle breathing)
    let bounceY = 0;
    let punchX = 0;
    if (!emMovimento && noRingue) {
      bounceY = Math.abs(Math.sin(globalTick * 0.22 + (isPrimeiroLutador ? 0 : Math.PI))) * 6;
      const isAttacker = batalhaGBA.attacker === id && (batalhaGBA.tick % 95) < 16;
      if (isAttacker) {
        punchX = (isPrimeiroLutador ? 1 : -1) * 14;
      }
    } else if (!emMovimento && noPingPong) {
      const sw = isPrimeiroMesa ? pingPong.alexSwing : pingPong.sofiaSwing;
      if (sw > 0) bounceY = 3;
    } else if (!emMovimento && tomandoCafe) {
      bounceY = Math.sin(globalTick * 0.08) > 0.7 ? 1.5 : 0;
      if (!apenasDesenhar && globalTick % 42 === 0) {
        adicionarParticula(ag.x + 13, ag.y - 24, 0.05, -0.35, 'vapor', 'rgba(148, 163, 184, 0.65)', '☕', 34);
      }
    } else if (!emMovimento) {
      // Respiração sutil quando parado (1px a cada ~2.5s)
      const numSeed = parseInt(id.slice(-1), 10) || 1;
      bounceY = Math.sin(globalTick * 0.05 + numSeed * 1.4) > 0.65 ? 1 : 0;
    }

    const px = Math.round(ag.x + punchX);
    const py = Math.round(ag.y - bounceY);
    const infoModo = obterInfoModoExecucao(colab);
    const emSono = agenteEmSonoAtivo(id, colab);
    const camaSono = CAMAS_DORMITORIO[id];
    const deitadoNaCama = Boolean(
      emSono &&
      camaSono &&
      !emMovimento &&
      (!ag.pathQueue || ag.pathQueue.length === 0) &&
      Math.hypot(ag.x - camaSono.approachX, ag.y - camaSono.approachY) <= 18
    );

    if (deitadoNaCama) {
      const sx = camaSono.sleepX;
      const sy = camaSono.sleepY;
      ag.renderX = sx;
      ag.renderY = sy;

      if (agenteSelecionadoId === id) {
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(sx, sy + 6, 26, 36, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const isHQSleep = isModoQuadrinhosHQ();
      const isAnimeSleep = isModoAnimeCyber();
      if (isHQSleep) {
        const spriteSonoHQ = window.GruppeQuadrinhosHQ.obterSpriteAgenteHQ(id, 'down', 0, true);
        ctx.save();
        ctx.drawImage(spriteSonoHQ, 16, 4, 64, 52, sx - 24, sy - 34, 48, 36);
        ctx.restore();
      } else if (isAnimeSleep) {
        const spriteSonoAnime = window.GruppeAnimeCyber.obterSpriteAgenteAnime(id, 'down', 0, true);
        ctx.save();
        if (spriteSonoAnime) {
          ctx.drawImage(spriteSonoAnime, 16, 4, 64, 52, sx - 24, sy - 34, 48, 36);
        }
        ctx.restore();
      } else {
        const spriteSono = criarSpriteGBA(id, 'down', 0, true);
        ctx.save();
        ctx.drawImage(spriteSono, 0, 0, 32, 24, sx - 20, sy - 30, 40, 30);
        ctx.restore();
      }

      ctx.fillStyle = isAnimeSleep ? '#E2E8F0' : '#FFFFFF';
      ctx.fillRect(camaSono.x + 6, camaSono.y + 34, camaSono.w - 12, 5);
      ctx.fillStyle = camaSono.cor;
      ctx.fillRect(camaSono.x + 6, camaSono.y + 39, camaSono.w - 12, 28);
      if (isHQSleep) {
        ctx.strokeStyle = '#090D16';
        ctx.lineWidth = 2;
        ctx.strokeRect(camaSono.x + 6, camaSono.y + 34, camaSono.w - 12, 33);
        window.GruppeQuadrinhosHQ.desenharCrachaAgenteHQ(ctx, sx, sy + 16, id, ag.nome, ag.cor, null, false);
      } else if (isAnimeSleep) {
        ctx.strokeStyle = '#22D3EE';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(camaSono.x + 6, camaSono.y + 34, camaSono.w - 12, 33);
        window.GruppeAnimeCyber.desenharCrachaAgenteAnime(ctx, sx, sy + 16, id, ag.nome, ag.cor, null, false);
      } else {
        const tagW = 68;
        const tagH = 15;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(sx - tagW / 2, sy - 50, tagW, tagH);
        ctx.strokeStyle = ag.cor;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sx - tagW / 2, sy - 50, tagW, tagH);
        ctx.fillStyle = ag.cor;
        ctx.font = 'bold 8.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${id} ${ag.nome}`, sx, sy - 39);
      }

      if (prefereMovimentoReduzido()) {
        ctx.fillStyle = '#475569';
        ctx.font = 'bold 10px monospace';
        ctx.fillText('💤', sx + 22, sy - 24);
      } else if (!apenasDesenhar && globalTick % 55 === 0) {
        adicionarParticula(sx + 18, sy - 24, 0.14, -0.35, 'texto', '#64748B', 'Zzz', 52);
      }
      continue;
    }

    ag.renderX = ag.x;
    ag.renderY = ag.y;

    // Pula desenho se o agente (com balão) estiver fora da janela visível da câmera
    const camMinX = camera.x - 120;
    const camMaxX = camera.x + VIEWPORT_WIDTH + 120;
    if (px < camMinX || px > camMaxX) {
      continue;
    }

    // Aura de atuação paralela / agente dedicado sob os pés
    if (infoModo.ativo) {
      ctx.save();
      ctx.strokeStyle = infoModo.modo === 'swarm' ? '#0284C7' : '#7C3AED';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.ellipse(px, ag.y + 12, 22 + Math.sin(globalTick * 0.14) * 1.5, 9.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Destaque circular se estiver selecionado pelo usuário
    if (agenteSelecionadoId === id) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(px, ag.y + 12, 20 + Math.sin(globalTick * 0.15) * 2, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Sombra oval sob os pés (+ reflexo especular em tempo real no piso polido do modo Anime)
    const isHQAgente = isModoQuadrinhosHQ();
    const isAnimeAgente = isModoAnimeCyber();

    // Piscada natural assíncrona entre os agentes (6 frames a cada ~3 segundos)
    const blinkSeed = (parseInt(id.slice(-1), 10) || 1) * 37;
    const isBlinking = !emMovimento && ((globalTick + blinkSeed) % 175 < 6);

    const spriteCanvas = isHQAgente
      ? window.GruppeQuadrinhosHQ.obterSpriteAgenteHQ(id, ag.dir, ag.walkFrame, isBlinking)
      : (isAnimeAgente
        ? window.GruppeAnimeCyber.obterSpriteAgenteAnime(id, ag.dir, ag.walkFrame, isBlinking)
        : criarSpriteGBA(id, ag.dir, ag.walkFrame, isBlinking));
    const sw = (isHQAgente || isAnimeAgente) ? 52 : 44;
    const sh = (isHQAgente || isAnimeAgente) ? 72 : 66;

    if (isAnimeAgente && window.GruppeAnimeCyber?.desenharSombraContatoEReflexoAnime) {
      window.GruppeAnimeCyber.desenharSombraContatoEReflexoAnime(ctx, spriteCanvas, px, py, ag.y, sw, sh);
    } else {
      ctx.fillStyle = isHQAgente ? '#090D16' : (isAnimeAgente ? 'rgba(6, 10, 26, 0.56)' : 'rgba(15, 23, 42, 0.24)');
      ctx.beginPath();
      ctx.ellipse(px + (isHQAgente ? 2 : 0), ag.y + 13, 15, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const isFlashing = noRingue && (
      (isPrimeiroLutador && batalhaGBA.flashAlex > 0 && batalhaGBA.flashAlex % 2 === 0) ||
      (!isPrimeiroLutador && batalhaGBA.flashSofia > 0 && batalhaGBA.flashSofia % 2 === 0)
    );

    ctx.save();
    if (isFlashing) {
      ctx.filter = 'brightness(2.8) contrast(0.5)';
    }
    ctx.drawImage(spriteCanvas, px - sw / 2, py - sh + 18, sw, sh);
    ctx.restore();

    if (!emMovimento && noRingue) {
      const dir = isPrimeiroLutador ? 1 : -1;
      const gloveX = px + dir * 15;
      const gloveY = py - 15;
      ctx.fillStyle = '#181820';
      ctx.fillRect(gloveX - 7, gloveY - 6, 13, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(gloveX - (dir > 0 ? 6 : -3), gloveY - 4, 3, 8);
      ctx.fillStyle = isPrimeiroLutador ? '#2563EB' : '#DC2626';
      ctx.fillRect(gloveX - 4, gloveY - 5, 9, 10);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(gloveX - 2, gloveY - 4, 3, 3);
    } else if (!emMovimento && noPingPong) {
      const dir = isPrimeiroMesa ? 1 : -1;
      const swing = (isPrimeiroMesa ? pingPong.alexSwing : pingPong.sofiaSwing) > 0 ? dir * 6 : 0;
      const rx = px + dir * 16 + swing;
      const ry = py - 13;
      ctx.fillStyle = '#78350F';
      ctx.fillRect(rx - dir * 5, ry + 2, 4, 3);
      ctx.fillStyle = '#181820';
      ctx.fillRect(rx - 5, ry - 6, 10, 10);
      ctx.fillStyle = isPrimeiroMesa ? '#DC2626' : '#0047BB';
      ctx.fillRect(rx - 4, ry - 5, 8, 8);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(rx - 3, ry - 4, 2, 3);
    } else if (!emMovimento && tomandoCafe) {
      desenharCanecaCafeMao(px, py, ag.cor);
    } else if (colab && colab.status === 'atendendo') {
      desenharCelularMao(px, py);
      if (!apenasDesenhar && !emMovimento && globalTick % 220 === 0) {
        const pontosMoveis = [
          { x: 565, y: 270 },
          { x: 310, y: 256 },
          { x: 585, y: 186 }
        ];
        const prox = pontosMoveis[Math.floor(globalTick / 220) % pontosMoveis.length];
        if (Math.hypot(prox.x - ag.x, prox.y - ag.y) > 12) {
          ag.targetX = prox.x;
          ag.targetY = prox.y;
          ag.pathQueue = calcularWaypoints(ag.x, ag.y, prox.x, prox.y);
        }
      }
    } else if (colab && colab.status === 'consultando') {
      desenharTabletMao(px, py);
    }

    const naBancada = agenteUsandoBancada(colab, emOcioso, emMovimento);
    const noFliperama = agenteUsandoFliperama(ag, colab, emOcioso, stOcioso, emMovimento);
    const naMesaReuniao = !emMovimento && (
      colab.status === 'reuniao' ||
      colab.status === 'holograma' ||
      (colab.local === 'mesa_reuniao' && Math.hypot(ag.x - 318, ag.y - 600) <= 170)
    );
    const naReuniaoAssentoInferior = naMesaReuniao && ag.y >= 628;
    const crachaAbaixo = naBancada || noFliperama || naReuniaoAssentoInferior;
    const balaoAbaixo = naBancada || noFliperama || naReuniaoAssentoInferior;

    let dxBalaoRadial = 0;
    let dxCracha = 0;
    if (naMesaReuniao) {
      if (ag.x <= 210) dxBalaoRadial = -74;
      else if (ag.x >= 425) dxBalaoRadial = 74;
      else if (naReuniaoAssentoInferior) dxBalaoRadial = ag.x < 318 ? -58 : 58;
      else if (ag.x < 285) dxBalaoRadial = -52;
      else if (ag.x > 350) dxBalaoRadial = 52;
    } else if (noFliperama) {
      const infoArcade = obterJogadoresFliperamaAtivos();
      if (infoArcade.modo === '2p' && infoArcade.jogadores.length === 2) {
        const ehP1Arcade = ag.x < FLIPERAMA_POS.solo.x || infoArcade.jogadores[0] === id;
        dxCracha = ehP1Arcade ? -22 : 22;
        dxBalaoRadial = ehP1Arcade ? -74 : 74;
      }
    }

    const opcoesCracha = { abaixo: crachaAbaixo, dx: dxCracha };
    const opcoesBalao = {
      abaixo: balaoAbaixo,
      dx: dxBalaoRadial,
      offsetAbaixo: crachaAbaixo ? 36 : ((isHQAgente || isAnimeAgente) ? 38 : 23)
    };

    if (isHQAgente) {
      window.GruppeQuadrinhosHQ.desenharCrachaAgenteHQ(ctx, px, py, id, ag.nome, ag.cor, infoModo, opcoesCracha);
    } else if (isAnimeAgente) {
      window.GruppeAnimeCyber.desenharCrachaAgenteAnime(ctx, px, py, id, ag.nome, ag.cor, infoModo, opcoesCracha);
    } else {
      const tagW = 68;
      const tagH = 15;
      const tagX = Math.round(px - tagW / 2 + dxCracha);
      const tagY = crachaAbaixo ? py + 15 : py - 50;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(tagX, tagY, tagW, tagH);
      ctx.strokeStyle = ag.cor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tagX, tagY, tagW, tagH);

      ctx.fillStyle = ag.cor;
      ctx.font = 'bold 8.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${id} ${ag.nome}`, tagX + tagW / 2, tagY + 11);

      if (infoModo.ativo) {
        const badgeX = tagX + tagW + 2;
        ctx.fillStyle = infoModo.modo === 'swarm' ? '#0284C7' : '#7C3AED';
        ctx.fillRect(badgeX, tagY, 15, tagH);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1;
        ctx.strokeRect(badgeX, tagY, 15, tagH);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 9px "JetBrains Mono", monospace';
        ctx.fillText(infoModo.modo === 'swarm' ? '⚡' : '◆', badgeX + 7.5, tagY + 11);
      }
    }

    if (ag.emoteTimer > 0) {
      if (!apenasDesenhar) ag.emoteTimer--;
      if (isHQAgente) {
        window.GruppeQuadrinhosHQ.desenharEmoteBubbleHQ(ctx, px, py, ag.emote, opcoesBalao, globalTick);
      } else if (isAnimeAgente) {
        window.GruppeAnimeCyber.desenharEmoteBubbleAnime(ctx, px, py, ag.emote, opcoesBalao, globalTick);
      } else {
        desenharEmoteBubbleGBA(px, py, ag.emote, opcoesBalao);
      }
    } else if (!noRingue && !emMovimento && fullText) {
      if (isHQAgente) {
        window.GruppeQuadrinhosHQ.desenharTextBoxAgenteHQ(ctx, px, py, id, ag.nome, ag.cor, fullText, ag.typedLen, opcoesBalao, WORLD_WIDTH);
      } else if (isAnimeAgente) {
        window.GruppeAnimeCyber.desenharTextBoxAgenteAnime(ctx, px, py, id, ag.nome, ag.cor, fullText, ag.typedLen, opcoesBalao, WORLD_WIDTH);
      } else {
        desenharTextBoxAgenteGBA(px, py, id, ag.nome, ag.cor, fullText, ag.typedLen, opcoesBalao);
      }
    }
  }
}

function atualizarLogicaParticulasTick() {
  for (let i = particulas.length - 1; i >= 0; i--) {
    const p = particulas[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vida--;
    if (p.vida <= 0) {
      particulas.splice(i, 1);
    }
  }
}

function atualizarEDesenharParticulas(opcoes = {}) {
  const apenasDesenhar = opcoes?.atualizarLogica === false;
  const camMinX = camera.x - 40;
  const camMaxX = camera.x + VIEWPORT_WIDTH + 40;

  for (let i = particulas.length - 1; i >= 0; i--) {
    const p = particulas[i];
    if (!apenasDesenhar) {
      p.x += p.vx;
      p.y += p.vy;
      p.vida--;
      if (p.vida <= 0) {
        particulas.splice(i, 1);
        continue;
      }
    }
    if (p.x < camMinX || p.x > camMaxX) continue;

    const alpha = Math.max(0, p.vida / p.maxVida);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (p.tipo === 'texto' || p.tipo === 'star' || p.tipo === 'vapor') {
      ctx.fillStyle = p.cor;
      ctx.font = 'bold 9.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.texto, p.x, p.y);
    } else {
      ctx.fillStyle = p.cor;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ── 10. Cache Offscreen de Cenário + Simulação Fixa 60Hz + Loop com deltaTime ─
let staticWorldCanvas = null;
let staticWorldKey = '';

function limparCacheSpritesGBA() {
  Object.keys(SPRITE_CACHE).forEach((k) => {
    delete SPRITE_CACHE[k];
  });
}

function obterChaveRenderizador(estiloChave) {
  if (estiloChave === true || estiloChave === 'hq' || estiloChave === 'quadrinhos') {
    return window.GruppeQuadrinhosHQ ? 'hq' : 'gba';
  }
  if (estiloChave === 'anime' || estiloChave === 'cyberpunk') {
    return window.GruppeAnimeCyber ? 'anime' : 'gba';
  }
  return 'gba';
}

const RENDERIZADORES = {
  gba: {
    desenharCenarioEstatico(sCtx) {
      desenharPisoCleanGBA();
      desenharParedeSuperiorPanoramica();
      desenharFeixesLuzJanelas();
      desenharDivisoriasEPortas25D();

      desenharMesaTrabalhoGBA(52, 124, 'Bancada Alex', '#0047BB', false, { emitirParticulas: false });
      desenharMesaTrabalhoGBA(252, 124, 'Bancada Sofia', '#059669', false, { emitirParticulas: false });
      desenharMesaTrabalhoGBA(452, 124, 'Bancada Helena', '#7C3AED', false, { emitirParticulas: false });
      desenharMesaTrabalhoGBA(52, 272, 'Bancada Marcus', '#D97706', false, { emitirParticulas: false });
      desenharMesaTrabalhoGBA(252, 272, 'Bancada Maya', '#DB2777', false, { emitirParticulas: false });
      desenharMesaTrabalhoGBA(452, 272, 'Bancada Dante', '#EA580C', false, { emitirParticulas: false });

      const estadoPrev = estadoAtual;
      estadoAtual = { ...estadoAtual, colaboradores: {} };
      try {
        desenharSalaReuniaoGBA();
      } finally {
        estadoAtual = estadoPrev;
      }

      desenharLoungePingPongGBA({ atualizarLogica: false });
      desenharRingueBoxeBaseGBA();
      desenharDormitorioGBA();
      desenharPlantaGBA(18, 96);
      desenharPlantaGBA(594, 372);
      desenharBebedouroGBA(602, 92);
      desenharPlantaGBA(18, 705);
      desenharPlantaGBA(1160, 372);
    },
    desenharJanelaPanoramica(_ctx, wx, ww, idx, faseDia, _globalTick, cor) {
      desenharJanelaPanoramicaGBA(wx, ww, idx, faseDia, cor);
    },
    desenharRelogioPonteiros() {
      desenharRelogioPonteirosGBA();
    },
    desenharQuadroQa(_ctx, _globalTick, qaInfo, hovered) {
      desenharQuadroQaGBA(qaInfo, hovered);
    },
    desenharPainelLanetteDinamico() {
      desenharPainelLanetteDinamicoGBA();
    },
    desenharMesaTrabalhoAtivaOverlay(_ctx, x, y, cor) {
      desenharMesaTrabalhoAtivaOverlayGBA(x, y, cor);
    },
    desenharSalaReuniaoDinamica() {
      desenharHologramaSalaReuniaoGBA();
      desenharBaseProjetorIAAoPiso();
    },
    desenharLoungeDinamico() {
      desenharLoungeDinamicoGBA();
    },
    desenharRingueFrente() {
      desenharRingueBoxeFrenteEHUDBatalha({ atualizarLogica: false });
    },
    limparCacheSprites: limparCacheSpritesGBA
  },
  hq: {
    desenharCenarioEstatico(sCtx, faseDia) {
      const hq = window.GruppeQuadrinhosHQ;
      hq.desenharPisoCleanHQ(sCtx, WORLD_WIDTH, WORLD_HEIGHT);
      hq.desenharParedeSuperiorPanoramicaHQ(sCtx, WORLD_WIDTH, faseDia, 0);
      desenharFeixesLuzJanelas();
      hq.desenharDivisoriasEPortasHQ(sCtx, WORLD_HEIGHT);

      hq.desenharMesaTrabalhoHQ(sCtx, 52, 124, 'Bancada Alex', '#0047BB', false, faseDia, 0, null);
      hq.desenharMesaTrabalhoHQ(sCtx, 252, 124, 'Bancada Sofia', '#059669', false, faseDia, 0, null);
      hq.desenharMesaTrabalhoHQ(sCtx, 452, 124, 'Bancada Helena', '#7C3AED', false, faseDia, 0, null);
      hq.desenharMesaTrabalhoHQ(sCtx, 52, 272, 'Bancada Marcus', '#D97706', false, faseDia, 0, null);
      hq.desenharMesaTrabalhoHQ(sCtx, 252, 272, 'Bancada Maya', '#DB2777', false, faseDia, 0, null);
      hq.desenharMesaTrabalhoHQ(sCtx, 452, 272, 'Bancada Dante', '#EA580C', false, faseDia, 0, null);

      hq.desenharSalaReuniaoHQ(sCtx, { colaboradores: {} }, 0);
      hq.desenharLoungePingPongHQ(
        sCtx, 0, pingPong, ['AGT-001', 'AGT-002'], false, {}, null, null,
        { prontos: false, modo: '1p', jogadores: [] }, FLIPERAMA_POS, fliperamaState,
        { atualizarLogica: false }
      );
      hq.desenharRingueBoxeBaseHQ(sCtx);
      hq.desenharDormitorioHQ(sCtx, CAMAS_DORMITORIO, desenharMicroAcessorioCriadoMudo);
      hq.desenharPlantaHQ(sCtx, 18, 96);
      hq.desenharPlantaHQ(sCtx, 594, 372);
      hq.desenharBebedouroHQ(sCtx, 602, 92, 1);
      hq.desenharPlantaHQ(sCtx, 18, 705);
      hq.desenharPlantaHQ(sCtx, 1160, 372);
    },
    desenharJanelaPanoramica(targetCtx, wx, ww, idx, faseDia, tick, cor) {
      window.GruppeQuadrinhosHQ.desenharJanelaPanoramicaHQ(targetCtx, wx, ww, idx, faseDia, tick, cor);
    },
    desenharRelogioPonteiros(targetCtx) {
      window.GruppeQuadrinhosHQ.desenharRelogioPonteirosHQ(targetCtx);
    },
    desenharQuadroQa(targetCtx, tick, qaInfo, hovered) {
      window.GruppeQuadrinhosHQ.desenharQuadroQaHQ(targetCtx, tick, qaInfo, hovered);
    },
    desenharPainelLanetteDinamico(targetCtx, tick, buildTelemetry) {
      window.GruppeQuadrinhosHQ.desenharPainelLanetteDinamicoHQ(targetCtx, tick, buildTelemetry);
    },
    desenharMesaTrabalhoAtivaOverlay(targetCtx, x, y, cor, tick) {
      window.GruppeQuadrinhosHQ.desenharMesaTrabalhoAtivaOverlayHQ(targetCtx, x, y, cor, tick);
    },
    desenharSalaReuniaoDinamica(targetCtx, estado, tick, projetorPos, intensidadeHolo) {
      const hq = window.GruppeQuadrinhosHQ;
      hq.desenharHologramaSalaReuniaoHQ(targetCtx, estado, tick);
      hq.desenharBaseProjetorIAAoPisoHQ(targetCtx, projetorPos, intensidadeHolo, tick);
    },
    desenharLoungeDinamico(targetCtx, args) {
      window.GruppeQuadrinhosHQ.desenharLoungeDinamicoHQ(
        targetCtx,
        args.globalTick,
        args.pingPong,
        args.duplaPingPong,
        args.jogando,
        args.agentesRender,
        args.infoFliperama,
        args.fliperamaPos,
        args.fliperamaState
      );
    },
    desenharRingueFrente(targetCtx, args) {
      window.GruppeQuadrinhosHQ.desenharRingueBoxeFrenteEHUDBatalhaHQ(
        targetCtx,
        args.globalTick,
        args.prontos,
        args.sparAtivo,
        args.duplaRingue,
        args.agentesRender,
        args.estadoAtual,
        args.batalhaGBA,
        args.AudioGBA,
        args.adicionarParticula,
        { atualizarLogica: false }
      );
    },
    limparCacheSprites() {
      window.GruppeQuadrinhosHQ?.limparCacheSpritesHQ?.();
    }
  },
  anime: {
    desenharCenarioEstatico(sCtx, faseDia) {
      const anime = window.GruppeAnimeCyber;
      anime.desenharPisoAnime(sCtx, WORLD_WIDTH, WORLD_HEIGHT);
      anime.desenharParedeSuperiorPanoramicaAnime(sCtx, WORLD_WIDTH, faseDia, 0);
      desenharFeixesLuzJanelas();
      anime.desenharDivisoriasEPortasAnime(sCtx, WORLD_HEIGHT);

      anime.desenharMesaTrabalhoAnime(sCtx, 52, 124, 'Bancada Alex', '#2563EB', false, faseDia, 0, 'AGT-001');
      anime.desenharMesaTrabalhoAnime(sCtx, 252, 124, 'Bancada Sofia', '#10B981', false, faseDia, 0, 'AGT-002');
      anime.desenharMesaTrabalhoAnime(sCtx, 452, 124, 'Bancada Helena', '#7C3AED', false, faseDia, 0, 'AGT-003');
      anime.desenharMesaTrabalhoAnime(sCtx, 52, 272, 'Bancada Marcus', '#D97706', false, faseDia, 0, 'AGT-004');
      anime.desenharMesaTrabalhoAnime(sCtx, 252, 272, 'Bancada Maya', '#DB2777', false, faseDia, 0, 'AGT-005');
      anime.desenharMesaTrabalhoAnime(sCtx, 452, 272, 'Bancada Dante', '#EA580C', false, faseDia, 0, 'AGT-007');

      anime.desenharSalaReuniaoAnime(sCtx, { colaboradores: {} }, 0, faseDia);
      anime.desenharLoungePingPongAnime(
        sCtx, 0, pingPong, ['AGT-001', 'AGT-002'], false, {}, null,
        { prontos: false, modo: '1p', jogadores: [] }, FLIPERAMA_POS, fliperamaState,
        { atualizarLogica: false, faseDia }
      );
      anime.desenharRingueBoxeBaseAnime(sCtx);
      anime.desenharDormitorioAnime(sCtx, CAMAS_DORMITORIO, desenharMicroAcessorioCriadoMudo, faseDia);
      anime.desenharPlantaAnime(sCtx, 18, 96);
      anime.desenharPlantaAnime(sCtx, 594, 372);
      anime.desenharBebedouroAnime(sCtx, 602, 92, 1);
      anime.desenharPlantaAnime(sCtx, 18, 705);
      anime.desenharPlantaAnime(sCtx, 1160, 372);
    },
    desenharJanelaPanoramica(targetCtx, wx, ww, idx, faseDia, tick, cor, opcoes) {
      window.GruppeAnimeCyber.desenharJanelaPanoramicaAnime(targetCtx, wx, ww, idx, faseDia, tick, cor, opcoes);
    },
    desenharRelogioPonteiros(targetCtx) {
      window.GruppeAnimeCyber.desenharRelogioPonteirosAnime(targetCtx);
    },
    desenharQuadroQa(targetCtx, tick, qaInfo, hovered) {
      window.GruppeAnimeCyber.desenharQuadroQaAnime(targetCtx, tick, qaInfo, hovered);
    },
    desenharPainelLanetteDinamico(targetCtx, tick, buildTelemetry) {
      window.GruppeAnimeCyber.desenharPainelLanetteDinamicoAnime(targetCtx, tick, buildTelemetry);
    },
    desenharMesaTrabalhoAtivaOverlay(targetCtx, x, y, cor, tick) {
      window.GruppeAnimeCyber.desenharMesaTrabalhoAtivaOverlayAnime(targetCtx, x, y, cor, tick);
    },
    desenharSalaReuniaoDinamica(targetCtx, estado, tick, projetorPos, intensidadeHolo) {
      const anime = window.GruppeAnimeCyber;
      anime.desenharHologramaSalaReuniaoAnime(targetCtx, estado, tick);
      anime.desenharBaseProjetorIAAoPisoAnime(targetCtx, projetorPos, intensidadeHolo, tick);
    },
    desenharLoungeDinamico(targetCtx, args) {
      window.GruppeAnimeCyber.desenharLoungeDinamicoAnime(
        targetCtx,
        args.globalTick,
        args.pingPong,
        args.duplaPingPong,
        args.jogando,
        args.agentesRender,
        args.infoFliperama,
        args.fliperamaPos,
        args.fliperamaState
      );
    },
    desenharLoungeFrente(targetCtx, args) {
      window.GruppeAnimeCyber?.desenharOclusaoLoungeAnime?.(targetCtx, args.agentesRender);
    },
    desenharTrilhasNeurais(targetCtx, args) {
      window.GruppeAnimeCyber?.desenharTrilhasNeuraisAnime?.(targetCtx, args);
    },
    desenharCutIn(targetCtx, viewW, viewH, args) {
      return window.GruppeAnimeCyber?.desenharCutInAnime?.(targetCtx, viewW, viewH, args) || false;
    },
    desenharRingueFrente(targetCtx, args) {
      window.GruppeAnimeCyber.desenharRingueBoxeFrenteEHUDBatalhaAnime(
        targetCtx,
        args.globalTick,
        args.prontos,
        args.sparAtivo,
        args.duplaRingue,
        args.agentesRender,
        args.estadoAtual,
        args.batalhaGBA,
        args.AudioGBA,
        args.adicionarParticula,
        { atualizarLogica: false }
      );
    },
    limparCacheSprites() {
      window.GruppeAnimeCyber?.limparCacheSpritesAnime?.();
    }
  }
};

function obterRenderizador(estiloChave) {
  return RENDERIZADORES[obterChaveRenderizador(estiloChave)] || RENDERIZADORES.gba;
}

function limparCachesSpritesInativos(estiloAtivo) {
  const chaveAtiva = obterChaveRenderizador(estiloAtivo);
  ['gba', 'hq', 'anime'].forEach((k) => {
    if (k !== chaveAtiva) {
      RENDERIZADORES[k].limparCacheSprites();
    }
  });
  staticWorldKey = '';
}

function comContextoCanvas(tempCtx, fn) {
  const prevCtx = ctx;
  ctx = tempCtx;
  try {
    return fn();
  } finally {
    ctx = prevCtx;
  }
}

function obterCacheCenarioEstatico(estiloChave, faseDia) {
  if (!staticWorldCanvas) {
    staticWorldCanvas = document.createElement('canvas');
    staticWorldCanvas.width = WORLD_WIDTH;
    staticWorldCanvas.height = WORLD_HEIGHT;
  }
  const modo = obterChaveRenderizador(estiloChave);
  const key = `${modo}|${faseDia}`;
  if (staticWorldKey === key) return staticWorldCanvas;

  const sCtx = staticWorldCanvas.getContext('2d');
  sCtx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  const renderizador = RENDERIZADORES[modo] || RENDERIZADORES.gba;

  comContextoCanvas(sCtx, () => {
    renderizador.desenharCenarioEstatico(sCtx, faseDia);
  });

  staticWorldKey = key;
  return staticWorldCanvas;
}

function desenharRelogioPonteirosGBA() {
  const rcx = 554;
  const rcy = 40;
  const rr = 20;

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(rcx, rcy, rr - 2, 0, Math.PI * 2);
  ctx.fill();

  for (let h = 0; h < 12; h++) {
    const ang = (h / 12) * Math.PI * 2 - Math.PI / 2;
    const isCardeal = h % 3 === 0;
    const rIn = isCardeal ? rr - 5.5 : rr - 4;
    const rOut = rr - 2;
    ctx.strokeStyle = isCardeal ? '#0047BB' : '#94A3B8';
    ctx.lineWidth = isCardeal ? 1.6 : 1;
    ctx.beginPath();
    ctx.moveTo(rcx + Math.cos(ang) * rIn, rcy + Math.sin(ang) * rIn);
    ctx.lineTo(rcx + Math.cos(ang) * rOut, rcy + Math.sin(ang) * rOut);
    ctx.stroke();
  }

  const agora = new Date();
  const horasReais = agora.getHours() % 12;
  const minutosReais = agora.getMinutes();
  const segundosReais = agora.getSeconds();
  const angHora = ((horasReais + minutosReais / 60) / 12) * Math.PI * 2 - Math.PI / 2;
  const angMin = ((minutosReais + segundosReais / 60) / 60) * Math.PI * 2 - Math.PI / 2;
  const angSeg = (segundosReais / 60) * Math.PI * 2 - Math.PI / 2;

  ctx.lineCap = 'round';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(rcx, rcy);
  ctx.lineTo(rcx + Math.cos(angHora) * 9, rcy + Math.sin(angHora) * 9);
  ctx.stroke();

  ctx.strokeStyle = '#2563EB';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(rcx, rcy);
  ctx.lineTo(rcx + Math.cos(angMin) * 13.5, rcy + Math.sin(angMin) * 13.5);
  ctx.stroke();

  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(rcx - Math.cos(angSeg) * 2.5, rcy - Math.sin(angSeg) * 2.5);
  ctx.lineTo(rcx + Math.cos(angSeg) * 14.5, rcy + Math.sin(angSeg) * 14.5);
  ctx.stroke();
  ctx.lineCap = 'butt';

  ctx.fillStyle = '#0047BB';
  ctx.beginPath();
  ctx.arc(rcx, rcy, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(rcx, rcy, 0.9, 0, Math.PI * 2);
  ctx.fill();
}

function obterTelemetriaBuildPainel() {
  const bridge = window.GruppeLiveChat?.obterTelemetriaIde?.();
  return {
    conectado: Boolean(bridge?.connected),
    errs: bridge?.telemetry?.diagnostics?.errors || 0
  };
}

function desenharPainelLanetteDinamicoGBA() {
  ctx.save();
  // Monitor superior de telemetria senoidal
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(1044, 19, 120, 21);
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(1048, 34);
  ctx.lineTo(1075, 29 + Math.sin(globalTick * 0.08) * 4);
  ctx.lineTo(1105, 31 + Math.cos(globalTick * 0.08) * 4);
  ctx.lineTo(1135, 26 + Math.sin(globalTick * 0.12) * 3.5);
  ctx.lineTo(1158, 24 + Math.cos(globalTick * 0.1) * 3.5);
  ctx.stroke();

  // Módulo Build Monitor integrado na faixa inferior do painel direito
  const { conectado, errs } = obterTelemetriaBuildPainel();
  const pulse = (Math.sin(globalTick * 0.12) + 1) * 0.5;
  ctx.fillStyle = '#090D16';
  ctx.fillRect(1044, 44, 120, 20);
  ctx.strokeStyle = errs > 0 ? '#EF4444' : (conectado ? '#22C55E' : '#38BDF8');
  ctx.lineWidth = 1.4;
  ctx.strokeRect(1044.5, 44.5, 119, 19);

  ctx.fillStyle = errs > 0
    ? `rgba(239, 68, 68, ${0.6 + pulse * 0.4})`
    : (conectado ? `rgba(34, 197, 94, ${0.6 + pulse * 0.4})` : `rgba(56, 189, 248, ${0.45 + pulse * 0.35})`);
  ctx.beginPath();
  ctx.arc(1054, 54, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = errs > 0 ? '#FCA5A5' : (conectado ? '#86EFAC' : '#BAE6FD');
  ctx.font = 'bold 8.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  const textoBuild = errs > 0 ? `BUILD: ${errs} ERRO(S)` : (conectado ? 'BUILD: LIMPO OK' : 'BUILD: STANDBY');
  ctx.fillText(textoBuild, 1062, 57);
  ctx.restore();
}

function desenharQuadroQaGBA(qaInfo = null, hovered = false) {
  if (!qaInfo || !qaInfo.habilitado) return;
  const x = 384;
  const y = 120;
  const w = 46;
  const h = 52;
  const total = Number(qaInfo.totalRecursos) || 0;
  const pendentes = Number(qaInfo.pendentesHomologacao) || 0;
  const ativo = total > 0;
  const pulse = (Math.sin(globalTick * 0.12) + 1) * 0.5;

  ctx.save();
  // Sombra projetada
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.fillRect(x + 2, y + h - 1, w, 5);

  // Pés do cavalete
  ctx.fillStyle = '#334155';
  ctx.fillRect(x + 8, y + h - 3, 4, 6);
  ctx.fillRect(x + w - 12, y + h - 3, 4, 6);

  // Pulso externo quando há recursos em testes
  if (ativo) {
    ctx.strokeStyle = pendentes > 0
      ? `rgba(16, 185, 129, ${0.35 + pulse * 0.55})`
      : `rgba(56, 189, 248, ${0.35 + pulse * 0.45})`;
    ctx.lineWidth = 3.5;
    ctx.strokeRect(x - 2, y - 2, w + 4, h);
  }

  // Corpo da prancheta/quadro
  ctx.fillStyle = ativo ? '#ECFDF5' : '#F8FAFC';
  ctx.fillRect(x, y, w, h - 4);
  ctx.strokeStyle = ativo ? '#059669' : '#64748B';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h - 4);

  // Cabeçalho QA LOG
  ctx.fillStyle = ativo ? (pendentes > 0 ? '#059669' : '#0284C7') : '#475569';
  ctx.fillRect(x, y, w, 12);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 7.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('QA LOG', x + w / 2, y + 9);

  // Mini checkboxes no quadro
  for (let i = 0; i < 3; i++) {
    const ly = y + 18 + i * 9;
    ctx.fillStyle = ativo ? (i === 0 ? '#10B981' : '#F59E0B') : '#CBD5E1';
    ctx.fillRect(x + 6, ly, 5, 5);
    ctx.fillStyle = '#64748B';
    ctx.fillRect(x + 14, ly + 1.5, 24 - (i % 2) * 5, 2);
  }

  // Badge numérico pulsante
  if (ativo) {
    const bx = x + w - 2;
    const by = y;
    const br = 8 + pulse * 1;
    ctx.fillStyle = pendentes > 0 ? '#F59E0B' : '#10B981';
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 8.5px "JetBrains Mono", monospace';
    ctx.fillText(String(total > 9 ? '9+' : total), bx, by + 3);
  }

  if (hovered) {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x - 2, y - 2, w + 4, h);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(x - 30, y + h + 2, 106, 17);
    ctx.fillStyle = '#6EE7B7';
    ctx.font = 'bold 8.5px "JetBrains Mono", monospace';
    ctx.fillText(`🧪 Prancheta QA (${total})`, x + w / 2, y + h + 13);
  }
  ctx.restore();
}

function desenharHologramaSalaReuniaoGBA() {
  const noraColab = estadoAtual.colaboradores?.['AGT-006'];
  const algumEmHolograma = Object.values(estadoAtual.colaboradores || {}).some((c) => c && c.status === 'holograma');
  const hologramaAtivo = algumEmHolograma || (noraColab && noraColab.local === 'mesa_reuniao' && noraColab.status === 'reuniao');
  if (!hologramaAtivo) return;

  const cx = 318;
  const cy = 600;
  const pulse = (Math.sin(globalTick * 0.12) + 1) * 0.5;
  const floatY = Math.sin(globalTick * 0.08) * 3;

  ctx.save();
  ctx.fillStyle = '#22D3EE';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 18 + pulse * 4, 9 + pulse * 2, 0, 0, Math.PI * 2);
  ctx.fill();

  const beamGrad = ctx.createLinearGradient(cx, cy, cx, cy - 58);
  beamGrad.addColorStop(0, 'rgba(34, 211, 238, 0.48)');
  beamGrad.addColorStop(0.6, 'rgba(6, 182, 212, 0.22)');
  beamGrad.addColorStop(1, 'rgba(34, 211, 238, 0.02)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 12, cy);
  ctx.lineTo(cx - 34, cy - 56);
  ctx.lineTo(cx + 34, cy - 56);
  ctx.lineTo(cx + 12, cy);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = `rgba(103, 232, 249, ${0.45 + pulse * 0.35})`;
  ctx.lineWidth = 1.2;
  for (let r = 0; r < 3; r++) {
    const ry = cy - 12 - ((globalTick * 0.6 + r * 14) % 42);
    const rw = 14 + ((cy - ry) * 0.35);
    ctx.beginPath();
    ctx.ellipse(cx, ry, rw, 4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const hx = Math.round(cx);
  const hy = Math.round(cy - 32 + floatY);
  ctx.fillStyle = `rgba(6, 182, 212, ${0.75 + pulse * 0.2})`;
  ctx.fillRect(hx - 11, hy + 2, 22, 10);
  ctx.fillStyle = '#67E8F9';
  ctx.fillRect(hx - 7, hy - 11, 14, 12);
  ctx.fillStyle = '#ECFEFF';
  ctx.fillRect(hx - 4, hy - 7, 2, 2);
  ctx.fillRect(hx + 2, hy - 7, 2, 2);

  for (let b = -2; b <= 2; b++) {
    const barH = 3 + Math.abs(Math.sin(globalTick * 0.22 + b * 1.1)) * 6;
    ctx.fillRect(hx + b * 5 - 1, hy + 15 - barH, 2, barH);
  }

  const tagText = '📡 HOLO-CALL: VOCÊ';
  ctx.font = 'bold 9px "Courier New", monospace';
  const tw = ctx.measureText(tagText).width + 12;
  const tx = Math.round(hx - tw / 2);
  const ty = hy - 28;
  ctx.fillStyle = 'rgba(8, 51, 68, 0.88)';
  ctx.fillRect(tx, ty, tw, 13);
  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 1;
  ctx.strokeRect(tx, ty, tw, 13);
  ctx.fillStyle = '#67E8F9';
  ctx.textAlign = 'center';
  ctx.fillText(tagText, hx, ty + 9.5);
  ctx.textAlign = 'left';
  ctx.restore();
}

function desenharLoungeDinamicoGBA() {
  const [ppId1, ppId2] = obterDuplaPingPongAtiva() || ['AGT-001', 'AGT-002'];
  const ppNome1 = (agentesRender[ppId1]?.nome || 'ALEX').toUpperCase();
  const ppNome2 = (agentesRender[ppId2]?.nome || 'SOFIA').toUpperCase();
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(888, 106, 154, 26);
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2;
  ctx.strokeRect(888, 106, 154, 26);
  ctx.fillStyle = '#38BDF8';
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`🏓 ${ppNome1} ${pingPong.scoreAlex} x ${pingPong.scoreSofia} ${ppNome2}`, 965, 123);
  ctx.textAlign = 'left';

  const px = 860;
  const py = 195;
  const pw = 210;
  const ph = 90;
  const netX = px + pw / 2;

  if (estaoNaMesaPingPongEmDupla()) {
    // Limpa tampo da mesa antes de desenhar trilha e bolinha
    ctx.fillStyle = '#0284C7';
    ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = '#0369A1';
    ctx.fillRect(px + 4, py + 4, pw - 8, ph - 8);
    ctx.fillStyle = 'rgba(224, 242, 254, 0.12)';
    ctx.beginPath();
    ctx.moveTo(px + 30, py + 4);
    ctx.lineTo(px + 78, py + 4);
    ctx.lineTo(px + 42, py + ph - 4);
    ctx.lineTo(px + 6, py + ph - 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(px, py, pw, ph);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, py + ph / 2);
    ctx.lineTo(px + pw, py + ph / 2);
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.fillRect(netX - 2, py - 4, 4, ph + 8);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(netX - 1, py - 4, 2, ph + 8);

    const leftContact = 846;
    const rightContact = 1084;
    const t = Math.max(0, Math.min(1, (pingPong.x - leftContact) / (rightContact - leftContact)));
    const ballY = 240 - Math.abs(Math.cos(t * Math.PI * 2)) * 18;

    if (pingPong.x >= px && pingPong.x <= px + pw) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.beginPath();
      ctx.ellipse(pingPong.x, 240, 4, 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    pingPong.trail.forEach((pt, idx) => {
      ctx.fillStyle = `rgba(251, 146, 60, ${(idx + 1) / 10})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = '#FB923C';
    ctx.beginPath();
    ctx.arc(pingPong.x, ballY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(pingPong.x - 1.5, ballY - 1.5, 2, 2);
  } else {
    ctx.fillStyle = '#78350F';
    ctx.fillRect(px + 9, py + 21, 5, 3);
    ctx.fillStyle = '#181820';
    ctx.fillRect(px + 12, py + 13, 10, 10);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(px + 13, py + 14, 8, 8);

    ctx.fillStyle = '#78350F';
    ctx.fillRect(px + pw - 14, py + ph - 16, 5, 3);
    ctx.fillStyle = '#181820';
    ctx.fillRect(px + pw - 22, py + ph - 24, 10, 10);
    ctx.fillStyle = '#0047BB';
    ctx.fillRect(px + pw - 21, py + ph - 23, 8, 8);

    ctx.fillStyle = '#FB923C';
    ctx.beginPath();
    ctx.arc(netX + 10, py + ph / 2 - 6, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(netX + 9, py + ph / 2 - 7, 1.5, 1.5);
  }

  desenharFliperamaGBA({ atualizarLogica: false });
}

function avancarLogicaTick() {
  globalTick++;
  atualizarRotinaOciosa();
  atualizarProjetorIATick();

  // Emissão de partículas das bancadas ativas (60 Hz lógico)
  if (globalTick % 28 === 0) {
    const bancadas = [
      { x: 52,  y: 124, cor: '#0047BB', ativo: bancadaAtivaPorAgente('AGT-001') },
      { x: 252, y: 124, cor: '#059669', ativo: bancadaAtivaPorAgente('AGT-002') },
      { x: 452, y: 124, cor: '#7C3AED', ativo: bancadaAtivaPorAgente('AGT-003') },
      { x: 52,  y: 272, cor: '#D97706', ativo: bancadaAtivaPorAgente('AGT-004') },
      { x: 252, y: 272, cor: '#DB2777', ativo: bancadaAtivaPorAgente('AGT-005') },
      { x: 452, y: 272, cor: '#EA580C', ativo: bancadaAtivaPorAgente('AGT-007') }
    ];
    const simbolos = ['</>', '{ }', '✓', 'IPC', 'TS'];
    for (const b of bancadas) {
      if (b.ativo) {
        const sym = simbolos[Math.floor(Math.random() * simbolos.length)];
        adicionarParticula(b.x + 55 + (Math.random() * 30 - 15), b.y + 6, 0, -0.55, 'texto', b.cor, sym, 45);
      }
    }
  }

  // Vapor do Coffee Bar
  if (globalTick % 32 === 0) {
    const corVapor = isModoQuadrinhosHQ() ? 'rgba(15, 23, 42, 0.55)' : 'rgba(100, 116, 139, 0.50)';
    adicionarParticula(695, 108, 0.08, -0.42, 'vapor', corVapor, '☁', 38);
  }

  // Física do Ping-Pong
  if (estaoNaMesaPingPongEmDupla()) {
    const leftContact = 846;
    const rightContact = 1084;
    const isHQ = isModoQuadrinhosHQ();
    pingPong.x += pingPong.dir * pingPong.speed;
    if (pingPong.dir === 1 && pingPong.x >= rightContact) {
      pingPong.x = rightContact;
      pingPong.dir = -1;
      pingPong.sofiaSwing = 10;
      AudioGBA.playPing(false);
      if (isHQ) {
        adicionarParticula(rightContact, 236, -0.5, -0.5, 'texto', '#FACC15', 'PING!', 20);
      } else {
        adicionarParticula(rightContact, 236, -0.5, -0.5, 'spark', '#FBBF24', '', 14);
      }
      if (Math.random() < 0.25) pingPong.scoreSofia = (pingPong.scoreSofia + 1) % 10;
    } else if (pingPong.dir === -1 && pingPong.x <= leftContact) {
      pingPong.x = leftContact;
      pingPong.dir = 1;
      pingPong.alexSwing = 10;
      AudioGBA.playPing(true);
      if (isHQ) {
        adicionarParticula(leftContact, 236, 0.5, -0.5, 'texto', '#38BDF8', 'PONG!', 20);
      } else {
        adicionarParticula(leftContact, 236, 0.5, -0.5, 'spark', '#38BDF8', '', 14);
      }
      if (Math.random() < 0.25) pingPong.scoreAlex = (pingPong.scoreAlex + 1) % 10;
    }
    if (pingPong.alexSwing > 0) pingPong.alexSwing--;
    if (pingPong.sofiaSwing > 0) pingPong.sofiaSwing--;

    const t = Math.max(0, Math.min(1, (pingPong.x - leftContact) / (rightContact - leftContact)));
    const ballY = 240 - Math.abs(Math.cos(t * Math.PI * 2)) * 18;
    pingPong.trail.push({ x: pingPong.x, y: ballY });
    if (pingPong.trail.length > 6) pingPong.trail.shift();
  } else {
    pingPong.trail = [];
    pingPong.alexSwing = 0;
    pingPong.sofiaSwing = 0;
  }

  // Lógica do Fliperama
  const infoFliperama = obterJogadoresFliperamaAtivos();
  const jogandoArcade = infoFliperama.prontos && infoFliperama.jogadores.length > 0;
  if (jogandoArcade) {
    const modo2P = infoFliperama.modo === '2p' && infoFliperama.jogadores.length === 2;
    fliperamaState.scoreAtual = (fliperamaState.scoreAtual + (modo2P ? 7 : 4)) % 99900;
    if (globalTick % 42 === 0) {
      const textos = modo2P ? ['🕹️', 'COMBO!', '2P CO-OP!', '1UP!'] : ['🕹️', 'HIGH SCORE!', '1UP!', 'COMBO!'];
      const txt = textos[Math.floor(Math.random() * textos.length)];
      const corP = modo2P ? '#FB923C' : '#38BDF8';
      adicionarParticula(FLIPERAMA_POS.x + FLIPERAMA_POS.w / 2 + (Math.random() * 34 - 17), FLIPERAMA_POS.y + 4, 0, -0.6, 'texto', corP, txt, 46);
    }
    if (globalTick % 120 === 0) {
      AudioGBA.playArcadeBlip(modo2P);
    }
  }

  // Lógica da Batalha no Ringue
  if (estaoNoRingueProntos()) {
    const isSparAmistoso = Boolean(vidaOciosa.atividadeDupla && vidaOciosa.atividadeDupla.tipo === 'spar_ringue');
    const [lutador1, lutador2] = obterDuplaRingueAtiva() || ['AGT-001', 'AGT-002'];
    const nomeLutador1 = (agentesRender[lutador1]?.nome || 'ALEX').toUpperCase();
    const nomeLutador2 = (agentesRender[lutador2]?.nome || 'SOFIA').toUpperCase();
    const colab1 = estadoAtual.colaboradores?.[lutador1];
    const colab2 = estadoAtual.colaboradores?.[lutador2];
    const msgsDin = [];
    if (colab1?.tarefa_atual) msgsDin.push(`${nomeLutador1} vs ${nomeLutador2}: ${colab1.tarefa_atual}`.slice(0, 62));
    if (colab1?.progresso) msgsDin.push(`${nomeLutador1}: ${colab1.progresso}`.slice(0, 62));
    if (colab2?.progresso) msgsDin.push(`${nomeLutador2}: ${colab2.progresso}`.slice(0, 62));
    const listaMensagens = isSparAmistoso
      ? batalhaGBA.mensagensSpar
      : (msgsDin.length > 0 ? msgsDin : batalhaGBA.mensagensOficiais);

    batalhaGBA.tick++;
    if (batalhaGBA.flashAlex > 0) batalhaGBA.flashAlex--;
    if (batalhaGBA.flashSofia > 0) batalhaGBA.flashSofia--;
    if (batalhaGBA.tick % 95 === 0) {
      const vezPrimeiro = Math.floor(batalhaGBA.tick / 95) % 2 === 0;
      batalhaGBA.attacker = vezPrimeiro ? lutador1 : lutador2;
      batalhaGBA.msgIndex = (batalhaGBA.msgIndex + 1) % listaMensagens.length;
      AudioGBA.playHit();
      const isHQ = isModoQuadrinhosHQ();
      if (vezPrimeiro) {
        batalhaGBA.flashSofia = 14;
        batalhaGBA.hpSofia = batalhaGBA.hpSofia <= 28 ? 99 : batalhaGBA.hpSofia - 18;
        if (isHQ) {
          adicionarParticula(995, 565, 0, -0.7, 'texto', '#DC2626', '💥 POW!!', 32);
        } else {
          for (let i = 0; i < 6; i++) {
            adicionarParticula(995, 584, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, 'star', '#F59E0B', '★', 24);
          }
        }
      } else {
        batalhaGBA.flashAlex = 14;
        batalhaGBA.hpAlex = batalhaGBA.hpAlex <= 28 ? 99 : batalhaGBA.hpAlex - 16;
        if (isHQ) {
          adicionarParticula(875, 565, 0, -0.7, 'texto', '#2563EB', '⚡ CRASH!!', 32);
        } else {
          for (let i = 0; i < 6; i++) {
            adicionarParticula(875, 584, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, 'star', '#38BDF8', '★', 24);
          }
        }
      }
    }
  }

  atualizarLogicaAgentesTick();
  atualizarLogicaParticulasTick();
}

function desenharVaporCafeLounge() {
  // Vapor sutil subindo da estação de café do Lounge (Onda 4.5.5)
  const cx = isModoAnimeCyber() ? 677 : 696;
  const cy = isModoAnimeCyber() ? 94 : 116;
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const fase = ((globalTick * 0.035) + i * 0.33) % 1;
    const vx = cx + Math.sin((globalTick * 0.08) + i * 2.1) * 4 + (i - 1) * 5;
    const vy = cy - fase * 20;
    const alpha = (1 - fase) * 0.42;
    ctx.fillStyle = `rgba(241, 245, 249, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(vx, vy, 2.2 + fase * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function desenharAnelDestaqueAgente() {
  const alvoId = hoveredAgentId || sidebarHoveredAgentId || agenteSelecionadoId;
  if (!alvoId) return;
  const ag = agentesRender[alvoId];
  if (!ag) return;
  const ax = ag.renderX ?? ag.x;
  const ay = ag.renderY ?? ag.y;
  const pulse = (Math.sin(globalTick * 0.16) + 1) * 0.5;
  ctx.save();
  ctx.strokeStyle = ag.cor || '#38BDF8';
  ctx.lineWidth = 2.2;
  ctx.globalAlpha = 0.55 + pulse * 0.4;
  ctx.beginPath();
  ctx.ellipse(ax, ay + 4, 17 + pulse * 3, 7 + pulse * 1.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function desenharEmotesContextuais() {
  const agora = Date.now();
  for (const [id, info] of emotesContextuais.entries()) {
    if (agora > info.expiresAt) {
      emotesContextuais.delete(id);
      continue;
    }
    const ag = agentesRender[id];
    if (!ag) continue;
    const ax = ag.renderX ?? ag.x;
    const ay = (ag.renderY ?? ag.y) - 52 - Math.sin(globalTick * 0.14) * 3;
    desenharEmoteBubbleGBA(ax, ay, info.icone, false);
  }
}

function renderizarCena(dtScale = 1) {
  // Interpolação suave da câmera e zoom do mapa (normalizada por dtScale)
  const fatorCam = 1 - Math.pow(0.8, dtScale);
  if (prefereMovimentoReduzido()) {
    camera.zoom = camera.targetZoom;
  } else {
    camera.zoom += (camera.targetZoom - camera.zoom) * fatorCam;
    if (Math.abs(camera.targetZoom - camera.zoom) < 0.002) camera.zoom = camera.targetZoom;
  }
  const z = camera.zoom || 1;
  const alvoClamped = clampCamera(camera.targetX, camera.targetY, WORLD_WIDTH, WORLD_HEIGHT, VIEWPORT_WIDTH, VIEWPORT_HEIGHT, z);
  camera.targetX = alvoClamped.x;
  camera.targetY = alvoClamped.y;

  if (prefereMovimentoReduzido() || panDragState.active) {
    camera.x = camera.targetX;
    camera.y = camera.targetY;
  } else {
    camera.x += (camera.targetX - camera.x) * fatorCam;
    camera.y += (camera.targetY - camera.y) * fatorCam;
    if (Math.abs(camera.targetX - camera.x) < 0.4) camera.x = camera.targetX;
    if (Math.abs(camera.targetY - camera.y) < 0.4) camera.y = camera.targetY;
  }
  atualizarBotaoVisaoInicial();

  const camClamped = clampCamera(camera.x, camera.y, WORLD_WIDTH, WORLD_HEIGHT, VIEWPORT_WIDTH, VIEWPORT_HEIGHT, z);
  const camX = Math.round(camClamped.x);
  const camY = Math.round(camClamped.y);
  const effViewW = Math.ceil(VIEWPORT_WIDTH / z);
  const effViewH = Math.ceil(VIEWPORT_HEIGHT / z);
  const camRight = camX + effViewW;

  // Fundo sutil de grade cobrindo 100% do palco (evita espaço escuro morto em zoom < 1)
  const temaEscuro = document.body?.dataset?.theme === 'dark';
  ctx.fillStyle = temaEscuro ? '#0F172A' : '#E2E8F0';
  ctx.fillRect(0, 0, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

  ctx.save();
  ctx.scale(z, z);
  ctx.translate(-camX, -camY);

  const modoHQ = isModoQuadrinhosHQ();
  const modoAnime = isModoAnimeCyber();
  const faseAtualLoop = obterFaseDiaAtual();
  const estiloChave = obterChaveRenderizador(estiloVisualAtual);
  const renderizador = obterRenderizador(estiloChave);

  // 1. Cenário estático em cache offscreen (recortado exatamente para a área visível do mundo)
  const staticCanvas = obterCacheCenarioEstatico(estiloChave, faseAtualLoop);
  const srcX = Math.max(0, camX);
  const srcY = Math.max(0, camY);
  const srcW = Math.max(0, Math.min(WORLD_WIDTH - srcX, effViewW - Math.max(0, -camX)));
  const srcH = Math.max(0, Math.min(WORLD_HEIGHT - srcY, effViewH - Math.max(0, -camY)));
  if (srcW > 0 && srcH > 0) {
    ctx.drawImage(staticCanvas, srcX, srcY, srcW, srcH, srcX, srcY, srcW, srcH);
  }

  // 2. Elementos dinâmicos do cenário (apenas os visíveis na janela da câmera)
  const janelasVisiveis = [
    { wx: 254, idx: 0, cor: '#0047BB' },
    { wx: 740, idx: 1, cor: '#0047BB' },
    { wx: 1436, idx: 2, cor: '#475569' }
  ];
  const movimentoReduzidoLoop = prefereMovimentoReduzido();
  for (const j of janelasVisiveis) {
    if (j.wx + 265 >= camX && j.wx <= camRight) {
      renderizador.desenharJanelaPanoramica(ctx, j.wx, 260, j.idx, faseAtualLoop, globalTick, j.cor, {
        movimentoReduzido: movimentoReduzidoLoop
      });
    }
  }
  window.GruppeClima?.desenharClimaJanelas?.(ctx, janelasVisiveis, camX, camRight, globalTick, modoHQ, modoAnime);

  if (204 >= camX && 28 <= camRight) {
    const resumoKanban = window.GruppeKanban?.obterResumoVisual?.();
    if (resumoKanban) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.fillRect(30, 56, 172, 14);
      ctx.font = 'bold 8px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FDE68A';
      ctx.fillText(`💡${resumoKanban.ideias ?? 0}`, 52, 66);
      ctx.fillStyle = '#7DD3FC';
      ctx.fillText(`🚧${resumoKanban.emDesenvolvimento ?? 0}`, 94, 66);
      ctx.fillStyle = '#C4B5FD';
      ctx.fillText(`🧪${resumoKanban.emTestes ?? 0}`, 136, 66);
      ctx.fillStyle = '#FCA5A5';
      ctx.fillText(`🐛${resumoKanban.correcoes ?? 0}`, 178, 66);
      ctx.restore();
    }
    if (hoveredQuadroKanban) {
      ctx.save();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(26, 10, 180, 64);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(46, 76, 140, 18);
      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('📋 Abrir Quadro Kanban', 116, 88);
      ctx.restore();
    }
  }

  if (554 + 24 >= camX && 554 - 24 <= camRight) {
    renderizador.desenharRelogioPonteiros(ctx);
  }

  if (440 >= camX && 376 <= camRight) {
    const qaInfo = window.GruppeQA?.obterResumoVisual?.() || null;
    renderizador.desenharQuadroQa(ctx, globalTick, qaInfo, hoveredQuadroQa);
  }

  if (1172 >= camX && 1036 <= camRight) {
    renderizador.desenharPainelLanetteDinamico(ctx, globalTick, obterTelemetriaBuildPainel());
    if (hoveredTerminal) {
      ctx.save();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(1034, 12, 140, 60);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(1042, 74, 124, 18);
      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('🖥️ Abrir Nexus PC', 1104, 86);
      ctx.restore();
    }
  }

  if (camRight > 660 && camX < 740) {
    desenharVaporCafeLounge();
  }

  if (622 >= camX && 600 <= camRight && Math.floor(globalTick / 25) % 3 === 0) {
    ctx.fillStyle = '#FFFFFF';
    if (modoHQ) {
      ctx.beginPath();
      ctx.arc(612, 96 + (globalTick % 6), 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(611, 96 + (globalTick % 6), 2, 2);
    }
  }

  const bancadasAtivas = [
    { x: 52,  y: 124, cor: '#0047BB', ativo: bancadaAtivaPorAgente('AGT-001') },
    { x: 252, y: 124, cor: '#059669', ativo: bancadaAtivaPorAgente('AGT-002') },
    { x: 452, y: 124, cor: '#7C3AED', ativo: bancadaAtivaPorAgente('AGT-003') },
    { x: 52,  y: 272, cor: '#D97706', ativo: bancadaAtivaPorAgente('AGT-004') },
    { x: 252, y: 272, cor: '#DB2777', ativo: bancadaAtivaPorAgente('AGT-005') },
    { x: 452, y: 272, cor: '#EA580C', ativo: bancadaAtivaPorAgente('AGT-007') }
  ];
  for (const b of bancadasAtivas) {
    if (b.ativo && b.x + 115 >= camX && b.x <= camRight) {
      renderizador.desenharMesaTrabalhoAtivaOverlay(ctx, b.x, b.y, b.cor, globalTick);
    }
  }

  if (camX < 640) {
    renderizador.desenharSalaReuniaoDinamica(ctx, estadoAtual, globalTick, PROJETOR_IA_POS, intensidadeHoloIA);
  }

  if (camRight > 640 && camX < 1200) {
    renderizador.desenharLoungeDinamico(ctx, {
      globalTick,
      pingPong,
      duplaPingPong: obterDuplaPingPongAtiva(),
      jogando: estaoNaMesaPingPongEmDupla(),
      agentesRender,
      infoFliperama: obterJogadoresFliperamaAtivos(),
      fliperamaPos: FLIPERAMA_POS,
      fliperamaState
    });
  }

  // 3. Atmosfera de Iluminação do Ciclo Dia/Noite (adaptada ao viewport efetivo com zoom)
  desenharAtmosferaCicloDiaNoite(camX, camY, effViewW, effViewH);
  window.GruppeClima?.desenharIluminacaoAtmosferica?.(
    ctx,
    camX,
    camY,
    effViewW,
    effViewH,
    faseAtualLoop,
    globalTick,
    bancadasAtivas,
    modoAnime,
    { movimentoReduzido: movimentoReduzidoLoop }
  );
  if (isModoCyberpunk() && !modoAnime) {
    window.GruppeClima?.desenharOverlayCyberpunk?.(ctx, camX, camY, effViewW, effViewH, globalTick, bancadasAtivas);
  }

  // Projetor Holográfico da IA (visível apenas quando na Sala de Reunião)
  if (camX < 660) {
    desenharFeixeEDiamanteProjetorIA();
  }
  atualizarIndicadorProjetorHeader();

  // Trilhas Neurais Diegéticas (rente ao piso, abaixo dos agentes — modo Anime Cyberpunk)
  if (renderizador.desenharTrilhasNeurais) {
    const ralphEstado = window.GruppeRalphLive?.obterEstado?.();
    renderizador.desenharTrilhasNeurais(ctx, {
      agentesRender,
      estadoAtual,
      globalTick,
      movimentoReduzido: movimentoReduzidoLoop,
      ralphAtivo: ['preparando', 'em_execucao', 'verificando'].includes(ralphEstado?.status),
      ralphPersona: ralphEstado?.persona || 'AGT-001',
      camX,
      camRight
    });
  }

  // 4. Agentes (Quadrinhos HQ Hi-Fi ou Hi-Bit 32x48), Anel de Seleção, Emotes e Partículas
  desenharAnelDestaqueAgente();
  atualizarEDesenharAgentes({ atualizarLogica: false });
  desenharEmotesContextuais();
  atualizarEDesenharParticulas({ atualizarLogica: false });
  window.GruppeMicroInteracoes?.atualizarERenderizar?.(ctx, {
    dtScale,
    tick: globalTick,
    faseDia: faseAtualLoop,
    modoHQ,
    modoAnime,
    movimentoReduzido: prefereMovimentoReduzido(),
    agentesRender,
    estadoAtual,
    agenteSelecionadoId,
    hoveredAgentId,
    camX,
    camRight
  });

  // 5. Camada Frontal 2.5D do Lounge (oclusão leve no modo Anime) e do Ringue + HUD de Batalha
  if (camRight > 640 && camX < 1200) {
    renderizador.desenharLoungeFrente?.(ctx, { agentesRender });
  }
  if (camRight > 700 && camX < 1200) {
    renderizador.desenharRingueFrente(ctx, {
      globalTick,
      prontos: estaoNoRingueProntos(),
      sparAtivo: Boolean(vidaOciosa.atividadeDupla && vidaOciosa.atividadeDupla.tipo === 'spar_ringue'),
      duplaRingue: obterDuplaRingueAtiva(),
      agentesRender,
      estadoAtual,
      batalhaGBA,
      AudioGBA,
      adicionarParticula
    });
  }

  ctx.restore();

  // 6. Cut-In Anime ("Overdrive Banner") em espaço de tela (faixa superior da viewport)
  if (renderizador.desenharCutIn) {
    renderizador.desenharCutIn(ctx, VIEWPORT_WIDTH, VIEWPORT_HEIGHT, {
      globalTick,
      movimentoReduzido: movimentoReduzidoLoop
    });
  }
}

const BASE_TICK_MS = 1000 / 60;
let lastRenderTimeMs = 0;
let lastTickTimeMs = 0;
let tickAccumulator = 0;
let rafId = null;

function agendarProximoFrame() {
  if (rafId !== null) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  rafId = requestAnimationFrame(loop);
}

if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    } else {
      lastRenderTimeMs = 0;
      lastTickTimeMs = 0;
      tickAccumulator = 0;
      if (typeof carregarEstadoInicial === 'function') {
        carregarEstadoInicial();
      }
      agendarProximoFrame();
    }
  });
}

function loop(nowMs = (typeof performance !== 'undefined' ? performance.now() : Date.now())) {
  rafId = null;
  if (typeof document !== 'undefined' && document.hidden) return;

  const targetIntervalMs = modoDesempenhoAtual === 'fluido' ? (1000 / 60) : (1000 / 30);
  if (lastRenderTimeMs > 0 && (nowMs - lastRenderTimeMs) < (targetIntervalMs - 1.5)) {
    agendarProximoFrame();
    return;
  }

  const dtMs = lastTickTimeMs > 0 ? Math.min(50, Math.max(0, nowMs - lastTickTimeMs)) : BASE_TICK_MS;
  const dtScale = dtMs / BASE_TICK_MS;
  lastRenderTimeMs = nowMs;
  lastTickTimeMs = nowMs;

  tickAccumulator += dtScale;
  let passos = 0;
  while (tickAccumulator >= 1 && passos < 4) {
    avancarLogicaTick();
    tickAccumulator -= 1;
    passos++;
  }
  if (passos === 0) {
    avancarLogicaTick();
    tickAccumulator = 0;
  }

  renderizarCena(dtScale);
  agendarProximoFrame();
}

function desenharCelularMao(px, py) {
  const pulse = (Math.sin(globalTick * 0.18) + 1) * 0.5;
  const mx = px + 11;
  const my = py - 27;
  // Smartphone junto à mão/orelha direita + ondas de sinal ciano
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(mx, my, 6, 10);
  ctx.fillStyle = '#22D3EE';
  ctx.fillRect(mx + 1, my + 1, 4, 8);
  ctx.fillStyle = '#ECFEFF';
  ctx.fillRect(mx + 1, my + 1, 2, 2);
  // Ondas de chamada ativa
  ctx.strokeStyle = `rgba(34, 211, 238, ${0.5 + pulse * 0.45})`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(mx + 6, my + 1, 5 + pulse * 3, -Math.PI * 0.45, Math.PI * 0.15);
  ctx.stroke();
}

function desenharTabletMao(px, py) {
  const pulse = (Math.sin(globalTick * 0.15) + 1) * 0.5;
  const tx = px - 9;
  const ty = py - 19;
  // Tablet holográfico ciano segurado à frente do torso
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(tx, ty, 18, 12);
  ctx.fillStyle = '#0891B2';
  ctx.fillRect(tx + 1, ty + 1, 16, 10);
  ctx.fillStyle = '#67E8F9';
  ctx.fillRect(tx + 2, ty + 2, 14, 8);
  // Gráficos de dados animados na tela do tablet
  ctx.fillStyle = '#083344';
  ctx.fillRect(tx + 3, ty + 3, 5, 2);
  ctx.fillRect(tx + 9, ty + 3, 5, 1);
  ctx.fillRect(tx + 3, ty + 6, 11, 1);
  ctx.fillStyle = '#ECFEFF';
  ctx.fillRect(tx + 3 + Math.round(pulse * 7), ty + 8, 4, 1);
  // Brilho projetado pelo tablet no rosto
  ctx.fillStyle = `rgba(34, 211, 238, ${0.16 + pulse * 0.14})`;
  ctx.fillRect(tx - 1, ty - 7, 20, 7);
}

// ── 11. Simulação Rápida e Inicialização ───────────────────────────────────
let passoSimulacaoOciosa = 0;
let passoSimulacaoNora = 0;

async function simular(cenario) {
  AudioGBA.playSelect();
  let a1 = {}, a2 = {}, a3 = {}, a4 = {}, a5 = {}, a6 = {}, a7 = {};
  if (cenario === 'trabalho') {
    vidaOciosa.atividadeDupla = null;
    vidaOciosa.atividadeFliperama = null;
    a1 = { status: 'codificando', local: 'mesa_trabalho_1', tarefa_atual: 'REC-175: Motor 16-Bit', progresso: 'Implementando bancadas e sprites' };
    a2 = { status: 'auditando', local: 'mesa_trabalho_2', tarefa_atual: 'Auditoria V1-V14', progresso: 'Validando links e glossário' };
    a3 = { status: 'especificando', local: 'mesa_trabalho_3', tarefa_atual: 'Refinamento de Backlog', progresso: 'Validando critérios de aceitação' };
    a4 = { status: 'arquitetando', local: 'mesa_trabalho_4', tarefa_atual: 'Modelagem de Schema IPC', progresso: 'Otimizando contratos de payload' };
    a5 = { status: 'desenhando', local: 'mesa_trabalho_5', tarefa_atual: 'Design System & Acessibilidade', progresso: 'Ajustando contraste WCAG' };
    a6 = { status: 'consultando', local: 'atendimento_movel', tarefa_atual: 'Briefing Executivo no Tablet', progresso: 'Consolidando status da sprint para o usuário' };
    a7 = { status: 'versionando', local: 'mesa_trabalho_6', tarefa_atual: '/commit-completo (Aguardando confirmação)', progresso: 'Preparando descrição executiva do commit' };
  } else if (cenario === 'reuniao') {
    vidaOciosa.atividadeDupla = null;
    vidaOciosa.atividadeFliperama = null;
    a1 = { status: 'reuniao', local: 'mesa_reuniao', tarefa_atual: 'Alinhamento de Sprint', progresso: 'Handoff de contrato' };
    a2 = { status: 'reuniao', local: 'mesa_reuniao', tarefa_atual: 'Alinhamento de Sprint', progresso: 'Homologando testes.md' };
    a3 = { status: 'reuniao', local: 'mesa_reuniao', tarefa_atual: 'Alinhamento de Sprint', progresso: 'Apresentando requisitos' };
    a4 = { status: 'reuniao', local: 'mesa_reuniao', tarefa_atual: 'Alinhamento de Sprint', progresso: 'Apresentando arquitetura' };
    a5 = { status: 'reuniao', local: 'mesa_reuniao', tarefa_atual: 'Alinhamento de Sprint', progresso: 'Apresentando protótipos' };
    a6 = { status: 'holograma', local: 'mesa_reuniao', tarefa_atual: 'Alinhamento de Sprint (Holograma)', progresso: 'Projetando holograma do usuário na mesa central' };
    a7 = { status: 'reuniao', local: 'mesa_reuniao', tarefa_atual: 'Alinhamento de Sprint', progresso: 'Reportando pesquisas e plano de release' };
  } else if (cenario === 'nora') {
    vidaOciosa.atividadeDupla = null;
    vidaOciosa.atividadeFliperama = null;
    const modoNora = passoSimulacaoNora % 3;
    passoSimulacaoNora++;
    a1 = { status: 'ocioso', local: 'area_lazer', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Tempo livre no escritório' };
    a2 = { status: 'ocioso', local: 'area_lazer', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Tempo livre no escritório' };
    a3 = { status: 'ocioso', local: 'area_lazer', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Tempo livre no escritório' };
    a4 = { status: 'ocioso', local: 'area_lazer', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Tempo livre no escritório' };
    a5 = { status: 'ocioso', local: 'area_lazer', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Tempo livre no escritório' };
    a7 = { status: 'ocioso', local: 'area_lazer', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Tempo livre no escritório' };
    if (modoNora === 0) {
      a6 = { status: 'atendendo', local: 'atendimento_movel', tarefa_atual: 'Atendendo chamada rápida no celular 📱', progresso: 'Respondendo dúvida rápida sobre status do projeto' };
    } else if (modoNora === 1) {
      a6 = { status: 'consultando', local: 'atendimento_movel', tarefa_atual: 'Consultando indicadores no tablet 📊', progresso: 'Inspecionando checklist_master e pacotes planejados' };
    } else {
      a6 = { status: 'holograma', local: 'mesa_reuniao', tarefa_atual: 'Reunião Holográfica com o Usuário 📡', progresso: 'Holograma 3D ativo no centro da mesa de reuniões' };
    }
  } else if (cenario === 'lounge') {
    vidaOciosa.atividadeDupla = null;
    vidaOciosa.atividadeFliperama = null;
    a1 = { status: 'descanso', local: 'area_lazer', tarefa_atual: 'Torneio de Ping-Pong em Dupla', progresso: 'Partida 2P com Sofia' };
    a2 = { status: 'descanso', local: 'area_lazer', tarefa_atual: 'Torneio de Ping-Pong em Dupla', progresso: 'Partida 2P com Alex' };
    a3 = { status: 'descanso', local: 'area_lazer', tarefa_atual: 'Pausa para café no Lounge', progresso: 'Descansando no sofá' };
    a4 = { status: 'descanso', local: 'area_lazer', tarefa_atual: 'Pausa para café no Lounge', progresso: 'Apreciando café no balcão' };
    a5 = { status: 'descanso', local: 'area_lazer', tarefa_atual: 'Pausa para café no Lounge', progresso: 'Observando o mirante' };
    a6 = { status: 'descanso', local: 'area_lazer', tarefa_atual: 'Pausa para café no Lounge', progresso: 'Conferindo mensagens no mirante' };
    a7 = { status: 'descanso', local: 'area_lazer', tarefa_atual: 'High Score no Gruppe Arcade 🕹️', progresso: 'Jogando Fliperama 1P no Lounge' };
  } else if (cenario === 'fliperama') {
    vidaOciosa.atividadeDupla = null;
    vidaOciosa.atividadeFliperama = null;
    a1 = { status: 'ocioso', local: 'area_lazer', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Lounge & Arcade' };
    a2 = { status: 'ocioso', local: 'area_lazer', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Lounge & Arcade' };
    a3 = { status: 'ocioso', local: 'area_lazer', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Lounge & Arcade' };
    a4 = { status: 'ocioso', local: 'area_lazer', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Lounge & Arcade' };
    a5 = { status: 'ocioso', local: 'area_lazer', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Lounge & Arcade' };
    a6 = { status: 'ocioso', local: 'area_lazer', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Lounge & Arcade' };
    a7 = { status: 'ocioso', local: 'area_lazer', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Lounge & Arcade' };
  } else if (cenario === 'boxe') {
    vidaOciosa.atividadeDupla = null;
    vidaOciosa.atividadeFliperama = null;
    a1 = { status: 'disputa_pr', local: 'ringue_boxe', tarefa_atual: 'PR Clash: Zustand vs Redux', progresso: 'Atacando com Bundle Size' };
    a2 = { status: 'disputa_pr', local: 'ringue_boxe', tarefa_atual: 'PR Clash: Guardrails V14', progresso: 'Defendendo com Strict Lint' };
    a3 = { status: 'descanso', local: 'area_lazer', tarefa_atual: 'Torcendo no PR Clash', progresso: 'Na plateia da arena' };
    a4 = { status: 'descanso', local: 'area_lazer', tarefa_atual: 'Torcendo no PR Clash', progresso: 'Na plateia da arena' };
    a5 = { status: 'descanso', local: 'area_lazer', tarefa_atual: 'Torcendo no PR Clash', progresso: 'Na plateia da arena' };
    a6 = { status: 'descanso', local: 'area_lazer', tarefa_atual: 'Transmitindo highlights do PR Clash 📱', progresso: 'Na plateia da arena' };
    a7 = { status: 'descanso', local: 'area_lazer', tarefa_atual: 'Analisando diff na plateia do PR Clash 🔎', progresso: 'Na plateia da arena' };
  } else if (cenario === 'ocioso') {
    a1 = { status: 'ocioso', local: 'mesa_trabalho_1', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Tempo livre no escritório' };
    a2 = { status: 'ocioso', local: 'mesa_trabalho_2', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Tempo livre no escritório' };
    a3 = { status: 'ocioso', local: 'mesa_trabalho_3', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Tempo livre no escritório' };
    a4 = { status: 'ocioso', local: 'mesa_trabalho_4', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Tempo livre no escritório' };
    a5 = { status: 'ocioso', local: 'mesa_trabalho_5', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Tempo livre no escritório' };
    a6 = { status: 'ocioso', local: 'atendimento_movel', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Tempo livre no escritório' };
    a7 = { status: 'ocioso', local: 'mesa_trabalho_6', tarefa_atual: 'Rotina Ociosa Autônoma', progresso: 'Tempo livre no escritório' };
  }

  const novoEstado = {
    ...estadoAtual,
    ultima_atualizacao: new Date().toISOString(),
    colaboradores: {
      'AGT-001': { ...(estadoAtual.colaboradores?.['AGT-001'] || {}), ...a1 },
      'AGT-002': { ...(estadoAtual.colaboradores?.['AGT-002'] || {}), ...a2 },
      'AGT-003': { ...(estadoAtual.colaboradores?.['AGT-003'] || {}), ...a3 },
      'AGT-004': { ...(estadoAtual.colaboradores?.['AGT-004'] || {}), ...a4 },
      'AGT-005': { ...(estadoAtual.colaboradores?.['AGT-005'] || {}), ...a5 },
      'AGT-006': {
        nome: 'Nora Nexus',
        avatar: '📱',
        cargo: 'Consultora Executiva & Liaison',
        ...(estadoAtual.colaboradores?.['AGT-006'] || {}),
        ...a6
      },
      'AGT-007': {
        nome: 'Dante Scout',
        avatar: '🔎',
        cargo: 'Explorador de Fontes & Especialista em Release/Git Ops',
        ...(estadoAtual.colaboradores?.['AGT-007'] || {}),
        ...a7
      }
    },
    historico_atividades: [
      {
        timestamp: new Date().toISOString(),
        agente: 'SISTEMA',
        mensagem: `Transição de cenário: ${cenario.toUpperCase()}`
      },
      ...(estadoAtual.historico_atividades || [])
    ]
  };

  atualizarEstado(novoEstado);

  // Demonstração em 1 clique do Fliperama 16-Bit (alternando 2P Dupla + Ping-Pong simultâneo vs 1P Solo High Score)
  if (cenario === 'fliperama') {
    focarComodo('lounge');
    const emSonoAtivo = Object.keys(agentesRender).filter((id) =>
      agenteEmSonoAtivo(id, novoEstado.colaboradores?.[id])
    );
    const acordados = Object.keys(agentesRender).filter((id) => !emSonoAtivo.includes(id));
    for (const id of emSonoAtivo) iniciarRotinaDormir(id);

    const modoFliperama = fliperamaState.passoSimulacao % 2;
    fliperamaState.passoSimulacao++;

    if (modoFliperama === 0 && acordados.length >= 2) {
      // Modo 2P Dupla no Fliperama + Ping-Pong simultâneo com outra dupla disponível
      const parArcade = acordados.includes('AGT-007') && acordados.includes('AGT-001')
        ? ['AGT-007', 'AGT-001']
        : [acordados[0], acordados[1]];
      iniciarFliperamaDuplaOciosa(parArcade);
      const restantes = acordados.filter((id) => !parArcade.includes(id));
      if (restantes.length >= 2) {
        iniciarAtividadeDuplaOciosa('ping_pong');
      }
      restantes.forEach((id) => {
        if (!vidaOciosa.atividadeDupla || (id !== vidaOciosa.atividadeDupla.p1 && id !== vidaOciosa.atividadeDupla.p2)) {
          sortearProximaAcaoSolo(id);
        }
      });
    } else if (acordados.length >= 1) {
      // Modo 1P Solo High Score Run no Fliperama
      const soloId = acordados.includes('AGT-007') ? 'AGT-007' : acordados[0];
      const stSolo = vidaOciosa.agentes[soloId];
      if (stSolo) {
        stSolo.acao = 'jogar_fliperama_solo';
        stSolo.destX = FLIPERAMA_POS.solo.x;
        stSolo.destY = FLIPERAMA_POS.solo.y;
        stSolo.dirParado = FLIPERAMA_POS.solo.dir;
        stSolo.zonaLabel = 'Fliperama · Gruppe Arcade (1P)';
        stSolo.texto = 'Tentando bater o High Score no Gruppe Arcade (1P) 🕹️';
        stSolo.timer = 680;
        aplicarDestinoAgenteOcioso(soloId, stSolo.destX, stSolo.destY, stSolo.texto, '🕹️');
        AudioGBA.playArcadeCoin();
        registrarEventoLocalFeed(soloId, `[${soloId} ${agentesRender[soloId]?.nome || soloId}] Iniciou desafio 1P Solo no Fliperama Gruppe Arcade 🕹️`);
      }
      acordados.filter((id) => id !== soloId).forEach((id) => sortearProximaAcaoSolo(id));
    }
    renderizarCards(novoEstado.colaboradores);
  }

  // Quando o usuário clica em "Rotina Ociosa", alterna entre os comportamentos naturais (respeitando agentes em janela noturna de sono)
  if (cenario === 'ocioso') {
    const emSonoAtivo = Object.keys(agentesRender).filter((id) =>
      agenteEmSonoAtivo(id, novoEstado.colaboradores?.[id])
    );
    const idsAcordados = Object.keys(agentesRender).filter((id) => !emSonoAtivo.includes(id));

    for (const id of emSonoAtivo) {
      iniciarRotinaDormir(id);
    }

    if (idsAcordados.length > 0) {
      const modo = passoSimulacaoOciosa % 5;
      passoSimulacaoOciosa++;
      if (modo === 0 || idsAcordados.length < 2) {
        vidaOciosa.atividadeDupla = null;
        vidaOciosa.atividadeFliperama = null;
        vidaOciosa.cooldownDupla = 540;
        vidaOciosa.cooldownFliperama = 320;
        idsAcordados.forEach((id) => sortearProximaAcaoSolo(id));
      } else if (modo === 1) {
        iniciarAtividadeDuplaOciosa('ping_pong');
        if (idsAcordados.length >= 4) iniciarFliperamaDuplaOciosa();
      } else if (modo === 2) {
        iniciarAtividadeDuplaOciosa('spar_ringue');
      } else if (modo === 3) {
        iniciarFliperamaDuplaOciosa();
      } else {
        iniciarAtividadeDuplaOciosa('cafe_dupla');
      }
      // Garante que nenhuma rotina em dupla puxe quem já está em horário de sono
      for (const id of emSonoAtivo) {
        if (!vidaOciosa.agentes[id]?.dormindo) {
          iniciarRotinaDormir(id);
        }
      }
    }
  }

  try {
    fetch('/api/estado', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(novoEstado)
    }).catch(() => {});
  } catch {}
}

async function carregarEstadoInicial() {
  try {
    const res = await fetch('/api/estado?t=' + Date.now());
    if (res.ok) {
      const data = await res.json();
      atualizarEstado(data);
    }
  } catch (err) {
    console.error('Falha ao buscar estado inicial:', err);
  }
}

setInterval(async () => {
  // Polling HTTP atua apenas como fallback enquanto o stream SSE não estiver ativo
  if (sseConectado || (typeof document !== 'undefined' && document.hidden)) return;
  try {
    const res = await fetch('/api/estado?t=' + Date.now());
    if (res.ok) {
      const data = await res.json();
      if (
        !estadoAtual
        || data.ultima_atualizacao !== estadoAtual.ultima_atualizacao
        || data.ia_ativa !== estadoAtual.ia_ativa
        || data.ia_atualizado_em !== estadoAtual.ia_atualizado_em
      ) {
        atualizarEstado(data);
      }
    }
  } catch {}
}, 3000);

carregarEstadoInicial();
carregarInboxInicial();
inicializarCentralOperacoes();
conectarSSE();
loop();

// ── 9. Central de Operações Interativa & Inbox (REC-154) ───────────────────
const COMANDOS_AUTOCOMPLETE = [
  { cmd: '/ajuda', desc: 'Lista comandos e consultas disponíveis' },
  { cmd: '/auditar', desc: 'Auditoria da documentação (Sofia Auditore)' },
  { cmd: '/audit-frontmatter', desc: 'Audita metadados frontmatter (Sofia)' },
  { cmd: '/audit-links', desc: 'Audita links internos (Maya Design)' },
  { cmd: '/audit-harness', desc: 'Consistência de regras e skills (Marcus)' },
  { cmd: '/lint', desc: 'Análise estática ESLint em src/ (Sofia)' },
  { cmd: '/pacote', desc: 'Resumo da branch atual e ideias planejadas' },
  { cmd: '/status', desc: 'Status geral ou status REC-XXX / IDEIA-XXX' },
  { cmd: '/pendentes', desc: 'Recursos em andamento e ideias ativas' },
  { cmd: '/proximo-id', desc: 'Próximos IDs livres (IDEIA, REC, BUG)' },
  { cmd: '/testes', desc: 'Executa bateria de testes (Alex Builder)' },
  { cmd: '/build', desc: 'Verifica compilação TypeScript/Vite (Alex)' },
  { cmd: '/git', desc: 'Branch ativa e resumo de alterações locais (Dante Scout)' },
  { cmd: '/sync-status', desc: 'Executa sincronização de status' },
  { cmd: '/ideia', desc: 'Rascunho estruturado de ideia na fila' },
  { cmd: '/bug', desc: 'Rascunho estruturado de defeito na fila' },
  { cmd: '/enfileirar', desc: 'Envia instrução para a fila de demandas' },
  { cmd: '/inbox', desc: 'Lista itens atualmente na Inbox' }
];

const NOMES_PERSONAS_CENTRAL = {
  'AGT-001': { nome: 'Alex Builder', avatar: '🛠️' },
  'AGT-002': { nome: 'Sofia Auditore', avatar: '🔍' },
  'AGT-003': { nome: 'Helena Spec', avatar: '📋' },
  'AGT-004': { nome: 'Marcus Arch', avatar: '🏗️' },
  'AGT-005': { nome: 'Maya Design', avatar: '🎨' },
  'AGT-006': { nome: 'Nora Nexus', avatar: '📱' },
  'AGT-007': { nome: 'Dante Scout', avatar: '🔎' }
};

const ACOES_PERSONA_CARD = {
  'AGT-001': [
    { label: '🔍 Estado do Git', cmd: 'git', args: '' },
    { label: '🧪 Rodar Testes', cmd: 'testes', args: '' },
    { label: '🔨 Verificar Build', cmd: 'build', args: '' },
    { label: '✍️ Nova Demanda...', prefill: '/enfileirar ' }
  ],
  'AGT-002': [
    { label: '🛡️ Auditar Docs', cmd: 'auditar', args: '' },
    { label: '📜 Validar Metadados', cmd: 'audit-frontmatter', args: '' },
    { label: '🔎 Análise ESLint', cmd: 'lint', args: '' }
  ],
  'AGT-003': [
    { label: '📦 Resumo do Pacote', cmd: 'pacote', args: '' },
    { label: '🔢 Próximos IDs', cmd: 'proximo-id', args: '' },
    { label: '💡 Nova Ideia...', prefill: '/ideia ' },
    { label: '🐞 Novo Defeito...', prefill: '/bug ' }
  ],
  'AGT-004': [
    { label: '🧭 Pendências', cmd: 'pendentes', args: '' },
    { label: '🔄 Verificar Fluxo', cmd: 'sync-status', args: '' },
    { label: '📖 Guia Rápido', cmd: 'ajuda', args: '' }
  ],
  'AGT-005': [
    { label: '✨ Melhoria Visual...', prefill: '/enfileirar [UX/UI] ' },
    { label: '🌓 Ciclo do Dia', localAction: 'ciclo_dia' },
    { label: '🔨 Build Interface', cmd: 'build', args: '' }
  ],
  'AGT-006': [
    { label: '📥 Ler Fila Inbox', cmd: 'inbox', args: '' },
    { label: '📊 Status Geral', cmd: 'status', args: '' },
    { label: '💡 Ajuda', cmd: 'ajuda', args: '' },
    { label: '💬 Nova Pergunta', prefill: '' }
  ],
  'AGT-007': [
    { label: '📦 Estado do Git', cmd: 'git', args: '' },
    { label: '🔎 Pesquisar Fonte...', prefill: '/enfileirar [Pesquisa] ' },
    { label: '🚀 Preparar Commit...', prefill: '/enfileirar /commit-completo ' },
    { label: '📦 Pacote Ativo', cmd: 'pacote', args: '' }
  ]
};

let inboxAtual = { itens: [] };
let personaFocoConsole = null;
let comandoEmExecucao = false;
let historicoConsole = [];
let indiceAutocompleteAtivo = -1;

function escaparHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function traduzirErroAmigavel(statusHttp, erroServidor) {
  if (erroServidor && typeof erroServidor === 'string' && !/ECONN|SyntaxError|TypeError|stack/i.test(erroServidor)) {
    return erroServidor;
  }
  if (statusHttp === 403) return 'Acesso permitido apenas a partir deste computador.';
  if (statusHttp === 409) return 'Já existe uma operação pesada em andamento. Aguarde concluir.';
  if (statusHttp === 413) return 'Mensagem muito longa. Reduza o texto e tente novamente.';
  return 'Não foi possível concluir a operação no momento.';
}

function alternarAbaCentral(aba) {
  const alvo = aba === 'inbox' ? 'inbox' : (aba === 'chat' ? 'chat' : 'console');
  document.getElementById('opsTabConsole')?.classList.toggle('hidden', alvo !== 'console');
  document.getElementById('opsTabChat')?.classList.toggle('hidden', alvo !== 'chat');
  document.getElementById('opsTabInbox')?.classList.toggle('hidden', alvo !== 'inbox');
  const btnConsole = document.getElementById('tabBtnConsole');
  const btnChat = document.getElementById('tabBtnChat');
  const btnInbox = document.getElementById('tabBtnInbox');
  btnConsole?.classList.toggle('ativo', alvo === 'console');
  btnChat?.classList.toggle('ativo', alvo === 'chat');
  btnInbox?.classList.toggle('ativo', alvo === 'inbox');
  btnConsole?.setAttribute('aria-selected', String(alvo === 'console'));
  btnChat?.setAttribute('aria-selected', String(alvo === 'chat'));
  btnInbox?.setAttribute('aria-selected', String(alvo === 'inbox'));
  if (alvo !== 'console') {
    fecharAutocompleteSlash();
  }
  if (alvo === 'chat') {
    document.getElementById('liveChatInput')?.focus();
  }
}

function adicionarMensagemConsole({ tipo = 'agent', meta = '', body = '' }) {
  historicoConsole.push({ tipo, meta, body });
  if (historicoConsole.length > 30) {
    historicoConsole = historicoConsole.slice(-30);
  }
  renderizarHistoricoConsole();
  return historicoConsole.length - 1;
}

function substituirMensagemLoadingConsole(msgObj) {
  const idx = historicoConsole.findIndex((m) => m.tipo === 'loading');
  if (idx !== -1) {
    historicoConsole[idx] = msgObj;
  } else {
    historicoConsole.push(msgObj);
  }
  renderizarHistoricoConsole();
}

function renderizarHistoricoConsole() {
  const container = document.getElementById('consoleOutput');
  if (!container) return;

  if (historicoConsole.length === 0) {
    container.innerHTML = `
      <div class="ops-msg ops-msg-system">
        <div class="ops-msg-meta">🤖 Central pronta</div>
        <div class="ops-msg-body">Use comandos rápidos acima (ex.: <code>/auditar</code>, <code>status REC-154</code>) ou envie uma instrução para a fila de demandas.</div>
      </div>
    `;
    return;
  }

  container.innerHTML = historicoConsole
    .map((m) => {
      const cls =
        m.tipo === 'user'
          ? 'ops-msg ops-msg-user'
          : m.tipo === 'error'
            ? 'ops-msg ops-msg-error'
            : m.tipo === 'loading'
              ? 'ops-msg ops-msg-loading'
              : 'ops-msg';
      return `
        <div class="${cls}">
          <div class="ops-msg-meta"><span>${escaparHtml(m.meta)}</span></div>
          <div class="ops-msg-body">${escaparHtml(m.body)}</div>
        </div>
      `;
    })
    .join('');
  container.scrollTop = container.scrollHeight;
}

function definirControlesBloqueados(bloqueado) {
  comandoEmExecucao = bloqueado;
  const btnEnviar = document.getElementById('btnEnviarConsole');
  const btnFila = document.getElementById('btnEnfileirarDireto');
  if (btnEnviar) {
    btnEnviar.disabled = bloqueado;
    btnEnviar.textContent = bloqueado ? '...' : 'Enviar';
  }
  if (btnFila) {
    btnFila.disabled = bloqueado;
  }
  document.querySelectorAll('.tc-action-btn').forEach((btn) => {
    if (btn.dataset.kind === 'cmd') {
      btn.disabled = bloqueado;
    }
  });
}

function preencherPrefixoConsole(prefixo, personaId = null) {
  personaFocoConsole = personaId;
  alternarAbaCentral('console');
  const input = document.getElementById('consoleInput');
  if (!input) return;
  input.value = prefixo;
  input.focus();
  atualizarAutocompleteSlash(prefixo);
}

function executarAtalhoConsole(comandoTexto, origemPersona = null) {
  alternarAbaCentral('console');
  fecharAutocompleteSlash();
  const input = document.getElementById('consoleInput');
  if (input) input.value = '';
  return enviarTextoParaCentral(comandoTexto, origemPersona);
}

async function enfileirarEntradaDireta() {
  const input = document.getElementById('consoleInput');
  const texto = input?.value?.trim() || '';
  if (!texto) {
    adicionarMensagemConsole({
      tipo: 'error',
      meta: '⚠️ Atenção',
      body: 'Digite uma instrução antes de salvar na fila da equipe.'
    });
    input?.focus();
    return;
  }

  const limpo = texto.replace(/^\/enfileirar\s*/i, '').trim();
  if (!limpo) return;

  alternarAbaCentral('console');
  fecharAutocompleteSlash();
  adicionarMensagemConsole({ tipo: 'user', meta: 'Você → Fila', body: limpo });
  if (input) input.value = '';

  await salvarDiretoNaInbox({
    texto: limpo,
    personaSugerida: personaFocoConsole || 'AGT-001',
    tipo: 'demanda'
  });
  personaFocoConsole = null;
}

async function salvarDiretoNaInbox({ texto, personaSugerida = 'AGT-001', tipo = 'demanda' }) {
  try {
    const res = await fetch('/api/inbox', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texto, personaSugerida, tipo })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      adicionarMensagemConsole({
        tipo: 'error',
        meta: '❌ Não foi possível salvar',
        body: traduzirErroAmigavel(res.status, data.erro)
      });
      return;
    }
    if (data.inbox) atualizarInboxUI(data.inbox);
    const pInfo = NOMES_PERSONAS_CENTRAL[data.item?.personaSugerida || personaSugerida] || { nome: 'Equipe', avatar: '📥' };
    adicionarMensagemConsole({
      tipo: 'agent',
      meta: `${pInfo.avatar} Demanda ${data.item?.id || ''} adicionada na Inbox`,
      body: `"${data.item?.texto || texto}"\nDisponível na aba Inbox e para execução na sessão da equipe (/ler-inbox).`
    });
    AudioGBA.playSelect();
  } catch {
    adicionarMensagemConsole({
      tipo: 'error',
      meta: '📡 Conexão',
      body: 'Servidor do escritório indisponível no momento. Tente novamente em instantes.'
    });
  }
}

async function enviarEntradaConsole(event) {
  if (event) event.preventDefault();
  const input = document.getElementById('consoleInput');
  const raw = input?.value?.trim() || '';
  if (!raw) return;

  fecharAutocompleteSlash();
  if (input) input.value = '';
  const personaAlvo = personaFocoConsole;
  personaFocoConsole = null;
  await enviarTextoParaCentral(raw, personaAlvo);
}

async function enviarTextoParaCentral(raw, origemPersona = null) {
  if (comandoEmExecucao) {
    adicionarMensagemConsole({
      tipo: 'error',
      meta: '⏳ Aguarde',
      body: 'Uma operação já está em andamento. Aguarde concluir.'
    });
    return;
  }

  alternarAbaCentral('console');
  adicionarMensagemConsole({ tipo: 'user', meta: 'Você', body: raw });
  adicionarMensagemConsole({ tipo: 'loading', meta: '⏳ Processando...', body: 'Acionando especialista no escritório...' });
  definirControlesBloqueados(true);

  try {
    const payload = { entrada: raw };
    if (origemPersona) payload.origemPersona = origemPersona;

    const res = await fetch('/api/comando', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));

    if (data.inboxAtualizada) {
      atualizarInboxUI(data.inboxAtualizada);
    }

    if (!res.ok || data.ok === false) {
      substituirMensagemLoadingConsole({
        tipo: 'error',
        meta: `⚠️ ${data.personaNome || 'Central'}`,
        body: data.saida || traduzirErroAmigavel(res.status, data.erro)
      });
      AudioGBA.playClash?.();
      return;
    }

    const duracao = typeof data.duracaoMs === 'number' ? ` • ${(data.duracaoMs / 1000).toFixed(1)}s` : '';
    substituirMensagemLoadingConsole({
      tipo: 'agent',
      meta: `${data.personaAvatar || '🤖'} ${data.personaNome || 'Central'} (${data.titulo || data.comando})${duracao}`,
      body: data.saida || 'Operação concluída.'
    });
    AudioGBA.playSelect();
  } catch {
    substituirMensagemLoadingConsole({
      tipo: 'error',
      meta: '📡 Conexão',
      body: 'Servidor do escritório indisponível no momento. Tente novamente em instantes.'
    });
  } finally {
    definirControlesBloqueados(false);
  }
}

async function executarComandoDireto(comando, args = '', origemPersona = null) {
  if (comandoEmExecucao) {
    alternarAbaCentral('console');
    adicionarMensagemConsole({
      tipo: 'error',
      meta: '⏳ Aguarde',
      body: 'Já existe uma operação em andamento. Aguarde concluir.'
    });
    return;
  }

  const label = args ? `/${comando} ${args}` : `/${comando}`;
  return enviarTextoParaCentral(label, origemPersona);
}

function renderizarAcoesTrainerCard(id) {
  const container = document.getElementById('tcActions');
  if (!container) return;
  const acoes = ACOES_PERSONA_CARD[id] || [];
  container.innerHTML = '';

  acoes.forEach((acao) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tc-action-btn';
    btn.textContent = acao.label;
    btn.title = acao.label;
    if (acao.cmd) {
      btn.dataset.kind = 'cmd';
      btn.disabled = comandoEmExecucao;
      btn.addEventListener('click', () => {
        fecharTrainerCard();
        executarComandoDireto(acao.cmd, acao.args || '', id);
      });
    } else if (typeof acao.prefill === 'string') {
      btn.dataset.kind = 'prefill';
      btn.addEventListener('click', () => {
        fecharTrainerCard();
        preencherPrefixoConsole(acao.prefill, id);
      });
    } else if (acao.localAction === 'ciclo_dia') {
      btn.dataset.kind = 'local';
      btn.addEventListener('click', () => {
        alternarModoCicloDia();
      });
    }
    container.appendChild(btn);
  });

  const colab = estadoAtual?.colaboradores?.[id];
  const arquivoParaAbrir = colab?.arquivo_ativo || window.GruppeLiveChat?.obterArquivoAtivo?.();
  if (arquivoParaAbrir && window.GruppeLiveChat?.abrirArquivoNoEditor) {
    const btnAbrir = document.createElement('button');
    btnAbrir.type = 'button';
    btnAbrir.className = 'tc-action-btn';
    btnAbrir.dataset.kind = 'local';
    btnAbrir.textContent = '📂 Abrir no Editor';
    btnAbrir.title = `Abrir ${arquivoParaAbrir} no editor`;
    btnAbrir.addEventListener('click', () => {
      window.GruppeLiveChat.abrirArquivoNoEditor(arquivoParaAbrir, 1, 1);
      fecharTrainerCard();
    });
    container.appendChild(btnAbrir);
  }
}

async function carregarInboxInicial() {
  try {
    const res = await fetch('/api/inbox?t=' + Date.now());
    if (res.ok) {
      const data = await res.json();
      atualizarInboxUI(data);
    }
  } catch {}
}

const itensInboxEmEnvio = new Set();
let enviandoFilaInboxIde = false;
let inboxToastTimer = null;

function exibirToastInbox(texto, tipo = 'ok') {
  const el = document.getElementById('inboxToast');
  if (el) {
    el.textContent = texto;
    const classeTipo = tipo === 'erro' ? 'qa-toast-erro' : tipo === 'aviso' ? 'qa-toast-aviso' : 'qa-toast-ok';
    el.className = `qa-toast inbox-toast ${classeTipo}`;
    clearTimeout(inboxToastTimer);
    inboxToastTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, 6500);
  }
  window.GruppeNexusUI?.notificarEventoDock?.({
    icone: tipo === 'erro' ? '⚠️' : tipo === 'aviso' ? '📋' : '🚀',
    autor: 'Inbox',
    texto
  });
}

function atualizarInboxUI(inbox) {
  inboxAtual = inbox && Array.isArray(inbox.itens) ? inbox : { itens: [] };
  const itens = inboxAtual.itens;
  const ativos = itens.filter((it) => it.status !== 'concluida');
  const pendentesExec = itens.filter((it) => it.status === 'pendente' || it.status === 'em_execucao');

  const pill = document.getElementById('inboxBadgeCount');
  if (pill) pill.textContent = String(ativos.length);

  const btnExecFila = document.getElementById('btnExecutarFilaIde');
  if (btnExecFila) {
    btnExecFila.disabled = enviandoFilaInboxIde || pendentesExec.length === 0;
  }

  const resumo = document.getElementById('inboxResumoTexto');
  if (resumo) {
    if (itens.length === 0) {
      resumo.textContent = 'Fila vazia';
    } else if (ativos.length === 0) {
      resumo.textContent = `${itens.length} concluída(s)`;
    } else {
      resumo.textContent = `${ativos.length} pendente(s) de ${itens.length}`;
    }
  }

  renderizarListaInbox(itens);
}

function renderizarListaInbox(itens) {
  const container = document.getElementById('inboxList');
  if (!container) return;

  if (!itens || itens.length === 0) {
    container.innerHTML = '<div class="inbox-empty">Nenhuma demanda na fila. Use o Console para enfileirar tarefas ou rascunhos para a equipe.</div>';
    return;
  }

  container.innerHTML = itens
    .map((item) => {
      const pInfo = NOMES_PERSONAS_CENTRAL[item.personaSugerida] || { nome: 'Equipe', avatar: '👤' };
      const isConcluida = item.status === 'concluida';
      const isAtiva = item.status === 'pendente' || item.status === 'em_execucao';
      const emEnvio = itensInboxEmEnvio.has(item.id);
      const labelStatus = item.status === 'concluida' ? 'CONCLUÍDA' : item.status === 'em_execucao' ? 'EM EXECUÇÃO' : 'PENDENTE';
      const hora = item.criado_em ? new Date(item.criado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
      const proximoStatus = isConcluida ? 'pendente' : 'concluida';
      const iconeToggle = isConcluida ? '↺' : '✓';
      const titleToggle = isConcluida ? 'Reabrir demanda' : 'Marcar como concluída';
      const btnExecHtml = isAtiva
        ? `<button type="button" class="ops-mini-btn ops-mini-ide" data-inbox-exec="${escaparHtml(item.id)}" onclick="executarItemInboxNaIde('${escaparHtml(item.id)}')" title="Enviar e executar direto no chat da IDE"${emEnvio ? ' disabled' : ''}>${emEnvio ? '⏳' : '🚀'}</button>`
        : '';

      return `
        <div class="inbox-item ${isConcluida ? 'inbox-concluida' : ''}">
          <div class="inbox-item-top">
            <span class="inbox-item-id">${escaparHtml(item.id)} • ${pInfo.avatar} ${escaparHtml(pInfo.nome)}</span>
            <span class="inbox-status-pill ${isConcluida ? 'status-concluida' : ''}">${labelStatus}</span>
          </div>
          <div class="inbox-item-text">${escaparHtml(item.texto)}</div>
          <div class="inbox-item-actions">
            <span class="panel-hint">${escaparHtml(hora)}</span>
            <div class="inbox-item-btns">
              ${btnExecHtml}
              <button type="button" class="ops-mini-btn" onclick="copiarItemInbox('${escaparHtml(item.id)}')" title="Copiar como prompt para o chat">📋</button>
              <button type="button" class="ops-mini-btn" onclick="alternarStatusItemInbox('${escaparHtml(item.id)}', '${proximoStatus}')" title="${titleToggle}">${iconeToggle}</button>
              <button type="button" class="ops-mini-btn ops-mini-danger" onclick="removerItemInboxUI('${escaparHtml(item.id)}')" title="Remover da fila">✕</button>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

async function executarItemInboxNaIde(id) {
  if (!id || itensInboxEmEnvio.has(id)) return;
  const item = (inboxAtual.itens || []).find((it) => it.id === id);
  const personaId = item?.personaSugerida || 'AGT-001';
  const pInfo = NOMES_PERSONAS_CENTRAL[personaId] || { nome: 'Equipe', avatar: '👤' };

  itensInboxEmEnvio.add(id);
  renderizarListaInbox(inboxAtual.itens || []);

  try {
    const res = await fetch('/api/inbox/executar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      window.AudioGBA?.playErrorBuzz?.();
      exibirToastInbox(traduzirErroAmigavel(res.status, data.erro), 'erro');
      return;
    }

    if (data.canal === 'chat_ide') {
      if (data.message) {
        window.GruppeLiveChat?.receberMensagem?.(data.message);
      }
      window.AudioGBA?.playSuccessFanfare?.();
      dispararEmoteAgente(data.personaId || personaId, '🚀');
      exibirToastInbox(`Demanda ${id} enviada para execução no chat da IDE (${pInfo.nome}).`, 'ok');
    } else {
      const copiado = await copiarTextoAreaTransferencia(data.prompt || '');
      if (copiado) {
        window.AudioGBA?.playSelect?.();
        dispararEmoteAgente(data.personaId || personaId, '📋');
        exibirToastInbox(`Ponte da IDE offline — prompt da demanda ${id} copiado para a área de transferência.`, 'aviso');
      } else {
        window.AudioGBA?.playErrorBuzz?.();
        exibirToastInbox('Ponte da IDE offline e não foi possível copiar para a área de transferência.', 'erro');
      }
    }
  } catch {
    window.AudioGBA?.playErrorBuzz?.();
    exibirToastInbox('Falha de comunicação ao enviar demanda para a IDE.', 'erro');
  } finally {
    itensInboxEmEnvio.delete(id);
    renderizarListaInbox(inboxAtual.itens || []);
  }
}

async function executarFilaInboxNaIde() {
  if (enviandoFilaInboxIde) return;
  const pendentes = (inboxAtual.itens || []).filter((it) => it.status === 'pendente' || it.status === 'em_execucao');
  if (pendentes.length === 0) {
    window.AudioGBA?.playErrorBuzz?.();
    exibirToastInbox('Não há demandas pendentes para executar na IDE.', 'aviso');
    return;
  }

  enviandoFilaInboxIde = true;
  const btn = document.getElementById('btnExecutarFilaIde');
  if (btn) btn.disabled = true;

  try {
    const res = await fetch('/api/inbox/executar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modo: 'fila' })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      window.AudioGBA?.playErrorBuzz?.();
      exibirToastInbox(traduzirErroAmigavel(res.status, data.erro), 'erro');
      return;
    }

    const personaAlvo = data.personaId || 'AGT-006';
    if (data.canal === 'chat_ide') {
      if (data.message) {
        window.GruppeLiveChat?.receberMensagem?.(data.message);
      }
      window.AudioGBA?.playSuccessFanfare?.();
      dispararEmoteAgente(personaAlvo, '🚀');
      exibirToastInbox('Execução da fila pendente iniciada no chat da IDE.', 'ok');
    } else {
      const copiado = await copiarTextoAreaTransferencia(data.prompt || '/ler-inbox');
      if (copiado) {
        window.AudioGBA?.playSelect?.();
        dispararEmoteAgente(personaAlvo, '📋');
        exibirToastInbox('Ponte da IDE offline — comando de execução da fila copiado para a área de transferência.', 'aviso');
      } else {
        window.AudioGBA?.playErrorBuzz?.();
        exibirToastInbox('Ponte da IDE offline e não foi possível copiar para a área de transferência.', 'erro');
      }
    }
  } catch {
    window.AudioGBA?.playErrorBuzz?.();
    exibirToastInbox('Falha de comunicação ao iniciar execução da fila na IDE.', 'erro');
  } finally {
    enviandoFilaInboxIde = false;
    const ativos = (inboxAtual.itens || []).filter((it) => it.status === 'pendente' || it.status === 'em_execucao');
    if (btn) btn.disabled = ativos.length === 0;
  }
}

async function copiarTextoAreaTransferencia(texto) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch {}
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = texto;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function ordenarItensInboxCronologico(itens) {
  if (!Array.isArray(itens)) return [];
  return itens
    .map((item, idx) => ({
      item,
      idx,
      ts: item && item.criado_em ? Date.parse(item.criado_em) : Number.NaN
    }))
    .sort((a, b) => {
      const aValido = Number.isFinite(a.ts);
      const bValido = Number.isFinite(b.ts);
      if (aValido && bValido && a.ts !== b.ts) {
        return a.ts - b.ts;
      }
      if (aValido !== bValido) {
        return aValido ? -1 : 1;
      }
      return b.idx - a.idx;
    })
    .map((entry) => entry.item);
}

async function copiarItemInbox(id) {
  const item = (inboxAtual.itens || []).find((it) => it.id === id);
  if (!item) return;
  const promptTexto = `Execute a demanda ${item.id} (${item.personaSugerida}) da Inbox local usando /ler-inbox:\n${item.texto}`;
  const ok = await copiarTextoAreaTransferencia(promptTexto);
  exibirToastInbox(
    ok ? `Prompt da demanda ${item.id} copiado para a área de transferência.` : 'Não foi possível copiar para a área de transferência.',
    ok ? 'ok' : 'erro'
  );
  adicionarMensagemConsole({
    tipo: ok ? 'agent' : 'error',
    meta: ok ? `📋 Prompt copiado (${item.id})` : '⚠️ Área de transferência',
    body: ok ? `Prompt da demanda ${item.id} copiado! Cole no chat do agente na IDE.` : 'Não foi possível acessar a área de transferência do navegador.'
  });
}

async function copiarInboxComoPrompt() {
  const ativos = ordenarItensInboxCronologico(
    (inboxAtual.itens || []).filter((it) => it.status === 'pendente' || it.status === 'em_execucao')
  );
  if (ativos.length === 0) {
    exibirToastInbox('Não há demandas pendentes para copiar.', 'aviso');
    adicionarMensagemConsole({
      tipo: 'error',
      meta: '📥 Inbox',
      body: 'Não há demandas pendentes para copiar.'
    });
    return;
  }
  const linhas = ativos.map((it, i) => `${i + 1}. [${it.id}] (${it.personaSugerida || 'AGT-001'}) ${it.texto}`);
  const promptTexto = [
    'Processe as demandas pendentes da Inbox do projeto em ordem cronológica (da mais antiga para a mais recente) usando /ler-inbox:',
    ...linhas,
    '',
    'Execute estritamente nesta sequência e atualize o status de cada item em .agents/inbox.json ao iniciar ("em_execucao") e ao finalizar ("concluida").'
  ].join('\n');
  const ok = await copiarTextoAreaTransferencia(promptTexto);
  exibirToastInbox(
    ok ? `${ativos.length} demanda(s) copiadas em ordem cronológica para a área de transferência.` : 'Não foi possível copiar automaticamente.',
    ok ? 'ok' : 'erro'
  );
  adicionarMensagemConsole({
    tipo: ok ? 'agent' : 'error',
    meta: ok ? `📋 ${ativos.length} demanda(s) copiadas` : '⚠️ Área de transferência',
    body: ok ? 'Fila copiada em ordem cronológica! Cole no chat da IDE para execução.' : 'Não foi possível copiar automaticamente.'
  });
}

async function alternarStatusItemInbox(id, status) {
  try {
    const res = await fetch('/api/inbox', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.inbox) {
      atualizarInboxUI(data.inbox);
    }
  } catch {}
}

async function removerItemInboxUI(id) {
  try {
    const res = await fetch(`/api/inbox?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.inbox) {
      atualizarInboxUI(data.inbox);
    }
  } catch {}
}

async function limparTodaInbox() {
  if (!inboxAtual.itens || inboxAtual.itens.length === 0) return;
  try {
    const res = await fetch('/api/inbox?tudo=true', { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.inbox) {
      atualizarInboxUI(data.inbox);
    }
  } catch {}
}

function fecharAutocompleteSlash() {
  indiceAutocompleteAtivo = -1;
  const box = document.getElementById('slashAutocomplete');
  if (box) {
    box.classList.add('hidden');
    box.innerHTML = '';
  }
}

function obterSugestoesSlash(valor) {
  if (!valor || !valor.startsWith('/') || /\s/.test(valor)) return [];
  const termo = valor.toLowerCase();
  return COMANDOS_AUTOCOMPLETE.filter((c) => c.cmd.startsWith(termo)).slice(0, 6);
}

function atualizarAutocompleteSlash(valor) {
  const box = document.getElementById('slashAutocomplete');
  if (!box) return;
  const sugestoes = obterSugestoesSlash(valor);
  if (sugestoes.length === 0) {
    fecharAutocompleteSlash();
    return;
  }

  indiceAutocompleteAtivo = Math.min(Math.max(indiceAutocompleteAtivo, 0), sugestoes.length - 1);
  box.innerHTML = sugestoes
    .map((s, idx) => `
      <button type="button" class="slash-item ${idx === indiceAutocompleteAtivo ? 'ativo' : ''}" data-cmd="${s.cmd}">
        <span class="slash-item-cmd">${s.cmd}</span>
        <span class="slash-item-desc">${escaparHtml(s.desc)}</span>
      </button>
    `)
    .join('');
  box.classList.remove('hidden');

  box.querySelectorAll('.slash-item').forEach((btn) => {
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      selecionarSugestaoSlash(btn.dataset.cmd);
    });
  });
}

function selecionarSugestaoSlash(cmd) {
  const input = document.getElementById('consoleInput');
  if (!input) return;
  const precisaArgs = ['/status', '/ideia', '/bug', '/enfileirar'].includes(cmd);
  input.value = precisaArgs ? `${cmd} ` : cmd;
  fecharAutocompleteSlash();
  input.focus();
}

function inicializarCentralOperacoes() {
  const input = document.getElementById('consoleInput');
  if (!input) return;

  input.addEventListener('input', () => {
    atualizarAutocompleteSlash(input.value);
  });

  input.addEventListener('keydown', (e) => {
    const box = document.getElementById('slashAutocomplete');
    const aberto = box && !box.classList.contains('hidden');
    if (!aberto) return;

    const itens = Array.from(box.querySelectorAll('.slash-item'));
    if (itens.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      indiceAutocompleteAtivo = (indiceAutocompleteAtivo + 1) % itens.length;
      atualizarAutocompleteSlash(input.value);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      indiceAutocompleteAtivo = (indiceAutocompleteAtivo - 1 + itens.length) % itens.length;
      atualizarAutocompleteSlash(input.value);
    } else if (e.key === 'Tab' || (e.key === 'Enter' && input.value.trim() !== itens[indiceAutocompleteAtivo]?.dataset.cmd && itens.length === 1)) {
      if (e.key === 'Tab') {
        e.preventDefault();
        selecionarSugestaoSlash(itens[indiceAutocompleteAtivo].dataset.cmd);
      }
    } else if (e.key === 'Escape') {
      fecharAutocompleteSlash();
    }
  });

  input.addEventListener('blur', () => {
    setTimeout(fecharAutocompleteSlash, 140);
  });
}

if (typeof window !== 'undefined') {
  window.GruppeEngineAPI = {
    focarComodo,
    voltarVisaoInicial,
    ajustarZoom,
    obterEstadoCamera: () => ({ x: camera.x, y: camera.y, zoom: camera.zoom, targetZoom: camera.targetZoom }),
    centralizarCameraEmAgente,
    obterPosicaoAgente: (id) => {
      const ag = agentesRender[id];
      return ag ? { x: ag.renderX ?? ag.x, y: ag.renderY ?? ag.y } : null;
    },
    definirAgenteHoverExterno: (id) => { sidebarHoveredAgentId = id || null; },
    dispararEmoteAgente,
    definirVolumeAudio: (pct) => AudioGBA.setVolumePercent(pct),
    obterVolumeAudio: () => Math.round((AudioGBA.masterVolume ?? 0.7) * 100),
    reRenderizarFeed: () => renderizarFeed(estadoAtual?.historico_atividades || []),
    aplicarPreferenciasExternas: (prefs = {}) => {
      if (ESTILOS_VISUAIS_ORDEM.includes(prefs.visualStyle)) {
        estiloVisualAtual = prefs.visualStyle;
        if (typeof limparCachesSpritesInativos === 'function') {
          limparCachesSpritesInativos(estiloVisualAtual);
        }
        if (!isModoAnimeCyber()) {
          window.GruppeAnimeCyber?.limparCutInAnime?.();
        }
        try { localStorage.setItem(STORAGE_KEY_ESTILO_VISUAL, estiloVisualAtual); } catch {}
        sincronizarEstiloVisualUI();
        window.GruppeMusicaAmbiente?.sugerirEstiloPorVisual?.(estiloVisualAtual);
      }
      if (typeof prefs.performanceMode === 'string' && (prefs.performanceMode === 'economico' || prefs.performanceMode === 'fluido')) {
        modoDesempenhoAtual = prefs.performanceMode;
        try { localStorage.setItem(STORAGE_KEY_DESEMPENHO, modoDesempenhoAtual); } catch {}
        sincronizarModoDesempenhoUI();
      }
      if (typeof prefs.enableAudio === 'boolean') {
        AudioGBA.enabled = prefs.enableAudio;
        const btn = document.getElementById('btnToggleAudio');
        if (btn) {
          btn.textContent = AudioGBA.enabled ? '🔊 Som GBA' : '🔇 Mudo';
          btn.classList.toggle('muted', !AudioGBA.enabled);
        }
      }
    }
  };
}
