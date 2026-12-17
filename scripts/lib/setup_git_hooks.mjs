#!/usr/bin/env node
/**
 * scripts/lib/setup_git_hooks.mjs
 *
 * Instala automaticamente os hooks de pre-commit e pre-push em .git/hooks/.
 * Executado via script "prepare" do package.json ou manualmente.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ_REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * Instala os hooks Git (pre-commit e pre-push) no repositório informado.
 * @param {string} [repoRoot]
 * @returns {{ instalado: boolean, motivo?: string, caminho?: string, caminhoPrePush?: string, hooks?: string[] }}
 */
export function instalarGitHooks(repoRoot = RAIZ_REPO) {
  if (process.env.CI === 'true') {
    return { instalado: false, motivo: 'ambiente CI ativo' };
  }

  const gitDir = path.join(repoRoot, '.git');
  if (!fs.existsSync(gitDir)) {
    return { instalado: false, motivo: '.git não encontrado' };
  }

  const hooksDir = path.join(gitDir, 'hooks');
  if (!fs.existsSync(hooksDir)) {
    fs.mkdirSync(hooksDir, { recursive: true });
  }

  const preCommitHook = path.join(hooksDir, 'pre-commit');
  const conteudoPreCommit = `#!/bin/sh
# South — Pre-commit Hook de Blindagem
# Valida vazamento de caminhos locais, frontmatter e status do checklist.

node scripts/pre_commit_check.mjs
`;

  fs.writeFileSync(preCommitHook, conteudoPreCommit, { encoding: 'utf8' });
  try {
    fs.chmodSync(preCommitHook, 0o755);
  } catch {
    // Windows pode ignorar chmod
  }

  const prePushHook = path.join(hooksDir, 'pre-push');
  const conteudoPrePush = `#!/bin/sh
# South — Pre-push Hook de Guardrails Críticos
# Executa lint, typecheck, testes e auditoria de documentação (paridade com ci.yml).

node scripts/pre_push_check.mjs "$@"
`;

  fs.writeFileSync(prePushHook, conteudoPrePush, { encoding: 'utf8' });
  try {
    fs.chmodSync(prePushHook, 0o755);
  } catch {
    // Windows pode ignorar chmod
  }

  return {
    instalado: true,
    caminho: preCommitHook,
    caminhoPrePush: prePushHook,
    hooks: [preCommitHook, prePushHook],
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const res = instalarGitHooks();
  if (res.instalado) {
    console.log(`✔ Git hooks (pre-commit e pre-push) instalados com sucesso em: ${path.dirname(res.caminho)}`);
  } else if (process.env.CI !== 'true') {
    console.log(`ℹ Git hooks não instalados (${res.motivo}).`);
  }
}
