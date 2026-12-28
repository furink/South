// Painel de Lotes do /planejar-goal no escritório virtual (Nível 0, somente perfil enterprise).
// Leitura e regras em ../lib/lotes.mjs; aqui ficam cache, observação de arquivos e disparo.
import fs from 'node:fs';
import path from 'node:path';
import { DIR_LOTES, LoteError, listarPlanos, obterBranchAtual, verificarInicio } from '../lib/lotes.mjs';
import { resolverConfigQa } from './qa_homologacao.mjs';

export const TRAVA_DISPARO_MS = 2 * 60 * 1000;

const ACAO_POR_STATUS = {
  pendente: 'executar',
  em_execucao: 'retomar',
  pausado: 'retomar',
  em_testes: 'reexecutar',
  concluido: 'reexecutar',
};
const OPCAO_POR_ACAO = { executar: '', retomar: ' --retomar', reexecutar: ' --reexecutar' };
const RE_ARQUIVO_RELEVANTE = /(^|\/)(checklist_master|registro_ideias|registro_correcoes|especificacao)\.md$|^planos\/lotes(\/|$)|^recursos_implementados\//;

export class DisparoError extends Error {
  constructor(erro, statusHttp = 409) {
    super(erro);
    this.name = 'DisparoError';
    this.statusHttp = statusHttp;
  }
}

function comandoLotes(rootDir) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    if (pkg.scripts?.['harness:lotes']) return 'npm run harness:lotes --';
  } catch {}
  return 'node .agents/bin/nexus.mjs lotes';
}

/** Instrução curta: o prompt completo permanece no documento do plano. */
export function montarPromptLote({ docsDir, arquivo, numero, acao, comando }) {
  const caminho = path.posix.join(docsDir.replace(/\\/g, '/'), DIR_LOTES.replace(/\\/g, '/'), arquivo);
  const inicio = { executar: 'Execute', retomar: 'Retome', reexecutar: 'Reexecute' }[acao];
  return [
    `${inicio} o Lote ${numero} do plano ${caminho}.`,
    `Comece por \`${comando} iniciar ${arquivo} --lote ${numero}${OPCAO_POR_ACAO[acao]}\` e pare se houver recusa.`,
    ...(acao === 'retomar' ? ['Verifique o que já foi feito antes de continuar, para não repetir trabalho.'] : []),
    ...(acao === 'reexecutar' ? ['A reexecução foi confirmada pelo usuário no painel de lotes.'] : []),
    'Depois, siga integralmente a seção "Prompt" desse lote (o início já estará registrado).',
  ].join('\n');
}

