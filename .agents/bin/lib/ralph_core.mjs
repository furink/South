// Núcleo do Bounded Ralph Loop (Nível 0): uma sessão limpa do agente por item da Inbox.
// Dependências externas (agente e verificação) são injetadas para permitir teste determinístico.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { carregarPolitica, verificarBranch, verificarEscopo, intersecarWriteScopes, branchAtual, arquivosAlterados } from './blast_radius.mjs';
import { carregarCracha } from './crachas.mjs';
import { criarSafePoint, reverterSafePoint, confirmarSafePoint } from '../safe_point.mjs';
import { lerJson, escreverJsonAtomico, lerHandoff, gravarHandoff, adquirirLock, liberarLock, registrarFalha, instrucaoAntiRepeticao, iniciarTarefa } from './handoff.mjs';
import { resolverTierTentativa, resolverExecucaoRunner } from './agent_runner.mjs';
import { resolverConfigProjeto, resolverStackAdapter, resolverComandosStack } from './stack_adapters.mjs';
import { isPausaRalphSolicitada, cancelarPausaRalph } from './ralph_live.mjs';
import { coletarSnapshot, formatarSnapshotTexto } from '../harness_snapshot.mjs';

const INBOX = '.agents/inbox.json';
const PITFALLS = '.agents/memory/pitfalls.md';

function assinaturaArquivo(cwd, relPath) {
  const abs = path.join(cwd, relPath);
  try {
    const st = fs.lstatSync(abs);
    if (st.isSymbolicLink()) {
      return `symlink:${fs.readlinkSync(abs)}`;
    }
    if (!st.isFile()) {
      return `dir:${st.mode}`;
    }
    const hash = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    return `file:${hash}`;
  } catch (e) {
    if (e?.code === 'ENOENT') return 'missing';
    return `err:${e?.code || 'unknown'}`;
  }
}

export function capturarAssinaturasArquivos(cwd, arquivos = []) {
  const mapa = new Map();
  for (const rel of arquivos) {
    mapa.set(rel, assinaturaArquivo(cwd, rel));
  }
  return mapa;
}

export function detectarArquivosAlteradosNaIteracao(cwd, assinaturasAntes, alteradosDepois = []) {
  const depoisSet = new Set(alteradosDepois);
  const modificados = [];
  for (const rel of alteradosDepois) {
    if (!assinaturasAntes.has(rel)) {
      modificados.push(rel);
      continue;
    }
    if (assinaturasAntes.get(rel) !== assinaturaArquivo(cwd, rel)) {
      modificados.push(rel);
    }
  }
  for (const [rel, sigAntes] of assinaturasAntes.entries()) {
    if (!depoisSet.has(rel) && sigAntes !== assinaturaArquivo(cwd, rel)) {
      modificados.push(rel);
    }
  }
  return modificados;
}
const CABECALHO_PITFALLS = `# Memória Episódica — Armadilhas Conhecidas (pitfalls)

Lições aprendidas permanentes do projeto. Cada entrada tem escopo de caminho para injeção seletiva
(só carregar as entradas cujo \`scope\` casa com os arquivos da tarefa). Limite: ver \`tokenBudget.pitfallsMaxEntries\`
em \`.agents/nexus.config.json\`.

Formato: \`- [scope: <caminho/prefixo>] <lição curta>\`
`;

export function avaliarOrcamentoPitfalls(totalEntradas, maxEntries = 40, limiteAlertaRatio = 0.8) {
  const total = Number.isFinite(Number(totalEntradas)) ? Math.max(0, Number(totalEntradas)) : 0;
  const max = Number.isFinite(Number(maxEntries)) && Number(maxEntries) > 0 ? Number(maxEntries) : 40;
  const percentual = Math.round((total / max) * 1000) / 10;
  const excedeuLimite = total > max;
  const alertaPoda = !excedeuLimite && total > max * limiteAlertaRatio;
  let mensagem = null;
  if (excedeuLimite) {
    mensagem = `Pitfalls excedeu limite: ${total}/${max} entradas (${percentual}%). Execute poda em .agents/memory/pitfalls.md.`;
  } else if (alertaPoda) {
    mensagem = `⚠️ Poda sugerida em .agents/memory/pitfalls.md: ${total}/${max} entradas (${percentual}% > 80%).`;
  }
  return {
    ok: !excedeuLimite,
    totalEntradas: total,
    maxEntries: max,
    percentual,
    alertaPoda,
    excedeuLimite,
    mensagem,
  };
}

