#!/usr/bin/env node
// CLI Standalone do GruppeNexus — Ponto de Entrada Único (Fase 2, ADR-MS-04).
// Uso:
//   nexus <comando> [opções]
//   Gestão:   init | adopt | upgrade | uninstall | doctor | migrate-local
//   Operação: status | sync | check | loop | map | outline | search | snapshot | guard | safepoint | estrategia | lotes | ralph | escritorio | evals

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  SOURCE_REPO_ROOT,
  executarAdopt,
  executarInit,
  executarUpgrade,
  executarUninstall,
} from './lib/brownfield_reconciler.mjs';
import { executarDoctor, formatarRelatorioDoctor } from './lib/harness_doctor.mjs';
import { executarMigrateLocal, formatarRelatorioMigrateLocal } from './lib/migrate_local.mjs';
import { CORE_BIN_DIR, isEvalExclusivoRepoMae } from './lib/harness_layers.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const SUBCOMANDOS_GESTAO = ['init', 'adopt', 'upgrade', 'uninstall', 'doctor', 'migrate-local'];
export const SUBCOMANDOS_OPERACIONAIS = [
  'status',
  'sync',
  'check',
  'loop',
  'map',
  'outline',
  'search',
  'snapshot',
  'guard',
  'safepoint',
  'estrategia',
  'lotes',
  'ralph',
  'escritorio',
  'evals',
];
export const TODOS_SUBCOMANDOS = [...SUBCOMANDOS_GESTAO, ...SUBCOMANDOS_OPERACIONAIS];

const DELEGADOS = {
  status: { script: 'agt_status.mjs', argsPrefix: [] },
  sync: { script: 'sync_harness.mjs', argsPrefix: ['--sync'] },
  check: { script: 'sync_harness.mjs', argsPrefix: ['--check'] },
  loop: { script: 'harness_loop.mjs', argsPrefix: [] },
  map: { script: 'harness_map.mjs', argsPrefix: [] },
  outline: { script: 'harness_outline.mjs', argsPrefix: [] },
  search: { script: 'harness_search.mjs', argsPrefix: [] },
  snapshot: { script: 'harness_snapshot.mjs', argsPrefix: [] },
  guard: { script: 'blast_radius.mjs', argsPrefix: [] },
  safepoint: { script: 'safe_point.mjs', argsPrefix: [] },
  estrategia: { script: 'harness_estrategia.mjs', argsPrefix: [] },
  lotes: { script: 'harness_lotes.mjs', argsPrefix: [] },
  ralph: { script: 'nexus_ralph.mjs', argsPrefix: [] },
  escritorio: { script: 'escritorio/nexus_control.mjs', argsPrefix: [] },
};

const AJUDA = `GruppeNexus CLI — Ponto de Entrada Único & Harness Multi-Stack

Uso:
  nexus <comando> [opções]

Comandos de Gestão e Diagnóstico:
  init                  Inicializa estrutura .agents/ parametrizada (use --migrate para modo Brownfield)
  adopt                 Adota/reconcilia repositório existente (Brownfield) em 4 passos não-destrutivos
  upgrade               Atualiza exclusivamente a camada Core preservando 100% da camada Project
  uninstall             Remove camadas Core/Runtime/Generated e limpa .git/info/exclude sem tocar em versionados
  doctor                Executa checkup Nível 0 (< 1s): Node, Docker, agentRunner, WSL, imports e officePort
  migrate-local         Converte adaptação manual local (ex.: adaptacao_local/) para pontos oficiais Project

Comandos Operacionais Diários:
  status                Atualiza ou consulta estado dos agentes (agt_status)
  sync                  Sincroniza arquivos gerados multiplataforma a partir de .agents/
  check                 Audita sincronização e marcadores não resolvidos (audit:harness)
  loop                  Executa Verify-and-Heal Loop Nível 0 (harness_loop)
  map                   Regenera .agents/codebase_map.md (harness_map)
  outline               Extrai símbolos e faixas de linhas L<inicio>-L<fim> (harness_outline)
  search                Executa busca em lote deduplicada via rg/fallback Node (harness_search)
  snapshot              Gera snapshot rápido do repo (Git read-only + inbox/handoff) (harness_snapshot)
  guard                 Valida Blast Radius, branch protegida e Write Jail
  safepoint             Gerencia checkpoints/rollback Git (create|commit|rollback|status)
  estrategia            Classifica estratégia de execução (Sessão Única vs. Ralph vs. Multi-Agente)
  lotes                 Registra e controla os lotes do /planejar-goal (listar|validar|iniciar|concluir|arquivar)
  ralph                 Executa Bounded Ralph Loop sobre .agents/inbox.json
  escritorio            Controla servidor do Escritório Virtual (start|stop|status|toggle)
  evals                 Executa suíte determinística de evals (tests/evals/*.test.mjs)

Opções de Gestão (init/adopt/upgrade/uninstall/doctor):
  --migrate             Em \`init\`, aciona o reconciliador Brownfield equivalente a \`adopt\`
  --unversioned         Modo local (installMode: "local"): não altera package.json/.gitignore e usa .git/info/exclude
  --with-npm-scripts    Força adição de scripts npm do harness no package.json (ignorado em --unversioned)
  --keep-memory         Em \`uninstall\`, preserva a pasta \`.agents/memory/\`
  --dry-run             Executa apenas diagnóstico/simulação sem alterar nenhum arquivo no disco
  --root, --cwd <dir>   Diretório raiz do repositório alvo (padrão: diretório atual)
  --profile <perfil>    Perfil do harness: lite | enterprise (auto-detectado no modo adopt)
  --stack <stack>       Stack: node-typescript | python | go | rust | csharp | php-laravel | php | generic (auto-detectada)
  --provider <prov>     Provider do agentRunner: antigravity | claude | cursor (padrão: antigravity)
  --trello <on|off>     Ativa/desativa integração Trello em nexus.config.json (padrão: off no lite)
  --port <porta>        Porta HTTP do Escritório Virtual (padrão: 3333 no GruppeDesktop ou 3334-3399 determinística)
  --container <nome>    Em \`migrate-local\`, define runner Docker (\`tipo: "docker"\`)
  --service <nome>      Em \`migrate-local\`, define runner Docker Compose (\`tipo: "docker-compose"\`)
  --name <nome>         Nome do projeto para o manifesto .agents/nexus.config.json
  --force               Em \`init\` (sem --migrate), permite inicializar mesmo com artefatos existentes
  --skip-validation     Pula a execução automática do Passo 4 (test:evals + audit_docs)
  --json                Emite saída estruturada em JSON
  -h, --help            Exibe esta ajuda
`;

