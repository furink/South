// Bounded Ralph Loop (Nível 0). Uso: npm run nexus:ralph [-- --max-items N --max-retries 3 --item INB-001 --dry-run --worktree --keep-worktree --runner cli|assisted|vsix_assisted --provider antigravity|claude|cursor --allow-protected --scope a/,b/]
// Cada iteração invoca uma sessão LIMPA do agente via agent_runner e valida com harness:loop.
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { executarRalph, montarPrompt } from './lib/ralph_core.mjs';
import { lerJson, gravarHandoff, lerHandoff } from './lib/handoff.mjs';
import { resolverExecucaoRunner, obterEnvRunner } from './lib/agent_runner.mjs';
import { carregarPolitica, verificarBranch, branchAtual, intersecarWriteScopes } from './lib/blast_radius.mjs';
import { carregarCracha } from './lib/crachas.mjs';
import { carregarNexusConfig } from './lib/stack_adapters.mjs';
import { limparLiveLog, registrarEventoRalphLive, removerAnsi, extrairProgressoDeLinha } from './lib/ralph_live.mjs';
import { criarWorktreeTemporario, limparWorktreeTemporario } from './lib/ralph_worktree.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_RAIZ = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin')
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');
const RAIZ = process.env.NEXUS_ROOT_DIR?.trim()
  ? path.resolve(process.env.NEXUS_ROOT_DIR.trim())
  : DEFAULT_RAIZ;

function criarLeitorLinhas(canal, onLinha) {
  let buffer = '';
  return {
    push(chunk) {
      buffer += removerAnsi(chunk.toString('utf8'));
      const partes = buffer.split('\n');
      buffer = partes.pop() ?? '';
      for (const linha of partes) {
        if (linha.trim().length > 0) onLinha?.(canal, linha);
      }
    },
    flush() {
      if (buffer.trim().length > 0) {
        onLinha?.(canal, buffer);
      }
      buffer = '';
    },
  };
}

/**
 * Executa comando do agente fazendo tee de stdout/stderr para o terminal e callback ao vivo (Nível 0).
 */
