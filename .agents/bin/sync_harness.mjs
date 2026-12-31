/**
 * sync_harness.mjs — Sincroniza o harness de agentes de IA entre plataformas.
 *
 * Fonte única: `.agents/` (Antigravity) — AGENTS.md, rules/*.md, skills/<nome>/ e hooks.json.
 * Saídas geradas (não editar à mão):
 *   - CLAUDE.md (raiz)                → Claude Code (importa .agents/ via @)
 *   - AGENTS.md (raiz)                → Cursor e demais ferramentas que leem AGENTS.md
 *   - .cursor/rules/*.mdc             → Cursor (regras sempre aplicadas)
 *   - .claude/skills/<nome>/          → Claude Code
 *   - .claude/settings.json           → Claude Code (hooks UserPromptSubmit e Stop)
 *   - .cursor/hooks.json              → Cursor (hooks beforeSubmitPrompt e stop)
 *
 * O Cursor lê `.agents/skills/` diretamente; o Antigravity lê `.agents/` diretamente.
 * Nomes de skill devem ser kebab-case e iguais ao diretório (padrão Agent Skills).
 *
 * Uso:
 *   node scripts/sync_harness.mjs --sync    Gera/atualiza os arquivos derivados
 *   node scripts/sync_harness.mjs --check   Apenas verifica divergências (sai com código 1 se houver)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { parseFrontmatter } from './lib/yaml_subset.mjs';
import {
  carregarNexusConfig,
  resolverConfigProjeto,
  resolverStackAdapter,
  resolverComandosStack,
  resolverWriteScope,
} from './lib/stack_adapters.mjs';
import { resolverPerfil } from './lib/nexus_profiles.mjs';
import {
  carregarManifestoHarness,
  listarSkillsResolvidas,
  listarSubagentesResolvidos,
  listarCrachasResolvidos,
  SKILLS_CUSTOM_DIR,
  AGENTS_PROJECT_REL_PATH,
  SUBAGENTES_CORE_DIR,
  SUBAGENTES_CUSTOM_DIR,
  CRACHAS_CORE_DIR,
  CRACHAS_CUSTOM_DIR,
} from './lib/harness_layers.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin')
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');

const SOURCE = {
  agents: '.agents/AGENTS.md',
  agentsProject: AGENTS_PROJECT_REL_PATH,
  rulesDir: '.agents/rules',
  skillsDir: '.agents/skills',
  skillsCustomDir: SKILLS_CUSTOM_DIR,
  subagentsDir: SUBAGENTES_CORE_DIR,
  subagentsCustomDir: SUBAGENTES_CUSTOM_DIR,
  crachasDir: CRACHAS_CORE_DIR,
  crachasCustomDir: CRACHAS_CUSTOM_DIR,
  hooks: '.agents/hooks.json',
};

const TARGET = {
  claudeMd: 'CLAUDE.md',
  agentsMd: 'AGENTS.md',
  cursorRulesDir: '.cursor/rules',
  claudeSkillsDir: '.claude/skills',
  claudeAgentsDir: '.claude/agents',
  claudeSettings: '.claude/settings.json',
  cursorHooks: '.cursor/hooks.json',
};

const MARKER = 'GERADO por scripts/sync_harness.mjs';

export const HARNESS_CMDS_MAP = {
  status: { npm: 'agt:status', nexus: 'status' },
  sync: { npm: 'sync:harness', nexus: 'sync' },
  check: { npm: 'audit:harness', nexus: 'check' },
  loop: { npm: 'harness:loop', nexus: 'loop' },
  map: { npm: 'harness:map', nexus: 'map' },
  outline: { npm: 'harness:outline', nexus: 'outline' },
  search: { npm: 'harness:search', nexus: 'search' },
  snapshot: { npm: 'harness:snapshot', nexus: 'snapshot' },
  guard: { npm: 'harness:guard', nexus: 'guard' },
  safepoint: { npm: 'harness:safepoint', nexus: 'safepoint' },
  estrategia: { npm: 'harness:estrategia', nexus: 'estrategia' },
  lotes: { npm: 'harness:lotes', nexus: 'lotes' },
  ralph: { npm: 'nexus:ralph', nexus: 'ralph' },
  escritorio: { npm: 'nexus', nexus: 'escritorio' },
  evals: { npm: 'test:evals', nexus: 'evals' },
};

const toPosix = (p) => p.split(path.sep).join('/');
const abs = (rel, rootDir = ROOT_DIR) => path.join(rootDir, rel);
const normalize = (text) => text.replace(/\r\n/g, '\n');
const readSource = (rel, rootDir = ROOT_DIR) => normalize(fs.readFileSync(abs(rel, rootDir), 'utf-8'));

function lerScriptsPackageJson(rootDir) {
  const pkgPath = abs('package.json', rootDir);
  if (!fs.existsSync(pkgPath)) return null;
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    return pkg && typeof pkg.scripts === 'object' && pkg.scripts ? pkg.scripts : null;
  } catch {
    return null;
  }
}

export function construirContextoMarcadores(
  rootDir = ROOT_DIR,
  { config = null, perfil = null, projeto = null, adapter = null } = {},
) {
  const cfg = config || carregarNexusConfig(rootDir);
  const p = perfil || resolverPerfil(cfg);
  const proj = projeto || resolverConfigProjeto(cfg, p.nome);
  let ad = adapter;
  if (!ad) {
    try {
      ad = resolverStackAdapter(cfg);
    } catch {
      ad = { stack: proj.projectStack || 'node-typescript', lint: null, test: null, build: null };
    }
  }

  const pkgScripts = lerScriptsPackageJson(rootDir);
  const isLocal = cfg?.installMode === 'local';
  const cliEntrypoint = fs.existsSync(abs('.agents/bin/nexus.mjs', rootDir))
    ? '.agents/bin/nexus.mjs'
    : (fs.existsSync(abs('bin/nexus.mjs', rootDir)) ? 'bin/nexus.mjs' : '.agents/bin/nexus.mjs');

  const comandos = resolverComandosStack(ad);
  const cmdMap = {};
  for (const [key, spec] of Object.entries(HARNESS_CMDS_MAP)) {
    const usarNpm = !isLocal && Boolean(pkgScripts) && Object.prototype.hasOwnProperty.call(pkgScripts, spec.npm);
    cmdMap[key] = usarNpm ? `npm run ${spec.npm}` : `node ${cliEntrypoint} ${spec.nexus}`;
  }
  cmdMap.lint = comandos?.lint || '(não configurado)';
  cmdMap.test = comandos?.test || '(não configurado)';
  cmdMap.build = comandos?.build || '(não configurado)';

  const metaMap = {
    projectName: proj.projectName || (p.nome === 'lite' ? 'Projeto' : 'GruppeDesktop'),
    docsDir: proj.docsDir || (p.nome === 'lite' ? 'docs' : 'project_docs'),
    'stack.nome': ad?.stack || proj.projectStack || 'node-typescript',
    codeDirs: Array.isArray(proj.codeDirs) && proj.codeDirs.length ? proj.codeDirs.join(', ') : 'src',
    uiDir: proj.uiSourceDir || '(não configurado)',
    'lifecycle.docsDir': proj.lifecycle?.docsDir || 'docs/features',
    'lifecycle.identificacao': proj.lifecycle?.identificacao || 'rec',
  };

  return {
    cmdMap,
    metaMap,
    cliEntrypoint,
    isLocal,
    config: cfg,
    perfil: p,
    projeto: proj,
    adapter: ad,
    comandos,
    writeScope: resolverWriteScope(cfg, p.nome),
  };
}

export function resolverMarcadores(texto, ctx) {
  if (typeof texto !== 'string' || !texto.includes('{{')) return texto;
  return texto
    .replace(/\{\{cmd:([a-z0-9_.-]+)\}\}/g, (match, key) => (
      Object.prototype.hasOwnProperty.call(ctx.cmdMap, key) ? ctx.cmdMap[key] : match
    ))
    .replace(/\{\{(projectName|docsDir|stack\.nome|codeDirs|uiDir|lifecycle\.docsDir|lifecycle\.identificacao)\}\}/g, (match, key) => (
      Object.prototype.hasOwnProperty.call(ctx.metaMap, key) ? ctx.metaMap[key] : match
    ));
}

function resolverChaveCondicional(chaveBruta, ctx = {}) {
  const chave = String(chaveBruta || '').trim();
  if (chave === 'profile') return ctx?.perfil?.nome || 'enterprise';
  if (chave === 'stack') {
    return String(ctx?.metaMap?.['stack.nome'] || ctx?.adapter?.stack || ctx?.projeto?.projectStack || 'node-typescript')
      .trim()
      .toLowerCase();
  }
  if (chave === 'installMode') return ctx?.isLocal ? 'local' : 'versioned';
  if (chave === 'lifecycle.identificacao') return ctx?.projeto?.lifecycle?.identificacao || 'rec';
  if (chave === 'lifecycle.docsDir') return ctx?.projeto?.lifecycle?.docsDir || 'docs/features';
  if (chave.startsWith('integrations.')) {
    const flag = chave.slice('integrations.'.length);
    if (!flag) return false;
    const raw = ctx?.config?.integrations?.[flag] ?? ctx?.config?.plugins?.[flag];
    if (typeof raw === 'boolean') return raw;
    if (raw !== undefined) return Boolean(raw);
    if (flag === 'trello' || flag === 'alertaYaml') {
      return (ctx?.perfil?.nome || 'enterprise') === 'enterprise';
    }
    return false;
  }
  return undefined;
}

function avaliarTermoCondicional(termoBruto, ctx = {}) {
  const termo = String(termoBruto || '').trim();
  if (!termo) {
    throw new Error('Expressão condicional vazia em <!-- @if -->.');
  }
  if (termo.startsWith('!')) {
    return !avaliarTermoCondicional(termo.slice(1), ctx);
  }
  const mNeq = termo.match(/^([a-z0-9_.-]+)\s*!=\s*(.+)$/i);
  if (mNeq) {
    const esperado = mNeq[2].trim().replace(/^['"]|['"]$/g, '');
    return String(resolverChaveCondicional(mNeq[1], ctx) ?? '') !== esperado;
  }
  const mEq = termo.match(/^([a-z0-9_.-]+)\s*=\s*(.+)$/i);
  if (mEq) {
    const esperado = mEq[2].trim().replace(/^['"]|['"]$/g, '');
    return String(resolverChaveCondicional(mEq[1], ctx) ?? '') === esperado;
  }
  return Boolean(resolverChaveCondicional(termo, ctx));
}

/**
 * Avalia expressões condicionais de `<!-- @if <expr> -->` com suporte a `&&`, `||`, `!`, `=` e `!=`.
 */
