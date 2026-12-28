// Reconciliador Brownfield & CLI Core (Onda 5 — 3.5 / 3.6):
// Suporta `adopt`, `init`, `init --migrate` e `upgrade` em 4 passos determinísticos (Nível 0):
// (1) Scanner Dry-Run de diagnóstico;
// (2) Backup/Safe-Point automático em `.agents/migration_backup/`;
// (3) Smart Merge não-destrutivo de `project_docs/` + extração de regras locais para `.agents/rules/project_specific.md`;
// (4) Validação pós-migração (`test:evals` e `audit_docs`).

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { spawnSync, execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import {
  STACKS_SUPORTADAS,
  STACK_ADAPTERS_PADRAO,
  carregarNexusConfig,
  resolverWriteScope,
  isPackageJsonAplicacaoNode,
  detectarStackPorPontuacao,
  detectarSugestaoDockerRunner,
  calcularOfficePortDeterministica,
  validarPortaHttp,
  resolverOfficePortConfig,
} from './stack_adapters.mjs';
import { DEFAULT_PROVIDERS, DEFAULT_RETRY_ESCALATION } from './agent_runner.mjs';
import { resolverPerfil } from './nexus_profiles.mjs';
import {
  MANIFESTO_PADRAO,
  CORE_BIN_DIR,
  EVALS_PORTAVEIS_ARQUIVOS,
  EVALS_EXCLUSIVOS_REPO_MAE_ARQUIVOS,
  carregarManifestoHarness,
  podeSobrescreverNoUpgrade,
  isCaminhoPreservadoNoUpgrade,
  calcularFechamentoImportsRelativos,
  detectarColisoesSkillsGlobais,
} from './harness_layers.mjs';
import { run as runSyncHarness } from '../sync_harness.mjs';
import { gerarMapa } from '../harness_map.mjs';
import { executarAuditoriaDocs } from '../audit_docs.mjs';
import {
  listarArquivos as listarArquivosRecursos,
  lerRecurso,
  carregarChecklist,
  statusDoChecklist,
  ESQUEMA,
  hojeISO,
} from './recursos.mjs';
import { serializeFrontmatter } from './yaml_subset.mjs';
import { stripFrontmatter, extractTitle } from './recurso_markdown.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const SOURCE_REPO_ROOT = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin/lib')
  ? path.resolve(__dirname, '..', '..', '..')
  : path.resolve(__dirname, '..', '..');
const SCRIPTS_SOURCE_DIR = path.resolve(__dirname, '..');
const SYNC_MARKER = 'GERADO por scripts/sync_harness.mjs';
const BACKUP_DIR_REL = '.agents/migration_backup';
export const GIT_EXCLUDE_BEGIN = '# BEGIN GRUPPENEXUS';
export const GIT_EXCLUDE_END = '# END GRUPPENEXUS';
export const GIT_EXCLUDE_PADRAO = [
  '.agents/',
  '.claude/',
  '.cursor/',
  'CLAUDE.md',
  'AGENTS.md',
];

const toPosix = (p) => String(p || '').split(path.sep).join('/');

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function splitFrontmatterGenerico(text) {
  const norm = String(text || '').replace(/\r\n/g, '\n');
  const m = norm.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { frontmatter: null, body: norm };
  return { frontmatter: m[1], body: norm.slice(m[0].length) };
}

function listarArquivosRel(baseDir, subRel = '', ignorarPrefixos = []) {
  const dirAbs = subRel ? path.join(baseDir, subRel) : baseDir;
  if (!fs.existsSync(dirAbs)) return [];
  const out = [];
  for (const e of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const rel = toPosix(subRel ? path.join(subRel, e.name) : e.name);
    if (ignorarPrefixos.some((pref) => rel === pref || rel.startsWith(`${pref}/`))) continue;
    if (e.isDirectory()) out.push(...listarArquivosRel(baseDir, rel, ignorarPrefixos));
    else if (e.isFile()) out.push(rel);
  }
  return out.sort();
}

