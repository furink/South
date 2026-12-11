/**
 * scripts/lib/estrategia_classificador.mjs
 *
 * Classificador Determinístico de Estratégia de Execução (Onda 6 — Nível 0, Zero Tokens).
 * Decide entre:
 *   - 'sessao_unica'      (⚡ Sessão Única — Nível 1)
 *   - 'ralph_loop'        (🔁 Ralph Loop Sequencial — npm run nexus:ralph)
 *   - 'multi_agente'      (🐝 Multi-Agente Paralelo — /teamwork / swarm / Agent Teams / Background Agents)
 *   - 'alinhamento_previo'(🧭 Alinhamento Prévio — /grill-me ou entrevista de múltipla escolha)
 *
 * Zero dependências externas (apenas fs, path, esforco_classificador e stack_adapters).
 */
import fs from 'fs';
import path from 'path';
import { classificarEsforco } from './esforco_classificador.mjs';
import { resolverWriteScope } from './stack_adapters.mjs';

export const MODOS_ESTRATEGIA = ['sessao_unica', 'ralph_loop', 'multi_agente', 'alinhamento_previo'];
export const PLATAFORMAS_SUPORTADAS = ['antigravity', 'claude', 'cursor'];

const PREFIXOS_CAMINHO_CONHECIDOS = [
  'src/', 'scripts/', 'tests/', 'bin/', 'extensions/', 'project_docs/',
  '.agents/', '.claude/', '.cursor/', 'docs/', 'lib/', 'app/', 'packages/',
];

const EXTENSOES_ARQUIVO_VALIDAS = new Set([
  'mjs', 'cjs', 'js', 'ts', 'tsx', 'jsx', 'json', 'md', 'yaml', 'yml',
  'toml', 'css', 'scss', 'html', 'py', 'go', 'rs', 'cs', 'csproj', 'sln',
  'sh', 'ps1', 'sql', 'txt', 'vsix', 'mdc', 'jsonl',
]);

function pareceCaminhoProjeto(tokenBruto) {
  const bruto = String(tokenBruto || '').trim();
  if (!bruto || bruto.startsWith('/') || bruto.includes('+') || bruto.includes(' ') || bruto.includes('..')) {
    return false;
  }
  if (/^\d+\/\d+$/.test(bruto)) return false;
  const norm = normalizarCaminhoAlvo(bruto);
  if (!norm) return false;
  if (PREFIXOS_CAMINHO_CONHECIDOS.some((p) => norm.startsWith(p))) return true;
  const extMatch = norm.match(/\.([a-z0-9]{1,8})$/i);
  if (extMatch && EXTENSOES_ARQUIVO_VALIDAS.has(extMatch[1].toLowerCase())) {
    // Evita nomes de tecnologias com barra (ex: "Web/Node.js") quando não têm diretório minúsculo/ponto
    if (norm.includes('/') && /^[A-Z]/.test(norm)) return false;
    return true;
  }
  if (norm.endsWith('/') && /^[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)*\/$/.test(norm)) {
    return true;
  }
  return false;
}

const RE_DEPENDENCIA = /\b(depende\s+de|dependência\s+de|após\s+(?:a\s+)?(?:fatia|etapa|item|tarefa|conclusão)|depois\s+de|bloqueado\s+por|sequencial(?:mente)?|em\s+sequência)\b|(?:\b[A-Z0-9_-]{2,12}\s*(?:→|->)\s*[A-Z0-9_-]{2,12}\b)/i;
const RE_REVISAO_CRUZADA = /\b(autor\s*(?:≠|!=|<>)\s*revisor|revis[aã]o\s+cruzada|revisor\s+independente|pr\s+clash|duelo)\b/i;
const RE_AMBIGUIDADE = /\b(tbd|em\s+aberto|a\s+definir|definir\s+com\s+(?:o\s+)?usu[aá]rio|amb[ií]gu[oa]|requer\s+alinhamento|alinhamento\s+pr[eé]vio|lacuna\s+de\s+requisitos|decis[aã]o\s+pendente|decis[oõ]es\s+em\s+aberto|indefinid[oa])\b|\?{2,}/i;
const RE_ALTO_ACOPLAMENTO = /\b(acoplamento|alto\s+acoplamento|mesmo\s+contrato|mesmos?\s+arquivos?|at[oô]mic[oa]|indivis[ií]vel)\b/i;
const RE_CRITERIO_TEXTO = /\b(crit[eé]rios?(?:\s+de\s+aceite|\s+de\s+sucesso)?|entreg[aá]ve(?:l|is)|validar?\s+com|deve\s+(?:retornar|exibir|gerar|executar|bloquear|passar|validar)|testes?\s+unit[aá]rios?|npm\s+run\s+|pytest|cargo\s+test|go\s+test|dotnet\s+test)\b/i;

