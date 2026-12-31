// Blast Radius Guardrails (Nível 0): política de comandos 🟢/🟡/🔴, Write Jail e Protected Branch Lock.
import { execFileSync } from 'child_process';
import { STACK_ADAPTERS_PADRAO, resolverStackAdapter, resolverComandosStack, resolverWriteScope } from './stack_adapters.mjs';
import { MANIFESTO_PADRAO, CORE_BIN_DIR, carregarManifestoHarness, normalizarCaminho } from './harness_layers.mjs';

const RED_UNIVERSAL = [
  'git\\s+reset\\s+--hard',
  'git\\s+push\\b.*(--force\\b|-f\\b|--force-with-lease)',
  'git\\s+clean\\s+-\\w*[fd]',
  '\\brm\\s+-\\w*r\\w*f|\\brm\\s+-\\w*f\\w*r',
  'Remove-Item\\b.*-Recurse.*-Force|Remove-Item\\b.*-Force.*-Recurse',
  'DROP\\s+(TABLE|DATABASE)',
  '\\b(del|rm|Remove-Item)\\b.*\\.(db|sqlite3?)\\b',
  'gh\\s+release\\s+create',
  'git\\s+branch\\s+-D\\s+(main|master)',
];

const YELLOW_UNIVERSAL = [
  'git\\s+push\\b',
  '\\.env\\b',
  '\\.github/workflows',
  'git\\s+(merge|rebase|checkout\\s+-b|tag)\\b',
];

export const SENSITIVE_PATTERNS_PADRAO = [
  '(^|/)\\.env(?:\\.(?!(?:example|sample)$).+)?$',
  '\\.(pem|key|pfx|p12|crt|cer)$',
  '(^|/)credentials\\.json$',
  '(^|/)\\.github/workflows/',
  '(^|/)id_rsa',
  '\\.(db|sqlite|sqlite3)$',
];

const unificarPadroesStacks = (campo) =>
  [...new Set(Object.values(STACK_ADAPTERS_PADRAO).flatMap((a) => a.guardrails?.[campo] || []))];

export function coletarCaminhosCamadasHarness(manifest = MANIFESTO_PADRAO) {
  const layers = manifest?.layers || MANIFESTO_PADRAO.layers;
  const brutos = [
    ...(layers.core?.paths || []),
    ...(layers.runtime?.paths || []),
    ...(layers.generated?.paths || []),
    `${CORE_BIN_DIR}/`,
  ];
  return [...new Set(brutos.map((p) => normalizarCaminho(p)).filter(Boolean))];
}

function casaCaminhoPrefixoOuExato(caminhoNorm, padraoBruto) {
  const padrao = normalizarCaminho(padraoBruto);
  if (!padrao) return false;
  if (padrao.endsWith('/')) {
    const dirSemBarra = padrao.slice(0, -1);
    return caminhoNorm === dirSemBarra || caminhoNorm.startsWith(padrao);
  }
  return caminhoNorm === padrao;
}

export function isCaminhoIgnoradoWriteJail(relPath, politica = POLITICA_PADRAO) {
  const caminho = normalizarCaminho(relPath);
  if (!caminho) return false;
  const ignorados = Array.isArray(politica?.harnessIgnoredPaths) && politica.harnessIgnoredPaths.length
    ? politica.harnessIgnoredPaths
    : coletarCaminhosCamadasHarness(politica?.manifest || MANIFESTO_PADRAO);
  return ignorados.some((padrao) => casaCaminhoPrefixoOuExato(caminho, padrao));
}