export function avaliarCondicao(expressao, ctx = {}) {
  const expr = String(expressao || '').trim();
  if (!expr) {
    throw new Error('Expressão condicional vazia em <!-- @if -->.');
  }
  const ramosOu = expr.split('||').map((p) => p.trim());
  return ramosOu.some((ramo) => {
    if (!ramo) throw new Error(`Expressão condicional inválida: "${expr}".`);
    const termosE = ramo.split('&&').map((t) => t.trim());
    return termosE.every((termo) => avaliarTermoCondicional(termo, ctx));
  });
}

function diretivaDentroDeCrasesInline(texto, matchStart, matchEnd) {
  const lineStart = texto.lastIndexOf('\n', matchStart - 1) + 1;
  const nlIdx = texto.indexOf('\n', matchEnd);
  const lineEnd = nlIdx === -1 ? texto.length : nlIdx;
  const antesNaLinha = texto.slice(lineStart, matchStart);
  const depoisNaLinha = texto.slice(matchEnd, lineEnd);
  const crasesAntes = (antesNaLinha.match(/`/g) || []).length;
  return crasesAntes % 2 === 1 && depoisNaLinha.includes('`');
}

function calcularSpanDiretiva(texto, matchStart, matchEnd) {
  const lineStart = texto.lastIndexOf('\n', matchStart - 1) + 1;
  const nlIdx = texto.indexOf('\n', matchEnd);
  const lineEnd = nlIdx === -1 ? texto.length : nlIdx;
  const antesNaLinha = texto.slice(lineStart, matchStart);
  const depoisNaLinha = texto.slice(matchEnd, lineEnd);
  if (/^[ \t]*$/.test(antesNaLinha) && /^[ \t]*$/.test(depoisNaLinha)) {
    return {
      start: lineStart,
      end: nlIdx === -1 ? texto.length : nlIdx + 1,
    };
  }
  return { start: matchStart, end: matchEnd };
}

const RE_DIRETIVA_CONDICIONAL = /<!--\s*@(if\b[^>]*?|else|endif)\s*-->/g;

/**
 * Processa blocos `<!-- @if ... -->`, `<!-- @else -->` e `<!-- @endif -->` (inclusive aninhados).
 */
export function processarBlocosCondicionais(texto, ctx = {}, sourceRel = '') {
  if (typeof texto !== 'string' || !texto.includes('@')) return texto;
  const origemLabel = sourceRel ? `${sourceRel}: ` : '';
  const pilha = [];
  let out = '';
  let cursor = 0;
  let houveDiretiva = false;

  const ativoAtual = () => pilha.length === 0 || pilha[pilha.length - 1].active;
  RE_DIRETIVA_CONDICIONAL.lastIndex = 0;

  let m;
  while ((m = RE_DIRETIVA_CONDICIONAL.exec(texto)) !== null) {
    const matchStart = m.index;
    const matchEnd = matchStart + m[0].length;
    if (diretivaDentroDeCrasesInline(texto, matchStart, matchEnd)) {
      continue;
    }

    houveDiretiva = true;
    const span = calcularSpanDiretiva(texto, matchStart, matchEnd);
    if (span.start > cursor && ativoAtual()) {
      out += texto.slice(cursor, span.start);
    }
    cursor = span.end;

    const diretiva = m[1].trim();
    if (/^if\b/i.test(diretiva)) {
      const expr = diretiva.replace(/^if\b/i, '').trim();
      if (!expr) {
        throw new Error(`${origemLabel}diretiva <!-- @if --> sem expressão condicional.`);
      }
      const parentActive = ativoAtual();
      const cond = parentActive ? Boolean(avaliarCondicao(expr, ctx)) : false;
      pilha.push({
        expr,
        condMet: cond,
        parentActive,
        inElse: false,
        active: parentActive && cond,
      });
    } else if (/^else$/i.test(diretiva)) {
      if (pilha.length === 0) {
        throw new Error(`${origemLabel}diretiva <!-- @else --> sem <!-- @if --> correspondente.`);
      }
      const topo = pilha[pilha.length - 1];
      if (topo.inElse) {
        throw new Error(`${origemLabel}diretiva <!-- @else --> duplicada no bloco <!-- @if ${topo.expr} -->.`);
      }
      topo.inElse = true;
      topo.active = topo.parentActive && !topo.condMet;
    } else if (/^endif$/i.test(diretiva)) {
      if (pilha.length === 0) {
        throw new Error(`${origemLabel}diretiva <!-- @endif --> sem <!-- @if --> correspondente.`);
      }
      pilha.pop();
    }
  }

  if (pilha.length > 0) {
    const aberto = pilha[pilha.length - 1];
    throw new Error(`${origemLabel}bloco <!-- @if ${aberto.expr} --> não fechado com <!-- @endif -->.`);
  }

  if (!houveDiretiva) return texto;
  if (cursor < texto.length && ativoAtual()) {
    out += texto.slice(cursor);
  }
  return out.replace(/\n{3,}/g, '\n\n');
}

export function encontrarDiretivasCondicionaisNaoResolvidas(texto) {
  if (typeof texto !== 'string' || !texto.includes('@')) return [];
  const encontradas = [];
  RE_DIRETIVA_CONDICIONAL.lastIndex = 0;
  let m;
  while ((m = RE_DIRETIVA_CONDICIONAL.exec(texto)) !== null) {
    if (!diretivaDentroDeCrasesInline(texto, m.index, m.index + m[0].length)) {
      encontradas.push(m[0]);
    }
  }
  return [...new Set(encontradas)];
}

export function compilarConteudo(texto, ctx, sourceRel = '') {
  const processado = ctx ? processarBlocosCondicionais(texto, ctx, sourceRel) : texto;
  return ctx ? resolverMarcadores(processado, ctx) : processado;
}

/**
 * Gera bloco compacto "Contexto da Stack Ativa" derivado de `.agents/nexus.config.json`.
 */
export function buildStackContextBlock(ctx) {
  if (!ctx) return '';
  const stack = ctx.metaMap?.['stack.nome'] || ctx.adapter?.stack || 'node-typescript';
  const perfilNome = ctx.perfil?.nome || 'enterprise';
  const lintCmd = ctx.cmdMap?.lint || '(não configurado)';
  const testCmd = ctx.cmdMap?.test || '(não configurado)';
  const buildCmd = ctx.cmdMap?.build || '(não configurado)';
  const resolverComandoHarness = (chave, padraoNpm, subcomandoNexus) => {
    const valor = ctx.cmdMap?.[chave];
    if (typeof valor === 'string' && valor.trim() && !/\{\{[^{}\r\n]+\}\}/.test(valor)) {
      return valor.trim();
    }
    if (ctx.isLocal) {
      const entry = ctx.cliEntrypoint || '.agents/bin/nexus.mjs';
      return `node ${entry} ${subcomandoNexus}`;
    }
    return padraoNpm;
  };
  const statusCmd = resolverComandoHarness('status', 'npm run agt:status', 'status');
  const escritorioCmd = resolverComandoHarness('escritorio', 'npm run nexus', 'escritorio');
  const syncCmd = resolverComandoHarness('sync', 'npm run sync:harness', 'sync');
  const checkCmd = resolverComandoHarness('check', 'npm run audit:harness', 'check');
  const codeDirs = ctx.metaMap?.codeDirs || 'src';
  const uiDir = ctx.projeto?.uiSourceDir;
  const writeScope = Array.isArray(ctx.writeScope) && ctx.writeScope.length
    ? ctx.writeScope.map((s) => `\`${s}\``).join(', ')
    : '`src/`, `.agents/`';

  const linhas = [
    '## Contexto da Stack Ativa',
    `- **Stack:** \`${stack}\` | **Perfil:** \`${perfilNome}\``,
    `- **Comandos:** \`lint\`: \`${lintCmd}\` | \`test\`: \`${testCmd}\` | \`build\`: \`${buildCmd}\``,
    `- **Harness (escritório/sync):** \`status\`: \`${statusCmd}\` | \`escritorio\`: \`${escritorioCmd}\` | \`sync\`: \`${syncCmd}\` | \`check\`: \`${checkCmd}\``,
  ];
  if (ctx.comandos?.prefixo) {
    const hostCmds = Array.isArray(ctx.comandos.runner?.hostCommands) && ctx.comandos.runner.hostCommands.length
      ? ` (host: ${ctx.comandos.runner.hostCommands.join(', ')})`
      : '';
    linhas.push(`- **Runner:** \`${ctx.comandos.prefixo}\`${hostCmds}`);
  }
  linhas.push(
    `- **Diretórios de código:** \`${codeDirs}\`${uiDir ? ` | **UI:** \`${uiDir}\`` : ''}`,
    `- **Escopo de escrita (\`writeScope\`):** ${writeScope}`,
  );
  return linhas.join('\n');
}

export function encontrarMarcadoresNaoResolvidos(texto) {
  if (typeof texto !== 'string' || !texto.includes('{{')) return [];
  const matches = texto.match(/\{\{[^{}\r\n]+\}\}/g);
  return matches ? [...new Set(matches)] : [];
}

function header(sourceRel, ctx = null) {
  const bruto = `<!-- ${MARKER} a partir de ${sourceRel} — NÃO EDITAR. Edite a fonte e execute: {{cmd:sync}} -->`;
  return ctx ? resolverMarcadores(bruto, ctx) : bruto.replace('{{cmd:sync}}', 'npm run sync:harness');
}

/** Separa frontmatter YAML (entre `---`) do corpo. */
function splitFrontmatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!match) return { frontmatter: null, body: text };
  return { frontmatter: match[1], body: text.slice(match[0].length) };
}

