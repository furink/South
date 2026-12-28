// Helper compartilhado de Workspace Jail e proteção de arquivos sensíveis (Nível 0).
// Reutiliza isArquivoSensivelMapa e IGNORAR de scripts/harness_map.mjs (zero dependências externas).
import fs from 'node:fs';
import path from 'node:path';
import { isArquivoSensivelMapa, IGNORAR } from '../harness_map.mjs';

export { isArquivoSensivelMapa, IGNORAR };

/**
 * Normaliza a letra de unidade no Windows (ex.: `c:\` -> `C:\`) para evitar
 * falsos negativos em `path.relative` e comparações de prefixo.
 */
export function normalizarDriveWindows(p) {
  const s = String(p || '');
  if (process.platform === 'win32' && /^[a-z]:/.test(s)) {
    return s[0].toUpperCase() + s.slice(1);
  }
  return s;
}

/**
 * Resolve o caminho absoluto real da raiz do workspace (via `fs.realpathSync`
 * quando existente), evitando falsos bloqueios com diretórios temporários/symlinks.
 */
export function resolverRaizReal(rootDir = process.cwd()) {
  const resolvido = path.resolve(String(rootDir || process.cwd()));
  try {
    return normalizarDriveWindows(fs.realpathSync(resolvido));
  } catch {
    return normalizarDriveWindows(resolvido);
  }
}

/**
 * Detecta qualquer segmento de travessia `..` na entrada bruta (ex.: `../`, `..\`, `a/../b`, `..`).
 */
export function contemTravessiaDiretorio(entradaBruta) {
  if (typeof entradaBruta !== 'string') return false;
  return entradaBruta.split(/[\\/]+/).some((seg) => seg === '..');
}

/**
 * Verifica se `caminhoAbs` está contido em `raizAbs` (ou é igual à própria raiz).
 */
