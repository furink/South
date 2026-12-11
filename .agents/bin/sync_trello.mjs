import fs from 'fs';
import path from 'path';
import os from 'os';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { extractTitle, stripFrontmatter, splitFrontmatter, limparTituloCartao } from './lib/recurso_markdown.mjs';
import { parseFrontmatter } from './lib/yaml_subset.mjs';

// Lê pares CHAVE=valor de um arquivo .env simples (sem dependências externas).
function readDotEnv(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;
  for (const line of fs.readFileSync(filePath, 'utf-8').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    vars[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return vars;
}

// 1. Obter credenciais do Trello
// Ordem: variáveis de ambiente → .env na raiz do projeto → ~/.gemini/config/mcp_config.json (Antigravity)
function getCredentials() {
  if (process.env.TRELLO_API_KEY && process.env.TRELLO_TOKEN) {
    return {
      key: process.env.TRELLO_API_KEY,
      token: process.env.TRELLO_TOKEN
    };
  }

  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dotEnv = readDotEnv(path.join(projectRoot, '.env'));
  if (dotEnv.TRELLO_API_KEY && dotEnv.TRELLO_TOKEN) {
    return {
      key: dotEnv.TRELLO_API_KEY,
      token: dotEnv.TRELLO_TOKEN
    };
  }

  const globalConfigPath = path.join(os.homedir(), '.gemini', 'config', 'mcp_config.json');
  if (fs.existsSync(globalConfigPath)) {
    try {
      const config = JSON.parse(fs.readFileSync(globalConfigPath, 'utf-8'));
      if (config.mcpServers && config.mcpServers.trello && config.mcpServers.trello.env) {
        return {
          key: config.mcpServers.trello.env.TRELLO_API_KEY,
          token: config.mcpServers.trello.env.TRELLO_TOKEN
        };
      }
    } catch (e) {
      console.error('Erro ao ler mcp_config.json:', e.message);
    }
  }

  throw new Error('Credenciais do Trello (TRELLO_API_KEY e TRELLO_TOKEN) não encontradas. Defina-as em variáveis de ambiente, no arquivo .env da raiz do projeto ou em ~/.gemini/config/mcp_config.json.');
}

let _trelloAuth = null;
function getTrelloAuth() {
  if (!_trelloAuth) {
    _trelloAuth = getCredentials();
  }
  return _trelloAuth;
}
const BASE_URL = 'https://api.trello.com/1';
const TRELLO_DESC_MAX = 16000;

/** Trunca descrições acima do limite aceito pela API do Trello (16.384 chars). */
function truncarDescTrello(texto, limite = TRELLO_DESC_MAX) {
  if (typeof texto !== 'string' || texto.length <= limite) return texto;
  const sufixo = '\n\n[... conteúdo truncado ao limite do Trello; consulte o repositório para a versão completa ...]';
  return texto.slice(0, Math.max(0, limite - sufixo.length)).trimEnd() + sufixo;
}

async function trelloFetch(endpoint, method = 'GET', body = null, retries = 3) {
  const { key, token } = getTrelloAuth();
  const url = new URL(`${BASE_URL}${endpoint}`);
  url.searchParams.set('key', key);
  url.searchParams.set('token', token);

  const options = {
    method,
    headers: { 'Accept': 'application/json' }
  };

  if (body) {
    const payload = typeof body.desc === 'string'
      ? { ...body, desc: truncarDescTrello(body.desc) }
      : body;
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(payload);
  }

  // Rate-limiting delay (120ms para respeitar limites do Trello)
  await new Promise(r => setTimeout(r, 120));

  try {
    const res = await fetch(url.toString(), options);
    if (!res.ok) {
      if (res.status === 429 && retries > 0) {
        console.warn('⚠️ Rate limit do Trello atingido (429). Aguardando 2.5s para tentar novamente...');
        await new Promise(r => setTimeout(r, 2500));
        return trelloFetch(endpoint, method, body, retries - 1);
      }
      const errorText = await res.text();
      throw new Error(`Erro na API do Trello [${res.status} ${res.statusText}]: ${errorText}`);
    }
    return await res.json();
  } catch (err) {
    if (retries > 0 && err.message.includes('fetch failed')) {
      await new Promise(r => setTimeout(r, 1500));
      return trelloFetch(endpoint, method, body, retries - 1);
    }
    throw err;
  }
}

// 2. Extrair informações das ideias dos arquivos locais (suporta arquivo principal e particionamento em arquivo/)
export function extractIdeaDetails(ideaId, ideaTitleFallback = '', docsRoot = path.resolve('project_docs')) {
  const registroPath = path.join(docsRoot, 'novas_ideias/registro_ideias.md');
  const arquivoDir = path.join(docsRoot, 'novas_ideias/arquivo');

  const filesToSearch = [];
  if (fs.existsSync(registroPath)) filesToSearch.push(registroPath);
  if (fs.existsSync(arquivoDir)) {
    const archiveFiles = fs.readdirSync(arquivoDir)
      .filter(f => f.startsWith('ideias_') && f.endsWith('.md'))
      .sort()
      .map(f => path.join(arquivoDir, f));
    filesToSearch.push(...archiveFiles);
  }

  for (const filePath of filesToSearch) {
    const content = fs.readFileSync(filePath, 'utf-8');

    const regex = new RegExp(`### ${ideaId}[:\\s—-]+([\\s\\S]*?)(?=\\n### IDEIA-|\\n---[\\r\\n]+###|$)`, 'i');
    let match = content.match(regex);

    // Fallback genérico: localizar o detalhe pelo título do roadmap quando o ID do cabeçalho divergir
    if (!match && ideaTitleFallback) {
      const escapedTitle = ideaTitleFallback.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const titleRegex = new RegExp(`### IDEIA-\\d+[:\\s—-]+${escapedTitle}([\\s\\S]*?)(?=\\n### IDEIA-|\\n---[\\r\\n]+###|$)`, 'i');
      match = content.match(titleRegex);
      if (match) console.warn(`⚠️  Detalhe de ${ideaId} localizado pelo título; o cabeçalho usa outro ID.`);
    }

    if (match) {
      const fullText = match[0].trim();
      const firstLine = fullText.split(/\r?\n/)[0].replace(/^###\s*/, '').trim();
      const titleMatch = firstLine.match(/IDEIA-\d+[:\s—-]+(.*)/i);
      const cleanTitle = titleMatch ? titleMatch[1].trim() : ideaTitleFallback;
      return {
        title: cleanTitle || ideaTitleFallback,
        description: fullText
      };
    }
  }

  return { title: ideaTitleFallback, description: '' };
}

// 3. Ler dinamicamente demandas ativas (Backlog, A Fazer e Em Andamento) dos documentos do projeto
function loadDynamicActiveItems() {
  const items = [];
  const registroPath = path.resolve('project_docs/novas_ideias/registro_ideias.md');
  const checklistPath = path.resolve('project_docs/checklist_master.md');
  const alertaPath = path.resolve('.alerta.yaml');

  const registroContent = fs.existsSync(registroPath) ? fs.readFileSync(registroPath, 'utf-8') : '';
  const checklistContent = fs.existsSync(checklistPath) ? fs.readFileSync(checklistPath, 'utf-8') : '';
  const alertaContent = fs.existsSync(alertaPath) ? fs.readFileSync(alertaPath, 'utf-8') : '';

  // Mapear branch planejada do .alerta.yaml
  const branchByIdea = {};
  let currentBranch = null;
  for (const line of alertaContent.split(/\r?\n/)) {
    const branchMatch = line.match(/^\s{2}([\w\/-]+):\s*$/);
    if (branchMatch) {
      currentBranch = branchMatch[1];
      continue;
    }
    const ideaMatch = line.match(/^\s{4}-\s*(IDEIA-\d+)/);
    if (ideaMatch && currentBranch) {
      branchByIdea[ideaMatch[1]] = currentBranch;
    }
  }

  // Extrair metadados das tabelas de Roadmap do registro_ideias.md
  const roadmapMeta = {};
  for (const line of registroContent.split(/\r?\n/)) {
    if (!line.startsWith('| IDEIA-')) continue;
    const cols = line.split('|').map(c => c.trim());
    // cols: ['', 'IDEIA-XXX', 'Titulo', 'Status', 'Esforço', 'Reg', 'Prom', 'Branch', 'Obs', '']
    const id = cols[1];
    const title = cols[2];
    const status = cols[3];
    const effort = cols[4]?.includes('High') ? '🧠 High' : '⚡ Low';
    const branchCol = cols[7]?.replace(/`/g, '').trim();
    roadmapMeta[id] = { id, title, status, effort, branch: branchCol };
  }

  // A) Ideias 💡 Nova ou 🔍 Em Análise -> Backlog
  for (const meta of Object.values(roadmapMeta)) {
    if (meta.status.includes('💡 Nova') || meta.status.includes('🔍 Em Análise')) {
      const statusLabel = meta.status.includes('🔍 Em Análise') ? '🔍 Em Análise' : '💡 Nova';
      items.push({
        id: meta.id,
        fallbackTitle: meta.title,
        listName: 'Backlog',
        labels: [statusLabel, meta.effort, 'Ideia'],
        matchHints: [meta.id.toLowerCase(), meta.title.toLowerCase().slice(0, 35)]
      });
    }
  }

  // B) Ideias 📋 Planejada (presentes no .alerta.yaml) -> A Fazer
  for (const [ideaId, branch] of Object.entries(branchByIdea)) {
    const meta = roadmapMeta[ideaId] || { title: ideaId, effort: '🧠 High' };
    const pkgMatch = branch.match(/v(\d+)$/i);
    const pkgLabel = pkgMatch ? `Pacote v${pkgMatch[1]}` : null;
    const labels = ['📋 Planejada', meta.effort];
    if (pkgLabel) labels.push(pkgLabel);
    labels.push('Ideia');

    items.push({
      id: ideaId,
      fallbackTitle: meta.title,
      listName: 'A Fazer',
      labels,
      matchHints: [ideaId.toLowerCase(), meta.title.toLowerCase().slice(0, 35)]
    });
  }

  // C) Recursos Em Desenvolvimento / Em Testes (seção "Recursos — Em Desenvolvimento" do checklist_master.md) -> Em Andamento ou Em Testes
  const devSectionMatch = checklistContent.match(/## Recursos — Em Desenvolvimento([\s\S]*?)(?=\n---|\n## )/);
  if (devSectionMatch) {
    const lines = devSectionMatch[1].split(/\r?\n/);
    for (const line of lines) {
      if (!line.startsWith('| REC-')) continue;
      const cols = line.split('|').map(c => c.trim());
      // cols: ['', 'REC-XXX', 'Recurso', 'Status', 'Esforço', 'Criado', 'Concluído', 'Obs', '']
      const recId = cols[1];
      const recTitle = cols[2];
      const statusCol = cols[3] || '';
      const isTesting = statusCol.includes('🧪') || /teste/i.test(statusCol);
      const effort = cols[4]?.includes('High') ? '🧠 High' : '⚡ Low';
      const obs = cols[7] || '';
      const ideaMatch = obs.match(/(IDEIA-\d+)/);
      const originIdeaId = ideaMatch ? ideaMatch[1] : null;
      const originMeta = originIdeaId ? roadmapMeta[originIdeaId] : null;
      let branch = originMeta?.branch || '';
      if (!branch || branch === '—') {
        const especPath = path.resolve('project_docs/especificacao_geral_sistema.md');
        if (fs.existsSync(especPath)) {
          const especContent = fs.readFileSync(especPath, 'utf-8');
          const lookupKey = originIdeaId || recId;
          const especMatch = especContent.match(new RegExp(`\\|\\s*\`([\\w\\/-]+)\`\\s*\\|[^\\n]*${lookupKey}`, 'i'));
          if (especMatch) {
            branch = especMatch[1];
          }
        }
        if (!branch || branch === '—') {
          try {
            branch = execSync('git branch --show-current', { encoding: 'utf-8' }).trim();
          } catch {
            branch = '';
          }
        }
      }
      const pkgMatch = branch.match(/v(\d+)$/i);
      const pkgLabel = pkgMatch ? `Pacote v${pkgMatch[1]}` : 'Pacote v13';

      // Ler especificacao.md se existir
      let specDesc = '';
      const dirMatch = obs.match(/`(novos_recursos\/[^`]+)`/);
      if (dirMatch) {
        const specPath = path.resolve('project_docs', dirMatch[1], 'especificacao.md');
        if (fs.existsSync(specPath)) {
          specDesc = stripFrontmatter(fs.readFileSync(specPath, 'utf-8'));
        }
      }

      const hints = [recId.toLowerCase(), recTitle.toLowerCase().slice(0, 35)];
      if (originIdeaId) hints.unshift(originIdeaId.toLowerCase());

      const itemLabels = ['Recurso', effort, pkgLabel];
      if (isTesting) itemLabels.push('🧪 Em Testes');

      items.push({
        id: recId,
        originIdeaId,
        fallbackTitle: recTitle,
        customDescription: specDesc,
        listName: isTesting ? 'Em Testes' : 'Em Andamento',
        labels: itemLabels,
        matchHints: hints
      });
    }
  }

  return items;
}

// Renumerações de recursos (número atual -> número anterior). Fonte: project_docs/convencoes.md §4.1.
// Permite localizar cartões criados com o número antigo e renomeá-los para o número atual.
export const RENUMERACOES_REC = {
  'REC-141': 'REC-098',
  'REC-142': 'REC-099',
  'REC-143': 'REC-100',
  'REC-144': 'REC-101',
  'REC-145': 'REC-102',
  'REC-146': 'REC-103',
  'REC-147': 'REC-105',
  'REC-148': 'REC-106',
  'REC-149': 'REC-107'
};
// Números que já foram compartilhados por dois recursos: exigem casamento mais forte pelo título.
export const NUMEROS_COM_COLISAO = new Set(Object.values(RENUMERACOES_REC));

// Palavras significativas do título (mais de 4 letras), sem o próprio identificador
export function significantWords(title) {
  return title
    .toLowerCase()
    .replace(/rec-\d+/g, ' ')
    .split(/[\s—–\-:/()]+/)
    .filter(w => w.length > 4);
}

// Pontua um cartão contra um recurso implementado; 0 = não casa
export function scoreImplementedCard(cardName, prefixId, item) {
  const cName = cardName.toLowerCase();
  if (!cName.startsWith(`[${prefixId}]`.toLowerCase())) return 0;
  const words = significantWords(item.title);
  if (words.length === 0) return 1;
  const hits = words.filter(w => cName.includes(w)).length;
  // Para números que colidiram, exige ao menos metade das palavras do título
  if (NUMEROS_COM_COLISAO.has(prefixId) && hits < Math.ceil(words.length / 2)) return 0;
  return hits;
}

/**
 * Localiza o cartão existente correspondente a um recurso implementado.
 * Ordem de avaliação:
 * 1. Pontuação de palavras significativas no número ATUAL (item.recId).
 * 2. Fallback por número único do número ATUAL: se a pontuação falhar, mas houver
 *    exatamente UM cartão aberto e não reivindicado com o prefixo exato "[REC-xxx]"
 *    (com colchetes, evitando que [REC-14] case com [REC-142]), casa com ele.
 *    NOTA: Este fallback apenas previne a criação de cartão duplicado; ele NÃO renomeia
 *    nem altera o cartão caso este já esteja na lista Concluído (o fluxo prossegue sem PUT).
 * 3. Pontuação de palavras significativas no número ANTERIOR (item.oldRecId), para renumerados.
 *
 * Retorna { card, matchedByOldId }.
 */
export function findImplementedCard(item, existingCards, claimedCardIds = new Set()) {
  const findBest = (prefixId) => {
    let best = null;
    let bestScore = 0;
    for (const c of existingCards) {
      if (claimedCardIds.has(c.id)) continue;
      const score = scoreImplementedCard(c.name, prefixId, item);
      if (score > bestScore) {
        best = c;
        bestScore = score;
      }
    }
    return best;
  };

  // 1. Tenta pontuação por palavras no número ATUAL
  let card = findBest(item.recId);
  let matchedByOldId = false;

  // 2. Fallback por número único do número ATUAL
  if (!card) {
    const exactPrefix = `[${item.recId.toLowerCase()}]`;
    const candidateCards = existingCards.filter(c =>
      !c.closed &&
      !claimedCardIds.has(c.id) &&
      c.name.toLowerCase().startsWith(exactPrefix)
    );
    if (candidateCards.length === 1) {
      card = candidateCards[0];
    }
  }

  // 3. Se ainda não casou, tenta pontuação no número anterior (oldRecId)
  if (!card && item.oldRecId) {
    card = findBest(item.oldRecId);
    matchedByOldId = Boolean(card);
  }

  return { card, matchedByOldId };
}

// 4. Extrair recursos implementados
export function loadImplementedResources() {
  const dir = path.resolve('project_docs/recursos_implementados');
  if (!fs.existsSync(dir)) return [];

  const files = fs.readdirSync(dir).filter(f => f.startsWith('rec_') && f.endsWith('.md'));
  const items = [];

  for (const file of files) {
    const match = file.match(/^rec_(\d+)_/);
    const num = match ? match[1] : '000';
    const numInt = parseInt(num, 10);
    const recId = `REC-${num}`;

    const content = fs.readFileSync(path.join(dir, file), 'utf-8');
    const { frontmatter } = splitFrontmatter(content);
    let titleFromFm = null;
    if (frontmatter) {
      try {
        const p = parseFrontmatter(frontmatter, file);
        if (typeof p.data.titulo === 'string' && p.data.titulo.trim()) {
          titleFromFm = p.data.titulo.trim();
        }
      } catch {}
    }
    const firstLine = titleFromFm || limparTituloCartao(extractTitle(content), recId);

    items.push({
      file,
      numInt,
      recId,
      oldRecId: RENUMERACOES_REC[recId] || null,
      title: firstLine,
      fullTitle: `[${recId}] ${firstLine}`,
      desc: stripFrontmatter(content)
    });
  }

  items.sort((a, b) => a.numInt - b.numInt || a.file.localeCompare(b.file));
  return items;
}

async function main() {
  console.log('🚀 Iniciando Sincronização Completa do GruppeDesktop com o Trello...');

  // 1. Identificar Board
  const boards = await trelloFetch('/members/me/boards');
  let board = boards.find(b => b.name === 'Demandas Gruppe Desktop' || b.name === 'GruppeDesktop');

  if (!board) {
    console.log('Criando quadro "Demandas Gruppe Desktop"...');
    board = await trelloFetch('/boards', 'POST', {
      name: 'Demandas Gruppe Desktop',
      defaultLists: false
    });
  }

  console.log(`📌 Quadro: ${board.name} (${board.id}) - ${board.url}`);

  // 2. Obter ou criar listas (Backlog, A Fazer, Em Andamento, Em Testes, Concluído)
  const existingLists = await trelloFetch(`/boards/${board.id}/lists`);
  const listNames = ['Backlog', 'A Fazer', 'Em Andamento', 'Em Testes', 'Concluído'];
  const listMap = {};

  for (const name of listNames) {
    let found = existingLists.find(l => l.name.toLowerCase().trim() === name.toLowerCase().trim());
    if (!found) {
      console.log(`Criando lista "${name}"...`);
      found = await trelloFetch(`/boards/${board.id}/lists`, 'POST', { name });
    }
    listMap[name] = found;
  }

  // 3. Obter ou criar etiquetas (Labels)
  const existingLabels = await trelloFetch(`/boards/${board.id}/labels`);
  const requiredLabels = [
    { name: '💡 Nova', color: 'sky' },
    { name: '🔍 Em Análise', color: 'yellow' },
    { name: '📋 Planejada', color: 'orange' },
    { name: '⚡ Low', color: 'green' },
    { name: '🧠 High', color: 'purple' },
    { name: 'Pacote v12', color: 'blue' },
    { name: 'Pacote v13', color: 'pink' },
    { name: 'Pacote v14', color: 'black' },
    { name: 'Pacote v15', color: 'sky' },
    { name: '🐛 Bug', color: 'red' },
    { name: 'Ideia', color: 'blue' },
    { name: 'Recurso', color: 'yellow' },
    { name: '🧪 Em Testes', color: 'lime' },
    { name: '✅ Implementado', color: 'green' }
  ];

  const labelMap = {};
  for (const req of requiredLabels) {
    let found = existingLabels.find(l => l.name === req.name);
    if (!found) {
      const emptyWithColor = existingLabels.find(l => !l.name && l.color === req.color);
      if (emptyWithColor) {
        console.log(`Atualizando etiqueta vazia (${req.color}) para "${req.name}"...`);
        found = await trelloFetch(`/labels/${emptyWithColor.id}`, 'PUT', { name: req.name });
        emptyWithColor.name = req.name;
      } else {
        console.log(`Criando etiqueta "${req.name}" (${req.color})...`);
        found = await trelloFetch(`/boards/${board.id}/labels`, 'POST', {
          name: req.name,
          color: req.color
        });
      }
    }
    labelMap[req.name] = found;
  }

  // 4. Buscar todos os cards existentes no quadro (apenas abertos)
  const existingCards = await trelloFetch(`/boards/${board.id}/cards?filter=open`);

  // 5. Demandas ativas dinâmicas
  const activeItems = loadDynamicActiveItems();

  console.log(`\n📦 Sincronizando ${activeItems.length} demandas ativas no Trello...`);

  for (const item of activeItems) {
    const details = item.id.startsWith('IDEIA-')
      ? extractIdeaDetails(item.id, item.fallbackTitle)
      : { title: item.fallbackTitle, description: item.customDescription || '' };
    const targetDesc = truncarDescTrello(details.description || '');

    const targetTitle = item.originIdeaId
      ? `[${item.id}] ${details.title} (${item.originIdeaId})`
      : `[${item.id}] ${details.title}`;
    const targetList = listMap[item.listName];
    const targetLabelIds = item.labels.map(name => labelMap[name]?.id).filter(Boolean);

    const existingCard = existingCards.find(c => {
      const cName = c.name.toLowerCase();
      if (cName.includes(item.id.toLowerCase())) return true;
      if (item.originIdeaId && cName.includes(item.originIdeaId.toLowerCase())) return true;
      return item.matchHints.some(hint => cName.includes(hint.toLowerCase()));
    });

    if (existingCard) {
      const currentLabelsSorted = [...(existingCard.idLabels || [])].sort().join(',');
      const targetLabelsSorted = [...targetLabelIds].sort().join(',');
      if (
        existingCard.name !== targetTitle ||
        existingCard.idList !== targetList.id ||
        currentLabelsSorted !== targetLabelsSorted ||
        (targetDesc && existingCard.desc !== targetDesc)
      ) {
        console.log(`🔄 Atualizando e movendo card "${existingCard.name}" -> "${targetTitle}" (Lista: ${item.listName})...`);
        await trelloFetch(`/cards/${existingCard.id}`, 'PUT', {
          name: targetTitle,
          desc: targetDesc || existingCard.desc,
          idList: targetList.id,
          idLabels: targetLabelIds
        });
      }
    } else {
      console.log(`➕ Criando card na lista "${item.listName}": "${targetTitle}"...`);
      await trelloFetch('/cards', 'POST', {
        name: targetTitle,
        desc: targetDesc,
        idList: targetList.id,
        idLabels: targetLabelIds
      });
    }
  }

  // 6. Sincronizar Recursos Implementados (Histórico na lista Concluído)
  const implemented = loadImplementedResources();
  console.log(`\n📚 Sincronizando ${implemented.length} recursos implementados na lista "Concluído"...`);

  const completedListId = listMap['Concluído'].id;
  const completedLabelIds = [labelMap['Recurso']?.id, labelMap['✅ Implementado']?.id].filter(Boolean);

  let createdCount = 0;
  let skippedCount = 0;

  // Cartões já atribuídos a um recurso nesta execução (evita que dois recursos com o mesmo número disputem o mesmo cartão)
  const claimedCardIds = new Set();

  for (let i = 0; i < implemented.length; i++) {
    const item = implemented[i];

    // Localizar card existente pelo número atual (palavras ou fallback de número único) ou número anterior à renumeração
    const { card: existingCard, matchedByOldId } = findImplementedCard(item, existingCards, claimedCardIds);

    if (existingCard) {
      claimedCardIds.add(existingCard.id);
      if (matchedByOldId) {
        // Cartão com número antigo: renomeia mesmo que já esteja em Concluído
        console.log(`🔁 Renomeando card renumerado: "${existingCard.name}" -> "${item.fullTitle}"...`);
        await trelloFetch(`/cards/${existingCard.id}`, 'PUT', {
          name: item.fullTitle,
          desc: item.desc,
          idList: completedListId,
          idLabels: completedLabelIds
        });
      } else if (existingCard.idList !== completedListId) {
        console.log(`🔄 Movendo card implementado para Concluído: "${item.fullTitle}"...`);
        await trelloFetch(`/cards/${existingCard.id}`, 'PUT', {
          name: item.fullTitle,
          desc: item.desc,
          idList: completedListId,
          idLabels: completedLabelIds
        });
      }
      skippedCount++;
    } else {
      createdCount++;
      const progress = `[${i + 1}/${implemented.length}]`;
      console.log(`${progress} ➕ Criando card em Concluído: "${item.fullTitle}"...`);
      await trelloFetch('/cards', 'POST', {
        name: item.fullTitle,
        desc: item.desc,
        idList: completedListId,
        idLabels: completedLabelIds,
        pos: 'bottom'
      });
    }
  }

  console.log(`\n🎉 Recursos Concluídos: ${createdCount} criados, ${skippedCount} já existentes.`);
  console.log('\n✅ Sincronização concluída com sucesso!');
  console.log(`🔗 Acesse o quadro no Trello: ${board.url}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(err => {
    console.error('\n❌ Erro durante a sincronização:', err.message);
    process.exit(1);
  });
}
