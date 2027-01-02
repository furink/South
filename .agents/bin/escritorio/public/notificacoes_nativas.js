// ═══════════════════════════════════════════════════════════════════════════
// Notificações Nativas do Navegador / SO (Opt-In + Cooldown + Celebração)
// ═══════════════════════════════════════════════════════════════════════════

(function (root) {
  const STORAGE_KEY_NOTIF = 'gruppenexus_notificacoes';
  const COOLDOWN_MS = 15000;
  const STATUS_ATIVOS = new Set([
    'codificando',
    'auditando',
    'pesquisando',
    'versionando',
    'testando',
    'planejando',
    'desenhando',
    'revisando'
  ]);

  let habilitado = (() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY_NOTIF) === '1';
    } catch {
      return false;
    }
  })();

  const ultimoDisparoPorChave = new Map();

  function suportaNotificacoes() {
    return typeof root.Notification !== 'undefined';
  }

  function sincronizarUI() {
    if (typeof document === 'undefined') return;
    const btn = document.getElementById('btnToggleNotificacoes');
    if (!btn) return;
    if (!suportaNotificacoes()) {
      btn.textContent = '🔕 Notif.: Indisp.';
      btn.disabled = true;
      return;
    }
    const permissaoNegada = root.Notification.permission === 'denied';
    if (permissaoNegada) {
      btn.textContent = '🔕 Notif.: Bloq.';
      btn.classList.remove('ia-ativa');
      btn.title = 'Notificações bloqueadas nas permissões do navegador';
      return;
    }
    btn.textContent = habilitado ? '🔔 Notificações: On' : '🔕 Notificações: Off';
    btn.classList.toggle('ia-ativa', habilitado);
  }

  async function alternar() {
    if (!suportaNotificacoes()) return false;
    if (!habilitado) {
      if (root.Notification.permission === 'default' && typeof root.Notification.requestPermission === 'function') {
        try {
          const perm = await root.Notification.requestPermission();
          if (perm !== 'granted') {
            habilitado = false;
            sincronizarUI();
            return false;
          }
        } catch {
          return false;
        }
      } else if (root.Notification.permission === 'denied') {
        sincronizarUI();
        return false;
      }
      habilitado = true;
    } else {
      habilitado = false;
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY_NOTIF, habilitado ? '1' : '0');
      }
    } catch {}
    sincronizarUI();
    return habilitado;
  }

  function notificar(chave, titulo, corpo) {
    if (!habilitado || !suportaNotificacoes()) return false;
    if (root.Notification.permission !== 'granted') return false;

    const agora = Date.now();
    const ultimo = ultimoDisparoPorChave.get(chave) || 0;
    if (agora - ultimo < COOLDOWN_MS) return false;
    ultimoDisparoPorChave.set(chave, agora);

    try {
      const notif = new root.Notification(String(titulo || 'GruppeNexus'), {
        body: String(corpo || ''),
        tag: String(chave || 'gruppenexus')
      });
      if (notif && typeof notif.onclick !== 'undefined') {
        notif.onclick = () => {
          try {
            root.focus?.();
            notif.close?.();
          } catch {}
        };
      }
      return true;
    } catch {
      return false;
    }
  }

  function processarMudancaEstado(estadoAnterior, estadoNovo) {
    if (!estadoAnterior?.colaboradores || !estadoNovo?.colaboradores) return;

    for (const [id, novoColab] of Object.entries(estadoNovo.colaboradores)) {
      const anteriorColab = estadoAnterior.colaboradores[id];
      if (!anteriorColab || !novoColab) continue;

      const statusAnt = String(anteriorColab.status || '').toLowerCase();
      const statusNovo = String(novoColab.status || '').toLowerCase();
      const concluiu = STATUS_ATIVOS.has(statusAnt) && (statusNovo === 'ocioso' || statusNovo === 'concluido');

      if (concluiu) {
        const nome = novoColab.nome || id;
        const tarefa = anteriorColab.tarefa_atual || 'atividade';
        const agRender = root.GruppeEngineAPI?.obterPosicaoAgente?.(id);
        if (agRender && typeof agRender.x === 'number') {
          root.GruppeMicroInteracoes?.dispararCelebracao?.(agRender.x, agRender.y - 24, `${nome} concluiu!`);
        }
        notificar(`agente_concluiu_${id}`, `${nome} finalizou a tarefa`, tarefa);
      }
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', sincronizarUI);
  }

  const api = {
    alternar,
    notificar,
    processarMudancaEstado,
    sincronizarUI,
    isHabilitado: () => habilitado
  };

  root.GruppeNotificacoes = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