function normalizarTextoPitfall(txt) {
  return String(txt || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9/_-]+/g, ' ')
    .trim();
}

export function derivarEscopoPitfall(arquivos = [], escopos = []) {
  const ignorados = [
    '.agents/handoff.json',
    '.agents/inbox.json',
    '.agents/safe_point.json',
    '.agents/ralph_prompt.md',
    '.agents/ralph.pause',
    '.agents/estado.json',
  ];
  const validos = (Array.isArray(arquivos) ? arquivos : [])
    .map((f) => String(f || '').replace(/\\/g, '/').replace(/^\.\//, ''))
    .filter((f) => f && !ignorados.includes(f) && !f.startsWith('.agents/logs/') && !f.startsWith('.agents/locks/'));

  for (const rel of validos) {
    const partes = rel.split('/').filter(Boolean);
    if (partes.length >= 3 && ['src', 'scripts', 'tests', 'app', 'resources', 'extensions'].includes(partes[0])) {
      return `${partes[0]}/${partes[1]}`;
    }
    if (partes.length >= 2) {
      return partes[0];
    }
  }

  const escopoLimpo = (Array.isArray(escopos) ? escopos : [])
    .map((e) => String(e || '').replace(/\\/g, '/').replace(/\/+$/, '').trim())
    .find(Boolean);
  return escopoLimpo || 'geral';
}

export function registrarPitfallM3(cwd, { scope = 'geral', erroAnterior = '', tarefaId = '', maxEntries = 40 } = {}) {
  const f = path.join(cwd, PITFALLS);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  if (!fs.existsSync(f)) {
    fs.writeFileSync(f, `${CABECALHO_PITFALLS}\n`, 'utf8');
  }
  const conteudo = fs.readFileSync(f, 'utf8');
  const entradas = conteudo.split(/\r?\n/).filter((l) => /^- \[scope:\s*[^\]]+\]/.test(l));

  const scopeNorm = String(scope || 'geral').replace(/[\r\n\]]+/g, '').replace(/\/+$/, '').trim() || 'geral';
  const erroLimpo = String(erroAnterior || 'falha em tentativa anterior')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  const sufixoTarefa = tarefaId ? ` [${String(tarefaId).trim()}]` : '';
  const entrada = `- [scope: ${scopeNorm}] Evitar recorrência após retry: ${erroLimpo}${sufixoTarefa}`;

  const scopeChave = normalizarTextoPitfall(scopeNorm);
  const erroChave = normalizarTextoPitfall(erroLimpo);
  const linhaBaseChave = normalizarTextoPitfall(`- [scope: ${scopeNorm}] Evitar recorrência após retry: ${erroLimpo}`);

  const duplicado = entradas.some((linha) => {
    const m = linha.match(/^- \[scope:\s*([^\]]+)\]\s*(.+)$/);
    if (!m) return false;
    const scExist = normalizarTextoPitfall(m[1]);
    const bodyExist = normalizarTextoPitfall(m[2].replace(/\[[^\]]+\]\s*$/, ''));
    if (scExist !== scopeChave) return false;
    if (erroChave && bodyExist.includes(erroChave)) return true;
    return normalizarTextoPitfall(`${m[1]} ${m[2].replace(/\[[^\]]+\]\s*$/, '')}`) === normalizarTextoPitfall(linhaBaseChave.replace(/^scope /, ''));
  });

  if (duplicado) {
    return {
      registrado: false,
      motivo: 'duplicado',
      entrada,
      scope: scopeNorm,
      totalEntradas: entradas.length,
      orcamento: avaliarOrcamentoPitfalls(entradas.length, maxEntries),
    };
  }

  if (entradas.length >= maxEntries) {
    return {
      registrado: false,
      motivo: 'limite_atingido',
      sugerida: entrada,
      scope: scopeNorm,
      totalEntradas: entradas.length,
      orcamento: avaliarOrcamentoPitfalls(entradas.length, maxEntries),
    };
  }

  const sep = conteudo.length === 0 || conteudo.endsWith('\n') ? '' : '\n';
  fs.writeFileSync(f, `${conteudo}${sep}${entrada}\n`, 'utf8');
  const totalDepois = entradas.length + 1;
  return {
    registrado: true,
    entrada,
    scope: scopeNorm,
    totalEntradas: totalDepois,
    orcamento: avaliarOrcamentoPitfalls(totalDepois, maxEntries),
  };
}