function listFiles(dirRel, rootDir = ROOT_DIR) {
  const dir = abs(dirRel, rootDir);
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = toPosix(path.join(dirRel, entry.name));
    if (entry.isDirectory()) out.push(...listFiles(rel, rootDir));
    else out.push(rel);
  }
  return out.sort();
}

function listRuleFiles(rootDir = ROOT_DIR) {
  return listFiles(SOURCE.rulesDir, rootDir).filter((f) => f.endsWith('.md'));
}

function listSkillDirs(rootDir = ROOT_DIR, perfil = null) {
  const dir = abs(SOURCE.skillsDir, rootDir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(dir, e.name, 'SKILL.md')))
    .map((e) => e.name)
    .filter((nome) => !perfil || skillAtivaNoPerfil(nome, perfil))
    .sort();
}

function listSubagentFiles(rootDir = ROOT_DIR) {
  return listFiles(SOURCE.subagentsDir, rootDir).filter((f) => f.endsWith('.md'));
}

const MODEL_TIER_CLAUDE = {
  high: 'inherit',
  fast: 'haiku',
};

/** Interpreta e valida um perfil de subagente em `.agents/subagentes/<slug>.md`. */
function parseSubagentProfile(fileRel, rootDir = ROOT_DIR) {
  const slug = path.basename(fileRel, '.md');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    throw new Error(`${fileRel}: nome de arquivo "${slug}" inválido. Use kebab-case.`);
  }
  const text = readSource(fileRel, rootDir);
  const { frontmatter, body } = splitFrontmatter(text);
  if (frontmatter === null) {
    throw new Error(`${fileRel}: frontmatter YAML ausente.`);
  }
  const { data } = parseFrontmatter(frontmatter, fileRel);
  for (const campo of ['id', 'name', 'description', 'tools', 'model_tier', 'workspace']) {
    if (data[campo] === undefined || (Array.isArray(data[campo]) && data[campo].length === 0)) {
      throw new Error(`${fileRel}: campo obrigatório "${campo}" ausente no frontmatter.`);
    }
  }
  if (data.name !== slug) {
    throw new Error(`${fileRel}: "name: ${data.name}" deve ser idêntico ao arquivo "${slug}".`);
  }
  const claudeModel = MODEL_TIER_CLAUDE[data.model_tier];
  if (!claudeModel) {
    throw new Error(`${fileRel}: "model_tier: ${data.model_tier}" inválido (use high ou fast).`);
  }
  const toolsList = Array.isArray(data.tools) ? data.tools : [data.tools];
  return { fileRel, slug, data, toolsList, claudeModel, body };
}

