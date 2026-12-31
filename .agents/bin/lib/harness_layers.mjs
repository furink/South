// Separação física Core vs. Project e resolução modular de Skills Core vs. Plugáveis (Nível 0).
// Zero dependências externas (apenas fs, path, ./nexus_profiles.mjs e ./stack_adapters.mjs).
import fs from 'fs';
import os from 'os';
import path from 'path';
import { resolverPerfil, PERFIS_SUPORTADOS } from './nexus_profiles.mjs';
import { STACKS_SUPORTADAS } from './stack_adapters.mjs';

export const MANIFEST_REL_PATH = '.agents/harness.manifest.json';
export const CORE_BIN_DIR = '.agents/bin';
export const AGENTS_PROJECT_REL_PATH = '.agents/AGENTS.project.md';
export const SKILLS_CORE_DIR = '.agents/skills';
export const SKILLS_CUSTOM_DIR = '.agents/skills-custom';
export const SUBAGENTES_CORE_DIR = '.agents/subagentes';
export const SUBAGENTES_CUSTOM_DIR = '.agents/subagentes-custom';
export const CRACHAS_CORE_DIR = '.agents/crachas';
export const CRACHAS_CUSTOM_DIR = '.agents/crachas-custom';
export const CAMADAS_VALIDAS = ['core', 'project', 'runtime', 'generated'];
export const TIERS_SKILL_VALIDOS = ['core', 'pluggable', 'custom'];
export const EVALS_PORTAVEIS_ARQUIVOS = [
  'tests/evals/_helpers.mjs',
  'tests/evals/token_budget.test.mjs',
  'tests/evals/skill_cracha_integrity.test.mjs',
  'tests/evals/blast_radius.test.mjs',
  'tests/evals/stack_adapters.test.mjs',
  'tests/evals/profiles.test.mjs',
  'tests/evals/harness_layers.test.mjs',
  'tests/evals/ralph_loop.test.mjs',
  'tests/evals/import_closure.test.mjs',
  'tests/evals/optional_integrations.test.mjs',
];
export const EVALS_EXCLUSIVOS_REPO_MAE_ARQUIVOS = [
  'tests/evals/ui_shield.test.mjs',
  'tests/evals/golden_scenarios.test.mjs',
  'tests/evals/brownfield_adopt.test.mjs',
  'tests/evals/estrategia_classificador.test.mjs',
  'tests/evals/nexus_cli_markers.test.mjs',
  'tests/evals/sync_conditionals_overrides.test.mjs',
  'tests/evals/multistack_fixtures.test.mjs',
  'tests/evals/phase6_multistack.test.mjs',
];
export const CAMINHOS_PROJECT_OBRIGATORIOS = [
  '.agents/nexus.config.json',
  '.agents/AGENTS.project.md',
  '.agents/memory/pitfalls.md',
  '.agents/codebase_map.md',
  '.agents/skills-custom/',
  '.agents/subagentes-custom/',
  '.agents/crachas-custom/',
  'project_docs/',
];

