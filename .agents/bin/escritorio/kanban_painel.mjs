// Quadro Kanban Interativo do Escritório Virtual (Nível 0 — leitura segura de project_docs/).
// Extrai ideias ativas, recursos em desenvolvimento/testes e correções abertas com cache de 5s.
import fs from 'node:fs';
import path from 'node:path';

const CACHE_TTL_MS = 5000;

function limparTextoCelula(valor) {
  return String(valor || '')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function dividirLinhaTabela(linha) {
  const aparada = String(linha || '').trim();
  if (!aparada.startsWith('|')) return null;
  const semBordas = aparada.replace(/^\|/, '').replace(/\|$/, '');
  return semBordas.split('|').map((c) => c.trim());
}

function parsearEsforco(texto) {
  const t = String(texto || '');
  if (/high|alto|🧠/i.test(t)) return 'High';
  if (/low|baixo|⚡/i.test(t)) return 'Low';
  return '';
}

function lerArquivoSeguro(caminho) {
  try {
    if (!fs.existsSync(caminho)) return '';
    return fs.readFileSync(caminho, 'utf-8');
  } catch {
    return '';
  }
}

function extrairIdeiasAtivas(markdown) {
  if (!markdown) return [];
  const itens = [];
  const vistos = new Set();
  for (const linha of markdown.split(/\r?\n/)) {
    if (!/^\|?\s*IDEIA-\d+\s*\|/.test(linha.trim())) continue;
    const cols = dividirLinhaTabela(linha);
    if (!cols || cols.length < 3) continue;
    const id = limparTextoCelula(cols[0]);
    const titulo = limparTextoCelula(cols[1]);
    const status = limparTextoCelula(cols[2]);
    if (!id || vistos.has(id)) continue;
    // Filtrar apenas 💡 Nova e 📋 Planejada (ignorar promovidas, descartadas, adiadas)
    if (!/(💡\s*Nova|📋\s*Planejada|\bNova\b|\bPlanejada\b)/i.test(status)) continue;
    if (/(Promovida|Descartada|Adiada|🚀|❌|⏸️)/i.test(status)) continue;
    vistos.add(id);
    const esforco = cols.length >= 4 ? parsearEsforco(cols[3]) : '';
    const branch = cols.length >= 7 ? limparTextoCelula(cols[6]) : '';
    itens.push({
      id,
      titulo,
      status: /Planejada|📋/i.test(status) ? 'Planejada' : 'Nova',
      statusEmoji: /Planejada|📋/i.test(status) ? '📋' : '💡',
      esforco,
      branch: branch && branch !== '—' && branch !== '-' ? branch : '',
      coluna: 'ideias',
      personaSugerida: 'AGT-003'
    });
  }
  return itens;
}

function extrairRecursosChecklist(markdown) {
  if (!markdown) return { emDesenvolvimento: [], emTestes: [] };
  const emDesenvolvimento = [];
  const emTestes = [];
  const vistos = new Set();

  for (const linha of markdown.split(/\r?\n/)) {
    if (!/^\|?\s*REC-\d+\s*\|/.test(linha.trim())) continue;
    const cols = dividirLinhaTabela(linha);
    if (!cols || cols.length < 3) continue;
    const id = limparTextoCelula(cols[0]);
    const titulo = limparTextoCelula(cols[1]);
    const status = limparTextoCelula(cols[2]);
    if (!id || vistos.has(id)) continue;

    const ehEmTestes = /(🧪|Em\s*Testes)/i.test(status);
    const ehEmDev = /(🚧|🔨|🔄|Em\s*Desenvolvimento|Em\s*Andamento)/i.test(status);
    if (!ehEmTestes && !ehEmDev) continue;
    if (/(✅|Conclu[ií]do|Cancelado|❌)/i.test(status)) continue;

    vistos.add(id);
    const esforco = cols.length >= 4 ? parsearEsforco(cols[3]) : '';
    const item = {
      id,
      titulo,
      status: ehEmTestes ? 'Em Testes' : 'Em Desenvolvimento',
      statusEmoji: ehEmTestes ? '🧪' : '🚧',
      esforco,
      branch: '',
      coluna: ehEmTestes ? 'em_testes' : 'em_desenvolvimento',
      personaSugerida: ehEmTestes ? 'AGT-002' : 'AGT-001'
    };
    if (ehEmTestes) emTestes.push(item);
    else emDesenvolvimento.push(item);
  }
  return { emDesenvolvimento, emTestes };
}

function extrairBugsAbertos(markdown) {
  if (!markdown) return [];
  const itens = [];
  const vistos = new Set();
  for (const linha of markdown.split(/\r?\n/)) {
    if (!/^\|?\s*BUG-\d+\s*\|/.test(linha.trim())) continue;
    const cols = dividirLinhaTabela(linha);
    if (!cols || cols.length < 5) continue;
    const id = limparTextoCelula(cols[0]);
    const titulo = limparTextoCelula(cols[1]);
    const recursoAfetado = limparTextoCelula(cols[2]);
    const severidade = limparTextoCelula(cols[3]);
    const status = limparTextoCelula(cols[4]);
    if (!id || vistos.has(id)) continue;
    if (/(✅|Resolvido|Corrigido|Fechado|Inv[áa]lido|Wontfix|❌)/i.test(status)) continue;
    vistos.add(id);
    itens.push({
      id,
      titulo,
      status: /Corre[cç][ãa]o|🔄/i.test(status) ? 'Em Correção' : 'Aberto',
      statusEmoji: /Corre[cç][ãa]o|🔄/i.test(status) ? '🔄' : '🐛',
      severidade,
      recursoAfetado: recursoAfetado && recursoAfetado !== '—' ? recursoAfetado : '',
      coluna: 'correcoes',
      personaSugerida: 'AGT-001'
    });
  }
  return itens;
}

export function criarGerenciadorKanban({ rootDir, cacheTtlMs = CACHE_TTL_MS } = {}) {
  let cache = null;
  let cacheTimestamp = 0;

  function limparCache() {
    cache = null;
    cacheTimestamp = 0;
  }

  function obterEstado({ forcar = false } = {}) {
    const agora = Date.now();
    if (!forcar && cache && (agora - cacheTimestamp) < cacheTtlMs) {
      return cache;
    }

    const docsDir = path.join(rootDir, 'project_docs');
    const ideiasPath = path.join(docsDir, 'novas_ideias', 'registro_ideias.md');
    const checklistPath = path.join(docsDir, 'checklist_master.md');
    const correcoesPath = path.join(docsDir, 'correcoes', 'registro_correcoes.md');

    const habilitado = fs.existsSync(docsDir);
    const ideias = habilitado ? extrairIdeiasAtivas(lerArquivoSeguro(ideiasPath)) : [];
    const { emDesenvolvimento, emTestes } = habilitado
      ? extrairRecursosChecklist(lerArquivoSeguro(checklistPath))
      : { emDesenvolvimento: [], emTestes: [] };
    const correcoes = habilitado ? extrairBugsAbertos(lerArquivoSeguro(correcoesPath)) : [];

    const total = ideias.length + emDesenvolvimento.length + emTestes.length + correcoes.length;
    const resultado = {
      ok: true,
      habilitado,
      atualizadoEm: new Date(agora).toISOString(),
      resumo: {
        ideias: ideias.length,
        emDesenvolvimento: emDesenvolvimento.length,
        emTestes: emTestes.length,
        correcoes: correcoes.length,
        total
      },
      colunas: {
        ideias,
        em_desenvolvimento: emDesenvolvimento,
        em_testes: emTestes,
        correcoes
      }
    };

    cache = resultado;
    cacheTimestamp = agora;
    return resultado;
  }

  return { obterEstado, limparCache };
}
