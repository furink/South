// Handoff Interativo, Gerador de Prompt para LLM e Destravamento Atômico do Ralph Loop (REC-180 — Nível 0).
import fs from 'node:fs';
import path from 'node:path';
import {
  escreverJsonAtomico,
  gravarHandoff,
  lerHandoff,
  lerJson
} from '../lib/handoff.mjs';
import { confirmarSafePoint } from '../safe_point.mjs';
import { lerInbox } from './operacoes.mjs';

const ESTADOS_TRAVADOS = new Set(['aguardando_humano', 'bloqueada']);

function normalizarTexto(valor, maxLen = 2000) {
  return String(valor ?? '').trim().slice(0, maxLen);
}

/**
 * Monta um prompt estruturado pronto para colar no chat da IDE (Antigravity / Claude Code / Cursor)
 * a fim de resolver um bloqueio ou aprovação humana do Bounded Ralph Loop.
 */
export function gerarPromptResolucaoHandoff({ handoff, itemInbox = null, safePointAtivo = false } = {}) {
  const h = handoff || {};
  const tarefaId = h.tarefa_id || itemInbox?.id || 'TAREFA-ATUAL';
  const estado = itemInbox?.status || h.estado || 'ocioso';
  const persona = h.persona || itemInbox?.personaSugerida || 'AGT-001';
  const subtarefas = Array.isArray(h.subtarefas_concluidas) ? h.subtarefas_concluidas : [];
  const arquivos = Array.isArray(h.arquivos_modificados) ? h.arquivos_modificados : [];
  const decisoes = Array.isArray(h.decisoes_tomadas) ? h.decisoes_tomadas : [];
  const falhas = Array.isArray(h.failed_attempts) ? h.failed_attempts : [];

  const linhas = [
    `Resolva o handoff do Ralph Loop para o item \`${tarefaId}\` (status atual: \`${estado}\`, persona: \`${persona}\`, iteração: ${h.iteracao ?? 0}).`
  ];

  if (itemInbox?.texto) {
    linhas.push('', `**Demanda original:** ${itemInbox.texto}`);
  }

  if (h.proximo_passo_exato) {
    linhas.push('', `**Motivo / Próximo passo registrado:**`, h.proximo_passo_exato);
  }

  if (subtarefas.length > 0) {
    linhas.push('', '**Subtarefas já concluídas:**', ...subtarefas.map((s) => `- [x] ${s}`));
  }

  if (arquivos.length > 0) {
    linhas.push('', '**Arquivos modificados:**', ...arquivos.map((a) => `- \`${a}\``));
  }

  if (decisoes.length > 0) {
    linhas.push('', '**Decisões anteriores:**', ...decisoes.map((d) => `- ${d}`));
  }

  if (falhas.length > 0) {
    linhas.push(
      '',
      '**Tentativas anteriores com falha (evite repetir a mesma abordagem):**',
      ...falhas.map((f) => `- Tentativa ${f.attempt}: "${f.approach}" → erro "${f.error_signature}"${f.why_it_failed ? ` (${f.why_it_failed})` : ''}`)
    );
  }

  linhas.push(
    '',
    '**Instruções de fechamento:**',
    '1. Analise o diagnóstico acima e aplique a correção ou alteração sensível necessária.',
    '2. Execute `npm run harness:loop` para validar build, lint, evals e auditorias.',
    safePointAtivo
      ? '3. Confirme o safe-point ativo (`node scripts/safe_point.mjs commit`), atualize `.agents/inbox.json` e `.agents/handoff.json` e informe que a fila pode ser retomada com `npm run nexus:ralph`.'
      : '3. Atualize o status do item em `.agents/inbox.json` e `.agents/handoff.json` e informe que a fila pode ser retomada com `npm run nexus:ralph`.'
  );

  return linhas.join('\n');
}

/**
 * Retorna o contexto consolidado do handoff atual + itens travados da inbox + safe-point + prompt pronto.
 */
export function obterContextoHandoff(rootDir) {
  const handoff = lerHandoff(rootDir);
  const inbox = lerInbox(rootDir);
  const itens = Array.isArray(inbox?.itens) ? inbox.itens : [];
  const itensTravados = itens.filter((i) => ESTADOS_TRAVADOS.has(i.status));
  const itemInbox =
    itens.find((i) => handoff.tarefa_id && i.id === handoff.tarefa_id) ||
    itensTravados[0] ||
    null;

  const safePointPath = path.join(rootDir, '.agents', 'safe_point.json');
  const safePoint = fs.existsSync(safePointPath) ? lerJson(safePointPath, null) : null;
  const safePointAtivo = Boolean(safePoint);

  const estadoEfetivo =
    (itemInbox && ESTADOS_TRAVADOS.has(itemInbox.status) ? itemInbox.status : null) ||
    handoff.estado ||
    'ocioso';

  const promptSugerido = gerarPromptResolucaoHandoff({
    handoff,
    itemInbox,
    safePointAtivo
  });

  return {
    ok: true,
    handoff,
    estadoEfetivo,
    itemInbox,
    itensTravados,
    safePointAtivo,
    safePoint,
    promptSugerido
  };
}