export function isDentroDaRaiz(caminhoAbs, raizAbs) {
  const raizNorm = normalizarDriveWindows(path.resolve(raizAbs));
  const caminhoNorm = normalizarDriveWindows(path.resolve(caminhoAbs));
  const rel = path.relative(raizNorm, caminhoNorm);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

function erroValidacao(codigo, motivo, entrada) {
  return { ok: false, codigo, motivo, entrada };
}

/**
 * Valida um caminho contra o Workspace Jail e proteção de arquivos sensíveis.
 * Bloqueia `../`, caminhos absolutos externos, symlinks para fora da raiz e segredos.
 */
export function validarCaminhoWorkspace(
  caminhoBruto,
  {
    rootDir = process.cwd(),
    permitirDiretorio = false,
    exigirExistencia = true,
    bloquearSensiveis = true,
  } = {},
) {
  if (typeof caminhoBruto !== 'string' || !caminhoBruto.trim() || caminhoBruto.includes('\0')) {
    return erroValidacao('ENTRADA_INVALIDA', 'Caminho vazio ou inválido.', caminhoBruto);
  }

  if (contemTravessiaDiretorio(caminhoBruto)) {
    return erroValidacao(
      'TRAVESSIA_BLOQUEADA',
      `Travessia de diretório ("..") bloqueada: "${caminhoBruto}".`,
      caminhoBruto,
    );
  }

  const raizResolvida = normalizarDriveWindows(path.resolve(rootDir));
  const raizReal = resolverRaizReal(raizResolvida);
  const resolvido = normalizarDriveWindows(
    path.isAbsolute(caminhoBruto)
      ? path.resolve(caminhoBruto)
      : path.resolve(raizResolvida, caminhoBruto),
  );

  if (!isDentroDaRaiz(resolvido, raizResolvida) && !isDentroDaRaiz(resolvido, raizReal)) {
    return erroValidacao(
      'CAMINHO_EXTERNO_BLOQUEADO',
      `Caminho fora da raiz do workspace bloqueado: "${caminhoBruto}".`,
      caminhoBruto,
    );
  }

  let lstat = null;
  let existe = false;
  try {
    lstat = fs.lstatSync(resolvido);
    existe = true;
  } catch (err) {
    if (err?.code !== 'ENOENT' && err?.code !== 'ENOTDIR') {
      return erroValidacao('ARQUIVO_INEXISTENTE', `Não foi possível inspecionar "${caminhoBruto}": ${err.message}`, caminhoBruto);
    }
  }

  if (existe && lstat.isSymbolicLink()) {
    let destinoReal = null;
    try {
      destinoReal = normalizarDriveWindows(fs.realpathSync(resolvido));
    } catch {
      try {
        const alvoLink = fs.readlinkSync(resolvido);
        const alvoAbs = path.isAbsolute(alvoLink)
          ? path.resolve(alvoLink)
          : path.resolve(path.dirname(resolvido), alvoLink);
        if (!isDentroDaRaiz(alvoAbs, raizReal) && !isDentroDaRaiz(alvoAbs, raizResolvida)) {
          return erroValidacao(
            'SYMLINK_EXTERNO_BLOQUEADO',
            `Symlink aponta para fora da raiz do workspace: "${caminhoBruto}".`,
            caminhoBruto,
          );
        }
        return erroValidacao(
          'SYMLINK_EXTERNO_BLOQUEADO',
          `Symlink inválido ou quebrado bloqueado: "${caminhoBruto}".`,
          caminhoBruto,
        );
      } catch {
        return erroValidacao(
          'SYMLINK_EXTERNO_BLOQUEADO',
          `Symlink inválido bloqueado: "${caminhoBruto}".`,
          caminhoBruto,
        );
      }
    }

    if (!isDentroDaRaiz(destinoReal, raizReal)) {
      return erroValidacao(
        'SYMLINK_EXTERNO_BLOQUEADO',
        `Symlink aponta para fora da raiz do workspace: "${caminhoBruto}".`,
        caminhoBruto,
      );
    }
  }

  if (!existe) {
    if (exigirExistencia) {
      return erroValidacao('ARQUIVO_INEXISTENTE', `Caminho não encontrado: "${caminhoBruto}".`, caminhoBruto);
    }
    const relLogico = path.relative(raizResolvida, resolvido).replace(/\\/g, '/') || '.';
    if (bloquearSensiveis && (isArquivoSensivelMapa(relLogico) || isArquivoSensivelMapa(path.basename(resolvido)))) {
      return erroValidacao(
        'ARQUIVO_SENSIVEL_BLOQUEADO',
        `Acesso a arquivo sensível bloqueado: "${caminhoBruto}".`,
        caminhoBruto,
      );
    }
    return { ok: true, absPath: resolvido, realPath: resolvido, relPath: relLogico, stat: null };
  }

  let realPath;
  try {
    realPath = normalizarDriveWindows(fs.realpathSync(resolvido));
  } catch {
    return erroValidacao(
      'SYMLINK_EXTERNO_BLOQUEADO',
      `Não foi possível resolver destino real do caminho: "${caminhoBruto}".`,
      caminhoBruto,
    );
  }

  if (!isDentroDaRaiz(realPath, raizReal)) {
    return erroValidacao(
      'SYMLINK_EXTERNO_BLOQUEADO',
      `Destino real fora da raiz do workspace bloqueado: "${caminhoBruto}".`,
      caminhoBruto,
    );
  }

  const relPath = path.relative(raizReal, realPath).replace(/\\/g, '/') || '.';
  const relLogico = path.relative(
    isDentroDaRaiz(resolvido, raizResolvida) ? raizResolvida : raizReal,
    resolvido,
  ).replace(/\\/g, '/') || '.';

  if (
    bloquearSensiveis && (
      isArquivoSensivelMapa(relPath)
      || isArquivoSensivelMapa(relLogico)
      || isArquivoSensivelMapa(path.basename(realPath))
    )
  ) {
    return erroValidacao(
      'ARQUIVO_SENSIVEL_BLOQUEADO',
      `Acesso a arquivo sensível bloqueado: "${caminhoBruto}".`,
      caminhoBruto,
    );
  }

  let stat;
  try {
    stat = fs.statSync(realPath);
  } catch (err) {
    return erroValidacao('ARQUIVO_INEXISTENTE', `Falha ao ler metadados de "${caminhoBruto}": ${err.message}`, caminhoBruto);
  }

  if (!permitirDiretorio && stat.isDirectory()) {
    return erroValidacao('TIPO_INVALIDO', `Esperado arquivo, mas recebido diretório: "${caminhoBruto}".`, caminhoBruto);
  }

  return { ok: true, absPath: resolvido, realPath, relPath, stat };
}

/**
 * Versão que lança Error (com `err.code = res.codigo`) quando o caminho é bloqueado ou inválido.
 */
export function assertCaminhoWorkspace(caminhoBruto, opts = {}) {
  const res = validarCaminhoWorkspace(caminhoBruto, opts);
  if (!res.ok) {
    const err = new Error(res.motivo);
    err.code = res.codigo;
    throw err;
  }
  return res;
}

const CODIGOS_BLOQUEIO_WALK = new Set([
  'SYMLINK_EXTERNO_BLOQUEADO',
  'TRAVESSIA_BLOQUEADA',
  'CAMINHO_EXTERNO_BLOQUEADO',
]);

/**
 * Percorre um diretório dentro do workspace respeitando IGNORAR, ocultos,
 * Workspace Jail (inclusive symlinks/junctions) e filtro de arquivos sensíveis.
 */
export function coletarArquivosWorkspace(
  dirBruto,
  {
    rootDir = process.cwd(),
    extensoes = null,
    ignorarDirs = IGNORAR,
    incluirOcultos = false,
  } = {},
) {
  const raizDir = validarCaminhoWorkspace(dirBruto, {
    rootDir,
    permitirDiretorio: true,
    exigirExistencia: true,
    bloquearSensiveis: false,
  });

  if (!raizDir.ok) {
    return {
      ok: false,
      codigo: raizDir.codigo,
      motivo: raizDir.motivo,
      arquivos: [],
      bloqueados: [{ entrada: dirBruto, codigo: raizDir.codigo, motivo: raizDir.motivo }],
    };
  }

  if (!raizDir.stat.isDirectory()) {
    const motivo = `Esperado diretório, mas recebido arquivo: "${dirBruto}".`;
    return {
      ok: false,
      codigo: 'TIPO_INVALIDO',
      motivo,
      arquivos: [],
      bloqueados: [{ entrada: dirBruto, codigo: 'TIPO_INVALIDO', motivo }],
    };
  }

  const arquivos = [];
  const bloqueados = [];
  const visitedRealDirs = new Set();

  const percorrer = (dirAbs, dirReal) => {
    const chaveDir = normalizarDriveWindows(dirReal);
    if (visitedRealDirs.has(chaveDir)) return;
    visitedRealDirs.add(chaveDir);

    let entradas;
    try {
      entradas = fs.readdirSync(dirAbs, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entradas) {
      if (!incluirOcultos && entry.name.startsWith('.')) {
        continue;
      }
      if (entry.isDirectory() && ignorarDirs.has(entry.name)) {
        continue;
      }

      const candidatoAbs = path.join(dirAbs, entry.name);
      const valid = validarCaminhoWorkspace(candidatoAbs, {
        rootDir,
        permitirDiretorio: true,
        exigirExistencia: true,
        bloquearSensiveis: true,
      });

      if (!valid.ok) {
        if (CODIGOS_BLOQUEIO_WALK.has(valid.codigo)) {
          bloqueados.push({ entrada: candidatoAbs, codigo: valid.codigo, motivo: valid.motivo });
        }
        // ARQUIVO_SENSIVEL_BLOQUEADO e outros são ignorados silenciosamente sem leitura
        continue;
      }

      if (valid.stat.isDirectory()) {
        if (ignorarDirs.has(entry.name) || ignorarDirs.has(path.basename(valid.realPath))) {
          continue;
        }
        percorrer(valid.absPath, valid.realPath);
      } else if (valid.stat.isFile()) {
        if (extensoes && extensoes.size > 0) {
          const ext = path.extname(valid.realPath).toLowerCase();
          if (!extensoes.has(ext)) continue;
        }
        arquivos.push({
          absPath: valid.absPath,
          realPath: valid.realPath,
          relPath: valid.relPath,
        });
      }
    }
  };

  percorrer(raizDir.absPath, raizDir.realPath);
  arquivos.sort((a, b) => a.relPath.localeCompare(b.relPath));

  return { ok: true, arquivos, bloqueados };
}
