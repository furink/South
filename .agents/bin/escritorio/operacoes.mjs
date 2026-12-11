import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { calcularProximosIds } from '../proximo_id.mjs';
import { lerEstadoJson, salvarEstadoAtomico } from '../agt_ia_hook.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const DEFAULT_ROOT_DIR = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin/escritorio')
  ? path.resolve(__dirname, '..', '..', '..')
  : path.resolve(__dirname, '..', '..');

export const PERSONAS_OPERACIONAIS = {
  'AGT-001': {
    nome: 'Alex Builder',
    avatar: '🛠️',
    cargo: 'Engenheiro Construtor Full-Stack',
    statusAtivo: 'codificando',
    localAtivo: 'mesa_trabalho_1'
  },
  'AGT-002': {
    nome: 'Sofia Auditore',
    avatar: '🔍',
    cargo: 'Analista de Qualidade e Governança',
    statusAtivo: 'auditando',
    localAtivo: 'mesa_trabalho_2'
  },
  'AGT-003': {
    nome: 'Helena Spec',
    avatar: '📋',
    cargo: 'Engenheira de Requisitos & PO',
    statusAtivo: 'especificando',
    localAtivo: 'mesa_trabalho_3'
  },
  'AGT-004': {
    nome: 'Marcus Arch',
    avatar: '🏛️',
    cargo: 'Arquiteto de Software & Dados',
    statusAtivo: 'arquitetando',
    localAtivo: 'mesa_trabalho_4'
  },
  'AGT-005': {
    nome: 'Maya Design',
    avatar: '🎨',
    cargo: 'Especialista em UX/UI & Acessibilidade',
    statusAtivo: 'desenhando',
    localAtivo: 'mesa_trabalho_5'
  },
  'AGT-006': {
    nome: 'Nora Nexus',
    avatar: '📱',
    cargo: 'Consultora Executiva & Liaison',
    statusAtivo: 'consultando',
    localAtivo: 'atendimento_movel'
  },
  'AGT-007': {
    nome: 'Dante Scout',
    avatar: '🔎',
    cargo: 'Explorador de Fontes & Especialista em Release/Git Ops',
    statusAtivo: 'versionando',
    localAtivo: 'mesa_trabalho_6'
  }
};

