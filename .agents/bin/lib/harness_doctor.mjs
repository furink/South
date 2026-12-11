// Checkup determinístico Nível 0 (`nexus doctor`, alvo < 1s) do GruppeNexus.
// Zero dependências externas: usa apenas módulos nativos do Node.js e bibliotecas Core.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { carregarNexusConfig, resolverStackAdapter, resolverOfficePortConfig } from './stack_adapters.mjs';
import { DEFAULT_PROVIDERS } from './agent_runner.mjs';
import { CORE_BIN_DIR, verificarFechamentoImportsDiretorio } from './harness_layers.mjs';

export function detectarWsl({
  platform = process.platform,
  env = process.env,
  readProcVersion = null,
} = {}) {
  if (platform !== 'linux') return false;
  if (env?.WSL_DISTRO_NAME || env?.WSL_INTEROP) return true;
  try {
    const pv = readProcVersion
      ? readProcVersion()
      : (fs.existsSync('/proc/version') ? fs.readFileSync('/proc/version', 'utf8') : '');
    return /microsoft|wsl/i.test(String(pv || ''));
  } catch {
    return false;
  }
}

export function procurarBinarioNoPath(binName, {
  env = process.env,
  platform = process.platform,
} = {}) {
  const nome = String(binName || '').trim().replace(/^["']|["']$/g, '');
  if (!nome) return { disponivel: false, caminho: null };

  if (path.isAbsolute(nome) || nome.includes('/') || nome.includes('\\')) {
    const existe = fs.existsSync(nome) && fs.statSync(nome).isFile();
    return { disponivel: existe, caminho: existe ? nome : null };
  }

  const pathEnv = env?.PATH || env?.Path || '';
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  const exts = platform === 'win32'
    ? (env?.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean)
    : [''];

  for (const dir of dirs) {
    for (const ext of exts) {
      const candidato = path.join(dir, `${nome}${ext}`);
      try {
        if (fs.existsSync(candidato) && fs.statSync(candidato).isFile()) {
          return { disponivel: true, caminho: candidato };
        }
      } catch {
        // Ignora entrada inacessível no PATH
      }
    }
    if (platform === 'win32') {
      const candidatoSemExt = path.join(dir, nome);
      try {
        if (fs.existsSync(candidatoSemExt) && fs.statSync(candidatoSemExt).isFile()) {
          return { disponivel: true, caminho: candidatoSemExt };
        }
      } catch {
        // Ignora
      }
    }
  }
  return { disponivel: false, caminho: null };
}

export function extrairExecutavelComando(comando) {
  const txt = String(comando || '').trim();
  if (!txt) return null;
  const m = txt.match(/^(?:"([^"]+)"|'([^']+)'|([^\s]+))/);
  return m ? (m[1] || m[2] || m[3]) : null;
}

export function verificarPortaLocal(port, { timeoutMs = 400 } = {}) {
  const portaNum = Number(port);
  if (!Number.isInteger(portaNum) || portaNum < 1 || portaNum > 65535) {
    return { livre: false, ocupadaPorNexus: false, erro: `Porta inválida: ${port}` };
  }

  const script = `
    import net from 'node:net';
    import http from 'node:http';
    const port = ${portaNum};
    const server = net.createServer();
    server.once('error', (err) => {
      if (err && err.code === 'EADDRINUSE') {
        const req = http.get({ host: '127.0.0.1', port, path: '/api/estado', timeout: 200 }, (res) => {
          console.log(JSON.stringify({ livre: false, ocupadaPorNexus: res.statusCode === 200 }));
          res.resume();
          process.exit(0);
        });
        req.on('error', () => {
          console.log(JSON.stringify({ livre: false, ocupadaPorNexus: false }));
          process.exit(0);
        });
        req.on('timeout', () => {
          req.destroy();
          console.log(JSON.stringify({ livre: false, ocupadaPorNexus: false }));
          process.exit(0);
        });
      } else {
        console.log(JSON.stringify({ livre: false, ocupadaPorNexus: false, erro: err?.message || 'erro' }));
        process.exit(0);
      }
    });
    server.listen(port, '127.0.0.1', () => {
      server.close(() => {
        console.log(JSON.stringify({ livre: true, ocupadaPorNexus: false }));
        process.exit(0);
      });
    });
  `;

  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    timeout: timeoutMs,
    windowsHide: true,
  });

  if (r.status === 0 && r.stdout) {
    try {
      return JSON.parse(r.stdout.trim());
    } catch {
      // Fallback abaixo
    }
  }
  return { livre: false, ocupadaPorNexus: false, erro: r.stderr?.trim() || 'timeout' };
}