export const MANIFESTO_PADRAO = {
  $schema: 'nexus.harness.manifest.v1',
  version: '1.0.0',
  layers: {
    core: {
      upgradable: true,
      overwriteOnUpgrade: true,
      paths: [
        '.agents/AGENTS.md',
        '.agents/harness.manifest.json',
        '.agents/hooks.json',
        '.agents/rules/alerta_janela_contexto.md',
        '.agents/rules/comportamento_escritorio_virtual.md',
        '.agents/crachas/',
        '.agents/subagentes/',
        '.agents/skills/',
        '.agents/estado.example.json',
        '.agents/inbox.example.json',
        '.agents/bin/',
        'bin/',
        'scripts/nexus_cli.mjs',
        'scripts/sync_harness.mjs',
        'scripts/harness_loop.mjs',
        'scripts/harness_map.mjs',
        'scripts/harness_outline.mjs',
        'scripts/harness_search.mjs',
        'scripts/harness_snapshot.mjs',
        'scripts/harness_estrategia.mjs',
        'scripts/harness_lotes.mjs',
        'scripts/blast_radius.mjs',
        'scripts/safe_point.mjs',
        'scripts/nexus_ralph.mjs',
        'scripts/evals_trajectory.mjs',
        'scripts/agt_status.mjs',
        'scripts/agt_ia_hook.mjs',
        'scripts/audit_docs.mjs',
        'scripts/escritorio/',
        'scripts/lib/brownfield_reconciler.mjs',
        'scripts/lib/stack_adapters.mjs',
        'scripts/lib/nexus_profiles.mjs',
        'scripts/lib/harness_layers.mjs',
        'scripts/lib/harness_doctor.mjs',
        'scripts/lib/migrate_local.mjs',
        'scripts/lib/blast_radius.mjs',
        'scripts/lib/crachas.mjs',
        'scripts/lib/handoff.mjs',
        'scripts/lib/harness_status.mjs',
        'scripts/lib/ralph_core.mjs',
        'scripts/lib/ralph_live.mjs',
        'scripts/lib/ralph_worktree.mjs',
        'scripts/lib/agent_runner.mjs',
        'scripts/lib/esforco_classificador.mjs',
        'scripts/lib/estrategia_classificador.mjs',
        'scripts/lib/lotes.mjs',
        'scripts/lib/yaml_subset.mjs',
        'scripts/lib/workspace_jail.mjs',
        'tests/evals/',
      ],
    },
    project: {
      upgradable: false,
      preserveOnUpgrade: true,
      paths: [
        '.agents/nexus.config.json',
        '.agents/AGENTS.project.md',
        '.agents/memory/pitfalls.md',
        '.agents/memory/',
        '.agents/codebase_map.md',
        '.agents/skills-custom/',
        '.agents/subagentes-custom/',
        '.agents/crachas-custom/',
        '.agents/rules/project_specific.md',
        'project_docs/',
        '.alerta.yaml',
      ],
    },
    runtime: {
      upgradable: false,
      ephemeral: true,
      preserveOnUpgrade: true,
      paths: [
        '.agents/estado.json',
        '.agents/inbox.json',
        '.agents/handoff.json',
        '.agents/safe_point.json',
        '.agents/ralph_prompt.md',
        '.agents/ralph.pause',
        '.agents/escritorio.pid',
        '.agents/logs/',
        '.agents/locks/',
        '.agents/migration_backup/',
      ],
    },
    generated: {
      upgradable: false,
      regeneratedBy: 'scripts/sync_harness.mjs',
      paths: [
        'CLAUDE.md',
        'AGENTS.md',
        '.claude/skills/',
        '.claude/agents/',
        '.claude/settings.json',
        '.cursor/rules/',
        '.cursor/hooks.json',
      ],
    },
  },
  skills: {
    coreDir: SKILLS_CORE_DIR,
    customDir: SKILLS_CUSTOM_DIR,
    catalog: {
      'atualiza-repositorio': { tier: 'core', profiles: ['lite', 'enterprise'], category: 'git-ops' },
      'commit-completo': { tier: 'core', profiles: ['lite', 'enterprise'], category: 'git-ops' },
      'descricao-commit': { tier: 'core', profiles: ['lite', 'enterprise'], category: 'git-ops' },
      'gruppe-nexus': { tier: 'core', profiles: ['lite', 'enterprise'], category: 'office' },
      'ler-inbox': { tier: 'core', profiles: ['lite', 'enterprise'], category: 'workflow' },
      'onboarding-projeto': { tier: 'core', profiles: ['lite', 'enterprise'], category: 'onboarding' },
      'planejar-goal': { tier: 'core', profiles: ['lite', 'enterprise'], category: 'planning' },
      'planejar-execucao': { tier: 'core', profiles: ['lite', 'enterprise'], category: 'planning' },
      'preparar-ralph': { tier: 'core', profiles: ['lite', 'enterprise'], category: 'workflow' },
      'resolve-conflitos': { tier: 'core', profiles: ['lite', 'enterprise'], category: 'git-ops' },
      'status-contexto': { tier: 'core', profiles: ['lite', 'enterprise'], category: 'observability' },
      'auditoria-docs': { tier: 'core', profiles: ['enterprise'], category: 'governance' },
      'ciclo-vida-recursos': { tier: 'core', profiles: ['lite', 'enterprise'], category: 'governance' },
      'documentacao-projeto': { tier: 'core', profiles: ['enterprise'], category: 'governance' },
      'elevar-roi': { tier: 'core', profiles: ['enterprise'], category: 'planning' },
      'gerar-changelog': { tier: 'core', profiles: ['enterprise'], category: 'release' },
      'reverter-recurso': { tier: 'core', profiles: ['enterprise'], category: 'governance' },
      'sugerir-versao': { tier: 'core', profiles: ['enterprise'], category: 'release' },
      'sincronizar-novidades-versao': {
        tier: 'pluggable',
        profiles: ['enterprise'],
        category: 'domain-release',
        requiresConfig: 'whatsNewFile',
        npmScripts: ['audit:whats-new', 'sync:whats-new'],
        scripts: ['sync_whats_new.mjs'],
      },
      'sincronizar-trello': {
        tier: 'pluggable',
        profiles: ['enterprise'],
        category: 'domain-integration',
        featureFlag: 'trello',
        defaultInEnterprise: true,
        scripts: ['sync_trello.mjs'],
      },
      'sincronizar-alerta-ideias': {
        tier: 'pluggable',
        profiles: ['enterprise'],
        category: 'domain-packaging',
        featureFlag: 'alertaYaml',
        defaultInEnterprise: true,
      },
      'planejar-pacote': {
        tier: 'pluggable',
        profiles: ['enterprise'],
        category: 'domain-packaging',
        featureFlag: 'alertaYaml',
        defaultInEnterprise: true,
      },
    },
  },
};