export function parseNexusCliArgs(argv = []) {
  const flags = new Set();
  const opcoes = new Map();
  const posicionais = [];
  const comValor = new Set(['--root', '--cwd', '--profile', '--stack', '--name', '--provider', '--trello', '--port', '--container', '--service']);

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') continue;
    if (a === '-h') { flags.add('--help'); continue; }
    if (a === '-v') { flags.add('--version'); continue; }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) {
        opcoes.set(a.slice(0, eq), a.slice(eq + 1));
      } else if (comValor.has(a)) {
        const val = argv[i + 1];
        if (!val || val.startsWith('--')) {
          throw new Error(`A opção "${a}" requer um valor.`);
        }
        opcoes.set(a, val);
        i++;
      } else {
        flags.add(a);
      }
    } else {
      posicionais.push(a);
    }
  }

  return {
    comando: posicionais[0] || null,
    alvoPosicional: posicionais[1] || null,
    flags,
    opcoes,
  };
}

function extrairRootDeArgs(args = [], cwd = process.cwd()) {
  let rootArg = null;
  const semRoot = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--' && i === 0) continue;
    if (a === '--root' || a === '--cwd') {
      const val = args[i + 1];
      if (!val || val.startsWith('--')) {
        throw new Error(`A opção "${a}" requer um valor.`);
      }
      rootArg = val;
      i++;
      continue;
    }
    if (a.startsWith('--root=') || a.startsWith('--cwd=')) {
      rootArg = a.slice(a.indexOf('=') + 1);
      continue;
    }
    semRoot.push(a);
  }
  return {
    rootAlvo: path.resolve(cwd, rootArg || '.'),
    argsSemRoot: semRoot,
    argsEncaminhados: args.filter((a, idx) => !(a === '--' && idx === 0)),
  };
}

function resolverScriptDelegado(rootAlvo, scriptRel) {
  const candidatos = [
    path.join(rootAlvo, CORE_BIN_DIR, scriptRel),
    path.join(rootAlvo, 'scripts', scriptRel),
    path.join(__dirname, scriptRel),
    path.join(SOURCE_REPO_ROOT, 'scripts', scriptRel),
  ];
  return candidatos.find((p) => fs.existsSync(p)) || null;
}

