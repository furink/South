import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lerEstadoJson } from '../agt_ia_hook.mjs';
import { detectarWsl } from './abrir_navegador.mjs';

const PASTAS_USUARIO_WINDOWS_IGNORADAS = new Set([
  'public',
  'default',
  'default user',
  'all users',
  'defaultapppool'
]);

/**
 * Converte caminho Windows absoluto para caminho POSIX no ambiente WSL (/mnt/<drive>/...).
 */
export function converterCaminhoWindowsParaWsl(winPath) {
  if (typeof winPath !== 'string') return null;
  const m = winPath.trim().match(/^([a-zA-Z]):[\\/](.*)$/);
  if (!m) return null;
  const drive = m[1].toLowerCase();
  const resto = m[2].replace(/\\/g, '/');
  return `/mnt/${drive}/${resto}`;
}

/**
 * Descobre diretórios `.gemini/antigravity/brain` do host Windows acessíveis via `/mnt/c/Users/*` no WSL.
 */
export function obterDiretoriosBrainWsl({
  mntUsersDir = '/mnt/c/Users',
  existsSync = fs.existsSync,
  readdirSync = fs.readdirSync
} = {}) {
  const encontrados = [];
  if (!mntUsersDir || !existsSync(mntUsersDir)) return encontrados;

  let entries = [];
  try {
    entries = readdirSync(mntUsersDir, { withFileTypes: true });
  } catch {
    return encontrados;
  }

  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    if (PASTAS_USUARIO_WINDOWS_IGNORADAS.has(ent.name.toLowerCase())) continue;
    const brainDir = path.join(mntUsersDir, ent.name, '.gemini', 'antigravity', 'brain');
    if (existsSync(brainDir)) {
      encontrados.push(brainDir);
    }
  }
  return encontrados;
}

const DEFAULT_MAX_MESSAGES = 60;
const IDE_HEARTBEAT_TTL_MS = 35_000;
const MAX_ACTIONS_QUEUE = 40;

const IDE_URI_SCHEMES = {
  antigravity: 'antigravity',
  cursor: 'cursor',
  vscode: 'vscode'
};

/**
 * Remove blocos de metadados internos de prompts USER_INPUT do transcript.jsonl.
 */
export function limparTextoPromptUsuario(rawContent) {
  if (typeof rawContent !== 'string') return '';
  let texto = rawContent.trim();
  const reqMatch = texto.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i);
  if (reqMatch) {
    texto = reqMatch[1].trim();
  } else {
    texto = texto
      .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, '')
      .replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/gi, '')
      .trim();
  }
  return texto;
}

/**
 * Converte uma linha JSONL do transcript.jsonl em mensagem espelhável ou null.
 */
export function extrairMensagemTranscriptLinha(linhaRaw, { sourceFile = null } = {}) {
  if (!linhaRaw || typeof linhaRaw !== 'string') return null;
  const trimmed = linhaRaw.trim();
  if (!trimmed) return null;

  let obj;
  try {
    obj = JSON.parse(trimmed);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== 'object') return null;

  const ts = typeof obj.created_at === 'string' ? obj.created_at : new Date().toISOString();
  const step = obj.step_index ?? ts;

  if (obj.type === 'USER_INPUT') {
    const text = limparTextoPromptUsuario(obj.content);
    if (!text) return null;
    return {
      id: `tr-user-${step}`,
      role: 'user',
      source: 'ide_transcript',
      personaId: null,
      author: 'Você (IDE)',
      text,
      timestamp: ts,
      sourceFile
    };
  }

  if (obj.type === 'PLANNER_RESPONSE' && typeof obj.content === 'string') {
    const text = obj.content.trim();
    if (!text) return null;
    return {
      id: `tr-assistant-${step}`,
      role: 'assistant',
      source: 'ide_transcript',
      personaId: null,
      author: 'Agente (IDE)',
      text,
      timestamp: ts,
      sourceFile
    };
  }

  return null;
}

/**
 * Localiza o arquivo transcript.jsonl mais recente nos diretórios candidatos do Antigravity/IDE.
 */