function clonar(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function normalizarCaminho(relPath) {
  return String(relPath || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '');
}

function casaPadrao(caminho, padraoBruto) {
  const padrao = normalizarCaminho(padraoBruto);
  if (!padrao) return false;
  if (padrao.endsWith('/')) {
    const dirSemBarra = padrao.slice(0, -1);
    return caminho === dirSemBarra || caminho.startsWith(padrao);
  }
  return caminho === padrao;
}

export function carregarManifestoHarness(rootDir) {
  try {
    if (!rootDir) return clonar(MANIFESTO_PADRAO);
    const f = path.join(rootDir, MANIFEST_REL_PATH);
    if (!fs.existsSync(f)) return clonar(MANIFESTO_PADRAO);
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return clonar(MANIFESTO_PADRAO);
  }
}

export function classificarCaminho(relPath, { manifest = MANIFESTO_PADRAO, config = {} } = {}) {
  const caminho = normalizarCaminho(relPath);
  const layers = manifest?.layers || MANIFESTO_PADRAO.layers;

  const runtimePaths = layers.runtime?.paths || [];
  if (runtimePaths.some((p) => casaPadrao(caminho, p))) {
    return { camada: 'runtime', atualizavel: false, preservadoNoUpgrade: true };
  }

  const projectPaths = [...(layers.project?.paths || [])];
  const docsDirNorm = normalizarCaminho(config?.docsDir);
  if (docsDirNorm) projectPaths.push(docsDirNorm.endsWith('/') ? docsDirNorm : `${docsDirNorm}/`);
  const lifecycleDocsNorm = normalizarCaminho(config?.lifecycle?.docsDir);
  if (lifecycleDocsNorm) projectPaths.push(lifecycleDocsNorm.endsWith('/') ? lifecycleDocsNorm : `${lifecycleDocsNorm}/`);
  const whatsNewNorm = normalizarCaminho(config?.whatsNewFile);
  if (whatsNewNorm) projectPaths.push(whatsNewNorm);

  if (projectPaths.some((p) => casaPadrao(caminho, p))) {
    return { camada: 'project', atualizavel: false, preservadoNoUpgrade: true };
  }

  const generatedPaths = layers.generated?.paths || [];
  if (generatedPaths.some((p) => casaPadrao(caminho, p))) {
    return { camada: 'generated', atualizavel: false, preservadoNoUpgrade: false };
  }

  const corePaths = layers.core?.paths || [];
  if (corePaths.some((p) => casaPadrao(caminho, p))) {
    return { camada: 'core', atualizavel: true, preservadoNoUpgrade: false };
  }

  // Fail-safe: arquivos desconhecidos nunca são sobrescritos em upgrade.
  return { camada: 'unknown', atualizavel: false, preservadoNoUpgrade: true };
}

export function podeSobrescreverNoUpgrade(relPath, opts = {}) {
  return classificarCaminho(relPath, opts).atualizavel === true;
}

export function isCaminhoPreservadoNoUpgrade(relPath, opts = {}) {
  return classificarCaminho(relPath, opts).preservadoNoUpgrade === true;
}

export function lerValorConfigPorCaminho(config, dottedKey) {
  if (!config || typeof config !== 'object' || !dottedKey) return undefined;
  let atual = config;
  for (const parte of String(dottedKey).split('.')) {
    if (atual === null || atual === undefined || typeof atual !== 'object') return undefined;
    atual = atual[parte];
  }
  return atual;
}

export function valorConfigurado(valor) {
  if (typeof valor === 'string') return valor.trim().length > 0;
  if (typeof valor === 'boolean') return valor === true;
  if (Array.isArray(valor)) return valor.length > 0;
  if (valor && typeof valor === 'object') return Object.keys(valor).length > 0;
  return Boolean(valor);
}

export function classificarSkill(skillName, { manifest = MANIFESTO_PADRAO, origem = 'skills' } = {}) {
  if (origem === 'skills-custom') {
    return {
      nome: skillName,
      tier: 'custom',
      camada: 'project',
      origem: 'skills-custom',
      profiles: [...PERFIS_SUPORTADOS],
      stacks: null,
      category: 'custom',
      requiresConfig: null,
      featureFlag: null,
      defaultInEnterprise: true,
      npmScripts: [],
      scripts: [],
      naoClassificada: false,
    };
  }

  const entry = manifest?.skills?.catalog?.[skillName];
  if (entry) {
    const stacksNorm = Array.isArray(entry.stacks) && entry.stacks.length > 0
      ? entry.stacks.map((s) => String(s).trim().toLowerCase()).filter(Boolean)
      : null;
    return {
      nome: skillName,
      tier: entry.tier || 'core',
      camada: 'core',
      origem: 'skills',
      profiles: Array.isArray(entry.profiles) ? [...entry.profiles] : [...PERFIS_SUPORTADOS],
      stacks: stacksNorm && stacksNorm.length > 0 ? stacksNorm : null,
      category: entry.category || 'general',
      requiresConfig: entry.requiresConfig || null,
      featureFlag: entry.featureFlag || null,
      defaultInEnterprise: Boolean(entry.defaultInEnterprise),
      npmScripts: Array.isArray(entry.npmScripts) ? [...entry.npmScripts] : [],
      scripts: Array.isArray(entry.scripts) ? [...entry.scripts] : [],
      naoClassificada: false,
    };
  }

  return {
    nome: skillName,
    tier: 'core',
    camada: 'core',
    origem: 'skills',
    profiles: [...PERFIS_SUPORTADOS],
    stacks: null,
    category: 'unclassified',
    requiresConfig: null,
    featureFlag: null,
    defaultInEnterprise: true,
    npmScripts: [],
    scripts: [],
    naoClassificada: true,
  };
}

export function avaliarAtivacaoSkill(skillName, {
  config = {},
  perfil = null,
  stack = null,
  manifest = MANIFESTO_PADRAO,
  origem = 'skills',
} = {}) {
  const p = typeof perfil === 'string' ? resolverPerfil({ profile: perfil }) : (perfil || resolverPerfil(config));
  const stackAtiva = String(stack || config?.projectStack || 'node-typescript').trim().toLowerCase();
  const meta = classificarSkill(skillName, { manifest, origem });

  const disabled = Array.isArray(config?.skills?.disabled) ? config.skills.disabled : [];
  if (disabled.includes(skillName)) {
    return { ativa: false, motivo: 'desabilitada_em_config', meta };
  }

  if (meta.tier === 'custom') {
    return { ativa: true, motivo: 'skill_custom_projeto', meta };
  }

  const enabled = Array.isArray(config?.skills?.enabled) ? config.skills.enabled : [];
  if (enabled.includes(skillName)) {
    if (meta.requiresConfig && !valorConfigurado(lerValorConfigPorCaminho(config, meta.requiresConfig))) {
      return { ativa: false, motivo: `requer_config:${meta.requiresConfig}`, meta };
    }
    return { ativa: true, motivo: 'habilitada_em_config', meta };
  }

  if (!meta.profiles.includes(p.nome)) {
    return { ativa: false, motivo: `perfil_${p.nome}`, meta };
  }

  if (Array.isArray(meta.stacks) && meta.stacks.length > 0 && !meta.stacks.includes(stackAtiva)) {
    return { ativa: false, motivo: `stack_${stackAtiva}`, meta };
  }

  if (meta.requiresConfig && !valorConfigurado(lerValorConfigPorCaminho(config, meta.requiresConfig))) {
    return { ativa: false, motivo: `requer_config:${meta.requiresConfig}`, meta };
  }

  if (meta.featureFlag) {
    const flagVal = config?.integrations?.[meta.featureFlag] ?? config?.plugins?.[meta.featureFlag];
    if (flagVal === false) {
      return { ativa: false, motivo: `feature_desabilitada:${meta.featureFlag}`, meta };
    }
    if (flagVal === undefined && !(meta.defaultInEnterprise && p.nome === 'enterprise')) {
      return { ativa: false, motivo: `feature_nao_habilitada:${meta.featureFlag}`, meta };
    }
  }

  return { ativa: true, motivo: meta.tier === 'pluggable' ? 'pluggable_ativa' : 'core_ativa', meta };
}

function escanearDiretorioSkills(rootDir, dirRel, origem) {
  const absDir = path.join(rootDir, dirRel);
  if (!fs.existsSync(absDir)) return [];
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  return entries
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(absDir, e.name, 'SKILL.md')))
    .map((e) => ({
      nome: e.name,
      origem,
      sourceDirRel: `${normalizarCaminho(dirRel)}/${e.name}`,
      skillMdRel: `${normalizarCaminho(dirRel)}/${e.name}/SKILL.md`,
    }));
}

