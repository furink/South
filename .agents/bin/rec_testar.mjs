#!/usr/bin/env node
/**
 * scripts/rec_testar.mjs
 * 
 * Transiciona um recurso para a fase de testes (🧪 Em Testes) de forma atômica e transacional.
 * Cria ou atualiza testes.md e ajusta os status no checklist e especificação geral.
 * Libera automaticamente AGT-004 (Marcus Arch) e AGT-005 (Maya Design) quando ativos,
 * mantendo a invariante de nenhum colaborador preso em estado ativo.
 * 
 * Uso:
 *   node scripts/rec_testar.mjs --rec REC-XXX [--dry-run] [--root <dir>]
 *   npm run rec:testar -- --rec REC-150
 */

import path from 'path';
import { parseCliArgs, resolverRaiz } from './lib/recursos.mjs';
import { testarRecurso } from './lib/rec_lifecycle.mjs';

const { flags, opcoes } = parseCliArgs(process.argv.slice(2), {
  flagsValidas: ['--dry-run'],
  opcoesComValor: ['--rec', '--root'],
  aceitaPosicional: false,
  uso: 'node scripts/rec_testar.mjs --rec REC-XXX [--dry-run] [--root <dir>]'
});

const rec = opcoes.get('--rec');
if (!rec) {
  console.error('ERRO: A opção --rec é obrigatória. Exemplo: --rec REC-150');
  process.exit(2);
}

const dryRun = flags.has('--dry-run');
const raiz = resolverRaiz(process.argv);

try {
  testarRecurso({
    rec,
    raiz,
    dryRun,
    logger: console.log
  });
} catch (err) {
  console.error(`ERRO ao iniciar testes para ${rec}:`);
  console.error(`  ${err.message}`);
  process.exit(1);
}

