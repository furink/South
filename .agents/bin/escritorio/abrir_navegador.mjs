/**
 * scripts/escritorio/abrir_navegador.mjs
 *
 * Abre URL priorizando o navegador interno da IDE ativa (Antigravity IDE, Cursor, VS Code)
 * através do protocolo CLI/URI `--open-url`.
 * Caso nenhuma IDE com navegador integrado esteja disponível ou a chamada falhe
 * (ex.: execução no Claude Code ou terminal padrão), faz fallback gracioso
 * para o navegador padrão do sistema operacional.
 */

import fs from 'node:fs';
import { spawn, exec } from 'node:child_process';

/**
 * Detecta se o processo está rodando dentro do WSL (Windows Subsystem for Linux).
 */
export function detectarWsl({
  platform = process.platform,
  env = process.env,
  readProcVersion = () => fs.readFileSync('/proc/version', 'utf8')
} = {}) {
  if (platform !== 'linux') return false;
  if (env?.WSL_DISTRO_NAME || env?.WSL_INTEROP) return true;
  try {
    const procVersion = readProcVersion();
    return /microsoft|wsl/i.test(String(procVersion || ''));
  } catch {
    return false;
  }
}

/**
 * Monta a lista ordenada de comandos para abrir a URL no navegador padrão do sistema.
 */
export function montarComandosNavegadorSistema(url, {
  platform = process.platform,
  wsl = detectarWsl({ platform })
} = {}) {
  if (platform === 'win32') return [`start "" "${url}"`];
  if (platform === 'darwin') return [`open "${url}"`];
  if (wsl) {
    return [
      `wslview "${url}"`,
      `cmd.exe /c start "" "${url}"`,
      `xdg-open "${url}"`
    ];
  }
  return [`xdg-open "${url}"`];
}

/**
 * Monta a lista ordenada de comandos para abrir a URL em janela dedicada (--app).
 */
export function montarComandosModoApp(url, {
  platform = process.platform,
  wsl = detectarWsl({ platform })
} = {}) {
  if (platform === 'win32') {
    return [`start "" msedge --app=${url}`, `start "" chrome --app=${url}`];
  }
  if (platform === 'darwin') {
    return [
      `open -na "Google Chrome" --args --app=${url}`,
      `open -na "Microsoft Edge" --args --app=${url}`
    ];
  }
  if (wsl) {
    return [
      `cmd.exe /c start "" msedge --app=${url}`,
      `cmd.exe /c start "" chrome --app=${url}`
    ];
  }
  return [
    `google-chrome --app=${url}`,
    `chromium --app=${url}`,
    `microsoft-edge --app=${url}`
  ];
}

function executarEmCadeia(comandos, { execFn = exec, onFallback = null } = {}) {
  const tentar = (i) => {
    if (i >= comandos.length) {
      if (typeof onFallback === 'function') onFallback();
      return;
    }
    execFn(comandos[i], (erro) => {
      if (erro) tentar(i + 1);
    });
  };
  tentar(0);
}

/**
 * Tenta detectar os comandos de IDE suportados em ordem de precedência.
 */
function obterComandosIDE() {
  const comandos = [];

  // Antigravity IDE (definido no ambiente ou executável padrão)
  if (process.env.ANTIGRAVITY_AGENT || process.env.ANTIGRAVITY_APP_DATA_DIR) {
    comandos.push('antigravity-ide', 'antigravity-ide.cmd');
  }

  // Cursor IDE
  if (process.env.CURSOR_AGENT || process.env.CURSOR_VERSION || process.env.TERM_PROGRAM === 'cursor') {
    comandos.push('cursor', 'cursor.cmd');
  }

  // Genéricos / Fallback para VS Code se estiver rodando sob terminal integrado
  if (process.env.VSCODE_PID || process.env.VSCODE_IPC_HOOK) {
    comandos.push('antigravity-ide', 'antigravity-ide.cmd', 'cursor', 'cursor.cmd', 'code', 'code.cmd');
  }

  // Remove duplicatas preservando ordem
  return [...new Set(comandos)];
}

/**
 * Abre a URL no navegador externo padrão do sistema operacional.
 * @param {string} url
 */
export function abrirNavegadorSistema(url, {
  platform = process.platform,
  wsl = detectarWsl({ platform }),
  execFn = exec
} = {}) {
  const comandos = montarComandosNavegadorSistema(url, { platform, wsl });
  executarEmCadeia(comandos, { execFn });
}

/**
 * Abre em janela dedicada (sem barra de endereço) via Edge/Chrome `--app`.
 * Se nenhum navegador compatível responder, recorre ao navegador padrão.
 */
export function abrirModoApp(url, {
  platform = process.platform,
  wsl = detectarWsl({ platform }),
  execFn = exec
} = {}) {
  const comandos = montarComandosModoApp(url, { platform, wsl });
  executarEmCadeia(comandos, {
    execFn,
    onFallback: () => abrirNavegadorSistema(url, { platform, wsl, execFn })
  });
}

export function abrirNavegador(url, { forcarSistema = false, modoApp = false } = {}) {
  if (modoApp) {
    abrirModoApp(url);
    return;
  }
  if (forcarSistema) {
    abrirNavegadorSistema(url);
    return;
  }

  const candidatos = obterComandosIDE();
  if (candidatos.length === 0) {
    // Execução em ambiente CLI puro (ex: Claude Code puro fora de IDE ou console Windows)
    abrirNavegadorSistema(url);
    return;
  }

  let tentadoComSucesso = false;

  function tentarProximo(indice) {
    if (indice >= candidatos.length) {
      if (!tentadoComSucesso) {
        abrirNavegadorSistema(url);
      }
      return;
    }

    const cmd = candidatos[indice];
    try {
      const filho = spawn(cmd, ['--open-url', url], {
        shell: process.platform === 'win32',
        stdio: 'ignore',
        detached: true
      });

      filho.on('error', () => {
        tentarProximo(indice + 1);
      });

      filho.on('close', (codigo) => {
        if (codigo === 0) {
          tentadoComSucesso = true;
        } else {
          tentarProximo(indice + 1);
        }
      });

      filho.unref();
    } catch {
      tentarProximo(indice + 1);
    }
  }

  tentarProximo(0);
}
