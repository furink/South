// Verify-and-Heal Loop (Nível 0, zero tokens).
// Uso: npm run harness:loop [-- --skip-heal --no-tests --with-lint --with-test --with-build --with-typecheck --full --stack <nome> --allow-protected --scope a/,b/ --tarefa ID]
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
  montarPrefixoRunner,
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

export const MAX_ERROS_RESUMO_PADRAO = 5;

const EXT_FALLBACK_ERRO = ['mjs', 'cjs', 'js', 'ts', 'tsx', 'php', 'py', 'go', 'rs', 'cs', 'md', 'json', 'yaml', 'yml', 'toml'];
const RE_ANSI = /\x1b\[[0-9;]*m/g;
const RE_LINHA_ERRO = /(error|erro|✖|❌|fail|not ok|inconsist|panic|exception)/i;
const RE_RESUMO_RUIDO = /^(?:Found \d+ errors?\b|[✖❌]\s+\d+\s+problems?\b|npm\s+(?:ERR!|error)\s+(?:Lifecycle|code|path|command|errno)\b)/i;
const RE_ESLINT_LINHA = /^(\d+):(\d+)\s+error\b/i;

function construirRegexesLocalizacao(adapter = null) {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const extsAdapter = (adapter?.sourceExtensions || [])
    .map((e) => String(e).replace(/^\./, ''))
    .filter(Boolean)
    .map(esc);
  const exts = [...new Set([...extsAdapter, ...EXT_FALLBACK_ERRO])];
  const alt = exts.join('|');
  return {
    locColonRe: regexLocalizacaoErro(adapter),
    locParenRe: new RegExp(`([\\w./\\\\:-]+\\.(?:${alt}))\\((\\d+)(?:,\\d+)?\\)`),
    arquivoIsoladoRe: new RegExp(`^([A-Za-z]:\\\\[^\\s:*?"<>|]+|[\\w./\\\\-]+)\\.(?:${alt})$`),
  };
}

function extrairLocalizacaoLinha(linha, locColonRe, locParenRe) {
  const mColon = linha.match(locColonRe);
  if (mColon) return { arquivo: mColon[1], linha: Number(mColon[2]) };
  const mParen = linha.match(locParenRe);
  if (mParen) return { arquivo: mParen[1], linha: Number(mParen[2]) };
  return null;
}

// Extrai até maxErros erros distintos (arquivo:linha quando houver), preservando erro/arquivo/linha no topo.
export function resumirErro(out, adapter = null, { maxErros = MAX_ERROS_RESUMO_PADRAO } = {}) {
  const textoLimpo = String(out || '').replace(RE_ANSI, '');
  const linhas = textoLimpo.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!linhas.length) {
    return { erro: '', arquivo: null, linha: null, erros: [] };
  }

  const limite = Math.max(1, Number.isFinite(Number(maxErros)) ? Math.floor(Number(maxErros)) : MAX_ERROS_RESUMO_PADRAO);
  const { locColonRe, locParenRe, arquivoIsoladoRe } = construirRegexesLocalizacao(adapter);

  const erros = [];
  const vistos = new Set();
  let arquivoContexto = null;
  let primeiroResumo = null;

  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i];

    if (!RE_LINHA_ERRO.test(linha) && !/\bwarning\b/i.test(linha) && arquivoIsoladoRe.test(linha)) {
      arquivoContexto = linha;
      continue;
    }

    if (!RE_LINHA_ERRO.test(linha)) continue;

    if (RE_RESUMO_RUIDO.test(linha)) {
      if (primeiroResumo === null) primeiroResumo = linha;
      continue;
    }

    let loc = extrairLocalizacaoLinha(linha, locColonRe, locParenRe);
    if (!loc && arquivoContexto) {
      const mEslint = linha.match(RE_ESLINT_LINHA);
      if (mEslint) {
        loc = { arquivo: arquivoContexto, linha: Number(mEslint[1]) };
      }
    }
    if (!loc && i + 1 < linhas.length && !RE_LINHA_ERRO.test(linhas[i + 1])) {
      loc = extrairLocalizacaoLinha(linhas[i + 1], locColonRe, locParenRe);
    }

    const entry = {
      erro: linha.slice(0, 240),
      arquivo: loc?.arquivo || null,
      linha: loc ? loc.linha : null,
    };
    const chave = `${entry.arquivo || ''}|${entry.linha ?? ''}|${entry.erro.trim().toLowerCase()}`;
    if (!vistos.has(chave)) {
      vistos.add(chave);
      erros.push(entry);
      if (erros.length >= limite) break;
    }
  }

  if (!erros.length) {
    const alvo = primeiroResumo || linhas[linhas.length - 1] || '';
    const loc = extrairLocalizacaoLinha(textoLimpo, locColonRe, locParenRe);
    if (alvo) {
      erros.push({
        erro: alvo.slice(0, 240),
        arquivo: loc?.arquivo || null,
        linha: loc ? loc.linha : null,
      });
    }
  } else if (erros[0].arquivo === null) {
    const locGlobal = extrairLocalizacaoLinha(textoLimpo, locColonRe, locParenRe);
    if (locGlobal) {
      erros[0] = {
        ...erros[0],
        arquivo: locGlobal.arquivo,
        linha: locGlobal.linha,
      };
    }
  }

  const primeiro = erros[0] || { erro: '', arquivo: null, linha: null };
  return {
    erro: primeiro.erro,
    arquivo: primeiro.arquivo,
    linha: primeiro.linha,
    erros,
  };
}

