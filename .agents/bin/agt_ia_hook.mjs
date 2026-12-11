#!/usr/bin/env node

/**
 * Executor ultraleve de hooks de ciclo de vida da IA — GruppeNexus (REC-155).
 * Atualiza atomicamente os campos raiz `ia_ativa`, `ia_origem` e `ia_atualizado_em`
 * em `.agents/estado.json`, preservando `colaboradores` e `historico_atividades`.
 *
 * Compatível com Antigravity (PreInvocation/Stop), Claude Code (UserPromptSubmit/Stop)
 * e Cursor (beforeSubmitPrompt/stop).
 *
 * Uso:
 *   node scripts/agt_ia_hook.mjs --ativo true --origem antigravity
 *   node scripts/agt_ia_hook.mjs --ativo false --origem claude
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const DEFAULT_ROOT_DIR = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin')
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');
export const DEFAULT_IDEMPOTENCIA_TTL_MS = 60_000;
export const ORIGENS_VALIDAS = ['antigravity', 'claude', 'cursor', 'manual'];

/**
 * Converte valores textuais ou booleanos em boolean estrito para `--ativo` / `--ia-ativa`.
 */
export function parseBooleanFlag(valor) {
  if (typeof valor === 'boolean') return valor;
  if (typeof valor !== 'string') return null;
  const norm = valor.trim().toLowerCase();
  if (['true', '1', 'sim', 's', 'on', 'ativo', 'ativa'].includes(norm)) return true;
  if (['false', '0', 'nao', 'não', 'n', 'off', 'inativo', 'inativa'].includes(norm)) return false;
  return null;
}

/**
 * Lê `.agents/estado.json` com fallback seguro para `.agents/estado.example.json`
 * ou esqueleto mínimo padrão quando inexistente.
 */
export function lerEstadoJson(rootDir = DEFAULT_ROOT_DIR) {
  const agentsDir = path.join(rootDir, '.agents');
  const estadoPath = path.join(agentsDir, 'estado.json');
  const examplePath = path.join(agentsDir, 'estado.example.json');
  const agoraIso = new Date().toISOString();

  const criarEsqueleto = () => ({
    ultima_atualizacao: agoraIso,
    ia_ativa: false,
    ia_origem: null,
    ia_atualizado_em: agoraIso,
    colaboradores: {},
    historico_atividades: []
  });

  if (fs.existsSync(estadoPath)) {
    const raw = fs.readFileSync(estadoPath, 'utf-8');
    return JSON.parse(raw);
  }

  if (fs.existsSync(examplePath)) {
    try {
      const base = JSON.parse(fs.readFileSync(examplePath, 'utf-8'));
      return {
        ia_ativa: false,
        ia_origem: null,
        ia_atualizado_em: agoraIso,
        ...base
      };
    } catch {
      return criarEsqueleto();
    }
  }

  return criarEsqueleto();
}

/**
 * Grava `.agents/estado.json` de forma atômica (arquivo temporário + rename),
 * com fallback direto em caso de lock momentâneo no Windows.
 */
export function salvarEstadoAtomico(rootDir = DEFAULT_ROOT_DIR, estado) {
  const agentsDir = path.join(rootDir, '.agents');
  const estadoPath = path.join(agentsDir, 'estado.json');
  fs.mkdirSync(agentsDir, { recursive: true });

  estado.ultima_atualizacao = new Date().toISOString();
  const payload = JSON.stringify(estado, null, 2) + '\n';
  const tmpPath = path.join(
    agentsDir,
    `.estado.json.tmp.${process.pid}.${Math.random().toString(16).slice(2, 8)}`
  );

  try {
    fs.writeFileSync(tmpPath, payload, 'utf-8');
    fs.renameSync(tmpPath, estadoPath);
  } catch {
    fs.writeFileSync(estadoPath, payload, 'utf-8');
  } finally {
    if (fs.existsSync(tmpPath)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {}
    }
  }
}

/**
 * Verifica se há colaboradores ativos em modo paralelo real (`subagente` ou `swarm`).
 * @param {object} estado
 * @returns {boolean}
 */
export function existemSubagentesAtivos(estado) {
  const colaboradores = estado?.colaboradores;
  if (!colaboradores || typeof colaboradores !== 'object') return false;
  return Object.values(colaboradores).some((colab) => {
    if (!colab || typeof colab !== 'object') return false;
    const modo = typeof colab.modo_execucao === 'string' ? colab.modo_execucao.trim().toLowerCase() : 'coordenador';
    const status = typeof colab.status === 'string' ? colab.status.trim().toLowerCase() : 'ocioso';
    return (modo === 'subagente' || modo === 'swarm') && status !== 'ocioso' && status !== 'descanso' && status !== 'dormindo';
  });
}

