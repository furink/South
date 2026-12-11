// Harness Safe-Points: checkpoint/rollback Git para loops autônomos (Nível 0).
// Uso: node scripts/safe_point.mjs create|commit|rollback|status
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { git } from './lib/blast_radius.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_RAIZ = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin')
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');
const RAIZ = process.env.NEXUS_ROOT_DIR?.trim()
  ? path.resolve(process.env.NEXUS_ROOT_DIR.trim())
  : DEFAULT_RAIZ;
const ESTADO = '.agents/safe_point.json';

const lerEstado = (cwd) => {
  const f = path.join(cwd, ESTADO);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
};
const gravar = (cwd, obj) => {
  const f = path.join(cwd, ESTADO);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, f); // escrita atômica
};
const untracked = (cwd) => git(['ls-files', '--others', '--exclude-standard'], cwd).split(/\r?\n/).filter(Boolean);

export function criarSafePoint(cwd = RAIZ, tarefa = '') {
  const head = git(['rev-parse', 'HEAD'], cwd);
  let snap = '';
  try { snap = git(['stash', 'create', 'nexus-safe-point'], cwd); } catch { /* árvore limpa */ }
  const hash = snap || head;
  git(['update-ref', `refs/nexus/safepoint/${Date.now()}`, hash], cwd);
  const sp = { hash, head, tarefa, criadoEm: new Date().toISOString(), untrackedAntes: untracked(cwd) };
  gravar(cwd, sp);
  return sp;
}

export function reverterSafePoint(cwd = RAIZ) {
  const sp = lerEstado(cwd);
  if (!sp) throw new Error('nenhum safe-point registrado');
  git(['restore', `--source=${sp.hash}`, '--worktree', '--staged', '--', '.'], cwd);
  const antes = new Set(sp.untrackedAntes);
  const removidos = [];
  for (const f of untracked(cwd)) {
    if (antes.has(f) || f.startsWith('.agents/safe_point')) continue;
    fs.rmSync(path.join(cwd, f), { force: true });
    removidos.push(f);
  }
  return { restauradoPara: sp.hash, removidos };
}

export function confirmarSafePoint(cwd = RAIZ) {
  const f = path.join(cwd, ESTADO);
  if (fs.existsSync(f)) fs.rmSync(f);
  return { confirmado: true };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rawArgs = process.argv.slice(2);
  let rootDir = RAIZ;
  const pos = [];
  for (let i = 0; i < rawArgs.length; i++) {
    const a = rawArgs[i];
    if (a === '--') continue;
    if ((a === '--root' || a === '--cwd') && rawArgs[i + 1]) {
      rootDir = path.resolve(rawArgs[i + 1]);
      i++;
      continue;
    }
    if (a.startsWith('--root=') || a.startsWith('--cwd=')) {
      rootDir = path.resolve(a.slice(a.indexOf('=') + 1));
      continue;
    }
    pos.push(a);
  }
  const [cmd, ...resto] = pos;
  try {
    if (cmd === 'create') console.log(JSON.stringify(criarSafePoint(rootDir, resto.join(' '))));
    else if (cmd === 'commit') console.log(JSON.stringify(confirmarSafePoint(rootDir)));
    else if (cmd === 'rollback') console.log(JSON.stringify(reverterSafePoint(rootDir)));
    else if (cmd === 'status') console.log(JSON.stringify(lerEstado(rootDir)));
    else { console.error('Uso: safe_point.mjs create [tarefa] | commit | rollback | status'); process.exit(2); }
  } catch (e) { console.error(JSON.stringify({ erro: e.message })); process.exit(1); }
}