export function pitfallsPorEscopo(cwd, escopos) {
  const f = path.join(cwd, PITFALLS);
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split(/\r?\n/)
    .filter((l) => l.startsWith('- [scope:'))
    .filter((l) => escopos.some((e) => { const m = l.match(/\[scope:\s*([^\]]+)\]/); return m && (e.startsWith(m[1].trim()) || m[1].trim().startsWith(e)); }));
}

export function montarPrompt(cwd, item, handoff, escopos, config = {}, opcoes = {}) {
  const pit = pitfallsPorEscopo(cwd, escopos);
  const neg = instrucaoAntiRepeticao(handoff);
  const criteriosLista = Array.isArray(item.criterios_aceite)
    ? item.criterios_aceite
    : (typeof item.criterios_aceite === 'string' && item.criterios_aceite.trim() ? [item.criterios_aceite.trim()] : []);
  const criterios = criteriosLista.map((c) => `- ${c}`).join('\n');
  const totalSugerido = criteriosLista.length > 0 ? String(criteriosLista.length) : 'Y';
  const temManifesto = Boolean(config && (config.projectName || config.projectStack || config.profile || config.docsDir || config.uiSourceDir || config.stackAdapters));
  const projeto = resolverConfigProjeto(config);
  const adapter = resolverStackAdapter(config);
  const comandos = resolverComandosStack(adapter);
  const isLite = projeto.profile === 'lite';
  const contextoProjeto = temManifesto
    ? [
      [
        projeto.projectName ? `Projeto: ${projeto.projectName}` : null,
        `Stack: ${adapter.stack}`,
        projeto.docsDir ? `Docs: ${projeto.docsDir}` : null,
        projeto.uiSourceDir ? `UI: ${projeto.uiSourceDir}` : null,
        `Perfil: ${projeto.profile}`,
      ].filter(Boolean).join(' | '),
      `Stack Adapter (${adapter.stack}): lint=\`${comandos.lint || '-'}\` | test=\`${comandos.test || '-'}\` | build=\`${comandos.build || '-'}\``,
    ].join('\n')
    : '';
  let blocoSnapshot = '';
  if (opcoes?.incluirSnapshot !== false) {
    if (typeof opcoes?.snapshot === 'string' && opcoes.snapshot.trim()) {
      blocoSnapshot = opcoes.snapshot.trim();
    } else if (opcoes?.snapshot && typeof opcoes.snapshot === 'object') {
      blocoSnapshot = formatarSnapshotTexto(opcoes.snapshot, { compacto: true });
    } else if (opcoes?.incluirSnapshot === true || config?.ralph?.incluirSnapshot === true) {
      try {
        const snap = coletarSnapshot({
          rootDir: cwd,
          maxCommits: opcoes?.maxCommits ?? config?.ralph?.snapshotMaxCommits ?? 3,
          maxStatus: opcoes?.maxStatus ?? config?.ralph?.snapshotMaxStatus ?? 15,
          execFileSyncFn: opcoes?.execFileSyncFn,
        });
        blocoSnapshot = formatarSnapshotTexto(snap, { compacto: true });
      } catch {
        blocoSnapshot = '';
      }
    }
  }
  const guardaExecucao = isLite
    ? 'Não faça push, não instale pacotes.'
    : 'Não faça push, não instale pacotes, não conclua recurso sem homologação (pare em `🧪 Em Testes`).';
  const cracha = opcoes?.cracha !== undefined
    ? opcoes.cracha
    : carregarCracha(cwd, item.personaSugerida || 'AGT-001', { config });
  const blocoPersona = cracha?.regrasCurtas?.length
    ? [
      `## Regras da Persona (${cracha.id}${cracha.nome ? ` ${cracha.nome}` : ''})`,
      ...cracha.regrasCurtas.map((r) => `- ${r}`),
    ].join('\n')
    : '';
  return [
    `# Sessão limpa — Ralph Loop (${item.id}, persona ${item.personaSugerida || 'AGT-001'})`,
    'Leia `.agents/AGENTS.md`. Execute SOMENTE esta entrega, atualize `.agents/handoff.json` (subtarefas_concluidas, arquivos_modificados, decisoes_tomadas, proximo_passo_exato) e encerre.',
    `Progresso ao vivo: nos marcos principais (4–6x por tarefa), rode \`npm run ralph:progress -- --passo X --total ${totalSugerido} --etapa "<etapa>"\` (ou imprima \`[RALPH_PROGRESS] X/${totalSugerido} | <etapa>\`).`,
    'Se encontrar bloqueio (ex.: Write Jail / arquivo fora do escopo, dependência externa ou decisão humana necessária), NÃO encerre em silêncio: grave `estado: "bloqueada"` ou `"aguardando_humano"` e o motivo em `proximo_passo_exato` no `.agents/handoff.json` antes de sair.',
    guardaExecucao,
    contextoProjeto ? `\n## Contexto do Projeto & Stack\n${contextoProjeto}` : '',
    blocoPersona ? `\n${blocoPersona}` : '',
    blocoSnapshot ? `\n## Snapshot do Repositório (Nível 0)\n${blocoSnapshot}` : '',
    `\n## Tarefa (${item.tipo || 'demanda'})\n${item.texto}`,
    criterios ? `\n## Critérios de aceite\n${criterios}` : '',
    handoff.proximo_passo_exato && handoff.proximo_passo_exato !== item.texto ? `\n## Próximo passo exato\n${handoff.proximo_passo_exato}` : '',
    neg ? `\n## Anti-repetição (M1)\n${neg}` : '',
    pit.length ? `\n## Armadilhas do escopo (M3)\n${pit.join('\n')}` : '',
    `\nEscopos de escrita: ${escopos.join(', ')}`,
  ].filter(Boolean).join('\n');
}