export const POLITICA_PADRAO = {
  protectedBranches: ['main', 'master'],
  allowedBranchPrefixes: ['feat/', 'feature/', 'fix/', 'chore/', 'hotfix/', 'docs/'],
  writeScope: resolverWriteScope({}),
  sensitivePatterns: [...SENSITIVE_PATTERNS_PADRAO],
  harnessIgnoredPaths: coletarCaminhosCamadasHarness(MANIFESTO_PADRAO),
  manifest: MANIFESTO_PADRAO,
  red: [...new Set([...RED_UNIVERSAL, ...unificarPadroesStacks('red')])],
  yellow: [...new Set([...YELLOW_UNIVERSAL, ...unificarPadroesStacks('yellow')])],
  allowedCommands: [],
  stack: null,
  adapter: null,
};

export function carregarPolitica(config = {}, { stackOverride = null, rootDir = null, manifest = null } = {}) {
  const br = config?.blastRadius || {};
  const temStack = Boolean(stackOverride || config?.projectStack);
  const adapter = temStack ? resolverStackAdapter(config, stackOverride) : null;
  const comandos = adapter ? resolverComandosStack(adapter) : null;
  const writeScope = resolverWriteScope(config);
  const manifestoResolvido = manifest || (rootDir ? carregarManifestoHarness(rootDir) : MANIFESTO_PADRAO);
  const redBase = temStack ? [...RED_UNIVERSAL, ...(adapter?.guardrails?.red || [])] : POLITICA_PADRAO.red;
  const yellowBase = temStack ? [...YELLOW_UNIVERSAL, ...(adapter?.guardrails?.yellow || [])] : POLITICA_PADRAO.yellow;
  const allowedCommands = adapter
    ? [adapter.lint, adapter.test, adapter.build, comandos?.lint, comandos?.test, comandos?.build].filter(Boolean)
    : [];

  return {
    protectedBranches: br.protectedBranches || POLITICA_PADRAO.protectedBranches,
    allowedBranchPrefixes: br.allowedBranchPrefixes || POLITICA_PADRAO.allowedBranchPrefixes,
    writeScope,
    sensitivePatterns: br.sensitivePatterns || POLITICA_PADRAO.sensitivePatterns,
    harnessIgnoredPaths: coletarCaminhosCamadasHarness(manifestoResolvido),
    manifest: manifestoResolvido,
    red: [...new Set([...redBase, ...(br.red || [])])],
    yellow: [...new Set([...yellowBase, ...(br.yellow || [])])],
    allowedCommands: [...new Set([...allowedCommands, ...(br.allowedCommands || [])])],
    stack: adapter?.stack || null,
    adapter,
  };
}

// Retorna { nivel: 'verde'|'amarelo'|'vermelho', motivo }
export function classificarComando(cmd, politica = POLITICA_PADRAO) {
  const texto = String(cmd || '').trim();
  for (const re of politica.red) if (new RegExp(re, 'i').test(texto)) return { nivel: 'vermelho', motivo: `padrão bloqueado: ${re}` };
  if (Array.isArray(politica.allowedCommands) && politica.allowedCommands.includes(texto)) {
    return { nivel: 'verde', motivo: 'comando do stack adapter permitido' };
  }
  for (const re of politica.yellow) if (new RegExp(re, 'i').test(texto)) return { nivel: 'amarelo', motivo: `exige confirmação humana: ${re}` };
  return { nivel: 'verde', motivo: 'execução autônoma permitida' };
}

export function verificarBranch(branch, politica = POLITICA_PADRAO, { permitirProtegida = false } = {}) {
  if (!branch) return { ok: false, motivo: 'branch indeterminada (HEAD destacado?)' };
  if (politica.protectedBranches.includes(branch) && !permitirProtegida) return { ok: false, motivo: `branch protegida "${branch}": loops autônomos exigem branch de feature/fix/chore` };
  return { ok: true, motivo: 'branch permitida' };
}

function casaEscopoEscrita(caminhoNorm, entradaEscopo) {
  const esc = normalizarCaminho(entradaEscopo);
  if (!esc) return false;
  if (esc.endsWith('/')) {
    const semBarra = esc.slice(0, -1);
    return caminhoNorm === semBarra || caminhoNorm.startsWith(esc);
  }
  return caminhoNorm === esc || caminhoNorm.startsWith(`${esc}/`);
}

