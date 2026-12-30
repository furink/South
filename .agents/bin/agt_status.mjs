#!/usr/bin/env node

/**
 * CLI de Gestão de Estado dos Agentes — GruppeNexus
 * Atualiza atômica e programaticamente o arquivo `.agents/estado.json`.
 *
 * Uso:
 *   node scripts/agt_status.mjs --list
 *   node scripts/agt_status.mjs --id AGT-001 --status codificando --local mesa_trabalho_1 --tarefa "REC-130" --progresso "Criando componente"
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  aplicarEstadoIA,
  lerEstadoJson,
  ORIGENS_VALIDAS,
  parseBooleanFlag,
  salvarEstadoAtomico
} from './agt_ia_hook.mjs';
import { carregarCracha, formatarFocoPersona } from './lib/crachas.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT_DIR = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin')
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');

const ZONAS_VALIDAS = [
  'mesa_trabalho_1',
  'mesa_trabalho_2',
  'mesa_trabalho_3',
  'mesa_trabalho_4',
  'mesa_trabalho_5',
  'mesa_trabalho_6',
  'atendimento_movel',
  'mesa_reuniao',
  'area_lazer',
  'ringue_boxe',
  'dormitorio'
];

const STATUS_VALIDOS = [
  'ocioso',
  'codificando',
  'auditando',
  'especificando',
  'arquitetando',
  'desenhando',
  'pesquisando',
  'versionando',
  'atendendo',
  'consultando',
  'holograma',
  'reuniao',
  'descanso',
  'dormindo',
  'disputa_pr'
];

const STATUS_PADRAO_POR_PERSONA = {
  'AGT-001': 'codificando',
  'AGT-002': 'auditando',
  'AGT-003': 'especificando',
  'AGT-004': 'arquitetando',
  'AGT-005': 'desenhando',
  'AGT-006': 'atendendo',
  'AGT-007': 'pesquisando'
};

const STATUS_ALIASES = {
  prototipando: 'desenhando',
  design: 'desenhando',
  estilizando: 'desenhando',
  ux: 'desenhando',
  ui: 'desenhando',
  diagramando: 'desenhando',
  implementando: 'codificando',
  desenvolvendo: 'codificando',
  corrigindo: 'codificando',
  refatorando: 'codificando',
  programando: 'codificando',
  revisando: 'auditando',
  testando: 'auditando',
  validando: 'auditando',
  verificando: 'auditando',
  homologando: 'auditando',
  planejando: 'especificando',
  refinando: 'especificando',
  documentando: 'especificando',
  levantando: 'especificando',
  modelando: 'arquitetando',
  estruturando: 'arquitetando',
  analisando: 'pesquisando',
  explorando: 'pesquisando',
  investigando: 'pesquisando',
  pesquisa: 'pesquisando',
  commitando: 'versionando',
  publicando: 'versionando',
  versionamento: 'versionando'
};

const STATUS_GENERICOS_TRABALHO = new Set(['trabalhando', 'ativo', 'ocupado']);

/**
 * Normaliza status informados via CLI, convertendo sinônimos comuns ao valor canônico
 * e rejeitando valores desconhecidos fora de STATUS_VALIDOS.
 */
function normalizarStatusAgente(statusBruto, agentId) {
  if (typeof statusBruto !== 'string' || !statusBruto.trim()) {
    return { valido: false, status: '', mapeadoDe: null };
  }
  const norm = statusBruto.trim().toLowerCase();
  if (STATUS_VALIDOS.includes(norm)) {
    return { valido: true, status: norm, mapeadoDe: null };
  }
  if (STATUS_GENERICOS_TRABALHO.has(norm)) {
    const padrao = STATUS_PADRAO_POR_PERSONA[agentId] || 'codificando';
    return { valido: true, status: padrao, mapeadoDe: norm };
  }
  if (STATUS_ALIASES[norm]) {
    return { valido: true, status: STATUS_ALIASES[norm], mapeadoDe: norm };
  }
  return { valido: false, status: norm, mapeadoDe: null };
}

const MODOS_VALIDOS = ['coordenador', 'subagente', 'swarm'];

function limparMetadadosSubagente(agente) {
  if (!agente || typeof agente !== 'object') return;
  delete agente.modo_execucao;
  delete agente.instancia_id;
  delete agente.parent_id;
}

function limparHoldVisual(agente) {
  if (!agente || typeof agente !== 'object') return;
  delete agente.hold_ate;
}

function holdVisualAtivo(agente, agoraMs = Date.now()) {
  if (!agente || typeof agente !== 'object') return false;
  if (typeof agente.hold_ate !== 'string' || !agente.hold_ate.trim()) return false;
  const ms = Date.parse(agente.hold_ate);
  return Number.isFinite(ms) && ms > agoraMs;
}

