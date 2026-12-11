/**
 * scripts/lib/esforco_classificador.mjs
 * 
 * Classificador / Sugestor Automático de Nível de Esforço do Agente de IA (⚡ Low vs 🧠 High).
 * Baseado estritamente nas convenções canônicas de project_docs/convencoes.md §9.
 */

import fs from 'fs';
import path from 'path';

export const REGRAS_HIGH = [
  {
    id: 'ia_llm',
    peso: 4.0,
    rotulo: 'Inteligência Artificial / LLM / Copilot / Prompts / Tool Calling',
    padrao: /\b(I\.A\.|inteligência\s*artificial|llms?|copilot|prompts?|guardrails?|openai|gemini|anthropic|claude|gpt-4|ollama|tool\s*calling|function\s*calling|embeddings?|rag\b|whisper|transcriç[aã]o\s*de\s*áudio|speech\s*to\s*text|reconhecimento\s*de\s*voz|audio\s*context)\b/i
  },
  {
    id: 'conciliacao_calculo',
    peso: 3.5,
    rotulo: 'Conciliação de Dados / Rateio / Algoritmos Complexos',
    padrao: /\b(algoritmo\s*de\s*conciliaç[aã]o|motor\s*de\s*conciliaç[aã]o|consolidaç[aã]o\s*e\s*conciliaç[aã]o|conciliaç[aã]o\s*(bancária|financeira|contábil|automática|bidirecional|de\s*dados|de\s*pré-os)|rateio\s*(de\s*custos?|contábil|financeiro|proporcional)|diffs?\s*bidireciona(l|is)|cálculos?\s*financeiros?\s*complexos?|matriz\s*de\s*cálculo|apontamentos?\s*conflitantes?)\b/i
  },
  {
    id: 'integracao_rede_auth',
    peso: 3.0,
    rotulo: 'WebSockets / Graph API / OAuth / Sincronização Externa',
    padrao: /\b(servidor\s*websockets?|cliente\s*websockets?|graph\s*api|oauth\s*2\.?0?|single\s*sign-?on|sso|provedores?\s*de\s*identidade|servidor\s*de\s*webhooks?|sincronizaç[aã]o\s*bidirecional\s*remota)\b/i
  },
  {
    id: 'arquitetura_ipc_main',
    peso: 3.0,
    rotulo: 'Refatoração Estrutural / Main ↔ Preload ↔ Renderer / Multi-processo',
    padrao: /\b(refatoraç[aã]o\s*estrutural|main\s*(↔|<->|inter-process)\s*preload|multi-processos?|isolamento\s*de\s*processos?|migraç[aã]o\s*estrutural\s*de\s*banco|novo\s*processo\s*background)\b/i
  },
  {
    id: 'multiagente_planejamento',
    peso: 3.0,
    rotulo: 'Multi-Agente / Planejamento Autônomo / Batches / Grill-me',
    padrao: /\b(multi-?agente|swarm|planejamento\s*aut[oô]nomo|particionamento\s*de\s*batches|planejar-goal|grill-me)\b/i
  }
];

export const REGRAS_LOW = [
  {
    id: 'ui_componentes',
    peso: 2.5,
    rotulo: 'Componentes React / Telas / Layout / Estilização',
    padrao: /\b(componentes?\s*react|interface\s*visual|layout|tailwind|css|estilizaç[aã]o|telas?\b|formulários?|campos?\s*de\s*entrada|tabelas?\b|grids?\b|mascote\s*digital|camada\s*visual|widget\s*visual|lottie|sprites?)\b/i
  },
  {
    id: 'modais_toasts_atalhos',
    peso: 2.0,
    rotulo: 'Modais / Toasts / Tooltips / Badges / Atalhos',
    padrao: /\b(modais\b|modal\b|dialogs?\b|toasts?\b|tooltips?\b|badges?\b|atalhos?\s*de\s*teclado|menus?\s*de\s*contexto|popovers?\b|drawers?\s*simples|abas?\b|cards?\b)\b/i
  },
  {
    id: 'exportacao_formatacao',
    peso: 2.0,
    rotulo: 'Exportação / Relatórios / Formatação de Arquivos',
    padrao: /\b(exportaç[aã]o|xlsx|csv|pdf|txt|relatórios?\s*tabulares?|gerador\s*de\s*relatório|download\s*de\s*arquivos?)\b/i
  },
  {
    id: 'crud_sqlite_ipc',
    peso: 2.0,
    rotulo: 'Extensão de Tabela / CRUD / Preenchimento de Campos',
    padrao: /\b(extens[aã]o\s*de\s*schema|colunas?\s*adicionais?|crud|filtros?\s*de\s*busca|paginaç[aã]o|ordenaç[aã]o|preenche(r)?\s*automaticamente|campos?\s*persistidos?)\b/i
  },
  {
    id: 'procedimental_docs',
    peso: 2.0,
    rotulo: 'Operações Procedimentais / Documentação',
    padrao: /\b(documentaç[aã]o|glossário|checklists?\b|atualizaç[aã]o\s*de\s*status|changelogs?\b|commits?\b)\b/i
  }
];