/** Gera definição de subagente para Claude Code (`.claude/agents/<slug>.md`). */
function buildClaudeSubagent(profile, ctx) {
  const { fileRel, data, toolsList, claudeModel, body } = profile;
  const cleanBody = compilarConteudo(body.replace(/\n+$/, '') + '\n', ctx, fileRel);
  return `---
name: ${data.name}
description: ${compilarConteudo(data.description, ctx, fileRel)}
tools: ${toolsList.join(', ')}
model: ${claudeModel}
---
${header(fileRel, ctx)}
${cleanBody}`;
}

/** Gera regra consolidada de orquestração e catálogo de subagentes para o Cursor. */
function buildCursorSubagentsRule(profiles, perfil = null, ctx = null) {
  const linhas = profiles.map(({ fileRel, data, toolsList }) => {
    const modo = toolsList.some((t) => t === 'Edit' || t === 'Write' || t === 'MultiEdit') ? 'escrita isolada' : 'somente leitura';
    const desc = ctx ? compilarConteudo(data.description, ctx, fileRel) : data.description;
    return `- \`${data.name}\` (\`${data.id}\`, \`${data.model_tier}\`, ${modo}, workspace \`${data.workspace}\`): ${desc}`;
  }).join('\n');

  const nivel0Texto = perfil?.nome === 'lite'
    ? '- **Nível 0 (Determinístico):** comandos locais do Stack Adapter (`lint`, `test`, `build`, `harness:loop`, `test:evals`) têm prioridade com custo zero de LLM.'
    : '- **Nível 0 (Determinístico):** scripts Node.js locais (`audit:docs`, `lint`, `build`, `test:frontmatter`) têm prioridade com custo zero de LLM.';

  return `---
description: Orquestração híbrida em três níveis, guardrails anti-explosão e catálogo de subagentes (fonte: .agents/subagentes/)
globs:
alwaysApply: true
---
${header(SOURCE.subagentsDir, ctx)}

# Orquestração Híbrida e Catálogo de Subagentes

${nivel0Texto}
- **Nível 1 (Coordenador Único):** padrão para demandas \`⚡ Low\` e alterações acopladas de até 3 arquivos sem risco crítico.
- **Nível 2 (Subagentes Reais / Paralelismo \`🧠 High\`):** acionar apenas para revisão independente (\`Autor ≠ Revisor\`), frentes paralelas disjuntas (≥ 2) ou pesquisa ampla.
- **Guardrails:** \`max_depth: 1\` (subagentes nunca delegam), teto de 2–3 paralelos com confirmação prévia para \`swarm\`, ciclo máximo \`1 revisão + 1 ajuste + 1 re-checagem curta de diff\`, modelo leve (\`fast\`) restrito à coleta de fatos, briefing enxuto e bloqueio de \`swarm\` com contexto ≥ 70%.
- **Isolamento:** no máximo 1 instância ativa por \`AGT-XXX\`; autores paralelos operam em escopo disjunto ou worktree isolado; revisores permanecem somente leitura.

## Perfis Homologados
${linhas}
`;
}