export function normalizarPrefixoSkill(prefixoBruto) {
  if (typeof prefixoBruto !== 'string') return '';
  const limpo = prefixoBruto
    .trim()
    .toLowerCase()
    .replace(/_/g, '-')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+/, '')
    .replace(/-{2,}/g, '-');
  if (!limpo) return '';
  return limpo.endsWith('-') ? limpo : `${limpo}-`;
}

export function normalizarNomeSkillColisao(nome) {
  return String(nome || '')
    .trim()
    .replace(/\.md$/i, '')
    .toLowerCase()
    .replace(/_/g, '-')
    .replace(/\s+/g, '-');
}

export function isEvalExclusivoRepoMae(relPath) {
  const norm = normalizarCaminho(relPath);
  return EVALS_EXCLUSIVOS_REPO_MAE_ARQUIVOS.includes(norm);
}

export function listarSkillsResolvidas(rootDir, { config = null, perfil = null, stack = null, manifest = null } = {}) {
  const m = manifest || carregarManifestoHarness(rootDir);
  let cfg = config;
  if (!cfg) {
    try {
      const cfgPath = path.join(rootDir, '.agents/nexus.config.json');
      cfg = fs.existsSync(cfgPath) ? JSON.parse(fs.readFileSync(cfgPath, 'utf8')) : {};
    } catch {
      cfg = {};
    }
  }
  const p = typeof perfil === 'string' ? resolverPerfil({ profile: perfil }) : (perfil || resolverPerfil(cfg));
  const stackAtiva = stack || cfg?.projectStack || null;
  const prefixo = normalizarPrefixoSkill(cfg?.skills?.prefix);

  const coreDirRel = normalizarCaminho(m?.skills?.coreDir || SKILLS_CORE_DIR);
  const customDirRel = normalizarCaminho(m?.skills?.customDir || SKILLS_CUSTOM_DIR);

  const mapa = new Map();
  for (const item of escanearDiretorioSkills(rootDir, coreDirRel, 'skills')) {
    mapa.set(item.nome, { ...item, overrideDeCore: false });
  }
  for (const item of escanearDiretorioSkills(rootDir, customDirRel, 'skills-custom')) {
    const overrideDeCore = mapa.has(item.nome);
    mapa.set(item.nome, { ...item, overrideDeCore });
  }

  const out = [];
  for (const item of mapa.values()) {
    const aval = avaliarAtivacaoSkill(item.nome, { config: cfg, perfil: p, stack: stackAtiva, manifest: m, origem: item.origem });
    const nomeCompilado = (item.origem === 'skills' && prefixo && !item.nome.startsWith(prefixo))
      ? `${prefixo}${item.nome}`
      : item.nome;
    out.push({
      nome: item.nome,
      nomeCompilado,
      origem: item.origem,
      sourceDirRel: item.sourceDirRel,
      skillMdRel: item.skillMdRel,
      tier: aval.meta.tier,
      camada: aval.meta.camada,
      ativa: aval.ativa,
      motivo: aval.motivo,
      overrideDeCore: item.overrideDeCore,
      meta: aval.meta,
    });
  }
  return out.sort((a, b) => a.nome.localeCompare(b.nome));
}

