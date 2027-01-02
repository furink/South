// ═══════════════════════════════════════════════════════════════════════════
// Orquestrador de Interface Onda 4.5 — GruppeNexus UX "Game Feel"
// Popovers Topbar, Mini-Dock, Dock Inferior Retrátil, Modal Nexus PC,
// Dropdown Cenários, Sidebar Recolhível, Mini-Feed RPG, Modo Foco e Atalhos.
// ═══════════════════════════════════════════════════════════════════════════

(function () {
  const STORAGE_SIDEBAR = 'gruppenexus_sidebar_recolhida';
  const STORAGE_CRT = 'gruppenexus_pc_scanlines';

  const uiEstado = {
    dockNivel: 0, // 0 = recolhido, 1 = compacto (~240px), 2 = expandido (~380px)
    dockAba: 'comms', // 'comms' | 'atividades'
    filtroFeed: 'todos',
    naoLidasDock: 0,
    pcAberto: false,
    pcAba: 'console', // 'inbox' | 'console' | 'comms'
    modoFoco: false,
    cenarioAtivo: null,
    sidebarRecolhida: (() => {
      try { return localStorage.getItem(STORAGE_SIDEBAR) === '1'; } catch { return false; }
    })(),
    scanlinesCrt: (() => {
      try { return localStorage.getItem(STORAGE_CRT) === '1'; } catch { return false; }
    })()
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isCampoTextoAtivo(target) {
    if (!target) return false;
    const tag = (target.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(target.isContentEditable);
  }

  // ── 1. Popovers da Topbar (Cena & Áudio) e Barra de Salas (Cenários) ──────
  function fecharPopovers() {
    document.getElementById('cenaAudioPopover')?.classList.add('hidden');
    document.getElementById('btnCenaAudio')?.setAttribute('aria-expanded', 'false');
    document.getElementById('cenariosPopover')?.classList.add('hidden');
    document.getElementById('btnCenariosDropdown')?.setAttribute('aria-expanded', 'false');
  }

  function alternarPopover(btnId, popId) {
    const btn = document.getElementById(btnId);
    const pop = document.getElementById(popId);
    if (!btn || !pop) return;
    const vaiAbrir = pop.classList.contains('hidden');
    fecharPopovers();
    if (vaiAbrir) {
      pop.classList.remove('hidden');
      btn.setAttribute('aria-expanded', 'true');
      window.AudioGBA?.playSelect?.();
    }
  }

  // ── 2. Mini-Dock de Enquadramento / Zoom ──────────────────────────────────
  function atualizarZoomIndicador(zoom) {
    const label = document.getElementById('miniDockZoomPct');
    if (label) {
      label.textContent = `${Math.round((zoom || 1) * 100)}%`;
    }
  }

  function alterarZoomPasso(delta) {
    const atual = window.GruppeEngineAPI?.obterEstadoCamera?.()?.targetZoom ?? 1;
    const novo = window.GruppeEngineAPI?.ajustarZoom?.(atual + delta);
    if (typeof novo === 'number') {
      atualizarZoomIndicador(novo);
      window.AudioGBA?.playSelect?.();
    }
  }

  // ── 3. Sidebar Direita Recolhível (Squad Roster) ──────────────────────────
  function aplicarEstadoSidebar() {
    const sidebar = document.getElementById('sidebarCrachas');
    const btn = document.getElementById('btnToggleSidebar');
    if (!sidebar) return;
    const recolhida = uiEstado.sidebarRecolhida || uiEstado.modoFoco;
    sidebar.classList.toggle('recolhida', recolhida);
    if (btn) {
      btn.textContent = recolhida ? '«' : '»';
      btn.setAttribute('aria-expanded', String(!recolhida));
      btn.title = recolhida ? 'Expandir painel de colaboradores' : 'Recolher painel de colaboradores';
    }
  }

  function alternarSidebar() {
    if (uiEstado.modoFoco) {
      definirModoFoco(false);
    }
    uiEstado.sidebarRecolhida = !uiEstado.sidebarRecolhida;
    try { localStorage.setItem(STORAGE_SIDEBAR, uiEstado.sidebarRecolhida ? '1' : '0'); } catch {}
    aplicarEstadoSidebar();
    window.AudioGBA?.playSelect?.();
  }

  // ── 4. Dock Inferior Retrátil (Comms Ao Vivo & Registro de Atividades) ────
  function aplicarEstadoDock() {
    const dock = document.getElementById('bottomDock');
    const btnExp = document.getElementById('btnToggleDock');
    if (!dock) return;
    const nivelEfetivo = uiEstado.modoFoco ? 0 : uiEstado.dockNivel;
    dock.dataset.nivel = String(nivelEfetivo);
    dock.classList.toggle('expandido', nivelEfetivo > 0);
    dock.classList.toggle('nivel-2', nivelEfetivo === 2);
    if (nivelEfetivo === 0) {
      dock.style.height = '';
    }
    if (btnExp) {
      btnExp.textContent = nivelEfetivo === 0 ? '▲' : (nivelEfetivo === 1 ? '⤢' : '▼');
      btnExp.title = nivelEfetivo === 0 ? 'Expandir painel inferior' : 'Recolher painel inferior';
      btnExp.setAttribute('aria-expanded', String(nivelEfetivo > 0));
    }
    if (nivelEfetivo > 0) {
      uiEstado.naoLidasDock = 0;
      atualizarBadgeNaoLidas();
      if (uiEstado.dockAba === 'comms') {
        window.GruppeLiveChat?.rolarParaUltimaMensagem?.('dock', { smooth: true, force: true });
      }
    }
  }

  function alternarDock(nivelForcado = null) {
    if (uiEstado.modoFoco && nivelForcado !== 0) {
      definirModoFoco(false);
    }
    if (typeof nivelForcado === 'number') {
      uiEstado.dockNivel = Math.max(0, Math.min(2, nivelForcado));
    } else {
      uiEstado.dockNivel = uiEstado.dockNivel === 0 ? 1 : (uiEstado.dockNivel === 1 ? 2 : 0);
    }
    aplicarEstadoDock();
    window.AudioGBA?.playSelect?.();
  }

  function alternarAbaDock(aba) {
    uiEstado.dockAba = ['comms', 'atividades', 'ralph'].includes(aba) ? aba : 'comms';
    document.getElementById('dockTabBtnComms')?.classList.toggle('ativo', uiEstado.dockAba === 'comms');
    document.getElementById('dockTabBtnAtividades')?.classList.toggle('ativo', uiEstado.dockAba === 'atividades');
    document.getElementById('dockTabBtnRalph')?.classList.toggle('ativo', uiEstado.dockAba === 'ralph');
    document.getElementById('dockPaneComms')?.classList.toggle('hidden', uiEstado.dockAba !== 'comms');
    document.getElementById('dockPaneAtividades')?.classList.toggle('hidden', uiEstado.dockAba !== 'atividades');
    document.getElementById('dockPaneRalph')?.classList.toggle('hidden', uiEstado.dockAba !== 'ralph');
    if (uiEstado.dockNivel === 0) {
      alternarDock(1);
    }
    if (uiEstado.dockAba === 'comms') {
      window.GruppeLiveChat?.rolarParaUltimaMensagem?.('dock', { smooth: true, force: true });
    } else if (uiEstado.dockAba === 'atividades') {
      window.GruppeEngineAPI?.reRenderizarFeed?.();
    } else if (uiEstado.dockAba === 'ralph') {
      window.GruppeRalphLive?.renderizarTodas?.();
    }
  }

  function definirFiltroFeed(agenteId) {
    uiEstado.filtroFeed = agenteId || 'todos';
    document.querySelectorAll('.feed-filter-chip').forEach((btn) => {
      btn.classList.toggle('ativo', btn.getAttribute('data-agente') === uiEstado.filtroFeed);
    });
    window.GruppeEngineAPI?.reRenderizarFeed?.();
  }

  function atualizarBadgeNaoLidas() {
    const badge = document.getElementById('dockUnreadBadge');
    if (!badge) return;
    if (uiEstado.naoLidasDock > 0 && uiEstado.dockNivel === 0) {
      badge.textContent = String(uiEstado.naoLidasDock > 99 ? '99+' : uiEstado.naoLidasDock);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  function atualizarPreviewDock(texto) {
    const el = document.getElementById('dockPreviewText');
    if (el && texto) {
      el.textContent = texto;
    }
  }

  // ── 5. Mini-Feed Temporário RPG no Palco (quando Dock estiver recolhido) ──
  function exibirToastMiniFeed({ icone = '📡', autor = 'SISTEMA', texto = '' } = {}) {
    const container = document.getElementById('rpgMiniFeed');
    if (!container || !texto) return;
    const item = document.createElement('div');
    item.className = 'rpg-mini-toast';
    item.innerHTML = `<span class="rpg-mini-icon">${esc(icone)}</span><span class="rpg-mini-author">${esc(autor)}</span><span class="rpg-mini-text">${esc(texto)}</span>`;
    container.appendChild(item);
    while (container.children.length > 3) {
      container.firstElementChild?.remove();
    }
    setTimeout(() => {
      item.classList.add('saindo');
      setTimeout(() => item.remove(), 260);
    }, 4000);
  }

  function notificarEventoDock(evento) {
    if (!evento || !evento.texto) return;
    atualizarPreviewDock(`${evento.autor}: ${evento.texto}`);
    if (uiEstado.dockNivel === 0 || uiEstado.modoFoco) {
      uiEstado.naoLidasDock += 1;
      atualizarBadgeNaoLidas();
      exibirToastMiniFeed(evento);
    }
  }

  // ── 6. Modal Diegético Nexus PC (Workstation de Comandos) ─────────────────
  function alternarAbaNexusPC(aba) {
    uiEstado.pcAba = ['inbox', 'console', 'comms', 'ralph', 'telemetria', 'pacotes', 'git'].includes(aba) ? aba : 'console';
    document.querySelectorAll('.pc-tab-btn').forEach((b) => {
      b.classList.toggle('ativo', b.getAttribute('data-pc-tab') === uiEstado.pcAba);
    });
    document.getElementById('pcPaneInbox')?.classList.toggle('hidden', uiEstado.pcAba !== 'inbox');
    document.getElementById('pcPaneConsole')?.classList.toggle('hidden', uiEstado.pcAba !== 'console');
    document.getElementById('pcPaneComms')?.classList.toggle('hidden', uiEstado.pcAba !== 'comms');
    document.getElementById('pcPaneRalph')?.classList.toggle('hidden', uiEstado.pcAba !== 'ralph');
    document.getElementById('pcPaneTelemetria')?.classList.toggle('hidden', uiEstado.pcAba !== 'telemetria');
    document.getElementById('pcPanePacotes')?.classList.toggle('hidden', uiEstado.pcAba !== 'pacotes');
    document.getElementById('pcPaneGit')?.classList.toggle('hidden', uiEstado.pcAba !== 'git');
    if (uiEstado.pcAba === 'comms' && uiEstado.pcAberto) {
      window.GruppeLiveChat?.rolarParaUltimaMensagem?.('pc', { smooth: true, force: true });
    } else if (uiEstado.pcAba === 'ralph') {
      window.GruppeRalphLive?.renderizarTodas?.();
    } else if (uiEstado.pcAba === 'telemetria') {
      window.GruppeTelemetria?.renderizar?.();
    } else if (uiEstado.pcAba === 'pacotes') {
      window.GruppePacotesPainel?.carregar?.();
    } else if (uiEstado.pcAba === 'git') {
      window.GruppeGitPainel?.carregar?.();
    }
    window.AudioGBA?.playKeyClick?.();
  }

  function abrirNexusPC(abaInicial = null) {
    fecharPopovers();
    const modal = document.getElementById('nexusPcModal');
    if (!modal) return;
    uiEstado.pcAberto = true;
    modal.classList.remove('hidden');
    if (abaInicial) {
      alternarAbaNexusPC(abaInicial);
    } else {
      alternarAbaNexusPC(uiEstado.pcAba);
    }
    window.AudioGBA?.playPcBoot?.();
  }

  function fecharNexusPC() {
    const modal = document.getElementById('nexusPcModal');
    if (!modal || !uiEstado.pcAberto) return;
    uiEstado.pcAberto = false;
    modal.classList.add('hidden');
    window.AudioGBA?.playKeyClick?.();
  }

  function alternarScanlinesCRT() {
    uiEstado.scanlinesCrt = !uiEstado.scanlinesCrt;
    try { localStorage.setItem(STORAGE_CRT, uiEstado.scanlinesCrt ? '1' : '0'); } catch {}
    document.getElementById('nexusPcScreen')?.classList.toggle('crt-scanlines', uiEstado.scanlinesCrt);
    document.getElementById('btnPcCrtToggle')?.classList.toggle('ativo', uiEstado.scanlinesCrt);
    window.AudioGBA?.playKeyClick?.();
  }

  async function acionarMacroNexusPC(macro) {
    window.AudioGBA?.playKeyClick?.();
    const ledLoop = document.getElementById('pcLedLoop');
    if (ledLoop) ledLoop.classList.add('busy');

    try {
      if (macro === 'qa-quest-log') {
        fecharNexusPC();
        window.GruppeQA?.abrirModal?.();
        return;
      }
      if (macro === 'ler-inbox') {
        alternarAbaNexusPC('inbox');
        if (window.GruppeLiveChat?.enviarMensagemChatAoVivo) {
          await window.GruppeLiveChat.enviarMensagemChatAoVivo(null, { texto: '/ler-inbox', personaId: 'AGT-006' });
        }
        window.AudioGBA?.playSuccessFanfare?.();
        window.GruppeEngineAPI?.dispararEmoteAgente?.('AGT-006', '💡');
        return;
      }

      const mapa = {
        'verify-heal': '/loop',
        evals: '/evals',
        'sync-harness': '/sync-harness',
        'auditar-docs': '/auditar'
      };
      const cmd = mapa[macro];
      if (!cmd) return;

      alternarAbaNexusPC('console');
      if (typeof window.executarAtalhoConsole === 'function') {
        await window.executarAtalhoConsole(cmd);
        window.AudioGBA?.playSuccessFanfare?.();
        window.GruppeEngineAPI?.dispararEmoteAgente?.('AGT-002', '✅');
      } else {
        const res = await fetch('/api/comando', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entrada: cmd })
        });
        const ok = res.ok;
        if (ok) {
          window.AudioGBA?.playSuccessFanfare?.();
          window.GruppeEngineAPI?.dispararEmoteAgente?.('AGT-002', '✅');
        } else {
          window.AudioGBA?.playErrorBuzz?.();
          window.GruppeEngineAPI?.dispararEmoteAgente?.('AGT-002', '⚠️');
        }
      }
    } catch {
      window.AudioGBA?.playErrorBuzz?.();
    } finally {
      if (ledLoop) ledLoop.classList.remove('busy');
    }
  }

  // ── 7. Dropdown Cenários ──────────────────────────────────────────────────
  function acionarCenarioDropdown(cenario) {
    uiEstado.cenarioAtivo = cenario;
    document.querySelectorAll('#cenariosPopover [data-cenario]').forEach((b) => {
      b.classList.toggle('ativo', b.getAttribute('data-cenario') === cenario);
    });
    const dot = document.getElementById('cenariosActiveDot');
    if (dot) dot.classList.remove('hidden');
    fecharPopovers();
    if (typeof window.simular === 'function') {
      window.simular(cenario);
    }
  }

  // ── 8. Modo Foco (F) ──────────────────────────────────────────────────────
  function definirModoFoco(ativo) {
    uiEstado.modoFoco = Boolean(ativo);
    document.body.classList.toggle('modo-foco', uiEstado.modoFoco);
    const btn = document.getElementById('btnModoFoco');
    if (btn) {
      btn.classList.toggle('ia-ativa', uiEstado.modoFoco);
      btn.setAttribute('aria-pressed', String(uiEstado.modoFoco));
    }
    aplicarEstadoSidebar();
    aplicarEstadoDock();
  }

  function alternarModoFoco() {
    definirModoFoco(!uiEstado.modoFoco);
    window.AudioGBA?.playSelect?.();
  }

  // ── 9. Resize vertical do Dock Inferior ───────────────────────────────────
  function configurarResizeDock() {
    const handle = document.getElementById('dockResizeHandle');
    const dock = document.getElementById('bottomDock');
    if (!handle || !dock) return;
    let resizing = false;
    let startY = 0;
    let startH = 0;

    handle.addEventListener('pointerdown', (e) => {
      if (uiEstado.dockNivel === 0) alternarDock(1);
      resizing = true;
      startY = e.clientY;
      startH = dock.getBoundingClientRect().height;
      try { handle.setPointerCapture(e.pointerId); } catch {}
    });

    handle.addEventListener('pointermove', (e) => {
      if (!resizing) return;
      const novaH = Math.max(150, Math.min(window.innerHeight * 0.62, startH + (startY - e.clientY)));
      dock.style.height = `${Math.round(novaH)}px`;
    });

    const parar = () => { resizing = false; };
    handle.addEventListener('pointerup', parar);
    handle.addEventListener('pointercancel', parar);
  }

  // ── 10. Atalhos de Teclado Inteligentes ───────────────────────────────────
  function configurarAtalhosTeclado() {
    const mapaSalas = {
      '1': 'engenharia',
      '2': 'reuniao',
      '3': 'lounge',
      '4': 'boxe',
      '5': 'dormitorio'
    };

    window.addEventListener('keydown', (e) => {
      // Ctrl+` sempre alterna o Dock Inferior
      if ((e.ctrlKey || e.metaKey) && (e.key === '`' || e.code === 'Backquote')) {
        e.preventDefault();
        alternarDock();
        return;
      }

      if (e.key === 'Escape') {
        fecharPopovers();
        fecharNexusPC();
        window.GruppeQA?.fecharModal?.();
        window.GruppeLotes?.fecharModal?.();
        window.GruppeKanban?.fechar?.();
        window.GruppeRalphLive?.fecharModalHandoff?.();
        if (typeof window.fecharTrainerCard === 'function') window.fecharTrainerCard();
        return;
      }

      if (isCampoTextoAtivo(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;

      if (mapaSalas[e.key]) {
        e.preventDefault();
        window.GruppeEngineAPI?.focarComodo?.(mapaSalas[e.key]);
        return;
      }
      if (e.key === '0' || e.key === 'Home') {
        e.preventDefault();
        window.GruppeEngineAPI?.voltarVisaoInicial?.();
        return;
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        alterarZoomPasso(0.15);
        return;
      }
      if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        alterarZoomPasso(-0.15);
        return;
      }
      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        if (uiEstado.pcAberto) fecharNexusPC();
        else abrirNexusPC();
        return;
      }
      if (e.key === 'q' || e.key === 'Q') {
        if (window.GruppeQA?.isHabilitado?.()) {
          e.preventDefault();
          if (window.GruppeQA?.isModalAberto?.()) window.GruppeQA.fecharModal();
          else window.GruppeQA.abrirModal();
        }
        return;
      }
      if (e.key === 'l' || e.key === 'L') {
        if (window.GruppeLotes?.isHabilitado?.()) {
          e.preventDefault();
          if (window.GruppeLotes.isModalAberto()) window.GruppeLotes.fecharModal();
          else window.GruppeLotes.abrirModal();
        }
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        alternarModoFoco();
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        window.GruppeMusicaAmbiente?.alternar?.();
        return;
      }
      if (e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        window.GruppeClima?.alternarClima?.();
      }
    });
  }

  async function despacharParaIdeOuInbox({ texto, persona = 'AGT-001', source = 'nexus_ui', rotulo = 'Comando' } = {}) {
    try {
      const statusResp = await fetch('/api/ide/status', { cache: 'no-store' });
      const ideStatus = statusResp.ok ? await statusResp.json() : { connected: false };

      if (ideStatus && ideStatus.connected) {
        const resp = await fetch('/api/chat/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: texto, personaId: persona, source })
        });
        if (!resp.ok) throw new Error('Falha ao enviar para a IDE');
        window.AudioGBA?.playSelect?.();
        return { ok: true, canal: 'ide', mensagem: `🚀 ${rotulo} enviado para o chat da IDE!` };
      }

      const inboxResp = await fetch('/api/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto, persona })
      });
      if (!inboxResp.ok) throw new Error('Falha ao enviar para a Inbox');
      window.AudioGBA?.playSelect?.();
      return { ok: true, canal: 'inbox', mensagem: `📥 ${rotulo} adicionado à Inbox (IDE desconectada).` };
    } catch {
      return { ok: false, canal: null, mensagem: `Não foi possível enviar ${rotulo}.` };
    }
  }

  function ativarModoFocoImersivo() {
    definirModoFoco(true);
    fecharPopovers();
    window.GruppeMusicaAmbiente?.ativarPresetFoco?.();
  }

  function aplicarPreferenciasExtensao(prefs = {}) {
    if (!prefs || typeof prefs !== 'object') return;
    window.GruppeEngineAPI?.aplicarPreferenciasExternas?.(prefs);
    // Aplicar clima antes da música para sincronizar a chuva procedural imediatamente
    if (typeof prefs.weatherMode === 'string' && prefs.weatherMode) {
      window.GruppeClima?.definirClima?.(prefs.weatherMode);
    }
    if (typeof prefs.musicMode === 'string' && prefs.musicMode) {
      window.GruppeMusicaAmbiente?.definirModo?.(prefs.musicMode);
    }
  }

  function abrirPainelExterno(payload = {}) {
    if (!payload || typeof payload !== 'object') return false;
    const alvo = String(payload.panel || payload.painel || '').trim();
    const aba = typeof (payload.tab ?? payload.aba) === 'string' ? String(payload.tab ?? payload.aba).trim() : '';
    const filtro = typeof (payload.filtro ?? payload.filter) === 'string' ? String(payload.filtro ?? payload.filter).trim() : '';
    switch (alvo) {
      case 'kanban':
        fecharPopovers();
        fecharNexusPC();
        if (filtro && typeof window.GruppeKanban?.abrirComFiltro === 'function') {
          window.GruppeKanban.abrirComFiltro(filtro);
        } else {
          window.GruppeKanban?.abrir?.();
        }
        return true;
      case 'nexusPc':
      case 'nexus-pc':
      case 'nexus_pc':
      case 'pc':
        abrirNexusPC(aba || null);
        return true;
      case 'git':
      case 'pacotes':
      case 'telemetria':
      case 'inbox':
      case 'console':
      case 'comms':
      case 'ralph':
        abrirNexusPC(alvo);
        return true;
      case 'qa':
      case 'qa-quest-log':
        fecharPopovers();
        fecharNexusPC();
        window.GruppeQA?.abrirModal?.();
        return true;
      case 'lotes':
        fecharPopovers();
        fecharNexusPC();
        window.GruppeLotes?.abrirModal?.();
        return true;
      case 'foco-imersivo':
      case 'focoImersivo':
      case 'immersiveFocus':
        ativarModoFocoImersivo();
        return true;
      case 'dock':
        alternarAbaDock(aba || 'comms');
        return true;
      default:
        return false;
    }
  }

  // ── 11. Inicialização & Integração com Extensão .vsix ─────────────────────
  function inicializar() {
    // Slider de volume (0-100%)
    const volSlider = document.getElementById('audioVolumeSlider');
    const volLabel = document.getElementById('audioVolumePct');
    if (volSlider) {
      const inicial = window.GruppeEngineAPI?.obterVolumeAudio?.() ?? 70;
      volSlider.value = String(inicial);
      if (volLabel) volLabel.textContent = `${inicial}%`;
      volSlider.addEventListener('input', () => {
        const val = window.GruppeEngineAPI?.definirVolumeAudio?.(Number(volSlider.value)) ?? Number(volSlider.value);
        if (volLabel) volLabel.textContent = `${val}%`;
      });
    }

    // Popovers
    document.getElementById('btnCenaAudio')?.addEventListener('click', (e) => {
      e.stopPropagation();
      alternarPopover('btnCenaAudio', 'cenaAudioPopover');
    });
    document.getElementById('btnCenariosDropdown')?.addEventListener('click', (e) => {
      e.stopPropagation();
      alternarPopover('btnCenariosDropdown', 'cenariosPopover');
    });
    document.addEventListener('click', (e) => {
      const insideCena = e.target?.closest?.('#cenaAudioPopover, #btnCenaAudio');
      const insideCen = e.target?.closest?.('#cenariosPopover, #btnCenariosDropdown');
      if (!insideCena && !insideCen) fecharPopovers();
    });

    // Modal Nexus PC (fechar ao clicar no backdrop)
    document.getElementById('nexusPcModal')?.addEventListener('click', (e) => {
      if (e.target && e.target.id === 'nexusPcModal') fecharNexusPC();
    });
    if (uiEstado.scanlinesCrt) {
      document.getElementById('nexusPcScreen')?.classList.add('crt-scanlines');
      document.getElementById('btnPcCrtToggle')?.classList.add('ativo');
    }

    // Comms Ampliado no Nexus PC
    document.getElementById('pcCommsForm')?.addEventListener('submit', (ev) => {
      window.GruppeLiveChat?.enviarMensagemChatAoVivo?.(ev, {
        inputEl: document.getElementById('pcCommsInput'),
        selectEl: document.getElementById('pcCommsPersona'),
        btnEl: document.getElementById('btnPcCommsSend')
      });
    });

    // Preferências e comandos de painel enviados pela extensão .vsix via postMessage
    window.addEventListener('message', (event) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'gruppenexus:applyPreferences') {
        aplicarPreferenciasExtensao(data.preferences || {});
      } else if (data.type === 'gruppenexus:openPanel') {
        if (data.preferences && typeof data.preferences === 'object') {
          aplicarPreferenciasExtensao(data.preferences);
        }
        abrirPainelExterno(data);
      }
    });

    aplicarEstadoSidebar();
    aplicarEstadoDock();
    atualizarZoomIndicador(1);
    configurarResizeDock();
    configurarAtalhosTeclado();
  }

  window.GruppeNexusUI = {
    abrirNexusPC,
    fecharNexusPC,
    alternarAbaNexusPC,
    alternarScanlinesCRT,
    acionarMacroNexusPC,
    alternarDock,
    alternarAbaDock,
    definirFiltroFeed,
    obterFiltroFeed: () => uiEstado.filtroFeed,
    alternarSidebar,
    alternarModoFoco,
    alterarZoomPasso,
    atualizarZoomIndicador,
    atualizarPreviewDock,
    notificarEventoDock,
    acionarCenarioDropdown,
    fecharPopovers,
    esc,
    despacharParaIdeOuInbox,
    ativarModoFocoImersivo,
    aplicarPreferenciasExtensao,
    abrirPainelExterno
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializar);
  } else {
    inicializar();
  }
})();