/**
 * Interseção de escopos de escrita global e da persona ativa.
 * - `escopoPersona === null | undefined`: sem restrição adicional (retorna cópia de `escopoGlobal`).
 * - `escopoPersona.length === 0`: persona somente leitura (retorna `[]`).
 */
export function intersecarWriteScopes(escopoGlobal = [], escopoPersona = null) {
  if (escopoPersona === null || escopoPersona === undefined) {
    return [...(Array.isArray(escopoGlobal) ? escopoGlobal : [])];
  }
  if (!Array.isArray(escopoPersona) || escopoPersona.length === 0) {
    return [];
  }
  const globais = Array.isArray(escopoGlobal) ? escopoGlobal : [];
  const resultado = [];
  for (const g of globais) {
    const gNorm = normalizarCaminho(g);
    if (!gNorm) continue;
    const gAlvo = gNorm.endsWith('/') ? gNorm.slice(0, -1) : gNorm;
    for (const p of escopoPersona) {
      const pNorm = normalizarCaminho(p);
      if (!pNorm) continue;
      const pAlvo = pNorm.endsWith('/') ? pNorm.slice(0, -1) : pNorm;
      if (casaEscopoEscrita(pAlvo, gNorm)) {
        if (!resultado.includes(pNorm)) resultado.push(pNorm);
      } else if (casaEscopoEscrita(gAlvo, pNorm)) {
        if (!resultado.includes(gNorm)) resultado.push(gNorm);
      }
    }
  }
  return resultado;
}

export function verificarEscopo(arquivos, politica = POLITICA_PADRAO, escopoExtra, opcoes = {}) {
  const escopoBase = escopoExtra && escopoExtra.length ? escopoExtra : politica.writeScope;
  const temRestricaoPersona = Array.isArray(opcoes?.escopoPersona);
  const escopoEfetivo = temRestricaoPersona
    ? intersecarWriteScopes(escopoBase, opcoes.escopoPersona)
    : escopoBase;
  const sens = (politica.sensitivePatterns || POLITICA_PADRAO.sensitivePatterns).map((r) => new RegExp(r, 'i'));
  const violacoes = [];
  for (const raw of arquivos) {
    const f = normalizarCaminho(raw);
    if (!f) continue;
    // 1. Blindagem de segredos tem precedência absoluta (mesmo dentro de diretórios do harness)
    if (sens.some((r) => r.test(f))) {
      violacoes.push({ arquivo: f, motivo: 'arquivo sensível' });
      continue;
    }
    // 2. Exclui caminhos pertencentes às camadas core, runtime e generated do próprio harness
    if (isCaminhoIgnoradoWriteJail(f, politica)) {
      continue;
    }
    // 3. Valida escopo de escrita do projeto (e interseção com a persona ativa, quando declarada)
    if (f.includes('/') && !escopoEfetivo.some((d) => casaEscopoEscrita(f, d))) {
      const motivo = temRestricaoPersona && escopoBase.some((d) => casaEscopoEscrita(f, d))
        ? 'fora do escopo da persona'
        : 'fora do escopo de escrita';
      violacoes.push({ arquivo: f, motivo });
    }
  }
  return { ok: violacoes.length === 0, violacoes };
}

export function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }).trim();
}

export function branchAtual(cwd) {
  try { return git(['branch', '--show-current'], cwd); } catch { return ''; }
}

export function arquivosAlterados(cwd) {
  const out = execFileSync('git', ['status', '--porcelain', '-uall'], { cwd, encoding: 'utf8', windowsHide: true });
  return out.split(/\r?\n/).filter(Boolean).map((l) => {
    const p = l.slice(3);
    return p.includes(' -> ') ? p.split(' -> ')[1] : p;
  }).map((p) => p.replace(/^"|"$/g, ''));
}