/**
 * Inspeciona `~/.claude/skills` e `~/.claude/commands` (normalizando hífen/underscore)
 * para alertar sobre colisões de nomes com skills Core ativas.
 */
export function detectarColisoesSkillsGlobais(rootDir, {
  config = null,
  perfil = null,
  stack = null,
  manifest = null,
  claudeHomeDir = null,
} = {}) {
  const claudeHome = path.resolve(
    claudeHomeDir || process.env.NEXUS_CLAUDE_HOME?.trim() || path.join(os.homedir(), '.claude'),
  );
  const fontesGlobais = [
    { fonte: 'skills', dir: path.join(claudeHome, 'skills') },
    { fonte: 'commands', dir: path.join(claudeHome, 'commands') },
  ];
  const globais = new Map();

  for (const { fonte, dir } of fontesGlobais) {
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue;
      let nomeBruto = null;
      if (e.isDirectory()) {
        if (fonte === 'skills' || fs.existsSync(path.join(dir, e.name, 'SKILL.md'))) {
          nomeBruto = e.name;
        } else {
          const subDir = path.join(dir, e.name);
          for (const sub of fs.readdirSync(subDir, { withFileTypes: true })) {
            if (sub.isFile() && sub.name.endsWith('.md')) {
              const normSub = normalizarNomeSkillColisao(`${e.name}-${sub.name}`);
              if (normSub && !globais.has(normSub)) {
                globais.set(normSub, { fonteGlobal: `commands/${e.name}`, nomeOriginal: sub.name });
              }
            }
          }
        }
      } else if (e.isFile() && e.name.endsWith('.md')) {
        nomeBruto = e.name;
      }

      if (nomeBruto) {
        const norm = normalizarNomeSkillColisao(nomeBruto);
        if (norm && !globais.has(norm)) {
          globais.set(norm, { fonteGlobal: fonte, nomeOriginal: nomeBruto });
        }
      }
    }
  }

  const skills = listarSkillsResolvidas(rootDir, { config, perfil, stack, manifest })
    .filter((s) => s.ativa && s.origem === 'skills');

  const colisoes = [];
  for (const s of skills) {
    const nomeEfetivo = s.nomeCompilado || s.nome;
    const norm = normalizarNomeSkillColisao(nomeEfetivo);
    const hit = globais.get(norm);
    if (hit) {
      colisoes.push({
        skill: s.nome,
        nomeCompilado: nomeEfetivo,
        nomeNormalizado: norm,
        fonteGlobal: hit.fonteGlobal,
        entradaGlobal: hit.nomeOriginal,
      });
    }
  }

  const aviso = colisoes.length > 0
    ? `Colisão detectada com ~/.claude/ (${colisoes.map((c) => `/${c.nomeCompilado} ↔ ~/.claude/${c.fonteGlobal}/${c.entradaGlobal}`).join(', ')}). Sugestão: desative as skills conflitantes via \`skills.disabled\` (${JSON.stringify(colisoes.map((c) => c.skill))}) ou configure \`skills.prefix\` (ex.: "nexus-") em \`.agents/nexus.config.json\`.`
    : null;

  return {
    claudeHomeDir: claudeHome,
    totalGlobaisInspecionadas: globais.size,
    colisoes,
    aviso,
  };
}

