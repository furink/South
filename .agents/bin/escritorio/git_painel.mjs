// Central Git & Releases do Escritório Virtual (Nível 0 — leitura segura via execFileSync).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function executarGit(rootDir, args, timeout = 3000) {
  try {
    return execFileSync('git', args, {
      cwd: rootDir,
      encoding: 'utf8',
      timeout,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
  } catch {
    return null;
  }
}

function lerVersaoPackage(rootDir) {
  try {
    const pkgPath = path.join(rootDir, 'package.json');
    if (!fs.existsSync(pkgPath)) return '';
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    return typeof pkg.version === 'string' ? pkg.version : '';
  } catch {
    return '';
  }
}

function classificarStatusPorcelain(codigo) {
  const x = codigo[0] || ' ';
  const y = codigo[1] || ' ';
  if (x === '?' && y === '?') return 'untracked';
  if (x !== ' ' && y !== ' ') return 'staged_modified';
  if (x !== ' ') return 'staged';
  return 'modified';
}

export function obterStatusGit({ rootDir } = {}) {
  const agora = new Date().toISOString();
  const versaoPackage = lerVersaoPackage(rootDir);

  const branchRaw = executarGit(rootDir, ['rev-parse', '--abbrev-ref', 'HEAD']);
  if (branchRaw === null) {
    return {
      ok: true,
      disponivel: false,
      atualizadoEm: agora,
      branch: '',
      ahead: 0,
      behind: 0,
      versaoPackage,
      ultimaTag: '',
      commitsDesdeTag: 0,
      workingTree: { staged: 0, modified: 0, untracked: 0, total: 0, arquivos: [] },
      commitsRecentes: []
    };
  }

  let ahead = 0;
  let behind = 0;
  const aheadBehindRaw = executarGit(rootDir, ['rev-list', '--left-right', '--count', 'HEAD...@{u}']);
  if (aheadBehindRaw) {
    const partes = aheadBehindRaw.split(/\s+/);
    if (partes.length >= 2) {
      ahead = Number.parseInt(partes[0], 10) || 0;
      behind = Number.parseInt(partes[1], 10) || 0;
    }
  }

  const ultimaTag = executarGit(rootDir, ['describe', '--tags', '--abbrev=0']) || '';
  let commitsDesdeTag = 0;
  if (ultimaTag) {
    const countRaw = executarGit(rootDir, ['rev-list', '--count', `${ultimaTag}..HEAD`]);
    commitsDesdeTag = Number.parseInt(countRaw || '0', 10) || 0;
  }

  const statusRaw = executarGit(rootDir, ['status', '--porcelain=v1']);
  let staged = 0;
  let modified = 0;
  let untracked = 0;
  const arquivos = [];
  if (statusRaw) {
    const linhas = statusRaw.split(/\r?\n/).filter(Boolean);
    for (const linha of linhas) {
      const codigo = linha.slice(0, 2);
      const arquivo = linha.slice(3).trim();
      const tipo = classificarStatusPorcelain(codigo);
      if (tipo === 'untracked') untracked += 1;
      else if (tipo === 'staged') staged += 1;
      else if (tipo === 'staged_modified') {
        staged += 1;
        modified += 1;
      } else {
        modified += 1;
      }
      if (arquivos.length < 25) {
        arquivos.push({ codigo: codigo.trim() || 'M', tipo, caminho: arquivo });
      }
    }
  }

  const logRaw = executarGit(rootDir, ['log', '-n', '10', '--pretty=format:%h%x1f%s%x1f%cr%x1f%an']);
  const commitsRecentes = [];
  if (logRaw) {
    for (const linha of logRaw.split(/\r?\n/).filter(Boolean)) {
      const [hash, mensagem, tempoRelativo, autor] = linha.split('\x1f');
      commitsRecentes.push({
        hash: (hash || '').trim(),
        mensagem: (mensagem || '').trim(),
        tempoRelativo: (tempoRelativo || '').trim(),
        autor: (autor || '').trim()
      });
    }
  }

  const totalArquivos = statusRaw ? statusRaw.split(/\r?\n/).filter(Boolean).length : 0;

  return {
    ok: true,
    disponivel: true,
    atualizadoEm: agora,
    branch: branchRaw,
    ahead,
    behind,
    versaoPackage,
    ultimaTag,
    commitsDesdeTag,
    workingTree: {
      staged,
      modified,
      untracked,
      total: totalArquivos,
      arquivos
    },
    commitsRecentes
  };
}