export const COMANDOS_PERMITIDOS = Object.freeze({
  ajuda: {
    chave: 'ajuda',
    titulo: 'Comandos Disponíveis',
    persona: 'AGT-006',
    statusAtivo: 'atendendo',
    localAtivo: 'atendimento_movel',
    pesado: false,
    tipo: 'local',
    descricao: 'Lista todos os comandos determinísticos e atalhos da Central.'
  },
  status: {
    chave: 'status',
    titulo: 'Consulta de Status do Projeto',
    persona: 'AGT-006',
    statusAtivo: 'consultando',
    localAtivo: 'atendimento_movel',
    pesado: false,
    tipo: 'local',
    descricao: 'Consulta checklist_master.md e registros por REC-XXX, IDEIA-XXX ou BUG-XXX.'
  },
  pacote: {
    chave: 'pacote',
    titulo: 'Pacote Ativo & Branch Atual',
    persona: 'AGT-006',
    statusAtivo: 'consultando',
    localAtivo: 'atendimento_movel',
    pesado: false,
    tipo: 'local',
    descricao: 'Exibe a branch Git corrente e ideias alocadas em .alerta.yaml.'
  },
  pendentes: {
    chave: 'pendentes',
    titulo: 'Backlog de Ideias e Demandas Ativas',
    persona: 'AGT-003',
    statusAtivo: 'especificando',
    localAtivo: 'mesa_trabalho_3',
    pesado: false,
    tipo: 'local',
    descricao: 'Lista ideias novas/planejadas e recursos em andamento ou testes.'
  },
  auditar: {
    chave: 'auditar',
    titulo: 'Auditoria de Documentação (audit:docs)',
    persona: 'AGT-002',
    statusAtivo: 'auditando',
    localAtivo: 'mesa_trabalho_2',
    pesado: true,
    timeoutMs: 60_000,
    tipo: 'npm',
    npmScript: 'audit:docs',
    descricao: 'Executa npm run audit:docs (V1–V14) sobre project_docs/.'
  },
  'audit-frontmatter': {
    chave: 'audit-frontmatter',
    titulo: 'Auditoria de Frontmatter (audit:frontmatter)',
    persona: 'AGT-002',
    statusAtivo: 'auditando',
    localAtivo: 'mesa_trabalho_2',
    pesado: true,
    timeoutMs: 60_000,
    tipo: 'npm',
    npmScript: 'audit:frontmatter',
    descricao: 'Executa npm run audit:frontmatter.'
  },
  'audit-links': {
    chave: 'audit-links',
    titulo: 'Auditoria de Links Internos (audit:links)',
    persona: 'AGT-005',
    statusAtivo: 'desenhando',
    localAtivo: 'mesa_trabalho_5',
    pesado: true,
    timeoutMs: 60_000,
    tipo: 'npm',
    npmScript: 'audit:links',
    descricao: 'Executa npm run audit:links.'
  },
  'audit-harness': {
    chave: 'audit-harness',
    titulo: 'Auditoria de Harness Multiplataforma (audit:harness)',
    persona: 'AGT-004',
    statusAtivo: 'arquitetando',
    localAtivo: 'mesa_trabalho_4',
    pesado: true,
    timeoutMs: 60_000,
    tipo: 'npm',
    npmScript: 'audit:harness',
    descricao: 'Executa npm run audit:harness (.agents ↔ Claude/Cursor).'
  },
  lint: {
    chave: 'lint',
    titulo: 'Análise Estática ESLint (lint)',
    persona: 'AGT-002',
    statusAtivo: 'auditando',
    localAtivo: 'mesa_trabalho_2',
    pesado: true,
    timeoutMs: 120_000,
    tipo: 'npm',
    npmScript: 'lint',
    descricao: 'Executa npm run lint em src/.'
  },
  build: {
    chave: 'build',
    titulo: 'Compilação Completa (build)',
    persona: 'AGT-001',
    statusAtivo: 'codificando',
    localAtivo: 'mesa_trabalho_1',
    pesado: true,
    timeoutMs: 120_000,
    tipo: 'npm',
    npmScript: 'build',
    descricao: 'Executa npm run build (renderer + electron).'
  },
  testes: {
    chave: 'testes',
    titulo: 'Testes de Frontmatter e Scripts (test:frontmatter)',
    persona: 'AGT-001',
    statusAtivo: 'codificando',
    localAtivo: 'mesa_trabalho_1',
    pesado: true,
    timeoutMs: 90_000,
    tipo: 'npm',
    npmScript: 'test:frontmatter',
    descricao: 'Executa npm run test:frontmatter.'
  },
  'sync-status': {
    chave: 'sync-status',
    titulo: 'Sincronização de Status (sync:status)',
    persona: 'AGT-003',
    statusAtivo: 'especificando',
    localAtivo: 'mesa_trabalho_3',
    pesado: true,
    timeoutMs: 60_000,
    tipo: 'npm',
    npmScript: 'sync:status',
    descricao: 'Executa npm run sync:status.'
  },
  'sync-harness': {
    chave: 'sync-harness',
    titulo: 'Sincronização do Harness (sync:harness)',
    persona: 'AGT-004',
    statusAtivo: 'arquitetando',
    localAtivo: 'mesa_trabalho_4',
    pesado: true,
    timeoutMs: 60_000,
    tipo: 'npm',
    npmScript: 'sync:harness',
    descricao: 'Executa npm run sync:harness (.agents → Antigravity, Claude Code e Cursor).'
  },
  loop: {
    chave: 'loop',
    titulo: 'Verify & Heal Loop (harness:loop)',
    persona: 'AGT-002',
    statusAtivo: 'auditando',
    localAtivo: 'mesa_trabalho_2',
    pesado: true,
    timeoutMs: 120_000,
    tipo: 'npm',
    npmScript: 'harness:loop',
    descricao: 'Executa npm run harness:loop (autocura determinística + verificações Nível 0).'
  },
  evals: {
    chave: 'evals',
    titulo: 'Suíte de Evals do Harness (test:evals)',
    persona: 'AGT-002',
    statusAtivo: 'auditando',
    localAtivo: 'mesa_trabalho_2',
    pesado: true,
    timeoutMs: 90_000,
    tipo: 'npm',
    npmScript: 'test:evals',
    descricao: 'Executa npm run test:evals (orçamento de contexto, integridade e cenários).'
  },
  git: {
    chave: 'git',
    titulo: 'Estado do Repositório Git',
    persona: 'AGT-007',
    statusAtivo: 'versionando',
    localAtivo: 'mesa_trabalho_6',
    pesado: false,
    timeoutMs: 15_000,
    tipo: 'git',
    descricao: 'Consulta branch ativa e resumo de alterações locais (git status --short --branch) via Dante Scout.'
  },
  'proximo-id': {
    chave: 'proximo-id',
    titulo: 'Próximos Identificadores Livres',
    persona: 'AGT-003',
    statusAtivo: 'especificando',
    localAtivo: 'mesa_trabalho_3',
    pesado: false,
    tipo: 'local',
    descricao: 'Calcula próximos IDEIA-XXX, REC-XXX, RF-XXX e BUG-XXX livres.'
  },
  ideia: {
    chave: 'ideia',
    titulo: 'Rascunho Estruturado de Ideia na Inbox',
    persona: 'AGT-003',
    statusAtivo: 'especificando',
    localAtivo: 'mesa_trabalho_3',
    pesado: false,
    tipo: 'local',
    descricao: 'Gera rascunho de nova IDEIA com próximo ID disponível e salva na Inbox.'
  },
  bug: {
    chave: 'bug',
    titulo: 'Rascunho Estruturado de Correção na Inbox',
    persona: 'AGT-003',
    statusAtivo: 'especificando',
    localAtivo: 'mesa_trabalho_3',
    pesado: false,
    tipo: 'local',
    descricao: 'Gera rascunho de BUG-XXX com próximo ID disponível e salva na Inbox.'
  },
  enfileirar: {
    chave: 'enfileirar',
    titulo: 'Enfileirar Demanda na Inbox',
    persona: 'AGT-006',
    statusAtivo: 'atendendo',
    localAtivo: 'atendimento_movel',
    pesado: false,
    tipo: 'local',
    descricao: 'Registra uma demanda livre em .agents/inbox.json para execução na IDE.'
  },
  inbox: {
    chave: 'inbox',
    titulo: 'Fila Local de Demandas (.agents/inbox.json)',
    persona: 'AGT-006',
    statusAtivo: 'consultando',
    localAtivo: 'atendimento_movel',
    pesado: false,
    tipo: 'local',
    descricao: 'Lista as demandas atualmente registradas na Inbox local.'
  }
});

// ── Guardrails de Rede Loopback e Origem Local ──────────────────────────────

const HOSTS_LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

export function extrairHostnameCabecalho(valor) {
  if (!valor || typeof valor !== 'string') return null;
  const trimmed = valor.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).hostname.toLowerCase();
    } catch {
      return null;
    }
  }
  if (trimmed.startsWith('[')) {
    const end = trimmed.indexOf(']');
    if (end !== -1) return trimmed.slice(0, end + 1).toLowerCase();
  }
  return trimmed.split(':')[0].toLowerCase();
}

export function isLocalOriginValid(req) {
  const host = extrairHostnameCabecalho(req.headers?.host || '');
  if (!host || !HOSTS_LOOPBACK.has(host)) return false;

  const metodo = String(req.method || 'GET').toUpperCase();
  if (metodo === 'POST' || metodo === 'PATCH' || metodo === 'DELETE' || metodo === 'PUT') {
    const origin = req.headers?.origin;
    if (origin) {
      const origHost = extrairHostnameCabecalho(origin);
      if (!origHost || !HOSTS_LOOPBACK.has(origHost)) return false;
    }
    const referer = req.headers?.referer;
    if (referer) {
      const refHost = extrairHostnameCabecalho(referer);
      if (!refHost || !HOSTS_LOOPBACK.has(refHost)) return false;
    }
  }
  return true;
}