function escanearArquivosMarkdown(rootDir, dirRel) {
  const normDir = normalizarCaminho(dirRel);
  const absDir = path.join(rootDir, normDir);
  if (!fs.existsSync(absDir)) return [];
  return fs.readdirSync(absDir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.md') && e.name.toLowerCase() !== 'readme.md')
    .map((e) => ({
      fileName: e.name,
      fileRel: `${normDir}/${e.name}`,
    }))
    .sort((a, b) => a.fileName.localeCompare(b.fileName));
}

/**
 * Resolve subagentes combinando `.agents/subagentes/` (Core) e `.agents/subagentes-custom/` (Project),
 * onde arquivos de mesmo nome em `subagentes-custom/` sobrescrevem o Core.
 */
export function listarSubagentesResolvidos(rootDir, { manifest = null } = {}) {
  const m = manifest || carregarManifestoHarness(rootDir);
  const coreDirRel = normalizarCaminho(m?.subagents?.coreDir || SUBAGENTES_CORE_DIR);
  const customDirRel = normalizarCaminho(m?.subagents?.customDir || SUBAGENTES_CUSTOM_DIR);

  const mapa = new Map();
  for (const item of escanearArquivosMarkdown(rootDir, coreDirRel)) {
    mapa.set(item.fileName, {
      slug: path.basename(item.fileName, '.md'),
      fileName: item.fileName,
      origem: 'subagentes',
      camada: 'core',
      fileRel: item.fileRel,
      overrideDeCore: false,
    });
  }
  for (const item of escanearArquivosMarkdown(rootDir, customDirRel)) {
    const overrideDeCore = mapa.has(item.fileName);
    mapa.set(item.fileName, {
      slug: path.basename(item.fileName, '.md'),
      fileName: item.fileName,
      origem: 'subagentes-custom',
      camada: 'project',
      fileRel: item.fileRel,
      overrideDeCore,
    });
  }
  return [...mapa.values()].sort((a, b) => a.slug.localeCompare(b.slug));
}

/**
 * Resolve crachás combinando `.agents/crachas/` (Core) e `.agents/crachas-custom/` (Project),
 * onde arquivos de mesmo nome em `crachas-custom/` sobrescrevem o Core.
 */
export function listarCrachasResolvidos(rootDir, { manifest = null } = {}) {
  const m = manifest || carregarManifestoHarness(rootDir);
  const coreDirRel = normalizarCaminho(m?.crachas?.coreDir || CRACHAS_CORE_DIR);
  const customDirRel = normalizarCaminho(m?.crachas?.customDir || CRACHAS_CUSTOM_DIR);

  const mapa = new Map();
  for (const item of escanearArquivosMarkdown(rootDir, coreDirRel)) {
    mapa.set(item.fileName, {
      nome: path.basename(item.fileName, '.md'),
      fileName: item.fileName,
      origem: 'crachas',
      camada: 'core',
      fileRel: item.fileRel,
      overrideDeCore: false,
    });
  }
  for (const item of escanearArquivosMarkdown(rootDir, customDirRel)) {
    const overrideDeCore = mapa.has(item.fileName);
    mapa.set(item.fileName, {
      nome: path.basename(item.fileName, '.md'),
      fileName: item.fileName,
      origem: 'crachas-custom',
      camada: 'project',
      fileRel: item.fileRel,
      overrideDeCore,
    });
  }
  return [...mapa.values()].sort((a, b) => a.fileName.localeCompare(b.fileName));
}

export function coletarReferenciasSkillsInativas(skillsResolvidas = []) {
  const npmScripts = new Set();
  const scripts = new Set();
  for (const s of skillsResolvidas) {
    if (s.ativa) continue;
    for (const cmd of s.meta?.npmScripts || []) npmScripts.add(cmd);
    for (const sc of s.meta?.scripts || []) scripts.add(sc);
  }
  return { npmScripts, scripts };
}

export function validarManifestoHarness(manifest, rootDir = null) {
  const erros = [];
  if (!manifest || typeof manifest !== 'object') {
    return { ok: false, erros: ['Manifesto ausente ou inválido.'] };
  }
  if (manifest.$schema !== 'nexus.harness.manifest.v1') {
    erros.push(`$schema inválido: "${manifest.$schema}". Esperado: "nexus.harness.manifest.v1".`);
  }
  if (typeof manifest.version !== 'string' || !manifest.version.trim()) {
    erros.push('Campo "version" obrigatório no manifesto.');
  }

  for (const camada of CAMADAS_VALIDAS) {
    const def = manifest.layers?.[camada];
    if (!def || !Array.isArray(def.paths) || def.paths.length === 0) {
      erros.push(`Camada "${camada}" ausente ou sem paths declarados.`);
    }
  }

  if (manifest.layers?.core?.upgradable !== true) {
    erros.push('Camada "core" deve declarar upgradable: true.');
  }
  if (manifest.layers?.project?.upgradable !== false || manifest.layers?.project?.preserveOnUpgrade !== true) {
    erros.push('Camada "project" deve declarar upgradable: false e preserveOnUpgrade: true.');
  }

  const projectPaths = (manifest.layers?.project?.paths || []).map(normalizarCaminho);
  for (const req of CAMINHOS_PROJECT_OBRIGATORIOS) {
    if (!projectPaths.includes(normalizarCaminho(req))) {
      erros.push(`Caminho obrigatório de projeto ausente em layers.project.paths: "${req}".`);
    }
  }

  const corePaths = new Set((manifest.layers?.core?.paths || []).map(normalizarCaminho));
  for (const p of projectPaths) {
    if (corePaths.has(p)) {
      erros.push(`Colisão entre camadas core e project para o caminho: "${p}".`);
    }
  }

  const catalog = manifest.skills?.catalog;
  if (!catalog || typeof catalog !== 'object') {
    erros.push('Campo "skills.catalog" ausente no manifesto.');
  } else {
    for (const [nome, meta] of Object.entries(catalog)) {
      if (!['core', 'pluggable'].includes(meta?.tier)) {
        erros.push(`Skill "${nome}" com tier inválido: "${meta?.tier}".`);
      }
      if (!Array.isArray(meta?.profiles) || meta.profiles.length === 0 || meta.profiles.some((p) => !PERFIS_SUPORTADOS.includes(p))) {
        erros.push(`Skill "${nome}" com profiles inválidos.`);
      }
      if (meta?.stacks !== undefined && meta?.stacks !== null) {
        if (
          !Array.isArray(meta.stacks) ||
          meta.stacks.length === 0 ||
          meta.stacks.some((st) => typeof st !== 'string' || !STACKS_SUPORTADAS.includes(st.trim().toLowerCase()))
        ) {
          erros.push(`Skill "${nome}" com stacks inválidas.`);
        }
      }
    }

    if (rootDir) {
      const skillsDir = path.join(rootDir, normalizarCaminho(manifest.skills?.coreDir || SKILLS_CORE_DIR));
      if (fs.existsSync(skillsDir)) {
        for (const e of fs.readdirSync(skillsDir, { withFileTypes: true })) {
          if (e.isDirectory() && fs.existsSync(path.join(skillsDir, e.name, 'SKILL.md')) && !catalog[e.name]) {
            erros.push(`Skill física "${e.name}" em ${SKILLS_CORE_DIR} não está classificada em skills.catalog.`);
          }
        }
      }
    }
  }

  return { ok: erros.length === 0, erros };
}

const EXTENSOES_RESOLUCAO_MODULO = ['', '.mjs', '.js', '.cjs', '.json', '/index.mjs', '/index.js', '/index.cjs'];

/**
 * Extrai especificadores relativos (`./...` ou `../...`) de código ESM/CJS e leituras de dados JSON adjacentes.
 */
export function extrairImportsRelativos(codigoFonte) {
  const texto = String(codigoFonte || '');
  const semComentarios = texto
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  const specs = new Set();
  const padroes = [
    /\bfrom\s+['"](\.\.?\/[^'"]+)['"]/g,
    /(?:^|[;\n])\s*import\s+['"](\.\.?\/[^'"]+)['"]/g,
    /\bimport\s*\(\s*['"](\.\.?\/[^'"]+)['"]\s*\)/g,
    /\brequire\s*\(\s*['"](\.\.?\/[^'"]+)['"]\s*\)/g,
    /\bpath\.(?:resolve|join)\s*\([^)]*?['"](\.\.?\/[^'"]+\.json)['"]\s*\)/g,
  ];
  for (const re of padroes) {
    for (const m of semComentarios.matchAll(re)) {
      if (m[1]) specs.add(m[1].trim());
    }
  }
  return [...specs];
}