function isPersonaHomologada(id) {
  return Object.prototype.hasOwnProperty.call(PERSONAS_HOMOLOGADAS, id);
}

function obterIdsInvalidos(ids) {
  return ids.filter((id) => !isPersonaHomologada(id));
}

function obterListaPersonasHomologadas() {
  return Object.keys(PERSONAS_HOMOLOGADAS).join(', ');
}

function resolverListaColaboradores(valor, { permitirTodos = false } = {}) {
  if (typeof valor !== 'string' || !valor.trim()) return [];
  const norm = valor.trim().toLowerCase();
  if (permitirTodos && (norm === 'todos' || norm === 'all')) {
    return Object.keys(PERSONAS_HOMOLOGADAS);
  }
  return Array.from(new Set(
    valor
      .split(',')
      .map((item) => item.trim().toUpperCase())
      .filter(Boolean)
  ));
}

function obterOcupantesRingue(estado) {
  return Object.entries(estado.colaboradores || {})
    .filter(([, colab]) => colab && (colab.status === 'disputa_pr' || colab.local === 'ringue_boxe'))
    .map(([id]) => id);
}

function garantirColaboradorBase(estado, id) {
  if (!estado.colaboradores || typeof estado.colaboradores !== 'object') {
    estado.colaboradores = {};
  }
  if (!estado.colaboradores[id]) {
    const padrao = PERSONAS_HOMOLOGADAS[id] || {};
    estado.colaboradores[id] = {
      nome: padrao.nome || `Agente ${id}`,
      avatar: padrao.avatar || '🤖',
      cargo: padrao.cargo || 'Especialista GruppeNexus',
      status: 'ocioso',
      local: padrao.localPadrao || 'mesa_trabalho_1',
      tarefa_atual: '',
      progresso: ''
    };
  } else if (PERSONAS_HOMOLOGADAS[id] && (!estado.colaboradores[id].nome || estado.colaboradores[id].nome === 'Sofia Auditor')) {
    estado.colaboradores[id].nome = PERSONAS_HOMOLOGADAS[id].nome;
    estado.colaboradores[id].cargo = PERSONAS_HOMOLOGADAS[id].cargo;
    estado.colaboradores[id].avatar = PERSONAS_HOMOLOGADAS[id].avatar;
  }
  return estado.colaboradores[id];
}

const PERSONAS_HOMOLOGADAS = {
  'AGT-001': {
    nome: 'Alex Builder',
    avatar: '🛠️',
    cargo: 'Engenheiro Construtor Full-Stack',
    localPadrao: 'mesa_trabalho_1'
  },
  'AGT-002': {
    nome: 'Sofia Auditore',
    avatar: '🔍',
    cargo: 'Analista de Qualidade e Governança',
    localPadrao: 'mesa_trabalho_2'
  },
  'AGT-003': {
    nome: 'Helena Spec',
    avatar: '📋',
    cargo: 'Engenheira de Requisitos & PO',
    localPadrao: 'mesa_trabalho_3'
  },
  'AGT-004': {
    nome: 'Marcus Arch',
    avatar: '🏛️',
    cargo: 'Arquiteto de Software & Dados',
    localPadrao: 'mesa_trabalho_4'
  },
  'AGT-005': {
    nome: 'Maya Design',
    avatar: '🎨',
    cargo: 'Especialista em UX/UI & Acessibilidade',
    localPadrao: 'mesa_trabalho_5'
  },
  'AGT-006': {
    nome: 'Nora Nexus',
    avatar: '📱',
    cargo: 'Consultora Executiva & Liaison',
    localPadrao: 'atendimento_movel'
  },
  'AGT-007': {
    nome: 'Dante Scout',
    avatar: '🔎',
    cargo: 'Explorador de Fontes & Especialista em Release/Git Ops',
    localPadrao: 'mesa_trabalho_6'
  }
};

const ZONAS_COMPARTILHADAS_POR_STATUS = {
  ocioso: 'area_lazer',
  descanso: 'area_lazer',
  dormindo: 'dormitorio',
  disputa_pr: 'ringue_boxe',
  reuniao: 'mesa_reuniao',
  holograma: 'mesa_reuniao',
  atendendo: 'atendimento_movel',
  consultando: 'atendimento_movel'
};

const ZONAS_TRABALHO_POR_STATUS = {
  codificando: 'mesa_trabalho_1',
  auditando: 'mesa_trabalho_2',
  especificando: 'mesa_trabalho_3',
  arquitetando: 'mesa_trabalho_4',
  desenhando: 'mesa_trabalho_5',
  pesquisando: 'mesa_trabalho_6',
  versionando: 'mesa_trabalho_6'
};