export function resolverComandoTypecheck(config = {}, adapter = null, { rootDir = null, comandos = null } = {}) {
  const customStack = config?.stackAdapters?.[adapter?.stack]?.typecheck;
  const customHarness = config?.harness?.typecheck;
  const override = customStack !== undefined ? customStack : customHarness;

  let cmd = null;
  let host = false;
  let runnerOverride = null;

  if (override !== undefined) {
    if (override === null || override === false) return null;
    if (typeof override === 'string') {
      cmd = override.trim() || null;
    } else if (typeof override === 'object') {
      const cmdBruto = override.cmd ?? override.comando ?? null;
      cmd = typeof cmdBruto === 'string' && cmdBruto.trim() ? cmdBruto.trim() : null;
      host = override.host === true || override.runner === false || override.runner === 'host' || override.runner === 'none';
      runnerOverride = !host && override.runner && typeof override.runner === 'object' ? override.runner : null;
    }
  } else if (adapter?.stack === 'node-typescript') {
    if (rootDir) {
      if (fs.existsSync(path.join(rootDir, 'tsconfig.electron.json'))) {
        cmd = 'npx tsc --noEmit -p tsconfig.electron.json';
      } else if (fs.existsSync(path.join(rootDir, 'tsconfig.json'))) {
        cmd = 'npx tsc --noEmit';
      } else {
        cmd = null;
      }
    } else {
      cmd = 'npx tsc --noEmit';
    }
  }

  if (!cmd) return null;
  if (host) return cmd;

  const prefixoEfetivo = runnerOverride
    ? montarPrefixoRunner(runnerOverride)
    : (comandos?.prefixo || null);
  if (!prefixoEfetivo) return cmd;
  if (cmd === prefixoEfetivo || cmd.startsWith(`${prefixoEfetivo} `)) return cmd;
  return `${prefixoEfetivo} ${cmd}`;
}

export function montarPlanoLoop(config = {}, {
  skipHeal = false,
  noTests = false,
  withLint = false,
  withTest = false,
  withBuild = false,
  withTypecheck = false,
  full = false,
  stackOverride = null,
  profileOverride = null,
  rootDir = null,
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

  if (withTypecheck) {
    const cmdTypecheck = resolverComandoTypecheck(config, adapter, { rootDir, comandos });
    if (
      cmdTypecheck &&
      !verificacoes.some(([n, c]) => n === 'stack:typecheck' || c === cmdTypecheck)
    ) {
      verificacoes.push(['stack:typecheck', cmdTypecheck]);
    }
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
    withTypecheck: args.includes('--with-typecheck'),
    full: args.includes('--full'),
    stackOverride,
    profileOverride,
    rootDir,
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
