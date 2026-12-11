#!/usr/bin/env node
// scripts/audit_links.mjs
// CLI para validação de integridade de links internos (V14).
// Uso: node scripts/audit_links.mjs [--check] [--verbose] [--root <project_docs>]

import path from 'path';
import { resolverRaiz, parseCliArgs } from './lib/recursos.mjs';
import { auditarV14, listarMarkdownRecursivo } from './lib/audit_links.mjs';

const { flags, opcoes } = parseCliArgs(process.argv.slice(2), {
  flagsValidas: ['--check', '--verbose'],
  opcoesComValor: ['--root'],
  aceitaPosicional: false,
  uso: 'node scripts/audit_links.mjs [--check] [--verbose] [--root <project_docs>]'
});

const raiz = resolverRaiz(process.argv, opcoes.get('--root'));
const verbose = flags.has('--verbose');
const check = flags.has('--check');

const arquivos = listarMarkdownRecursivo(raiz);
const achados = auditarV14(raiz, { verbose });
const erros = achados.filter(a => a.nivel === 'erro');
const alertas = achados.filter(a => a.nivel === 'alerta');

console.log('=== Auditoria de Links Internos (V14) ===');
console.log(`Raiz: ${raiz}`);
console.log(`Arquivos verificados: ${arquivos.length}`);
console.log(`Total de apontamentos: ${achados.length} (${erros.length} erros, ${alertas.length} alertas)`);
console.log('----------------------------------------');

if (achados.length > 0) {
  const limite = verbose ? Infinity : 20;
  for (const a of achados.slice(0, limite)) {
    const icone = a.nivel === 'erro' ? '❌' : '⚠️';
    console.log(`${icone} [${a.arquivo}] ${a.detalhe}`);
  }
  if (achados.length > limite) {
    console.log(`... e mais ${achados.length - limite} apontamentos. Use --verbose para listar todos.`);
  }
} else {
  console.log('✅ Todos os links internos e âncoras estão íntegros!');
}

if (check && erros.length > 0) {
  process.exit(1);
}