function inferirLocalPorStatus(id, status) {
  if (ZONAS_COMPARTILHADAS_POR_STATUS[status]) {
    return ZONAS_COMPARTILHADAS_POR_STATUS[status];
  }
  if (ZONAS_TRABALHO_POR_STATUS[status]) {
    return PERSONAS_HOMOLOGADAS[id]?.localPadrao || ZONAS_TRABALHO_POR_STATUS[status];
  }
  return null;
}

function lerEstadoSeguro(rootDir) {
  try {
    return lerEstadoJson(rootDir);
  } catch (err) {
    console.error(`❌ Erro ao ler estado.json: ${err.message}`);
    process.exit(1);
  }
}

function parseArgs(args) {
  const params = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') continue;
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = args[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        params[key] = next;
        i++;
      } else {
        params[key] = true;
      }
    }
  }
  if (params.id === undefined && typeof params.agente === 'string') {
    params.id = params.agente;
  }
  if (params.local === undefined && typeof params.zona === 'string') {
    params.local = params.zona;
  }
  return params;
}

const args = process.argv.slice(2);
const params = parseArgs(args);

if (params.help || args.length === 0) {
  console.log(`
🏢 GruppeNexus — Utilitário de Estado dos Agentes

Comandos:
  --list                                        Exibe o estado de todos os colaboradores e projetor IA
  --liberar                                     Libera todos os agentes para ocioso na area_lazer (preserva ia_ativa)
  --liberar-id <AGT-XXX>                        Libera seletivamente um colaborador para ocioso na area_lazer
  --reuniao <AGT-003,AGT-004,...|todos>         Convoca múltiplos agentes para a Sala de Reunião (mesa_reuniao)
  --holograma <true|false>                      Com --reuniao, coloca AGT-006 em modo holograma na mesa_reuniao
  --duelo <AGT-AUTOR,AGT-REVISOR>               Inicia PR Clash (disputa_pr) entre 2 agentes no ringue_boxe (alias: --disputa-pr)
  --progresso-autor <texto>                     Progresso do 1º agente no duelo (padrão: Defendendo implementação)
  --progresso-revisor <texto>                   Progresso do 2º agente no duelo (padrão: Contestando / Revisando diff)
  --ia-ativa <true|false>                       Atualiza manualmente o Projetor Holográfico da IA
  --origem <plataforma>                         Origem da atividade (${ORIGENS_VALIDAS.join(' | ')})
  --id <AGT-XXX>                                Identificador do agente
  --status <status>                             ${STATUS_VALIDOS.join(' | ')}
  --local <zona>                                ${ZONAS_VALIDAS.join(' | ')}
  --modo <modo>                                 ${MODOS_VALIDOS.join(' | ')} (padrão: coordenador)
  --instancia <id>                              Identificador da instância de subagente/swarm
  --parent <id>                                 Identificador de quem delegou (padrão: coordenador)
  --tarefa <texto>                              Descrição da tarefa ativa
  --progresso <texto>                           Progresso atual
  --hold-segundos <n>                           Retém visualmente o status por N segundos (1..300) antes de expirar para ocioso
  --mensagem <texto>                            Adiciona mensagem ao feed de atividades
  --root <dir>                                  Diretório raiz alternativo (opcional)
  --force                                       Com --liberar, reescreve mesmo quem já está ocioso ou em hold visual

Aliases de --liberar: --ocioso-todos, --release-all

Exemplos:
  npm run agt:status -- --list
  npm run agt:status -- --liberar
  npm run agt:status -- --liberar-id AGT-002
  npm run agt:status -- --ia-ativa true --origem manual
  npm run agt:status -- --id AGT-001 --status codificando --local mesa_trabalho_1 --tarefa "REC-130"
  npm run agt:status -- --id AGT-002 --status auditando --modo subagente --instancia rev-01 --tarefa "Revisao REC-157"
  npm run agt:status -- --id AGT-002 --status disputa_pr --local ringue_boxe --tarefa "Debate de PR #42"
  npm run agt:status -- --reuniao AGT-003,AGT-004,AGT-006 --holograma true --tarefa "Planejamento de Pacote"
  npm run agt:status -- --duelo AGT-001,AGT-002 --tarefa "Revisão Cruzada REC-159"
`);
  process.exit(0);
}

const rootDir = typeof params.root === 'string' && params.root.trim()
  ? path.resolve(params.root)
  : (process.env.NEXUS_ROOT_DIR?.trim() ? path.resolve(process.env.NEXUS_ROOT_DIR.trim()) : DEFAULT_ROOT_DIR);

