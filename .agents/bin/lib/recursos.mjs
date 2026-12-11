// Biblioteca compartilhada dos scripts de frontmatter (conversão, V11 e sync:status).
// Esquema definido em project_docs/convencoes.md, seção 2.1. Sem dependências.

import fs from 'fs';
import path from 'path';
import { splitFrontmatter } from './recurso_markdown.mjs';
import { parseFrontmatter } from './yaml_subset.mjs';

export const TIPOS = ['especificacao', 'plano', 'testes', 'implementado'];

export const NOME_ARQUIVO = {
  especificacao: 'especificacao.md',
  plano: 'plano_desenvolvimento.md',
  testes: 'testes.md',
};

/** Campos por tipo, na ordem de gravação. `obrig`: obrigatórios; `opc`: opcionais. */
export const ESQUEMA = {
  especificacao: { ordem: ['tipo', 'rec', 'titulo', 'ideia', 'rf', 'tags', 'status', 'criado', 'atualizado', 'renumerado_de'], obrig: ['tipo', 'rec', 'titulo', 'ideia', 'status', 'criado'] },
  plano: { ordem: ['tipo', 'rec', 'titulo', 'tags', 'criado', 'atualizado', 'renumerado_de'], obrig: ['tipo', 'rec', 'criado'] },
  testes: { ordem: ['tipo', 'rec', 'titulo', 'ideia', 'rf', 'tags', 'status_homologacao', 'inicio_testes', 'conclusao_testes', 'atualizado'], obrig: ['tipo', 'rec', 'ideia', 'status_homologacao', 'inicio_testes'] },
  implementado: { ordem: ['tipo', 'rec', 'titulo', 'ideia', 'rf', 'tags', 'inicio', 'conclusao', 'versao', 'renumerado_de'], obrig: ['tipo', 'rec', 'titulo', 'ideia', 'conclusao'] },
};

export const CAMPOS_LISTA = new Set(['ideia', 'rf', 'tags']);
export const CAMPOS_DATA = ['criado', 'atualizado', 'inicio', 'conclusao', 'inicio_testes', 'conclusao_testes'];
export const STATUS_RECURSO = ['pendente', 'em_andamento', 'em_testes', 'concluido', 'pausado', 'cancelado'];
export const STATUS_HOMOLOGACAO = ['em_testes', 'homologado'];

export const RE_REC = /^REC-\d{3}$/;
export const RE_IDEIA = /^IDEIA-\d{3}$/;
export const RE_RF = /^RF-\d{3}(\.\d+)?$/;

/** Ícone do checklist (sem seletor de variação) -> slug. */
const ICONE_SLUG = { '⬜': 'pendente', '🔄': 'em_andamento', '🧪': 'em_testes', '✅': 'concluido', '⏸': 'pausado', '❌': 'cancelado' };

export function iconeParaSlug(icone) {
  const limpo = String(icone).replace(/️/g, '').trim();
  return ICONE_SLUG[limpo] ?? null;
}

export function resolverRaiz(args = process.argv, alvoCaminho = null) {
  const i = args.indexOf('--root');
  if (i >= 0 && args[i + 1]) return path.resolve(args[i + 1]);
  if (alvoCaminho) {
    let cur = path.resolve(alvoCaminho);
    try {
      if (fs.existsSync(cur) && !fs.statSync(cur).isDirectory()) {
        cur = path.dirname(cur);
      }
      while (cur && cur !== path.dirname(cur)) {
        if (fs.existsSync(path.join(cur, 'checklist_master.md'))) {
          return cur;
        }
        cur = path.dirname(cur);
      }
    } catch {}
  }
  return path.resolve('project_docs');
}

/**
 * Validação e parsing estrito de argumentos de CLI.
 */