// ---------------------------------------------------------------------------
// Construção das saídas esperadas: Map<caminhoRelativo, conteúdo>
// ---------------------------------------------------------------------------

function lerProjetoAgentsCompilado(rootDir, ctx) {
  const fileAbs = abs(SOURCE.agentsProject, rootDir);
  if (!fs.existsSync(fileAbs)) return null;
  const raw = readSource(SOURCE.agentsProject, rootDir);
  const { body } = splitFrontmatter(raw);
  const compilado = compilarConteudo(body, ctx, SOURCE.agentsProject).trim();
  return compilado || null;
}

function buildClaudeMd(ruleFiles, {
  nomeProjeto = 'GruppeDesktop',
  perfil = null,
  temSkillsCustom = false,
  temSubagentesCustom = false,
  temCrachasCustom = false,
  agentsCoreConteudo = null,
  agentsProjectConteudo = null,
  ctx = null,
} = {}) {
  const imports = ruleFiles.map((f) => `@${f}`).join('\n');
  const linhaPerfil = perfil?.nome === 'lite'
    ? '\n- Perfil ativo: `lite` (configurado em `.agents/nexus.config.json`).'
    : '';
  const origemSkills = temSkillsCustom
    ? 'cópias geradas de `.agents/skills/` e `.agents/skills-custom/`'
    : 'cópias geradas de `.agents/skills/`';
  const extrasCustom = [
    ...(temSubagentesCustom ? ['- Subagentes customizados do projeto: `.agents/subagentes-custom/` (aplicados em `.claude/agents/`).'] : []),
    ...(temCrachasCustom ? ['- Crachás customizados do projeto: `.agents/crachas-custom/` (aplicados em `.cursor/rules/crachas_custom.mdc`).'] : []),
  ].join('\n');
  const blocoExtrasCustom = extrasCustom ? `\n${extrasCustom}` : '';
  const blocoStack = ctx ? `\n${buildStackContextBlock(ctx)}\n` : '';
  const blocoAgentsCore = agentsCoreConteudo
    ? `\n---\n\n${agentsCoreConteudo.trim()}\n`
    : '';
  const blocoAgentsProject = agentsProjectConteudo
    ? `\n---\n\n## Diretrizes Específicas do Projeto (\`.agents/AGENTS.project.md\`)\n\n> Precedência: em caso de conflito com diretrizes gerais do Core, prevalecem as regras deste bloco.\n\n${agentsProjectConteudo}\n`
    : '';

  const body = `${header('.agents/', ctx)}
# ${nomeProjeto} — Instruções para o Claude Code

As regras, convenções e skills deste projeto vivem em \`.agents/\`, fonte única compartilhada entre Antigravity, Claude Code e Cursor. As regras complementares abaixo são importadas via \`@\`:

${imports ? `${imports}\n` : ''}
- Skills: \`.claude/skills/\` (${origemSkills}), acionadas por \`/nome-da-skill\`.${linhaPerfil}${blocoExtrasCustom}
- Para alterar regras ou skills, edite **somente** \`.agents/\` e execute \`{{cmd:sync}}\`.
${blocoStack}${blocoAgentsCore}${blocoAgentsProject}`;
  return ctx ? compilarConteudo(body, ctx, 'CLAUDE.md') : body.replace('{{cmd:sync}}', 'npm run sync:harness');
}

function buildAgentsMd(ruleFiles, {
  nomeProjeto = 'GruppeDesktop',
  perfil = null,
  temSkillsCustom = false,
  temSubagentesCustom = false,
  temCrachasCustom = false,
  agentsProjectConteudo = null,
  ctx = null,
} = {}) {
  const rules = ruleFiles.map((f) => `- \`${f}\``).join('\n');
  const blocoRegras = rules ? `\n${rules}\n` : '\n';
  const linhaPerfil = perfil?.nome === 'lite'
    ? '\n- Perfil ativo: `lite` (configurado em `.agents/nexus.config.json`).'
    : '';
  const origemSkills = temSkillsCustom
    ? `\`${SOURCE.skillsDir}/<nome>/SKILL.md\` e \`${SOURCE.skillsCustomDir}/<nome>/SKILL.md\``
    : `\`${SOURCE.skillsDir}/<nome>/SKILL.md\``;
  const extrasCustom = [
    ...(temSubagentesCustom ? [`- Subagentes customizados: \`${SOURCE.subagentsCustomDir}/<slug>.md\`.`] : []),
    ...(temCrachasCustom ? [`- Crachás customizados: \`${SOURCE.crachasCustomDir}/<arquivo>.md\`.`] : []),
  ].join('\n');
  const blocoExtrasCustom = extrasCustom ? `\n${extrasCustom}` : '';
  const blocoStack = ctx ? `\n${buildStackContextBlock(ctx)}\n` : '';
  const blocoAgentsProject = agentsProjectConteudo
    ? `\n---\n\n## Diretrizes Específicas do Projeto (\`.agents/AGENTS.project.md\`)\n\n> Precedência: em caso de conflito com diretrizes gerais do Core, prevalecem as regras deste bloco.\n\n${agentsProjectConteudo}\n`
    : '';

  const body = `${header('.agents/', ctx)}
# ${nomeProjeto} — Instruções para Agentes de IA

Este arquivo é apenas um ponteiro. As regras do projeto estão em **\`${SOURCE.agents}\`** (fonte única compartilhada entre Antigravity, Claude Code e Cursor). Leia-o integralmente antes de qualquer tarefa, junto com as regras:
${blocoRegras}
- Skills: ${origemSkills}, acionadas por \`/nome-da-skill\`.${linhaPerfil}${blocoExtrasCustom}
- Para alterar regras ou skills, edite **somente** \`.agents/\` e execute \`{{cmd:sync}}\`.
${blocoStack}${blocoAgentsProject}`;
  return ctx ? compilarConteudo(body, ctx, 'AGENTS.md') : body.replace('{{cmd:sync}}', 'npm run sync:harness');
}

