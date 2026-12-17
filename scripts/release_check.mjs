#!/usr/bin/env node
/**
 * scripts/release_check.mjs
 *
 * Motor de Autocura e Prontidão de Release do South.
 * Executa uma esteira em duas fases:
 *   1. Fase de Autocura (Self-Healing): sincronizações idempotentes de metadados, links e harness.
 *   2. Fase de Quality Gate Estrito: auditorias completas, lint, typecheck, testes e build.
 *
 * Uso:
 *   node scripts/release_check.mjs [--skip-lint] [--check-only]
 *   npm run release:check
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ_REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function executarPasso(nome, comando, argsCmd, opts = {}) {
  const t0 = Date.now();
  const resultado = spawnSync(comando, argsCmd, {
    cwd: RAIZ_REPO,
    encoding: 'utf8',
    shell: opts.shell ?? false,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const duracaoMs = Date.now() - t0;
  return {
    nome,
    sucesso: resultado.status === 0,
    duracaoMs,
    saida: resultado.stdout || '',
    erro: resultado.stderr || (resultado.error ? resultado.error.message : ''),
  };
}

function formatarTempo(ms) {
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(2)}s`;
}

/**
 * Executa as fases de autocura e validação de release.
 * @param {{ checkOnly?: boolean, skipLint?: boolean, logger?: (msg: string) => void }} [opcoes]
 * @returns {{ ok: boolean, duracaoMs: number, relatorios: Array<object> }}
 */
export function executarReleaseCheck({ checkOnly = false, skipLint = false, logger = console.log } = {}) {
  const tInicio = Date.now();
  logger('╔════════════════════════════════════════════════════════════════════════╗');
  logger('║          🚀 SOUTH — MOTOR DE AUTOCURA E PRONTIDÃO DE RELEASE           ║');
  logger('╚════════════════════════════════════════════════════════════════════════╝\n');

  const nodeExec = process.execPath;
  const binDir = path.join(RAIZ_REPO, '.agents', 'bin');
  const npmShell = process.platform === 'win32';
  const relatorios = [];

  // -------------------------------------------------------------
  // FASE 1: Autocura Preventiva (Self-Healing)
  // -------------------------------------------------------------
  if (!checkOnly) {
    logger('🔄 [FASE 1/2] Executando Autocura Preventiva (Auto-Sync)...');

    const passosSync = [
      { nome: 'Sincronizar Status no Frontmatter', cmd: nodeExec, args: [path.join(binDir, 'sync_status.mjs')] },
      { nome: 'Sincronizar Harness Multiplataforma', cmd: nodeExec, args: [path.join(binDir, 'sync_harness.mjs'), '--sync'] },
      { nome: 'Conectar Tríade de Links de Recursos', cmd: nodeExec, args: [path.join(binDir, 'conectar_recursos_links.mjs'), '--write'] },
      { nome: 'Conectar Links de Releases e Bugs', cmd: nodeExec, args: [path.join(binDir, 'conectar_releases_links.mjs'), '--write'] },
    ];

    const whatsNewPath = path.join(RAIZ_REPO, 'src', 'renderer', 'components', 'WhatsNewModal', 'releasesData.ts');
    if (fs.existsSync(whatsNewPath)) {
      passosSync.splice(1, 0, {
        nome: 'Sincronizar Modal de Novidades',
        cmd: nodeExec,
        args: [path.join(binDir, 'sync_whats_new.mjs'), '--sync'],
      });
    }

    for (const passo of passosSync) {
      const res = executarPasso(passo.nome, passo.cmd, passo.args);
      if (res.sucesso) {
        logger(`  ✔ ${passo.nome.padEnd(46)} [${formatarTempo(res.duracaoMs)}]`);
      } else {
        logger(`  ⚠️ ${passo.nome.padEnd(46)} [Falha na autocura - continuando para auditoria]`);
      }
      relatorios.push({ fase: 'Autocura', ...res });
    }
    logger('');
  } else {
    logger('ℹ️  [FASE 1/2] Autocura dispensada (--check-only ativo).\n');
  }

  // -------------------------------------------------------------
  // FASE 2: Quality Gate Estrito (Auditoria, Testes e Build)
  // -------------------------------------------------------------
  logger('🛡️ [FASE 2/2] Validando Quality Gate Estrito...');

  const passosAudit = [
    { nome: 'Auditar Paridade do Harness (V9)', cmd: nodeExec, args: [path.join(binDir, 'sync_harness.mjs'), '--check'] },
    { nome: 'Auditar Metadados Frontmatter (V11)', cmd: nodeExec, args: [path.join(binDir, 'audit_frontmatter.mjs'), '--check'] },
    { nome: 'Auditar Integridade da Documentação (V1-V14)', cmd: nodeExec, args: [path.join(binDir, 'audit_docs.mjs')] },
    { nome: 'Auditar Links Internos e Âncoras (V14)', cmd: nodeExec, args: [path.join(binDir, 'audit_links.mjs'), '--check'] },
  ];

  if (!skipLint) {
    passosAudit.push({
      nome: 'Validação de Estilo e Sintaxe (Lint)',
      cmd: 'npm',
      args: ['run', 'lint'],
      shell: npmShell,
    });
  }

  passosAudit.push(
    { nome: 'Verificação de Tipos (TypeScript)', cmd: 'npm', args: ['run', 'typecheck'], shell: npmShell },
    { nome: 'Suíte de Testes Unitários (Vitest)', cmd: 'npm', args: ['test'], shell: npmShell },
    { nome: 'Build de Produção (Vite + Electron)', cmd: 'npm', args: ['run', 'build'], shell: npmShell },
  );

  let todasAprovadas = true;
  for (const passo of passosAudit) {
    const res = executarPasso(passo.nome, passo.cmd, passo.args, { shell: passo.shell });
    if (res.sucesso) {
      logger(`  ✔ ${passo.nome.padEnd(46)} [${formatarTempo(res.duracaoMs)}]`);
    } else {
      logger(`  ❌ ${passo.nome.padEnd(46)} [FALHOU em ${formatarTempo(res.duracaoMs)}]`);
      if (res.erro || res.saida) {
        const mensagemErro = (res.erro || res.saida).trim().split(/\r?\n/).slice(-10).join('\n');
        logger(`     ${mensagemErro.replace(/\n/g, '\n     ')}`);
      }
      todasAprovadas = false;
    }
    relatorios.push({ fase: 'Quality Gate', ...res });
  }

  const tempoTotal = Date.now() - tInicio;
  logger('\n────────────────────────────────────────────────────────────────────────');
  if (todasAprovadas) {
    logger(`✨ RESULTADO: Todos os guardrails, testes e build aprovados em ${formatarTempo(tempoTotal)}!`);
    logger('🚀 A release está 100% pronta e homologada para publicação no GitHub.');
    return { ok: true, duracaoMs: tempoTotal, relatorios };
  }

  logger(`💥 RESULTADO: Falhas detectadas no Quality Gate em ${formatarTempo(tempoTotal)}.`);
  logger('🛑 Corrija os apontamentos acima antes de criar a release ou efetuar push.');
  return { ok: false, duracaoMs: tempoTotal, relatorios };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const checkOnly = args.includes('--check-only');
  const skipLint = args.includes('--skip-lint');
  const resultado = executarReleaseCheck({ checkOnly, skipLint });
  process.exit(resultado.ok ? 0 : 1);
}
