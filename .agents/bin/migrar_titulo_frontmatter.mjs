// Script de migração para injeção da propriedade "titulo" no frontmatter
// de todos os arquivos de novos_recursos/ e recursos_implementados/.
//
// Uso: node scripts/migrar_titulo_frontmatter.mjs [--write] [--root <project_docs>]

import fs from 'fs';
import path from 'path';
import {
  listarArquivos, lerRecurso, carregarChecklist, ESQUEMA, resolverRaiz, parseCliArgs,
} from './lib/recursos.mjs';
import { stripFrontmatter } from './lib/recurso_markdown.mjs';
import { serializeFrontmatter } from './lib/yaml_subset.mjs';

const { flags, opcoes } = parseCliArgs(process.argv.slice(2), {
  flagsValidas: ['--write', '--check', '--verbose'],
  opcoesComValor: ['--root'],
  aceitaPosicional: false,
  uso: 'node scripts/migrar_titulo_frontmatter.mjs [--write] [--check] [--verbose] [--root <project_docs>]'
});

const raiz = resolverRaiz(process.argv, opcoes.get('--root'));
const escrever = flags.has('--write');
const verbose = flags.has('--verbose');

// Carregar títulos oficiais do checklist
const fChecklist = path.join(raiz, 'checklist_master.md');
if (!fs.existsSync(fChecklist)) {
  console.error(`ERRO: checklist_master.md não encontrado em "${raiz}"`);
  process.exit(2);
}

const linhasCl = fs.readFileSync(fChecklist, 'utf8').split(/\r?\n/);
const clTitles = new Map();
for (const l of linhasCl) {
  const mImp = /^\|\s*(REC-\d{3})\s*\|\s*([^|]+)\|\s*([✅⬜🔄🧪⏸️❌])\s*\|/.exec(l);
  if (mImp) {
    clTitles.set(mImp[1], mImp[2].trim());
  } else {
    const mDev = /^\|\s*(REC-\d{3})\s*\|\s*([✅⬜🔄🧪⏸️❌])\s*\|\s*([^|]+)\|/.exec(l);
    if (mDev) clTitles.set(mDev[1], mDev[3].trim());
  }
}

const arquivos = listarArquivos(raiz);
let modificados = 0;
let erros = 0;

for (const a of arquivos) {
  const r = lerRecurso(a.caminho, a.rel);
  if (!r.frontmatter || !r.data) {
    console.error(`[ERRO] Arquivo sem frontmatter válido: ${a.rel}`);
    erros++;
    continue;
  }

  const titulo = clTitles.get(a.rec);
  if (!titulo) {
    console.error(`[ERRO] Título não encontrado no checklist para ${a.rec} (${a.rel})`);
    erros++;
    continue;
  }

  // Verifica se já tem o título correto
  if (r.data.titulo === titulo) {
    continue;
  }

  modificados++;
  if (verbose) {
    console.log(`[ATUALIZAR] ${a.rel} -> "${titulo}"`);
  }

  if (escrever) {
    r.data.titulo = titulo;
    const esq = ESQUEMA[a.tipo];
    const entradas = [];
    
    // Insere na ordem do esquema
    for (const campo of esq.ordem) {
      if (r.data[campo] !== undefined) {
        entradas.push([campo, r.data[campo]]);
      }
    }
    // Preserva qualquer chave residual que estivesse no frontmatter
    for (const [k, v] of Object.entries(r.data)) {
      if (!esq.ordem.includes(k)) {
        entradas.push([k, v]);
      }
    }

    const novoFm = serializeFrontmatter(entradas, r.eol || '\n');
    const corpo = stripFrontmatter(r.texto);
    const novoConteudo = novoFm + corpo;

    fs.writeFileSync(a.caminho, novoConteudo, 'utf8');
  }
}

if (erros > 0) {
  console.error(`\n❌ Falha: ${erros} erros encontrados.`);
  process.exit(1);
}

if (escrever) {
  console.log(`✅ Sucesso: ${modificados} de ${arquivos.length} arquivos atualizados com a propriedade "titulo".`);
} else {
  console.log(`ℹ️ Verificação: ${modificados} de ${arquivos.length} arquivos necessitam de atualização.`);
  if (modificados > 0 && flags.has('--check')) {
    process.exit(1);
  }
}

