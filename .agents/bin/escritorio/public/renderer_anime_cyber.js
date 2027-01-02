// ═══════════════════════════════════════════════════════════════════════════
// Renderizador Anime Cyberpunk (Cel-Shaded Hi-Fi) — GruppeNexus
// Estética: Cyberpunk Anime (lineart fino colorido #1E1B4B, cel-shading em
// 3 camadas, rim lighting ciano/magenta, cabelo com halo especular, olhos
// expressivos com brilho duplo, megacidade neon nas janelas, piso reflexivo,
// balões glassmorphism angulares e crachás neon).
// Mantém 100% de paridade espacial/hitboxes com o motor 16-Bit e Quadrinhos HQ.
// Desempenho: sem shadowBlur em loops de animação — glows feitos com gradientes
// radiais e camadas translúcidas leves, preservando 30/60 FPS.
// ═══════════════════════════════════════════════════════════════════════════

(function (root) {
  const INK = '#1E1B4B';
  const INK_DARK = '#090D16';

  const SKY_CACHE = new Map();
  const SKYLINE_CACHE = new Map();
  const CACHE_SPRITE_ANIME = {};
  const SHARED = root.GruppeRendererShared || null;

  const LAYOUT_ESCRITORIO = (SHARED && SHARED.LAYOUT_ESCRITORIO) || Object.freeze({
    sofa: Object.freeze({ x: 682, y: 342, w: 94, h: 44, lugares: 3 }),
    mesaCentro: Object.freeze({ x: 696, y: 314, w: 64, h: 20 }),
    mesaBistro: Object.freeze({ cx: 805, cy: 134, rx: 16, ry: 9 }),
    placarPingPong: Object.freeze({ x: 848, y: 110, w: 160, h: 22 }),
    coffeeBar: Object.freeze({ x: 658, y: 92, w: 74, h: 34 }),
    pingPong: Object.freeze({ x: 860, y: 195, w: 210, h: 90, yAnime: 200, hAnime: 92 })
  });

  const PATTERNS_ANIME = {
    hexGrid: null,
    scanlines: null,
    carpetWeave: null
  };
  let patternsAnimeInicializado = false;

  // Paletas oficiais dos 7 agentes (identidade dos crachás preservada) + toques cyberpunk
  const PERFIS_ANIME = {
    'AGT-001': {
      nome: 'Alex',
      primaria: '#2563EB', sombra: '#1E3A8A', luz: '#60A5FA', neon: '#38BDF8',
      cabelo: '#3B2110', cabeloLuz: '#8A5636', pele: '#F5CBA7', peleSombra: '#D9955A',
      iris: '#0284C7', sapato: '#DC2626', feminino: false,
      tipoCabelo: 'espetado', acessorioTipo: 'visor_holo'
    },
    'AGT-002': {
      nome: 'Sofia',
      primaria: '#10B981', sombra: '#065F46', luz: '#6EE7B7', neon: '#34D399',
      cabelo: '#7C2D12', cabeloLuz: '#F59E0B', pele: '#FFE4C4', peleSombra: '#E0A978',
      iris: '#059669', sapato: '#1E293B', batom: '#E11D48', brinco: '#FACC15', feminino: true,
      tipoCabelo: 'longo_ondulado', acessorioTipo: 'lente_scanner'
    },
    'AGT-003': {
      nome: 'Helena',
      primaria: '#7C3AED', sombra: '#4C1D95', luz: '#C084FC', neon: '#C084FC',
      cabelo: '#1F1612', cabeloLuz: '#7C3AED', pele: '#FDE2C8', peleSombra: '#D99B66',
      iris: '#8B5CF6', sapato: '#2E1065', batom: '#BE185D', brinco: '#F8FAFC', feminino: true,
      tipoCabelo: 'bob_capa', acessorioTipo: 'headset_neural'
    },
    'AGT-004': {
      nome: 'Marcus',
      primaria: '#D97706', sombra: '#78350F', luz: '#FBBF24', neon: '#FBBF24',
      cabelo: '#451A03', cabeloLuz: '#B45309', pele: '#F3C39A', peleSombra: '#C68642',
      iris: '#B45309', sapato: '#451A03', feminino: false,
      tipoCabelo: 'curto_firme', acessorioTipo: 'visor_tatico'
    },
    'AGT-005': {
      nome: 'Maya',
      primaria: '#DB2777', sombra: '#831843', luz: '#F472B6', neon: '#F472B6',
      cabelo: '#18181B', cabeloLuz: '#F472B6', pele: '#FFE4E6', peleSombra: '#E5A9B4',
      iris: '#EC4899', sapato: '#F43F5E', batom: '#F43F5E', brinco: '#38BDF8', feminino: true,
      tipoCabelo: 'franja_mecha', acessorioTipo: 'fones_neon'
    },
    'AGT-006': {
      nome: 'Nora',
      primaria: '#0891B2', sombra: '#164E63', luz: '#67E8F9', neon: '#22D3EE',
      cabelo: '#0F172A', cabeloLuz: '#22D3EE', pele: '#FDE2C8', peleSombra: '#D99B66',
      iris: '#06B6D4', sapato: '#0E7490', batom: '#E11D48', brinco: '#22D3EE', feminino: true,
      tipoCabelo: 'rabo_ciano', acessorioTipo: 'aureola_holo'
    },
    'AGT-007': {
      nome: 'Dante',
      primaria: '#EA580C', sombra: '#9A3412', luz: '#FB923C', neon: '#FB923C',
      cabelo: '#271912', cabeloLuz: '#FB923C', pele: '#F3C39A', peleSombra: '#C68642',
      iris: '#EA580C', sapato: '#451A03', feminino: false,
      tipoCabelo: 'rebelde', acessorioTipo: 'visor_scout'
    }
  };

  // Utilitário seguro de retângulo arredondado (reutiliza renderer_shared quando carregado)
  function roundRectPath(ctx, x, y, w, h, r) {
    if (SHARED && typeof SHARED.roundRectPath === 'function') {
      return SHARED.roundRectPath(ctx, x, y, w, h, r);
    }
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function criarCanvasOffscreen(w, h) {
    if (SHARED && typeof SHARED.criarCanvasOffscreen === 'function') {
      return SHARED.criarCanvasOffscreen(w, h);
    }
    if (typeof document === 'undefined' || !document.createElement) return null;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function criarCanvasPatternAnime(w, h, drawFn) {
    if (SHARED && typeof SHARED.criarCanvasPattern === 'function') {
      return SHARED.criarCanvasPattern(w, h, drawFn, 'repeat');
    }
    const c = criarCanvasOffscreen(w, h);
    if (!c || typeof c.getContext !== 'function') return null;
    const g = c.getContext('2d');
    if (!g) return null;
    if (typeof drawFn === 'function') drawFn(g);
    return typeof g.createPattern === 'function' ? g.createPattern(c, 'repeat') : null;
  }

  function ensurePatternsAnime() {
    if (patternsAnimeInicializado || typeof document === 'undefined') return;
    patternsAnimeInicializado = true;

    // 1. Micro-grade hexagonal/metálica sutil para piso Dev e Lounge (20×18)
    PATTERNS_ANIME.hexGrid = criarCanvasPatternAnime(20, 18, (g) => {
      g.strokeStyle = 'rgba(34, 211, 238, 0.09)';
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(5, 0);
      g.lineTo(15, 0);
      g.lineTo(20, 9);
      g.lineTo(15, 18);
      g.lineTo(5, 18);
      g.lineTo(0, 9);
      g.closePath();
      g.stroke();
    });

    // 2. Scanlines finas para telas de monitores, fliperama e painéis (4×4)
    PATTERNS_ANIME.scanlines = criarCanvasPatternAnime(4, 4, (g) => {
      g.fillStyle = 'rgba(9, 13, 22, 0.28)';
      g.fillRect(0, 0, 4, 1);
    });

    // 3. Trama diagonal suave para tapetes (8×8)
    PATTERNS_ANIME.carpetWeave = criarCanvasPatternAnime(8, 8, (g) => {
      g.strokeStyle = 'rgba(232, 121, 249, 0.09)';
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(0, 8);
      g.lineTo(8, 0);
      g.stroke();
    });
  }

  function obterPatternsAnime() {
    ensurePatternsAnime();
    return { ...PATTERNS_ANIME };
  }

  function limparCacheSpritesAnime() {
    Object.keys(CACHE_SPRITE_ANIME).forEach((k) => {
      delete CACHE_SPRITE_ANIME[k];
    });
  }

  // Neon Auto-Dimming: modula intensidade luminosa conforme faseDia (0 ms/frame no cache estático)
  function obterConfigNeonPorFase(faseDia) {
    const f = String(faseDia || 'noite').toLowerCase();
    if (f === 'dia' || f === 'amanhecer' || f === 'manha') {
      return {
        modoNoturno: false,
        ledAlpha: f === 'amanhecer' ? 0.44 : 0.28,
        underglowAlpha: f === 'amanhecer' ? 0.20 : 0.10,
        luminariaAlpha: f === 'amanhecer' ? 0.18 : 0.08,
        abajurAlpha: f === 'amanhecer' ? 0.16 : 0.06,
        vidroAlpha: f === 'amanhecer' ? 0.15 : 0.20,
        glowBancadaHex: f === 'amanhecer' ? '26' : '16'
      };
    }
    if (f === 'entardecer' || f === 'tarde') {
      return {
        modoNoturno: true,
        ledAlpha: 0.84,
        underglowAlpha: 0.36,
        luminariaAlpha: 0.32,
        abajurAlpha: 0.36,
        vidroAlpha: 0.10,
        glowBancadaHex: '44'
      };
    }
    return {
      modoNoturno: true,
      ledAlpha: 1.0,
      underglowAlpha: 0.48,
      luminariaAlpha: 0.44,
      abajurAlpha: 0.50,
      vidroAlpha: 0.08,
      glowBancadaHex: '58'
    };
  }

  function desenharPlacaAngular(ctx, x, y, w, h, titulo, subtitulo, corNeon = '#22D3EE') {
    const slant = 6;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + slant, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - slant, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fillStyle = 'rgba(10, 14, 38, 0.90)';
    ctx.fill();
    ctx.strokeStyle = corNeon;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Filete lateral de acento neon
    ctx.fillStyle = corNeon;
    ctx.beginPath();
    ctx.moveTo(x + slant, y + 2);
    ctx.lineTo(x + slant + 4, y + 2);
    ctx.lineTo(x + 6, y + h - 2);
    ctx.lineTo(x + 2, y + h - 2);
    ctx.closePath();
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 8.5px "JetBrains Mono", monospace';
    ctx.fillText(titulo, x + 13, subtitulo ? y + 12 : y + h / 2 + 3);
    if (subtitulo) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '7px "JetBrains Mono", monospace';
      ctx.fillText(subtitulo, x + 13, y + 23);
    }
    ctx.restore();
  }

  function desenharDiamanteGruppeAnime(ctx, cx, cy, radius, cor = '#22D3EE', alpha = 0.28) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = cor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx + radius * 0.92, cy);
    ctx.lineTo(cx, cy + radius);
    ctx.lineTo(cx - radius * 0.92, cy);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = cor;
    ctx.globalAlpha = alpha * 0.24;
    ctx.fill();
    ctx.globalAlpha = alpha * 0.8;
    ctx.beginPath();
    ctx.moveTo(cx - radius * 0.45, cy);
    ctx.lineTo(cx, cy - radius * 0.45);
    ctx.lineTo(cx + radius * 0.45, cy);
    ctx.lineTo(cx, cy + radius * 0.45);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // ── 1. PISO FUTURISTA ESCURO COM GRADE NEON & SETORES ────────────────────
  function desenharPisoAnime(ctx, worldWidth, worldHeight) {
    ensurePatternsAnime();
    ctx.save();

    // Base do Estúdio Dev & Sala de Reunião (x: 0..640)
    const floorDev = ctx.createLinearGradient(0, 84, 0, worldHeight);
    floorDev.addColorStop(0, '#111834');
    floorDev.addColorStop(1, '#0B0F24');
    ctx.fillStyle = floorDev;
    ctx.fillRect(0, 84, 640, worldHeight - 84);

    // Base do Lounge / Arcade / Arena (x: 640..1200)
    const floorLounge = ctx.createLinearGradient(640, 84, 1200, worldHeight);
    floorLounge.addColorStop(0, '#151232');
    floorLounge.addColorStop(1, '#0C0A22');
    ctx.fillStyle = floorLounge;
    ctx.fillRect(640, 84, 560, worldHeight - 84);

    if (PATTERNS_ANIME.hexGrid) {
      ctx.save();
      ctx.fillStyle = PATTERNS_ANIME.hexGrid;
      ctx.fillRect(0, 84, 1200, worldHeight - 84);
      ctx.restore();
    }

    // Base do Dormitório (x: 1200..worldWidth) — tom índigo acolhedor
    const floorDorm = ctx.createLinearGradient(1200, 84, worldWidth, worldHeight);
    floorDorm.addColorStop(0, '#1B1536');
    floorDorm.addColorStop(1, '#120E28');
    ctx.fillStyle = floorDorm;
    ctx.fillRect(1200, 84, worldWidth - 1200, worldHeight - 84);

    // Grade sutil ciano (Dev/Reunião)
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= 640; x += 40) {
      ctx.moveTo(x, 84);
      ctx.lineTo(x, worldHeight);
    }
    for (let y = 84; y <= worldHeight; y += 40) {
      ctx.moveTo(0, y);
      ctx.lineTo(640, y);
    }
    ctx.stroke();

    // Grade sutil magenta/violeta (Lounge)
    ctx.strokeStyle = 'rgba(232, 121, 249, 0.11)';
    ctx.beginPath();
    for (let x = 640; x <= 1200; x += 40) {
      ctx.moveTo(x, 84);
      ctx.lineTo(x, worldHeight);
    }
    for (let y = 84; y <= worldHeight; y += 40) {
      ctx.moveTo(640, y);
      ctx.lineTo(1200, y);
    }
    ctx.stroke();

    // Tábuas noturnas sutis no Dormitório
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.10)';
    ctx.beginPath();
    for (let y = 84; y <= worldHeight; y += 28) {
      ctx.moveTo(1200, y);
      ctx.lineTo(worldWidth, y);
    }
    ctx.stroke();

    // Reflexos neon suaves vindos das janelas panorâmicas
    [384, 870, 1566].forEach((rx, i) => {
      const cor = i === 1 ? 'rgba(232, 121, 249, 0.11)' : 'rgba(34, 211, 238, 0.12)';
      const rg = ctx.createRadialGradient(rx, 140, 16, rx, 190, 210);
      rg.addColorStop(0, cor);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(Math.max(0, rx - 210), 84, 420, 260);
    });

    // Emblema diamante Gruppe sutil no corredor principal do Estúdio Dev
    desenharDiamanteGruppeAnime(ctx, 320, 236, 46, '#22D3EE', 0.18);

    // Moldura de tapete neon do Lounge superior com trama suave
    ctx.fillStyle = 'rgba(232, 121, 249, 0.06)';
    roundRectPath(ctx, 668, 180, 504, 216, 12);
    ctx.fill();
    if (PATTERNS_ANIME.carpetWeave) {
      ctx.save();
      roundRectPath(ctx, 668, 180, 504, 216, 12);
      ctx.fillStyle = PATTERNS_ANIME.carpetWeave;
      ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(244, 114, 182, 0.35)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, 668, 180, 504, 216, 12);
    ctx.stroke();

    // Tapete central do Dormitório com trama suave
    ctx.fillStyle = 'rgba(91, 33, 182, 0.25)';
    roundRectPath(ctx, 1300, 320, 300, 170, 14);
    ctx.fill();
    if (PATTERNS_ANIME.carpetWeave) {
      ctx.save();
      roundRectPath(ctx, 1300, 320, 300, 170, 14);
      ctx.fillStyle = PATTERNS_ANIME.carpetWeave;
      ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.4)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.restore();
  }

  // ── 2. JANELAS PANORÂMICAS DE MEGACIDADE CYBERPUNK (CACHE OFFSCREEN) ───────
  function paletaCeuPorFase(faseDia) {
    switch (faseDia) {
      case 'manha':
        return { top: '#1E1B4B', mid: '#6D28D9', bot: '#F472B6', astro: '#FDE68A', glow: 'rgba(253,230,138,0.34)', fog: 'rgba(244,114,182,0.22)', far: '#312E81', near: '#1E1B4B' };
      case 'dia':
        return { top: '#0C4A6E', mid: '#2563EB', bot: '#67E8F9', astro: '#FEF08A', glow: 'rgba(254,240,138,0.32)', fog: 'rgba(103,232,249,0.22)', far: '#1E3A8A', near: '#0F172A' };
      case 'tarde':
        return { top: '#312E81', mid: '#9D174D', bot: '#FB923C', astro: '#FDE047', glow: 'rgba(251,146,60,0.36)', fog: 'rgba(251,146,60,0.20)', far: '#4C1D95', near: '#1E1038' };
      case 'anoitecer':
        return { top: '#1E1038', mid: '#701A75', bot: '#EC4899', astro: '#FDE68A', glow: 'rgba(244,114,182,0.36)', fog: 'rgba(236,72,153,0.20)', far: '#2E1065', near: '#120A2A' };
      case 'madrugada':
        return { top: '#020617', mid: '#0F172A', bot: '#1E1B4B', astro: '#E0F2FE', glow: 'rgba(34,211,238,0.32)', fog: 'rgba(34,211,238,0.16)', far: '#0B1228', near: '#060916' };
      case 'noite':
      default:
        return { top: '#040714', mid: '#0F173A', bot: '#1E1B4B', astro: '#E0F2FE', glow: 'rgba(56,189,248,0.36)', fog: 'rgba(34,211,238,0.18)', far: '#0C1430', near: '#070B1C' };
    }
  }

  function obterCacheCeuAnime(ww, wh, faseDia) {
    const key = `${ww}x${wh}|${faseDia}`;
    if (SKY_CACHE.has(key)) return SKY_CACHE.get(key);
    const c = criarCanvasOffscreen(ww, wh);
    if (!c) return null;
    const g = c.getContext('2d');
    const p = paletaCeuPorFase(faseDia);

    const grad = g.createLinearGradient(0, 0, 0, wh);
    grad.addColorStop(0, p.top);
    grad.addColorStop(0.58, p.mid);
    grad.addColorStop(1, p.bot);
    g.fillStyle = grad;
    g.fillRect(0, 0, ww, wh);

    // Lua / Sol synthwave + halo radial
    const ax = Math.round(ww * 0.78);
    const ay = Math.round(wh * 0.32);
    const ag = g.createRadialGradient(ax, ay, 3, ax, ay, 28);
    ag.addColorStop(0, p.glow);
    ag.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = ag;
    g.beginPath();
    ag && g.arc(ax, ay, 28, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = p.astro;
    g.beginPath();
    g.arc(ax, ay, 10.5, 0, Math.PI * 2);
    g.fill();

    // Estrelas fixas
    for (let i = 0; i < 16; i++) {
      const sx = (i * 37 + 13) % ww;
      const sy = (i * 17 + 5) % Math.max(12, wh - 30);
      g.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.85)' : 'rgba(186,230,253,0.6)';
      g.fillRect(sx, sy, i % 4 === 0 ? 1.8 : 1.2, i % 4 === 0 ? 1.8 : 1.2);
    }

    SKY_CACHE.set(key, c);
    return c;
  }

  function obterCacheSkylineAnime(ww, wh, idx, faseDia) {
    const key = `${ww}x${wh}|${idx}|${faseDia}`;
    if (SKYLINE_CACHE.has(key)) return SKYLINE_CACHE.get(key);
    const c = criarCanvasOffscreen(ww, wh);
    if (!c) return null;
    const g = c.getContext('2d');
    const p = paletaCeuPorFase(faseDia);

    const seed = (idx + 1) * 19;
    // Camada distante
    g.fillStyle = p.far;
    for (let x = 0; x < ww; x += 26) {
      const h = 18 + ((x * 7 + seed) % 28);
      g.fillRect(x, wh - h, 24, h);
    }

    // Neblina entre camadas
    const fog = g.createLinearGradient(0, wh - 36, 0, wh);
    fog.addColorStop(0, 'rgba(0,0,0,0)');
    fog.addColorStop(1, p.fog);
    g.fillStyle = fog;
    g.fillRect(0, wh - 36, ww, 36);

    // Camada próxima + janelas acesas + letreiros
    const signs = ['#22D3EE', '#F472B6', '#A855F7', '#38BDF8', '#FB923C', '#34D399'];
    let bIdx = 0;
    for (let x = 4; x < ww - 16; x += 32) {
      const bw = 24 + ((bIdx * 5 + idx * 3) % 8);
      const bh = 16 + ((bIdx * 11 + seed) % 24);
      g.fillStyle = p.near;
      g.fillRect(x, wh - bh, bw, bh);
      // Janelinhas
      for (let ry = wh - bh + 4; ry < wh - 4; ry += 5) {
        for (let rx = x + 3; rx < x + bw - 5; rx += 5) {
          if ((rx + ry + idx * 3) % 4 === 0) {
            g.fillStyle = (rx + ry) % 3 === 0 ? '#67E8F9' : '#FDE68A';
            g.fillRect(rx, ry, 2, 2);
          }
        }
      }
      // Suporte de letreiro neon vertical
      g.fillStyle = signs[(bIdx + idx) % signs.length];
      g.fillRect(x + bw - 4, wh - bh + 5, 2, Math.min(14, bh - 7));
      bIdx++;
    }

    SKYLINE_CACHE.set(key, c);
    return c;
  }

  function desenharLightTrailsJanelaAnime(ctx, wx, wy, ww, wh, idx, faseDia, globalTick, movimentoReduzido = false) {
    const f = String(faseDia || 'noite').toLowerCase();
    const multFase = (f === 'dia' || f === 'manha')
      ? 0.28
      : (f === 'amanhecer' ? 0.50 : (f === 'entardecer' || f === 'tarde' ? 0.80 : 1.0));
    const tickEfetivo = movimentoReduzido ? 0 : globalTick;
    const trilhas = [
      { yOff: 18, vel: 0.72, dir: 1, len: 34, cor: '34, 211, 238', fase: idx * 71 },
      { yOff: 31, vel: 1.08, dir: -1, len: 42, cor: idx === 1 ? '232, 121, 249' : '244, 114, 182', fase: idx * 109 + 40 },
      { yOff: 43, vel: 0.52, dir: 1, len: 24, cor: idx === 2 ? '167, 139, 250' : '251, 191, 36', fase: idx * 53 + 115 }
    ];

    const span = ww + 96;
    ctx.save();
    for (const tr of trilhas) {
      const bruto = (tr.fase + tickEfetivo * tr.vel) % span;
      const hx = tr.dir > 0
        ? (wx - 48 + bruto)
        : (wx + ww + 48 - bruto);
      const tx = hx - tr.dir * tr.len;
      const ly = wy + tr.yOff;

      // Trilha translúcida (gradiente linear leve, sem shadowBlur)
      const grad = typeof ctx.createLinearGradient === 'function'
        ? ctx.createLinearGradient(tx, ly, hx, ly)
        : null;
      if (grad) {
        grad.addColorStop(0, `rgba(${tr.cor}, 0)`);
        grad.addColorStop(0.65, `rgba(${tr.cor}, ${(0.42 * multFase).toFixed(3)})`);
        grad.addColorStop(1, `rgba(255, 255, 255, ${(0.82 * multFase).toFixed(3)})`);
        ctx.strokeStyle = grad;
      } else {
        ctx.strokeStyle = `rgba(${tr.cor}, ${(0.55 * multFase).toFixed(3)})`;
      }
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(tx, ly);
      ctx.lineTo(hx, ly);
      ctx.stroke();

      // Núcleo fino luminoso + ponta de veículo/drone
      ctx.strokeStyle = `rgba(${tr.cor}, ${(0.78 * multFase).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx - tr.dir * tr.len * 0.55, ly);
      ctx.lineTo(hx, ly);
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 255, 255, ${(0.85 * multFase).toFixed(3)})`;
      ctx.fillRect(hx - 1, ly - 1, 2.2, 2);
    }
    ctx.restore();
  }

  function desenharJanelaPanoramicaAnime(ctx, wx, ww, idx, faseDia, globalTick, corMoldura = '#22D3EE', opcoes = {}) {
    const wy = 14;
    const wh = 58;
    const accent = idx === 1 ? '#E879F9' : '#22D3EE';
    const movimentoReduzido = Boolean(opcoes?.movimentoReduzido);

    ctx.save();
    roundRectPath(ctx, wx, wy, ww, wh, 4);
    ctx.clip();

    const ceu = obterCacheCeuAnime(ww, wh, faseDia);
    if (ceu && ctx.drawImage) {
      ctx.drawImage(ceu, wx, wy);
    } else {
      ctx.fillStyle = paletaCeuPorFase(faseDia).top;
      ctx.fillRect(wx, wy, ww, wh);
    }

    const sky = obterCacheSkylineAnime(ww, wh, idx, faseDia);
    if (sky && ctx.drawImage) {
      ctx.drawImage(sky, wx, wy);
    }

    // Light-trails sutis de veículos/drones em parallax horizontal no skyline
    desenharLightTrailsJanelaAnime(ctx, wx, wy, ww, wh, idx, faseDia, globalTick, movimentoReduzido);

    // Pulso discreto em 3 letreiros neon verticais (animado sem shadowBlur)
    const pulse = movimentoReduzido ? 0.72 : (0.45 + 0.45 * Math.sin(globalTick * 0.06 + idx * 2.1));
    ctx.globalAlpha = pulse;
    ctx.fillStyle = idx === 1 ? '#F472B6' : '#22D3EE';
    ctx.fillRect(wx + 48, wy + 26, 2.5, 18);
    ctx.fillStyle = '#A855F7';
    ctx.fillRect(wx + 144, wy + 22, 2.5, 22);
    ctx.fillStyle = '#34D399';
    ctx.fillRect(wx + 216, wy + 28, 2.5, 14);
    ctx.globalAlpha = 1;

    // Reflexo diagonal sutil de vidro anime
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.beginPath();
    ctx.moveTo(wx + 18, wy);
    ctx.lineTo(wx + 44, wy);
    ctx.lineTo(wx + 14, wy + wh);
    ctx.lineTo(wx - 12, wy + wh);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // Moldura metálica com filete neon
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    roundRectPath(ctx, wx, wy, ww, wh, 4);
    ctx.stroke();

    ctx.strokeStyle = accent || corMoldura;
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, wx, wy, ww, wh, 4);
    ctx.stroke();

    // Montantes verticais
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(wx + Math.floor(ww / 3), wy, 3, wh);
    ctx.fillRect(wx + Math.floor((ww * 2) / 3), wy, 3, wh);
    ctx.restore();
  }

  // ── 3. PAREDE SUPERIOR, KANBAN, COFFEE BAR E PLACAS DE SETOR ─────────────
  function desenharCoffeeBarAnime(ctx, faseDia) {
    const cb = LAYOUT_ESCRITORIO.coffeeBar;
    const neon = obterConfigNeonPorFase(faseDia);
    const x = cb.x;
    const y = cb.y;
    const w = cb.w;
    const h = cb.h;

    ctx.save();

    // Prateleira superior cyberpunk na parede (x: 658..732, y: 20..76 — livre antes da janela em 740)
    roundRectPath(ctx, x, 18, w, 56, 4);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 114, 182, 0.48)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Mini letreiro superior
    ctx.fillStyle = '#090D16';
    ctx.fillRect(x + 12, 22, w - 24, 11);
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 12, 22, w - 24, 11);
    ctx.fillStyle = '#67E8F9';
    ctx.font = 'bold 6.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('CYBER CAFÉ', x + w / 2, 30);
    ctx.textAlign = 'left';

    // Prateleira flutuante superior + under-shelf LED
    const sh1Y = 50;
    const sh2Y = 69;
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(x + 5, sh1Y, w - 10, 4);
    ctx.fillRect(x + 5, sh2Y, w - 10, 4);
    ctx.fillStyle = '#F472B6';
    ctx.fillRect(x + 6, sh1Y + 3, w - 12, 1.3);
    ctx.fillStyle = '#22D3EE';
    ctx.fillRect(x + 6, sh2Y + 3, w - 12, 1.3);

    // Potes de grãos e garrafas neon na prateleira 1
    ctx.fillStyle = '#78350F';
    roundRectPath(ctx, x + 9, sh1Y - 12, 11, 12, 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#FDE68A';
    ctx.fillRect(x + 11, sh1Y - 8, 7, 3);

    ctx.fillStyle = '#0F766E';
    roundRectPath(ctx, x + 23, sh1Y - 11, 10, 11, 2);
    ctx.fill();
    ctx.stroke();

    // Garrafas de xarope neon
    [
      { dx: 39, c: '#F472B6', gh: 13 },
      { dx: 48, c: '#38BDF8', gh: 11 },
      { dx: 57, c: '#C084FC', gh: 14 }
    ].forEach((b) => {
      ctx.fillStyle = b.c;
      roundRectPath(ctx, x + b.dx, sh1Y - b.gh + 2, 6, b.gh - 2, 1.5);
      ctx.fill();
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(x + b.dx + 1.5, sh1Y - b.gh, 3, 3);
    });

    // Canecas e copos na prateleira 2
    for (let i = 0; i < 4; i++) {
      const cx = x + 10 + i * 14;
      ctx.fillStyle = i % 2 === 0 ? '#E2E8F0' : '#334155';
      roundRectPath(ctx, cx, sh2Y - 8, 8, 8, 1.5);
      ctx.fill();
      ctx.strokeStyle = i % 2 === 0 ? '#22D3EE' : '#F472B6';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // Underglow magenta/ciano sob a base do balcão (Neon Auto-Dimming, sem shadowBlur)
    const underglow = ctx.createLinearGradient(x, y + h - 4, x, y + h + 15);
    underglow.addColorStop(0, `rgba(244, 114, 182, ${neon.underglowAlpha.toFixed(2)})`);
    underglow.addColorStop(0.45, `rgba(34, 211, 238, ${(neon.underglowAlpha * 0.5).toFixed(2)})`);
    underglow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = underglow;
    ctx.fillRect(x - 6, y + h - 4, w + 12, 19);

    // Sombra projetada do balcão 2.5D
    ctx.fillStyle = 'rgba(6, 10, 26, 0.65)';
    roundRectPath(ctx, x + 3, y + 5, w, h, 4);
    ctx.fill();

    // Base frontal do balcão 2.5D
    roundRectPath(ctx, x, y, w, h, 4);
    ctx.fillStyle = '#1E1B4B';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Tampo dark-tech chanfrado
    roundRectPath(ctx, x + 1, y + 1, w - 2, 20, 3);
    ctx.fillStyle = '#2A2F52';
    ctx.fill();
    ctx.fillStyle = 'rgba(103, 232, 249, 0.18)';
    ctx.fillRect(x + 4, y + 2, w - 8, 2);

    // Painel frontal inferior com divisórias metálicas e fita neon
    ctx.fillStyle = '#141736';
    ctx.fillRect(x + 2, y + 21, w - 4, h - 23);
    ctx.fillStyle = '#334155';
    ctx.fillRect(x + 25, y + 22, 1.5, h - 25);
    ctx.fillRect(x + 49, y + 22, 1.5, h - 25);
    ctx.fillStyle = '#F472B6';
    ctx.fillRect(x + 4, y + h - 4, Math.floor(w * 0.46), 2);
    ctx.fillStyle = '#22D3EE';
    ctx.fillRect(x + 4 + Math.floor(w * 0.46), y + h - 4, w - 8 - Math.floor(w * 0.46), 2);
    ctx.strokeStyle = '#F472B6';
    ctx.lineWidth = 1.3;
    roundRectPath(ctx, x, y, w, h, 4);
    ctx.stroke();

    // Máquina de espresso tech com LEDs de status
    const mx = x + 6;
    const my = y - 2;
    roundRectPath(ctx, mx, my, 28, 20, 3);
    ctx.fillStyle = '#0F172A';
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Cabeçote metálico & grupo
    ctx.fillStyle = '#334155';
    ctx.fillRect(mx + 3, my + 2, 22, 7);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(mx + 7, my + 9, 5, 4);
    ctx.fillRect(mx + 16, my + 9, 5, 4);
    // Bandeja gotejadora
    ctx.fillStyle = '#475569';
    ctx.fillRect(mx + 3, my + 15, 22, 3);
    // LEDs de status da máquina
    ctx.fillStyle = '#34D399';
    ctx.fillRect(mx + 5, my + 4, 3, 3);
    ctx.fillStyle = '#22D3EE';
    ctx.fillRect(mx + 10, my + 4, 3, 3);
    ctx.fillStyle = '#F472B6';
    ctx.fillRect(mx + 15, my + 4, 3, 3);
    ctx.fillStyle = '#FDE047';
    ctx.fillRect(mx + 20, my + 4, 3, 3);

    // Moedor compacto tech
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(x + 37, y + 4, 9, 13);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 37, y + 4, 9, 13);
    ctx.fillStyle = '#78350F';
    ctx.fillRect(x + 38, y - 1, 7, 5);

    // Xícaras alinhadas com pires
    [x + 50, x + 60].forEach((ux, i) => {
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(ux - 1, y + 13, 8, 2);
      ctx.fillStyle = '#F8FAFC';
      roundRectPath(ctx, ux, y + 6, 6, 7, 1.5);
      ctx.fill();
      ctx.strokeStyle = i === 0 ? '#22D3EE' : '#F472B6';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.fillStyle = '#78350F';
      ctx.fillRect(ux + 1, y + 7, 4, 1.8);
    });

    ctx.restore();
  }

  function desenharParedeSuperiorPanoramicaAnime(ctx, worldWidth, faseDia, globalTick) {
    ctx.save();
    const grad = ctx.createLinearGradient(0, 0, 0, 84);
    grad.addColorStop(0, '#090D22');
    grad.addColorStop(0.7, '#111636');
    grad.addColorStop(1, '#191F47');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, worldWidth, 84);

    // Friso superior discreto e trilho metálico
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, worldWidth, 5);
    ctx.fillStyle = 'rgba(34, 211, 238, 0.38)';
    ctx.fillRect(0, 4, 640, 1.4);
    ctx.fillStyle = 'rgba(232, 121, 249, 0.38)';
    ctx.fillRect(640, 4, 560, 1.4);
    ctx.fillStyle = 'rgba(167, 139, 250, 0.38)';
    ctx.fillRect(1200, 4, worldWidth - 1200, 1.4);

    // Divisores verticais sutis entre setores na parede superior
    [640, 1200].forEach((dx) => {
      ctx.fillStyle = '#090D16';
      ctx.fillRect(dx - 2, 0, 4, 84);
      ctx.fillStyle = dx === 640 ? '#22D3EE' : '#A78BFA';
      ctx.fillRect(dx - 0.6, 6, 1.2, 74);
    });

    // Rodapé luminoso neon contornando a parede superior nos 3 setores
    const setoresFriso = [
      { x: 0, w: 640, cor: '#22D3EE', glow: 'rgba(34,211,238,0.22)' },
      { x: 640, w: 560, cor: '#E879F9', glow: 'rgba(232,121,249,0.20)' },
      { x: 1200, w: worldWidth - 1200, cor: '#A78BFA', glow: 'rgba(167,139,250,0.20)' }
    ];
    setoresFriso.forEach((s) => {
      ctx.fillStyle = '#0B0F26';
      ctx.fillRect(s.x, 78, s.w, 6);
      ctx.fillStyle = s.cor;
      ctx.fillRect(s.x, 80, s.w, 2.2);
      const glow = ctx.createLinearGradient(0, 74, 0, 96);
      glow.addColorStop(0, 'rgba(0,0,0,0)');
      glow.addColorStop(0.45, s.glow);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(s.x, 74, s.w, 22);
    });

    // Painel base do Quadro Kanban (hitbox x:28..204, y:12..72) com moldura 2.5D e cantoneiras
    ctx.fillStyle = 'rgba(6, 10, 26, 0.72)';
    roundRectPath(ctx, 31, 15, 176, 60, 4);
    ctx.fill();

    roundRectPath(ctx, 28, 12, 176, 60, 4);
    ctx.fillStyle = 'rgba(12, 19, 38, 0.96)';
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Barra de status superior interna e cantoneiras angulares metálicas
    ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
    ctx.fillRect(30, 14, 172, 13);
    ctx.strokeStyle = '#67E8F9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(27, 22); ctx.lineTo(27, 11); ctx.lineTo(38, 11);
    ctx.moveTo(194, 11); ctx.lineTo(205, 11); ctx.lineTo(205, 22);
    ctx.moveTo(27, 62); ctx.lineTo(27, 73); ctx.lineTo(38, 73);
    ctx.moveTo(194, 73); ctx.lineTo(205, 73); ctx.lineTo(205, 62);
    ctx.stroke();

    ctx.fillStyle = '#22D3EE';
    ctx.font = 'bold 8.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('QUADRO KANBAN', 116, 25);

    // Colunas visuais ilustrativas do Kanban
    const cols = [
      { x: 38, c: '#FACC15', h: 16 },
      { x: 78, c: '#38BDF8', h: 22 },
      { x: 118, c: '#C084FC', h: 14 },
      { x: 158, c: '#FB7185', h: 18 }
    ];
    cols.forEach((k) => {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.65)';
      roundRectPath(ctx, k.x - 2, 30, 32, 24, 2);
      ctx.fill();
      ctx.fillStyle = k.c;
      roundRectPath(ctx, k.x, 52 - k.h, 28, k.h, 2);
      ctx.fill();
    });
    ctx.textAlign = 'left';

    // Moldura 2.5D do Relógio (rcx=554, rcy=40, rr=21) com duplo aro e marcadores cardeais
    ctx.fillStyle = 'rgba(6, 10, 26, 0.65)';
    ctx.beginPath();
    ctx.arc(556, 42, 25, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(554, 40, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(554, 40, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#E879F9';
    ctx.lineWidth = 2;
    ctx.stroke();

    [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2].forEach((ang, idx) => {
      ctx.fillStyle = idx % 2 === 0 ? '#22D3EE' : '#F472B6';
      ctx.beginPath();
      ctx.arc(554 + Math.cos(ang) * 24, 40 + Math.sin(ang) * 24, 1.8, 0, Math.PI * 2);
      ctx.fill();
    });

    // Coffee Bar Cyberpunk Hi-Fi no Lounge (LAYOUT_ESCRITORIO.coffeeBar)
    desenharCoffeeBarAnime(ctx, faseDia);

    // Moldura do Painel Lanette / Nexus PC (x: 1036..1172, y: 12..70)
    roundRectPath(ctx, 1036, 12, 136, 58, 4);
    ctx.fillStyle = 'rgba(9, 13, 22, 0.94)';
    ctx.fill();
    if (PATTERNS_ANIME.scanlines) {
      ctx.fillStyle = PATTERNS_ANIME.scanlines;
      ctx.fillRect(1038, 14, 132, 54);
    }
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Placas angulares dos setores
    desenharPlacaAngular(ctx, 214, 88, 138, 20, 'ESTÚDIO DEV · ANIME', null, '#22D3EE');
    desenharPlacaAngular(ctx, 746, 88, 148, 20, 'LOUNGE & ARCADE', null, '#F472B6');
    desenharPlacaAngular(ctx, 1222, 88, 138, 20, 'DORMITÓRIO ZEN', null, '#A78BFA');

    // Janelas desenhadas em cima no renderFrame (mantém faseDia e clima dinâmico)
    if (faseDia && globalTick === 0) {
      desenharJanelaPanoramicaAnime(ctx, 254, 260, 0, faseDia, 0, '#22D3EE');
      desenharJanelaPanoramicaAnime(ctx, 740, 260, 1, faseDia, 0, '#E879F9');
      desenharJanelaPanoramicaAnime(ctx, 1436, 260, 2, faseDia, 0, '#A78BFA');
    }

    ctx.restore();
  }

  // ── 4. DIVISÓRIAS 2.5D EM VIDRO ESCURO NEON, PLANTAS E BEBEDOURO ───────────
  function desenharDivisoriasEPortasAnime(ctx, worldHeight) {
    ctx.save();

    const segmentosVert = [[84, 205], [285, 555], [635, 760]];
    segmentosVert.forEach(([y1, y2]) => {
      ctx.fillStyle = '#0B0F24';
      ctx.fillRect(634, y1, 11, y2 - y1);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(636, y1, 7, y2 - y1);
      ctx.fillStyle = '#22D3EE';
      ctx.fillRect(639, y1, 2, y2 - y1);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(634, y1, 11, y2 - y1);
    });

    const segmentosHoriz = [[0, 280], [360, 710], [790, 1200]];
    segmentosHoriz.forEach(([x1, x2]) => {
      ctx.fillStyle = '#0B0F24';
      ctx.fillRect(x1, 424, x2 - x1, 11);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(x1, 426, x2 - x1, 7);
      ctx.fillStyle = '#E879F9';
      ctx.fillRect(x1, 429, x2 - x1, 2);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(x1, 424, x2 - x1, 11);
    });

    // Soleiras luminosas nas passagens
    const tapetesPortas = [
      { x: 624, y: 215, w: 32, h: 60, cor: '#22D3EE' },
      { x: 624, y: 565, w: 32, h: 60, cor: '#22D3EE' },
      { x: 290, y: 414, w: 60, h: 32, cor: '#E879F9' },
      { x: 720, y: 414, w: 60, h: 32, cor: '#E879F9' },
      { x: 1184, y: 220, w: 32, h: 60, cor: '#A78BFA' }
    ];
    tapetesPortas.forEach((t) => {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(t.x, t.y, t.w, t.h);
      ctx.strokeStyle = t.cor;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(t.x, t.y, t.w, t.h);
    });

    const segmentosDormitorio = [[84, 212], [288, worldHeight]];
    segmentosDormitorio.forEach(([y1, y2]) => {
      ctx.fillStyle = '#0B0F24';
      ctx.fillRect(1194, y1, 11, y2 - y1);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(1196, y1, 7, y2 - y1);
      ctx.fillStyle = '#A78BFA';
      ctx.fillRect(1199, y1, 2, y2 - y1);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(1194, y1, 11, y2 - y1);
    });

    ctx.restore();
  }

  function desenharPlantaAnime(ctx, x, y) {
    ctx.save();
    // Sombra suave no piso
    ctx.fillStyle = 'rgba(6, 10, 26, 0.55)';
    ctx.beginPath();
    ctx.ellipse(x + 12, y + 34, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Vaso geométrico dark-tech com filete neon
    ctx.fillStyle = '#1E293B';
    roundRectPath(ctx, x + 3, y + 18, 18, 15, 3);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(x + 5, y + 29, 14, 2);

    // Folhas cel-shaded com rim light ciano
    const folhas = [
      { dx: -8, dy: 4, rx: 10.5, ry: 5.5, rot: -0.45, cor: '#0F766E' },
      { dx: 10, dy: 4, rx: 10.5, ry: 5.5, rot: 0.45, cor: '#115E59' },
      { dx: 1, dy: -1, rx: 11.5, ry: 6.5, rot: 0, cor: '#10B981' }
    ];
    folhas.forEach((f) => {
      ctx.save();
      ctx.translate(x + 12 + f.dx, y + 7 + f.dy);
      ctx.rotate(f.rot);
      ctx.fillStyle = f.cor;
      ctx.beginPath();
      ctx.ellipse(0, 0, f.rx, f.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();
  }

  function desenharBebedouroAnime(ctx, x, y, globalTick) {
    ctx.save();
    ctx.fillStyle = 'rgba(6, 10, 26, 0.55)';
    ctx.fillRect(x + 2, y + 15, 20, 19);

    ctx.fillStyle = '#1E293B';
    roundRectPath(ctx, x, y + 12, 20, 20, 3);
    ctx.fill();
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = '#090D16';
    ctx.fillRect(x + 4, y + 16, 12, 7);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(x + 6, y + 17, 2.5, 3.5);
    ctx.fillStyle = '#FB7185';
    ctx.fillRect(x + 11.5, y + 17, 2.5, 3.5);

    ctx.fillStyle = 'rgba(56, 189, 248, 0.78)';
    roundRectPath(ctx, x + 3, y, 14, 12, 3);
    ctx.fill();
    ctx.strokeStyle = '#A5F3FC';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (Math.floor(globalTick / 25) % 3 === 0) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x + 10, y + 4 + (globalTick % 6), 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ── 5. ESTAÇÕES DE TRABALHO DARK-TECH CEL-SHADED ─────────────────────────
  function inferirPersonaBancada(titulo, personaId) {
    if (personaId) return String(personaId).toUpperCase();
    const t = String(titulo || '').toLowerCase();
    if (t.includes('alex')) return 'AGT-001';
    if (t.includes('sofia')) return 'AGT-002';
    if (t.includes('helena')) return 'AGT-003';
    if (t.includes('marcus')) return 'AGT-004';
    if (t.includes('maya')) return 'AGT-005';
    if (t.includes('dante')) return 'AGT-007';
    return 'AGT-001';
  }

  function desenharAssinaturaPersonaBancada(ctx, x, y, persona) {
    ctx.save();
    if (persona === 'AGT-001') {
      // Alex: mini-console / snippet de código azul
      roundRectPath(ctx, x + 8, y + 18, 20, 11, 2);
      ctx.fillStyle = '#090D16';
      ctx.fill();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 5.5px "JetBrains Mono", monospace';
      ctx.fillText('>_', x + 10, y + 25.5);
      ctx.fillStyle = '#67E8F9';
      ctx.fillRect(x + 17, y + 21, 8, 1.5);
      ctx.fillRect(x + 17, y + 24.5, 6, 1.5);
    } else if (persona === 'AGT-002') {
      // Sofia: checklist + lupa holográfica de auditoria
      roundRectPath(ctx, x + 8, y + 17, 15, 13, 1.5);
      ctx.fillStyle = '#0F172A';
      ctx.fill();
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 1;
      ctx.stroke();
      [0, 3.5, 7].forEach((dy) => {
        ctx.fillStyle = '#34D399';
        ctx.fillRect(x + 10, y + 19 + dy, 2.2, 2.2);
        ctx.fillStyle = '#A7F3D0';
        ctx.fillRect(x + 14, y + 19.6 + dy, 6.5, 1.2);
      });
      ctx.strokeStyle = '#6EE7B7';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(x + 25, y + 22, 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 27.2, y + 24.2);
      ctx.lineTo(x + 29.5, y + 26.5);
      ctx.stroke();
    } else if (persona === 'AGT-003') {
      // Helena: tablet de especificação funcional
      roundRectPath(ctx, x + 8, y + 17, 20, 12, 2);
      ctx.fillStyle = '#1E1B4B';
      ctx.fill();
      ctx.strokeStyle = '#C084FC';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#E9D5FF';
      ctx.fillRect(x + 11, y + 20, 14, 1.6);
      ctx.fillStyle = '#A855F7';
      ctx.fillRect(x + 11, y + 23.2, 9, 1.4);
      ctx.fillRect(x + 11, y + 26, 12, 1.4);
    } else if (persona === 'AGT-004') {
      // Marcus: diagrama de arquitetura / fluxo de dados
      roundRectPath(ctx, x + 8, y + 17, 20, 12, 2);
      ctx.fillStyle = '#0F172A';
      ctx.fill();
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(x + 13, y + 23);
      ctx.lineTo(x + 18, y + 20);
      ctx.lineTo(x + 24, y + 24.5);
      ctx.stroke();
      [[12, 22], [17, 19], [23, 23.5]].forEach(([nx, ny]) => {
        ctx.fillStyle = '#FBBF24';
        ctx.fillRect(x + nx, y + ny, 2.8, 2.8);
      });
    } else if (persona === 'AGT-005') {
      // Maya: paleta de cores neon / swatch de interface
      roundRectPath(ctx, x + 8, y + 17, 20, 12, 2);
      ctx.fillStyle = '#0F172A';
      ctx.fill();
      ctx.strokeStyle = '#F472B6';
      ctx.lineWidth = 1;
      ctx.stroke();
      ['#F472B6', '#22D3EE', '#A78BFA', '#FACC15'].forEach((sw, i) => {
        ctx.fillStyle = sw;
        ctx.fillRect(x + 10.5 + i * 4, y + 19.5, 3, 7);
      });
    } else {
      // Dante (AGT-007): terminal Git / ramificações
      roundRectPath(ctx, x + 8, y + 17, 20, 12, 2);
      ctx.fillStyle = '#090D16';
      ctx.fill();
      ctx.strokeStyle = '#FB923C';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.strokeStyle = '#FB923C';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x + 12, y + 26.5);
      ctx.lineTo(x + 12, y + 19.5);
      ctx.moveTo(x + 12, y + 24);
      ctx.lineTo(x + 20, y + 20.5);
      ctx.stroke();
      [[12, 26], [12, 20], [20, 20.5], [24, 24]].forEach(([gx, gy], i) => {
        ctx.fillStyle = i === 2 ? '#34D399' : '#FDBA74';
        ctx.beginPath();
        ctx.arc(x + gx, y + gy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.restore();
  }

  function desenharMesaTrabalhoAnime(ctx, x, y, titulo, corDestaque, ativo, faseDia, globalTick, personaId) {
    ensurePatternsAnime();
    const neon = obterConfigNeonPorFase(faseDia);
    const persona = inferirPersonaBancada(titulo, personaId);

    ctx.save();
    // Brilho ambiente modulado por Neon Auto-Dimming
    const glow = ctx.createRadialGradient(x + 56, y + 26, 8, x + 56, y + 26, 74);
    glow.addColorStop(0, corDestaque + (ativo ? '58' : neon.glowBancadaHex));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 18, y - 24, 148, 96);

    // Sombra suave da bancada
    ctx.fillStyle = 'rgba(6, 10, 26, 0.65)';
    roundRectPath(ctx, x + 3, y + 5, 114, 48, 6);
    ctx.fill();

    // Tampo dark-tech
    roundRectPath(ctx, x, y, 114, 48, 5);
    ctx.fillStyle = '#1E2442';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Fita LED frontal e traseira modulada pelo Neon Auto-Dimming
    ctx.save();
    ctx.globalAlpha = ativo ? 1 : neon.ledAlpha;
    ctx.fillStyle = corDestaque;
    ctx.fillRect(x + 6, y + 44, 102, 2.5);
    ctx.fillRect(x + 6, y + 2, 102, 2);
    ctx.restore();

    // Suportes articulados sob os monitores widescreen
    [x + 33, x + 81].forEach((sx) => {
      ctx.fillStyle = '#334155';
      ctx.fillRect(sx - 2, y + 9, 4, 5);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(sx - 5, y + 13, 10, 2.5);
    });

    // Monitores widescreen duplos com scanlines sutis
    [x + 12, x + 60].forEach((mx, i) => {
      roundRectPath(ctx, mx, y - 14, 42, 24, 3);
      ctx.fillStyle = '#090D16';
      ctx.fill();
      if (PATTERNS_ANIME.scanlines) {
        ctx.fillStyle = PATTERNS_ANIME.scanlines;
        ctx.fillRect(mx + 2, y - 12, 38, 20);
      }
      ctx.strokeStyle = corDestaque;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Linhas de código estilizadas
      for (let ln = 0; ln < 3; ln++) {
        ctx.fillStyle = ln === 0 ? corDestaque : (i === 0 ? '#67E8F9' : '#E2E8F0');
        ctx.fillRect(mx + 5, y - 9 + ln * 5, 16 + ((ln * 9 + i * 7) % 16), 2);
      }
    });

    // Assinatura temática individual por persona (canto esquerdo da bancada)
    desenharAssinaturaPersonaBancada(ctx, x, y, persona);

    // Teclado iluminado + mouse
    ctx.fillStyle = '#334155';
    roundRectPath(ctx, x + 34, y + 19, 46, 11, 2);
    ctx.fill();
    ctx.fillStyle = corDestaque;
    ctx.fillRect(x + 37, y + 22, 40, 2);

    ctx.fillStyle = '#1E293B';
    roundRectPath(ctx, x + 84, y + 21, 5, 8, 2);
    ctx.fill();
    ctx.fillStyle = '#67E8F9';
    ctx.fillRect(x + 86, y + 22.5, 1, 2.5);

    // Caneca/copo térmico no lado direito da bancada
    ctx.fillStyle = '#0F172A';
    roundRectPath(ctx, x + 94, y + 16, 7, 10, 1.5);
    ctx.fill();
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(x + 94, y + 16, 7, 2.2);
    ctx.fillStyle = corDestaque;
    ctx.fillRect(x + 95.5, y + 22, 4, 1.4);

    // Headset apoiado na borda superior direita
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x + 104, y + 7, 4.5, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = corDestaque;
    ctx.fillRect(x + 98.5, y + 6, 2.5, 4);
    ctx.fillRect(x + 107, y + 6, 2.5, 4);

    // Luminária de mesa à esquerda com halo modulado pelo Neon Auto-Dimming
    ctx.fillStyle = '#334155';
    ctx.fillRect(x + 4, y + 6, 5, 2.5);
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + 6.5, y + 6);
    ctx.lineTo(x + 9.5, y + 1);
    ctx.stroke();
    ctx.fillStyle = neon.modoNoturno ? '#FDE68A' : '#CBD5E1';
    ctx.beginPath();
    ctx.arc(x + 10.5, y + 2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    const lampGlow = ctx.createRadialGradient(x + 11, y + 5, 1, x + 11, y + 8, 16);
    lampGlow.addColorStop(0, `rgba(253, 230, 138, ${neon.luminariaAlpha.toFixed(2)})`);
    lampGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = lampGlow;
    ctx.beginPath();
    ctx.arc(x + 11, y + 8, 16, 0, Math.PI * 2);
    ctx.fill();

    // Cadeira ergonômica futurista 2.5D (base, braços, assento e encosto alto)
    ctx.fillStyle = 'rgba(6, 10, 26, 0.55)';
    ctx.beginPath();
    ctx.ellipse(x + 57, y + 66, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rodízios discretos
    ctx.fillStyle = '#334155';
    ctx.fillRect(x + 44, y + 63, 3, 3);
    ctx.fillRect(x + 67, y + 63, 3, 3);

    // Assento + braços laterais
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(x + 57, y + 58, 15, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = corDestaque;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = '#1E293B';
    roundRectPath(ctx, x + 41, y + 54, 4, 8, 1.5);
    ctx.fill();
    roundRectPath(ctx, x + 69, y + 54, 4, 8, 1.5);
    ctx.fill();

    // Encosto alto chanfrado com detalhe neon
    roundRectPath(ctx, x + 47, y + 59, 20, 8, 3);
    ctx.fillStyle = '#1E293B';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = corDestaque;
    ctx.fillRect(x + 51, y + 61, 12, 1.6);

    // Etiqueta angular discreta da bancada
    ctx.fillStyle = 'rgba(10, 14, 38, 0.90)';
    ctx.fillRect(x + 12, y + 32, 90, 11);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 7px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(titulo || '').toUpperCase(), x + 57, y + 40);
    ctx.restore();
  }

  function desenharMesaTrabalhoAtivaOverlayAnime(ctx, x, y, corDestaque, globalTick) {
    const pulse = 0.5 + 0.5 * Math.sin(globalTick * 0.1);
    ctx.save();
    ctx.strokeStyle = corDestaque;
    ctx.globalAlpha = 0.45 + 0.45 * pulse;
    ctx.lineWidth = 2.2;
    roundRectPath(ctx, x - 3, y - 16, 120, 68, 6);
    ctx.stroke();

    // Barra de atividade animada nos monitores
    ctx.globalAlpha = 0.95;
    const shift = Math.floor(globalTick * 0.12) % 3;
    for (let ln = 0; ln < 3; ln++) {
      const w1 = 10 + ((ln * 7 + shift * 8) % 24);
      const w2 = 12 + ((ln * 9 + shift * 6) % 22);
      ctx.fillStyle = ln % 2 === 0 ? '#67E8F9' : corDestaque;
      ctx.fillRect(x + 17, y - 9 + ln * 5, w1, 2);
      ctx.fillRect(x + 65, y - 9 + ln * 5, w2, 2);
    }
    ctx.restore();
  }

  // ── 6. SALA DE REUNIÃO, PROJETOR HOLOGRÁFICO & DIAMANTE ──────────────────
  function desenharSalaReuniaoAnime(ctx, estadoAtual, globalTick, faseDia) {
    ensurePatternsAnime();
    const neon = obterConfigNeonPorFase(faseDia);
    const rx = 56, ry = 468, rw = 524, rh = 264;
    ctx.save();

    // Tapete executivo dark-glass com trama suave e borda ciano
    roundRectPath(ctx, rx, ry, rw, rh, 10);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fill();
    if (PATTERNS_ANIME.carpetWeave) {
      ctx.save();
      roundRectPath(ctx, rx, ry, rw, rh, 10);
      ctx.fillStyle = PATTERNS_ANIME.carpetWeave;
      ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 121, 249, 0.35)';
    ctx.lineWidth = 1.2;
    roundRectPath(ctx, rx + 8, ry + 8, rw - 16, rh - 16, 8);
    ctx.stroke();

    // Smart Board futurista (y: 434) com scanlines sutis
    roundRectPath(ctx, 180, 434, 276, 30, 4);
    ctx.fillStyle = '#090D16';
    ctx.fill();
    if (PATTERNS_ANIME.scanlines) {
      ctx.fillStyle = PATTERNS_ANIME.scanlines;
      ctx.fillRect(182, 436, 272, 26);
    }
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#22D3EE';
    ctx.font = 'bold 8.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('💎 SPRINT HANDOFF · ESPECIFICAÇÃO & TESTES', 320, 449);
    ctx.fillStyle = '#34D399';
    ctx.fillRect(222, 454, 92, 4);
    ctx.fillStyle = '#E879F9';
    ctx.fillRect(322, 454, 114, 4);
    ctx.textAlign = 'left';

    const cx = 318, cy = 600;
    // 7 Cadeiras executivas com encosto/braços 2.5D
    const cadeiras = [
      [cx - 130, cy], [cx + 130, cy], [cx - 70, cy - 64],
      [cx, cy - 70], [cx + 70, cy - 64], [cx - 53, cy + 64], [cx + 53, cy + 64]
    ];
    cadeiras.forEach(([kx, ky]) => {
      ctx.fillStyle = 'rgba(6, 10, 26, 0.55)';
      ctx.beginPath();
      ctx.ellipse(kx + 2, ky + 6, 16, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      roundRectPath(ctx, kx - 14, ky - 14, 28, 26, 6);
      ctx.fillStyle = '#1E293B';
      ctx.fill();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Braços laterais e encosto/apoio de cabeça
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(kx - 15, ky - 7, 3, 12);
      ctx.fillRect(kx + 12, ky - 7, 3, 12);
      ctx.fillStyle = '#334155';
      roundRectPath(ctx, kx - 9, ky - 12, 18, 6, 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(34, 211, 238, 0.5)';
      ctx.fillRect(kx - 6, ky - 10, 12, 1.5);
    });

    // Base/pedestal 2.5D e sombra da mesa oval
    ctx.fillStyle = 'rgba(6, 10, 26, 0.72)';
    ctx.beginPath();
    ctx.ellipse(cx + 3, cy + 12, 114, 48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0B1226';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 6, 108, 44, 0, 0, Math.PI * 2);
    ctx.fill();

    // Mesa oval glass-tech com reflexo especular cel-shaded (modulado por faseDia)
    const tableGrad = ctx.createLinearGradient(cx - 108, cy - 44, cx + 108, cy + 44);
    tableGrad.addColorStop(0, '#0F172A');
    tableGrad.addColorStop(0.5, '#1E2442');
    tableGrad.addColorStop(1, '#0F172A');
    ctx.fillStyle = tableGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 108, 44, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, 106, 42, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = `rgba(186, 230, 253, ${neon.vidroAlpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(cx - 64, cy - 46);
    ctx.lineTo(cx - 28, cy - 46);
    ctx.lineTo(cx - 72, cy + 46);
    ctx.lineTo(cx - 102, cy + 46);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 22, cy - 46);
    ctx.lineTo(cx + 38, cy - 46);
    ctx.lineTo(cx - 6, cy + 46);
    ctx.lineTo(cx - 22, cy + 46);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 108, 44, 0, 0, Math.PI * 2);
    ctx.stroke();

    desenharDiamanteGruppeAnime(ctx, cx, cy, 20, '#22D3EE', 0.45);

    // Laptops luminosos, copos e anotações na mesa oval
    [
      { x: cx - 82, y: cy - 9, c: '#38BDF8', cx: cx - 64, cy: cy - 7, nx: cx - 80, ny: cy + 5 },
      { x: cx + 66, y: cy - 9, c: '#34D399', cx: cx + 59, cy: cy - 6, nx: cx + 68, ny: cy + 5 },
      { x: cx - 56, y: cy - 30, c: '#C084FC', cx: cx - 36, cy: cy - 28, nx: cx - 66, ny: cy - 27 },
      { x: cx + 41, y: cy - 30, c: '#FBBF24', cx: cx + 34, cy: cy - 28, nx: cx + 59, ny: cy - 27 },
      { x: cx - 56, y: cy + 20, c: '#F472B6', cx: cx - 37, cy: cy + 23, nx: cx - 66, ny: cy + 22 },
      { x: cx + 41, y: cy + 20, c: '#22D3EE', cx: cx + 34, cy: cy + 23, nx: cx + 59, ny: cy + 22 }
    ].forEach((it) => {
      // Laptop
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(it.x, it.y, 16, 11);
      ctx.fillStyle = it.c;
      ctx.fillRect(it.x + 2, it.y + 2, 12, 4);
      // Mini bloco de anotações
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(it.nx, it.ny, 7, 5);
      ctx.fillStyle = it.c;
      ctx.fillRect(it.nx + 1, it.ny + 1.5, 5, 1);
      // Copo
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.arc(it.cx, it.cy, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(it.cx, it.cy, 1.3, 0, Math.PI * 2);
      ctx.fill();
    });

    desenharHologramaSalaReuniaoAnime(ctx, estadoAtual, globalTick);
    ctx.restore();
  }

  function desenharHologramaSalaReuniaoAnime(ctx, estadoAtual, globalTick) {
    const noraColab = estadoAtual?.colaboradores?.['AGT-006'];
    const algumEmHolograma = Object.values(estadoAtual?.colaboradores || {}).some((c) => c && c.status === 'holograma');
    const ativo = algumEmHolograma || (noraColab && noraColab.local === 'mesa_reuniao' && noraColab.status === 'reuniao');
    if (!ativo) return;

    const cx = 318, cy = 600;
    const floatY = Math.sin(globalTick * 0.08) * 3;
    ctx.save();
    const beam = ctx.createLinearGradient(cx, cy, cx, cy - 60);
    beam.addColorStop(0, 'rgba(34,211,238,0.45)');
    beam.addColorStop(1, 'rgba(34,211,238,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy);
    ctx.lineTo(cx - 32, cy - 58);
    ctx.lineTo(cx + 32, cy - 58);
    ctx.lineTo(cx + 12, cy);
    ctx.closePath();
    ctx.fill();

    const hy = Math.round(cy - 32 + floatY);
    ctx.fillStyle = 'rgba(34,211,238,0.75)';
    roundRectPath(ctx, cx - 12, hy + 2, 24, 11, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(103,232,249,0.88)';
    roundRectPath(ctx, cx - 8, hy - 12, 16, 13, 5);
    ctx.fill();
    ctx.fillStyle = '#090D16';
    ctx.fillRect(cx - 4, hy - 7, 2.4, 2.4);
    ctx.fillRect(cx + 1.6, hy - 7, 2.4, 2.4);

    desenharPlacaAngular(ctx, cx - 64, hy - 36, 128, 17, '📡 HOLO-CALL: VOCÊ', null, '#22D3EE');
    ctx.restore();
  }

  function desenharBaseProjetorIAAoPisoAnime(ctx, pos, intensidadeHoloIA, globalTick) {
    if (!pos) return;
    const { x: px, y: py } = pos;
    const ativo = intensidadeHoloIA > 0.02;
    ctx.save();
    const g = ctx.createRadialGradient(px, py, 3, px, py, 32);
    g.addColorStop(0, ativo ? 'rgba(34,211,238,0.45)' : 'rgba(52,211,153,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px, py, 32, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(px, py, 18, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ativo ? '#22D3EE' : '#34D399';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = ativo ? '#67E8F9' : `rgba(52,211,153,${(0.45 + 0.35 * Math.sin(globalTick * 0.08)).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(px, py, 9, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ── 7. LOUNGE, PING-PONG NEON & FLIPERAMA CYBERPUNK ──────────────────────
  function desenharFliperamaAnime(ctx, globalTick, info, fliperamaPos, fliperamaState) {
    if (!fliperamaPos) return;
    const { x, y, w, h } = fliperamaPos;
    const ativo = Boolean(info?.prontos && info?.jogadores?.length > 0);
    ctx.save();

    roundRectPath(ctx, x, y, w, h, 5);
    ctx.fillStyle = '#1E1B4B';
    ctx.fill();
    ctx.strokeStyle = ativo ? '#FB923C' : '#F472B6';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Marquee
    ctx.fillStyle = '#EA580C';
    ctx.fillRect(x + 4, y + 4, w - 8, 12);
    ctx.fillStyle = '#FEF08A';
    ctx.font = 'bold 7px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ARCADE', x + w / 2, y + 13);

    // Tela animada com scanlines sutis
    ctx.fillStyle = '#090D16';
    ctx.fillRect(x + 6, y + 20, w - 12, Math.max(18, h - 42));
    if (PATTERNS_ANIME.scanlines) {
      ctx.fillStyle = PATTERNS_ANIME.scanlines;
      ctx.fillRect(x + 6, y + 20, w - 12, Math.max(18, h - 42));
    }
    const sx = x + w / 2 + Math.sin(globalTick * 0.09) * ((w - 24) / 2);
    ctx.fillStyle = '#22D3EE';
    ctx.fillRect(sx - 3, y + 36, 6, 3);
    ctx.fillStyle = '#F472B6';
    ctx.fillRect(sx - 1, y + 34 - ((globalTick * 1.4) % 14), 2, 4);

    if (fliperamaState?.scoreAtual > 0) {
      ctx.fillStyle = '#67E8F9';
      ctx.font = 'bold 6.5px "JetBrains Mono", monospace';
      ctx.fillText(`${fliperamaState.scoreAtual}`, x + w / 2, y + h - 8);
    }
    ctx.restore();
  }

  function desenharPlacarPingPongAnime(ctx, pingPong, duplaPingPong, agentesRender) {
    const pl = LAYOUT_ESCRITORIO.placarPingPong;
    const [ppId1, ppId2] = duplaPingPong || ['AGT-001', 'AGT-002'];
    const nome1 = String(agentesRender?.[ppId1]?.nome || 'ALEX').toUpperCase().slice(0, 6);
    const nome2 = String(agentesRender?.[ppId2]?.nome || 'SOFIA').toUpperCase().slice(0, 6);
    const score1 = Number(pingPong?.scoreAlex) || 0;
    const score2 = Number(pingPong?.scoreSofia) || 0;
    desenharPlacaAngular(
      ctx,
      pl.x,
      pl.y,
      pl.w,
      pl.h,
      `🏓 ${nome1} ${score1} x ${score2} ${nome2}`,
      null,
      '#22D3EE'
    );
  }

  function desenharMesaBistroAnime(ctx) {
    const mb = LAYOUT_ESCRITORIO.mesaBistro;
    ctx.save();
    // Sombra projetada oval
    ctx.fillStyle = 'rgba(6, 10, 26, 0.58)';
    ctx.beginPath();
    ctx.ellipse(mb.cx + 2, mb.cy + 16, mb.rx + 1, mb.ry - 2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Base e haste metálica
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(mb.cx, mb.cy + 14, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#334155';
    ctx.fillRect(mb.cx - 2, mb.cy + 2, 4, 12);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(mb.cx - 1, mb.cy + 2, 1.4, 12);

    // Tampo dark-glass com borda neon discreta
    ctx.fillStyle = '#1E2442';
    ctx.beginPath();
    ctx.ellipse(mb.cx, mb.cy, mb.rx, mb.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(mb.cx, mb.cy, mb.rx - 1.5, mb.ry - 1.3, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Reflexo diagonal sutil e dois copos
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.beginPath();
    ctx.ellipse(mb.cx - 4, mb.cy - 2, 7, 2.2, -0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(mb.cx - 8, mb.cy - 3, 4, 5);
    ctx.fillStyle = '#F472B6';
    ctx.fillRect(mb.cx + 4, mb.cy - 2, 4, 5);
    ctx.restore();
  }

  function desenharMesaCentroBonsaiAnime(ctx) {
    const mc = LAYOUT_ESCRITORIO.mesaCentro;
    ctx.save();
    // Sombra projetada
    ctx.fillStyle = 'rgba(6, 10, 26, 0.62)';
    roundRectPath(ctx, mc.x + 3, mc.y + 4, mc.w, mc.h, 4);
    ctx.fill();

    // Tampo dark-glass chanfrado
    roundRectPath(ctx, mc.x, mc.y, mc.w, mc.h, 4);
    ctx.fillStyle = '#141B38';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.7)';
    ctx.lineWidth = 1.1;
    roundRectPath(ctx, mc.x + 2, mc.y + 2, mc.w - 4, mc.h - 4, 3);
    ctx.stroke();

    // Reflexo diagonal translúcido no vidro
    ctx.fillStyle = 'rgba(103, 232, 249, 0.12)';
    ctx.beginPath();
    ctx.moveTo(mc.x + 10, mc.y + 2);
    ctx.lineTo(mc.x + 22, mc.y + 2);
    ctx.lineTo(mc.x + 12, mc.y + mc.h - 2);
    ctx.lineTo(mc.x + 4, mc.y + mc.h - 2);
    ctx.closePath();
    ctx.fill();

    // Mini-tablet / catálogo tech à esquerda
    ctx.fillStyle = '#0F172A';
    roundRectPath(ctx, mc.x + 8, mc.y + 5, 16, 10, 1.5);
    ctx.fill();
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(mc.x + 10, mc.y + 7, 12, 6);

    // Caneca neon central
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(mc.x + 29, mc.y + 8, 5, 5);
    ctx.fillStyle = '#F472B6';
    ctx.fillRect(mc.x + 30, mc.y + 9, 3, 2);

    // Bonsai cibernético à direita
    const bx = mc.x + 48;
    const by = mc.y + 9;
    ctx.fillStyle = '#1E293B';
    roundRectPath(ctx, bx - 6, by + 2, 12, 6, 1.5);
    ctx.fill();
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx, by + 2);
    ctx.lineTo(bx - 1, by - 4);
    ctx.lineTo(bx + 2, by - 6);
    ctx.stroke();
    ctx.fillStyle = '#059669';
    ctx.beginPath();
    ctx.ellipse(bx - 2, by - 6, 6, 3.2, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#34D399';
    ctx.beginPath();
    ctx.ellipse(bx + 2.5, by - 8, 5.2, 2.8, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#67E8F9';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.restore();
  }

  function desenharSofaLoungeAnime(ctx, faseDia) {
    const neon = obterConfigNeonPorFase(faseDia);
    const sf = LAYOUT_ESCRITORIO.sofa;
    const x = sf.x;
    const y = sf.y;
    const w = sf.w;
    const h = sf.h;
    const lugares = sf.lugares || 3;
    const seatGap = 3;
    const seatW = Math.floor((w - 14 - (lugares - 1) * seatGap) / lugares);

    ctx.save();
    // Fita LED suave sob a base do sofá (Neon Auto-Dimming, sem shadowBlur)
    const ledGlow = ctx.createLinearGradient(x, y + h - 4, x, y + h + 14);
    ledGlow.addColorStop(0, `rgba(34, 211, 238, ${neon.underglowAlpha.toFixed(2)})`);
    ledGlow.addColorStop(0.5, `rgba(232, 121, 249, ${(neon.underglowAlpha * 0.55).toFixed(2)})`);
    ledGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = ledGlow;
    ctx.fillRect(x - 6, y + h - 4, w + 12, 18);

    // Sombra projetada
    ctx.fillStyle = 'rgba(6, 10, 26, 0.72)';
    roundRectPath(ctx, x + 4, y + 5, w, h, 6);
    ctx.fill();

    // Base em couro dark-tech / índigo
    roundRectPath(ctx, x, y, w, h, 6);
    ctx.fillStyle = '#1E1B4B';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Encosto cel-shaded superior
    roundRectPath(ctx, x + 4, y + 2, w - 8, 12, 4);
    ctx.fillStyle = '#2A2563';
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Braços laterais 2.5D
    [x + 1, x + w - 8].forEach((ax) => {
      roundRectPath(ctx, ax, y + 6, 7, h - 10, 3);
      ctx.fillStyle = '#241F54';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    });

    // Divisórias dos 3 assentos com realce cel-shaded e costuras
    for (let i = 0; i < lugares; i++) {
      const sx = x + 7 + i * (seatW + seatGap);
      roundRectPath(ctx, sx, y + 10, seatW, h - 18, 3);
      ctx.fillStyle = '#312E81';
      ctx.fill();
      ctx.fillStyle = 'rgba(129, 140, 248, 0.28)';
      ctx.fillRect(sx + 2, y + 11, seatW - 4, 4);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    // Almofadas neon decorativas
    const almofadas = [
      { ax: x + 10, ay: y + 12, cor: '#22D3EE', sombra: '#0891B2' },
      { ax: x + w / 2 - 5, ay: y + 13, cor: '#C084FC', sombra: '#7C3AED' },
      { ax: x + w - 21, ay: y + 12, cor: '#F472B6', sombra: '#BE185D' }
    ];
    almofadas.forEach((al) => {
      roundRectPath(ctx, al.ax, al.ay, 11, 10, 2.5);
      ctx.fillStyle = al.cor;
      ctx.fill();
      ctx.fillStyle = al.sombra;
      ctx.fillRect(al.ax + 1, al.ay + 6, 9, 3);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    });

    // Faixa frontal e filete LED sob a base
    ctx.fillStyle = '#141136';
    ctx.fillRect(x + 6, y + h - 8, w - 12, 6);
    ctx.fillStyle = '#22D3EE';
    ctx.fillRect(x + 8, y + h - 3, Math.floor((w - 16) / 2), 1.8);
    ctx.fillStyle = '#F472B6';
    ctx.fillRect(x + 8 + Math.floor((w - 16) / 2), y + h - 3, Math.ceil((w - 16) / 2), 1.8);

    ctx.restore();
  }

  function desenharOclusaoLoungeAnime(ctx, agentesRender) {
    if (!agentesRender) return;
    const sf = LAYOUT_ESCRITORIO.sofa;
    const pp = LAYOUT_ESCRITORIO.pingPong;
    const px = pp.x;
    const py = pp.yAnime ?? pp.y;
    const pw = pp.w;
    const ph = pp.hAnime ?? pp.h;

    const lista = Object.values(agentesRender);
    let algumAtrasSofa = false;
    let algumSentadoSofa = false;
    let algumAtrasPingPong = false;
    let algumSobreBasePingPong = false;

    for (let i = 0; i < lista.length; i++) {
      const ag = lista[i];
      if (!ag || !Number.isFinite(ag.x) || !Number.isFinite(ag.y)) continue;
      if (ag.x >= sf.x - 10 && ag.x <= sf.x + sf.w + 10) {
        if (ag.y >= sf.y - 24 && ag.y < sf.y + 4) algumAtrasSofa = true;
        else if (ag.y >= sf.y + 4 && ag.y <= sf.y + 34) algumSentadoSofa = true;
      }
      if (ag.x >= px - 12 && ag.x <= px + pw + 12) {
        if (ag.y >= py - 24 && ag.y < py + 24) algumAtrasPingPong = true;
        else if (ag.y >= py + 24 && ag.y <= py + ph - 4) algumSobreBasePingPong = true;
      }
    }

    if (!algumAtrasSofa && !algumSentadoSofa && !algumAtrasPingPong && !algumSobreBasePingPong) return;

    ctx.save();
    // Oclusão 2.5D leve no encosto do sofá
    if (algumAtrasSofa) {
      roundRectPath(ctx, sf.x + 4, sf.y + 2, sf.w - 8, 12, 4);
      ctx.fillStyle = '#2A2563';
      ctx.fill();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Oclusão 2.5D leve da borda frontal e braços do sofá sobre as pernas do agente sentado
    if (algumSentadoSofa) {
      roundRectPath(ctx, sf.x + 2, sf.y + sf.h - 10, sf.w - 4, 10, 3);
      ctx.fillStyle = '#1E1B4B';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#22D3EE';
      ctx.fillRect(sf.x + 8, sf.y + sf.h - 3, Math.floor((sf.w - 16) / 2), 1.8);
      ctx.fillStyle = '#F472B6';
      ctx.fillRect(sf.x + 8 + Math.floor((sf.w - 16) / 2), sf.y + sf.h - 3, Math.ceil((sf.w - 16) / 2), 1.8);
    }

    // Oclusão 2.5D leve da borda superior e rede da mesa de Ping-Pong
    if (algumAtrasPingPong) {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(px + 2, py, pw - 4, 10);
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(px + 2, py + 1);
      ctx.lineTo(px + pw - 2, py + 1);
      ctx.stroke();
      ctx.fillStyle = '#F472B6';
      ctx.fillRect(px + pw / 2 - 1.5, py + 2, 3, 10);
    }

    // Oclusão 2.5D leve da saia frontal inferior da mesa de Ping-Pong
    if (algumSobreBasePingPong) {
      ctx.fillStyle = '#0B1226';
      ctx.fillRect(px + 2, py + ph - 8, pw - 4, 8);
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2, py + ph - 8, pw - 4, 8);
    }
    ctx.restore();
  }

  function desenharLoungePingPongAnime(
    ctx,
    globalTick,
    pingPong,
    duplaPingPong,
    jogando,
    agentesRender,
    fliperamaRender,
    infoFliperama,
    fliperamaPos,
    fliperamaState,
    opcoes = {}
  ) {
    const pp = LAYOUT_ESCRITORIO.pingPong;
    const px = pp.x;
    const py = pp.yAnime ?? pp.y;
    const pw = pp.w;
    const ph = pp.hAnime ?? pp.h;
    ctx.save();

    // Mesa bistrô redonda (LAYOUT_ESCRITORIO.mesaBistro)
    desenharMesaBistroAnime(ctx);

    // Placar eletrônico digital do Ping-Pong (LAYOUT_ESCRITORIO.placarPingPong)
    desenharPlacarPingPongAnime(ctx, pingPong, duplaPingPong, agentesRender);

    // Mesa de centro com bonsai cibernético (LAYOUT_ESCRITORIO.mesaCentro)
    desenharMesaCentroBonsaiAnime(ctx);

    // Sofá Lounge de 3 lugares em couro dark-tech/índigo (LAYOUT_ESCRITORIO.sofa)
    desenharSofaLoungeAnime(ctx, opcoes?.faseDia);

    // Sombra suave da mesa de Ping-Pong
    ctx.fillStyle = 'rgba(6, 10, 26, 0.65)';
    roundRectPath(ctx, px + 4, py + 6, pw, ph, 6);
    ctx.fill();

    // Saia / base 2.5D da mesa
    ctx.fillStyle = '#0B1226';
    roundRectPath(ctx, px, py + 4, pw, ph, 5);
    ctx.fill();

    // Tampo neon cyan/indigo
    roundRectPath(ctx, px, py, pw, ph, 5);
    ctx.fillStyle = '#0F172A';
    ctx.fill();
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Linhas da quadra
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.6)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(px + 8, py + 8, pw - 16, ph - 16);
    ctx.beginPath();
    ctx.moveTo(px + 8, py + ph / 2);
    ctx.lineTo(px + pw - 8, py + ph / 2);
    ctx.stroke();

    // Rede luminosa central com suportes laterais
    ctx.fillStyle = '#F472B6';
    ctx.fillRect(px + pw / 2 - 1.5, py + 2, 3, ph - 4);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(px + pw / 2 - 3, py - 2, 6, 4);
    ctx.fillRect(px + pw / 2 - 3, py + ph - 2, 6, 4);

    // Fliperama
    desenharFliperamaAnime(ctx, globalTick, infoFliperama, fliperamaPos, fliperamaState);
    ctx.restore();

    // Garante uso seguro dos parâmetros para dinamismo
    if (jogando && pingPong) {
      desenharLoungeDinamicoAnime(ctx, globalTick, pingPong, duplaPingPong, jogando, agentesRender, infoFliperama, fliperamaPos, fliperamaState);
    }
  }

  function desenharLoungeDinamicoAnime(ctx, globalTick, pingPong, duplaPingPong, jogando, agentesRender, infoFliperama, fliperamaPos, fliperamaState) {
    const pp = LAYOUT_ESCRITORIO.pingPong;
    const px = pp.x;
    const py = pp.yAnime ?? pp.y;
    const pw = pp.w;
    const ph = pp.hAnime ?? pp.h;
    const netX = px + pw / 2;
    ctx.save();

    // Atualização dinâmica do placar eletrônico digital do Ping-Pong
    desenharPlacarPingPongAnime(ctx, pingPong, duplaPingPong, agentesRender);

    if (jogando && pingPong) {
      const t = Math.max(0, Math.min(1, (pingPong.x - 846) / (1084 - 846)));
      const ballY = 240 - Math.abs(Math.cos(t * Math.PI * 2)) * 18;
      (pingPong.trail || []).forEach((pt, idx) => {
        ctx.fillStyle = `rgba(34, 211, 238, ${((idx + 1) / 8).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(pingPong.x, ballY, 4.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Raquetes em repouso sobre a mesa
      ctx.fillStyle = '#EC4899';
      roundRectPath(ctx, px + 12, py + 14, 10, 10, 2);
      ctx.fill();
      ctx.fillStyle = '#38BDF8';
      roundRectPath(ctx, px + pw - 22, py + ph - 24, 10, 10, 2);
      ctx.fill();

      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.arc(netX + 10, py + ph / 2 - 6, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    desenharFliperamaAnime(ctx, globalTick, infoFliperama, fliperamaPos, fliperamaState);
    ctx.restore();
  }

  // ── 8. DORMITÓRIO ZEN CYBERPUNK ──────────────────────────────────────────
  function desenharDormitorioAnime(ctx, camasDormitorio, desenharMicroAcessorioCriadoMudo, faseDia) {
    ensurePatternsAnime();
    const neon = obterConfigNeonPorFase(faseDia);

    ctx.save();
    desenharPlacaAngular(ctx, 1644, 120, 108, 48, 'REGRAS DE SONO', '22h-06h · Mín. 6h', '#A78BFA');
    desenharPlantaAnime(ctx, 1714, 206);
    desenharPlantaAnime(ctx, 1714, 692);

    Object.values(camasDormitorio || {}).forEach((cama) => {
      const { x, y, w, h } = cama;
      const corCama = cama.cor || '#A78BFA';

      // Tapete individual junto à cama com trama suave
      roundRectPath(ctx, x - 8, y + h - 10, w + 16, 26, 5);
      ctx.fillStyle = 'rgba(30, 27, 75, 0.52)';
      ctx.fill();
      if (PATTERNS_ANIME.carpetWeave) {
        ctx.save();
        roundRectPath(ctx, x - 8, y + h - 10, w + 16, 26, 5);
        ctx.fillStyle = PATTERNS_ANIME.carpetWeave;
        ctx.fill();
        ctx.restore();
      }
      ctx.strokeStyle = corCama;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Sombra suave da cama
      ctx.fillStyle = 'rgba(6, 10, 26, 0.65)';
      roundRectPath(ctx, x + 3, y + 5, w, h, 5);
      ctx.fill();

      // Cabeceira 2.5D com faixa de luz indireta suave (Neon Auto-Dimming)
      const headGlow = ctx.createLinearGradient(x, y - 10, x, y + 14);
      headGlow.addColorStop(0, `rgba(253, 230, 138, ${neon.abajurAlpha.toFixed(2)})`);
      headGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = headGlow;
      ctx.fillRect(x - 4, y - 10, w + 8, 24);

      roundRectPath(ctx, x, y, w, h, 5);
      ctx.fillStyle = '#1E1B4B';
      ctx.fill();
      ctx.strokeStyle = corCama;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Cabeceira interna acolchoada e filete de luz
      ctx.fillStyle = '#2E2663';
      roundRectPath(ctx, x + 3, y + 2, w - 6, 11, 3);
      ctx.fill();
      ctx.fillStyle = `rgba(253, 230, 138, ${Math.min(1, neon.abajurAlpha + 0.25).toFixed(2)})`;
      ctx.fillRect(x + 8, y + 11, w - 16, 1.8);

      // Travesseiro com dobra e sombra cel-shaded
      roundRectPath(ctx, x + 10, y + 16, w - 20, 15, 4);
      ctx.fillStyle = '#E2E8F0';
      ctx.fill();
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(x + 12, y + 26, w - 24, 4);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.7)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(x + 16, y + 22);
      ctx.quadraticCurveTo(x + w / 2, y + 25, x + w - 16, y + 22);
      ctx.stroke();

      // Cobertor com dobras cel-shaded e acento na cor da persona
      roundRectPath(ctx, x + 4, y + 36, w - 8, h - 42, 4);
      ctx.fillStyle = cama.cor || '#6366F1';
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 6, y + 38, w - 12, 6);
      // Dobras diagonais sutis
      ctx.fillStyle = 'rgba(9, 13, 22, 0.20)';
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 52);
      ctx.lineTo(x + w - 6, y + 48);
      ctx.lineTo(x + w - 6, y + 54);
      ctx.lineTo(x + 6, y + 58);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 70);
      ctx.lineTo(x + w - 6, y + 66);
      ctx.lineTo(x + w - 6, y + 71);
      ctx.lineTo(x + 6, y + 75);
      ctx.closePath();
      ctx.fill();

      // Etiqueta
      ctx.fillStyle = 'rgba(9, 13, 22, 0.9)';
      ctx.fillRect(x + 8, y + h - 14, w - 16, 11);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = 'bold 7px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(cama.nomeCurto || '').toUpperCase(), x + w / 2, y + h - 6);
      ctx.textAlign = 'left';

      // Criado-mudo com abajur quente reativo ao Neon Auto-Dimming
      if (Number.isFinite(cama.criadoX) && Number.isFinite(cama.criadoY)) {
        const abX = cama.criadoX + cama.criadoW / 2;
        const abY = cama.criadoY + 8;
        const abajurGlow = ctx.createRadialGradient(abX, abY, 2, abX, abY, 24);
        abajurGlow.addColorStop(0, `rgba(251, 191, 36, ${neon.abajurAlpha.toFixed(2)})`);
        abajurGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = abajurGlow;
        ctx.beginPath();
        ctx.arc(abX, abY, 24, 0, Math.PI * 2);
        ctx.fill();

        roundRectPath(ctx, cama.criadoX, cama.criadoY, cama.criadoW, cama.criadoH, 3);
        ctx.fillStyle = '#0F172A';
        ctx.fill();
        ctx.strokeStyle = '#A78BFA';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Cúpula quente do abajur
        ctx.fillStyle = neon.modoNoturno ? '#FDE68A' : '#CBD5E1';
        ctx.beginPath();
        ctx.arc(abX, cama.criadoY + 6, 3.2, 0, Math.PI * 2);
        ctx.fill();

        if (typeof desenharMicroAcessorioCriadoMudo === 'function') {
          desenharMicroAcessorioCriadoMudo(cama.criadoX + 2, cama.criadoY + 12, cama.acessorio);
        }
      }
    });
    ctx.restore();
  }

  // ── 9. RINGUE CYBERPUNK (PR CLASH ARENA) ─────────────────────────────────
  function desenharRingueBoxeBaseAnime(ctx) {
    const rx = 730, ry = 468, rw = 410, rh = 264;
    ctx.save();
    ctx.fillStyle = 'rgba(6, 10, 26, 0.72)';
    roundRectPath(ctx, rx + 5, ry + 8, rw, rh, 6);
    ctx.fill();

    // Escadinhas laterais 2.5D de acesso ao ringue
    [rx - 14, rx + rw - 2].forEach((sx) => {
      for (let d = 0; d < 3; d++) {
        const sy = ry + rh - 54 + d * 8;
        ctx.fillStyle = d === 0 ? '#334155' : (d === 1 ? '#1E293B' : '#0F172A');
        roundRectPath(ctx, sx, sy, 16, 7, 1.5);
        ctx.fill();
        ctx.strokeStyle = '#22D3EE';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
    });

    // Lona escura high-tech com linhas neon
    roundRectPath(ctx, rx, ry, rw, rh - 10, 6);
    ctx.fillStyle = '#0F172A';
    ctx.fill();
    ctx.strokeStyle = '#F472B6';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Marcações técnicas adicionais na lona
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rx + 24, ry + (rh - 10) / 2);
    ctx.lineTo(rx + rw - 24, ry + (rh - 10) / 2);
    ctx.moveTo(rx + rw / 2, ry + 24);
    ctx.lineTo(rx + rw / 2, ry + rh - 34);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(244, 114, 182, 0.25)';
    ctx.beginPath();
    ctx.ellipse(rx + rw / 2, ry + (rh - 10) / 2 + 6, 74, 48, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 1.8;
    roundRectPath(ctx, rx + 18, ry + 18, rw - 36, rh - 46, 4);
    ctx.stroke();

    desenharDiamanteGruppeAnime(ctx, rx + rw / 2, ry + (rh - 10) / 2 + 10, 42, '#F472B6', 0.34);

    // Rótulos sutis de corner
    ctx.fillStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.font = 'bold 6.5px "JetBrains Mono", monospace';
    ctx.fillText('CORNER A', rx + 26, ry + 32);
    ctx.fillStyle = 'rgba(244, 114, 182, 0.45)';
    ctx.textAlign = 'right';
    ctx.fillText('CORNER B', rx + rw - 26, ry + 32);
    ctx.textAlign = 'left';

    // Cordas luminosas com esticadores (turnbuckles) de tensão
    ['#22D3EE', '#E879F9', '#F472B6'].forEach((cor, idx) => {
      const off = 8 + idx * 4;
      ctx.strokeStyle = cor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rx + off, ry + rh - 16 - off);
      ctx.lineTo(rx + off, ry + off);
      ctx.lineTo(rx + rw - off, ry + off);
      ctx.lineTo(rx + rw - off, ry + rh - 16 - off);
      ctx.stroke();

      // Esticadores metálicos próximos aos cantos
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(rx + 18, ry + off - 1.5, 5, 3);
      ctx.fillRect(rx + rw - 23, ry + off - 1.5, 5, 3);
    });

    // Cantoneiras 2.5D nos quatro postes neon
    [
      [rx, ry, '#22D3EE'],
      [rx + rw - 18, ry, '#F472B6'],
      [rx, ry + rh - 30, '#22D3EE'],
      [rx + rw - 18, ry + rh - 30, '#F472B6']
    ].forEach(([px, py, cor]) => {
      ctx.fillStyle = '#090D16';
      roundRectPath(ctx, px + 2, py + 3, 18, 20, 3);
      ctx.fill();
      ctx.fillStyle = cor;
      roundRectPath(ctx, px, py, 18, 20, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(px + 2, py + 2, 14, 3);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    });
    ctx.restore();
  }

  function desenharHudVersusAnime(ctx, x, y, nome, hp, maxHp, cor) {
    const w = 152, h = 34;
    const pct = Math.max(0, Math.min(1, hp / (maxHp || 100)));
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + 6, y); ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - 6, y + h); ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fillStyle = 'rgba(10, 14, 38, 0.92)';
    ctx.fill();
    ctx.strokeStyle = cor;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 8.5px "JetBrains Mono", monospace';
    ctx.fillText(nome, x + 12, y + 12);

    ctx.fillStyle = '#1E293B';
    ctx.fillRect(x + 12, y + 18, w - 24, 9);
    ctx.fillStyle = cor;
    ctx.fillRect(x + 12, y + 18, (w - 24) * pct, 9);
    ctx.restore();
  }

  function desenharRingueBoxeFrenteEHUDBatalhaAnime(
    ctx,
    globalTick,
    noRingue,
    isSpar,
    duplaRingue,
    agentesRender,
    estadoAtual,
    batalhaGBA
  ) {
    const rx = 730, ry = 468, rw = 410, rh = 264;
    ctx.save();
    // Corda frontal semi-transparente
    ctx.strokeStyle = 'rgba(34,211,238,0.85)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(rx + 8, ry + rh - 24);
    ctx.lineTo(rx + rw - 8, ry + rh - 24);
    ctx.stroke();

    if (noRingue && batalhaGBA) {
      const [id1, id2] = duplaRingue || ['AGT-001', 'AGT-002'];
      const n1 = (agentesRender?.[id1]?.nome || 'ALEX').toUpperCase();
      const n2 = (agentesRender?.[id2]?.nome || 'SOFIA').toUpperCase();
      desenharHudVersusAnime(ctx, rx + 12, ry + 8, n1, batalhaGBA.hpAlex ?? 100, 100, '#38BDF8');
      desenharHudVersusAnime(ctx, rx + rw - 164, ry + 8, n2, batalhaGBA.hpSofia ?? 100, 100, '#F472B6');
      const titulo = isSpar ? 'SPAR CYBERPUNK' : 'DUELO DE REVISÃO';
      const pulse = 0.7 + 0.3 * Math.sin(globalTick * 0.14);
      ctx.globalAlpha = pulse;
      desenharPlacaAngular(ctx, rx + rw / 2 - 58, ry + rh - 44, 116, 18, titulo, null, '#FDE047');
    }
    ctx.restore();
  }

  // ── 10. SPRITES ANIME CYBERPUNK DOS 7 AGENTES (4 DIREÇÕES × WALK × BLINK) ─
  function desenharCorpoSpriteAnime(ctx, ag, dir, walkFrame, blink) {
    const cx = 48;
    const cy = 62;
    const rim = ag.neon;
    const isUp = dir === 'up';
    const isLeft = dir === 'left';
    const isRight = dir === 'right';
    const step = walkFrame === 1 ? 1 : (walkFrame === 3 ? -1 : 0);
    const bob = (walkFrame === 1 || walkFrame === 3) ? -2 : 0;

    ctx.save();
    ctx.translate(cx, cy + bob);
    if (isLeft) ctx.scale(-1, 1);
    ctx.scale(1.68, 1.68);

    // Aura sutil atrás do personagem
    const aura = ctx.createRadialGradient(0, -4, 4, 0, -4, 26);
    aura.addColorStop(0, rim + '2B');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -4, 26, 0, Math.PI * 2);
    ctx.fill();

    // Cabelo traseiro / capa curta
    if (ag.tipoCabelo === 'longo_ondulado') {
      ctx.fillStyle = ag.cabelo;
      ctx.beginPath();
      ctx.moveTo(-11, -16);
      ctx.quadraticCurveTo(-15, 2, -12, 13);
      ctx.lineTo(12, 13);
      ctx.quadraticCurveTo(15, 2, 11, -16);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else if (ag.tipoCabelo === 'rabo_ciano') {
      ctx.fillStyle = ag.cabelo;
      ctx.beginPath();
      ctx.moveTo(isRight ? -8 : 7, -18);
      ctx.quadraticCurveTo(isRight ? -19 : 19, -12, isRight ? -16 : 16, 4);
      ctx.quadraticCurveTo(isRight ? -12 : 12, -1, isRight ? -9 : 9, -8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    } else if (ag.tipoCabelo === 'bob_capa') {
      ctx.fillStyle = ag.sombra;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(-14, 15);
      ctx.lineTo(14, 15);
      ctx.lineTo(10, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Pernas com passada de caminhada
    ctx.fillStyle = '#1E293B';
    roundRectPath(ctx, -7, 13 + step * 1.5, 5.5, 9.5, 2);
    ctx.fill();
    roundRectPath(ctx, 1.5, 13 - step * 1.5, 5.5, 9.5, 2);
    ctx.fill();

    // Botas com filete neon
    [-7.8, 1].forEach((bx, idx) => {
      const by = 19.5 + (idx === 0 ? step : -step) * 1.5;
      ctx.fillStyle = ag.sapato;
      roundRectPath(ctx, bx, by, 6.8, 5, 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = rim;
      ctx.fillRect(bx + 1, by + 2, 4.8, 1.2);
    });

    // Tronco / jaqueta techwear em cel-shading (3 camadas + costuras/dobras + rim lighting)
    ctx.beginPath();
    ctx.moveTo(-10.5, 1);
    ctx.quadraticCurveTo(-12, 8, -10, 15);
    ctx.lineTo(10, 15);
    ctx.quadraticCurveTo(12, 8, 10.5, 1);
    ctx.quadraticCurveTo(5, -2.5, 0, -2.5);
    ctx.quadraticCurveTo(-5, -2.5, -10.5, 1);
    ctx.closePath();
    ctx.fillStyle = ag.primaria;
    ctx.fill();

    ctx.save();
    ctx.clip();
    // Sombra primária lateral
    ctx.fillStyle = ag.sombra;
    ctx.fillRect(2, -3, 12, 20);
    // Sombra secundária profunda (base da cintura e dobra do ombro direito)
    ctx.fillStyle = 'rgba(9, 13, 22, 0.34)';
    ctx.fillRect(-12, 11.5, 24, 5);
    ctx.fillRect(5.5, -2, 8, 18);
    // Realce superior esquerdo
    ctx.fillStyle = ag.luz;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(-11, -2.5, 9, 5);
    ctx.globalAlpha = 1;
    // Costuras e dobras techwear sutis
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.24)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-6.5, 2); ctx.lineTo(-7.5, 13);
    ctx.moveTo(6.5, 2); ctx.lineTo(7.5, 13);
    ctx.moveTo(-9, 8.5); ctx.lineTo(-4.5, 10);
    ctx.moveTo(9, 8.5); ctx.lineTo(4.5, 10);
    ctx.stroke();
    // Punhos neon na barra da jaqueta
    ctx.fillStyle = rim;
    ctx.fillRect(-10, 13.6, 20, 1.1);
    // Rim lighting controlado na borda esquerda
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-10, 1);
    ctx.quadraticCurveTo(-11, 8, -9, 14.5);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Detalhe frontal techwear (ou costas quando 'up')
    if (!isUp) {
      // Gola alta chanfrada
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.moveTo(-5.5, -2.2);
      ctx.lineTo(-2.5, 5);
      ctx.lineTo(0, 13.5);
      ctx.lineTo(2.5, 5);
      ctx.lineTo(5.5, -2.2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(-5, 3.5); ctx.lineTo(-2, 10);
      ctx.moveTo(5, 3.5); ctx.lineTo(2, 10);
      ctx.moveTo(0, 3); ctx.lineTo(0, 13);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-6, 2.5, 12, 4.5);
      ctx.fillStyle = rim;
      ctx.fillRect(-5, 4, 10, 1.5);
      ctx.fillRect(-3.5, 10.5, 7, 1);
    }

    // Ombreira Marcus & LEDs Dante
    if (ag.acessorioTipo === 'visor_tatico') {
      ctx.fillStyle = '#334155';
      roundRectPath(ctx, -13.5, -1.5, 5.5, 7, 2);
      ctx.fill();
      ctx.fillStyle = rim;
      ctx.fillRect(-12.5, 1, 3.5, 1.6);
    }
    if (ag.acessorioTipo === 'visor_scout') {
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.arc(-8, 5.5, 1.3, 0, Math.PI * 2);
      ctx.arc(8, 5.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cabeça
    ctx.fillStyle = ag.peleSombra;
    ctx.fillRect(-3, -5, 6, 4);

    ctx.beginPath();
    ctx.moveTo(-11, -16);
    ctx.quadraticCurveTo(-11.5, -6.5, -6, -3.5);
    ctx.quadraticCurveTo(0, -1, 6, -3.5);
    ctx.quadraticCurveTo(11.5, -6.5, 11, -16);
    ctx.quadraticCurveTo(9.5, -26, 0, -26);
    ctx.quadraticCurveTo(-9.5, -26, -11, -16);
    ctx.closePath();
    ctx.fillStyle = isUp ? ag.cabelo : ag.pele;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    const olhosPerfil = [{ x: -1.4, rx: 2.1 }, { x: 5.2, rx: 2.6 }];
    const olhosFrente = [{ x: -4.5, rx: 2.8 }, { x: 4.5, rx: 2.8 }];
    const olhos = (isRight || isLeft) ? olhosPerfil : olhosFrente;

    if (!isUp) {
      const eyeShift = (isRight || isLeft) ? 1.8 : 0;
      if (blink) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        olhos.forEach((o) => {
          ctx.moveTo(o.x - o.rx, -11);
          ctx.lineTo(o.x + o.rx, -11);
        });
        ctx.stroke();
      } else {
        olhos.forEach((o) => {
          const ex = o.x;
          const rx = o.rx;
          const prop = rx / 2.8;
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.ellipse(ex, -11.4, rx, 3.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = ag.iris;
          ctx.beginPath();
          ctx.ellipse(ex, -11.2, 2.0 * prop, 2.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#090D16';
          ctx.beginPath();
          ctx.ellipse(ex, -11.2, 1.0 * prop, 1.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(ex - 0.8 * prop, -12.4, 0.9 * Math.max(0.8, prop), 0, Math.PI * 2);
          ctx.arc(ex + 0.7 * prop, -9.9, 0.48 * Math.max(0.8, prop), 0, Math.PI * 2);
          ctx.fill();
        });
      }
      ctx.strokeStyle = ag.batom || '#9A5B47';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-1.8 + eyeShift * 0.4, -5.5);
      ctx.quadraticCurveTo(eyeShift * 0.4, -4.3, 1.8 + eyeShift * 0.4, -5.5);
      ctx.stroke();
    }

    // Cabelo com halo especular e rim light
    ctx.fillStyle = ag.cabelo;
    ctx.beginPath();
    if (ag.tipoCabelo === 'espetado' || ag.tipoCabelo === 'rebelde') {
      ctx.moveTo(-12.5, -14.5);
      ctx.lineTo(-14.5, -20.5);
      ctx.lineTo(-9, -23);
      ctx.lineTo(-6.5, -29);
      ctx.lineTo(-1, -25.5);
      ctx.lineTo(4.5, -30);
      ctx.lineTo(8.5, -23.5);
      ctx.lineTo(14, -20);
      ctx.lineTo(11.5, -14.5);
      ctx.lineTo(4, -17.5);
      ctx.lineTo(-3, -14.5);
      ctx.closePath();
    } else {
      ctx.moveTo(-12, -13);
      ctx.quadraticCurveTo(-13, -26, 0, -27.5);
      ctx.quadraticCurveTo(13, -26, 12, -13);
      ctx.lineTo(6, -16.5);
      ctx.lineTo(0, -14);
      ctx.lineTo(-6, -16.5);
      ctx.closePath();
    }
    ctx.fill();

    ctx.save();
    ctx.clip();
    // Sombra secundária na base/lateral direita do cabelo
    ctx.fillStyle = 'rgba(9, 13, 22, 0.30)';
    ctx.fillRect(3, -29, 12, 18);
    ctx.fillRect(-13, -17.5, 26, 4.5);
    // Halo especular
    ctx.strokeStyle = ag.cabeloLuz;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-9, -21);
    ctx.quadraticCurveTo(0, -24.5, 8.5, -20.5);
    ctx.stroke();
    // Rim lighting controlado no topo esquerdo do cabelo
    ctx.strokeStyle = rim;
    ctx.globalAlpha = 0.62;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-11, -18);
    ctx.quadraticCurveTo(-7, -26, 0, -27);
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (ag.tipoCabelo === 'franja_mecha' && !isUp) {
      ctx.fillStyle = '#F472B6';
      ctx.fillRect(-7, -23, 3.5, 9);
    }
    ctx.restore();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Acessório cyberpunk exclusivo (nítido nas 4 direções: down, up, left, right)
    if (!isUp) {
      if (ag.acessorioTipo === 'visor_holo') {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.44)';
        roundRectPath(ctx, -9.2, -13.8, 18.4, 4.8, 1.8);
        ctx.fill();
        ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
        ctx.fillRect(-7.5, -13.1, 5.5, 1.2);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.2;
        roundRectPath(ctx, -9.2, -13.8, 18.4, 4.8, 1.8);
        ctx.stroke();
      } else if (ag.acessorioTipo === 'lente_scanner') {
        ctx.fillStyle = 'rgba(52, 211, 153, 0.5)';
        ctx.beginPath();
        ctx.arc(olhos[1].x, -11.4, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#34D399';
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(olhos[1].x - 1.2, -12.6, 0.85, 0, Math.PI * 2);
        ctx.fill();
      } else if (ag.acessorioTipo === 'headset_neural') {
        ctx.strokeStyle = '#C084FC';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, -16, 12.6, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
        ctx.fillStyle = '#C084FC';
        ctx.fillRect(-13.5, -14.5, 3, 5);
        ctx.fillRect(10.5, -14.5, 3, 5);
        ctx.fillStyle = '#F5D0FE';
        ctx.fillRect(-12.7, -13.5, 1.2, 2.5);
        ctx.fillRect(11.3, -13.5, 1.2, 2.5);
      } else if (ag.acessorioTipo === 'visor_tatico') {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.46)';
        roundRectPath(ctx, -9.6, -14, 19.2, 4.6, 1.5);
        ctx.fill();
        ctx.fillStyle = 'rgba(254, 249, 195, 0.55)';
        ctx.fillRect(-7.5, -13.3, 6, 1.1);
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 1.2;
        roundRectPath(ctx, -9.6, -14, 19.2, 4.6, 1.5);
        ctx.stroke();
      } else if (ag.acessorioTipo === 'fones_neon') {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, -15.5, 13, Math.PI * 1.05, Math.PI * 1.95);
        ctx.stroke();
        ctx.fillStyle = '#F472B6';
        roundRectPath(ctx, -14.8, -15, 4, 7.2, 2);
        ctx.fill();
        roundRectPath(ctx, 10.8, -15, 4, 7.2, 2);
        ctx.fill();
        ctx.fillStyle = '#FCE7F3';
        ctx.fillRect(-13.6, -13.5, 1.2, 3.8);
        ctx.fillRect(12, -13.5, 1.2, 3.8);
      } else if (ag.acessorioTipo === 'aureola_holo') {
        ctx.strokeStyle = '#22D3EE';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, -31, 9.5, 2.4, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(34, 211, 238, 0.34)';
        ctx.fillRect(-8.6, -13, 17.2, 3.2);
      } else if (ag.acessorioTipo === 'visor_scout') {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.46)';
        roundRectPath(ctx, -9.4, -13.8, 18.8, 4.2, 1.5);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 237, 213, 0.55)';
        ctx.fillRect(-7.5, -13.1, 5.5, 1.1);
        ctx.strokeStyle = '#FB923C';
        ctx.lineWidth = 1.2;
        roundRectPath(ctx, -9.4, -13.8, 18.8, 4.2, 1.5);
        ctx.stroke();
      }
    } else {
      // Versão traseira nítida dos acessórios quando dir === 'up'
      if (ag.acessorioTipo === 'aureola_holo') {
        ctx.strokeStyle = '#22D3EE';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, -31, 9.5, 2.4, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (ag.acessorioTipo === 'fones_neon') {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, -15.5, 13, Math.PI * 1.05, Math.PI * 1.95);
        ctx.stroke();
        ctx.fillStyle = '#F472B6';
        roundRectPath(ctx, -14.8, -15, 4, 7.2, 2);
        ctx.fill();
        roundRectPath(ctx, 10.8, -15, 4, 7.2, 2);
        ctx.fill();
      } else if (ag.acessorioTipo === 'headset_neural') {
        ctx.strokeStyle = '#C084FC';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, -16, 12.6, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
        ctx.fillStyle = '#C084FC';
        ctx.fillRect(-13.5, -14.5, 3, 5);
        ctx.fillRect(10.5, -14.5, 3, 5);
      } else if (ag.acessorioTipo === 'lente_scanner') {
        ctx.fillStyle = '#34D399';
        ctx.fillRect(9.8, -13.5, 2.4, 3.8);
      } else if (ag.acessorioTipo === 'visor_holo' || ag.acessorioTipo === 'visor_tatico' || ag.acessorioTipo === 'visor_scout') {
        ctx.fillStyle = rim;
        ctx.globalAlpha = 0.72;
        ctx.fillRect(-10.5, -13.2, 21, 2.2);
        ctx.globalAlpha = 1;
      }
    }

    ctx.restore();
  }

  function obterSpriteAgenteAnime(id, dir = 'down', walkFrame = 0, blink = false) {
    const key = `${id}_${dir}_${walkFrame}_${blink ? 1 : 0}`;
    if (CACHE_SPRITE_ANIME[key]) return CACHE_SPRITE_ANIME[key];

    const off = criarCanvasOffscreen(96, 112);
    if (!off) return null;
    const octx = off.getContext('2d');
    const ag = PERFIS_ANIME[id] || PERFIS_ANIME['AGT-001'];
    desenharCorpoSpriteAnime(octx, ag, dir, walkFrame, blink);

    CACHE_SPRITE_ANIME[key] = off;
    return off;
  }

  // Piso polido restrito ao Estúdio Dev e Lounge (sem Sala de Reunião e sem Dormitório)
  function isPisoPolidoAnime(x, y) {
    const emEstudioDev = x >= 16 && x <= 632 && y >= 88 && y <= 422;
    const emLounge = x >= 646 && x <= 1192 && y >= 88 && y <= 422;
    return emEstudioDev || emLounge;
  }

  // Reflexo especular em tempo real (2ª passagem ultra-leve no cache de sprites) + sombra de contato
  function desenharSombraContatoEReflexoAnime(ctx, spriteCanvas, px, py, footY, sw = 52, sh = 72) {
    const fy = Number.isFinite(footY) ? footY : py;
    if (spriteCanvas && isPisoPolidoAnime(px, fy)) {
      ctx.save();
      ctx.translate(px, fy + 12);
      ctx.scale(1, -0.35);
      ctx.globalAlpha = 0.14;
      if (typeof ctx.drawImage === 'function') {
        ctx.drawImage(spriteCanvas, -sw / 2, -sh + 14, sw, sh);
      }
      ctx.restore();
    }

    // Elipse suave de sombra de contato sob os pés (sem shadowBlur)
    ctx.save();
    const sg = ctx.createRadialGradient(px, fy + 13, 2, px, fy + 13, 17);
    sg.addColorStop(0, 'rgba(6, 10, 26, 0.68)');
    sg.addColorStop(0.65, 'rgba(6, 10, 26, 0.36)');
    sg.addColorStop(1, 'rgba(6, 10, 26, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(px, fy + 13, 17, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ── 11. CRACHÁS, BALÕES GLASSMORPHISM & EMOTES ANIME ─────────────────────
  function desenharCrachaAgenteAnime(ctx, px, py, id, nome, cor, infoModo, opcoes = false) {
    const aba = typeof opcoes === 'object' ? Boolean(opcoes?.abaixo) : Boolean(opcoes);
    const dx = typeof opcoes === 'object' ? (Number(opcoes?.dx) || 0) : 0;
    const label = `${id} ${nome}`;

    ctx.save();
    ctx.font = 'bold 8.5px "JetBrains Mono", monospace';
    const w = Math.max(70, Math.round(ctx.measureText(label).width + 14));
    const h = 16;
    const x = Math.round(px - w / 2 + dx);
    const y = aba ? py + 15 : py - 52;
    const slant = 4;

    ctx.beginPath();
    ctx.moveTo(x + slant, y); ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - slant, y + h); ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fillStyle = 'rgba(10, 14, 38, 0.92)';
    ctx.fill();
    ctx.strokeStyle = cor || '#22D3EE';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = cor || '#22D3EE';
    ctx.fillRect(x + 4, y + 3, 2.5, h - 6);
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2 + 2, y + 11);

    if (infoModo?.ativo) {
      const bx = x + w + 2;
      ctx.fillStyle = infoModo.modo === 'swarm' ? '#0284C7' : '#7C3AED';
      ctx.fillRect(bx, y, 15, h);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(infoModo.modo === 'swarm' ? '⚡' : '◆', bx + 7.5, y + 11);
    }
    ctx.restore();
  }

  function desenharEmoteBubbleAnime(ctx, x, y, icone, opcoes = {}, globalTick = 0) {
    const abaixo = Boolean(opcoes?.abaixo);
    const dx = Number(opcoes?.dx) || 0;
    const bob = Math.sin(globalTick * 0.1) * 2;
    const bx = Math.round(x + dx);
    const by = Math.round((abaixo ? y + 40 : y - 72) + bob);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(bx - 13, by - 12);
    ctx.lineTo(bx + 15, by - 12);
    ctx.lineTo(bx + 12, by + 11);
    ctx.lineTo(bx - 16, by + 11);
    ctx.closePath();
    ctx.fillStyle = 'rgba(10, 14, 38, 0.92)';
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(String(icone || '✨'), bx, by + 4);
    ctx.restore();
  }

  function desenharTextBoxAgenteAnime(ctx, x, y, id, nome, corBorda, textoCompleto, typedLen, opcoes = {}, worldWidth = 1760) {
    const txt = String(textoCompleto || '').slice(0, Math.max(0, typedLen || String(textoCompleto || '').length));
    if (!txt) return;

    const abaixo = Boolean(opcoes?.abaixo);
    const dx = Number(opcoes?.dx) || 0;
    const offsetAbaixo = Number(opcoes?.offsetAbaixo) || 38;
    const bw = Math.min(200, Math.max(118, Math.round(txt.length * 5.6 + 22)));
    const bh = 38;
    let bx = Math.round(x - bw / 2 + dx);
    bx = Math.max(8, Math.min(worldWidth - bw - 8, bx));
    const by = abaixo ? Math.round(y + offsetAbaixo) : Math.round(y - 98);
    const slant = 6;
    const cor = corBorda || '#22D3EE';

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(bx + slant, by); ctx.lineTo(bx + bw, by);
    ctx.lineTo(bx + bw - slant, by + bh); ctx.lineTo(bx, by + bh);
    ctx.closePath();
    ctx.fillStyle = 'rgba(10, 14, 38, 0.90)';
    ctx.fill();
    ctx.strokeStyle = cor;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = cor;
    ctx.font = 'bold 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(String(nome || id), bx + 11, by + 13);

    ctx.fillStyle = '#F1F5F9';
    ctx.font = '9.5px sans-serif';
    ctx.fillText(txt.slice(0, 34), bx + 11, by + 27);
    ctx.restore();
  }

  // ── 12. RELÓGIO, PAINEL LANETTE & QUADRO QA ──────────────────────────────
  function desenharRelogioPonteirosAnime(ctx) {
    const rcx = 554, rcy = 40, rr = 20;
    ctx.save();
    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.arc(rcx, rcy, rr - 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#E879F9';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    for (let h = 0; h < 12; h++) {
      const ang = (h / 12) * Math.PI * 2 - Math.PI / 2;
      const isCardeal = h % 3 === 0;
      const rIn = isCardeal ? rr - 5.5 : rr - 4;
      const rOut = rr - 2;
      ctx.strokeStyle = isCardeal ? '#22D3EE' : '#64748B';
      ctx.lineWidth = isCardeal ? 1.8 : 1;
      ctx.beginPath();
      ctx.moveTo(rcx + Math.cos(ang) * rIn, rcy + Math.sin(ang) * rIn);
      ctx.lineTo(rcx + Math.cos(ang) * rOut, rcy + Math.sin(ang) * rOut);
      ctx.stroke();
    }

    const agora = new Date();
    const angHora = (((agora.getHours() % 12) + agora.getMinutes() / 60) / 12) * Math.PI * 2 - Math.PI / 2;
    const angMin = (agora.getMinutes() / 60) * Math.PI * 2 - Math.PI / 2;
    const angSeg = (agora.getSeconds() / 60) * Math.PI * 2 - Math.PI / 2;

    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.lineTo(rcx + Math.cos(angHora) * 9, rcy + Math.sin(angHora) * 9);
    ctx.stroke();

    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.lineTo(rcx + Math.cos(angMin) * 13, rcy + Math.sin(angMin) * 13);
    ctx.stroke();

    ctx.strokeStyle = '#F472B6';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.lineTo(rcx + Math.cos(angSeg) * 14, rcy + Math.sin(angSeg) * 14);
    ctx.stroke();

    ctx.fillStyle = '#22D3EE';
    ctx.beginPath();
    ctx.arc(rcx, rcy, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function desenharPainelLanetteDinamicoAnime(ctx, globalTick, buildTelemetry = null) {
    ctx.save();
    ctx.fillStyle = '#090D16';
    ctx.fillRect(1044, 19, 120, 21);
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(1044, 19, 120, 21);

    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(1048, 33);
    ctx.lineTo(1075, 29 + Math.sin(globalTick * 0.08) * 3.5);
    ctx.lineTo(1105, 31 + Math.cos(globalTick * 0.08) * 3.5);
    ctx.lineTo(1135, 26 + Math.sin(globalTick * 0.12) * 3);
    ctx.lineTo(1158, 24 + Math.cos(globalTick * 0.1) * 3);
    ctx.stroke();

    const conectado = Boolean(buildTelemetry?.conectado);
    const errs = Number(buildTelemetry?.errs) || 0;
    ctx.fillStyle = '#090D16';
    ctx.fillRect(1044, 44, 120, 20);
    ctx.strokeStyle = errs > 0 ? '#FB7185' : (conectado ? '#34D399' : '#38BDF8');
    ctx.lineWidth = 1.3;
    ctx.strokeRect(1044, 44, 120, 20);

    ctx.fillStyle = errs > 0 ? '#FDA4AF' : (conectado ? '#6EE7B7' : '#7DD3FC');
    ctx.font = 'bold 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    const texto = errs > 0 ? `BUILD: ${errs} ERRO(S)` : (conectado ? 'BUILD: LIMPO OK' : 'BUILD: STANDBY');
    ctx.fillText(texto, 1054, 57);
    ctx.restore();
  }

  function desenharQuadroQaAnime(ctx, globalTick, qaInfo = null, hovered = false) {
    if (!qaInfo || !qaInfo.habilitado) return;
    const x = 384, y = 120, w = 46, h = 52;
    const total = Number(qaInfo.totalRecursos) || 0;
    const pendentes = Number(qaInfo.pendentesHomologacao) || 0;
    const pulse = 0.6 + 0.4 * Math.sin(globalTick * 0.12);

    ctx.save();
    roundRectPath(ctx, x, y, w, h, 4);
    ctx.fillStyle = '#0F172A';
    ctx.fill();
    ctx.strokeStyle = hovered ? '#22D3EE' : (pendentes > 0 ? '#FBBF24' : '#34D399');
    ctx.lineWidth = hovered ? 2.4 : 1.6;
    ctx.stroke();

    ctx.fillStyle = '#22D3EE';
    ctx.font = 'bold 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('QA', x + w / 2, y + 14);

    ctx.globalAlpha = pulse;
    ctx.fillStyle = pendentes > 0 ? '#FDE68A' : '#6EE7B7';
    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    ctx.fillText(`${total}`, x + w / 2, y + 32);
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#94A3B8';
    ctx.font = '6.5px "JetBrains Mono", monospace';
    ctx.fillText(pendentes > 0 ? `${pendentes} pend.` : 'ok', x + w / 2, y + 45);
    ctx.restore();
  }

  // ── 12B. TRILHAS NEURAIS DIEGÉTICAS (FLUXO DE DADOS NEON NO PISO) ─────────
  const ANCORA_NEXUS_PC = Object.freeze({ x: 1104, y: 74 });
  const ANCORA_MESA_REUNIAO = Object.freeze({ x: 318, y: 600 });
  const STATUS_INATIVOS_TRILHA = new Set(['ocioso', 'descanso', 'dormindo']);

  function pontoBezierQuad(p0, cp, p2, t) {
    const u = 1 - t;
    return {
      x: u * u * p0.x + 2 * u * t * cp.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * cp.y + t * t * p2.y
    };
  }

  function calcularControleTrilha(p0, p2, curvatura = 0.18) {
    const mx = (p0.x + p2.x) * 0.5;
    const my = (p0.y + p2.y) * 0.5;
    const dx = p2.x - p0.x;
    const dy = p2.y - p0.y;
    return {
      x: mx - dy * curvatura,
      y: my + dx * curvatura * 0.35
    };
  }

  function obterPosicaoAgenteTrilha(agentesRender, id) {
    const ag = agentesRender?.[id];
    if (!ag) return null;
    const x = Number(ag.renderX ?? ag.x);
    const y = Number(ag.renderY ?? ag.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x, y };
  }

  function coletarConexoesNeuraisAnime(opcoes = {}) {
    const agentesRender = opcoes.agentesRender || {};
    const colabs = opcoes.estadoAtual?.colaboradores || {};
    const ralphAtivo = Boolean(opcoes.ralphAtivo);
    const ralphPersona = opcoes.ralphPersona || 'AGT-001';
    const conexoes = [];
    const vistas = new Set();

    function adicionar(p0, p2, cor, corRgb, tipo, curvatura = 0.16, fase = 0) {
      if (!p0 || !p2) return;
      const dist = Math.hypot(p2.x - p0.x, p2.y - p0.y);
      if (dist < 18) return;
      const chave = `${tipo}:${Math.round(p0.x)}:${Math.round(p0.y)}->${Math.round(p2.x)}:${Math.round(p2.y)}`;
      if (vistas.has(chave)) return;
      vistas.add(chave);
      conexoes.push({ p0, p2, cor, corRgb, tipo, curvatura, fase });
    }

    // 1. Agentes ativos conectados ao Painel Lanette / Nexus PC (AGT-007 pesquisando/versionando e Ralph)
    const danteColab = colabs['AGT-007'];
    const danteStatus = String(danteColab?.status || '').toLowerCase();
    if (danteStatus === 'pesquisando' || danteStatus === 'versionando') {
      adicionar(
        obterPosicaoAgenteTrilha(agentesRender, 'AGT-007'),
        ANCORA_NEXUS_PC,
        '#FB923C',
        '251, 146, 60',
        'dante_nexus',
        0.14,
        0.1
      );
    }
    if (ralphAtivo) {
      const pRalph = obterPosicaoAgenteTrilha(agentesRender, ralphPersona)
        || obterPosicaoAgenteTrilha(agentesRender, 'AGT-001');
      adicionar(pRalph, ANCORA_NEXUS_PC, '#38BDF8', '56, 189, 248', 'ralph_nexus', -0.14, 0.35);
    }

    // 2. AGT-006 em holograma conectada à Mesa de Reunião e ao Painel Lanette
    const noraColab = colabs['AGT-006'];
    const noraStatus = String(noraColab?.status || '').toLowerCase();
    if (noraStatus === 'holograma') {
      const pNora = obterPosicaoAgenteTrilha(agentesRender, 'AGT-006');
      adicionar(pNora, ANCORA_MESA_REUNIAO, '#22D3EE', '34, 211, 238', 'nora_reuniao', 0.22, 0.2);
      adicionar(ANCORA_MESA_REUNIAO, ANCORA_NEXUS_PC, '#22D3EE', '34, 211, 238', 'reuniao_nexus', -0.12, 0.5);
    }

    // 3. Execuções paralelas (modo: 'subagente' | 'swarm') ligando coordenador aos workers ativos
    const entradas = Object.entries(colabs);
    let coordId = null;
    for (const [id, c] of entradas) {
      const st = String(c?.status || 'ocioso').toLowerCase();
      const modo = String(c?.modo_execucao ?? c?.modo ?? 'coordenador').toLowerCase();
      if (!STATUS_INATIVOS_TRILHA.has(st) && modo !== 'subagente' && modo !== 'swarm') {
        coordId = id;
        break;
      }
    }
    const pCoord = (coordId && obterPosicaoAgenteTrilha(agentesRender, coordId))
      || obterPosicaoAgenteTrilha(agentesRender, 'AGT-001');

    let idxWorker = 0;
    for (const [id, c] of entradas) {
      const st = String(c?.status || 'ocioso').toLowerCase();
      const modo = String(c?.modo_execucao ?? c?.modo ?? 'coordenador').toLowerCase();
      if (STATUS_INATIVOS_TRILHA.has(st)) continue;
      if (modo !== 'subagente' && modo !== 'swarm') continue;
      const pWorker = obterPosicaoAgenteTrilha(agentesRender, id);
      if (!pWorker) continue;
      const ehSwarm = modo === 'swarm';
      const origem = (pCoord && id !== coordId) ? pCoord : ANCORA_NEXUS_PC;
      adicionar(
        origem,
        pWorker,
        ehSwarm ? '#E879F9' : '#C084FC',
        ehSwarm ? '232, 121, 249' : '192, 132, 252',
        ehSwarm ? 'swarm' : 'subagente',
        (idxWorker % 2 === 0 ? 1 : -1) * 0.20,
        idxWorker * 0.27
      );
      idxWorker += 1;
    }

    return conexoes;
  }

  function desenharTrilhasNeuraisAnime(ctx, opcoes = {}) {
    if (!ctx) return 0;
    const conexoes = coletarConexoesNeuraisAnime(opcoes);
    if (conexoes.length === 0) return 0;

    const tick = Number(opcoes.globalTick) || 0;
    const movimentoReduzido = Boolean(opcoes.movimentoReduzido);
    const camX = Number.isFinite(opcoes.camX) ? opcoes.camX : 0;
    const camRight = Number.isFinite(opcoes.camRight) ? opcoes.camRight : 1760;

    ctx.save();
    let desenhadas = 0;
    for (const c of conexoes) {
      const minX = Math.min(c.p0.x, c.p2.x) - 80;
      const maxX = Math.max(c.p0.x, c.p2.x) + 80;
      if (maxX < camX || minX > camRight) continue;
      desenhadas += 1;

      const cp = calcularControleTrilha(c.p0, c.p2, c.curvatura);

      // Faixa base translúcida rente ao piso (sem shadowBlur)
      ctx.strokeStyle = `rgba(${c.corRgb}, 0.16)`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(c.p0.x, c.p0.y);
      ctx.quadraticCurveTo(cp.x, cp.y, c.p2.x, c.p2.y);
      ctx.stroke();

      // Núcleo fino tracejado
      if (typeof ctx.setLineDash === 'function') {
        ctx.setLineDash([6, 6]);
        if (!movimentoReduzido) {
          ctx.lineDashOffset = -(tick * 0.55);
        }
      }
      ctx.strokeStyle = `rgba(${c.corRgb}, 0.50)`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(c.p0.x, c.p0.y);
      ctx.quadraticCurveTo(cp.x, cp.y, c.p2.x, c.p2.y);
      ctx.stroke();
      if (typeof ctx.setLineDash === 'function') {
        ctx.setLineDash([]);
      }

      // Pacotes luminosos animados percorrendo a curva quadrática
      const offsets = movimentoReduzido ? [0.35, 0.7] : [0, 0.34, 0.68];
      for (const off of offsets) {
        const t = movimentoReduzido ? off : ((tick * 0.009 + c.fase + off) % 1);
        const pt = pontoBezierQuad(c.p0, cp, c.p2, t);
        if (typeof ctx.createRadialGradient === 'function') {
          const grad = ctx.createRadialGradient(pt.x, pt.y, 0.5, pt.x, pt.y, 7);
          grad.addColorStop(0, `rgba(${c.corRgb}, 0.55)`);
          grad.addColorStop(1, `rgba(${c.corRgb}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = c.cor;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Micro-nó luminoso nas âncoras
      ctx.fillStyle = `rgba(${c.corRgb}, 0.70)`;
      ctx.beginPath();
      ctx.arc(c.p2.x, c.p2.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return desenhadas;
  }

  // ── 12C. CUT-IN ANIME ("OVERDRIVE BANNER") EM MARCOS REAIS DO HARNESS ─────
  const CUTIN_DURACAO_MS = 1200;
  const CUTIN_COOLDOWN_MS = 4500;
  let cutInAtivo = null;
  let ultimoCutInMs = -Infinity;

  function dispararCutInAnime(opcoes = {}) {
    const agoraMs = Number.isFinite(opcoes.agoraMs) ? opcoes.agoraMs : Date.now();
    const forcar = Boolean(opcoes.forcar);
    if (!forcar && (agoraMs - ultimoCutInMs) < CUTIN_COOLDOWN_MS) {
      return false;
    }

    const personaId = PERFIS_ANIME[opcoes.personaId] ? opcoes.personaId : 'AGT-001';
    const perfil = PERFIS_ANIME[personaId];
    const tipo = opcoes.tipo === 'alerta' || opcoes.tipo === 'verde' ? opcoes.tipo : 'overdrive';
    const cor = opcoes.cor || (tipo === 'alerta' ? '#F43F5E' : (tipo === 'verde' ? '#34D399' : (perfil.neon || '#22D3EE')));
    const rotuloPadrao = tipo === 'alerta' ? 'ALERTA' : (tipo === 'verde' ? 'TUDO VERDE' : 'OVERDRIVE');

    cutInAtivo = {
      personaId,
      nome: perfil.nome,
      titulo: String(opcoes.titulo || rotuloPadrao).slice(0, 32),
      subtitulo: String(opcoes.subtitulo || '').slice(0, 48),
      etiqueta: String(opcoes.etiqueta || rotuloPadrao).slice(0, 18),
      tipo,
      cor,
      inicioMs: agoraMs,
      duracaoMs: Math.max(400, Number(opcoes.duracaoMs) || CUTIN_DURACAO_MS)
    };
    ultimoCutInMs = agoraMs;
    return true;
  }

  function obterCutInAtivoAnime(agoraMs = Date.now()) {
    if (!cutInAtivo) return null;
    if ((agoraMs - cutInAtivo.inicioMs) >= cutInAtivo.duracaoMs) {
      cutInAtivo = null;
      return null;
    }
    return { ...cutInAtivo };
  }

  function limparCutInAnime() {
    cutInAtivo = null;
    ultimoCutInMs = -Infinity;
  }

  function desenharRetratoCutInAnime(ctx, cx, cy, perfil, corDestaque) {
    ctx.save();
    ctx.translate(cx, cy);

    // Medalhão angular de retrato
    ctx.beginPath();
    ctx.moveTo(-24, -22);
    ctx.lineTo(28, -22);
    ctx.lineTo(20, 22);
    ctx.lineTo(-32, 22);
    ctx.closePath();
    ctx.fillStyle = '#0F172A';
    ctx.fill();
    ctx.strokeStyle = corDestaque;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Silhueta estilizada da persona (reaproveita paleta de PERFIS_ANIME)
    ctx.fillStyle = perfil.primaria || '#2563EB';
    ctx.beginPath();
    ctx.arc(0, 18, 16, Math.PI, 0);
    ctx.fill();

    // Rosto + sombra cel-shaded
    ctx.fillStyle = perfil.pele || '#F5CBA7';
    ctx.beginPath();
    ctx.arc(0, -1, 11.5, 0, Math.PI * 2);
    ctx.fill();

    // Cabelo com halo especular
    ctx.fillStyle = perfil.cabelo || '#1E1B4B';
    ctx.beginPath();
    ctx.arc(0, -5, 12.2, Math.PI * 0.92, Math.PI * 2.08);
    ctx.lineTo(10, -2);
    ctx.lineTo(4, -7);
    ctx.lineTo(-2, -1);
    ctx.lineTo(-9, -6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = perfil.cabeloLuz || corDestaque;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(-1, -7, 8, Math.PI * 1.15, Math.PI * 1.75);
    ctx.stroke();

    // Visor / olhos neon estilizados
    ctx.fillStyle = '#090D16';
    ctx.fillRect(-9.5, -3.5, 19, 5.2);
    ctx.fillStyle = corDestaque;
    ctx.fillRect(-8, -2.2, 6.5, 2.5);
    ctx.fillRect(1.5, -2.2, 6.5, 2.5);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-6, -1.9, 2.2, 1.1);
    ctx.fillRect(3.5, -1.9, 2.2, 1.1);

    ctx.restore();
  }

  function desenharCutInAnime(ctx, viewW = 1200, viewH = 760, opcoes = {}) {
    if (!ctx) return false;
    const agoraMs = Number.isFinite(opcoes.agoraMs) ? opcoes.agoraMs : Date.now();
    const ativo = obterCutInAtivoAnime(agoraMs);
    if (!ativo) return false;

    const movimentoReduzido = Boolean(opcoes.movimentoReduzido);
    const prog = Math.max(0, Math.min(1, (agoraMs - ativo.inicioMs) / ativo.duracaoMs));
    const perfil = PERFIS_ANIME[ativo.personaId] || PERFIS_ANIME['AGT-001'];

    // Envelope suave (respeita estritamente prefers-reduced-motion: sem slide brusco nem speedlines)
    let alpha = 1;
    let offsetX = 0;
    if (prog < 0.18) {
      const k = prog / 0.18;
      alpha = k;
      if (!movimentoReduzido) offsetX = -110 * (1 - k) * (1 - k);
    } else if (prog > 0.78) {
      const k = (prog - 0.78) / 0.22;
      alpha = 1 - k;
      if (!movimentoReduzido) offsetX = 90 * k * k;
    }

    const bh = 62;
    const bw = Math.min(540, Math.max(300, Math.round(viewW * 0.56)));
    const bx = Math.round((viewW - bw) / 2 + offsetX);
    const by = Math.min(18, Math.max(8, Math.round(viewH * 0.025)));
    const slant = 14;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

    // Faixa diagonal translúcida (glassmorphism angular, sem shadowBlur)
    ctx.beginPath();
    ctx.moveTo(bx + slant, by);
    ctx.lineTo(bx + bw, by);
    ctx.lineTo(bx + bw - slant, by + bh);
    ctx.lineTo(bx, by + bh);
    ctx.closePath();

    if (typeof ctx.createLinearGradient === 'function') {
      const grad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
      grad.addColorStop(0, 'rgba(10, 14, 38, 0.94)');
      grad.addColorStop(0.6, 'rgba(15, 23, 42, 0.90)');
      grad.addColorStop(1, 'rgba(30, 27, 75, 0.88)');
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = 'rgba(10, 14, 38, 0.92)';
    }
    ctx.fill();

    // Speedlines leves diagonais (desativadas em prefers-reduced-motion)
    if (!movimentoReduzido) {
      ctx.save();
      if (typeof ctx.clip === 'function') {
        ctx.clip();
      }
      const tick = Number(opcoes.globalTick) || Math.floor(agoraMs / 16);
      ctx.strokeStyle = ativo.cor;
      for (let i = 0; i < 6; i++) {
        const sy = by + 7 + i * 9;
        const speedOffset = ((tick * (2.6 + (i % 3) * 1.1) + i * 87) % (bw + 80)) - 40;
        const lx = bx + bw - speedOffset;
        const len = 38 + (i % 3) * 22;
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha * (0.14 + (i % 2) * 0.12)));
        ctx.lineWidth = i % 2 === 0 ? 1.8 : 1;
        ctx.beginPath();
        ctx.moveTo(lx, sy);
        ctx.lineTo(lx - len, sy + 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Bordas neon superior/inferior
    ctx.strokeStyle = ativo.cor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx + slant, by);
    ctx.lineTo(bx + bw, by);
    ctx.lineTo(bx + bw - slant, by + bh);
    ctx.lineTo(bx, by + bh);
    ctx.closePath();
    ctx.stroke();

    // Filete de destaque à esquerda
    ctx.fillStyle = ativo.cor;
    ctx.beginPath();
    ctx.moveTo(bx + slant, by + 2);
    ctx.lineTo(bx + slant + 7, by + 2);
    ctx.lineTo(bx + 9, by + bh - 2);
    ctx.lineTo(bx + 2, by + bh - 2);
    ctx.closePath();
    ctx.fill();

    // Retrato estilizado da persona ativa
    desenharRetratoCutInAnime(ctx, bx + 52, by + bh / 2, perfil, ativo.cor);

    // Tipografia corporativa clara
    const tx = bx + 92;
    ctx.textAlign = 'left';
    ctx.fillStyle = ativo.cor;
    ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
    ctx.fillText(`${ativo.nome.toUpperCase()}  ·  ${ativo.etiqueta}`, tx, by + 19);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 15px "Inter", "JetBrains Mono", sans-serif';
    ctx.fillText(ativo.titulo, tx, by + 39);

    if (ativo.subtitulo) {
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '10.5px "Inter", sans-serif';
      ctx.fillText(ativo.subtitulo, tx, by + 54);
    }

    ctx.restore();
    return true;
  }

  root.GruppeAnimeCyber = {
    LAYOUT_ESCRITORIO,
    CUTIN_DURACAO_MS,
    CUTIN_COOLDOWN_MS,
    obterPatternsAnime,
    obterConfigNeonPorFase,
    desenharPisoAnime,
    desenharJanelaPanoramicaAnime,
    desenharLightTrailsJanelaAnime,
    desenharParedeSuperiorPanoramicaAnime,
    desenharDivisoriasEPortasAnime,
    desenharPlantaAnime,
    desenharBebedouroAnime,
    desenharMesaTrabalhoAnime,
    desenharSalaReuniaoAnime,
    desenharBaseProjetorIAAoPisoAnime,
    desenharLoungePingPongAnime,
    desenharOclusaoLoungeAnime,
    desenharDormitorioAnime,
    desenharRingueBoxeBaseAnime,
    desenharRingueBoxeFrenteEHUDBatalhaAnime,
    obterSpriteAgenteAnime,
    limparCacheSpritesAnime,
    isPisoPolidoAnime,
    desenharSombraContatoEReflexoAnime,
    desenharEmoteBubbleAnime,
    desenharTextBoxAgenteAnime,
    desenharCrachaAgenteAnime,
    desenharRelogioPonteirosAnime,
    desenharPainelLanetteDinamicoAnime,
    desenharQuadroQaAnime,
    desenharMesaTrabalhoAtivaOverlayAnime,
    desenharHologramaSalaReuniaoAnime,
    desenharLoungeDinamicoAnime,
    coletarConexoesNeuraisAnime,
    desenharTrilhasNeuraisAnime,
    dispararCutInAnime,
    obterCutInAtivoAnime,
    limparCutInAnime,
    desenharCutInAnime
  };
})(typeof window !== 'undefined' ? window : globalThis);
