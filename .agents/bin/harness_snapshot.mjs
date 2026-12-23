#!/usr/bin/env node
// Gerador de snapshot dinâmico Nível 0 (zero novas dependências, meta < 50 ms no motor).
// Coleta estado Git estritamente read-only via execFileSync('git', ...) sem shell: true
// e sintetiza .agents/inbox.json e .agents/handoff.json com tolerância à ausência.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { resolverRaizReal, validarCaminhoWorkspace } from './lib/workspace_jail.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_RAIZ = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin')
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');

export const SUBCOMANDOS_GIT_READONLY = new Set(['branch', 'status', 'log']);
export const MAX_COMMITS_PADRAO = 3;
export const MAX_STATUS_PADRAO = 20;
export const MAX_INBOX_ATIVOS_PADRAO = 5;

const FLAGS_BRANCH_PERMITIDAS = new Set([
  '--show-current',
  '--list',
  '-v',
  '-vv',
  '--no-color',
  '--all',
  '-a',
  '--remotes',
  '-r',
]);

const FLAGS_STATUS_PERMITIDAS = new Set([
  '--short',
  '-s',
  '--porcelain',
  '--branch',
  '-b',
  '--no-ahead-behind',
  '-uno',
  '-unormal',
  '-uall',
]);

const AJUDA = `Uso:
  node scripts/harness_snapshot.mjs [--json] [--compact] [--max-commits <N>] [--max-status <N>] [--root <dir>]

Opções:
  --json              Emite saída estruturada em JSON no stdout
  --compact           Emite saída textual compacta (ideal para prompts)
  --max-commits <N>   Número máximo de commits em git log (padrão: ${MAX_COMMITS_PADRAO})
  --max-status <N>    Número máximo de linhas em git status --short (padrão: ${MAX_STATUS_PADRAO})
  --root, --cwd <dir> Diretório raiz do workspace (padrão: raiz do repositório)
  -h, --help          Exibe esta ajuda
`;

function erroGitBloqueado(mensagem) {
  const err = new Error(mensagem);
  err.code = 'GIT_MUTACAO_BLOQUEADA';
  return err;
}

/**
 * Valida que os argumentos do Git pertencem estritamente a operações read-only permitidas.
 */
export function validarComandoGitReadOnly(args) {
  if (!Array.isArray(args) || args.length === 0 || args.some((a) => typeof a !== 'string' || !a.length)) {
    throw erroGitBloqueado('Argumentos Git inválidos ou vazios.');
  }

  const [sub, ...rest] = args;
  if (!SUBCOMANDOS_GIT_READONLY.has(sub)) {
    throw erroGitBloqueado(`Subcomando Git bloqueado (não read-only): "${sub}".`);
  }

  if (sub === 'branch') {
    for (const arg of rest) {
      if (!FLAGS_BRANCH_PERMITIDAS.has(arg)) {
        throw erroGitBloqueado(`Flag ou argumento não permitido em "git branch": "${arg}".`);
      }
    }
    return true;
  }

  if (sub === 'status') {
    for (const arg of rest) {
      if (!FLAGS_STATUS_PERMITIDAS.has(arg)) {
        throw erroGitBloqueado(`Flag ou argumento não permitido em "git status": "${arg}".`);
      }
    }
    return true;
  }

  if (sub === 'log') {
    for (let i = 0; i < rest.length; i++) {
      const arg = rest[i];
      if (arg === '-n') {
        const valor = rest[++i];
        if (!valor || !/^[1-9]\d*$/.test(valor)) {
          throw erroGitBloqueado(`Valor inválido para "-n" em "git log": "${valor ?? ''}".`);
        }
        continue;
      }
      if (arg === '--oneline' || arg === '--no-decorate') {
        continue;
      }
      if (/^--max-count=[1-9]\d*$/.test(arg)) {
        continue;
      }
      if (/^--(?:format|pretty)=.+$/.test(arg)) {
        continue;
      }
      throw erroGitBloqueado(`Flag ou argumento não permitido em "git log": "${arg}".`);
    }
    return true;
  }

  return true;
}

/**
 * Executa subcomando Git estritamente read-only via `execFileSync` sem `shell: true`.
 */
