// Conexão das notas de release aos recursos implementados e correções via links Markdown relativos.
// Uso: node scripts/conectar_releases_links.mjs [--write] [--check] [--verbose] [--root <project_docs>]

import fs from 'fs';
import path from 'path';
import { resolverRaiz, parseCliArgs } from './lib/recursos.mjs';

const { flags, opcoes } = parseCliArgs(process.argv.slice(2), {
  flagsValidas: ['--write', '--check', '--verbose'],
  opcoesComValor: ['--root'],
  aceitaPosicional: false,
  uso: 'node scripts/conectar_releases_links.mjs [--write] [--check] [--verbose] [--root <project_docs>]'
});

const raiz = resolverRaiz(process.argv, opcoes.get('--root'));
const escrever = flags.has('--write');
const verbose = flags.has('--verbose');

const relDir = path.join(raiz, 'releases');
const riDir = path.join(raiz, 'recursos_implementados');
const clPath = path.join(raiz, 'checklist_master.md');

if (!fs.existsSync(relDir) || !fs.existsSync(riDir) || !fs.existsSync(clPath)) {
  console.error(`ERRO: releases, recursos_implementados ou checklist_master.md não encontrados em "${raiz}"`);
  process.exit(2);
}

// 1. Mapear arquivos implementados
const impFiles = new Map();
for (const f of fs.readdirSync(riDir)) {
  const m = /^rec_(\d{3})_.*\.md$/.exec(f);
  if (m) impFiles.set(`REC-${m[1]}`, f);
}

// 2. Mapear títulos do checklist
const clTitles = new Map();
for (const l of fs.readFileSync(clPath, 'utf8').split(/\r?\n/)) {
  const m = /^\|\s*(REC-\d{3}|BUG-\d{3})\s*\|\s*([^|]+)\|/.exec(l);
  if (m) clTitles.set(m[1], m[2].trim());
}

// 3. Regras de renumeração §4.1.1
const REGRAS_RENUMERACAO = {
  'v1.8.0': { 'REC-098': 'REC-141' },
  'v1.9.0': {
    'REC-099': 'REC-142',
    'REC-100': 'REC-143',
    'REC-101': 'REC-144',
    'REC-102': 'REC-145',
    'REC-103': 'REC-146'
  },
  'v1.10.0': {
    'REC-105': 'REC-147',
    'REC-106': 'REC-148',
    'REC-107': 'REC-149'
  }
};

function removerBlocoReleases(conteudo) {
  return conteudo.replace(/(?:\r?\n)+---\s*(?:\r?\n)+## Recursos e Correções Desta Versão(?:\r?\n)[\s\S]*$/, '');
}

const files = fs.readdirSync(relDir).filter(f => f.startsWith('v') && f.endsWith('.md')).sort();

let totalVerificados = 0;
let totalModificados = 0;

for (const f of files) {
  totalVerificados++;
  const version = f.replace('.md', '');
  const caminhoArquivo = path.join(relDir, f);
  const buf = fs.readFileSync(caminhoArquivo);
  const textoOriginal = buf.toString('utf8');
  const eol = textoOriginal.includes('\r\n') ? '\r\n' : '\n';

  const sections = [
    /###\s+🚀\s+Novos Recursos([\s\S]*?)(?=\n###|\n---|\n##|$)/i,
    /###\s+🔄\s+Modificações e Melhorias([\s\S]*?)(?=\n###|\n---|\n##|$)/i,
    /###\s+🐛\s+Correções de Falhas([\s\S]*?)(?=\n###|\n---|\n##|$)/i
  ];

  const rawRecs = [];
  const rawBugs = [];

  for (const s of sections) {
    const match = textoOriginal.match(s);
    if (!match) continue;
    const lines = match[1].split(/\r?\n/).filter(l => l.trim().startsWith('- **'));
    for (const l of lines) {
      for (const m of l.matchAll(/\b(REC-\d{3})\b/g)) rawRecs.push(m[1]);
      for (const m of l.matchAll(/\b(BUG-\d{3})\b/g)) rawBugs.push(m[1]);
    }
  }

  const recItens = [];
  const recVistos = new Set();
  for (const r of rawRecs) {
    const finalRec = (REGRAS_RENUMERACAO[version] && REGRAS_RENUMERACAO[version][r]) ? REGRAS_RENUMERACAO[version][r] : r;
    if (recVistos.has(finalRec)) continue;
    recVistos.add(finalRec);

    const file = impFiles.get(finalRec);
    if (file) {
      const title = clTitles.get(finalRec) || finalRec;
      const nota = (finalRec !== r) ? ` *(renumerado de ${r})*` : '';
      recItens.push(`- [${finalRec}: ${title}](../recursos_implementados/${file})${nota}`);
    }
  }

  const bugItens = [];
  const bugVistos = new Set();
  for (const b of rawBugs) {
    if (bugVistos.has(b)) continue;
    bugVistos.add(b);

    const num = parseInt(b.replace('BUG-', ''), 10);
    const faixa = num <= 25 ? 'bugs_001_a_025.md' : 'bugs_026_a_050.md';
    const title = clTitles.get(b) || b;
    const anchor = `#${b.toLowerCase()}`;
    const arquivoBugPath = path.join(raiz, 'correcoes', 'arquivo', faixa);
    const destinoBug = fs.existsSync(arquivoBugPath)
      ? `../correcoes/arquivo/${faixa}${anchor}`
      : `../correcoes/registro_correcoes.md${anchor}`;
    bugItens.push(`- [${b}: ${title}](${destinoBug})`);
  }

  let novoConteudo = textoOriginal;

  if (recItens.length > 0 || bugItens.length > 0) {
    const limpo = removerBlocoReleases(textoOriginal).trimEnd();
    const blocos = [];
    if (recItens.length > 0) {
      blocos.push(`### Recursos Entregues${eol}${recItens.join(eol)}`);
    }
    if (bugItens.length > 0) {
      blocos.push(`### Correções de Defeitos${eol}${bugItens.join(eol)}`);
    }
    const secao = `${eol}${eol}---${eol}${eol}## Recursos e Correções Desta Versão${eol}${blocos.join(`${eol}${eol}`)}${eol}`;
    novoConteudo = limpo + secao;
  }

  if (novoConteudo !== textoOriginal) {
    totalModificados++;
    if (verbose) {
      console.log(`[ATUALIZAR] releases/${f} (+${recItens.length} RECs, +${bugItens.length} BUGs)`);
    }
    if (escrever) {
      fs.writeFileSync(caminhoArquivo, novoConteudo, 'utf8');
    }
  }
}

if (escrever) {
  console.log(`✅ Conexão de releases concluída: ${totalModificados} de ${totalVerificados} notas de versão atualizadas.`);
} else {
  console.log(`ℹ️ Verificação: ${totalModificados} de ${totalVerificados} notas de versão necessitam de conexão.`);
  if (totalModificados > 0 && flags.has('--check')) {
    process.exit(1);
  }
}
