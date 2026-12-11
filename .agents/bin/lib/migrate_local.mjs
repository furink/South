// Helper determinístico de migração de adaptação local manual (ex.: maritimo_pac)
// para os pontos oficiais de extensão da camada Project (Fase 6.2).
// Zero dependências externas.

import fs from 'node:fs';
import path from 'node:path';
import {
  STACK_ADAPTERS_PADRAO,
  carregarNexusConfig,
  detectarSugestaoDockerRunner,
} from './stack_adapters.mjs';
import { atualizarGitExclude } from './brownfield_reconciler.mjs';
import { run as runSyncHarness } from '../sync_harness.mjs';

const ADAPTACAO_LOCAL_REL = '.agents/memory/adaptacao_local';
const BACKUP_BASE_REL = '.agents/migration_backup';
const TO_POSIX = (p) => String(p || '').split(path.sep).join('/');

function listarArquivosRecursivo(dirAbs, baseRel = '') {
  if (!fs.existsSync(dirAbs) || !fs.statSync(dirAbs).isDirectory()) return [];
  const out = [];
  for (const ent of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const rel = baseRel ? `${baseRel}/${ent.name}` : ent.name;
    const full = path.join(dirAbs, ent.name);
    if (ent.isDirectory()) out.push(...listarArquivosRecursivo(full, rel));
    else if (ent.isFile()) out.push(TO_POSIX(rel));
  }
  return out.sort();
}

function extrairRunnerDeComandos(adapter = {}) {
  const candidatos = [adapter.lint, adapter.test, adapter.testFileCmd, adapter.build].filter(
    (c) => typeof c === 'string' && c.trim(),
  );
  for (const cmd of candidatos) {
    const mDocker = cmd.match(/^\s*docker\s+exec(?:\s+-w\s+(\S+))?\s+(\S+)\s+(.+)$/);
    if (mDocker) {
      const runner = { tipo: 'docker', container: mDocker[2], hostCommands: ['build'] };
      if (mDocker[1]) runner.workdir = mDocker[1];
      return { runner, origem: 'comando_docker_exec' };
    }
    const mCompose = cmd.match(/^\s*docker\s+compose\s+exec(?:\s+-T)?(?:\s+-w\s+(\S+))?\s+(\S+)\s+(.+)$/);
    if (mCompose) {
      const runner = { tipo: 'docker-compose', service: mCompose[2], hostCommands: ['build'] };
      if (mCompose[1]) runner.workdir = mCompose[1];
      return { runner, origem: 'comando_docker_compose' };
    }
  }
  return null;
}

function removerPrefixoRunnerManual(cmd, runner) {
  if (typeof cmd !== 'string' || !cmd.trim() || !runner) return cmd;
  if (runner.tipo === 'docker' && runner.container) {
    const escaped = runner.container.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^\\s*docker\\s+exec(?:\\s+-w\\s+\\S+)?\\s+${escaped}\\s+(.+)$`);
    const m = cmd.match(re);
    if (m) return m[1].trim();
  }
  if (runner.tipo === 'docker-compose' && runner.service) {
    const escaped = runner.service.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^\\s*docker\\s+compose\\s+exec(?:\\s+-T)?(?:\\s+-w\\s+\\S+)?\\s+${escaped}\\s+(.+)$`);
    const m = cmd.match(re);
    if (m) return m[1].trim();
  }
  return cmd;
}

function detectarPlaceholdersPackageJson(targetRoot) {
  const pkgPath = path.join(targetRoot, 'package.json');
  if (!fs.existsSync(pkgPath)) return { existe: false, placeholders: [], scriptsHarness: [] };
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const scripts = pkg?.scripts && typeof pkg.scripts === 'object' ? pkg.scripts : {};
    const placeholders = [];
    const scriptsHarness = [];
    for (const [k, v] of Object.entries(scripts)) {
      const val = String(v || '');
      if (val.includes('process.exit(0)') && ['lint', 'test', 'build'].includes(k)) {
        placeholders.push(k);
      }
      if (/^(agt:status|sync:harness|audit:harness|harness:|nexus(?::ralph)?|ralph:progress)$/.test(k) || val.includes('.agents/')) {
        scriptsHarness.push(k);
      }
    }
    return { existe: true, placeholders, scriptsHarness };
  } catch {
    return { existe: true, placeholders: [], scriptsHarness: [] };
  }
}

