import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirNavegador } from './abrir_navegador.mjs';
import { montarStatusHarness } from '../lib/harness_status.mjs';
import { salvarEstadoAtomico } from '../agt_ia_hook.mjs';
import { criarGerenciadorLiveChat } from './live_chat.mjs';
import { criarGerenciadorRalphStream } from './ralph_stream.mjs';
import { destravarHandoff, obterContextoHandoff } from './ralph_handoff.mjs';
import { criarGerenciadorQaHomologacao } from './qa_homologacao.mjs';
import { criarGerenciadorLotes } from './lotes_painel.mjs';
import { criarGerenciadorKanban } from './kanban_painel.mjs';
import { obterStatusGit } from './git_painel.mjs';
import { criarGerenciadorPacotes } from './pacotes_painel.mjs';
import { hojeISO } from '../lib/recursos.mjs';
import { carregarNexusConfig, resolverOfficePortConfig } from '../lib/stack_adapters.mjs';
import {
  DEFAULT_ROOT_DIR,
  adicionarItemInbox,
  atualizarStatusItemInbox,
  criarMotorOperacoes,
  isLocalOriginValid,
  lerInbox,
  limparInbox,
  montarPromptExecucaoFilaInbox,
  montarPromptExecucaoInbox,
  obterCorsHeaders,
  ordenarItensInboxCronologico,
  removerItemInbox
} from './operacoes.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const DEFAULT_PORT = Number(process.env.PORT) || 3333;
const DEFAULT_HOST = '127.0.0.1';
const MAX_BODY_BYTES = 64 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
};

function responderJson(req, res, statusCode, data) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    ...obterCorsHeaders(req)
  };
  if (statusCode === 413) {
    headers.Connection = 'close';
  }
  res.writeHead(statusCode, headers);
  res.end(JSON.stringify(data));
}

function lerCorpoJson(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let encerrado = false;

    req.on('data', (chunk) => {
      if (encerrado) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        encerrado = true;
        reject({ statusHttp: 413, erro: 'O corpo da requisição excede o limite de 64 KB.' });
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (encerrado) return;
      encerrado = true;
      const raw = Buffer.concat(chunks).toString('utf-8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject({ statusHttp: 400, erro: 'O corpo JSON deve representar um objeto válido.' });
          return;
        }
        resolve(parsed);
      } catch {
        reject({ statusHttp: 400, erro: 'Formato JSON inválido no corpo da requisição.' });
      }
    });

    req.on('error', () => {
      if (encerrado) return;
      encerrado = true;
      reject({ statusHttp: 400, erro: 'Falha ao ler os dados da requisição.' });
    });
  });
}

/**
 * Cria instância configurável do servidor HTTP/SSE do Escritório Virtual GruppeNexus.
 */