function temGitCommit(cwd) {
  try {
    execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { cwd, stdio: 'ignore', windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

function temGitRepo(cwd) {
  if (fs.existsSync(path.join(cwd, '.git'))) return true;
  try {
    execFileSync('git', ['rev-parse', '--git-dir'], { cwd, stdio: 'ignore', windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

function resolverCaminhoGitExclude(cwd) {
  const dotGit = path.join(cwd, '.git');
  if (fs.existsSync(dotGit) && fs.statSync(dotGit).isDirectory()) {
    return path.join(dotGit, 'info', 'exclude');
  }
  try {
    const out = execFileSync('git', ['rev-parse', '--git-path', 'info/exclude'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    }).trim();
    if (out) return path.resolve(cwd, out);
  } catch {
    // Sem repositório Git válido
  }
  return null;
}

/**
 * Grava/atualiza de forma idempotente o bloco `# BEGIN GRUPPENEXUS ... # END GRUPPENEXUS` em `.git/info/exclude`.
 */
export function atualizarGitExclude(targetRoot, { extras = [] } = {}) {
  const root = path.resolve(targetRoot);
  if (!temGitRepo(root)) {
    return { atualizado: false, alterado: false, motivo: 'sem_git', caminho: null, entradas: [] };
  }
  const excludePath = resolverCaminhoGitExclude(root);
  if (!excludePath) {
    return { atualizado: false, alterado: false, motivo: 'exclude_indisponivel', caminho: null, entradas: [] };
  }

  const entradas = [
    ...GIT_EXCLUDE_PADRAO,
    ...(fs.existsSync(path.join(root, 'tests', 'evals')) ? ['tests/evals/'] : []),
    ...extras,
  ].filter(Boolean);
  const unicas = [...new Set(entradas)];
  const bloco = [GIT_EXCLUDE_BEGIN, ...unicas, GIT_EXCLUDE_END].join('\n');

  fs.mkdirSync(path.dirname(excludePath), { recursive: true });
  const atual = fs.existsSync(excludePath)
    ? fs.readFileSync(excludePath, 'utf8').replace(/\r\n/g, '\n')
    : '';

  const reBloco = new RegExp(
    `${GIT_EXCLUDE_BEGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${GIT_EXCLUDE_END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`,
  );

  let novoConteudo;
  if (reBloco.test(atual)) {
    novoConteudo = atual.replace(reBloco, bloco);
    if (!novoConteudo.endsWith('\n')) novoConteudo += '\n';
  } else if (!atual.trim()) {
    novoConteudo = `${bloco}\n`;
  } else {
    const prefixo = atual.endsWith('\n') ? atual : `${atual}\n`;
    novoConteudo = `${prefixo}\n${bloco}\n`;
  }

  const alterado = novoConteudo !== atual;
  if (alterado) {
    fs.writeFileSync(excludePath, novoConteudo, 'utf8');
  }

  return {
    atualizado: true,
    alterado,
    caminho: excludePath,
    entradas: unicas,
  };
}

/**
 * Remove exclusivamente o bloco `# BEGIN GRUPPENEXUS ... # END GRUPPENEXUS` de `.git/info/exclude`,
 * preservando integralmente comentários e regras pré-existentes do usuário.
 */
export function removerBlocoGitExclude(targetRoot, { dryRun = false } = {}) {
  const root = path.resolve(targetRoot);
  if (!temGitRepo(root)) {
    return { removido: false, motivo: 'sem_git', caminho: null };
  }
  const excludePath = resolverCaminhoGitExclude(root);
  if (!excludePath || !fs.existsSync(excludePath)) {
    return { removido: false, motivo: 'exclude_ausente', caminho: excludePath };
  }

  const atual = fs.readFileSync(excludePath, 'utf8').replace(/\r\n/g, '\n');
  const reBloco = new RegExp(
    `\\n?${GIT_EXCLUDE_BEGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${GIT_EXCLUDE_END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n?`,
  );
  if (!reBloco.test(atual)) {
    return { removido: false, motivo: 'bloco_ausente', caminho: excludePath };
  }

  let limpo = atual.replace(reBloco, '\n');
  limpo = limpo.replace(/\n{3,}/g, '\n\n');
  if (limpo.trim().length === 0) limpo = '';
  else if (!limpo.endsWith('\n')) limpo = `${limpo.trimEnd()}\n`;

  if (!dryRun) {
    fs.writeFileSync(excludePath, limpo, 'utf8');
  }
  return { removido: true, caminho: excludePath };
}

export { isPackageJsonAplicacaoNode };

export function normalizarProviderCli(valor) {
  const norm = String(valor || '').trim().toLowerCase();
  const validos = Object.keys(DEFAULT_PROVIDERS);
  if (!validos.includes(norm)) {
    throw new Error(`Provider "${valor}" inválido. Use um de: ${validos.join(', ')}.`);
  }
  return norm;
}

export function normalizarTrelloCli(valor) {
  if (typeof valor === 'boolean') return valor;
  const norm = String(valor ?? '').trim().toLowerCase();
  if (['on', 'true', '1', 'yes', 'sim'].includes(norm)) return true;
  if (['off', 'false', '0', 'no', 'nao', 'não'].includes(norm)) return false;
  throw new Error(`Valor inválido para --trello: "${valor}". Use "on" ou "off".`);
}

export function criarAgentRunnerConfig(provider, existente = null) {
  const baseProviders = structuredClone(DEFAULT_PROVIDERS);
  const providersExistentes = existente?.providers && typeof existente.providers === 'object'
    ? existente.providers
    : {};
  const providersMerged = { ...baseProviders };
  for (const [k, v] of Object.entries(providersExistentes)) {
    providersMerged[k] = {
      ...(baseProviders[k] || {}),
      ...v,
      models: { ...(baseProviders[k]?.models || {}), ...(v?.models || {}) },
    };
  }
  return {
    activeProvider: provider || existente?.activeProvider || 'antigravity',
    defaultTier: existente?.defaultTier || 'balanced',
    retryEscalation: Array.isArray(existente?.retryEscalation) && existente.retryEscalation.length
      ? [...existente.retryEscalation]
      : [...DEFAULT_RETRY_ESCALATION],
    timeoutMs: typeof existente?.timeoutMs === 'number' ? existente.timeoutMs : 1800000,
    providers: providersMerged,
  };
}

/**
 * Detecta stack, nome do projeto, diretórios e perfil recomendado sem escrever nada em disco.
 */
export function detectarStackEProjeto(targetRoot, opcoes = {}) {
  const root = path.resolve(targetRoot);
  const cfgExistente = carregarNexusConfig(root);

  const deteccaoStack = detectarStackPorPontuacao(root);
  const stack = opcoes.stack || cfgExistente.projectStack || deteccaoStack.stack;
  if (!STACKS_SUPORTADAS.includes(stack)) {
    throw new Error(`Stack "${stack}" não suportada. Disponíveis: ${STACKS_SUPORTADAS.join(', ')}`);
  }

  const pkgJson = deteccaoStack.pkgJson;
  const composerJson = deteccaoStack.composerJson;
  const pyprojectPath = path.join(root, 'pyproject.toml');
  const goModPath = path.join(root, 'go.mod');
  const cargoPath = path.join(root, 'Cargo.toml');

  let nomeDetectado = opcoes.projectName || cfgExistente.projectName || null;
  if (!nomeDetectado) {
    if ((stack === 'php-laravel' || stack === 'php') && composerJson?.name) {
      nomeDetectado = String(composerJson.name).split('/').pop();
    } else if (pkgJson?.productName || pkgJson?.name) {
      nomeDetectado = pkgJson.productName || pkgJson.name;
    } else if (fs.existsSync(pyprojectPath)) {
      const m = fs.readFileSync(pyprojectPath, 'utf8').match(/^\s*name\s*=\s*["']([^"']+)["']/m);
      if (m) nomeDetectado = m[1];
    } else if (fs.existsSync(cargoPath)) {
      const m = fs.readFileSync(cargoPath, 'utf8').match(/^\s*name\s*=\s*["']([^"']+)["']/m);
      if (m) nomeDetectado = m[1];
    } else if (fs.existsSync(goModPath)) {
      const m = fs.readFileSync(goModPath, 'utf8').match(/^\s*module\s+(\S+)/m);
      if (m) nomeDetectado = m[1].split('/').pop();
    } else if (composerJson?.name) {
      nomeDetectado = String(composerJson.name).split('/').pop();
    }
    if (!nomeDetectado) nomeDetectado = path.basename(root) || 'Projeto';
  }

  const docsDirRel = opcoes.docsDir || cfgExistente.docsDir || 'project_docs';
  const docsAbs = path.join(root, docsDirRel);
  const temProjectDocs = fs.existsSync(docsAbs) && fs.statSync(docsAbs).isDirectory();
  const temDocsGovernanca = temProjectDocs && (
    fs.existsSync(path.join(docsAbs, 'checklist_master.md')) ||
    fs.existsSync(path.join(docsAbs, 'especificacao_geral_sistema.md')) ||
    fs.existsSync(path.join(docsAbs, 'novas_ideias', 'registro_ideias.md'))
  );

  const profileBruto = opcoes.profile || cfgExistente.profile || (temDocsGovernanca ? 'enterprise' : 'lite');
  const perfil = resolverPerfil({ profile: profileBruto });

  const adapterPadrao = STACK_ADAPTERS_PADRAO[stack] || STACK_ADAPTERS_PADRAO.generic;
  const candidatosCodeDirs = [
    ...new Set([
      ...(adapterPadrao.defaultCodeDirs || []),
      'src',
      'app',
      'pkg',
      'cmd',
      'lib',
      'tests',
      'test',
      'scripts',
      'extensions',
    ]),
  ];
  const codeDirs = Array.isArray(cfgExistente.codeDirs) && cfgExistente.codeDirs.length
    ? [...cfgExistente.codeDirs]
    : candidatosCodeDirs.filter((d) => fs.existsSync(path.join(root, d)) && fs.statSync(path.join(root, d)).isDirectory());
  if (codeDirs.length === 0) codeDirs.push(adapterPadrao.defaultCodeDirs?.[0] || 'src');

  const candidatosUi = adapterPadrao.defaultUiSourceDir !== null || perfil.nome === 'enterprise'
    ? [
      cfgExistente.uiSourceDir,
      adapterPadrao.defaultUiSourceDir,
      'resources/views',
      'resources/js',
      'src/renderer',
      'src/ui',
      'src/components',
      'src',
      'app',
    ].filter(Boolean)
    : [
      cfgExistente.uiSourceDir,
      'src/renderer',
      'src/ui',
      'src/components',
      'resources/views',
      'web',
      'frontend',
      'templates',
    ].filter(Boolean);
  let uiSourceDir = [...new Set(candidatosUi)].find((d) => fs.existsSync(path.join(root, d))) || null;
  if (!uiSourceDir && perfil.nome === 'enterprise') {
    uiSourceDir = adapterPadrao.defaultUiSourceDir || 'src';
  }

  const whatsNewRel = cfgExistente.whatsNewFile || 'src/renderer/components/WhatsNewModal/releasesData.ts';
  const whatsNewFile = fs.existsSync(path.join(root, whatsNewRel)) ? whatsNewRel : null;
  const hasAlertaYaml = fs.existsSync(path.join(root, '.alerta.yaml'));
  const installMode = (opcoes.unversioned || opcoes.installMode === 'local')
    ? 'local'
    : (opcoes.installMode || cfgExistente.installMode || 'versioned');
  const isNodeApp = isPackageJsonAplicacaoNode(root, pkgJson, stack);

  const portExplicito = opcoes.port !== undefined && opcoes.port !== null && String(opcoes.port).trim() !== '';
  let officePort;
  if (portExplicito) {
    const validada = validarPortaHttp(opcoes.port);
    if (!validada) {
      throw new Error(`Porta inválida para --port: "${opcoes.port}". Use um inteiro entre 1024 e 65535.`);
    }
    officePort = validada;
  } else if (validarPortaHttp(cfgExistente.officePort)) {
    officePort = validarPortaHttp(cfgExistente.officePort);
  } else {
    officePort = calcularOfficePortDeterministica(nomeDetectado, {
      isMotherRepo: root === path.resolve(SOURCE_REPO_ROOT),
    });
  }

  const providerExplicito = Boolean(opcoes.provider);
  const provider = providerExplicito
    ? normalizarProviderCli(opcoes.provider)
    : (cfgExistente.agentRunner?.activeProvider || 'antigravity');

  const trelloExplicito = opcoes.trello !== undefined && opcoes.trello !== null && String(opcoes.trello).trim() !== '';
  const trelloEnabled = trelloExplicito
    ? normalizarTrelloCli(opcoes.trello)
    : (typeof cfgExistente.integrations?.trello === 'boolean' ? cfgExistente.integrations.trello : false);

  const dockerSugestao = detectarSugestaoDockerRunner(root, stack);

  return {
    root,
    projectName: nomeDetectado,
    projectStack: stack,
    profile: perfil.nome,
    installMode,
    officePort,
    portExplicito,
    provider,
    providerExplicito,
    trelloEnabled,
    trelloExplicito,
    docsDir: perfil.nome === 'enterprise' || temProjectDocs ? docsDirRel : null,
    uiSourceDir,
    codeDirs,
    whatsNewFile,
    hasAlertaYaml,
    hasPackageJson: Boolean(pkgJson),
    isNodeApp,
    hasGit: temGitCommit(root),
    deteccaoStack,
    dockerSugestao,
  };
}

function extrairIdsUnicos(texto, regex) {
  if (!texto) return [];
  return [...new Set([...String(texto).matchAll(regex)].map((m) => m[1] || m[0]))].sort();
}

function inspecionarProjectDocs(docsAbs) {
  const info = {
    existe: false,
    documentosMestres: {},
    contagemNegocio: {
      ideias: [],
      recsChecklist: [],
      recsNovosRecursos: [],
      recsImplementados: [],
      bugs: [],
      rfs: [],
      termosGlossario: 0,
    },
    schema: {
      versaoRecursos: 'nenhum',
      arquivosTotal: 0,
      comFrontmatterV2: 0,
      semFrontmatterV1: [],
      semTitulo: [],
      ideiasParticionado: false,
      correcoesParticionado: false,
      estruturaFaltante: [],
    },
  };

  if (!docsAbs || !fs.existsSync(docsAbs) || !fs.statSync(docsAbs).isDirectory()) {
    return info;
  }
  info.existe = true;

  const mestres = [
    'convencoes.md',
    'glossario.md',
    'checklist_master.md',
    'especificacao_geral_sistema.md',
    'INDEX.md',
  ];
  for (const m of mestres) {
    info.documentosMestres[m] = fs.existsSync(path.join(docsAbs, m));
  }

  if (info.documentosMestres['checklist_master.md']) {
    const txt = fs.readFileSync(path.join(docsAbs, 'checklist_master.md'), 'utf8');
    info.contagemNegocio.recsChecklist = extrairIdsUnicos(txt, /\b(REC-\d{3})\b/g);
  }
  if (info.documentosMestres['especificacao_geral_sistema.md']) {
    const txt = fs.readFileSync(path.join(docsAbs, 'especificacao_geral_sistema.md'), 'utf8');
    info.contagemNegocio.rfs = extrairIdsUnicos(txt, /\b(RF-\d{3}(?:\.\d+)?)\b/g);
  }
  if (info.documentosMestres['glossario.md']) {
    const txt = fs.readFileSync(path.join(docsAbs, 'glossario.md'), 'utf8');
    let n = 0;
    let emIndice = false;
    for (const l of txt.split(/\r?\n/)) {
      if (/^##\s+Índice Alfabético/i.test(l)) { emIndice = true; continue; }
      if (emIndice && /^##\s+/.test(l)) { emIndice = false; continue; }
      if (emIndice && /^\|\s*([^|]+)\s*\|/.test(l)) {
        const c1 = l.split('|')[1].trim();
        if (c1 && !c1.startsWith('---') && !/sigla\s*\/\s*termo/i.test(c1)) n++;
      }
    }
    info.contagemNegocio.termosGlossario = n;
  }

  const regIdeias = path.join(docsAbs, 'novas_ideias', 'registro_ideias.md');
  const arqIdeiasDir = path.join(docsAbs, 'novas_ideias', 'arquivo');
  info.schema.ideiasParticionado = fs.existsSync(arqIdeiasDir) && fs.statSync(arqIdeiasDir).isDirectory();
  const ideiasSet = new Set();
  if (fs.existsSync(regIdeias)) {
    for (const id of extrairIdsUnicos(fs.readFileSync(regIdeias, 'utf8'), /\b(IDEIA-\d{3})\b/g)) ideiasSet.add(id);
  }
  if (info.schema.ideiasParticionado) {
    for (const f of fs.readdirSync(arqIdeiasDir).filter((n) => n.endsWith('.md'))) {
      for (const id of extrairIdsUnicos(fs.readFileSync(path.join(arqIdeiasDir, f), 'utf8'), /\b(IDEIA-\d{3})\b/g)) ideiasSet.add(id);
    }
  }
  info.contagemNegocio.ideias = [...ideiasSet].sort();

  const regBugs = path.join(docsAbs, 'correcoes', 'registro_correcoes.md');
  const arqBugsDir = path.join(docsAbs, 'correcoes', 'arquivo');
  info.schema.correcoesParticionado = fs.existsSync(arqBugsDir) && fs.statSync(arqBugsDir).isDirectory();
  const bugsSet = new Set();
  if (fs.existsSync(regBugs)) {
    for (const id of extrairIdsUnicos(fs.readFileSync(regBugs, 'utf8'), /\b(BUG-\d{3})\b/g)) bugsSet.add(id);
  }
  if (info.schema.correcoesParticionado) {
    for (const f of fs.readdirSync(arqBugsDir).filter((n) => n.endsWith('.md'))) {
      for (const id of extrairIdsUnicos(fs.readFileSync(path.join(arqBugsDir, f), 'utf8'), /\b(BUG-\d{3})\b/g)) bugsSet.add(id);
    }
  }
  info.contagemNegocio.bugs = [...bugsSet].sort();

  const arquivosRec = listarArquivosRecursos(docsAbs);
  info.schema.arquivosTotal = arquivosRec.length;
  for (const a of arquivosRec) {
    if (a.tipo === 'implementado') {
      if (!info.contagemNegocio.recsImplementados.includes(a.rec)) info.contagemNegocio.recsImplementados.push(a.rec);
    } else if (!info.contagemNegocio.recsNovosRecursos.includes(a.rec)) {
      info.contagemNegocio.recsNovosRecursos.push(a.rec);
    }
    const r = lerRecurso(a.caminho, a.rel);
    if (r.frontmatter === null) {
      info.schema.semFrontmatterV1.push(a.rel);
    } else {
      info.schema.comFrontmatterV2++;
      if ((a.tipo === 'especificacao' || a.tipo === 'implementado') && !r.data?.titulo) {
        info.schema.semTitulo.push(a.rel);
      }
    }
  }
  info.contagemNegocio.recsNovosRecursos.sort();
  info.contagemNegocio.recsImplementados.sort();

  if (arquivosRec.length === 0) info.schema.versaoRecursos = 'vazio';
  else if (info.schema.semFrontmatterV1.length === 0 && info.schema.semTitulo.length === 0) info.schema.versaoRecursos = 'v2';
  else if (info.schema.comFrontmatterV2 === 0) info.schema.versaoRecursos = 'v1';
  else info.schema.versaoRecursos = 'misto_v1_v2';

  for (const item of ['INDEX.md', 'convencoes.md', 'planos', 'historico_harness']) {
    if (!fs.existsSync(path.join(docsAbs, item))) info.schema.estruturaFaltante.push(item);
  }

  return info;
}

function inspecionarRegrasAgente(root) {
  const fontesLocais = [];
  const geradosExistentes = [];

  const coreAgentsPath = path.join(SOURCE_REPO_ROOT, '.agents', 'AGENTS.md');
  const coreAgentsNorm = fs.existsSync(coreAgentsPath)
    ? fs.readFileSync(coreAgentsPath, 'utf8').replace(/\r\n/g, '\n').trim()
    : '';

  const verificarArquivoRaiz = (relPath, origemLabel) => {
    const abs = path.join(root, relPath);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return;
    const raw = fs.readFileSync(abs, 'utf8');
    if (raw.includes(SYNC_MARKER)) {
      geradosExistentes.push(relPath);
    } else if (raw.trim().length > 0) {
      fontesLocais.push({ relPath, origem: origemLabel, tamanhoBytes: Buffer.byteLength(raw, 'utf8') });
    }
  };

  verificarArquivoRaiz('AGENTS.md', 'AGENTS.md (raiz)');
  verificarArquivoRaiz('CLAUDE.md', 'CLAUDE.md (raiz)');
  verificarArquivoRaiz('.cursorrules', '.cursorrules (legado)');

  const agentsInternoAbs = path.join(root, '.agents', 'AGENTS.md');
  if (fs.existsSync(agentsInternoAbs) && fs.statSync(agentsInternoAbs).isFile()) {
    const raw = fs.readFileSync(agentsInternoAbs, 'utf8').replace(/\r\n/g, '\n').trim();
    if (raw && raw !== coreAgentsNorm) {
      fontesLocais.push({
        relPath: '.agents/AGENTS.md',
        origem: '.agents/AGENTS.md (customizado pré-existente)',
        tamanhoBytes: Buffer.byteLength(raw, 'utf8'),
      });
    }
  }

  const cursorRulesDir = path.join(root, '.cursor', 'rules');
  if (fs.existsSync(cursorRulesDir) && fs.statSync(cursorRulesDir).isDirectory()) {
    for (const f of fs.readdirSync(cursorRulesDir).sort()) {
      if (!f.endsWith('.mdc') && !f.endsWith('.md')) continue;
      const relPath = `.cursor/rules/${f}`;
      const raw = fs.readFileSync(path.join(cursorRulesDir, f), 'utf8');
      if (raw.includes(SYNC_MARKER)) {
        geradosExistentes.push(relPath);
      } else if (raw.trim().length > 0) {
        fontesLocais.push({ relPath, origem: relPath, tamanhoBytes: Buffer.byteLength(raw, 'utf8') });
      }
    }
  }

  const projectSpecificExists = fs.existsSync(path.join(root, '.agents', 'rules', 'project_specific.md'));

  return {
    fontesLocais,
    geradosExistentes,
    projectSpecificExists,
    possuiHarnessExistente: fs.existsSync(path.join(root, '.agents')),
  };
}

/**
 * Passo 1 — Scanner Dry-Run de diagnóstico (100% somente leitura).
 */
export function diagnosticarProjetoBrownfield(targetRoot, opcoes = {}) {
  const deteccao = detectarStackEProjeto(targetRoot, opcoes);
  const docsAbs = deteccao.docsDir ? path.join(deteccao.root, deteccao.docsDir) : null;
  const docs = inspecionarProjectDocs(docsAbs);
  const regras = inspecionarRegrasAgente(deteccao.root);
  const rootParaSkills = fs.existsSync(path.join(deteccao.root, '.agents', 'skills'))
    ? deteccao.root
    : SOURCE_REPO_ROOT;
  const colisoesGlobais = detectarColisoesSkillsGlobais(rootParaSkills, {
    config: carregarNexusConfig(deteccao.root),
    perfil: deteccao.profile,
    stack: deteccao.projectStack,
    claudeHomeDir: opcoes.claudeHomeDir || null,
  });

  const acoesPlanejadas = [];
  acoesPlanejadas.push(`Criar backup integral pré-migração em \`${BACKUP_DIR_REL}/<timestamp>/\`${deteccao.hasGit ? ' + Git Safe-Point' : ''}.`);

  if (regras.fontesLocais.length > 0) {
    acoesPlanejadas.push(
      `Extrair regras locais de ${regras.fontesLocais.map((f) => `\`${f.relPath}\``).join(', ')} para \`.agents/rules/project_specific.md\` antes do \`sync_harness.mjs\`.`,
    );
  }
  if (docs.existe) {
    acoesPlanejadas.push(
      `Preservar 100% dos registros de negócio em \`${deteccao.docsDir}/\` (${docs.contagemNegocio.ideias.length} IDEIA, ${docs.contagemNegocio.recsChecklist.length} REC no checklist, ${docs.contagemNegocio.bugs.length} BUG, ${docs.contagemNegocio.rfs.length} RF).`,
    );
    if (docs.schema.semFrontmatterV1.length > 0) {
      acoesPlanejadas.push(`Converter ${docs.schema.semFrontmatterV1.length} arquivo(s) de recurso de v1 (citação/legado) para frontmatter YAML v2.`);
    }
    if (docs.schema.semTitulo.length > 0) {
      acoesPlanejadas.push(`Injetar propriedade \`titulo\` faltante em ${docs.schema.semTitulo.length} arquivo(s) de recurso a partir do \`checklist_master.md\`.`);
    }
    if (docs.schema.estruturaFaltante.length > 0) {
      acoesPlanejadas.push(`Criar itens estruturais ausentes em \`${deteccao.docsDir}/\`: ${docs.schema.estruturaFaltante.map((x) => `\`${x}\``).join(', ')}.`);
    }
  } else if (deteccao.profile === 'enterprise') {
    acoesPlanejadas.push(`Inicializar estrutura canônica mínima de \`${deteccao.docsDir || 'project_docs'}/\` para o perfil \`enterprise\`.`);
  }

  acoesPlanejadas.push(`Instalar/atualizar camada \`Core\` do harness no perfil \`${deteccao.profile}\` preservando camada \`Project\`.`);
  acoesPlanejadas.push('Gerar `.agents/codebase_map.md` e sincronizar saídas multiplataforma (`sync_harness.mjs`).');
  acoesPlanejadas.push('Executar validação pós-migração (`test:evals` e `audit_docs`).');

  const temArtefatosLegados = docs.existe || regras.fontesLocais.length > 0 || regras.possuiHarnessExistente;
  const statusCompatibilidade = !temArtefatosLegados
    ? 'limpo_greenfield'
    : (docs.schema.semFrontmatterV1.length > 0 || docs.schema.estruturaFaltante.length > 0 || regras.fontesLocais.length > 0)
      ? 'migracao_assistida_recomendada'
      : 'compativel_pronto';

  return {
    timestamp: new Date().toISOString(),
    statusCompatibilidade,
    projeto: deteccao,
    docs,
    regras,
    colisoesGlobais,
    acoesPlanejadas,
  };
}

export function formatarRelatorioDiagnostico(diag, { modoDryRun = true } = {}) {
  const p = diag.projeto;
  const d = diag.docs;
  const r = diag.regras;
  const linhas = [
    `# Relatório de Compatibilidade Brownfield — GruppeNexus (${modoDryRun ? 'DRY-RUN' : 'EXECUÇÃO'})`,
    '',
    `- **Projeto detectado:** \`${p.projectName}\``,
    `- **Diretório alvo:** \`${p.root}\``,
    `- **Stack:** \`${p.projectStack}\` | **Perfil:** \`${p.profile}\` | **Porta Escritório:** \`${p.officePort || 3333}\``,
    `- **Status de compatibilidade:** \`${diag.statusCompatibilidade}\``,
    p.projectStack === 'generic' && p.deteccaoStack?.fallbackGenerico && p.deteccaoStack?.aviso
      ? `- **⚠️ Aviso de stack:** ${p.deteccaoStack.aviso}`
      : null,
    p.dockerSugestao ? `- **🐳 Sugestão Docker:** ${p.dockerSugestao.mensagem}` : null,
    diag.colisoesGlobais?.aviso ? `- **⚠️ Colisão de Skills (\`~/.claude/\`):** ${diag.colisoesGlobais.aviso}` : null,
    modoDryRun ? '- **Modo Dry-Run:** Nenhum arquivo foi alterado no disco.' : null,
    '',
    '## 1. Diagnóstico de Documentação (`project_docs/`)',
  ].filter((l) => l !== null);

  if (!d.existe) {
    linhas.push(`- Diretório \`${p.docsDir || 'project_docs'}/\` não encontrado (${p.profile === 'lite' ? 'dispensado no perfil lite' : 'será inicializado'}).`);
  } else {
    linhas.push(`- **Schema de recursos:** \`${d.schema.versaoRecursos}\` (${d.schema.comFrontmatterV2}/${d.schema.arquivosTotal} em YAML v2; ${d.schema.semFrontmatterV1.length} em v1 legado; ${d.schema.semTitulo.length} sem \`titulo\`)`);
    linhas.push(`- **Particionamento:** Ideias = \`${d.schema.ideiasParticionado ? 'particionado (arquivo/)' : 'monolítico'}\` | Correções = \`${d.schema.correcoesParticionado ? 'particionado (arquivo/)' : 'monolítico'}\``);
    linhas.push(`- **Registros de negócio preservados:** ${d.contagemNegocio.ideias.length} \`IDEIA-XXX\`, ${d.contagemNegocio.recsChecklist.length} \`REC-XXX\` no checklist (${d.contagemNegocio.recsImplementados.length} implementados, ${d.contagemNegocio.recsNovosRecursos.length} em \`novos_recursos/\`), ${d.contagemNegocio.bugs.length} \`BUG-XXX\`, ${d.contagemNegocio.rfs.length} \`RF-XXX\`, ${d.contagemNegocio.termosGlossario} termos no glossário.`);
    linhas.push(`- **Estrutura faltante:** ${d.schema.estruturaFaltante.length ? d.schema.estruturaFaltante.map((x) => `\`${x}\``).join(', ') : 'nenhuma'}`);
  }

  linhas.push('', '## 2. Diagnóstico de Regras de Agente Pré-Existentes');
  if (r.fontesLocais.length === 0) {
    linhas.push('- Nenhuma regra autoral legada fora de `.agents/rules/` encontrada.');
  } else {
    for (const f of r.fontesLocais) {
      linhas.push(`- \`${f.relPath}\` (${f.tamanhoBytes} bytes) → será extraída para \`.agents/rules/project_specific.md\`.`);
    }
  }
  if (r.geradosExistentes.length > 0) {
    linhas.push(`- Arquivos gerados anteriormente detectados: ${r.geradosExistentes.map((g) => `\`${g}\``).join(', ')}.`);
  }

  linhas.push('', '## 3. Plano de Reconciliação em 4 Passos');
  diag.acoesPlanejadas.forEach((acao, idx) => {
    linhas.push(`${idx + 1}. ${acao}`);
  });

  return linhas.join('\n') + '\n';
}

/**
 * Passo 2 — Backup/Safe-Point automático antes de qualquer escrita.
 */
export function criarBackupMigracao(targetRoot, diag) {
  const root = path.resolve(targetRoot);
  const tsSlug = new Date().toISOString().replace(/[:.]/g, '-');
  const backupAbs = path.join(root, BACKUP_DIR_REL, tsSlug);
  fs.mkdirSync(backupAbs, { recursive: true });

  const candidatos = [
    'AGENTS.md',
    'CLAUDE.md',
    '.cursorrules',
    '.alerta.yaml',
    'package.json',
    '.cursor',
    '.claude',
    '.agents',
    ...(diag?.projeto?.docsDir ? [diag.projeto.docsDir] : ['project_docs']),
  ];

  const arquivosCopiados = [];
  const copiarArquivo = (relPath) => {
    const src = path.join(root, relPath);
    const dst = path.join(backupAbs, relPath);
    const buf = fs.readFileSync(src);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst, buf);
    arquivosCopiados.push({
      path: toPosix(relPath),
      size: buf.length,
      sha256: sha256(buf),
    });
  };

  for (const item of [...new Set(candidatos)]) {
    const abs = path.join(root, item);
    if (!fs.existsSync(abs)) continue;
    const st = fs.statSync(abs);
    if (st.isFile()) {
      copiarArquivo(item);
    } else if (st.isDirectory()) {
      const ignorar = item === '.agents' ? [BACKUP_DIR_REL, '.agents/migration_backup'] : [];
      for (const rel of listarArquivosRel(root, item, ignorar)) {
        copiarArquivo(rel);
      }
    }
  }

  let gitSafePointRef = null;
  let gitSafePointHash = null;
  if (temGitCommit(root)) {
    try {
      const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', windowsHide: true }).trim();
      let snap = '';
      try {
        snap = execFileSync('git', ['stash', 'create', 'nexus-migration-backup'], { cwd: root, encoding: 'utf8', windowsHide: true }).trim();
      } catch {
        snap = '';
      }
      gitSafePointHash = snap || head;
      gitSafePointRef = `refs/nexus/migration-backup/${Date.now()}`;
      execFileSync('git', ['update-ref', gitSafePointRef, gitSafePointHash], { cwd: root, stdio: 'ignore', windowsHide: true });
    } catch {
      gitSafePointRef = null;
    }
  }

  const manifestBackup = {
    $schema: 'nexus.migration.backup.v1',
    createdAt: new Date().toISOString(),
    projectName: diag?.projeto?.projectName || path.basename(root),
    statusCompatibilidade: diag?.statusCompatibilidade || null,
    gitSafePointRef,
    gitSafePointHash,
    totalFiles: arquivosCopiados.length,
    files: arquivosCopiados,
  };
  fs.writeFileSync(path.join(backupAbs, 'manifest.json'), JSON.stringify(manifestBackup, null, 2) + '\n', 'utf8');

  return {
    backupDirRel: toPosix(path.relative(root, backupAbs)),
    backupDirAbs: backupAbs,
    totalFiles: arquivosCopiados.length,
    gitSafePointRef,
    gitSafePointHash,
  };
}

function limparCorpoRegraExtraida(raw, relPath) {
  let texto = String(raw || '').replace(/\r\n/g, '\n');
  if (relPath.endsWith('.mdc') || relPath.startsWith('.cursor/rules/')) {
    texto = splitFrontmatterGenerico(texto).body;
  }
  // Rebaixa headings H1/H2 internos para manter hierarquia limpa sob ## Regras Específicas do Projeto
  texto = texto
    .split('\n')
    .map((l) => (/^#{1,4}\s+/.test(l) ? `##${l}` : l))
    .join('\n')
    .trim();
  return texto;
}

/**
 * Passo 3A — Extrai regras autorais de AGENTS.md, CLAUDE.md, .cursor/ e .cursorrules
 * para `.agents/rules/project_specific.md` antes de ativar o `sync_harness.mjs`.
 */
export function extrairRegrasLocais(targetRoot, diag, { preservarArquivosOrigem = false } = {}) {
  const root = path.resolve(targetRoot);
  const fontes = diag?.regras?.fontesLocais || inspecionarRegrasAgente(root).fontesLocais;
  const destinoRel = '.agents/rules/project_specific.md';
  const destinoAbs = path.join(root, destinoRel);
  const naoRemoverOriginais = preservarArquivosOrigem || diag?.projeto?.installMode === 'local';

  if (fontes.length === 0) {
    return { extraido: false, destinoRel, fontesExtraidas: [], migradosRemovidos: [] };
  }

  const existente = fs.existsSync(destinoAbs)
    ? fs.readFileSync(destinoAbs, 'utf8').replace(/\r\n/g, '\n')
    : '';

  const blocosNovos = [];
  const fontesExtraidas = [];
  const migradosRemovidos = [];

  for (const fonte of fontes) {
    const abs = path.join(root, fonte.relPath);
    if (!fs.existsSync(abs)) continue;
    const raw = fs.readFileSync(abs, 'utf8');
    if (raw.includes(SYNC_MARKER)) continue;

    const corpo = limparCorpoRegraExtraida(raw, fonte.relPath);
    if (!corpo) continue;

    const assinatura = sha256(Buffer.from(corpo, 'utf8')).slice(0, 12);
    const marcadorOrigem = `<!-- origem-migrada: ${fonte.relPath} [${assinatura}] -->`;
    if (existente.includes(marcadorOrigem) || existente.includes(corpo)) {
      // Se já foi migrado anteriormente de .cursor/rules/, limpa duplicata legada sem marcador sync
      if (!naoRemoverOriginais && fonte.relPath.startsWith('.cursor/rules/')) {
        fs.rmSync(abs, { force: true });
        migradosRemovidos.push(fonte.relPath);
      }
      continue;
    }

    blocosNovos.push([
      `### Origem: \`${fonte.relPath}\``,
      marcadorOrigem,
      '',
      corpo,
    ].join('\n'));
    fontesExtraidas.push(fonte.relPath);

    if (!naoRemoverOriginais && (fonte.relPath.startsWith('.cursor/rules/') || fonte.relPath === '.cursorrules')) {
      fs.rmSync(abs, { force: true });
      migradosRemovidos.push(fonte.relPath);
    }
  }

  if (blocosNovos.length === 0) {
    return { extraido: false, destinoRel, fontesExtraidas: [], migradosRemovidos };
  }

  fs.mkdirSync(path.dirname(destinoAbs), { recursive: true });
  const cabecalhoPadrao = [
    '# Regras Específicas do Projeto',
    '',
    `## Regras Específicas do Projeto (${diag?.projeto?.projectName || path.basename(root)})`,
    '',
    '> Extraídas automaticamente pelo reconciliador Brownfield (`nexus adopt`) antes da ativação do `sync_harness.mjs`.',
    '',
  ].join('\n');

  let conteudoFinal = existente.trim()
    ? `${existente.trimEnd()}\n\n${blocosNovos.join('\n\n')}\n`
    : `${cabecalhoPadrao}${blocosNovos.join('\n\n')}\n`;

  // Proteção de orçamento de contexto (Token Budget Eval): ~12.000 chars máx em project_specific.md
  const MAX_CHARS_REGRA = 12000;
  if (conteudoFinal.length > MAX_CHARS_REGRA) {
    const arquivoRefRel = '.agents/memory/legacy_rules_reference.md';
    const arquivoRefAbs = path.join(root, arquivoRefRel);
    fs.mkdirSync(path.dirname(arquivoRefAbs), { recursive: true });
    fs.writeFileSync(arquivoRefAbs, conteudoFinal, 'utf8');
    conteudoFinal = conteudoFinal.slice(0, MAX_CHARS_REGRA - 260).trimEnd()
      + `\n\n> Nota: Conteúdo integral preservado em \`${arquivoRefRel}\` e no backup de migração.\n`;
  }

  fs.writeFileSync(destinoAbs, conteudoFinal, 'utf8');
  return {
    extraido: true,
    destinoRel,
    fontesExtraidas,
    migradosRemovidos,
  };
}

function converterDataLegadaIso(texto, fallbackIso) {
  if (!texto) return fallbackIso;
  const mIso = /(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (mIso) return `${mIso[1]}-${mIso[2]}-${mIso[3]}`;
  const mBr = /(\d{2})-(\d{2})-(\d{4})/.exec(texto);
  if (mBr) return `${mBr[3]}-${mBr[2]}-${mBr[1]}`;
  return fallbackIso;
}

/**
 * Fallback determinístico de frontmatter v2 para arquivos de recurso v1 que não tinham bloco de citação completo,
 * preservando 100% do corpo Markdown original.
 */
function sintetizarFrontmatterFaltante(docsRoot) {
  const checklistPath = path.join(docsRoot, 'checklist_master.md');
  const checklist = fs.existsSync(checklistPath) ? carregarChecklist(docsRoot) : new Map();
  const ideiasPath = path.join(docsRoot, 'novas_ideias', 'registro_ideias.md');
  const ideiasValidas = new Set(
    fs.existsSync(ideiasPath)
      ? extrairIdsUnicos(fs.readFileSync(ideiasPath, 'utf8'), /\b(IDEIA-\d{3})\b/g)
      : [],
  );
  const hoje = hojeISO();
  const convertidos = [];

  for (const a of listarArquivosRecursos(docsRoot)) {
    const r = lerRecurso(a.caminho, a.rel);
    if (r.frontmatter !== null) continue;

    const eol = r.eol || '\n';
    const cl = checklist.get(a.rec);
    const tituloExtraido = cl?.titulo || extractTitle(r.texto).replace(/\s*\(REC-\d{3}\)\s*$/i, '').replace(/^[^:]+:\s*/, '').trim() || a.rec;
    const ideiasMencionadas = extrairIdsUnicos(r.texto.slice(0, 800), /\b(IDEIA-\d{3})\b/g)
      .filter((id) => ideiasValidas.size === 0 || ideiasValidas.has(id));
    const dataDoc = converterDataLegadaIso(r.texto.slice(0, 800), hoje);

    const dados = { tipo: a.tipo, rec: a.rec };
    if (a.tipo === 'especificacao') {
      dados.titulo = tituloExtraido;
      dados.ideia = ideiasMencionadas;
      dados.status = statusDoChecklist(cl) || 'em_andamento';
      dados.criado = dataDoc;
    } else if (a.tipo === 'plano') {
      if (cl?.titulo) dados.titulo = cl.titulo;
      dados.criado = dataDoc;
    } else if (a.tipo === 'testes') {
      if (cl?.titulo) dados.titulo = cl.titulo;
      dados.ideia = ideiasMencionadas;
      dados.status_homologacao = cl?.slug === 'concluido' ? 'homologado' : 'em_testes';
      dados.inicio_testes = dataDoc;
    } else if (a.tipo === 'implementado') {
      dados.titulo = tituloExtraido;
      dados.ideia = ideiasMencionadas;
      dados.conclusao = dataDoc;
    }

    const entries = ESQUEMA[a.tipo].ordem
      .filter((k) => dados[k] !== undefined)
      .map((k) => [k, dados[k]]);
    const fmTexto = serializeFrontmatter(entries, eol);
    fs.writeFileSync(a.caminho, Buffer.from(fmTexto + r.texto, 'utf8'));
    convertidos.push(a.rel);
  }

  return convertidos;
}

function gerarIndexMdLocal(docsRoot, projectName) {
  const hojeBr = (() => {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()}`;
  })();

  const candidatos = [
    ['convencoes.md', 'Regras canônicas, legenda de status e esquema de metadados'],
    ['checklist_master.md', 'Fonte única do status de recursos, ideias e correções'],
    ['especificacao_geral_sistema.md', 'Especificação técnica geral e estado atual do sistema'],
    ['novas_ideias/registro_ideias.md', 'Roadmap consolidado e detalhamento de ideias'],
    ['novas_ideias/arquivo/', 'Histórico particionado de ideias concluídas ou descartadas'],
    ['correcoes/registro_correcoes.md', 'Tabela geral e registro detalhado de correções'],
    ['correcoes/arquivo/', 'Histórico particionado de correções concluídas'],
    ['glossario.md', 'Glossário de termos técnicos e siglas'],
    ['planos/', 'Planos técnicos e arquiteturais ativos'],
    ['historico_harness/', 'Histórico de evolução e auditorias do ambiente de agentes'],
  ];

  const linhasTabela = candidatos
    .filter(([alvo]) => fs.existsSync(path.join(docsRoot, alvo)))
    .map(([alvo, desc]) => `| [${alvo}](${alvo}) | ${desc} |`);

  return [
    `# Índice da Documentação — ${projectName}`,
    '',
    `> **Criado em:** ${hojeBr}`,
    `> **Última atualização:** ${hojeBr}`,
    '> **Versão:** 1.0',
    '',
    '---',
    '',
    'Mapa de consulta rápida dos documentos do projeto (priorize busca por padrão antes de abrir documentos extensos).',
    '',
    '| Documento | Finalidade |',
    '|---|---|',
    ...linhasTabela,
    '',
  ].join('\n');
}

function gerarConvencoesMinima(projectName) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const hojeBr = `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()}`;
  return [
    `# Convenções do Projeto ${projectName}`,
    '',
    `> **Criado em:** ${hojeBr}`,
    `> **Última atualização:** ${hojeBr}`,
    '> **Versão:** 1.0',
    '',
    '---',
    '',
    '## 1. Formato de Datas e Nomenclatura',
    '',
    '- Dentro de documentos: `dd-mm-aaaa`.',
    '- Em nomes de arquivos e propriedades de metadados de recursos: `aaaa-mm-dd`.',
    '- Diretórios e arquivos de documentação utilizam `snake_case`.',
    '',
    '## 2. Estrutura de Diretórios',
    '',
    '- Raiz documental reservada aos documentos mestres (`convencoes.md`, `glossario.md`, `checklist_master.md`, `especificacao_geral_sistema.md` e `INDEX.md`).',
    '- Planos ativos residem em `planos/` e migram para `historico_harness/` após conclusão.',
    '',
  ].join('\n');
}

function inicializarDocsEnterpriseGreenfield(docsRoot, projectName) {
  fs.mkdirSync(path.join(docsRoot, 'novas_ideias'), { recursive: true });
  fs.mkdirSync(path.join(docsRoot, 'novos_recursos'), { recursive: true });
  fs.mkdirSync(path.join(docsRoot, 'recursos_implementados'), { recursive: true });
  fs.mkdirSync(path.join(docsRoot, 'correcoes'), { recursive: true });
  fs.mkdirSync(path.join(docsRoot, 'planos'), { recursive: true });
  fs.mkdirSync(path.join(docsRoot, 'historico_harness'), { recursive: true });
  fs.writeFileSync(path.join(docsRoot, 'planos', '.gitkeep'), '', 'utf8');
  fs.writeFileSync(path.join(docsRoot, 'historico_harness', '.gitkeep'), '', 'utf8');

  const writeIfMissing = (rel, content) => {
    const abs = path.join(docsRoot, rel);
    if (!fs.existsSync(abs)) fs.writeFileSync(abs, content, 'utf8');
  };

  writeIfMissing('convencoes.md', gerarConvencoesMinima(projectName));
  writeIfMissing('glossario.md', [
    `# Glossário — ${projectName}`,
    '',
    '## Índice Alfabético',
    '',
    '| Sigla / Termo | Descrição | Aplicação no Projeto |',
    '|---|---|---|',
    '',
    '## Siglas Dispensadas',
    '',
    '| Categoria | Siglas |',
    '|---|---|',
    '| Identificadores | `IDEIA`, `REC`, `BUG`, `RF`, `CT` |',
    '',
  ].join('\n'));
  writeIfMissing('checklist_master.md', [
    `# Checklist Master — ${projectName}`,
    '',
    '## Recursos — Em Desenvolvimento',
    '',
    '| # | Recurso | Status | Esforço Agente | Criado em | Concluído em | Observações |',
    '|---|---|---|:---:|---|---|---|',
    '',
    '## Recursos — Implementados',
    '',
    '| # | Recurso | Status | Esforço Agente | Criado em | Concluído em | Observações |',
    '|---|---|---|:---:|---|---|---|',
    '',
    '## Correções e Melhorias (Bugs)',
    '',
    '| # | Bug | Status | Descrição |',
    '|---|---|---|---|',
    '',
  ].join('\n'));
  writeIfMissing('especificacao_geral_sistema.md', [
    `# Especificação Geral do Sistema — ${projectName}`,
    '',
    '## 6. Matriz de Rastreabilidade de Requisitos Funcionais',
    '',
    '| ID | Requisito | Prioridade | Status | Módulo |',
    '|---|---|---|---|---|',
    '',
    '## 8. Recursos do Sistema',
    '',
    '### 8.1 Recursos Implementados',
    '',
    '| Recurso | Descrição | Concluído em | Documentação |',
    '|---|---|---|---|',
    '',
    '### 8.2 Recursos em Desenvolvimento',
    '',
    '| Recurso | Descrição | Status |',
    '|---|---|---|',
    '',
  ].join('\n'));
  writeIfMissing('novas_ideias/registro_ideias.md', [
    `# Registro de Ideias — ${projectName}`,
    '',
    '| ID | Título | Status | Prioridade | Complexidade | Esforço | Branch Planejada | Observações |',
    '|---|---|---|---|---|---|---|---|',
    '',
    '## Registro Detalhado de Ideias',
    '',
  ].join('\n'));
  writeIfMissing('correcoes/registro_correcoes.md', [
    `# Registro de Correções — ${projectName}`,
    '',
    '| ID | Título | Status | Severidade | Data |',
    '|---|---|---|---|---|',
    '',
  ].join('\n'));
  writeIfMissing('INDEX.md', gerarIndexMdLocal(docsRoot, projectName));
}

/**
 * Passo 3B — Smart Merge não-destrutivo de `project_docs/` existente.
 */
export function executarSmartMergeDocs(targetRoot, diag) {
  const root = path.resolve(targetRoot);
  const docsDirRel = diag?.projeto?.docsDir || 'project_docs';
  const docsAbs = path.join(root, docsDirRel);
  const projectName = diag?.projeto?.projectName || path.basename(root);

  if (!fs.existsSync(docsAbs)) {
    if (diag?.projeto?.profile === 'enterprise') {
      inicializarDocsEnterpriseGreenfield(docsAbs, projectName);
      return {
        docsPresenteAntes: false,
        inicializadoGreenfield: true,
        migracoesEstruturais: ['estrutura_enterprise_inicializada'],
      };
    }
    return { docsPresenteAntes: false, inicializadoGreenfield: false, migracoesEstruturais: [] };
  }

  const antes = inspecionarProjectDocs(docsAbs);
  const migracoesEstruturais = [];

  for (const pasta of ['planos', 'historico_harness']) {
    const dir = path.join(docsAbs, pasta);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, '.gitkeep'), '', 'utf8');
      migracoesEstruturais.push(`diretorio_criado:${pasta}/`);
    }
  }

  const convPath = path.join(docsAbs, 'convencoes.md');
  if (!fs.existsSync(convPath)) {
    fs.writeFileSync(convPath, gerarConvencoesMinima(projectName), 'utf8');
    migracoesEstruturais.push('arquivo_estrutural_criado:convencoes.md');
  }

  // 1. Conversão não-destrutiva de metadados em citação (v1) para frontmatter YAML (v2)
  if (antes.schema.semFrontmatterV1.length > 0 && fs.existsSync(path.join(docsAbs, 'checklist_master.md'))) {
    const rFm = spawnSync(
      process.execPath,
      [path.join(SCRIPTS_SOURCE_DIR, 'frontmatter_recursos.mjs'), '--write', '--root', docsAbs, '--confirmar-repo'],
      { cwd: root, encoding: 'utf8' },
    );
    if (rFm.status === 0) {
      migracoesEstruturais.push('frontmatter_recursos_v1_para_v2');
    }
  }

  // 2. Fallback determinístico para arquivos v1 remanescentes sem citação completa
  const sintetizados = sintetizarFrontmatterFaltante(docsAbs);
  if (sintetizados.length > 0) {
    migracoesEstruturais.push(`frontmatter_sintetizado:${sintetizados.length}`);
  }

  // 3. Injeção de `titulo` e derivação de `status` a partir do checklist_master.md
  if (fs.existsSync(path.join(docsAbs, 'checklist_master.md'))) {
    const rTit = spawnSync(
      process.execPath,
      [path.join(SCRIPTS_SOURCE_DIR, 'migrar_titulo_frontmatter.mjs'), '--write', '--root', docsAbs],
      { cwd: root, encoding: 'utf8' },
    );
    if (rTit.status === 0) migracoesEstruturais.push('migrar_titulo_frontmatter');

    const rSt = spawnSync(
      process.execPath,
      [path.join(SCRIPTS_SOURCE_DIR, 'sync_status.mjs'), '--root', docsAbs],
      { cwd: root, encoding: 'utf8' },
    );
    if (rSt.status === 0) migracoesEstruturais.push('sync_status');
  }

  // 4. Sincronização de faixas particionadas quando já adotadas
  if (fs.existsSync(path.join(docsAbs, 'novas_ideias', 'arquivo'))) {
    spawnSync(process.execPath, [path.join(SCRIPTS_SOURCE_DIR, 'sync_ideias.mjs'), '--write', '--root', docsAbs], { cwd: root, encoding: 'utf8' });
    migracoesEstruturais.push('sync_ideias');
  }
  if (fs.existsSync(path.join(docsAbs, 'correcoes', 'arquivo'))) {
    spawnSync(process.execPath, [path.join(SCRIPTS_SOURCE_DIR, 'sync_correcoes.mjs'), '--write', '--root', docsAbs], { cwd: root, encoding: 'utf8' });
    migracoesEstruturais.push('sync_correcoes');
  }

  // 5. Geração de INDEX.md local (apenas se ausente, preservando INDEX.md existente)
  const indexPath = path.join(docsAbs, 'INDEX.md');
  if (!fs.existsSync(indexPath)) {
    fs.writeFileSync(indexPath, gerarIndexMdLocal(docsAbs, projectName), 'utf8');
    migracoesEstruturais.push('arquivo_estrutural_criado:INDEX.md');
  }

  const depois = inspecionarProjectDocs(docsAbs);
  const perdaDetectada =
    depois.contagemNegocio.ideias.length < antes.contagemNegocio.ideias.length ||
    depois.contagemNegocio.recsChecklist.length < antes.contagemNegocio.recsChecklist.length ||
    depois.contagemNegocio.bugs.length < antes.contagemNegocio.bugs.length ||
    depois.contagemNegocio.rfs.length < antes.contagemNegocio.rfs.length ||
    depois.contagemNegocio.termosGlossario < antes.contagemNegocio.termosGlossario;

  if (perdaDetectada) {
    throw new Error('Smart Merge abortado: detectada redução inesperada nos registros de negócio de project_docs/.');
  }

  return {
    docsPresenteAntes: true,
    inicializadoGreenfield: false,
    migracoesEstruturais,
    preservados: depois.contagemNegocio,
  };
}

