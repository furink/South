/* Live Chat Mirror, Prompt Injection Bridge, Markdown Render & Deep-Links (Ondas 4 e 4.5). */
(function () {
  const MAX_BALAO_MS = 9500;
  const FILE_LINK_REGEX = /\b((?:src|scripts|tests|extensions|project_docs|\.agents)\/[A-Za-z0-9_.\-/]+\.[A-Za-z0-9]+)(?::(\d+))?\b/g;
  const AVATARES_PERSONA = {
    'AGT-001': '🛠️',
    'AGT-002': '🔍',
    'AGT-003': '📋',
    'AGT-004': '🏛️',
    'AGT-005': '🎨',
    'AGT-006': '📱',
    'AGT-007': '🔎'
  };

  const estado = {
    mensagens: [],
    ideBridge: {
      connected: false,
      ide: null,
      transcriptPath: null,
      telemetry: { activeFile: null, activeLine: 1, diagnostics: { errors: 0, warnings: 0 }, branch: null }
    },
    baloesAtivos: new Map(),
    scrollContainers: new Map(),
    inicializado: false
  };

  const SCROLL_BOTTOM_THRESHOLD_PX = 80;

  function prefereMovimentoReduzido() {
    try {
      return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    } catch {
      return false;
    }
  }

  function isContainerVisivel(container) {
    if (!container) return false;
    return container.clientHeight > 0 && container.offsetParent !== null;
  }

  function isNearBottom(container, threshold = SCROLL_BOTTOM_THRESHOLD_PX) {
    if (!container || !isContainerVisivel(container)) return true;
    const distancia = container.scrollHeight - container.scrollTop - container.clientHeight;
    return distancia <= threshold;
  }

  function obterBotaoScrollParaContainer(container) {
    if (!container) return null;
    if (container.id === 'liveChatOutput') return document.getElementById('btnDockCommsScrollBottom');
    if (container.id === 'nexusPcCommsOutput') return document.getElementById('btnPcCommsScrollBottom');
    return container.parentElement?.querySelector?.('.comms-scroll-bottom-btn') || null;
  }

  function obterEstadoScroll(container) {
    if (!container) return null;
    let info = estado.scrollContainers.get(container);
    if (!info) {
      info = { nearBottom: true, unreadBelow: 0, initialized: false, animTimer: null };
      estado.scrollContainers.set(container, info);
    }
    return info;
  }

  function atualizarBotaoScroll(container) {
    const btn = obterBotaoScrollParaContainer(container);
    const info = obterEstadoScroll(container);
    if (!btn || !info) return;
    const temOverflow = isContainerVisivel(container) && (container.scrollHeight - container.clientHeight > SCROLL_BOTTOM_THRESHOLD_PX);
    const mostrar = temOverflow && !info.nearBottom;
    btn.classList.toggle('hidden', !mostrar);
    if (mostrar) {
      btn.textContent = info.unreadBelow > 0
        ? `↓ ${info.unreadBelow} nova${info.unreadBelow > 1 ? 's' : ''}`
        : '↓ Mais recentes';
    }
  }

  function vincularScrollContainer(container) {
    const info = obterEstadoScroll(container);
    if (!info || info.initialized) return;
    info.initialized = true;

    container.addEventListener('scroll', () => {
      const perto = isNearBottom(container);
      info.nearBottom = perto;
      if (perto) {
        info.unreadBelow = 0;
      }
      atualizarBotaoScroll(container);
    }, { passive: true });

    const btn = obterBotaoScrollParaContainer(container);
    btn?.addEventListener('click', () => {
      posicionarNaUltimaMensagem(container, { smooth: true, force: true });
      window.AudioGBA?.playSelect?.();
    });
  }

  function posicionarNaUltimaMensagem(container, { smooth = true, force = false } = {}) {
    if (!container) return;
    vincularScrollContainer(container);
    const info = obterEstadoScroll(container);
    if (!force && info && !info.nearBottom) {
      atualizarBotaoScroll(container);
      return;
    }

    const executarRolagem = (usarSuave) => {
      if (!isContainerVisivel(container)) return;
      const destino = Math.max(0, container.scrollHeight - container.clientHeight);
      const behavior = usarSuave && !prefereMovimentoReduzido() ? 'smooth' : 'auto';
      try {
        if (typeof container.scrollTo === 'function') {
          container.scrollTo({ top: destino, behavior });
        } else {
          container.scrollTop = container.scrollHeight;
        }
      } catch {
        container.scrollTop = container.scrollHeight;
      }
      if (info) {
        info.nearBottom = true;
        info.unreadBelow = 0;
      }
      atualizarBotaoScroll(container);
    };

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        executarRolagem(smooth);
      });
    });

    // Ajuste complementar pós-transição CSS (ex.: expansão suave do dock inferior)
    if (info) {
      clearTimeout(info.animTimer);
      info.animTimer = setTimeout(() => {
        if (info.nearBottom && isContainerVisivel(container)) {
          executarRolagem(smooth);
        }
      }, 240);
    }
  }

  function rolarParaUltimaMensagem(alvo = 'todos', opcoes = { smooth: true, force: true }) {
    const lista = [];
    if (alvo === 'dock' || alvo === 'todos') {
      const el = document.getElementById('liveChatOutput');
      if (el) lista.push(el);
    }
    if (alvo === 'pc' || alvo === 'todos') {
      const el = document.getElementById('nexusPcCommsOutput');
      if (el) lista.push(el);
    }
    for (const container of lista) {
      posicionarNaUltimaMensagem(container, {
        smooth: opcoes?.smooth !== false,
        force: opcoes?.force !== false
      });
    }
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isEmbedWebview() {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('embed') === 'webview' || window.self !== window.top;
    } catch {
      return true;
    }
  }

  function formatarTextoComDeepLinks(texto) {
    if (window.GruppeMarkdown && typeof window.GruppeMarkdown.renderizarMarkdownChat === 'function') {
      return window.GruppeMarkdown.renderizarMarkdownChat(texto);
    }
    const escaped = esc(texto);
    return escaped.replace(FILE_LINK_REGEX, (_full, filePath, line) => {
      const lineNum = line ? Number(line) : 1;
      const label = line ? `${filePath}:${lineNum}` : filePath;
      return `<button type="button" class="live-file-link" data-file-path="${esc(filePath)}" data-file-line="${lineNum}" title="Abrir no editor">${label}</button>`;
    });
  }

  function obterNomeIde(ide) {
    if (ide === 'antigravity') return 'Antigravity';
    if (ide === 'cursor') return 'Cursor';
    if (ide === 'vscode') return 'VS Code';
    return 'IDE';
  }

  function resolverAvatarMensagem(m) {
    if (m.role === 'user') return '👤';
    if (m.personaId && AVATARES_PERSONA[m.personaId]) return AVATARES_PERSONA[m.personaId];
    return '💎';
  }

  function renderizarStatusPonte() {
    const badge = document.getElementById('liveChatBridgeStatus');
    const pathEl = document.getElementById('liveChatTranscriptInfo');
    const dockBridge = document.getElementById('dockBridgeStatus');
    const pcLedBridge = document.getElementById('pcLedBridge');
    const b = estado.ideBridge || {};
    const errs = b.telemetry?.diagnostics?.errors || 0;
    const diagInfo = errs > 0 ? ` · ${errs} erro(s)` : '';
    const textoStatus = b.connected
      ? `🟢 ${obterNomeIde(b.ide)} conectada${diagInfo}`
      : '🟡 Modo Espelho (extensão offline)';

    if (badge) {
      badge.className = b.connected ? 'live-bridge-pill conectado' : 'live-bridge-pill';
      badge.textContent = textoStatus;
    }
    if (dockBridge) {
      dockBridge.className = b.connected ? 'dock-bridge-status conectado' : 'dock-bridge-status';
      dockBridge.textContent = textoStatus;
    }
    if (pcLedBridge) {
      pcLedBridge.classList.toggle('online', Boolean(b.connected));
      pcLedBridge.title = textoStatus;
    }
    if (pathEl) {
      const ativo = b.telemetry?.activeFile;
      if (ativo) {
        pathEl.innerHTML = `Arquivo ativo: <button type="button" class="live-file-link" data-file-path="${esc(ativo)}" data-file-line="${b.telemetry?.activeLine || 1}">${esc(ativo)}</button>`;
      } else if (b.transcriptPath) {
        const parts = String(b.transcriptPath).replace(/\\/g, '/').split('/');
        const shortName = parts.slice(-3).join('/');
        pathEl.textContent = `Sessão espelhada: ${shortName}`;
      } else {
        pathEl.textContent = 'Aguardando conversa ativa na IDE...';
      }
    }
  }

  function gerarHtmlListaMensagens() {
    if (!estado.mensagens || estado.mensagens.length === 0) {
      return `
        <div class="ops-msg ops-msg-system">
          <div class="ops-msg-meta">💬 Comms Ao Vivo pronto</div>
          <div class="ops-msg-body">Envie mensagens direto para o chat da IDE ou acompanhe aqui as respostas em tempo real com Markdown e links clicáveis.</div>
        </div>
      `;
    }

    return estado.mensagens
      .slice(-40)
      .map((m) => {
        const isUser = m.role === 'user';
        const cls = isUser ? 'ops-msg ops-msg-user live-msg-row' : 'ops-msg live-msg-assistant live-msg-row';
        const hora = m.timestamp
          ? new Date(m.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
          : '';
        const meta = `${m.author || (isUser ? 'Você' : 'Agente')}${hora ? ` · ${hora}` : ''}`;
        const avatar = resolverAvatarMensagem(m);
        return `
          <div class="${cls}">
            <div class="live-msg-avatar" aria-hidden="true">${avatar}</div>
            <div class="live-msg-content">
              <div class="ops-msg-meta"><span>${esc(meta)}</span></div>
              <div class="ops-msg-body live-chat-msg-body">${formatarTextoComDeepLinks(m.text)}</div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderizarMensagens({ forcarScroll = false, suave = false, novaMensagem = false } = {}) {
    const html = gerarHtmlListaMensagens();
    const targets = [
      document.getElementById('liveChatOutput'),
      document.getElementById('nexusPcCommsOutput')
    ].filter(Boolean);

    for (const container of targets) {
      vincularScrollContainer(container);
      const info = obterEstadoScroll(container);
      const visivel = isContainerVisivel(container);
      const estavaPerto = forcarScroll || !visivel || isNearBottom(container);
      const scrollAnterior = container.scrollTop;

      container.innerHTML = html;

      if (estavaPerto) {
        if (info) {
          info.nearBottom = true;
          info.unreadBelow = 0;
        }
        if (visivel) {
          posicionarNaUltimaMensagem(container, { smooth: suave, force: true });
        }
      } else {
        container.scrollTop = scrollAnterior;
        if (info) {
          info.nearBottom = false;
          if (novaMensagem) info.unreadBelow += 1;
        }
        atualizarBotaoScroll(container);
      }
    }

    const ultima = estado.mensagens[estado.mensagens.length - 1];
    if (ultima && window.GruppeNexusUI?.atualizarPreviewDock) {
      const resumo = String(ultima.text || '').replace(/\s+/g, ' ').trim().slice(0, 90);
      window.GruppeNexusUI.atualizarPreviewDock(`${ultima.author || 'Comms'}: ${resumo}`);
    }
  }

  function dispararBalaoParaMensagem(msg) {
    if (!msg || msg.role !== 'assistant' || !msg.text) return;
    let alvoId = msg.personaId;
    if (!alvoId && typeof estadoAtual === 'object' && estadoAtual?.colaboradores) {
      const ativo = Object.entries(estadoAtual.colaboradores).find(
        ([, c]) => c && c.status && !['ocioso', 'descanso', 'dormindo'].includes(c.status)
      );
      alvoId = ativo ? ativo[0] : 'AGT-006';
    }
    if (!alvoId) alvoId = 'AGT-006';
    const resumo = String(msg.text).replace(/\s+/g, ' ').trim().slice(0, 72);
    if (!resumo) return;
    estado.baloesAtivos.set(alvoId, {
      text: resumo.length >= 72 ? `${resumo}…` : resumo,
      expiresAt: Date.now() + MAX_BALAO_MS
    });
    window.GruppeEngineAPI?.dispararEmoteAgente?.(alvoId, '💬');
  }

  function receberHistorico(payload) {
    if (!payload) return;
    if (Array.isArray(payload.messages)) {
      estado.mensagens = payload.messages;
    }
    if (payload.ideBridge) {
      estado.ideBridge = {
        ...payload.ideBridge,
        transcriptPath: payload.transcriptPath || payload.ideBridge.transcriptPath
      };
      window.GruppeClima?.atualizarSaudePorTelemetriaIde?.(estado.ideBridge);
    }
    renderizarStatusPonte();
    renderizarMensagens({ forcarScroll: true, suave: false });
  }

  function receberMensagem(msg) {
    if (!msg || !msg.id) return;
    const jaExiste = estado.mensagens.some((m) => m.id === msg.id);
    if (!jaExiste) {
      estado.mensagens.push(msg);
      if (estado.mensagens.length > 60) {
        estado.mensagens.splice(0, estado.mensagens.length - 60);
      }
      dispararBalaoParaMensagem(msg);
      renderizarMensagens({ forcarScroll: msg.role === 'user', suave: true, novaMensagem: true });
      if (msg.role === 'assistant') {
        window.AudioGBA?.playChatBlip?.();
        window.GruppeNexusUI?.notificarEventoDock?.({
          icone: resolverAvatarMensagem(msg),
          autor: msg.author || 'Agente',
          texto: String(msg.text || '').replace(/\s+/g, ' ').trim().slice(0, 110)
        });
      }
    }
  }

  function receberTelemetriaIde(status) {
    if (!status) return;
    estado.ideBridge = { ...estado.ideBridge, ...status };
    renderizarStatusPonte();
    window.GruppeClima?.atualizarSaudePorTelemetriaIde?.(estado.ideBridge);
  }

  function obterTextoBalaoAtivo(agentId) {
    const info = estado.baloesAtivos.get(agentId);
    if (!info) return null;
    if (Date.now() > info.expiresAt) {
      estado.baloesAtivos.delete(agentId);
      return null;
    }
    return info.text;
  }

  function obterArquivoAtivo() {
    return estado.ideBridge?.telemetry?.activeFile || null;
  }

  function obterTelemetriaIde() {
    return estado.ideBridge || null;
  }

  async function abrirArquivoNoEditor(filePath, line = 1, column = 1) {
    if (!filePath) return;
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'gruppenexus:openFile', filePath, line, column }, '*');
      }
    } catch {}

    try {
      const res = await fetch('/api/ide/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filePath, line, column })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.delivery === 'uri_fallback' && data.uri) {
        window.location.href = data.uri;
      }
    } catch {}
  }

  async function enviarMensagemChatAoVivo(event, opcoes = {}) {
    if (event) event.preventDefault();
    const input = opcoes.inputEl || document.getElementById('liveChatInput');
    const select = opcoes.selectEl || document.getElementById('liveChatPersona');
    const btn = opcoes.btnEl || document.getElementById('btnEnviarLiveChat');
    const texto = (opcoes.texto !== undefined ? opcoes.texto : input?.value)?.trim() || '';
    if (!texto) return;

    const personaId = opcoes.personaId !== undefined ? opcoes.personaId : (select?.value || null);
    if (btn) btn.disabled = true;

    let entregueViaSse = false;
    try {
      const res = await fetch('/api/chat/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: texto, personaId })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.message) {
        if (input && opcoes.texto === undefined) input.value = '';
        receberMensagem(data.message);
        if (data.ideBridge) receberTelemetriaIde(data.ideBridge);
        entregueViaSse = data.delivery === 'ide_bridge';
        if (data.ideBridge?.ide === 'antigravity') {
          if (!entregueViaSse) {
            await navigator.clipboard?.writeText?.(personaId ? `[${personaId}] ${texto}` : texto).catch(() => {});
            receberMensagem({
              id: `hint-${Date.now()}`,
              role: 'assistant',
              author: 'Ponte Antigravity',
              text: '📋 Extensão offline — mensagem copiada. Pressione Ctrl+V + Enter no chat da IDE.',
              timestamp: new Date().toISOString()
            });
          }
        }
        window.AudioGBA?.playSelect?.();
      }
    } catch {} finally {
      if (!entregueViaSse) {
        try {
          if (window.parent && window.parent !== window) {
            window.parent.postMessage({ type: 'gruppenexus:sendChat', text: texto, personaId }, '*');
          }
        } catch {}
      }
      if (btn) btn.disabled = false;
      input?.focus();
    }
  }

  async function carregarInicial() {
    try {
      const res = await fetch('/api/chat/history?t=' + Date.now());
      if (res.ok) {
        receberHistorico(await res.json());
      }
    } catch {}
  }

  function inicializar() {
    if (estado.inicializado) return;
    estado.inicializado = true;

    if (isEmbedWebview()) {
      document.body.classList.add('embed-webview');
    }

    document.addEventListener('click', (e) => {
      const linkBtn = e.target?.closest?.('.live-file-link');
      if (linkBtn) {
        const fp = linkBtn.getAttribute('data-file-path');
        const ln = Number(linkBtn.getAttribute('data-file-line') || '1') || 1;
        abrirArquivoNoEditor(fp, ln, 1);
        return;
      }
      const copyBtn = e.target?.closest?.('.md-copy-btn');
      if (copyBtn) {
        const code = copyBtn.getAttribute('data-copy-code') || '';
        navigator.clipboard?.writeText?.(code).then(() => {
          const orig = copyBtn.textContent;
          copyBtn.textContent = '✓ Copiado';
          setTimeout(() => { copyBtn.textContent = orig; }, 1600);
        }).catch(() => {});
      }
    });

    const form = document.getElementById('liveChatForm');
    form?.addEventListener('submit', (ev) => enviarMensagemChatAoVivo(ev));

    document.getElementById('liveChatPersona')?.addEventListener('change', () => {
      rolarParaUltimaMensagem('dock', { smooth: true, force: true });
    });
    document.getElementById('pcCommsPersona')?.addEventListener('change', () => {
      rolarParaUltimaMensagem('pc', { smooth: true, force: true });
    });

    carregarInicial();
  }

  window.GruppeLiveChat = {
    receberHistorico,
    receberMensagem,
    receberTelemetriaIde,
    obterTextoBalaoAtivo,
    obterArquivoAtivo,
    obterTelemetriaIde,
    abrirArquivoNoEditor,
    enviarMensagemChatAoVivo,
    rolarParaUltimaMensagem,
    inicializar
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializar);
  } else {
    inicializar();
  }
})();