export function criarServidorEscritorio({
  rootDir = DEFAULT_ROOT_DIR,
  publicDir = PUBLIC_DIR,
  port = DEFAULT_PORT,
  host = DEFAULT_HOST,
  autoOpen = false,
  forcarSistema = false,
  modoApp = false,
  writePid = false,
  cleanupDelayMs = 1400,
  enableWatchers = true,
  transcriptPath = null,
  transcriptSearchDirs = null
} = {}) {
  const agentsDir = path.join(rootDir, '.agents');
  const estadoPath = path.join(agentsDir, 'estado.json');
  const estadoExamplePath = path.join(agentsDir, 'estado.example.json');
  const inboxPath = path.join(agentsDir, 'inbox.json');
  const alertaPath = path.join(rootDir, '.alerta.yaml');
  const pidPath = path.join(agentsDir, 'escritorio.pid');

  const sseClients = new Set();
  let debounceEstadoTimer = null;
  let debounceInboxTimer = null;
  let dirWatcher = null;
  let watchersAtivos = false;
  let serverIpv6 = null;
  // 0 = precisa inspecionar disco; Infinity = nenhum hold ativo; >0 = timestamp mínimo de expiração
  let proximoHoldExpiraMs = 0;

  function atualizarIndiceHoldEstado(estado) {
    if (!estado || typeof estado.colaboradores !== 'object' || !estado.colaboradores) {
      proximoHoldExpiraMs = Infinity;
      return;
    }
    let menorHold = Infinity;
    for (const colab of Object.values(estado.colaboradores)) {
      if (!colab || typeof colab.hold_ate !== 'string' || !colab.hold_ate.trim()) continue;
      const holdMs = Date.parse(colab.hold_ate);
      if (!Number.isFinite(holdMs)) {
        menorHold = 0;
        break;
      }
      if (holdMs < menorHold) menorHold = holdMs;
    }
    proximoHoldExpiraMs = menorHold;
  }

  function gravarPid() {
    if (!writePid) return;
    try {
      fs.mkdirSync(path.dirname(pidPath), { recursive: true });
      fs.writeFileSync(pidPath, String(process.pid) + '\n', 'utf-8');
    } catch {}
  }

  function limparPid() {
    if (!writePid) return;
    try {
      if (fs.existsSync(pidPath)) {
        const pidGravado = fs.readFileSync(pidPath, 'utf-8').trim();
        if (pidGravado === String(process.pid)) {
          fs.unlinkSync(pidPath);
        }
      }
    } catch {}
  }

  function lerEstadoRaw() {
    if (!fs.existsSync(estadoPath)) {
      if (fs.existsSync(estadoExamplePath)) {
        try {
          fs.mkdirSync(agentsDir, { recursive: true });
          fs.copyFileSync(estadoExamplePath, estadoPath);
          return fs.readFileSync(estadoPath, 'utf-8');
        } catch {}
      }
      return JSON.stringify({
        ultima_atualizacao: new Date().toISOString(),
        ia_ativa: false,
        ia_origem: null,
        ia_atualizado_em: new Date().toISOString(),
        colaboradores: {},
        historico_atividades: []
      });
    }
    return fs.readFileSync(estadoPath, 'utf-8');
  }

  function formatarEstadoParaSse(rawJson) {
    try {
      return JSON.stringify(JSON.parse(rawJson));
    } catch {
      return String(rawJson || '{}').replace(/[\r\n]+/g, ' ').trim();
    }
  }

  function broadcastSse(chunkPayload) {
    for (const client of sseClients) {
      try {
        client.write(chunkPayload);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  function notificarClientes() {
    const data = formatarEstadoParaSse(lerEstadoRaw());
    broadcastSse(`data: ${data}\n\n`);
    liveChat?.sincronizarEstadoResposta();
  }

  function notificarInbox(inboxOpcional) {
    const dados = inboxOpcional || lerInbox(rootDir);
    broadcastSse(`event: inbox\ndata: ${JSON.stringify(dados)}\n\n`);
  }

  function enriquecerTelemetriaComAlertas(status) {
    const base = status && typeof status === 'object' ? status : {};
    const alertasHarness = Math.max(0, Number(base?.telemetry?.diagnostics?.errors) || 0);
    return { ...base, alertasHarness };
  }

  const liveChat = criarGerenciadorLiveChat({
    rootDir,
    transcriptPath,
    transcriptSearchDirs,
    enableWatchers,
    onChatMessage: (msg) => {
      broadcastSse(`event: chat_message\ndata: ${JSON.stringify(msg)}\n\n`);
    },
    onIdeAction: (action) => {
      broadcastSse(`event: ide_action\ndata: ${JSON.stringify(action)}\n\n`);
    },
    onIdeTelemetry: (status) => {
      const enriquecido = enriquecerTelemetriaComAlertas(status);
      broadcastSse(`event: ide_telemetry\ndata: ${JSON.stringify(enriquecido)}\n\n`);
    }
  });

  const ralphStream = criarGerenciadorRalphStream({
    rootDir,
    enableWatchers,
    onRalphEvent: (ev, state) => {
      broadcastSse(`event: ralph_stream\ndata: ${JSON.stringify({ kind: 'event', event: ev, state })}\n\n`);
    },
    onRalphSnapshot: (snapshot) => {
      broadcastSse(`event: ralph_stream\ndata: ${JSON.stringify({ kind: 'snapshot', ...snapshot })}\n\n`);
    }
  });

  const qaHomologacao = criarGerenciadorQaHomologacao({
    rootDir,
    enableWatchers,
    onQaUpdate: (qaState) => {
      broadcastSse(`event: qa_update\ndata: ${JSON.stringify(qaState)}\n\n`);
    }
  });

  const lotesPainel = criarGerenciadorLotes({
    rootDir,
    enableWatchers,
    onLotesUpdate: (estadoLotes) => {
      broadcastSse(`event: lotes_update\ndata: ${JSON.stringify(estadoLotes)}\n\n`);
    }
  });

  const gerenciadorKanban = criarGerenciadorKanban({ rootDir });
  const gerenciadorPacotes = criarGerenciadorPacotes({ rootDir });

  const motor = criarMotorOperacoes({
    rootDir,
    cleanupDelayMs,
    onEstadoMudou: () => notificarClientes(),
    onInboxMudou: (inbox) => notificarInbox(inbox)
  });

  const onEstadoStat = (curr, prev) => {
    if (curr.mtimeMs !== prev.mtimeMs) {
      proximoHoldExpiraMs = 0;
      notificarClientes();
    }
  };

  const onInboxStat = (curr, prev) => {
    if (curr.mtimeMs !== prev.mtimeMs) {
      notificarInbox();
    }
  };

  const onAlertaStat = (curr, prev) => {
    if (curr.mtimeMs !== prev.mtimeMs) {
      gerenciadorPacotes.limparCache();
      gerenciadorKanban.limparCache();
      try {
        const estadoPacotes = gerenciadorPacotes.obterEstado({ forcar: true });
        broadcastSse(`event: pacotes_update\ndata: ${JSON.stringify(estadoPacotes)}\n\n`);
      } catch {}
    }
  };

  if (enableWatchers) {
    watchersAtivos = true;
    let dirWatchOk = false;
    if (fs.existsSync(agentsDir)) {
      try {
        dirWatcher = fs.watch(agentsDir, (_eventType, filename) => {
          const nome = filename ? filename.toLowerCase() : '';
          if (!nome || nome.includes('estado')) {
            proximoHoldExpiraMs = 0;
            clearTimeout(debounceEstadoTimer);
            debounceEstadoTimer = setTimeout(() => {
              notificarClientes();
            }, 80);
          }
          if (!nome || nome.includes('inbox')) {
            clearTimeout(debounceInboxTimer);
            debounceInboxTimer = setTimeout(() => {
              notificarInbox();
            }, 80);
          }
        });
        dirWatchOk = true;
      } catch {
        console.warn('Aviso: fs.watch indisponível, usando watchFile.');
      }
    }

    const statIntervalEstado = dirWatchOk ? 1500 : 250;
    const statIntervalInbox = dirWatchOk ? 1500 : 300;
    fs.watchFile(estadoPath, { interval: statIntervalEstado }, onEstadoStat);
    fs.watchFile(inboxPath, { interval: statIntervalInbox }, onInboxStat);
    fs.watchFile(alertaPath, { interval: 1500 }, onAlertaStat);
  }

  function expirarHoldsVisuais() {
    const agoraMs = Date.now();
    if (watchersAtivos && (proximoHoldExpiraMs === Infinity || (proximoHoldExpiraMs > 0 && agoraMs < proximoHoldExpiraMs))) {
      return false;
    }
    if (!fs.existsSync(estadoPath)) {
      proximoHoldExpiraMs = Infinity;
      return false;
    }
    let estado;
    try {
      estado = JSON.parse(fs.readFileSync(estadoPath, 'utf-8'));
    } catch {
      return false;
    }
    if (!estado || typeof estado.colaboradores !== 'object' || !estado.colaboradores) {
      proximoHoldExpiraMs = Infinity;
      return false;
    }
    const expirados = [];
    for (const [id, colab] of Object.entries(estado.colaboradores)) {
      if (!colab || typeof colab.hold_ate !== 'string' || !colab.hold_ate.trim()) continue;
      const holdMs = Date.parse(colab.hold_ate);
      if (!Number.isFinite(holdMs) || holdMs <= agoraMs) {
        delete colab.hold_ate;
        if (colab.status !== 'ocioso' || colab.local !== 'area_lazer') {
          colab.status = 'ocioso';
          colab.local = 'area_lazer';
          colab.tarefa_atual = 'Aguardando novas demandas';
          colab.progresso = 'Disponível';
          delete colab.modo_execucao;
          delete colab.instancia_id;
          delete colab.parent_id;
          expirados.push(id);
        }
      }
    }
    atualizarIndiceHoldEstado(estado);
    if (expirados.length === 0) return false;
    estado.ultima_atualizacao = new Date(agoraMs).toISOString();
    if (!Array.isArray(estado.historico_atividades)) {
      estado.historico_atividades = [];
    }
    estado.historico_atividades.unshift({
      timestamp: estado.ultima_atualizacao,
      agente: expirados[0],
      mensagem: `Hold visual encerrado automaticamente; liberado(s) para ocioso na área de lazer: ${expirados.join(', ')}.`
    });
    estado.historico_atividades = estado.historico_atividades.slice(0, 50);
    try {
      salvarEstadoAtomico(rootDir, estado);
      notificarClientes();
      return true;
    } catch {
      return false;
    }
  }

  const holdExpiryTimer = setInterval(() => {
    expirarHoldsVisuais();
  }, 1000);
  holdExpiryTimer.unref?.();

  const heartbeatTimer = setInterval(() => {
    for (const client of sseClients) {
      try {
        client.write(': heartbeat\n\n');
      } catch {
        sseClients.delete(client);
      }
    }
  }, 10000);
  heartbeatTimer.unref?.();

  const server = http.createServer(async (req, res) => {
    if (!isLocalOriginValid(req)) {
      responderJson(req, res, 403, {
        ok: false,
        erro: 'Acesso permitido apenas em origem local (loopback).'
      });
      return;
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        ...obterCorsHeaders(req),
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      });
      res.end();
      return;
    }

    let pathname = '/';
    let searchParams = new URLSearchParams();
    try {
      const hostCabecalho = req.headers.host || `${DEFAULT_HOST}:${port || DEFAULT_PORT}`;
      const parsedUrl = new URL(req.url || '/', `http://${hostCabecalho}`);
      pathname = parsedUrl.pathname;
      searchParams = parsedUrl.searchParams;
    } catch {
      responderJson(req, res, 400, { ok: false, erro: 'URL de requisição inválida.' });
      return;
    }

    // SSE stream
    if (pathname === '/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
        ...obterCorsHeaders(req)
      });

      const isIdeBridge = searchParams.get('client') === 'ide-bridge';
      const bridgeId = isIdeBridge
        ? (searchParams.get('clientId') || `sse-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`)
        : null;
      if (isIdeBridge && bridgeId) {
        liveChat.registrarConexaoSseBridge(bridgeId, searchParams.get('ide') || 'vscode');
      }

      const historicoChat = liveChat.obterHistorico();
      const snapshotRalph = ralphStream.obterSnapshot();
      const estadoQa = qaHomologacao.obterEstado();
      res.write(`data: ${formatarEstadoParaSse(lerEstadoRaw())}\n\n`);
      res.write(`event: inbox\ndata: ${JSON.stringify(lerInbox(rootDir))}\n\n`);
      res.write(`event: chat_history\ndata: ${JSON.stringify(historicoChat)}\n\n`);
      res.write(`event: ide_telemetry\ndata: ${JSON.stringify(enriquecerTelemetriaComAlertas(historicoChat.ideBridge))}\n\n`);
      res.write(`event: ralph_stream\ndata: ${JSON.stringify({ kind: 'snapshot', ...snapshotRalph })}\n\n`);
      res.write(`event: qa_update\ndata: ${JSON.stringify(estadoQa)}\n\n`);
      try {
        res.write(`event: pacotes_update\ndata: ${JSON.stringify(gerenciadorPacotes.obterEstado())}\n\n`);
      } catch {}
      sseClients.add(res);

      req.on('close', () => {
        sseClients.delete(res);
        if (isIdeBridge && bridgeId) {
          liveChat.removerConexaoSseBridge(bridgeId);
        }
      });
      return;
    }

    // API Painel de Lotes do /planejar-goal (enterprise only)
    if (pathname === '/api/lotes' && req.method === 'GET') {
      try {
        responderJson(req, res, 200, { ok: true, ...lotesPainel.obterEstado({ forcar: true }) });
      } catch (err) {
        responderJson(req, res, 500, { ok: false, erro: err.message || 'Erro ao listar os lotes.' });
      }
      return;
    }

    // API Quadro Kanban Interativo (project_docs)
    if (pathname === '/api/kanban' && req.method === 'GET') {
      try {
        const forcar = searchParams.get('forcar') === '1';
        responderJson(req, res, 200, gerenciadorKanban.obterEstado({ forcar }));
      } catch (err) {
        responderJson(req, res, 500, { ok: false, erro: err.message || 'Erro ao carregar o Quadro Kanban.' });
      }
      return;
    }

    // API Central Git & Releases (somente leitura)
    if (pathname === '/api/git/status' && req.method === 'GET') {
      try {
        responderJson(req, res, 200, obterStatusGit({ rootDir }));
      } catch (err) {
        responderJson(req, res, 500, { ok: false, erro: err.message || 'Erro ao consultar status do Git.' });
      }
      return;
    }

    // API Andamento de Pacotes de Atualização (.alerta.yaml + registro_ideias.md)
    if (pathname === '/api/pacotes' && req.method === 'GET') {
      try {
        const forcar = searchParams.get('forcar') === '1';
        responderJson(req, res, 200, gerenciadorPacotes.obterEstado({ forcar }));
      } catch (err) {
        responderJson(req, res, 500, { ok: false, erro: err.message || 'Erro ao carregar pacotes planejados.' });
      }
      return;
    }

    if (pathname === '/api/lotes/executar' && req.method === 'POST') {
      try {
        const body = await lerCorpoJson(req);
        const resultado = lotesPainel.executar(body, (prompt) => {
          if (!liveChat.obterStatusIdeBridge().connected) return { enviado: false };
          const chatRes = liveChat.enviarChatParaIde({ text: prompt, personaId: 'AGT-001', source: 'lotes_painel' });
          return { enviado: true, message: chatRes.message };
        });
        responderJson(req, res, 200, { ok: true, ...resultado });
      } catch (err) {
        responderJson(req, res, err.statusHttp || 500, {
          ok: false,
          erro: err.erro || err.message || 'Erro ao executar o lote.'
        });
      }
      return;
    }

    // API Homologação Interativa & QA Diegético (Onda 7 — enterprise only)
    if (pathname === '/api/qa/roteiros' && req.method === 'GET') {
      try {
        responderJson(req, res, 200, { ok: true, ...qaHomologacao.obterEstado() });
      } catch (err) {
        responderJson(req, res, 500, { ok: false, erro: err.message || 'Erro ao listar roteiros de QA.' });
      }
      return;
    }

    if (pathname === '/api/qa/ct' && req.method === 'POST') {
      try {
        const body = await lerCorpoJson(req);
        const resCt = qaHomologacao.atualizarCt({
          rec: body.rec,
          ctId: body.ctId,
          status: body.status,
          observacao: body.observacao
        });
        let inboxRes = null;
        if (body.criarInbox === true) {
          const textoObs = typeof body.observacao === 'string' && body.observacao.trim()
            ? body.observacao.trim()
            : 'Cenário reprovado durante homologação QA';
          const textoInbox = typeof body.textoInbox === 'string' && body.textoInbox.trim()
            ? body.textoInbox.trim()
            : `Ajustar ${resCt.rec} (${String(body.ctId || '').toUpperCase()}): ${textoObs}`;
          inboxRes = adicionarItemInbox(rootDir, {
            texto: textoInbox,
            personaSugerida: body.personaSugerida || 'AGT-001',
            tipo: 'bug'
          });
          notificarInbox(inboxRes.inbox);
        }
        responderJson(req, res, 200, {
          ...resCt,
          ...(inboxRes ? { inboxItem: inboxRes.item, inbox: inboxRes.inbox } : {})
        });
      } catch (err) {
        responderJson(req, res, err.statusHttp || 400, {
          ok: false,
          erro: err.erro || err.message || 'Erro ao atualizar cenário de teste.'
        });
      }
      return;
    }

    if (pathname === '/api/qa/homologar' && req.method === 'POST') {
      try {
        const body = await lerCorpoJson(req);
        const resHom = qaHomologacao.homologar({ rec: body.rec });
        responderJson(req, res, 200, resHom);
      } catch (err) {
        responderJson(req, res, err.statusHttp || 400, {
          ok: false,
          erro: err.erro || err.message || 'Erro ao homologar recurso.'
        });
      }
      return;
    }

    if (pathname === '/api/qa/concluir' && req.method === 'POST') {
      try {
        const body = await lerCorpoJson(req);
        const estadoQa = qaHomologacao.obterEstado();
        if (!estadoQa.habilitado) {
          responderJson(req, res, 403, {
            ok: false,
            erro: 'Homologação interativa de QA está disponível apenas no perfil enterprise.'
          });
          return;
        }
        const recId = String(body.rec || '').trim().toUpperCase();
        const roteiro = estadoQa.roteiros.find((r) => r.rec === recId);
        if (!roteiro) {
          responderJson(req, res, 404, { ok: false, erro: `Roteiro não encontrado para ${recId || 'recurso'}.` });
          return;
        }
        if (roteiro.statusHomologacao !== 'homologado') {
          responderJson(req, res, 400, {
            ok: false,
            erro: `O recurso ${recId} precisa ser homologado antes de disparar a conclusão (Fase 3).`
          });
          return;
        }
        const isoData = roteiro.conclusaoTestes || hojeISO();
        const mIso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoData);
        const dataBr = body.dataDDMMYYYY || (mIso ? `${mIso[3]}-${mIso[2]}-${mIso[1]}` : isoData);
        const prompt = `Concluir ${recId} (Fase 3) — homologado via Prancheta QA em ${dataBr}`;

        const bridge = liveChat.obterStatusIdeBridge();
        if (bridge.connected) {
          const chatRes = liveChat.enviarChatParaIde({
            text: prompt,
            personaId: 'AGT-002',
            source: 'qa_quest_log'
          });
          responderJson(req, res, 200, {
            ok: true,
            canal: 'chat_ide',
            delivery: 'ide_bridge',
            prompt,
            message: chatRes.message,
            action: chatRes.action
          });
        } else {
          const { item, inbox } = adicionarItemInbox(rootDir, {
            texto: prompt,
            personaSugerida: 'AGT-002',
            tipo: 'demanda'
          });
          notificarInbox(inbox);
          responderJson(req, res, 200, {
            ok: true,
            canal: 'inbox',
            delivery: 'inbox_fallback',
            prompt,
            item,
            inbox
          });
        }
      } catch (err) {
        responderJson(req, res, err.statusHttp || 400, {
          ok: false,
          erro: err.erro || err.message || 'Erro ao disparar conclusão do recurso.'
        });
      }
      return;
    }

    // API Saúde do Harness (HUD)
    if (pathname === '/api/harness' && req.method === 'GET') {
      try {
        const addr = server.address();
        const portaAtiva = typeof addr === 'object' && addr ? addr.port : port;
        responderJson(req, res, 200, {
          ...montarStatusHarness(rootDir, liveChat.obterStatusIdeBridge()),
          port: portaAtiva
        });
      } catch (err) {
        responderJson(req, res, 500, { ok: false, erro: err.message });
      }
      return;
    }

    // API Observabilidade Ralph Loop (Stepper + Stream + Pausa Controlada + Handoff Interativo)
    if (pathname === '/api/ralph/live' && req.method === 'GET') {
      responderJson(req, res, 200, { ok: true, ...ralphStream.obterSnapshot() });
      return;
    }

    if (pathname === '/api/ralph/handoff' && req.method === 'GET') {
      try {
        responderJson(req, res, 200, obterContextoHandoff(rootDir));
      } catch (err) {
        responderJson(req, res, 500, {
          ok: false,
          erro: err.message || 'Erro ao carregar o handoff do Ralph Loop.'
        });
      }
      return;
    }

    if (pathname === '/api/ralph/destravar') {
      if (req.method !== 'POST') {
        responderJson(req, res, 405, { ok: false, erro: 'Método não suportado nesta rota.' });
        return;
      }
      try {
        const body = await lerCorpoJson(req);
        const resultado = destravarHandoff(rootDir, {
          acao: body.acao,
          tarefaId: body.tarefaId,
          decisao: body.decisao,
          confirmarSafePoint: body.confirmarSafePoint
        });
        notificarInbox(resultado.inbox);
        ralphStream.recarregar();
        responderJson(req, res, 200, resultado);
      } catch (err) {
        responderJson(req, res, err.statusHttp || 400, {
          ok: false,
          erro: err.erro || err.message || 'Erro ao destravar item do Ralph Loop.'
        });
      }
      return;
    }

    if (pathname === '/api/ralph/pause') {
      if (req.method === 'POST') {
        try {
          const body = await lerCorpoJson(req);
          const snap = body.cancelar === true
            ? ralphStream.cancelarPausa()
            : ralphStream.solicitarPausa(body.motivo);
          responderJson(req, res, 200, { ok: true, ...snap });
        } catch (err) {
          responderJson(req, res, err.statusHttp || 400, {
            ok: false,
            erro: err.erro || err.message || 'Erro ao atualizar pausa do Ralph Loop.'
          });
        }
        return;
      }
      if (req.method === 'DELETE') {
        const snap = ralphStream.cancelarPausa();
        responderJson(req, res, 200, { ok: true, ...snap });
        return;
      }
      responderJson(req, res, 405, { ok: false, erro: 'Método não suportado nesta rota.' });
      return;
    }

    // API Live Chat Mirror & Prompt Injection Bridge
    if (pathname === '/api/chat/history' && req.method === 'GET') {
      const historico = liveChat.obterHistorico();
      responderJson(req, res, 200, {
        ...historico,
        ideBridge: enriquecerTelemetriaComAlertas(historico.ideBridge)
      });
      return;
    }

    if (pathname === '/api/chat/send' && req.method === 'POST') {
      try {
        const body = await lerCorpoJson(req);
        const resChat = liveChat.enviarChatParaIde({
          text: body.text,
          personaId: body.personaId,
          source: body.source || 'office'
        });
        responderJson(req, res, 200, resChat);
      } catch (err) {
        responderJson(req, res, err.statusHttp || 400, {
          ok: false,
          erro: err.erro || err.message || 'Erro ao enviar mensagem para a IDE.'
        });
      }
      return;
    }

    // API Ponte IDE (.vsix / Deep Links / Watchers Nível 0)
    if (pathname === '/api/ide/status' && req.method === 'GET') {
      const addr = server.address();
      const portaAtiva = typeof addr === 'object' && addr ? addr.port : port;
      responderJson(req, res, 200, {
        ...enriquecerTelemetriaComAlertas(liveChat.obterStatusIdeBridge()),
        port: portaAtiva
      });
      return;
    }

    if (pathname === '/api/ide/heartbeat' && req.method === 'POST') {
      try {
        const body = await lerCorpoJson(req);
        const status = liveChat.registrarHeartbeatIde(body);
        responderJson(req, res, 200, { ok: true, ideBridge: status });
      } catch (err) {
        responderJson(req, res, err.statusHttp || 400, {
          ok: false,
          erro: err.erro || err.message || 'Falha ao registrar heartbeat da IDE.'
        });
      }
      return;
    }

    if (pathname === '/api/ide/telemetry' && req.method === 'POST') {
      try {
        const body = await lerCorpoJson(req);
        const status = enriquecerTelemetriaComAlertas(liveChat.atualizarTelemetriaIde(body));
        responderJson(req, res, 200, {
          ok: true,
          ideBridge: status,
          alertasHarness: status.alertasHarness
        });
      } catch (err) {
        responderJson(req, res, err.statusHttp || 400, {
          ok: false,
          erro: err.erro || err.message || 'Falha ao registrar telemetria da IDE.'
        });
      }
      return;
    }

    if (pathname === '/api/ide/open' && req.method === 'POST') {
      try {
        const body = await lerCorpoJson(req);
        const resultado = liveChat.abrirArquivoNaIde({
          filePath: body.filePath,
          line: body.line,
          column: body.column
        });
        responderJson(req, res, resultado.statusHttp || 200, resultado);
      } catch (err) {
        responderJson(req, res, err.statusHttp || 400, {
          ok: false,
          erro: err.erro || err.message || 'Falha ao abrir arquivo no editor.'
        });
      }
      return;
    }

    if (pathname === '/api/ide/actions' && req.method === 'GET') {
      responderJson(req, res, 200, { actions: liveChat.listarAcoesPendentes() });
      return;
    }

    if (pathname.startsWith('/api/ide/actions/') && pathname.endsWith('/ack') && req.method === 'POST') {
      const actionId = decodeURIComponent(
        pathname.slice('/api/ide/actions/'.length, -'/ack'.length)
      ).trim();
      const confirmado = liveChat.confirmarAcaoIde(actionId);
      responderJson(req, res, confirmado ? 200 : 404, {
        ok: confirmado,
        id: actionId
      });
      return;
    }

    // API Estado
    if (pathname === '/api/estado') {
      if (req.method === 'POST') {
        try {
          const parsed = await lerCorpoJson(req);
          salvarEstadoAtomico(rootDir, parsed);
          atualizarIndiceHoldEstado(parsed);
          notificarClientes();
          responderJson(req, res, 200, { ok: true });
        } catch (err) {
          responderJson(req, res, err.statusHttp || 400, {
            ok: false,
            erro: err.erro || err.message || 'Erro ao salvar estado.'
          });
        }
        return;
      }

      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        ...obterCorsHeaders(req)
      });
      res.end(lerEstadoRaw());
      return;
    }

    // API Central de Operações (Comandos permitidos)
    if (pathname === '/api/comando') {
      if (req.method !== 'POST') {
        responderJson(req, res, 405, { ok: false, erro: 'Método não permitido. Utilize POST.' });
        return;
      }
      try {
        const body = await lerCorpoJson(req);
        const resultado = await motor.executarComando({
          comando: body.comando,
          args: body.args,
          entrada: body.entrada,
          origemPersona: body.origemPersona
        });
        responderJson(req, res, resultado.statusHttp || 200, resultado);
      } catch (err) {
        responderJson(req, res, err.statusHttp || 400, {
          ok: false,
          erro: err.erro || err.message || 'Falha ao processar comando.'
        });
      }
      return;
    }

    // API Execução direta de demandas da Inbox no Chat Ao Vivo da IDE (REC-182)
    if (pathname === '/api/inbox/executar') {
      if (req.method !== 'POST') {
        responderJson(req, res, 405, { ok: false, erro: 'Método não suportado nesta rota.' });
        return;
      }
      try {
        const body = await lerCorpoJson(req);
        const modoFila = body.modo === 'fila';
        const inbox = lerInbox(rootDir);
        const bridge = liveChat.obterStatusIdeBridge();

        if (modoFila) {
          const pendentes = ordenarItensInboxCronologico(
            inbox.itens.filter((it) => it.status === 'pendente' || it.status === 'em_execucao')
          );
          if (pendentes.length === 0) {
            responderJson(req, res, 400, {
              ok: false,
              erro: 'Não há demandas pendentes na fila para executar.'
            });
            return;
          }
          const prompt = montarPromptExecucaoFilaInbox(pendentes, { maxChars: 4000 });
          const personaId = 'AGT-006';
          if (bridge.connected) {
            const chatRes = liveChat.enviarChatParaIde({
              text: prompt,
              personaId,
              source: 'inbox'
            });
            responderJson(req, res, 200, {
              ok: true,
              modo: 'fila',
              canal: 'chat_ide',
              delivery: 'ide_bridge',
              prompt,
              personaId,
              pendentesCount: pendentes.length,
              ordemIds: pendentes.map((it) => it.id),
              message: chatRes.message,
              action: chatRes.action
            });
          } else {
            responderJson(req, res, 200, {
              ok: true,
              modo: 'fila',
              canal: 'offline',
              delivery: 'clipboard_fallback',
              prompt,
              personaId,
              pendentesCount: pendentes.length,
              ordemIds: pendentes.map((it) => it.id)
            });
          }
          return;
        }

        const id = typeof body.id === 'string' ? body.id.trim() : '';
        if (!id) {
          responderJson(req, res, 400, {
            ok: false,
            erro: 'Informe o identificador da demanda ou o modo de execução da fila.'
          });
          return;
        }

        const item = inbox.itens.find((it) => it.id === id);
        if (!item) {
          responderJson(req, res, 404, {
            ok: false,
            erro: `Demanda ${id} não encontrada na Inbox.`
          });
          return;
        }

        const prompt = montarPromptExecucaoInbox(item);
        const personaId = item.personaSugerida || 'AGT-001';
        if (bridge.connected) {
          const chatRes = liveChat.enviarChatParaIde({
            text: prompt,
            personaId,
            source: 'inbox'
          });
          responderJson(req, res, 200, {
            ok: true,
            modo: 'item',
            canal: 'chat_ide',
            delivery: 'ide_bridge',
            prompt,
            personaId,
            message: chatRes.message,
            action: chatRes.action,
            item
          });
        } else {
          responderJson(req, res, 200, {
            ok: true,
            modo: 'item',
            canal: 'offline',
            delivery: 'clipboard_fallback',
            prompt,
            personaId,
            item
          });
        }
      } catch (err) {
        responderJson(req, res, err.statusHttp || 400, {
          ok: false,
          erro: err.erro || err.message || 'Erro ao executar demanda da Inbox na IDE.'
        });
      }
      return;
    }

    // API Fila Inbox (.agents/inbox.json)
    if (pathname === '/api/inbox' || pathname.startsWith('/api/inbox/')) {
      const idPath = pathname.startsWith('/api/inbox/')
        ? decodeURIComponent(pathname.slice('/api/inbox/'.length)).trim()
        : '';

      if (req.method === 'GET') {
        responderJson(req, res, 200, lerInbox(rootDir));
        return;
      }

      if (req.method === 'POST') {
        try {
          const body = await lerCorpoJson(req);
          const { item, inbox } = adicionarItemInbox(rootDir, {
            texto: body.texto,
            personaSugerida: body.personaSugerida,
            tipo: body.tipo
          });
          notificarInbox(inbox);
          responderJson(req, res, 201, { ok: true, item, inbox });
        } catch (err) {
          responderJson(req, res, err.statusHttp || 400, {
            ok: false,
            erro: err.erro || err.message || 'Erro ao adicionar demanda na Inbox.'
          });
        }
        return;
      }

      if (req.method === 'PATCH') {
        try {
          const body = await lerCorpoJson(req);
          const id = body.id || searchParams.get('id') || idPath;
          if (!id) {
            responderJson(req, res, 400, { ok: false, erro: 'Informe o identificador da demanda.' });
            return;
          }
          const atualizado = atualizarStatusItemInbox(rootDir, id, body.status);
          if (!atualizado) {
            responderJson(req, res, 404, { ok: false, erro: 'Item da Inbox não encontrado.' });
            return;
          }
          notificarInbox(atualizado.inbox);
          responderJson(req, res, 200, { ok: true, item: atualizado.item, inbox: atualizado.inbox });
        } catch (err) {
          responderJson(req, res, err.statusHttp || 400, {
            ok: false,
            erro: err.erro || err.message || 'Erro ao atualizar item da Inbox.'
          });
        }
        return;
      }

      if (req.method === 'DELETE') {
        try {
          const body = await lerCorpoJson(req);
          const limparTudo = searchParams.get('tudo') === 'true' || body.tudo === true;
          if (limparTudo) {
            const inbox = limparInbox(rootDir);
            notificarInbox(inbox);
            responderJson(req, res, 200, { ok: true, inbox });
            return;
          }
          const id = searchParams.get('id') || body.id || idPath;
          if (!id) {
            responderJson(req, res, 400, { ok: false, erro: 'Informe o identificador para remoção.' });
            return;
          }
          const resRemocao = removerItemInbox(rootDir, id);
          if (!resRemocao.removido) {
            responderJson(req, res, 404, { ok: false, erro: 'Item da Inbox não encontrado.' });
            return;
          }
          notificarInbox(resRemocao.inbox);
          responderJson(req, res, 200, { ok: true, inbox: resRemocao.inbox });
        } catch (err) {
          responderJson(req, res, err.statusHttp || 400, {
            ok: false,
            erro: err.erro || err.message || 'Erro ao remover item da Inbox.'
          });
        }
        return;
      }

      responderJson(req, res, 405, { ok: false, erro: 'Método não suportado nesta rota.' });
      return;
    }

    // Arquivos estáticos
    const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const filePath = path.resolve(publicDir, relativePath);
    const resolvedPublic = path.resolve(publicDir);

    if (filePath !== resolvedPublic && !filePath.startsWith(resolvedPublic + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Acesso Proibido');
      return;
    }

    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache'
      });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Arquivo não encontrado no Escritório GruppeNexus.');
    }
  });

  function fecharServidor() {
    clearInterval(holdExpiryTimer);
    clearInterval(heartbeatTimer);
    clearTimeout(debounceEstadoTimer);
    clearTimeout(debounceInboxTimer);
    if (dirWatcher) {
      try {
        dirWatcher.close();
      } catch {}
      dirWatcher = null;
    }
    if (watchersAtivos) {
      try {
        fs.unwatchFile(estadoPath, onEstadoStat);
        fs.unwatchFile(inboxPath, onInboxStat);
        fs.unwatchFile(alertaPath, onAlertaStat);
      } catch {}
      watchersAtivos = false;
    }
    motor.dispose();
    liveChat.dispose();
    ralphStream.dispose();
    qaHomologacao.dispose();
    lotesPainel.dispose();
    for (const client of sseClients) {
      try {
        client.end();
      } catch {}
    }
    sseClients.clear();
    limparPid();

    if (serverIpv6) {
      try {
        serverIpv6.closeAllConnections?.();
        serverIpv6.close();
      } catch {}
      serverIpv6 = null;
    }

    return new Promise((resolve) => {
      if (!server.listening) {
        resolve();
        return;
      }
      server.closeAllConnections?.();
      server.close(() => resolve());
    });
  }

  /**
   * Escuta também no loopback IPv6 (::1) na mesma porta. No Windows, "localhost"
   * resolve primeiro para ::1; sem este listener cada conexão nova aguarda ~2 s
   * pela recusa no IPv6 antes de cair para 127.0.0.1. Falhas (IPv6 desativado,
   * porta ocupada) são ignoradas, pois o listener IPv4 continua atendendo.
   */
  function escutarLoopbackIpv6(portaAtiva) {
    if (host !== '127.0.0.1') return;
    const extra = http.createServer((req, res) => server.emit('request', req, res));
    extra.on('error', () => {
      if (serverIpv6 === extra) serverIpv6 = null;
    });
    extra.listen(portaAtiva, '::1');
    serverIpv6 = extra;
  }

  function iniciar() {
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => {
        server.off('error', reject);
        gravarPid();
        const addr = server.address();
        const portaAtiva = typeof addr === 'object' && addr ? addr.port : port;
        escutarLoopbackIpv6(portaAtiva);
        if (autoOpen) {
          abrirNavegador(`http://localhost:${portaAtiva}`, { forcarSistema, modoApp });
        }
        resolve({ server, port: portaAtiva, host });
      });
    });
  }

  return {
    server,
    motor,
    liveChat,
    ralphStream,
    qaHomologacao,
    lotesPainel,
    iniciar,
    fecharServidor,
    notificarClientes,
    notificarInbox,
    expirarHoldsVisuais,
    limparPid
  };
}