/**
 * Destrava atomicamente um item do Ralph Loop atualizando .agents/inbox.json, .agents/handoff.json
 * e (quando acao === 'concluir') confirmando o safe-point ativo.
 */
export function destravarHandoff(
  rootDir,
  { acao, tarefaId = null, decisao = '', confirmarSafePoint: deveConfirmarSp = true } = {}
) {
  const acaoNorm = String(acao || '').trim().toLowerCase();
  if (acaoNorm !== 'concluir' && acaoNorm !== 'reenfileirar') {
    const err = new Error('Ação inválida. Utilize "concluir" ou "reenfileirar".');
    err.statusHttp = 400;
    throw err;
  }

  const inbox = lerInbox(rootDir);
  const itens = Array.isArray(inbox?.itens) ? inbox.itens : [];
  const handoffAtual = lerHandoff(rootDir);
  const primeiroTravado = itens.find((i) => ESTADOS_TRAVADOS.has(i.status)) || null;
  const idAlvo = normalizarTexto(tarefaId, 120) || handoffAtual.tarefa_id || primeiroTravado?.id || null;

  if (!idAlvo) {
    const err = new Error('Nenhuma tarefa travada ou ativa encontrada para destravar.');
    err.statusHttp = 404;
    throw err;
  }

  const item = itens.find((i) => i.id === idAlvo) || null;
  const decisaoLimpa = normalizarTexto(decisao, 1000);
  const agora = new Date().toISOString();
  const decisoesAnteriores = Array.isArray(handoffAtual.decisoes_tomadas)
    ? handoffAtual.decisoes_tomadas
    : [];

  let safePointConfirmado = false;
  let handoffAtualizado;

  if (acaoNorm === 'concluir') {
    if (item) {
      item.status = 'concluida';
      item.atualizado_em = agora;
      item.atualizadoEm = agora;
      if (decisaoLimpa) {
        item.decisaoHumana = decisaoLimpa;
      }
      inbox.ultima_atualizacao = agora;
      escreverJsonAtomico(path.join(rootDir, '.agents', 'inbox.json'), inbox);
    }

    if (deveConfirmarSp !== false) {
      const spPath = path.join(rootDir, '.agents', 'safe_point.json');
      if (fs.existsSync(spPath)) {
        confirmarSafePoint(rootDir);
        safePointConfirmado = true;
      }
    }

    const registroDecisao = decisaoLimpa || `Item ${idAlvo} aprovado e concluído via Handoff Interativo.`;
    handoffAtualizado = gravarHandoff(rootDir, {
      tarefa_id: idAlvo,
      estado: 'concluido',
      decisoes_tomadas: [...decisoesAnteriores, registroDecisao].slice(-12),
      proximo_passo_exato: '',
      locked_by: null,
      lock_expira_em: null
    });
  } else {
    // acaoNorm === 'reenfileirar'
    if (item) {
      item.status = 'pendente';
      item.atualizado_em = agora;
      item.atualizadoEm = agora;
      if (decisaoLimpa) {
        item.decisaoHumana = decisaoLimpa;
      }
      inbox.ultima_atualizacao = agora;
      escreverJsonAtomico(path.join(rootDir, '.agents', 'inbox.json'), inbox);
    }

    const proximoPasso = decisaoLimpa || handoffAtual.proximo_passo_exato || item?.texto || '';
    const registroDecisao = decisaoLimpa
      ? `Decisão humana registrada para retomada (${idAlvo}): ${decisaoLimpa}`
      : `Item ${idAlvo} re-enfileirado para retomada via Handoff Interativo.`;

    handoffAtualizado = gravarHandoff(rootDir, {
      tarefa_id: idAlvo,
      estado: 'ocioso',
      proximo_passo_exato: proximoPasso,
      decisoes_tomadas: [...decisoesAnteriores, registroDecisao].slice(-12),
      failed_attempts: [],
      locked_by: null,
      lock_expira_em: null
    });
  }

  return {
    ok: true,
    acao: acaoNorm,
    tarefaId: idAlvo,
    safePointConfirmado,
    handoff: handoffAtualizado,
    inbox,
    contexto: obterContextoHandoff(rootDir)
  };
}
