// ═══════════════════════════════════════════════════════════════════════════
// Clima Dinâmico, Iluminação Atmosférica & Overlay Cyberpunk Neon
// Módulos: limpo | chuva | tempestade | neblina + feixes de luz + luminárias
// ═══════════════════════════════════════════════════════════════════════════

(function (root) {
  const STORAGE_KEY_CLIMA = 'gruppenexus_clima';
  const MODOS_CLIMA = ['auto', 'limpo', 'chuva', 'tempestade', 'neblina'];
  const META_CLIMA = {
    auto: { icone: '🌦️', rotulo: 'Auto (Saúde)' },
    limpo: { icone: '🌤️', rotulo: 'Limpo' },
    chuva: { icone: '🌧️', rotulo: 'Chuva' },
    tempestade: { icone: '⛈️', rotulo: 'Tempestade' },
    neblina: { icone: '🌫️', rotulo: 'Neblina' }
  };

  let saudeAmbiente = {
    ralphBloqueado: false,
    arquivosModificados: 0,
    alertasHarness: 0
  };
  let ultimoClimaAuto = 'limpo';

  let climaAtual = (() => {
    try {
      const salvo = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY_CLIMA) : null;
      return MODOS_CLIMA.includes(salvo) ? salvo : 'limpo';
    } catch {
      return 'limpo';
    }
  })();

  // Camada de chuva fina (fundo) — pool pré-alocado
  const GOTAS_FUNDO = Array.from({ length: 24 }, (_, i) => ({
    x: (i * 73) % 260,
    y: (i * 29) % 50,
    vel: 1.45 + (i % 3) * 0.45,
    len: 5 + (i % 2) * 3
  }));

  // Camada de pingos nítidos caindo do céu (primeiro plano)
  const GOTAS_BASE = Array.from({ length: 42 }, (_, i) => ({
    x: (i * 97 + 13) % 260,
    y: (i * 31 + 7) % 50,
    vel: 2.1 + (i % 4) * 0.6,
    len: 8 + (i % 3) * 3.5
  }));

  // Gotas que batem e escorrem pelo vidro da janela (3 fases: splash -> escorrimento -> reset)
  const GOTAS_VIDRO = Array.from({ length: 18 }, (_, i) => ({
    seedX: (i * 61 + 19) % 244 + 8,
    seedY: (i * 17 + 5) % 28 + 18,
    ciclo: 110 + (i % 5) * 32,
    offset: (i * 43) % 140,
    tam: 1.4 + (i % 3) * 0.55,
    velEscorre: 0.14 + (i % 4) * 0.045
  }));

  function modPos(n, m) {
    return ((n % m) + m) % m;
  }

  const CICLO_TEMPESTADE_TICKS = 220;
  let ultimoCicloTrovao = -1;
  let trovaoTimer = null;
  let intensidadeClaraoTempestade = 0;

  function obterEventoRaio(tick) {
    const ciclo = Math.floor(tick / CICLO_TEMPESTADE_TICKS);
    const fase = modPos(tick, CICLO_TEMPESTADE_TICKS);
    // Hash determinístico por ciclo para alternar janela e posição X
    const hash = Math.abs((ciclo * 1103515245 + 12345) >> 8);
    const inicio = 90 + (hash % 90); // raio ocorre entre tick 90..179 do ciclo
    const janelaAlvo = hash % 3;
    const posX = 48 + ((hash >> 3) % 164);
    const offsetRaio = fase - inicio;
    const flashPrincipal = offsetRaio >= 0 && offsetRaio <= 8;
    const flashEco = offsetRaio >= 11 && offsetRaio <= 14;
    const ativo = flashPrincipal || flashEco;
    const hqTextoAtivo = offsetRaio >= 0 && offsetRaio <= 30;
    const intensidade = flashPrincipal ? (offsetRaio <= 3 ? 0.95 : 0.72) : (flashEco ? 0.5 : 0);
    return { ciclo, janelaAlvo, posX, ativo, hqTextoAtivo, intensidade, offsetRaio, hash };
  }

  function agendarTrovao(ciclo) {
    if (ciclo === ultimoCicloTrovao) return;
    ultimoCicloTrovao = ciclo;
    if (trovaoTimer) {
      clearTimeout(trovaoTimer);
      trovaoTimer = null;
    }
    const atrasoMs = 240;
    trovaoTimer = setTimeout(() => {
      trovaoTimer = null;
      if (typeof root.GruppeMusicaAmbiente?.tocarTrovao === 'function') {
        root.GruppeMusicaAmbiente.tocarTrovao();
      } else {
        root.AudioGBA?.playThunder?.();
      }
    }, atrasoMs);
    if (trovaoTimer && typeof trovaoTimer.unref === 'function') {
      trovaoTimer.unref();
    }
  }

  function desenharRaioRamificado(ctx, xBase, wy, wh, hash, intensidade) {
    const dir = (hash & 1) === 0 ? 1 : -1;
    const p0 = { x: xBase, y: wy };
    const p1 = { x: xBase + dir * 10, y: wy + 12 };
    const p2 = { x: xBase - dir * 7, y: wy + 24 };
    const p3 = { x: xBase + dir * 11, y: wy + 36 };
    const p4 = { x: xBase - dir * 4, y: wy + wh - 1 };

    // Halo externo azulado
    ctx.save();
    ctx.globalAlpha = Math.min(1, intensidade);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
    // Ramificação 1
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p1.x + dir * 14, p1.y + 11);
    ctx.lineTo(p1.x + dir * 19, p1.y + 20);
    // Ramificação 2
    ctx.moveTo(p2.x, p2.y);
    ctx.lineTo(p2.x - dir * 15, p2.y + 10);
    ctx.stroke();

    // Núcleo branco puro
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.9;
    ctx.stroke();
    ctx.restore();
  }

  function desenharGotasNoVidro(ctx, wx, ww, wy, wh, tick, ehTempestade, janelaIdx, ehNeon = false) {
    const qtd = ehTempestade ? GOTAS_VIDRO.length : 12;
    for (let i = 0; i < qtd; i++) {
      const g = GOTAS_VIDRO[i];
      const idade = modPos(tick + g.offset + janelaIdx * 37, g.ciclo);
      const gx = wx + modPos(g.seedX + janelaIdx * 53, ww - 16) + 8;
      const yImpacto = wy + modPos(g.seedY + janelaIdx * 11, wh - 20) + 2;
      const neonRgb = i % 2 === 0 ? '34, 211, 238' : '244, 114, 182';

      if (idade < 10) {
        // Fase 1: Impacto (micro-splash radial no vidro)
        const prog = idade / 10;
        const raio = 1.4 + prog * (ehTempestade ? 5.2 : 3.8);
        ctx.save();
        ctx.strokeStyle = ehNeon
          ? `rgba(${neonRgb}, ${(0.92 * (1 - prog)).toFixed(3)})`
          : `rgba(224, 242, 254, ${(0.85 * (1 - prog)).toFixed(3)})`;
        ctx.lineWidth = ehNeon ? 1.1 : 0.9;
        ctx.beginPath();
        ctx.arc(gx, yImpacto, raio, 0, Math.PI * 2);
        ctx.stroke();

        // Micro-respingos
        ctx.fillStyle = ehNeon
          ? `rgba(${i % 2 === 0 ? '224, 242, 254' : '253, 224, 71'}, ${(0.92 * (1 - prog)).toFixed(3)})`
          : `rgba(255, 255, 255, ${(0.9 * (1 - prog)).toFixed(3)})`;
        for (let r = 0; r < 3; r++) {
          const ang = -Math.PI * 0.85 + r * 0.85;
          const rx = gx + Math.cos(ang) * (raio + 1.5);
          const ry = yImpacto + Math.sin(ang) * (raio + 1.5);
          ctx.fillRect(rx, ry, 1.2, 1.2);
        }
        ctx.restore();
      } else {
        // Fase 2: Aderência e escorrimento vertical com brilho especular
        const tEscorre = idade - 10;
        const gy = yImpacto + tEscorre * g.velEscorre * (ehTempestade ? 1.35 : 1);
        if (gy >= wy + wh - 2) continue;
        const alphaVida = Math.max(0.18, 1 - (tEscorre / g.ciclo));
        const rGota = g.tam;

        ctx.save();
        // Filete de água escorrida acima da gota
        ctx.strokeStyle = ehNeon
          ? `rgba(${neonRgb}, ${(0.48 * alphaVida).toFixed(3)})`
          : `rgba(224, 242, 254, ${(0.34 * alphaVida).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.8, rGota * 0.55);
        ctx.beginPath();
        ctx.moveTo(gx, yImpacto);
        ctx.lineTo(gx, gy - rGota * 0.5);
        ctx.stroke();

        // Corpo da gota oval aderida ao vidro
        ctx.fillStyle = ehNeon
          ? `rgba(${neonRgb}, ${(0.78 * alphaVida).toFixed(3)})`
          : `rgba(186, 230, 253, ${(0.62 * alphaVida).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(gx, gy, rGota * 0.85, rGota * 1.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Brilho especular branco
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.9 * alphaVida).toFixed(3)})`;
        ctx.fillRect(gx - rGota * 0.28, gy - rGota * 0.55, 1.1, 1.1);
        ctx.restore();
      }
    }
  }

  const NEVOA_BASE = Array.from({ length: 10 }, (_, i) => ({
    x: (i * 185) % 1760,
    y: 110 + (i % 5) * 125,
    rx: 110 + (i % 3) * 45,
    ry: 28 + (i % 2) * 14,
    vel: 0.18 + (i % 3) * 0.08
  }));

  function obterClima() {
    return climaAtual;
  }

  function calcularClimaPorSaude() {
    if (saudeAmbiente.ralphBloqueado) return 'tempestade';
    if (saudeAmbiente.alertasHarness > 0 || saudeAmbiente.arquivosModificados >= 13) return 'chuva';
    if (saudeAmbiente.arquivosModificados >= 2) return 'neblina';
    return 'limpo';
  }

  function obterClimaEfetivo() {
    return climaAtual === 'auto' ? calcularClimaPorSaude() : climaAtual;
  }

  function atualizarSaudeAmbiente(parcial = {}) {
    const climaAnterior = obterClimaEfetivo();
    const alertasAnteriores = saudeAmbiente.alertasHarness || 0;
    const patch = { ...parcial };
    if (Object.prototype.hasOwnProperty.call(patch, 'alertasHarness')) {
      patch.alertasHarness = Math.max(0, Number(patch.alertasHarness) || 0);
    }
    saudeAmbiente = {
      ...saudeAmbiente,
      ...patch
    };
    const climaNovo = obterClimaEfetivo();
    if (climaAtual === 'auto' && climaAnterior !== climaNovo) {
      if (climaAnterior === 'tempestade' && climaNovo === 'limpo') {
        root.GruppeMicroInteracoes?.dispararCelebracao?.(600, 140, 'Céu limpo! Tudo verde');
      } else if (climaAnterior === 'chuva' && alertasAnteriores > 0 && saudeAmbiente.alertasHarness === 0 && climaNovo === 'limpo') {
        root.GruppeMicroInteracoes?.dispararCelebracao?.(600, 140, 'Céu limpo! Erros zerados');
      }
      ultimoClimaAuto = climaNovo;
      sincronizarUI();
      root.GruppeMusicaAmbiente?.sincronizarClima?.();
    }
    return climaNovo;
  }

  function atualizarSaudePorTelemetriaIde(payload) {
    if (!payload || typeof payload !== 'object') return obterClimaEfetivo();
    const bruto = Object.prototype.hasOwnProperty.call(payload, 'alertasHarness')
      ? payload.alertasHarness
      : payload?.telemetry?.diagnostics?.errors;
    if (bruto === undefined || bruto === null || !Number.isFinite(Number(bruto))) {
      return obterClimaEfetivo();
    }
    return atualizarSaudeAmbiente({ alertasHarness: Math.max(0, Number(bruto) || 0) });
  }

  function obterSaudeAmbiente() {
    return { ...saudeAmbiente };
  }

  function obterMetaClima(modo = climaAtual) {
    return META_CLIMA[modo] || META_CLIMA.limpo;
  }

  function sincronizarUI() {
    if (typeof document === 'undefined') return;
    const efetivo = obterClimaEfetivo();
    const btn = document.getElementById('btnClima');
    if (btn) {
      const meta = obterMetaClima(climaAtual);
      const sufixo = climaAtual === 'auto' ? ` · ${obterMetaClima(efetivo).rotulo}` : '';
      btn.textContent = `${meta.icone} Clima: ${meta.rotulo}${sufixo}`;
      btn.classList.toggle('ia-ativa', efetivo !== 'limpo');
    }
    if (document.body) {
      document.body.dataset.clima = efetivo;
    }
  }

  function definirClima(modo) {
    if (!MODOS_CLIMA.includes(modo)) return climaAtual;
    climaAtual = modo;
    if (climaAtual === 'auto') {
      ultimoClimaAuto = calcularClimaPorSaude();
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY_CLIMA, climaAtual);
      }
    } catch {}
    sincronizarUI();
    root.GruppeMusicaAmbiente?.sincronizarClima?.();
    return climaAtual;
  }

  function alternarClima() {
    const idx = MODOS_CLIMA.indexOf(climaAtual);
    const proximo = MODOS_CLIMA[(idx + 1) % MODOS_CLIMA.length];
    root.AudioGBA?.playSelect?.();
    return definirClima(proximo);
  }

  function desenharClimaJanelas(ctx, janelasVisiveis, camX, camRight, tick = 0, modoHQ = false, modoAnime = false) {
    const efetivo = obterClimaEfetivo();
    if (!ctx || efetivo === 'limpo' || !Array.isArray(janelasVisiveis)) {
      intensidadeClaraoTempestade = 0;
      return;
    }

    const ehNeon = Boolean(modoAnime);
    const ehTempestade = efetivo === 'tempestade';
    const ehChuva = efetivo === 'chuva' || ehTempestade;
    const eventoRaio = ehTempestade ? obterEventoRaio(tick) : null;
    intensidadeClaraoTempestade = eventoRaio && eventoRaio.ativo ? eventoRaio.intensidade : 0;

    if (eventoRaio && eventoRaio.offsetRaio >= 0 && eventoRaio.offsetRaio <= 2) {
      agendarTrovao(eventoRaio.ciclo);
    }

    const wy = 16;
    const wh = 50;

    for (const j of janelasVisiveis) {
      const wx = j.wx;
      const ww = j.ww || 260;
      if (wx + ww < camX || wx > camRight) continue;

      ctx.save();
      ctx.beginPath();
      ctx.rect(wx, wy, ww, wh);
      ctx.clip();

      if (ehChuva) {
        // Céu carregado de chuva/tempestade cobrindo o brilho solar
        ctx.fillStyle = ehTempestade ? 'rgba(15, 23, 42, 0.58)' : 'rgba(30, 41, 59, 0.36)';
        ctx.fillRect(wx, wy, ww, wh);

        // Nuvens em duas camadas na parte superior da janela
        ctx.fillStyle = ehTempestade ? 'rgba(15, 23, 42, 0.84)' : 'rgba(51, 65, 85, 0.62)';
        for (let n = 0; n < 5; n++) {
          const nx = wx + modPos(n * 64 + tick * (ehTempestade ? 0.36 : 0.16), ww + 64) - 32;
          ctx.beginPath();
          ctx.ellipse(nx, wy + 5 + (n % 2) * 3, 36, 11, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = ehTempestade ? 'rgba(51, 65, 85, 0.55)' : 'rgba(100, 116, 139, 0.42)';
        for (let n = 0; n < 4; n++) {
          const nx = wx + modPos(n * 78 + 20 + tick * (ehTempestade ? 0.24 : 0.1), ww + 60) - 30;
          ctx.beginPath();
          ctx.ellipse(nx, wy + 10 + (n % 2) * 2, 28, 7, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Camada 1: Chuva fina ao fundo
        if (ehNeon) {
          ctx.lineWidth = 1.05;
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.56)';
          ctx.beginPath();
          for (let i = 0; i < GOTAS_FUNDO.length; i += 2) {
            const g = GOTAS_FUNDO[i];
            const px = wx + modPos(g.x - tick * (ehTempestade ? 1.4 : 0.65), ww);
            const py = wy + modPos(g.y + tick * g.vel * (ehTempestade ? 1.35 : 0.95), wh);
            ctx.moveTo(px, py);
            ctx.lineTo(px - (ehTempestade ? 3.2 : 1.6), py + g.len);
          }
          ctx.stroke();

          ctx.strokeStyle = 'rgba(244, 114, 182, 0.46)';
          ctx.beginPath();
          for (let i = 1; i < GOTAS_FUNDO.length; i += 2) {
            const g = GOTAS_FUNDO[i];
            const px = wx + modPos(g.x - tick * (ehTempestade ? 1.4 : 0.65), ww);
            const py = wy + modPos(g.y + tick * g.vel * (ehTempestade ? 1.35 : 0.95), wh);
            ctx.moveTo(px, py);
            ctx.lineTo(px - (ehTempestade ? 3.2 : 1.6), py + g.len);
          }
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
          ctx.lineWidth = 0.95;
          ctx.beginPath();
          for (let i = 0; i < GOTAS_FUNDO.length; i++) {
            const g = GOTAS_FUNDO[i];
            const px = wx + modPos(g.x - tick * (ehTempestade ? 1.4 : 0.65), ww);
            const py = wy + modPos(g.y + tick * g.vel * (ehTempestade ? 1.35 : 0.95), wh);
            ctx.moveTo(px, py);
            ctx.lineTo(px - (ehTempestade ? 3.2 : 1.6), py + g.len);
          }
          ctx.stroke();
        }

        // Camada 2: Pingos nítidos caindo do céu (primeiro plano)
        const qtdGotas = ehTempestade ? GOTAS_BASE.length : 26;
        ctx.lineWidth = ehTempestade ? 1.8 : 1.4;
        if (ehNeon) {
          ctx.strokeStyle = 'rgba(56, 224, 255, 0.94)';
          ctx.beginPath();
          for (let i = 0; i < qtdGotas; i += 2) {
            const g = GOTAS_BASE[i];
            const px = wx + modPos(g.x - tick * (ehTempestade ? 2.25 : 1.05), ww);
            const py = wy + modPos(g.y + tick * g.vel * (ehTempestade ? 1.55 : 1.05), wh);
            ctx.moveTo(px, py);
            ctx.lineTo(px - (ehTempestade ? 5.2 : 2.6), py + g.len);
          }
          ctx.stroke();

          ctx.strokeStyle = 'rgba(244, 114, 182, 0.90)';
          ctx.beginPath();
          for (let i = 1; i < qtdGotas; i += 2) {
            const g = GOTAS_BASE[i];
            const px = wx + modPos(g.x - tick * (ehTempestade ? 2.25 : 1.05), ww);
            const py = wy + modPos(g.y + tick * g.vel * (ehTempestade ? 1.55 : 1.05), wh);
            ctx.moveTo(px, py);
            ctx.lineTo(px - (ehTempestade ? 5.2 : 2.6), py + g.len);
          }
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(224, 242, 254, 0.92)';
          ctx.beginPath();
          for (let i = 0; i < qtdGotas; i++) {
            const g = GOTAS_BASE[i];
            const px = wx + modPos(g.x - tick * (ehTempestade ? 2.25 : 1.05), ww);
            const py = wy + modPos(g.y + tick * g.vel * (ehTempestade ? 1.55 : 1.05), wh);
            ctx.moveTo(px, py);
            ctx.lineTo(px - (ehTempestade ? 5.2 : 2.6), py + g.len);
          }
          ctx.stroke();
        }

        // Cabeça luminosa em alguns pingos para leitura clara
        for (let i = 0; i < qtdGotas; i += 3) {
          ctx.fillStyle = ehNeon
            ? (i % 2 === 0 ? '#E0F2FE' : '#FDE047')
            : 'rgba(255, 255, 255, 0.85)';
          const g = GOTAS_BASE[i];
          const px = wx + modPos(g.x - tick * (ehTempestade ? 2.25 : 1.05), ww) - (ehTempestade ? 5.2 : 2.6);
          const py = wy + modPos(g.y + tick * g.vel * (ehTempestade ? 1.55 : 1.05), wh) + g.len;
          ctx.fillRect(px - 0.5, py - 1, 1.4, 1.8);
        }

        // Camada 3: Pingos batendo e escorrendo no vidro da janela
        desenharGotasNoVidro(ctx, wx, ww, wy, wh, tick, ehTempestade, j.idx ?? 0, ehNeon);

        // Camada 4: Raio ramificado eventual + clarão na tempestade
        if (eventoRaio && eventoRaio.ativo) {
          ctx.fillStyle = ehNeon
            ? `rgba(192, 132, 252, ${(0.42 * eventoRaio.intensidade).toFixed(3)})`
            : `rgba(224, 242, 254, ${(0.42 * eventoRaio.intensidade).toFixed(3)})`;
          ctx.fillRect(wx, wy, ww, wh);
          if (j.idx === eventoRaio.janelaAlvo) {
            desenharRaioRamificado(ctx, wx + eventoRaio.posX, wy, wh, eventoRaio.hash, eventoRaio.intensidade);
          }
        }
      } else if (efetivo === 'neblina') {
        const grad = ctx.createLinearGradient(0, wy, 0, wy + wh);
        if (ehNeon) {
          grad.addColorStop(0, 'rgba(139, 92, 246, 0.22)');
          grad.addColorStop(1, 'rgba(34, 211, 238, 0.34)');
        } else {
          grad.addColorStop(0, 'rgba(203, 213, 225, 0.25)');
          grad.addColorStop(1, 'rgba(226, 232, 240, 0.55)');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(wx, wy, ww, wh);
      }

      ctx.restore();

      // Onomatopeia editorial discreta no modo Quadrinhos HQ durante trovoada
      if (modoHQ && eventoRaio && eventoRaio.hqTextoAtivo && j.idx === eventoRaio.janelaAlvo) {
        ctx.save();
        ctx.font = '900 italic 11px "Inter", "Arial Black", sans-serif';
        ctx.textAlign = 'center';
        const tx = wx + eventoRaio.posX;
        const ty = wy + wh + 13;
        const textoHq = eventoRaio.ciclo % 2 === 0 ? 'KRA-KOOM!' : 'BOOM!';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#090D16';
        ctx.strokeText(textoHq, tx, ty);
        ctx.fillStyle = '#FEF08A';
        ctx.fillText(textoHq, tx, ty);
        ctx.restore();
      }
    }
  }

  function desenharLuminariasBancadas(ctx, bancadasAtivas, faseDia, tick) {
    const ehEscuro = faseDia === 'entardecer' || faseDia === 'anoitecer';
    if (!ehEscuro) return;

    const intensidade = faseDia === 'anoitecer' ? 0.26 : 0.14;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    if (Array.isArray(bancadasAtivas)) {
      for (const b of bancadasAtivas) {
        const cx = b.x + 56;
        const cy = b.y + 18;
        const raio = b.ativo ? 56 : 36;
        const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, raio);
        const pulse = b.ativo ? (0.04 * Math.sin(tick * 0.08)) : 0;
        grad.addColorStop(0, b.ativo ? `rgba(253, 224, 71, ${(intensidade + pulse).toFixed(3)})` : 'rgba(254, 240, 138, 0.10)');
        grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, raio, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Abajur quente no Lounge
    const lx = 840;
    const ly = 132;
    const gradLounge = ctx.createRadialGradient(lx, ly, 4, lx, ly, 68);
    gradLounge.addColorStop(0, `rgba(251, 191, 36, ${(intensidade * 0.95).toFixed(3)})`);
    gradLounge.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = gradLounge;
    ctx.beginPath();
    ctx.arc(lx, ly, 68, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function desenharFeixesJanela(ctx, faseDia, camX, camRight) {
    const efetivo = obterClimaEfetivo();
    if (efetivo === 'tempestade') return;
    const config = {
      amanhecer: { cor: 'rgba(251, 191, 36, 0.09)', inclina: 46 },
      dia: { cor: 'rgba(255, 251, 235, 0.07)', inclina: 24 },
      entardecer: { cor: 'rgba(249, 115, 22, 0.10)', inclina: -42 },
      anoitecer: { cor: 'rgba(125, 211, 252, 0.055)', inclina: 18 }
    }[faseDia] || { cor: 'rgba(255, 255, 255, 0.06)', inclina: 22 };

    const fatorClima = efetivo === 'chuva' ? 0.45 : (efetivo === 'neblina' ? 0.6 : 1);
    const janelasX = [254, 740, 1436];
    ctx.save();
    ctx.globalAlpha = fatorClima;
    ctx.fillStyle = config.cor;
    for (const wx of janelasX) {
      if (wx + 310 < camX || wx - 60 > camRight) continue;
      ctx.beginPath();
      ctx.moveTo(wx + 8, 70);
      ctx.lineTo(wx + 252, 70);
      ctx.lineTo(wx + 252 + config.inclina, 210);
      ctx.lineTo(wx + 8 + config.inclina, 210);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function desenharReflexosChuvaNeonPiso(ctx, camX = 0, camRight = 1760, tick = 0, ehTempestade = false, movimentoReduzido = false) {
    if (!ctx) return;
    const janelasX = [
      { wx: 254, ww: 260, corA: '34, 211, 238', corB: '232, 121, 249' },
      { wx: 740, ww: 260, corA: '232, 121, 249', corB: '34, 211, 238' },
      { wx: 1436, ww: 260, corA: '167, 139, 250', corB: '34, 211, 238' }
    ];
    const tickEfetivo = movimentoReduzido ? 0 : tick;
    const reforcoRaio = (ehTempestade && intensidadeClaraoTempestade > 0.01) ? (intensidadeClaraoTempestade * 0.10) : 0;
    const alphaBase = (ehTempestade ? 0.22 : 0.16) + reforcoRaio;
    const yTopo = 78;
    const hReflexo = 136;

    ctx.save();
    for (let i = 0; i < janelasX.length; i++) {
      const j = janelasX[i];
      if (j.wx + j.ww < camX || j.wx > camRight) continue;
      const pulse = movimentoReduzido ? 1 : (0.85 + 0.15 * Math.sin(tickEfetivo * 0.07 + i * 1.9));
      const a = Math.min(0.32, alphaBase * pulse);

      // Faixa esquerda ciano/violeta
      const gradA = ctx.createLinearGradient(j.wx, yTopo, j.wx, yTopo + hReflexo);
      gradA.addColorStop(0, `rgba(${j.corA}, ${a.toFixed(3)})`);
      gradA.addColorStop(0.55, `rgba(${j.corA}, ${(a * 0.42).toFixed(3)})`);
      gradA.addColorStop(1, `rgba(${j.corA}, 0)`);
      ctx.fillStyle = gradA;
      ctx.fillRect(j.wx + 6, yTopo, j.ww * 0.56, hReflexo);

      // Faixa direita magenta/ciano
      const gradB = ctx.createLinearGradient(j.wx + j.ww * 0.44, yTopo, j.wx + j.ww * 0.44, yTopo + hReflexo * 0.9);
      gradB.addColorStop(0, `rgba(${j.corB}, ${(a * 0.88).toFixed(3)})`);
      gradB.addColorStop(0.55, `rgba(${j.corB}, ${(a * 0.34).toFixed(3)})`);
      gradB.addColorStop(1, `rgba(${j.corB}, 0)`);
      ctx.fillStyle = gradB;
      ctx.fillRect(j.wx + j.ww * 0.44, yTopo, j.ww * 0.54, hReflexo * 0.9);

      // Listras úmidas especulares sutis no piso (sem shadowBlur)
      for (let s = 0; s < 3; s++) {
        const sx = j.wx + 24 + s * 78 + (movimentoReduzido ? 0 : Math.sin(tickEfetivo * 0.04 + s + i) * 6);
        const sw = 34 - s * 4;
        const sy = yTopo + 18 + s * 22;
        ctx.fillStyle = `rgba(${s % 2 === 0 ? j.corA : j.corB}, ${(a * 0.55).toFixed(3)})`;
        ctx.fillRect(sx, sy, sw, 2.2);
      }
    }
    ctx.restore();
  }

  function desenharIluminacaoAtmosferica(ctx, camX = 0, camY = 0, effW = 1200, effH = 760, faseDia = 'dia', tick = 0, bancadasAtivas = [], modoAnime = false, opcoes = {}) {
    if (!ctx) return;
    const efetivo = obterClimaEfetivo();
    const camRight = camX + effW;
    const ehTempestade = efetivo === 'tempestade';
    const movimentoReduzido = Boolean(opcoes?.movimentoReduzido);

    desenharFeixesJanela(ctx, faseDia, camX, camRight);
    if (modoAnime && (efetivo === 'chuva' || ehTempestade)) {
      desenharReflexosChuvaNeonPiso(ctx, camX, camRight, tick, ehTempestade, movimentoReduzido);
    }
    desenharLuminariasBancadas(ctx, bancadasAtivas, faseDia, tick);

    if (efetivo === 'tempestade' && intensidadeClaraoTempestade > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(224, 242, 254, ${(0.18 * intensidadeClaraoTempestade).toFixed(3)})`;
      ctx.fillRect(camX, camY, effW, effH);
      ctx.restore();
    }

    if (efetivo === 'neblina') {
      ctx.save();
      ctx.fillStyle = 'rgba(226, 232, 240, 0.11)';
      ctx.fillRect(camX, camY, effW, effH);
      for (const p of NEVOA_BASE) {
        const px = ((p.x + tick * p.vel) % 1920) - 80;
        if (px + p.rx < camX || px - p.rx > camRight) continue;
        const grad = ctx.createRadialGradient(px, p.y, 10, px, p.y, p.rx);
        grad.addColorStop(0, 'rgba(241, 245, 249, 0.14)');
        grad.addColorStop(1, 'rgba(241, 245, 249, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(px, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function desenharOverlayCyberpunk(ctx, camX = 0, camY = 0, effW = 1200, effH = 760, tick = 0, bancadasAtivas = []) {
    if (!ctx) return;
    ctx.save();

    // Tonalidade synthwave profunda e contrastada
    ctx.fillStyle = 'rgba(12, 10, 38, 0.24)';
    ctx.fillRect(camX, camY, effW, effH);

    // Grade scanline discreta em neon
    ctx.fillStyle = 'rgba(34, 211, 238, 0.035)';
    for (let sy = Math.floor(camY / 6) * 6; sy < camY + effH; sy += 6) {
      ctx.fillRect(camX, sy, effW, 1);
    }

    // Aura neon pulsante nas divisórias principais
    const pulse = 0.55 + 0.35 * Math.sin(tick * 0.06);
    ctx.strokeStyle = `rgba(34, 211, 238, ${(0.55 * pulse).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(640, 84);
    ctx.lineTo(640, 205);
    ctx.moveTo(640, 285);
    ctx.lineTo(640, 555);
    ctx.moveTo(0, 380);
    ctx.lineTo(1200, 380);
    ctx.stroke();

    // Contornos magenta/ciano nas bancadas ativas
    ctx.globalCompositeOperation = 'screen';
    if (Array.isArray(bancadasAtivas)) {
      for (let i = 0; i < bancadasAtivas.length; i++) {
        const b = bancadasAtivas[i];
        if (!b.ativo) continue;
        const cor = i % 2 === 0 ? 'rgba(34, 211, 238, 0.35)' : 'rgba(232, 121, 249, 0.35)';
        ctx.strokeStyle = cor;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(b.x - 2, b.y - 2, 118, 56);
      }
    }

    // Partículas digitais flutuantes discretas
    for (let i = 0; i < 14; i++) {
      const px = ((i * 131 + tick * 0.35) % 1760);
      const py = 95 + ((i * 67 + Math.sin(tick * 0.04 + i) * 26) % 620);
      if (px < camX || px > camX + effW) continue;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(34, 211, 238, 0.55)' : 'rgba(244, 114, 182, 0.5)';
      ctx.fillRect(px, py, 2.5, 2.5);
    }

    // Vinheta lateral synthwave
    const vig = ctx.createRadialGradient(
      camX + effW / 2,
      camY + effH / 2,
      Math.min(effW, effH) * 0.32,
      camX + effW / 2,
      camY + effH / 2,
      Math.max(effW, effH) * 0.72
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(131, 24, 67, 0.28)');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = vig;
    ctx.fillRect(camX, camY, effW, effH);

    ctx.restore();
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', sincronizarUI);
  }

  const api = {
    MODOS_CLIMA,
    CICLO_TEMPESTADE_TICKS,
    obterClima,
    obterClimaEfetivo,
    obterMetaClima,
    obterEventoRaio,
    definirClima,
    alternarClima,
    atualizarSaudeAmbiente,
    atualizarSaudePorTelemetriaIde,
    obterSaudeAmbiente,
    sincronizarUI,
    desenharClimaJanelas,
    desenharIluminacaoAtmosferica,
    desenharReflexosChuvaNeonPiso,
    desenharOverlayCyberpunk,
    obterUltimoClimaAuto: () => ultimoClimaAuto
  };

  root.GruppeClima = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