export function criarGerenciadorLotes({
  rootDir,
  enableWatchers = true,
  onLotesUpdate = () => {},
  obterBranch = () => obterBranchAtual(rootDir),
  travaMs = TRAVA_DISPARO_MS,
} = {}) {
  const cfg = resolverConfigQa(rootDir);
  const disparos = new Map();
  const timersTrava = new Set();
  let watcher = null;
  let rootWatcher = null;
  let watchFileAtivo = false;
  let debounce = null;
  let cache = null;
  const checklistPath = path.join(cfg.docsAbs || '', 'checklist_master.md');

  const assinatura = (lote) => `${lote.status}|${lote.iniciadoEm}|${lote.concluidoEm}`;

  function disparoAtivo(chave, lote) {
    const d = disparos.get(chave);
    if (!d) return false;
    if (Date.now() < d.ate && d.assinatura === assinatura(lote)) return true;
    disparos.delete(chave);
    return false;
  }

  function montarLote(plano, lote, branchAtual, comando) {
    const acao = plano.valido ? ACAO_POR_STATUS[lote.status] ?? null : null;
    let impedimento = null;
    if (!plano.valido) impedimento = 'Corrija o plano antes de executar.';
    else {
      try {
        verificarInicio(plano, lote, { branchAtual, retomar: true, reexecutar: true });
      } catch (e) {
        if (!(e instanceof LoteError)) throw e;
        impedimento = e.message;
      }
    }
    return {
      ...lote,
      acao,
      impedimento,
      disparado: disparoAtivo(`${plano.arquivo}#${lote.numero}`, lote),
      instrucao: montarPromptLote({ docsDir: cfg.docsDir, arquivo: plano.arquivo, numero: lote.numero, acao: acao ?? 'executar', comando }),
    };
  }

  function obterEstado({ forcar = false } = {}) {
    if (!cfg.habilitado) return { habilitado: false, branchAtual: '', planos: [] };
    if (cache && !forcar) return cache;
    // Sem checklist não há de onde calcular o status (projeto ainda sem documentação).
    if (!fs.existsSync(path.join(cfg.docsAbs, 'checklist_master.md'))) return { habilitado: true, branchAtual: '', planos: [] };
    const planos = listarPlanos(cfg.docsAbs);
    const branchAtual = planos.length ? obterBranch() : '';
    const comando = comandoLotes(rootDir);
    cache = {
      habilitado: true,
      branchAtual,
      planos: planos.map((p) => ({
        ...p,
        caminho: path.posix.join(cfg.docsDir, 'planos/lotes', p.arquivo),
        lotes: p.lotes.map((l) => montarLote(p, l, branchAtual, comando)),
      })),
    };
    return cache;
  }

  function notificar() {
    try {
      onLotesUpdate(obterEstado({ forcar: true }));
    } catch (e) {
      console.error(`[lotes] Falha ao atualizar o painel: ${e.message}`);
    }
  }

  /**
   * Reavalia as travas com dados atuais e entrega a instrução por `enviar`.
   * `enviar` devolve { enviado, ... }; só o envio efetivo ativa a trava contra disparo duplicado.
   */
  function executar({ arquivo, lote: numero, acao, confirmado = false }, enviar) {
    const estado = obterEstado({ forcar: true });
    if (!estado.habilitado) throw new DisparoError('O painel de lotes está disponível apenas em projetos com governança completa.', 403);
    const lote = estado.planos.find((p) => p.arquivo === arquivo)?.lotes.find((l) => l.numero === numero);
    if (!lote) throw new DisparoError('Lote não encontrado. Atualize o painel.', 404);
    if (lote.impedimento) throw new DisparoError(lote.impedimento);
    if (lote.acao !== acao) throw new DisparoError(`A situação do Lote ${numero} mudou para ${lote.statusLabel}. Confira o painel e tente de novo.`);
    if (acao === 'reexecutar' && confirmado !== true) throw new DisparoError('Confirme a reexecução deste lote.', 400);
    if (lote.disparado) throw new DisparoError(`O Lote ${numero} acabou de ser enviado. Aguarde o início do trabalho.`);

    const envio = enviar(lote.instrucao);
    if (envio.enviado) {
      disparos.set(`${arquivo}#${numero}`, { ate: Date.now() + travaMs, assinatura: assinatura(lote) });
      const t = setTimeout(() => {
        timersTrava.delete(t);
        notificar();
      }, travaMs + 50);
      t.unref?.();
      timersTrava.add(t);
      notificar();
    }
    return { ...envio, prompt: lote.instrucao };
  }

  function agendarNotificacao() {
    clearTimeout(debounce);
    debounce = setTimeout(notificar, 200);
  }

  function onChecklistStat(curr, prev) {
    if (curr.mtimeMs !== prev.mtimeMs || curr.ino !== prev.ino || curr.size !== prev.size) {
      agendarNotificacao();
    }
  }

  if (enableWatchers && cfg.habilitado && fs.existsSync(cfg.docsAbs)) {
    try {
      // Observa o diretório: gravações atômicas trocam o arquivo e encerrariam um watcher por arquivo.
      watcher = fs.watch(cfg.docsAbs, { recursive: true }, (_ev, nome) => {
        if (nome && !RE_ARQUIVO_RELEVANTE.test(String(nome).replace(/\\/g, '/'))) return;
        agendarNotificacao();
      });
      watcher.on('error', () => {});
    } catch {
      watcher = null;
    }

    if (process.platform === 'linux') {
      try {
        // No Linux, o watch recursivo em user-space pode perder renomeações atômicas no diretório raiz.
        rootWatcher = fs.watch(cfg.docsAbs, (_ev, nome) => {
          if (nome && !RE_ARQUIVO_RELEVANTE.test(String(nome).replace(/\\/g, '/'))) return;
          agendarNotificacao();
        });
        rootWatcher.on('error', () => {});
      } catch {
        rootWatcher = null;
      }
    }

    fs.watchFile(checklistPath, { interval: 400 }, onChecklistStat);
    watchFileAtivo = true;
  }

  return {
    obterEstado,
    executar,
    dispose() {
      clearTimeout(debounce);
      for (const t of timersTrava) clearTimeout(t);
      watcher?.close();
      watcher = null;
      rootWatcher?.close();
      rootWatcher = null;
      if (watchFileAtivo) {
        fs.unwatchFile(checklistPath, onChecklistStat);
        watchFileAtivo = false;
      }
    },
  };
}
