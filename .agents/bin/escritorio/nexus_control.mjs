#!/usr/bin/env node
/**
 * scripts/escritorio/nexus_control.mjs
 *
 * Switch de controle (liga/desliga/status) do Escritório Virtual GruppeNexus.
 * Gerencia o ciclo de vida do servidor em background (http://localhost:3333).
 *
 * Comandos:
 *   node scripts/escritorio/nexus_control.mjs [toggle|start|stop|status] [--no-open]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, execSync } from 'node:child_process';
import { abrirNavegador } from './abrir_navegador.mjs';
import { carregarNexusConfig, resolverOfficePortConfig, validarPortaHttp } from '../lib/stack_adapters.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT_DIR = __dirname.replace(/\\/g, '/').endsWith('/.agents/bin/escritorio')
  ? path.resolve(__dirname, '..', '..', '..')
  : path.resolve(__dirname, '..', '..');

function extrairRootArgs(argv) {
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root' && argv[i + 1]) return path.resolve(argv[i + 1]);
    if (a.startsWith('--root=')) {
      const v = a.slice(7).trim();
      if (v) return path.resolve(v);
    }
  }
  if (process.env.NEXUS_ROOT_DIR && process.env.NEXUS_ROOT_DIR.trim()) {
    return path.resolve(process.env.NEXUS_ROOT_DIR.trim());
  }
  return DEFAULT_ROOT_DIR;
}

const ROOT_DIR = extrairRootArgs(process.argv.slice(2));
const SERVER_PATH = path.join(__dirname, 'server.mjs');
const PID_PATH = path.join(ROOT_DIR, '.agents', 'escritorio.pid');

export function resolverPortaControle(argv = process.argv.slice(2), { rootDir = ROOT_DIR, env = process.env } = {}) {
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--port' && argv[i + 1]) {
      const n = validarPortaHttp(argv[i + 1]);
      if (n) return n;
    } else if (a.startsWith('--port=')) {
      const n = validarPortaHttp(a.slice(7));
      if (n) return n;
    }
  }
  const envPort = validarPortaHttp(env?.PORT);
  if (envPort) return envPort;
  return resolverOfficePortConfig(carregarNexusConfig(rootDir), { fallback: 3333 });
}

const PORT = resolverPortaControle(process.argv.slice(2), { rootDir: ROOT_DIR, env: process.env });
const BASE_URL = `http://localhost:${PORT}`;

async function checarSaudeServidor() {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/api/estado`, {
      signal: AbortSignal.timeout(1200)
    });
    return res.ok;
  } catch {
    return false;
  }
}

function lerPidRegistrado() {
  try {
    if (fs.existsSync(PID_PATH)) {
      const conteudo = fs.readFileSync(PID_PATH, 'utf-8').trim();
      const pid = parseInt(conteudo, 10);
      if (!Number.isNaN(pid) && pid > 0) return pid;
    }
  } catch {}
  return null;
}

function obterPidNaPorta(porta) {
  try {
    if (process.platform === 'win32') {
      const out = execSync(`netstat -ano | findstr :${porta}`, { encoding: 'utf-8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
      const linhas = out.trim().split(/\r?\n/);
      for (const linha of linhas) {
        const partes = linha.trim().split(/\s+/);
        if (partes.length >= 5 && partes[1].endsWith(`:${porta}`) && partes[3] === 'LISTENING') {
          const pid = parseInt(partes[partes.length - 1], 10);
          if (!Number.isNaN(pid) && pid > 0) return pid;
        }
      }
    } else {
      const out = execSync(`lsof -ti :${porta}`, { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] });
      const pid = parseInt(out.trim().split(/\s+/)[0], 10);
      if (!Number.isNaN(pid) && pid > 0) return pid;
    }
  } catch {}
  return null;
}

function matarProcesso(pid) {
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /pid ${pid} /f /t`, { windowsHide: true, stdio: 'ignore' });
    } else {
      process.kill(pid, 'SIGTERM');
    }
    return true;
  } catch {
    try {
      process.kill(pid, 'SIGKILL');
      return true;
    } catch {
      return false;
    }
  }
}

async function aguardarServidor(metaAtivo, maxTentativas = 25) {
  for (let i = 0; i < maxTentativas; i++) {
    const ativo = await checarSaudeServidor();
    if (ativo === metaAtivo) return true;
    await new Promise(r => setTimeout(r, 200));
  }
  return false;
}

async function acaoStart({ noOpen = false, externalBrowser = false, modoApp = false } = {}) {
  const jaAtivo = await checarSaudeServidor();
  if (jaAtivo) {
    const pid = lerPidRegistrado() || obterPidNaPorta(PORT) || 'desconhecido';
    console.log(`🏢 Escritório Virtual GruppeNexus já está ativo!`);
    console.log(`👉 Painel: ${BASE_URL}`);
    console.log(`📌 Processo PID: ${pid}`);
    if (!noOpen) abrirNavegador(BASE_URL, { forcarSistema: externalBrowser, modoApp });
    return;
  }

  const args = [SERVER_PATH, '--port', String(PORT), '--root', ROOT_DIR];
  if (noOpen) args.push('--no-open');
  if (externalBrowser) args.push('--external');
  if (modoApp) args.push('--app');

  const filho = spawn(process.execPath, args, {
    cwd: ROOT_DIR,
    detached: true,
    windowsHide: true,
    stdio: 'ignore',
    env: { ...process.env, PORT: String(PORT), NEXUS_ROOT_DIR: ROOT_DIR }
  });
  filho.unref();

  const subiu = await aguardarServidor(true);
  if (subiu) {
    const pid = lerPidRegistrado() || filho.pid;
    console.log(`🟢 Escritório Virtual GruppeNexus ATIVADO com sucesso!`);
    console.log(`👉 Painel: ${BASE_URL}`);
    console.log(`📌 Processo PID: ${pid}`);
    console.log(`💡 Para desligar: npm run nexus -- stop (ou /gruppe-nexus)`);
  } else {
    console.error(`❌ Falha ao iniciar o Escritório Virtual na porta ${PORT}.`);
    process.exit(1);
  }
}

async function acaoStop() {
  const ativo = await checarSaudeServidor();
  const pid = lerPidRegistrado() || obterPidNaPorta(PORT);

  if (!ativo && !pid) {
    console.log(`ℹ️ Escritório Virtual GruppeNexus já se encontra DESATIVADO.`);
    try { if (fs.existsSync(PID_PATH)) fs.unlinkSync(PID_PATH); } catch {}
    return;
  }

  if (pid) {
    matarProcesso(pid);
  }

  const parou = await aguardarServidor(false, 15);
  try { if (fs.existsSync(PID_PATH)) fs.unlinkSync(PID_PATH); } catch {}

  if (parou) {
    console.log(`🔴 Escritório Virtual GruppeNexus DESATIVADO.`);
  } else {
    // Tenta matar processo que possa ter ficado preso na porta
    const pidRemanescente = obterPidNaPorta(PORT);
    if (pidRemanescente) matarProcesso(pidRemanescente);
    console.log(`🔴 Escritório Virtual GruppeNexus encerrado.`);
  }
}

async function acaoStatus() {
  const ativo = await checarSaudeServidor();
  if (ativo) {
    const pid = lerPidRegistrado() || obterPidNaPorta(PORT) || 'desconhecido';
    console.log(`🏢 Escritório Virtual GruppeNexus: 🟢 ATIVO`);
    console.log(`👉 Painel: ${BASE_URL}`);
    console.log(`📌 Processo PID: ${pid}`);
  } else {
    console.log(`🏢 Escritório Virtual GruppeNexus: 🔴 DESATIVADO`);
    console.log(`💡 Para ativar: npm run nexus (ou /gruppe-nexus no chat)`);
  }
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const noOpen = rawArgs.includes('--no-open');
  const externalBrowser = rawArgs.includes('--external') || rawArgs.includes('--externo');
  const modoApp = rawArgs.includes('--app');
  const args = [];
  for (let i = 0; i < rawArgs.length; i++) {
    const a = rawArgs[i];
    if (a === '--') continue;
    if (a === '--port' || a === '--root') { i++; continue; }
    if (a.startsWith('--port=') || a.startsWith('--root=') || a === '--no-open' || a === '--external' || a === '--externo' || a === '--app') continue;
    args.push(a);
  }
  const comando = (args[0] || 'toggle').toLowerCase();

  switch (comando) {
    case 'start':
    case 'ligar':
    case 'on':
    case 'up':
    case 'ativar':
      await acaoStart({ noOpen, externalBrowser, modoApp });
      break;

    case 'stop':
    case 'desligar':
    case 'off':
    case 'down':
    case 'desativar':
      await acaoStop();
      break;

    case 'restart':
    case 'reiniciar':
      await acaoStop();
      await acaoStart({ noOpen, externalBrowser, modoApp });
      break;

    case 'status':
    case 'info':
      await acaoStatus();
      break;

    case 'toggle':
    case 'switch':
    default: {
      const ativo = await checarSaudeServidor();
      if (ativo) {
        await acaoStop();
      } else {
        await acaoStart({ noOpen, externalBrowser, modoApp });
      }
      break;
    }
  }
}

const isEntrypoint = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isEntrypoint) {
  main().catch(err => {
    console.error('Erro no controle do GruppeNexus:', err);
    process.exit(1);
  });
}