function copiarCaminhoCoreRecursivo(srcRoot, dstRoot, relPattern, { manifest, config, arquivosAtualizados }) {
  const limpo = relPattern.replace(/\/+$/, '');
  const srcAbs = path.join(srcRoot, limpo);
  if (!fs.existsSync(srcAbs)) return;

  const st = fs.statSync(srcAbs);
  if (st.isFile()) {
    const rel = toPosix(limpo);
    if (isCaminhoPreservadoNoUpgrade(rel, { manifest, config }) || !podeSobrescreverNoUpgrade(rel, { manifest, config })) {
      return;
    }
    const dstAbs = path.join(dstRoot, rel);
    const bufNovo = fs.readFileSync(srcAbs);
    const bufAtual = fs.existsSync(dstAbs) ? fs.readFileSync(dstAbs) : null;
    if (!bufAtual || !bufAtual.equals(bufNovo)) {
      fs.mkdirSync(path.dirname(dstAbs), { recursive: true });
      fs.writeFileSync(dstAbs, bufNovo);
      arquivosAtualizados.push(rel);
    }
    return;
  }

  if (st.isDirectory()) {
    for (const rel of listarArquivosRel(srcRoot, limpo)) {
      if (isCaminhoPreservadoNoUpgrade(rel, { manifest, config }) || !podeSobrescreverNoUpgrade(rel, { manifest, config })) {
        continue;
      }
      const dstAbs = path.join(dstRoot, rel);
      const bufNovo = fs.readFileSync(path.join(srcRoot, rel));
      const bufAtual = fs.existsSync(dstAbs) ? fs.readFileSync(dstAbs) : null;
      if (!bufAtual || !bufAtual.equals(bufNovo)) {
        fs.mkdirSync(path.dirname(dstAbs), { recursive: true });
        fs.writeFileSync(dstAbs, bufNovo);
        arquivosAtualizados.push(rel);
      }
    }
  }
}