export function normalizarCaminhoAlvo(raw) {
  if (typeof raw !== 'string') return null;
  let limpo = raw.trim().replace(/^["'`(<[]+|[>"'`)\],;:.]+$/g, '').replace(/\\/g, '/').replace(/^\.\//, '');
  if (!limpo || limpo.includes('://') || limpo.includes('*') || limpo.includes('{') || limpo.includes('<')) return null;
  if (limpo.length > 180) return null;
  // Remove âncoras #L10
  limpo = limpo.replace(/#L?\d+(?:-L?\d+)?$/i, '');
  if (!limpo) return null;
  return limpo;
}

/**
 * Extrai caminhos de arquivos e diretórios mencionados em texto livre ou Markdown.
 */
export function extrairCaminhosTexto(texto = '') {
  const src = String(texto || '');
  if (!src.trim()) return [];
  const encontrados = new Set();

  // 1. Caminhos em backticks
  for (const m of src.matchAll(/`([^`\r\n]{2,160})`/g)) {
    const token = m[1].trim();
    if (!pareceCaminhoProjeto(token)) continue;
    const norm = normalizarCaminhoAlvo(token);
    if (norm && !norm.startsWith('--')) encontrados.add(norm);
  }

  // 2. Caminhos explícitos com barra no texto corrido
  const reBarra = /(?:^|[\s(,;])((?:\.?[a-zA-Z0-9_-]+\/)+(?:[a-zA-Z0-9_.-]+\/?)?)/g;
  for (const m of src.matchAll(reBarra)) {
    const raw = m[1];
    if (!pareceCaminhoProjeto(raw)) continue;
    const norm = normalizarCaminhoAlvo(raw);
    if (norm && !norm.startsWith('http')) {
      encontrados.add(norm);
    }
  }

  return [...encontrados].sort();
}

function tipoAlvo(caminho) {
  if (!caminho) return 'desconhecido';
  if (caminho.endsWith('/')) return 'diretorio';
  const base = path.posix.basename(caminho);
  return base.includes('.') ? 'arquivo' : 'diretorio';
}

function prefixoDir(caminho) {
  const norm = normalizarCaminhoAlvo(caminho);
  if (!norm) return null;
  if (tipoAlvo(norm) === 'diretorio') {
    return norm.endsWith('/') ? norm : `${norm}/`;
  }
  return norm;
}

/**
 * Verifica se dois caminhos (arquivo ou diretório) possuem sobreposição de escrita.
 */
export function caminhosColidem(alvoA, alvoB) {
  const a = prefixoDir(alvoA);
  const b = prefixoDir(alvoB);
  if (!a || !b) return false;
  if (a === b) return true;
  const aDir = a.endsWith('/');
  const bDir = b.endsWith('/');
  if (aDir && b.startsWith(a)) return true;
  if (bDir && a.startsWith(b)) return true;
  return false;
}

/**
 * Detecta conflitos de write-set entre fatias independentes.
 */
export function detectarConflitosWriteSet(fatias = []) {
  const conflitosMap = new Map();
  for (let i = 0; i < fatias.length; i++) {
    const fA = fatias[i];
    const wsA = fA.writeSet || [];
    for (let j = i + 1; j < fatias.length; j++) {
      const fB = fatias[j];
      const wsB = fB.writeSet || [];
      for (const a of wsA) {
        for (const b of wsB) {
          if (caminhosColidem(a, b)) {
            const alvo = a.length <= b.length ? a : b;
            const chave = `${alvo}::${[fA.id, fB.id].sort().join(',')}`;
            if (!conflitosMap.has(chave)) {
              conflitosMap.set(chave, {
                alvo,
                fatias: [fA.id, fB.id],
                tipo: tipoAlvo(alvo),
              });
            }
          }
        }
      }
    }
  }
  return [...conflitosMap.values()];
}

/**
 * Valida os caminhos das fatias contra o writeScope configurado em .agents/nexus.config.json.
 */
export function validarWriteScopeFatias(fatias = [], config = {}) {
  const escopoConfig = resolverWriteScope(config);
  const foraEscopo = [];
  for (const fatia of fatias) {
    for (const alvo of fatia.writeSet || []) {
      const norm = normalizarCaminhoAlvo(alvo);
      if (!norm) continue;
      // Regra espelhada de blast_radius.mjs: caminhos com '/' precisam iniciar com um prefixo permitido
      if (norm.includes('/') && !escopoConfig.some((prefix) => norm.startsWith(prefix))) {
        foraEscopo.push({ fatia: fatia.id, caminho: norm });
      }
    }
  }
  return { escopoConfig, foraEscopo };
}

function extrairCriteriosMarkdown(texto = '') {
  const criterios = [];
  for (const linha of String(texto || '').split(/\r?\n/)) {
    const trim = linha.trim();
    if (/^[-*]\s+(?:\[[ xX]\]\s+)?/.test(trim)) {
      const limpo = trim.replace(/^[-*]\s+(?:\[[ xX]\]\s+)?/, '').trim();
      if (limpo.length >= 6) criterios.push(limpo);
    }
  }
  return criterios;
}

/**
 * Faz parsing estruturado de um plano técnico em Markdown para lista normalizada de fatias.
 */
export function parsePlanoMarkdown(markdown = '', nomeArquivo = 'plano.md') {
  const texto = String(markdown || '').replace(/\r\n/g, '\n');
  const linhas = texto.split('\n');
  const tituloDoc = (linhas.find((l) => /^#\s+/.test(l)) || '').replace(/^#\s+/, '').trim() || nomeArquivo;

  const blocos = [];
  let atual = null;

  // Detecta se há cabeçalhos nível 3/4 acionáveis ou bullets de fase/checklist
  const temSubcabecalhos = linhas.some((l) => /^#{3,4}\s+/.test(l));

  if (temSubcabecalhos) {
    for (const l of linhas) {
      const m = l.match(/^(#{3,4})\s+(.+)$/);
      if (m) {
        if (atual) blocos.push(atual);
        atual = { titulo: m[2].trim(), linhas: [] };
      } else if (atual) {
        if (/^##\s+/.test(l)) {
          blocos.push(atual);
          atual = null;
        } else {
          atual.linhas.push(l);
        }
      }
    }
    if (atual) blocos.push(atual);
  }

  // Fallback para bullets de checklist/fase se não houve subcabeçalhos com conteúdo
  if (blocos.length === 0) {
    for (const l of linhas) {
      const m = l.match(/^\s*[-*]\s+\[[ xX]\]\s+(.+)$/);
      if (m) {
        blocos.push({ titulo: m[1].trim(), linhas: [m[1].trim()] });
      }
    }
  }

  // Fallback para plano corrido único
  if (blocos.length === 0 && texto.trim()) {
    blocos.push({ titulo: tituloDoc, linhas });
  }

  const fatias = blocos.map((b, idx) => {
    const corpo = b.linhas.join('\n').trim();
    const textoBloco = `${b.titulo}\n${corpo}`.trim();
    const criterios = extrairCriteriosMarkdown(corpo);
    const writeSet = extrairCaminhosTexto(textoBloco);
    return {
      id: `F${idx + 1}`,
      titulo: b.titulo,
      texto: textoBloco,
      criterios_aceite: criterios,
      writeSet,
      depende_de: RE_DEPENDENCIA.test(textoBloco) ? ['anterior'] : [],
      requer_humano: false,
      revisao_cruzada: RE_REVISAO_CRUZADA.test(textoBloco),
      ambiguidade_explicita: RE_AMBIGUIDADE.test(textoBloco),
    };
  });

  return {
    origem: 'plano_markdown',
    titulo: tituloDoc,
    textoGlobal: texto,
    fatias,
  };
}

/**
 * Converte estrutura de `.agents/inbox.json` (ou array de itens) para entrada normalizada.
 */
export function parseInboxJson(payload) {
  const bruto = Array.isArray(payload) ? payload : (Array.isArray(payload?.itens) ? payload.itens : []);
  const ativos = bruto.filter((it) => !it?.status || ['pendente', 'em_execucao', 'aguardando_humano'].includes(it.status));
  const lista = ativos.length > 0 ? ativos : bruto;

  const fatias = lista.map((it, idx) => {
    const texto = String(it?.texto || it?.titulo || '').trim();
    const explicitos = [
      ...(Array.isArray(it?.writeSet) ? it.writeSet : []),
      ...(Array.isArray(it?.arquivos) ? it.arquivos : []),
      ...(Array.isArray(it?.writeScope) ? it.writeScope : []),
    ].map(normalizarCaminhoAlvo).filter(Boolean);
    const inferidos = extrairCaminhosTexto(texto);
    const writeSet = [...new Set([...explicitos, ...inferidos])];
    const criterios = Array.isArray(it?.criterios_aceite)
      ? it.criterios_aceite.filter((c) => typeof c === 'string' && c.trim().length > 0)
      : (typeof it?.criterios_aceite === 'string' && it.criterios_aceite.trim() ? [it.criterios_aceite.trim()] : []);
    const deps = Array.isArray(it?.depende_de)
      ? it.depende_de.filter(Boolean)
      : (it?.depende_de ? [String(it.depende_de)] : (RE_DEPENDENCIA.test(texto) ? ['anterior'] : []));

    return {
      id: String(it?.id || `INB-${String(idx + 1).padStart(3, '0')}`),
      titulo: it?.titulo || texto.slice(0, 80),
      texto,
      criterios_aceite: criterios,
      writeSet,
      depende_de: deps,
      requer_humano: Boolean(it?.requer_humano || it?.status === 'aguardando_humano'),
      revisao_cruzada: Boolean(it?.revisao_cruzada) || RE_REVISAO_CRUZADA.test(texto),
      tier: it?.tier || null,
      esforco: it?.esforco || null,
      ambiguidade_explicita: Boolean(it?.requer_alinhamento) || RE_AMBIGUIDADE.test(texto),
    };
  });

  return {
    origem: 'inbox_json',
    titulo: 'Fila da Inbox',
    textoGlobal: fatias.map((f) => `${f.id}: ${f.texto}`).join('\n'),
    fatias,
  };
}

function normalizarEntradaGenerica(entrada) {
  if (!entrada) {
    return { origem: 'vazia', titulo: '', textoGlobal: '', fatias: [] };
  }
  if (typeof entrada === 'string') {
    const texto = entrada.trim();
    const writeSet = extrairCaminhosTexto(texto);
    const criterios = extrairCriteriosMarkdown(texto);
    if (criterios.length === 0 && RE_CRITERIO_TEXTO.test(texto)) {
      criterios.push(texto);
    }
    const fatiaUnica = texto
      ? [{
        id: 'F1',
        titulo: texto.split('\n')[0].slice(0, 80),
        texto,
        criterios_aceite: criterios,
        writeSet,
        depende_de: [],
        requer_humano: false,
        revisao_cruzada: RE_REVISAO_CRUZADA.test(texto),
        ambiguidade_explicita: RE_AMBIGUIDADE.test(texto),
      }]
      : [];
    return { origem: 'texto', titulo: fatiaUnica[0]?.titulo || '', textoGlobal: texto, fatias: fatiaUnica };
  }

  if (Array.isArray(entrada) || Array.isArray(entrada?.itens)) {
    return parseInboxJson(entrada);
  }

  if (Array.isArray(entrada?.fatias)) {
    const fatias = entrada.fatias.map((f, idx) => {
      const texto = String(f?.texto || f?.descricao || f?.titulo || '').trim();
      const explicitos = [
        ...(Array.isArray(f?.writeSet) ? f.writeSet : []),
        ...(Array.isArray(f?.arquivos) ? f.arquivos : []),
        ...(Array.isArray(f?.writeScope) ? f.writeScope : []),
      ].map(normalizarCaminhoAlvo).filter(Boolean);
      const writeSet = [...new Set([...explicitos, ...extrairCaminhosTexto(texto)])];
      const criterios = Array.isArray(f?.criterios_aceite)
        ? f.criterios_aceite.filter((c) => typeof c === 'string' && c.trim())
        : (typeof f?.criterios_aceite === 'string' && f.criterios_aceite.trim() ? [f.criterios_aceite.trim()] : []);
      const deps = Array.isArray(f?.depende_de)
        ? f.depende_de.filter(Boolean)
        : (f?.depende_de ? [String(f.depende_de)] : (RE_DEPENDENCIA.test(texto) ? ['anterior'] : []));

      return {
        id: String(f?.id || `F${idx + 1}`),
        titulo: f?.titulo || texto.slice(0, 80),
        texto,
        criterios_aceite: criterios,
        writeSet,
        depende_de: deps,
        requer_humano: Boolean(f?.requer_humano),
        revisao_cruzada: Boolean(f?.revisao_cruzada || entrada?.revisao_cruzada) || RE_REVISAO_CRUZADA.test(texto),
        tier: f?.tier || null,
        esforco: f?.esforco || null,
        ambiguidade_explicita: Boolean(f?.requer_alinhamento || entrada?.requer_alinhamento) || RE_AMBIGUIDADE.test(texto),
      };
    });
    return {
      origem: 'json_fatias',
      titulo: entrada.titulo || 'Demanda Estruturada',
      textoGlobal: entrada.texto || fatias.map((f) => `${f.id}: ${f.texto}`).join('\n'),
      fatias,
      revisao_cruzada: Boolean(entrada.revisao_cruzada),
      requer_alinhamento: Boolean(entrada.requer_alinhamento),
      criterios_aceite: entrada.criterios_aceite,
    };
  }

  // Objeto genérico com texto/titulo/descricao
  const texto = String(entrada.texto || entrada.descricao || entrada.titulo || '').trim();
  const res = normalizarEntradaGenerica(texto);
  if (Array.isArray(entrada.criterios_aceite) && res.fatias[0]) {
    res.fatias[0].criterios_aceite = entrada.criterios_aceite.filter(Boolean);
  }
  if (Array.isArray(entrada.arquivos) && res.fatias[0]) {
    res.fatias[0].writeSet = [...new Set([...res.fatias[0].writeSet, ...entrada.arquivos.map(normalizarCaminhoAlvo).filter(Boolean)])];
  }
  if (entrada.requer_alinhamento && res.fatias[0]) res.fatias[0].ambiguidade_explicita = true;
  if (entrada.revisao_cruzada && res.fatias[0]) res.fatias[0].revisao_cruzada = true;
  return res;
}

export function resolverComandoPorModo(modo, plataforma = 'antigravity') {
  const plat = PLATAFORMAS_SUPORTADAS.includes(plataforma) ? plataforma : 'antigravity';
  const mapaMulti = {
    antigravity: '/teamwork (ou swarm)',
    claude: 'Agent Teams / subagents (Claude Code)',
    cursor: 'Background Agents (Cursor)',
  };
  const mapaAlinhamento = {
    antigravity: '/grill-me',
    claude: 'Entrevista de múltipla escolha (alinhamento prévio)',
    cursor: 'Entrevista de múltipla escolha (alinhamento prévio)',
  };

  if (modo === 'multi_agente') return { comando: mapaMulti[plat], mapaMulti, mapaAlinhamento };
  if (modo === 'ralph_loop') return { comando: 'npm run nexus:ralph', mapaMulti, mapaAlinhamento };
  if (modo === 'alinhamento_previo') return { comando: mapaAlinhamento[plat], mapaMulti, mapaAlinhamento };
  return { comando: 'Execução direta em sessão única (Nível 1)', mapaMulti, mapaAlinhamento };
}

function construirComparativo({ totalFatias, conflitos, dependencias, esforcoGlobal }) {
  return {
    sessao_unica: {
      custo_tokens: totalFatias <= 1 ? 'Baixo' : 'Alto (risco de saturação de contexto)',
      risco_conflito: 'Zero (execução linear)',
      tempo_estimado: totalFatias <= 1 ? 'Curto (1 turno)' : 'Médio/Longo (sessão extensa)',
    },
    ralph_loop: {
      custo_tokens: 'Otimizado (5%–25% contexto fresco por fatia)',
      risco_conflito: 'Zero (sequencial com Safe-Point + Write Jail)',
      tempo_estimado: `${Math.max(1, totalFatias)} ciclo(s) sequencial(is)`,
    },
    multi_agente: {
      custo_tokens: esforcoGlobal.esforcoTexto === 'High' && conflitos.length === 0 && dependencias === 0
        ? 'Moderado/Alto (justificado pelo paralelismo 🧠 High)'
        : 'Alto (overhead de coordenação entre agentes)',
      risco_conflito: conflitos.length > 0 ? `Alto (${conflitos.length} sobreposição(ões) de write-set)` : 'Baixo (write-sets disjuntos)',
      tempo_estimado: dependencias > 0 ? 'Limitado por dependências sequenciais' : 'Reduzido (paralelo)',
    },
  };
}

/**
 * Classifica deterministicamente a melhor estratégia de execução para um plano, inbox ou demanda.
 *
 * @param {object|string} entrada
 * @param {object} [opcoes]
 * @param {string} [opcoes.plataforma='antigravity']
 * @param {object} [opcoes.config={}]
 * @returns {{
 *   modo: 'sessao_unica' | 'ralph_loop' | 'multi_agente' | 'alinhamento_previo',
 *   confianca: number,
 *   motivos: string[],
 *   conflitos_write_set: Array<{alvo: string, fatias: string[], tipo: string}>,
 *   comando_sugerido: string,
 *   detalhes: object
 * }}
 */
export function analisarEstrategia(entrada, { plataforma = 'antigravity', config = {} } = {}) {
  const plat = PLATAFORMAS_SUPORTADAS.includes(String(plataforma || '').toLowerCase())
    ? String(plataforma).toLowerCase()
    : 'antigravity';

  const norm = normalizarEntradaGenerica(entrada);
  const fatias = norm.fatias || [];
  const totalFatias = fatias.length;

  const esforcoGlobal = classificarEsforco({
    titulo: norm.titulo,
    descricao: norm.textoGlobal,
    criterios: fatias.flatMap((f) => f.criterios_aceite || []).join('\n'),
  });

  const fatiasAvaliadas = fatias.map((f) => {
    const esf = f.esforco
      ? { esforcoTexto: /high|🧠/i.test(f.esforco) ? 'High' : 'Low', nivel: /high|🧠/i.test(f.esforco) ? '🧠 High' : '⚡ Low' }
      : classificarEsforco({ titulo: f.titulo, descricao: f.texto, criterios: (f.criterios_aceite || []).join('\n') });
    return { ...f, esforcoCalculado: esf };
  });

  const conflitosWriteSet = detectarConflitosWriteSet(fatiasAvaliadas);
  const { foraEscopo } = validarWriteScopeFatias(fatiasAvaliadas, config);
  const arquivosIdentificados = [...new Set(fatiasAvaliadas.flatMap((f) => f.writeSet || []))];
  const dependenciasSequenciais = fatiasAvaliadas.filter((f) => (f.depende_de || []).length > 0).length;
  const temRevisaoCruzada = Boolean(norm.revisao_cruzada) || fatiasAvaliadas.some((f) => f.revisao_cruzada);
  const temFatiaHigh = esforcoGlobal.esforcoTexto === 'High'
    || fatiasAvaliadas.some((f) => f.esforcoCalculado.esforcoTexto === 'High' || f.tier === 'deep');
  const todasFatiasTemWriteSet = totalFatias > 0 && fatiasAvaliadas.every((f) => (f.writeSet || []).length > 0);
  const altoAcoplamento = RE_ALTO_ACOPLAMENTO.test(norm.textoGlobal);

  // Verificação de ambiguidade e ausência de critérios de aceite
  const ambiguidades = [];
  if (totalFatias === 0 || !norm.textoGlobal.trim()) {
    ambiguidades.push('Escopo vazio ou sem descrição executável.');
  }
  if (norm.requer_alinhamento || RE_AMBIGUIDADE.test(norm.textoGlobal)) {
    ambiguidades.push('Há decisões de escopo/UX/arquitetura marcadas como em aberto ou ambíguas.');
  }
  for (const f of fatiasAvaliadas) {
    if (f.ambiguidade_explicita && !ambiguidades.some((a) => a.includes(f.id))) {
      ambiguidades.push(`Fatia ${f.id} contém termos de ambiguidade ou decisão em aberto.`);
    }
    const palavras = f.texto.split(/\s+/).filter(Boolean).length;
    const semCriterios = (f.criterios_aceite || []).length === 0 && !RE_CRITERIO_TEXTO.test(f.texto);
    if (norm.origem === 'inbox_json' || norm.origem === 'json_fatias') {
      if ((f.criterios_aceite || []).length === 0) {
        ambiguidades.push(`Fatia ${f.id} não possui critérios de aceite definidos.`);
      }
    } else if (norm.origem === 'texto' && semCriterios && f.writeSet.length === 0 && palavras < 8) {
      ambiguidades.push(`Demanda muito curta/genérica ("${f.titulo}") sem arquivos-alvo nem critérios de aceite.`);
    }
  }

  const motivos = [];
  let modo = 'sessao_unica';
  let confianca = 0.85;

  if (ambiguidades.length > 0) {
    modo = 'alinhamento_previo';
    confianca = 0.92;
    motivos.push(...ambiguidades);
  } else if (
    totalFatias >= 2
    && conflitosWriteSet.length === 0
    && dependenciasSequenciais === 0
    && todasFatiasTemWriteSet
    && (temFatiaHigh || temRevisaoCruzada)
  ) {
    modo = 'multi_agente';
    confianca = 0.9;
    motivos.push(`${totalFatias} fatias independentes sem sobreposição de escrita (write-set overlap = 0).`);
    if (temFatiaHigh) motivos.push(`Complexidade ${esforcoGlobal.nivel} justifica paralelismo com isolamento por escopo.`);
    if (temRevisaoCruzada) motivos.push('Revisão cruzada (Autor ≠ Revisor) detectada no escopo.');
  } else if (totalFatias >= 2) {
    modo = 'ralph_loop';
    confianca = conflitosWriteSet.length > 0 || dependenciasSequenciais > 0 ? 0.91 : 0.84;
    if (conflitosWriteSet.length > 0) {
      motivos.push(`Detectada sobreposição de escrita em ${conflitosWriteSet.length} alvo(s): execução sequencial evita conflitos.`);
    }
    if (dependenciasSequenciais > 0) {
      motivos.push(`Há ${dependenciasSequenciais} fatia(s) com dependência sequencial entre etapas.`);
    }
    if (!todasFatiasTemWriteSet) {
      motivos.push('Nem todas as fatias possuem write-set explícito/disjunto; execução sequencial com contexto fresco (5%–25%) é mais segura.');
    }
    if (!temFatiaHigh && !temRevisaoCruzada && conflitosWriteSet.length === 0 && dependenciasSequenciais === 0) {
      motivos.push('Múltiplas fatias de esforço ⚡ Low: Ralph Loop entrega melhor ROI de tokens com contexto limpo por iteração.');
    }
  } else {
    modo = 'sessao_unica';
    confianca = arquivosIdentificados.length <= 3 ? 0.9 : 0.78;
    if (totalFatias === 1) {
      motivos.push('Escopo composto por 1 fatia isolada.');
    }
    if (arquivosIdentificados.length <= 3) {
      motivos.push(`Baixo volume de arquivos (${arquivosIdentificados.length} identificado(s) ≤ 3).`);
    }
    if (altoAcoplamento) {
      motivos.push('Alto acoplamento indicado: melhor resolvido em sessão única contínua (Nível 1).');
    }
  }

  if (foraEscopo.length > 0) {
    motivos.push(`Aviso de Write Jail: ${foraEscopo.length} caminho(s) fora do writeScope padrão do nexus.config.json.`);
  }

  const { comando, mapaMulti, mapaAlinhamento } = resolverComandoPorModo(modo, plat);

  return {
    modo,
    confianca: Number(confianca.toFixed(2)),
    motivos,
    conflitos_write_set: conflitosWriteSet,
    comando_sugerido: comando,
    detalhes: {
      origem: norm.origem,
      plataforma: plat,
      esforco_global: esforcoGlobal.nivel,
      total_fatias: totalFatias,
      arquivos_identificados: arquivosIdentificados,
      write_set_overlap: conflitosWriteSet.length,
      dependencias_sequenciais: dependenciasSequenciais,
      revisao_cruzada: temRevisaoCruzada,
      ambiguidades,
      fora_write_scope: foraEscopo,
      comandos_por_plataforma: {
        antigravity: modo === 'multi_agente' ? mapaMulti.antigravity : (modo === 'alinhamento_previo' ? mapaAlinhamento.antigravity : comando),
        claude: modo === 'multi_agente' ? mapaMulti.claude : (modo === 'alinhamento_previo' ? mapaAlinhamento.claude : comando),
        cursor: modo === 'multi_agente' ? mapaMulti.cursor : (modo === 'alinhamento_previo' ? mapaAlinhamento.cursor : comando),
      },
      comparativo: construirComparativo({
        totalFatias,
        conflitos: conflitosWriteSet,
        dependencias: dependenciasSequenciais,
        esforcoGlobal,
      }),
    },
  };
}

/**
 * Lê arquivo de plano ou inbox e executa a análise de estratégia.
 */
export function analisarEstrategiaArquivo({ planoPath = null, inboxPath = null, texto = null, jsonEntrada = null, plataforma = 'antigravity', rootDir = process.cwd(), config = null } = {}) {
  const cfg = config || (() => {
    try {
      const f = path.join(rootDir, '.agents/nexus.config.json');
      return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
    } catch {
      return {};
    }
  })();

  if (planoPath) {
    const abs = path.resolve(rootDir, planoPath);
    if (!fs.existsSync(abs)) throw new Error(`Arquivo de plano não encontrado: ${abs}`);
    const parsed = parsePlanoMarkdown(fs.readFileSync(abs, 'utf8'), path.basename(abs));
    return analisarEstrategia(parsed, { plataforma, config: cfg });
  }

  if (inboxPath) {
    const abs = path.resolve(rootDir, inboxPath);
    if (!fs.existsSync(abs)) throw new Error(`Arquivo de inbox não encontrado: ${abs}`);
    const parsed = parseInboxJson(JSON.parse(fs.readFileSync(abs, 'utf8')));
    return analisarEstrategia(parsed, { plataforma, config: cfg });
  }

  if (jsonEntrada !== null && jsonEntrada !== undefined) {
    const obj = typeof jsonEntrada === 'string' ? JSON.parse(jsonEntrada) : jsonEntrada;
    return analisarEstrategia(obj, { plataforma, config: cfg });
  }

  if (texto !== null && texto !== undefined) {
    return analisarEstrategia(String(texto), { plataforma, config: cfg });
  }

  throw new Error('Forneça --plano <arquivo.md>, --inbox <arquivo.json>, --texto "<descricao>" ou JSON via stdin.');
}