function verificarDockerRunnerPadrao(runner, checkCmdFn) {
  if (!runner) {
    return { status: 'ok', detalhe: 'Nenhum runner Docker configurado (opcional).' };
  }

  const cliDocker = checkCmdFn('docker');
  if (!cliDocker.disponivel) {
    return { status: 'aviso', detalhe: 'Runner Docker configurado, mas CLI `docker` não encontrada no $PATH.' };
  }

  try {
    if (runner.tipo === 'docker' && runner.container) {
      const out = execFileSync('docker', ['inspect', '-f', '{{.State.Running}}', runner.container], {
        encoding: 'utf8',
        timeout: 450,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      }).trim();
      if (out === 'true') {
        return { status: 'ok', detalhe: `Container Docker "${runner.container}" ativo e acessível.` };
      }
      return { status: 'aviso', detalhe: `Container Docker "${runner.container}" não está em execução.` };
    }
    if (runner.tipo === 'docker-compose' && runner.service) {
      const out = execFileSync('docker', ['compose', 'ps', '--services', '--filter', 'status=running'], {
        encoding: 'utf8',
        timeout: 450,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
      const ativos = out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      if (ativos.includes(runner.service)) {
        return { status: 'ok', detalhe: `Serviço docker-compose "${runner.service}" em execução.` };
      }
      return { status: 'aviso', detalhe: `Serviço docker-compose "${runner.service}" não está ativo.` };
    }
    execFileSync('docker', ['info', '--format', '{{.ServerVersion}}'], {
      encoding: 'utf8',
      timeout: 450,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    return { status: 'ok', detalhe: 'Daemon Docker acessível.' };
  } catch {
    return { status: 'aviso', detalhe: 'Runner Docker configurado, mas daemon/container não respondeu no tempo limite.' };
  }
}

export function executarDoctor(targetRoot = process.cwd(), opcoes = {}) {
  const inicio = Date.now();
  const root = path.resolve(targetRoot);
  const checkCmdFn = opcoes.checkCmdFn || ((bin) => procurarBinarioNoPath(bin));
  const checkPortFn = opcoes.checkPortFn || ((port) => verificarPortaLocal(port));
  const detectarWslFn = opcoes.detectarWslFn || (() => detectarWsl());
  const checkDockerFn = opcoes.checkDockerFn || ((runner) => verificarDockerRunnerPadrao(runner, checkCmdFn));
  const nodeVersion = opcoes.nodeVersion || process.version;

  const checks = [];

  // 1. Versão do Node.js
  const majorMatch = String(nodeVersion).match(/^v?(\d+)/);
  const major = majorMatch ? Number(majorMatch[1]) : 0;
  checks.push({
    id: 'node',
    nome: 'Node.js',
    status: major >= 18 ? 'ok' : 'erro',
    detalhe: major >= 18
      ? `Versão ${nodeVersion} compatível (>= v18).`
      : `Versão ${nodeVersion} abaixo do mínimo recomendado (>= v18).`,
  });

  // 2. Manifesto .agents/nexus.config.json
  const cfgPath = path.join(root, '.agents', 'nexus.config.json');
  let config = {};
  if (!fs.existsSync(cfgPath)) {
    checks.push({
      id: 'config',
      nome: 'Manifesto nexus.config.json',
      status: 'aviso',
      detalhe: 'Arquivo .agents/nexus.config.json ausente (execute `nexus init` ou `nexus adopt`).',
    });
  } else {
    try {
      config = carregarNexusConfig(root);
      const bruto = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      config = bruto;
      checks.push({
        id: 'config',
        nome: 'Manifesto nexus.config.json',
        status: 'ok',
        detalhe: `Perfil=${bruto.profile || 'enterprise'} | Stack=${bruto.projectStack || 'node-typescript'} | Modo=${bruto.installMode || 'versioned'}`,
      });
    } catch (err) {
      checks.push({
        id: 'config',
        nome: 'Manifesto nexus.config.json',
        status: 'erro',
        detalhe: `JSON inválido em .agents/nexus.config.json: ${err.message}`,
      });
    }
  }

  // 3. Runner Docker (quando configurado)
  let stackAtiva = config?.projectStack || 'node-typescript';
  try {
    stackAtiva = resolverStackAdapter(config).stack;
  } catch {
    // Mantém projectStack bruto
  }
  const runnerCfg = config?.stackAdapters?.[stackAtiva]?.runner || null;
  const dockerRes = checkDockerFn(runnerCfg);
  checks.push({
    id: 'docker_runner',
    nome: 'Runner Docker',
    status: dockerRes.status,
    detalhe: dockerRes.detalhe,
  });

  // 4. CLI do agentRunner no $PATH
  const runnerCfgGeral = config?.agentRunner || {};
  const activeProvider = runnerCfgGeral.activeProvider || 'antigravity';
  const providerSpec = runnerCfgGeral.providers?.[activeProvider] || DEFAULT_PROVIDERS[activeProvider] || null;
  const cmdBruto = providerSpec?.comando || providerSpec?.fallbackComando || runnerCfgGeral.comando || '';
  const binRunner = extrairExecutavelComando(cmdBruto);
  if (!binRunner) {
    checks.push({
      id: 'agent_runner',
      nome: 'CLI do agentRunner',
      status: 'aviso',
      detalhe: `Nenhum comando configurado para o provider "${activeProvider}".`,
    });
  } else {
    const cliRes = checkCmdFn(binRunner);
    checks.push({
      id: 'agent_runner',
      nome: 'CLI do agentRunner',
      status: cliRes.disponivel ? 'ok' : 'aviso',
      detalhe: cliRes.disponivel
        ? `Provider "${activeProvider}" (${binRunner}) disponível em ${cliRes.caminho}.`
        : `CLI "${binRunner}" (provider ${activeProvider}) não encontrada no $PATH${providerSpec?.modo === 'vsix_assisted' ? ' (modo assistido VSIX ativo)' : ''}.`,
    });
  }

  // 5. Ambiente WSL (`lsof` e caminho `/mnt/c/...`)
  const emWsl = Boolean(detectarWslFn());
  if (emWsl) {
    const lsofRes = checkCmdFn('lsof');
    checks.push({
      id: 'wsl_lsof',
      nome: 'lsof no WSL',
      status: lsofRes.disponivel ? 'ok' : 'aviso',
      detalhe: lsofRes.disponivel
        ? `lsof disponível em ${lsofRes.caminho}.`
        : '`lsof` não encontrado no WSL; instale `lsof` para gerenciamento confiável de portas.',
    });

    const rawPosix = String(targetRoot || '').replace(/\\/g, '/');
    const posixRoot = rawPosix.startsWith('/') ? rawPosix : root.replace(/\\/g, '/');
    const emMntWindows = /^\/mnt\/[a-z](?:\/|$)/i.test(posixRoot);
    checks.push({
      id: 'wsl_mnt_path',
      nome: 'Caminho do workspace (WSL)',
      status: emMntWindows ? 'aviso' : 'ok',
      detalhe: emMntWindows
        ? `Workspace em "${posixRoot}" (/mnt/<drive>/): I/O cruzado Windows↔WSL reduz performance; prefira filesystem Linux nativo (~/...).`
        : `Workspace em filesystem Linux nativo (${posixRoot}).`,
    });
  } else {
    checks.push({
      id: 'wsl_lsof',
      nome: 'lsof no WSL',
      status: 'ok',
      detalhe: 'N/A (fora do WSL).',
    });
    checks.push({
      id: 'wsl_mnt_path',
      nome: 'Caminho do workspace (WSL)',
      status: 'ok',
      detalhe: 'N/A (fora do WSL).',
    });
  }

  // 6. Fechamento transitivo de imports do runtime Core
  const agentsBinDir = path.join(root, CORE_BIN_DIR);
  const scriptsDir = path.join(root, 'scripts');
  if (fs.existsSync(agentsBinDir)) {
    const fecho = verificarFechamentoImportsDiretorio(agentsBinDir);
    checks.push({
      id: 'import_closure',
      nome: 'Fechamento de imports (.agents/bin/)',
      status: fecho.ok ? 'ok' : 'erro',
      detalhe: fecho.ok
        ? `${fecho.arquivosVerificados} módulo(s) verificados sem imports quebrados.`
        : `Imports relativos quebrados: ${fecho.faltando.map((f) => `${f.arquivo} -> ${f.importSpec}`).join(', ')}`,
    });
  } else if (fs.existsSync(path.join(scriptsDir, 'nexus_cli.mjs'))) {
    const fecho = verificarFechamentoImportsDiretorio(scriptsDir);
    checks.push({
      id: 'import_closure',
      nome: 'Fechamento de imports (scripts/)',
      status: fecho.ok ? 'ok' : 'erro',
      detalhe: fecho.ok
        ? `${fecho.arquivosVerificados} módulo(s) verificados sem imports quebrados.`
        : `Imports relativos quebrados: ${fecho.faltando.map((f) => `${f.arquivo} -> ${f.importSpec}`).join(', ')}`,
    });
  } else {
    checks.push({
      id: 'import_closure',
      nome: 'Fechamento de imports',
      status: 'aviso',
      detalhe: 'Runtime `.agents/bin/` não encontrado no workspace.',
    });
  }

  // 7. Disponibilidade da porta `officePort`
  const officePort = resolverOfficePortConfig(config);
  const portaRes = checkPortFn(officePort);
  if (portaRes.livre) {
    checks.push({
      id: 'office_port',
      nome: `Porta officePort (${officePort})`,
      status: 'ok',
      detalhe: `Porta ${officePort} disponível para o Escritório Virtual.`,
    });
  } else if (portaRes.ocupadaPorNexus) {
    checks.push({
      id: 'office_port',
      nome: `Porta officePort (${officePort})`,
      status: 'ok',
      detalhe: `Porta ${officePort} em uso pelo Escritório Virtual GruppeNexus (ativo).`,
    });
  } else {
    checks.push({
      id: 'office_port',
      nome: `Porta officePort (${officePort})`,
      status: 'aviso',
      detalhe: `Porta ${officePort} ocupada por outro processo${portaRes.erro ? ` (${portaRes.erro})` : ''}.`,
    });
  }

  const okCount = checks.filter((c) => c.status === 'ok').length;
  const avisoCount = checks.filter((c) => c.status === 'aviso').length;
  const erroCount = checks.filter((c) => c.status === 'erro').length;

  return {
    ok: erroCount === 0,
    comando: 'doctor',
    root,
    officePort,
    duracaoMs: Date.now() - inicio,
    resumo: { ok: okCount, avisos: avisoCount, erros: erroCount },
    checks,
  };
}

export function formatarRelatorioDoctor(res) {
  const icone = { ok: '✅', aviso: '⚠️', erro: '❌' };
  const linhas = [
    `🩺 GruppeNexus Doctor — ${res.root} (${res.duracaoMs}ms)`,
    '',
    ...res.checks.map((c) => `${icone[c.status] || '•'} [${c.id}] ${c.nome}: ${c.detalhe}`),
    '',
    `Resumo: ${res.resumo.ok} ok | ${res.resumo.avisos} aviso(s) | ${res.resumo.erros} erro(s)`,
  ];
  return linhas.join('\n');
}
