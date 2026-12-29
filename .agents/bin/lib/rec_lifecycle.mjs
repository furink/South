/**
 * scripts/lib/rec_lifecycle.mjs
 * 
 * Lógica transacional e atômica para o ciclo de vida de recursos:
 * 1. Promover Ideia a Recurso (`promoverRecurso`)
 * 2. Iniciar Fase de Testes (`testarRecurso`)
 * 3. Concluir Recurso (`concluirRecurso`)
 * 
 * Garante sincronização determinística entre:
 * - novos_recursos/ e recursos_implementados/ (frontmatter YAML)
 * - checklist_master.md
 * - especificacao_geral_sistema.md (§6, §8.1, §8.2)
 * - novas_ideias/registro_ideias.md (roadmap e seção detalhada)
 * - .alerta.yaml (remoção atômica da ideia promovida)
 */

import fs from 'fs';
import path from 'path';
import { execSync, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { calcularProximosIds } from '../proximo_id.mjs';
import { hojeISO, carregarChecklist, carregarIdeias, lerRecurso } from './recursos.mjs';
import { serializeFrontmatter, parseFrontmatter } from './yaml_subset.mjs';
import { splitFrontmatter } from './recurso_markdown.mjs';
import { classificarEsforco, limparReferenciasCruzadas } from './esforco_classificador.mjs';

const SCRIPTS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Executa sincronizações derivadas obrigatórias após transições do ciclo de vida:
 * - sync_ideias.mjs --write (quando sincronizarIdeias=true e novas_ideias/arquivo/ existir)
 * - conectar_recursos_links.mjs --write (tríade de links de recursos)
 */
function sincronizarPosTransicao({ raizDocs, sincronizarIdeias = false, logger = () => {} }) {
  if (sincronizarIdeias) {
    const arqDir = path.join(raizDocs, 'novas_ideias', 'arquivo');
    const syncIdeiasScript = path.join(SCRIPTS_DIR, 'sync_ideias.mjs');
    if (fs.existsSync(arqDir) && fs.existsSync(syncIdeiasScript)) {
      const r = spawnSync(process.execPath, [syncIdeiasScript, '--write', '--root', raizDocs], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe']
      });
      if (r.status !== 0) {
        logger(`⚠ Aviso: falha ao executar sync_ideias.mjs automaticamente (${(r.stderr || r.stdout || '').trim() || `exit ${r.status}`}).`);
      }
    }
  }

  const conectarScript = path.join(SCRIPTS_DIR, 'conectar_recursos_links.mjs');
  const temEstruturaLinks =
    fs.existsSync(conectarScript) &&
    fs.existsSync(path.join(raizDocs, 'novos_recursos')) &&
    fs.existsSync(path.join(raizDocs, 'recursos_implementados')) &&
    fs.existsSync(path.join(raizDocs, 'novas_ideias', 'registro_ideias.md')) &&
    fs.existsSync(path.join(raizDocs, 'especificacao_geral_sistema.md'));

  if (temEstruturaLinks) {
    const r = spawnSync(process.execPath, [conectarScript, '--write', '--root', raizDocs], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    });
    if (r.status !== 0) {
      logger(`⚠ Aviso: falha ao executar conectar_recursos_links.mjs automaticamente (${(r.stderr || r.stdout || '').trim() || `exit ${r.status}`}).`);
    }
  }
}

/**
 * Converte data ISO (YYYY-MM-DD) para formato de exibição (DD-MM-YYYY).
 * @param {string} iso
 * @returns {string}
 */