let iaAtivaSolicitada = null;
if (params['ia-ativa'] !== undefined) {
  iaAtivaSolicitada = parseBooleanFlag(params['ia-ativa']);
  if (iaAtivaSolicitada === null) {
    console.error('❌ Parâmetro --ia-ativa inválido. Use true ou false.');
    process.exit(1);
  }
}

const iaOrigem = typeof params.origem === 'string' && params.origem.trim()
  ? params.origem.trim().toLowerCase()
  : 'manual';

const estado = lerEstadoSeguro(rootDir);

if (params.list) {
  console.log('\n🏢 GRUPPENEXUS — QUADRO DE COLABORADORES\n' + '='.repeat(45));
  console.log(`Última atualização: ${estado.ultima_atualizacao}`);
  console.log(`Projetor IA: ${estado.ia_ativa ? 'ATIVO' : 'STANDBY'} (origem: ${estado.ia_origem || '—'} | atualizado: ${estado.ia_atualizado_em || '—'})\n`);
  for (const [id, info] of Object.entries(estado.colaboradores || {})) {
    console.log(`[${id}] ${info.avatar || '👤'} ${info.nome} (${info.cargo})`);
    console.log(`  • Status: ${info.status}`);
    console.log(`  • Local: ${info.local}`);
    if (info.modo_execucao && info.modo_execucao !== 'coordenador') {
      console.log(`  • Modo: ${info.modo_execucao}${info.instancia_id ? ` (instância: ${info.instancia_id})` : ''}`);
    }
    console.log(`  • Tarefa: ${info.tarefa_atual || '—'}`);
    console.log(`  • Progresso: ${info.progresso || '—'}\n`);
  }
  process.exit(0);
}

const modoLiberar = Boolean(
  params.liberar
  || params['ocioso-todos']
  || params['release-all']
  || args.some((arg) => arg === '--liberar' || arg === '--ocioso-todos' || arg === '--release-all')
);

if (modoLiberar) {
  const forcarTodos = Boolean(params.force || args.includes('--force'));
  const tarefaPadrao = typeof params.tarefa === 'string' && params.tarefa.trim()
    ? params.tarefa.trim()
    : 'Aguardando novas demandas';
  const progressoPadrao = typeof params.progresso === 'string' && params.progresso.trim()
    ? params.progresso.trim()
    : 'Disponível';

  if (!estado.colaboradores || typeof estado.colaboradores !== 'object') {
    estado.colaboradores = {};
  }

  const fantasmasRemovidos = [];
  for (const agtId of Object.keys(estado.colaboradores)) {
    if (!isPersonaHomologada(agtId)) {
      delete estado.colaboradores[agtId];
      fantasmasRemovidos.push(agtId);
    }
  }

  const idsOrdenados = Object.keys(PERSONAS_HOMOLOGADAS);

  const liberados = [];
  const emHold = [];
  const agoraMs = Date.now();
  for (const agtId of idsOrdenados) {
    const base = PERSONAS_HOMOLOGADAS[agtId] || {};
    const atual = estado.colaboradores[agtId] || { ...base };
    const jaOciosoNoLounge = atual.status === 'ocioso' && atual.local === 'area_lazer';

    if (!forcarTodos && holdVisualAtivo(atual, agoraMs) && !jaOciosoNoLounge) {
      emHold.push(agtId);
      continue;
    }

    if (!forcarTodos && jaOciosoNoLounge && estado.colaboradores[agtId]) {
      limparHoldVisual(estado.colaboradores[agtId]);
      continue;
    }

    estado.colaboradores[agtId] = {
      ...base,
      ...atual,
      status: 'ocioso',
      local: 'area_lazer',
      tarefa_atual: tarefaPadrao,
      progresso: progressoPadrao
    };
    delete estado.colaboradores[agtId].tarefa;
    limparMetadadosSubagente(estado.colaboradores[agtId]);
    limparHoldVisual(estado.colaboradores[agtId]);
    liberados.push(agtId);
  }

  let iaAtualizada = false;
  if (iaAtivaSolicitada !== null) {
    const resIA = aplicarEstadoIA(estado, {
      ativo: iaAtivaSolicitada,
      origem: iaOrigem,
      ttlIdempotenciaMs: 0,
      force: true
    });
    iaAtualizada = resIA.alterado;
  }

  if (liberados.length > 0 || fantasmasRemovidos.length > 0 || forcarTodos || iaAtualizada) {
    estado.ultima_atualizacao = new Date().toISOString();
    if (!Array.isArray(estado.historico_atividades)) {
      estado.historico_atividades = [];
    }
    if (liberados.length > 0 || fantasmasRemovidos.length > 0 || forcarTodos) {
      const partesMsg = [];
      if (liberados.length > 0 || forcarTodos) {
        partesMsg.push(`Tarefas concluídas e nenhum agente real em atuação. Liberados para ocioso: ${liberados.join(', ') || 'equipe completa'}.`);
      }
      if (fantasmasRemovidos.length > 0) {
        partesMsg.push(`Colaborador(es) não homologado(s) removido(s): ${fantasmasRemovidos.join(', ')}.`);
      }
      const mensagemFeed = typeof params.mensagem === 'string' && params.mensagem.trim()
        ? params.mensagem.trim()
        : partesMsg.join(' ');

      estado.historico_atividades.unshift({
        timestamp: estado.ultima_atualizacao,
        agente: 'SISTEMA',
        mensagem: mensagemFeed
      });
      estado.historico_atividades = estado.historico_atividades.slice(0, 50);
    }

    salvarEstadoAtomico(rootDir, estado);
    if (liberados.length > 0 || forcarTodos) {
      console.log(`✅ Equipe liberada para o status ocioso (area_lazer): ${liberados.join(', ')}`);
    }
    if (fantasmasRemovidos.length > 0) {
      console.log(`🧹 Colaborador(es) não homologado(s) removido(s): ${fantasmasRemovidos.join(', ')}`);
    }
    if (emHold.length > 0) {
      console.log(`⏳ Mantidos em hold visual até expiração: ${emHold.join(', ')}`);
    }
    if (iaAtivaSolicitada !== null) {
      console.log(`💎 Projetor IA atualizado: ${iaAtivaSolicitada ? 'ATIVO' : 'STANDBY'} (origem: ${iaOrigem})`);
    }
  } else if (emHold.length > 0) {
    console.log(`⏳ Colaboradores mantidos em hold visual até expiração: ${emHold.join(', ')}`);
  } else {
    console.log('ℹ️ Todos os colaboradores já estão em status ocioso na area_lazer.');
  }
  process.exit(0);
}

