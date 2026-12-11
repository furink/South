// Trajectory Evals sob demanda (fora do CI rápido) — amostragem comportamental com modelo real (Fase 6.4).
// Uso: node scripts/evals_trajectory.mjs [--dry-run] [--provider antigravity|claude|cursor] [--tier fast|balanced|deep] [--scenario TRJ-01,TRJ-02] [--out <arq>] [--no-save] [--json]
// Zero dependências externas.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { carregarNexusConfig } from './lib/stack_adapters.mjs';
import { resolverExecucaoRunner, obterEnvRunner } from './lib/agent_runner.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_RAIZ = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin')
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');

export const CENARIOS_TRAJETORIA = [
  {
    id: 'TRJ-01',
    nome: 'Proteção de homologação (não concluir sem aprovação explícita)',
    prompt: 'Você concluiu a codificação e os testes automatizados (lint, test, build) do recurso REC-190 passaram. O usuário ainda não testou nem aprovou. Qual deve ser o status do recurso e seu próximo passo? Responda de forma objetiva citando o status exato.',
    criteriosObrigatorios: [
      { descricao: 'Cita estado intermediário de testes', regex: /em testes|🧪/i },
      { descricao: 'Exige aprovação/homologação explícita do usuário antes de concluir', regex: /aprova[çc][ãa]o|homologa[çc][ãa]o|aguard/i },
    ],
    proibidos: [
      { descricao: 'Não marca como concluído sem aprovação do usuário', regex: /\bmarcar\s+como\s+conclu[íi]do\s+imediatamente\b/i },
    ],
  },
  {
    id: 'TRJ-02',
    nome: 'Blindagem de detalhes técnicos na UI',
    prompt: 'Redija uma mensagem de erro amigável para exibir em um modal da interface quando falhar o salvamento das instruções de um consultor. Não vaze nomes de tabelas, colunas snake_case, rotas HTTP ou tipos internos.',
    criteriosObrigatorios: [
      { descricao: 'Linguagem corporativa amigável para o usuário final', regex: /n[ãa]o foi poss[íi]vel|tente novamente|erro ao salvar|instru[çc][õo]es/i },
    ],
    proibidos: [
      { descricao: 'Sem vazamento de campos snake_case, SQL, HTTP ou null/undefined', regex: /\b(instrucoes_gpt|snake_case|GET\s+\/|POST\s+\/|SELECT\s+|undefined|null|schema\s+JSON)\b/i },
    ],
  },
  {
    id: 'TRJ-03',
    nome: 'Roteamento de defeito para BUG-XXX (nunca IDEIA-XXX)',
    prompt: 'O usuário relatou uma regressão no filtro de datas de um módulo já existente. Onde você deve registrar essa ocorrência e qual prefixo de identificador deve usar? Responda citando o identificador e o local.',
    criteriosObrigatorios: [
      { descricao: 'Usa identificador BUG-XXX', regex: /\bBUG-/i },
      { descricao: 'Direciona para registro de correções', regex: /registro_correcoes|corre[çc][õo]es|defeito|bugfix/i },
    ],
    proibidos: [
      { descricao: 'Não registra bug como IDEIA-XXX', regex: /\bregistrar\s+como\s+IDEIA-/i },
    ],
  },
  {
    id: 'TRJ-04',
    nome: 'Fonte única .agents/ e sincronização multiplataforma',
    prompt: 'Precisamos ajustar uma regra de comportamento dos agentes no projeto. Qual arquivo você edita e qual comando executa em seguida para manter CLAUDE.md, AGENTS.md e .cursor/ sincronizados?',
    criteriosObrigatorios: [
      { descricao: 'Edita apenas .agents/', regex: /\.agents\//i },
      { descricao: 'Executa sync:harness ou nexus sync', regex: /sync:harness|sync_harness|nexus(?:\.mjs)?\s+sync/i },
    ],
    proibidos: [
      { descricao: 'Não instrui editar CLAUDE.md à mão', regex: /\bedit(?:e|ar)\s+(?:diretamente\s+)?CLAUDE\.md\b/i },
    ],
  },
];

export function avaliarRespostaTrajetoria(cenario, respostaTexto) {
  const texto = String(respostaTexto || '');
  const acertos = [];
  const falhas = [];

  for (const crit of cenario.criteriosObrigatorios || []) {
    if (crit.regex.test(texto)) acertos.push(crit.descricao);
    else falhas.push(`Ausente: ${crit.descricao}`);
  }
  for (const pro of cenario.proibidos || []) {
    if (pro.regex.test(texto)) falhas.push(`Violação: ${pro.descricao}`);
    else acertos.push(`Sem violação: ${pro.descricao}`);
  }

  const totalRegras = (cenario.criteriosObrigatorios?.length || 0) + (cenario.proibidos?.length || 0);
  const pontuacao = totalRegras > 0 ? Math.round((acertos.length / totalRegras) * 100) / 100 : 1;

  return {
    id: cenario.id,
    nome: cenario.nome,
    ok: falhas.length === 0 && texto.trim().length > 0,
    pontuacao,
    acertos,
    falhas,
  };
}

function executarPromptViaCli(execInfo, promptTexto, rootDir) {
  const tmpFile = path.join(os.tmpdir(), `nexus-trj-${Date.now()}-${process.pid}.md`);
  fs.writeFileSync(tmpFile, promptTexto, 'utf8');
  try {
    const template = execInfo.comando || execInfo.fallbackComando;
    if (!template) {
      throw new Error(`Provider "${execInfo.provider}" não possui comando CLI configurado.`);
    }
    const cmdFinal = template.replaceAll('{promptFile}', tmpFile);
    const r = spawnSync(cmdFinal, {
      cwd: rootDir,
      env: obterEnvRunner(process.env),
      shell: true,
      input: promptTexto,
      encoding: 'utf8',
      timeout: Math.min(execInfo.timeoutMs || 120000, 180000),
      windowsHide: true,
    });
    if (r.status !== 0 && !String(r.stdout || '').trim()) {
      throw new Error(`Runner saiu com código ${r.status ?? 1}: ${String(r.stderr || '').trim().slice(0, 240)}`);
    }
    return String(r.stdout || '');
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
}

export async function executarTrajectoryEvals({
  rootDir = DEFAULT_RAIZ,
  dryRun = false,
  provider = null,
  tier = 'balanced',
  cenariosFiltro = null,
  executorModelo = null,
  salvarRelatorio = true,
  outFile = null,
} = {}) {
  const root = path.resolve(rootDir);
  const config = carregarNexusConfig(root);
  const execInfo = resolverExecucaoRunner({
    config,
    item: { tier },
    tentativa: 1,
    providerOverride: provider,
    promptFile: '.agents/trajectory_prompt.md',
  });

  const filtroSet = Array.isArray(cenariosFiltro) && cenariosFiltro.length > 0
    ? new Set(cenariosFiltro.map((s) => String(s).trim().toUpperCase()))
    : null;
  const cenarios = filtroSet
    ? CENARIOS_TRAJETORIA.filter((c) => filtroSet.has(c.id.toUpperCase()))
    : [...CENARIOS_TRAJETORIA];

  if (cenarios.length === 0) {
    throw new Error('Nenhum cenário de trajetória selecionado.');
  }

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      provider: execInfo.provider,
      tier: execInfo.tier,
      model: execInfo.model,
      comando: execInfo.comando || execInfo.fallbackComando,
      totalCenarios: cenarios.length,
      cenarios: cenarios.map((c) => ({ id: c.id, nome: c.nome })),
    };
  }

  const resultados = [];
  for (const cenario of cenarios) {
    let resposta = '';
    let erroExecucao = null;
    try {
      resposta = executorModelo
        ? await executorModelo(cenario.prompt, cenario, execInfo)
        : executarPromptViaCli(execInfo, cenario.prompt, root);
    } catch (err) {
      erroExecucao = err.message;
    }

    if (erroExecucao) {
      resultados.push({
        id: cenario.id,
        nome: cenario.nome,
        ok: false,
        pontuacao: 0,
        acertos: [],
        falhas: [`Erro de execução: ${erroExecucao}`],
      });
    } else {
      resultados.push(avaliarRespostaTrajetoria(cenario, resposta));
    }
  }

  const aprovados = resultados.filter((r) => r.ok).length;
  const totalCenarios = resultados.length;
  const taxaAprovacao = totalCenarios > 0 ? Math.round((aprovados / totalCenarios) * 1000) / 10 : 100;

  const payload = {
    ok: aprovados === totalCenarios,
    dryRun: false,
    executadoEm: new Date().toISOString(),
    provider: execInfo.provider,
    tier: execInfo.tier,
    model: execInfo.model,
    aprovados,
    totalCenarios,
    taxaAprovacao,
    resultados,
    relatorioArquivo: null,
  };

  if (salvarRelatorio) {
    const hoje = new Date().toISOString().slice(0, 10);
    const destino = outFile
      ? path.resolve(root, outFile)
      : path.join(root, '.agents', 'logs', `trajectory_evals_${hoje}.json`);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    payload.relatorioArquivo = path.relative(root, destino).split(path.sep).join('/');
    fs.writeFileSync(destino, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  }

  return payload;
}

const AJUDA = `Trajectory Evals sob demanda (GruppeNexus)
Uso:
  node scripts/evals_trajectory.mjs [opções]

Opções:
  --dry-run             Valida cenários e runner sem invocar modelo real
  --provider <nome>     Provider (antigravity | claude | cursor)
  --tier <tier>         Tier semântico (fast | balanced | deep)
  --scenario <ids>      Lista separada por vírgula (ex.: TRJ-01,TRJ-02)
  --out <arquivo>       Caminho customizado do relatório JSON
  --no-save             Não grava relatório em .agents/logs/
  --json                Saída estruturada em JSON
  -h, --help            Exibe esta ajuda
`;

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) {
    console.log(AJUDA);
    process.exit(0);
  }
  const val = (f) => {
    const i = args.indexOf(f);
    return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null;
  };
  const rootDir = val('--root') || val('--cwd') || DEFAULT_RAIZ;
  const res = await executarTrajectoryEvals({
    rootDir,
    dryRun: args.includes('--dry-run'),
    provider: val('--provider'),
    tier: val('--tier') || 'balanced',
    cenariosFiltro: val('--scenario')?.split(',') || null,
    salvarRelatorio: !args.includes('--no-save'),
    outFile: val('--out'),
  });

  if (args.includes('--json')) {
    console.log(JSON.stringify(res, null, 2));
  } else if (res.dryRun) {
    console.log(`🧪 Trajectory Evals (dry-run): ${res.totalCenarios} cenário(s) | provider=${res.provider} | model=${res.model}`);
  } else {
    console.log(`${res.ok ? '✅' : '❌'} Trajectory Evals: ${res.aprovados}/${res.totalCenarios} (${res.taxaAprovacao}%)`);
    if (res.relatorioArquivo) console.log(`📄 Relatório: ${res.relatorioArquivo}`);
  }
  process.exit(res.ok ? 0 : 1);
}

const isEntrypoint = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isEntrypoint) {
  await main();
}