export function resolverPortaCli(argv = process.argv.slice(2), fallback = DEFAULT_PORT) {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--port' && argv[i + 1]) {
      const n = Number(argv[i + 1]);
      if (Number.isInteger(n) && n >= 1024 && n <= 65535) return n;
    } else if (arg.startsWith('--port=')) {
      const n = Number(arg.slice(7));
      if (Number.isInteger(n) && n >= 1024 && n <= 65535) return n;
    }
  }
  return fallback;
}

export function resolverRootCli(argv = process.argv.slice(2), fallback = DEFAULT_ROOT_DIR) {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--root' && argv[i + 1]) {
      return path.resolve(argv[i + 1]);
    }
    if (arg.startsWith('--root=')) {
      const v = arg.slice(7).trim();
      if (v) return path.resolve(v);
    }
  }
  if (process.env.NEXUS_ROOT_DIR && process.env.NEXUS_ROOT_DIR.trim()) {
    return path.resolve(process.env.NEXUS_ROOT_DIR.trim());
  }
  return fallback;
}

const isEntrypoint = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isEntrypoint) {
  const autoOpen = !process.argv.includes('--no-open');
  const externalBrowser = process.argv.includes('--external') || process.argv.includes('--externo');
  const rootCli = resolverRootCli(process.argv.slice(2), DEFAULT_ROOT_DIR);
  const fallbackPort = process.env.PORT
    ? DEFAULT_PORT
    : resolverOfficePortConfig(carregarNexusConfig(rootCli), { fallback: DEFAULT_PORT });
  const portaCli = resolverPortaCli(process.argv.slice(2), fallbackPort);
  const instancia = criarServidorEscritorio({
    rootDir: rootCli,
    port: portaCli,
    host: DEFAULT_HOST,
    autoOpen,
    forcarSistema: externalBrowser,
    modoApp: process.argv.includes('--app'),
    writePid: true
  });

  process.on('exit', () => instancia.limparPid());
  process.on('SIGINT', async () => {
    await instancia.fecharServidor();
    process.exit(0);
  });
  process.on('SIGTERM', async () => {
    await instancia.fecharServidor();
    process.exit(0);
  });

  instancia.iniciar().then(({ port }) => {
    console.log(`
┌─────────────────────────────────────────────────────────────┐
│             🏢 ESCRITÓRIO VIRTUAL GRUPPENEXUS               │
│                                                             │
│   Dashboard Pixel Art em Tempo Real:                        │
│   👉 http://localhost:${port}                                │
│                                                             │
│   Central: http://127.0.0.1:${port}/api/comando             │
│   Conectado a: .agents/estado.json & .agents/inbox.json     │
│   Pressione Ctrl+C para encerrar.                           │
└─────────────────────────────────────────────────────────────┘
    `);
  });
}
