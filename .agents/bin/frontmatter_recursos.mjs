// Conversão do bloco de metadados em citação (> **Rótulo:** valor) para frontmatter YAML
// nos arquivos de recurso. NESTE COMMIT SÓ EXISTE O DRY-RUN: nada é gravado em project_docs/.
//
// Uso: node scripts/frontmatter_recursos.mjs [--tipo especificacao|plano|testes|implementado]
//        [--relatorio <arquivo>] [--diff <trecho-do-caminho>] [--lista] [--root <project_docs>]
//
// Algoritmo e regras: project_docs/historico_harness/2026-11-08_plano_obsidian.md seções F e O; esquema em project_docs/convencoes.md §2.1.
// Nunca adivinha: valor que não normaliza integralmente deixa o arquivo inteiro em "ambíguos".

import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  listarArquivos, lerRecurso, validarRegistro, carregarChecklist, carregarIdeias, carregarRenumerados,
  statusDoChecklist, resolverRaiz, hojeISO, ESQUEMA, TIPOS, parseCliArgs,
} from './lib/recursos.mjs';
import { serializeFrontmatter, parseFrontmatter } from './lib/yaml_subset.mjs';
import { stripFrontmatter, extractTitle } from './lib/recurso_markdown.mjs';

const { flags, opcoes } = parseCliArgs(process.argv.slice(2), {
  flagsValidas: ['--write', '--lista', '--confirmar-repo'],
  opcoesComValor: ['--tipo', '--relatorio', '--diff', '--root', '--dir'],
  aceitaPosicional: false,
  uso: 'node scripts/frontmatter_recursos.mjs [--tipo especificacao|plano|testes|implementado] [--relatorio <arquivo>] [--diff <trecho>] [--lista] [--root <project_docs>] [--dir <pasta>] [--write] [--confirmar-repo]'
});

const argv = process.argv.slice(2);
const opt = nome => opcoes.get(nome) ?? null;
const escrever = flags.has('--write');
const filtroTipo = opt('--tipo');
if (filtroTipo && !TIPOS.includes(filtroTipo)) { console.error(`ERRO: --tipo deve ser um de ${TIPOS.join(', ')}`); process.exit(2); }
const dirFiltro = opt('--dir');
const raiz = resolverRaiz(process.argv, dirFiltro);

const ctx = { checklist: carregarChecklist(raiz), ideias: carregarIdeias(raiz), renumerados: carregarRenumerados(raiz), hoje: hojeISO() };

// ---------- tabelas fechadas de rótulos ----------
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/:$/, '').replace(/\s+/g, ' ').trim();

const COMUNS = {
  rec: ['identificador do recurso', 'identificador', 'id do recurso', 'recurso', 'codigo do recurso'],
  ideia: ['ideia de origem', 'origem'],
  rf: ['requisito funcional', 'requisitos funcionais', 'requisito funcional vinculado', 'requisito funcional geral'],
  renumerado_de: ['identificador anterior'],
};
const POR_TIPO = {
  especificacao: { criado: ['criado em', 'data de criacao', 'data'], atualizado: ['ultima atualizacao'], status: ['status'] },
  plano: { criado: ['criado em', 'data de criacao', 'data'], atualizado: ['ultima atualizacao'], DROP: ['status'] },
  testes: {
    status_homologacao: ['status da homologacao'], inicio_testes: ['inicio dos testes', 'data de entrada em testes'],
    conclusao_testes: ['conclusao dos testes', 'data de homologacao'], atualizado: ['ultima atualizacao'],
  },
  implementado: {
    inicio: ['inicio do desenvolvimento', 'inicio', 'data de inicio'],
    conclusao: ['conclusao', 'data de conclusao', 'concluido em', 'data de implementacao', 'implementado em'],
    DROP: ['status'],
  },
};
function campoDoRotulo(tipo, rotulo) {
  const n = norm(rotulo);
  for (const [campo, lista] of Object.entries({ ...COMUNS, ...POR_TIPO[tipo] })) if (lista.includes(n)) return campo;
  if (tipo === 'implementado' && /^versao( |$)/.test(n)) return 'versao';
  return null; // residual
}

