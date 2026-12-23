#!/usr/bin/env node
// Busca em lote determinística e deduplicada (Nível 0, zero novas dependências).
// Usa ripgrep (`rg --json --no-follow`) via `execFileSync` (sem `shell: true`),
// com fallback nativo em Node.js (`fs` + `RegExp`) quando `rg` não está no PATH.
// Protegido por Workspace Jail, conjunto IGNORAR e filtro de arquivos sensíveis.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { IGNORAR, isArquivoSensivelMapa } from './harness_map.mjs';
import {
  resolverRaizReal,
  validarCaminhoWorkspace,
  coletarArquivosWorkspace,
  normalizarDriveWindows,
  isDentroDaRaiz,
} from './lib/workspace_jail.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_RAIZ = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin')
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');

export const MAX_PER_QUERY_PADRAO = 20;
export const MAX_TOTAL_PADRAO = 100;
export const MAX_TAMANHO_ARQUIVO_BYTES = 2 * 1024 * 1024;
export const MAX_TAMANHO_LINHA_TEXTO = 240;

const CODIGOS_BLOQUEIO = new Set([
  'TRAVESSIA_BLOQUEADA',
  'CAMINHO_EXTERNO_BLOQUEADO',
  'SYMLINK_EXTERNO_BLOQUEADO',
  'ARQUIVO_SENSIVEL_BLOQUEADO',
]);

const GLOBS_SENSIVEIS_RG = [
  '!.env',
  '!**/.env',
  '!.env.*',
  '!**/.env.*',
  '.env.example',
  '**/.env.example',
  '.env.sample',
  '**/.env.sample',
  '!*.pem',
  '!**/*.pem',
  '!*.key',
  '!**/*.key',
  '!*.pfx',
  '!**/*.pfx',
  '!*.p12',
  '!**/*.p12',
  '!*.crt',
  '!**/*.crt',
  '!*.cer',
  '!**/*.cer',
  '!credentials.json',
  '!**/credentials.json',
  '!id_rsa*',
  '!**/id_rsa*',
  '!*.db',
  '!**/*.db',
  '!*.sqlite',
  '!**/*.sqlite',
  '!*.sqlite3',
  '!**/*.sqlite3',
];

const AJUDA = `Uso:
  node scripts/harness_search.mjs --queries <q1,q2,...> [opções]
  node scripts/harness_search.mjs --query <q1> --query <q2> [opções]

Opções:
  --queries <q1,q2,...>  Padrões separados por vírgula ou array JSON (ex.: '["a,b","c"]')
  -q, --query <padrão>   Adiciona um padrão individual (pode ser repetida)
  --max-per-query <N>    Teto de ocorrências por consulta (padrão: ${MAX_PER_QUERY_PADRAO})
  --max-total <M>        Teto global de linhas únicas retornadas (padrão: ${MAX_TOTAL_PADRAO})
  --dir, --dirs <pasta>  Diretório(s) alvo (separados por vírgula ou repetidos)
  --files <a,b,...>      Arquivo(s) específico(s) dentro do workspace
  --paths <a,b,...>      Arquivo(s) ou diretório(s) alvo
  -i, --ignore-case      Ignora diferença entre maiúsculas e minúsculas
  -F, --fixed-strings    Trata cada query como texto literal (não regex)
  --fallback-node        Força o motor nativo Node.js em vez de rg
  --json                 Emite saída estruturada em JSON puro no stdout
  --root, --cwd <dir>    Diretório raiz do workspace (padrão: raiz do repositório)
  -h, --help             Exibe esta ajuda
`;