export function parseCliArgs(argv, { flagsValidas = [], opcoesComValor = [], aceitaPosicional = true, uso = '' } = {}) {
  const posicional = [];
  const opcoes = new Map();
  const flags = new Set();
  const validasSet = new Set([...flagsValidas, ...opcoesComValor]);

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') continue;
    if (arg.startsWith('--')) {
      if (!validasSet.has(arg)) {
        console.error(`ERRO: Argumento desconhecido: "${arg}"\nUso: ${uso}`);
        process.exit(2);
      }
      if (opcoesComValor.includes(arg)) {
        const val = argv[i + 1];
        if (!val || val.startsWith('--')) {
          console.error(`ERRO: A opção "${arg}" requer um valor.\nUso: ${uso}`);
          process.exit(2);
        }
        opcoes.set(arg, val);
        i++;
      } else {
        flags.add(arg);
      }
    } else {
      if (!aceitaPosicional) {
        console.error(`ERRO: Argumento posicional inesperado: "${arg}"\nUso: ${uso}`);
        process.exit(2);
      }
      posicional.push(arg);
    }
  }

  return { flags, opcoes, posicional };
}

/**
 * Retorna os arquivos em escopo com base nos argumentos (--dir, arquivo avulso ou todos).
 */
export function resolverArquivosEscopo(raiz, { posicional = [], dir = null, filtroTipo = null } = {}) {
  if (posicional.length > 0) {
    const out = [];
    for (const pos of posicional) {
      const abs = path.resolve(pos);
      if (!fs.existsSync(abs)) {
        console.error(`ERRO: Arquivo não encontrado: "${pos}"`);
        process.exit(2);
      }
      const st = fs.statSync(abs);
      if (st.isDirectory()) {
        const todos = listarArquivos(raiz, filtroTipo);
        const sub = todos.filter(a => path.resolve(a.caminho).startsWith(abs));
        out.push(...sub);
      } else {
        const nome = path.basename(abs);
        let tipo = null;
        let num = null;
        for (const [t, n] of Object.entries(NOME_ARQUIVO)) {
          if (nome === n) { tipo = t; break; }
        }
        if (!tipo) {
          const m = /^rec_(\d{3})_.*\.md$/.exec(nome);
          if (m) { tipo = 'implementado'; num = m[1]; }
        }
        if (!num) {
          const dirNome = path.basename(path.dirname(abs));
          const m = /^rec_(\d{3})_/.exec(dirNome);
          if (m) num = m[1];
        }
        if (!tipo || !num) {
          console.error(`ERRO: O arquivo "${pos}" não foi reconhecido como um arquivo de recurso válido.`);
          process.exit(2);
        }
        if (!filtroTipo || tipo === filtroTipo) {
          out.push({
            tipo,
            caminho: abs,
            rel: path.relative(raiz, abs).split(path.sep).join('/'),
            num,
            rec: `REC-${num}`
          });
        }
      }
    }
    return out;
  }

  if (dir) {
    const absDir = path.resolve(dir);
    if (!fs.existsSync(absDir) || !fs.statSync(absDir).isDirectory()) {
      console.error(`ERRO: Diretório não encontrado: "${dir}"`);
      process.exit(2);
    }
    const todos = listarArquivos(raiz, filtroTipo);
    return todos.filter(a => path.resolve(a.caminho).startsWith(absDir));
  }

  return listarArquivos(raiz, filtroTipo);
}