const SCRIPTS_ENTERPRISE_GOVERNANCA = [
  'scripts/audit_frontmatter.mjs',
  'scripts/audit_links.mjs',
  'scripts/sync_status.mjs',
  'scripts/sync_ideias.mjs',
  'scripts/sync_correcoes.mjs',
  'scripts/sync_trello.mjs',
  'scripts/sync_whats_new.mjs',
  'scripts/conectar_recursos_links.mjs',
  'scripts/conectar_releases_links.mjs',
  'scripts/migrar_titulo_frontmatter.mjs',
  'scripts/frontmatter_recursos.mjs',
  'scripts/proximo_id.mjs',
  'scripts/rec_promover.mjs',
  'scripts/rec_esforco.mjs',
  'scripts/rec_testar.mjs',
  'scripts/rec_concluir.mjs',
  'scripts/release_check.mjs',
  'scripts/lib/recursos.mjs',
  'scripts/lib/recurso_markdown.mjs',
  'scripts/lib/rec_lifecycle.mjs',
  'scripts/lib/audit_recursos.mjs',
  'scripts/lib/audit_glossario.mjs',
  'scripts/lib/audit_correcoes_alerta.mjs',
  'scripts/lib/audit_colisoes.mjs',
  'scripts/lib/audit_links.mjs',
  'scripts/data/equivalencias_ideias.json',
];