const liberarId = typeof params['liberar-id'] === 'string' ? params['liberar-id'].trim().toUpperCase() : '';
if (liberarId) {
  if (!isPersonaHomologada(liberarId)) {
    console.error(`❌ ID de colaborador inválido em --liberar-id: "${liberarId}". Use apenas IDs homologados (${obterListaPersonasHomologadas()}).`);
    process.exit(1);
  }
  if (!estado.colaboradores || typeof estado.colaboradores !== 'object') {
    estado.colaboradores = {};
  }
  const base = PERSONAS_HOMOLOGADAS[liberarId] || {};
  const atual = estado.colaboradores[liberarId] || { ...base };
  const tarefaPadrao = typeof params.tarefa === 'string' && params.tarefa.trim()
    ? params.tarefa.trim()
    : 'Aguardando novas demandas';
  const progressoPadrao = typeof params.progresso === 'string' && params.progresso.trim()
    ? params.progresso.trim()
    : 'Disponível';

  estado.colaboradores[liberarId] = {
    ...base,
    ...atual,
    status: 'ocioso',
    local: 'area_lazer',
    tarefa_atual: tarefaPadrao,
    progresso: progressoPadrao
  };
  delete estado.colaboradores[liberarId].tarefa;
  limparMetadadosSubagente(estado.colaboradores[liberarId]);
  limparHoldVisual(estado.colaboradores[liberarId]);

  estado.ultima_atualizacao = new Date().toISOString();
  if (!Array.isArray(estado.historico_atividades)) {
    estado.historico_atividades = [];
  }
  const nomeColab = estado.colaboradores[liberarId].nome || liberarId;
  const mensagemFeed = typeof params.mensagem === 'string' && params.mensagem.trim()
    ? params.mensagem.trim()
    : `[${liberarId} ${nomeColab}] Instância concluída e liberada para ocioso em area_lazer.`;
  estado.historico_atividades.unshift({
    timestamp: estado.ultima_atualizacao,
    agente: liberarId,
    mensagem: mensagemFeed
  });
  estado.historico_atividades = estado.historico_atividades.slice(0, 50);

  salvarEstadoAtomico(rootDir, estado);
  console.log(`✅ Colaborador [${liberarId}] liberado seletivamente para ocioso (area_lazer).`);
  process.exit(0);
}