function copiarArquivosMarkdownCustom(srcDir, dstDir, { force = false } = {}) {
  if (!fs.existsSync(srcDir) || !fs.statSync(srcDir).isDirectory()) return [];
  fs.mkdirSync(dstDir, { recursive: true });
  const copiados = [];
  for (const ent of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (!ent.isFile() || !ent.name.endsWith('.md')) continue;
    const src = path.join(srcDir, ent.name);
    const dst = path.join(dstDir, ent.name);
    if (fs.existsSync(dst) && !force) continue;
    fs.copyFileSync(src, dst);
    copiados.push(ent.name);
  }
  return copiados;
}

/**
 * Inspeciona o repositório alvo identificando artefatos manuais de adaptação local,
 * prefixos Docker nos comandos e overrides da camada Project.
 */
export function diagnosticarAdaptacaoLocal(targetRoot) {
  const root = path.resolve(targetRoot || process.cwd());
  const cfgPath = path.join(root, '.agents', 'nexus.config.json');
  const temConfig = fs.existsSync(cfgPath);
  const config = temConfig ? carregarNexusConfig(root) : {};
  const stack = config.projectStack || 'generic';
  const adapterAtual = config.stackAdapters?.[stack] || {};

  const adaptacaoDirAbs = path.join(root, ADAPTACAO_LOCAL_REL);
  const arquivosAdaptacao = listarArquivosRecursivo(adaptacaoDirAbs);

  const runnerExtraido = !adapterAtual.runner ? extrairRunnerDeComandos(adapterAtual) : null;
  const sugestaoCompose = (!adapterAtual.runner && !runnerExtraido)
    ? detectarSugestaoDockerRunner(root, stack)
    : null;

  const temAgentsProject = fs.existsSync(path.join(root, '.agents', 'AGENTS.project.md'));
  const temSkillsCustom = fs.existsSync(path.join(root, '.agents', 'skills-custom'));
  const temCrachasCustom = fs.existsSync(path.join(root, '.agents', 'crachas-custom'));
  const temSubagentesCustom = fs.existsSync(path.join(root, '.agents', 'subagentes-custom'));
  const pkgInfo = detectarPlaceholdersPackageJson(root);

  return {
    root,
    temConfig,
    projectName: config.projectName || path.basename(root),
    projectStack: stack,
    profile: config.profile || 'lite',
    installModeAtual: config.installMode || 'versioned',
    adaptacaoLocal: {
      presente: arquivosAdaptacao.length > 0,
      caminhoRel: ADAPTACAO_LOCAL_REL,
      arquivos: arquivosAdaptacao,
      temReaplicarSh: arquivosAdaptacao.includes('reaplicar.sh'),
      temConversorNpm: arquivosAdaptacao.includes('converter_npm_para_node.mjs'),
      crachasLegados: arquivosAdaptacao.filter((a) => a.startsWith('core/crachas/') && a.endsWith('.md')),
      subagentesLegados: arquivosAdaptacao.filter((a) => a.startsWith('core/subagentes/') && a.endsWith('.md')),
    },
    runner: {
      configurado: adapterAtual.runner || null,
      extraidoDeComandos: runnerExtraido,
      sugestaoCompose,
    },
    camadaProject: {
      temAgentsProject,
      temSkillsCustom,
      temCrachasCustom,
      temSubagentesCustom,
    },
    packageJson: pkgInfo,
  };
}