export function mesclarScriptsNpmPackageJson(
  targetRoot,
  profile,
  {
    installMode = 'versioned',
    projectStack = 'node-typescript',
    isNodeApp = null,
    withNpmScripts = false,
  } = {},
) {
  if (installMode === 'local') return [];
  const root = path.resolve(targetRoot);
  const pkgPath = path.join(root, 'package.json');
  if (!fs.existsSync(pkgPath)) return [];
  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  } catch {
    return [];
  }

  const appNodeReal = isNodeApp ?? isPackageJsonAplicacaoNode(root, pkg, projectStack);
  if (!withNpmScripts && !(projectStack === 'node-typescript' && appNodeReal)) {
    return [];
  }

  pkg.scripts = pkg.scripts || {};
  const adicionados = [];
  const isMotherRepo = root === path.resolve(SOURCE_REPO_ROOT);
  const scriptDir = isMotherRepo ? 'scripts' : CORE_BIN_DIR;

  const baseScripts = {
    'agt:status': `node ${scriptDir}/agt_status.mjs`,
    'sync:harness': `node ${scriptDir}/sync_harness.mjs --sync`,
    'audit:harness': `node ${scriptDir}/sync_harness.mjs --check`,
    'harness:map': `node ${scriptDir}/harness_map.mjs`,
    'harness:loop': `node ${scriptDir}/harness_loop.mjs`,
    'harness:estrategia': `node ${scriptDir}/harness_estrategia.mjs`,
    'harness:lotes': `node ${scriptDir}/harness_lotes.mjs`,
    'harness:guard': `node ${scriptDir}/blast_radius.mjs`,
    'harness:safepoint': `node ${scriptDir}/safe_point.mjs`,
    'nexus:ralph': `node ${scriptDir}/nexus_ralph.mjs`,
    nexus: `node ${scriptDir}/escritorio/nexus_control.mjs`,
    escritorio: `node ${scriptDir}/escritorio/server.mjs`,
    ...(fs.existsSync(path.join(root, 'tests', 'evals'))
      ? { 'test:evals': 'node --test tests/evals/*.test.mjs' }
      : {}),
  };
  const enterpriseScripts = profile === 'enterprise'
    ? {
      'audit:docs': `node ${scriptDir}/audit_docs.mjs`,
      'audit:frontmatter': `node ${scriptDir}/audit_frontmatter.mjs --check`,
      'audit:links': `node ${scriptDir}/audit_links.mjs --check`,
      'sync:status': `node ${scriptDir}/sync_status.mjs`,
      'sync:ideias': `node ${scriptDir}/sync_ideias.mjs`,
      'sync:correcoes': `node ${scriptDir}/sync_correcoes.mjs`,
      'sync:links-recursos': `node ${scriptDir}/conectar_recursos_links.mjs --write`,
      'sync:links-releases': `node ${scriptDir}/conectar_releases_links.mjs --write`,
      'migrar:titulo': `node ${scriptDir}/migrar_titulo_frontmatter.mjs`,
      'proximo-id': `node ${scriptDir}/proximo_id.mjs`,
      'rec:promover': `node ${scriptDir}/rec_promover.mjs`,
      'rec:esforco': `node ${scriptDir}/rec_esforco.mjs`,
      'rec:testar': `node ${scriptDir}/rec_testar.mjs`,
      'rec:testes': `node ${scriptDir}/rec_testar.mjs`,
      'rec:concluir': `node ${scriptDir}/rec_concluir.mjs`,
      'release:check': `node ${scriptDir}/release_check.mjs`,
      'pre:release': 'npm run release:check',
      'test:frontmatter': `node ${scriptDir}/audit_frontmatter.mjs --check`,
    }
    : {};

  for (const [k, v] of Object.entries({ ...baseScripts, ...enterpriseScripts })) {
    if (!(k in pkg.scripts)) {
      pkg.scripts[k] = v;
      adicionados.push(k);
    }
  }
  if (adicionados.length > 0) {
    fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
  }
  return adicionados;
}