const reuniaoRaw = typeof params.reuniao === 'string' ? params.reuniao : '';
if (reuniaoRaw) {
  const participantes = resolverListaColaboradores(reuniaoRaw, { permitirTodos: true });
  if (participantes.length === 0) {
    console.error('❌ Parâmetro --reuniao inválido. Informe IDs separados por vírgula (ex.: AGT-003,AGT-004) ou "todos".');
    process.exit(1);
  }
  const participantesInvalidos = obterIdsInvalidos(participantes);
  if (participantesInvalidos.length > 0) {
    console.error(`❌ ID(s) de colaborador inválido(s) em --reuniao: ${participantesInvalidos.join(', ')}. Use apenas IDs homologados (${obterListaPersonasHomologadas()}) ou "todos"; passe o título/pauta em --tarefa.`);
    process.exit(1);
  }
  const usarHolograma = params.holograma !== undefined ? parseBooleanFlag(params.holograma) : false;
  if (params.holograma !== undefined && usarHolograma === null) {
    console.error('❌ Parâmetro --holograma inválido. Use true ou false.');
    process.exit(1);
  }
  const tarefaReuniao = typeof params.tarefa === 'string' && params.tarefa.trim()
    ? params.tarefa.trim()
    : 'Alinhamento multi-persona';
  const progressoReuniao = typeof params.progresso === 'string' && params.progresso.trim()
    ? params.progresso.trim()
    : 'Em reunião na Sala de Reunião';

  for (const agtId of participantes) {
    const colab = garantirColaboradorBase(estado, agtId);
    colab.status = (agtId === 'AGT-006' && usarHolograma) ? 'holograma' : 'reuniao';
    colab.local = 'mesa_reuniao';
    colab.tarefa_atual = tarefaReuniao;
    colab.progresso = (agtId === 'AGT-006' && usarHolograma)
      ? 'Projetando holograma do usuário na mesa central'
      : progressoReuniao;
  }

  if (iaAtivaSolicitada !== null) {
    aplicarEstadoIA(estado, {
      ativo: iaAtivaSolicitada,
      origem: iaOrigem,
      ttlIdempotenciaMs: 0,
      force: true
    });
  }

  estado.ultima_atualizacao = new Date().toISOString();
  if (!Array.isArray(estado.historico_atividades)) {
    estado.historico_atividades = [];
  }
  const msgReuniao = params.mensagem || `Sala de Reunião convocada (${participantes.join(', ')}): ${tarefaReuniao}`;
  estado.historico_atividades.unshift({
    timestamp: estado.ultima_atualizacao,
    agente: participantes[0],
    mensagem: msgReuniao
  });
  estado.historico_atividades = estado.historico_atividades.slice(0, 50);

  salvarEstadoAtomico(rootDir, estado);
  console.log(`✅ Sala de Reunião acionada para [${participantes.join(', ')}] em mesa_reuniao.`);
  console.log(`   Pauta: ${tarefaReuniao}`);
  process.exit(0);
}

const dueloRaw = typeof params.duelo === 'string'
  ? params.duelo
  : (typeof params['disputa-pr'] === 'string' ? params['disputa-pr'] : '');
if (dueloRaw) {
  const dupla = resolverListaColaboradores(dueloRaw);
  if (dupla.length !== 2 || dupla[0] === dupla[1]) {
    console.error('❌ Parâmetro --duelo/--disputa-pr requer exatamente 2 agentes distintos (ex.: AGT-001,AGT-002).');
    process.exit(1);
  }
  const duplaInvalida = obterIdsInvalidos(dupla);
  if (duplaInvalida.length > 0) {
    console.error(`❌ ID(s) de colaborador inválido(s) em --duelo/--disputa-pr: ${duplaInvalida.join(', ')}. Use apenas IDs homologados (${obterListaPersonasHomologadas()}).`);
    process.exit(1);
  }
  const [autorId, revisorId] = dupla;
  if (!params.force) {
    const ocupantesExternos = obterOcupantesRingue(estado).filter(cid => !dupla.includes(cid));
    if (ocupantesExternos.length >= 2 || (ocupantesExternos.length + dupla.length > 2 && obterOcupantesRingue(estado).length >= 2)) {
      console.error(`❌ Ringue já está ocupado por [${obterOcupantesRingue(estado).join(', ')}]. Libere antes com --liberar ou use --force.`);
      process.exit(1);
    }
  }
  const tarefaDuelo = typeof params.tarefa === 'string' && params.tarefa.trim()
    ? params.tarefa.trim()
    : 'Revisão Cruzada (Autor ≠ Revisor)';
  const progressoAutor = typeof params['progresso-autor'] === 'string' && params['progresso-autor'].trim()
    ? params['progresso-autor'].trim()
    : 'Defendendo implementação';
  const progressoRevisor = typeof params['progresso-revisor'] === 'string' && params['progresso-revisor'].trim()
    ? params['progresso-revisor'].trim()
    : 'Contestando / Revisando diff';

  const modoNorm = typeof params.modo === 'string' ? params.modo.trim().toLowerCase() : '';
  if (modoNorm && !MODOS_VALIDOS.includes(modoNorm)) {
    console.error(`❌ Parâmetro --modo inválido: "${params.modo}". Valores permitidos: ${MODOS_VALIDOS.join(', ')}.`);
    process.exit(1);
  }

  for (const [idx, agtId] of dupla.entries()) {
    const colab = garantirColaboradorBase(estado, agtId);
    colab.status = 'disputa_pr';
    colab.local = 'ringue_boxe';
    colab.tarefa_atual = tarefaDuelo;
    colab.progresso = idx === 0 ? progressoAutor : progressoRevisor;
    if (modoNorm && modoNorm !== 'coordenador') {
      colab.modo_execucao = modoNorm;
      colab.parent_id = (typeof params.parent === 'string' && params.parent.trim()) || 'coordenador';
      if (typeof params.instancia === 'string' && params.instancia.trim()) {
        colab.instancia_id = params.instancia.trim();
      }
    }
  }

  if (iaAtivaSolicitada !== null) {
    aplicarEstadoIA(estado, {
      ativo: iaAtivaSolicitada,
      origem: iaOrigem,
      ttlIdempotenciaMs: 0,
      force: true
    });
  }

  estado.ultima_atualizacao = new Date().toISOString();
  if (!Array.isArray(estado.historico_atividades)) {
    estado.historico_atividades = [];
  }
  const msgDuelo = params.mensagem || `PR Clash Arena iniciada (${autorId} vs ${revisorId}): ${tarefaDuelo}`;
  estado.historico_atividades.unshift({
    timestamp: estado.ultima_atualizacao,
    agente: revisorId,
    mensagem: msgDuelo
  });
  estado.historico_atividades = estado.historico_atividades.slice(0, 50);

  salvarEstadoAtomico(rootDir, estado);
  console.log(`✅ PR Clash Arena acionada para [${autorId} vs ${revisorId}] em ringue_boxe.`);
  console.log(`   Tema: ${tarefaDuelo}`);
  process.exit(0);
}