export function localizarTranscriptMaisRecente({
  explicitPath = null,
  searchDirs = null,
  wsl = detectarWsl(),
  mntUsersDir = '/mnt/c/Users'
} = {}) {
  const candidates = [];
  const envPath = process.env.NEXUS_TRANSCRIPT_PATH;
  const direto = explicitPath || envPath;
  if (direto && fs.existsSync(direto)) {
    return direto;
  }
  if (wsl && direto) {
    const diretoWsl = converterCaminhoWindowsParaWsl(direto);
    if (diretoWsl && fs.existsSync(diretoWsl)) {
      return diretoWsl;
    }
  }

  const baseDirs = Array.isArray(searchDirs) && searchDirs.length > 0
    ? [...searchDirs]
    : [
        process.env.ANTIGRAVITY_APP_DATA_DIR
          ? path.join(process.env.ANTIGRAVITY_APP_DATA_DIR, 'brain')
          : null,
        wsl && process.env.ANTIGRAVITY_APP_DATA_DIR && converterCaminhoWindowsParaWsl(process.env.ANTIGRAVITY_APP_DATA_DIR)
          ? path.join(converterCaminhoWindowsParaWsl(process.env.ANTIGRAVITY_APP_DATA_DIR), 'brain')
          : null,
        path.join(os.homedir(), '.gemini', 'antigravity', 'brain')
      ].filter(Boolean);

  if (wsl) {
    baseDirs.push(...obterDiretoriosBrainWsl({ mntUsersDir }));
  }

  const dirs = [...new Set(baseDirs)];

  for (const brainDir of dirs) {
    if (!fs.existsSync(brainDir)) continue;
    let entries = [];
    try {
      entries = fs.readdirSync(brainDir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      const p = path.join(brainDir, ent.name, '.system_generated', 'logs', 'transcript.jsonl');
      try {
        const st = fs.statSync(p);
        if (st.isFile()) {
          candidates.push({ path: p, mtimeMs: st.mtimeMs });
        }
      } catch {
        // Ignora sessões sem transcript
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return candidates[0].path;
}

/**
 * Resolve caminho relativo ou absoluto garantindo contenção dentro do workspace (anti path traversal).
 */
export function resolverCaminhoSeguroWorkspace(rootDir, filePath) {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    return { ok: false, erro: 'Informe o caminho do arquivo.' };
  }
  const limpo = filePath.trim().replace(/^["']|["']$/g, '');
  const rootResolved = path.resolve(rootDir);
  const absResolved = path.isAbsolute(limpo)
    ? path.resolve(limpo)
    : path.resolve(rootResolved, limpo);

  const rel = path.relative(rootResolved, absResolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return { ok: false, erro: 'Acesso negado: caminho fora do workspace atual.' };
  }
  return {
    ok: true,
    absolutePath: absResolved,
    relativePath: rel.replace(/\\/g, '/')
  };
}

/**
 * Monta deep-links nativos `antigravity://`, `cursor://` e `vscode://` para arquivo e linha.
 */
export function gerarDeepLinksArquivo(absolutePath, { line = 1, column = 1, preferredIde = 'vscode' } = {}) {
  const linhaNum = Math.max(1, Number.parseInt(String(line || 1), 10) || 1);
  const colNum = Math.max(1, Number.parseInt(String(column || 1), 10) || 1);
  const norm = absolutePath.replace(/\\/g, '/');
  const prefixed = norm.startsWith('/') ? norm : `/${norm}`;
  const encodedPath = encodeURI(prefixed);

  const uris = {};
  for (const [ide, scheme] of Object.entries(IDE_URI_SCHEMES)) {
    uris[ide] = `${scheme}://file${encodedPath}:${linhaNum}:${colNum}`;
  }
  const schemePreferido = IDE_URI_SCHEMES[preferredIde] ? preferredIde : 'vscode';
  return {
    uri: uris[schemePreferido],
    uris,
    line: linhaNum,
    column: colNum
  };
}

/**
 * Cria gerenciador de Live Chat Mirror, Ponte IDE e Telemetria Nível 0.
 */
export function criarGerenciadorLiveChat({
  rootDir,
  transcriptPath = null,
  transcriptSearchDirs = null,
  enableWatchers = true,
  maxMessages = DEFAULT_MAX_MESSAGES,
  onChatMessage = () => {},
  onIdeAction = () => {},
  onIdeTelemetry = () => {}
} = {}) {
  const messages = [];
  const seenIds = new Set();
  const ideClients = new Map();
  const sseBridgeIds = new Set();
  const pendingActions = [];
  let actionCounter = 0;

  let activeTranscriptPath = null;
  let lastOffset = 0;
  let partialLineBuffer = '';
  let transcriptWatcher = null;
  let scanTimer = null;
  let lastEstadoRespostaKey = '';

  const telemetry = {
    ide: null,
    workspace: path.basename(rootDir || process.cwd()),
    activeFile: null,
    activeLine: 1,
    lastSavedFile: null,
    lastSavedAt: null,
    branch: null,
    diagnostics: { errors: 0, warnings: 0 },
    updatedAt: null
  };

  function lerConfigLiveChat() {
    try {
      const cfgPath = path.join(rootDir, '.agents', 'nexus.config.json');
      if (!fs.existsSync(cfgPath)) return {};
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
      return cfg?.liveChat || {};
    } catch {
      return {};
    }
  }

  function registrarMensagem(msg, { emit = true } = {}) {
    if (!msg || !msg.text) return null;
    const dedupKey = msg.id || `${msg.role}:${msg.timestamp}:${msg.text.slice(0, 80)}`;
    if (seenIds.has(dedupKey)) return null;
    seenIds.add(dedupKey);
    if (seenIds.size > maxMessages * 4) {
      const first = seenIds.values().next().value;
      seenIds.delete(first);
    }

    messages.push(msg);
    if (messages.length > maxMessages) {
      messages.splice(0, messages.length - maxMessages);
    }
    if (emit) {
      onChatMessage(msg);
    }
    return msg;
  }

  function carregarDeltaTranscript(caminho, { emitirEventos = true, leituraInicial = false } = {}) {
    if (!caminho || !fs.existsSync(caminho)) return 0;
    let stat;
    try {
      stat = fs.statSync(caminho);
    } catch {
      return 0;
    }

    if (stat.size < lastOffset) {
      lastOffset = 0;
      partialLineBuffer = '';
    }

    if (stat.size === lastOffset) return 0;

    let fd;
    let chunkStr = '';
    try {
      fd = fs.openSync(caminho, 'r');
      const len = stat.size - lastOffset;
      const buf = Buffer.allocUnsafe(len);
      fs.readSync(fd, buf, 0, len, lastOffset);
      lastOffset = stat.size;
      chunkStr = buf.toString('utf-8');
    } catch {
      return 0;
    } finally {
      if (fd !== undefined) {
        try { fs.closeSync(fd); } catch {}
      }
    }

    const combined = partialLineBuffer + chunkStr;
    const lines = combined.split(/\r?\n/);
    partialLineBuffer = lines.pop() ?? '';

    const parsed = [];
    for (const line of lines) {
      const m = extrairMensagemTranscriptLinha(line, { sourceFile: caminho });
      if (m) parsed.push(m);
    }

    const slice = leituraInicial && parsed.length > maxMessages
      ? parsed.slice(-maxMessages)
      : parsed;

    let adicionadas = 0;
    for (const msg of slice) {
      const res = registrarMensagem(msg, { emit: emitirEventos });
      if (res) adicionadas++;
    }
    return adicionadas;
  }

  function sincronizarEstadoResposta() {
    try {
      const estado = lerEstadoJson(rootDir);
      const texto = typeof estado?.ultima_resposta === 'string' ? estado.ultima_resposta.trim() : '';
      if (!texto) return null;
      const ts = estado.ultima_atualizacao || '';
      const key = `${ts}:${texto.slice(0, 120)}`;
      if (key === lastEstadoRespostaKey) return null;
      lastEstadoRespostaKey = key;

      const agenteAtivo = Object.entries(estado?.colaboradores || {}).find(
        ([, c]) => c && c.status && !['ocioso', 'descanso', 'dormindo'].includes(c.status)
      );
      const personaId = agenteAtivo ? agenteAtivo[0] : 'AGT-006';
      const author = agenteAtivo ? `${agenteAtivo[0]} ${agenteAtivo[1].nome || ''}`.trim() : 'Agente';

      return registrarMensagem({
        id: `estado-${Buffer.from(key).toString('base64url').slice(0, 20)}`,
        role: 'assistant',
        source: 'estado_json',
        personaId,
        author,
        text: texto,
        timestamp: ts || new Date().toISOString()
      });
    } catch {
      return null;
    }
  }

  function anexarWatcherTranscript(novoCaminho, { leituraInicial = false } = {}) {
    if (novoCaminho === activeTranscriptPath) {
      return carregarDeltaTranscript(activeTranscriptPath, { emitirEventos: !leituraInicial, leituraInicial });
    }

    if (transcriptWatcher) {
      try { transcriptWatcher.close(); } catch {}
      transcriptWatcher = null;
    }

    activeTranscriptPath = novoCaminho;
    lastOffset = 0;
    partialLineBuffer = '';

    if (!activeTranscriptPath) return 0;

    const qtd = carregarDeltaTranscript(activeTranscriptPath, {
      emitirEventos: !leituraInicial,
      leituraInicial
    });

    if (enableWatchers) {
      try {
        transcriptWatcher = fs.watch(activeTranscriptPath, () => {
          carregarDeltaTranscript(activeTranscriptPath, { emitirEventos: true });
        });
      } catch {
        // Fallback coberto pelo scanTimer
      }
    }
    return qtd;
  }

  function descobrirEAtualizarTranscript({ leituraInicial = false } = {}) {
    const cfg = lerConfigLiveChat();
    const explicit = transcriptPath || cfg.transcriptPath || null;
    const dirs = transcriptSearchDirs || cfg.transcriptSearchDirs || null;
    const encontrado = localizarTranscriptMaisRecente({ explicitPath: explicit, searchDirs: dirs });
    if (encontrado && encontrado !== activeTranscriptPath) {
      anexarWatcherTranscript(encontrado, { leituraInicial });
    } else if (activeTranscriptPath) {
      carregarDeltaTranscript(activeTranscriptPath, { emitirEventos: !leituraInicial });
    }
  }

  function limparClientesExpirados(agoraMs = Date.now()) {
    for (const [id, info] of ideClients.entries()) {
      if (agoraMs - info.lastSeenMs > IDE_HEARTBEAT_TTL_MS) {
        ideClients.delete(id);
      }
    }
  }

  function obterStatusIdeBridge() {
    limparClientesExpirados();
    const clientes = Array.from(ideClients.values()).sort((a, b) => b.lastSeenMs - a.lastSeenMs);
    const principal = clientes[0] || null;
    const conectado = clientes.length > 0 || sseBridgeIds.size > 0;
    const ide = principal?.ide || telemetry.ide || null;

    return {
      connected: conectado,
      ide,
      clientsCount: Math.max(clientes.length, sseBridgeIds.size),
      clients: clientes.map((c) => ({
        clientId: c.clientId,
        ide: c.ide,
        version: c.version || null,
        workspace: c.workspace || null,
        lastSeenAt: new Date(c.lastSeenMs).toISOString()
      })),
      pendingActions: pendingActions.length,
      transcriptPath: activeTranscriptPath,
      telemetry: { ...telemetry }
    };
  }

  function registrarHeartbeatIde({ clientId = 'default', ide = 'vscode', version = null, workspace = null } = {}) {
    const agoraMs = Date.now();
    const idNorm = String(clientId || 'default').slice(0, 64);
    const ideNorm = ['antigravity', 'cursor', 'vscode'].includes(String(ide).toLowerCase())
      ? String(ide).toLowerCase()
      : 'vscode';

    ideClients.set(idNorm, {
      clientId: idNorm,
      ide: ideNorm,
      version,
      workspace,
      lastSeenMs: agoraMs
    });
    telemetry.ide = ideNorm;
    if (workspace) telemetry.workspace = workspace;
    telemetry.updatedAt = new Date(agoraMs).toISOString();

    const status = obterStatusIdeBridge();
    onIdeTelemetry(status);
    return status;
  }

  function registrarConexaoSseBridge(bridgeId, ide = 'vscode') {
    sseBridgeIds.add(bridgeId);
    if (!telemetry.ide && ide) telemetry.ide = ide;
    const status = obterStatusIdeBridge();
    onIdeTelemetry(status);
    return status;
  }

  function removerConexaoSseBridge(bridgeId) {
    sseBridgeIds.delete(bridgeId);
    ideClients.delete(bridgeId);
    limparClientesExpirados();
    if (sseBridgeIds.size === 0 && ideClients.size === 0) {
      telemetry.diagnostics = { errors: 0, warnings: 0 };
    }
    onIdeTelemetry(obterStatusIdeBridge());
  }

  function enfileirarAcaoIde(tipo, payload) {
    actionCounter++;
    const action = {
      id: `act-${Date.now()}-${actionCounter}`,
      type: tipo,
      payload,
      createdAt: new Date().toISOString()
    };
    pendingActions.push(action);
    if (pendingActions.length > MAX_ACTIONS_QUEUE) {
      pendingActions.splice(0, pendingActions.length - MAX_ACTIONS_QUEUE);
    }
    onIdeAction(action);
    return action;
  }

  function confirmarAcaoIde(actionId) {
    const idx = pendingActions.findIndex((a) => a.id === actionId);
    if (idx === -1) return false;
    pendingActions.splice(idx, 1);
    return true;
  }

  function enviarChatParaIde({ text, personaId = null, source = 'office' } = {}) {
    const limpo = typeof text === 'string' ? text.trim() : '';
    if (!limpo) {
      throw new Error('Digite uma mensagem antes de enviar para o chat da IDE.');
    }
    if (limpo.length > 4000) {
      throw new Error('A mensagem excede o limite de 4000 caracteres.');
    }

    const msg = registrarMensagem({
      id: `office-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
      role: 'user',
      source,
      personaId: personaId || null,
      author: personaId ? `Você → ${personaId}` : 'Você (Escritório)',
      text: limpo,
      timestamp: new Date().toISOString()
    });

    const bridge = obterStatusIdeBridge();
    const action = enfileirarAcaoIde('chat_prompt', {
      text: limpo,
      personaId: personaId || null,
      source
    });

    return {
      ok: true,
      message: msg,
      action,
      delivery: bridge.connected ? 'ide_bridge' : 'queued_for_ide',
      ideBridge: bridge
    };
  }

  function abrirArquivoNaIde({ filePath, line = 1, column = 1 } = {}) {
    const resolvido = resolverCaminhoSeguroWorkspace(rootDir, filePath);
    if (!resolvido.ok) {
      return { ok: false, statusHttp: 403, erro: resolvido.erro };
    }

    const bridge = obterStatusIdeBridge();
    const deepLinks = gerarDeepLinksArquivo(resolvido.absolutePath, {
      line,
      column,
      preferredIde: bridge.ide || 'vscode'
    });

    const action = enfileirarAcaoIde('open_file', {
      filePath: resolvido.relativePath,
      absolutePath: resolvido.absolutePath,
      line: deepLinks.line,
      column: deepLinks.column
    });

    return {
      ok: true,
      statusHttp: 200,
      delivery: bridge.connected ? 'ide_bridge' : 'uri_fallback',
      filePath: resolvido.relativePath,
      line: deepLinks.line,
      column: deepLinks.column,
      uri: deepLinks.uri,
      uris: deepLinks.uris,
      action
    };
  }

  function atualizarTelemetriaIde(payload = {}) {
    const agoraIso = new Date().toISOString();
    if (payload.ide) telemetry.ide = String(payload.ide).toLowerCase();
    if (typeof payload.branch === 'string' && payload.branch.trim()) {
      telemetry.branch = payload.branch.trim();
    }
    if (payload.diagnostics && typeof payload.diagnostics === 'object') {
      telemetry.diagnostics = {
        errors: Math.max(0, Number(payload.diagnostics.errors) || 0),
        warnings: Math.max(0, Number(payload.diagnostics.warnings) || 0)
      };
    }

    const caminhoBruto = payload.filePath || payload.activeFile;
    if (typeof caminhoBruto === 'string' && caminhoBruto.trim()) {
      const seg = resolverCaminhoSeguroWorkspace(rootDir, caminhoBruto);
      const rel = seg.ok ? seg.relativePath : caminhoBruto.trim();
      if (payload.event === 'file_saved') {
        telemetry.lastSavedFile = rel;
        telemetry.lastSavedAt = agoraIso;
      }
      telemetry.activeFile = rel;
      if (payload.line) telemetry.activeLine = Math.max(1, Number(payload.line) || 1);
    }

    telemetry.updatedAt = agoraIso;
    if (payload.clientId || payload.ide) {
      registrarHeartbeatIde({
        clientId: payload.clientId || 'telemetry',
        ide: payload.ide || telemetry.ide || 'vscode',
        workspace: payload.workspace || telemetry.workspace
      });
    } else {
      onIdeTelemetry(obterStatusIdeBridge());
    }
    return obterStatusIdeBridge();
  }

  // Carga inicial silenciosa + polling leve caso novo transcript seja criado
  descobrirEAtualizarTranscript({ leituraInicial: true });
  sincronizarEstadoResposta();

  if (enableWatchers) {
    scanTimer = setInterval(() => {
      descobrirEAtualizarTranscript({ leituraInicial: false });
    }, 1500);
    scanTimer.unref?.();
  }

  function dispose() {
    if (scanTimer) {
      clearInterval(scanTimer);
      scanTimer = null;
    }
    if (transcriptWatcher) {
      try { transcriptWatcher.close(); } catch {}
      transcriptWatcher = null;
    }
  }

  return {
    obterHistorico: () => ({
      messages: [...messages],
      transcriptPath: activeTranscriptPath,
      ideBridge: obterStatusIdeBridge()
    }),
    obterStatusIdeBridge,
    registrarHeartbeatIde,
    registrarConexaoSseBridge,
    removerConexaoSseBridge,
    atualizarTelemetriaIde,
    enviarChatParaIde,
    abrirArquivoNaIde,
    enfileirarAcaoIde,
    listarAcoesPendentes: () => [...pendingActions],
    confirmarAcaoIde,
    sincronizarEstadoResposta,
    recarregarTranscript: () => descobrirEAtualizarTranscript({ leituraInicial: false }),
    dispose
  };
}