/**
 * Resolve um especificador relativo a partir de um arquivo-fonte para um arquivo físico existente.
 */
export function resolverImportRelativoNoDisco(arquivoOrigemAbs, importSpec) {
  const baseAbs = path.resolve(path.dirname(arquivoOrigemAbs), importSpec);
  for (const sufixo of EXTENSOES_RESOLUCAO_MODULO) {
    const candidato = sufixo ? `${baseAbs}${sufixo}` : baseAbs;
    if (fs.existsSync(candidato) && fs.statSync(candidato).isFile()) {
      return candidato;
    }
  }
  return null;
}

/**
 * Calcula o fechamento transitivo de imports relativos a partir de arquivos-semente.
 * Impede falhas `ERR_MODULE_NOT_FOUND` ao instalar subconjuntos do runtime Core (ex.: perfil `lite`).
 */
export function calcularFechamentoImportsRelativos(arquivosSementeAbs = [], { limiteDirAbs = null } = {}) {
  const limiteResolvido = limiteDirAbs ? path.resolve(limiteDirAbs) : null;
  const dentroDoLimite = (absPath) => {
    if (!limiteResolvido) return true;
    const rel = path.relative(limiteResolvido, absPath);
    return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
  };

  const visitados = new Set();
  const fila = [];

  for (const item of arquivosSementeAbs) {
    if (!item) continue;
    const abs = path.resolve(item);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue;
    if (!visitados.has(abs)) {
      visitados.add(abs);
      fila.push(abs);
    }
  }

  while (fila.length > 0) {
    const atual = fila.shift();
    if (!/\.(?:mjs|cjs|js)$/.test(atual)) continue;
    const codigo = fs.readFileSync(atual, 'utf8');
    for (const spec of extrairImportsRelativos(codigo)) {
      const resolvido = resolverImportRelativoNoDisco(atual, spec);
      if (!resolvido || !dentroDoLimite(resolvido)) continue;
      if (!visitados.has(resolvido)) {
        visitados.add(resolvido);
        fila.push(resolvido);
      }
    }
  }

  return [...visitados].sort();
}

