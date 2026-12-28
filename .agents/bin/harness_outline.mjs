#!/usr/bin/env node
// Extrator determinístico de símbolos (outline) com faixas exatas L<inicio>-L<fim> (Nível 0).
// Usa AST nativa do pacote `typescript` (carregamento dinâmico) com fallback léxico gracioso.
// Protegido por Workspace Jail e filtro de arquivos sensíveis (scripts/lib/workspace_jail.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  resolverRaizReal,
  validarCaminhoWorkspace,
  coletarArquivosWorkspace,
} from './lib/workspace_jail.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_RAIZ = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin')
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');

export const EXTENSOES_OUTLINE_PADRAO = new Set([
  '.ts', '.tsx', '.mts', '.cts',
  '.js', '.jsx', '.mjs', '.cjs',
]);

const CODIGOS_BLOQUEIO = new Set([
  'TRAVESSIA_BLOQUEADA',
  'CAMINHO_EXTERNO_BLOQUEADO',
  'SYMLINK_EXTERNO_BLOQUEADO',
  'ARQUIVO_SENSIVEL_BLOQUEADO',
]);

const AJUDA = `Uso:
  node scripts/harness_outline.mjs --files <a,b,...> [--exported-only] [--json] [--root <dir>]
  node scripts/harness_outline.mjs --dir <pasta> [--exported-only] [--json] [--root <dir>]

Opções:
  --files <a,b,...>   Processa arquivos específicos (separados por vírgula)
  --dir <pasta>       Percorre diretório recursivamente respeitando exclusões e guardrails
  --exported-only     Lista apenas declarações exportadas
  --json              Emite saída estruturada em JSON puro no stdout
  --root, --cwd <dir> Diretório raiz do workspace (padrão: raiz do repositório)
  -h, --help          Exibe esta ajuda
`;

/**
 * Carrega dinamicamente o compilador `typescript` sem gerar dependência obrigatória.
 * Retorna `null` quando indisponível para ativar o fallback léxico gracioso.
 */
export async function carregarTypeScript({ forcarFallback = false, loader = null } = {}) {
  if (forcarFallback) return null;
  try {
    const mod = loader ? await loader() : await import('typescript');
    const ts = mod?.default || mod || null;
    if (ts && typeof ts.createSourceFile === 'function') {
      return ts;
    }
    return null;
  } catch {
    return null;
  }
}

function obterScriptKind(filePath, ts) {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  if (ext === '.tsx') return ts.ScriptKind.TSX;
  if (ext === '.jsx') return ts.ScriptKind.JSX;
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') return ts.ScriptKind.JS;
  if (ext === '.ts' || ext === '.mts' || ext === '.cts') return ts.ScriptKind.TS;
  return ts.ScriptKind.TS;
}

function extrairModificadores(node, ts) {
  const mods = typeof ts.canHaveModifiers === 'function' && ts.canHaveModifiers(node)
    ? (ts.getModifiers(node) || [])
    : (node.modifiers || []);
  const has = (kind) => mods.some((m) => m.kind === kind);
  return {
    exportado: has(ts.SyntaxKind.ExportKeyword),
    isDefault: has(ts.SyntaxKind.DefaultKeyword),
    isAsync: has(ts.SyntaxKind.AsyncKeyword),
    isAbstract: has(ts.SyntaxKind.AbstractKeyword),
  };
}

function faixaDeNo(sf, startNode, endNode) {
  const inicio = sf.getLineAndCharacterOfPosition(startNode.getStart(sf)).line + 1;
  const fim = sf.getLineAndCharacterOfPosition(endNode.getEnd()).line + 1;
  return { inicio, fim, faixa: `L${inicio}-L${fim}` };
}

function nomeDeNo(node, sf, fallback = '(anônimo)') {
  if (!node) return fallback;
  if (typeof node.text === 'string' && node.text.trim()) return node.text;
  try {
    const txt = node.getText(sf).trim();
    return txt || fallback;
  } catch {
    return fallback;
  }
}

function isWrapperFuncaoReact(init, ts) {
  if (!init || !ts.isCallExpression(init)) return false;
  const expr = init.expression;
  if (ts.isIdentifier(expr)) {
    return expr.text === 'memo' || expr.text === 'forwardRef';
  }
  if (ts.isPropertyAccessExpression(expr)) {
    return expr.name?.text === 'memo' || expr.name?.text === 'forwardRef';
  }
  return false;
}

function isInicializadorFuncao(init, ts) {
  if (!init) return false;
  return ts.isArrowFunction(init) || ts.isFunctionExpression(init) || isWrapperFuncaoReact(init, ts);
}

