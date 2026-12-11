#!/usr/bin/env node
/**
 * scripts/harness_estrategia.mjs
 *
 * CLI do Classificador Determinístico de Estratégia de Execução (Onda 6 — Nível 0, Zero Tokens).
 * Uso:
 *   npm run harness:estrategia -- --plano project_docs/planos/meu_plano.md [--json]
 *   npm run harness:estrategia -- --inbox .agents/inbox.json [--plataforma claude|cursor|antigravity] [--json]
 *   npm run harness:estrategia -- --texto "Refatorar módulo X" [--json]
 *   echo '{"fatias":[...]}' | npm run harness:estrategia -- --json
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { analisarEstrategiaArquivo, PLATAFORMAS_SUPORTADAS } from './lib/estrategia_classificador.mjs';
import { carregarNexusConfig } from './lib/stack_adapters.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RAIZ_PADRAO = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin')
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');

const ROTULO_MODO = {
  sessao_unica: '⚡ Sessão Única (Nível 1)',
  ralph_loop: '🔁 Ralph Loop Sequencial',
  multi_agente: '🐝 Multi-Agente Paralelo',
  alinhamento_previo: '🧭 Alinhamento Prévio',
};

const AJUDA = `Classificador de Estratégia de Execução — GruppeNexus (Nível 0)

Uso:
  node scripts/harness_estrategia.mjs (--plano <arquivo.md> | --inbox <arquivo.json> | --texto "<texto>" | <stdin JSON>) [opções]

Opções:
  --plano <arquivo.md>        Analisa um plano técnico em Markdown
  --inbox <arquivo.json>      Analisa a fila de demandas em JSON (ex.: .agents/inbox.json)
  --texto "<descricao>"       Analisa uma demanda descrita em texto livre
  --plataforma <nome>         antigravity (padrão) | claude | cursor
  --root <diretorio>          Diretório raiz do repositório (padrão: raiz atual)
  --json                      Emite saída estruturada em JSON
  -h, --help                  Exibe esta ajuda
`;

export function parseArgsEstrategia(argv = []) {
  const flags = new Set();
  const opcoes = new Map();
  const comValor = new Set(['--plano', '--inbox', '--texto', '--plataforma', '--root']);

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') continue;
    if (a === '-h' || a === '--help') { flags.add('--help'); continue; }
    if (a === '--json') { flags.add('--json'); continue; }
    if (a === '--stdin') { flags.add('--stdin'); continue; }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) {
        const k = a.slice(0, eq);
        if (!comValor.has(k)) throw new Error(`Argumento desconhecido: "${k}"`);
        opcoes.set(k, a.slice(eq + 1));
      } else if (comValor.has(a)) {
        const val = argv[i + 1];
        if (!val || val.startsWith('--')) throw new Error(`A opção "${a}" requer um valor.`);
        opcoes.set(a, val);
        i++;
      } else {
        throw new Error(`Argumento desconhecido: "${a}"`);
      }
    } else {
      throw new Error(`Argumento posicional inesperado: "${a}"`);
    }
  }
  return { flags, opcoes };
}

function lerStdinSeDisponivel() {
  if (process.stdin.isTTY) return '';
  try {
    return fs.readFileSync(0, 'utf8').trim();
  } catch {
    return '';
  }
}

export function formatarResumoTexto(res) {
  const linhas = [
    '',
    '🧭 CLASSIFICADOR DE ESTRATÉGIA DE EXECUÇÃO — GRUPPENEXUS',
    '='.repeat(60),
    `Modo recomendado: ${ROTULO_MODO[res.modo] || res.modo} (${res.modo})`,
    `Confiança:        ${Math.round(res.confianca * 100)}%`,
    `Comando sugerido: ${res.comando_sugerido}`,
    `Esforço global:   ${res.detalhes?.esforco_global || '-'} | Fatias: ${res.detalhes?.total_fatias ?? 0} | Overlap: ${res.conflitos_write_set?.length ?? 0}`,
  ];
  if (res.motivos?.length) {
    linhas.push('\nMotivos:');
    for (const m of res.motivos) linhas.push(`  • ${m}`);
  }
  if (res.conflitos_write_set?.length) {
    linhas.push('\nConflitos de write-set detectados:');
    for (const c of res.conflitos_write_set) {
      linhas.push(`  • [${c.tipo}] ${c.alvo} ↔ fatias: ${c.fatias.join(', ')}`);
    }
  }
  if (res.detalhes?.fora_write_scope?.length) {
    linhas.push('\nAlertas de Write Jail (fora do writeScope padrão):');
    for (const f of res.detalhes.fora_write_scope) {
      linhas.push(`  • ${f.fatia}: ${f.caminho}`);
    }
  }
  linhas.push('');
  return linhas.join('\n');
}

function main() {
  try {
    const { flags, opcoes } = parseArgsEstrategia(process.argv.slice(2));
    if (flags.has('--help')) {
      console.log(AJUDA);
      process.exit(0);
    }

    const rootDir = opcoes.get('--root') ? path.resolve(opcoes.get('--root')) : RAIZ_PADRAO;
    const plataforma = (opcoes.get('--plataforma') || 'antigravity').toLowerCase();
    if (!PLATAFORMAS_SUPORTADAS.includes(plataforma)) {
      console.error(`❌ Plataforma inválida: "${plataforma}". Use: ${PLATAFORMAS_SUPORTADAS.join(', ')}`);
      process.exit(2);
    }

    const planoPath = opcoes.get('--plano') || null;
    const inboxPath = opcoes.get('--inbox') || null;
    const texto = opcoes.get('--texto') || null;
    const stdinBruto = (!planoPath && !inboxPath && !texto) ? lerStdinSeDisponivel() : '';

    if (!planoPath && !inboxPath && !texto && !stdinBruto) {
      console.error('❌ Forneça --plano <arquivo.md>, --inbox <arquivo.json>, --texto "<descricao>" ou JSON via stdin.');
      process.exit(2);
    }

    const config = carregarNexusConfig(rootDir);
    const res = analisarEstrategiaArquivo({
      planoPath,
      inboxPath,
      texto,
      jsonEntrada: stdinBruto || null,
      plataforma,
      rootDir,
      config,
    });

    if (flags.has('--json')) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(formatarResumoTexto(res));
    }
    process.exit(0);
  } catch (err) {
    const code = /desconhecido|requer um valor|inesperado/i.test(err.message) ? 2 : 1;
    console.error(`❌ ${err.message}`);
    process.exit(code);
  }
}

const isEntrypoint = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isEntrypoint) {
  main();
}
