// Motor Determinístico de Leitura, Escrita Atômica e SSE de Roteiros de Teste (Onda 7 — Nível 0).
// Ativo apenas quando `profile === "enterprise"` em `.agents/nexus.config.json`.
import fs from 'node:fs';
import path from 'node:path';
import { carregarNexusConfig, resolverConfigProjeto } from '../lib/stack_adapters.mjs';
import { resolverPerfil } from '../lib/nexus_profiles.mjs';
import { ESQUEMA, iconeParaSlug, hojeISO } from '../lib/recursos.mjs';
import { splitFrontmatter } from '../lib/recurso_markdown.mjs';
import { parseFrontmatter, serializeFrontmatter } from '../lib/yaml_subset.mjs';

export const STATUS_CT_MAP = Object.freeze({
  pendente: '⏳ Pendente',
  aprovado: '✅ Aprovado',
  reprovado: '❌ Reprovado'
});

function isoParaDDMMYYYY(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
  if (!m) return String(iso || '');
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function semAcentoLower(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Divide uma linha de tabela Markdown preservando pipes escapados (`\|`).
 */
export function splitTabelaMarkdown(linha) {
  const raw = String(linha || '').trim();
  if (!raw.startsWith('|')) return [];
  const semBordas = raw.slice(1, raw.endsWith('|') ? -1 : raw.length);
  const cols = [];
  let atual = '';
  for (let i = 0; i < semBordas.length; i++) {
    const ch = semBordas[i];
    if (ch === '\\' && semBordas[i + 1] === '|') {
      atual += '\\|';
      i++;
      continue;
    }
    if (ch === '|') {
      cols.push(atual.trim());
      atual = '';
      continue;
    }
    atual += ch;
  }
  cols.push(atual.trim());
  return cols;
}

function sanitizarCelulaMarkdown(texto) {
  return String(texto ?? '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\|/g, '/')
    .trim();
}

export function normalizarStatusCtEntrada(valor) {
  const s = semAcentoLower(valor);
  if (s === 'aprovado' || s.includes('aprovado') || String(valor).includes('✅')) return 'aprovado';
  if (s === 'reprovado' || s.includes('reprovado') || String(valor).includes('❌')) return 'reprovado';
  if (s === 'pendente' || s.includes('pendente') || String(valor).includes('⏳') || String(valor).includes('⬜')) {
    return 'pendente';
  }
  return null;
}

export function normalizarStatusCtLeitura(celula) {
  return normalizarStatusCtEntrada(celula) || 'pendente';
}

export function escreverArquivoAtomico(targetPath, conteudo) {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const base = path.basename(targetPath);
  const tmpPath = path.join(dir, `.${base}.tmp.${process.pid}.${Math.random().toString(16).slice(2, 8)}`);
  try {
    fs.writeFileSync(tmpPath, conteudo, 'utf-8');
    fs.renameSync(tmpPath, targetPath);
  } catch {
    fs.writeFileSync(targetPath, conteudo, 'utf-8');
  } finally {
    if (fs.existsSync(tmpPath)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {}
    }
  }
}

/**
 * Verifica se a funcionalidade de QA Homologação está habilitada (somente perfil enterprise).
 */
export function resolverConfigQa(rootDir) {
  const config = carregarNexusConfig(rootDir);
  let perfil;
  try {
    perfil = resolverPerfil(config);
  } catch {
    perfil = resolverPerfil({});
  }
  if (perfil.nome !== 'enterprise') {
    return { habilitado: false, perfil: perfil.nome, docsDir: null, docsAbs: null };
  }
  const projeto = resolverConfigProjeto(config);
  const docsDir = projeto.docsDir || 'project_docs';
  const docsAbs = path.join(rootDir, docsDir);
  return {
    habilitado: true,
    perfil: 'enterprise',
    docsDir,
    docsAbs
  };
}

function localizarIndiceSecao(linhas, regexHeading) {
  return linhas.findIndex((l) => regexHeading.test(l));
}

function localizarTabelaNaSecao(linhas, startIdx) {
  const ini = Math.max(0, startIdx);
  for (let i = ini; i < linhas.length; i++) {
    if (i > ini && /^##\s+/.test(linhas[i])) break;
    if (/^\s*\|/.test(linhas[i]) && i + 1 < linhas.length && /^\s*\|[\s:|-]+\|\s*$/.test(linhas[i + 1])) {
      const headerCols = splitTabelaMarkdown(linhas[i]);
      let endIdx = i + 2;
      while (endIdx < linhas.length && /^\s*\|/.test(linhas[endIdx])) {
        endIdx++;
      }
      return {
        headerIdx: i,
        sepIdx: i + 1,
        dataStartIdx: i + 2,
        dataEndIdx: endIdx, // exclusivo
        headerCols
      };
    }
  }
  return null;
}

function localizarTabelaCts(linhas) {
  const secIdx = localizarIndiceSecao(linhas, /^##\s+(?:\d+\.\s*)?Roteiro de Testes Funcionais/i);
  if (secIdx >= 0) {
    const t = localizarTabelaNaSecao(linhas, secIdx + 1);
    if (t) return t;
  }
  // Fallback: primeira tabela no documento contendo linhas CT-XX
  for (let i = 0; i < linhas.length - 2; i++) {
    if (/^\s*\|/.test(linhas[i]) && /^\s*\|[\s:|-]+\|\s*$/.test(linhas[i + 1])) {
      const t = localizarTabelaNaSecao(linhas, i);
      if (t) {
        for (let r = t.dataStartIdx; r < t.dataEndIdx; r++) {
          if (/\bCT-\d+\b/i.test(linhas[r])) return t;
        }
      }
    }
  }
  return null;
}

function mapearColunasTabelaCts(headerCols) {
  let idCol = 0;
  let cenarioCol = 1;
  let procCol = -1;
  let espCol = -1;
  let statusCol = Math.max(0, headerCols.length - 1);

  headerCols.forEach((h, idx) => {
    const norm = semAcentoLower(h);
    if (norm === '#' || norm === 'id' || norm === 'ct') idCol = idx;
    else if (norm.includes('cenario')) cenarioCol = idx;
    else if (norm.includes('procedimento') || norm.includes('passos')) procCol = idx;
    else if (norm.includes('esperado') || norm.includes('resultado')) espCol = idx;
    else if (norm.includes('status') || norm.includes('situacao')) statusCol = idx;
  });

  if (espCol === -1) {
    espCol = procCol >= 0 ? Math.min(procCol + 1, statusCol) : Math.min(2, statusCol);
  }
  return { idCol, cenarioCol, procCol, espCol, statusCol };
}

/**
 * Faz parsing cirúrgico do arquivo testes.md (frontmatter, CTs da Seção 2 e registros da Seção 3).
 */
export function parsearTestesMarkdown(conteudo, fileLabel = 'testes.md') {
  const eol = String(conteudo || '').includes('\r\n') ? '\r\n' : '\n';
  const { frontmatter, body } = splitFrontmatter(String(conteudo || ''));
  let fmData = {};
  if (frontmatter) {
    try {
      fmData = parseFrontmatter(frontmatter, fileLabel).data || {};
    } catch {
      fmData = {};
    }
  }

  const linhas = body.split(/\r?\n/);
  const tabelaCts = localizarTabelaCts(linhas);
  const cts = [];

  if (tabelaCts) {
    const colsMap = mapearColunasTabelaCts(tabelaCts.headerCols);
    for (let i = tabelaCts.dataStartIdx; i < tabelaCts.dataEndIdx; i++) {
      const cells = splitTabelaMarkdown(linhas[i]);
      if (cells.length === 0) continue;
      const rawId = (cells[colsMap.idCol] || '').replace(/\*\*/g, '').trim();
      const idMatch = rawId.match(/^(CT-\d+)$/i);
      if (!idMatch) continue;
      const status = normalizarStatusCtLeitura(cells[colsMap.statusCol] || '');
      cts.push({
        id: idMatch[1].toUpperCase(),
        cenario: cells[colsMap.cenarioCol] || '',
        procedimento: colsMap.procCol >= 0 ? (cells[colsMap.procCol] || '') : null,
        resultadoEsperado: cells[colsMap.espCol] || '',
        status,
        statusLabel: STATUS_CT_MAP[status]
      });
    }
  }

  const sec3Idx = localizarIndiceSecao(linhas, /^##\s+(?:\d+\.\s*)?Registro de Execu[cç][aã]o/i);
  const registros = [];
  if (sec3Idx >= 0) {
    const tabelaReg = localizarTabelaNaSecao(linhas, sec3Idx + 1);
    if (tabelaReg) {
      for (let i = tabelaReg.dataStartIdx; i < tabelaReg.dataEndIdx; i++) {
        const cells = splitTabelaMarkdown(linhas[i]);
        if (cells.length < 2) continue;
        if (cells[0] === '—' || /aguardando execu/i.test(cells[1] || '')) continue;
        registros.push({
          data: cells[0] || '',
          apontamento: cells[1] || '',
          ajuste: cells[2] || '',
          status: cells[3] || ''
        });
      }
    }
  }

  const total = cts.length;
  const aprovados = cts.filter((c) => c.status === 'aprovado').length;
  const reprovados = cts.filter((c) => c.status === 'reprovado').length;
  const pendentes = total - aprovados - reprovados;
  const statusHomologacao = fmData.status_homologacao === 'homologado' ? 'homologado' : 'em_testes';

  return {
    eol,
    frontmatter: fmData,
    statusHomologacao,
    inicioTestes: fmData.inicio_testes || null,
    conclusaoTestes: fmData.conclusao_testes || null,
    atualizado: fmData.atualizado || null,
    cts,
    registros,
    resumo: {
      total,
      aprovados,
      pendentes,
      reprovados,
      percentualAprovado: total > 0 ? Math.round((aprovados / total) * 100) : 0,
      prontoParaHomologar: total > 0 && aprovados === total && statusHomologacao !== 'homologado'
    }
  };
}

function atualizarFrontmatterTestesTexto(conteudo, alteracoes = {}, fileLabel = 'testes.md') {
  const eol = conteudo.includes('\r\n') ? '\r\n' : '\n';
  const { frontmatter, body } = splitFrontmatter(conteudo);
  if (!frontmatter) return conteudo;
  let parsed;
  try {
    parsed = parseFrontmatter(frontmatter, fileLabel);
  } catch {
    return conteudo;
  }
  const merged = { ...parsed.data, ...alteracoes };
  const ordem = ESQUEMA.testes.ordem;
  const pares = [];
  const usados = new Set();
  for (const k of ordem) {
    if (merged[k] !== undefined && merged[k] !== null && merged[k] !== '') {
      pares.push([k, merged[k]]);
      usados.add(k);
    }
  }
  for (const k of parsed.keys) {
    if (!usados.has(k) && merged[k] !== undefined) {
      pares.push([k, merged[k]]);
    }
  }
  const novoFm = serializeFrontmatter(pares, eol);
  return novoFm + body;
}

function inserirLinhaSecao3Linhas(linhas, { data, apontamento, ajuste = '—', status = '🔄 Em Ajuste' }) {
  const sec3Idx = localizarIndiceSecao(linhas, /^##\s+(?:\d+\.\s*)?Registro de Execu[cç][aã]o/i);
  if (sec3Idx < 0) return false;
  const tabela = localizarTabelaNaSecao(linhas, sec3Idx + 1);
  if (!tabela) return false;

  const novaLinha = `| ${sanitizarCelulaMarkdown(data)} | ${sanitizarCelulaMarkdown(apontamento)} | ${sanitizarCelulaMarkdown(ajuste)} | ${sanitizarCelulaMarkdown(status)} |`;

  // Se houver apenas o placeholder "Aguardando execução...", substitui-o
  for (let i = tabela.dataStartIdx; i < tabela.dataEndIdx; i++) {
    const cells = splitTabelaMarkdown(linhas[i]);
    if (cells.length >= 2 && (cells[0] === '—' || /aguardando execu/i.test(cells[1] || ''))) {
      linhas.splice(i, 1, novaLinha);
      return true;
    }
  }

  linhas.splice(tabela.dataEndIdx, 0, novaLinha);
  return true;
}

/**
 * Atualiza exclusivamente o status de um CT-XX e, opcionalmente, acrescenta apontamento na Seção 3.
 */
export function atualizarStatusCtMarkdown(conteudo, { ctId, status, observacao = '', hojeIso = hojeISO(), fileLabel = 'testes.md' }) {
  const statusNorm = normalizarStatusCtEntrada(status);
  if (!statusNorm) {
    throw new Error(`Status inválido para cenário de teste: "${status}". Use pendente, aprovado ou reprovado.`);
  }
  const ctAlvo = String(ctId || '').trim().toUpperCase();
  if (!/^CT-\d+$/i.test(ctAlvo)) {
    throw new Error(`Identificador de cenário inválido: "${ctId}". Esperado formato CT-XX.`);
  }

  const comFm = atualizarFrontmatterTestesTexto(conteudo, { atualizado: hojeIso }, fileLabel);
  const eol = comFm.includes('\r\n') ? '\r\n' : '\n';
  const { frontmatter, body } = splitFrontmatter(comFm);
  const linhas = body.split(/\r?\n/);

  const tabela = localizarTabelaCts(linhas);
  if (!tabela) {
    throw new Error('Tabela de Roteiro de Testes Funcionais não encontrada em testes.md.');
  }
  const colsMap = mapearColunasTabelaCts(tabela.headerCols);

  let encontrou = false;
  for (let i = tabela.dataStartIdx; i < tabela.dataEndIdx; i++) {
    const cells = splitTabelaMarkdown(linhas[i]);
    if (cells.length === 0) continue;
    const rawId = (cells[colsMap.idCol] || '').replace(/\*\*/g, '').trim().toUpperCase();
    if (rawId === ctAlvo) {
      while (cells.length <= colsMap.statusCol) cells.push('');
      cells[colsMap.statusCol] = STATUS_CT_MAP[statusNorm];
      linhas[i] = `| ${cells.join(' | ')} |`;
      encontrou = true;
      break;
    }
  }

  if (!encontrou) {
    throw new Error(`Cenário ${ctAlvo} não encontrado na tabela de testes.`);
  }

  const obsLimpa = typeof observacao === 'string' ? observacao.trim() : '';
  if (obsLimpa) {
    const dataBr = isoParaDDMMYYYY(hojeIso);
    const rotuloStatus = statusNorm === 'reprovado' ? '❌ Reprovado' : (statusNorm === 'aprovado' ? '✅ Aprovado' : '⏳ Pendente');
    inserirLinhaSecao3Linhas(linhas, {
      data: dataBr,
      apontamento: `${ctAlvo}: ${obsLimpa}`,
      ajuste: 'Aguardando ajuste',
      status: rotuloStatus
    });
  }

  return (frontmatter || '') + linhas.join(eol);
}

/**
 * Grava a homologação explícita no testes.md após validar 100% dos CTs aprovados.
 */
export function homologarTestesMarkdown(conteudo, { hojeIso = hojeISO(), fileLabel = 'testes.md' } = {}) {
  const parsed = parsearTestesMarkdown(conteudo, fileLabel);
  if (parsed.cts.length === 0) {
    throw new Error('O roteiro não possui cenários de teste (CT-XX) para homologar.');
  }
  const naoAprovados = parsed.cts.filter((c) => c.status !== 'aprovado');
  if (naoAprovados.length > 0) {
    const ids = naoAprovados.map((c) => c.id).join(', ');
    throw new Error(`Homologação bloqueada: todos os cenários precisam estar aprovados (pendências em: ${ids}).`);
  }

  const dataBr = isoParaDDMMYYYY(hojeIso);
  const comFm = atualizarFrontmatterTestesTexto(
    conteudo,
    {
      status_homologacao: 'homologado',
      conclusao_testes: hojeIso,
      atualizado: hojeIso
    },
    fileLabel
  );

  const eol = comFm.includes('\r\n') ? '\r\n' : '\n';
  const { frontmatter, body } = splitFrontmatter(comFm);
  const linhas = body.split(/\r?\n/);

  if (parsed.statusHomologacao !== 'homologado') {
    inserirLinhaSecao3Linhas(linhas, {
      data: dataBr,
      apontamento: 'Homologação final concluída pelo usuário via Prancheta QA',
      ajuste: `Todos os ${parsed.cts.length} cenários validados e aprovados`,
      status: '✅ Homologado'
    });
  }

  return {
    conteudo: (frontmatter || '') + linhas.join(eol),
    dataBr,
    totalCts: parsed.cts.length
  };
}

function extrairRecursosEmTestesChecklist(checklistPath) {
  const resultado = new Map(); // recId -> { rec, titulo }
  if (!fs.existsSync(checklistPath)) return resultado;
  const raw = fs.readFileSync(checklistPath, 'utf-8');
  const linhas = raw.split(/\r?\n/);
  let emDev = false;
  for (const linha of linhas) {
    if (/^##\s+Recursos\s+—\s+Em Desenvolvimento/i.test(linha)) {
      emDev = true;
      continue;
    }
    if (emDev && /^##\s+/.test(linha)) break;
    if (!emDev) continue;

    const m = /^\|\s*(REC-\d{3})\s*\|/.exec(linha);
    if (!m) continue;
    const cols = splitTabelaMarkdown(linha);
    const statusCol = cols[2] || '';
    if (statusCol.includes('🧪') || iconeParaSlug(statusCol) === 'em_testes') {
      resultado.set(m[1].toUpperCase(), {
        rec: m[1].toUpperCase(),
        titulo: cols[1] || m[1].toUpperCase()
      });
    }
  }
  return resultado;
}

function listarPastasNovosRecursos(docsAbs) {
  const nrDir = path.join(docsAbs, 'novos_recursos');
  const mapa = new Map(); // REC-XXX -> { dirNome, dirAbs }
  if (!fs.existsSync(nrDir)) return mapa;
  for (const entry of fs.readdirSync(nrDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === '_backup') continue;
    const m = /^rec_(\d{3})_/i.exec(entry.name);
    if (m) {
      mapa.set(`REC-${m[1]}`, {
        dirNome: entry.name,
        dirAbs: path.join(nrDir, entry.name)
      });
    }
  }
  return mapa;
}

/**
 * Descobre todos os roteiros de teste em fase 🧪 Em Testes (somente perfil enterprise).
 */
export function descobrirRoteirosEmTestes(rootDir) {
  const cfg = resolverConfigQa(rootDir);
  if (!cfg.habilitado) {
    return {
      habilitado: false,
      perfil: cfg.perfil,
      atualizadoEm: new Date().toISOString(),
      roteiros: [],
      resumo: { totalRecursos: 0, totalCts: 0, aprovados: 0, pendentes: 0, reprovados: 0 }
    };
  }

  const { docsAbs } = cfg;
  const checklistPath = path.join(docsAbs, 'checklist_master.md');
  const emTestesChecklist = extrairRecursosEmTestesChecklist(checklistPath);
  const pastasRec = listarPastasNovosRecursos(docsAbs);

  const candidatos = new Map(); // recId -> { dirNome, dirAbs, tituloChecklist }
  for (const [recId, info] of emTestesChecklist.entries()) {
    const pasta = pastasRec.get(recId);
    if (pasta) {
      candidatos.set(recId, { ...pasta, tituloChecklist: info.titulo });
    }
  }

  // Fallback por frontmatter status_homologacao: em_testes
  for (const [recId, pasta] of pastasRec.entries()) {
    if (candidatos.has(recId)) continue;
    const testesPath = path.join(pasta.dirAbs, 'testes.md');
    if (!fs.existsSync(testesPath)) continue;
    try {
      const raw = fs.readFileSync(testesPath, 'utf-8');
      const { frontmatter } = splitFrontmatter(raw);
      if (!frontmatter) continue;
      const fm = parseFrontmatter(frontmatter, testesPath).data || {};
      if (fm.status_homologacao === 'em_testes') {
        candidatos.set(recId, { ...pasta, tituloChecklist: fm.titulo || recId });
      }
    } catch {}
  }

  const roteiros = [];
  const chavesOrdenadas = Array.from(candidatos.keys()).sort();
  for (const recId of chavesOrdenadas) {
    const info = candidatos.get(recId);
    const testesPath = path.join(info.dirAbs, 'testes.md');
    if (!fs.existsSync(testesPath)) continue;
    const espPath = path.join(info.dirAbs, 'especificacao.md');
    const raw = fs.readFileSync(testesPath, 'utf-8');
    const parsed = parsearTestesMarkdown(raw, testesPath);

    roteiros.push({
      rec: recId,
      titulo: parsed.frontmatter.titulo || info.tituloChecklist || recId,
      dirNome: info.dirNome,
      testesPathRel: path.relative(rootDir, testesPath).replace(/\\/g, '/'),
      especificacaoPathRel: fs.existsSync(espPath)
        ? path.relative(rootDir, espPath).replace(/\\/g, '/')
        : null,
      statusHomologacao: parsed.statusHomologacao,
      inicioTestes: parsed.inicioTestes,
      conclusaoTestes: parsed.conclusaoTestes,
      atualizado: parsed.atualizado,
      ideia: Array.isArray(parsed.frontmatter.ideia) ? parsed.frontmatter.ideia : [],
      rf: Array.isArray(parsed.frontmatter.rf) ? parsed.frontmatter.rf : [],
      cts: parsed.cts,
      registros: parsed.registros,
      resumo: parsed.resumo
    });
  }

  const resumo = roteiros.reduce(
    (acc, r) => {
      acc.totalRecursos += 1;
      acc.totalCts += r.resumo.total;
      acc.aprovados += r.resumo.aprovados;
      acc.pendentes += r.resumo.pendentes;
      acc.reprovados += r.resumo.reprovados;
      return acc;
    },
    { totalRecursos: 0, totalCts: 0, aprovados: 0, pendentes: 0, reprovados: 0 }
  );

  return {
    habilitado: true,
    perfil: 'enterprise',
    atualizadoEm: new Date().toISOString(),
    roteiros,
    resumo
  };
}

/**
 * Cria o gerenciador de QA com watchers Nível 0 e operações atômicas para o servidor SSE.
 */
export function criarGerenciadorQaHomologacao({
  rootDir,
  enableWatchers = true,
  onQaUpdate = () => {}
} = {}) {
  let checklistWatcher = null;
  let novosRecursosWatcher = null;
  let debounceTimer = null;
  let watchersAtivos = false;
  let cacheEstado = null;
  let ignorarWatcherAte = 0;

  function calcularResumoGeral(roteiros) {
    return roteiros.reduce(
      (acc, r) => {
        acc.totalRecursos += 1;
        acc.totalCts += r.resumo.total;
        acc.aprovados += r.resumo.aprovados;
        acc.pendentes += r.resumo.pendentes;
        acc.reprovados += r.resumo.reprovados;
        return acc;
      },
      { totalRecursos: 0, totalCts: 0, aprovados: 0, pendentes: 0, reprovados: 0 }
    );
  }

  function obterEstado({ forcar = false } = {}) {
    if (!forcar && cacheEstado) return cacheEstado;
    cacheEstado = descobrirRoteirosEmTestes(rootDir);
    return cacheEstado;
  }

  function atualizarRoteiroNoCache(recId, testesAbs, conteudoAtualizado) {
    const base = obterEstado();
    const idx = base.roteiros.findIndex((r) => r.rec === recId);
    if (idx < 0) {
      return obterEstado({ forcar: true });
    }
    const anterior = base.roteiros[idx];
    const parsed = parsearTestesMarkdown(conteudoAtualizado, testesAbs);
    const roteiroAtualizado = {
      ...anterior,
      titulo: parsed.frontmatter.titulo || anterior.titulo || recId,
      statusHomologacao: parsed.statusHomologacao,
      inicioTestes: parsed.inicioTestes,
      conclusaoTestes: parsed.conclusaoTestes,
      atualizado: parsed.atualizado,
      cts: parsed.cts,
      registros: parsed.registros,
      resumo: parsed.resumo
    };
    const roteiros = base.roteiros.slice();
    roteiros[idx] = roteiroAtualizado;
    cacheEstado = {
      ...base,
      atualizadoEm: new Date().toISOString(),
      roteiros,
      resumo: calcularResumoGeral(roteiros)
    };
    return cacheEstado;
  }

  function localizarTestesRecurso(rec) {
    const cfg = resolverConfigQa(rootDir);
    if (!cfg.habilitado) {
      const err = new Error('Homologação interativa de QA está disponível apenas no perfil enterprise.');
      err.statusHttp = 403;
      throw err;
    }
    const recId = String(rec || '').trim().toUpperCase();
    if (!/^REC-\d{3}$/.test(recId)) {
      const err = new Error(`Identificador de recurso inválido: "${rec}". Esperado REC-XXX.`);
      err.statusHttp = 400;
      throw err;
    }
    let estado = obterEstado();
    let encontrado = estado.roteiros.find((r) => r.rec === recId);
    if (!encontrado) {
      estado = obterEstado({ forcar: true });
      encontrado = estado.roteiros.find((r) => r.rec === recId);
    }
    if (!encontrado) {
      const err = new Error(`Roteiro de testes em andamento não encontrado para ${recId}.`);
      err.statusHttp = 404;
      throw err;
    }
    const testesAbs = path.join(rootDir, encontrado.testesPathRel);
    return { recId, encontrado, testesAbs };
  }

  function atualizarCt({ rec, ctId, status, observacao = '' }) {
    const { recId, testesAbs } = localizarTestesRecurso(rec);
    const original = fs.readFileSync(testesAbs, 'utf-8');
    const atualizado = atualizarStatusCtMarkdown(original, {
      ctId,
      status,
      observacao,
      hojeIso: hojeISO(),
      fileLabel: testesAbs
    });
    ignorarWatcherAte = Date.now() + 450;
    escreverArquivoAtomico(testesAbs, atualizado);
    const estado = atualizarRoteiroNoCache(recId, testesAbs, atualizado);
    onQaUpdate(estado);
    return {
      ok: true,
      rec: recId,
      roteiro: estado.roteiros.find((r) => r.rec === recId) || null,
      estado
    };
  }

  function homologar({ rec }) {
    const { recId, testesAbs } = localizarTestesRecurso(rec);
    const original = fs.readFileSync(testesAbs, 'utf-8');
    let res;
    try {
      res = homologarTestesMarkdown(original, { hojeIso: hojeISO(), fileLabel: testesAbs });
    } catch (err) {
      err.statusHttp = 400;
      throw err;
    }
    ignorarWatcherAte = Date.now() + 450;
    escreverArquivoAtomico(testesAbs, res.conteudo);
    const estado = atualizarRoteiroNoCache(recId, testesAbs, res.conteudo);
    onQaUpdate(estado);
    return {
      ok: true,
      rec: recId,
      dataDDMMYYYY: res.dataBr,
      promptConclusao: `Concluir ${recId} (Fase 3) — homologado via Prancheta QA em ${res.dataBr}`,
      roteiro: estado.roteiros.find((r) => r.rec === recId) || null,
      estado
    };
  }

  function agendarNotificacao() {
    if (Date.now() < ignorarWatcherAte) return;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      if (Date.now() < ignorarWatcherAte) return;
      onQaUpdate(obterEstado({ forcar: true }));
    }, 180);
  }

  const cfgInicial = resolverConfigQa(rootDir);
  if (enableWatchers && cfgInicial.habilitado && cfgInicial.docsAbs) {
    watchersAtivos = true;
    const checklistPath = path.join(cfgInicial.docsAbs, 'checklist_master.md');
    const nrDir = path.join(cfgInicial.docsAbs, 'novos_recursos');
    try {
      if (fs.existsSync(checklistPath)) {
        checklistWatcher = fs.watch(checklistPath, () => agendarNotificacao());
      }
    } catch {
      checklistWatcher = null;
    }
    try {
      if (fs.existsSync(nrDir)) {
        novosRecursosWatcher = fs.watch(nrDir, { recursive: true }, (_ev, fname) => {
          if (!fname || String(fname).toLowerCase().includes('testes.md')) {
            agendarNotificacao();
          }
        });
      }
    } catch {
      novosRecursosWatcher = null;
    }
  }

  function dispose() {
    clearTimeout(debounceTimer);
    if (checklistWatcher) {
      try { checklistWatcher.close(); } catch {}
      checklistWatcher = null;
    }
    if (novosRecursosWatcher) {
      try { novosRecursosWatcher.close(); } catch {}
      novosRecursosWatcher = null;
    }
    watchersAtivos = false;
  }

  return {
    obterEstado: () => obterEstado(),
    atualizarCt,
    homologar,
    recarregar: () => {
      const est = obterEstado({ forcar: true });
      onQaUpdate(est);
      return est;
    },
    dispose
  };
}