/**
 * Limpa referências a outros IDs de ideias em parênteses (ex: "(IDEIA-082)") para evitar que o escopo
 * de ideias terceiras mencione palavras-chave que contaminem a classificação da ideia em análise.
 * 
 * @param {string} texto
 * @returns {string}
 */
export function limparReferenciasCruzadas(texto) {
  if (!texto) return '';
  return texto
    .replace(/\([^)]*IDEIA-\d{3}[^)]*\)/gi, ' ')
    .replace(/\([^)]*REC-\d{3}[^)]*\)/gi, ' ');
}

/**
 * Classifica o nível de esforço com base no título, descrição e metadados.
 * 
 * @param {object} params
 * @param {string} [params.titulo]
 * @param {string} [params.descricao]
 * @param {string} [params.modulos]
 * @param {string} [params.criterios]
 * @returns {{
 *   nivel: '⚡ Low' | '🧠 High',
 *   esforcoTexto: 'Low' | 'High',
 *   icone: '⚡' | '🧠',
 *   scoreHigh: number,
 *   scoreLow: number,
 *   etapasSugeridas: number,
 *   detalheEtapas: string[],
 *   gatilhosHigh: string[],
 *   gatilhosLow: string[],
 *   justificativa: string[]
 * }}
 */
export function classificarEsforco({ titulo = '', descricao = '', modulos = '', criterios = '' } = {}) {
  const textoTitulo = String(titulo || '').trim();
  
  // Limpeza de referências cruzadas
  const descLimpa = limparReferenciasCruzadas(descricao);
  const textoCompleto = `${textoTitulo} \n ${descLimpa} \n ${modulos} \n ${criterios}`.trim();

  let scoreHigh = 0;
  let scoreLow = 0;
  const gatilhosHigh = [];
  const gatilhosLow = [];
  const justificativa = [];

  // 1. Verificação especial de prefixo / sufixo no título
  const isTituloIA = /^\s*\(\s*IA\s*\)/i.test(textoTitulo) || /\bIA:/i.test(textoTitulo) || /\b(agente\s*inteligente|copilot)\b/i.test(textoTitulo);
  const isTituloVisual = /\((camada\s*visual|apresentação|ui)\)/i.test(textoTitulo) || /\b(camada\s*visual|apresentação)\b/i.test(textoTitulo);
  const isTituloUIEstrutural = /\b(sidebar|menu\s*radial|bandeja|system\s*tray|layout|navegaç[aã]o|estilizaç[aã]o|tema|aparência|cores?|ícones?|botões?)\b/i.test(textoTitulo);

  if (isTituloIA) {
    scoreHigh += 4.5;
    gatilhosHigh.push('Prefixo ou menção de Inteligência Artificial / Agente no título (+4.5)');
    justificativa.push('Título indica arquitetura de IA / Agente');
  }

  if (isTituloVisual) {
    scoreLow += 4.0;
    gatilhosLow.push('Ênfase expressa em Camada Visual / Apresentação no título (+4.0)');
    justificativa.push('Título delimita escopo restrito à camada visual');
  }

  if (isTituloUIEstrutural) {
    scoreLow += 2.5;
    gatilhosLow.push('Título com foco em elemento estrutural de interface (+2.5)');
  }

  // Checagem estrita de "IA" em caixa alta (para evitar colisão com o verbo português "ia" em minúsculas)
  const contemSiglaIA = /\bIA\b/.test(textoCompleto);
  if (contemSiglaIA && !isTituloVisual && !isTituloUIEstrutural) {
    scoreHigh += 3.5;
    gatilhosHigh.push('Sigla IA (Inteligência Artificial) em caixa alta (+3.5)');
    if (!justificativa.includes('Inteligência Artificial (IA)')) {
      justificativa.push('Inteligência Artificial (IA)');
    }
  }

  // 2. Avaliação das Regras High
  for (const regra of REGRAS_HIGH) {
    // Se o título for explicitamente apenas Camada Visual, não herda gatilhos fracos de IA da descrição
    if (isTituloVisual && (regra.id === 'ia_llm' || regra.id === 'conciliacao_calculo')) {
      continue;
    }

    const match = textoCompleto.match(regra.padrao);
    if (match) {
      scoreHigh += regra.peso;
      const detalhe = `${regra.rotulo} [termo: "${match[0]}"] (+${regra.peso.toFixed(1)})`;
      gatilhosHigh.push(detalhe);
      justificativa.push(regra.rotulo);
    }
  }

  // 3. Avaliação das Regras Low
  for (const regra of REGRAS_LOW) {
    const match = textoCompleto.match(regra.padrao);
    if (match) {
      scoreLow += regra.peso;
      const detalhe = `${regra.rotulo} [termo: "${match[0]}"] (+${regra.peso.toFixed(1)})`;
      gatilhosLow.push(detalhe);
      if (!justificativa.includes(regra.rotulo)) {
        justificativa.push(regra.rotulo);
      }
    }
  }

  // 4. Decisão determinística de nível
  // Conforme convencoes.md §9: Se envolver arquitetura de IA, conciliação complexa ou IPC Main, o esforço exigido é High.
  // Caso contrário, tarefas de UI, CRUD e formulários operam em Low.
  const isHigh = !isTituloVisual && (scoreHigh >= 3.5 || (scoreHigh >= 2.5 && scoreHigh >= scoreLow));

  const nivel = isHigh ? '🧠 High' : '⚡ Low';
  const esforcoTexto = isHigh ? 'High' : 'Low';
  const icone = isHigh ? '🧠' : '⚡';

  const etapasSugeridas = isHigh ? 5 : 3;
  const detalheEtapas = isHigh
    ? [
        '1. Arquitetura, Modelagem de Dados & Guardrails de Segurança',
        '2. Handlers IPC Isolados no Processo Main & Persistência Segura',
        '3. Motor de IA / Provedores de Serviço / Algoritmo Complexo',
        '4. Interface de Usuário, Feedback Visual & Estados de Carregamento',
        '5. Validação de Edge Cases, Testes de Integração & Homologação'
      ]
    : [
        '1. Estruturação dos Componentes React & Layout Tailwind',
        '2. Integração com Estado Local / Canais IPC Existentes',
        '3. Polimento Visual, Atalhos/Acessibilidade & Testes'
      ];

  return {
    nivel,
    esforcoTexto,
    icone,
    scoreHigh: Math.round(scoreHigh * 10) / 10,
    scoreLow: Math.round(scoreLow * 10) / 10,
    etapasSugeridas,
    detalheEtapas,
    gatilhosHigh,
    gatilhosLow,
    justificativa
  };
}