export function executarGitReadOnly(args, { cwd = DEFAULT_RAIZ, execFileSyncFn = execFileSync, timeoutMs = 5000 } = {}) {
  validarComandoGitReadOnly(args);
  return execFileSyncFn('git', args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    timeout: timeoutMs,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function statusVazio() {
  return {
    limpo: true,
    total: 0,
    staged: 0,
    modificados: 0,
    naoRastreados: 0,
    linhas: [],
    truncado: false,
  };
}

function parsearStatusShort(saida, maxStatus) {
  const todasLinhas = String(saida ?? '')
    .split(/\r?\n/)
    .filter((l) => l.length > 0);

  let staged = 0;
  let modificados = 0;
  let naoRastreados = 0;

  for (const l of todasLinhas) {
    if (l.startsWith('??')) {
      naoRastreados++;
      continue;
    }
    const idx = l[0] ?? ' ';
    const wt = l[1] ?? ' ';
    if (idx !== ' ' && idx !== '?') staged++;
    if (wt !== ' ' && idx !== '?') modificados++;
  }

  return {
    limpo: todasLinhas.length === 0,
    total: todasLinhas.length,
    staged,
    modificados,
    naoRastreados,
    linhas: todasLinhas.slice(0, maxStatus),
    truncado: todasLinhas.length > maxStatus,
  };
}

function parsearCommitsOneline(saida) {
  return String(saida ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((linha) => {
      const sp = linha.indexOf(' ');
      if (sp === -1) return { hash: linha, mensagem: '', linha };
      return {
        hash: linha.slice(0, sp),
        mensagem: linha.slice(sp + 1).trim(),
        linha,
      };
    });
}

function isErroSemCommits(err) {
  const msg = `${err?.stderr ?? ''}\n${err?.message ?? ''}`;
  return err?.status === 128 && /does not have any commits yet|your current branch .* does not have any commits/i.test(msg);
}

/**
 * Coleta estado Git read-only (branch atual, status --short e últimos commits).
 */
export function coletarEstadoGit(raizReal, { maxCommits = MAX_COMMITS_PADRAO, maxStatus = MAX_STATUS_PADRAO, execFileSyncFn = execFileSync } = {}) {
  let branchOut;
  try {
    branchOut = executarGitReadOnly(['branch', '--show-current'], { cwd: raizReal, execFileSyncFn });
  } catch (err) {
    const motivo = err?.code === 'ENOENT'
      ? 'git indisponível no ambiente'
      : (String(err?.stderr || err?.message || 'repositório Git indisponível').trim().split(/\r?\n/)[0]);
    return {
      disponivel: false,
      branch: null,
      status: statusVazio(),
      commits: [],
      erro: motivo,
    };
  }

  const branchLimpa = String(branchOut ?? '').trim();
  const branch = branchLimpa || null;

  let status = statusVazio();
  let erro = null;
  try {
    const statusOut = executarGitReadOnly(['status', '--short'], { cwd: raizReal, execFileSyncFn });
    status = parsearStatusShort(statusOut, maxStatus);
  } catch (err) {
    erro = String(err?.stderr || err?.message || 'falha ao ler git status').trim().split(/\r?\n/)[0];
  }

  let commits = [];
  try {
    const logOut = executarGitReadOnly(['log', '-n', String(maxCommits), '--oneline'], { cwd: raizReal, execFileSyncFn });
    commits = parsearCommitsOneline(logOut);
  } catch (err) {
    if (!isErroSemCommits(err) && !erro) {
      erro = String(err?.stderr || err?.message || 'falha ao ler git log').trim().split(/\r?\n/)[0];
    }
  }

  return {
    disponivel: true,
    branch,
    status,
    commits,
    erro,
  };
}

function resumirTexto(valor, limite) {
  const limpo = String(valor ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!limpo) return '';
  return limpo.length > limite ? `${limpo.slice(0, limite - 1)}…` : limpo;
}

function lerJsonSeguroWorkspace(raizReal, relPath) {
  const valid = validarCaminhoWorkspace(relPath, {
    rootDir: raizReal,
    permitirDiretorio: false,
    exigirExistencia: false,
    bloquearSensiveis: true,
  });

  if (!valid.ok) {
    return { ok: false, presente: false, dados: null, erro: valid.motivo };
  }

  if (!fs.existsSync(valid.realPath)) {
    return { ok: true, presente: false, dados: null, erro: null };
  }

  try {
    const raw = fs.readFileSync(valid.realPath, 'utf8');
    return { ok: true, presente: true, dados: JSON.parse(raw), erro: null };
  } catch {
    return { ok: false, presente: true, dados: null, erro: `JSON inválido em ${relPath}` };
  }
}

/**
 * Resume `.agents/inbox.json` tolerando ausência e JSON inválido.
 */
export function resumirInbox(raizReal, { maxAtivos = MAX_INBOX_ATIVOS_PADRAO } = {}) {
  const contadoresVazios = {
    pendente: 0,
    em_execucao: 0,
    aguardando_humano: 0,
    bloqueada: 0,
    concluida: 0,
  };

  const leitura = lerJsonSeguroWorkspace(raizReal, '.agents/inbox.json');
  if (!leitura.presente || !leitura.ok) {
    return {
      presente: leitura.presente,
      contadores: contadoresVazios,
      ativos: [],
      proximo: null,
      erro: leitura.erro,
    };
  }

  const itens = Array.isArray(leitura.dados?.itens) ? leitura.dados.itens : [];
  const contadores = { ...contadoresVazios };
  const statusAtivos = new Set(['em_execucao', 'pendente', 'aguardando_humano', 'bloqueada']);

  for (const item of itens) {
    const st = item?.status;
    if (st && Object.prototype.hasOwnProperty.call(contadores, st)) {
      contadores[st]++;
    }
  }

  const mapearResumo = (item) => ({
    id: item?.id ?? null,
    status: item?.status ?? null,
    persona: item?.personaSugerida ?? item?.persona ?? null,
    tipo: item?.tipo ?? null,
    texto: resumirTexto(item?.texto, 100),
  });

  const ativos = itens
    .filter((i) => statusAtivos.has(i?.status))
    .slice(0, maxAtivos)
    .map(mapearResumo);

  const emExecucao = itens.find((i) => i?.status === 'em_execucao');
  const pendentes = itens.filter((i) => i?.status === 'pendente');
  const proximoItem = emExecucao || (pendentes.length > 0 ? pendentes[pendentes.length - 1] : null);

  return {
    presente: true,
    contadores,
    ativos,
    proximo: proximoItem ? mapearResumo(proximoItem) : null,
    erro: null,
  };
}

/**
 * Resume `.agents/handoff.json` tolerando ausência e JSON inválido.
 */
export function resumirHandoff(raizReal) {
  const vazio = {
    presente: false,
    tarefa_id: null,
    persona: null,
    estado: null,
    iteracao: 0,
    tier: null,
    subtarefas_concluidas: 0,
    arquivos_modificados: 0,
    failed_attempts: 0,
    ultimo_erro: null,
    proximo_passo: '',
    erro: null,
  };

  const leitura = lerJsonSeguroWorkspace(raizReal, '.agents/handoff.json');
  if (!leitura.presente || !leitura.ok || !leitura.dados || typeof leitura.dados !== 'object') {
    return {
      ...vazio,
      presente: leitura.presente,
      erro: leitura.erro,
    };
  }

  const h = leitura.dados;
  const falhas = Array.isArray(h.failed_attempts) ? h.failed_attempts : [];
  const ultimaFalha = falhas.length > 0 ? falhas[falhas.length - 1] : null;
  const erroBruto = ultimaFalha
    ? (ultimaFalha.error_signature || ultimaFalha.why_it_failed || ultimaFalha.erro || '')
    : '';
  const ultimoErro = erroBruto ? resumirTexto(erroBruto, 120) : null;

  return {
    presente: true,
    tarefa_id: h.tarefa_id ?? null,
    persona: h.persona ?? null,
    estado: h.estado ?? null,
    iteracao: Number.isFinite(Number(h.iteracao)) ? Number(h.iteracao) : 0,
    tier: h.tier ?? null,
    subtarefas_concluidas: Array.isArray(h.subtarefas_concluidas) ? h.subtarefas_concluidas.length : 0,
    arquivos_modificados: Array.isArray(h.arquivos_modificados) ? h.arquivos_modificados.length : 0,
    failed_attempts: falhas.length,
    ultimo_erro: ultimoErro,
    proximo_passo: resumirTexto(h.proximo_passo_exato, 140),
    erro: null,
  };
}

/**
 * Gera o snapshot completo do workspace em Nível 0.
 */
export function coletarSnapshot({
  rootDir = DEFAULT_RAIZ,
  maxCommits = MAX_COMMITS_PADRAO,
  maxStatus = MAX_STATUS_PADRAO,
  maxInboxAtivos = MAX_INBOX_ATIVOS_PADRAO,
  execFileSyncFn = execFileSync,
} = {}) {
  const t0 = performance.now();
  const raizReal = resolverRaizReal(rootDir);
  const git = coletarEstadoGit(raizReal, { maxCommits, maxStatus, execFileSyncFn });
  const inbox = resumirInbox(raizReal, { maxAtivos: maxInboxAtivos });
  const handoff = resumirHandoff(raizReal);
  const t1 = performance.now();

  return {
    ok: true,
    rootDir: raizReal,
    duracaoMs: Number((t1 - t0).toFixed(2)),
    git,
    inbox,
    handoff,
  };
}

/**
 * Formata o snapshot em texto determinístico (sem timestamp nem duração).
 */
export function formatarSnapshotTexto(snapshot, { compacto = false } = {}) {
  const linhas = [];
  const git = snapshot?.git || {};
  const status = git.status || statusVazio();
  const commits = Array.isArray(git.commits) ? git.commits : [];

  if (!git.disponivel) {
    linhas.push(`Branch: (indisponível — ${git.erro || 'não é um repositório Git'})`);
    linhas.push('Status: (indisponível)');
    linhas.push('Últimos commits: (indisponível)');
  } else {
    linhas.push(`Branch: ${git.branch || '(HEAD destacado)'}`);
    if (status.limpo) {
      linhas.push('Status: limpo (0 alterações)');
    } else {
      const partes = [];
      if (status.staged) partes.push(`${status.staged} staged`);
      if (status.modificados) partes.push(`${status.modificados} modificado(s)`);
      if (status.naoRastreados) partes.push(`${status.naoRastreados} não rastreado(s)`);
      const detalhe = partes.length ? ` (${partes.join(', ')})` : '';
      linhas.push(`Status: ${status.total} alteração(ões)${detalhe}`);
      for (const l of status.linhas || []) {
        linhas.push(`  ${l}`);
      }
      if (status.truncado) {
        linhas.push(`  ... (+${status.total - (status.linhas?.length || 0)} linha(s))`);
      }
    }

    if (commits.length === 0) {
      linhas.push('Últimos commits: (nenhum)');
    } else {
      linhas.push('Últimos commits:');
      for (const c of commits) {
        linhas.push(`  ${c.linha || `${c.hash} ${c.mensagem}`.trim()}`);
      }
    }
  }

  const inbox = snapshot?.inbox || {};
  if (!inbox.presente) {
    linhas.push(inbox.erro ? `Inbox: (erro — ${inbox.erro})` : 'Inbox: (ausente)');
  } else if (inbox.erro) {
    linhas.push(`Inbox: (erro — ${inbox.erro})`);
  } else {
    const c = inbox.contadores || {};
    linhas.push(
      `Inbox: ${c.pendente || 0} pendente(s), ${c.em_execucao || 0} em execução, ${c.aguardando_humano || 0} aguardando humano, ${c.bloqueada || 0} bloqueada(s), ${c.concluida || 0} concluída(s)`,
    );
    if (inbox.proximo) {
      linhas.push(`  Próximo: ${inbox.proximo.id} [${inbox.proximo.status}] ${inbox.proximo.persona || ''}`.trimEnd());
    }
    if (!compacto && Array.isArray(inbox.ativos) && inbox.ativos.length > 0) {
      for (const it of inbox.ativos) {
        linhas.push(`  - ${it.id} [${it.status}] (${it.persona || '-'}) ${it.texto}`.trimEnd());
      }
    }
  }

  const handoff = snapshot?.handoff || {};
  if (!handoff.presente) {
    linhas.push(handoff.erro ? `Handoff: (erro — ${handoff.erro})` : 'Handoff: (ausente)');
  } else if (handoff.erro) {
    linhas.push(`Handoff: (erro — ${handoff.erro})`);
  } else {
    const partes = [
      handoff.tarefa_id || '(sem tarefa)',
      `estado=${handoff.estado || '-'}`,
      `iter=${handoff.iteracao ?? 0}`,
      handoff.persona ? `persona=${handoff.persona}` : null,
      handoff.tier ? `tier=${handoff.tier}` : null,
    ].filter(Boolean);
    linhas.push(`Handoff: ${partes.join(' | ')}`);
    if (handoff.ultimo_erro) {
      linhas.push(`  Último erro: ${handoff.ultimo_erro}`);
    }
    if (!compacto && handoff.proximo_passo) {
      linhas.push(`  Próximo passo: ${handoff.proximo_passo}`);
    }
  }

  return linhas.join('\n');
}

function parseInteiroPositivo(valor, flag) {
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`O valor de "${flag}" deve ser um inteiro positivo (recebido: "${valor}").`);
  }
  return n;
}

/**
 * Faz parsing das flags CLI do `harness_snapshot.mjs`.
 */
export function parseSnapshotArgs(argv = []) {
  let json = false;
  let compact = false;
  let help = false;
  let maxCommits = MAX_COMMITS_PADRAO;
  let maxStatus = MAX_STATUS_PADRAO;
  let rootDir = process.env.NEXUS_ROOT_DIR?.trim()
    ? path.resolve(process.env.NEXUS_ROOT_DIR.trim())
    : DEFAULT_RAIZ;

  const exigirValor = (flag, next) => {
    if (next === undefined || next === '' || next.startsWith('--')) {
      throw new Error(`A opção "${flag}" requer um valor.`);
    }
    return next;
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') continue;
    if (a === '-h' || a === '--help') {
      help = true;
      continue;
    }
    if (a === '--json') {
      json = true;
      continue;
    }
    if (a === '--compact') {
      compact = true;
      continue;
    }
    if (a === '--max-commits') {
      maxCommits = parseInteiroPositivo(exigirValor('--max-commits', argv[++i]), '--max-commits');
      continue;
    }
    if (a.startsWith('--max-commits=')) {
      maxCommits = parseInteiroPositivo(a.slice('--max-commits='.length), '--max-commits');
      continue;
    }
    if (a === '--max-status') {
      maxStatus = parseInteiroPositivo(exigirValor('--max-status', argv[++i]), '--max-status');
      continue;
    }
    if (a.startsWith('--max-status=')) {
      maxStatus = parseInteiroPositivo(a.slice('--max-status='.length), '--max-status');
      continue;
    }
    if (a === '--root' || a === '--cwd') {
      rootDir = path.resolve(exigirValor(a, argv[++i]));
      continue;
    }
    if (a.startsWith('--root=')) {
      rootDir = path.resolve(a.slice('--root='.length));
      continue;
    }
    if (a.startsWith('--cwd=')) {
      rootDir = path.resolve(a.slice('--cwd='.length));
      continue;
    }
    throw new Error(`Opção desconhecida: "${a}".`);
  }

  return { json, compact, help, maxCommits, maxStatus, rootDir };
}

function main() {
  let opts;
  try {
    opts = parseSnapshotArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`❌ ${err.message}`);
    process.exit(2);
  }

  if (opts.help) {
    console.log(AJUDA);
    process.exit(0);
  }

  const snap = coletarSnapshot({
    rootDir: opts.rootDir,
    maxCommits: opts.maxCommits,
    maxStatus: opts.maxStatus,
  });

  if (opts.json) {
    console.log(JSON.stringify(snap, null, 2));
  } else {
    console.log(formatarSnapshotTexto(snap, { compacto: opts.compact }));
  }

  process.exit(0);
}

const isEntrypoint = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isEntrypoint) {
  main();
}