// ---------- normalizadores ----------
const MAX_PAREN = 120;
function extrairIds(valor, re, nomeCampo) {
  const r = { ids: [], descartados: [], erro: null };
  let v = valor.replace(/`/g, '').trim();
  if (/^[—–-]+$/.test(v)) return r; // travessão = sem valor
  // link Markdown [texto](destino): fica o texto; o destino é descartado e registrado
  v = v.replace(/\[([^\]]*)\]\(([^)]*)\)/g, (_, t, d) => { r.descartados.push(`link para ${d.slice(0, 40)}${d.length > 40 ? '…' : ''}`); return t; });
  v = v.replace(/\(([^)]*)\)/g, (_, dentro) => {
    // data, commit ou referência a outro sistema: os IDs vão para o frontmatter e a linha original fica no residual
    if (/\d{2}-\d{2}-\d{4}|\b[0-9a-f]{7,40}\b/.test(dentro)) r.manter = true;
    else if (dentro.length > MAX_PAREN) r.erro = `${nomeCampo}: texto entre parênteses extenso demais (${dentro.length} caracteres): "(${dentro.slice(0, 50)}…)"`;
    else r.descartados.push(`(${dentro})`);
    return ' ';
  });
  if (r.erro) return r;
  const achados = v.match(re) ?? [];
  if (!achados.length) { r.erro = `${nomeCampo}: nenhum identificador no valor "${valor.trim()}"`; return r; }
  const resto = v.replace(re, ' ').replace(/\b(e|and)\b/gi, ' ').replace(/[\s/,;+&]/g, '');
  if (resto) { r.erro = `${nomeCampo}: texto não normalizável no valor "${valor.trim()}" (sobra "${resto}")`; return r; }
  r.ids = [...new Set(achados)];
  return r;
}
const RE_IDEIA_G = /IDEIA-\d{3}/g;
const RE_RF_G = /RF-\d{3}(?:\.\d+)?/g;

function dataParaISO(valor, nomeCampo, motivos) {
  const m = /^`?(\d{2})-(\d{2})-(\d{4})`?$/.exec(valor.trim());
  if (!m) { motivos.push(`${nomeCampo}: data fora de DD-MM-YYYY: "${valor.trim()}"`); return null; }
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function slugStatusAntigo(txt) {
  const t = txt.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/em testes/.test(t)) return 'em_testes';
  if (/em desenvolvimento|em andamento|em especificacao|promovido/.test(t) && !/concluid|implementad/.test(t)) return 'em_andamento';
  if (/concluid|implementad/.test(t)) return 'concluido';
  return '?';
}

// ---------- análise de um arquivo ----------
const RE_ROTULO = /^>\s*\*\*([^*]+?):\*\*\s*(.*?)\s*$/;

function analisar(a) {
  const res = { a, estado: 'ignorado', motivos: [], avisos: [], removidas: [], residuais: [], descartados: [], fm: null, antes: null, depois: null, statusAntigo: null, statusNovo: null };
  const r = lerRecurso(a.caminho, a.rel);
  if (r.frontmatter !== null) { res.motivos.push('já possui frontmatter (já convertido)'); return res; }
  const amb = m => { res.estado = 'ambiguo'; res.motivos.push(m); return res; };
  if (r.temBOM) return amb('arquivo com BOM');
  if (r.eol === null) return amb('fim de linha misto (CRLF e LF)');
  const eol = r.eol;
  const L = r.texto.split(/\r?\n/);
  if (!/^# /.test(L[0])) return amb(`primeira linha não é um título "# " ("${L[0].slice(0, 40)}")`);

  // localizar o bloco de metadados em citação (aceita "## subtítulo" entre o título e o bloco)
  let j = 1;
  while (j < L.length && (L[j].trim() === '' || /^## /.test(L[j]))) j++;
  let modo = 'blockquote';
  let k = j;
  const campos = []; // { idx, rotulo, valor, campo }
  if (j < L.length && L[j].startsWith('>')) {
    while (k < L.length && L[k].startsWith('>')) k++;
    k--; // último índice do bloco
    let p = k + 1;
    while (p < L.length && L[p].trim() === '') p++;
    if (p < L.length && /^# /.test(L[p])) return amb(`bloco de título e metadados duplicado (segundo "# " na linha ${p + 1})`);
    for (let i = j; i <= k; i++) {
      const m = RE_ROTULO.exec(L[i]);
      if (m) campos.push({ idx: i, rotulo: m[1].trim(), valor: m[2], campo: campoDoRotulo(a.tipo, m[1]) });
      else res.residuais.push({ idx: i, rotulo: '(linha sem rótulo)', texto: L[i] });
    }
  } else if (a.tipo === 'implementado') {
    // metadados em lista no corpo (rec_028 a rec_031): extrai sem remover nada (decisão N.7)
    const h = L.findIndex(l => /^##\s+1\.\s+Identifica/i.test(l));
    if (h < 0) { res.motivos.push('sem bloco de metadados no topo (ignorado)'); return res; }
    modo = 'lista_corpo';
    for (let i = h + 1; i < L.length && !/^## /.test(L[i]); i++) {
      const m = /^- \*\*([^*]+?):\*\*\s*(.*?)\s*$/.exec(L[i]);
      if (m) campos.push({ idx: i, rotulo: m[1].trim(), valor: m[2], campo: campoDoRotulo(a.tipo, m[1]) });
    }
    if (!campos.length) { res.motivos.push('lista de identificação sem campos reconhecíveis (ignorado)'); return res; }
  } else {
    res.motivos.push('sem bloco de metadados em citação logo após o título (ignorado)');
    return res;
  }

  // interpretar campos
  const motivos = [];
  const dados = {};
  const origem = {}; // campo -> rótulo original
  for (const c of campos) {
    const campo = c.campo === 'DROP' ? null : c.campo;
    if (c.campo === null && !POR_TIPO[a.tipo].DROP?.includes(norm(c.rotulo))) {
      res.residuais.push({ idx: c.idx, rotulo: c.rotulo, texto: L[c.idx] });
      continue;
    }
    if (norm(c.rotulo) === 'status' && POR_TIPO[a.tipo].DROP?.includes('status')) {
      res.removidas.push({ idx: c.idx, nota: `Status removido (${a.tipo}): "${c.valor.replace(/`/g, '')}"` });
      continue;
    }
    // "Recurso" com o título por extenso: descartado só se o H1 já tiver o mesmo título; senão fica no residual
    if (norm(c.rotulo) === 'recurso' && !/REC-\d{3}/.test(c.valor)) {
      const t = norm(c.valor.replace(/`/g, ''));
      if (t && norm(L[0].replace(/^#\s*/, '')).includes(t)) {
        res.removidas.push({ idx: c.idx, nota: null });
        res.descartados.push(`recurso: linha "Recurso" descartada (título idêntico ao H1): ${c.valor.trim().slice(0, 60)}`);
      } else res.residuais.push({ idx: c.idx, rotulo: c.rotulo, texto: L[c.idx] });
      continue;
    }
    let manter = false; // linha original permanece no residual
    if (campo && Object.prototype.hasOwnProperty.call(dados, campo) && campo !== 'status') { motivos.push(`campo "${campo}" aparece mais de uma vez ("${origem[campo]}" e "${c.rotulo}")`); continue; }
    origem[campo] = c.rotulo;
    const nota = { idx: c.idx, nota: null };
    switch (campo) {
      case 'rec': {
        let valor = c.valor;
        const rfs = valor.match(RE_RF_G); // ex.: "REC-129 / RF-140": o RF vai para o campo rf
        if (rfs) {
          if (dados.rf !== undefined) { motivos.push(`rf informado duas vezes (linha "${c.rotulo}" e outra)`); break; }
          dados.rf = [...new Set(rfs)];
          valor = valor.replace(RE_RF_G, ' ');
          res.avisos.push(`rf extraído da linha "${c.rotulo}: ${c.valor.trim()}"`);
        }
        const x = extrairIds(valor, /REC-\d{3}/g, `rec ("${c.rotulo}")`);
        if (x.erro) motivos.push(`rec: valor não é um REC-XXX isolado ("${c.rotulo}: ${c.valor.trim()}")`);
        else if (x.ids.length === 0) motivos.push(`rec: nenhum REC no valor ("${c.rotulo}: ${c.valor.trim()}")`);
        else if (x.ids.length === 1) { dados.rec = x.ids[0]; manter = !!x.manter; res.descartados.push(...x.descartados.map(d => `rec: ${d}`)); }
        else if (x.ids.includes(a.rec)) { dados.rec = a.rec; manter = true; res.descartados.push(`rec: valor com referência a outro sistema (${x.ids.filter(i => i !== a.rec).join(', ')}); número tomado do diretório, linha mantida no residual`); }
        else motivos.push(`rec: mais de um REC no valor e nenhum é o do diretório ("${c.rotulo}: ${c.valor.trim()}")`);
        break;
      }
      case 'ideia': {
        const x = extrairIds(c.valor, RE_IDEIA_G, `ideia ("${c.rotulo}")`);
        if (x.erro) motivos.push(x.erro); else { dados.ideia = x.ids; manter = !!x.manter; res.descartados.push(...x.descartados.map(d => `ideia: ${d}`)); }
        break;
      }
      case 'rf': {
        const x = extrairIds(c.valor, RE_RF_G, `rf ("${c.rotulo}")`);
        if (x.erro) motivos.push(x.erro); else { dados.rf = x.ids; manter = !!x.manter; res.descartados.push(...x.descartados.map(d => `rf: ${d}`)); }
        break;
      }
      case 'renumerado_de': {
        const m = /^`?(REC-\d{3})`?\s*(?:\(([^)]*)\))?\s*$/.exec(c.valor.trim());
        if (!m || (m[2] && !/renumerad/i.test(m[2]))) motivos.push(`renumerado_de: valor não normalizável "${c.valor.trim()}"`);
        else { dados.renumerado_de = m[1]; if (m[2]) res.descartados.push(`renumerado_de: (${m[2]})`); }
        break;
      }
      case 'criado': case 'atualizado': case 'inicio': case 'conclusao': case 'inicio_testes': case 'conclusao_testes': {
        const iso = dataParaISO(c.valor, `${campo} ("${c.rotulo}")`, motivos);
        if (iso) dados[campo] = iso;
        break;
      }
      case 'versao': {
        const v = c.valor.replace(/`/g, '').trim();
        if (v) dados.versao = v;
        break;
      }
      case 'status': { // derivado do checklist; valor antigo vai ao relatório
        res.statusAntigo = c.valor.replace(/`/g, '').trim();
        break;
      }
      case 'status_homologacao': {
        const v = c.valor.replace(/`/g, '').trim();
        if (/Homologado/i.test(v)) dados.status_homologacao = 'homologado';
        else if (/Em Testes/i.test(v)) dados.status_homologacao = 'em_testes';
        else if (/^✅?\s*Conclu[ií]do$/i.test(v)) { dados.status_homologacao = 'homologado'; res.avisos.push(`status_homologacao: "${v}" mapeado para "homologado" (decisão N.8)`); }
        else motivos.push(`status_homologacao: valor fora da legenda: "${v}"`);
        break;
      }
      default: break;
    }
    if (campo && manter) { res.residuais.push({ idx: c.idx, rotulo: c.rotulo, texto: L[c.idx] }); res.descartados.push(`${campo}: linha "${c.rotulo}" mantida no residual (informação além do valor normalizado)`); }
    else if (campo && !nota.nota) res.removidas.push({ idx: c.idx, nota: null });
  }

  // rec, titulo e status
  if (dados.rec === undefined) dados.rec = a.rec;
  else if (dados.rec !== a.rec) motivos.push(`rec ${dados.rec} diferente do número do ${a.tipo === 'implementado' ? 'arquivo' : 'diretório'} (${a.rec})`);
  const cl = ctx.checklist.get(a.rec);
  if (dados.titulo === undefined && cl?.titulo) dados.titulo = cl.titulo;
  if (a.tipo === 'especificacao') {
    const st = statusDoChecklist(cl);
    if (st === null) motivos.push(`status: ${a.rec} sem status mapeável no checklist`);
    else {
      dados.status = st;
      res.statusNovo = st;
      if (res.statusAntigo !== null && slugStatusAntigo(res.statusAntigo) !== st) res.avisos.push(`status antigo "${res.statusAntigo}" substituído por "${st}" (checklist)`);
      const par = /\(([^)]*)\)/.exec(res.statusAntigo ?? '');
      if (par) res.descartados.push(`status: (${par[1]})`);
    }
  }
  dados.tipo = a.tipo;
  if (a.tipo === 'testes' && dados.criado !== undefined) delete dados.criado;

  // montar na ordem do esquema e aplicar V11 ao frontmatter PROPOSTO, em memória
  const entries = ESQUEMA[a.tipo].ordem.filter(k => dados[k] !== undefined).map(k => [k, dados[k]]);
  let fmTexto = null;
  try { fmTexto = serializeFrontmatter(entries, eol); } catch (e) { motivos.push(`serialização: ${e.message}`); }
  if (fmTexto) {
    const prop = Object.fromEntries(entries);
    for (const f of validarRegistro(a, prop, ctx)) {
      if (f.nivel === 'erro') motivos.push(`V11 ${f.regra}: ${f.detalhe}`);
      else res.avisos.push(`V11 ${f.regra} (alerta): ${f.detalhe}`);
    }
    // frontmatter proposto precisa sobreviver ao parser (ida e volta)
    try {
      const volta = parseFrontmatter(fmTexto, a.rel).data;
      if (JSON.stringify(volta) !== JSON.stringify(Object.fromEntries(entries))) motivos.push('ida e volta do YAML divergiu do valor proposto');
    } catch (e) { motivos.push(`parser rejeitou o frontmatter proposto: ${e.message}`); }
  }
  if (motivos.length) { res.estado = 'ambiguo'; res.motivos.push(...motivos); return res; }

  // construir o novo texto
  const remover = new Set(modo === 'blockquote' ? res.removidas.map(x => x.idx) : []);
  if (modo === 'blockquote') {
    const todosRemovidos = [...Array(k - j + 1).keys()].every(n => remover.has(j + n));
    if (todosRemovidos && L[j - 1]?.trim() === '' && L[k + 1] !== undefined && L[k + 1].trim() === '') remover.add(k + 1);
  }
  const novasLinhas = L.filter((_, i) => !remover.has(i));
  const corpoNovo = novasLinhas.join(eol);
  const novoTexto = fmTexto + corpoNovo;

  // prova do corpo: original menos linhas removidas == novo menos frontmatter; título preservado
  const ok = novoTexto.slice(fmTexto.length) === L.filter((_, i) => !remover.has(i)).join(eol)
    && stripFrontmatter(novoTexto) === corpoNovo
    && extractTitle(novoTexto) === L[0].replace(/^#\s*/, '').trim()
    && [...remover].every(i => modo === 'blockquote' && ((i >= j && i <= k) || i === k + 1));
  if (!ok) { res.estado = 'ambiguo'; res.motivos.push('falha na prova do corpo (conteúdo fora do bloco de metadados seria alterado)'); return res; }
  res.estado = 'convertivel';
  res.fm = fmTexto;
  res.novoTexto = novoTexto;
  res.modo = modo;
  const mostrar = Math.min(L.length, Math.max(k, j) + 4);
  res.antes = L.slice(0, mostrar).join(eol);
  const fmLinhas = fmTexto.split(eol).length - 1;
  res.depois = novoTexto.split(eol).slice(0, fmLinhas + (mostrar - [...remover].filter(i => i < mostrar).length)).join(eol);
  res.eol = eol === '\r\n' ? 'CRLF' : 'LF';
  return res;
}

// ---------- execução ----------
let alvo = listarArquivos(raiz, filtroTipo);
if (dirFiltro) {
  const absDir = path.resolve(dirFiltro);
  alvo = alvo.filter(a => path.resolve(a.caminho).startsWith(absDir));
}
const resultados = alvo.map(analisar);
const por = (t, e) => resultados.filter(r => r.a.tipo === t && r.estado === e);

// ---------- relatório ----------
const out = [];
const P = s => out.push(s);
P(`# Relatório do dry-run de conversão para frontmatter`);
P('');
P(`Gerado em ${hojeISO()} (ISO). **Dry-run: nenhum arquivo de project_docs/ foi alterado.**`);
P('');
P('## Resumo');
P('');
P('| Tipo | Em escopo | Convertíveis | Ambíguos | Ignorados |');
P('|---|---:|---:|---:|---:|');
const tot = { n: 0, c: 0, a: 0, i: 0 };
for (const t of TIPOS) {
  const n = resultados.filter(r => r.a.tipo === t).length;
  if (!n) continue;
  const [c, am, ig] = [por(t, 'convertivel').length, por(t, 'ambiguo').length, por(t, 'ignorado').length];
  tot.n += n; tot.c += c; tot.a += am; tot.i += ig;
  P(`| ${t} | ${n} | ${c} | ${am} | ${ig} |`);
}
P(`| **Total** | ${tot.n} | ${tot.c} | ${tot.a} | ${tot.i} |`);

P('');
P('## Ambíguos (não serão convertidos; exigem decisão)');
P('');
const amb = resultados.filter(r => r.estado === 'ambiguo');
if (!amb.length) P('Nenhum.');
for (const r of amb) { P(`- \`${r.a.rel}\``); for (const m of r.motivos) P(`  - ${m}`); }

P('');
P('## Ignorados');
P('');
const ign = resultados.filter(r => r.estado === 'ignorado');
if (!ign.length) P('Nenhum.');
for (const r of ign) P(`- \`${r.a.rel}\` — ${r.motivos.join('; ')}`);

const conv = resultados.filter(r => r.estado === 'convertivel');
P('');
P(`## Status antigos substituídos pelo valor do checklist (${conv.filter(r => r.avisos.some(x => x.startsWith('status antigo'))).length})`);
P('');
P('| Arquivo | Status antigo | Status novo |');
P('|---|---|---|');
for (const r of conv) if (r.avisos.some(x => x.startsWith('status antigo'))) P(`| ${r.a.rel} | ${r.statusAntigo} | ${r.statusNovo} |`);

P('');
P('## Status removidos (plano e implementado)');
P('');
const rem = {};
for (const r of conv) for (const x of r.removidas) if (x.nota) { const k = `${r.a.tipo}: ${x.nota.replace(/^Status removido \([a-z]+\): /, '')}`; rem[k] = (rem[k] ?? 0) + 1; }
for (const [k, n] of Object.entries(rem).sort()) P(`- ${k} — ${n}`);

P('');
P('## Valores entre parênteses descartados (versões, REC e IDEIA/RF citados)');
P('');
const desc = conv.filter(r => r.descartados.length);
if (!desc.length) P('Nenhum.');
for (const r of desc) P(`- \`${r.a.rel}\`: ${r.descartados.join('; ')}`);

P('');
P('## Avisos');
P('');
const av = conv.flatMap(r => r.avisos.filter(x => !x.startsWith('status antigo')).map(x => [r.a.rel, x]));
if (!av.length) P('Nenhum.');
const agr = new Map();
for (const [rel, x] of av) { const k = x.replace(/\d{3}/g, '###'); if (!agr.has(k)) agr.set(k, []); agr.get(k).push(rel); }
for (const [k, l] of agr) P(`- ${k} — ${l.length} arquivo(s): ${l.slice(0, 12).map(x => `\`${x}\``).join(', ')}${l.length > 12 ? ', …' : ''}`);

P('');
P('## Campos que permanecem como bloco residual (por rótulo)');
P('');
const resid = {};
for (const r of conv) for (const x of r.residuais) { const k = `${r.a.tipo}: ${x.rotulo}`; resid[k] = (resid[k] ?? 0) + 1; }
for (const [k, n] of Object.entries(resid).sort()) P(`- ${k} — ${n}`);

P('');
P('## Sem `atualizado` (campo omitido)');
P('');
const sa = conv.filter(r => ESQUEMA[r.a.tipo].ordem.includes('atualizado') && !/^atualizado:/m.test(r.fm));
P(`${sa.length} arquivo(s): ${sa.map(r => `\`${r.a.rel.replace(/^novos_recursos\//, '')}\``).join(', ') || '—'}`);

P('');
P('## Sem `ideia` (campo omitido; alerta V11)');
P('');
const si = conv.filter(r => ESQUEMA[r.a.tipo].ordem.includes('ideia') && !/^ideia:/m.test(r.fm));
P(`${si.length} arquivo(s): ${si.map(r => `\`${r.a.rel.replace(/^novos_recursos\//, '')}\``).join(', ') || '—'}`);

P('');
P(`## Convertíveis (${conv.length})`);
P('');
for (const r of conv) P(`- \`${r.a.rel}\` (${r.eol}${r.modo === 'lista_corpo' ? ', lista do corpo mantida' : ''})`);

const texto = out.join('\n') + '\n';
const destino = opt('--relatorio') ? path.resolve(opt('--relatorio')) : path.join(os.tmpdir(), `frontmatter_dryrun_${hojeISO()}.md`);
fs.writeFileSync(destino, texto, 'utf8');

const terminal = argv.includes('--lista') ? texto : texto.slice(0, texto.indexOf(`## Convertíveis (${conv.length})`));
console.log(terminal.trimEnd());
console.log(`\n(relatório completo: ${destino})`);

const filtroDiff = opt('--diff');
if (filtroDiff) {
  for (const r of resultados.filter(x => x.a.rel.includes(filtroDiff))) {
    console.log(`\n===== ${r.a.rel} — ${r.estado}${r.estado === 'convertivel' ? ` (${r.eol})` : ''} =====`);
    if (r.estado !== 'convertivel') { r.motivos.forEach(m => console.log(`  motivo: ${m}`)); continue; }
    console.log('--- ANTES');
    console.log(r.antes.replace(/\r/g, ''));
    console.log('+++ DEPOIS');
    console.log(r.depois.replace(/\r/g, ''));
    if (r.avisos.length) r.avisos.forEach(x => console.log(`  aviso: ${x}`));
    if (r.descartados.length) console.log(`  descartados: ${r.descartados.join('; ')}`);
  }
}

if (escrever) {
  const emRepo = raiz === path.resolve('project_docs');
  if (emRepo && !argv.includes('--confirmar-repo')) {
    console.error('\nERRO: --write em project_docs/ do repositório exige --confirmar-repo (use --root <cópia> para ensaio).');
    process.exit(2);
  }
  let n = 0;
  for (const r of conv) {
    fs.writeFileSync(r.a.caminho, Buffer.from(r.novoTexto, 'utf8'));
    n++;
  }
  console.log(`\nGRAVADO: ${n} arquivo(s) em ${raiz}.`);
}