export function hojeISO() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Valida data ISO de calendário (YYYY-MM-DD). */
export function dataISOValida(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '');
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** Lista os arquivos de recurso em escopo (fora de _backup/ e README). */
export function listarArquivos(raiz, filtroTipo = null) {
  const out = [];
  const nr = path.join(raiz, 'novos_recursos');
  if (fs.existsSync(nr)) {
    for (const d of fs.readdirSync(nr).sort()) {
      const m = /^rec_(\d{3})_/.exec(d);
      if (!m || !fs.statSync(path.join(nr, d)).isDirectory()) continue;
      for (const tipo of ['especificacao', 'plano', 'testes']) {
        const f = path.join(nr, d, NOME_ARQUIVO[tipo]);
        if (fs.existsSync(f)) out.push({ tipo, caminho: f, rel: path.relative(raiz, f).split(path.sep).join('/'), num: m[1], rec: `REC-${m[1]}` });
      }
    }
  }
  const ri = path.join(raiz, 'recursos_implementados');
  if (fs.existsSync(ri)) {
    for (const f of fs.readdirSync(ri).sort()) {
      const m = /^rec_(\d{3})_.*\.md$/.exec(f);
      if (!m) continue;
      const caminho = path.join(ri, f);
      out.push({ tipo: 'implementado', caminho, rel: path.relative(raiz, caminho).split(path.sep).join('/'), num: m[1], rec: `REC-${m[1]}` });
    }
  }
  return filtroTipo ? out.filter(a => a.tipo === filtroTipo) : out;
}

/** Lê o checklist: Map REC -> { secao, icone, slug, linha }. */
export function carregarChecklist(raiz) {
  const f = path.join(raiz, 'checklist_master.md');
  const linhas = fs.readFileSync(f, 'utf8').split(/\r?\n/);
  const mapa = new Map();
  let secao = null;
  linhas.forEach((l, i) => {
    const h = /^##\s+(.*)$/.exec(l);
    if (h) {
      const t = h[1];
      if (/^Recursos\s+—\s+Em Desenvolvimento/.test(t)) secao = 'em_desenvolvimento';
      else if (/^Recursos\s+—\s+Implementados/.test(t)) secao = 'implementados';
      else if (/^Recursos\s+—\s+Cancelados/.test(t)) secao = 'cancelados';
      else secao = null;
      return;
    }
    if (!secao) return;
    const m = /^\|\s*(REC-\d{3})\s*\|(.*)$/.exec(l);
    if (!m) return;
    const cel = m[2].split('|').map(c => c.trim());
    const titulo = cel[0] ?? '';
    const icone = cel[1] ?? ''; // colunas: Recurso | Status | ...
    const lin = { secao, titulo, icone, slug: iconeParaSlug(icone), linha: i + 1 };
    if (!mapa.has(m[1])) mapa.set(m[1], lin);
    else (mapa.get(m[1]).duplicados ??= []).push(lin);
  });
  return mapa;
}

/** Status esperado do recurso pelo checklist (null se não mapeável). */
export function statusDoChecklist(entrada) {
  if (!entrada) return null;
  if (entrada.secao === 'implementados') return entrada.slug === 'concluido' ? 'concluido' : null;
  if (entrada.secao === 'cancelados') return entrada.slug === 'cancelado' ? 'cancelado' : null;
  if (entrada.secao === 'em_desenvolvimento') return ['pendente', 'em_andamento', 'em_testes', 'pausado'].includes(entrada.slug) ? entrada.slug : null;
  return null;
}

/** Status das ideias no roadmap do registro_ideias.md: Map IDEIA -> texto do status. */
export function carregarIdeias(raiz) {
  const f = path.join(raiz, 'novas_ideias', 'registro_ideias.md');
  const mapa = new Map();
  if (!fs.existsSync(f)) return mapa;
  for (const l of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = /^\|\s*(IDEIA-\d{3})\s*\|(.*)$/.exec(l);
    if (!m || mapa.has(m[1])) continue;
    const st = m[2].split('|').map(c => c.trim()).find(c => /(Nova|Planejada|Em Análise|Promovida|Adiada|Descartada)\s*$/.test(c));
    mapa.set(m[1], st ?? '');
  }
  return mapa;
}

/** REC renumerados (convencoes.md §4.1.1): Map número atual -> número antigo. */
export function carregarRenumerados(raiz) {
  const f = path.join(raiz, 'convencoes.md');
  const mapa = new Map();
  if (!fs.existsSync(f)) return mapa;
  for (const l of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = /^\|\s*(REC-\d{3})\s*\|\s*[AB]\s*\|[^|]*\|\s*\*\*(REC-\d{3})\*\*\s*\|/.exec(l);
    if (m) mapa.set(m[2], m[1]);
  }
  return mapa;
}

