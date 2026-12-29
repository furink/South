#!/usr/bin/env node
/**
 * scripts/rec_promover.mjs
 * 
 * Promove uma ideia a recurso em novos_recursos/ de forma atômica e transacional.
 * 
 * Uso:
 *   node scripts/rec_promover.mjs --ideia IDEIA-XXX [--slug <slug>] [--titulo "<titulo>"] [--esforco ⚡|🧠] [--com-arq] [--com-design] [--force-branch] [--dry-run] [--root <dir>]
 *   npm run rec:promover -- --ideia IDEIA-152
 */

import path from 'path';
import { parseCliArgs, resolverRaiz } from './lib/recursos.mjs';
import { promoverRecurso } from './lib/rec_lifecycle.mjs';

const { flags, opcoes } = parseCliArgs(process.argv.slice(2), {
  flagsValidas: ['--force-branch', '--dry-run', '--com-arq', '--com-design'],
  opcoesComValor: ['--ideia', '--slug', '--titulo', '--esforco', '--root'],
  aceitaPosicional: false,
  uso: 'node scripts/rec_promover.mjs --ideia IDEIA-XXX [--slug <slug>] [--titulo "<titulo>"] [--esforco ⚡|🧠] [--com-arq] [--com-design] [--force-branch] [--dry-run] [--root <dir>]'
});

const ideia = opcoes.get('--ideia');
if (!ideia) {
  console.error('ERRO: A opção --ideia é obrigatória. Exemplo: --ideia IDEIA-152');
  process.exit(2);
}

const slug = opcoes.get('--slug') || null;
const titulo = opcoes.get('--titulo') || null;
const esforco = opcoes.get('--esforco') || null;
const comArq = flags.has('--com-arq');
const comDesign = flags.has('--com-design');
const forceBranch = flags.has('--force-branch');
const dryRun = flags.has('--dry-run');
const raiz = resolverRaiz(process.argv);

try {
  promoverRecurso({
    ideia,
    slug,
    titulo,
    esforco,
    comArq,
    comDesign,
    raiz,
    forceBranch,
    dryRun,
    logger: console.log
  });
} catch (err) {
  console.error(`ERRO ao promover ${ideia}:`);
  console.error(`  ${err.message}`);
  process.exit(1);
}