/**
 * Extrai símbolos top-level e membros de classe via AST nativa do TypeScript.
 */
export function extrairSimbolosAst(conteudo, filePath, ts, { exportedOnly = false } = {}) {
  const scriptKind = obterScriptKind(filePath, ts);
  const sf = ts.createSourceFile(
    String(filePath || 'file.ts'),
    String(conteudo || ''),
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );

  const simbolos = [];
  const adicionar = (simb) => {
    if (exportedOnly && !simb.exportado) return;
    simbolos.push(simb);
  };

  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt)) {
      const mods = extrairModificadores(stmt, ts);
      const nome = stmt.name ? stmt.name.text : (mods.isDefault ? 'default' : '(anônima)');
      const { inicio, fim, faixa } = faixaDeNo(sf, stmt, stmt);
      const exp = mods.exportado ? (mods.isDefault ? 'export default ' : 'export ') : '';
      const asyncPrefix = mods.isAsync ? 'async ' : '';
      adicionar({
        nome,
        tipo: 'function',
        exportado: mods.exportado,
        default: mods.isDefault,
        pai: null,
        inicio,
        fim,
        faixa,
        assinatura: `${exp}${asyncPrefix}function ${nome}`,
      });
      continue;
    }

    if (ts.isClassDeclaration(stmt)) {
      const mods = extrairModificadores(stmt, ts);
      const nome = stmt.name ? stmt.name.text : (mods.isDefault ? 'default' : '(anônima)');
      const { inicio, fim, faixa } = faixaDeNo(sf, stmt, stmt);
      const exp = mods.exportado ? (mods.isDefault ? 'export default ' : 'export ') : '';
      const absPrefix = mods.isAbstract ? 'abstract ' : '';
      const incluirClasse = !exportedOnly || mods.exportado;
      if (incluirClasse) {
        simbolos.push({
          nome,
          tipo: 'class',
          exportado: mods.exportado,
          default: mods.isDefault,
          pai: null,
          inicio,
          fim,
          faixa,
          assinatura: `${exp}${absPrefix}class ${nome}`,
        });

        for (const membro of stmt.members || []) {
          if (ts.isConstructorDeclaration(membro)) {
            const fm = faixaDeNo(sf, membro, membro);
            simbolos.push({
              nome: 'constructor',
              tipo: 'method',
              exportado: mods.exportado,
              default: false,
              pai: nome,
              inicio: fm.inicio,
              fim: fm.fim,
              faixa: fm.faixa,
              assinatura: 'method constructor',
            });
          } else if (ts.isMethodDeclaration(membro)) {
            const mm = extrairModificadores(membro, ts);
            const nomeMembro = nomeDeNo(membro.name, sf);
            const fm = faixaDeNo(sf, membro, membro);
            simbolos.push({
              nome: nomeMembro,
              tipo: 'method',
              exportado: mods.exportado,
              default: false,
              pai: nome,
              inicio: fm.inicio,
              fim: fm.fim,
              faixa: fm.faixa,
              assinatura: `${mm.isAsync ? 'async ' : ''}method ${nomeMembro}`,
            });
          } else if (ts.isGetAccessorDeclaration(membro)) {
            const nomeMembro = nomeDeNo(membro.name, sf);
            const fm = faixaDeNo(sf, membro, membro);
            simbolos.push({
              nome: nomeMembro,
              tipo: 'getter',
              exportado: mods.exportado,
              default: false,
              pai: nome,
              inicio: fm.inicio,
              fim: fm.fim,
              faixa: fm.faixa,
              assinatura: `getter ${nomeMembro}`,
            });
          } else if (ts.isSetAccessorDeclaration(membro)) {
            const nomeMembro = nomeDeNo(membro.name, sf);
            const fm = faixaDeNo(sf, membro, membro);
            simbolos.push({
              nome: nomeMembro,
              tipo: 'setter',
              exportado: mods.exportado,
              default: false,
              pai: nome,
              inicio: fm.inicio,
              fim: fm.fim,
              faixa: fm.faixa,
              assinatura: `setter ${nomeMembro}`,
            });
          } else if (ts.isPropertyDeclaration(membro) && isInicializadorFuncao(membro.initializer, ts)) {
            const nomeMembro = nomeDeNo(membro.name, sf);
            const fm = faixaDeNo(sf, membro, membro);
            simbolos.push({
              nome: nomeMembro,
              tipo: 'method',
              exportado: mods.exportado,
              default: false,
              pai: nome,
              inicio: fm.inicio,
              fim: fm.fim,
              faixa: fm.faixa,
              assinatura: `method ${nomeMembro}`,
            });
          }
        }
      }
      continue;
    }

    if (ts.isInterfaceDeclaration(stmt)) {
      const mods = extrairModificadores(stmt, ts);
      const nome = stmt.name.text;
      const { inicio, fim, faixa } = faixaDeNo(sf, stmt, stmt);
      const exp = mods.exportado ? 'export ' : '';
      adicionar({
        nome,
        tipo: 'interface',
        exportado: mods.exportado,
        default: false,
        pai: null,
        inicio,
        fim,
        faixa,
        assinatura: `${exp}interface ${nome}`,
      });
      continue;
    }

    if (ts.isTypeAliasDeclaration(stmt)) {
      const mods = extrairModificadores(stmt, ts);
      const nome = stmt.name.text;
      const { inicio, fim, faixa } = faixaDeNo(sf, stmt, stmt);
      const exp = mods.exportado ? 'export ' : '';
      adicionar({
        nome,
        tipo: 'type',
        exportado: mods.exportado,
        default: false,
        pai: null,
        inicio,
        fim,
        faixa,
        assinatura: `${exp}type ${nome}`,
      });
      continue;
    }

    if (ts.isEnumDeclaration(stmt)) {
      const mods = extrairModificadores(stmt, ts);
      const nome = stmt.name.text;
      const { inicio, fim, faixa } = faixaDeNo(sf, stmt, stmt);
      const exp = mods.exportado ? 'export ' : '';
      adicionar({
        nome,
        tipo: 'enum',
        exportado: mods.exportado,
        default: false,
        pai: null,
        inicio,
        fim,
        faixa,
        assinatura: `${exp}enum ${nome}`,
      });
      continue;
    }

    if (ts.isVariableStatement(stmt)) {
      const mods = extrairModificadores(stmt, ts);
      const decls = stmt.declarationList?.declarations || [];
      for (const decl of decls) {
        if (!ts.isIdentifier(decl.name)) continue;
        const isFn = isInicializadorFuncao(decl.initializer, ts);
        if (!isFn && !mods.exportado) continue;
        const nome = decl.name.text;
        const startNode = decls.length === 1 ? stmt : decl;
        const endNode = decls.length === 1 ? stmt : decl;
        const { inicio, fim, faixa } = faixaDeNo(sf, startNode, endNode);
        const exp = mods.exportado ? 'export ' : '';
        adicionar({
          nome,
          tipo: isFn ? 'function' : 'const',
          exportado: mods.exportado,
          default: false,
          pai: null,
          inicio,
          fim,
          faixa,
          assinatura: `${exp}const ${nome}`,
        });
      }
      continue;
    }

    if (ts.isExportAssignment(stmt)) {
      const { inicio, fim, faixa } = faixaDeNo(sf, stmt, stmt);
      adicionar({
        nome: 'default',
        tipo: 'default',
        exportado: true,
        default: true,
        pai: null,
        inicio,
        fim,
        faixa,
        assinatura: 'export default',
      });
    }
  }

  return simbolos;
}

