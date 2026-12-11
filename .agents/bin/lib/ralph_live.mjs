// Helpers Nível 0 de observabilidade ao vivo e pausa controlada do Ralph Loop.
// Zero dependências externas.
import fs from 'fs';
import path from 'path';

export const RALPH_LIVE_REL = '.agents/logs/ralph_live.jsonl';
export const RALPH_PAUSE_REL = '.agents/ralph.pause';
export const MAX_RALPH_LIVE_EVENTS = 500;
export const RALPH_PROGRESS_MIN_PCT = 10;
export const RALPH_PROGRESS_MAX_PCT = 85;

const clampInt = (n, min, max) => Math.max(min, Math.min(max, Math.round(n)));

export function normalizarEtapaTexto(texto, maxLen = 140) {
  return String(texto ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

/**
 * Projeta passo/total ou percentual explícito do agente na faixa reservada (10% a 85%).
 */
export function calcularPercentualAgente({ passo = null, total = null, percentual = null } = {}) {
  const t = Number(total);
  const p = Number(passo);
  if (Number.isFinite(t) && t > 0 && Number.isFinite(p) && p >= 0) {
    const clampedPasso = Math.min(t, Math.max(0, p));
    return clampInt(
      RALPH_PROGRESS_MIN_PCT + (clampedPasso / t) * (RALPH_PROGRESS_MAX_PCT - RALPH_PROGRESS_MIN_PCT),
      RALPH_PROGRESS_MIN_PCT,
      RALPH_PROGRESS_MAX_PCT
    );
  }
  const pct = Number(percentual);
  if (Number.isFinite(pct)) {
    return clampInt(pct, RALPH_PROGRESS_MIN_PCT, RALPH_PROGRESS_MAX_PCT);
  }
  return RALPH_PROGRESS_MIN_PCT;
}

/**
 * Extrai dados de progresso a partir de marcadores [RALPH_PROGRESS] no stdout do agente.
 * Formatos aceitos:
 *   [RALPH_PROGRESS] 2/5 | Editando arquivo X
 *   [RALPH_PROGRESS] 45% | Validando regras
 */
export function extrairProgressoDeLinha(linha) {
  const txt = removerAnsi(linha).trim();
  const match = txt.match(/\[RALPH_PROGRESS\]\s*(.+)$/i);
  if (!match) return null;

  const corpo = match[1].trim();
  const stepMatch = corpo.match(/^(\d+)\s*\/\s*(\d+)(?:\s*(?:\||—|-|:)\s*(.+))?$/);
  if (stepMatch) {
    const passo = Number(stepMatch[1]);
    const total = Number(stepMatch[2]);
    if (!Number.isFinite(total) || total <= 0) return null;
    const passoNorm = Math.min(total, Math.max(0, passo));
    return {
      passo: passoNorm,
      total,
      percentual: calcularPercentualAgente({ passo: passoNorm, total }),
      etapa: normalizarEtapaTexto(stepMatch[3] || `Etapa ${passoNorm}/${total}`),
    };
  }

  const pctMatch = corpo.match(/^(\d+(?:\.\d+)?)\s*%(?:\s*(?:\||—|-|:)\s*(.+))?$/);
  if (pctMatch) {
    const pctRaw = Number(pctMatch[1]);
    const percentual = calcularPercentualAgente({ percentual: pctRaw });
    return {
      passo: 0,
      total: 0,
      percentual,
      etapa: normalizarEtapaTexto(pctMatch[2] || `Progresso ${percentual}%`),
    };
  }

  return null;
}

// Remove sequências ANSI CSI, OSC e controles de retorno de carro.
// eslint-disable-next-line no-control-regex
const ANSI_OSC_RE = /\x1B\][^\x07\x1B]*(?:\x07|\x1B\\)/g;
// eslint-disable-next-line no-control-regex
const ANSI_CSI_RE = /\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g;

export function removerAnsi(texto) {
  return String(texto ?? '')
    .replace(ANSI_OSC_RE, '')
    .replace(ANSI_CSI_RE, '')
    .replace(/\r/g, '');
}

export function caminhoRalphLive(cwd) {
  return path.join(cwd, RALPH_LIVE_REL);
}

export function caminhoRalphPause(cwd) {
  return path.join(cwd, RALPH_PAUSE_REL);
}

export function limparLiveLog(cwd) {
  const arq = caminhoRalphLive(cwd);
  try {
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    fs.writeFileSync(arq, '', 'utf8');
    return true;
  } catch {
    return false;
  }
}

export function registrarEventoRalphLive(cwd, registro = {}) {
  const arq = caminhoRalphLive(cwd);
  try {
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    const linha = JSON.stringify({ ts: new Date().toISOString(), ...registro }) + '\n';
    fs.appendFileSync(arq, linha, 'utf8');
    return true;
  } catch {
    return false;
  }
}

export function lerTailRalphLive(cwd, limit = MAX_RALPH_LIVE_EVENTS) {
  const arq = caminhoRalphLive(cwd);
  if (!fs.existsSync(arq)) return [];
  try {
    const linhas = fs.readFileSync(arq, 'utf8').split(/\r?\n/).filter(Boolean);
    const recorte = limit > 0 ? linhas.slice(-limit) : linhas;
    const out = [];
    for (const l of recorte) {
      try {
        const obj = JSON.parse(l);
        if (obj && typeof obj === 'object') out.push(obj);
      } catch {
        // Ignora linha parcial
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function isPausaRalphSolicitada(cwd) {
  return fs.existsSync(caminhoRalphPause(cwd));
}

export function solicitarPausaRalph(cwd, { motivo = 'Pausa solicitada pelo usuário' } = {}) {
  const arq = caminhoRalphPause(cwd);
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  const tmp = `${arq}.${process.pid}.${Date.now()}.tmp`;
  const payload = JSON.stringify({ solicitado_em: new Date().toISOString(), motivo }, null, 2) + '\n';
  fs.writeFileSync(tmp, payload, 'utf8');
  fs.renameSync(tmp, arq);
  return true;
}

export function cancelarPausaRalph(cwd) {
  const arq = caminhoRalphPause(cwd);
  try {
    if (fs.existsSync(arq)) {
      fs.unlinkSync(arq);
      return true;
    }
  } catch {
    // best-effort
  }
  return false;
}