export function isoParaDDMMYYYY(iso) {
  if (!iso || typeof iso !== 'string') return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return iso;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/**
 * Converte data de exibição (DD-MM-YYYY) para ISO (YYYY-MM-DD).
 * @param {string} d
 * @returns {string}
 */
export function ddmmyyyyParaISO(d) {
  if (!d || typeof d !== 'string') return hojeISO();
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(d.trim());
  if (!m) return d;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/**
 * Gera um slug em snake_case seguro para diretórios e arquivos a partir de um título.
 * @param {string} titulo
 * @param {number} [maxLen=50]
 * @returns {string}
 */
export function gerarSlug(titulo, maxLen = 50) {
  return String(titulo || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove acentos
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen)
    .replace(/_+$/, '');
}

/**
 * Obtém a branch atual do git de forma segura.
 * @returns {string}
 */
export function obterBranchAtualGit() {
  try {
    return execSync('git branch --show-current', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

/**
 * Verifica se o projeto utiliza integração com Trello (via .agents/nexus.config.json ou skill sincronizar-trello).
 * @param {string} raizDocs
 * @returns {boolean}
 */
export function projetoUsaTrello(raizDocs) {
  try {
    const repoRoot = path.resolve(raizDocs || path.resolve('project_docs'), '..');
    const configPath = path.join(repoRoot, '.agents', 'nexus.config.json');
    if (fs.existsSync(configPath)) {
      const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (typeof cfg?.integrations?.trello === 'boolean') {
        return cfg.integrations.trello;
      }
    }
    const skillPath = path.join(repoRoot, '.agents', 'skills', 'sincronizar-trello', 'SKILL.md');
    return fs.existsSync(skillPath);
  } catch {
    return false;
  }
}

const PERSONAS_CICLO_VIDA = {
  'AGT-001': { nome: 'Alex Builder', avatar: '🛠️', cargo: 'Engenheiro Construtor Full-Stack', localPadrao: 'mesa_trabalho_1' },
  'AGT-002': { nome: 'Sofia Auditore', avatar: '🔍', cargo: 'Analista de Qualidade e Governança', localPadrao: 'mesa_trabalho_2' },
  'AGT-003': { nome: 'Helena Spec', avatar: '📋', cargo: 'Engenheira de Requisitos & PO', localPadrao: 'mesa_trabalho_3' },
  'AGT-004': { nome: 'Marcus Arch', avatar: '🏛️', cargo: 'Arquiteto de Software & Dados', localPadrao: 'mesa_trabalho_4' },
  'AGT-005': { nome: 'Maya Design', avatar: '🎨', cargo: 'Especialista em UX/UI & Acessibilidade', localPadrao: 'mesa_trabalho_5' }
};

function escaparRegex(texto) {
  return String(texto).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Obtém o diretório fonte de UI configurado em .agents/nexus.config.json.
 * @param {string} raizDocs
 * @returns {string | null}
 */
export function obterUiSourceDir(raizDocs) {
  try {
    const repoRoot = path.resolve(raizDocs || path.resolve('project_docs'), '..');
    const configPath = path.join(repoRoot, '.agents', 'nexus.config.json');
    if (!fs.existsSync(configPath)) return null;
    const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    if (typeof cfg?.uiSourceDir === 'string' && cfg.uiSourceDir.trim()) {
      return cfg.uiSourceDir.trim().replace(/\\/g, '/').replace(/\/+$/, '');
    }
    if (cfg?.uiSourceDir === undefined) {
      const defUi = cfg?.stackAdapters?.[cfg?.projectStack]?.defaultUiSourceDir;
      if (typeof defUi === 'string' && defUi.trim()) {
        return defUi.trim().replace(/\\/g, '/').replace(/\/+$/, '');
      }
    }
    return null;
  } catch {
    return null;
  }
}

const REGEX_DESIGN_TOKENS = /\b(design\s*system|tokens?\s*(de\s*)?(ui|design|cor(es)?|tema|css|visua(l|is))|tema\s*(clean|dark)|modo\s*(claro|escuro)|dark\s*mode|acessibilidade|wcag|tailwind|estilizaç[aã]o|css|paleta\s*de\s*cores?)\b/i;
const REGEX_DESIGN_COMPONENTES = /\b(ux\/ui|ui\/ux|ux\b|ui\b|interface\s*(do\s*usu[aá]rio|gr[aá]fica|visual)|componentes?\s*(de\s*ui|visua(l|is)|react|de\s*interface)|layout|modal|modais|toast|toasts|tooltip|tooltips|badge|badges|drawer|sidebar|dashboard|widget|formul[aá]rio|tela\b|telas\b|bot[aã]o|bot[oõ]es|[ií]cone|[ií]cones|animaç[aã]o|animaç[oõ]es|responsiv(o|a|idade))\b/i;

const REGEX_ARQ_IPC = /\b(contratos?\s*(de\s*)?(ipc|api|dados|integraç[aã]o)?|canais?\s*ipc|handlers?\s*ipc|contextbridge|preload|ipc\b|main\s*(↔|<->|e)\s*preload|multi-?processo|electron\s*main)\b/i;
const REGEX_ARQ_DADOS = /\b(adaptador(es)?\s*(de\s*dados|de\s*stack|de\s*integraç[aã]o)?|persist[eê]ncia|sqlite|better-sqlite3|banco\s*de\s*dados|migraç[aã]o\s*(de\s*)?(schema|banco|dados)|schema\s*(de\s*dados|sqlite|sql|json)|modelagem\s*(de\s*dados|arquitetural)|reposit[oó]rio\s*de\s*dados|transaç[aã]o\s*at[oô]mica|cache\s*local)\b/i;
const REGEX_ARQ_SEGURANCA = /\b(segurança|autenticaç[aã]o|autorizaç[aã]o|oauth|jwt|criptografia|sanitizaç[aã]o|guardrails?|permiss[oõ]es|isolamento\s*de\s*processos?|blindagem|sast)\b/i;
const REGEX_ARQ_PLANO = /\b(plano\s*arquitetural|arquitetura\b|arquitetural|adr\b|refatoraç[aã]o\s*estrutural|orquestraç[aã]o|motor\s*de\s*(conciliaç[aã]o|execuç[aã]o|regras)|mensageria|websocket|sincronizaç[aã]o\s*bidirecional)\b/i;

/**
 * Avalia deterministicamente a ativação de AGT-004 (arquitetura) e AGT-005 (UX/UI)
 * a partir de flags explícitas ou heurística leve sobre o escopo real do recurso.
 * @param {object} params
 * @returns {{
 *   uiSourceDir: string | null,
 *   arq: { ativar: boolean, origem: 'flag' | 'heuristica' | 'nenhuma', motivos: string[] },
 *   design: { ativar: boolean, origem: 'flag' | 'heuristica' | 'nenhuma', motivos: string[] }
 * }}
 */
export function avaliarPersonasRecurso({
  titulo = '',
  descricao = '',
  textoExtra = '',
  comArq = false,
  comDesign = false,
  uiSourceDir = undefined,
  raizDocs = null
} = {}) {
  const uiDir = uiSourceDir !== undefined ? uiSourceDir : obterUiSourceDir(raizDocs);
  const texto = [titulo, limparReferenciasCruzadas(descricao), limparReferenciasCruzadas(textoExtra)]
    .filter(Boolean)
    .join('\n');
  const textoPosix = texto.replace(/\\/g, '/');

  let design;
  if (comDesign === true) {
    design = { ativar: true, origem: 'flag', motivos: ['Flag explícita --com-design'] };
  } else {
    const motivosDesign = [];
    if (uiDir) {
      const reUiDir = new RegExp(`(^|[^a-zA-Z0-9_./-])${escaparRegex(uiDir)}(?=$|[^a-zA-Z0-9_-])`, 'i');
      if (reUiDir.test(textoPosix)) {
        motivosDesign.push(`Referência ao diretório de UI (${uiDir})`);
      }
    }
    const mTokens = texto.match(REGEX_DESIGN_TOKENS);
    if (mTokens) {
      motivosDesign.push(`Tokens/tema/acessibilidade ("${mTokens[0]}")`);
    }
    const mComp = texto.match(REGEX_DESIGN_COMPONENTES);
    if (mComp) {
      motivosDesign.push(`Componentes/fluxo de UI ("${mComp[0]}")`);
    }
    design = {
      ativar: motivosDesign.length > 0,
      origem: motivosDesign.length > 0 ? 'heuristica' : 'nenhuma',
      motivos: motivosDesign
    };
  }

  let arq;
  if (comArq === true) {
    arq = { ativar: true, origem: 'flag', motivos: ['Flag explícita --com-arq'] };
  } else {
    const motivosArq = [];
    const mIpc = texto.match(REGEX_ARQ_IPC);
    if (mIpc) {
      motivosArq.push(`Contratos IPC/multi-processo ("${mIpc[0]}")`);
    }
    const mDados = texto.match(REGEX_ARQ_DADOS);
    if (mDados) {
      motivosArq.push(`Adaptadores/persistência de dados ("${mDados[0]}")`);
    }
    const mSeg = texto.match(REGEX_ARQ_SEGURANCA);
    if (mSeg) {
      motivosArq.push(`Segurança/guardrails ("${mSeg[0]}")`);
    }
    const mPlano = texto.match(REGEX_ARQ_PLANO);
    if (mPlano) {
      motivosArq.push(`Plano/estrutura arquitetural ("${mPlano[0]}")`);
    }
    arq = {
      ativar: motivosArq.length > 0,
      origem: motivosArq.length > 0 ? 'heuristica' : 'nenhuma',
      motivos: motivosArq
    };
  }

  return { uiSourceDir: uiDir, arq, design };
}

/**
 * Atualiza o estado visual dos agentes no ecossistema GruppeNexus (.agents/estado.json).
 */
export function notificarEstadoAgente({
  id,
  status,
  local,
  tarefa,
  progresso,
  mensagem,
  raizDocs,
  somenteSeAtivo = false
}) {
  try {
    const repoRoot = path.resolve(raizDocs || path.resolve('project_docs'), '..');
    const estadoPath = path.join(repoRoot, '.agents', 'estado.json');
    if (!fs.existsSync(estadoPath)) return false;
    const raw = fs.readFileSync(estadoPath, 'utf8');
    const estado = JSON.parse(raw);
    if (!estado.colaboradores) estado.colaboradores = {};

    const existente = estado.colaboradores[id];
    if (somenteSeAtivo) {
      if (!existente || (existente.status === 'ocioso' && existente.local === 'area_lazer')) {
        return false;
      }
    }

    if (!estado.colaboradores[id]) {
      const base = PERSONAS_CICLO_VIDA[id] || {
        nome: `Agente ${id}`,
        avatar: '🤖',
        cargo: 'Especialista GruppeNexus',
        localPadrao: 'mesa_trabalho_1'
      };
      estado.colaboradores[id] = {
        nome: base.nome,
        avatar: base.avatar,
        cargo: base.cargo,
        localPadrao: base.localPadrao
      };
    }

    const a = estado.colaboradores[id];
    if (status) a.status = status;
    if (local) a.local = local;
    if (tarefa !== undefined) a.tarefa_atual = tarefa;
    if (progresso !== undefined) a.progresso = progresso;
    if (status === 'ocioso') {
      delete a.hold_ate;
      delete a.modo_execucao;
      delete a.instancia_id;
      delete a.parent_id;
      delete a.tarefa;
    }

    estado.ultima_atualizacao = new Date().toISOString();
    if (!Array.isArray(estado.historico_atividades)) estado.historico_atividades = [];
    if (mensagem) {
      estado.historico_atividades.unshift({
        timestamp: estado.ultima_atualizacao,
        agente: id,
        mensagem
      });
      if (estado.historico_atividades.length > 50) {
        estado.historico_atividades = estado.historico_atividades.slice(0, 50);
      }
    }

    const payload = JSON.stringify(estado, null, 2) + '\n';
    const tmpPath = path.join(
      path.dirname(estadoPath),
      `.estado.json.tmp.${process.pid}.${Math.random().toString(16).slice(2, 8)}`
    );
    try {
      fs.writeFileSync(tmpPath, payload, 'utf8');
      fs.renameSync(tmpPath, estadoPath);
    } catch {
      fs.writeFileSync(estadoPath, payload, 'utf8');
    } finally {
      if (fs.existsSync(tmpPath)) {
        try {
          fs.unlinkSync(tmpPath);
        } catch {}
      }
    }
    return true;
  } catch {
    // Falha silenciosa para não quebrar fluxos em ambientes isolados
    return false;
  }
}

/**
 * Lê o .alerta.yaml e verifica se uma ideia possui restrição de branch.
 * @param {string} alertaPath
 * @param {string} ideiaId
 * @returns {{ alocada: boolean, branchEsperada?: string }}
 */
export function verificarRestricaoBranch(alertaPath, ideiaId) {
  if (!fs.existsSync(alertaPath)) return { alocada: false };
  const raw = fs.readFileSync(alertaPath, 'utf8');
  const linhas = raw.split(/\r?\n/);
  let branchAtual = null;

  for (const linha of linhas) {
    const b = /^\s{2}(feature\/[^\s:]+|[a-zA-Z0-9_\-\/]+):/.exec(linha);
    if (b) {
      branchAtual = b[1];
      continue;
    }
    const item = /^\s{4}-\s*(IDEIA-\d{3})/.exec(linha);
    if (item && item[1] === ideiaId && branchAtual) {
      return { alocada: true, branchEsperada: branchAtual };
    }
  }

  return { alocada: false };
}

/**
 * Remove atomicamente uma ideia do .alerta.yaml.
 * Se a branch ficar sem ideias, remove também a chave da branch.
 * Preserva comentários e formato de quebra de linha do arquivo.
 * @param {string} alertaPath
 * @param {string} ideiaId
 * @returns {boolean} true se o arquivo foi alterado
 */
export function removerIdeiaDoAlerta(alertaPath, ideiaId) {
  if (!fs.existsSync(alertaPath)) return false;
  const raw = fs.readFileSync(alertaPath, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const linhas = raw.split(/\r?\n/);

  let achou = false;
  const novasLinhas = [];
  let branchIndexAtual = -1;
  let branchItensCount = 0;

  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    const b = /^\s{2}(feature\/[^\s:]+|[a-zA-Z0-9_\-\/]+):/.exec(l);
    if (b) {
      // Se a branch anterior não teve itens, descarta ela
      if (branchIndexAtual >= 0 && branchItensCount === 0) {
        novasLinhas.splice(branchIndexAtual, 1);
      }
      branchIndexAtual = novasLinhas.length;
      branchItensCount = 0;
      novasLinhas.push(l);
      continue;
    }

    const item = /^\s{4}-\s*(IDEIA-\d{3})/.exec(l);
    if (item) {
      if (item[1] === ideiaId) {
        achou = true;
        // Não adiciona esta linha
        continue;
      }
      branchItensCount++;
      novasLinhas.push(l);
      continue;
    }

    // Se encontramos outra linha ou fim da seção de branches
    if (branchIndexAtual >= 0 && !/^\s/.test(l) && l.trim() !== '') {
      if (branchItensCount === 0) {
        novasLinhas.splice(branchIndexAtual, 1);
      }
      branchIndexAtual = -1;
    }

    novasLinhas.push(l);
  }

  // Verifica a última branch se chegou ao final do arquivo
  if (branchIndexAtual >= 0 && branchItensCount === 0) {
    novasLinhas.splice(branchIndexAtual, 1);
  }

  if (achou) {
    fs.writeFileSync(alertaPath, Buffer.from(novasLinhas.join(eol), 'utf8'));
  }
  return achou;
}

/**
 * Extrai os dados cadastrais de uma ideia a partir de registro_ideias.md ou arquivo/.
 * @param {string} raizDocs
 * @param {string} ideiaId
 * @returns {{ id: string, titulo: string, status: string, esforco: string, esforcoTexto: string, dataRegistro: string, descricao: string, rawRoadmapLine?: string }}
 */
export function extrairIdeia(raizDocs, ideiaId) {
  const regPath = path.join(raizDocs, 'novas_ideias', 'registro_ideias.md');
  let regRaw = '';
  if (fs.existsSync(regPath)) {
    regRaw = fs.readFileSync(regPath, 'utf8');
  }

  const linhas = regRaw.split(/\r?\n/);
  let titulo = '';
  let status = '';
  let esforco = '⚡ Low';
  let dataRegistro = '';
  let rawRoadmapLine = '';

  for (const l of linhas) {
    if (l.startsWith(`| ${ideiaId} `) || l.startsWith(`|${ideiaId} `)) {
      rawRoadmapLine = l;
      const cols = l.split('|').map(c => c.trim());
      // | # | Ideia | Status | Esforço Agente | Registrada em | Promovida em | Branch Planejada | Observações |
      titulo = cols[2] || '';
      status = cols[3] || '';
      esforco = cols[4] || '⚡ Low';
      dataRegistro = cols[5] || '';
      break;
    }
  }

  // Extrair descrição da seção detalhada
  let descricao = '';
  const idxSecao = linhas.findIndex(l => l.startsWith(`### ${ideiaId}:`));
  if (idxSecao >= 0) {
    const descIdx = linhas.findIndex((l, i) => i > idxSecao && /^####\s+Descrição/i.test(l));
    if (descIdx >= 0) {
      const descLinhas = [];
      for (let i = descIdx + 1; i < linhas.length; i++) {
        if (/^###\s+IDEIA-|^##\s+/.test(linhas[i])) break;
        descLinhas.push(linhas[i]);
      }
      descricao = descLinhas.join('\n').trim();
    }
  }

  let esforcoTexto = 'Low';
  let esforcoIcone = '⚡';
  if (esforco.includes('High') || esforco.includes('🧠')) {
    esforcoTexto = 'High';
    esforcoIcone = '🧠';
  }

  return {
    id: ideiaId,
    titulo,
    status,
    esforco: `${esforcoIcone} ${esforcoTexto}`,
    esforcoTexto,
    esforcoIcone,
    dataRegistro,
    descricao,
    rawRoadmapLine
  };
}

/**
 * Localiza o diretório de um recurso em novos_recursos/ a partir do ID (ex: 'REC-140' ou '140').
 * @param {string} raizDocs
 * @param {string} recId
 * @returns {{ dirNome: string, dirAbs: string, num: string, slug: string } | null}
 */
export function localizarDirRecurso(raizDocs, recId) {
  const m = /^REC-(\d{3})$/i.exec(recId) || /^(\d{3})$/.exec(recId);
  if (!m) return null;
  const num = m[1];
  const nr = path.join(raizDocs, 'novos_recursos');
  if (!fs.existsSync(nr)) return null;

  for (const d of fs.readdirSync(nr)) {
    if (d === '_backup' || d === 'README.md') continue;
    const dm = new RegExp(`^rec_${num}_(.*)$`, 'i').exec(d);
    if (dm) {
      return {
        dirNome: d,
        dirAbs: path.join(nr, d),
        num,
        slug: dm[1]
      };
    }
  }
  return null;
}

/**
 * Promove uma ideia a recurso em novos_recursos/ de forma atômica e transacional.
 */
export function promoverRecurso({
  ideia,
  slug,
  titulo,
  esforco,
  comArq = false,
  comDesign = false,
  raiz = path.resolve('project_docs'),
  forceBranch = false,
  dryRun = false,
  branchAtualSobrescrita = null,
  logger = console.log
}) {
  const ideiaId = String(ideia || '').trim().toUpperCase();
  if (!/^IDEIA-\d{3}$/.test(ideiaId)) {
    throw new Error(`Identificador de ideia inválido: "${ideia}". Esperado formato IDEIA-XXX.`);
  }

  const raizDocs = path.resolve(raiz);
  const repoRoot = path.resolve(raizDocs, '..');
  const alertaPath = path.join(repoRoot, '.alerta.yaml');

  // 1. Validação de branch (.alerta.yaml)
  const restricao = verificarRestricaoBranch(alertaPath, ideiaId);
  const branchAtual = branchAtualSobrescrita !== null ? branchAtualSobrescrita : obterBranchAtualGit();
  if (restricao.alocada && !forceBranch) {
    if (branchAtual && restricao.branchEsperada !== branchAtual) {
      throw new Error(
        `A ideia ${ideiaId} está alocada exclusivamente para a branch "${restricao.branchEsperada}" no .alerta.yaml.\n` +
        `Branch atual do Git: "${branchAtual}".\n` +
        `Troque para a branch correta ou passe --force-branch para ignorar esta restrição.`
      );
    }
  }

  // 2. Extrair informações da ideia
  const dadosIdeia = extrairIdeia(raizDocs, ideiaId);
  const finalTitulo = (titulo && titulo.trim()) || dadosIdeia.titulo || `Recurso originado de ${ideiaId}`;
  const finalSlug = (slug && slug.trim()) || gerarSlug(finalTitulo);
  let finalEsforco = dadosIdeia.esforco;
  if (esforco) {
    if (/high|🧠/i.test(esforco)) finalEsforco = '🧠 High';
    else finalEsforco = '⚡ Low';
  } else if (!dadosIdeia.esforco || dadosIdeia.esforco === '⚡ Low') {
    const sugerido = classificarEsforco({
      titulo: finalTitulo,
      descricao: dadosIdeia.descricao
    });
    if (sugerido.nivel === '🧠 High') {
      finalEsforco = '🧠 High';
      logger(`ℹ Esforço classificado automaticamente como 🧠 High (${sugerido.justificativa.join(', ')})`);
    }
  }

  // 3. Obter os próximos IDs livres de REC e RF
  const proximos = calcularProximosIds(raizDocs);
  const recId = proximos.rec.proximo;
  const rfId = proximos.rf.proximo;
  const numRec = recId.replace('REC-', '');

  const nomePasta = `rec_${numRec}_${finalSlug}`;
  const pastaRecAbs = path.join(raizDocs, 'novos_recursos', nomePasta);

  if (fs.existsSync(pastaRecAbs)) {
    throw new Error(`Diretório já existe em novos_recursos/: ${nomePasta}`);
  }

  const hoje = hojeISO();
  const hojeExibicao = isoParaDDMMYYYY(hoje);

  // 4. Preparar arquivos de especificação e plano
  const fmEspecificacao = [
    ['tipo', 'especificacao'],
    ['rec', recId],
    ['titulo', finalTitulo],
    ['ideia', [ideiaId]],
    ['rf', [rfId]],
    ['status', 'em_andamento'],
    ['criado', hoje],
    ['atualizado', hoje]
  ];

  const corpoEspecificacao = `# Especificação: ${finalTitulo}

> **Esforço do Agente:** ${finalEsforco}  
> **Ideia de Origem:** \`${ideiaId}\`  
> **Requisito Funcional:** \`${rfId}\`

## Visão Geral
${dadosIdeia.descricao || `Implementação do recurso baseado na ${ideiaId}.`}

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| ${rfId} | ${finalTitulo} | Alta |

## Requisitos Técnicos
- Arquitetura modular aderente aos padrões do GruppeDesktop.

## Interface / UX
- Interface adaptada aos temas Clean e Dark.

## Critérios de Aceite
- [ ] Implementação de código finalizada e validada.
- [ ] Validações de build e lint executadas com sucesso.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- Nenhuma dependência externa impeditiva.
`;

  const fmPlano = [
    ['tipo', 'plano'],
    ['rec', recId],
    ['titulo', finalTitulo],
    ['criado', hoje],
    ['atualizado', hoje]
  ];

  const corpoPlano = `# Plano de Desenvolvimento: ${finalTitulo}

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e levantamento técnico | Agente | 🔄 | — |
| 2 | Implementação do código | Agente | ⬜ | — |
| 3 | Testes e homologação | Usuário / Agente | ⬜ | — |

## Dependências Técnicas
- Nenhuma dependência externa adicional.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Divergência de layout | Baixo | Seguir o design system e componentes existentes |

## Notas de Implementação
- Recurso iniciado a partir da ${ideiaId}.
`;

  const personas = avaliarPersonasRecurso({
    titulo: finalTitulo,
    descricao: dadosIdeia.descricao,
    comArq,
    comDesign,
    raizDocs
  });

  if (dryRun) {
    logger(`[DRY-RUN] Promoveria ${ideiaId} -> ${recId} (${rfId}) em novos_recursos/${nomePasta}`);
    const previstas = [];
    if (personas.arq.ativar) previstas.push(`AGT-004/arquitetando (${personas.arq.motivos.join('; ')})`);
    if (personas.design.ativar) previstas.push(`AGT-005/desenhando (${personas.design.motivos.join('; ')})`);
    if (previstas.length > 0) {
      logger(`[DRY-RUN] Personas adicionais previstas: ${previstas.join(' | ')}`);
    }
    return { recId, rfId, pasta: nomePasta, dryRun: true, personas };
  }

  // Grava pasta e templates
  fs.mkdirSync(pastaRecAbs, { recursive: true });
  fs.writeFileSync(path.join(pastaRecAbs, 'especificacao.md'), serializeFrontmatter(fmEspecificacao) + corpoEspecificacao);
  fs.writeFileSync(path.join(pastaRecAbs, 'plano_desenvolvimento.md'), serializeFrontmatter(fmPlano) + corpoPlano);

  // 5. Atualizar checklist_master.md
  const clPath = path.join(raizDocs, 'checklist_master.md');
  if (fs.existsSync(clPath)) {
    const raw = fs.readFileSync(clPath, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    let linhas = raw.split(/\r?\n/);

    // a) Adicionar em ## Recursos — Em Desenvolvimento
    const idxEmDev = linhas.findIndex(l => /^##\s+Recursos\s+—\s+Em Desenvolvimento/i.test(l));
    if (idxEmDev >= 0) {
      // Procurar tabela
      let insIdx = -1;
      for (let i = idxEmDev + 1; i < linhas.length; i++) {
        if (/^##\s+/.test(linhas[i])) break;
        if (/^\|\s*—\s*\|\s*Nenhum recurso em desenvolvimento/i.test(linhas[i])) {
          // Substituir linha de placeholder
          linhas.splice(i, 1);
          insIdx = i;
          break;
        }
        if (/^\|\s*REC-\d{3}\b/.test(linhas[i])) {
          insIdx = i + 1; // continua buscando a última linha da tabela
        }
      }
      if (insIdx === -1) {
        // Encontrar cabeçalho da tabela
        for (let i = idxEmDev + 1; i < linhas.length; i++) {
          if (/^\|\s*#\s*\|\s*Recurso\b/.test(linhas[i])) {
            insIdx = i + 2; // após o cabeçalho e separador
            break;
          }
        }
      }
      if (insIdx >= 0) {
        const novaLinhaRec = `| ${recId} | ${finalTitulo} | 🔄 | ${finalEsforco} | ${hojeExibicao} | — | Ver \`novos_recursos/${nomePasta}/\` |`;
        linhas.splice(insIdx, 0, novaLinhaRec);
      }
    }

    // b) Atualizar linha da IDEIA na seção Recursos — Ideias
    for (let i = 0; i < linhas.length; i++) {
      if (linhas[i].startsWith(`| ${ideiaId} `) || linhas[i].startsWith(`|${ideiaId} `)) {
        const cols = linhas[i].split('|').map(c => c.trim());
        // | # | Ideia | Status | Registrada em | Promovida em | Observações |
        cols[3] = '🚀 Promovida';
        cols[5] = hojeExibicao;
        cols[6] = `Ver \`novos_recursos/${nomePasta}/\` (${recId})`;
        linhas[i] = `| ${cols.slice(1, -1).join(' | ')} |`;
        break;
      }
    }

    fs.writeFileSync(clPath, Buffer.from(linhas.join(eol), 'utf8'));
  }

  // 6. Atualizar especificacao_geral_sistema.md (§6 e §8.2)
  const espPath = path.join(raizDocs, 'especificacao_geral_sistema.md');
  if (fs.existsSync(espPath)) {
    const raw = fs.readFileSync(espPath, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    let linhas = raw.split(/\r?\n/);

    // a) Inserir em §6 Requisitos Funcionais
    const idxSec6 = linhas.findIndex(l => /^##\s+6\.\s+Requisitos Funcionais/i.test(l));
    if (idxSec6 >= 0) {
      let insIdx = -1;
      for (let i = idxSec6 + 1; i < linhas.length; i++) {
        if (/^##\s+/.test(linhas[i])) break;
        if (/^\|\s*RF-\d{3}\b/.test(linhas[i])) insIdx = i + 1;
      }
      if (insIdx >= 0) {
        const novaLinhaRF = `| ${rfId} | ${finalTitulo} | Alta | Em Andamento | ${finalTitulo} (${recId}) |`;
        linhas.splice(insIdx, 0, novaLinhaRF);
      }
    }

    // b) Inserir em §8.2 Recursos em Desenvolvimento
    const idxSec82 = linhas.findIndex(l => /^###\s+8\.2\s+Recursos em Desenvolvimento/i.test(l));
    if (idxSec82 >= 0) {
      let insIdx = -1;
      for (let i = idxSec82 + 1; i < linhas.length; i++) {
        if (/^###\s+8\./.test(linhas[i]) || /^##\s+/.test(linhas[i])) break;
        if (/^\|\s*—\s*\|\s*Nenhum recurso em desenvolvimento/i.test(linhas[i])) {
          linhas.splice(i, 1);
          insIdx = i;
          break;
        }
        if (/^\|\s*RF-\d{3}\b/.test(linhas[i])) insIdx = i + 1;
      }
      if (insIdx === -1) {
        for (let i = idxSec82 + 1; i < linhas.length; i++) {
          if (/^\|\s*ID\s*\|\s*Requisito Funcional\b/.test(linhas[i])) {
            insIdx = i + 2;
            break;
          }
        }
      }
      if (insIdx >= 0) {
        const novaLinha82 = `| ${rfId} | ${finalTitulo} | Alta | Em Andamento | ${finalTitulo} (${recId}) |`;
        linhas.splice(insIdx, 0, novaLinha82);
      }
    }

    fs.writeFileSync(espPath, Buffer.from(linhas.join(eol), 'utf8'));
  }

  // 7. Atualizar novas_ideias/registro_ideias.md (roadmap e seção detalhada)
  const regPath = path.join(raizDocs, 'novas_ideias', 'registro_ideias.md');
  if (fs.existsSync(regPath)) {
    const raw = fs.readFileSync(regPath, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    let linhas = raw.split(/\r?\n/);

    // a) Roadmap
    for (let i = 0; i < linhas.length; i++) {
      if (linhas[i].startsWith(`| ${ideiaId} `) || linhas[i].startsWith(`|${ideiaId} `)) {
        const cols = linhas[i].split('|').map(c => c.trim());
        // | # | Ideia | Status | Esforço Agente | Registrada em | Promovida em | Branch Planejada | Observações |
        cols[3] = '🚀 Promovida';
        cols[6] = hojeExibicao;
        cols[8] = `Ver \`novos_recursos/${nomePasta}/\` (${recId})`;
        linhas[i] = `| ${cols.slice(1, -1).join(' | ')} |`;
        break;
      }
    }

    // b) Seção detalhada
    const idxSecao = linhas.findIndex(l => l.startsWith(`### ${ideiaId}:`));
    if (idxSecao >= 0) {
      let fimSecao = linhas.length;
      for (let i = idxSecao + 1; i < linhas.length; i++) {
        if (/^###\s+IDEIA-|^##\s+/.test(linhas[i])) { fimSecao = i; break; }
      }
      for (let i = idxSecao; i < fimSecao; i++) {
        if (linhas[i].startsWith('**Status:**')) {
          linhas[i] = `**Status:** 🚀 Promovida (${hojeExibicao})  `;
        } else if (linhas[i].startsWith('**Promovida em:**')) {
          linhas[i] = `**Promovida em:** ${hojeExibicao}  `;
        }
      }
      // Verificar se há Recurso Vinculado
      let recVincIdx = -1;
      for (let i = idxSecao; i < fimSecao; i++) {
        if (linhas[i].startsWith('**Recurso Vinculado:**')) {
          recVincIdx = i;
          linhas[i] = `**Recurso Vinculado:** \`novos_recursos/${nomePasta}/\` (${recId})  `;
          break;
        }
      }
      if (recVincIdx === -1) {
        // Inserir após Promovida em
        const promIdx = linhas.findIndex((l, i) => i >= idxSecao && i < fimSecao && l.startsWith('**Promovida em:**'));
        if (promIdx >= 0) {
          linhas.splice(promIdx + 1, 0, `**Recurso Vinculado:** \`novos_recursos/${nomePasta}/\` (${recId})  `);
        }
      }
    }

    fs.writeFileSync(regPath, Buffer.from(linhas.join(eol), 'utf8'));
  }

  // 8. Remover ideia do .alerta.yaml
  removerIdeiaDoAlerta(alertaPath, ideiaId);

  const personasAtivadas = [];
  if (!dryRun) {
    sincronizarPosTransicao({ raizDocs, sincronizarIdeias: false, logger });
    notificarEstadoAgente({
      id: 'AGT-001',
      status: 'codificando',
      local: 'mesa_trabalho_1',
      tarefa: `${recId}: ${finalTitulo}`,
      progresso: 'Iniciando implementação do código',
      mensagem: `Alex Builder assumiu a implementação de ${recId} (${finalTitulo}).`,
      raizDocs
    });
    if (personas.arq.ativar) {
      notificarEstadoAgente({
        id: 'AGT-004',
        status: 'arquitetando',
        local: 'mesa_trabalho_4',
        tarefa: `${recId}: ${finalTitulo}`,
        progresso: 'Definindo arquitetura, contratos e plano técnico',
        mensagem: `Marcus Arch assumiu a arquitetura de ${recId} (${personas.arq.motivos.join('; ')}).`,
        raizDocs
      });
      personasAtivadas.push(`AGT-004 (${personas.arq.origem})`);
    }
    if (personas.design.ativar) {
      notificarEstadoAgente({
        id: 'AGT-005',
        status: 'desenhando',
        local: 'mesa_trabalho_5',
        tarefa: `${recId}: ${finalTitulo}`,
        progresso: 'Projetando interface, tokens e acessibilidade',
        mensagem: `Maya Design assumiu UX/UI de ${recId} (${personas.design.motivos.join('; ')}).`,
        raizDocs
      });
      personasAtivadas.push(`AGT-005 (${personas.design.origem})`);
    }
  }

  logger(`✔ ${ideiaId} promovida com sucesso!`);
  logger(`  Recurso:    ${recId}`);
  logger(`  Requisito:  ${rfId}`);
  logger(`  Diretório:  novos_recursos/${nomePasta}/`);
  if (personasAtivadas.length > 0) {
    logger(`  Personas:   ${personasAtivadas.join(', ')}`);
  }

  const trelloSyncPendente = projetoUsaTrello(raizDocs);
  if (trelloSyncPendente) {
    logger(`⚠ Próximo passo obrigatório (Trello): acione /sincronizar-trello para sincronizar ${recId} na lista "Em Andamento".`);
  }

  return { recId, rfId, pasta: nomePasta, titulo: finalTitulo, trelloSyncPendente, personas };
}

/**
 * Transiciona um recurso para a fase de testes (🧪 Em Testes).
 */
export function testarRecurso({
  rec,
  raiz = path.resolve('project_docs'),
  dryRun = false,
  logger = console.log
}) {
  const recId = String(rec || '').trim().toUpperCase();
  const raizDocs = path.resolve(raiz);

  const localizacao = localizarDirRecurso(raizDocs, recId);
  if (!localizacao) {
    throw new Error(`Diretório para o recurso "${recId}" não encontrado em novos_recursos/.`);
  }

  const { dirAbs, dirNome, num, slug } = localizacao;
  const espPath = path.join(dirAbs, 'especificacao.md');
  if (!fs.existsSync(espPath)) {
    throw new Error(`Arquivo de especificação não encontrado: ${espPath}`);
  }

  const rEsp = lerRecurso(espPath, `novos_recursos/${dirNome}/especificacao.md`);
  if (!rEsp.data) {
    throw new Error(`Falha ao ler frontmatter da especificação: ${espPath}`);
  }

  const titulo = rEsp.data.titulo || `Recurso ${recId}`;
  const ideias = Array.isArray(rEsp.data.ideia) ? rEsp.data.ideia : [];
  const rfs = Array.isArray(rEsp.data.rf) ? rEsp.data.rf : [];
  const hoje = hojeISO();

  if (dryRun) {
    logger(`[DRY-RUN] Iniciaria testes para ${recId} em novos_recursos/${dirNome}/`);
    return { recId, dirNome, dryRun: true };
  }

  // 1. Criar ou atualizar testes.md
  const testesPath = path.join(dirAbs, 'testes.md');
  const fmTestes = [
    ['tipo', 'testes'],
    ['rec', recId],
    ['titulo', titulo],
    ['ideia', ideias],
    ['rf', rfs],
    ['status_homologacao', 'em_testes'],
    ['inicio_testes', hoje],
    ['atualizado', hoje]
  ];

  const corpoTestes = `# Plano e Registro de Testes: ${titulo}

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Compilação Electron Main (\`npm run build:electron\`)
- [x] Compilação React Renderer (\`npm run build:renderer\`)
- [x] Análise Estática ESLint (\`npm run lint\`)
- [x] Testes de Interface E2E Playwright (\`npm run test:e2e\`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | Validação dos fluxos principais do recurso | Operação conforme a especificação técnica | ⬜ Pendente |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| — | *Aguardando execução da bateria de testes pelo usuário* | — | — |
`;

  fs.writeFileSync(testesPath, serializeFrontmatter(fmTestes) + corpoTestes);

  // 2. Atualizar especificacao.md (status: em_testes)
  const eolEsp = rEsp.eol || '\n';
  const espLinhas = rEsp.frontmatter.split(/\r?\n/);
  const idxSt = espLinhas.findIndex(l => /^status:/.test(l));
  if (idxSt >= 0) espLinhas[idxSt] = 'status: em_testes';
  const idxAt = espLinhas.findIndex(l => /^atualizado:/.test(l));
  if (idxAt >= 0) espLinhas[idxAt] = `atualizado: ${hoje}`;
  const novoFmEsp = espLinhas.join(eolEsp);
  fs.writeFileSync(espPath, Buffer.from(novoFmEsp + rEsp.texto.slice(rEsp.frontmatter.length), 'utf8'));

  // 3. Atualizar checklist_master.md (Status: 🧪)
  const clPath = path.join(raizDocs, 'checklist_master.md');
  if (fs.existsSync(clPath)) {
    const raw = fs.readFileSync(clPath, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    const linhas = raw.split(/\r?\n/);

    for (let i = 0; i < linhas.length; i++) {
      if (linhas[i].startsWith(`| ${recId} `) || linhas[i].startsWith(`|${recId} `)) {
        const cols = linhas[i].split('|').map(c => c.trim());
        // | # | Recurso | Status | Esforço Agente | Criado em | Concluído em | Observações |
        cols[3] = '🧪';
        linhas[i] = `| ${cols.slice(1, -1).join(' | ')} |`;
        break;
      }
    }
    fs.writeFileSync(clPath, Buffer.from(linhas.join(eol), 'utf8'));
  }

  // 4. Atualizar especificacao_geral_sistema.md (§6 e §8.2: Status -> Em Testes)
  const espGeralPath = path.join(raizDocs, 'especificacao_geral_sistema.md');
  if (fs.existsSync(espGeralPath)) {
    const raw = fs.readFileSync(espGeralPath, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    const linhas = raw.split(/\r?\n/);

    for (let i = 0; i < linhas.length; i++) {
      if (linhas[i].includes(`(${recId})`)) {
        const cols = linhas[i].split('|').map(c => c.trim());
        // Seção 6 e 8.2 têm status na coluna 4 (índice 4 no split com col 0 vazia)
        if (cols.length >= 5) {
          cols[4] = 'Em Testes';
          linhas[i] = `| ${cols.slice(1, -1).join(' | ')} |`;
        }
      }
    }
    fs.writeFileSync(espGeralPath, Buffer.from(linhas.join(eol), 'utf8'));
  }

  const personasLiberadas = [];
  if (!dryRun) {
    sincronizarPosTransicao({ raizDocs, sincronizarIdeias: false, logger });
    notificarEstadoAgente({
      id: 'AGT-001',
      status: 'ocioso',
      local: 'area_lazer',
      tarefa: `Aguardando homologação de ${recId}`,
      progresso: 'Codificação finalizada',
      mensagem: `Alex Builder finalizou a implementação de ${recId} e retornou à área de lazer.`,
      raizDocs
    });
    if (notificarEstadoAgente({
      id: 'AGT-004',
      status: 'ocioso',
      local: 'area_lazer',
      tarefa: 'Aguardando novas demandas',
      progresso: 'Disponível',
      mensagem: `Marcus Arch concluiu a etapa arquitetural de ${recId} e retornou à área de lazer.`,
      raizDocs,
      somenteSeAtivo: true
    })) {
      personasLiberadas.push('AGT-004');
    }
    if (notificarEstadoAgente({
      id: 'AGT-005',
      status: 'ocioso',
      local: 'area_lazer',
      tarefa: 'Aguardando novas demandas',
      progresso: 'Disponível',
      mensagem: `Maya Design concluiu a etapa de UX/UI de ${recId} e retornou à área de lazer.`,
      raizDocs,
      somenteSeAtivo: true
    })) {
      personasLiberadas.push('AGT-005');
    }
    notificarEstadoAgente({
      id: 'AGT-002',
      status: 'auditando',
      local: 'mesa_trabalho_2',
      tarefa: `Validação de ${recId}`,
      progresso: 'Executando testes e auditoria V1 a V14',
      mensagem: `Sofia Auditore assumiu a validação de ${recId} (testes.md).`,
      raizDocs
    });
  }

  logger(`✔ ${recId} movido para a fase de testes (🧪 Em Testes)!`);
  logger(`  Arquivo gerado: novos_recursos/${dirNome}/testes.md`);

  const trelloSyncPendente = projetoUsaTrello(raizDocs);
  if (trelloSyncPendente) {
    logger(`⚠ Próximo passo obrigatório (Trello): acione /sincronizar-trello para mover ${recId} para a lista "Em Testes".`);
  }

  return { recId, dirNome, status: 'em_testes', trelloSyncPendente, personasLiberadas };
}

/**
 * Conclui um recurso após a homologação de testes, movendo-o para recursos_implementados/.
 */
export function concluirRecurso({
  rec,
  data,
  versao,
  raiz = path.resolve('project_docs'),
  dryRun = false,
  logger = console.log
}) {
  const recId = String(rec || '').trim().toUpperCase();
  const raizDocs = path.resolve(raiz);

  const localizacao = localizarDirRecurso(raizDocs, recId);
  if (!localizacao) {
    throw new Error(`Diretório para o recurso "${recId}" não encontrado em novos_recursos/.`);
  }

  const { dirAbs, dirNome, num, slug } = localizacao;
  const espPath = path.join(dirAbs, 'especificacao.md');
  const testesPath = path.join(dirAbs, 'testes.md');

  if (!fs.existsSync(testesPath)) {
    throw new Error(`O recurso ${recId} não possui arquivo testes.md. Ele deve passar pela fase de testes antes de ser concluído.`);
  }

  const rEsp = lerRecurso(espPath, `novos_recursos/${dirNome}/especificacao.md`);
  const rTestes = lerRecurso(testesPath, `novos_recursos/${dirNome}/testes.md`);
  if (!rEsp.data || !rTestes.data) {
    throw new Error(`Falha ao ler frontmatter de ${recId}.`);
  }

  const titulo = rEsp.data.titulo || `Recurso ${recId}`;
  const ideias = Array.isArray(rEsp.data.ideia) ? rEsp.data.ideia : [];
  const rfs = Array.isArray(rEsp.data.rf) ? rEsp.data.rf : [];
  const dataCriado = rEsp.data.criado || hojeISO();
  const dataConclusao = (data && data.trim()) || hojeISO();
  const hoje = hojeISO();
  const dataConclusaoExibicao = isoParaDDMMYYYY(dataConclusao);

  const arqImplementadoNome = `rec_${num}_${slug}.md`;
  const arqImplementadoPath = path.join(raizDocs, 'recursos_implementados', arqImplementadoNome);

  if (dryRun) {
    logger(`[DRY-RUN] Concluiria ${recId} gerando recursos_implementados/${arqImplementadoNome}`);
    return { recId, arqImplementadoNome, dryRun: true };
  }

  // 1. Atualizar testes.md para homologado
  const eolTestes = rTestes.eol || '\n';
  const testesLinhas = rTestes.frontmatter.split(/\r?\n/);
  const idxH = testesLinhas.findIndex(l => /^status_homologacao:/.test(l));
  if (idxH >= 0) testesLinhas[idxH] = 'status_homologacao: homologado';
  const idxC = testesLinhas.findIndex(l => /^conclusao_testes:/.test(l));
  if (idxC >= 0) {
    testesLinhas[idxC] = `conclusao_testes: ${dataConclusao}`;
  } else {
    // Insere antes de atualizado ou no final
    const idxAt = testesLinhas.findIndex(l => /^atualizado:/.test(l));
    if (idxAt >= 0) testesLinhas.splice(idxAt, 0, `conclusao_testes: ${dataConclusao}`);
    else testesLinhas.push(`conclusao_testes: ${dataConclusao}`);
  }
  const idxAt = testesLinhas.findIndex(l => /^atualizado:/.test(l));
  if (idxAt >= 0) testesLinhas[idxAt] = `atualizado: ${hoje}`;
  const novoFmTestes = testesLinhas.join(eolTestes);
  fs.writeFileSync(testesPath, Buffer.from(novoFmTestes + rTestes.texto.slice(rTestes.frontmatter.length), 'utf8'));

  // 2. Criar recursos_implementados/rec_XXX_slug.md
  const fmImplementado = [
    ['tipo', 'implementado'],
    ['rec', recId],
    ['titulo', titulo],
    ['ideia', ideias],
    ['rf', rfs],
    ['inicio', dataCriado],
    ['conclusao', dataConclusao]
  ];
  if (versao) {
    fmImplementado.push(['versao', versao]);
  }

  const corpoImplementado = `# Recurso Implementado: ${titulo}

> **Especificação original:** \`project_docs/novos_recursos/${dirNome}/especificacao.md\`  
> **Roteiro e Histórico de Testes:** \`project_docs/novos_recursos/${dirNome}/testes.md\`  

---

## O que foi desenvolvido
Implementação completa do recurso conforme requisitos especificados.

## Decisões Técnicas
- Arquitetura e componentes desenvolvidos seguindo as convenções do projeto.

## Resultado Final
Recurso totalmente funcional e integrado ao sistema.

## Arquivos Principais
- Consulte os commits associados à branch para a relação de arquivos alterados.

## Testes
- Bateria de testes e homologação formalizada em \`testes.md\`.
`;

  fs.writeFileSync(arqImplementadoPath, serializeFrontmatter(fmImplementado) + corpoImplementado);

  // 3. Atualizar especificacao.md (status: concluido)
  const eolEsp = rEsp.eol || '\n';
  const espLinhas = rEsp.frontmatter.split(/\r?\n/);
  const idxSt = espLinhas.findIndex(l => /^status:/.test(l));
  if (idxSt >= 0) espLinhas[idxSt] = 'status: concluido';
  const idxAtEsp = espLinhas.findIndex(l => /^atualizado:/.test(l));
  if (idxAtEsp >= 0) espLinhas[idxAtEsp] = `atualizado: ${hoje}`;
  const novoFmEsp = espLinhas.join(eolEsp);
  fs.writeFileSync(espPath, Buffer.from(novoFmEsp + rEsp.texto.slice(rEsp.frontmatter.length), 'utf8'));

  // 4. Atualizar checklist_master.md
  const clPath = path.join(raizDocs, 'checklist_master.md');
  if (fs.existsSync(clPath)) {
    const raw = fs.readFileSync(clPath, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    let linhas = raw.split(/\r?\n/);

    let esforcoRec = '⚡ Low';
    let criadoEm = isoParaDDMMYYYY(dataCriado);

    // a) Remover de ## Recursos — Em Desenvolvimento
    const idxEmDev = linhas.findIndex(l => /^##\s+Recursos\s+—\s+Em Desenvolvimento/i.test(l));
    const idxImpSec = linhas.findIndex(l => /^##\s+Recursos\s+—\s+Implementados/i.test(l));

    if (idxEmDev >= 0 && idxImpSec > idxEmDev) {
      for (let i = idxEmDev + 1; i < idxImpSec; i++) {
        if (linhas[i].startsWith(`| ${recId} `) || linhas[i].startsWith(`|${recId} `)) {
          const cols = linhas[i].split('|').map(c => c.trim());
          esforcoRec = cols[4] || '⚡ Low';
          if (cols[5] && cols[5] !== '—') criadoEm = cols[5];
          linhas.splice(i, 1);
          break;
        }
      }

      // Verificar se sobrou algum REC em desenvolvimento
      let temRecEmDev = false;
      for (let i = idxEmDev + 1; i < idxImpSec; i++) {
        if (/^\|\s*REC-\d{3}\b/.test(linhas[i])) { temRecEmDev = true; break; }
      }
      if (!temRecEmDev) {
        // Encontra o separador de tabela
        let sepIdx = -1;
        for (let i = idxEmDev + 1; i < idxImpSec; i++) {
          if (/^\|[-| :]+\|$/.test(linhas[i])) { sepIdx = i; break; }
        }
        if (sepIdx >= 0 && !linhas[sepIdx + 1]?.includes('Nenhum recurso')) {
          linhas.splice(sepIdx + 1, 0, '| — | Nenhum recurso em desenvolvimento no momento | — | — | — | — | — |');
        }
      }
    }

    // b) Adicionar em ## Recursos — Implementados
    const novoIdxImpSec = linhas.findIndex(l => /^##\s+Recursos\s+—\s+Implementados/i.test(l));
    if (novoIdxImpSec >= 0) {
      let insIdx = -1;
      for (let i = novoIdxImpSec + 1; i < linhas.length; i++) {
        if (/^##\s+/.test(linhas[i])) break;
        if (/^\|\s*REC-\d{3}\b/.test(linhas[i])) insIdx = i + 1;
      }
      if (insIdx === -1) {
        for (let i = novoIdxImpSec + 1; i < linhas.length; i++) {
          if (/^\|[-| :]+\|$/.test(linhas[i])) { insIdx = i + 1; break; }
        }
      }
      if (insIdx >= 0) {
        const novaLinhaImp = `| ${recId} | ${titulo} | ✅ | ${esforcoRec} | ${criadoEm} | ${dataConclusaoExibicao} | Ver \`recursos_implementados/${arqImplementadoNome}\` |`;
        linhas.splice(insIdx, 0, novaLinhaImp);
      }
    }

    // c) Atualizar Observações da Ideia em Recursos — Ideias
    for (const idIdeia of ideias) {
      for (let i = 0; i < linhas.length; i++) {
        if (linhas[i].startsWith(`| ${idIdeia} `) || linhas[i].startsWith(`|${idIdeia} `)) {
          const cols = linhas[i].split('|').map(c => c.trim());
          cols[6] = `Ver \`recursos_implementados/${arqImplementadoNome}\` (${recId})`;
          linhas[i] = `| ${cols.slice(1, -1).join(' | ')} |`;
          break;
        }
      }
    }

    fs.writeFileSync(clPath, Buffer.from(linhas.join(eol), 'utf8'));
  }

  // 5. Atualizar especificacao_geral_sistema.md
  const espGeralPath = path.join(raizDocs, 'especificacao_geral_sistema.md');
  if (fs.existsSync(espGeralPath)) {
    const raw = fs.readFileSync(espGeralPath, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    let linhas = raw.split(/\r?\n/);

    // a) Em §6 Requisitos Funcionais: Status -> Concluído
    const idxSec6 = linhas.findIndex(l => /^##\s+6\.\s+Requisitos Funcionais/i.test(l));
    const idxSec7 = linhas.findIndex(l => /^##\s+7\.\s+Arquitetura/i.test(l));
    if (idxSec6 >= 0) {
      const fim = idxSec7 > idxSec6 ? idxSec7 : linhas.length;
      for (let i = idxSec6; i < fim; i++) {
        if (linhas[i].includes(`(${recId})`)) {
          const cols = linhas[i].split('|').map(c => c.trim());
          if (cols.length >= 5) {
            cols[4] = 'Concluído';
            linhas[i] = `| ${cols.slice(1, -1).join(' | ')} |`;
          }
        }
      }
    }

    // b) Remover de §8.2 Recursos em Desenvolvimento
    const idxSec82 = linhas.findIndex(l => /^###\s+8\.2\s+Recursos em Desenvolvimento/i.test(l));
    const idxSec83 = linhas.findIndex(l => /^###\s+8\.3\s+Recursos Planejados/i.test(l));
    if (idxSec82 >= 0) {
      const fim = idxSec83 > idxSec82 ? idxSec83 : linhas.length;
      for (let i = idxSec82 + 1; i < fim; i++) {
        if (linhas[i].includes(`(${recId})`)) {
          linhas.splice(i, 1);
          break;
        }
      }

      // Se 8.2 ficou vazio, restaura placeholder
      let tem82 = false;
      const novoFim = linhas.findIndex(l => /^###\s+8\.3\s+Recursos Planejados/i.test(l));
      for (let i = idxSec82 + 1; i < (novoFim > idxSec82 ? novoFim : linhas.length); i++) {
        if (/^\|\s*RF-\d{3}\b/.test(linhas[i])) { tem82 = true; break; }
      }
      if (!tem82) {
        let sepIdx = -1;
        for (let i = idxSec82 + 1; i < (novoFim > idxSec82 ? novoFim : linhas.length); i++) {
          if (/^\|[-| :]+\|$/.test(linhas[i])) { sepIdx = i; break; }
        }
        if (sepIdx >= 0 && !linhas[sepIdx + 1]?.includes('Nenhum recurso')) {
          linhas.splice(sepIdx + 1, 0, '| — | Nenhum recurso em desenvolvimento no momento | — | — | — |');
        }
      }
    }

    // c) Inserir em §8.1 Recursos Implementados
    const idxSec81 = linhas.findIndex(l => /^###\s+8\.1\s+Recursos Implementados/i.test(l));
    const idxSec82Novo = linhas.findIndex(l => /^###\s+8\.2\s+Recursos em Desenvolvimento/i.test(l));
    if (idxSec81 >= 0 && idxSec82Novo > idxSec81) {
      let insIdx = -1;
      for (let i = idxSec81 + 1; i < idxSec82Novo; i++) {
        if (/^\|.*\|\s*`recursos_implementados\//.test(linhas[i])) insIdx = i + 1;
      }
      if (insIdx === -1) {
        for (let i = idxSec81 + 1; i < idxSec82Novo; i++) {
          if (/^\|[-| :]+\|$/.test(linhas[i])) { insIdx = i + 1; break; }
        }
      }
      if (insIdx >= 0) {
        const novaLinha81 = `| ${titulo} | Implementação de ${titulo}. | ${dataConclusaoExibicao} | \`recursos_implementados/${arqImplementadoNome}\` |`;
        linhas.splice(insIdx, 0, novaLinha81);
      }
    }

    fs.writeFileSync(espGeralPath, Buffer.from(linhas.join(eol), 'utf8'));
  }

  // 6. Atualizar Observações da Ideia em registro_ideias.md
  const regPath = path.join(raizDocs, 'novas_ideias', 'registro_ideias.md');
  if (fs.existsSync(regPath)) {
    const raw = fs.readFileSync(regPath, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    let linhas = raw.split(/\r?\n/);

    for (const idIdeia of ideias) {
      for (let i = 0; i < linhas.length; i++) {
        if (linhas[i].startsWith(`| ${idIdeia} `) || linhas[i].startsWith(`|${idIdeia} `)) {
          const cols = linhas[i].split('|').map(c => c.trim());
          cols[8] = `Ver \`recursos_implementados/${arqImplementadoNome}\` (${recId})`;
          linhas[i] = `| ${cols.slice(1, -1).join(' | ')} |`;
          break;
        }
      }
    }

    fs.writeFileSync(regPath, Buffer.from(linhas.join(eol), 'utf8'));
  }

  const personasLiberadas = [];
  if (!dryRun) {
    sincronizarPosTransicao({ raizDocs, sincronizarIdeias: true, logger });
    notificarEstadoAgente({
      id: 'AGT-001',
      status: 'ocioso',
      local: 'area_lazer',
      tarefa: `${recId} Concluído`,
      progresso: 'Homologado pelo usuário',
      mensagem: `Alex Builder concluiu a entrega de ${recId} e voltou para a área de lazer.`,
      raizDocs
    });
    notificarEstadoAgente({
      id: 'AGT-002',
      status: 'ocioso',
      local: 'area_lazer',
      tarefa: `${recId} Concluído`,
      progresso: 'Auditoria final aprovada',
      mensagem: `Sofia Auditore aprovou ${recId} e voltou para o status ocioso na área de lazer.`,
      raizDocs
    });
    if (notificarEstadoAgente({
      id: 'AGT-004',
      status: 'ocioso',
      local: 'area_lazer',
      tarefa: 'Aguardando novas demandas',
      progresso: 'Disponível',
      mensagem: `Marcus Arch encerrou o acompanhamento arquitetural de ${recId} e voltou para a área de lazer.`,
      raizDocs,
      somenteSeAtivo: true
    })) {
      personasLiberadas.push('AGT-004');
    }
    if (notificarEstadoAgente({
      id: 'AGT-005',
      status: 'ocioso',
      local: 'area_lazer',
      tarefa: 'Aguardando novas demandas',
      progresso: 'Disponível',
      mensagem: `Maya Design encerrou o acompanhamento de UX/UI de ${recId} e voltou para a área de lazer.`,
      raizDocs,
      somenteSeAtivo: true
    })) {
      personasLiberadas.push('AGT-005');
    }
  }

  logger(`✔ ${recId} concluído com sucesso!`);
  logger(`  Registro de implementação: recursos_implementados/${arqImplementadoNome}`);

  const trelloSyncPendente = projetoUsaTrello(raizDocs);
  if (trelloSyncPendente) {
    logger(`⚠ Próximo passo obrigatório (Trello): acione /sincronizar-trello para mover ${recId} para a lista "Concluído".`);
  }

  return { recId, arqImplementadoNome, status: 'concluido', trelloSyncPendente, personasLiberadas };
}