export function obterCorsHeaders(req) {
  const origin = req.headers?.origin;
  const origHost = extrairHostnameCabecalho(origin || '');
  if (origin && origHost && HOSTS_LOOPBACK.has(origHost)) {
    return {
      'Access-Control-Allow-Origin': origin,
      Vary: 'Origin'
    };
  }
  return {};
}

// ── Armazenamento Atômico da Inbox (.agents/inbox.json) ─────────────────────

export function getInboxPath(rootDir = DEFAULT_ROOT_DIR) {
  return path.join(rootDir, '.agents', 'inbox.json');
}

export function lerInbox(rootDir = DEFAULT_ROOT_DIR) {
  const inboxPath = getInboxPath(rootDir);
  if (!fs.existsSync(inboxPath)) {
    return {
      ultima_atualizacao: new Date().toISOString(),
      itens: []
    };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(inboxPath, 'utf-8'));
    return {
      ultima_atualizacao: parsed.ultima_atualizacao || new Date().toISOString(),
      itens: Array.isArray(parsed.itens) ? parsed.itens : []
    };
  } catch {
    return {
      ultima_atualizacao: new Date().toISOString(),
      itens: []
    };
  }
}

export function salvarInboxAtomico(rootDir = DEFAULT_ROOT_DIR, inbox) {
  const agentsDir = path.join(rootDir, '.agents');
  const inboxPath = path.join(agentsDir, 'inbox.json');
  fs.mkdirSync(agentsDir, { recursive: true });

  const dados = {
    ultima_atualizacao: new Date().toISOString(),
    itens: Array.isArray(inbox?.itens) ? inbox.itens : []
  };
  const payload = JSON.stringify(dados, null, 2) + '\n';
  const tmpPath = path.join(
    agentsDir,
    `.inbox.json.tmp.${process.pid}.${Math.random().toString(16).slice(2, 8)}`
  );

  try {
    fs.writeFileSync(tmpPath, payload, 'utf-8');
    fs.renameSync(tmpPath, inboxPath);
  } catch {
    fs.writeFileSync(inboxPath, payload, 'utf-8');
  } finally {
    if (fs.existsSync(tmpPath)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {}
    }
  }
  return dados;
}

