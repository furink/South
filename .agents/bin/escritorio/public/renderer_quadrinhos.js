// ═══════════════════════════════════════════════════════════════════════════
// Renderizador Cartoonizado de Alta Fidelidade — Estilo Quadrinhos / HQ (REC-178)
// Estética: Graphic Novel / Comic Book (Arte-final em nanquim pesado, Spot Blacks,
// Hachuras Cruzadas, Retícula Ben-Day / Halftone Dots, Rim Lighting e Caixas HQ)
// Mantém e amplia 100% da paridade de detalhes ambientais do motor 16-Bit GBA:
// Ciclo Dia/Noite, Relógio Funcional em Tempo Real, 3 Janelas Panorâmicas com
// Skyline/Sol/Lua/Estrelas/Nuvens, PC RGB, Código Animado, Coffee Bar com Vapor,
// Fliperama 1P/2P com Gameplay, Holograma 3D, Diamante Giratório, Dormitório
// com Micro-Acessórios e 7 Personagens Hi-Fi em 4 Direções.
// ═══════════════════════════════════════════════════════════════════════════

(function (root) {
  const INK = '#090D16';
  const PATTERNS = {
    halftoneDark: null,
    halftoneLight: null,
    halftoneCyan: null,
    hatch45: null,
    hatchCross: null
  };

  function criarCanvasPatternHQ(w, h, drawFn) {
    const shared = root.GruppeRendererShared;
    if (shared && typeof shared.criarCanvasPattern === 'function') {
      return shared.criarCanvasPattern(w, h, drawFn, 'repeat');
    }
    if (typeof document === 'undefined' || !document.createElement) return null;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    if (!g) return null;
    drawFn(g);
    return typeof g.createPattern === 'function' ? g.createPattern(c, 'repeat') : null;
  }

  function ensurePatterns() {
    if (PATTERNS.halftoneDark || typeof document === 'undefined') return;

    // 1. Retícula Ben-Day / Halftone Escura
    PATTERNS.halftoneDark = criarCanvasPatternHQ(10, 10, (g1) => {
      g1.fillStyle = 'rgba(9, 13, 22, 0.11)';
      g1.beginPath();
      g1.arc(2.5, 2.5, 1.35, 0, Math.PI * 2);
      g1.arc(7.5, 7.5, 1.35, 0, Math.PI * 2);
      g1.fill();
    });

    // 2. Retícula Ben-Day / Halftone Clara
    PATTERNS.halftoneLight = criarCanvasPatternHQ(10, 10, (g2) => {
      g2.fillStyle = 'rgba(255, 255, 255, 0.16)';
      g2.beginPath();
      g2.arc(2.5, 2.5, 1.3, 0, Math.PI * 2);
      g2.arc(7.5, 7.5, 1.3, 0, Math.PI * 2);
      g2.fill();
    });

    // 3. Retícula Ben-Day Ciano Holográfica
    PATTERNS.halftoneCyan = criarCanvasPatternHQ(8, 8, (g3) => {
      g3.fillStyle = 'rgba(56, 189, 248, 0.20)';
      g3.beginPath();
      g3.arc(2, 2, 1.2, 0, Math.PI * 2);
      g3.arc(6, 6, 1.2, 0, Math.PI * 2);
      g3.fill();
    });

    // 4. Hachura Simples 45° em Nanquim
    PATTERNS.hatch45 = criarCanvasPatternHQ(8, 8, (g4) => {
      g4.strokeStyle = 'rgba(9, 13, 22, 0.24)';
      g4.lineWidth = 1.1;
      g4.beginPath();
      g4.moveTo(0, 8);
      g4.lineTo(8, 0);
      g4.moveTo(-4, 4);
      g4.lineTo(4, -4);
      g4.moveTo(4, 12);
      g4.lineTo(12, 4);
      g4.stroke();
    });

    // 5. Hachura Cruzada (Cross-Hatching) em Nanquim
    PATTERNS.hatchCross = criarCanvasPatternHQ(8, 8, (g5) => {
      g5.strokeStyle = 'rgba(9, 13, 22, 0.28)';
      g5.lineWidth = 1;
      g5.beginPath();
      g5.moveTo(0, 8);
      g5.lineTo(8, 0);
      g5.moveTo(0, 0);
      g5.lineTo(8, 8);
      g5.stroke();
    });
  }

  // Utilitário de Caixa Narrativa Amarela Clássica de HQ
  function drawCaptionHQ(ctx, x, y, w, h, titulo, subtitulo, corDestaque = '#FACC15') {
    ensurePatterns();
    ctx.save();
    // Sombra dura em nanquim puro (Spot Black)
    ctx.fillStyle = INK;
    ctx.fillRect(x + 3, y + 3, w, h);

    // Fundo amarelo pergaminho editorial
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(x, y, w, h);

    // Faixa vertical de cor do setor
    ctx.fillStyle = corDestaque;
    ctx.fillRect(x, y, 5, h);

    // Hachura sutil na extremidade direita
    if (PATTERNS.hatch45) {
      ctx.fillStyle = PATTERNS.hatch45;
      ctx.fillRect(x + w - 34, y, 34, h);
    }

    // Moldura em nanquim
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(x, y, w, h);

    ctx.fillStyle = INK;
    ctx.font = '900 8.5px "Inter", "Arial Black", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(titulo, x + 10, y + (subtitulo ? 10.5 : 13));

    if (subtitulo) {
      ctx.fillStyle = '#334155';
      ctx.font = '700 italic 7px "Inter", sans-serif';
      ctx.fillText(subtitulo, x + 10, y + 19);
    }
    ctx.restore();
  }

  // Linhas de Ação Radiais de Quadrinhos (Speed Lines)
  function drawSpeedLinesHQ(ctx, cx, cy, rIn, rOut, count, color, tick = 0) {
    ctx.save();
    ctx.strokeStyle = color;
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count + tick * 0.004;
      const ri = rIn + ((i * 13) % 14);
      const ro = rOut + ((i * 23) % 22);
      ctx.lineWidth = i % 3 === 0 ? 2.2 : 1.1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * ri, cy + Math.sin(a) * ri);
      ctx.lineTo(cx + Math.cos(a) * ro, cy + Math.sin(a) * ro);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Emblema Diamante Gruppe no Piso com Arte-Final em Nanquim
  function desenharDiamanteGruppeNoPisoHQ(ctx, cx, cy, radius, alpha = 0.22) {
    ctx.save();
    ctx.globalAlpha = alpha;

    // Anel externo pontilhado em nanquim
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const r = radius;
    const facetas = [
      { pts: [[cx, cy - r], [cx - r, cy], [cx, cy]], cor: '#38BDF8' },
      { pts: [[cx, cy - r], [cx + r, cy], [cx, cy]], cor: '#2563EB' },
      { pts: [[cx, cy + r], [cx - r, cy], [cx, cy]], cor: '#1E3A8A' },
      { pts: [[cx, cy + r], [cx + r, cy], [cx, cy]], cor: '#0284C7' }
    ];
    facetas.forEach((f) => {
      ctx.fillStyle = f.cor;
      ctx.beginPath();
      ctx.moveTo(f.pts[0][0], f.pts[0][1]);
      ctx.lineTo(f.pts[1][0], f.pts[1][1]);
      ctx.lineTo(f.pts[2][0], f.pts[2][1]);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    });

    ctx.restore();
  }

  // ── 1. PISO EDITORIAL DAS 5 SALAS (QUADROS DE HQ + HALFTONE + HACHURAS) ────
  function desenharPisoCleanHQ(ctx, worldWidth, worldHeight) {
    ensurePatterns();

    // 1. Ala de Engenharia (0..640, 84..430)
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(0, 84, 640, 346);

    // 2. Sala de Reunião (0..640, 430..760)
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(0, 430, 640, 330);

    // 3. Lounge & Arcade (640..1200, 84..430)
    ctx.fillStyle = '#ECFDF5';
    ctx.fillRect(640, 84, 560, 346);

    // 4. PR Clash Arena (640..1200, 430..760)
    ctx.fillStyle = '#FFE4E6';
    ctx.fillRect(640, 430, 560, 330);

    // 5. Dormitório Silencioso (1200..worldWidth, 84..760) — Tábuas de madeira em nanquim
    ctx.fillStyle = '#E7DEC8';
    ctx.fillRect(1200, 84, worldWidth - 1200, worldHeight - 84);
    ctx.strokeStyle = 'rgba(9, 13, 22, 0.22)';
    ctx.lineWidth = 1.4;
    for (let py = 84; py < worldHeight; py += 24) {
      ctx.beginPath();
      ctx.moveTo(1200, py);
      ctx.lineTo(worldWidth, py);
      ctx.stroke();
    }
    for (let px = 1248; px < worldWidth; px += 96) {
      for (let py = 84; py < worldHeight; py += 48) {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, py + 24);
        ctx.moveTo(px + 48, py + 24);
        ctx.lineTo(px + 48, py + 48);
        ctx.stroke();
      }
    }

    // Tapete central do Dormitório com sombra dura em nanquim e hachura
    ctx.fillStyle = INK;
    ctx.fillRect(1265, 343, 432, 80);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(1260, 338, 432, 80);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(1266, 344, 420, 68);
    if (PATTERNS.halftoneLight) {
      ctx.fillStyle = PATTERNS.halftoneLight;
      ctx.fillRect(1266, 344, 420, 68);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(1260, 338, 432, 80);
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(1272, 350, 408, 56);

    // Malha de ladrilhos em nanquim fino nos primeiros 1200px
    ctx.strokeStyle = 'rgba(9, 13, 22, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 1200; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 84);
      ctx.lineTo(x, worldHeight);
      ctx.stroke();
    }
    for (let y = 84; y < worldHeight; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1200, y);
      ctx.stroke();
    }

    // Retícula Ben-Day / Halftone nas faixas superiores e inferiores de cada quadro
    if (PATTERNS.halftoneDark) {
      ctx.fillStyle = PATTERNS.halftoneDark;
      ctx.fillRect(0, 84, 1200, 36);
      ctx.fillRect(0, 430, 1200, 34);
      ctx.fillRect(1200, 84, worldWidth - 1200, 32);
    }

    // Vinhetas de hachura cruzada nas quinas das salas
    if (PATTERNS.hatch45) {
      ctx.fillStyle = PATTERNS.hatch45;
      ctx.fillRect(0, 408, 640, 18);
      ctx.fillRect(0, 740, 1200, 20);
      ctx.fillRect(1200, 740, worldWidth - 1200, 20);
    }

    // Emblema Diamante Gruppe no Hall da Engenharia
    desenharDiamanteGruppeNoPisoHQ(ctx, 307, 250, 28, 0.20);

    // Caixas Narrativas Amarelas de HQ identificando os Quadros (QUADRO 3 é desenhado acima do tapete do Lounge)
    drawCaptionHQ(ctx, 48, 88, 188, 18, 'QUADRO 1 · ENGENHARIA & KANBAN', null, '#2563EB');
    drawCaptionHQ(ctx, 14, 438, 160, 18, 'QUADRO 2 · SALA DE REUNIÃO', null, '#0284C7');
    drawCaptionHQ(ctx, 1018, 438, 170, 18, 'QUADRO 4 · PR CLASH ARENA', null, '#E11D48');
    drawCaptionHQ(ctx, 1218, 88, 176, 18, 'QUADRO 5 · ALA DO DORMITÓRIO', null, '#7C3AED');
  }

  const WINDOW_SKY_CACHE_HQ = {};

  function obterCeuJanelaCacheHQ(ww, wh, faseDia) {
    const key = `${ww}x${wh}|${faseDia}`;
    if (WINDOW_SKY_CACHE_HQ[key]) return WINDOW_SKY_CACHE_HQ[key];

    const off = document.createElement('canvas');
    off.width = ww;
    off.height = wh;
    const oCtx = off.getContext('2d');
    const skyGrad = oCtx.createLinearGradient(0, 0, 0, wh);
    if (faseDia === 'amanhecer') {
      skyGrad.addColorStop(0, '#4C1D95');
      skyGrad.addColorStop(0.48, '#DB2777');
      skyGrad.addColorStop(0.82, '#F97316');
      skyGrad.addColorStop(1, '#FEF08A');
    } else if (faseDia === 'entardecer') {
      skyGrad.addColorStop(0, '#1E1B4B');
      skyGrad.addColorStop(0.40, '#9D174D');
      skyGrad.addColorStop(0.75, '#EA580C');
      skyGrad.addColorStop(1, '#FACC15');
    } else if (faseDia === 'anoitecer') {
      skyGrad.addColorStop(0, '#020617');
      skyGrad.addColorStop(0.55, '#0F172A');
      skyGrad.addColorStop(1, '#1E3A8A');
    } else {
      skyGrad.addColorStop(0, '#0284C7');
      skyGrad.addColorStop(0.6, '#38BDF8');
      skyGrad.addColorStop(1, '#E0F2FE');
    }
    oCtx.fillStyle = skyGrad;
    oCtx.fillRect(0, 0, ww, wh);
    if (PATTERNS.halftoneLight) {
      oCtx.fillStyle = PATTERNS.halftoneLight;
      oCtx.fillRect(0, 0, ww, 22);
    }
    WINDOW_SKY_CACHE_HQ[key] = off;
    return off;
  }

  const WINDOW_SKYLINE_CACHE_HQ = {};

  function obterSkylineJanelaCacheHQ(ww, wh, idx, faseDia, corMoldura) {
    const key = `${ww}x${wh}|${idx}|${faseDia}|${corMoldura}`;
    if (WINDOW_SKYLINE_CACHE_HQ[key]) return WINDOW_SKYLINE_CACHE_HQ[key];

    const off = document.createElement('canvas');
    off.width = ww;
    off.height = wh;
    const oCtx = off.getContext('2d');

    const predios = [
      { dx: 12, dy: 27, w: 32, h: 23 },
      { dx: 50, dy: 21, w: 38, h: 29 },
      { dx: 94, dy: 29, w: 30, h: 21 },
      { dx: 130, dy: 17, w: 42, h: 33 },
      { dx: 178, dy: 24, w: 34, h: 26 },
      { dx: 216, dy: 21, w: 32, h: 29 }
    ];
    const corPredio = faseDia === 'anoitecer'
      ? '#0F172A'
      : (faseDia === 'entardecer' ? '#1E293B' : (faseDia === 'amanhecer' ? '#334155' : '#60A5FA'));

    predios.forEach((pr, pIdx) => {
      oCtx.fillStyle = corPredio;
      oCtx.fillRect(pr.dx, pr.dy, pr.w, pr.h);
      oCtx.fillStyle = INK;
      oCtx.fillRect(pr.dx + pr.w - 6, pr.dy, 6, pr.h);
      oCtx.strokeStyle = INK;
      oCtx.lineWidth = 1.6;
      oCtx.strokeRect(pr.dx, pr.dy, pr.w, pr.h);

      if (faseDia !== 'dia') {
        for (let jy = pr.dy + 4; jy < 47; jy += 6) {
          for (let jx = pr.dx + 4; jx < pr.dx + pr.w - 8; jx += 6) {
            const seed = (pIdx * 13 + jx * 7 + jy * 3 + idx * 5) % 10;
            const acesa = faseDia === 'anoitecer' ? seed < 7 : (faseDia === 'entardecer' ? seed < 5 : seed < 3);
            if (acesa) {
              oCtx.fillStyle = seed % 3 === 0 ? '#38BDF8' : '#FACC15';
              oCtx.fillRect(jx, jy, 3.2, 3.2);
            }
          }
        }
      }
    });

    oCtx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    oCtx.lineWidth = 2;
    oCtx.beginPath();
    oCtx.moveTo(24, 4);
    oCtx.lineTo(8, 24);
    oCtx.moveTo(120, 4);
    oCtx.lineTo(100, 28);
    oCtx.stroke();

    WINDOW_SKYLINE_CACHE_HQ[key] = off;
    return off;
  }
  function desenharJanelaPanoramicaHQ(ctx, wx, ww, idx, faseDia, globalTick, corMoldura = '#0047BB') {
    ensurePatterns();
    const wh = 50;
    const wy = 16;

    ctx.save();
    // Sombra dura externa da janela na parede
    ctx.fillStyle = INK;
    ctx.fillRect(wx + 3, wy + 3, ww, wh);

    // 1. Céu dinâmico em cache offscreen estilo Graphic Novel conforme a fase do dia
    const skyCanvas = obterCeuJanelaCacheHQ(ww, wh, faseDia);
    ctx.drawImage(skyCanvas, wx, wy);

    ctx.beginPath();
    ctx.rect(wx, wy, ww, wh);
    ctx.clip();

    // 2. Astros Celestes em Arte-Final de Quadrinhos
    if (faseDia === 'amanhecer' || faseDia === 'entardecer') {
      const sx = wx + 202;
      const sy = wy + 31;
      drawSpeedLinesHQ(ctx, sx, sy, 9, 28, 14, 'rgba(254, 240, 138, 0.5)', globalTick);
      ctx.fillStyle = faseDia === 'entardecer' ? '#EF4444' : '#F97316';
      ctx.beginPath();
      ctx.arc(sx, sy, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (faseDia === 'dia') {
      const sx = wx + 205;
      const sy = wy + 14;
      drawSpeedLinesHQ(ctx, sx, sy, 8, 22, 12, 'rgba(254, 249, 195, 0.65)', globalTick);
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(sx, sy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else if (faseDia === 'anoitecer') {
      // Estrelas em cruz de quadrinhos
      const estrelas = [
        [22, 8], [52, 13], [84, 7], [118, 12], [152, 9], [188, 15], [228, 10], [68, 18], [140, 17]
      ];
      estrelas.forEach(([ex, ey], sIdx) => {
        const cintila = Math.sin(globalTick * 0.08 + sIdx * 1.7 + idx) > -0.2;
        ctx.fillStyle = cintila ? '#FEF08A' : 'rgba(148, 163, 184, 0.55)';
        const px = wx + ex;
        const py = wy + ey;
        ctx.fillRect(px - 1, py - 1, cintila ? 2.5 : 1.5, cintila ? 2.5 : 1.5);
        if (cintila && sIdx % 2 === 0) {
          ctx.fillRect(px - 3, py, 6, 1);
          ctx.fillRect(px, py - 3, 1, 6);
        }
      });
      // Lua Crescente HQ com contorno em nanquim
      const lx = wx + 208;
      const ly = wy + 14;
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(lx, ly, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(lx - 2.4, ly - 1.2, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Nuvens estilizadas de HQ com contorno em nanquim movendo-se continuamente
    const cloudW = 34;
    const cloudTravel = ww + cloudW + 12;
    const cloudOffset = ((globalTick * 0.22 + idx * 75) % cloudTravel) - cloudW - 4;
    const cloudX = wx + cloudOffset;
    const cloudY = wy + 10;
    ctx.fillStyle = faseDia === 'anoitecer'
      ? 'rgba(51, 65, 85, 0.85)'
      : (faseDia === 'dia' ? '#FFFFFF' : '#FED7AA');
    ctx.beginPath();
    ctx.roundRect(cloudX, cloudY, cloudW, 9, 4.5);
    ctx.roundRect(cloudX + 6, cloudY - 4, 20, 8, 4);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 4. Skyline Urbano + Reflexos em cache offscreen
    const skylineCanvas = obterSkylineJanelaCacheHQ(ww, wh, idx, faseDia, corMoldura);
    ctx.drawImage(skylineCanvas, wx, wy);

    ctx.restore();

    // 5. Moldura tripla de nanquim e travessas das 3 folhas panorâmicas
    ctx.strokeStyle = corMoldura;
    ctx.lineWidth = 3;
    ctx.strokeRect(wx, wy, ww, wh);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(wx - 1, wy - 1, ww + 2, wh + 2);
    ctx.beginPath();
    ctx.moveTo(wx + Math.round(ww / 3), wy);
    ctx.lineTo(wx + Math.round(ww / 3), wy + wh);
    ctx.moveTo(wx + Math.round((ww * 2) / 3), wy);
    ctx.lineTo(wx + Math.round((ww * 2) / 3), wy + wh);
    ctx.stroke();
  }

  // ── 3. PAREDE SUPERIOR PANORÂMICA COM RELÓGIO FUNCIONAL, KANBAN E LANETTE PC ─
  function desenharParedeSuperiorPanoramicaHQ(ctx, worldWidth, faseDia, globalTick) {
    ensurePatterns();

    // Corpo da parede com textura de retícula Halftone
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(0, 0, worldWidth, 84);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 10, 1200, 64);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(1200, 10, worldWidth - 1200, 64);

    if (PATTERNS.halftoneDark) {
      ctx.fillStyle = PATTERNS.halftoneDark;
      ctx.fillRect(0, 10, worldWidth, 18);
    }

    // Friso superior e rodapé com contorno pesado de nanquim
    ctx.fillStyle = '#0047BB';
    ctx.fillRect(0, 0, 1200, 9);
    ctx.fillStyle = '#334155';
    ctx.fillRect(1200, 0, worldWidth - 1200, 9);

    ctx.fillStyle = '#0047BB';
    ctx.fillRect(0, 74, 1200, 6);
    ctx.fillStyle = '#334155';
    ctx.fillRect(1200, 74, worldWidth - 1200, 6);

    // Sombra dura projetada da parede sobre o piso (Spot Black)
    ctx.fillStyle = INK;
    ctx.fillRect(0, 80, worldWidth, 4);
    ctx.fillStyle = 'rgba(9, 13, 22, 0.16)';
    ctx.fillRect(0, 84, worldWidth, 7);

    // --- ALA DO DORMITÓRIO NA PAREDE (x: 1200..1760): Arandelas, Placa e Janela ---
    [1214, 1716].forEach((ax) => {
      ctx.fillStyle = INK;
      ctx.fillRect(ax + 2, 28, 12, 16);
      ctx.fillStyle = '#475569';
      ctx.fillRect(ax, 26, 12, 16);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(ax + 2, 28, 8, 8);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(ax, 26, 12, 16);
    });

    // Placa "DORMITÓRIO · SILÊNCIO" estilo HQ
    drawCaptionHQ(ctx, 1236, 26, 180, 24, '🌙 DORMITÓRIO · SILÊNCIO', null, '#7C3AED');

    // 3ª Janela Panorâmica (Dormitório)
    desenharJanelaPanoramicaHQ(ctx, 1436, 260, 2, faseDia, globalTick, '#475569');

    // --- QUADRO KANBAN / TRELLO SYNC + POST-ITS (x: 28..204) ---
    ctx.fillStyle = INK;
    ctx.fillRect(31, 18, 172, 52);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(28, 15, 172, 52);
    ctx.fillStyle = '#0047BB';
    ctx.fillRect(28, 15, 172, 11);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(28, 15, 172, 52);

    ctx.fillStyle = '#FEF08A';
    ctx.font = '900 6.8px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('📋 KANBAN · TRELLO SYNC · HQ', 33, 23.5);

    for (let col = 0; col < 4; col++) {
      const cx = 33 + col * 41;
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(cx, 28, 37, 36);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cx, 28, 37, 36);

      // Card 1 com sombra dura
      ctx.fillStyle = INK;
      ctx.fillRect(cx + 3, 31, 32, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx + 2, 30, 32, 12);
      ctx.strokeRect(cx + 2, 30, 32, 12);
      ctx.fillStyle = col === 2 ? '#A78BFA' : '#22C55E';
      ctx.fillRect(cx + 4, 32, 10, 3);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(cx + 16, 32, 7, 3);
      ctx.fillStyle = '#475569';
      ctx.fillRect(cx + 4, 37, 22, 2);

      // Card 2
      ctx.fillStyle = INK;
      ctx.fillRect(cx + 3, 47, 32, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx + 2, 46, 32, 12);
      ctx.strokeRect(cx + 2, 46, 32, 12);
      ctx.fillStyle = col === 1 ? '#38BDF8' : (col === 3 ? '#F472B6' : '#22C55E');
      ctx.fillRect(cx + 4, 48, 12, 3);
      ctx.fillStyle = '#475569';
      ctx.fillRect(cx + 4, 53, 18, 2);
    }

    // Post-its Amarelos com sombra em nanquim
    [[210, 18, '#FEF08A'], [210, 42, '#FACC15']].forEach(([px, py, cor]) => {
      ctx.fillStyle = INK;
      ctx.fillRect(px + 2, py + 2, 18, 18);
      ctx.fillStyle = cor;
      ctx.fillRect(px, py, 18, 18);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px, py, 18, 18);
      ctx.fillStyle = '#92400E';
      ctx.fillRect(px + 3, py + 5, 11, 2);
      ctx.fillRect(px + 3, py + 10, 8, 2);
    });

    // --- JANELAS PANORÂMICAS 1 e 2 (x: 254 e x: 740) ---
    [254, 740].forEach((wx, idx) => {
      desenharJanelaPanoramicaHQ(ctx, wx, 260, idx, faseDia, globalTick, '#0047BB');
    });

    // --- RELÓGIO ANALÓGICO DE PAREDE FUNCIONAL (HORÁRIO REAL DO SISTEMA) ---
    const rcx = 554;
    const rcy = 40;
    const rr = 21;

    // Sombra dura Spot Black deslocada
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(rcx + 3, rcy + 3, rr, 0, Math.PI * 2);
    ctx.fill();

    // Mostrador branco e aro azul/nanquim
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(rcx, rcy, rr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0047BB';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(rcx, rcy, rr + 1, 0, Math.PI * 2);
    ctx.stroke();

    // Marcações das 12 horas em nanquim
    for (let h = 0; h < 12; h++) {
      const ang = (h / 12) * Math.PI * 2 - Math.PI / 2;
      const isCardeal = h % 3 === 0;
      const rIn = isCardeal ? rr - 6 : rr - 4;
      const rOut = rr - 2;
      ctx.strokeStyle = isCardeal ? INK : '#64748B';
      ctx.lineWidth = isCardeal ? 2 : 1.1;
      ctx.beginPath();
      ctx.moveTo(rcx + Math.cos(ang) * rIn, rcy + Math.sin(ang) * rIn);
      ctx.lineTo(rcx + Math.cos(ang) * rOut, rcy + Math.sin(ang) * rOut);
      ctx.stroke();
    }

    // Ponteiros em Tempo Real (Horas, Minutos e Segundos)
    const agora = new Date();
    const horasReais = agora.getHours() % 12;
    const minutosReais = agora.getMinutes();
    const segundosReais = agora.getSeconds();

    const angHora = ((horasReais + minutosReais / 60) / 12) * Math.PI * 2 - Math.PI / 2;
    const angMin = ((minutosReais + segundosReais / 60) / 60) * Math.PI * 2 - Math.PI / 2;
    const angSeg = (segundosReais / 60) * Math.PI * 2 - Math.PI / 2;

    ctx.lineCap = 'round';
    // Ponteiro das Horas
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.lineTo(rcx + Math.cos(angHora) * 9, rcy + Math.sin(angHora) * 9);
    ctx.stroke();

    // Ponteiro dos Minutos
    ctx.strokeStyle = '#2563EB';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.lineTo(rcx + Math.cos(angMin) * 14, rcy + Math.sin(angMin) * 14);
    ctx.stroke();

    // Ponteiro dos Segundos
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(rcx - Math.cos(angSeg) * 2.5, rcy - Math.sin(angSeg) * 2.5);
    ctx.lineTo(rcx + Math.cos(angSeg) * 15, rcy + Math.sin(angSeg) * 15);
    ctx.stroke();
    ctx.lineCap = 'butt';

    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(rcx, rcy, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Selos PRÉ-OS e ✓ OS ATIVA estilo Sticker de Quadrinhos
    ctx.fillStyle = INK;
    ctx.fillRect(582, 22, 48, 16);
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(580, 20, 48, 16);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(580, 20, 48, 16);
    ctx.fillStyle = INK;
    ctx.font = '900 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PRÉ-OS', 604, 31);

    ctx.fillStyle = INK;
    ctx.fillRect(582, 44, 48, 16);
    ctx.fillStyle = '#22C55E';
    ctx.fillRect(580, 42, 48, 16);
    ctx.strokeRect(580, 42, 48, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('✓ OS ATIVA', 604, 53);

    // --- PAINEL SERVIDOR LANETTE PC (x: 1036..1172) ---
    ctx.fillStyle = INK;
    ctx.fillRect(1039, 17, 136, 56);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(1036, 14, 136, 56);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(1036, 14, 136, 56);

    // Monitor de Telemetria com onda senoidal animada
    ctx.fillStyle = '#090D16';
    ctx.fillRect(1044, 20, 120, 26);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(1044, 20, 120, 26);

    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(1048, 38);
    ctx.lineTo(1075, 31 + Math.sin(globalTick * 0.08) * 5);
    ctx.lineTo(1105, 35 + Math.cos(globalTick * 0.08) * 5);
    ctx.lineTo(1135, 27 + Math.sin(globalTick * 0.12) * 4);
    ctx.lineTo(1158, 25 + Math.cos(globalTick * 0.1) * 4);
    ctx.stroke();

    // LEDs de diagnóstico com contorno nanquim
    const leds = [
      [1046, Math.floor(globalTick / 15) % 2 === 0 ? '#38BDF8' : '#22C55E'],
      [1060, '#FACC15'],
      [1074, '#22C55E'],
      [1088, '#A78BFA']
    ];
    leds.forEach(([lx, lcor]) => {
      ctx.fillStyle = lcor;
      ctx.fillRect(lx, 52, 8, 6);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(lx, 52, 8, 6);
    });
    ctx.textAlign = 'left';
  }

  // ── 4. DIVISÓRIAS 2.5D EM NANQUIM, PLANTAS E BEBEDOURO COM BOLHAS ──────────
  function desenharDivisoriasEPortasHQ(ctx, worldHeight) {
    ensurePatterns();

    const segmentosVert = [[84, 205], [285, 555], [635, 760]];
    segmentosVert.forEach(([y1, y2]) => {
      ctx.fillStyle = INK;
      ctx.fillRect(643, y1, 5, y2 - y1);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(635, y1, 9, y2 - y1);
      ctx.fillStyle = '#0047BB';
      ctx.fillRect(637, y1, 5, y2 - y1);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(635, y1, 9, y2 - y1);
    });

    const segmentosHoriz = [[0, 280], [360, 710], [790, 1200]];
    segmentosHoriz.forEach(([x1, x2]) => {
      ctx.fillStyle = INK;
      ctx.fillRect(x1, 434, x2 - x1, 5);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(x1, 425, x2 - x1, 9);
      ctx.fillStyle = '#0047BB';
      ctx.fillRect(x1, 427, x2 - x1, 5);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(x1, 425, x2 - x1, 9);
    });

    const tapetesPortas = [
      { x: 624,  y: 215, w: 32, h: 60 },
      { x: 624,  y: 565, w: 32, h: 60 },
      { x: 290,  y: 414, w: 60, h: 32 },
      { x: 720,  y: 414, w: 60, h: 32 },
      { x: 1184, y: 220, w: 32, h: 60 }
    ];
    tapetesPortas.forEach((t) => {
      ctx.fillStyle = INK;
      ctx.fillRect(t.x + 2, t.y + 2, t.w, t.h);
      ctx.fillStyle = '#BAE6FD';
      ctx.fillRect(t.x, t.y, t.w, t.h);
      if (PATTERNS.hatch45) {
        ctx.fillStyle = PATTERNS.hatch45;
        ctx.fillRect(t.x, t.y, t.w, t.h);
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.strokeRect(t.x, t.y, t.w, t.h);
    });

    const segmentosDormitorio = [[84, 212], [288, worldHeight]];
    segmentosDormitorio.forEach(([y1, y2]) => {
      ctx.fillStyle = INK;
      ctx.fillRect(1203, y1, 5, y2 - y1);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(1195, y1, 9, y2 - y1);
      ctx.fillStyle = '#475569';
      ctx.fillRect(1197, y1, 5, y2 - y1);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(1195, y1, 9, y2 - y1);
    });
  }

  function desenharPlantaHQ(ctx, x, y) {
    ctx.save();
    // Sombra Spot Black
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(x + 14, y + 34, 14, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Vaso cerâmico com sombra lateral em nanquim
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(x + 3, y + 18, 18, 15);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(x + 14, y + 18, 7, 15);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 3, y + 18, 18, 15);

    ctx.fillStyle = '#0047BB';
    ctx.fillRect(x + 1, y + 15, 22, 4);
    ctx.strokeRect(x + 1, y + 15, 22, 4);

    // Folhas de Costela-de-Adão esculpidas em vetores de nanquim
    const folhas = [
      { dx: -9, dy: 4, rx: 11, ry: 6, rot: -0.4, cor: '#15803D' },
      { dx: 11, dy: 4, rx: 11, ry: 6, rot: 0.4, cor: '#14532D' },
      { dx: 1, dy: -1, rx: 12, ry: 7, rot: 0, cor: '#22C55E' }
    ];
    folhas.forEach((f) => {
      ctx.save();
      ctx.translate(x + 12 + f.dx, y + 7 + f.dy);
      ctx.rotate(f.rot);
      ctx.fillStyle = f.cor;
      ctx.beginPath();
      ctx.ellipse(0, 0, f.rx, f.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();
  }

  function desenharBebedouroHQ(ctx, x, y, globalTick) {
    ctx.save();
    ctx.fillStyle = INK;
    ctx.fillRect(x + 2, y + 14, 20, 20);

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(x, y + 12, 20, 20);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(x + 14, y + 12, 6, 20);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y + 12, 20, 20);

    // Nicho das torneirinhas
    ctx.fillStyle = INK;
    ctx.fillRect(x + 4, y + 16, 12, 7);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(x + 6, y + 17, 2.5, 3.5);
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(x + 11.5, y + 17, 2.5, 3.5);

    // Galão translúcido com brilho e bolha animada
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(x + 3, y, 14, 12);
    ctx.fillStyle = '#BAE6FD';
    ctx.fillRect(x + 5, y + 2, 4, 8);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 3, y, 14, 12);
    if (Math.floor(globalTick / 25) % 3 === 0) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x + 10, y + 4 + (globalTick % 6), 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ── 5. ESTAÇÕES DE TRABALHO DE ENGENHARIA (PC RGB, DUAL MONITOR, LUMINÁRIA) ─
  function desenharMesaTrabalhoHQ(ctx, x, y, titulo, corDestaque, ativo, faseDia, globalTick, adicionarParticula) {
    ensurePatterns();
    ctx.save();

    // Sombra dura Spot Black projetada no chão
    ctx.fillStyle = INK;
    ctx.fillRect(x + 4, y + 6, 112, 52);

    // Cadeira Executiva Gamer/Ergonômica com contorno nanquim
    const chairX = x + 36;
    const chairY = y + 52;
    ctx.fillStyle = INK;
    ctx.fillRect(chairX + 2, chairY + 2, 38, 22);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(chairX - 3, chairY + 4, 4, 14);
    ctx.fillRect(chairX + 37, chairY + 4, 4, 14);
    ctx.fillStyle = '#334155';
    ctx.fillRect(chairX, chairY, 38, 21);
    ctx.fillStyle = corDestaque;
    ctx.fillRect(chairX + 5, chairY + 14, 28, 5);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(chairX, chairY, 38, 21);

    // Gaveteiro lateral
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(x + 3, y + 48, 26, 12);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(x + 3, y + 48, 26, 12);

    // Tampo da Bancada com hachura lateral e borda chanfrada
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(x, y, 110, 50);
    if (PATTERNS.hatch45) {
      ctx.fillStyle = PATTERNS.hatch45;
      ctx.fillRect(x + 76, y, 34, 41);
    }
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(x, y + 41, 110, 9);

    // Faixa frontal luminosa na cor do agente
    ctx.fillStyle = corDestaque;
    ctx.fillRect(x + 2, y + 43, 106, 5);
    if (ativo) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x + 5, y + 44, 34, 2);
    }

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(x, y, 110, 50);

    // Gabinete Workstation High-End com Cooler RGB pulsante
    const pcX = x + 3;
    const pcY = y + 3;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(pcX, pcY, 13, 24);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(pcX, pcY, 13, 24);
    const rgbColor = ativo
      ? ((Math.floor(globalTick / 10) % 2 === 0) ? '#38BDF8' : corDestaque)
      : '#475569';
    ctx.fillStyle = rgbColor;
    ctx.beginPath();
    ctx.arc(pcX + 6.5, pcY + 10, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ativo ? '#22C55E' : '#F59E0B';
    ctx.fillRect(pcX + 5, pcY + 20, 3, 2.5);

    // Suporte articulado duplo + 2 Monitores Ultrawide
    ctx.fillStyle = INK;
    ctx.fillRect(x + 32, y + 26, 46, 3);
    ctx.fillRect(x + 52, y + 23, 6, 5);

    [x + 17, x + 57].forEach((mx, idx) => {
      ctx.fillStyle = INK;
      ctx.fillRect(mx + 2, y + 6, 38, 22);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(mx, y + 4, 38, 22);
      ctx.fillStyle = ativo ? '#090D16' : '#1E293B';
      ctx.fillRect(mx + 2, y + 6, 34, 17);

      // File Tree da IDE
      ctx.fillStyle = ativo ? '#1E293B' : '#334155';
      ctx.fillRect(mx + 2, y + 6, 6, 17);

      if (ativo) {
        const coresCodigo = [corDestaque, '#38BDF8', '#FACC15', '#A78BFA', '#34D399'];
        const lines = (Math.floor(globalTick / 10) + idx) % 4 + 2;
        for (let l = 0; l < lines; l++) {
          ctx.fillStyle = coresCodigo[(l + idx) % coresCodigo.length];
          const indent = (l % 2) * 3;
          const wLine = 10 + ((l * 7 + idx * 5) % 14);
          ctx.fillRect(mx + 10 + indent, y + 8 + l * 3, wLine, 2.2);
        }
      } else {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.fillRect(mx + 12, y + 11, 16, 6);
      }

      // Corte diagonal de brilho branco estilo quadrinhos
      ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
      ctx.beginPath();
      ctx.moveTo(mx + 24, y + 6);
      ctx.lineTo(mx + 30, y + 6);
      ctx.lineTo(mx + 20, y + 23);
      ctx.lineTo(mx + 14, y + 23);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.strokeRect(mx, y + 4, 38, 22);
    });

    // Luminária Articulada de Arquitetura (acende em atividade ou à noite)
    const luminariaAcesa = ativo || faseDia === 'entardecer' || faseDia === 'anoitecer';
    ctx.fillStyle = INK;
    ctx.fillRect(x + 98, y + 4, 6, 4);
    ctx.fillRect(x + 100, y + 8, 2.5, 10);
    ctx.fillStyle = luminariaAcesa ? '#FACC15' : '#94A3B8';
    ctx.fillRect(x + 94, y + 2, 10, 3.5);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x + 94, y + 2, 10, 3.5);

    // Deskmat Dark + Teclado Mecânico 75% + Mouse
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(x + 26, y + 29, 58, 11);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(x + 30, y + 31, 34, 7);
    ctx.strokeRect(x + 30, y + 31, 34, 7);
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(x + 31, y + 32, 3, 2.5);
    ctx.fillStyle = corDestaque;
    ctx.fillRect(x + 59, y + 34, 3.5, 3);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(x + 71, y + 32, 6, 7);
    ctx.strokeRect(x + 71, y + 32, 6, 7);

    // Post-its, Suculenta e Caneca Térmica com contorno nanquim
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(x + 6, y + 30, 9, 8);
    ctx.strokeRect(x + 6, y + 30, 9, 8);
    ctx.fillStyle = '#FDBA74';
    ctx.fillRect(x + 12, y + 32, 8, 7);
    ctx.strokeRect(x + 12, y + 32, 8, 7);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + 87, y + 31, 7, 7);
    ctx.strokeRect(x + 87, y + 31, 7, 7);
    ctx.fillStyle = '#22C55E';
    ctx.fillRect(x + 88, y + 27, 5, 4);
    ctx.strokeRect(x + 88, y + 27, 5, 4);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + 97, y + 30, 8, 9);
    ctx.fillStyle = corDestaque;
    ctx.fillRect(x + 98, y + 33, 6, 4);
    ctx.strokeRect(x + 97, y + 30, 8, 9);

    if (ativo && globalTick % 28 === 0 && typeof adicionarParticula === 'function') {
      const simbolos = ['</>', '{ }', '✓', 'IPC', 'TS'];
      const sym = simbolos[Math.floor(Math.random() * simbolos.length)];
      adicionarParticula(x + 55 + (Math.random() * 30 - 15), y + 6, 0, -0.55, 'texto', corDestaque, sym, 45);
    }

    ctx.restore();
  }

  // ── 6. SALA DE REUNIÃO, SMART BOARD, HOLOGRAMA 3D & PROJETOR DIAMANTE ──────
  function desenharSalaReuniaoHQ(ctx, estadoAtual, globalTick) {
    ensurePatterns();
    const rx = 56;
    const ry = 468;
    const rw = 524;
    const rh = 264;

    ctx.save();
    // Sombra dura do tapete executivo
    ctx.fillStyle = INK;
    ctx.fillRect(rx + 4, ry + 4, rw, rh);

    ctx.fillStyle = '#DBEAFE';
    ctx.fillRect(rx, ry, rw, rh);
    ctx.fillStyle = '#EFF6FF';
    ctx.fillRect(rx + 8, ry + 8, rw - 16, rh - 16);
    if (PATTERNS.halftoneCyan) {
      ctx.fillStyle = PATTERNS.halftoneCyan;
      ctx.fillRect(rx + 8, ry + 8, rw - 16, 28);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.strokeStyle = '#0047BB';
    ctx.lineWidth = 2;
    ctx.strokeRect(rx + 6, ry + 6, rw - 12, rh - 12);

    // Smart Board 85" com gráfico Burndown em arte-final nanquim
    ctx.fillStyle = INK;
    ctx.fillRect(183, 437, 276, 30);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(180, 434, 276, 30);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(180, 434, 276, 30);

    ctx.fillStyle = '#3B82F6';
    ctx.fillRect(190, 450, 5, 8);
    ctx.fillStyle = '#10B981';
    ctx.fillRect(197, 446, 5, 12);
    ctx.fillStyle = '#0047BB';
    ctx.fillRect(204, 441, 5, 17);

    ctx.fillStyle = INK;
    ctx.font = '900 8.5px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('💎 SPRINT HANDOFF · ESPECIFICAÇÃO & TESTES HQ', 325, 448);
    ctx.fillStyle = '#16A34A';
    ctx.fillRect(222, 453, 92, 4.5);
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(322, 453, 114, 4.5);

    // Flipchart em Cavalete
    ctx.fillStyle = INK;
    ctx.fillRect(80, 492, 3.5, 28);
    ctx.fillRect(101, 492, 3.5, 28);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(76, 484, 32, 24);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(76, 484, 32, 24);
    ctx.fillStyle = '#0047BB';
    ctx.fillRect(78, 486, 28, 4);
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(81, 494, 14, 2.5);
    ctx.fillStyle = '#10B981';
    ctx.fillRect(81, 499, 20, 2.5);

    const cx = 318;
    const cy = 600;

    // 7 Poltronas Executivas ao redor da Mesa Oval
    const cadeiras = [
      [cx - 130, cy], [cx + 130, cy], [cx - 70, cy - 64],
      [cx, cy - 70], [cx + 70, cy - 64], [cx - 53, cy + 64], [cx + 53, cy + 64]
    ];
    cadeiras.forEach(([kx, ky]) => {
      ctx.fillStyle = INK;
      ctx.fillRect(kx - 11, ky - 11, 28, 26);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(kx - 14, ky - 14, 28, 26);
      ctx.fillStyle = '#334155';
      ctx.fillRect(kx - 10, ky - 10, 20, 18);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.strokeRect(kx - 14, ky - 14, 28, 26);
    });

    // Mesa Oval Executiva com sombra Spot Black, hachuras e laptops/pastas
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(cx + 4, cy + 8, 112, 48, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0047BB';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 108, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 98, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    desenharDiamanteGruppeNoPisoHQ(ctx, cx, cy, 18, 0.42);

    // Speakerphone central
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22C55E';
    ctx.fillRect(cx - 1.5, cy - 1.5, 3, 3);

    // Laptops e pastas sobre a mesa com contorno nanquim
    const itensMesa = [
      { x: cx - 82, y: cy - 9, w: 16, h: 14, c1: '#334155', c2: '#38BDF8' },
      { x: cx + 66, y: cy - 9, w: 16, h: 14, c1: '#334155', c2: '#34D399' },
      { x: cx - 56, y: cy - 30, w: 15, h: 10, c1: '#EDE9FE', c2: '#7C3AED' },
      { x: cx + 41, y: cy - 30, w: 15, h: 10, c1: '#FEF3C7', c2: '#D97706' },
      { x: cx - 56, y: cy + 20, w: 15, h: 10, c1: '#FCE7F3', c2: '#DB2777' },
      { x: cx + 41, y: cy + 20, w: 16, h: 10, c1: '#ECFEFF', c2: '#0891B2' }
    ];
    itensMesa.forEach((it) => {
      ctx.fillStyle = it.c1;
      ctx.fillRect(it.x, it.y, it.w, it.h);
      ctx.fillStyle = it.c2;
      ctx.fillRect(it.x + 2, it.y + 2, it.w - 4, 4);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(it.x, it.y, it.w, it.h);
    });

    // Holograma 3D do Usuário no Centro da Mesa (Nora Nexus) com Kirby Krackle e Speed Lines
    const noraColab = estadoAtual?.colaboradores?.['AGT-006'];
    const algumEmHolograma = Object.values(estadoAtual?.colaboradores || {}).some((c) => c && c.status === 'holograma');
    const hologramaAtivo = algumEmHolograma || (noraColab && noraColab.local === 'mesa_reuniao' && noraColab.status === 'reuniao');

    if (hologramaAtivo) {
      const pulse = (Math.sin(globalTick * 0.12) + 1) * 0.5;
      const floatY = Math.sin(globalTick * 0.08) * 3;
      drawSpeedLinesHQ(ctx, cx, cy - 28, 22, 74, 20, 'rgba(34, 211, 238, 0.42)', globalTick);

      const beamGrad = ctx.createLinearGradient(cx, cy, cx, cy - 58);
      beamGrad.addColorStop(0, 'rgba(34, 211, 238, 0.55)');
      beamGrad.addColorStop(1, 'rgba(34, 211, 238, 0.04)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy);
      ctx.lineTo(cx - 34, cy - 56);
      ctx.lineTo(cx + 34, cy - 56);
      ctx.lineTo(cx + 12, cy);
      ctx.closePath();
      ctx.fill();

      const hx = Math.round(cx);
      const hy = Math.round(cy - 32 + floatY);

      // Kirby Krackle (partículas cósmicas em nanquim ao redor do avatar)
      [[-22, -10, 3.5], [23, -8, 3], [-18, 8, 2.5], [20, 10, 3.5]].forEach(([kx, ky, kr]) => {
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(hx + kx, hy + ky, kr + 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(hx + kx, hy + ky, kr, 0, Math.PI * 2);
        ctx.fill();
      });

      // Busto e cabeça holográfica em nanquim ciano
      ctx.fillStyle = '#06B6D4';
      ctx.beginPath();
      ctx.roundRect(hx - 12, hy + 2, 24, 11, 4);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#67E8F9';
      ctx.beginPath();
      ctx.roundRect(hx - 8, hy - 12, 16, 13, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = INK;
      ctx.fillRect(hx - 4, hy - 7, 2.5, 2.5);
      ctx.fillRect(hx + 1.5, hy - 7, 2.5, 2.5);

      // Caixa de legenda HQ "📡 HOLO-CALL: VOCÊ"
      drawCaptionHQ(ctx, hx - 58, hy - 34, 116, 16, '📡 HOLO-CALL: VOCÊ', null, '#22D3EE');
    }

    ctx.restore();
  }

  function desenharBaseProjetorIAAoPisoHQ(ctx, pos, intensidadeHoloIA, globalTick) {
    const { x: px, y: py } = pos;
    const ativo = intensidadeHoloIA > 0.02;

    ctx.save();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(px + 2, py + 6, 20, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.ellipse(px, py, 18, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = ativo ? '#22D3EE' : '#0F172A';
    ctx.beginPath();
    ctx.ellipse(px, py - 0.5, 11, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (!ativo) {
      const led = 0.5 + (Math.sin(globalTick * 0.06) + 1) * 0.25;
      ctx.fillStyle = `rgba(52, 211, 153, ${led.toFixed(2)})`;
      ctx.fillRect(px - 2, py - 1.5, 4, 2.5);
    }
    ctx.restore();
  }

  // ── 7. LOUNGE, COFFEE BAR GOURMET, PING-PONG & FLIPERAMA ARCADE HQ ─────────
  function desenharLoungePingPongHQ(
    ctx,
    globalTick,
    pingPong,
    duplaPingPong,
    jogandoEmDupla,
    agentesRender,
    AudioGBA,
    adicionarParticula,
    infoFliperama,
    fliperamaPos,
    fliperamaState,
    opcoes = {}
  ) {
    const atualizarLogica = opcoes?.atualizarLogica !== false;
    ensurePatterns();
    const lx = 664;
    const ly = 100;
    const lw = 516;
    const lh = 308;

    ctx.save();
    // Tapete Esmeralda com sombra dura Spot Black e retícula Halftone
    ctx.fillStyle = INK;
    ctx.fillRect(lx + 4, ly + 4, lw, lh);
    ctx.fillStyle = '#A7F3D0';
    ctx.fillRect(lx, ly, lw, lh);
    ctx.fillStyle = '#ECFDF5';
    ctx.fillRect(lx + 8, ly + 8, lw - 16, lh - 16);
    if (PATTERNS.halftoneDark) {
      ctx.fillStyle = PATTERNS.halftoneDark;
      ctx.fillRect(lx + 8, ly + lh - 36, lw - 16, 28);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.strokeRect(lx, ly, lw, lh);

    // --- COFFEE BAR GOURMET COMPLETO (Máquina Espresso 2 Grupos, Moedor, Frigobar) ---
    ctx.fillStyle = INK;
    ctx.fillRect(682, 112, 82, 40);
    ctx.fillStyle = '#78350F';
    ctx.fillRect(678, 132, 82, 16);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(678, 108, 82, 25);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(678, 108, 82, 40);

    // Máquina de Espresso Italiana Vermelha com Manômetro
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(683, 110, 24, 18);
    ctx.strokeRect(683, 110, 24, 18);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(685, 123, 20, 4);
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(695, 116, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Moedor de Grãos (Grinder)
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(712, 116, 10, 12);
    ctx.strokeRect(712, 116, 10, 12);
    ctx.fillStyle = '#92400E';
    ctx.fillRect(713, 110, 8, 6);
    ctx.strokeRect(713, 110, 8, 6);

    // Xícaras + Frigobar vitrine com latinhas
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(728, 114, 7, 12);
    ctx.strokeRect(728, 114, 7, 12);

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(740, 110, 15, 20);
    ctx.fillStyle = '#BAE6FD';
    ctx.fillRect(742, 112, 11, 16);
    ctx.strokeRect(740, 110, 15, 20);
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(743, 114, 3, 4);
    ctx.fillStyle = '#22C55E';
    ctx.fillRect(748, 114, 3, 4);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(743, 121, 3, 4);

    if (atualizarLogica && globalTick % 32 === 0 && typeof adicionarParticula === 'function') {
      adicionarParticula(695, 108, 0.08, -0.42, 'vapor', 'rgba(15, 23, 42, 0.55)', '☁', 38);
    }

    // Mesa Bistrô Redonda
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(807, 149, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.fillRect(803, 136, 4, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(805, 134, 16, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();

    // --- SOFÁ LOUNGE 3 LUGARES + MESA DE CENTRO COM BONSAI ---
    ctx.fillStyle = INK;
    ctx.fillRect(699, 317, 64, 20);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(696, 314, 64, 20);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(696, 314, 64, 20);
    ctx.fillStyle = '#3B82F6';
    ctx.fillRect(704, 318, 14, 10);
    ctx.strokeRect(704, 318, 14, 10);
    ctx.fillStyle = '#22C55E';
    ctx.fillRect(738, 317, 12, 11);
    ctx.strokeRect(738, 317, 12, 11);

    ctx.fillStyle = INK;
    ctx.fillRect(686, 346, 94, 44);
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(682, 342, 94, 44);
    ctx.fillStyle = '#3B82F6';
    ctx.fillRect(689, 346, 25, 28);
    ctx.fillRect(717, 346, 25, 28);
    ctx.fillRect(745, 346, 24, 28);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(691, 350, 10, 10);
    ctx.fillStyle = '#34D399';
    ctx.fillRect(756, 350, 10, 10);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(682, 342, 94, 44);

    // Placar Eletrônico Digital do Ping-Pong estilo HQ (posicionado à esquerda da placa QUADRO 3)
    const [ppId1, ppId2] = duplaPingPong || ['AGT-001', 'AGT-002'];
    const ppNome1 = (agentesRender[ppId1]?.nome || 'ALEX').toUpperCase();
    const ppNome2 = (agentesRender[ppId2]?.nome || 'SOFIA').toUpperCase();
    drawCaptionHQ(
      ctx,
      848,
      110,
      160,
      22,
      `🏓 ${ppNome1} ${pingPong.scoreAlex} x ${pingPong.scoreSofia} ${ppNome2}`,
      null,
      '#38BDF8'
    );
    drawCaptionHQ(ctx, 1016, 86, 170, 18, 'QUADRO 3 · LOUNGE & ARCADE', null, '#10B981');

    // --- MESA OFICIAL DE PING-PONG GRUPPENEXUS EM NANQUIM ---
    const px = 860;
    const py = 195;
    const pw = 210;
    const ph = 90;

    ctx.fillStyle = INK;
    ctx.fillRect(px + 5, py + 6, pw, ph + 4);
    ctx.fillStyle = '#0284C7';
    ctx.fillRect(px, py, pw, ph);
    if (PATTERNS.hatch45) {
      ctx.fillStyle = PATTERNS.hatch45;
      ctx.fillRect(px + pw - 52, py, 52, ph);
    }
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(px + 3, py + 3, pw - 6, ph - 6);
    ctx.beginPath();
    ctx.moveTo(px + 3, py + ph / 2);
    ctx.lineTo(px + pw - 3, py + ph / 2);
    ctx.stroke();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.strokeRect(px, py, pw, ph);

    // Rede Central
    const netX = px + pw / 2;
    ctx.fillStyle = INK;
    ctx.fillRect(netX - 2, py - 5, 5, ph + 10);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(netX - 1, py - 4, 2, ph + 8);

    // Física da Partida de Ping-Pong em Dupla (idêntica ao motor GBA + efeitos HQ)
    if (jogandoEmDupla) {
      const leftContact = 846;
      const rightContact = 1084;

      if (atualizarLogica) {
        pingPong.x += pingPong.dir * pingPong.speed;
        if (pingPong.dir === 1 && pingPong.x >= rightContact) {
          pingPong.x = rightContact;
          pingPong.dir = -1;
          pingPong.sofiaSwing = 10;
          AudioGBA?.playPing(false);
          adicionarParticula?.(rightContact, 236, -0.5, -0.5, 'texto', '#FACC15', 'PING!', 20);
          if (Math.random() < 0.25) pingPong.scoreSofia = (pingPong.scoreSofia + 1) % 10;
        } else if (pingPong.dir === -1 && pingPong.x <= leftContact) {
          pingPong.x = leftContact;
          pingPong.dir = 1;
          pingPong.alexSwing = 10;
          AudioGBA?.playPing(true);
          adicionarParticula?.(leftContact, 236, 0.5, -0.5, 'texto', '#38BDF8', 'PONG!', 20);
          if (Math.random() < 0.25) pingPong.scoreAlex = (pingPong.scoreAlex + 1) % 10;
        }

        if (pingPong.alexSwing > 0) pingPong.alexSwing--;
        if (pingPong.sofiaSwing > 0) pingPong.sofiaSwing--;
      }

      const t = Math.max(0, Math.min(1, (pingPong.x - leftContact) / (rightContact - leftContact)));
      const ballY = 240 - Math.abs(Math.cos(t * Math.PI * 2)) * 18;

      if (atualizarLogica) {
        pingPong.trail.push({ x: pingPong.x, y: ballY });
        if (pingPong.trail.length > 6) pingPong.trail.shift();
      }

      pingPong.trail.forEach((pt, idx) => {
        ctx.fillStyle = `rgba(251, 146, 60, ${(idx + 1) / 9})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.arc(pingPong.x, ballY, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      pingPong.trail = [];
      pingPong.alexSwing = 0;
      pingPong.sofiaSwing = 0;

      // Raquetes pousadas em repouso
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(px + 12, py + 13, 10, 10);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 12, py + 13, 10, 10);

      ctx.fillStyle = '#2563EB';
      ctx.fillRect(px + pw - 22, py + ph - 24, 10, 10);
      ctx.strokeRect(px + pw - 22, py + ph - 24, 10, 10);

      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.arc(netX + 10, py + ph / 2 - 6, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // --- FLIPERAMA GRUPPE ARCADE 1P/2P EM ARTE-FINAL HQ ---
    desenharFliperamaHQ(ctx, globalTick, infoFliperama, fliperamaPos, fliperamaState, AudioGBA, adicionarParticula, { atualizarLogica });

    ctx.restore();
  }

  function desenharFliperamaHQ(ctx, globalTick, info, fliperamaPos, fliperamaState, AudioGBA, adicionarParticula, opcoes = {}) {
    const atualizarLogica = opcoes?.atualizarLogica !== false;
    const fx = fliperamaPos.x;
    const fy = fliperamaPos.y;
    const fw = fliperamaPos.w;
    const fh = fliperamaPos.h;
    const jogando = info.prontos && info.jogadores.length > 0;
    const modo2P = info.modo === '2p' && info.jogadores.length === 2;

    ctx.save();
    // Sombra dura Spot Black
    ctx.fillStyle = INK;
    ctx.fillRect(fx + 4, fy + 6, fw, fh);

    // Gabinete roxo/azul com faixas laranja/ciano e hachura lateral
    ctx.fillStyle = '#312E81';
    ctx.fillRect(fx, fy, fw, fh);
    if (PATTERNS.hatch45) {
      ctx.fillStyle = PATTERNS.hatch45;
      ctx.fillRect(fx + fw - 22, fy, 22, fh);
    }
    ctx.fillStyle = '#EA580C';
    ctx.fillRect(fx + 1, fy + 2, 4, fh - 4);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(fx + fw - 5, fy + 2, 4, fh - 4);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(fx, fy, fw, fh);

    // Marquee iluminado "GRUPPE ARCADE"
    const pulseMarquee = jogando ? (Math.floor(globalTick / 12) % 2 === 0) : false;
    ctx.fillStyle = pulseMarquee ? '#F97316' : '#FACC15';
    ctx.fillRect(fx + 5, fy + 2, fw - 10, 9);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(fx + 5, fy + 2, fw - 10, 9);
    ctx.fillStyle = INK;
    ctx.font = '900 6.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('GRUPPE ARCADE', fx + fw / 2, fy + 9);

    // Tela CRT com Gameplay ativo (Naves 1P/2P + Lasers + Inimigos)
    const sx = fx + 8;
    const sy = fy + 12;
    const sw = fw - 16;
    const sh = 18;
    ctx.fillStyle = '#090D16';
    ctx.fillRect(sx, sy, sw, sh);
    ctx.strokeStyle = jogando ? '#38BDF8' : '#64748B';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(sx, sy, sw, sh);

    if (jogando) {
      if (atualizarLogica) {
        fliperamaState.scoreAtual = (fliperamaState.scoreAtual + (modo2P ? 7 : 4)) % 99900;
      }
      const ship1X = sx + 8 + Math.round((Math.sin(globalTick * 0.14) + 1) * (modo2P ? 10 : 22));
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(ship1X, sy + 13, 6, 3);
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(ship1X + 2, sy + 10 - (globalTick % 9), 2, 3);

      if (modo2P) {
        const ship2X = sx + 34 + Math.round((Math.cos(globalTick * 0.16) + 1) * 10);
        ctx.fillStyle = '#FB923C';
        ctx.fillRect(ship2X, sy + 13, 6, 3);
        ctx.fillStyle = '#4ADE80';
        ctx.fillRect(ship2X + 2, sy + 10 - ((globalTick + 4) % 9), 2, 3);
      }

      const enemyColors = ['#EF4444', '#A855F7', '#22C55E', '#F59E0B'];
      for (let e = 0; e < 5; e++) {
        const ex = sx + 6 + e * 11 + Math.round(Math.sin(globalTick * 0.08 + e) * 2);
        const ey = sy + 2 + ((Math.floor(globalTick / 20) + e) % 3) * 2;
        ctx.fillStyle = enemyColors[e % enemyColors.length];
        ctx.fillRect(ex, ey, 5, 3);
      }

      if (atualizarLogica && globalTick % 42 === 0 && typeof adicionarParticula === 'function') {
        const textos = modo2P ? ['🕹️', 'COMBO!', '2P CO-OP!', '1UP!'] : ['🕹️', 'HIGH SCORE!', '1UP!', 'COMBO!'];
        const txt = textos[Math.floor(Math.random() * textos.length)];
        adicionarParticula(fx + fw / 2 + (Math.random() * 34 - 17), fy + 4, 0, -0.6, 'texto', modo2P ? '#FB923C' : '#38BDF8', txt, 46);
      }
      if (atualizarLogica && globalTick % 120 === 0) {
        AudioGBA?.playArcadeBlip(modo2P);
      }
    } else if (Math.floor(globalTick / 28) % 2 === 0) {
      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 6px "JetBrains Mono", monospace';
      ctx.fillText('1P / 2P READY', fx + fw / 2, sy + 12);
    }

    // Deck de Controle Duplo com Joysticks animados
    const deckY = fy + 31;
    ctx.fillStyle = '#475569';
    ctx.fillRect(fx + 4, deckY, fw - 8, 11);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(fx + 4, deckY, fw - 8, 11);

    const stick1Dx = jogando ? Math.round(Math.sin(globalTick * 0.45) * 1.5) : 0;
    const stick2Dx = modo2P ? Math.round(Math.cos(globalTick * 0.48) * 1.5) : 0;
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(fx + 14 + stick1Dx, deckY + 2, 4, 4);
    ctx.fillStyle = '#FB923C';
    ctx.fillRect(fx + 46 + stick2Dx, deckY + 2, 4, 4);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  // ── 8. DORMITÓRIO SILENCIOSO COM 6 CAMAS E MICRO-ACESSÓRIOS EM HQ ──────────
  function desenharDormitorioHQ(ctx, camasDormitorio, desenharMicroAcessorioCriadoMudo) {
    ensurePatterns();
    ctx.save();

    // Quadro de regras de descanso
    drawCaptionHQ(ctx, 1648, 120, 102, 58, 'HORAS DE SONO', '22h-06h · Mín. 6h', '#475569');
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 7px "JetBrains Mono", monospace';
    ctx.fillText('• Silêncio 22h-06h', 1656, 156);
    ctx.fillText('• Acorda ao agir', 1656, 168);

    desenharPlantaHQ(ctx, 1714, 206);
    desenharPlantaHQ(ctx, 1714, 692);

    for (const cama of Object.values(camasDormitorio)) {
      const { x, y, w, h } = cama;

      // Sombra dura Spot Black da cama
      ctx.fillStyle = INK;
      ctx.fillRect(x + 4, y + 6, w, h);

      // Estrutura de madeira e cabeceira
      ctx.fillStyle = '#78350F';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = cama.cor;
      ctx.fillRect(x + 5, y + 4, w - 10, 8);

      // Lençol e Travesseiro com dobras em nanquim
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(x + 4, y + 16, w - 8, 22);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(x + 11, y + 19, w - 22, 14, 4);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Cobertor na cor do agente com hachura de volume lateral
      ctx.fillStyle = cama.cor;
      ctx.fillRect(x + 4, y + 36, w - 8, h - 42);
      if (PATTERNS.hatch45) {
        ctx.fillStyle = PATTERNS.hatch45;
        ctx.fillRect(x + w - 20, y + 36, 16, h - 42);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.fillRect(x + 4, y + 36, w - 8, 6);

      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.strokeRect(x, y, w, h);

      // Plaqueta de nome no pé da cama
      ctx.fillStyle = INK;
      ctx.fillRect(x + 8, y + h - 14, w - 16, 12);
      ctx.fillStyle = '#FEF08A';
      ctx.font = '900 7.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(cama.nomeCurto.toUpperCase(), x + w / 2, y + h - 5.5);
      ctx.textAlign = 'left';

      // Criado-mudo + Abajur + Micro-Acessório exclusivo da persona
      const cmX = cama.criadoX;
      const cmY = cama.criadoY;
      const cmW = cama.criadoW;
      const cmH = cama.criadoH;
      ctx.fillStyle = INK;
      ctx.fillRect(cmX + 3, cmY + 3, cmW, cmH);
      ctx.fillStyle = '#B45309';
      ctx.fillRect(cmX, cmY, cmW, cmH);
      ctx.fillStyle = '#92400E';
      ctx.fillRect(cmX + 3, cmY + 24, cmW - 6, 9);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.strokeRect(cmX, cmY, cmW, cmH);

      // Abajur
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(cmX + 17, cmY - 2, 10, 7);
      ctx.strokeRect(cmX + 17, cmY - 2, 10, 7);

      if (typeof desenharMicroAcessorioCriadoMudo === 'function') {
        desenharMicroAcessorioCriadoMudo(cmX + 2, cmY + 6, cama.acessorio);
      }
    }

    ctx.restore();
  }

  // ── 9. PR CLASH ARENA (RINGUE 2.5D, ONOMATOPEIAS HQ & HUD COMIC VERSUS) ────
  function desenharRingueBoxeBaseHQ(ctx) {
    ensurePatterns();
    const rx = 730;
    const ry = 468;
    const rw = 410;
    const rh = 264;

    ctx.save();
    // Escada metálica lateral
    ctx.fillStyle = '#64748B';
    ctx.fillRect(rx - 14, ry + rh - 48, 14, 26);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(rx - 14, ry + rh - 48, 14, 26);

    // Sombra dura Spot Black da Arena
    ctx.fillStyle = INK;
    ctx.fillRect(rx + 6, ry + 10, rw, rh);

    // Saia plissada azul marinho com friso amarelo
    ctx.fillStyle = '#1E3A8A';
    ctx.fillRect(rx, ry + rh - 12, rw, 16);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(rx, ry + rh - 12, rw, 3);

    // Lona do Ringue com hachura periférica e emblema Diamante
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(rx, ry, rw, rh - 10);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(rx + 14, ry + 14, rw - 28, rh - 38);
    if (PATTERNS.hatch45) {
      ctx.fillStyle = PATTERNS.hatch45;
      ctx.fillRect(rx + 14, ry + rh - 48, rw - 28, 24);
    }

    ctx.strokeStyle = '#E11D48';
    ctx.lineWidth = 3;
    ctx.strokeRect(rx + 20, ry + 20, rw - 40, rh - 50);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.strokeRect(rx, ry, rw, rh - 10);

    desenharDiamanteGruppeNoPisoHQ(ctx, rx + rw / 2, ry + (rh - 10) / 2 + 12, 40, 0.28);

    // Cordas Traseiras e Laterais com contorno em nanquim
    const cordasCores = ['#0047BB', '#FACC15', '#DC2626'];
    for (let c = 0; c < 3; c++) {
      const off = 8 + c * 4;
      ctx.strokeStyle = cordasCores[c];
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(rx + off, ry + rh - 16 - off);
      ctx.lineTo(rx + off, ry + off);
      ctx.lineTo(rx + rw - off, ry + off);
      ctx.lineTo(rx + rw - off, ry + rh - 16 - off);
      ctx.stroke();
    }

    // Postes Superiores Acolchoados
    [[rx, ry, '#2563EB'], [rx + rw - 18, ry, '#DC2626']].forEach(([px, py, cor]) => {
      ctx.fillStyle = cor;
      ctx.fillRect(px, py, 18, 22);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(px, py, 18, 22);
    });

    ctx.restore();
  }

  function desenharHudComicVersus(ctx, x, y, nome, hp, maxHp, corBarra) {
    const w = 152;
    const h = 38;
    ctx.save();
    ctx.fillStyle = INK;
    ctx.fillRect(x + 3, y + 3, w, h);
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(x, y, w, h);

    ctx.fillStyle = INK;
    ctx.font = '900 9.5px "Inter", "Arial Black", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(nome, x + 7, y + 13);
    ctx.textAlign = 'right';
    ctx.fillText(`HP ${hp}%`, x + w - 7, y + 13);

    // Trilho da barra de energia em nanquim
    ctx.fillStyle = INK;
    ctx.fillRect(x + 7, y + 19, w - 14, 12);
    const pct = Math.max(0, Math.min(1, hp / maxHp));
    ctx.fillStyle = pct > 0.5 ? corBarra : (pct > 0.25 ? '#F59E0B' : '#DC2626');
    ctx.fillRect(x + 9, y + 21, Math.round((w - 18) * pct), 8);
    ctx.restore();
  }

  function desenharRingueBoxeFrenteEHUDBatalhaHQ(
    ctx,
    globalTick,
    emLuta,
    isSparAmistoso,
    duplaRingue,
    agentesRender,
    estadoAtual,
    batalhaGBA,
    AudioGBA,
    adicionarParticula,
    opcoes = {}
  ) {
    const atualizarLogica = opcoes?.atualizarLogica !== false;
    const rx = 730;
    const ry = 468;
    const rw = 410;
    const rh = 264;

    ctx.save();
    // Cordas Frontais sobrepostas aos lutadores (profundidade 2.5D)
    const cordasCores = ['#0047BB', '#FACC15', '#DC2626'];
    for (let c = 0; c < 3; c++) {
      const off = 8 + c * 4;
      ctx.strokeStyle = cordasCores[c];
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(rx + off, ry + rh - 18 - c * 4);
      ctx.lineTo(rx + rw - off, ry + rh - 18 - c * 4);
      ctx.stroke();
    }

    // Postes Inferiores + Gongo Dourado
    [[rx, ry + rh - 32, '#DC2626'], [rx + rw - 18, ry + rh - 32, '#2563EB']].forEach(([px, py, cor]) => {
      ctx.fillStyle = cor;
      ctx.fillRect(px, py, 18, 22);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(px, py, 18, 22);
    });

    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(rx + rw + 6, ry + rh - 20, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    const [lutador1, lutador2] = duplaRingue || ['AGT-001', 'AGT-002'];
    const nomeLutador1 = (agentesRender[lutador1]?.nome || 'ALEX').toUpperCase();
    const nomeLutador2 = (agentesRender[lutador2]?.nome || 'SOFIA').toUpperCase();

    if (!emLuta) {
      const labelRingue = isSparAmistoso
        ? '🥊 CONVITE DE SPAR · INDO PARA O RINGUE...'
        : '🥊 PR CLASH ARENA · LIVRE';
      drawCaptionHQ(ctx, rx + rw / 2 - 115, ry + 22, 230, 20, labelRingue, null, '#E11D48');
      ctx.restore();
      return;
    }

    // Speed Lines de Combate ao redor do centro da Arena
    drawSpeedLinesHQ(ctx, rx + rw / 2, ry + rh / 2, 48, 165, 28, 'rgba(225, 29, 72, 0.28)', globalTick);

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
      batalhaGBA.tick++;
      if (batalhaGBA.flashAlex > 0) batalhaGBA.flashAlex--;
      if (batalhaGBA.flashSofia > 0) batalhaGBA.flashSofia--;

      if (batalhaGBA.tick % 95 === 0) {
        const vezPrimeiro = Math.floor(batalhaGBA.tick / 95) % 2 === 0;
        batalhaGBA.attacker = vezPrimeiro ? lutador1 : lutador2;
        batalhaGBA.msgIndex = (batalhaGBA.msgIndex + 1) % listaMensagens.length;
        AudioGBA?.playHit();

        if (vezPrimeiro) {
          batalhaGBA.flashSofia = 14;
          batalhaGBA.hpSofia = batalhaGBA.hpSofia <= 28 ? 99 : batalhaGBA.hpSofia - 18;
          adicionarParticula?.(995, 565, 0, -0.7, 'texto', '#DC2626', '💥 POW!!', 32);
        } else {
          batalhaGBA.flashAlex = 14;
          batalhaGBA.hpAlex = batalhaGBA.hpAlex <= 28 ? 99 : batalhaGBA.hpAlex - 16;
          adicionarParticula?.(875, 565, 0, -0.7, 'texto', '#2563EB', '⚡ CRASH!!', 32);
        }
      }
    }

    // HUD Comic Versus no topo do Ringue
    desenharHudComicVersus(ctx, rx + 22, ry + 18, nomeLutador1, batalhaGBA.hpAlex, 99, '#2563EB');
    desenharHudComicVersus(ctx, rx + rw - 174, ry + 18, nomeLutador2, batalhaGBA.hpSofia, 99, '#10B981');

    // Onomatopeia central durante golpe ativo
    if ((batalhaGBA.tick % 95) < 22) {
      const sfx = batalhaGBA.attacker === lutador1 ? '💥 PR SMASH!!' : '🛡️ LINT COUNTER!!';
      ctx.save();
      ctx.translate(rx + rw / 2, ry + 78);
      ctx.rotate(-0.07);
      ctx.fillStyle = INK;
      ctx.fillRect(-56, -11, 116, 22);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-58, -13, 116, 22);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(-58, -13, 116, 22);
      ctx.fillStyle = '#DC2626';
      ctx.font = '900 italic 10px "Inter", "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(sfx, 0, 2);
      ctx.restore();
    }

    // Caixa Narrativa Inferior de Combate HQ
    const bx = rx + 24;
    const by = ry + rh - 58;
    const bw = rw - 48;
    const bh = 34;

    ctx.fillStyle = INK;
    ctx.fillRect(bx + 4, by + 4, bw, bh);
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(bx, by, bw, bh);

    const msg = listaMensagens[batalhaGBA.msgIndex % listaMensagens.length];
    const chars = Math.min(msg.length, Math.floor((batalhaGBA.tick % 95) * 0.85));
    ctx.fillStyle = INK;
    ctx.font = '900 9.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(msg.slice(0, chars), bx + 12, by + 21);

    ctx.restore();
  }

  // ── 10. PERSONAGENS CARTOON DE ALTA FIDELIDADE (7 AGENTES EM 4 DIREÇÕES) ───
  const PERFIS_HQ = {
    'AGT-001': { // Alex Builder (Masculino)
      primaria: '#2563EB', sombra: '#1E3A8A', luz: '#60A5FA',
      cabelo: '#3B2110', cabeloLuz: '#8A5636', pele: '#F5CBA7', peleSombra: '#D9955A',
      iris: '#0284C7', sapato: '#DC2626', tipo: 'alex', feminino: false
    },
    'AGT-002': { // Sofia Auditore (Feminino)
      primaria: '#10B981', sombra: '#065F46', luz: '#6EE7B7',
      cabelo: '#7C2D12', cabeloLuz: '#F59E0B', pele: '#FFE4C4', peleSombra: '#E0A978',
      iris: '#059669', sapato: '#1E293B', batom: '#E11D48', brinco: '#FACC15',
      tipo: 'sofia', feminino: true
    },
    'AGT-003': { // Helena Spec (Feminino)
      primaria: '#7C3AED', sombra: '#4C1D95', luz: '#C084FC',
      cabelo: '#1F1612', cabeloLuz: '#7C3AED', pele: '#FDE2C8', peleSombra: '#D99B66',
      iris: '#8B5CF6', sapato: '#2E1065', batom: '#BE185D', brinco: '#F8FAFC',
      tipo: 'helena', feminino: true
    },
    'AGT-004': { // Marcus Arch (Masculino)
      primaria: '#D97706', sombra: '#78350F', luz: '#FBBF24',
      cabelo: '#451A03', cabeloLuz: '#B45309', pele: '#F3C39A', peleSombra: '#C68642',
      iris: '#B45309', sapato: '#451A03', tipo: 'marcus', feminino: false
    },
    'AGT-005': { // Maya Design (Feminino)
      primaria: '#DB2777', sombra: '#831843', luz: '#F472B6',
      cabelo: '#18181B', cabeloLuz: '#F472B6', pele: '#FFE4E6', peleSombra: '#E5A9B4',
      iris: '#EC4899', sapato: '#F43F5E', batom: '#F43F5E', brinco: '#38BDF8',
      tipo: 'maya', feminino: true
    },
    'AGT-006': { // Nora Nexus (Feminino)
      primaria: '#0891B2', sombra: '#164E63', luz: '#67E8F9',
      cabelo: '#0F172A', cabeloLuz: '#22D3EE', pele: '#FDE2C8', peleSombra: '#D99B66',
      iris: '#06B6D4', sapato: '#0E7490', batom: '#E11D48', brinco: '#22D3EE',
      tipo: 'nora', feminino: true
    },
    'AGT-007': { // Dante Scout (Masculino)
      primaria: '#EA580C', sombra: '#9A3412', luz: '#FB923C',
      cabelo: '#271912', cabeloLuz: '#FB923C', pele: '#F3C39A', peleSombra: '#C68642',
      iris: '#EA580C', sapato: '#451A03', tipo: 'dante', feminino: false
    }
  };

  const CACHE_SPRITE_HQ = {};

  function obterSpriteAgenteHQ(id, dir, walkFrame, blink) {
    const key = `${id}_${dir}_${walkFrame}_${blink ? 1 : 0}`;
    if (CACHE_SPRITE_HQ[key]) return CACHE_SPRITE_HQ[key];

    ensurePatterns();
    const off = document.createElement('canvas');
    off.width = 96;
    off.height = 132;
    const c = off.getContext('2d');
    const p = PERFIS_HQ[id] || PERFIS_HQ['AGT-001'];
    const isFem = Boolean(p.feminino);

    // Centro horizontal 48, base dos pés ~120
    c.save();
    c.translate(48, 72);

    const stepL = walkFrame === 1 ? -4 : (walkFrame === 2 ? 3 : 0);
    const stepR = walkFrame === 2 ? -4 : (walkFrame === 1 ? 3 : 0);
    const headBob = walkFrame !== 0 ? 1.8 : 0;

    // 1. PERNAS ANATÔMICAS E CALÇADOS (Silhueta mais esguia e elegante para as personagens femininas)
    if (isFem) {
      // Pernas femininas afiladas nos tornozelos
      c.fillStyle = '#1E293B';
      c.beginPath();
      c.moveTo(-11, 11);
      c.lineTo(-2, 11);
      c.lineTo(-3.5, 38 + stepL);
      c.lineTo(-10.5, 38 + stepL);
      c.closePath();
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 3;
      c.stroke();

      c.fillStyle = '#0F172A';
      c.beginPath();
      c.moveTo(2, 11);
      c.lineTo(11, 11);
      c.lineTo(10.5, 38 + stepR);
      c.lineTo(3.5, 38 + stepR);
      c.closePath();
      c.fill();
      c.stroke();

      // Botas executivas / Scarpins com detalhe dourado/colorido
      c.fillStyle = p.sapato;
      c.beginPath();
      c.roundRect(-13, 35 + stepL, 11, 9, 4);
      c.roundRect(2, 35 + stepR, 11, 9, 4);
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 2.6;
      c.stroke();
      c.fillStyle = p.luz;
      c.fillRect(-11, 37 + stepL, 7, 2);
      c.fillRect(4, 37 + stepR, 7, 2);
    } else {
      // Pernas masculinas retas com botas/tênis largos
      c.fillStyle = '#1E293B';
      c.beginPath();
      c.moveTo(-13, 12);
      c.lineTo(-2, 12);
      c.lineTo(-3, 38 + stepL);
      c.lineTo(-14, 38 + stepL);
      c.closePath();
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 3.2;
      c.stroke();

      c.fillStyle = '#0F172A';
      c.beginPath();
      c.moveTo(2, 12);
      c.lineTo(13, 12);
      c.lineTo(14, 38 + stepR);
      c.lineTo(3, 38 + stepR);
      c.closePath();
      c.fill();
      c.stroke();

      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-11, 24 + stepL * 0.5);
      c.lineTo(-5, 25 + stepL * 0.5);
      c.moveTo(5, 24 + stepR * 0.5);
      c.lineTo(11, 25 + stepR * 0.5);
      c.stroke();

      c.fillStyle = p.sapato;
      c.beginPath();
      c.roundRect(-16, 36 + stepL, 14, 8, 3);
      c.roundRect(2, 36 + stepR, 14, 8, 3);
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 2.8;
      c.stroke();
      c.fillStyle = '#F8FAFC';
      c.fillRect(-15, 41 + stepL, 12, 2.5);
      c.fillRect(3, 41 + stepR, 12, 2.5);
    }

    // 2. TORSO ESTRUTURADO (Silhueta Acinturada Hourglass Feminina vs Ombros Largos Masculinos)
    const ty = -20 + headBob;
    const desenharCaminhoTorso = () => {
      c.beginPath();
      if (isFem) {
        // Blazer feminino acinturado com curva suave de cintura e quadril
        c.moveTo(-16, ty);
        c.lineTo(16, ty);
        c.quadraticCurveTo(11, ty + 17, 15, 14);
        c.lineTo(-15, 14);
        c.quadraticCurveTo(-11, ty + 17, -16, ty);
      } else {
        c.moveTo(-20, ty);
        c.lineTo(20, ty);
        c.lineTo(15, 14);
        c.lineTo(-15, 14);
      }
      c.closePath();
    };

    c.fillStyle = p.primaria;
    desenharCaminhoTorso();
    c.fill();

    // Sombra dura Spot Black no lado direito do torso
    c.fillStyle = p.sombra;
    c.beginPath();
    if (isFem) {
      c.moveTo(4, ty);
      c.lineTo(16, ty);
      c.quadraticCurveTo(11, ty + 17, 15, 14);
      c.lineTo(2, 14);
    } else {
      c.moveTo(5, ty);
      c.lineTo(20, ty);
      c.lineTo(15, 14);
      c.lineTo(2, 14);
    }
    c.closePath();
    c.fill();

    // Hachura sobre o lado sombreado da jaqueta/blazer
    if (PATTERNS.hatchCross) {
      c.save();
      desenharCaminhoTorso();
      c.clip();
      c.fillStyle = PATTERNS.hatchCross;
      c.fillRect(3, ty, 20, 36);
      c.restore();
    }

    // Rim Light (luz de recorte dramática na borda esquerda)
    c.strokeStyle = p.luz;
    c.lineWidth = 2.8;
    c.beginPath();
    c.moveTo(isFem ? -14.5 : -18, ty + 2);
    c.lineTo(-13, 12);
    c.stroke();

    if (dir === 'down') {
      if (isFem) {
        // Decote feminino elegante + colar/pingente + blazer acinturado
        c.fillStyle = p.pele;
        c.beginPath();
        c.moveTo(-5.5, ty);
        c.lineTo(5.5, ty);
        c.lineTo(0, ty + 7);
        c.closePath();
        c.fill();

        // Blusa interna clara sob o blazer feminino
        c.fillStyle = '#FFFFFF';
        c.beginPath();
        c.moveTo(-6, ty + 5);
        c.lineTo(0, ty + 7);
        c.lineTo(6, ty + 5);
        c.lineTo(3, ty + 17);
        c.lineTo(-3, ty + 17);
        c.closePath();
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 1.8;
        c.stroke();

        // Colar / Pingente feminino delicado
        c.fillStyle = p.brinco || '#FACC15';
        c.beginPath();
        c.arc(0, ty + 4.5, 2, 0, Math.PI * 2);
        c.fill();

        // Crachá executivo feminino
        c.fillStyle = '#FEF08A';
        c.fillRect(-11, ty + 13, 7, 9);
        c.strokeStyle = INK;
        c.lineWidth = 1.6;
        c.strokeRect(-11, ty + 13, 7, 9);
      } else {
        // Camisa interna branca + Lapelas + Crachá Corporativo masculino
        c.fillStyle = '#FFFFFF';
        c.beginPath();
        c.moveTo(-7, ty);
        c.lineTo(7, ty);
        c.lineTo(0, -1);
        c.closePath();
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 2.2;
        c.stroke();

        if (p.tipo === 'dante') {
          c.fillStyle = '#451A03';
          c.beginPath();
          c.moveTo(-16, ty + 2);
          c.lineTo(-10, ty + 2);
          c.lineTo(12, 12);
          c.lineTo(6, 12);
          c.closePath();
          c.fill();
          c.stroke();
        }

        c.fillStyle = '#FEF08A';
        c.fillRect(-12, -2, 8, 10);
        c.strokeStyle = INK;
        c.lineWidth = 1.8;
        c.strokeRect(-12, -2, 8, 10);
        c.fillStyle = p.primaria;
        c.fillRect(-11, -1, 6, 3);
      }
    } else if (dir === 'up') {
      c.strokeStyle = INK;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(0, ty + 2);
      c.lineTo(0, 13);
      c.stroke();
      if (p.tipo === 'dante') {
        c.fillStyle = '#78350F';
        c.beginPath();
        c.roundRect(-12, ty + 3, 24, 22, 4);
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 2.8;
        c.stroke();
        c.fillStyle = '#FACC15';
        c.fillRect(-5, ty + 14, 10, 4);
      }
    }

    // Contorno pesado do torso
    c.strokeStyle = INK;
    c.lineWidth = 3.2;
    desenharCaminhoTorso();
    c.stroke();

    // 3. BRAÇOS ARTICULADOS E MÃOS (Mais delicados nas personagens femininas)
    const armSwingL = walkFrame === 1 ? 5 : (walkFrame === 2 ? -4 : 0);
    const armSwingR = walkFrame === 2 ? 5 : (walkFrame === 1 ? -4 : 0);
    const armW = isFem ? 6.5 : 8;
    const armLeftX = isFem ? -22 : -26;
    const armRightX = isFem ? 15.5 : 18;

    c.fillStyle = p.primaria;
    c.beginPath();
    c.roundRect(armLeftX, ty + 1 + armSwingL * 0.4, armW, 21, 3.5);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2.8;
    c.stroke();
    c.fillStyle = p.pele;
    c.beginPath();
    c.arc(armLeftX + armW / 2, ty + 23 + armSwingL * 0.5, isFem ? 3.8 : 4.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.fillStyle = p.sombra;
    c.beginPath();
    c.roundRect(armRightX, ty + 1 + armSwingR * 0.4, armW, 21, 3.5);
    c.fill();
    c.stroke();
    c.fillStyle = p.pele;
    c.beginPath();
    c.arc(armRightX + armW / 2, ty + 23 + armSwingR * 0.5, isFem ? 3.8 : 4.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // 4. PESCOÇO COM SOMBRA PROJETADA DO QUEIXO
    const hy = -54 + headBob;
    const neckW = isFem ? 9 : 12;
    c.fillStyle = p.pele;
    c.fillRect(-neckW / 2, ty - 7, neckW, 8);
    c.fillStyle = INK;
    c.beginPath();
    c.moveTo(-neckW / 2, ty - 6);
    c.lineTo(neckW / 2, ty - 6);
    c.lineTo(2, ty - 1);
    c.closePath();
    c.fill();

    // 5. CABEÇA E PENTEADOS DISTINTIVOS (FEMININO SUAVE VS MASCULINO ANGULAR)
    // Camada traseira de cabelos longos/médios femininos (visível atrás do rosto e ombros)
    if (dir !== 'up') {
      if (p.tipo === 'sofia') {
        // Cabelo ruivo longo ondulado caindo além dos ombros
        c.fillStyle = p.cabelo;
        c.beginPath();
        c.moveTo(-22, hy + 8);
        c.quadraticCurveTo(-28, hy + 28, -22, hy + 46);
        c.lineTo(22, hy + 46);
        c.quadraticCurveTo(28, hy + 28, 22, hy + 8);
        c.closePath();
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 3;
        c.stroke();
      } else if (p.tipo === 'nora') {
        // Cabelo longo liso executivo azul-noite com pontas ciano caindo nos ombros
        c.fillStyle = p.cabelo;
        c.beginPath();
        c.roundRect(-21, hy + 10, 42, 35, 9);
        c.fill();
        c.fillStyle = p.cabeloLuz;
        c.fillRect(-19, hy + 36, 8, 7);
        c.fillRect(11, hy + 36, 8, 7);
        c.strokeStyle = INK;
        c.lineWidth = 3;
        c.stroke();
      } else if (p.tipo === 'helena') {
        // Corte Bob Chanel elegante envolvendo o queixo com pontas voltadas para dentro
        c.fillStyle = p.cabelo;
        c.beginPath();
        c.moveTo(-20, hy + 6);
        c.quadraticCurveTo(-25, hy + 24, -15, hy + 38);
        c.lineTo(15, hy + 38);
        c.quadraticCurveTo(25, hy + 24, 20, hy + 6);
        c.closePath();
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 3;
        c.stroke();
      } else if (p.tipo === 'maya') {
        // Coque Alto (Space Bun / Top Bun) + mechas laterais estilizadas da Maya Design
        c.fillStyle = p.cabelo;
        c.beginPath();
        c.arc(0, hy - 9, 9.5, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = p.cabeloLuz;
        c.beginPath();
        c.arc(-3, hy - 11, 3.5, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 3;
        c.stroke();
        // Fita magenta na base do coque
        c.fillStyle = '#DB2777';
        c.fillRect(-7, hy - 3, 14, 3.5);
        c.strokeRect(-7, hy - 3, 14, 3.5);
      }
    }

    // Contorno facial: Oval suave e delicado para as mulheres vs Maxilar quadrado para os homens
    const desenharCaminhoRosto = () => {
      c.beginPath();
      if (isFem) {
        c.moveTo(-15.5, hy + 7);
        c.lineTo(15.5, hy + 7);
        c.quadraticCurveTo(16.5, hy + 24, 9, hy + 32);
        c.quadraticCurveTo(0, hy + 36.5, -9, hy + 32);
        c.quadraticCurveTo(-16.5, hy + 24, -15.5, hy + 7);
      } else {
        c.moveTo(-17, hy + 6);
        c.lineTo(17, hy + 6);
        c.lineTo(17, hy + 23);
        c.lineTo(10, hy + 33);
        c.lineTo(0, hy + 35);
        c.lineTo(-10, hy + 33);
        c.lineTo(-17, hy + 23);
      }
      c.closePath();
    };

    c.fillStyle = p.pele;
    desenharCaminhoRosto();
    c.fill();

    // Sombreamento facial lateral suave
    c.fillStyle = p.peleSombra;
    c.beginPath();
    if (isFem) {
      c.moveTo(7, hy + 7);
      c.lineTo(15.5, hy + 7);
      c.quadraticCurveTo(16.5, hy + 24, 9, hy + 32);
      c.quadraticCurveTo(4, hy + 34.5, 4, hy + 34);
    } else {
      c.moveTo(6, hy + 6);
      c.lineTo(17, hy + 6);
      c.lineTo(17, hy + 23);
      c.lineTo(10, hy + 33);
      c.lineTo(4, hy + 34);
    }
    c.closePath();
    c.fill();

    c.strokeStyle = INK;
    c.lineWidth = isFem ? 3 : 3.4;
    desenharCaminhoRosto();
    c.stroke();

    if (dir === 'up') {
      // Costas da cabeça (Penteados vistos de trás: Cabelo longo de Sofia/Nora, Chanel de Helena, Coque de Maya)
      if (p.tipo === 'sofia') {
        c.fillStyle = p.cabelo;
        c.beginPath();
        c.roundRect(-21, hy - 2, 42, 48, 12);
        c.fill();
        c.fillStyle = p.cabeloLuz;
        c.fillRect(-12, hy + 8, 24, 5);
        c.strokeStyle = INK;
        c.lineWidth = 3.2;
        c.stroke();
        c.fillStyle = '#FACC15';
        c.fillRect(-15, hy + 3, 30, 3.5);
      } else if (p.tipo === 'nora') {
        c.fillStyle = p.cabelo;
        c.beginPath();
        c.roundRect(-20, hy - 2, 40, 44, 10);
        c.fill();
        c.fillStyle = p.cabeloLuz;
        c.fillRect(-14, hy + 32, 28, 6);
        c.strokeStyle = INK;
        c.lineWidth = 3.2;
        c.stroke();
      } else if (p.tipo === 'helena') {
        c.fillStyle = p.cabelo;
        c.beginPath();
        c.roundRect(-20, hy - 2, 40, 38, 12);
        c.fill();
        c.fillStyle = p.cabeloLuz;
        c.fillRect(-11, hy + 9, 22, 4);
        c.strokeStyle = INK;
        c.lineWidth = 3.2;
        c.stroke();
      } else if (p.tipo === 'maya') {
        // Coque alto visto por trás + nuca
        c.fillStyle = p.cabelo;
        c.beginPath();
        c.roundRect(-18, hy, 36, 31, 10);
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 3;
        c.stroke();
        c.beginPath();
        c.arc(0, hy - 8, 9.5, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = p.cabeloLuz;
        c.fillRect(-12, hy + 18, 24, 5);
      } else {
        c.fillStyle = p.cabelo;
        c.beginPath();
        c.roundRect(-19, hy - 2, 38, 36, 10);
        c.fill();
        c.fillStyle = p.cabeloLuz;
        c.beginPath();
        c.moveTo(-11, hy + 8);
        c.lineTo(4, hy + 6);
        c.lineTo(8, hy + 13);
        c.lineTo(-7, hy + 14);
        c.closePath();
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 3.2;
        c.strokeRect(-18, hy, 36, 33);
      }
    } else {
      const lookX = dir === 'right' ? 4 : (dir === 'left' ? -4 : 0);

      // Brincos femininos delicados nas laterais do rosto
      if (isFem) {
        c.fillStyle = p.brinco || '#FACC15';
        c.beginPath();
        c.arc(-16.5, hy + 23, 2.5, 0, Math.PI * 2);
        c.arc(16.5, hy + 23, 2.5, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 1.4;
        c.stroke();
      }

      // Olhos expressivos de Graphic Novel (Com cílios curvados e brilho duplo para as mulheres)
      if (blink) {
        c.strokeStyle = INK;
        c.lineWidth = 2.8;
        c.beginPath();
        c.moveTo(-11 + lookX, hy + 20);
        c.lineTo(-4 + lookX, hy + 20);
        c.moveTo(4 + lookX, hy + 20);
        c.lineTo(11 + lookX, hy + 20);
        if (isFem) {
          // Cílios externos mesmo com os olhos fechados
          c.moveTo(-11 + lookX, hy + 20);
          c.lineTo(-13.5 + lookX, hy + 18);
          c.moveTo(11 + lookX, hy + 20);
          c.lineTo(13.5 + lookX, hy + 18);
        }
        c.stroke();
      } else if (isFem) {
        // Olhos femininos maiores, amendoados, com delineado superior e cílios laterais
        c.fillStyle = '#FFFFFF';
        c.beginPath();
        c.roundRect(-12.5 + lookX, hy + 16, 8.5, 7, 3);
        c.roundRect(4 + lookX, hy + 16, 8.5, 7, 3);
        c.fill();

        // Íris brilhante maior + Pupila + Catchlight duplo
        c.fillStyle = p.iris;
        c.beginPath();
        c.arc(-8 + lookX, hy + 19.5, 3.2, 0, Math.PI * 2);
        c.arc(8 + lookX, hy + 19.5, 3.2, 0, Math.PI * 2);
        c.fill();

        c.fillStyle = INK;
        c.beginPath();
        c.arc(-8 + lookX, hy + 19.5, 1.7, 0, Math.PI * 2);
        c.arc(8 + lookX, hy + 19.5, 1.7, 0, Math.PI * 2);
        c.fill();

        // Brilho especular duplo nos olhos femininos
        c.fillStyle = '#FFFFFF';
        c.beginPath();
        c.arc(-9.2 + lookX, hy + 18.2, 1.3, 0, Math.PI * 2);
        c.arc(6.8 + lookX, hy + 18.2, 1.3, 0, Math.PI * 2);
        c.arc(-6.8 + lookX, hy + 20.8, 0.7, 0, Math.PI * 2);
        c.arc(9.2 + lookX, hy + 20.8, 0.7, 0, Math.PI * 2);
        c.fill();

        // Delineado superior espesso + Asa de Cílios (Winged Eyelashes)
        c.strokeStyle = INK;
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(-13 + lookX, hy + 17);
        c.quadraticCurveTo(-8 + lookX, hy + 14.8, -3.5 + lookX, hy + 17);
        c.moveTo(-12.5 + lookX, hy + 16.8);
        c.lineTo(-15 + lookX, hy + 14.5);

        c.moveTo(3.5 + lookX, hy + 17);
        c.quadraticCurveTo(8 + lookX, hy + 14.8, 13 + lookX, hy + 17);
        c.moveTo(12.5 + lookX, hy + 16.8);
        c.lineTo(15 + lookX, hy + 14.5);
        c.stroke();

        // Sobrancelhas femininas arqueadas e finas
        c.lineWidth = 1.9;
        c.beginPath();
        c.moveTo(-13 + lookX, hy + 13.5);
        c.quadraticCurveTo(-8 + lookX, hy + 11.2, -3.5 + lookX, hy + 13.5);
        c.moveTo(3.5 + lookX, hy + 13.5);
        c.quadraticCurveTo(8 + lookX, hy + 11.2, 13 + lookX, hy + 13.5);
        c.stroke();

        // Rubor suave (Blush rosado nas maçãs do rosto)
        c.fillStyle = 'rgba(244, 63, 94, 0.28)';
        c.beginPath();
        c.ellipse(-10.5 + lookX, hy + 24.5, 3, 1.6, 0, 0, Math.PI * 2);
        c.ellipse(10.5 + lookX, hy + 24.5, 3, 1.6, 0, 0, Math.PI * 2);
        c.fill();

        // Nariz delicado + Lábios com Batom colorido e brilho labial
        c.strokeStyle = INK;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(lookX, hy + 21);
        c.lineTo(-1 + lookX, hy + 24);
        c.stroke();

        // Lábios desenhados com batom
        c.fillStyle = p.batom || '#E11D48';
        c.beginPath();
        c.moveTo(-4.5 + lookX, hy + 28.2);
        c.quadraticCurveTo(-2 + lookX, hy + 26.5, lookX, hy + 27.6);
        c.quadraticCurveTo(2 + lookX, hy + 26.5, 4.5 + lookX, hy + 28.2);
        c.quadraticCurveTo(lookX, hy + 31.8, -4.5 + lookX, hy + 28.2);
        c.closePath();
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 1.3;
        c.stroke();
      } else {
        // Olhos e traços masculinos (Alex, Marcus, Dante)
        c.fillStyle = '#FFFFFF';
        c.fillRect(-12 + lookX, hy + 17, 8, 6);
        c.fillRect(4 + lookX, hy + 17, 8, 6);
        c.fillStyle = p.iris;
        c.fillRect(-9 + lookX, hy + 17.5, 4.5, 5);
        c.fillRect(6.5 + lookX, hy + 17.5, 4.5, 5);
        c.fillStyle = INK;
        c.fillRect(-8 + lookX, hy + 18.5, 2.5, 3.5);
        c.fillRect(7.5 + lookX, hy + 18.5, 2.5, 3.5);
        c.fillStyle = '#FFFFFF';
        c.fillRect(-10 + lookX, hy + 17.5, 2, 2);
        c.fillRect(5.5 + lookX, hy + 17.5, 2, 2);

        c.strokeStyle = INK;
        c.lineWidth = 2.8;
        c.beginPath();
        c.moveTo(-13 + lookX, hy + 14.5);
        c.lineTo(-4 + lookX, hy + 15.5);
        c.moveTo(13 + lookX, hy + 14.5);
        c.lineTo(4 + lookX, hy + 15.5);
        c.stroke();

        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(lookX, hy + 19);
        c.lineTo(-2 + lookX, hy + 24.5);
        c.lineTo(1.5 + lookX, hy + 25);
        c.moveTo(-4 + lookX, hy + 28.5);
        c.quadraticCurveTo(lookX, hy + 30.5, 5 + lookX, hy + 27.5);
        c.stroke();
      }

      // Barba estilizada se for Marcus Arch
      if (p.tipo === 'marcus') {
        c.fillStyle = p.cabelo;
        c.beginPath();
        c.moveTo(-11, hy + 26);
        c.lineTo(-6, hy + 33);
        c.lineTo(0, hy + 35);
        c.lineTo(6, hy + 33);
        c.lineTo(11, hy + 26);
        c.lineTo(6, hy + 29);
        c.lineTo(-6, hy + 29);
        c.closePath();
        c.fill();
        c.stroke();
      }

      // 6. PENTEADOS FRONTAIS E MECHAS LATERAIS QUE EMOLDURAM O ROSTO
      if (p.tipo === 'sofia') {
        // Sofia: Cabelo ruivo volumoso repartido ao meio com duas longas mechas frontais caindo sobre o busto
        c.fillStyle = p.cabelo;
        c.beginPath();
        // Mecha longa frontal esquerda
        c.moveTo(-16, hy + 8);
        c.quadraticCurveTo(-22, hy + 24, -17, hy + 45);
        c.lineTo(-11, hy + 44);
        c.quadraticCurveTo(-14, hy + 26, -12, hy + 12);
        // Topo ondulado
        c.quadraticCurveTo(-6, hy + 5, 0, hy + 9);
        c.quadraticCurveTo(6, hy + 5, 12, hy + 12);
        // Mecha longa frontal direita
        c.quadraticCurveTo(14, hy + 26, 11, hy + 44);
        c.lineTo(17, hy + 45);
        c.quadraticCurveTo(22, hy + 24, 16, hy + 8);
        c.quadraticCurveTo(18, hy - 6, 0, hy - 7);
        c.quadraticCurveTo(-18, hy - 6, -16, hy + 8);
        c.closePath();
        c.fill();

        // Brilho dourado nas ondas do cabelo da Sofia
        c.fillStyle = p.cabeloLuz;
        c.fillRect(-13, hy + 1, 9, 3.5);
        c.fillRect(4, hy + 1, 9, 3.5);
        c.fillRect(-17, hy + 28, 3.5, 10);
        c.fillRect(13.5, hy + 28, 3.5, 10);

        c.strokeStyle = INK;
        c.lineWidth = 2.8;
        c.stroke();
      } else if (p.tipo === 'helena') {
        // Helena: Chanel executivo (Sleek Bob) com franja lateral diagonal elegante e mechas curvas até o queixo
        c.fillStyle = p.cabelo;
        c.beginPath();
        c.moveTo(-17, hy + 34);
        c.quadraticCurveTo(-21, hy + 16, -17, hy + 2);
        c.quadraticCurveTo(-8, hy - 8, 6, hy - 7);
        c.quadraticCurveTo(19, hy - 5, 18, hy + 12);
        c.quadraticCurveTo(20, hy + 24, 16, hy + 34);
        c.lineTo(11, hy + 32);
        c.quadraticCurveTo(14, hy + 20, 12, hy + 11);
        // Franja lateral swoop da Helena
        c.quadraticCurveTo(2, hy + 14, -12, hy + 9);
        c.quadraticCurveTo(-14, hy + 20, -11, hy + 32);
        c.closePath();
        c.fill();

        c.fillStyle = p.cabeloLuz;
        c.beginPath();
        c.moveTo(-9, hy + 1);
        c.lineTo(7, hy);
        c.lineTo(9, hy + 4.5);
        c.lineTo(-6, hy + 5);
        c.closePath();
        c.fill();

        c.strokeStyle = INK;
        c.lineWidth = 2.8;
        c.stroke();
      } else if (p.tipo === 'maya') {
        // Maya: Franja artística assimétrica com grande mecha Pink/Magenta e mechas laterais curtas
        c.fillStyle = p.cabelo;
        c.beginPath();
        c.moveTo(-17, hy + 22);
        c.lineTo(-19, hy + 4);
        c.quadraticCurveTo(-8, hy - 6, 8, hy - 5);
        c.lineTo(18, hy + 4);
        c.lineTo(16, hy + 20);
        c.lineTo(12, hy + 12);
        c.lineTo(4, hy + 14);
        c.lineTo(-5, hy + 9);
        c.lineTo(-13, hy + 13);
        c.closePath();
        c.fill();

        // Grande mecha rosa artística na franja da Maya
        c.fillStyle = '#F472B6';
        c.beginPath();
        c.moveTo(-3, hy - 2);
        c.lineTo(9, hy - 1);
        c.lineTo(6, hy + 13);
        c.lineTo(-2, hy + 10);
        c.closePath();
        c.fill();

        c.strokeStyle = INK;
        c.lineWidth = 2.8;
        c.stroke();
      } else if (p.tipo === 'nora') {
        // Nora: Cabelo longo executivo futurista com franja lateral e mechas ciano neon emoldurando o rosto
        c.fillStyle = p.cabelo;
        c.beginPath();
        c.moveTo(-17, hy + 42);
        c.lineTo(-19, hy + 6);
        c.quadraticCurveTo(-8, hy - 7, 8, hy - 6);
        c.lineTo(19, hy + 5);
        c.lineTo(17, hy + 42);
        c.lineTo(12, hy + 41);
        c.lineTo(13, hy + 11);
        c.quadraticCurveTo(2, hy + 7, -12, hy + 12);
        c.lineTo(-12, hy + 41);
        c.closePath();
        c.fill();

        // Mechas ciano neon nas laterais e topo da Nora
        c.fillStyle = '#22D3EE';
        c.fillRect(-16, hy + 18, 3.5, 18);
        c.fillRect(-6, hy, 12, 3.5);

        c.strokeStyle = INK;
        c.lineWidth = 2.8;
        c.stroke();
      } else {
        // Cabelo masculino espetado/estruturado (Alex, Marcus, Dante)
        c.fillStyle = p.cabelo;
        c.beginPath();
        c.moveTo(-19, hy + 14);
        c.lineTo(-21, hy + 1);
        c.lineTo(-9, hy - 7);
        c.lineTo(6, hy - 8);
        c.lineTo(20, hy - 2);
        c.lineTo(21, hy + 12);
        c.lineTo(14, hy + 15);
        c.lineTo(11, hy + 7);
        c.lineTo(2, hy + 10);
        c.lineTo(-6, hy + 6);
        c.lineTo(-14, hy + 11);
        c.closePath();
        c.fill();

        c.fillStyle = p.cabeloLuz;
        c.beginPath();
        c.moveTo(-10, hy - 2);
        c.lineTo(4, hy - 3);
        c.lineTo(7, hy + 3);
        c.lineTo(-5, hy + 3);
        c.closePath();
        c.fill();

        c.strokeStyle = INK;
        c.lineWidth = 3.2;
        c.stroke();
      }

      // Acessórios exclusivos de cada persona
      if (p.tipo === 'sofia') {
        // Óculos executivos gatinho (Cat-Eye) + Tiara dourada
        c.fillStyle = '#FACC15';
        c.beginPath();
        c.roundRect(-13, hy - 5, 26, 4, 2);
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 1.8;
        c.stroke();

        // Armação Cat-Eye feminina
        c.strokeStyle = INK;
        c.lineWidth = 2.1;
        c.beginPath();
        c.roundRect(-14 + lookX, hy + 15.5, 10.5, 7, [2, 4, 3, 3]);
        c.roundRect(3.5 + lookX, hy + 15.5, 10.5, 7, [4, 2, 3, 3]);
        c.moveTo(-3.5 + lookX, hy + 18.5);
        c.lineTo(3.5 + lookX, hy + 18.5);
        c.stroke();
      } else if (p.tipo === 'alex') {
        c.fillStyle = '#38BDF8';
        c.fillRect(-22, hy + 13, 5, 11);
        c.fillRect(17, hy + 13, 5, 11);
        c.strokeStyle = INK;
        c.lineWidth = 2.2;
        c.strokeRect(-22, hy + 13, 5, 11);
        c.strokeRect(17, hy + 13, 5, 11);
      } else if (p.tipo === 'dante') {
        c.fillStyle = '#38BDF8';
        c.fillRect(-13, hy + 3, 11, 6);
        c.fillRect(2, hy + 3, 11, 6);
        c.strokeStyle = INK;
        c.lineWidth = 2.2;
        c.strokeRect(-13, hy + 3, 11, 6);
        c.strokeRect(2, hy + 3, 11, 6);
      } else if (p.tipo === 'maya') {
        c.fillStyle = '#F472B6';
        c.beginPath();
        c.arc(-12, hy + 34, 4.5, 0, Math.PI * 2);
        c.arc(12, hy + 34, 4.5, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 2;
        c.stroke();
      } else if (p.tipo === 'nora') {
        c.fillStyle = '#22D3EE';
        c.beginPath();
        c.arc(17, hy + 21, 3.5, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 1.8;
        c.stroke();
      }
    }

    c.restore();
    CACHE_SPRITE_HQ[key] = off;
    return off;
  }

  // Calcula deslocamento radial na Sala de Reunião para manter o Holograma central (318, 568) 100% visível
  function resolverAncoraBalaoReuniao(x, y, bw, bh, worldWidth, opcoes = {}) {
    const abaixo = Boolean(opcoes.abaixo);
    const dx = Number(opcoes.dx) || 0;
    const bx = Math.max(12, Math.min(worldWidth - bw - 12, Math.round(x - bw / 2 + dx)));
    const by = abaixo
      ? Math.round(y + (opcoes.offsetAbaixo || 30))
      : Math.round(y - (opcoes.offsetAcima || 100) - (bh > 28 ? 11 : 0));
    const tailX = Math.max(bx + 12, Math.min(bx + bw - 12, Math.round(x)));
    return { bx, by, abaixo, tailX };
  }

  // Balão de Emote estilo Explosão de Quadrinhos (elevado ou radial na reunião)
  function desenharEmoteBubbleHQ(ctx, x, y, icone, opcoes, globalTick) {
    const opts = typeof opcoes === 'object' && opcoes !== null ? opcoes : { abaixo: Boolean(opcoes), dx: 0 };
    const abaixo = Boolean(opts.abaixo);
    const dx = Math.round((Number(opts.dx) || 0) * 0.35);
    const bounce = Math.sin(globalTick * 0.25) * 3;
    const bx = Math.round(x - 15 + dx);
    const by = abaixo ? Math.round(y + 30 + bounce) : Math.round(y - 104 + bounce);

    ctx.save();
    ctx.fillStyle = INK;
    ctx.fillRect(bx + 3, by + 3, 30, 24);
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(bx, by, 30, 24);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(bx, by, 30, 24);

    // Cauda pontiaguda do balão de emote
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    if (abaixo) {
      ctx.moveTo(bx + 11, by);
      ctx.lineTo(x, by - 6);
      ctx.lineTo(bx + 19, by);
    } else {
      ctx.moveTo(bx + 11, by + 24);
      ctx.lineTo(x, by + 30);
      ctx.lineTo(bx + 19, by + 24);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.font = '900 13px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = icone === '!' ? '#DC2626' : INK;
    ctx.fillText(icone, bx + 15, by + 17);
    ctx.restore();
  }

  // Balão de Fala de Quadrinhos com Cauda Pontiaguda, Sombra Dura e Layout Radial na Sala de Reunião
  function desenharTextBoxAgenteHQ(ctx, x, y, id, nome, corBorda, textoCompleto, typedLen, opcoes, worldWidth) {
    const opts = typeof opcoes === 'object' && opcoes !== null ? opcoes : { abaixo: Boolean(opcoes), dx: 0 };
    const maxChars = 28;
    const txtVisivel = textoCompleto.slice(0, typedLen);
    const linha1 = txtVisivel.slice(0, maxChars);
    const linha2 = txtVisivel.slice(maxChars, maxChars * 2);

    const bw = 174;
    const bh = linha2 ? 36 : 25;
    const { bx, by, abaixo, tailX } = resolverAncoraBalaoReuniao(x, y, bw, bh, worldWidth, opts);

    ctx.save();
    // Sombra dura Spot Black
    ctx.fillStyle = INK;
    ctx.fillRect(bx + 4, by + 4, bw, bh);

    // Caixa branca de diálogo de HQ
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = corBorda;
    ctx.fillRect(bx, by, 5, bh);

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(bx, by, bw, bh);

    // Cauda pontiaguda de quadrinhos apontando para o agente
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    if (abaixo) {
      ctx.moveTo(tailX - 5, by);
      ctx.lineTo(x, by - 7);
      ctx.lineTo(tailX + 5, by);
    } else {
      ctx.moveTo(tailX - 5, by + bh);
      ctx.lineTo(x, by + bh + 6);
      ctx.lineTo(tailX + 5, by + bh);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = INK;
    ctx.font = '800 8.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(linha1, bx + 10, by + 14);
    if (linha2) {
      ctx.fillText(linha2, bx + 10, by + 26);
    }
    ctx.restore();
  }

  // Crachá Flutuante Estilo Cabeçalho de Herói de HQ (suporta posicionamento abaixo nas bancadas, fliperama e assentos inferiores da reunião, mais deslocamento lateral no modo 2P)
  function desenharCrachaAgenteHQ(ctx, px, py, id, nome, cor, infoModo, opcoes = false) {
    const opts = typeof opcoes === 'object' && opcoes !== null ? opcoes : { abaixo: Boolean(opcoes), dx: 0 };
    const abaixo = Boolean(opts.abaixo);
    const dx = Math.round(Number(opts.dx) || 0);
    const tagW = 72;
    const tagH = 15;
    const tx = Math.round(px - tagW / 2 + dx);
    const ty = abaixo ? Math.round(py + 15) : Math.round(py - 68);

    ctx.save();
    ctx.fillStyle = INK;
    ctx.fillRect(tx + 2.5, ty + 2.5, tagW, tagH);
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(tx, ty, tagW, tagH);
    ctx.fillStyle = cor;
    ctx.fillRect(tx, ty, 6, tagH);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(tx, ty, tagW, tagH);

    ctx.fillStyle = INK;
    ctx.font = '900 8.2px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${id} ${nome.toUpperCase()}`, tx + tagW / 2 + 2, ty + 11);

    if (infoModo && infoModo.ativo) {
      const badgeX = tx + tagW + 3;
      ctx.fillStyle = INK;
      ctx.fillRect(badgeX + 2, ty + 2, 16, tagH);
      ctx.fillStyle = infoModo.modo === 'swarm' ? '#0284C7' : '#7C3AED';
      ctx.fillRect(badgeX, ty, 16, tagH);
      ctx.strokeRect(badgeX, ty, 16, tagH);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 9px "JetBrains Mono", monospace';
      ctx.fillText(infoModo.modo === 'swarm' ? '⚡' : '◆', badgeX + 8, ty + 11);
    }
    ctx.restore();
  }

  // Overlays dinâmicos leves HQ para composição sobre o cache offscreen estático (REC-179)
  function desenharRelogioPonteirosHQ(ctx) {
    const rcx = 554;
    const rcy = 40;
    const rr = 21;
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(rcx, rcy, rr - 2, 0, Math.PI * 2);
    ctx.fill();

    for (let h = 0; h < 12; h++) {
      const ang = (h / 12) * Math.PI * 2 - Math.PI / 2;
      const isCardeal = h % 3 === 0;
      const rIn = isCardeal ? rr - 6 : rr - 4;
      const rOut = rr - 2;
      ctx.strokeStyle = isCardeal ? INK : '#64748B';
      ctx.lineWidth = isCardeal ? 2 : 1.1;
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
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.lineTo(rcx + Math.cos(angHora) * 9, rcy + Math.sin(angHora) * 9);
    ctx.stroke();

    ctx.strokeStyle = '#2563EB';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.lineTo(rcx + Math.cos(angMin) * 14, rcy + Math.sin(angMin) * 14);
    ctx.stroke();

    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(rcx - Math.cos(angSeg) * 2.5, rcy - Math.sin(angSeg) * 2.5);
    ctx.lineTo(rcx + Math.cos(angSeg) * 15, rcy + Math.sin(angSeg) * 15);
    ctx.stroke();
    ctx.lineCap = 'butt';

    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(rcx, rcy, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function desenharPainelLanetteDinamicoHQ(ctx, globalTick, buildTelemetry = null) {
    ctx.save();
    ctx.fillStyle = '#090D16';
    ctx.fillRect(1044, 19, 120, 21);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(1044, 19, 120, 21);

    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(1048, 34);
    ctx.lineTo(1075, 29 + Math.sin(globalTick * 0.08) * 4);
    ctx.lineTo(1105, 31 + Math.cos(globalTick * 0.08) * 4);
    ctx.lineTo(1135, 26 + Math.sin(globalTick * 0.12) * 3.5);
    ctx.lineTo(1158, 24 + Math.cos(globalTick * 0.1) * 3.5);
    ctx.stroke();

    const conectado = Boolean(buildTelemetry?.conectado);
    const errs = buildTelemetry?.errs || 0;
    const pulse = (Math.sin(globalTick * 0.12) + 1) * 0.5;
    ctx.fillStyle = '#090D16';
    ctx.fillRect(1044, 44, 120, 20);
    ctx.strokeStyle = errs > 0 ? '#EF4444' : (conectado ? '#22C55E' : '#38BDF8');
    ctx.lineWidth = 1.5;
    ctx.strokeRect(1044, 44, 120, 20);

    ctx.fillStyle = errs > 0
      ? `rgba(239, 68, 68, ${0.6 + pulse * 0.4})`
      : (conectado ? `rgba(34, 197, 94, ${0.6 + pulse * 0.4})` : `rgba(56, 189, 248, ${0.45 + pulse * 0.35})`);
    ctx.beginPath();
    ctx.arc(1054, 54, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = errs > 0 ? '#FCA5A5' : (conectado ? '#86EFAC' : '#BAE6FD');
    ctx.font = 'bold 8.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    const textoBuild = errs > 0 ? `BUILD: ${errs} ERRO(S)` : (conectado ? 'BUILD: LIMPO OK' : 'BUILD: STANDBY');
    ctx.fillText(textoBuild, 1062, 57);
    ctx.restore();
  }

  function desenharQuadroQaHQ(ctx, globalTick, qaInfo = null, hovered = false) {
    if (!qaInfo || !qaInfo.habilitado) return;
    ensurePatterns();
    const x = 384;
    const y = 120;
    const w = 46;
    const h = 52;
    const total = Number(qaInfo.totalRecursos) || 0;
    const pendentes = Number(qaInfo.pendentesHomologacao) || 0;
    const ativo = total > 0;
    const pulse = (Math.sin(globalTick * 0.12) + 1) * 0.5;

    ctx.save();
    // Pés do cavalete com sombra dura em nanquim
    ctx.fillStyle = INK;
    ctx.fillRect(x + 9, y + h - 2, 5, 6);
    ctx.fillRect(x + w - 13, y + h - 2, 5, 6);
    ctx.fillStyle = '#334155';
    ctx.fillRect(x + 8, y + h - 3, 4, 6);
    ctx.fillRect(x + w - 14, y + h - 3, 4, 6);

    // Sombra Spot Black do quadro
    ctx.fillStyle = INK;
    ctx.fillRect(x + 3, y + 3, w, h - 4);

    // Pulso luminoso quando há recursos em testes
    if (ativo) {
      ctx.strokeStyle = pendentes > 0
        ? `rgba(16, 185, 129, ${0.35 + pulse * 0.55})`
        : `rgba(56, 189, 248, ${0.35 + pulse * 0.45})`;
      ctx.lineWidth = 4.5;
      ctx.strokeRect(x - 2, y - 2, w + 4, h);
    }

    // Moldura principal estilo HQ
    ctx.fillStyle = ativo ? '#ECFDF5' : '#F8FAFC';
    ctx.fillRect(x, y, w, h - 4);
    if (PATTERNS.halftoneDark) {
      ctx.fillStyle = PATTERNS.halftoneDark;
      ctx.fillRect(x, y + 12, w, h - 16);
    }

    // Cabeçalho colorido
    ctx.fillStyle = ativo ? (pendentes > 0 ? '#059669' : '#0284C7') : '#475569';
    ctx.fillRect(x, y, w, 13);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(x, y, w, h - 4);

    ctx.fillStyle = '#FEF08A';
    ctx.font = '900 7.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('QA LOG', x + w / 2, y + 9.5);

    // Mini itens de checklist desenhados no quadro
    for (let i = 0; i < 3; i++) {
      const ly = y + 19 + i * 9;
      ctx.fillStyle = ativo ? (i === 0 ? '#10B981' : '#F59E0B') : '#94A3B8';
      ctx.fillRect(x + 6, ly, 5, 5);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 6, ly, 5, 5);
      ctx.fillStyle = '#334155';
      ctx.fillRect(x + 14, ly + 1.5, 24 - (i % 2) * 5, 2.5);
    }

    // Badge numérico pulsante quando houver roteiros
    if (ativo) {
      const bx = x + w - 2;
      const by = y - 1;
      const br = 8.5 + pulse * 1.1;
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(bx + 1.5, by + 1.5, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pendentes > 0 ? '#F59E0B' : '#22C55E';
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = INK;
      ctx.font = '900 8.5px "JetBrains Mono", monospace';
      ctx.fillText(String(total > 9 ? '9+' : total), bx, by + 3);
    }

    if (hovered) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x - 2, y - 2, w + 4, h);
      ctx.fillStyle = INK;
      ctx.fillRect(x - 28, y + h + 4, 104, 16);
      ctx.fillStyle = '#FEF08A';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.fillRect(x - 30, y + h + 2, 104, 16);
      ctx.strokeRect(x - 30, y + h + 2, 104, 16);
      ctx.fillStyle = INK;
      ctx.font = '900 7.8px "JetBrains Mono", monospace';
      ctx.fillText(`🧪 Prancheta QA (${total})`, x + w / 2 - 1, y + h + 13);
    }
    ctx.restore();
  }

  function desenharMesaTrabalhoAtivaOverlayHQ(ctx, x, y, corDestaque, globalTick) {
    ctx.save();
    // Brilho na faixa frontal + LED/Cooler RGB
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + 5, y + 44, 34, 2);

    const pcX = x + 3;
    const pcY = y + 3;
    ctx.fillStyle = (Math.floor(globalTick / 10) % 2 === 0) ? '#38BDF8' : corDestaque;
    ctx.beginPath();
    ctx.arc(pcX + 6.5, pcY + 10, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22C55E';
    ctx.fillRect(pcX + 5, pcY + 20, 3, 2.5);

    const coresCodigo = [corDestaque, '#38BDF8', '#FACC15', '#A78BFA', '#34D399'];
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
        ctx.fillRect(mx + 10 + indent, y + 8 + l * 3, wLine, 2.2);
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
      ctx.beginPath();
      ctx.moveTo(mx + 24, y + 6);
      ctx.lineTo(mx + 30, y + 6);
      ctx.lineTo(mx + 20, y + 23);
      ctx.lineTo(mx + 14, y + 23);
      ctx.closePath();
      ctx.fill();
    });

    // Luminária acesa
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x + 94, y + 2, 10, 3.5);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x + 94, y + 2, 10, 3.5);
    ctx.restore();
  }

  function desenharHologramaSalaReuniaoHQ(ctx, estadoAtual, globalTick) {
    const noraColab = estadoAtual?.colaboradores?.['AGT-006'];
    const algumEmHolograma = Object.values(estadoAtual?.colaboradores || {}).some((c) => c && c.status === 'holograma');
    const hologramaAtivo = algumEmHolograma || (noraColab && noraColab.local === 'mesa_reuniao' && noraColab.status === 'reuniao');
    if (!hologramaAtivo) return;

    const cx = 318;
    const cy = 600;
    const floatY = Math.sin(globalTick * 0.08) * 3;

    ctx.save();
    drawSpeedLinesHQ(ctx, cx, cy - 28, 22, 74, 20, 'rgba(34, 211, 238, 0.42)', globalTick);
    const beamGrad = ctx.createLinearGradient(cx, cy, cx, cy - 58);
    beamGrad.addColorStop(0, 'rgba(34, 211, 238, 0.55)');
    beamGrad.addColorStop(1, 'rgba(34, 211, 238, 0.04)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy);
    ctx.lineTo(cx - 34, cy - 56);
    ctx.lineTo(cx + 34, cy - 56);
    ctx.lineTo(cx + 12, cy);
    ctx.closePath();
    ctx.fill();

    const hx = Math.round(cx);
    const hy = Math.round(cy - 32 + floatY);
    [[-22, -10, 3.5], [23, -8, 3], [-18, 8, 2.5], [20, 10, 3.5]].forEach(([kx, ky, kr]) => {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(hx + kx, hy + ky, kr + 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(hx + kx, hy + ky, kr, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = '#06B6D4';
    ctx.beginPath();
    ctx.roundRect(hx - 12, hy + 2, 24, 11, 4);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#67E8F9';
    ctx.beginPath();
    ctx.roundRect(hx - 8, hy - 12, 16, 13, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = INK;
    ctx.fillRect(hx - 4, hy - 7, 2.5, 2.5);
    ctx.fillRect(hx + 1.5, hy - 7, 2.5, 2.5);
    drawCaptionHQ(ctx, hx - 58, hy - 34, 116, 16, '📡 HOLO-CALL: VOCÊ', null, '#22D3EE');
    ctx.restore();
  }

  function desenharLoungeDinamicoHQ(
    ctx,
    globalTick,
    pingPong,
    duplaPingPong,
    jogandoEmDupla,
    agentesRender,
    infoFliperama,
    fliperamaPos,
    fliperamaState
  ) {
    ensurePatterns();
    ctx.save();
    const [ppId1, ppId2] = duplaPingPong || ['AGT-001', 'AGT-002'];
    const ppNome1 = (agentesRender[ppId1]?.nome || 'ALEX').toUpperCase();
    const ppNome2 = (agentesRender[ppId2]?.nome || 'SOFIA').toUpperCase();
    drawCaptionHQ(
      ctx,
      848,
      110,
      160,
      22,
      `🏓 ${ppNome1} ${pingPong.scoreAlex} x ${pingPong.scoreSofia} ${ppNome2}`,
      null,
      '#38BDF8'
    );
    drawCaptionHQ(ctx, 1016, 86, 170, 18, 'QUADRO 3 · LOUNGE & ARCADE', null, '#10B981');

    const px = 860;
    const py = 195;
    const pw = 210;
    const ph = 90;
    const netX = px + pw / 2;

    if (jogandoEmDupla) {
      // Restaura apenas o tampo da mesa para limpar o frame anterior da bolinha
      ctx.fillStyle = '#0284C7';
      ctx.fillRect(px, py, pw, ph);
      if (PATTERNS.hatch45) {
        ctx.fillStyle = PATTERNS.hatch45;
        ctx.fillRect(px + pw - 52, py, 52, ph);
      }
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(px + 3, py + 3, pw - 6, ph - 6);
      ctx.beginPath();
      ctx.moveTo(px + 3, py + ph / 2);
      ctx.lineTo(px + pw - 3, py + ph / 2);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.strokeRect(px, py, pw, ph);
      ctx.fillStyle = INK;
      ctx.fillRect(netX - 2, py - 5, 5, ph + 10);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(netX - 1, py - 4, 2, ph + 8);

      const leftContact = 846;
      const rightContact = 1084;
      const t = Math.max(0, Math.min(1, (pingPong.x - leftContact) / (rightContact - leftContact)));
      const ballY = 240 - Math.abs(Math.cos(t * Math.PI * 2)) * 18;

      pingPong.trail.forEach((pt, idx) => {
        ctx.fillStyle = `rgba(251, 146, 60, ${(idx + 1) / 9})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.arc(pingPong.x, ballY, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(px + 12, py + 13, 10, 10);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 12, py + 13, 10, 10);

      ctx.fillStyle = '#2563EB';
      ctx.fillRect(px + pw - 22, py + ph - 24, 10, 10);
      ctx.strokeRect(px + pw - 22, py + ph - 24, 10, 10);

      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.arc(netX + 10, py + ph / 2 - 6, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    desenharFliperamaHQ(ctx, globalTick, infoFliperama, fliperamaPos, fliperamaState, null, null, { atualizarLogica: false });
    ctx.restore();
  }

  function limparCacheSpritesHQ() {
    Object.keys(CACHE_SPRITE_HQ).forEach((k) => {
      delete CACHE_SPRITE_HQ[k];
    });
  }

  root.GruppeQuadrinhosHQ = {
    desenharPisoCleanHQ,
    desenharJanelaPanoramicaHQ,
    desenharParedeSuperiorPanoramicaHQ,
    desenharDivisoriasEPortasHQ,
    desenharPlantaHQ,
    desenharBebedouroHQ,
    desenharMesaTrabalhoHQ,
    desenharSalaReuniaoHQ,
    desenharBaseProjetorIAAoPisoHQ,
    desenharLoungePingPongHQ,
    desenharDormitorioHQ,
    desenharRingueBoxeBaseHQ,
    desenharRingueBoxeFrenteEHUDBatalhaHQ,
    obterSpriteAgenteHQ,
    limparCacheSpritesHQ,
    desenharEmoteBubbleHQ,
    desenharTextBoxAgenteHQ,
    desenharCrachaAgenteHQ,
    drawSpeedLinesHQ,
    desenharRelogioPonteirosHQ,
    desenharPainelLanetteDinamicoHQ,
    desenharQuadroQaHQ,
    desenharMesaTrabalhoAtivaOverlayHQ,
    desenharHologramaSalaReuniaoHQ,
    desenharLoungeDinamicoHQ
  };
})(typeof window !== 'undefined' ? window : globalThis);
