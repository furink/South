#!/usr/bin/env node
/**
 * scripts/rec_concluir.mjs
 * 
 * Conclui um recurso após a homologação de testes de forma atômica e transacional.
 * Cria o registro em recursos_implementados/ e atualiza o checklist e especificação geral.
 * Libera automaticamente AGT-004 (Marcus Arch) e AGT-005 (Maya Design) quando ativos,
 * mantendo a invariante de nenhum colaborador preso em estado ativo.
 * 
 * Uso:
 *   node scripts/rec_concluir.mjs --rec REC-XXX [--data YYYY-MM-DD] [--versao <vX.Y.Z>] [--dry-run] [--root <dir>]
 *   npm run rec:concluir -- --rec REC-150
 */

import path from 'path';
import { parseCliArgs, resolverRaiz } from './lib/recursos.mjs';
import { concluirRecurso } from './lib/rec_lifecycle.mjs';

const { flags, opcoes } = parseCliArgs(process.argv.slice(2), {
  flagsValidas: ['--dry-run'],
  opcoesComValor: ['--rec', '--data', '--versao', '--root'],
  aceitaPosicional: false,
  uso: 'node scripts/rec_concluir.mjs --rec REC-XXX [--data YYYY-MM-DD] [--versao <vX.Y.Z>] [--dry-run] [--root <dir>]'
});

const rec = opcoes.get('--rec');
if (!rec) {
  console.error('ERRO: A opção --rec é obrigatória. Exemplo: --rec REC-150');
  process.exit(2);
}

const data = opcoes.get('--data') || null;
const versao = opcoes.get('--versao') || null;
const dryRun = flags.has('--dry-run');
const raiz = resolverRaiz(process.argv);

try {
  concluirRecurso({
    rec,
    data,
    versao,
    raiz,
    dryRun,
    logger: console.log
  });
} catch (err) {
  console.error(`ERRO ao concluir ${rec}:`);
  console.error(`  ${err.message}`);
  process.exit(1);
}

