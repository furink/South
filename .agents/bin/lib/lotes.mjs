// Motor Nível 0 dos planos de lotes do /planejar-goal (project_docs/planos/lotes/*.md).
// O status de um lote é sempre calculado a partir do checklist, das ideias e das correções.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { splitFrontmatter } from './recurso_markdown.mjs';
import { parseFrontmatter } from './yaml_subset.mjs';
import {
  carregarChecklist, carregarIdeias, dataISOValida, hojeISO, iconeParaSlug,
  lerRecurso, listarArquivos, statusDoChecklist,
} from './recursos.mjs';

export const DIR_LOTES = path.join('planos', 'lotes');
export const DIR_HISTORICO = 'historico_harness';

export const STATUS_LOTE = Object.freeze({
  pendente: '⬜ Pendente',
  bloqueado: '🔒 Bloqueado',
  em_execucao: '🔄 Em execução',
  em_testes: '🧪 Em Testes',
  pausado: '⏸ Pausado',
  concluido: '✅ Concluído',
  cancelado: '❌ Cancelado',
});

const RE_ITEM = /^(?:REC|IDEIA|BUG)-\d{3}$/;
const RE_NOME = /^\d{4}-\d{2}-\d{2}_[a-z0-9_]+\.md$/;
const CAMPOS = {
  Itens: 'itens',
  'Depende de': 'dependeDe',
  'Iniciado em': 'iniciadoEm',
  'Concluído em': 'concluidoEm',
};
const LIBERAM_DEPENDENTES = ['em_testes', 'concluido', 'cancelado'];

export class LoteError extends Error {
  constructor(message) {
    super(message);
    this.name = 'LoteError';
  }
}

const vazio = (v) => !v || /^[—–-]$/.test(v);
const isoParaBr = (iso) => iso.split('-').reverse().join('-');
const brValida = (s) => /^\d{2}-\d{2}-\d{4}$/.test(s) && dataISOValida(s.split('-').reverse().join('-'));

