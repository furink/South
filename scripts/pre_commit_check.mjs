#!/usr/bin/env node
/**
 * scripts/pre_commit_check.mjs
 *
 * Verificação leve e ultrarrápida executada no pre-commit hook sobre arquivos staged.
 *
 * Verificações:
 * 1. Detector de vazamento de caminhos absolutos locais (C:\Users\..., file:///c:/Users/..., /home/...).
 * 2. Frontmatter dos recursos staged: executa .agents/bin/audit_frontmatter.mjs apenas sobre eles.
 * 3. Consistência do checklist: se checklist_master.md estiver staged, executa .agents/bin/sync_status.mjs --check.
 *
 * Aborta o commit se qualquer verificação falhar.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ_REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const EXTENSOES_TEXTO = new Set([
  '.md', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.json', '.yaml', '.yml', '.css', '.html',
]);

const PADROES_CAMINHO_LOCAL = [
  { nome: 'file:/// URL Local', re: /file:\/\/\/[a-zA-Z]:\/(?!\.\.\.)/i },
  { nome: 'Windows User Path', re: /[a-zA-Z]:[\\/]Users[\\/](?!\.\.\.)([a-zA-Z0-9_\-.]+)[\\/]/i },
  { nome: 'Unix Home Path', re: /\/home\/(?!\.\.\.)([a-zA-Z0-9_\-.]+)\// },
];

/**
 * Obtém a lista de arquivos staged no Git.
 * @param {string} [repoRoot]
 * @returns {string[]}
 */
export function obterArquivosStaged(repoRoot = RAIZ_REPO) {
  try {
    const out = execSync('git diff --cached --name-only --diff-filter=ACMR', {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return out
      .split(/\r?\n/)
      .map((s) => s.trim().replace(/\\/g, '/'))
      .filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Detecta vazamento de caminhos locais absolutos de desenvolvimento.
 * Ignora placeholders genéricos com reticências (ex.: C:\Users\..., /home/...) e pastas dispensadas.
 * @param {string} relPath
 * @param {string} conteudo
 * @returns {Array<{ linha: number, texto: string, padrao: string }>}
 */
export function detectarCaminhosLocais(relPath, conteudo) {
  const normRel = relPath.replace(/\\/g, '/');
  if (
    normRel.startsWith('project_docs/historico_harness/') ||
    normRel.startsWith('tests/') ||
    normRel.includes('teste')
  ) {
    return [];
  }

  const ext = path.extname(normRel).toLowerCase();
  if (!EXTENSOES_TEXTO.has(ext)) {
    return [];
  }

  const achados = [];
  const linhas = conteudo.split(/\r?\n/);
  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i];
    if (linha.includes('c:/Users/...')) continue;

    for (const { nome, re } of PADROES_CAMINHO_LOCAL) {
      if (re.test(linha)) {
        achados.push({
          linha: i + 1,
          texto: linha.trim().slice(0, 120),
          padrao: nome,
        });
        break;
      }
    }
  }

  return achados;
}

/**
 * Executa as verificações de pre-commit sobre os arquivos staged.
 * @param {{ repoRoot?: string, arquivosStaged?: string[] | null }} [opcoes]
 * @returns {{ ok: boolean, erros: string[], avisos: string[], totalStaged: number }}
 */
export function executarPreCommit({ repoRoot = RAIZ_REPO, arquivosStaged = null } = {}) {
  const staged = arquivosStaged ?? obterArquivosStaged(repoRoot);
  if (staged.length === 0) {
    return { ok: true, erros: [], avisos: [], totalStaged: 0 };
  }

  const erros = [];
  const avisos = [];

  // 1. Detector de vazamento de caminhos locais
  for (const rel of staged) {
    const abs = path.join(repoRoot, rel);
    if (!fs.existsSync(abs)) continue;
    try {
      const conteudo = fs.readFileSync(abs, 'utf8');
      const vazamentos = detectarCaminhosLocais(rel, conteudo);
      for (const v of vazamentos) {
        erros.push(`[Caminho Local] ${rel}:${v.linha} (${v.padrao}): "${v.texto}"`);
      }
    } catch {
      // Ignora arquivos binários ou ilegíveis como UTF-8
    }
  }

  // 2. Validação de frontmatter sobre recursos staged
  const padraoNomeRecurso = /^(especificacao|plano_desenvolvimento|testes|rec_\d{3}_.*)\.md$/i;
  const recursosStaged = staged.filter(
    (f) =>
      (f.startsWith('project_docs/novos_recursos/') ||
        f.startsWith('project_docs/recursos_implementados/')) &&
      f.endsWith('.md') &&
      !f.endsWith('README.md') &&
      padraoNomeRecurso.test(path.basename(f)),
  );

  if (recursosStaged.length > 0) {
    const auditFrontmatterScript = path.join(repoRoot, '.agents', 'bin', 'audit_frontmatter.mjs');
    try {
      const args =
        recursosStaged.length > 50
          ? [auditFrontmatterScript, '--check']
          : [auditFrontmatterScript, '--check', ...recursosStaged.map((f) => path.join(repoRoot, f))];
      execFileSync(process.execPath, args, {
        cwd: repoRoot,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      const saida = String(err.stdout || err.stderr || err.message || '').trim();
      erros.push(`[Frontmatter Inválido] Falha na validação dos recursos staged:\n${saida}`);
    }
  }

  // 3. Validação de consistência do checklist
  const checklistStaged = staged.some((f) => f.endsWith('checklist_master.md'));
  if (checklistStaged) {
    const syncStatusScript = path.join(repoRoot, '.agents', 'bin', 'sync_status.mjs');
    try {
      execFileSync(process.execPath, [syncStatusScript, '--check'], {
        cwd: repoRoot,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      const saida = String(err.stdout || err.stderr || err.message || '').trim();
      erros.push(`[Status Inconsistente] checklist_master.md diverge do status dos recursos:\n${saida}`);
    }
  }

  return { ok: erros.length === 0, erros, avisos, totalStaged: staged.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const t0 = Date.now();
  const res = executarPreCommit();
  const ms = Date.now() - t0;

  if (res.ok) {
    if (res.totalStaged > 0) {
      console.log(`✔ [pre-commit] ${res.totalStaged} arquivo(s) staged validado(s) com sucesso em ${ms}ms.`);
    } else {
      console.log(`✔ [pre-commit] Nenhum arquivo staged para validar (${ms}ms).`);
    }
    process.exit(0);
  } else {
    console.error(`\n✖ [pre-commit] Commit bloqueado (${res.erros.length} inconsistência(s) em ${ms}ms):`);
    for (const e of res.erros) {
      console.error(`  - ${e}`);
    }
    console.error('\nCorrija as inconsistências acima antes de confirmar o commit.');
    process.exit(1);
  }
}