function escreverSeAlterado(dstAbs, bufNovo, relReportado, arquivosAtualizados) {
  const bufAtual = fs.existsSync(dstAbs) ? fs.readFileSync(dstAbs) : null;
  if (!bufAtual || !bufAtual.equals(bufNovo)) {
    fs.mkdirSync(path.dirname(dstAbs), { recursive: true });
    fs.writeFileSync(dstAbs, bufNovo);
    arquivosAtualizados.push(relReportado);
  }
}

/**
 * Instala os executáveis e módulos Core isolados em `.agents/bin/` no projeto-alvo,
 * calculando automaticamente o fechamento transitivo de imports relativos.
 */
function instalarRuntimeCoreEmAgentsBin(srcRoot, dstRoot, { profile, manifest, config, arquivosAtualizados }) {
  const srcScriptsDir = fs.existsSync(path.join(srcRoot, 'scripts'))
    ? path.join(srcRoot, 'scripts')
    : path.join(srcRoot, CORE_BIN_DIR);
  if (!fs.existsSync(srcScriptsDir)) return;

  // 1. Ponto de entrada CLI unificado (.agents/bin/nexus.mjs)
  const candidatosNexusBin = [
    path.join(srcRoot, 'bin', 'nexus.mjs'),
    path.join(srcRoot, CORE_BIN_DIR, 'nexus.mjs'),
  ];
  const srcNexusBin = candidatosNexusBin.find((p) => fs.existsSync(p));
  if (srcNexusBin) {
    const relDst = `${CORE_BIN_DIR}/nexus.mjs`;
    if (!isCaminhoPreservadoNoUpgrade(relDst, { manifest, config }) && podeSobrescreverNoUpgrade(relDst, { manifest, config })) {
      escreverSeAlterado(path.join(dstRoot, relDst), fs.readFileSync(srcNexusBin), relDst, arquivosAtualizados);
    }
  }

  // 2. Coleta sementes declaradas em layers.core.paths (scripts/*) + governança enterprise se aplicável
  const padroesScripts = [
    ...(manifest.layers?.core?.paths || []).filter((p) => p.startsWith('scripts/')),
    ...(profile === 'enterprise' ? SCRIPTS_ENTERPRISE_GOVERNANCA : []),
  ];

  const sementesAbs = [];
  const arquivosEstaticosRel = new Set();

  for (const padrao of padroesScripts) {
    const subRel = padrao.replace(/^scripts\//, '').replace(/\/+$/, '');
    if (!subRel) continue;
    const alvoAbs = path.join(srcScriptsDir, subRel);
    if (!fs.existsSync(alvoAbs)) continue;

    const st = fs.statSync(alvoAbs);
    if (st.isFile()) {
      if (/\.(?:mjs|cjs|js)$/.test(subRel)) sementesAbs.push(alvoAbs);
      else arquivosEstaticosRel.add(toPosix(subRel));
    } else if (st.isDirectory()) {
      for (const arqSubRel of listarArquivosRel(srcScriptsDir, subRel)) {
        const arqAbs = path.join(srcScriptsDir, arqSubRel);
        if (/\.(?:mjs|cjs|js)$/.test(arqSubRel)) sementesAbs.push(arqAbs);
        else arquivosEstaticosRel.add(toPosix(arqSubRel));
      }
    }
  }

  // 3. Fechamento transitivo automático de todos os imports relativos sob scripts/
  const fechamentoAbs = calcularFechamentoImportsRelativos(sementesAbs, {
    limiteDirAbs: srcScriptsDir,
  });

  const todosSubRels = new Set(arquivosEstaticosRel);
  for (const absFile of fechamentoAbs) {
    todosSubRels.add(toPosix(path.relative(srcScriptsDir, absFile)));
  }

  for (const subRel of [...todosSubRels].sort()) {
    const relDst = `${CORE_BIN_DIR}/${subRel}`;
    if (isCaminhoPreservadoNoUpgrade(relDst, { manifest, config }) || !podeSobrescreverNoUpgrade(relDst, { manifest, config })) {
      continue;
    }
    const srcFile = path.join(srcScriptsDir, subRel);
    const dstFile = path.join(dstRoot, relDst);
    escreverSeAlterado(dstFile, fs.readFileSync(srcFile), relDst, arquivosAtualizados);
  }
}

/**
 * Instala ou atualiza a camada Core preservando 100% da camada Project e Runtime,
 * gera/preserva `.agents/nexus.config.json`, `.agents/codebase_map.md` e executa `sync_harness.mjs`.
 */
export function instalarOuAtualizarCamadaCore(targetRoot, {
  deteccao = null,
  incluirRuntimeScripts = null,
  modoUpgrade = false,
  withNpmScripts = false,
  unversioned = false,
  claudeHomeDir = null,
} = {}) {
  const root = path.resolve(targetRoot);
  const info = deteccao || detectarStackEProjeto(root, { unversioned });
  const cfgPath = path.join(root, '.agents', 'nexus.config.json');
  const cfgExistente = carregarNexusConfig(root);
  const effectiveInstallMode = (unversioned || info.installMode === 'local' || cfgExistente.installMode === 'local')
    ? 'local'
    : (info.installMode || cfgExistente.installMode || 'versioned');

  // Camada Project: nunca sobrescreve nexus.config.json em upgrade (exceto se flag --unversioned explícita ativar modo local)
  let configFinal = cfgExistente;
  if (!fs.existsSync(cfgPath) || !modoUpgrade) {
    const baseAdapter = structuredClone(STACK_ADAPTERS_PADRAO[info.projectStack] || STACK_ADAPTERS_PADRAO.generic);
    if (info.projectStack === 'php-laravel' && info.deteccaoStack?.stack === 'php-laravel') {
      baseAdapter.build = info.deteccaoStack.buildDetectado ?? null;
      if (info.deteccaoStack.lintDetectado) {
        baseAdapter.lint = info.deteccaoStack.lintDetectado;
      }
    }

    const codeDirsFinal = Array.isArray(cfgExistente.codeDirs) && cfgExistente.codeDirs.length
      ? cfgExistente.codeDirs
      : info.codeDirs;
    const docsDirFinal = info.docsDir ? (cfgExistente.docsDir || info.docsDir) : cfgExistente.docsDir;
    const uiSourceDirFinal = info.uiSourceDir ? (cfgExistente.uiSourceDir || info.uiSourceDir) : cfgExistente.uiSourceDir;
    const writeScopeCalculado = resolverWriteScope({
      profile: info.profile,
      codeDirs: codeDirsFinal,
      docsDir: docsDirFinal,
      uiSourceDir: uiSourceDirFinal,
    }, info.profile);

    const novoCfg = {
      $schema: 'nexus.config.v1',
      projectName: cfgExistente.projectName || info.projectName,
      projectStack: cfgExistente.projectStack || info.projectStack,
      profile: info.profile,
      installMode: effectiveInstallMode,
      officePort: info.officePort || resolverOfficePortConfig(cfgExistente),
      agentRunner: criarAgentRunnerConfig(info.provider, cfgExistente.agentRunner),
      ralph: cfgExistente.ralph || { maxRetries: 3, contextoFrescoAlvo: '5-25%' },
      ...(docsDirFinal ? { docsDir: docsDirFinal } : {}),
      ...(uiSourceDirFinal ? { uiSourceDir: uiSourceDirFinal } : {}),
      codeDirs: codeDirsFinal,
      ...(info.whatsNewFile ? { whatsNewFile: info.whatsNewFile } : {}),
      integrations: {
        ...(info.profile === 'enterprise' ? { alertaYaml: info.hasAlertaYaml } : {}),
        trello: Boolean(info.trelloEnabled),
        ...(cfgExistente.integrations || {}),
        ...(info.trelloExplicito ? { trello: Boolean(info.trelloEnabled) } : {}),
      },
      stackAdapters: {
        [info.projectStack]: baseAdapter,
        ...(cfgExistente.stackAdapters || {}),
      },
      blastRadius: {
        writeScope: writeScopeCalculado,
        ...(cfgExistente.blastRadius || {}),
      },
      harness: cfgExistente.harness || {
        heal: [
          { name: 'sync:harness', cmd: `node ${CORE_BIN_DIR}/sync_harness.mjs --sync` },
        ],
        verify: [
          { name: 'audit:harness', cmd: `node ${CORE_BIN_DIR}/sync_harness.mjs --check` },
          ...(info.profile === 'enterprise'
            ? [{ name: 'audit:docs', cmd: `node ${CORE_BIN_DIR}/audit_docs.mjs` }]
            : []),
        ],
      },
      ...cfgExistente,
    };
    // Garante que flags explícitas e campos derivados de detecção reflitam a configuração efetiva em adopt/init
    novoCfg.profile = info.profile;
    novoCfg.projectName = info.projectName;
    novoCfg.projectStack = info.projectStack;
    novoCfg.installMode = effectiveInstallMode;
    novoCfg.officePort = info.portExplicito
      ? info.officePort
      : (validarPortaHttp(novoCfg.officePort) || info.officePort);
    novoCfg.agentRunner = criarAgentRunnerConfig(
      info.providerExplicito ? info.provider : (novoCfg.agentRunner?.activeProvider || info.provider),
      novoCfg.agentRunner,
    );
    novoCfg.ralph = novoCfg.ralph || { maxRetries: 3, contextoFrescoAlvo: '5-25%' };
    novoCfg.integrations = {
      ...(info.profile === 'enterprise' ? { alertaYaml: info.hasAlertaYaml } : {}),
      trello: Boolean(info.trelloEnabled),
      ...(novoCfg.integrations || {}),
      ...(info.trelloExplicito ? { trello: Boolean(info.trelloEnabled) } : {}),
    };
    novoCfg.blastRadius = {
      ...(novoCfg.blastRadius || {}),
      writeScope: Array.isArray(novoCfg.blastRadius?.writeScope) && novoCfg.blastRadius.writeScope.length
        ? novoCfg.blastRadius.writeScope
        : writeScopeCalculado,
    };
    if (info.docsDir && !novoCfg.docsDir) novoCfg.docsDir = info.docsDir;
    if (info.uiSourceDir && !novoCfg.uiSourceDir) novoCfg.uiSourceDir = info.uiSourceDir;
    if (!novoCfg.stackAdapters?.[info.projectStack]) {
      novoCfg.stackAdapters = { ...(novoCfg.stackAdapters || {}), [info.projectStack]: baseAdapter };
    }

    fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
    fs.writeFileSync(cfgPath, JSON.stringify(novoCfg, null, 2) + '\n', 'utf8');
    configFinal = novoCfg;
  } else if (unversioned && cfgExistente.installMode !== 'local') {
    configFinal = { ...cfgExistente, installMode: 'local' };
    fs.writeFileSync(cfgPath, JSON.stringify(configFinal, null, 2) + '\n', 'utf8');
  }

  // Garante diretórios e arquivos base da camada Project sem sobrescrever se já existirem
  fs.mkdirSync(path.join(root, '.agents', 'memory'), { recursive: true });
  fs.mkdirSync(path.join(root, '.agents', 'skills-custom'), { recursive: true });
  const pitfallsPath = path.join(root, '.agents', 'memory', 'pitfalls.md');
  if (!fs.existsSync(pitfallsPath)) {
    fs.writeFileSync(
      pitfallsPath,
      '# Pitfalls & Memória Episódica (M3)\n\n- [scope: .agents] Após editar `.agents/`, executar `npm run sync:harness`.\n',
      'utf8',
    );
  }
  if (info.uiSourceDir && effectiveInstallMode !== 'local' && info.profile === 'enterprise') {
    fs.mkdirSync(path.join(root, info.uiSourceDir), { recursive: true });
  }

  const manifest = MANIFESTO_PADRAO;
  const instalarBinIsolado = incluirRuntimeScripts ?? true;
  const caminhosCoreAgents = (manifest.layers.core.paths || []).filter(
    (p) => p.startsWith('.agents/') && p !== `${CORE_BIN_DIR}/` && p !== CORE_BIN_DIR,
  );

  const arquivosAtualizados = [];
  if (path.resolve(root) !== path.resolve(SOURCE_REPO_ROOT)) {
    for (const padrao of caminhosCoreAgents) {
      copiarCaminhoCoreRecursivo(SOURCE_REPO_ROOT, root, padrao, {
        manifest,
        config: configFinal,
        arquivosAtualizados,
      });
    }

    if (instalarBinIsolado) {
      instalarRuntimeCoreEmAgentsBin(SOURCE_REPO_ROOT, root, {
        profile: info.profile,
        manifest,
        config: configFinal,
        arquivosAtualizados,
      });
    }

    // Em projetos-alvo sem scripts/agt_ia_hook.mjs, ajusta hooks.json (CWD .agents/) para apontar para ./bin/agt_ia_hook.mjs
    const hooksTargetAbs = path.join(root, '.agents', 'hooks.json');
    if (
      fs.existsSync(hooksTargetAbs) &&
      fs.existsSync(path.join(root, CORE_BIN_DIR, 'agt_ia_hook.mjs')) &&
      !fs.existsSync(path.join(root, 'scripts', 'agt_ia_hook.mjs'))
    ) {
      const hooksTxt = fs.readFileSync(hooksTargetAbs, 'utf8');
      const hooksAjustado = hooksTxt.replace(/(^|\s|"|')\.\.\/scripts\//g, '$1./bin/');
      if (hooksAjustado !== hooksTxt) {
        fs.writeFileSync(hooksTargetAbs, hooksAjustado, 'utf8');
      }
    }
  }

  const scriptsNpmAdicionados = mesclarScriptsNpmPackageJson(root, info.profile, {
    installMode: effectiveInstallMode,
    projectStack: info.projectStack,
    isNodeApp: info.isNodeApp,
    withNpmScripts,
  });

  // Runtime defaults sem sobrescrever estado/inbox existentes
  const inboxPath = path.join(root, '.agents', 'inbox.json');
  if (!fs.existsSync(inboxPath)) {
    fs.writeFileSync(inboxPath, JSON.stringify({ ultima_atualizacao: new Date().toISOString(), itens: [] }, null, 2) + '\n', 'utf8');
  }
  const estadoPath = path.join(root, '.agents', 'estado.json');
  const estadoExPath = path.join(SOURCE_REPO_ROOT, '.agents', 'estado.example.json');
  if (!fs.existsSync(estadoPath) && fs.existsSync(estadoExPath)) {
    fs.copyFileSync(estadoExPath, estadoPath);
  }

  // Gera/atualiza .agents/codebase_map.md
  const mapaConteudo = gerarMapa(root);
  fs.writeFileSync(path.join(root, '.agents', 'codebase_map.md'), mapaConteudo, 'utf8');

  // Sincroniza saídas multiplataforma (CLAUDE.md, AGENTS.md, .cursor/rules/, .claude/skills/)
  const syncResult = runSyncHarness({ write: true, rootDir: root, profile: info.profile });

  // Modo não-versionado: grava exclusões idempotentes em .git/info/exclude sem tocar em .gitignore
  const gitExclude = effectiveInstallMode === 'local'
    ? atualizarGitExclude(root)
    : null;

  const colisoesGlobais = detectarColisoesSkillsGlobais(root, {
    config: configFinal,
    perfil: info.profile,
    stack: info.projectStack,
    claudeHomeDir,
  });

  return {
    installMode: effectiveInstallMode,
    arquivosCoreAtualizados: arquivosAtualizados,
    scriptsNpmAdicionados,
    codebaseMapChars: mapaConteudo.length,
    syncResult,
    gitExclude,
    colisoesGlobais,
  };
}

/**
 * Passo 4 — Validação pós-migração automática (`test:evals` e `audit_docs`).
 */
export function validarPosMigracao(targetRoot, { profileOverride = null } = {}) {
  const root = path.resolve(targetRoot);
  const isMotherRepo = root === path.resolve(SOURCE_REPO_ROOT);
  const listaEvals = isMotherRepo
    ? [...EVALS_PORTAVEIS_ARQUIVOS, ...EVALS_EXCLUSIVOS_REPO_MAE_ARQUIVOS]
    : EVALS_PORTAVEIS_ARQUIVOS;
  const evalFiles = [...new Set(listaEvals)]
    .filter((rel) => rel.endsWith('.test.mjs'))
    .map((rel) => path.join(SOURCE_REPO_ROOT, rel))
    .filter((abs) => fs.existsSync(abs));

  const envEvals = {
    ...process.env,
    NEXUS_EVAL_ROOT: root,
    ...(profileOverride ? { NEXUS_PROFILE_OVERRIDE: profileOverride } : {}),
  };

  const rEvals = spawnSync(process.execPath, ['--test', ...evalFiles], {
    cwd: SOURCE_REPO_ROOT,
    env: envEvals,
    encoding: 'utf8',
  });

  const auditRes = executarAuditoriaDocs({
    repoRoot: root,
    profileOverride,
  });

  const evalsOk = rEvals.status === 0;
  const auditOk = auditRes.totalErros === 0;

  return {
    ok: evalsOk && auditOk,
    evals: {
      ok: evalsOk,
      status: rEvals.status ?? 1,
      saida: (rEvals.stdout + '\n' + rEvals.stderr).trim().slice(-1500),
    },
    auditDocs: {
      ok: auditOk,
      perfil: auditRes.perfil.nome,
      verificacoesExecutadas: auditRes.resultados.length,
      totalErros: auditRes.totalErros,
      totalAlertas: auditRes.totalAlertas,
      erros: auditRes.comInconsistencias.flatMap((c) => c.erros),
    },
  };
}

/**
 * Fluxo completo `adopt` / `init --migrate` em 4 passos.
 */
export function executarAdopt(targetRoot, opcoes = {}) {
  const root = path.resolve(targetRoot);
  const dryRun = Boolean(opcoes.dryRun);

  // Passo 1: Scanner Dry-Run de diagnóstico (zero escrita)
  const diagnostico = diagnosticarProjetoBrownfield(root, opcoes);
  const relatorio = formatarRelatorioDiagnostico(diagnostico, { modoDryRun: dryRun });

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      comando: 'adopt',
      diagnostico,
      relatorio,
      backup: null,
      regrasExtraidas: null,
      smartMerge: null,
      core: null,
      validacao: null,
    };
  }

  // Passo 2: Backup/Safe-Point obrigatório antes de qualquer escrita
  const backup = criarBackupMigracao(root, diagnostico);

  // Passo 3: Extração de regras locais + Smart Merge de project_docs/ + instalação Core + sync_harness
  const isUnversioned = diagnostico.projeto.installMode === 'local' || Boolean(opcoes.unversioned);
  const regrasExtraidas = extrairRegrasLocais(root, diagnostico, { preservarArquivosOrigem: isUnversioned });
  const smartMerge = isUnversioned
    ? { docsPresenteAntes: Boolean(diagnostico.docs.existe), inicializadoGreenfield: false, migracoesEstruturais: [] }
    : executarSmartMergeDocs(root, diagnostico);
  const core = instalarOuAtualizarCamadaCore(root, {
    deteccao: diagnostico.projeto,
    modoUpgrade: false,
    withNpmScripts: Boolean(opcoes.withNpmScripts),
    unversioned: isUnversioned,
    claudeHomeDir: opcoes.claudeHomeDir || null,
  });

  // Passo 4: Validação pós-migração (test:evals e audit_docs)
  const validacao = opcoes.skipValidation
    ? { ok: true, skipped: true }
    : validarPosMigracao(root, { profileOverride: opcoes.profile || null });

  return {
    ok: Boolean(validacao.ok),
    dryRun: false,
    comando: 'adopt',
    diagnostico,
    relatorio,
    backup,
    regrasExtraidas,
    smartMerge,
    core,
    validacao,
  };
}

/**
 * Comando `init` (greenfield por padrão; delega ao reconciliador brownfield quando `--migrate`).
 */
export function executarInit(targetRoot, opcoes = {}) {
  if (opcoes.migrate) {
    const res = executarAdopt(targetRoot, opcoes);
    return { ...res, comando: 'init --migrate' };
  }

  const root = path.resolve(targetRoot);
  const diagnostico = diagnosticarProjetoBrownfield(root, opcoes);

  if (
    !opcoes.force &&
    (diagnostico.docs.existe || diagnostico.regras.fontesLocais.length > 0 || fs.existsSync(path.join(root, '.agents', 'nexus.config.json')))
  ) {
    throw new Error(
      'Artefatos pré-existentes detectados no repositório alvo. Use `nexus adopt` ou `nexus init --migrate` para adoção não-destrutiva (ou `--force`).',
    );
  }

  if (opcoes.dryRun) {
    return {
      ok: true,
      dryRun: true,
      comando: 'init',
      diagnostico,
      relatorio: formatarRelatorioDiagnostico(diagnostico, { modoDryRun: true }),
    };
  }

  fs.mkdirSync(root, { recursive: true });
  const isUnversioned = diagnostico.projeto.installMode === 'local' || Boolean(opcoes.unversioned);
  if (diagnostico.projeto.profile === 'enterprise' && diagnostico.projeto.docsDir && !isUnversioned) {
    inicializarDocsEnterpriseGreenfield(path.join(root, diagnostico.projeto.docsDir), diagnostico.projeto.projectName);
  }
  const core = instalarOuAtualizarCamadaCore(root, {
    deteccao: diagnostico.projeto,
    modoUpgrade: false,
    withNpmScripts: Boolean(opcoes.withNpmScripts),
    unversioned: isUnversioned,
    claudeHomeDir: opcoes.claudeHomeDir || null,
  });
  const validacao = opcoes.skipValidation
    ? { ok: true, skipped: true }
    : validarPosMigracao(root, { profileOverride: opcoes.profile || null });

  return {
    ok: Boolean(validacao.ok),
    dryRun: false,
    comando: 'init',
    projeto: diagnostico.projeto,
    colisoesGlobais: core.colisoesGlobais,
    core,
    validacao,
  };
}

/**
 * Comando `upgrade` — atualiza exclusivamente a camada Core preservando 100% da camada Project.
 */
export function executarUpgrade(targetRoot, opcoes = {}) {
  const root = path.resolve(targetRoot);
  const cfgPath = path.join(root, '.agents', 'nexus.config.json');
  if (!fs.existsSync(cfgPath)) {
    throw new Error(`Manifesto .agents/nexus.config.json não encontrado em "${root}". Execute \`nexus init\` ou \`nexus adopt\` primeiro.`);
  }

  const deteccao = detectarStackEProjeto(root, opcoes);
  const manifest = carregarManifestoHarness(root);

  if (opcoes.dryRun) {
    return {
      ok: true,
      dryRun: true,
      comando: 'upgrade',
      projeto: deteccao,
      manifestVersion: manifest.version,
    };
  }

  const core = instalarOuAtualizarCamadaCore(root, {
    deteccao,
    modoUpgrade: true,
    withNpmScripts: Boolean(opcoes.withNpmScripts),
    unversioned: Boolean(opcoes.unversioned),
  });
  const validacao = opcoes.skipValidation
    ? { ok: true, skipped: true }
    : validarPosMigracao(root);

  return {
    ok: Boolean(validacao.ok),
    dryRun: false,
    comando: 'upgrade',
    projeto: deteccao,
    core,
    validacao,
  };
}

function obterArquivosVersionadosGit(root) {
  if (!temGitRepo(root)) return new Set();
  try {
    const out = execFileSync('git', ['ls-files', '-z'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    });
    return new Set(out.split('\0').map((s) => toPosix(s.trim())).filter(Boolean));
  } catch {
    return new Set();
  }
}

function removerDiretoriosVaziosAte(dirAbs, stopAbs) {
  let atual = path.resolve(dirAbs);
  const limite = path.resolve(stopAbs);
  while (atual.startsWith(limite) && atual !== limite) {
    if (!fs.existsSync(atual) || !fs.statSync(atual).isDirectory()) break;
    if (fs.readdirSync(atual).length > 0) break;
    fs.rmdirSync(atual);
    atual = path.dirname(atual);
  }
}

/**
 * Comando `uninstall [--keep-memory]` — remove camadas Core, Runtime e Generated,
 * desinstala hooks do harness e limpa o bloco `# BEGIN GRUPPENEXUS` de `.git/info/exclude`,
 * sem tocar em nenhum arquivo versionado do projeto.
 */
export function executarUninstall(targetRoot, opcoes = {}) {
  const root = path.resolve(targetRoot);
  const keepMemory = Boolean(opcoes.keepMemory);
  const dryRun = Boolean(opcoes.dryRun);

  if (root === path.resolve(SOURCE_REPO_ROOT) && !opcoes.allowSourceRepo) {
    throw new Error('Operação recusada: `nexus uninstall` não deve ser executado no repositório-mãe GruppeDesktop.');
  }

  const versionados = obterArquivosVersionadosGit(root);
  const isVersionado = (relPath) => versionados.has(toPosix(relPath));

  const removidos = [];
  const preservadosVersionados = [];

  const removerArquivoSeguro = (relPath, validarConteudo = null) => {
    const rel = toPosix(relPath);
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return;
    if (isVersionado(rel)) {
      preservadosVersionados.push(rel);
      return;
    }
    if (validarConteudo) {
      const txt = fs.readFileSync(abs, 'utf8');
      if (!validarConteudo(txt)) return;
    }
    if (!dryRun) {
      fs.rmSync(abs, { force: true });
      removerDiretoriosVaziosAte(path.dirname(abs), root);
    }
    removidos.push(rel);
  };

  const removerEntradaRecursivaSegura = (relPrefixo, validarArquivo = null) => {
    const limpo = toPosix(relPrefixo).replace(/\/+$/, '');
    const abs = path.join(root, limpo);
    if (!fs.existsSync(abs)) return;
    const st = fs.statSync(abs);
    if (st.isFile()) {
      removerArquivoSeguro(limpo, validarArquivo);
      return;
    }
    if (st.isDirectory()) {
      for (const rel of listarArquivosRel(root, limpo)) {
        removerArquivoSeguro(rel, validarArquivo);
      }
      if (!dryRun && fs.existsSync(abs) && fs.readdirSync(abs).length === 0) {
        fs.rmdirSync(abs);
        removerDiretoriosVaziosAte(path.dirname(abs), root);
      }
    }
  };

  // Encerra servidor do escritório se houver PID ativo deste workspace
  const pidPath = path.join(root, '.agents', 'escritorio.pid');
  if (!dryRun && fs.existsSync(pidPath)) {
    try {
      const pid = parseInt(fs.readFileSync(pidPath, 'utf8').trim(), 10);
      if (Number.isInteger(pid) && pid > 0 && pid !== process.pid) {
        process.kill(pid, 'SIGTERM');
      }
    } catch {
      // Processo já encerrado
    }
  }

  // 1. Camada Generated (apenas artefatos gerados pelo sync_harness.mjs e não versionados)
  removerArquivoSeguro('CLAUDE.md', (txt) => txt.includes(SYNC_MARKER));
  removerArquivoSeguro('AGENTS.md', (txt) => txt.includes(SYNC_MARKER));
  removerEntradaRecursivaSegura('.cursor/rules', (txt) => txt.includes(SYNC_MARKER));
  removerArquivoSeguro('.cursor/hooks.json', (txt) => txt.includes('agt_ia_hook.mjs') || txt.includes('"hooks"'));
  removerEntradaRecursivaSegura('.claude/agents', (txt) => txt.includes(SYNC_MARKER));

  const claudeSkillsDir = path.join(root, '.claude', 'skills');
  if (fs.existsSync(claudeSkillsDir) && fs.statSync(claudeSkillsDir).isDirectory()) {
    for (const ent of fs.readdirSync(claudeSkillsDir, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue;
      const skillMd = path.join(claudeSkillsDir, ent.name, 'SKILL.md');
      if (fs.existsSync(skillMd) && fs.readFileSync(skillMd, 'utf8').includes(SYNC_MARKER)) {
        removerEntradaRecursivaSegura(`.claude/skills/${ent.name}`);
      }
    }
  }

  const claudeSettingsRel = '.claude/settings.json';
  const claudeSettingsAbs = path.join(root, claudeSettingsRel);
  if (fs.existsSync(claudeSettingsAbs) && !isVersionado(claudeSettingsRel)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(claudeSettingsAbs, 'utf8'));
      const restKeys = Object.keys(parsed || {}).filter((k) => k !== 'hooks');
      if (restKeys.length === 0) {
        removerArquivoSeguro(claudeSettingsRel);
      } else if ('hooks' in parsed) {
        if (!dryRun) {
          delete parsed.hooks;
          fs.writeFileSync(claudeSettingsAbs, JSON.stringify(parsed, null, 2) + '\n', 'utf8');
        }
        removidos.push(`${claudeSettingsRel}#hooks`);
      }
    } catch {
      // Preserva arquivo JSON inválido do usuário
    }
  }

  // 2. Camadas Core e Runtime sob `.agents/`
  const manifest = carregarManifestoHarness(root);
  const corePathsAgents = (manifest.layers?.core?.paths || MANIFESTO_PADRAO.layers.core.paths)
    .filter((p) => normalizarCaminhoPadrao(p).startsWith('.agents/'));
  const runtimePathsAgents = (manifest.layers?.runtime?.paths || MANIFESTO_PADRAO.layers.runtime.paths)
    .filter((p) => normalizarCaminhoPadrao(p).startsWith('.agents/'));

  for (const p of [...corePathsAgents, ...runtimePathsAgents, `${CORE_BIN_DIR}/`]) {
    removerEntradaRecursivaSegura(p);
  }

  // Se `tests/evals/` não-versionado do harness existir fora de `.agents/`, remove apenas arquivos com cabeçalho Eval
  removerEntradaRecursivaSegura('tests/evals', (txt) => txt.startsWith('// Eval ') || txt.startsWith('// Helpers compartilhados dos evals'));

  // 3. Metadados gerados pelo init e memória episódica (preserva `.agents/memory/` quando `--keep-memory`)
  removerArquivoSeguro('.agents/codebase_map.md');
  removerArquivoSeguro('.agents/nexus.config.json');
  if (!keepMemory) {
    removerEntradaRecursivaSegura('.agents/memory');
  }

  if (!dryRun) {
    for (const sub of ['.agents/skills-custom', '.agents/rules', '.agents', '.claude/skills', '.claude', '.cursor']) {
      const dirAbs = path.join(root, sub);
      if (fs.existsSync(dirAbs) && fs.statSync(dirAbs).isDirectory() && fs.readdirSync(dirAbs).length === 0) {
        fs.rmdirSync(dirAbs);
      }
    }
  }

  // 4. Desinstalação segura de Git hooks do harness (sem tocar em hooks customizados do projeto)
  const hooksRemovidos = [];
  for (const hookName of ['pre-commit', 'pre-push']) {
    const hookAbs = path.join(root, '.git', 'hooks', hookName);
    if (!fs.existsSync(hookAbs) || !fs.statSync(hookAbs).isFile()) continue;
    const conteudo = fs.readFileSync(hookAbs, 'utf8');
    if (/GruppeDesktop|GruppeNexus|pre_commit_check\.mjs|pre_push_check\.mjs/.test(conteudo)) {
      if (!dryRun) fs.rmSync(hookAbs, { force: true });
      hooksRemovidos.push(`.git/hooks/${hookName}`);
    }
  }

  // 5. Limpeza do bloco `# BEGIN GRUPPENEXUS` em `.git/info/exclude`
  const gitExclude = removerBlocoGitExclude(root, { dryRun });

  return {
    ok: true,
    dryRun,
    comando: 'uninstall',
    root,
    keepMemory,
    removidos,
    hooksRemovidos,
    preservadosVersionados,
    gitExclude,
  };
}

function normalizarCaminhoPadrao(p) {
  return String(p || '').trim().replace(/\\/g, '/').replace(/^\.\//, '');
}