function atualizarItem(cwd, id, status, extra = {}) {
  const f = path.join(cwd, INBOX);
  const inbox = lerJson(f, { itens: [] });
  const it = inbox.itens.find((i) => i.id === id);
  if (!it) return;
  Object.assign(it, { status, atualizado_em: new Date().toISOString(), ...extra });
  inbox.ultima_atualizacao = it.atualizado_em;
  escreverJsonAtomico(f, inbox);
}

function logRun(cwd, reg) {
  try {
    const f = path.join(cwd, '.agents/logs/harness_runs.jsonl');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.appendFileSync(f, JSON.stringify({ ts: new Date().toISOString(), tipo: 'ralph', ...reg }) + '\n');
  } catch { /* best-effort */ }
}

const exigeHumano = (it) => it.requer_humano === true || it.status === 'aguardando_humano';

/**
 * @param {object} o
 * @param {string} o.cwd
 * @param {object} o.config nexus.config.json
 * @param {(prompt:string,item:object,ctx:object)=>Promise<{code:number}>} o.executarAgente
 * @param {(item:object,ctx:object)=>Promise<{ok:boolean,falhas?:any[]}>} o.verificar
 */
export async function executarRalph({ cwd, config = {}, executarAgente, verificar, maxItens = Infinity, maxRetries = 3, permitirProtegida = false, escopos = null, itemId = null, dryRun = false, exigirEntrega = false, incluirSnapshot = undefined, aoEvento = () => {} }) {
  const politicaInicial = carregarPolitica(config, { rootDir: cwd });
  const lockBranch = verificarBranch(branchAtual(cwd), politicaInicial, { permitirProtegida });
  if (!lockBranch.ok) return { resultado: 'bloqueado', motivo: 'protected_branch', detalhe: lockBranch.motivo, processados: [] };
  if (!dryRun && !adquirirLock(cwd)) return { resultado: 'bloqueado', motivo: 'lock_ativo', processados: [] };

  const processados = [];
  try {
    while (processados.length < maxItens) {
      const inbox = lerJson(path.join(cwd, INBOX), { itens: [] });
      const fila = inbox.itens.filter((i) => ['pendente', 'em_execucao'].includes(i.status) || exigeHumano(i)).reverse(); // mais antigo primeiro
      const item = itemId ? fila.find((i) => i.id === itemId) : fila.find((i) => !processados.some((p) => p.id === i.id));
      if (!item) {
        if (!dryRun && isPausaRalphSolicitada(cwd)) cancelarPausaRalph(cwd);
        break;
      }

      const restantesFila = itemId ? 1 : fila.filter((i) => !processados.some((p) => p.id === i.id)).length;
      const totalFila = Number.isFinite(maxItens)
        ? Math.min(maxItens, processados.length + restantesFila)
        : processados.length + restantesFila;
      const indiceAtual = processados.length + 1;

      if (!dryRun && isPausaRalphSolicitada(cwd)) {
        cancelarPausaRalph(cwd);
        gravarHandoff(cwd, { estado: 'pausado', tarefa_id: item.id, proximo_passo_exato: item.texto });
        aoEvento({
          evento: 'circuit_breaker',
          motivo: 'pausa_solicitada',
          id: item.id,
          persona: item.personaSugerida || 'AGT-001',
          indice: indiceAtual,
          total: totalFila,
        });
        return { resultado: 'pausado', motivo: 'pausa_solicitada', processados };
      }

      const cfgDisco = lerJson(path.join(cwd, '.agents/nexus.config.json'), null);
      const configItem = cfgDisco ? { ...config, ...cfgDisco } : config;
      const projeto = resolverConfigProjeto(configItem);
      const adapterBruto = resolverStackAdapter(configItem);
      const comandos = resolverComandosStack(adapterBruto);
      const adapter = {
        ...adapterBruto,
        lint: comandos.lint,
        test: comandos.test,
        build: comandos.build,
        testFileCmd: comandos.testFileCmd,
      };
      const politica = carregarPolitica(configItem, { rootDir: cwd });
      const escopoBase = escopos || politica.writeScope;
      const escopo = Array.isArray(item.writeScope) && item.writeScope.length > 0
        ? [...new Set([...escopoBase, ...item.writeScope])]
        : escopoBase;
      const cracha = carregarCracha(cwd, item.personaSugerida || 'AGT-001', { config: configItem });
      const escopoPersona = cracha?.writeScope ?? null;
      const escopoEfetivo = escopoPersona !== null
        ? intersecarWriteScopes(escopo, escopoPersona)
        : escopo;

      if (exigeHumano(item)) {
        atualizarItem(cwd, item.id, 'aguardando_humano');
        gravarHandoff(cwd, { tarefa_id: item.id, estado: 'aguardando_humano' });
        processados.push({ id: item.id, resultado: 'aguardando_humano' });
        aoEvento({
          evento: 'circuit_breaker',
          motivo: 'decisao_humana',
          id: item.id,
          persona: item.personaSugerida || 'AGT-001',
          indice: indiceAtual,
          total: totalFila,
        });
        return { resultado: 'pausado', motivo: 'decisao_humana', processados };
      }
      if (dryRun) {
        processados.push({
          id: item.id,
          resultado: 'dry_run',
          persona: item.personaSugerida,
          tier: resolverTierTentativa(item.tier, 1, configItem.agentRunner),
          stack: adapter.stack,
        });
        if (itemId) break;
        continue;
      }

      atualizarItem(cwd, item.id, 'em_execucao');
      iniciarTarefa(cwd, item);
      aoEvento({
        evento: 'inicio_item',
        id: item.id,
        persona: item.personaSugerida || 'AGT-001',
        texto: String(item.texto || '').slice(0, 140),
        indice: indiceAtual,
        total: totalFila,
        maxRetries,
        stack: adapter.stack,
      });
      const sp = criarSafePoint(cwd, item.id);
      let ok = false;
      let tentativas = 0;
      let tierInicial = null;
      let tierFinal = null;
      let modeloFinal = null;
      let alteradosNaTentativaVencedora = [];
      while (tentativas < maxRetries && !ok) {
        tentativas++;
        const tier = resolverTierTentativa(item.tier, tentativas, configItem.agentRunner);
        const model = (() => {
          try {
            return resolverExecucaoRunner({ config: configItem, item, tentativa: tentativas })?.model || null;
          } catch {
            return null;
          }
        })();
        if (tentativas === 1) tierInicial = tier;
        tierFinal = tier;
        modeloFinal = model;
        const h = gravarHandoff(cwd, { iteracao: tentativas, tier, estado: 'em_execucao' });
        aoEvento({
          evento: 'iteracao',
          id: item.id,
          persona: item.personaSugerida || 'AGT-001',
          tentativa: tentativas,
          maxRetries,
          tier,
          model,
          stack: adapter.stack,
          indice: indiceAtual,
          total: totalFila,
        });
        const ctxExec = { tentativa: tentativas, tier, model, stack: adapter.stack, stackAdapter: adapter, projeto };
        const assinaturasAntes = capturarAssinaturasArquivos(cwd, arquivosAlterados(cwd));
        const subtarefasAntes = (h.subtarefas_concluidas || []).length;
        const r = await executarAgente(
          montarPrompt(
            cwd,
            item,
            h,
            escopoEfetivo,
            configItem,
            { ...(incluirSnapshot !== undefined ? { incluirSnapshot } : {}), cracha },
          ),
          item,
          ctxExec,
        );
        const hPos = lerHandoff(cwd);
        if (hPos.estado === 'aguardando_humano') {
          atualizarItem(cwd, item.id, 'aguardando_humano');
          processados.push({ id: item.id, resultado: 'aguardando_humano', tentativas, tier });
          aoEvento({
            evento: 'circuit_breaker',
            motivo: 'decisao_humana',
            id: item.id,
            persona: item.personaSugerida || 'AGT-001',
            tentativa: tentativas,
            maxRetries,
            tier,
            model,
            indice: indiceAtual,
            total: totalFila,
          });
          return { resultado: 'pausado', motivo: 'decisao_humana', processados };
        }
        if (hPos.estado === 'bloqueada') {
          reverterSafePoint(cwd);
          aoEvento({
            evento: 'rollback_safepoint',
            id: item.id,
            persona: item.personaSugerida || 'AGT-001',
            tentativa: tentativas,
            maxRetries,
            tier,
            model,
            safe_point: sp.hash || null,
            motivo: 'bloqueado_agente',
            indice: indiceAtual,
            total: totalFila,
          });
          const motivoBloqueio = hPos.proximo_passo_exato || 'bloqueado pelo agente';
          atualizarItem(cwd, item.id, 'bloqueada', { motivo_bloqueio: motivoBloqueio });
          logRun(cwd, { tarefa_id: item.id, project: projeto.projectName, stack: adapter.stack, resultado: 'bloqueada', retries: tentativas, tier_inicial: tierInicial, tier_final: tierFinal, safe_point: sp.hash, circuit_breaker: true });
          processados.push({ id: item.id, resultado: 'bloqueada', tentativas, tier });
          aoEvento({
            evento: 'circuit_breaker',
            motivo: 'bloqueado_agente',
            id: item.id,
            persona: item.personaSugerida || 'AGT-001',
            tentativa: tentativas,
            maxRetries,
            tier,
            model,
            indice: indiceAtual,
            total: totalFila,
          });
          return { resultado: 'bloqueada', motivo: 'bloqueado_agente', processados, diagnostico: lerHandoff(cwd).failed_attempts };
        }
        const alteradosDepois = arquivosAlterados(cwd);
        const alteradosNaIteracao = detectarArquivosAlteradosNaIteracao(cwd, assinaturasAntes, alteradosDepois);
        let esc;
        const alterouRegrasWriteJail = alteradosNaIteracao.some((f) =>
          /(?:^|\/)(?:blast_radius|harness_layers|stack_adapters|nexus_profiles)\.mjs$/i.test(f),
        );
        const brLocal = ['scripts/lib/blast_radius.mjs', '.agents/bin/lib/blast_radius.mjs']
          .map((rel) => path.join(cwd, rel))
          .find((abs) => fs.existsSync(abs));
        if (alterouRegrasWriteJail && brLocal) {
          const modBr = await import(`${pathToFileURL(brLocal).href}?t=${Date.now()}`);
          const cfgRecarregada = lerJson(path.join(cwd, '.agents/nexus.config.json'), null);
          const cfgAtual = cfgRecarregada ? { ...config, ...cfgRecarregada } : configItem;
          const polAtual = modBr.carregarPolitica(cfgAtual, { rootDir: cwd });
          esc = modBr.verificarEscopo(alteradosNaIteracao, polAtual, escopo, { escopoPersona });
        } else {
          esc = verificarEscopo(alteradosNaIteracao, politica, escopo, { escopoPersona });
        }
        let v = { ok: r.code === 0, falhas: r.code === 0 ? [] : [{ etapa: 'agente', erro: `código de saída ${r.code}` }] };
        if (!esc.ok) {
          const resumoViol = esc.violacoes.slice(0, 3).map((x) => `${x.arquivo} (${x.motivo})`).join(', ');
          v = { ok: false, falhas: [{ etapa: 'write_jail', erro: `fora do escopo: ${resumoViol}` }] };
        } else if (v.ok) {
          if (exigirEntrega) {
            const houveArquivoNovo = alteradosNaIteracao.length > 0;
            const houveSubtarefaNova = Array.isArray(hPos.subtarefas_concluidas) && hPos.subtarefas_concluidas.length > subtarefasAntes;
            const marcouConcluida = hPos.estado === 'concluida';
            if (!houveArquivoNovo && !houveSubtarefaNova && !marcouConcluida) {
              v = { ok: false, falhas: [{ etapa: 'no_op', erro: 'sessão encerrou sem alterações em arquivos nem registro de conclusão no handoff.json' }] };
            } else {
              aoEvento({
                evento: 'verificacao',
                fase: 'inicio',
                id: item.id,
                persona: item.personaSugerida || 'AGT-001',
                tentativa: tentativas,
                maxRetries,
                tier,
                model,
                indice: indiceAtual,
                total: totalFila,
              });
              v = await verificar(item, { stack: adapter.stack, stackAdapter: adapter, projeto });
            }
          } else {
            aoEvento({
              evento: 'verificacao',
              fase: 'inicio',
              id: item.id,
              persona: item.personaSugerida || 'AGT-001',
              tentativa: tentativas,
              maxRetries,
              tier,
              model,
              indice: indiceAtual,
              total: totalFila,
            });
            v = await verificar(item, { stack: adapter.stack, stackAdapter: adapter, projeto });
          }
        }
        aoEvento({
          evento: 'verificacao',
          fase: 'fim',
          ok: Boolean(v.ok),
          falhas: v.falhas || [],
          id: item.id,
          persona: item.personaSugerida || 'AGT-001',
          tentativa: tentativas,
          maxRetries,
          tier,
          model,
          indice: indiceAtual,
          total: totalFila,
        });
        if (v.ok) {
          ok = true;
          alteradosNaTentativaVencedora = alteradosNaIteracao;
          break;
        }
        // Rollback preserva o ledger (handoff.json é ignorado pelo Git e não é restaurado).
        reverterSafePoint(cwd);
        const f0 = v.falhas?.[0] || {};
        aoEvento({
          evento: 'rollback_safepoint',
          id: item.id,
          persona: item.personaSugerida || 'AGT-001',
          tentativa: tentativas,
          maxRetries,
          tier,
          model,
          safe_point: sp.hash || null,
          motivo: f0.etapa || 'verificacao',
          erro: f0.erro || null,
          indice: indiceAtual,
          total: totalFila,
        });
        registrarFalha(cwd, { approach: h.proximo_passo_exato || item.texto, error_signature: `${f0.etapa || 'verificação'}: ${f0.erro || ''}`, why_it_failed: JSON.stringify(v.falhas || []).slice(0, 200) });
      }
      if (ok) {
        confirmarSafePoint(cwd);
        let pitfallM3 = null;
        if (tentativas >= 2) {
          const hAntesConcluir = lerHandoff(cwd);
          const ultimaFalha = Array.isArray(hAntesConcluir.failed_attempts)
            ? hAntesConcluir.failed_attempts.at(-1)
            : null;
          const erroAnterior = ultimaFalha?.error_signature || ultimaFalha?.why_it_failed || 'falha em tentativa anterior';
          const scopePitfall = derivarEscopoPitfall(alteradosNaTentativaVencedora, escopo);
          const maxPitfalls = configItem?.tokenBudget?.pitfallsMaxEntries ?? 40;
          pitfallM3 = registrarPitfallM3(cwd, {
            scope: scopePitfall,
            erroAnterior,
            tarefaId: item.id,
            maxEntries: maxPitfalls,
          });
          aoEvento({
            evento: 'pitfall_m3',
            id: item.id,
            ...pitfallM3,
          });
        }
        atualizarItem(cwd, item.id, 'concluida');
        gravarHandoff(cwd, { estado: 'concluida' });
        logRun(cwd, {
          tarefa_id: item.id,
          project: projeto.projectName,
          stack: adapter.stack,
          resultado: 'ok',
          retries: tentativas - 1,
          tier_inicial: tierInicial,
          tier_final: tierFinal,
          safe_point: sp.hash,
          ...(pitfallM3 ? { pitfall_m3: { registrado: pitfallM3.registrado, scope: pitfallM3.scope, motivo: pitfallM3.motivo || null } } : {}),
        });
        processados.push({
          id: item.id,
          resultado: 'concluida',
          tentativas,
          tier: tierFinal,
          ...(pitfallM3 ? { pitfall_m3: pitfallM3 } : {}),
        });
        aoEvento({
          evento: 'concluida',
          id: item.id,
          persona: item.personaSugerida || 'AGT-001',
          tentativas,
          maxRetries,
          tier: tierFinal,
          model: modeloFinal,
          safe_point: sp.hash || null,
          indice: indiceAtual,
          total: totalFila,
        });
      } else {
        atualizarItem(cwd, item.id, 'bloqueada', { motivo_bloqueio: 'limite de tentativas' });
        gravarHandoff(cwd, { estado: 'bloqueada' });
        logRun(cwd, { tarefa_id: item.id, project: projeto.projectName, stack: adapter.stack, resultado: 'bloqueada', retries: tentativas, tier_inicial: tierInicial, tier_final: tierFinal, safe_point: sp.hash, circuit_breaker: true });
        processados.push({ id: item.id, resultado: 'bloqueada', tentativas, tier: tierFinal });
        aoEvento({
          evento: 'circuit_breaker',
          motivo: 'max_retries',
          id: item.id,
          persona: item.personaSugerida || 'AGT-001',
          tentativa: tentativas,
          maxRetries,
          tier: tierFinal,
          model: modeloFinal,
          indice: indiceAtual,
          total: totalFila,
        });
        return { resultado: 'bloqueada', motivo: 'max_retries', processados, diagnostico: lerHandoff(cwd).failed_attempts };
      }
      if (itemId) break;
    }
    return { resultado: 'ok', processados };
  } finally {
    if (!dryRun) liberarLock(cwd);
  }
}
