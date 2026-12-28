// Adaptador multiplataforma de execução do agente (Tiers Semânticos -> Modelos por Provider).
// Isola nomes concretos de modelos e comandos fora do ralph_core e do nexus_ralph.
import fs from 'fs';
import os from 'os';
import path from 'path';

export const TIERS_VALIDOS = ['fast', 'balanced', 'deep', 'frontier'];
export const DEFAULT_RETRY_ESCALATION = ['balanced', 'deep', 'frontier'];

const RANK_TIER = { fast: 0, balanced: 1, deep: 2, frontier: 3 };

export const DEFAULT_PROVIDERS = {
  antigravity: {
    modo: 'cli',
    comando: 'agy --mode accept-edits --dangerously-skip-permissions --model {model} -p "Leia e execute integralmente as instruções em {promptFile}."',
    models: {
      fast: 'gemini-helium-medium',
      balanced: 'gemini-pro-orchestrator-neon',
      deep: 'gemini-4-neon-high',
      frontier: 'gemini-4-carbon-high',
    },
  },
  claude: {
    modo: 'cli',
    comando: 'claude -p --model {model}',
    models: {
      fast: 'haiku',
      balanced: 'sonnet',
      deep: 'opus',
      frontier: 'opus',
    },
  },
  cursor: {
    modo: 'vsix_assisted',
    fallbackComando: 'cursor-agent -p --model {model}',
    models: {
      fast: 'fast',
      balanced: 'balanced',
      deep: 'deep',
      frontier: 'deep',
    },
  },
};

export function normalizarTier(tier, fallback = 'balanced') {
  return TIERS_VALIDOS.includes(tier) ? tier : fallback;
}

/**
 * Resolve o tier semântico para a tentativa corrente com escalonamento monotônico em retries.
 */
export function resolverTierTentativa(itemTier, tentativa = 1, agentRunnerCfg = {}) {
  const defaultTier = normalizarTier(agentRunnerCfg?.defaultTier, 'balanced');
  const escalation = Array.isArray(agentRunnerCfg?.retryEscalation) && agentRunnerCfg.retryEscalation.length
    ? agentRunnerCfg.retryEscalation
    : DEFAULT_RETRY_ESCALATION;

  const baseTier = normalizarTier(itemTier, normalizarTier(escalation[0], defaultTier));
  if (tentativa <= 1) return baseTier;

  const idx = Math.min(tentativa - 1, escalation.length - 1);
  const escTier = normalizarTier(escalation[idx], 'deep');
  return RANK_TIER[escTier] > RANK_TIER[baseTier] ? escTier : baseTier;
}

function interpolarComando(template, { model, promptFile }) {
  if (!template) return null;
  return template
    .replaceAll('{model}', model)
    .replaceAll('{promptFile}', promptFile);
}

/**
 * Resolve provider, modo, tier semântico, modelo concreto e comando para uma tentativa do Ralph Loop.
 */
export function resolverExecucaoRunner({
  config = {},
  item = {},
  tentativa = 1,
  providerOverride = null,
  modoOverride = null,
  promptFile = '.agents/ralph_prompt.md',
} = {}) {
  const cfg = config?.agentRunner || {};
  const timeoutMs = cfg.timeoutMs ?? 1800000;

  if (!cfg.providers && cfg.comando) {
    return {
      provider: 'legacy',
      modo: modoOverride || cfg.modo || 'cli',
      tier: resolverTierTentativa(item?.tier, tentativa, cfg),
      model: null,
      comando: cfg.comando.replaceAll('{promptFile}', promptFile),
      fallbackComando: null,
      timeoutMs,
    };
  }

  const providers = cfg.providers || DEFAULT_PROVIDERS;
  const providerName = providerOverride || cfg.activeProvider || 'antigravity';
  const providerCfg = providers[providerName];
  if (!providerCfg) {
    const validos = Object.keys(providers).join(', ');
    throw new Error(`Provider "${providerName}" não configurado em agentRunner.providers. Disponíveis: ${validos}`);
  }

  const tier = resolverTierTentativa(item?.tier, tentativa, cfg);
  const model = providerCfg.models?.[tier]
    || (tier === 'frontier' ? providerCfg.models?.deep : null)
    || tier;
  const modo = modoOverride || providerCfg.modo || 'cli';
  const template = modo === 'cli'
    ? (providerCfg.comando || providerCfg.fallbackComando)
    : (providerCfg.comando || providerCfg.fallbackComando);

  return {
    provider: providerName,
    modo,
    tier,
    model,
    comando: interpolarComando(template, { model, promptFile }),
    fallbackComando: interpolarComando(providerCfg.fallbackComando, { model, promptFile }),
    timeoutMs,
  };
}

/**
 * Garante que o diretório ~/.gemini/bin (onde reside o binário `agy`) esteja no PATH do processo filho.
 */
export function obterEnvRunner(env = process.env, { geminiBinDir = path.join(os.homedir(), '.gemini', 'bin') } = {}) {
  const copia = { ...env };
  if (!geminiBinDir || !fs.existsSync(geminiBinDir)) return copia;

  const chavePath = Object.keys(copia).find((k) => k.toLowerCase() === 'path') || 'PATH';
  const atual = copia[chavePath] || '';
  const partes = atual.split(path.delimiter).filter(Boolean);
  const norm = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));
  const alvoNorm = norm(geminiBinDir);

  if (!partes.some((p) => norm(p) === alvoNorm)) {
    copia[chavePath] = atual ? `${geminiBinDir}${path.delimiter}${atual}` : geminiBinDir;
  }
  return copia;
}
