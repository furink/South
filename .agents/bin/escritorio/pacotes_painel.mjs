// Painel de Andamento dos Pacotes de Atualização (.alerta.yaml + registro_ideias.md)
// Nível 0 — leitura local com cache curto de 5s e zero gasto de tokens.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const CACHE_TTL_MS = 5000;

function limparCelula(valor) {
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
    if (!fs.existsSync(caminho)) return null;
    return fs.readFileSync(caminho, 'utf-8');
  } catch {
    return null;
  }
}

function obterBranchGitAtual(rootDir) {
  try {
    return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd: rootDir,
      encoding: 'utf8',
      timeout: 3000,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
  } catch {
    return '';
  }
}

function parsearAlertaBranches(yamlTexto) {
  const branches = {};
  if (!yamlTexto) return branches;

  let dentroDeBranches = false;
  let branchAtiva = null;

  for (const linha of yamlTexto.split(/\r?\n/)) {
    const semComentario = linha.replace(/\s+#.*$/, '');
    const aparada = semComentario.trim();
    if (!aparada || aparada.startsWith('#')) continue;

    if (/^branches:\s*$/.test(semComentario)) {
      dentroDeBranches = true;
      branchAtiva = null;
      continue;
    }

    if (!dentroDeBranches) continue;

    const matchBranch = semComentario.match(/^\s{2}([^#\s:][^:]*):\s*$/);
    if (matchBranch) {
      branchAtiva = matchBranch[1].trim();
      if (!branches[branchAtiva]) branches[branchAtiva] = [];
      continue;
    }

    const matchIdeia = semComentario.match(/^\s*-\s*(IDEIA-\d+)\b/);
    if (matchIdeia && branchAtiva) {
      const id = matchIdeia[1].trim();
      if (!branches[branchAtiva].includes(id)) {
        branches[branchAtiva].push(id);
      }
    }
  }

  return branches;
}

function parsearMapaIdeias(markdown) {
  const mapa = new Map();
  let ideiasNovasDisponiveis = 0;
  if (!markdown) return { mapa, ideiasNovasDisponiveis };

  for (const linha of markdown.split(/\r?\n/)) {
    if (!/^\|?\s*IDEIA-\d+\s*\|/.test(linha.trim())) continue;
    const cols = dividirLinhaTabela(linha);
    if (!cols || cols.length < 3) continue;

    const id = limparCelula(cols[0]);
    if (!id || mapa.has(id)) continue;

    const titulo = limparCelula(cols[1]);
    const statusBruto = limparCelula(cols[2]);
    const esforco = cols.length >= 4 ? parsearEsforco(cols[3]) : '';
    const branchRaw = cols.length >= 7 ? limparCelula(cols[6]) : '';
    const branchPlanejada = branchRaw && branchRaw !== '—' && branchRaw !== '-' ? branchRaw : '';

    const ehPromovida = /(Promovida|🚀)/i.test(statusBruto);
    const ehNova = /(💡\s*Nova|\bNova\b)/i.test(statusBruto) && !ehPromovida && !/(Descartada|Adiada|Planejada|❌|⏸️|📋)/i.test(statusBruto);
    const ehPlanejada = /(Planejada|📋)/i.test(statusBruto);

    if (ehNova) ideiasNovasDisponiveis += 1;

    mapa.set(id, {
      id,
      titulo,
      status: ehPromovida ? 'Promovida' : (ehPlanejada ? 'Planejada' : (ehNova ? 'Nova' : statusBruto)),
      esforco,
      branchPlanejada,
      ehPromovida
    });
  }

  return { mapa, ideiasNovasDisponiveis };
}

export function criarGerenciadorPacotes({
  rootDir,
  cacheTtlMs = CACHE_TTL_MS,
  obterBranch = () => obterBranchGitAtual(rootDir)
} = {}) {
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

    const alertaPath = path.join(rootDir, '.alerta.yaml');
    const alertaTexto = lerArquivoSeguro(alertaPath);
    const disponivel = alertaTexto !== null;
    const branchAtual = obterBranch() || '';

    const ideiasPath = path.join(rootDir, 'project_docs', 'novas_ideias', 'registro_ideias.md');
    const ideiasTexto = lerArquivoSeguro(ideiasPath) || '';
    const { mapa, ideiasNovasDisponiveis } = parsearMapaIdeias(ideiasTexto);

    const mapaBranches = disponivel ? parsearAlertaBranches(alertaTexto) : {};
    const nomesBranches = Object.keys(mapaBranches);

    let totalIdeiasRestantes = 0;
    const pacotes = nomesBranches.map((branch) => {
      const idsRestantes = mapaBranches[branch] || [];
      const setRestantes = new Set(idsRestantes);

      const ideiasRestantes = idsRestantes.map((id) => {
        const info = mapa.get(id);
        return {
          id,
          titulo: info?.titulo || 'Título não localizado no registro',
          esforco: info?.esforco || '',
          status: info?.status || 'Planejada'
        };
      });

      let promovidas = 0;
      for (const info of mapa.values()) {
        if (info.branchPlanejada === branch && info.ehPromovida && !setRestantes.has(info.id)) {
          promovidas += 1;
        }
      }

      const restantes = ideiasRestantes.length;
      const total = promovidas + restantes;
      const percentual = total > 0 ? Math.round((promovidas / total) * 100) : 0;
      totalIdeiasRestantes += restantes;

      return {
        branch,
        ehBranchAtual: Boolean(branchAtual) && branch === branchAtual,
        ideiasRestantes,
        promovidas,
        restantes,
        total,
        percentual
      };
    });

    // Ordena deixando a branch atual primeiro
    pacotes.sort((a, b) => {
      if (a.ehBranchAtual && !b.ehBranchAtual) return -1;
      if (!a.ehBranchAtual && b.ehBranchAtual) return 1;
      return a.branch.localeCompare(b.branch);
    });

    const resultado = {
      ok: true,
      disponivel,
      atualizadoEm: new Date(agora).toISOString(),
      branchAtual,
      totalPacotes: pacotes.length,
      totalIdeiasRestantes,
      ideiasNovasDisponiveis,
      pacotes
    };

    cache = resultado;
    cacheTimestamp = agora;
    return resultado;
  }

  return { obterEstado, limparCache };
}