function buildCursorRule(sourceRel, description, rootDir = ROOT_DIR, ctx = null) {
  const { body } = splitFrontmatter(readSource(sourceRel, rootDir));
  const resolvedBody = ctx ? compilarConteudo(body.replace(/^\n+/, ''), ctx, sourceRel) : body.replace(/^\n+/, '');
  const resolvedDesc = ctx ? resolverMarcadores(description, ctx) : description;
  return `---
description: ${resolvedDesc}
globs:
alwaysApply: true
---
${header(sourceRel, ctx)}

${resolvedBody}`;
}

function buildCursorCrachasCustomRule(crachasCustom, nomeProjeto, rootDir, ctx) {
  const secoes = crachasCustom.map((item) => {
    const { body } = splitFrontmatter(readSource(item.fileRel, rootDir));
    const compilado = compilarConteudo(body.replace(/^\n+/, ''), ctx, item.fileRel).trim();
    const seloOverride = item.overrideDeCore ? ' *(sobrescreve Core)*' : '';
    return `## ${item.nome}${seloOverride}\n\n${compilado}`;
  }).join('\n\n---\n\n');

  return `---
description: Crachás customizados do projeto ${nomeProjeto} (fonte: .agents/crachas-custom/)
globs:
alwaysApply: true
---
${header(SOURCE.crachasCustomDir, ctx)}

# Crachás Customizados do Projeto (${nomeProjeto})

${secoes}
`;
}

/** Copia a skill ajustando `name` para o diretório de destino (suporta `skills.prefix` mantendo validação na origem). */
function buildSkillFile(targetSkillDir, fileRel, rootDir = ROOT_DIR, ctx = null, sourceSkillDir = targetSkillDir) {
  const text = readSource(fileRel, rootDir);
  if (!fileRel.endsWith('/SKILL.md')) {
    return (ctx && fileRel.endsWith('.md')) ? compilarConteudo(text, ctx, fileRel) : text;
  }

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(targetSkillDir)) {
    throw new Error(`${fileRel}: nome de diretório "${targetSkillDir}" inválido. Use kebab-case (letras minúsculas, números e hífen).`);
  }
  const { frontmatter, body } = splitFrontmatter(text);
  if (frontmatter === null) {
    throw new Error(`${fileRel}: frontmatter YAML ausente (obrigatório: name e description).`);
  }
  if (!/^description:/m.test(frontmatter)) {
    throw new Error(`${fileRel}: campo "description" ausente no frontmatter.`);
  }
  const declared = (frontmatter.match(/^name:\s*(.*)$/m) || [])[1];
  if (declared && declared.trim() !== sourceSkillDir) {
    throw new Error(`${fileRel}: "name: ${declared.trim()}" difere do diretório "${sourceSkillDir}". O Cursor exige nomes iguais.`);
  }
  const fmBruto = /^name:.*$/m.test(frontmatter)
    ? frontmatter.replace(/^name:.*$/m, `name: ${targetSkillDir}`)
    : `name: ${targetSkillDir}\n${frontmatter}`;
  const fm = ctx ? resolverMarcadores(fmBruto, ctx) : fmBruto;
  const resolvedBody = ctx ? compilarConteudo(body, ctx, fileRel) : body;

  return `---\n${fm}\n---\n${header(fileRel, ctx)}\n${resolvedBody}`;
}

