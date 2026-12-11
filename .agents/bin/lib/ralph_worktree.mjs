// Isolamento temporário via `git worktree` para execuções headless do Ralph Loop (`--worktree`).
// Zero dependências externas.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function git(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  }).trim();
}

function copiarSeExistir(src, dst) {
  if (!fs.existsSync(src)) return false;
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  return true;
}

function removerLinkNodeModules(linkPath) {
  if (!fs.existsSync(linkPath)) return;
  try {
    const st = fs.lstatSync(linkPath);
    if (!st.isSymbolicLink()) return;
    try {
      fs.unlinkSync(linkPath);
    } catch {
      fs.rmdirSync(linkPath);
    }
  } catch {
    // ignore
  }
}

/**
 * Cria um git worktree temporário isolado com cópia dos arquivos de estado/config de `.agents/`
 * e link read-through de `node_modules` (quando presente na raiz).
 */
export function criarWorktreeTemporario(raizRepo, { prefixo = 'nexus-ralph', baseDir = os.tmpdir() } = {}) {
  const raiz = path.resolve(raizRepo);
  const head = git(['rev-parse', 'HEAD'], raiz);
  const branchOrigem = git(['rev-parse', '--abbrev-ref', 'HEAD'], raiz);
  const tag = `${Date.now()}-${process.pid}-${Math.random().toString(36).slice(2, 6)}`;
  const worktreeDir = path.join(path.resolve(baseDir), `${prefixo}-wt-${tag}`);
  const branchTemp = `ralph/wt-${tag}`;

  git(['worktree', 'add', '-b', branchTemp, worktreeDir, head], raiz);

  // Sincroniza arquivos de runtime/config de .agents/ (usualmente ignorados pelo Git)
  const arquivosAgents = [
    '.agents/inbox.json',
    '.agents/handoff.json',
    '.agents/nexus.config.json',
    '.agents/estado.json',
  ];
  for (const rel of arquivosAgents) {
    copiarSeExistir(path.join(raiz, rel), path.join(worktreeDir, rel));
  }

  const memSrc = path.join(raiz, '.agents', 'memory');
  const memDst = path.join(worktreeDir, '.agents', 'memory');
  if (fs.existsSync(memSrc)) {
    fs.cpSync(memSrc, memDst, { recursive: true });
  }

  let nodeModulesLinkCriado = false;
  const nmSrc = path.join(raiz, 'node_modules');
  const nmDst = path.join(worktreeDir, 'node_modules');
  if (fs.existsSync(nmSrc) && !fs.existsSync(nmDst)) {
    try {
      fs.symlinkSync(nmSrc, nmDst, process.platform === 'win32' ? 'junction' : 'dir');
      nodeModulesLinkCriado = true;
    } catch {
      nodeModulesLinkCriado = false;
    }
  }

  return {
    raizRepo: raiz,
    worktreeDir,
    branchTemp,
    branchOrigem,
    head,
    nodeModulesLinkCriado,
  };
}

/**
 * Copia de volta o ledger e memória episódica atualizados durante a execução no worktree.
 */
export function sincronizarEstadoDeVolta(raizRepo, worktreeDir) {
  const copiados = [];
  const alvos = [
    '.agents/inbox.json',
    '.agents/handoff.json',
    '.agents/memory/pitfalls.md',
    '.agents/logs/harness_runs.jsonl',
    '.agents/logs/ralph_live.jsonl',
  ];
  for (const rel of alvos) {
    if (copiarSeExistir(path.join(worktreeDir, rel), path.join(raizRepo, rel))) {
      copiados.push(rel);
    }
  }
  return copiados;
}

/**
 * Finaliza o worktree temporário: sincroniza estado de volta, preserva alterações em commit na branch temporária
 * (quando houver) e limpa o diretório temporário quando `manterWorktree` for falso.
 */
export function limparWorktreeTemporario(worktreeInfo, { manterWorktree = false, commitarAlteracoes = true } = {}) {
  if (!worktreeInfo || !worktreeInfo.worktreeDir) {
    return { mantido: false, removido: false, temAlteracoes: false, branchPreservada: null };
  }
  const { raizRepo, worktreeDir, branchTemp, head, nodeModulesLinkCriado } = worktreeInfo;
  sincronizarEstadoDeVolta(raizRepo, worktreeDir);

  if (nodeModulesLinkCriado && !manterWorktree) {
    removerLinkNodeModules(path.join(worktreeDir, 'node_modules'));
  }

  if (commitarAlteracoes && fs.existsSync(worktreeDir)) {
    const status = git(['status', '--porcelain'], worktreeDir);
    if (status.length > 0) {
      git(['add', '-A'], worktreeDir);
      const staged = git(['diff', '--cached', '--name-only'], worktreeDir);
      if (staged.length > 0) {
        git(['commit', '-q', '-m', 'chore(ralph): resultado isolado em worktree'], worktreeDir);
      }
    }
  }

  let commitsNovos = 0;
  try {
    commitsNovos = Number(git(['rev-list', '--count', `${head}..${branchTemp}`], raizRepo)) || 0;
  } catch {
    commitsNovos = 0;
  }
  const temAlteracoes = commitsNovos > 0;

  if (manterWorktree) {
    return {
      mantido: true,
      removido: false,
      temAlteracoes,
      branchTemp,
      branchPreservada: branchTemp,
      worktreeDir,
    };
  }

  removerLinkNodeModules(path.join(worktreeDir, 'node_modules'));
  try {
    git(['worktree', 'remove', '--force', worktreeDir], raizRepo);
  } catch {
    try {
      fs.rmSync(worktreeDir, { recursive: true, force: true });
      git(['worktree', 'prune'], raizRepo);
    } catch {
      // ignore
    }
  }

  if (!temAlteracoes) {
    try {
      git(['branch', '-D', branchTemp], raizRepo);
    } catch {
      // ignore
    }
  }

  return {
    mantido: false,
    removido: true,
    temAlteracoes,
    branchPreservada: temAlteracoes ? branchTemp : null,
  };
}