/**
 * Extrai os dados completos de uma ideia a partir de registro_ideias.md ou arquivos da pasta arquivo/.
 * 
 * @param {string} raizDocs
 * @param {string} ideiaId
 * @returns {{
 *   id: string,
 *   titulo: string,
 *   status: string,
 *   esforcoAtual: string,
 *   esforcoTexto: string,
 *   esforcoIcone: string,
 *   dataRegistro: string,
 *   branchPlanejada: string,
 *   descricao: string,
 *   arquivoOrigem: string,
 *   rawRoadmapLine: string
 * } | null}
 */
export function extrairIdeiaCompleta(raizDocs, ideiaId) {
  const idNormalizado = String(ideiaId || '').trim().toUpperCase();
  if (!/^IDEIA-\d{3}$/.test(idNormalizado)) {
    return null;
  }

  const regPath = path.join(raizDocs, 'novas_ideias', 'registro_ideias.md');
  const arquivoDir = path.join(raizDocs, 'novas_ideias', 'arquivo');

  let regRaw = '';
  if (fs.existsSync(regPath)) {
    regRaw = fs.readFileSync(regPath, 'utf8');
  }

  const linhas = regRaw.split(/\r?\n/);
  let titulo = '';
  let status = '';
  let esforcoAtual = '⚡ Low';
  let dataRegistro = '';
  let branchPlanejada = '';
  let rawRoadmapLine = '';

  for (const l of linhas) {
    if (l.startsWith(`| ${idNormalizado} `) || l.startsWith(`|${idNormalizado} `)) {
      rawRoadmapLine = l;
      const cols = l.split('|').map(c => c.trim());
      // | # | Ideia | Status | Esforço Agente | Registrada em | Promovida em | Branch Planejada | Observações |
      titulo = cols[2] || '';
      status = cols[3] || '';
      esforcoAtual = cols[4] || '⚡ Low';
      dataRegistro = cols[5] || '';
      branchPlanejada = cols[7] || '';
      break;
    }
  }

  // Buscar seção completa da ideia
  let descricao = '';
  let arquivoOrigem = 'registro_ideias.md';

  const buscarSecaoCompletaEmLinhas = (linhasConteudo) => {
    const idxSecao = linhasConteudo.findIndex(l => l.startsWith(`### ${idNormalizado}:`));
    if (idxSecao < 0) return '';
    const secaoLinhas = [];
    for (let i = idxSecao + 1; i < linhasConteudo.length; i++) {
      if (/^###\s+IDEIA-|^##\s+/.test(linhasConteudo[i])) break;
      secaoLinhas.push(linhasConteudo[i]);
    }
    return secaoLinhas.join('\n').trim();
  };

  descricao = buscarSecaoCompletaEmLinhas(linhas);

  // Se não achou a seção detalhada no registro_ideias.md, procura nos arquivos históricos da pasta arquivo/
  if (!descricao && fs.existsSync(arquivoDir)) {
    const arquivosFaixa = fs.readdirSync(arquivoDir).filter(f => f.endsWith('.md'));
    for (const af of arquivosFaixa) {
      const conteudoFaixa = fs.readFileSync(path.join(arquivoDir, af), 'utf8');
      if (conteudoFaixa.includes(`### ${idNormalizado}:`)) {
        const desc = buscarSecaoCompletaEmLinhas(conteudoFaixa.split(/\r?\n/));
        if (desc) {
          descricao = desc;
          arquivoOrigem = `arquivo/${af}`;
          break;
        }
      }
    }
  }

  let esforcoTexto = 'Low';
  let esforcoIcone = '⚡';
  if (esforcoAtual.includes('High') || esforcoAtual.includes('🧠')) {
    esforcoTexto = 'High';
    esforcoIcone = '🧠';
  }

  return {
    id: idNormalizado,
    titulo,
    status,
    esforcoAtual: `${esforcoIcone} ${esforcoTexto}`,
    esforcoTexto,
    esforcoIcone,
    dataRegistro,
    branchPlanejada,
    descricao,
    arquivoOrigem,
    rawRoadmapLine
  };
}

/**
 * Atualiza o esforço de uma ideia no registro_ideias.md (roadmap e seção detalhada).
 * Preserva estritamente as quebras de linha (CRLF ou LF) originais do arquivo.
 * 
 * @param {string} raizDocs
 * @param {string} ideiaId
 * @param {'⚡ Low' | '🧠 High'} novoEsforco
 * @returns {{ atualizado: boolean, arquivo: string }}
 */
export function atualizarEsforcoNoRegistro(raizDocs, ideiaId, novoEsforco) {
  const idNormalizado = String(ideiaId || '').trim().toUpperCase();
  const regPath = path.join(raizDocs, 'novas_ideias', 'registro_ideias.md');
  if (!fs.existsSync(regPath)) {
    throw new Error(`Arquivo não encontrado: ${regPath}`);
  }

  const raw = fs.readFileSync(regPath, 'utf8');
  const isCrlf = raw.includes('\r\n');
  const eol = isCrlf ? '\r\n' : '\n';
  const linhas = raw.split(/\r?\n/);

  let atualizouRoadmap = false;
  let atualizouSecao = false;

  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    // Linha do Roadmap: | IDEIA-XXX | Titulo | Status | Esforço Agente | Registrada em | Promovida em | Branch | Obs |
    if (l.startsWith(`| ${idNormalizado} `) || l.startsWith(`|${idNormalizado} `)) {
      const cols = l.split('|');
      if (cols.length >= 6) {
        cols[4] = ` ${novoEsforco} `;
        linhas[i] = cols.join('|');
        atualizouRoadmap = true;
      }
    }

    // Linha na seção detalhada: **Esforço do Agente:** ⚡ Low
    if (l.startsWith(`### ${idNormalizado}:`)) {
      for (let j = i + 1; j < Math.min(i + 20, linhas.length); j++) {
        if (/^###\s+IDEIA-|^##\s+/.test(linhas[j])) break;
        if (linhas[j].startsWith('**Esforço do Agente:**')) {
          linhas[j] = `**Esforço do Agente:** ${novoEsforco}  `;
          atualizouSecao = true;
          break;
        }
      }
    }
  }

  if (atualizouRoadmap || atualizouSecao) {
    fs.writeFileSync(regPath, linhas.join(eol), 'utf8');
    return { atualizado: true, arquivo: regPath };
  }

  return { atualizado: false, arquivo: regPath };
}