function gerarConteudoAgentsProjectInicial(diag) {
  return `# Diretrizes Específicas do Projeto — ${diag.projectName}

> Camada **Project** (preservada automaticamente em \`nexus upgrade\`).

## Stack e Ambiente de Execução
- **Stack ativa:** \`${diag.projectStack}\` | **Perfil:** \`${diag.profile}\` | **Modo:** \`local\` (não-versionado via \`.git/info/exclude\`).
- Consulte \`.agents/codebase_map.md\` para visão estrutural atualizada sem custo de tokens.

## Regras Locais do Time
- Adicione aqui convenções específicas do domínio, regras de banco/migrations, restrições de container e fluxos particulares do repositório.
`;
}

/**
 * Converte uma adaptação local manual em pontos oficiais da camada Project
 * (`installMode: "local"`, `runner`, `AGENTS.project.md`, `skills-custom/`, `crachas-custom/`, `subagentes-custom/`).
 */
export function executarMigrateLocal(targetRoot, {
  dryRun = false,
  container = null,
  service = null,
  profile = null,
  force = false,
  skipSync = false,
} = {}) {
  const diag = diagnosticarAdaptacaoLocal(targetRoot);
  const root = diag.root;

  let runnerResolvido = diag.runner.configurado ? { ...diag.runner.configurado } : null;
  if (container && String(container).trim()) {
    runnerResolvido = { tipo: 'docker', container: String(container).trim(), hostCommands: ['build'] };
  } else if (service && String(service).trim()) {
    runnerResolvido = { tipo: 'docker-compose', service: String(service).trim(), hostCommands: ['build'] };
  } else if (!runnerResolvido && diag.runner.extraidoDeComandos) {
    runnerResolvido = { ...diag.runner.extraidoDeComandos.runner };
  } else if (!runnerResolvido && diag.runner.sugestaoCompose) {
    runnerResolvido = diag.runner.sugestaoCompose.runnerDockerAlternativo
      ? { ...diag.runner.sugestaoCompose.runnerDockerAlternativo, hostCommands: ['build'] }
      : { ...diag.runner.sugestaoCompose.runnerSugerido, hostCommands: ['build'] };
  }

  const acoesPlanejadas = [];
  if (diag.installModeAtual !== 'local') acoesPlanejadas.push('Definir installMode: "local" em .agents/nexus.config.json');
  if (runnerResolvido) acoesPlanejadas.push(`Configurar stackAdapters["${diag.projectStack}"].runner = ${JSON.stringify(runnerResolvido)}`);
  if (!diag.camadaProject.temAgentsProject) acoesPlanejadas.push('Criar .agents/AGENTS.project.md');
  if (!diag.camadaProject.temSkillsCustom) acoesPlanejadas.push('Criar .agents/skills-custom/');
  if (!diag.camadaProject.temCrachasCustom) acoesPlanejadas.push('Criar .agents/crachas-custom/');
  if (!diag.camadaProject.temSubagentesCustom) acoesPlanejadas.push('Criar .agents/subagentes-custom/');
  if (diag.adaptacaoLocal.crachasLegados.length) acoesPlanejadas.push(`Migrar ${diag.adaptacaoLocal.crachasLegados.length} crachá(s) para .agents/crachas-custom/`);
  if (diag.adaptacaoLocal.subagentesLegados.length) acoesPlanejadas.push(`Migrar ${diag.adaptacaoLocal.subagentesLegados.length} subagente(s) para .agents/subagentes-custom/`);
  acoesPlanejadas.push('Atualizar bloco # BEGIN GRUPPENEXUS em .git/info/exclude');

  const proximosPassos = [];
  if (diag.packageJson.placeholders.length > 0 || diag.packageJson.scriptsHarness.length > 0) {
    proximosPassos.push('Restaure o `package.json` versionado manualmente caso queira limpar scripts antigos (`git checkout -- package.json`).');
  }
  if (diag.adaptacaoLocal.presente) {
    proximosPassos.push(`Revise os arquivos migrados e, após validar, arquive/remova \`${ADAPTACAO_LOCAL_REL}/\` (ex.: \`reaplicar.sh\` e \`converter_npm_para_node.mjs\` não são mais necessários).`);
  }
  proximosPassos.push('Execute `node .agents/bin/nexus.mjs doctor` e `node .agents/bin/nexus.mjs check` para confirmar o ambiente.');

  if (dryRun) {
    return {
      ok: true,
      comando: 'migrate-local',
      dryRun: true,
      root,
      diagnostico: diag,
      runnerResolvido,
      acoesPlanejadas,
      proximosPassos,
    };
  }

  // 1. Backup seguro antes de alterar qualquer arquivo em .agents/
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDirRel = `${BACKUP_BASE_REL}/migrate-local-${stamp}`;
  const backupDirAbs = path.join(root, backupDirRel);
  fs.mkdirSync(backupDirAbs, { recursive: true });
  for (const rel of ['.agents/nexus.config.json', '.agents/AGENTS.md', '.agents/AGENTS.project.md']) {
    const src = path.join(root, rel);
    if (fs.existsSync(src)) {
      const dst = path.join(backupDirAbs, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
    }
  }
  const adaptacaoAbs = path.join(root, ADAPTACAO_LOCAL_REL);
  if (fs.existsSync(adaptacaoAbs)) {
    fs.cpSync(adaptacaoAbs, path.join(backupDirAbs, ADAPTACAO_LOCAL_REL), { recursive: true });
  }

  // 2. Atualizar .agents/nexus.config.json preservando personalizações
  const cfgPath = path.join(root, '.agents', 'nexus.config.json');
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  const cfgAtual = fs.existsSync(cfgPath) ? JSON.parse(fs.readFileSync(cfgPath, 'utf8')) : { $schema: 'nexus.config.v1' };
  const stack = cfgAtual.projectStack || diag.projectStack;
  const perfilFinal = profile || cfgAtual.profile || 'lite';
  cfgAtual.$schema = cfgAtual.$schema || 'nexus.config.v1';
  cfgAtual.projectName = cfgAtual.projectName || diag.projectName;
  cfgAtual.projectStack = stack;
  cfgAtual.profile = perfilFinal;
  cfgAtual.installMode = 'local';
  if (perfilFinal === 'lite' && (!cfgAtual.integrations || cfgAtual.integrations.trello === undefined)) {
    cfgAtual.integrations = { ...(cfgAtual.integrations || {}), trello: false };
  }

  if (runnerResolvido) {
    cfgAtual.stackAdapters = cfgAtual.stackAdapters || {};
    const baseAd = cfgAtual.stackAdapters[stack]
      || (STACK_ADAPTERS_PADRAO[stack] ? structuredClone(STACK_ADAPTERS_PADRAO[stack]) : {});
    for (const chave of ['lint', 'test', 'testFileCmd']) {
      if (typeof baseAd[chave] === 'string') {
        baseAd[chave] = removerPrefixoRunnerManual(baseAd[chave], runnerResolvido);
      }
    }
    baseAd.runner = runnerResolvido;
    cfgAtual.stackAdapters[stack] = baseAd;
  }

  fs.writeFileSync(cfgPath, JSON.stringify(cfgAtual, null, 2) + '\n', 'utf8');

  // 3. Garantir estrutura da camada Project e migrar overrides manuais
  const alteracoes = ['nexus.config.json atualizado (installMode: "local")'];
  for (const dirRel of ['.agents/skills-custom', '.agents/crachas-custom', '.agents/subagentes-custom']) {
    const absDir = path.join(root, dirRel);
    if (!fs.existsSync(absDir)) {
      fs.mkdirSync(absDir, { recursive: true });
      alteracoes.push(`Criado ${dirRel}/`);
    }
  }

  const crachasMigrados = copiarArquivosMarkdownCustom(
    path.join(root, ADAPTACAO_LOCAL_REL, 'core', 'crachas'),
    path.join(root, '.agents', 'crachas-custom'),
    { force },
  );
  if (crachasMigrados.length > 0) {
    alteracoes.push(`Crachás migrados para .agents/crachas-custom/: ${crachasMigrados.join(', ')}`);
  }

  const subagentesMigrados = copiarArquivosMarkdownCustom(
    path.join(root, ADAPTACAO_LOCAL_REL, 'core', 'subagentes'),
    path.join(root, '.agents', 'subagentes-custom'),
    { force },
  );
  if (subagentesMigrados.length > 0) {
    alteracoes.push(`Subagentes migrados para .agents/subagentes-custom/: ${subagentesMigrados.join(', ')}`);
  }

  const agentsProjPath = path.join(root, '.agents', 'AGENTS.project.md');
  if (!fs.existsSync(agentsProjPath) || force) {
    const legadoAgentsProj = path.join(root, ADAPTACAO_LOCAL_REL, 'AGENTS.project.md');
    if (fs.existsSync(legadoAgentsProj)) {
      fs.copyFileSync(legadoAgentsProj, agentsProjPath);
      alteracoes.push('Copiado .agents/AGENTS.project.md a partir de adaptacao_local/');
    } else {
      fs.writeFileSync(agentsProjPath, gerarConteudoAgentsProjectInicial({ ...diag, profile: perfilFinal }), 'utf8');
      alteracoes.push('Criado .agents/AGENTS.project.md inicial');
    }
  }

  // 4. Atualizar .git/info/exclude sem alterar .gitignore nem package.json
  const gitExclude = atualizarGitExclude(root);
  if (gitExclude.atualizado) {
    alteracoes.push('.git/info/exclude atualizado com bloco # BEGIN GRUPPENEXUS');
  }

  // 5. Recompilar artefatos gerados quando .agents/AGENTS.md existir
  let syncResult = null;
  if (!skipSync && fs.existsSync(path.join(root, '.agents', 'AGENTS.md'))) {
    syncResult = runSyncHarness({ write: true, rootDir: root });
    alteracoes.push(`Harness sincronizado (${syncResult.total} artefato(s))`);
  }

  return {
    ok: true,
    comando: 'migrate-local',
    dryRun: false,
    root,
    backupDirRel,
    runnerResolvido,
    crachasMigrados,
    subagentesMigrados,
    gitExclude,
    syncResult,
    alteracoes,
    proximosPassos,
  };
}

export function formatarRelatorioMigrateLocal(res) {
  const lines = [
    `# GruppeNexus — Migração para Modo Local (${res.dryRun ? 'Dry-Run' : 'Executado'})`,
    `- **Repositório:** \`${res.root}\``,
  ];
  if (res.dryRun) {
    lines.push(`- **Stack:** \`${res.diagnostico.projectStack}\` | **installMode atual:** \`${res.diagnostico.installModeAtual}\``);
    if (res.runnerResolvido) {
      lines.push(`- **Runner detectado/sugerido:** \`${JSON.stringify(res.runnerResolvido)}\``);
    }
    lines.push('', '## Ações Planejadas');
    for (const a of res.acoesPlanejadas) lines.push(`- ${a}`);
  } else {
    lines.push(`- **Backup seguro:** \`${res.backupDirRel}\``);
    if (res.runnerResolvido) {
      lines.push(`- **Runner configurado:** \`${JSON.stringify(res.runnerResolvido)}\``);
    }
    lines.push('', '## Alterações Aplicadas');
    for (const a of res.alteracoes) lines.push(`- ${a}`);
  }
  if (res.proximosPassos?.length) {
    lines.push('', '## Próximos Passos Recomendados');
    for (const p of res.proximosPassos) lines.push(`- ${p}`);
  }
  return lines.join('\n');
}