function normalizarRel(rel) {
  return String(rel || '')
    .replace(/\\/g, '/')
    .replace(/^\.\//, '');
}

function contemDirIgnorado(relPath, ignorarDirs = IGNORAR) {
  const norm = normalizarRel(relPath);
  if (!norm) return false;
  const segmentos = norm.split('/').filter(Boolean);
  return segmentos.some((seg) => ignorarDirs.has(seg));
}

function isSegmentoOculto(relPath) {
  const norm = normalizarRel(relPath);
  if (!norm) return false;
  return norm.split('/').some((seg) => seg.startsWith('.') && seg !== '.');
}

function escaparRegex(texto) {
  return String(texto).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Monta os argumentos do `rg` sem uso de shell, ignorando `IGNORAR` e arquivos sensíveis.
 */
export function construirArgsRg(
  query,
  alvosRelativos,
  { ignoreCase = false, fixedStrings = false, ignorarDirs = IGNORAR } = {},
) {
  const args = ['--json', '--color', 'never', '--no-messages', '--no-follow'];
  if (ignoreCase) args.push('-i');
  if (fixedStrings) args.push('-F');

  for (const dir of ignorarDirs) {
    args.push('--glob', `!${dir}/**`, '--glob', `!**/${dir}/**`);
  }
  for (const g of GLOBS_SENSIVEIS_RG) {
    args.push('--glob', g);
  }

  args.push('-e', String(query), '--');
  const alvos = Array.isArray(alvosRelativos) && alvosRelativos.length > 0 ? alvosRelativos : ['.'];
  for (const alvo of alvos) {
    args.push(alvo);
  }
  return args;
}

/**
 * Faz parse linha a linha da saída JSONL produzida por `rg --json`.
 */
export function parseSaidaRgJson(stdout) {
  const matches = [];
  if (typeof stdout !== 'string' || !stdout.trim()) return matches;
  for (const linhaRaw of stdout.split(/\r?\n/)) {
    const trimmed = linhaRaw.trim();
    if (!trimmed) continue;
    let evt;
    try {
      evt = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (evt?.type !== 'match') continue;
    const arquivo = normalizarRel(evt.data?.path?.text);
    const linha = Number(evt.data?.line_number);
    const texto = String(evt.data?.lines?.text ?? '').replace(/\r?\n$/, '');
    if (!arquivo || !Number.isFinite(linha) || linha <= 0) continue;
    matches.push({ arquivo, linha, texto });
  }
  return matches;
}

/**
 * Compila uma query em `RegExp`, respeitando `ignoreCase` e `fixedStrings`.
 */
export function compilarRegexQuery(query, { ignoreCase = false, fixedStrings = false } = {}) {
  const padrao = fixedStrings ? escaparRegex(query) : String(query);
  try {
    return { ok: true, regex: new RegExp(padrao, ignoreCase ? 'i' : '') };
  } catch (err) {
    return { ok: false, motivo: err.message };
  }
}

/**
 * Executa uma query via `rg` (sem `shell: true`) com pós-validação de segurança.
 */
export function buscarComRg({
  raizReal,
  query,
  alvosRelativos = ['.'],
  alvosExplicitosSet = new Set(),
  ignoreCase = false,
  fixedStrings = false,
  ignorarDirs = IGNORAR,
  execFileSyncFn = execFileSync,
  rgBin = 'rg',
}) {
  const args = construirArgsRg(query, alvosRelativos, {
    ignoreCase,
    fixedStrings,
    ignorarDirs,
  });

  let stdout = '';
  try {
    stdout = execFileSyncFn(rgBin, args, {
      cwd: raizReal,
      encoding: 'utf8',
      windowsHide: true,
      maxBuffer: 16 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (err) {
    if (err?.code === 'ENOENT') {
      return { disponivel: false, matches: [], erro: null };
    }
    if (err?.status === 1) {
      return { disponivel: true, matches: [], erro: null };
    }
    const detalhe = String(err?.stderr || err?.message || 'Erro ao executar rg').trim();
    return {
      disponivel: true,
      matches: [],
      erro: { query, codigo: 'QUERY_INVALIDA', motivo: detalhe },
    };
  }

  const brutos = parseSaidaRgJson(stdout);
  const matches = [];
  for (const m of brutos) {
    const valid = validarCaminhoWorkspace(m.arquivo, {
      rootDir: raizReal,
      permitirDiretorio: false,
      exigirExistencia: true,
      bloquearSensiveis: true,
    });
    if (!valid.ok) continue;
    if (!isDentroDaRaiz(valid.realPath, raizReal)) continue;
    if (isArquivoSensivelMapa(valid.relPath)) continue;
    if (contemDirIgnorado(valid.relPath, ignorarDirs)) continue;
    if (isSegmentoOculto(valid.relPath) && !alvosExplicitosSet.has(normalizarDriveWindows(valid.realPath).toLowerCase())) {
      continue;
    }
    matches.push({ arquivo: valid.relPath, linha: m.linha, texto: m.texto });
  }

  matches.sort((a, b) => a.arquivo.localeCompare(b.arquivo) || a.linha - b.linha);
  return { disponivel: true, matches, erro: null };
}

function isBufferBinario(buf) {
  const limite = Math.min(buf.length, 8192);
  for (let i = 0; i < limite; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

/**
 * Fallback nativo em Node.js (`fs` + `RegExp`) mantendo paridade de higiene com `rg`.
 */
export function buscarComNode({
  query,
  arquivosColetados = [],
  ignoreCase = false,
  fixedStrings = false,
  ignorarDirs = IGNORAR,
}) {
  const compilado = compilarRegexQuery(query, { ignoreCase, fixedStrings });
  if (!compilado.ok) {
    return {
      matches: [],
      erro: { query, codigo: 'QUERY_INVALIDA', motivo: compilado.motivo },
    };
  }

  const { regex } = compilado;
  const matches = [];

  for (const arq of arquivosColetados) {
    if (isArquivoSensivelMapa(arq.relPath)) continue;
    if (contemDirIgnorado(arq.relPath, ignorarDirs)) continue;

    let stat;
    try {
      stat = fs.statSync(arq.realPath);
    } catch {
      continue;
    }
    if (!stat.isFile() || stat.size > MAX_TAMANHO_ARQUIVO_BYTES) continue;

    let buf;
    try {
      buf = fs.readFileSync(arq.realPath);
    } catch {
      continue;
    }
    if (isBufferBinario(buf)) continue;

    const linhas = buf.toString('utf8').split(/\r?\n/);
    for (let i = 0; i < linhas.length; i++) {
      if (regex.test(linhas[i])) {
        matches.push({ arquivo: arq.relPath, linha: i + 1, texto: linhas[i] });
      }
    }
  }

  matches.sort((a, b) => a.arquivo.localeCompare(b.arquivo) || a.linha - b.linha);
  return { matches, erro: null };
}

function validarInteiroPositivo(valor, nome, fallback) {
  if (valor === undefined || valor === null || valor === '') return fallback;
  const num = Number(valor);
  if (!Number.isInteger(num) || num < 1) {
    throw new Error(`O valor de "${nome}" deve ser um inteiro positivo (recebido: "${valor}").`);
  }
  return num;
}

/**
 * Orquestra busca em lote com Workspace Jail, deduplicação e limites de saída.
 */
export function executarSearch({
  rootDir = DEFAULT_RAIZ,
  queries = [],
  files = [],
  dirs = [],
  paths = [],
  maxPerQuery = MAX_PER_QUERY_PADRAO,
  maxTotal = MAX_TOTAL_PADRAO,
  ignoreCase = false,
  fixedStrings = false,
  forcarFallback = false,
  ignorarDirs = IGNORAR,
  execFileSyncFn = execFileSync,
  rgBin = 'rg',
} = {}) {
  const raizReal = resolverRaizReal(rootDir);
  const queriesNorm = (Array.isArray(queries) ? queries : [queries])
    .map((q) => String(q ?? ''))
    .filter((q) => q.length > 0);
  const limitePerQuery = validarInteiroPositivo(maxPerQuery, 'maxPerQuery', MAX_PER_QUERY_PADRAO);
  const limiteTotal = validarInteiroPositivo(maxTotal, 'maxTotal', MAX_TOTAL_PADRAO);

  const bloqueados = [];
  const bloqueadosExplicitos = [];
  const erros = [];
  const alvosRelativosSet = new Set();
  const arquivosMap = new Map();
  const alvosExplicitosSet = new Set();

  const listaFiles = Array.isArray(files) ? files : [];
  const listaDirs = Array.isArray(dirs) ? dirs : [];
  const listaPaths = Array.isArray(paths) ? paths : [];
  const usarPadraoRaiz = listaFiles.length === 0 && listaDirs.length === 0 && listaPaths.length === 0;
  const dirsEfetivos = usarPadraoRaiz ? ['.'] : listaDirs;

  const registrarErroValidacao = (entrada, res) => {
    const reg = { entrada, codigo: res.codigo, motivo: res.motivo };
    if (CODIGOS_BLOQUEIO.has(res.codigo)) {
      bloqueados.push(reg);
      bloqueadosExplicitos.push(reg);
    } else {
      erros.push(reg);
    }
  };

  const adicionarArquivo = (item, explicito = false) => {
    const chave = normalizarDriveWindows(item.realPath).toLowerCase();
    if (explicito) alvosExplicitosSet.add(chave);
    if (!arquivosMap.has(chave)) {
      arquivosMap.set(chave, item);
    }
  };

  for (const f of listaFiles) {
    const valid = validarCaminhoWorkspace(f, {
      rootDir: raizReal,
      permitirDiretorio: false,
      exigirExistencia: true,
      bloquearSensiveis: true,
    });
    if (!valid.ok) {
      registrarErroValidacao(f, valid);
      continue;
    }
    alvosRelativosSet.add(valid.relPath);
    adicionarArquivo({ absPath: valid.absPath, realPath: valid.realPath, relPath: valid.relPath }, true);
  }

  for (const d of dirsEfetivos) {
    const validDir = validarCaminhoWorkspace(d, {
      rootDir: raizReal,
      permitirDiretorio: true,
      exigirExistencia: true,
      bloquearSensiveis: false,
    });
    if (!validDir.ok) {
      registrarErroValidacao(d, validDir);
      continue;
    }
    if (!validDir.stat.isDirectory()) {
      registrarErroValidacao(d, {
        codigo: 'TIPO_INVALIDO',
        motivo: `Esperado diretório, mas recebido arquivo: "${d}".`,
      });
      continue;
    }
    alvosRelativosSet.add(validDir.relPath);
    const coleta = coletarArquivosWorkspace(d, {
      rootDir: raizReal,
      ignorarDirs,
      incluirOcultos: false,
    });
    if (!coleta.ok) {
      registrarErroValidacao(d, coleta);
      continue;
    }
    for (const b of coleta.bloqueados) bloqueados.push(b);
    for (const arq of coleta.arquivos) adicionarArquivo(arq, false);
  }

  for (const p of listaPaths) {
    const valid = validarCaminhoWorkspace(p, {
      rootDir: raizReal,
      permitirDiretorio: true,
      exigirExistencia: true,
      bloquearSensiveis: true,
    });
    if (!valid.ok) {
      registrarErroValidacao(p, valid);
      continue;
    }
    alvosRelativosSet.add(valid.relPath);
    if (valid.stat.isDirectory()) {
      const coleta = coletarArquivosWorkspace(p, {
        rootDir: raizReal,
        ignorarDirs,
        incluirOcultos: false,
      });
      if (!coleta.ok) {
        registrarErroValidacao(p, coleta);
        continue;
      }
      for (const b of coleta.bloqueados) bloqueados.push(b);
      for (const arq of coleta.arquivos) adicionarArquivo(arq, false);
    } else {
      adicionarArquivo({ absPath: valid.absPath, realPath: valid.realPath, relPath: valid.relPath }, true);
    }
  }

  const alvosRelativos = [...alvosRelativosSet];
  const arquivosColetados = [...arquivosMap.values()].sort((a, b) => a.relPath.localeCompare(b.relPath));

  let engine = forcarFallback ? 'node-fallback' : 'rg';
  let aviso = forcarFallback
    ? 'Motor nativo Node.js selecionado (--fallback-node).'
    : null;

  const porQuery = [];
  const mapaOcorrencias = new Map();
  let duplicatasRemovidas = 0;
  let truncadoTotal = false;

  if (alvosRelativos.length > 0 && queriesNorm.length > 0) {
    let usarRg = !forcarFallback;

    for (const query of queriesNorm) {
      let resultadoQuery;

      if (usarRg) {
        resultadoQuery = buscarComRg({
          raizReal,
          query,
          alvosRelativos,
          alvosExplicitosSet,
          ignoreCase,
          fixedStrings,
          ignorarDirs,
          execFileSyncFn,
          rgBin,
        });
        if (!resultadoQuery.disponivel) {
          usarRg = false;
          engine = 'node-fallback';
          aviso = 'ripgrep (rg) indisponível no PATH; usando fallback nativo em Node.js.';
          resultadoQuery = buscarComNode({
            query,
            arquivosColetados,
            ignoreCase,
            fixedStrings,
            ignorarDirs,
          });
        }
      } else {
        resultadoQuery = buscarComNode({
          query,
          arquivosColetados,
          ignoreCase,
          fixedStrings,
          ignorarDirs,
        });
      }

      if (resultadoQuery.erro) {
        erros.push(resultadoQuery.erro);
        porQuery.push({ query, encontradas: 0, totalBruto: 0, truncado: false });
        continue;
      }

      const brutos = resultadoQuery.matches;
      const truncado = brutos.length > limitePerQuery;
      const limitados = brutos.slice(0, limitePerQuery);
      porQuery.push({
        query,
        encontradas: limitados.length,
        totalBruto: brutos.length,
        truncado,
      });

      for (const m of limitados) {
        const chave = `${m.arquivo}:${m.linha}`;
        const existente = mapaOcorrencias.get(chave);
        if (existente) {
          duplicatasRemovidas += 1;
          if (!existente.queries.includes(query)) {
            existente.queries.push(query);
          }
          continue;
        }
        if (mapaOcorrencias.size >= limiteTotal) {
          truncadoTotal = true;
          continue;
        }
        mapaOcorrencias.set(chave, {
          arquivo: m.arquivo,
          linha: m.linha,
          texto: m.texto,
          queries: [query],
        });
      }
    }
  }

  const ocorrencias = [...mapaOcorrencias.values()].sort(
    (a, b) => a.arquivo.localeCompare(b.arquivo) || a.linha - b.linha,
  );

  const porArquivoMap = new Map();
  for (const oc of ocorrencias) {
    if (!porArquivoMap.has(oc.arquivo)) {
      porArquivoMap.set(oc.arquivo, []);
    }
    porArquivoMap.get(oc.arquivo).push({
      linha: oc.linha,
      texto: oc.texto,
      queries: oc.queries,
    });
  }
  const arquivos = [...porArquivoMap.entries()].map(([arquivo, lista]) => ({
    arquivo,
    ocorrencias: lista,
  }));

  const ok = bloqueadosExplicitos.length === 0 && erros.length === 0;
  return {
    ok,
    engine,
    aviso,
    rootDir: raizReal,
    queries: queriesNorm,
    limites: {
      maxPerQuery: limitePerQuery,
      maxTotal: limiteTotal,
    },
    resumo: {
      totalArquivos: arquivos.length,
      totalOcorrencias: ocorrencias.length,
      duplicatasRemovidas,
      truncadoTotal,
      porQuery,
    },
    arquivos,
    ocorrencias,
    bloqueados,
    erros,
  };
}

/**
 * Formata o resultado da busca em saída compacta agrupada por arquivo.
 */
export function formatarSearchTexto(resultado) {
  const linhas = [];
  for (const arq of resultado?.arquivos || []) {
    linhas.push(arq.arquivo);
    for (const oc of arq.ocorrencias || []) {
      const bruto = String(oc.texto ?? '').trimEnd();
      const exibicao = bruto.length > MAX_TAMANHO_LINHA_TEXTO
        ? `${bruto.slice(0, MAX_TAMANHO_LINHA_TEXTO - 1)}…`
        : bruto;
      linhas.push(`  L${oc.linha}: ${exibicao}`);
    }
  }
  return linhas.join('\n');
}

function dividirListaCsv(valor) {
  return String(valor || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseListaQueries(valor) {
  const texto = String(valor ?? '').trim();
  if (!texto) return [];
  if (texto.startsWith('[')) {
    try {
      const parsed = JSON.parse(texto);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item ?? '').trim()).filter(Boolean);
      }
    } catch {
      // Não é JSON válido: trata como lista CSV abaixo
    }
  }
  return dividirListaCsv(texto);
}

/**
 * Faz parsing das flags CLI do `harness_search.mjs`.
 */
export function parseSearchArgs(argv = []) {
  const queries = [];
  const files = [];
  const dirs = [];
  const paths = [];
  let maxPerQuery = MAX_PER_QUERY_PADRAO;
  let maxTotal = MAX_TOTAL_PADRAO;
  let ignoreCase = false;
  let fixedStrings = false;
  let forcarFallback = false;
  let json = false;
  let help = false;
  let rootDir = process.env.NEXUS_ROOT_DIR?.trim()
    ? path.resolve(process.env.NEXUS_ROOT_DIR.trim())
    : DEFAULT_RAIZ;

  const exigirValor = (flag, next) => {
    if (next === undefined || next === '' || next.startsWith('--')) {
      throw new Error(`A opção "${flag}" requer um valor.`);
    }
    return next;
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') continue;
    if (a === '-h' || a === '--help') {
      help = true;
      continue;
    }
    if (a === '--json') {
      json = true;
      continue;
    }
    if (a === '-i' || a === '--ignore-case') {
      ignoreCase = true;
      continue;
    }
    if (a === '-F' || a === '--fixed-strings') {
      fixedStrings = true;
      continue;
    }
    if (a === '--fallback-node') {
      forcarFallback = true;
      continue;
    }
    if (a === '--queries') {
      queries.push(...parseListaQueries(exigirValor('--queries', argv[++i])));
      continue;
    }
    if (a.startsWith('--queries=')) {
      queries.push(...parseListaQueries(a.slice('--queries='.length)));
      continue;
    }
    if (a === '--query' || a === '-q') {
      const val = argv[++i];
      if (val === undefined || val === '') {
        throw new Error(`A opção "${a}" requer um valor.`);
      }
      queries.push(val);
      continue;
    }
    if (a.startsWith('--query=')) {
      const val = a.slice('--query='.length);
      if (!val) throw new Error('A opção "--query" requer um valor.');
      queries.push(val);
      continue;
    }
    if (a === '--max-per-query') {
      maxPerQuery = validarInteiroPositivo(exigirValor('--max-per-query', argv[++i]), '--max-per-query');
      continue;
    }
    if (a.startsWith('--max-per-query=')) {
      maxPerQuery = validarInteiroPositivo(a.slice('--max-per-query='.length), '--max-per-query');
      continue;
    }
    if (a === '--max-total') {
      maxTotal = validarInteiroPositivo(exigirValor('--max-total', argv[++i]), '--max-total');
      continue;
    }
    if (a.startsWith('--max-total=')) {
      maxTotal = validarInteiroPositivo(a.slice('--max-total='.length), '--max-total');
      continue;
    }
    if (a === '--files') {
      files.push(...dividirListaCsv(exigirValor('--files', argv[++i])));
      continue;
    }
    if (a.startsWith('--files=')) {
      files.push(...dividirListaCsv(a.slice('--files='.length)));
      continue;
    }
    if (a === '--dir' || a === '--dirs') {
      dirs.push(...dividirListaCsv(exigirValor(a, argv[++i])));
      continue;
    }
    if (a.startsWith('--dir=')) {
      dirs.push(...dividirListaCsv(a.slice('--dir='.length)));
      continue;
    }
    if (a.startsWith('--dirs=')) {
      dirs.push(...dividirListaCsv(a.slice('--dirs='.length)));
      continue;
    }
    if (a === '--paths') {
      paths.push(...dividirListaCsv(exigirValor('--paths', argv[++i])));
      continue;
    }
    if (a.startsWith('--paths=')) {
      paths.push(...dividirListaCsv(a.slice('--paths='.length)));
      continue;
    }
    if (a === '--root' || a === '--cwd') {
      rootDir = path.resolve(exigirValor(a, argv[++i]));
      continue;
    }
    if (a.startsWith('--root=')) {
      rootDir = path.resolve(a.slice('--root='.length));
      continue;
    }
    if (a.startsWith('--cwd=')) {
      rootDir = path.resolve(a.slice('--cwd='.length));
      continue;
    }
    if (a.startsWith('-')) {
      throw new Error(`Opção desconhecida: "${a}".`);
    }
    paths.push(a);
  }

  return {
    queries,
    files,
    dirs,
    paths,
    maxPerQuery,
    maxTotal,
    ignoreCase,
    fixedStrings,
    forcarFallback,
    json,
    help,
    rootDir,
  };
}

function main() {
  let opts;
  try {
    opts = parseSearchArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`❌ ${err.message}`);
    process.exit(2);
  }

  if (opts.help) {
    console.log(AJUDA);
    process.exit(0);
  }

  if (opts.queries.length === 0) {
    console.error('❌ Informe ao menos uma consulta via --queries ou --query.');
    console.error(AJUDA);
    process.exit(2);
  }

  const res = executarSearch({
    rootDir: opts.rootDir,
    queries: opts.queries,
    files: opts.files,
    dirs: opts.dirs,
    paths: opts.paths,
    maxPerQuery: opts.maxPerQuery,
    maxTotal: opts.maxTotal,
    ignoreCase: opts.ignoreCase,
    fixedStrings: opts.fixedStrings,
    forcarFallback: opts.forcarFallback,
  });

  if (opts.json) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    if (res.aviso) {
      console.error(`⚠️ ${res.aviso}`);
    }
    const texto = formatarSearchTexto(res);
    if (texto) {
      console.log(texto);
    }
    for (const b of res.bloqueados) {
      console.error(`🛑 [${b.codigo}] ${b.motivo}`);
    }
    for (const e of res.erros) {
      console.error(`❌ [${e.codigo}] ${e.motivo}`);
    }
  }

  process.exit(res.ok ? 0 : 1);
}

const isEntrypoint = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isEntrypoint) {
  main();
}