/**
 * Lê um arquivo de recurso. Retorna { texto, temBOM, eol, frontmatter, data, keys, erro }.
 * `erro` é preenchido (YamlSubsetError) quando o frontmatter existe mas está fora do subconjunto.
 */
export function lerRecurso(caminho, rel) {
  const buf = fs.readFileSync(caminho);
  const temBOM = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
  const texto = buf.toString('utf8');
  const crlf = (texto.match(/\r\n/g) || []).length;
  const lf = (texto.match(/\n/g) || []).length - crlf;
  const eol = crlf > 0 && lf === 0 ? '\r\n' : lf > 0 && crlf === 0 ? '\n' : crlf === 0 && lf === 0 ? '\n' : null; // null = misto
  const { frontmatter } = splitFrontmatter(texto);
  const r = { texto, temBOM, eol, frontmatter, data: null, keys: null, erro: null };
  if (frontmatter !== null) {
    try {
      const p = parseFrontmatter(frontmatter, rel, 1);
      r.data = p.data;
      r.keys = p.keys;
    } catch (e) {
      if (e.name === 'YamlSubsetError') r.erro = e;
      else throw e;
    }
  }
  return r;
}

/**
 * Regras da V11 aplicáveis a um frontmatter (arquivo real ou proposto, em memória).
 * @param {object} a  { tipo, rec, rel } do arquivo
 * @param {object} data  campos interpretados
 * @param {object} ctx  { checklist, ideias, renumerados, hoje }
 * @returns {Array<{nivel:'erro'|'alerta', regra:string, detalhe:string}>}
 */
