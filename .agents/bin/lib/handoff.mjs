// Handoff entre sessões do Ralph Loop (Nível 0). Contrato: .agents/handoff.json
// Camadas de memória: M1 (failed_attempts, máx. 3) e M2 (memória de trabalho da tarefa, ~250 tokens).
import fs from 'fs';
import path from 'path';

export const HANDOFF_PATH = '.agents/handoff.json';
export const MAX_TENTATIVAS = 3;
export const LOCK_TTL_MS = 30 * 60 * 1000;

export function escreverJsonAtomico(arquivo, obj) {
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const tmp = `${arquivo}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, arquivo);
}

export function lerJson(arquivo, padrao = null) {
  try { return JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch { return padrao; }
}

export function handoffVazio() {
  return {
    versao: 1, tarefa_id: null, persona: null, estado: 'ocioso', iteracao: 0,
    subtarefas_concluidas: [], arquivos_modificados: [], decisoes_tomadas: [],
    proximo_passo_exato: '', failed_attempts: [], atualizado_em: null, locked_by: null, lock_expira_em: null,
  };
}

export const lerHandoff = (cwd) => ({ ...handoffVazio(), ...lerJson(path.join(cwd, HANDOFF_PATH), {}) });

export function gravarHandoff(cwd, parcial) {
  const atual = lerHandoff(cwd);
  const novo = { ...atual, ...parcial, atualizado_em: new Date().toISOString() };
  novo.failed_attempts = (novo.failed_attempts || []).slice(-MAX_TENTATIVAS);
  escreverJsonAtomico(path.join(cwd, HANDOFF_PATH), novo);
  return novo;
}

// Lock de tarefa com TTL. Retorna false se outro dono ainda válido o detém.
export function adquirirLock(cwd, dono = String(process.pid)) {
  const h = lerHandoff(cwd);
  const vivo = h.locked_by && h.locked_by !== dono && h.lock_expira_em && new Date(h.lock_expira_em).getTime() > Date.now();
  if (vivo) return false;
  gravarHandoff(cwd, { locked_by: dono, lock_expira_em: new Date(Date.now() + LOCK_TTL_MS).toISOString() });
  return true;
}

export const liberarLock = (cwd) => gravarHandoff(cwd, { locked_by: null, lock_expira_em: null });

export function registrarFalha(cwd, { approach, error_signature, why_it_failed }) {
  const h = lerHandoff(cwd);
  const attempt = (h.failed_attempts.at(-1)?.attempt || 0) + 1;
  const cut = (s) => String(s || '').slice(0, 200);
  return gravarHandoff(cwd, { failed_attempts: [...h.failed_attempts, { attempt, approach: cut(approach), error_signature: cut(error_signature), why_it_failed: cut(why_it_failed) }] });
}

// Instrução negativa injetada no prompt da próxima iteração (M1).
export function instrucaoAntiRepeticao(h) {
  return (h.failed_attempts || [])
    .map((f) => `- Tentativa ${f.attempt}: abordagem "${f.approach}" falhou com "${f.error_signature}". Adote um caminho diferente.`)
    .join('\n');
}

// Inicia handoff limpo para uma nova tarefa (mantém lock).
export const iniciarTarefa = (cwd, item) => gravarHandoff(cwd, {
  tarefa_id: item.id, persona: item.personaSugerida || null, estado: 'em_execucao', iteracao: 0,
  subtarefas_concluidas: [], arquivos_modificados: [], decisoes_tomadas: [], failed_attempts: [],
  proximo_passo_exato: item.texto,
});