/** Interpreta o documento. Problemas de formato vão para `erros`, nunca são ignorados. */
export function parsearPlanoLotes(conteudo, arquivo = 'plano.md') {
  const erros = [];
  const { frontmatter, body } = splitFrontmatter(conteudo);
  let meta = {};
  if (frontmatter === null) erros.push('Cabeçalho de metadados ausente.');
  else {
    try {
      meta = parseFrontmatter(frontmatter, arquivo).data;
    } catch (e) {
      erros.push(e.message);
    }
  }

  const lotes = [];
  let lote = null;
  let cerca = null;
  let noPrompt = false;
  let capturando = false;

  for (const linha of body.split(/\r?\n/)) {
    const mCerca = /^(`{3,})(.*)$/.exec(linha);
    if (cerca) {
      if (mCerca && mCerca[1].length >= cerca.length && mCerca[2].trim() === '') {
        cerca = null;
        capturando = false;
      } else if (capturando) lote.prompt.push(linha);
      continue;
    }
    if (mCerca) {
      cerca = mCerca[1];
      capturando = Boolean(lote && noPrompt && lote.prompt.length === 0);
      if (capturando) noPrompt = false;
      continue;
    }
    if (/^##\s/.test(linha)) {
      noPrompt = false;
      const m = /^##\s+Lote\s+(\d+)\s+[—–-]\s+(.+?)\s*$/.exec(linha);
      if (!m && /^##\s+Lote\b/i.test(linha)) erros.push(`Título de lote fora do formato "## Lote N — Título": "${linha}".`);
      lote = m
        ? { numero: Number(m[1]), titulo: m[2], itens: [], dependeDe: [], iniciadoEm: null, concluidoEm: null, prompt: [], campos: new Set() }
        : null;
      if (lote) lotes.push(lote);
      continue;
    }
    if (!lote) continue;
    if (/^###\s/.test(linha)) {
      noPrompt = /^###\s+Prompt\s*$/.test(linha);
      continue;
    }
    const m = /^-\s+\*\*(.+?):\*\*\s*(.*?)\s*$/.exec(linha);
    const chave = m && CAMPOS[m[1]];
    if (!chave) continue;
    if (lote.campos.has(chave)) erros.push(`Lote ${lote.numero}: campo "${m[1]}" repetido.`);
    lote.campos.add(chave);
    if (vazio(m[2])) continue;
    const partes = m[2].split(',').map((p) => p.trim()).filter(Boolean);
    if (chave === 'itens') {
      lote.itens = partes;
      for (const p of partes) if (!RE_ITEM.test(p)) erros.push(`Lote ${lote.numero}: item inválido "${p}".`);
    } else if (chave === 'dependeDe') {
      for (const p of partes) {
        const d = /^Lote\s+(\d+)$/i.exec(p);
        if (d) lote.dependeDe.push(Number(d[1]));
        else erros.push(`Lote ${lote.numero}: dependência inválida "${p}" (use "Lote N").`);
      }
    } else {
      if (!brValida(m[2])) erros.push(`Lote ${lote.numero}: data inválida em "${m[1]}" (use DD-MM-AAAA).`);
      lote[chave] = m[2];
    }
  }
  if (cerca) erros.push('Bloco de código sem fechamento.');

  for (const l of lotes) {
    l.prompt = l.prompt.join('\n').trim();
    for (const [rotulo, chave] of Object.entries(CAMPOS)) {
      if (!l.campos.has(chave)) erros.push(`Lote ${l.numero}: campo "${rotulo}" ausente.`);
    }
    delete l.campos;
  }
  return { meta, lotes, erros };
}

function encontrarCiclo(lotes) {
  const porNumero = new Map(lotes.map((l) => [l.numero, l]));
  const estado = new Map();
  const visitar = (n) => {
    if (estado.get(n) === 'aberto') return true;
    if (estado.has(n) || !porNumero.has(n)) return false;
    estado.set(n, 'aberto');
    const achou = porNumero.get(n).dependeDe.some(visitar);
    estado.set(n, 'fechado');
    return achou;
  };
  return lotes.some((l) => visitar(l.numero));
}

/** Validação completa: formato, itens, dependências e repetição entre lotes. */
export function validarPlano(plano, ctx = null) {
  const erros = [...plano.erros];
  const { meta, lotes } = plano;
  if (meta.tipo !== 'plano_lotes') erros.push('O campo "tipo" deve ser "plano_lotes".');
  for (const c of ['titulo', 'branch']) if (typeof meta[c] !== 'string') erros.push(`Campo "${c}" ausente ou inválido.`);
  for (const c of ['criado', 'atualizado']) if (!dataISOValida(meta[c])) erros.push(`Campo "${c}" deve ser uma data AAAA-MM-DD.`);
  if (lotes.length === 0) erros.push('Nenhum lote encontrado.');

  const numeros = new Set();
  const donos = new Map();
  for (const l of lotes) {
    if (numeros.has(l.numero)) erros.push(`Lote ${l.numero} repetido.`);
    numeros.add(l.numero);
    if (!l.prompt) erros.push(`Lote ${l.numero}: seção "Prompt" ausente ou vazia.`);
    if (l.itens.length && l.concluidoEm) erros.push(`Lote ${l.numero}: "Concluído em" só é permitido em lote sem itens.`);
    for (const item of l.itens) {
      if (donos.has(item)) erros.push(`${item} aparece nos lotes ${donos.get(item)} e ${l.numero}.`);
      donos.set(item, l.numero);
      if (ctx && RE_ITEM.test(item) && statusItem(item, ctx) === null) erros.push(`Lote ${l.numero}: ${item} não encontrado na documentação.`);
    }
  }
  for (const l of lotes) {
    for (const d of l.dependeDe) if (!numeros.has(d)) erros.push(`Lote ${l.numero}: depende do Lote ${d}, que não existe.`);
  }
  if (encontrarCiclo(lotes)) erros.push('Há dependência circular entre lotes.');
  return erros;
}

function carregarCorrecoes(raiz) {
  const mapa = new Map();
  const f = path.join(raiz, 'correcoes', 'registro_correcoes.md');
  if (!fs.existsSync(f)) return mapa;
  for (const l of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = /^\|\s*(BUG-\d{3})\s*\|(.*)$/.exec(l);
    if (!m || mapa.has(m[1])) continue;
    const slug = m[2].split('|').map((c) => iconeParaSlug(c.trim().split(/\s+/)[0])).find(Boolean);
    mapa.set(m[1], slug ?? 'pendente');
  }
  return mapa;
}

/** Fontes de status: checklist, ideias, promoções (IDEIA -> REC) e correções. */
export function carregarContexto(raiz) {
  const promovidas = new Map();
  for (const a of listarArquivos(raiz)) {
    if (a.tipo !== 'especificacao' && a.tipo !== 'implementado') continue;
    const ideias = lerRecurso(a.caminho, a.rel).data?.ideia ?? [];
    for (const i of [ideias].flat()) {
      if (!promovidas.has(i)) promovidas.set(i, new Set());
      promovidas.get(i).add(a.rec);
    }
  }
  return {
    checklist: carregarChecklist(raiz),
    ideias: carregarIdeias(raiz),
    correcoes: carregarCorrecoes(raiz),
    promovidas,
  };
}

/** Status de um item; null quando não existe na documentação. */
export function statusItem(item, ctx) {
  if (item.startsWith('REC-')) return statusDoChecklist(ctx.checklist.get(item));
  if (item.startsWith('BUG-')) return ctx.correcoes.get(item) ?? null;
  const recs = [...(ctx.promovidas.get(item) ?? [])];
  if (recs.length) return combinar(recs.map((r) => statusItem(r, ctx) ?? 'pendente'));
  if (!ctx.ideias.has(item)) return null;
  const texto = ctx.ideias.get(item);
  if (/Descartada/.test(texto)) return 'cancelado';
  if (/Adiada/.test(texto)) return 'pausado';
  return 'pendente';
}

function combinar(todos) {
  const st = todos.filter((s) => s !== 'cancelado');
  if (st.length === 0) return 'cancelado';
  if (st.every((s) => s === 'concluido')) return 'concluido';
  if (st.every((s) => s === 'em_testes' || s === 'concluido')) return 'em_testes';
  if (st.includes('pausado')) return 'pausado';
  return st.some((s) => s !== 'pendente') ? 'em_andamento' : 'pendente';
}

/** Calcula o status de todos os lotes de um plano. */
export function calcularLotes(lotes, ctx) {
  const parciais = lotes.map((l) => {
    const itens = l.itens.map((id) => ({ id, status: statusItem(id, ctx) ?? 'pendente' }));
    const base = itens.length ? combinar(itens.map((i) => i.status)) : (l.concluidoEm ? 'concluido' : 'pendente');
    let status = base;
    if (base === 'em_andamento' || (base === 'pendente' && l.iniciadoEm)) status = 'em_execucao';
    return { ...l, itens, status };
  });
  const porNumero = new Map(parciais.map((l) => [l.numero, l]));
  return parciais.map((l) => {
    const pendencias = l.dependeDe.filter((d) => !LIBERAM_DEPENDENTES.includes(porNumero.get(d)?.status));
    const homologacaoPendente = l.dependeDe.filter((d) => porNumero.get(d)?.status === 'em_testes');
    const status = l.status === 'pendente' && pendencias.length ? 'bloqueado' : l.status;
    return { ...l, status, statusLabel: STATUS_LOTE[status], pendencias, homologacaoPendente };
  });
}

/** Lança LoteError quando o lote não pode ser iniciado. */
export function verificarInicio(plano, lote, { branchAtual, retomar = false, reexecutar = false }) {
  if (branchAtual !== plano.meta.branch) {
    throw new LoteError(`Branch incorreta: o plano usa "${plano.meta.branch}" e a atual é "${branchAtual || 'nenhuma'}".`);
  }
  if (lote.pendencias.length) {
    throw new LoteError(`Lote ${lote.numero} bloqueado: aguarda ${lote.pendencias.map((n) => `Lote ${n}`).join(', ')}.`);
  }
  if (lote.status === 'cancelado') throw new LoteError(`Lote ${lote.numero} cancelado: todos os itens foram cancelados.`);
  if (['em_execucao', 'pausado'].includes(lote.status) && !retomar) {
    throw new LoteError(`Lote ${lote.numero} já está ${lote.statusLabel}${lote.iniciadoEm ? ` desde ${lote.iniciadoEm}` : ''}. Para continuar, use --retomar.`);
  }
  if (['em_testes', 'concluido'].includes(lote.status) && !reexecutar) {
    throw new LoteError(`Lote ${lote.numero} já foi executado (${lote.statusLabel}). Use --reexecutar somente após confirmação explícita do usuário.`);
  }
}

/** Altera campos de um lote e a data de atualização, preservando o restante do texto. */
export function atualizarCamposLote(conteudo, numero, campos, hoje = hojeISO()) {
  const eol = conteudo.includes('\r\n') ? '\r\n' : '\n';
  const linhas = conteudo.split(/\r?\n/);
  let cerca = null;
  let dentro = false;
  let noCabecalho = linhas[0]?.trim() === '---';
  const faltam = new Set(Object.keys(campos));
  for (let i = 0; i < linhas.length; i++) {
    if (noCabecalho) {
      if (i > 0 && linhas[i].trim() === '---') noCabecalho = false;
      else if (/^atualizado:/.test(linhas[i])) linhas[i] = `atualizado: ${hoje}`;
      continue;
    }
    const c = /^(`{3,})(.*)$/.exec(linhas[i]);
    if (cerca) {
      if (c && c[1].length >= cerca.length && c[2].trim() === '') cerca = null;
      continue;
    }
    if (c) { cerca = c[1]; continue; }
    if (/^##\s/.test(linhas[i])) dentro = new RegExp(`^##\\s+Lote\\s+${numero}\\s`).test(linhas[i]);
    if (!dentro) continue;
    const m = /^-\s+\*\*(.+?):\*\*/.exec(linhas[i]);
    if (m && faltam.delete(m[1])) linhas[i] = `- **${m[1]}:** ${campos[m[1]] ?? '—'}`;
  }
  if (faltam.size) throw new LoteError(`Lote ${numero}: campo não encontrado (${[...faltam].join(', ')}).`);
  return linhas.join(eol);
}

function gravarAtomico(arquivo, conteudo) {
  const tmp = `${arquivo}.tmp.${process.pid}`;
  try {
    fs.writeFileSync(tmp, conteudo, 'utf8');
    fs.renameSync(tmp, arquivo);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

const git = (cwd, args) => spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true });

export function obterBranchAtual(cwd) {
  const r = git(cwd, ['branch', '--show-current']);
  return r.status === 0 ? r.stdout.trim() : '';
}

/** Aceita nome ou caminho, sempre restrito ao diretório de lotes. */
export function resolverArquivoPlano(raiz, informado) {
  const nome = path.basename(String(informado || '').replace(/\\/g, '/'));
  const caminho = path.join(raiz, DIR_LOTES, nome);
  if (!RE_NOME.test(nome)) throw new LoteError(`Nome de plano inválido: "${informado}" (use AAAA-MM-DD_objetivo.md).`);
  if (!fs.existsSync(caminho)) throw new LoteError(`Plano não encontrado: ${nome}.`);
  return caminho;
}

/** Lê e calcula um plano; planos inválidos retornam com `valido: false`. */
export function carregarPlano(caminho, ctx) {
  const plano = parsearPlanoLotes(fs.readFileSync(caminho, 'utf8'), path.basename(caminho));
  const erros = validarPlano(plano, ctx);
  const lotes = calcularLotes(plano.lotes, ctx);
  const contam = lotes.filter((l) => l.status !== 'cancelado');
  return {
    arquivo: path.basename(caminho),
    meta: plano.meta,
    valido: erros.length === 0,
    erros,
    lotes,
    resumo: {
      total: contam.length,
      executados: contam.filter((l) => ['em_testes', 'concluido'].includes(l.status)).length,
      concluidos: contam.filter((l) => l.status === 'concluido').length,
    },
    proximo: lotes.find((l) => ['em_execucao', 'pausado'].includes(l.status))?.numero
      ?? lotes.find((l) => l.status === 'pendente')?.numero ?? null,
  };
}

export function listarPlanos(raiz, ctx = null) {
  const dir = path.join(raiz, DIR_LOTES);
  if (!fs.existsSync(dir)) return [];
  const nomes = fs.readdirSync(dir).filter((n) => n.endsWith('.md')).sort();
  if (nomes.length === 0) return [];
  const contexto = ctx ?? carregarContexto(raiz);
  const planos = nomes.map((n) => carregarPlano(path.join(dir, n), contexto));
  const donos = new Map();
  for (const p of planos) {
    if (!RE_NOME.test(p.arquivo)) p.erros.push('Nome de arquivo fora do formato AAAA-MM-DD_objetivo.md.');
    for (const item of p.lotes.flatMap((l) => l.itens)) {
      const outro = donos.get(item.id);
      if (outro && outro !== p) {
        for (const [a, b] of [[p, outro], [outro, p]]) a.erros.push(`${item.id} também pertence ao plano ${b.arquivo}.`);
      } else donos.set(item.id, p);
    }
  }
  for (const p of planos) p.valido = p.erros.length === 0;
  return planos;
}

function abrir(raiz, informado, numero) {
  const caminho = resolverArquivoPlano(raiz, informado);
  const plano = listarPlanos(raiz).find((p) => p.arquivo === path.basename(caminho));
  if (!plano.valido) throw new LoteError(`Plano inválido:\n- ${plano.erros.join('\n- ')}`);
  const lote = plano.lotes.find((l) => l.numero === numero);
  if (numero !== undefined && !lote) throw new LoteError(`Lote ${numero} não existe em ${plano.arquivo}.`);
  return { caminho, plano, lote };
}

export function iniciarLote(raiz, informado, numero, { retomar = false, reexecutar = false, branchAtual = obterBranchAtual(raiz), hoje = hojeISO() } = {}) {
  const { caminho, plano, lote } = abrir(raiz, informado, numero);
  verificarInicio(plano, lote, { branchAtual, retomar, reexecutar });
  const refazer = ['em_testes', 'concluido'].includes(lote.status);
  const campos = { 'Iniciado em': refazer || !lote.iniciadoEm ? isoParaBr(hoje) : lote.iniciadoEm };
  if (refazer) campos['Concluído em'] = null;
  gravarAtomico(caminho, atualizarCamposLote(fs.readFileSync(caminho, 'utf8'), numero, campos, hoje));
  return lote;
}

export function concluirLote(raiz, informado, numero, { hoje = hojeISO() } = {}) {
  const { caminho, lote } = abrir(raiz, informado, numero);
  if (lote.itens.length) throw new LoteError(`Lote ${numero} tem itens: a conclusão vem do status deles na documentação.`);
  if (lote.status !== 'em_execucao') throw new LoteError(`Lote ${numero} não está em execução (${lote.statusLabel}).`);
  gravarAtomico(caminho, atualizarCamposLote(fs.readFileSync(caminho, 'utf8'), numero, { 'Concluído em': isoParaBr(hoje) }, hoje));
}

export function arquivarPlano(raiz, informado) {
  const { caminho, plano } = abrir(raiz, informado);
  const abertos = plano.lotes.filter((l) => !['concluido', 'cancelado'].includes(l.status));
  if (abertos.length) throw new LoteError(`Ainda há lotes em aberto: ${abertos.map((l) => l.numero).join(', ')}.`);
  const destino = path.join(raiz, DIR_HISTORICO, plano.arquivo);
  if (fs.existsSync(destino)) throw new LoteError(`Já existe um arquivo com esse nome em ${DIR_HISTORICO}/.`);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  const r = git(raiz, ['mv', path.resolve(caminho), path.resolve(destino)]);
  if (r.status !== 0) throw new LoteError(`Não foi possível mover o plano (ele já foi versionado?): ${(r.stderr || '').trim()}`);
  return destino;
}