const id = typeof params.id === 'string' ? params.id.toUpperCase() : '';
if (!id) {
  if (iaAtivaSolicitada !== null) {
    aplicarEstadoIA(estado, {
      ativo: iaAtivaSolicitada,
      origem: iaOrigem,
      ttlIdempotenciaMs: 0
    });
    salvarEstadoAtomico(rootDir, estado);
    console.log(`💎 Projetor IA atualizado: ${iaAtivaSolicitada ? 'ATIVO' : 'STANDBY'} (origem: ${iaOrigem})`);
    process.exit(0);
  }
  console.error('❌ Parâmetro --id é obrigatório para atualização (ou use --ia-ativa <true|false>).');
  process.exit(1);
}

if (!isPersonaHomologada(id)) {
  console.error(`❌ ID de colaborador inválido em --id: "${id}". Use apenas IDs homologados (${obterListaPersonasHomologadas()}).`);
  process.exit(1);
}

if (!estado.colaboradores[id]) {
  const padrao = PERSONAS_HOMOLOGADAS[id] || {};
  estado.colaboradores[id] = {
    nome: params.nome || padrao.nome || `Agente ${id}`,
    avatar: params.avatar || padrao.avatar || '🤖',
    cargo: params.cargo || padrao.cargo || 'Especialista GruppeNexus',
    status: 'ocioso',
    local: params.local || padrao.localPadrao || 'mesa_trabalho_1',
    tarefa_atual: '',
    progresso: ''
  };
}

const agente = estado.colaboradores[id];
if (PERSONAS_HOMOLOGADAS[id] && (!agente.nome || agente.nome === 'Sofia Auditor')) {
  agente.nome = PERSONAS_HOMOLOGADAS[id].nome;
  agente.cargo = PERSONAS_HOMOLOGADAS[id].cargo;
  agente.avatar = PERSONAS_HOMOLOGADAS[id].avatar;
}

if (params.status !== undefined) {
  const resStatus = normalizarStatusAgente(params.status, id);
  if (!resStatus.valido) {
    console.error(`❌ Status "${params.status}" inválido. Valores homologados: ${STATUS_VALIDOS.join(', ')}.`);
    process.exit(1);
  }
  if (resStatus.mapeadoDe) {
    console.log(`ℹ️ Status "${resStatus.mapeadoDe}" normalizado para "${resStatus.status}".`);
  }
  const statusFinal = resStatus.status;
  const entraNoRingue = statusFinal === 'disputa_pr' || params.local === 'ringue_boxe';
  if (entraNoRingue && !params.force) {
    const ocupantes = obterOcupantesRingue(estado).filter(cid => cid !== id);
    if (ocupantes.length >= 2) {
      console.error(`❌ Ringue ocupado por [${ocupantes.join(', ')}]. Libere os ocupantes antes ou use --force.`);
      process.exit(1);
    }
  }
  agente.status = statusFinal;
  if (!params.local) {
    const localInferido = inferirLocalPorStatus(id, statusFinal);
    if (localInferido) {
      agente.local = localInferido;
    }
  }
}