export function validarRegistro(a, data, ctx) {
  const out = [];
  const err = (regra, detalhe) => out.push({ nivel: 'erro', regra, detalhe });
  const alerta = (regra, detalhe) => out.push({ nivel: 'alerta', regra, detalhe });
  const esq = ESQUEMA[a.tipo];

  // Regra 2: campos obrigatórios e desconhecidos
  for (const k of Object.keys(data)) if (!esq.ordem.includes(k)) err('R2', `campo desconhecido "${k}" para o tipo ${a.tipo}`);
  for (const k of esq.obrig) {
    if (data[k] !== undefined) continue;
    if (k === 'ideia') err('R8', 'campo "ideia" ausente (use "ideia: []" se não houver ideia de origem)');
    else err('R2', `campo obrigatório ausente: ${k}`);
  }
  // tipo
  if (data.tipo !== undefined && data.tipo !== a.tipo) err('R2', `tipo "${data.tipo}" não bate com o arquivo (esperado "${a.tipo}")`);

  // Regra 3: formatos
  for (const k of Object.keys(data)) {
    const v = data[k];
    if (CAMPOS_LISTA.has(k) && !Array.isArray(v)) err('R3', `"${k}" deve ser lista`);
    if (!CAMPOS_LISTA.has(k) && Array.isArray(v)) err('R3', `"${k}" não pode ser lista`);
  }
  if (typeof data.rec === 'string' && !RE_REC.test(data.rec)) err('R3', `rec inválido: ${data.rec}`);
  if (data.titulo !== undefined && (typeof data.titulo !== 'string' || data.titulo.trim() === '')) err('R3', 'titulo deve ser texto não-vazio');
  if (Array.isArray(data.ideia)) for (const x of data.ideia) if (!RE_IDEIA.test(x)) err('R3', `ideia inválida: ${x}`);
  if (Array.isArray(data.rf)) for (const x of data.rf) if (!RE_RF.test(x)) err('R3', `rf inválido: ${x}`);
  if (Array.isArray(data.tags)) {
    for (const x of data.tags) {
      if (typeof x !== 'string' || !/^[a-z0-9_/-]+$/i.test(x.trim())) {
        err('R3', `tag inválida: "${x}" (esperado formato slug, ex: modulo/agenda)`);
      }
    }
  }
  if (data.status !== undefined && !STATUS_RECURSO.includes(data.status)) err('R3', `status inválido: ${data.status}`);
  if (data.status_homologacao !== undefined && !STATUS_HOMOLOGACAO.includes(data.status_homologacao)) err('R3', `status_homologacao inválido: ${data.status_homologacao}`);
  if (data.renumerado_de !== undefined && !RE_REC.test(data.renumerado_de)) err('R3', `renumerado_de inválido: ${data.renumerado_de}`);

  // Regra 4: datas
  for (const k of CAMPOS_DATA) {
    if (data[k] === undefined || Array.isArray(data[k])) continue;
    if (!dataISOValida(data[k])) err('R4', `${k}: data inválida "${data[k]}" (esperado YYYY-MM-DD)`);
    else if (data[k] > ctx.hoje) err('R4', `${k}: data futura ${data[k]}`);
  }
  const par = (menor, maior) => {
    if (dataISOValida(data[menor]) && dataISOValida(data[maior]) && data[maior] < data[menor]) err('R4', `${maior} (${data[maior]}) anterior a ${menor} (${data[menor]})`);
  };
  par('criado', 'atualizado');
  par('inicio', 'conclusao');
  par('inicio_testes', 'conclusao_testes');
  par('inicio_testes', 'atualizado');

  // Regra 5: rec igual ao número do diretório/arquivo
  if (data.rec !== undefined && data.rec !== a.rec) err('R5', `rec ${data.rec} diferente do número do arquivo (${a.rec})`);

  // Regra 6: REC existe no checklist
  const cl = ctx.checklist.get(a.rec);
  if (!cl) err('R6', `${a.rec} não consta do checklist_master.md`);

  // Regra 7: status coerente com o checklist
  if (cl) {
    const esperado = statusDoChecklist(cl);
    if (esperado === null) err('R7', `${a.rec}: seção/ícone do checklist não mapeável (${cl.secao} ${cl.icone})`);
    else if (a.tipo === 'especificacao' && data.status !== undefined && data.status !== esperado) err('R7', `status "${data.status}" diverge do checklist ("${esperado}")`);
    if (a.tipo === 'testes' && data.status_homologacao !== undefined) {
      if (data.status_homologacao === 'homologado' && cl.slug !== 'concluido') err('R7', `testes homologado, mas ${a.rec} não está ✅ no checklist`);
      if (cl.slug === 'em_testes' && data.status_homologacao !== 'em_testes') err('R7', `${a.rec} está 🧪 no checklist, mas status_homologacao = ${data.status_homologacao}`);
    }
  }

  // Regra 8: ideias existem e estão Promovidas
  if (Array.isArray(data.ideia)) {
    for (const id of data.ideia) {
      if (!ctx.ideias.has(id)) err('R8', `${id} não consta do roadmap do registro_ideias.md`);
      else if (!/Promovida/.test(ctx.ideias.get(id))) alerta('R8', `${id} não está 🚀 Promovida (status: ${ctx.ideias.get(id) || '?'})`);
    }
  }

  // Regra 10: renumerado_de
  if (data.renumerado_de !== undefined) {
    const antigo = ctx.renumerados.get(a.rec);
    if (!antigo) err('R10', `${a.rec} não consta da §4.1.1 do convencoes.md, mas tem renumerado_de`);
    else if (antigo !== data.renumerado_de) err('R10', `renumerado_de ${data.renumerado_de} diferente do registrado (${antigo})`);
  } else if (ctx.renumerados.has(a.rec) && esq.ordem.includes('renumerado_de')) {
    alerta('R10', `${a.rec} consta da §4.1.1 como renumerado, mas não tem renumerado_de`);
  }
  return out;
}
