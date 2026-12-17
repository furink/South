#!/usr/bin/env node
/**
 * scripts/pre_push_check.mjs
 *
 * Verificação de guardrails críticos executada no hook pre-push do Git.
 * Garante paridade local com .github/workflows/ci.yml antes de enviar commits ao remoto.
 *
 * Etapas validadas:
 * 1. ESLint (npm run lint)
 * 2. TypeScript typecheck (npm run typecheck)
 * 3. Testes unitários Vitest (npm test)
 * 4. Auditoria de documentação & harness (node .agents/bin/audit_docs.mjs)
 *
 * Uso:
 *   node scripts/pre_push_check.mjs [remote_name] [remote_url]
 *   npm run pre-push
 */

import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ_REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ZERO_SHA = '0000000000000000000000000000000000000000';

/**
 * Converte linhas de stdin enviadas pelo Git pre-push hook em objetos estruturados.
 * @param {string} stdinText
 * @returns {Array<{ localRef: string, localSha: string, remoteRef: string, remoteSha: string }>}
 */
export function parseStdinRefs(stdinText) {
  const refs = [];
  const linhas = (stdinText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const linha of linhas) {
    const partes = linha.split(/\s+/);
    if (partes.length >= 4) {
      refs.push({
        localRef: partes[0],
        localSha: partes[1],
        remoteRef: partes[2],
        remoteSha: partes[3],
      });
    }
  }
  return refs;
}

function executarComando(comando, args, cwd, useShell = false) {
  return spawnSync(comando, args, {
    cwd,
    encoding: 'utf8',
    shell: useShell,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/**
 * Executa os guardrails críticos com paridade de CI.
 * @param {{ repoRoot?: string, refs?: Array<{ localRef: string, localSha: string, remoteRef: string, remoteSha: string }> }} [opcoes]
 * @returns {{ ok: boolean, pulado?: boolean, motivo?: string, erros: string[], avisos: string[], duracaoMs: number }}
 */
export function executarPrePush({ repoRoot = RAIZ_REPO, refs = [] } = {}) {
  const t0 = Date.now();

  if (refs.length > 0 && refs.every((r) => r.localSha === ZERO_SHA || r.localRef === '(delete)')) {
    return {
      ok: true,
      pulado: true,
      motivo: 'Exclusão remota de branch',
      erros: [],
      avisos: [],
      duracaoMs: Date.now() - t0,
    };
  }

  const erros = [];
  const avisos = [];
  const npmShell = process.platform === 'win32';
  const auditDocsScript = path.join(repoRoot, '.agents', 'bin', 'audit_docs.mjs');

  const passos = [
    { label: 'ESLint', cmd: 'npm', args: ['run', 'lint'], shell: npmShell },
    { label: 'Typecheck', cmd: 'npm', args: ['run', 'typecheck'], shell: npmShell },
    { label: 'Testes Unitários (Vitest)', cmd: 'npm', args: ['test'], shell: npmShell },
    { label: 'Auditoria de Documentação & Harness', cmd: process.execPath, args: [auditDocsScript], shell: false },
  ];

  for (const passo of passos) {
    const r = executarComando(passo.cmd, passo.args, repoRoot, passo.shell);
    if (r.status !== 0) {
      const resumo = String(r.stderr || r.stdout || r.error?.message || '').trim().split(/\r?\n/).slice(-8).join('\n');
      erros.push(`[${passo.label}] Falhou:\n${resumo}`);
    }
  }

  return {
    ok: erros.length === 0,
    erros,
    avisos,
    duracaoMs: Date.now() - t0,
  };
}

async function lerStdinComTimeout(timeoutMs = 300) {
  if (process.stdin.isTTY || process.argv.length <= 2) {
    return '';
  }

  return new Promise((resolve) => {
    let dados = '';
    const timer = setTimeout(() => {
      try {
        process.stdin.pause();
      } catch {
        // ignore
      }
      resolve(dados);
    }, timeoutMs);

    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      dados += chunk;
    });
    process.stdin.on('end', () => {
      clearTimeout(timer);
      resolve(dados);
    });
    process.stdin.on('error', () => {
      clearTimeout(timer);
      resolve(dados);
    });
    process.stdin.resume();
  });
}

async function main() {
  const stdinText = await lerStdinComTimeout(300);
  const refs = parseStdinRefs(stdinText);
  const remoteName = process.argv[2] || 'local';
  const remoteUrl = process.argv[3] || '';

  console.log('=== South — Pre-Push Hook de Guardrails Críticos ===');
  if (remoteUrl) {
    console.log(`Destino: ${remoteName} (${remoteUrl})`);
  }

  const res = executarPrePush({ refs });

  if (res.pulado) {
    console.log(`ℹ [pre-push] ${res.motivo} detectada. Guardrails dispensados.`);
    process.exit(0);
  }

  if (res.ok) {
    console.log('✔ [1/4] ESLint (npm run lint)');
    console.log('✔ [2/4] Typecheck (npm run typecheck)');
    console.log('✔ [3/4] Testes Unitários Vitest (npm test)');
    console.log('✔ [4/4] Auditoria de Documentação & Harness (audit_docs.mjs)');
    console.log(`\n✔ [pre-push] Todos os guardrails aprovados em ${res.duracaoMs}ms. Push autorizado!`);
    process.exit(0);
  } else {
    console.error(`\n✖ [pre-push] Push bloqueado (${res.erros.length} falha(s) em ${res.duracaoMs}ms):`);
    for (const e of res.erros) {
      console.error(`  - ${e}`);
    }
    console.error('\nCorrija os apontamentos acima antes de enviar alterações ao repositório remoto.');
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().catch((err) => {
    console.error('Erro no pre-push hook:', err);
    process.exit(1);
  });
}