export function rodar(cmd, stdin, timeoutMs = 30 * 60 * 1000, { cwd = RAIZ, onLinha = null, espelharTerminal = true } = {}) {
  return new Promise((resolve) => {
    const p = spawn(cmd, { cwd, env: obterEnvRunner(process.env), shell: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const leitorOut = criarLeitorLinhas('stdout', onLinha);
    const leitorErr = criarLeitorLinhas('stderr', onLinha);
    let encerrado = false;

    const t = setTimeout(() => {
      try { p.kill(); } catch { /* ignore */ }
    }, timeoutMs);

    p.stdout?.on('data', (chunk) => {
      if (espelharTerminal) process.stdout.write(chunk);
      leitorOut.push(chunk);
    });
    p.stderr?.on('data', (chunk) => {
      if (espelharTerminal) process.stderr.write(chunk);
      leitorErr.push(chunk);
    });

    if (stdin) p.stdin?.end(stdin);
    else p.stdin?.end();

    p.on('close', (code) => {
      if (encerrado) return;
      encerrado = true;
      clearTimeout(t);
      leitorOut.flush();
      leitorErr.flush();
      resolve({ code: code ?? 1 });
    });
    p.on('error', () => {
      if (encerrado) return;
      encerrado = true;
      clearTimeout(t);
      leitorOut.flush();
      leitorErr.flush();
      resolve({ code: 127 });
    });
  });
}

function saidaCapturada(cmd, cwd = RAIZ) {
  return new Promise((resolve) => {
    const p = spawn(cmd, { cwd, shell: true });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => resolve({ code, out }));
  });
}

const isModoAssistido = (modo) => modo === 'assisted' || modo === 'vsix_assisted';

async function main() {
  const args = process.argv.slice(2);
  const val = (f) => { const i = args.indexOf(f); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null; };
  const config = carregarNexusConfig(RAIZ);
  const politica = carregarPolitica(config);
  const providerOverride = val('--provider');
  const modoOverride = val('--runner');
  const dryRun = args.includes('--dry-run');
  const usarWorktree = args.includes('--worktree');
  const manterWorktree = args.includes('--keep-worktree');
  const permitirProtegida = args.includes('--allow-protected');

  let worktreeInfo = null;
  let workDir = RAIZ;

  if (!dryRun && usarWorktree) {
    const lockBranch = verificarBranch(branchAtual(RAIZ), politica, { permitirProtegida });
    if (!lockBranch.ok) {
      const bloqueado = { resultado: 'bloqueado', motivo: 'protected_branch', detalhe: lockBranch.motivo, processados: [] };
      console.log(JSON.stringify(bloqueado));
      process.exit(8);
    }
    worktreeInfo = criarWorktreeTemporario(RAIZ);
    workDir = worktreeInfo.worktreeDir;
  }

  const ARQ_PROMPT = path.join(workDir, '.agents/ralph_prompt.md');

  let contextoAtual = { id: null, tentativa: 1, tier: null, model: null };

  const registrarLinhaLive = (canal, linha) => {
    registrarEventoRalphLive(RAIZ, {
      tipo: canal === 'stderr' ? 'stderr' : 'stdout',
      id: contextoAtual.id,
      tentativa: contextoAtual.tentativa,
      linha,
    });
    if (canal === 'stdout') {
      const prog = extrairProgressoDeLinha(linha);
      if (prog) {
        registrarEventoRalphLive(RAIZ, {
          tipo: 'evento',
          evento: 'progresso',
          id: contextoAtual.id,
          tentativa: contextoAtual.tentativa,
          ...prog,
          origem: 'stdout',
        });
      }
    }
  };

  const executarAgente = async (prompt, item, ctx = { tentativa: 1 }) => {
    fs.writeFileSync(ARQ_PROMPT, prompt);
    const pers = item.personaSugerida || 'AGT-001';
    contextoAtual = {
      id: item.id,
      tentativa: ctx?.tentativa || 1,
      tier: ctx?.tier || null,
      model: ctx?.model || null,
    };
    const agtStatusPath = path.join(__dirname, 'agt_status.mjs');
    await saidaCapturada(`"${process.execPath}" "${agtStatusPath}" --root "${RAIZ}" --id ${pers} --status codificando --tarefa "${item.id}" --origem manual`);
    const exec = resolverExecucaoRunner({
      config,
      item,
      tentativa: ctx?.tentativa || 1,
      providerOverride,
      modoOverride,
      promptFile: '.agents/ralph_prompt.md',
    });
    if (isModoAssistido(exec.modo)) {
      console.log(JSON.stringify({
        ralph: 'PREPARADO',
        modo: exec.modo,
        provider: exec.provider,
        tier: exec.tier,
        model: exec.model,
        item: item.id,
        prompt: '.agents/ralph_prompt.md',
        handoff: '.agents/handoff.json',
        fallbackComando: exec.fallbackComando,
        instrucao: 'Abra uma sessão limpa, cole o prompt e rode novamente com --item após concluir.',
      }));
      return { code: 99 };
    }
    return rodar(exec.comando, prompt, exec.timeoutMs, { cwd: workDir, onLinha: registrarLinhaLive });
  };

  const verificar = async (item) => {
    const extra = args.includes('--allow-protected') ? ' --allow-protected' : '';
    const loopPath = path.join(__dirname, 'harness_loop.mjs');
    const r = await saidaCapturada(`"${process.execPath}" "${loopPath}" --root "${workDir}" --tarefa ${item.id}${extra}`, workDir);
    const saidaLimpa = removerAnsi(r.out).trim();
    if (saidaLimpa) {
      for (const l of saidaLimpa.split('\n').slice(0, 20)) {
        if (l.trim()) registrarLinhaLive(r.code === 0 ? 'stdout' : 'stderr', `[Verify-and-Heal] ${l}`);
      }
    }
    if (r.code === 0) return { ok: true };
    let falhas = [{ etapa: 'harness:loop', erro: saidaLimpa.slice(0, 200) }];
    try { falhas = JSON.parse(saidaLimpa.split(/\r?\n/).pop()).falhas || falhas; } catch { /* mantém padrão */ }
    return { ok: false, falhas };
  };

  if (!dryRun) {
    const inbox = lerJson(path.join(workDir, '.agents/inbox.json'), { itens: [] });
    const alvoId = val('--item');
    const fila = inbox.itens.filter((i) => i.status === 'pendente').reverse();
    const proximo = alvoId ? fila.find((i) => i.id === alvoId) : fila[0];
    if (proximo) {
      const execInicial = resolverExecucaoRunner({
        config,
        item: proximo,
        tentativa: 1,
        providerOverride,
        modoOverride,
        promptFile: '.agents/ralph_prompt.md',
      });
      if (isModoAssistido(execInicial.modo)) {
        const h = gravarHandoff(workDir, {
          tarefa_id: proximo.id,
          persona: proximo.personaSugerida,
          tier: execInicial.tier,
          estado: 'aguardando_sessao',
          proximo_passo_exato: lerHandoff(workDir).proximo_passo_exato || proximo.texto,
        });
        const crachaProximo = carregarCracha(workDir, proximo.personaSugerida || 'AGT-001', { config });
        const escopoProximo = crachaProximo?.writeScope !== null && crachaProximo?.writeScope !== undefined
          ? intersecarWriteScopes(politica.writeScope, crachaProximo.writeScope)
          : politica.writeScope;
        fs.writeFileSync(ARQ_PROMPT, montarPrompt(workDir, proximo, h, escopoProximo, config, { cracha: crachaProximo }));
        console.log(JSON.stringify({
          ralph: 'PREPARADO',
          modo: execInicial.modo,
          provider: execInicial.provider,
          tier: execInicial.tier,
          model: execInicial.model,
          item: proximo.id,
          worktree: usarWorktree ? workDir : null,
          prompt: '.agents/ralph_prompt.md',
          handoff: '.agents/handoff.json',
          fallbackComando: execInicial.fallbackComando,
        }));
        process.exit(0);
      }
    }

    limparLiveLog(RAIZ);
    registrarEventoRalphLive(RAIZ, {
      tipo: 'evento',
      evento: 'inicio_run',
      provider: providerOverride || config?.agentRunner?.activeProvider || 'antigravity',
      worktree: usarWorktree,
    });
  }

  const num = (f, d) => Number(val(f) ?? d);
  let r;
  let limpezaWorktree = null;
  try {
    r = await executarRalph({
      cwd: workDir,
      config,
      executarAgente,
      verificar,
      maxItens: num('--max-items', Infinity),
      maxRetries: num('--max-retries', config.ralph?.maxRetries ?? 3),
      permitirProtegida: permitirProtegida || usarWorktree,
      escopos: val('--scope')?.split(',') || null,
      itemId: val('--item'),
      dryRun,
      exigirEntrega: true,
      aoEvento: (ev) => {
        if (!dryRun) {
          registrarEventoRalphLive(RAIZ, { tipo: 'evento', ...ev });
        }
      },
    });
  } finally {
    if (worktreeInfo) {
      limpezaWorktree = limparWorktreeTemporario(worktreeInfo, { manterWorktree });
    }
  }

  if (!dryRun) {
    registrarEventoRalphLive(RAIZ, {
      tipo: 'evento',
      evento: 'fim_run',
      resultado: r.resultado,
      motivo: r.motivo || null,
      processados: r.processados?.length || 0,
      ...(limpezaWorktree ? { worktree: limpezaWorktree } : {}),
    });
  }

  if (!dryRun) {
    const agtStatusPath = path.join(__dirname, 'agt_status.mjs');
    await saidaCapturada(`"${process.execPath}" "${agtStatusPath}" --root "${RAIZ}" --liberar`);
  }
  if (dryRun && usarWorktree) {
    console.log(JSON.stringify({ ...r, worktree: true }));
    process.exit(r.resultado === 'ok' ? 0 : 7);
  }
  if (limpezaWorktree?.branchPreservada) {
    console.log(`🌿 Branch isolada preservada com alterações: ${limpezaWorktree.branchPreservada}`);
  }
  console.log(r.resultado === 'ok' ? `✅ RALPH_OK ${r.processados.length} item(ns)` : JSON.stringify(r));
  process.exit(r.resultado === 'ok' ? 0 : r.resultado === 'pausado' ? 7 : 8);
}

const isEntrypoint = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isEntrypoint) {
  await main();
}
