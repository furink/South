#!/usr/bin/env node
/**
 * scripts/release_check.mjs
 *
 * Motor de Autocura e Prontidão de Release do GruppeNexus.
 * Executa uma esteira em duas fases:
 *   1. Fase de Autocura (Self-Healing): sincronizações idempotentes de metadados, links e harness.
 *   2. Fase de Quality Gate Estrito: auditorias completas, suíte de testes e linter.
 *
 * Uso:
 *   node scripts/release_check.mjs [--skip-lint] [--check-only]
 *   npm run release:check
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const RAIZ_REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const args = process.argv.slice(2);
const checkOnly = args.includes('--check-only');
const skipLint = args.includes('--skip-lint');

function executarPasso(nome, comando, argsCmd, opts = {}) {
  const t0 = Date.now();
  const resultado = spawnSync(comando, argsCmd, {
    cwd: RAIZ_REPO,
    encoding: 'utf8',
    stdio: opts.silencioso ? ['ignore', 'pipe', 'pipe'] : ['inherit', 'inherit', 'inherit'],
    ...opts
  });
  const duracaoMs = Date.now() - t0;
  return {
    nome,
    sucesso: resultado.status === 0,
    duracaoMs,
    saida: resultado.stdout || '',
    erro: resultado.stderr || ''
  };
}

function formatarTempo(ms) {
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(2)}s`;
}

export function executarReleaseCheck({ checkOnly = false, skipLint = false, logger = console.log } = {}) {
  const tInicio = Date.now();
  logger('╔════════════════════════════════════════════════════════════════════════╗');
  logger('║       🚀 GRUPPENEXUS — MOTOR DE AUTOCURA E PRONTIDÃO DE RELEASE       ║');
  logger('╚════════════════════════════════════════════════════════════════════════╝\n');

  const nodeExec = process.execPath;
  const relatorios = [];

  // -------------------------------------------------------------
  // FASE 1: Autocura Preventiva (Self-Healing)
  // -------------------------------------------------------------
  if (!checkOnly) {
    logger('🔄 [FASE 1/2] Executando Autocura Preventiva (Auto-Sync)...');

    const passosSync = [
      { nome: 'Sincronizar Status no Frontmatter', cmd: nodeExec, args: [path.join(RAIZ_REPO, 'scripts', 'sync_status.mjs')] },
      { nome: 'Sincronizar Modal de Novidades', cmd: nodeExec, args: [path.join(RAIZ_REPO, 'scripts', 'sync_whats_new.mjs'), '--sync'] },
      { nome: 'Sincronizar Harness Multiplataforma', cmd: nodeExec, args: [path.join(RAIZ_REPO, 'scripts', 'sync_harness.mjs'), '--sync'] },
      { nome: 'Conectar Tríade de Links de Recursos', cmd: nodeExec, args: [path.join(RAIZ_REPO, 'scripts', 'conectar_recursos_links.mjs'), '--write'] },
      { nome: 'Conectar Links de Releases e Bugs', cmd: nodeExec, args: [path.join(RAIZ_REPO, 'scripts', 'conectar_releases_links.mjs'), '--write'] }
    ];

    for (const passo of passosSync) {
      const res = executarPasso(passo.nome, passo.cmd, passo.args, { silencioso: true });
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
  // FASE 2: Quality Gate Estrito (Auditoria e Testes)
  // -------------------------------------------------------------
  logger('🛡️ [FASE 2/2] Validando Quality Gate Estrito...');

  const passosAudit = [
    { nome: 'Auditar Paridade do Harness (V9)', cmd: nodeExec, args: [path.join(RAIZ_REPO, 'scripts', 'sync_harness.mjs'), '--check'] },
    { nome: 'Auditar Metadados Frontmatter (V11)', cmd: nodeExec, args: [path.join(RAIZ_REPO, 'scripts', 'audit_frontmatter.mjs'), '--check'] },
    { nome: 'Auditar Integridade da Documentação (V1-V13)', cmd: nodeExec, args: [path.join(RAIZ_REPO, 'scripts', 'audit_docs.mjs')] },
    { nome: 'Auditar Links Internos e Âncoras (V14)', cmd: nodeExec, args: [path.join(RAIZ_REPO, 'scripts', 'audit_links.mjs'), '--check'] },
    {
      nome: 'Suíte de Testes Unitários de Integridade',
      cmd: nodeExec,
      args: [
        '--test',
        path.join(RAIZ_REPO, 'tests', 'frontmatter.test.mjs'),
        path.join(RAIZ_REPO, 'tests', 'sync_status.test.mjs'),
        path.join(RAIZ_REPO, 'tests', 'conversao.test.mjs'),
        path.join(RAIZ_REPO, 'tests', 'cli_args.test.mjs'),
        path.join(RAIZ_REPO, 'tests', 'audit_docs.test.mjs'),
        path.join(RAIZ_REPO, 'tests', 'sync_ideias.test.mjs'),
        path.join(RAIZ_REPO, 'tests', 'sync_correcoes.test.mjs'),
        path.join(RAIZ_REPO, 'tests', 'proximo_id.test.mjs'),
        path.join(RAIZ_REPO, 'tests', 'rec_lifecycle.test.mjs'),
        path.join(RAIZ_REPO, 'tests', 'pre_commit.test.mjs'),
        path.join(RAIZ_REPO, 'tests', 'pre_push.test.mjs'),
        path.join(RAIZ_REPO, 'tests', 'conectar_links.test.mjs'),
        path.join(RAIZ_REPO, 'tests', 'audit_links.test.mjs'),
        path.join(RAIZ_REPO, 'tests', 'rec_esforco.test.mjs'),
        path.join(RAIZ_REPO, 'tests', 'onda_4_5_ux_control_center.test.mjs'),
        path.join(RAIZ_REPO, 'tests', 'onda_7_qa_homologacao.test.mjs'),
        path.join(RAIZ_REPO, 'tests', 'wsl_support.test.mjs')
      ]
    }
  ];

  const evalsDir = path.join(RAIZ_REPO, 'tests', 'evals');
  const evalFiles = fs.existsSync(evalsDir)
    ? fs.readdirSync(evalsDir).filter(f => f.endsWith('.test.mjs')).sort().map(f => path.join(evalsDir, f))
    : [];
  if (evalFiles.length > 0) {
    passosAudit.push({
      nome: 'Suíte de Evals do Harness (V16)',
      cmd: nodeExec,
      args: ['--test', ...evalFiles]
    });
  }

  if (!skipLint) {
    passosAudit.push({
      nome: 'Validação de Estilo e Sintaxe (Lint)',
      cmd: nodeExec,
      args: [path.join(RAIZ_REPO, 'node_modules', 'eslint', 'bin', 'eslint.js'), '--ext', '.ts,.tsx', 'src']
    });
  }

  let todasAprovadas = true;
  for (const passo of passosAudit) {
    const res = executarPasso(passo.nome, passo.cmd, passo.args, { silencioso: true });
    if (res.sucesso) {
      logger(`  ✔ ${passo.nome.padEnd(46)} [${formatarTempo(res.duracaoMs)}]`);
    } else {
      logger(`  ❌ ${passo.nome.padEnd(46)} [FALHOU em ${formatarTempo(res.duracaoMs)}]`);
      if (res.erro || res.saida) {
        const mensagemErro = (res.erro || res.saida).trim().split('\n').slice(-10).join('\n');
        logger(`     ${mensagemErro.replace(/\n/g, '\n     ')}`);
      }
      todasAprovadas = false;
    }
    relatorios.push({ fase: 'Quality Gate', ...res });
  }

  const tempoTotal = Date.now() - tInicio;
  logger('\n────────────────────────────────────────────────────────────────────────');
  if (todasAprovadas) {
    logger(`✨ RESULTADO: Todos os guardrails e testes aprovados em ${formatarTempo(tempoTotal)}!`);
    logger('🚀 A release está 100% pronta e homologada para publicação no GitHub.');
    return { ok: true, duracaoMs: tempoTotal, relatorios };
  } else {
    logger(`💥 RESULTADO: Falhas detectadas no Quality Gate em ${formatarTempo(tempoTotal)}.`);
    logger('🛑 Corrija os apontamentos acima antes de criar a release ou efetuar push.');
    return { ok: false, duracaoMs: tempoTotal, relatorios };
  }
}

// Execução direta via CLI
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const resultado = executarReleaseCheck({ checkOnly, skipLint });
  process.exit(resultado.ok ? 0 : 1);
}
