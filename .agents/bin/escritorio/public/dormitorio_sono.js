// ═══════════════════════════════════════════════════════════════════════════
// Domínio Espacial, Dormitório e Rotina Dinâmica de Sono Noturno — GruppeNexus
// Compartilhado entre o motor gráfico (browser) e a suíte de testes Node.
// ═══════════════════════════════════════════════════════════════════════════

(function (root) {
  const VIEWPORT_WIDTH = 1200;
  const VIEWPORT_HEIGHT = 760;
  const WORLD_WIDTH = 1760;
  const WORLD_HEIGHT = 760;

  const SALAS_BOUNDS = [
    { id: 'engenharia', x1: 0,    y1: 0,   x2: 640,  y2: 430 },
    { id: 'reuniao',    x1: 0,    y1: 430, x2: 640,  y2: 760 },
    { id: 'lounge',     x1: 640,  y1: 0,   x2: 1200, y2: 430 },
    { id: 'boxe',       x1: 640,  y1: 430, x2: 1200, y2: 760 },
    { id: 'dormitorio', x1: 1200, y1: 0,   x2: 1760, y2: 760 }
  ];

  function calcularWorldBounds(salas = SALAS_BOUNDS) {
    if (!Array.isArray(salas) || salas.length === 0) {
      return { minX: 0, minY: 0, maxX: WORLD_WIDTH, maxY: WORLD_HEIGHT, width: WORLD_WIDTH, height: WORLD_HEIGHT };
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const s of salas) {
      if (!s) continue;
      if (Number.isFinite(s.x1)) minX = Math.min(minX, s.x1);
      if (Number.isFinite(s.y1)) minY = Math.min(minY, s.y1);
      if (Number.isFinite(s.x2)) maxX = Math.max(maxX, s.x2);
      if (Number.isFinite(s.y2)) maxY = Math.max(maxY, s.y2);
    }
    if (!Number.isFinite(minX)) minX = 0;
    if (!Number.isFinite(minY)) minY = 0;
    if (!Number.isFinite(maxX)) maxX = WORLD_WIDTH;
    if (!Number.isFinite(maxY)) maxY = WORLD_HEIGHT;
    return {
      minX,
      minY,
      maxX,
      maxY,
      width: Math.max(VIEWPORT_WIDTH, maxX - minX),
      height: Math.max(VIEWPORT_HEIGHT, maxY - minY)
    };
  }

  const FOCOS_COMODOS = {
    engenharia: { x: 0, y: 0, cx: 320, cy: 235, rotulo: 'Engenharia & Kanban' },
    reuniao:    { x: 0, y: 0, cx: 320, cy: 590, rotulo: 'Sala de Reunião Gruppe' },
    lounge:     { x: 0, y: 0, cx: 920, cy: 235, rotulo: 'Lounge & Ping-Pong' },
    boxe:       { x: 0, y: 0, cx: 920, cy: 590, rotulo: 'PR Clash Arena' },
    dormitorio: { x: WORLD_WIDTH - VIEWPORT_WIDTH, y: 0, cx: 1480, cy: 380, rotulo: 'Dormitório' }
  };

  const FAIXAS_SONO_AGENTES = {
    'AGT-006': { inicio: '22:00', fim: '06:00', duracaoHoras: 8,   inicioMin: 22 * 60,      fimMin: 6 * 60 },
    'AGT-003': { inicio: '22:30', fim: '06:00', duracaoHoras: 7.5, inicioMin: 22 * 60 + 30, fimMin: 6 * 60 },
    'AGT-002': { inicio: '23:00', fim: '06:00', duracaoHoras: 7,   inicioMin: 23 * 60,      fimMin: 6 * 60 },
    'AGT-005': { inicio: '23:00', fim: '05:30', duracaoHoras: 6.5, inicioMin: 23 * 60,      fimMin: 5 * 60 + 30 },
    'AGT-004': { inicio: '23:30', fim: '06:00', duracaoHoras: 6.5, inicioMin: 23 * 60 + 30, fimMin: 6 * 60 },
    'AGT-001': { inicio: '00:00', fim: '06:00', duracaoHoras: 6,   inicioMin: 0,            fimMin: 6 * 60 },
    'AGT-007': { inicio: '00:30', fim: '06:30', duracaoHoras: 6,   inicioMin: 30,           fimMin: 6 * 60 + 30 }
  };

  const CAMAS_DORMITORIO = {
    'AGT-006': {
      id: 'AGT-006',
      nomeCurto: 'Nora',
      x: 1240,
      y: 122,
      w: 60,
      h: 104,
      criadoX: 1304,
      criadoY: 126,
      criadoW: 30,
      criadoH: 36,
      approachX: 1270,
      approachY: 248,
      sleepX: 1270,
      sleepY: 174,
      dirParado: 'up',
      cor: '#0891B2',
      corLight: '#22D3EE',
      acessorio: 'celular',
      rotuloCama: 'Dormitório — Cama Nora'
    },
    'AGT-003': {
      id: 'AGT-003',
      nomeCurto: 'Helena',
      x: 1396,
      y: 122,
      w: 60,
      h: 104,
      criadoX: 1460,
      criadoY: 126,
      criadoW: 30,
      criadoH: 36,
      approachX: 1426,
      approachY: 248,
      sleepX: 1426,
      sleepY: 174,
      dirParado: 'up',
      cor: '#7C3AED',
      corLight: '#A78BFA',
      acessorio: 'prancheta',
      rotuloCama: 'Dormitório — Cama Helena'
    },
    'AGT-002': {
      id: 'AGT-002',
      nomeCurto: 'Sofia',
      x: 1552,
      y: 122,
      w: 60,
      h: 104,
      criadoX: 1616,
      criadoY: 126,
      criadoW: 30,
      criadoH: 36,
      approachX: 1582,
      approachY: 248,
      sleepX: 1582,
      sleepY: 174,
      dirParado: 'up',
      cor: '#059669',
      corLight: '#34D399',
      acessorio: 'oculos_lupa',
      rotuloCama: 'Dormitório — Cama Sofia'
    },
    'AGT-005': {
      id: 'AGT-005',
      nomeCurto: 'Maya',
      x: 1228,
      y: 492,
      w: 60,
      h: 104,
      criadoX: 1292,
      criadoY: 496,
      criadoW: 30,
      criadoH: 36,
      approachX: 1258,
      approachY: 472,
      sleepX: 1258,
      sleepY: 544,
      dirParado: 'down',
      cor: '#DB2777',
      corLight: '#F472B6',
      acessorio: 'paleta',
      rotuloCama: 'Dormitório — Cama Maya'
    },
    'AGT-004': {
      id: 'AGT-004',
      nomeCurto: 'Marcus',
      x: 1362,
      y: 492,
      w: 60,
      h: 104,
      criadoX: 1426,
      criadoY: 496,
      criadoW: 30,
      criadoH: 36,
      approachX: 1392,
      approachY: 472,
      sleepX: 1392,
      sleepY: 544,
      dirParado: 'down',
      cor: '#D97706',
      corLight: '#FBBF24',
      acessorio: 'livro_xicara',
      rotuloCama: 'Dormitório — Cama Marcus'
    },
    'AGT-001': {
      id: 'AGT-001',
      nomeCurto: 'Alex',
      x: 1496,
      y: 492,
      w: 60,
      h: 104,
      criadoX: 1560,
      criadoY: 496,
      criadoW: 30,
      criadoH: 36,
      approachX: 1526,
      approachY: 472,
      sleepX: 1526,
      sleepY: 544,
      dirParado: 'down',
      cor: '#0047BB',
      corLight: '#38BDF8',
      acessorio: 'fone_notebook',
      rotuloCama: 'Dormitório — Cama Alex'
    },
    'AGT-007': {
      id: 'AGT-007',
      nomeCurto: 'Dante',
      x: 1630,
      y: 492,
      w: 60,
      h: 104,
      criadoX: 1694,
      criadoY: 496,
      criadoW: 30,
      criadoH: 36,
      approachX: 1660,
      approachY: 472,
      sleepX: 1660,
      sleepY: 544,
      dirParado: 'down',
      cor: '#EA580C',
      corLight: '#FB923C',
      acessorio: 'bussola_lupa',
      rotuloCama: 'Dormitório — Cama Dante'
    }
  };

  const OBSTACULOS_DORMITORIO = [
    // Divisória vertical entre Lounge/Arena e Dormitório (x = 1194..1206) com porta em y = 213..287
    { x1: 1194, y1: 84,  x2: 1206, y2: 212 },
    { x1: 1194, y1: 288, x2: 1206, y2: 760 },
    ...Object.values(CAMAS_DORMITORIO).flatMap((cama) => ([
      { x1: cama.x, y1: cama.y, x2: cama.x + cama.w, y2: cama.y + cama.h },
      { x1: cama.criadoX, y1: cama.criadoY, x2: cama.criadoX + cama.criadoW, y2: cama.criadoY + cama.criadoH }
    ]))
  ];

  function clampCamera(x, y, worldW = WORLD_WIDTH, worldH = WORLD_HEIGHT, viewW = VIEWPORT_WIDTH, viewH = VIEWPORT_HEIGHT, zoom = 1) {
    const z = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
    const effViewW = viewW / z;
    const effViewH = viewH / z;
    const minX = effViewW > worldW ? -Math.round((effViewW - worldW) / 2) : 0;
    const minY = effViewH > worldH ? -Math.round((effViewH - worldH) / 2) : 0;
    const maxX = effViewW > worldW ? minX : Math.max(0, worldW - effViewW);
    const maxY = effViewH > worldH ? minY : Math.max(0, worldH - effViewH);
    const safeX = Number.isFinite(x) ? x : 0;
    const safeY = Number.isFinite(y) ? y : 0;
    return {
      x: Math.max(minX, Math.min(maxX, safeX)),
      y: Math.max(minY, Math.min(maxY, safeY))
    };
  }

  function converterHoraParaMinutos(valor) {
    if (typeof valor === 'number' && Number.isFinite(valor)) {
      const normalizado = ((valor % 24) + 24) % 24;
      return Math.round(normalizado * 60) % (24 * 60);
    }
    if (typeof valor === 'string') {
      const m = valor.trim().match(/^(\d{1,2}):(\d{2})$/);
      if (m) {
        const hh = Number(m[1]);
        const mm = Number(m[2]);
        if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
          return hh * 60 + mm;
        }
      }
    }
    if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
      return valor.getHours() * 60 + valor.getMinutes();
    }
    return null;
  }

  function estaNaJanelaSonoMinutos(id, minutosReferencia) {
    const faixa = FAIXAS_SONO_AGENTES[id];
    if (!faixa || typeof minutosReferencia !== 'number' || !Number.isFinite(minutosReferencia)) return false;
    const min = ((Math.floor(minutosReferencia) % (24 * 60)) + 24 * 60) % (24 * 60);
    if (faixa.inicioMin > faixa.fimMin) {
      return min >= faixa.inicioMin || min < faixa.fimMin;
    }
    return min >= faixa.inicioMin && min < faixa.fimMin;
  }

  function estaNaJanelaSono(id, horaReferencia) {
    const min = converterHoraParaMinutos(horaReferencia);
    if (min === null) return false;
    return estaNaJanelaSonoMinutos(id, min);
  }

  function obterHorarioEfetivoSono(faseDia, horaSimuladaStr, agora = new Date()) {
    if (faseDia === 'anoitecer' && horaSimuladaStr && horaSimuladaStr !== 'real') {
      const mins = converterHoraParaMinutos(horaSimuladaStr);
      if (mins !== null) return mins;
    }
    return agora.getHours() * 60 + agora.getMinutes();
  }

  function deveExibirControleHorarioSimulado(faseDia) {
    return faseDia === 'anoitecer';
  }

  function obterTextoJanelaSono(id) {
    const faixa = FAIXAS_SONO_AGENTES[id];
    if (!faixa) return 'Descanso noturno (22h–06h)';
    return `Descanso noturno (${faixa.inicio}–${faixa.fim})`;
  }

  const api = {
    VIEWPORT_WIDTH,
    VIEWPORT_HEIGHT,
    WORLD_WIDTH,
    WORLD_HEIGHT,
    SALAS_BOUNDS,
    calcularWorldBounds,
    FOCOS_COMODOS,
    FAIXAS_SONO_AGENTES,
    CAMAS_DORMITORIO,
    OBSTACULOS_DORMITORIO,
    clampCamera,
    converterHoraParaMinutos,
    estaNaJanelaSonoMinutos,
    estaNaJanelaSono,
    obterHorarioEfetivoSono,
    deveExibirControleHorarioSimulado,
    obterTextoJanelaSono
  };

  root.GruppeDormitorio = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);

