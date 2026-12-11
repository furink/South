// Verify-and-Heal Loop (Nível 0, zero tokens).
// Uso: npm run harness:loop [-- --skip-heal --no-tests --with-lint --with-test --with-build --full --stack <nome> --allow-protected --scope a/,b/ --tarefa ID]
// Saída: "✅ LOOP_OK" (1 linha) ou JSON compacto com falhas. Exit 0 ok, 1 falha de verificação, 5/6 blast radius.
import fs from 'fs';
import path from 'path';
import { spawn, execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { carregarPolitica, verificarBranch, verificarEscopo, branchAtual, arquivosAlterados } from './lib/blast_radius.mjs';
import {
  carregarNexusConfig,
  resolverConfigProjeto,
  resolverStackAdapter,
  resolverComandosStack,
  filtrarTestesModificados,
  formatarComandoTesteArquivos,
  regexLocalizacaoErro,
} from './lib/stack_adapters.mjs';
import { resolverPerfil, etapaHarnessAtivaNoPerfil } from './lib/nexus_profiles.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_RAIZ = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin')
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');
const RAIZ = process.env.NEXUS_ROOT_DIR?.trim()
  ? path.resolve(process.env.NEXUS_ROOT_DIR.trim())
  : DEFAULT_RAIZ;

function rodar(nome, cmd, cwd = RAIZ) {
  return new Promise((resolve) => {
    const p = spawn(cmd, { cwd, shell: true });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => resolve({ nome, cmd, code, out }));
  });
}

// Extrai a primeira linha de erro útil (arquivo:linha quando houver) da saída.
export function resumirErro(out, adapter = null) {
  const texto = String(out || '');
  const linhas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const alvo = linhas.find((l) => /(error|erro|✖|❌|fail|not ok|inconsist|panic|exception)/i.test(l)) || linhas[linhas.length - 1] || '';
  const loc = texto.match(regexLocalizacaoErro(adapter));
  return { erro: alvo.slice(0, 240), arquivo: loc?.[1] || null, linha: loc ? Number(loc[2]) : null };
}

export function montarPlanoLoop(config = {}, {
  skipHeal = false,
  noTests = false,
  withLint = false,
  withTest = false,
  withBuild = false,
  full = false,
  stackOverride = null,
  profileOverride = null,
  arquivosModificados = [],
} = {}) {
  const perfil = resolverPerfil(config, profileOverride);
  const projeto = resolverConfigProjeto(config, profileOverride);
  const adapter = resolverStackAdapter(config, stackOverride);
  const comandos = resolverComandosStack(adapter);

  const heal = !skipHeal && Array.isArray(projeto.harness?.heal)
    ? projeto.harness.heal
      .filter((h) => h?.name && h?.cmd && etapaHarnessAtivaNoPerfil(h, 'heal', perfil))
      .map((h) => [h.name, h.cmd])
    : [];

  const verifyCompativeis = Array.isArray(projeto.harness?.verify)
    ? projeto.harness.verify.filter((v) => v?.name && v?.cmd && etapaHarnessAtivaNoPerfil(v, 'verify', perfil))
    : [];

  const verificacoes = [];
  const temVerifyCustom = verifyCompativeis.length > 0;
  if (temVerifyCustom) {
    for (const v of verifyCompativeis) {
      verificacoes.push([v.name, v.cmd]);
    }
    if ((full || withLint) && comandos.lint) verificacoes.push(['stack:lint', comandos.lint]);
    if ((full || withTest) && comandos.test) verificacoes.push(['stack:test', comandos.test]);
    if ((full || withBuild) && comandos.build) verificacoes.push(['stack:build', comandos.build]);
  } else {
    if (comandos.lint) verificacoes.push(['stack:lint', comandos.lint]);
    if (!noTests && comandos.test) verificacoes.push(['stack:test', comandos.test]);
    if ((full || withBuild) && comandos.build) verificacoes.push(['stack:build', comandos.build]);
  }

  if (!noTests && arquivosModificados.length) {
    const mod = filtrarTestesModificados(arquivosModificados, adapter);
    const cmdMod = formatarComandoTesteArquivos(adapter, mod);
    if (cmdMod && !verificacoes.some(([, c]) => c === cmdMod)) {
      verificacoes.push(['unit:modificados', cmdMod]);
    }
  }

  return { projeto, perfil, adapter, heal, verificacoes };
}