/**
 * Verifica se todos os imports relativos dos módulos JS/MJS/CJS dentro de um diretório resolvem no disco.
 */
export function verificarFechamentoImportsDiretorio(dirAbs) {
  const raiz = path.resolve(dirAbs);
  const faltando = [];
  if (!fs.existsSync(raiz)) return { ok: true, arquivosVerificados: 0, faltando };

  let arquivosVerificados = 0;
  (function varrer(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) {
        varrer(full);
      } else if (e.isFile() && /\.(?:mjs|cjs|js)$/.test(e.name)) {
        arquivosVerificados++;
        const codigo = fs.readFileSync(full, 'utf8');
        // Ignora apenas imports de sintaxe estática (import/export/import()) na checagem estrita de módulos
        const semComentarios = codigo
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/^\s*\/\/.*$/gm, '');
        const padroesModulo = [
          /\bfrom\s+['"](\.\.?\/[^'"]+)['"]/g,
          /(?:^|[;\n])\s*import\s+['"](\.\.?\/[^'"]+)['"]/g,
          /\bimport\s*\(\s*['"](\.\.?\/[^'"]+)['"]\s*\)/g,
        ];
        for (const re of padroesModulo) {
          for (const m of semComentarios.matchAll(re)) {
            const spec = m[1]?.trim();
            if (!spec) continue;
            if (!resolverImportRelativoNoDisco(full, spec)) {
              faltando.push({
                arquivo: normalizarCaminho(path.relative(raiz, full)),
                importSpec: spec,
              });
            }
          }
        }
      }
    }
  })(raiz);

  return { ok: faltando.length === 0, arquivosVerificados, faltando };
}