function limparComentariosEStringsLinha(linha) {
  let out = '';
  let emString = null;
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i];
    const next = linha[i + 1];
    if (emString) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === emString) emString = null;
      continue;
    }
    if (ch === '/' && next === '/') break;
    if (ch === '"' || ch === "'" || ch === '`') {
      emString = ch;
      continue;
    }
    out += ch;
  }
  return out;
}

function contarChaves(linha) {
  const limpa = limparComentariosEStringsLinha(linha);
  let abre = 0;
  let fecha = 0;
  for (const ch of limpa) {
    if (ch === '{') abre++;
    else if (ch === '}') fecha++;
  }
  return { abre, fecha };
}

/**
 * Fallback léxico gracioso em Node.js puro (usado quando `typescript` não está disponível).
 */
export function extrairSimbolosFallback(conteudo, { exportedOnly = false } = {}) {
  const linhas = String(conteudo || '').replace(/\r\n/g, '\n').split('\n');
  const simbolos = [];
  let nivelGlobal = 0;

  const RE_DECL = /^(export\s+)?(default\s+)?(async\s+|abstract\s+)?(function|class|interface|type|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/;
  const RE_EXPORT_CONST = /^export\s+(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=/;
  const RE_ARROW_LOCAL = /^(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*(?::[^=]+)?=\s*(?:async\s+)?(?:\([^)]*\)|[A-Za-z_$][A-Za-z0-9_$]*)(?:\s*:\s*[^=>{]+)?\s*=>/;

  for (let i = 0; i < linhas.length; i++) {
    const raw = linhas[i];
    const trimmed = raw.trim();
    const numLinha = i + 1;

    if (nivelGlobal === 0 && trimmed && !trimmed.startsWith('//') && !trimmed.startsWith('*')) {
      let matchInfo = null;
      const mDecl = trimmed.match(RE_DECL);
      if (mDecl) {
        const exportado = Boolean(mDecl[1]);
        const isDefault = Boolean(mDecl[2]);
        const modExtra = (mDecl[3] || '').trim();
        const kind = mDecl[4];
        const nome = mDecl[5];
        const exp = exportado ? (isDefault ? 'export default ' : 'export ') : '';
        const extra = modExtra ? `${modExtra} ` : '';
        matchInfo = {
          nome,
          tipo: kind,
          exportado,
          default: isDefault,
          assinatura: `${exp}${extra}${kind} ${nome}`,
        };
      } else {
        const mExpConst = trimmed.match(RE_EXPORT_CONST);
        if (mExpConst) {
          const isFn = /=>|function\b|(?:memo|forwardRef)\s*\(/.test(trimmed);
          matchInfo = {
            nome: mExpConst[1],
            tipo: isFn ? 'function' : 'const',
            exportado: true,
            default: false,
            assinatura: `export const ${mExpConst[1]}`,
          };
        } else {
          const mArrow = trimmed.match(RE_ARROW_LOCAL);
          if (mArrow) {
            matchInfo = {
              nome: mArrow[1],
              tipo: 'function',
              exportado: false,
              default: false,
              assinatura: `const ${mArrow[1]}`,
            };
          }
        }
      }

      if (matchInfo) {
        let saldo = 0;
        let abriu = false;
        let fim = numLinha;
        for (let j = i; j < linhas.length; j++) {
          const { abre, fecha } = contarChaves(linhas[j]);
          if (abre > 0) abriu = true;
          saldo += abre - fecha;
          if (abriu && saldo <= 0) {
            fim = j + 1;
            break;
          }
          if (!abriu && (linhas[j].trim().endsWith(';') || (matchInfo.tipo === 'type' && j > i))) {
            fim = j + 1;
            break;
          }
          fim = j + 1;
        }
        if (!exportedOnly || matchInfo.exportado) {
          simbolos.push({
            ...matchInfo,
            pai: null,
            inicio: numLinha,
            fim,
            faixa: `L${numLinha}-L${fim}`,
          });
        }
      }
    }

    const { abre, fecha } = contarChaves(raw);
    nivelGlobal = Math.max(0, nivelGlobal + abre - fecha);
  }

  return simbolos;
}

/**
 * Orquestra a validação de Workspace Jail, leitura e extração de outline.
 */
export async function executarOutline({
  rootDir = DEFAULT_RAIZ,
  files = [],
  dirs = [],
  exportedOnly = false,
  forcarFallback = false,
  tsLoader = null,
} = {}) {
  const raizReal = resolverRaizReal(rootDir);
  const ts = await carregarTypeScript({ forcarFallback, loader: tsLoader });
  const engine = ts ? 'typescript-ast' : 'fallback';
  const aviso = ts ? null : 'Pacote "typescript" indisponível; usando extrator léxico de fallback.';

  const arquivos = [];
  const bloqueados = [];
  const bloqueadosExplicitos = [];
  const erros = [];
  const vistos = new Set();

  const processarArquivo = (item) => {
    const chave = item.realPath.toLowerCase();
    if (vistos.has(chave)) return;
    vistos.add(chave);

    let conteudo;
    try {
      conteudo = fs.readFileSync(item.realPath, 'utf8');
    } catch (err) {
      erros.push({ entrada: item.relPath, codigo: 'ERRO_LEITURA', motivo: err.message });
      return;
    }

    const linhas = conteudo === '' ? 0 : conteudo.replace(/\r\n/g, '\n').split('\n').length;
    const simbolos = ts
      ? extrairSimbolosAst(conteudo, item.relPath, ts, { exportedOnly })
      : extrairSimbolosFallback(conteudo, { exportedOnly });

    arquivos.push({
      arquivo: item.relPath,
      linhas,
      simbolos,
    });
  };

  for (const f of files) {
    const valid = validarCaminhoWorkspace(f, {
      rootDir: raizReal,
      permitirDiretorio: false,
      exigirExistencia: true,
      bloquearSensiveis: true,
    });

    if (!valid.ok) {
      const reg = { entrada: f, codigo: valid.codigo, motivo: valid.motivo };
      if (CODIGOS_BLOQUEIO.has(valid.codigo)) {
        bloqueados.push(reg);
        bloqueadosExplicitos.push(reg);
      } else {
        erros.push(reg);
      }
      continue;
    }

    processarArquivo({
      absPath: valid.absPath,
      realPath: valid.realPath,
      relPath: valid.relPath,
    });
  }

  for (const d of dirs) {
    const resDir = coletarArquivosWorkspace(d, {
      rootDir: raizReal,
      extensoes: EXTENSOES_OUTLINE_PADRAO,
    });

    if (!resDir.ok) {
      const reg = { entrada: d, codigo: resDir.codigo, motivo: resDir.motivo };
      if (CODIGOS_BLOQUEIO.has(resDir.codigo)) {
        bloqueados.push(reg);
        bloqueadosExplicitos.push(reg);
      } else {
        erros.push(reg);
      }
      continue;
    }

    for (const b of resDir.bloqueados) {
      bloqueados.push(b);
    }

    for (const arq of resDir.arquivos) {
      processarArquivo(arq);
    }
  }

  const ok = bloqueadosExplicitos.length === 0 && erros.length === 0;
  return {
    ok,
    engine,
    aviso,
    rootDir: raizReal,
    exportedOnly,
    arquivos,
    bloqueados,
    erros,
  };
}

/**
 * Formata o resultado do outline no formato compacto de texto.
 */
export function formatarOutlineTexto(resultado) {
  const linhas = [];
  for (const arq of resultado.arquivos || []) {
    linhas.push(arq.arquivo);
    if (!arq.simbolos || arq.simbolos.length === 0) {
      linhas.push('  (sem símbolos)');
      continue;
    }
    for (const s of arq.simbolos) {
      const prefixo = s.pai !== null ? '  ' : '';
      linhas.push(`${prefixo}${s.faixa} ${s.assinatura}`);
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

/**
 * Faz parsing das flags CLI do `harness_outline.mjs`.
 */
export function parseOutlineArgs(argv = []) {
  const files = [];
  const dirs = [];
  let exportedOnly = false;
  let json = false;
  let help = false;
  let rootDir = process.env.NEXUS_ROOT_DIR?.trim()
    ? path.resolve(process.env.NEXUS_ROOT_DIR.trim())
    : DEFAULT_RAIZ;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') continue;
    if (a === '-h' || a === '--help') {
      help = true;
      continue;
    }
    if (a === '--exported-only') {
      exportedOnly = true;
      continue;
    }
    if (a === '--json') {
      json = true;
      continue;
    }
    if (a === '--files') {
      const v = argv[i + 1];
      if (!v || v.startsWith('--')) throw new Error('A opção "--files" requer um valor.');
      files.push(...dividirListaCsv(v));
      i++;
      continue;
    }
    if (a.startsWith('--files=')) {
      files.push(...dividirListaCsv(a.slice('--files='.length)));
      continue;
    }
    if (a === '--dir') {
      const v = argv[i + 1];
      if (!v || v.startsWith('--')) throw new Error('A opção "--dir" requer um valor.');
      dirs.push(...dividirListaCsv(v));
      i++;
      continue;
    }
    if (a.startsWith('--dir=')) {
      dirs.push(...dividirListaCsv(a.slice('--dir='.length)));
      continue;
    }
    if (a === '--root' || a === '--cwd') {
      const v = argv[i + 1];
      if (!v || v.startsWith('--')) throw new Error(`A opção "${a}" requer um valor.`);
      rootDir = path.resolve(v);
      i++;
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
    files.push(a);
  }

  return { files, dirs, exportedOnly, json, help, rootDir };
}

async function main() {
  let opts;
  try {
    opts = parseOutlineArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`❌ ${err.message}`);
    process.exit(2);
  }

  if (opts.help) {
    console.log(AJUDA);
    process.exit(0);
  }

  if (opts.files.length === 0 && opts.dirs.length === 0) {
    console.error(AJUDA);
    process.exit(2);
  }

  const res = await executarOutline({
    rootDir: opts.rootDir,
    files: opts.files,
    dirs: opts.dirs,
    exportedOnly: opts.exportedOnly,
  });

  if (opts.json) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    if (res.aviso) {
      console.error(`⚠️ ${res.aviso}`);
    }
    const texto = formatarOutlineTexto(res);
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