async function main() {
  const args = process.argv.slice(2);
  const val = (f) => { const i = args.indexOf(f); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null; };
  const rootDir = val('--root') ? path.resolve(val('--root')) : RAIZ;
  const stackOverride = val('--stack');
  const profileOverride = val('--profile');
  const config = carregarNexusConfig(rootDir);
  const configEfetivo = profileOverride ? { ...config, profile: profileOverride } : config;
  const politica = carregarPolitica(configEfetivo, { stackOverride, rootDir });
  const inicio = Date.now();

  const log = (reg) => {
    try {
      const f = path.join(rootDir, '.agents/logs/harness_runs.jsonl');
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.appendFileSync(f, JSON.stringify({ ts: new Date().toISOString(), tarefa_id: val('--tarefa'), duracao_ms: Date.now() - inicio, ...reg }) + '\n');
    } catch { /* log é best-effort */ }
  };

  const sair = (codigo, payload, reg) => {
    log({ resultado: codigo === 0 ? 'ok' : 'falha', ...reg });
    console.log(codigo === 0 ? '✅ LOOP_OK' : JSON.stringify(payload));
    process.exit(codigo);
  };

  const branch = branchAtual(rootDir);
  const lock = verificarBranch(branch, politica, { permitirProtegida: args.includes('--allow-protected') });
  if (!lock.ok) sair(5, { loop: 'BLOCKED', guardrail: 'protected_branch', motivo: lock.motivo, sugestao: 'crie uma branch feat/*, fix/* ou chore/*' }, { guardrail: 'protected_branch' });

  let mod = [];
  if (!args.includes('--no-tests')) {
    try {
      mod = execFileSync('git', ['diff', '--name-only', 'HEAD'], { cwd: rootDir, encoding: 'utf8' })
        .split(/\r?\n/)
        .map((f) => f.trim())
        .filter((f) => f && fs.existsSync(path.join(rootDir, f)));
    } catch { /* sem git */ }
  }

  const plano = montarPlanoLoop(config, {
    skipHeal: args.includes('--skip-heal'),
    noTests: args.includes('--no-tests'),
    withLint: args.includes('--with-lint'),
    withTest: args.includes('--with-test'),
    withBuild: args.includes('--with-build'),
    full: args.includes('--full'),
    stackOverride,
    profileOverride,
    arquivosModificados: mod,
  });

  const heal = [];
  for (const [nome, cmd] of plano.heal) {
    const r = await rodar(nome, cmd, rootDir);
    heal.push(nome + (r.code === 0 ? '' : ':falhou'));
  }

  const escopo = verificarEscopo(arquivosAlterados(rootDir), politica, val('--scope')?.split(','));
  if (!escopo.ok) sair(6, { loop: 'BLOCKED', guardrail: 'write_jail', violacoes: escopo.violacoes.slice(0, 10), sugestao: 'rode: node scripts/safe_point.mjs rollback' }, { guardrail: 'write_jail' });

  const resultados = await Promise.all(plano.verificacoes.map(([n, c]) => rodar(n, c, rootDir)));
  const falhas = resultados.filter((r) => r.code !== 0).map((r) => ({ etapa: r.nome, ...resumirErro(r.out, plano.adapter) }));
  const reg = {
    project: plano.projeto.projectName,
    profile: plano.perfil.nome,
    stack: plano.adapter.stack,
    branch,
    heal,
    etapas: resultados.map((r) => r.nome),
    falhas: falhas.length,
  };
  if (falhas.length) sair(1, { loop: 'FAIL', falhas }, reg);
  sair(0, null, reg);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
