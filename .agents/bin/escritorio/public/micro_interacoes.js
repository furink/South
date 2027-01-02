// ═══════════════════════════════════════════════════════════════════════════
// Micro-Interações Vivas no Mapa do Escritório Virtual (GruppeNexus)
// 1. Mascote/Pet "Pixel" (patrulha, dorme à noite, reage a cliques com ❤️)
// 2. Balões sutis com trecho real da tarefa ativa acima dos agentes trabalhando
// 3. Celebração com confetes coloridos + banner flutuante + fanfarra
// ═══════════════════════════════════════════════════════════════════════════

(function (root) {
  const STATUS_TRABALHO = new Set([
    'codificando',
    'auditando',
    'pesquisando',
    'versionando',
    'testando',
    'planejando',
    'desenhando',
    'revisando'
  ]);

  const CORES_CONFETE = ['#38BDF8', '#FACC15', '#34D399', '#F472B6', '#A78BFA', '#FB923C'];

  const pet = {
    x: 880,
    y: 295,
    targetX: 930,
    targetY: 280,
    dir: 'right',
    estado: 'andando', // 'andando' | 'sentado' | 'dormindo' | 'feliz'
    pausaTimer: 0,
    felizAte: 0,
    cliques: 0,
    pendenciaAtiva: null
  };

  const celebracoes = [];
  const particulasConfete = [];

  function truncarTexto(texto, max = 26) {
    const limpo = String(texto || '').replace(/\s+/g, ' ').trim();
    if (!limpo) return '';
    return limpo.length > max ? `${limpo.slice(0, max - 1)}…` : limpo;
  }

  function escolherProximoDestinoPet() {
    const pontos = [
      { x: 745, y: 195 },
      { x: 840, y: 265 },
      { x: 960, y: 295 },
      { x: 1080, y: 235 },
      { x: 890, y: 340 },
      { x: 705, y: 300 }
    ];
    const escolhido = pontos[Math.floor(Math.random() * pontos.length)];
    pet.targetX = escolhido.x;
    pet.targetY = escolhido.y;
  }

  function detectarPendenciaPrioritaria() {
    if (root.GruppeRalphLive?.isBloqueado?.()) {
      return { tipo: 'ralph', x: 1085, y: 112, balao: '⚠️ Ralph travou!' };
    }
    const qaResumo = root.GruppeQA?.obterResumoVisual?.();
    if (qaResumo && qaResumo.totalRecursos > 0) {
      return { tipo: 'qa', x: 410, y: 196, balao: '🧪 QA pronto!' };
    }
    const pacoteResumo = root.GruppePacotesPainel?.obterResumoAtivo?.();
    if (pacoteResumo && pacoteResumo.restantes > 0) {
      return { tipo: 'pacotes', x: 132, y: 112, balao: `📦 Faltam ${pacoteResumo.restantes}!` };
    }
    return null;
  }

  function atualizarPet(dtScale, faseDia, movimentoReduzido) {
    const agora = Date.now();
    pet.pendenciaAtiva = faseDia === 'anoitecer' ? null : detectarPendenciaPrioritaria();

    if (agora < pet.felizAte) {
      pet.estado = 'feliz';
      return;
    }

    if (faseDia === 'anoitecer') {
      pet.estado = 'dormindo';
      return;
    }

    if (pet.pendenciaAtiva) {
      pet.targetX = pet.pendenciaAtiva.x;
      pet.targetY = pet.pendenciaAtiva.y;
    }

    if (movimentoReduzido) {
      pet.estado = 'sentado';
      return;
    }

    if (!pet.pendenciaAtiva && pet.pausaTimer > 0) {
      pet.pausaTimer -= dtScale;
      pet.estado = 'sentado';
      if (pet.pausaTimer <= 0) {
        escolherProximoDestinoPet();
        pet.estado = 'andando';
      }
      return;
    }

    const dx = pet.targetX - pet.x;
    const dy = pet.targetY - pet.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) {
      if (!pet.pendenciaAtiva) {
        pet.pausaTimer = 95 + Math.floor(Math.random() * 140);
      }
      pet.estado = 'sentado';
      return;
    }

    const vel = (pet.pendenciaAtiva ? 0.95 : 0.55) * dtScale;
    pet.x += (dx / dist) * vel;
    pet.y += (dy / dist) * vel;
    pet.dir = dx >= 0 ? 'right' : 'left';
    pet.estado = 'andando';
  }

  const CORES_BALAO_ANIME = {
    codificando: '#38BDF8',
    auditando: '#34D399',
    testando: '#34D399',
    pesquisando: '#FB923C',
    versionando: '#FB923C',
    planejando: '#C084FC',
    desenhando: '#F472B6',
    revisando: '#E879F9'
  };

  function tracoAngular(ctx, x, y, w, h, slant = 5) {
    ctx.beginPath();
    ctx.moveTo(x + slant, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - slant, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
  }

  function desenharPet(ctx, tick, modoHQ, modoAnime = false) {
    ctx.save();
    const px = Math.round(pet.x);
    const py = Math.round(pet.y);
    const bounce = pet.estado === 'andando'
      ? Math.round(Math.abs(Math.sin(tick * 0.22)) * 2)
      : (pet.estado === 'feliz' ? Math.round(Math.abs(Math.sin(tick * 0.35)) * 4) : 0);

    if (modoAnime) {
      // Halo luminoso discreto no piso (gradiente radial, sem shadowBlur)
      const gradHalo = ctx.createRadialGradient(px, py + 4, 1, px, py + 4, 17);
      gradHalo.addColorStop(0, 'rgba(34, 211, 238, 0.28)');
      gradHalo.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = gradHalo;
      ctx.beginPath();
      ctx.ellipse(px, py + 4, 17, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sombra suave no piso
    ctx.fillStyle = modoAnime ? 'rgba(9, 13, 22, 0.38)' : 'rgba(15, 23, 42, 0.24)';
    ctx.beginPath();
    ctx.ellipse(px, py + 4, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    const corpoY = py - 8 - bounce;
    const flip = pet.dir === 'left' ? -1 : 1;

    ctx.save();
    ctx.translate(px, corpoY);
    ctx.scale(flip, 1);

    if (modoAnime) {
      // ── Skin Cyber-Pet (traço #1E1B4B, visor ciano #22D3EE e coleira luminosa sem shadowBlur) ──
      const corNeon = pet.estado === 'feliz' ? '#E879F9' : '#22D3EE';
      const raboOsc = Math.sin(tick * (pet.estado === 'feliz' ? 0.45 : 0.16)) * 2.5;

      // Rabinho antena angular com ponta neon
      ctx.strokeStyle = '#1E1B4B';
      ctx.lineWidth = 1.6;
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(-6, 1);
      ctx.lineTo(-12, -2 + raboOsc * 0.45);
      ctx.lineTo(-11, 2 + raboOsc * 0.45);
      ctx.lineTo(-6, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = corNeon;
      ctx.beginPath();
      ctx.arc(-12, 0 + raboOsc * 0.45, 2, 0, Math.PI * 2);
      ctx.fill();

      // Corpo mecha-corgi cel-shaded
      ctx.fillStyle = '#312E81';
      ctx.beginPath();
      ctx.roundRect(-7, -3, 14, 10, 3.5);
      ctx.fill();
      ctx.strokeStyle = '#1E1B4B';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Placa ventral + filete ciano
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.roundRect(-3, 1, 8, 5, 2);
      ctx.fill();
      ctx.fillStyle = '#22D3EE';
      ctx.fillRect(-2, 3, 5, 1.2);

      // Cabeça com lineart #1E1B4B
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(5, -5, 6.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1E1B4B';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Destaque especular no topo da cabeça
      ctx.fillStyle = 'rgba(103, 232, 249, 0.35)';
      ctx.beginPath();
      ctx.ellipse(4, -9, 3.5, 1.2, -0.2, 0, Math.PI * 2);
      ctx.fill();

      // Orelhas pontudas mecânicas com detalhe neon
      ctx.fillStyle = '#312E81';
      ctx.strokeStyle = '#1E1B4B';
      ctx.beginPath();
      ctx.moveTo(0.8, -9);
      ctx.lineTo(2.8, -15.5);
      ctx.lineTo(5.8, -10.2);
      ctx.moveTo(5.8, -10.2);
      ctx.lineTo(9.2, -15.5);
      ctx.lineTo(10.2, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#E879F9';
      ctx.beginPath();
      ctx.moveTo(2.2, -10.5);
      ctx.lineTo(3, -13.6);
      ctx.lineTo(4.6, -10.6);
      ctx.closePath();
      ctx.fill();

      // Visor ciano neon
      ctx.fillStyle = '#090D16';
      ctx.beginPath();
      ctx.roundRect(2.2, -8.3, 8.8, 4.4, 1.8);
      ctx.fill();
      ctx.fillStyle = pet.estado === 'dormindo' ? 'rgba(34, 211, 238, 0.38)' : '#22D3EE';
      ctx.beginPath();
      ctx.roundRect(3, -7.6, 7.2, 3, 1.2);
      ctx.fill();
      if (pet.estado === 'dormindo') {
        ctx.fillStyle = '#090D16';
        ctx.fillRect(4.5, -6.2, 4.2, 0.9);
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(6.8, -7.1, 2.2, 0.9);
      }

      // Coleira luminosa discreta + halo suave do pingente (sem shadowBlur)
      const gradColeira = ctx.createRadialGradient(7.2, 0.6, 0.5, 7.2, 0.6, 5.5);
      gradColeira.addColorStop(0, pet.estado === 'feliz' ? 'rgba(232, 121, 249, 0.48)' : 'rgba(34, 211, 238, 0.45)');
      gradColeira.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = gradColeira;
      ctx.beginPath();
      ctx.arc(7.2, 0.6, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = corNeon;
      ctx.fillRect(1, -1, 7.4, 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(7.2, 0.6, 1.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Contorno (mais marcado no modo HQ)
      if (modoHQ) {
        ctx.strokeStyle = '#090D16';
        ctx.lineWidth = 2;
      }

      // Rabinho abanando
      const raboOsc = Math.sin(tick * (pet.estado === 'feliz' ? 0.45 : 0.16)) * 2.5;
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.ellipse(-8, 2 + raboOsc * 0.4, 3.5, 2.2, -0.4, 0, Math.PI * 2);
      ctx.fill();
      if (modoHQ) ctx.stroke();

      // Corpo corgi/gato estilizado "Pixel"
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.roundRect(-7, -3, 14, 10, 4);
      ctx.fill();
      if (modoHQ) ctx.stroke();

      // Barriguinha creme
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.roundRect(-3, 1, 8, 5, 2);
      ctx.fill();

      // Cabeça
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.arc(5, -5, 6.2, 0, Math.PI * 2);
      ctx.fill();
      if (modoHQ) ctx.stroke();

      // Orelhas pontudas
      ctx.beginPath();
      ctx.moveTo(1, -9);
      ctx.lineTo(3, -15);
      ctx.lineTo(6, -10);
      ctx.moveTo(6, -10);
      ctx.lineTo(9, -15);
      ctx.lineTo(10, -8);
      ctx.closePath();
      ctx.fill();
      if (modoHQ) ctx.stroke();

      // Olhos / sono
      ctx.fillStyle = '#0F172A';
      if (pet.estado === 'dormindo') {
        ctx.fillRect(6, -6, 3, 1.2);
      } else {
        ctx.fillRect(7, -7, 2, 2.2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(7.5, -6.8, 0.8, 0.8);
      }

      // Coleira ciano Gruppe
      ctx.fillStyle = '#0EA5E9';
      ctx.fillRect(1, -1, 7, 2);
    }

    ctx.restore();

    // Balãozinho contextual do Pixel (prioriza pendência diegética)
    if (pet.estado === 'feliz') {
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('❤️', px, corpoY - 17 - (bounce * 0.5));
    } else if (pet.estado === 'dormindo') {
      const zY = corpoY - 15 - (tick % 30) * 0.25;
      ctx.fillStyle = modoAnime ? '#22D3EE' : '#93C5FD';
      ctx.font = 'bold 8px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('zZz', px + 8, zY);
    } else if (pet.pendenciaAtiva) {
      const texto = pet.pendenciaAtiva.balao;
      ctx.font = 'bold 8.5px "Inter", sans-serif';
      const w = Math.max(76, ctx.measureText(texto).width + 14);
      const bob = Math.sin(tick * 0.1) * 1.5;
      const by = corpoY - 30 + bob;
      const corBorda = pet.pendenciaAtiva.tipo === 'ralph'
        ? (modoAnime ? '#F43F5E' : '#F87171')
        : (modoAnime ? '#22D3EE' : '#38BDF8');
      ctx.fillStyle = modoAnime ? 'rgba(10, 14, 38, 0.92)' : 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = corBorda;
      ctx.lineWidth = 1.4;
      if (modoAnime) {
        tracoAngular(ctx, px - w / 2, by, w, 17, 4);
      } else {
        ctx.beginPath();
        ctx.roundRect(px - w / 2, by, w, 17, 6);
      }
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'center';
      ctx.fillText(texto, px, by + 11.5);
    }

    // Etiqueta discreta "Pixel"
    if (modoAnime) {
      tracoAngular(ctx, px - 18, py + 6, 36, 11, 3);
      ctx.fillStyle = 'rgba(10, 14, 38, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#67E8F9';
    } else {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.beginPath();
      ctx.roundRect(px - 15, py + 6, 30, 11, 4);
      ctx.fill();
      ctx.fillStyle = '#FDE68A';
    }
    ctx.font = 'bold 7px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PIXEL', px, py + 14);

    ctx.restore();
  }

  function tratarCliquePet(mx, my) {
    const dist = Math.hypot(mx - pet.x, my - (pet.y - 6));
    if (dist <= 22) {
      pet.felizAte = Date.now() + 2600;
      pet.estado = 'feliz';
      pet.cliques += 1;
      root.AudioGBA?.playSelect?.();
      const pend = pet.pendenciaAtiva || detectarPendenciaPrioritaria();
      if (pend) {
        if (pend.tipo === 'ralph') {
          if (typeof root.GruppeRalphLive?.abrirModalHandoff === 'function') {
            root.GruppeRalphLive.abrirModalHandoff();
          } else {
            root.GruppeNexusUI?.abrirNexusPC?.('ralph');
          }
        } else if (pend.tipo === 'qa') {
          root.GruppeQA?.abrirModal?.();
        } else if (pend.tipo === 'pacotes') {
          root.GruppeNexusUI?.abrirNexusPC?.('pacotes');
        }
      } else {
        dispararCelebracao(pet.x, pet.y - 16, 'Pixel feliz! ❤️', { silencio: true, qtdParticulas: 10 });
      }
      return true;
    }
    return false;
  }

  function dispararCelebracao(x = 600, y = 240, rotulo = 'Entrega concluída!', opcoes = {}) {
    const qtd = opcoes.qtdParticulas || 26;
    for (let i = 0; i < qtd; i++) {
      const ang = -Math.PI + Math.random() * Math.PI * 2;
      const vel = 1.4 + Math.random() * 2.8;
      particulasConfete.push({
        x,
        y,
        vx: Math.cos(ang) * vel,
        vy: Math.sin(ang) * vel - 2.2,
        cor: CORES_CONFETE[i % CORES_CONFETE.length],
        tam: 3 + (i % 3),
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.3,
        vida: 95 + Math.floor(Math.random() * 40),
        vidaMax: 135
      });
    }

    if (rotulo) {
      celebracoes.push({
        x,
        y: y - 24,
        rotulo: String(rotulo),
        expiresAt: Date.now() + 3000
      });
    }

    if (!opcoes.silencio) {
      root.AudioGBA?.playSplashChime?.();
    }
  }

  function atualizarERenderizarCelebracoes(ctx, dtScale = 1) {
    if (!ctx) return;

    // Atualiza e renderiza confetes
    for (let i = particulasConfete.length - 1; i >= 0; i--) {
      const p = particulasConfete[i];
      p.x += p.vx * dtScale;
      p.y += p.vy * dtScale;
      p.vy += 0.08 * dtScale;
      p.rot += p.vrot * dtScale;
      p.vida -= dtScale;
      if (p.vida <= 0) {
        particulasConfete.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.vida / p.vidaMax));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.cor;
      ctx.fillRect(-p.tam / 2, -p.tam / 2, p.tam, p.tam * 0.7);
      ctx.restore();
    }

    // Renderiza banners flutuantes de conquista
    const agora = Date.now();
    for (let i = celebracoes.length - 1; i >= 0; i--) {
      const c = celebracoes[i];
      const restante = c.expiresAt - agora;
      if (restante <= 0) {
        celebracoes.splice(i, 1);
        continue;
      }
      const alpha = Math.min(1, restante / 600);
      const floatY = c.y - ((3000 - restante) * 0.012);
      const texto = `🏆 ${c.rotulo}`;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 10px "Inter", sans-serif';
      const w = Math.max(110, Math.min(240, ctx.measureText(texto).width + 20));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(c.x - w / 2, floatY - 14, w, 22, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FEF08A';
      ctx.textAlign = 'center';
      ctx.fillText(texto, c.x, floatY + 1);
      ctx.restore();
    }
  }

  function desenharBaloesTarefaAtiva(ctx, agentesRender, estadoAtual, agenteSelecionadoId, hoveredAgentId, tick = 0, modoAnime = false) {
    if (!ctx || !agentesRender || !estadoAtual?.colaboradores) return;

    const bob = Math.sin(tick * 0.08) * 1.4;
    for (const [id, ag] of Object.entries(agentesRender)) {
      if (id === agenteSelecionadoId || id === hoveredAgentId) continue;
      const colab = estadoAtual.colaboradores[id];
      if (!colab) continue;
      const status = String(colab.status || '').toLowerCase();
      if (!STATUS_TRABALHO.has(status)) continue;
      const trecho = truncarTexto(colab.tarefa_atual, 24);
      if (!trecho || /aguardando/i.test(trecho)) continue;

      const ax = Math.round(ag.renderX ?? ag.x ?? 0);
      const ay = Math.round((ag.renderY ?? ag.y ?? 0) - 52 + bob);

      ctx.save();
      if (modoAnime) {
        ctx.font = '600 7.8px "JetBrains Mono", monospace';
        const largura = Math.min(156, Math.max(64, ctx.measureText(trecho).width + 20));
        const bx = Math.round(ax - largura / 2);
        const by = Math.round(ay - 13);
        const corNeon = CORES_BALAO_ANIME[status] || '#22D3EE';

        tracoAngular(ctx, bx, by, largura, 16, 4);
        ctx.fillStyle = 'rgba(10, 14, 38, 0.88)';
        ctx.fill();
        ctx.strokeStyle = corNeon;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Filete lateral neon idêntico aos crachás Anime Cyberpunk
        ctx.fillStyle = corNeon;
        ctx.fillRect(bx + 4, by + 3, 2, 10);

        // Pontinha angular discreta
        ctx.fillStyle = 'rgba(10, 14, 38, 0.88)';
        ctx.beginPath();
        ctx.moveTo(ax - 3.5, by + 16);
        ctx.lineTo(ax + 3.5, by + 16);
        ctx.lineTo(ax, by + 20);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = corNeon;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ax - 3.5, by + 16);
        ctx.lineTo(ax, by + 20);
        ctx.lineTo(ax + 3.5, by + 16);
        ctx.stroke();

        ctx.fillStyle = '#F1F5F9';
        ctx.textAlign = 'center';
        ctx.fillText(trecho, ax + 2, by + 10.5);
      } else {
        ctx.font = '600 8px "Inter", sans-serif';
        const largura = Math.min(148, Math.max(58, ctx.measureText(trecho).width + 14));
        const bx = ax - largura / 2;
        const by = ay - 12;

        ctx.fillStyle = 'rgba(15, 23, 42, 0.80)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(bx, by, largura, 15, 5);
        ctx.fill();
        ctx.stroke();

        // Pontinha do balão
        ctx.fillStyle = 'rgba(15, 23, 42, 0.80)';
        ctx.beginPath();
        ctx.moveTo(ax - 3, by + 15);
        ctx.lineTo(ax + 3, by + 15);
        ctx.lineTo(ax, by + 19);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#E0F2FE';
        ctx.textAlign = 'center';
        ctx.fillText(trecho, ax, by + 10.5);
      }
      ctx.restore();
    }
  }

  function atualizarERenderizar(ctx, params = {}) {
    const {
      dtScale = 1,
      tick = 0,
      faseDia = 'dia',
      modoHQ = false,
      modoAnime = false,
      movimentoReduzido = false,
      agentesRender = {},
      estadoAtual = {},
      agenteSelecionadoId = null,
      hoveredAgentId = null,
      camX = 0,
      camRight = 1760
    } = params;

    atualizarPet(dtScale, faseDia, movimentoReduzido);
    if (pet.x + 28 >= camX && pet.x - 28 <= camRight) {
      desenharPet(ctx, tick, modoHQ, modoAnime);
    }
    desenharBaloesTarefaAtiva(ctx, agentesRender, estadoAtual, agenteSelecionadoId, hoveredAgentId, tick, modoAnime);
    atualizarERenderizarCelebracoes(ctx, dtScale);
  }

  function obterEstadoPet() {
    return { ...pet };
  }

  const api = {
    atualizarERenderizar,
    desenharPet,
    desenharBaloesTarefaAtiva,
    dispararCelebracao,
    atualizarERenderizarCelebracoes,
    detectarPendenciaPrioritaria,
    tratarCliquePet,
    obterEstadoPet
  };

  root.GruppeMicroInteracoes = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