function executarSubprocessoDelegado(cmdArgs, { cwd, env, stdout, stderr }) {
  const usaConsolePadrao = stdout === console.log && stderr === console.error;
  if (usaConsolePadrao) {
    const r = spawnSync(process.execPath, cmdArgs, {
      cwd,
      env,
      stdio: 'inherit',
      windowsHide: true,
    });
    return r.status ?? (r.error ? 1 : 0);
  }
  const r = spawnSync(process.execPath, cmdArgs, {
    cwd,
    env,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (r.stdout) stdout(r.stdout.replace(/\r?\n$/, ''));
  if (r.stderr) stderr(r.stderr.replace(/\r?\n$/, ''));
  return r.status ?? (r.error ? 1 : 0);
}

function executarSubcomandoEvals(restArgs, { cwd, stdout, stderr }) {
  const { rootAlvo, argsSemRoot } = extrairRootDeArgs(restArgs, cwd);
  const candidatosEvals = [
    path.join(rootAlvo, 'tests', 'evals'),
    path.join(SOURCE_REPO_ROOT, 'tests', 'evals'),
  ];
  const evalsDir = candidatosEvals.find((d) => {
    if (!fs.existsSync(d) || !fs.statSync(d).isDirectory()) return false;
    return fs.readdirSync(d).some((f) => f.endsWith('.test.mjs'));
  });
  if (!evalsDir) {
    stderr(`❌ Diretório tests/evals/ com suítes *.test.mjs não encontrado para "${rootAlvo}".`);
    return 1;
  }

  const isMotherRepo = path.resolve(rootAlvo) === path.resolve(SOURCE_REPO_ROOT);
  const arquivosTeste = fs.readdirSync(evalsDir)
    .filter((f) => f.endsWith('.test.mjs') && (isMotherRepo || !isEvalExclusivoRepoMae(`tests/evals/${f}`)))
    .sort()
    .map((f) => path.join(evalsDir, f));

  const execRoot = path.resolve(evalsDir, '..', '..');
  const flagsExtras = argsSemRoot.filter((a) => a !== '--');
  return executarSubprocessoDelegado(['--test', ...flagsExtras, ...arquivosTeste], {
    cwd: execRoot,
    env: {
      ...process.env,
      NEXUS_EVAL_ROOT: rootAlvo,
    },
    stdout,
    stderr,
  });
}

export function executarCliNexus(
  argv = process.argv.slice(2),
  { cwd = process.cwd(), stdout = console.log, stderr = console.error, doctorOpts = {} } = {},
) {
  try {
    const primeiroToken = argv.find((a) => a !== '--') || null;
    if (!primeiroToken || primeiroToken === '-h' || primeiroToken === '--help' || primeiroToken === 'help') {
      stdout(AJUDA);
      return 0;
    }
    if (primeiroToken === '-v' || primeiroToken === '--version' || primeiroToken === 'version') {
      stdout('1.0.0');
      return 0;
    }

    if (primeiroToken === 'evals') {
      const idx = argv.indexOf('evals');
      return executarSubcomandoEvals(argv.slice(idx + 1), { cwd, stdout, stderr });
    }

    if (primeiroToken in DELEGADOS) {
      const idx = argv.indexOf(primeiroToken);
      const restArgs = argv.slice(idx + 1);
      const { rootAlvo, argsEncaminhados } = extrairRootDeArgs(restArgs, cwd);
      const spec = DELEGADOS[primeiroToken];
      const scriptPath = resolverScriptDelegado(rootAlvo, spec.script);
      if (!scriptPath) {
        stderr(`❌ Script "${spec.script}" não encontrado para o subcomando "${primeiroToken}".`);
        return 1;
      }
      return executarSubprocessoDelegado([scriptPath, ...spec.argsPrefix, ...argsEncaminhados], {
        cwd: rootAlvo,
        env: {
          ...process.env,
          NEXUS_ROOT_DIR: rootAlvo,
        },
        stdout,
        stderr,
      });
    }

    const { comando, alvoPosicional, flags, opcoes } = parseNexusCliArgs(argv);
    if (flags.has('--help') || !comando || comando === 'help') {
      stdout(AJUDA);
      return 0;
    }
    if (flags.has('--version') || comando === 'version') {
      stdout('1.0.0');
      return 0;
    }

    const rootAlvo = path.resolve(cwd, opcoes.get('--root') || opcoes.get('--cwd') || alvoPosicional || '.');
    const jsonMode = flags.has('--json');

    if (comando === 'doctor') {
      const res = executarDoctor(rootAlvo, doctorOpts);
      if (jsonMode) {
        stdout(JSON.stringify(res, null, 2));
      } else {
        stdout(formatarRelatorioDoctor(res));
      }
      return res.ok ? 0 : 1;
    }

    if (comando === 'migrate-local') {
      const res = executarMigrateLocal(rootAlvo, {
        dryRun: flags.has('--dry-run'),
        container: opcoes.get('--container') || null,
        service: opcoes.get('--service') || null,
        profile: opcoes.get('--profile') || null,
        force: flags.has('--force'),
        skipSync: flags.has('--skip-validation') || flags.has('--skip-sync'),
      });
      if (jsonMode) {
        stdout(JSON.stringify(res, null, 2));
      } else {
        stdout(formatarRelatorioMigrateLocal(res));
      }
      return res.ok ? 0 : 1;
    }

    const comum = {
      dryRun: flags.has('--dry-run'),
      migrate: flags.has('--migrate'),
      force: flags.has('--force'),
      skipValidation: flags.has('--skip-validation'),
      unversioned: flags.has('--unversioned'),
      withNpmScripts: flags.has('--with-npm-scripts'),
      keepMemory: flags.has('--keep-memory'),
      profile: opcoes.get('--profile') || null,
      stack: opcoes.get('--stack') || null,
      projectName: opcoes.get('--name') || null,
      provider: opcoes.get('--provider') || null,
      trello: opcoes.has('--trello') ? opcoes.get('--trello') : null,
      port: opcoes.has('--port') ? opcoes.get('--port') : null,
    };

    let res;
    if (comando === 'adopt') {
      res = executarAdopt(rootAlvo, comum);
    } else if (comando === 'init') {
      res = executarInit(rootAlvo, comum);
    } else if (comando === 'upgrade') {
      res = executarUpgrade(rootAlvo, comum);
    } else if (comando === 'uninstall') {
      res = executarUninstall(rootAlvo, comum);
    } else {
      stderr(`❌ Comando desconhecido: "${comando}". Use --help para listar os comandos disponíveis.`);
      return 2;
    }

    if (jsonMode) {
      stdout(JSON.stringify(res, null, 2));
      return res.ok ? 0 : 1;
    }

    if (res.dryRun) {
      stdout(res.relatorio || `✅ Dry-run concluído para ${res.comando} (${res.projeto?.projectName || rootAlvo}).`);
      return 0;
    }

    if (res.comando === 'adopt' || res.comando === 'init --migrate') {
      stdout(res.relatorio.trimEnd());
      stdout('\n## 4. Resultado da Execução Brownfield');
      stdout(`- **Backup seguro:** \`${res.backup.backupDirRel}\` (${res.backup.totalFiles} arquivos${res.backup.gitSafePointRef ? `, ref Git: \`${res.backup.gitSafePointRef}\`` : ''})`);
      stdout(`- **Regras locais extraídas:** ${res.regrasExtraidas.extraido ? `${res.regrasExtraidas.fontesExtraidas.join(', ')} → \`${res.regrasExtraidas.destinoRel}\`` : 'nenhuma pendente'}`);
      stdout(`- **Smart Merge (\`project_docs/\`):** ${res.smartMerge.migracoesEstruturais.length ? res.smartMerge.migracoesEstruturais.join(', ') : 'nenhuma alteração estrutural necessária'}`);
      stdout(`- **Harness sincronizado:** perfil \`${res.core.syncResult.profile}\` (${res.core.syncResult.total} artefatos gerados, modo: \`${res.core.installMode}\`)`);
      if (res.core?.colisoesGlobais?.aviso) {
        stdout(`⚠️ ${res.core.colisoesGlobais.aviso}`);
      }
      if (!res.validacao?.skipped) {
        stdout(`- **Validação pós-migração:** Evals=${res.validacao.evals.ok ? '✅ OK' : '❌ FALHOU'} | Audit Docs=${res.validacao.auditDocs.ok ? '✅ OK' : `❌ ${res.validacao.auditDocs.totalErros} erro(s)`}`);
      }
    } else if (res.comando === 'init') {
      stdout(`✅ Harness inicializado em \`${res.projeto.root}\` [perfil: ${res.projeto.profile}, stack: ${res.projeto.projectStack}, modo: ${res.core.installMode}, officePort: ${res.projeto.officePort}]`);
      if (res.projeto?.projectStack === 'generic' && res.projeto?.deteccaoStack?.fallbackGenerico && res.projeto?.deteccaoStack?.aviso) {
        stdout(`⚠️ ${res.projeto.deteccaoStack.aviso}`);
      }
      if (res.projeto?.dockerSugestao) {
        stdout(`🐳 ${res.projeto.dockerSugestao.mensagem}`);
      }
      if (res.colisoesGlobais?.aviso) {
        stdout(`⚠️ ${res.colisoesGlobais.aviso}`);
      }
    } else if (res.comando === 'upgrade') {
      stdout(`✅ Camada Core atualizada em \`${res.projeto.root}\` (${res.core.arquivosCoreAtualizados.length} arquivo(s) atualizados; camada Project preservada; modo: ${res.core.installMode}).`);
    } else if (res.comando === 'uninstall') {
      stdout(`✅ Harness desinstalado de \`${res.root}\` (${res.removidos.length} item(ns) removidos${res.keepMemory ? '; .agents/memory/ preservado' : ''}).`);
    }

    if (!res.ok) {
      stderr('❌ Validação pós-operação acusou falhas. Verifique o backup em .agents/migration_backup/ se necessário.');
      return 1;
    }
    return 0;
  } catch (err) {
    stderr(`❌ Erro: ${err.message}`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  process.exit(executarCliNexus(process.argv.slice(2)));
}