function gerarProximoIdInbox(itens) {
  let maxNum = 0;
  for (const item of itens) {
    const m = String(item?.id || '').match(/^INB-(\d+)$/i);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  return `INB-${String(maxNum + 1).padStart(3, '0')}`;
}

export function adicionarItemInbox(rootDir, { texto, personaSugerida = 'AGT-001', tipo = 'demanda' }) {
  const limpa = typeof texto === 'string' ? texto.trim() : '';
  if (!limpa) {
    throw new Error('O texto da demanda não pode estar vazio.');
  }
  if (limpa.length > 2000) {
    throw new Error('A instrução excede o limite de 2000 caracteres.');
  }

  const inbox = lerInbox(rootDir);
  const novoItem = {
    id: gerarProximoIdInbox(inbox.itens),
    criado_em: new Date().toISOString(),
    tipo: ['demanda', 'ideia', 'bug'].includes(tipo) ? tipo : 'demanda',
    personaSugerida: PERSONAS_OPERACIONAIS[personaSugerida] ? personaSugerida : 'AGT-001',
    texto: limpa,
    status: 'pendente'
  };
  inbox.itens.unshift(novoItem);
  const salvo = salvarInboxAtomico(rootDir, inbox);
  return { item: novoItem, inbox: salvo };
}

export function atualizarStatusItemInbox(rootDir, id, status) {
  const statusValidos = ['pendente', 'em_execucao', 'concluida'];
  if (!statusValidos.includes(status)) {
    throw new Error(`Status inválido para item da Inbox. Use: ${statusValidos.join(', ')}.`);
  }
  const inbox = lerInbox(rootDir);
  const alvo = inbox.itens.find((it) => it.id === id);
  if (!alvo) return null;
  alvo.status = status;
  alvo.atualizado_em = new Date().toISOString();
  const salvo = salvarInboxAtomico(rootDir, inbox);
  return { item: alvo, inbox: salvo };
}

export function removerItemInbox(rootDir, id) {
  const inbox = lerInbox(rootDir);
  const tamanhoAntes = inbox.itens.length;
  inbox.itens = inbox.itens.filter((it) => it.id !== id);
  if (inbox.itens.length === tamanhoAntes) {
    return { removido: false, inbox };
  }
  const salvo = salvarInboxAtomico(rootDir, inbox);
  return { removido: true, inbox: salvo };
}

export function limparInbox(rootDir) {
  return salvarInboxAtomico(rootDir, { itens: [] });
}

/**
 * Ordena itens da Inbox em ordem cronológica crescente (mais antigos primeiro).
 * Como a gravação usa `unshift` (mais recentes no topo), em empate de data preserva
 * a ordem reversa do array para manter o item mais antigo na frente.
 */
export function ordenarItensInboxCronologico(itens = []) {
  if (!Array.isArray(itens)) return [];
  return itens
    .map((item, idx) => ({
      item,
      idx,
      ts: item?.criado_em ? Date.parse(item.criado_em) : Number.NaN
    }))
    .sort((a, b) => {
      const aValido = Number.isFinite(a.ts);
      const bValido = Number.isFinite(b.ts);
      if (aValido && bValido && a.ts !== b.ts) {
        return a.ts - b.ts;
      }
      if (aValido !== bValido) {
        return aValido ? -1 : 1;
      }
      return b.idx - a.idx;
    })
    .map((entry) => entry.item);
}

/**
 * Monta o prompt estruturado de execução direta na IDE para um item da Inbox.
 */
export function montarPromptExecucaoInbox(item) {
  if (!item || typeof item !== 'object') {
    throw new Error('Item da Inbox inválido.');
  }
  const id = String(item.id || '').trim();
  const persona = String(item.personaSugerida || 'AGT-001').trim() || 'AGT-001';
  const texto = String(item.texto || '').trim();
  if (!id || !texto) {
    throw new Error('Item da Inbox sem identificador ou descrição.');
  }

  const criterios = Array.isArray(item.criterios_aceite)
    ? item.criterios_aceite.map((c) => String(c || '').trim()).filter(Boolean)
    : (typeof item.criterios_aceite === 'string' && item.criterios_aceite.trim()
      ? [item.criterios_aceite.trim()]
      : []);

  const linhas = [
    `Execute a demanda ${id} (${persona}) da Inbox:`,
    texto
  ];
  if (criterios.length > 0) {
    linhas.push('', 'Critérios de aceite:', ...criterios.map((c) => `- ${c}`));
  }
  linhas.push('', `Ao finalizar, atualize o status do item ${id} para "concluida" em .agents/inbox.json.`);

  const prompt = linhas.join('\n');
  if (prompt.length <= 4000) return prompt;
  return `${prompt.slice(0, 3997)}...`;
}

/**
 * Monta o prompt para execução sequencial da fila pendente em ordem cronológica.
 * Quando `maxChars` é informado (ex.: 4000 para a ponte IDE), resume descrições longas
 * mantendo todos os itens e a sequência cronológica exata.
 */
export function montarPromptExecucaoFilaInbox(itens = [], { maxChars = 4000 } = {}) {
  const ativos = ordenarItensInboxCronologico(
    (Array.isArray(itens) ? itens : []).filter(
      (it) => it && (it.status === 'pendente' || it.status === 'em_execucao')
    )
  );
  if (ativos.length === 0) {
    throw new Error('Não há demandas pendentes na fila para executar.');
  }

  const cabecalho = 'Processe as demandas pendentes da Inbox do projeto em ordem cronológica (da mais antiga para a mais recente) usando /ler-inbox:';
  const rodape = 'Execute estritamente nesta sequência e atualize o status de cada item em .agents/inbox.json ao iniciar ("em_execucao") e ao finalizar ("concluida").';

  const montarComLimiteTexto = (limiteTexto = Infinity) => {
    const linhas = ativos.map((it, i) => {
      const persona = String(it.personaSugerida || 'AGT-001').trim() || 'AGT-001';
      const bruto = String(it.texto || '').replace(/\s+/g, ' ').trim();
      const desc = Number.isFinite(limiteTexto) && bruto.length > limiteTexto
        ? `${bruto.slice(0, Math.max(24, limiteTexto - 3)).trim()}...`
        : bruto;
      return `${i + 1}. [${it.id}] (${persona}) ${desc}`;
    });
    return [cabecalho, ...linhas, '', rodape].join('\n');
  };

  const completo = montarComLimiteTexto(Infinity);
  if (!Number.isFinite(maxChars) || completo.length <= maxChars) {
    return completo;
  }

  const overheadFixo = cabecalho.length + rodape.length + 4 + ativos.length * 28;
  const orcamentoPorItem = Math.max(48, Math.floor((maxChars - overheadFixo) / ativos.length));
  let resumido = montarComLimiteTexto(orcamentoPorItem);
  if (resumido.length > maxChars) {
    resumido = `${resumido.slice(0, maxChars - 3)}...`;
  }
  return resumido;
}

// ── Parser Determinístico de Entradas do Mini-Chat ──────────────────────────

export function parsearEntradaConsole(textoBruto) {
  const raw = typeof textoBruto === 'string' ? textoBruto.trim() : '';
  if (!raw) {
    return { tipo: 'vazio', comando: null, args: '', entrada: '' };
  }

  if (raw.startsWith('/')) {
    const corpo = raw.slice(1).trim();
    const espacoIdx = corpo.search(/\s/);
    const nome = (espacoIdx === -1 ? corpo : corpo.slice(0, espacoIdx)).toLowerCase();
    const args = espacoIdx === -1 ? '' : corpo.slice(espacoIdx + 1).trim();
    return { tipo: 'comando', comando: nome, args, entrada: raw };
  }

  // Consultas naturais determinísticas reconhecidas localmente (zero LLM)
  const idDireto = raw.match(/^(?:status\s+(?:de\s+|do\s+|da\s+)?)?((?:REC|IDEIA|BUG)-\d+)$/i);
  if (idDireto) {
    return { tipo: 'comando', comando: 'status', args: idDireto[1].toUpperCase(), entrada: raw };
  }

  const lower = raw.toLowerCase();
  if (/^(ajuda|help|comandos|\?)$/.test(lower)) {
    return { tipo: 'comando', comando: 'ajuda', args: '', entrada: raw };
  }
  if (/^(pacote|pacotes|branch|o que tem no pacote|resumo do pacote)$/.test(lower)) {
    return { tipo: 'comando', comando: 'pacote', args: '', entrada: raw };
  }
  if (/^(inbox|fila|demandas|pendencias na fila)$/.test(lower)) {
    return { tipo: 'comando', comando: 'inbox', args: '', entrada: raw };
  }
  if (/^(status|andamento|em andamento|em testes|pendentes)$/.test(lower)) {
    return {
      tipo: 'comando',
      comando: lower === 'pendentes' ? 'pendentes' : 'status',
      args: '',
      entrada: raw
    };
  }

  const buscaStatus = raw.match(/(?:status|situacao|situação|como est[aá]).*?((?:REC|IDEIA|BUG)-\d+)/i);
  if (buscaStatus) {
    return { tipo: 'comando', comando: 'status', args: buscaStatus[1].toUpperCase(), entrada: raw };
  }

  return { tipo: 'demanda_livre', comando: 'enfileirar', args: raw, entrada: raw };
}

// ── Leitura e Consultas Locais em Documentos do Projeto ─────────────────────

function lerArquivoSeguro(absPath) {
  if (!fs.existsSync(absPath)) return '';
  return fs.readFileSync(absPath, 'utf-8');
}

function extrairLinhasTabelaChecklist(texto) {
  const linhas = texto.split(/\r?\n/);
  const resultado = [];
  let secaoAtual = '';
  for (const l of linhas) {
    if (l.startsWith('## ')) {
      secaoAtual = l.replace(/^##\s+/, '').trim();
      continue;
    }
    const m = l.match(/^\|\s*((?:REC|IDEIA|BUG)-\d+)\s*\|\s*(.+)$/);
    if (m) {
      const cols = l.split('|').slice(1, -1).map((c) => c.trim());
      resultado.push({ secao: secaoAtual, id: cols[0], cols });
    }
  }
  return resultado;
}

function consultarStatusLocal(rootDir, argId) {
  const checklistTexto = lerArquivoSeguro(path.join(rootDir, 'project_docs', 'checklist_master.md'));
  const entradas = extrairLinhasTabelaChecklist(checklistTexto);

  const idMatch = String(argId || '').trim().toUpperCase().match(/(REC|IDEIA|BUG)-\d+/);
  if (idMatch) {
    const idAlvo = idMatch[0];
    const encontradas = entradas.filter((e) => e.id === idAlvo);
    if (encontradas.length === 0) {
      return `Nenhum registro encontrado para ${idAlvo} em checklist_master.md.`;
    }
    return encontradas
      .map((e) => {
        if (e.id.startsWith('REC-')) {
          const [id, titulo, status, esforco, criado, concluido, obs] = e.cols;
          return `${id} (${e.secao})\n• Título: ${titulo}\n• Status: ${status} | Esforço: ${esforco}\n• Criado: ${criado} | Concluído: ${concluido}\n• Obs: ${obs}`;
        }
        if (e.id.startsWith('IDEIA-')) {
          const [id, titulo, status, reg, prom, obs] = e.cols;
          return `${id} (${e.secao})\n• Título: ${titulo}\n• Status: ${status}\n• Registrada: ${reg} | Promovida: ${prom}\n• Obs: ${obs}`;
        }
        const [id, titulo, status, severidade] = e.cols;
        return `${id} (${e.secao})\n• Título: ${titulo}\n• Status: ${status} | Severidade: ${severidade || '—'}`;
      })
      .join('\n\n');
  }

  const emDev = entradas.filter((e) => e.secao.includes('Em Desenvolvimento'));
  const ideiasAtivas = entradas.filter(
    (e) => e.secao.includes('Ideias') && /(?:💡 Nova|📋 Planejada)/.test(e.cols[2] || '')
  );
  const concluidos = entradas.filter((e) => e.secao.includes('Implementados'));

  const linhas = [
    `Resumo de Recursos (${concluidos.length} concluídos):`,
    emDev.length
      ? `Em Desenvolvimento (${emDev.length}):\n${emDev.map((e) => `  • ${e.id} [${e.cols[2]}] ${e.cols[1]}`).join('\n')}`
      : 'Em Desenvolvimento: nenhum recurso ativo no momento.',
    ideiasAtivas.length
      ? `Ideias Novas/Planejadas (${ideiasAtivas.length}):\n${ideiasAtivas.slice(0, 8).map((e) => `  • ${e.id} [${e.cols[2]}] ${e.cols[1]}`).join('\n')}`
      : 'Ideias Novas/Planejadas: nenhuma.'
  ];
  return linhas.join('\n\n');
}

function obterBranchGitAtual(rootDir) {
  const res = spawnSync('git', ['branch', '--show-current'], {
    cwd: rootDir,
    encoding: 'utf-8',
    shell: false,
    timeout: 5000
  });
  if (res.status === 0 && res.stdout.trim()) return res.stdout.trim();
  return '(desconhecida)';
}

function consultarPacoteLocal(rootDir) {
  const alertaTexto = lerArquivoSeguro(path.join(rootDir, '.alerta.yaml'));
  const checklistTexto = lerArquivoSeguro(path.join(rootDir, 'project_docs', 'checklist_master.md'));
  const entradas = extrairLinhasTabelaChecklist(checklistTexto);
  const mapaIdeias = new Map(entradas.filter((e) => e.id.startsWith('IDEIA-')).map((e) => [e.id, e.cols[1]]));

  const branchAtual = obterBranchGitAtual(rootDir);
  const branches = {};
  let branchAtivoYaml = null;
  for (const linha of alertaTexto.split(/\r?\n/)) {
    const bMatch = linha.match(/^\s{2}([^#\s:][^:]*):\s*$/);
    if (bMatch) {
      branchAtivoYaml = bMatch[1].trim();
      branches[branchAtivoYaml] = [];
      continue;
    }
    const iMatch = linha.match(/^\s*-\s*(IDEIA-\d+)/);
    if (iMatch && branchAtivoYaml) {
      branches[branchAtivoYaml].push(iMatch[1]);
    }
  }

  const nomesBranches = Object.keys(branches);
  if (nomesBranches.length === 0) {
    return `Branch Git atual: ${branchAtual}\nNenhum pacote planejado registrado em .alerta.yaml.`;
  }

  const blocos = [`Branch Git atual: ${branchAtual}`];
  for (const b of nomesBranches) {
    const marcador = b === branchAtual ? ' (BRANCH ATUAL)' : '';
    const itens = branches[b].map((id) => `  • ${id}: ${mapaIdeias.get(id) || '(título não localizado)'}`);
    blocos.push(`Pacote ${b}${marcador}:\n${itens.join('\n')}`);
  }
  return blocos.join('\n\n');
}

function consultarPendentesLocal(rootDir) {
  const checklistTexto = lerArquivoSeguro(path.join(rootDir, 'project_docs', 'checklist_master.md'));
  const entradas = extrairLinhasTabelaChecklist(checklistTexto);
  const emDev = entradas.filter((e) => e.secao.includes('Em Desenvolvimento'));
  const ideiasNovas = entradas.filter(
    (e) => e.secao.includes('Ideias') && /(?:💡 Nova|📋 Planejada)/.test(e.cols[2] || '')
  );
  const bugs = entradas.filter(
    (e) => e.id.startsWith('BUG-') && !/(?:✅|❌)/.test(e.cols[2] || '')
  );

  const out = [];
  out.push(
    emDev.length
      ? `Recursos em Andamento/Testes (${emDev.length}):\n${emDev.map((e) => `  • ${e.id} [${e.cols[2]}] ${e.cols[1]}`).join('\n')}`
      : 'Recursos em Andamento/Testes: nenhum.'
  );
  out.push(
    ideiasNovas.length
      ? `Ideias Ativas (${ideiasNovas.length}):\n${ideiasNovas.map((e) => `  • ${e.id} [${e.cols[2]}] ${e.cols[1]}`).join('\n')}`
      : 'Ideias Ativas: nenhuma.'
  );
  if (bugs.length > 0) {
    out.push(`Correções Abertas (${bugs.length}):\n${bugs.map((e) => `  • ${e.id} [${e.cols[2]}] ${e.cols[1]}`).join('\n')}`);
  }
  return out.join('\n\n');
}

function calcularProximoBugId(raizDocs) {
  let maior = 0;
  const correcoesDir = path.join(raizDocs, 'correcoes');
  if (fs.existsSync(correcoesDir)) {
    const lerRec = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) lerRec(full);
        else if (entry.name.endsWith('.md')) {
          const txt = fs.readFileSync(full, 'utf-8');
          for (const m of txt.matchAll(/BUG-(\d+)/g)) {
            maior = Math.max(maior, parseInt(m[1], 10));
          }
        }
      }
    };
    lerRec(correcoesDir);
  }
  return `BUG-${String(maior + 1).padStart(3, '0')}`;
}

function formatarProximosIds(rootDir) {
  const raizDocs = path.join(rootDir, 'project_docs');
  const ids = calcularProximosIds(raizDocs);
  const proxBug = calcularProximoBugId(raizDocs);
  return [
    'Próximos identificadores livres no projeto:',
    `• Ideia: ${ids.ideia.proximo} (em uso até IDEIA-${String(ids.ideia.maior).padStart(3, '0')})`,
    `• Recurso: ${ids.rec.proximo} (em uso até REC-${String(ids.rec.maior).padStart(3, '0')})`,
    `• Requisito: ${ids.rf.proximo} (em uso até RF-${String(ids.rf.maior).padStart(3, '0')})`,
    `• Correção: ${proxBug}`
  ].join('\n');
}

function criarRascunhoEstruturado(rootDir, tipo, tituloArg) {
  const titulo = String(tituloArg || '').trim();
  if (!titulo) {
    return {
      ok: false,
      mensagem: `Informe o título após /${tipo}. Exemplo: /${tipo} Melhorar filtro da tabela`
    };
  }
  const raizDocs = path.join(rootDir, 'project_docs');
  const ids = calcularProximosIds(raizDocs);
  const proximoId = tipo === 'bug' ? calcularProximoBugId(raizDocs) : ids.ideia.proximo;
  const textoInbox = tipo === 'bug'
    ? `Registrar correção ${proximoId}: ${titulo}`
    : `Registrar ideia ${proximoId}: ${titulo}`;

  const { item, inbox } = adicionarItemInbox(rootDir, {
    texto: textoInbox,
    personaSugerida: 'AGT-003',
    tipo
  });

  const hojeBr = new Date().toLocaleDateString('pt-BR');
  const preview = tipo === 'bug'
    ? `| ${proximoId} | ${titulo} | 🐛 Aberto | Médio | ${hojeBr} |`
    : `| ${proximoId} | ${titulo} | 💡 Nova | ${hojeBr} | — |`;

  return {
    ok: true,
    inboxAtualizada: inbox,
    mensagem: `Rascunho registrado na Inbox (${item.id}) para ${proximoId}:\n${preview}\n\nQuando quiser formalizar em project_docs/, acione a sessão da IDE com /ler-inbox.`
  };
}

function montarTextoAjuda() {
  return [
    'Comandos disponíveis (custo zero de cota IA):',
    '• /status [REC|IDEIA|BUG] — consulta situação atual no checklist',
    '• /pacote — exibe branch atual e ideias planejadas em .alerta.yaml',
    '• /pendentes — lista ideias novas/planejadas e demandas ativas',
    '• /auditar | /audit-frontmatter | /audit-links | /audit-harness',
    '• /lint | /build | /testes | /git | /sync-status',
    '• /proximo-id — calcula os próximos IDs livres',
    '• /ideia <título> | /bug <título> — cria rascunho estruturado na Inbox',
    '• /enfileirar <texto> | /inbox — gerencia demandas pendentes para a IDE'
  ].join('\n');
}

// ── Execução Segura de Subprocessos (shell: false) ──────────────────────────

function listarDiretoriosCandidatosNode(execPath, env) {
  const dirs = [];
  const vistos = new Set();
  const add = (dir) => {
    if (!dir || typeof dir !== 'string') return;
    const norm = path.resolve(dir.trim());
    const key = process.platform === 'win32' ? norm.toLowerCase() : norm;
    if (!vistos.has(key)) {
      vistos.add(key);
      dirs.push(norm);
    }
  };

  if (execPath) add(path.dirname(execPath));

  const pathEnv = env.PATH || env.Path || env.path || '';
  for (const parte of pathEnv.split(path.delimiter)) {
    if (parte && parte.trim()) add(parte);
  }

  if (process.platform === 'win32') {
    if (env.NVM_SYMLINK) add(env.NVM_SYMLINK);
    if (env.NVM_HOME) add(env.NVM_HOME);
    if (env.ProgramFiles) add(path.join(env.ProgramFiles, 'nodejs'));
    if (env['ProgramFiles(x86)']) add(path.join(env['ProgramFiles(x86)'], 'nodejs'));
    if (env.LOCALAPPDATA) add(path.join(env.LOCALAPPDATA, 'Programs', 'nodejs'));
  } else {
    add('/usr/local/bin');
    add('/opt/homebrew/bin');
    add('/usr/bin');
  }

  return dirs;
}

export function resolverAmbienteNpm({
  execPath = process.execPath,
  env = process.env,
  existsSync = fs.existsSync,
  platform = process.platform
} = {}) {
  const dirs = listarDiretoriosCandidatosNode(execPath, env);
  const nodeBinName = platform === 'win32' ? 'node.exe' : 'node';

  let npmCli = null;
  if (env.npm_execpath && existsSync(env.npm_execpath)) {
    npmCli = env.npm_execpath;
  } else {
    for (const dir of dirs) {
      const candidatos = [
        path.join(dir, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
        path.resolve(dir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
        path.resolve(dir, '..', 'node_modules', 'npm', 'bin', 'npm-cli.js')
      ];
      for (const candidato of candidatos) {
        if (existsSync(candidato)) {
          npmCli = candidato;
          break;
        }
      }
      if (npmCli) break;
    }
  }

  let nodeExec = null;
  const execBase = path.basename(execPath || '').toLowerCase();
  if (execPath && (execBase === 'node' || execBase === 'node.exe') && existsSync(execPath)) {
    nodeExec = execPath;
  } else {
    for (const dir of dirs) {
      const candidatoNode = path.join(dir, nodeBinName);
      if (existsSync(candidatoNode)) {
        nodeExec = candidatoNode;
        break;
      }
    }
  }

  const usandoElectronFallback = !nodeExec;
  return {
    nodeExec: nodeExec || execPath,
    npmCli,
    usandoElectronFallback
  };
}

function executarSubprocesso({ cmd, args, cwd, timeoutMs, envExtra = null, limparElectronEnv = false }) {
  return new Promise((resolve) => {
    const childEnv = { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1', ...(envExtra || {}) };
    if (limparElectronEnv) {
      delete childEnv.ELECTRON_RUN_AS_NODE;
    }
    const child = spawn(cmd, args, {
      cwd,
      shell: false,
      windowsHide: true,
      env: childEnv
    });

    let stdout = '';
    let stderr = '';
    let finalizado = false;
    const limiteCaracteres = 12_000;

    const timer = setTimeout(() => {
      if (finalizado) return;
      finalizado = true;
      try {
        child.kill('SIGTERM');
      } catch {}
      resolve({
        ok: false,
        code: null,
        timeout: true,
        saida: (stdout + '\n' + stderr).trim() || `Tempo limite excedido (${Math.round(timeoutMs / 1000)}s).`
      });
    }, timeoutMs);

    child.stdout?.on('data', (chunk) => {
      if (stdout.length < limiteCaracteres) {
        stdout += chunk.toString('utf-8');
      }
    });
    child.stderr?.on('data', (chunk) => {
      if (stderr.length < limiteCaracteres) {
        stderr += chunk.toString('utf-8');
      }
    });

    child.on('error', (err) => {
      if (finalizado) return;
      finalizado = true;
      clearTimeout(timer);
      resolve({
        ok: false,
        code: -1,
        timeout: false,
        saida: `Falha ao iniciar processo: ${err.message}`
      });
    });

    child.on('close', (code) => {
      if (finalizado) return;
      finalizado = true;
      clearTimeout(timer);
      const combinado = [stdout.trim(), stderr.trim()].filter(Boolean).join('\n');
      resolve({
        ok: code === 0,
        code,
        timeout: false,
        saida: combinado || (code === 0 ? 'Execução concluída com sucesso.' : `Encerrado com código ${code}.`)
      });
    });
  });
}

// ── Motor Principal de Operações e Orquestração de Personas ─────────────────

export function criarMotorOperacoes({
  rootDir = DEFAULT_ROOT_DIR,
  onEstadoMudou = () => {},
  onInboxMudou = () => {},
  cleanupDelayMs = 1400
} = {}) {
  let execucaoAtiva = null;
  const timersRetorno = new Map();

  function atualizarPersonaEstado(agtId, mudanca, mensagemFeed) {
    const pInfo = PERSONAS_OPERACIONAIS[agtId];
    if (!pInfo) return null;

    const estado = lerEstadoJson(rootDir);
    if (!estado.colaboradores || typeof estado.colaboradores !== 'object') {
      estado.colaboradores = {};
    }
    const anterior = estado.colaboradores[agtId] || {
      nome: pInfo.nome,
      avatar: pInfo.avatar,
      cargo: pInfo.cargo,
      status: 'ocioso',
      local: 'area_lazer'
    };
    const estadoAnterior = { ...anterior };

    estado.colaboradores[agtId] = {
      ...anterior,
      nome: anterior.nome || pInfo.nome,
      avatar: anterior.avatar || pInfo.avatar,
      cargo: anterior.cargo || pInfo.cargo,
      ...mudanca
    };

    if (mensagemFeed) {
      if (!Array.isArray(estado.historico_atividades)) {
        estado.historico_atividades = [];
      }
      estado.historico_atividades.unshift({
        timestamp: new Date().toISOString(),
        agente: agtId,
        mensagem: mensagemFeed
      });
      estado.historico_atividades = estado.historico_atividades.slice(0, 50);
    }

    salvarEstadoAtomico(rootDir, estado);
    onEstadoMudou(estado);
    return estadoAnterior;
  }

  function restaurarPersonaOcioso(agtId, tarefaEsperada) {
    try {
      const estado = lerEstadoJson(rootDir);
      const atual = estado.colaboradores?.[agtId];
      if (!atual || atual.tarefa_atual !== tarefaEsperada) return;
      estado.colaboradores[agtId] = {
        ...atual,
        status: 'ocioso',
        local: 'area_lazer',
        tarefa_atual: 'Aguardando novas demandas',
        progresso: 'Disponível'
      };
      salvarEstadoAtomico(rootDir, estado);
      onEstadoMudou(estado);
    } catch {}
  }

  function agendarRetornoOcioso(agtId, tarefaEsperada, delay) {
    const timerAnterior = timersRetorno.get(agtId);
    if (timerAnterior) {
      clearTimeout(timerAnterior);
      timersRetorno.delete(agtId);
    }
    if (!delay || delay <= 0) {
      restaurarPersonaOcioso(agtId, tarefaEsperada);
      return;
    }
    const t = setTimeout(() => {
      timersRetorno.delete(agtId);
      restaurarPersonaOcioso(agtId, tarefaEsperada);
    }, delay);
    t.unref?.();
    timersRetorno.set(agtId, t);
  }

  async function executarComando({ comando: cmdInformado, args: argsInformados, entrada, origemPersona } = {}) {
    const parsed = entrada
      ? parsearEntradaConsole(entrada)
      : { tipo: 'comando', comando: String(cmdInformado || '').trim().toLowerCase(), args: String(argsInformados || '').trim(), entrada: '' };

    if (parsed.tipo === 'vazio') {
      return {
        statusHttp: 400,
        ok: false,
        erro: 'Informe um comando ou mensagem para executar.'
      };
    }

    const chave = parsed.comando;
    const spec = COMANDOS_PERMITIDOS[chave];
    if (!spec) {
      return {
        statusHttp: 400,
        ok: false,
        comando: chave,
        erro: `Comando "/${chave}" não permitido nesta central. Use /ajuda para listar comandos disponíveis.`
      };
    }

    if (spec.pesado && execucaoAtiva) {
      return {
        statusHttp: 409,
        ok: false,
        comando: chave,
        erro: `Já existe uma execução em andamento ("/${execucaoAtiva.comando}" por ${execucaoAtiva.persona}). Aguarde concluir.`
      };
    }

    const personaAlvo = (origemPersona && PERSONAS_OPERACIONAIS[origemPersona]) ? origemPersona : spec.persona;
    const pessoaSpec = PERSONAS_OPERACIONAIS[personaAlvo];
    const labelTarefa = `Central: /${spec.chave}${parsed.args ? ` ${parsed.args.slice(0, 36)}` : ''}`;

    const timerPendente = timersRetorno.get(personaAlvo);
    if (timerPendente) {
      clearTimeout(timerPendente);
      timersRetorno.delete(personaAlvo);
    }

    const iniciadaMs = Date.now();
    if (spec.pesado) {
      execucaoAtiva = {
        comando: spec.chave,
        persona: `${personaAlvo} ${pessoaSpec.nome}`,
        iniciada_em: new Date(iniciadaMs).toISOString()
      };
    }

    atualizarPersonaEstado(
      personaAlvo,
      {
        status: spec.statusAtivo,
        local: spec.localAtivo,
        tarefa_atual: labelTarefa,
        progresso: 'Executando pela Central do Escritório'
      },
      `[${personaAlvo} ${pessoaSpec.nome}] Executando "/${spec.chave}" via Central de Operações.`
    );

    let resultado = { ok: true, saida: '', inboxAtualizada: null };
    try {
      if (spec.tipo === 'local') {
        switch (spec.chave) {
          case 'ajuda':
            resultado.saida = montarTextoAjuda();
            break;
          case 'status':
            resultado.saida = consultarStatusLocal(rootDir, parsed.args);
            break;
          case 'pacote':
            resultado.saida = consultarPacoteLocal(rootDir);
            break;
          case 'pendentes':
            resultado.saida = consultarPendentesLocal(rootDir);
            break;
          case 'proximo-id':
            resultado.saida = formatarProximosIds(rootDir);
            break;
          case 'ideia':
          case 'bug': {
            const resDraft = criarRascunhoEstruturado(rootDir, spec.chave, parsed.args);
            resultado.ok = resDraft.ok;
            resultado.saida = resDraft.mensagem;
            if (resDraft.inboxAtualizada) {
              resultado.inboxAtualizada = resDraft.inboxAtualizada;
              onInboxMudou(resDraft.inboxAtualizada);
            }
            break;
          }
          case 'enfileirar': {
            if (!parsed.args) {
              resultado.ok = false;
              resultado.saida = 'Informe a instrução para adicionar na Inbox. Exemplo: /enfileirar ajustar contraste do filtro';
            } else {
              const { item, inbox } = adicionarItemInbox(rootDir, {
                texto: parsed.args,
                personaSugerida: origemPersona && PERSONAS_OPERACIONAIS[origemPersona] ? origemPersona : 'AGT-001',
                tipo: 'demanda'
              });
              resultado.inboxAtualizada = inbox;
              onInboxMudou(inbox);
              resultado.saida = `Demanda enfileirada na Inbox (${item.id}) para execução na sessão da IDE.\n• Texto: ${item.texto}\n• Dica: na IDE, execute /ler-inbox para processar a fila.`;
            }
            break;
          }
          case 'inbox': {
            const inbox = lerInbox(rootDir);
            resultado.inboxAtualizada = inbox;
            if (inbox.itens.length === 0) {
              resultado.saida = 'A fila .agents/inbox.json está vazia no momento.';
            } else {
              resultado.saida = `Demandas na Inbox (${inbox.itens.length}):\n` + inbox.itens
                .map((it) => `• ${it.id} [${it.status}] (${it.personaSugerida}): ${it.texto}`)
                .join('\n');
            }
            break;
          }
          default:
            resultado.ok = false;
            resultado.saida = 'Comando local não mapeado.';
        }
      } else if (spec.tipo === 'git') {
        const resGit = await executarSubprocesso({
          cmd: 'git',
          args: ['status', '--short', '--branch'],
          cwd: rootDir,
          timeoutMs: spec.timeoutMs || 15_000
        });
        resultado.ok = resGit.ok;
        resultado.saida = resGit.saida;
      } else if (spec.tipo === 'npm') {
        const { nodeExec, npmCli, usandoElectronFallback } = resolverAmbienteNpm();
        if (!npmCli) {
          resultado.ok = false;
          resultado.saida = 'Executável npm-cli.js não encontrado no ambiente Node atual.';
        } else {
          const resNpm = await executarSubprocesso({
            cmd: nodeExec,
            args: [npmCli, 'run', spec.npmScript],
            cwd: rootDir,
            timeoutMs: spec.timeoutMs || 60_000,
            envExtra: usandoElectronFallback ? { ELECTRON_RUN_AS_NODE: '1' } : null,
            limparElectronEnv: !usandoElectronFallback
          });
          resultado.ok = resNpm.ok;
          resultado.saida = resNpm.saida;
        }
      }
    } finally {
      if (spec.pesado) {
        execucaoAtiva = null;
      }
      const decorrido = Date.now() - iniciadaMs;
      const delayLimpeza = cleanupDelayMs === 0 ? 0 : (decorrido < 500 ? cleanupDelayMs : 250);
      agendarRetornoOcioso(personaAlvo, labelTarefa, delayLimpeza);
    }

    return {
      statusHttp: resultado.ok ? 200 : 422,
      ok: resultado.ok,
      comando: spec.chave,
      titulo: spec.titulo,
      persona: personaAlvo,
      personaNome: pessoaSpec.nome,
      personaAvatar: pessoaSpec.avatar,
      saida: resultado.saida,
      inboxAtualizada: resultado.inboxAtualizada,
      duracaoMs: Date.now() - iniciadaMs
    };
  }

  function dispose() {
    for (const timer of timersRetorno.values()) {
      clearTimeout(timer);
    }
    timersRetorno.clear();
    execucaoAtiva = null;
  }

  return {
    executarComando,
    dispose,
    getExecucaoAtiva: () => execucaoAtiva
  };
}