/** Adapta o comando relativo de `.agents/hooks.json` (CWD `.agents/`) para execução na raiz do projeto. */
function adaptHookCommand(command, platform, rootDir = ROOT_DIR, ctx = null) {
  const usaAgentsBin = fs.existsSync(path.join(rootDir, '.agents', 'bin', 'agt_ia_hook.mjs'))
    && !fs.existsSync(path.join(rootDir, 'scripts', 'agt_ia_hook.mjs'));
  let adapted = usaAgentsBin
    ? String(command || '').replace(/(^|\s)(?:\.\.\/scripts|\.\/bin)\//g, '$1.agents/bin/')
    : String(command || '')
      .replace(/(^|\s)\.\.\/scripts\//g, '$1scripts/')
      .replace(/(^|\s)\.\/bin\//g, '$1.agents/bin/');
  if (ctx) {
    adapted = resolverMarcadores(adapted, ctx);
  }
  if (/--origem\s+\S+/.test(adapted)) {
    adapted = adapted.replace(/--origem\s+\S+/g, `--origem ${platform}`);
  } else if (adapted.includes('agt_ia_hook.mjs')) {
    adapted = `${adapted} --origem ${platform}`;
  }
  return adapted;
}

/** Coleta handlers ativos de `.agents/hooks.json` para os eventos de início/fim de turno. */
export function buildHooksTargets(rootDir = ROOT_DIR, ctx = null) {
  const hooksAbs = abs(SOURCE.hooks, rootDir);
  if (!fs.existsSync(hooksAbs)) return new Map();

  let rawHooks;
  try {
    rawHooks = JSON.parse(fs.readFileSync(hooksAbs, 'utf-8'));
  } catch (err) {
    throw new Error(`${SOURCE.hooks}: JSON inválido (${err.message}).`);
  }

  const resolvedCtx = ctx || construirContextoMarcadores(rootDir);
  const preHandlers = [];
  const stopHandlers = [];
  for (const hookSpec of Object.values(rawHooks || {})) {
    if (!hookSpec || typeof hookSpec !== 'object' || hookSpec.enabled === false) continue;
    if (Array.isArray(hookSpec.PreInvocation)) {
      for (const h of hookSpec.PreInvocation) {
        if (h && h.command) preHandlers.push(h);
      }
    }
    if (Array.isArray(hookSpec.Stop)) {
      for (const h of hookSpec.Stop) {
        if (h && h.command) stopHandlers.push(h);
      }
    }
  }

  let baseClaudeSettings = {};
  const claudeSettingsAbs = abs(TARGET.claudeSettings, rootDir);
  if (fs.existsSync(claudeSettingsAbs)) {
    try {
      const existing = JSON.parse(fs.readFileSync(claudeSettingsAbs, 'utf-8'));
      if (existing && typeof existing === 'object' && !Array.isArray(existing)) {
        const { hooks: _ignored, ...rest } = existing;
        baseClaudeSettings = rest;
      }
    } catch {
      baseClaudeSettings = {};
    }
  }

  const claudeHooks = {};
  if (preHandlers.length > 0) {
    claudeHooks.UserPromptSubmit = preHandlers.map((h) => ({
      matcher: '',
      hooks: [
        {
          type: h.type || 'command',
          command: adaptHookCommand(h.command, 'claude', rootDir, resolvedCtx),
          ...(Number.isFinite(h.timeout) ? { timeout: h.timeout } : {}),
        },
      ],
    }));
  }
  if (stopHandlers.length > 0) {
    claudeHooks.Stop = stopHandlers.map((h) => ({
      matcher: '',
      hooks: [
        {
          type: h.type || 'command',
          command: adaptHookCommand(h.command, 'claude', rootDir, resolvedCtx),
          ...(Number.isFinite(h.timeout) ? { timeout: h.timeout } : {}),
        },
      ],
    }));
  }

  const claudeContent = JSON.stringify(
    {
      ...baseClaudeSettings,
      hooks: claudeHooks,
    },
    null,
    2,
  ) + '\n';

  const cursorContent = JSON.stringify(
    {
      version: 1,
      hooks: {
        beforeSubmitPrompt: preHandlers.map((h) => ({
          command: adaptHookCommand(h.command, 'cursor', rootDir, resolvedCtx),
          ...(Number.isFinite(h.timeout) ? { timeout: h.timeout } : {}),
        })),
        stop: stopHandlers.map((h) => ({
          command: adaptHookCommand(h.command, 'cursor', rootDir, resolvedCtx),
          ...(Number.isFinite(h.timeout) ? { timeout: h.timeout } : {}),
        })),
      },
    },
    null,
    2,
  ) + '\n';

  const targets = new Map();
  targets.set(TARGET.claudeSettings, normalize(claudeContent));
  targets.set(TARGET.cursorHooks, normalize(cursorContent));
  return targets;
}

export function buildExpected(rootDir = ROOT_DIR, { profile: profileOverride = null } = {}) {
  const expected = new Map();
  const config = carregarNexusConfig(rootDir);
  const perfil = resolverPerfil(config, profileOverride);
  const projeto = resolverConfigProjeto(config, profileOverride);
  const ctx = construirContextoMarcadores(rootDir, { config, perfil, projeto });
  const manifest = carregarManifestoHarness(rootDir);
  const skillsResolvidas = listarSkillsResolvidas(rootDir, {
    config,
    perfil,
    stack: projeto.projectStack,
    manifest,
  });
  const skillsAtivas = skillsResolvidas.filter((s) => s.ativa);
  const temSkillsCustom = skillsAtivas.some((s) => s.origem === 'skills-custom');
  const subagentesResolvidos = listarSubagentesResolvidos(rootDir, { manifest });
  const temSubagentesCustom = subagentesResolvidos.some((s) => s.origem === 'subagentes-custom');
  const crachasResolvidos = listarCrachasResolvidos(rootDir, { manifest });
  const crachasCustom = crachasResolvidos.filter((c) => c.origem === 'crachas-custom');
  const temCrachasCustom = crachasCustom.length > 0;
  const isLite = perfil.nome === 'lite';
  const nomeProjeto = projeto.projectName || (isLite ? 'Projeto' : 'GruppeDesktop');
  const ruleFiles = listRuleFiles(rootDir);

  const agentsCoreConteudo = fs.existsSync(abs(SOURCE.agents, rootDir))
    ? compilarConteudo(readSource(SOURCE.agents, rootDir), ctx, SOURCE.agents)
    : null;
  const agentsProjectConteudo = lerProjetoAgentsCompilado(rootDir, ctx);

  expected.set(
    TARGET.claudeMd,
    buildClaudeMd(ruleFiles, {
      nomeProjeto,
      perfil,
      temSkillsCustom,
      temSubagentesCustom,
      temCrachasCustom,
      agentsCoreConteudo,
      agentsProjectConteudo,
      ctx,
    }),
  );
  expected.set(
    TARGET.agentsMd,
    buildAgentsMd(ruleFiles, {
      nomeProjeto,
      perfil,
      temSkillsCustom,
      temSubagentesCustom,
      temCrachasCustom,
      agentsProjectConteudo,
      ctx,
    }),
  );

  const cursorGlobalName = isLite ? 'nexus_agents.mdc' : 'gruppe_agents.mdc';
  const cursorGlobalDesc = isLite
    ? `Regras globais do projeto ${nomeProjeto} (perfil: lite, fonte: .agents/AGENTS.md)`
    : `Regras globais do projeto ${nomeProjeto} (fonte: .agents/AGENTS.md)`;
  expected.set(
    `${TARGET.cursorRulesDir}/${cursorGlobalName}`,
    buildCursorRule(SOURCE.agents, cursorGlobalDesc, rootDir, ctx),
  );
  if (fs.existsSync(abs(SOURCE.agentsProject, rootDir))) {
    expected.set(
      `${TARGET.cursorRulesDir}/project_agents.mdc`,
      buildCursorRule(
        SOURCE.agentsProject,
        `Diretrizes específicas do projeto ${nomeProjeto} (fonte: .agents/AGENTS.project.md)`,
        rootDir,
        ctx,
      ),
    );
  }
  if (temCrachasCustom) {
    expected.set(
      `${TARGET.cursorRulesDir}/crachas_custom.mdc`,
      buildCursorCrachasCustomRule(crachasCustom, nomeProjeto, rootDir, ctx),
    );
  }
  for (const ruleRel of ruleFiles) {
    const name = path.basename(ruleRel, '.md');
    expected.set(
      `${TARGET.cursorRulesDir}/${name}.mdc`,
      buildCursorRule(ruleRel, `Regra do projeto ${nomeProjeto} (fonte: ${ruleRel})`, rootDir, ctx),
    );
  }

  for (const skill of skillsAtivas) {
    const targetName = skill.nomeCompilado || skill.nome;
    for (const fileRel of listFiles(skill.sourceDirRel, rootDir)) {
      const targetRel = `${TARGET.claudeSkillsDir}/${targetName}/${fileRel.slice(`${skill.sourceDirRel}/`.length)}`;
      expected.set(targetRel, buildSkillFile(targetName, fileRel, rootDir, ctx, skill.nome));
    }
  }

  if (subagentesResolvidos.length > 0) {
    const profiles = subagentesResolvidos.map((item) => parseSubagentProfile(item.fileRel, rootDir));
    for (const profile of profiles) {
      expected.set(`${TARGET.claudeAgentsDir}/${profile.slug}.md`, buildClaudeSubagent(profile, ctx));
    }
    expected.set(`${TARGET.cursorRulesDir}/subagentes.mdc`, buildCursorSubagentsRule(profiles, perfil, ctx));
  }

  for (const [rel, content] of buildHooksTargets(rootDir, ctx)) {
    expected.set(rel, content);
  }

  return expected;
}

/** Arquivos gerados anteriormente (com marcador) que não têm mais fonte. Nunca toca em arquivos manuais. */
function findOrphans(expected, rootDir = ROOT_DIR) {
  const orphans = [];
  const candidates = [
    ...listFiles(TARGET.cursorRulesDir, rootDir).filter((f) => f.endsWith('.mdc')),
    ...listFiles(TARGET.claudeSkillsDir, rootDir),
    ...listFiles(TARGET.claudeAgentsDir, rootDir).filter((f) => f.endsWith('.md')),
  ];
  for (const rel of candidates) {
    if (expected.has(rel)) continue;
    const skillMd = rel.startsWith(`${TARGET.claudeSkillsDir}/`)
      ? `${rel.split('/').slice(0, 3).join('/')}/SKILL.md`
      : rel;
    const probe = abs(skillMd, rootDir);
    if (fs.existsSync(probe) && fs.readFileSync(probe, 'utf-8').includes(MARKER)) orphans.push(rel);
  }
  return orphans;
}

// ---------------------------------------------------------------------------
// Execução
// ---------------------------------------------------------------------------

export function validarMarcadoresGerados(expected) {
  const problemas = [];
  for (const [rel, content] of expected) {
    const naoResolvidos = [
      ...encontrarMarcadoresNaoResolvidos(content),
      ...encontrarDiretivasCondicionaisNaoResolvidas(content),
    ];
    if (naoResolvidos.length > 0) {
      problemas.push({ arquivo: rel, marcadores: naoResolvidos });
    }
  }
  return problemas;
}

export function run({ write, rootDir = ROOT_DIR, profile = null }) {
  const config = carregarNexusConfig(rootDir);
  const perfil = resolverPerfil(config, profile);
  const projeto = resolverConfigProjeto(config, profile);
  const manifest = carregarManifestoHarness(rootDir);
  const skillsResolvidas = listarSkillsResolvidas(rootDir, { config, perfil, stack: projeto.projectStack, manifest });
  const subagentesResolvidos = listarSubagentesResolvidos(rootDir, { manifest });
  const crachasResolvidos = listarCrachasResolvidos(rootDir, { manifest });
  const expected = buildExpected(rootDir, { profile: perfil.nome });
  const marcadoresPendentes = validarMarcadoresGerados(expected);
  if (marcadoresPendentes.length > 0) {
    const resumo = marcadoresPendentes
      .map((p) => `${p.arquivo}: ${p.marcadores.join(', ')}`)
      .join('; ');
    throw new Error(`Marcadores não resolvidos nos arquivos gerados: ${resumo}`);
  }

  const changed = [];

  for (const [rel, content] of expected) {
    const file = abs(rel, rootDir);
    const current = fs.existsSync(file) ? normalize(fs.readFileSync(file, 'utf-8')) : null;
    if (current === content) continue;
    changed.push(`${current === null ? 'novo      ' : 'alterado  '} ${rel}`);
    if (write) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, content, 'utf-8');
    }
  }

  for (const rel of findOrphans(expected, rootDir)) {
    changed.push(`órfão      ${rel}`);
    if (write) {
      fs.rmSync(abs(rel, rootDir));
      const dir = path.dirname(abs(rel, rootDir));
      if (fs.existsSync(dir) && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
    }
  }

  return {
    total: expected.size,
    changed,
    profile: perfil.nome,
    skills: {
      ativas: skillsResolvidas.filter((s) => s.ativa).map((s) => s.nome),
      inativas: skillsResolvidas.filter((s) => !s.ativa).map((s) => s.nome),
    },
    subagentes: {
      total: subagentesResolvidos.length,
      custom: subagentesResolvidos.filter((s) => s.origem === 'subagentes-custom').map((s) => s.slug),
    },
    crachas: {
      total: crachasResolvidos.length,
      custom: crachasResolvidos.filter((c) => c.origem === 'crachas-custom').map((c) => c.nome),
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const args = process.argv.slice(2);
  const isCheck = args.includes('--check') || args.includes('-c');
  const isSync = args.includes('--sync') || args.includes('-s');
  const val = (f) => { const i = args.indexOf(f); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null; };
  const rootOpt = val('--root');
  const profileOpt = val('--profile');
  const targetRoot = rootOpt ? path.resolve(rootOpt) : ROOT_DIR;

  if (!isCheck && !isSync) {
    console.log(`Uso: node scripts/sync_harness.mjs [opção]

  --sync,    -s             Gera/atualiza CLAUDE.md, AGENTS.md, .cursor/rules/, .claude/skills/, .claude/settings.json e .cursor/hooks.json a partir de .agents/
  --check,   -c             Verifica se os arquivos gerados estão sincronizados com .agents/ (código de saída 1 se não)
  --root     <diretório>    Diretório raiz do repositório alvo (padrão: raiz atual)
  --profile  <lite|enterprise>  Sobrescreve o perfil de .agents/nexus.config.json`);
    process.exit(0);
  }

  try {
    const { total, changed, profile } = run({ write: isSync, rootDir: targetRoot, profile: profileOpt });
    if (isSync) {
      console.log(changed.length
        ? `🔄 Harness sincronizado [${profile}] (${changed.length} de ${total} arquivos):\n  ${changed.join('\n  ')}`
        : `✅ Harness já sincronizado [${profile}] (${total} arquivos).`);
      process.exit(0);
    }
    if (changed.length) {
      const ctx = construirContextoMarcadores(targetRoot, { perfil: resolverPerfil(carregarNexusConfig(targetRoot), profileOpt) });
      console.error(`❌ Harness dessincronizado com .agents/ [${profile}] (${changed.length} arquivos):\n  ${changed.join('\n  ')}\n\nExecute: ${ctx.cmdMap.sync}`);
      process.exit(1);
    }
    console.log(`✅ Harness sincronizado [${profile}] (${total} arquivos verificados).`);
    process.exit(0);
  } catch (err) {
    console.error(`❌ Erro: ${err.message}`);
    process.exit(1);
  }
}
