// V11 — Metadados (frontmatter) dos arquivos de recurso. Somente leitura.
// Uso: node scripts/audit_frontmatter.mjs [--check] [--verbose] [--root <project_docs>] [--dir <pasta>] [arquivo.md]
// Saída: tabela "arquivo | regra | detalhe". Código de saída 1 se houver erro; 0 se só houver alertas.
// Regras: ver project_docs/historico_harness/2026-11-08_plano_obsidian.md seção G e project_docs/convencoes.md seção 2.1.

import fs from 'fs';
import path from 'path';
import {
  listarArquivos, lerRecurso, validarRegistro, carregarChecklist, carregarIdeias,
  carregarRenumerados, resolverRaiz, hojeISO, parseCliArgs, resolverArquivosEscopo,
} from './lib/recursos.mjs';

const { flags, opcoes, posicional } = parseCliArgs(process.argv.slice(2), {
  flagsValidas: ['--check', '--verbose'],
  opcoesComValor: ['--root', '--dir'],
  aceitaPosicional: true,
  uso: 'node scripts/audit_frontmatter.mjs [--check] [--verbose] [--root <project_docs>] [--dir <pasta>] [arquivo.md]'
});

const verbose = flags.has('--verbose');
const dirFiltro = opcoes.get('--dir') || null;
const raiz = resolverRaiz(process.argv, posicional[0] || dirFiltro);

const ctx = {
  checklist: carregarChecklist(raiz),
  ideias: carregarIdeias(raiz),
  renumerados: carregarRenumerados(raiz),
  hoje: hojeISO(),
};

const achados = []; // { rel, nivel, regra, detalhe }
const add = (rel, nivel, regra, detalhe) => achados.push({ rel, nivel, regra, detalhe });

const arquivos = resolverArquivosEscopo(raiz, { posicional, dir: dirFiltro });
const porTipo = {};
const vistos = new Map(); // `${tipo}:${rec}` -> rel
const ideiasPorRec = { especificacao: new Map(), implementado: new Map() };
let comFrontmatter = 0;

for (const a of arquivos) {
  porTipo[a.tipo] = (porTipo[a.tipo] ?? 0) + 1;
  const r = lerRecurso(a.caminho, a.rel);
  if (r.temBOM) add(a.rel, 'erro', 'R1', 'arquivo com BOM (esperado UTF-8 sem BOM)');
  if (r.eol === null) add(a.rel, 'erro', 'R1', 'fim de linha misto (CRLF e LF)');
  if (r.frontmatter === null) { add(a.rel, 'erro', 'R1', 'sem frontmatter na linha 1'); continue; }
  if (r.erro) { add(a.rel, 'erro', 'R1', `fora do subconjunto YAML — linha ${r.erro.line}: ${r.erro.detail}`); continue; }
  comFrontmatter++;
  for (const f of validarRegistro(a, r.data, ctx)) add(a.rel, f.nivel, f.regra, f.detalhe);

  // Regra 9: um único rec por tipo; ideia da especificação contida na do implementado
  const chave = `${a.tipo}:${r.data.rec ?? a.rec}`;
  if (vistos.has(chave)) add(a.rel, 'erro', 'R9', `rec duplicado (também em ${vistos.get(chave)})`);
  else vistos.set(chave, a.rel);
  if (Array.isArray(r.data.ideia) && ideiasPorRec[a.tipo]) ideiasPorRec[a.tipo].set(a.rec, { rel: a.rel, ideia: r.data.ideia });
}
for (const [rec, esp] of ideiasPorRec.especificacao) {
  const imp = ideiasPorRec.implementado.get(rec);
  if (!imp) continue;
  const falta = esp.ideia.filter(x => !imp.ideia.includes(x));
  if (falta.length) add(esp.rel, 'alerta', 'R9', `ideia da especificação (${falta.join(', ')}) ausente no implementado ${imp.rel}`);
}

// Regra 11: documentos listados no INDEX.md existem (em auditoria global)
if (posicional.length === 0 && !dirFiltro) {
  const indexPath = path.join(raiz, 'INDEX.md');
  if (!fs.existsSync(indexPath)) add('INDEX.md', 'erro', 'R11', 'INDEX.md não existe');
  else {
    const idx = fs.readFileSync(indexPath, 'utf8');
    for (const m of idx.matchAll(/\]\(([^)#\s]+)\)/g)) {
      const alvo = decodeURIComponent(m[1]);
      if (/^[a-z]+:/i.test(alvo)) continue;
      if (!fs.existsSync(path.join(raiz, alvo))) add('INDEX.md', 'erro', 'R11', `link para documento inexistente: ${alvo}`);
    }
  }
}

// Saída
const erros = achados.filter(a => a.nivel === 'erro');
const alertas = achados.filter(a => a.nivel === 'alerta');
console.log('V11 — Metadados (frontmatter) dos arquivos de recurso');
console.log(`Arquivos em escopo: ${arquivos.length} (${Object.entries(porTipo).map(([t, n]) => `${t} ${n}`).join(', ')}); com frontmatter: ${comFrontmatter}`);
console.log(`Erros: ${erros.length}; alertas: ${alertas.length}`);

const grupos = new Map();
for (const a of achados) {
  const k = `${a.nivel}|${a.regra}|${a.detalhe.replace(/\d+/g, '#')}`;
  if (!grupos.has(k)) grupos.set(k, []);
  grupos.get(k).push(a);
}
if (achados.length) {
  console.log('\n| arquivo | regra | detalhe |\n|---|---|---|');
  const LIMITE = verbose ? Infinity : 5;
  for (const lista of grupos.values()) {
    lista.slice(0, LIMITE).forEach(a => console.log(`| ${a.rel} | ${a.regra} (${a.nivel}) | ${a.detalhe} |`));
    if (lista.length > LIMITE) console.log(`| … (+${lista.length - LIMITE} arquivos com o mesmo achado: ${lista[0].regra}, ${lista[0].detalhe.replace(/\d+/g, '#')}) | ${lista[0].regra} | use --verbose para listar todos |`);
  }
}
process.exit(erros.length ? 1 : 0);