/**
 * Aplica transição do indicador `ia_ativa` preservando `colaboradores` e histórico.
 * Evita reescritas redundantes dentro da janela `ttlIdempotenciaMs`.
 * Quando `ativo === false` e há subagentes/workers ativos, preserva `ia_ativa: true` salvo `force: true`.
 */
export function aplicarEstadoIA(estado, {
  ativo,
  origem = 'antigravity',
  agoraMs = Date.now(),
  ttlIdempotenciaMs = DEFAULT_IDEMPOTENCIA_TTL_MS,
  force = false
}) {
  if (ativo === false && !force && existemSubagentesAtivos(estado)) {
    return { alterado: false, estado, bloqueadoPorSubagente: true };
  }

  const origemNormalizada = typeof origem === 'string' && origem.trim()
    ? origem.trim().toLowerCase()
    : 'antigravity';

  const atualizadoAnteriorMs = Date.parse(estado.ia_atualizado_em || '');
  const dentroDaJanela = Number.isFinite(atualizadoAnteriorMs)
    && ttlIdempotenciaMs > 0
    && (agoraMs - atualizadoAnteriorMs) < ttlIdempotenciaMs;

  if (
    estado.ia_ativa === ativo
    && estado.ia_origem === origemNormalizada
    && dentroDaJanela
  ) {
    return { alterado: false, estado };
  }

  const agoraIso = new Date(agoraMs).toISOString();
  estado.ia_ativa = Boolean(ativo);
  estado.ia_origem = origemNormalizada;
  estado.ia_atualizado_em = agoraIso;
  estado.ultima_atualizacao = agoraIso;

  return { alterado: true, estado };
}

/**
 * Atualiza atomicamente o estado da IA em `<rootDir>/.agents/estado.json`.
 */
export function atualizarEstadoIA({
  rootDir = DEFAULT_ROOT_DIR,
  ativo,
  origem = 'antigravity',
  ttlIdempotenciaMs = DEFAULT_IDEMPOTENCIA_TTL_MS,
  agoraMs = Date.now(),
  dryRun = false,
  force = false
}) {
  const estado = lerEstadoJson(rootDir);
  const { alterado, estado: estadoAtualizado, bloqueadoPorSubagente } = aplicarEstadoIA(estado, {
    ativo,
    origem,
    agoraMs,
    ttlIdempotenciaMs,
    force
  });

  if (alterado && !dryRun) {
    salvarEstadoAtomico(rootDir, estadoAtualizado);
  }

  return { alterado, estado: estadoAtualizado, bloqueadoPorSubagente: Boolean(bloqueadoPorSubagente) };
}

/**
 * Retorna o payload JSON esperado no stdout pelo runner de hook da plataforma.
 */
export function obterPayloadSaidaHook(origem, ativo) {
  if (String(origem || '').toLowerCase() === 'cursor' && ativo === true) {
    return { continue: true };
  }
  return {};
}

function parseArgs(args) {
  const params = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = args[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        params[key] = next;
        i++;
      } else {
        params[key] = true;
      }
    }
  }
  return params;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const args = process.argv.slice(2);
  const params = parseArgs(args);

  if (params.help) {
    console.log(`Uso: node scripts/agt_ia_hook.mjs --ativo <true|false> [--origem <antigravity|claude|cursor|manual>] [--root <dir>] [--ttl-idempotencia-ms <ms>] [--force] [--dry-run]`);
    process.exit(0);
  }

  const ativo = parseBooleanFlag(params.ativo);
  const origem = typeof params.origem === 'string' ? params.origem : 'antigravity';
  const rootDir = typeof params.root === 'string' ? path.resolve(params.root) : DEFAULT_ROOT_DIR;
  const ttlRaw = params['ttl-idempotencia-ms'];
  const ttlIdempotenciaMs = ttlRaw !== undefined ? Number(ttlRaw) : DEFAULT_IDEMPOTENCIA_TTL_MS;
  const dryRun = Boolean(params['dry-run']);
  const force = Boolean(params.force);

  try {
    if (ativo !== null) {
      atualizarEstadoIA({
        rootDir,
        ativo,
        origem,
        ttlIdempotenciaMs: Number.isFinite(ttlIdempotenciaMs) ? ttlIdempotenciaMs : DEFAULT_IDEMPOTENCIA_TTL_MS,
        dryRun,
        force
      });
    }
  } catch (err) {
    if (process.env.DEBUG_HOOK === '1') {
      console.error(`[agt_ia_hook] falha não bloqueante: ${err.message}`);
    }
  }

  console.log(JSON.stringify(obterPayloadSaidaHook(origem, ativo)));
  process.exit(0);
}