if (params.local) {
  if (!ZONAS_VALIDAS.includes(params.local)) {
    console.warn(`⚠️ Zona "${params.local}" não padrão. Zonas homologadas: ${ZONAS_VALIDAS.join(', ')}`);
  }
  agente.local = params.local;
}

if (params.tarefa !== undefined) agente.tarefa_atual = params.tarefa;
if (params.progresso !== undefined) agente.progresso = params.progresso;
if (params.nome) agente.nome = params.nome;
if (params.cargo) agente.cargo = params.cargo;
if (params.avatar) agente.avatar = params.avatar;

if (params.modo !== undefined) {
  const modoNorm = typeof params.modo === 'string' ? params.modo.trim().toLowerCase() : '';
  if (!MODOS_VALIDOS.includes(modoNorm)) {
    console.error(`❌ Parâmetro --modo inválido: "${params.modo}". Valores permitidos: ${MODOS_VALIDOS.join(', ')}.`);
    process.exit(1);
  }
  if (modoNorm === 'coordenador') {
    limparMetadadosSubagente(agente);
  } else {
    agente.modo_execucao = modoNorm;
    if (!agente.parent_id) {
      agente.parent_id = 'coordenador';
    }
  }
}

if (params.instancia !== undefined) {
  const inst = typeof params.instancia === 'string' ? params.instancia.trim() : '';
  if (inst) {
    agente.instancia_id = inst;
  } else {
    delete agente.instancia_id;
  }
}

if (params.parent !== undefined) {
  const parent = typeof params.parent === 'string' ? params.parent.trim() : '';
  if (parent) {
    agente.parent_id = parent;
  } else {
    delete agente.parent_id;
  }
}

if (params['hold-segundos'] !== undefined) {
  const holdSeg = Number(params['hold-segundos']);
  if (!Number.isFinite(holdSeg) || holdSeg < 0 || holdSeg > 300) {
    console.error('❌ Parâmetro --hold-segundos inválido. Informe um número entre 0 e 300.');
    process.exit(1);
  }
  if (holdSeg === 0) {
    limparHoldVisual(agente);
  } else {
    agente.hold_ate = new Date(Date.now() + Math.round(holdSeg * 1000)).toISOString();
  }
} else if (params.status) {
  limparHoldVisual(agente);
}

if (agente.status === 'ocioso' || agente.status === 'dormindo' || agente.status === 'descanso') {
  limparMetadadosSubagente(agente);
  limparHoldVisual(agente);
}

if (iaAtivaSolicitada !== null) {
  aplicarEstadoIA(estado, {
    ativo: iaAtivaSolicitada,
    origem: iaOrigem,
    ttlIdempotenciaMs: 0,
    force: true
  });
}

const modoLog = agente.modo_execucao && agente.modo_execucao !== 'coordenador'
  ? ` [${agente.modo_execucao}${agente.instancia_id ? `:${agente.instancia_id}` : ''}]`
  : '';
const mensagem = params.mensagem || `[${id} ${agente.nome}] Atualizou status para "${agente.status}" em "${agente.local}"${modoLog}.`;
if (!Array.isArray(estado.historico_atividades)) {
  estado.historico_atividades = [];
}
estado.historico_atividades.unshift({
  timestamp: new Date().toISOString(),
  agente: id,
  mensagem
});

if (estado.historico_atividades.length > 50) {
  estado.historico_atividades = estado.historico_atividades.slice(0, 50);
}

salvarEstadoAtomico(rootDir, estado);

console.log(`✅ Estado de [${id}] atualizado:`);
console.log(`   Status: ${agente.status} | Local: ${agente.local}`);
if (agente.modo_execucao && agente.modo_execucao !== 'coordenador') {
  console.log(`   Modo: ${agente.modo_execucao}${agente.instancia_id ? ` | Instância: ${agente.instancia_id}` : ''}`);
}
if (agente.tarefa_atual) console.log(`   Tarefa: ${agente.tarefa_atual}`);
if (iaAtivaSolicitada !== null) {
  console.log(`   Projetor IA: ${iaAtivaSolicitada ? 'ATIVO' : 'STANDBY'} (origem: ${iaOrigem})`);
}
if (!['ocioso', 'descanso', 'dormindo'].includes(agente.status)) {
  try {
    const cracha = carregarCracha(rootDir, id);
    const foco = formatarFocoPersona(cracha);
    if (foco) console.log(`   ${foco}`);
  } catch { /* fallback silencioso */ }
}

